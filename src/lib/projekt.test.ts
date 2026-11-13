import { describe, expect, test } from "bun:test";

import { MOCK_OBJEKTE } from "./mockDaten";
import type { Einheit, Objekt } from "./objekte";
import { projektphase, uebergabestand, verkaufAusAltstand, verkaufsstandVon } from "./projekt";
import { mitUmmeldungen } from "./ummeldungen";

const basis: Objekt = {
  ...MOCK_OBJEKTE.find((o) => o.stufe === "angekauft")!,
  objektart: "etw",
  besitzuebergangAm: null,
  ummeldungen: null,
  sanierung: [],
  einheiten: [],
  nachberechnung: [],
};
const HEUTE = "2026-11-14";
const we = (t: Partial<Einheit>) =>
  ({ id: "we1", status: "geplant", verkauftAm: null, uebergabeAm: null, ...t }) as Einheit;

describe("Projektphase", () => {
  test("Übergabe, solange Besitzübergang oder Liste offen", () => {
    expect(projektphase(basis)).toBe("uebergabe");
    const mit = mitUmmeldungen({ ...basis, besitzuebergangAm: "2026-10-01" });
    expect(projektphase(mit)).toBe("uebergabe");
  });
  const fertig = (o: Objekt) => {
    const m = mitUmmeldungen({ ...o, besitzuebergangAm: "2026-10-01" });
    return {
      ...m,
      ummeldungen: m.ummeldungen!.map((u) => ({ ...u, status: "bestaetigt" as const })),
    };
  };
  test("dann Sanierung, Verkauf, Abschluss", () => {
    const s = fertig({
      ...basis,
      sanierung: [{ status: "laufend" } as never],
      einheiten: [we({})],
    });
    expect(projektphase(s)).toBe("sanierung");
    const v = { ...s, sanierung: [] };
    expect(projektphase(v)).toBe("verkauf");
    expect(projektphase({ ...v, einheiten: [we({ verkaufsstatus: "uebergeben" })] })).toBe(
      "abschluss",
    );
  });
});

describe("Übergabe je Einheit", () => {
  test("offen, Termin, übergeben, abgerechnet", () => {
    expect(uebergabestand(basis, we({}), HEUTE)).toBe("offen");
    expect(uebergabestand(basis, we({ uebergabeAm: "2026-12-01" }), HEUTE)).toBe("termin");
    expect(uebergabestand(basis, we({ uebergabeAm: "2026-11-01" }), HEUTE)).toBe("uebergeben");
    const o = {
      ...basis,
      nachberechnung: [{ seite: "verkauf", einheitId: "we1", status: "bezahlt" } as never],
    };
    expect(uebergabestand(o, we({ verkaufsstatus: "uebergeben" }), HEUTE)).toBe("abgerechnet");
  });
  test("Verkaufsstand älterer Einheiten", () => {
    expect(verkaufsstandVon(we({ verkauftAm: "2026-10-01" }), HEUTE)).toBe("beurkundet");
    expect(
      verkaufsstandVon(we({ verkauftAm: "2026-10-01", uebergabeAm: "2026-11-01" }), HEUTE),
    ).toBe("uebergeben");
    expect(verkaufsstandVon(we({ status: "reserviert" }), HEUTE)).toBe("reserviert");
  });
});

describe("Verkauf aus älteren Ständen", () => {
  test("Käufer wird Kontakt, Preis wird Ist, nur einmal", () => {
    const o: Objekt = {
      ...basis,
      kontakte: [],
      einheiten: [
        we({
          verkauftAm: "2026-08-21",
          kaeufer: "M. Muster",
          kaeuferKontakt: "m@beispiel.de",
          verkaufspreis: 250000,
        }),
      ],
    };
    const n = verkaufAusAltstand(o);
    expect(n.kontakte).toEqual([
      expect.objectContaining({
        rolle: "kaeufer",
        name: "M. Muster",
        email: "m@beispiel.de",
        einheitId: "we1",
      }),
    ]);
    expect(n.einheiten[0]).toMatchObject({
      verkaufspreisIst: 250000,
      verkaufsstatus: "beurkundet",
    });
    expect(verkaufAusAltstand(n)).toBe(n);
  });
});
