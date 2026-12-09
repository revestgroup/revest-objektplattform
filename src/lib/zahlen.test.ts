import { describe, expect, test } from "bun:test";

import type { Kostenbuchung } from "./kosten";
import { MOCK_OBJEKTE } from "./mockDaten";
import type { Einheit, Objekt } from "./objekte";
import {
  MIETE,
  buchungenVon,
  erloesPrognose,
  istJePosition,
  jeEinheit,
  zahlenRechnen,
  type Sollposition,
} from "./zahlen";

/** Entwurf „Projekt · Zahlen“ (Uhlandstraße 5): [id, gruppe, soll Ankauf, ist, abgeschlossen]. */
const POS: [string, Sollposition["gruppe"], number, number, boolean][] = [
  ["ankauf.kaufpreis", "ankauf", 185000, 185000, true],
  ["ankauf.grest", "ankauf", 9250, 9250, true],
  ["ankauf.notar", "ankauf", 3700, 3412, true],
  ["sanierung.ent", "sanierung", 400, 610, true],
  ["sanierung.elek", "sanierung", 4000, 4380, false],
  ["sanierung.hzg", "sanierung", 3500, 3500, true],
  ["sanierung.san", "sanierung", 9000, 6200, false],
  ["sanierung.wand", "sanierung", 6600, 2100, false],
  ["sanierung.bod", "sanierung", 3000, 0, false],
  ["sanierung.puf", "sanierung", 2500, 0, false],
  ["laufend.bew", "laufend", 400, 200, false],
  ["laufend.fin", "laufend", 6167, 2890, false],
  ["verkauf.ver", "verkauf", 0, 0, false],
];

describe("Zahlen ETW (Entwurf Uhlandstraße)", () => {
  const soll = {
    positionen: POS.map(([id, gruppe, s]) => ({ id, gruppe, titel: id, soll: s })),
    erloes: 285000,
    miete: 0,
  };
  const ist = Object.fromEntries(POS.map(([id, , , i]) => [id, i]));
  const fertig = Object.fromEntries(POS.filter((p) => p[4]).map(([id]) => [id, "2026-11-14"]));
  const r = zahlenRechnen(soll, ist, fertig);

  test("Kacheln", () => {
    expect(r.kostenSoll).toBe(233517);
    expect(r.gewinnSoll).toBe(51483);
    expect(r.kostenPrognose).toBe(233819);
    expect(r.gewinnPrognose).toBe(51181);
    expect(r.abweichung).toBe(-302);
    expect(r.kostenIst).toBe(217542);
    expect(Math.round(r.bezahltQuote! * 100)).toBe(93);
  });

  test("Gruppen und Zeilen", () => {
    const san = r.gruppen.find((g) => g.id === "sanierung")!;
    expect(san.soll).toBe(29000);
    expect(san.ist).toBe(16790);
    const elek = san.zeilen.find((z) => z.id === "sanierung.elek")!;
    expect([elek.prognose, elek.abweichung]).toEqual([4380, 380]);
    const sanit = san.zeilen.find((z) => z.id === "sanierung.san")!;
    expect(sanit.prognose).toBe(9000);
  });
});

