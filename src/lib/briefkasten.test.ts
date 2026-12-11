import { describe, expect, test } from "bun:test";

import {
  Briefkastenfehler,
  briefkastenFiltern,
  ereignisPruefen,
  fundstelle,
  stand,
  dubletteVon,
  verbleibBeimArchivieren,
  verbleibBeimZurueckholen,
  type Briefkasteneintrag,
  type Briefkastenereignis,
} from "./briefkasten";

const eintrag = (id: string, eingangAm: string, teil: Partial<Briefkasteneintrag> = {}) =>
  ({
    id,
    eingangAm,
    gesellschaftId: "revest_projekt",
    absender: null,
    seiten: 1,
    dateiname: `${id}.pdf`,
    dateityp: "application/pdf",
    groesseKb: 10,
    volltext: null,
    herkunft: "scan",
    driveDateiId: null,
    karteId: `karte-${id}`,
    erstelltVon: null,
    ...teil,
  }) satisfies Briefkasteneintrag;

const ereignis = (
  briefkastenId: string,
  am: string,
  teil: Partial<Briefkastenereignis>,
): Briefkastenereignis => ({
  id: `${briefkastenId}-${am}`,
  briefkastenId,
  art: "verbleib",
  wert: null,
  verbleib: null,
  link: null,
  am,
  von: null,
  ...teil,
});

describe("Briefkasten (N3)", () => {
  test("Stand ohne Ereignisse: Scan-Datum, Verbleib offen", () => {
    const s = stand(eintrag("a", "2026-01-24T08:15:00"), []);
    expect(s.eingangsdatum).toBe("2026-01-24");
    expect(s.eingangKorrigiert).toBe(false);
    expect(s.verbleib).toBe("offen");
  });

  test("Korrektur, Absender und Verbleib als Ereignisse; Link bleibt bis zum Zurückholen", () => {
    const e = eintrag("a", "2026-01-24T08:15:00");
    const x = [
      ereignis("a", "2026-01-24T09:00:00", { art: "eingangsdatum", wert: "2026-01-23" }),
      ereignis("a", "2026-01-24T09:01:00", { art: "absender", wert: "Muster GmbH" }),
      ereignis("a", "2026-01-24T09:02:00", { verbleib: "qonto", wert: "Label MW12" }),
      ereignis("a", "2026-01-24T10:00:00", { verbleib: "qonto", link: "https://q.test/1" }),
      ereignis("b", "2026-01-24T10:00:00", { art: "absender", wert: "fremd" }),
    ];
    const s = stand(e, x);
    expect(s.eingangsdatum).toBe("2026-01-23");
    expect(s.eingangKorrigiert).toBe(true);
    expect(s.absender).toBe("Muster GmbH");
    expect(s.verbleib).toBe("qonto");
    expect(s.link).toBe("https://q.test/1");
    expect(s.ereignisse).toHaveLength(4);
    const zurueck = stand(e, [
      ...x,
      ereignis("a", "2026-01-25T08:00:00", { verbleib: "offen", wert: "Zurückgeholt" }),
    ]);
    expect(zurueck.verbleib).toBe("offen");
    expect(zurueck.link).toBeNull();
  });

  test("Eingangsdatum nur einmal korrigierbar, nicht in der Zukunft", () => {
    const s = stand(eintrag("a", "2026-01-24T08:15:00"), []);
    expect(() => ereignisPruefen(s, "eingangsdatum", "2026-01-23")).not.toThrow();
    expect(() => ereignisPruefen(s, "eingangsdatum", "2099-01-01")).toThrow(Briefkastenfehler);
    expect(() => ereignisPruefen(s, "eingangsdatum", "2026-01-24")).toThrow(Briefkastenfehler);
    const korrigiert = stand(eintrag("a", "2026-01-24T08:15:00"), [
      ereignis("a", "2026-01-24T09:00:00", { art: "eingangsdatum", wert: "2026-01-23" }),
    ]);
    expect(() => ereignisPruefen(korrigiert, "eingangsdatum", "2026-01-22")).toThrow(
      "schon einmal korrigiert",
    );
  });

  test("Was kam am 24.01.? Datum, Suche im Volltext, Gesellschaft", () => {
    const liste = [
      stand(eintrag("a", "2026-01-24T08:15:00", { volltext: "Rechnung Malerbetrieb" }), []),
      stand(eintrag("b", "2026-01-24T11:00:00", { gesellschaftId: "auvero" }), []),
      stand(eintrag("c", "2026-01-25T08:00:00", { absender: "Finanzamt Ulm" }), []),
    ];
    expect(briefkastenFiltern(liste, { datum: "2026-01-24" }).map((s) => s.eintrag.id)).toEqual([
      "b",
      "a",
    ]);
    expect(briefkastenFiltern(liste, { suche: "maler" }).map((s) => s.eintrag.id)).toEqual(["a"]);
    expect(briefkastenFiltern(liste, { suche: "finanzamt" }).map((s) => s.eintrag.id)).toEqual([
      "c",
    ]);
    expect(briefkastenFiltern(liste, { gesellschaft: "auvero" }).map((s) => s.eintrag.id)).toEqual([
      "b",
    ]);
  });

  test("Fundstelle im Volltext", () => {
    expect(
      fundstelle("Sehr geehrte Damen und Herren, anbei die Rechnung Nr. 117.", "rechnung", 20),
    ).toBe("… anbei die Rechnung Nr. 117.");
    expect(fundstelle(null, "x")).toBeNull();
  });
});

