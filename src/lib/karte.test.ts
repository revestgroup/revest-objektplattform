import { describe, expect, test } from "bun:test";

import type { Backofficekarte } from "./backoffice";
import type { Ablageregel } from "./gesellschaften";
import {
  anzeigeTitel,
  etikettVon,
  erwaehntTimo,
  fehltFuer,
  festeZuordnung,
  kartentypVon,
  naechsteOffene,
  projektordnerVorauswahl,
  regelLernen,
  zielDateiname,
  zielVon,
} from "./karte";

const basis: Backofficekarte = {
  id: "k1",
  titel: "2026-12-09 0824 Scan",
  spalte: "posteingang",
  art: "sonstiges",
  quelle: "scan",
  eingangAm: "2026-12-09T08:24:00.000Z",
  datei: { name: "2026-12-09_0824_Scan.pdf", typ: "application/pdf", groesseKb: 80 },
  objektId: null,
  gesellschaft: "revest_projekt",
  faelligAm: null,
  notizen: null,
  checkliste: [],
  zugewiesen: null,
  uebergabe: null,
  verlauf: [],
};

const regel = (r: Partial<Ablageregel>): Ablageregel => ({
  id: "r",
  gesellschaftId: "revest_projekt",
  merkmalArt: "absender",
  merkmal: "Stadt Musterstadt",
  ordnerId: null,
  ordnerPfad: "04_Behörden",
  treffer: 1,
  ...r,
});

describe("Kartentyp und alte Arten", () => {
  test("Datei und nicht To-do = Dokument", () => {
    for (const art of ["rechnung", "brief", "vertrag", "behoerde", "sonstiges"] as const)
      expect(kartentypVon({ ...basis, art })).toBe("dokument");
  });
  test("To-do ist immer Aufgabe, auch mit Datei", () => {
    expect(kartentypVon({ ...basis, art: "todo" })).toBe("aufgabe");
  });
  test("ohne Datei = Aufgabe, gleich welche Art", () => {
    expect(kartentypVon({ ...basis, art: "rechnung", datei: null })).toBe("aufgabe");
    expect(kartentypVon({ ...basis, art: "sonstiges", datei: null })).toBe("aufgabe");
  });
  test("gesetzter Kartentyp gilt", () => {
    expect(kartentypVon({ ...basis, kartentyp: "aufgabe" })).toBe("aufgabe");
  });
});

describe("Ziel eines Dokuments", () => {
  test("Rechnung (Art oder im PDF erkannt) → Rechnung, als Vorschlag", () => {
    expect(zielVon({ ...basis, art: "rechnung" })).toEqual({ ziel: "rechnung", vorschlag: true });
    expect(zielVon(basis, { art: "rechnung" })).toEqual({ ziel: "rechnung", vorschlag: true });
  });
  test("mit Objekt → Projekt, sonst Ablage", () => {
    expect(zielVon({ ...basis, objektId: "o1" }).ziel).toBe("projekt");
    expect(zielVon(basis, { objektId: "o1" }).ziel).toBe("projekt");
    expect(zielVon(basis).ziel).toBe("ablage");
  });
  test("gewählt und laufende Übergabe sind kein Vorschlag", () => {
    expect(zielVon({ ...basis, art: "rechnung", ziel: "ablage" })).toEqual({
      ziel: "ablage",
      vorschlag: false,
    });
    expect(
      zielVon({
        ...basis,
        uebergabe: { ziel: "qonto", status: "wartet", am: "", details: "" },
      }),
    ).toEqual({ ziel: "rechnung", vorschlag: false });
  });
  test("Etikett: Ziel-Farbe, gestrichelt solange Vorschlag; Aufgaben neutral", () => {
    expect(etikettVon({ ...basis, art: "rechnung" })).toMatchObject({
      text: "Rechnung",
      gestrichelt: true,
    });
    expect(etikettVon({ ...basis, ziel: "projekt" })).toMatchObject({
      text: "Projekt",
      gestrichelt: false,
    });
    expect(etikettVon({ ...basis, art: "todo", datei: null }).text).toBe("Aufgabe");
  });
});

describe("Was fehlt", () => {
  test("Rechnung braucht nur die Gesellschaft, das Kürzel darf fehlen", () => {
    expect(fehltFuer("rechnung", { gesellschaft: "rp", objektId: null, ordner: null })).toEqual([]);
    expect(fehltFuer("rechnung", { gesellschaft: null, objektId: null, ordner: null })).toEqual([
      "gesellschaft",
    ]);
  });
  test("Ablage: Gesellschaft und Ordner; Projekt: Projekt und Ordner", () => {
    expect(fehltFuer("ablage", { gesellschaft: "rp", objektId: null, ordner: null })).toEqual([
      "ordner",
    ]);
    expect(fehltFuer("projekt", { gesellschaft: null, objektId: null, ordner: "x" })).toEqual([
      "objekt",
    ]);
  });
  test("Ziehen aufs Ziel-Feld: gelernter Ordner zählt, geratener nicht", () => {
    const k = { ...basis, notizen: "Von: Stadt Musterstadt <post@example.org>" };
    const baum = ["04_Behörden", "09_Sonstiges"];
    expect(festeZuordnung(k, "ablage", [regel({})], baum).ordner).toBe("04_Behörden");
    expect(festeZuordnung(k, "ablage", [], baum).ordner).toBeNull();
  });
});

