import { describe, expect, test } from "bun:test";

import { karteAlsAufgabe } from "../boardAufgaben";
import { MOCK_BACKOFFICE } from "../mockBackoffice";
import { MOCK_OBJEKTE } from "../mockDaten";
import { STANDARD_GESELLSCHAFTEN } from "../gesellschaften";
import { vorschlagFuer, type Posteingangsmail } from "../posteingang";
import { zeilenZuAufgabe, nachFeldern } from "./aufgaben";
import { aufgabeZuZeilen } from "./aufgabenAbbildung";
import { speicherort } from "./dateien";
import { gesellschaftAusZeile, gesellschaftZuZeile } from "./einstellungen";
import type { Tables } from "./datenbank";
import {
  eintragZuZeile,
  objektZuZeile,
  ohneSchluesselbox,
  zeileZuEintrag,
  zeileZuObjekt,
} from "./objekte";
import { mailAusZeile, mailZuZeile } from "./posteingang";
import { unterschied } from "./spiegel";

/** Was die Datenbank selbst ergänzt (Standardspalten). */
const std = {
  erstellt_von: null,
  erstellt_am: "2026-12-01T10:00:00.000Z",
  geaendert_am: "2026-12-01T10:00:00.000Z",
  geaendert_von: null,
  archiviert_am: null,
};

describe("Spiegel", () => {
  test("schreibt nur Geändertes, Entferntes wird gemeldet", () => {
    const vorher = new Map([
      ["a", JSON.stringify({ id: "a", x: 1 })],
      ["b", JSON.stringify({ id: "b", x: 1 })],
    ]);
    const u = unterschied(vorher, [
      { id: "a", x: 1 },
      { id: "c", x: 3 },
    ]);
    expect(u.geaendert.map((x) => x.id)).toEqual(["c"]);
    expect(u.entfernt).toEqual(["b"]);
  });

  test("Zeilen mit unterschiedlichen Feldern getrennt schreiben", () => {
    expect(nachFeldern([{ a: 1 }, { a: 2 }, { a: 3, b: 1 }]).map((g) => g.length)).toEqual([2, 1]);
  });
});

describe("Board-Karten ↔ aufgaben + scan_belege", () => {
  test("hin und zurück bleibt die Karte gleich (bis auf Vorschau, Größe, Freitext-Zuweisung)", () => {
    for (const k of MOCK_BACKOFFICE) {
      const a = karteAlsAufgabe(k);
      const { aufgabe, beleg } = aufgabeZuZeilen(a);
      const zurueck = zeilenZuAufgabe(
        { ...std, ...aufgabe } as unknown as Tables<"aufgaben">,
        beleg ? ({ ...std, ...beleg } as unknown as Tables<"scan_belege">) : null,
      );
      expect(zurueck.id).toBe(a.id);
      expect(zurueck.titel).toBe(a.titel);
      expect(zurueck.status).toBe(a.status);
      expect(zurueck.karte?.spalte).toBe(a.karte?.spalte);
      expect(zurueck.karte?.art).toBe(a.karte?.art);
      expect(zurueck.karte?.uebergabe?.status ?? null).toBe(
        a.karte?.uebergabe?.status === "erledigt"
          ? "bestaetigt"
          : (a.karte?.uebergabe?.status ?? null),
      );
      expect(zurueck.karte?.datei?.name ?? null).toBe(a.karte?.datei?.name ?? null);
    }
  });
});

describe("Objekte ↔ objekte", () => {
  test("Stammdaten und Kennzahlen kommen unverändert zurück", () => {
    for (const o of MOCK_OBJEKTE) {
      const z = {
        ...std,
        herkunft: "hand",
        gebaeude_id: null,
        extern_id: null,
        gesellschaft: null,
        ...objektZuZeile(o),
      };
      const zurueck = zeileZuObjekt(z as unknown as Tables<"objekte">, o.dokumente, o.verlauf);
      expect(objektZuZeile(zurueck)).toEqual(objektZuZeile(o));
    }
  });

  test("der Schlüsselbox-Code landet nie in infos", () => {
    const infos = { schluesselboxCode: "0000", hinweis: "x" } as never;
    expect(ohneSchluesselbox(infos)).toEqual({ hinweis: "x" } as never);
    const o = { ...MOCK_OBJEKTE[0], infos };
    expect(JSON.stringify(objektZuZeile(o).infos)).not.toContain("0000");
  });

  test("Verlaufseintrag mit Mail hin und zurück", () => {
    const e = {
      id: "v1",
      zeitpunkt: "2026-12-01T09:00:00.000Z",
      art: "mail" as const,
      text: "Mail an info@",
      mail: { richtung: "ein" as const, von: "a", an: "b", betreff: "c", text: "d" },
      quelle: "hand" as const,
      vonHand: true,
      kontaktIds: ["k1"],
    };
    const z = {
      ...std,
      ...eintragZuZeile({ ...e, objektId: "o1" }),
    } as unknown as Tables<"aktivitaeten">;
    expect(zeileZuEintrag(z)).toEqual(e);
  });
});

describe("Briefkasten und Gesellschaften", () => {
  test("Mail hin und zurück", () => {
    const m: Posteingangsmail = {
      id: "mail-1",
      postfach: "info@",
      absender: "Erika Beispiel",
      absenderEmail: "erika@example.com",
      betreff: "Rechnung 12",
      text: "Anbei",
      eingangAm: "2026-12-01T08:00:00.000Z",
      vorschlag: vorschlagFuer("info@"),
      status: "offen",
      erledigtAm: null,
      verweis: null,
      quelle: "hand",
      externeId: null,
    };
    const z = {
      ...std,
      herkunft: "hand",
      eingang_status: null,
      aufgabe_id: null,
      eingang_erledigt_am: null,
      ...mailZuZeile(m),
    };
    expect(mailAusZeile(z as unknown as Tables<"posteingang_mails">)).toEqual(m);
  });

  test("Gesellschaft hin und zurück", () => {
    for (const g of STANDARD_GESELLSCHAFTEN) {
      const z = { ...std, ...gesellschaftZuZeile(g) } as unknown as Tables<"gesellschaften">;
      expect(gesellschaftAusZeile(z)).toEqual(g);
    }
  });
});

describe("Dateien in Supabase Storage", () => {
  test("Firmenunterlagen nur im Bucket vertraulich, alles andere in firma", () => {
    expect(speicherort("unterlage:u1")).toEqual({ bucket: "vertraulich", pfad: "unterlage/u1" });
    expect(speicherort("karte:bo-1")).toEqual({ bucket: "firma", pfad: "karte/bo-1" });
    expect(speicherort("d-xyz")).toEqual({ bucket: "firma", pfad: "datei/d-xyz" });
  });
});