describe("Verbleib beim Archivieren und Zurückholen", () => {
  const v = (n: number, verbleib: Briefkastenereignis["verbleib"], link: string | null = null) =>
    ({
      id: `v${n}`,
      briefkastenId: "a",
      art: "verbleib",
      wert: null,
      verbleib,
      link,
      am: `2026-12-1${n}T10:00:00Z`,
      von: null,
    }) satisfies Briefkastenereignis;
  const e = eintrag("a", "2026-12-08T09:00:00Z");

  test("nur ein offener Eintrag wird archiviert, ein echtes Ziel bleibt", () => {
    expect(verbleibBeimArchivieren(stand(e, []))).toBe("archiviert");
    expect(verbleibBeimArchivieren(stand(e, [v(1, "ablage")]))).toBeNull();
  });

  test("Zurückholen nimmt den Verbleib vor dem Archivieren", () => {
    expect(verbleibBeimZurueckholen(stand(e, [v(1, "archiviert")]), false)).toEqual({
      verbleib: "offen",
      link: null,
    });
    expect(
      verbleibBeimZurueckholen(stand(e, [v(1, "qonto", "Q-1"), v(2, "archiviert")]), false),
    ).toEqual({ verbleib: "qonto", link: "Q-1" });
  });

  test("endende Übergabe → offen, sonst nichts", () => {
    expect(verbleibBeimZurueckholen(stand(e, [v(1, "qonto")]), true)?.verbleib).toBe("offen");
    expect(verbleibBeimZurueckholen(stand(e, [v(1, "ablage")]), false)).toBeNull();
    expect(verbleibBeimZurueckholen(stand(e, []), true)).toBeNull();
  });
});

describe("Dublette über die Prüfsumme", () => {
  const a = eintrag("a", "2026-12-01T09:00:00Z", { pruefsumme: "abc" });
  const b = eintrag("b", "2026-12-09T09:00:00Z", {
    pruefsumme: "abc",
    gesellschaftId: "gt_projekt",
  });
  const c = eintrag("c", "2027-01-20T09:00:00Z", { pruefsumme: "abc" });
  const ohne = eintrag("d", "2026-12-10T09:00:00Z");

  test("späterer Scan zeigt auf den ersten, der erste warnt nicht", () => {
    expect(dubletteVon(b, [a, b, c])?.id).toBe("a");
    expect(dubletteVon(a, [a, b, c])).toBeNull();
  });

  test("nur innerhalb von 30 Tagen, nur mit Prüfsumme", () => {
    expect(dubletteVon(c, [a, c])).toBeNull(); // 50 Tage
    expect(dubletteVon(c, [a, b, c])).toBeNull(); // b: 42 Tage
    expect(dubletteVon(ohne, [a, ohne])).toBeNull();
  });
});