describe("Zahlen MFH (Entwurf Kasernstraße)", () => {
  // [fläche, vk/m², ist-preis oder null, status]
  const E: [number, number, number | null, Einheit["verkaufsstatus"]][] = [
    [51, 3999, 205000, "uebergeben"],
    [76, 3500, 262000, "beurkundet"],
    [76, 3900, null, "reserviert"],
    [63, 3999, null, "frei"],
    [69.49, 3000, null, "frei"],
    [76.04, 3999, null, "frei"],
    [76.04, 3500, null, "frei"],
    [64.53, 3999, null, "frei"],
  ];
  const einheiten = E.map(
    ([fl, vk, ist, st], i) =>
      ({
        id: `we${i + 1}`,
        wohnflaeche: fl,
        vkQm: vk,
        verkaufspreis: null,
        verkaufspreisIst: ist,
        verkaufsstatus: st,
      }) as unknown as Einheit,
  );
  const kosten = 1500000 + 136050 + 10000 + 0 + 15000 + 40000 + 87435;
  const miete = 40776;

  test("Kosten anteilig nach Soll-Preis, Gewinn je Einheit", () => {
    const { zeilen, summe } = jeEinheit(einheiten, kosten - miete);
    const erlSoll = E.reduce((s, [fl, vk]) => s + fl * vk, 0);
    expect(summe.soll).toBeCloseTo(erlSoll, 6);
    expect(summe.kosten).toBeCloseTo(kosten - miete, 6);
    expect(summe.verkauft).toBe(2);
    expect(zeilen[0].ist).toBe(205000);
    expect(zeilen[0].kosten).toBeCloseTo(((kosten - miete) * 51 * 3999) / erlSoll, 6);
    expect(summe.gewinn).toBeCloseTo(summe.ist - (kosten - miete), 6);
  });

  test("Miete mindert die Kosten im Gewinn", () => {
    const r = zahlenRechnen(
      {
        positionen: [{ id: "ankauf.kaufpreis", gruppe: "ankauf", titel: "KP", soll: kosten }],
        erloes: 2_000_000,
        miete,
      },
      { "ankauf.kaufpreis": kosten, [MIETE]: 13592 },
      {},
    );
    expect(r.gewinnSoll).toBe(2_000_000 - kosten + miete);
    expect(r.miete.prognose).toBe(miete);
  });
});

describe("Ist aus Buchungen", () => {
  const o: Objekt = {
    ...MOCK_OBJEKTE[0],
    id: "o1",
    kuerzel: "UHL5",
    stufe: "angekauft",
    kaufpreis: 185000,
    sanierung: [],
  };
  const b = (t: Partial<Kostenbuchung>): Kostenbuchung => ({
    id: Math.random().toString(36),
    gesellschaftId: null,
    objektId: null,
    qontoId: null,
    datum: "2026-11-11",
    betrag: -100,
    empfaenger: "x",
    verwendungszweck: null,
    kostenstelle: null,
    kalkPosition: null,
    belegLink: null,
    herkunft: "hand",
    zugeordnetAm: null,
    ...t,
  });
  test("Kostenstelle = Kürzel, Ausgaben positiv, Miete als Einnahme, Kaufpreis ohne Buchung bezahlt", () => {
    const liste = [
      b({ kostenstelle: "uhl5", kalkPosition: "sanierung.elek", betrag: -1200 }),
      b({ objektId: "o1", kalkPosition: MIETE, betrag: 650 }),
      b({ kostenstelle: "ANDERS", kalkPosition: "sanierung.elek", betrag: -999 }),
    ];
    const eigene = buchungenVon(o, liste);
    expect(eigene).toHaveLength(2);
    expect(istJePosition(o, eigene)).toEqual({
      "sanierung.elek": 1200,
      [MIETE]: 650,
      "ankauf.kaufpreis": 185000,
    });
  });
  test("Gewerk ohne Buchung: Ist von Hand aus dem Reiter Sanierung", () => {
    const mit = {
      ...o,
      sanierung: [
        { gewerk: "elektro", tatsaechlich: 4000 },
        { gewerk: "maler", tatsaechlich: 900 },
      ] as never,
    };
    const ist = istJePosition(mit, [
      b({ objektId: "o1", kalkPosition: "sanierung.maler", betrag: -1000 }),
    ]);
    expect(ist["sanierung.elektro"]).toBe(4000);
    expect(ist["sanierung.maler"]).toBe(1000);
  });
  test("Erlös-Prognose mit tatsächlichen Preisen", () => {
    const mit = {
      ...o,
      einheiten: [
        { id: "a", verkaufspreis: 200000, verkaufspreisIst: 210000 },
        { id: "b", verkaufspreis: 100000, verkaufspreisIst: null },
      ] as unknown as Einheit[],
    };
    expect(erloesPrognose(mit, 300000)).toBe(310000);
  });
});