describe("Gelernte Ordner", () => {
  test("Projekt: Absender → Ordner, sonst nach Dateiname", () => {
    const r = regel({
      merkmalArt: "projekt",
      merkmal: "Stadtwerke",
      ordnerPfad: "01_Unterlagen/02_Bewirtschaftung/03_Wasser_Stadtwerke",
    });
    expect(projektordnerVorauswahl("Stadtwerke Musterstadt GmbH", "scan.pdf", [r])).toEqual({
      ordner: r.ordnerPfad,
      regel: r,
    });
    expect(projektordnerVorauswahl("Jemand anderes", "scan.pdf", [r]).regel).toBeNull();
  });
  test("Firmenordner-Regeln gelten nicht im Projekt und umgekehrt", () => {
    const firma = regel({ merkmal: "Stadtwerke" });
    expect(projektordnerVorauswahl("Stadtwerke", "scan.pdf", [firma]).regel).toBeNull();
    const k = { ...basis, notizen: "Von: Stadtwerke" };
    const projekt = regel({ merkmalArt: "projekt", merkmal: "Stadtwerke" });
    expect(festeZuordnung(k, "ablage", [projekt], ["04_Behörden"]).ordner).toBeNull();
  });
  test("Lernen: neu anlegen, dann hochzählen und umlenken; ohne Absender nichts", () => {
    let id = 0;
    const neu = () => `r${++id}`;
    let regeln = regelLernen(
      [],
      {
        gesellschaftId: "rp",
        merkmalArt: "absender",
        merkmal: "Stadt Musterstadt",
        ordnerPfad: "04_Behörden",
      },
      neu,
    );
    expect(regeln).toHaveLength(1);
    regeln = regelLernen(
      regeln,
      {
        gesellschaftId: "rp",
        merkmalArt: "absender",
        merkmal: "stadt musterstadt",
        ordnerPfad: "09_Sonstiges",
      },
      neu,
    );
    expect(regeln).toEqual([expect.objectContaining({ ordnerPfad: "09_Sonstiges", treffer: 2 })]);
    expect(
      regelLernen(
        regeln,
        { gesellschaftId: "rp", merkmalArt: "projekt", merkmal: " ", ordnerPfad: "x" },
        neu,
      ),
    ).toBe(regeln);
  });
});

describe("Kleinkram", () => {
  test("Dateiname nach Konvention", () => {
    expect(zielDateiname({ ...basis, art: "behoerde" }, "BSP3", "Stadt Musterstadt")).toBe(
      "2026-12-09_BSP3_Behoerde_Stadt-Musterstadt.pdf",
    );
  });
  test("nächste offene Karte nach der aktuellen, sonst von vorn", () => {
    const k = (id: string, spalte: Backofficekarte["spalte"] = "posteingang") => ({
      ...basis,
      id,
      spalte,
    });
    const karten = [k("a"), k("b"), k("c", "erledigt"), k("d")];
    const offen = (x: Backofficekarte) => x.spalte === "posteingang";
    expect(naechsteOffene(karten, "b", offen)?.id).toBe("d");
    expect(naechsteOffene(karten, "d", offen)?.id).toBe("a");
    expect(naechsteOffene([k("a")], "a", offen)).toBeNull();
  });
  test("@Timo", () => {
    expect(erwaehntTimo("@Timo passt das?")).toBe(true);
    expect(erwaehntTimo("Timo fragen")).toBe(false);
  });
});

describe("anzeigeTitel", () => {
  test("Dokument: führende Art fällt weg, gespeichert wird nichts", () => {
    const k = { ...basis, titel: "Sonstiges DHL Paket GmbH" };
    expect(anzeigeTitel(k)).toBe("DHL Paket GmbH");
    expect(k.titel).toBe("Sonstiges DHL Paket GmbH");
    expect(anzeigeTitel({ ...basis, titel: "Rechnung_Musterbau GmbH" })).toBe("Musterbau GmbH");
    expect(anzeigeTitel({ ...basis, titel: "Behörde – Stadt Musterstadt" })).toBe(
      "Stadt Musterstadt",
    );
  });
  test("erkannter Absender geht vor, Aufgaben bleiben wie sie sind", () => {
    expect(anzeigeTitel({ ...basis, titel: "Sonstiges Scan" }, "Musterbau GmbH")).toBe(
      "Musterbau GmbH",
    );
    expect(anzeigeTitel({ ...basis, datei: null, art: "todo", titel: "Rechnung prüfen" })).toBe(
      "Rechnung prüfen",
    );
    expect(anzeigeTitel({ ...basis, titel: "Rechnungsprüfung Musterweg" })).toBe(
      "Rechnungsprüfung Musterweg",
    );
  });
});
