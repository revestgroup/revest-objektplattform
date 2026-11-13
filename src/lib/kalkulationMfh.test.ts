import { describe, expect, test } from "bun:test";

import { STANDARD_VORGABEN } from "./kalkulationEtw";
import {
  STANDARD_MFH_VORGABEN,
  alsEinheiten,
  berechneMfh,
  haeuserVon,
  hatMfhKalkulation,
  mfhEingabe,
  mfhKatalogSumme,
  type MfhEinheit,
} from "./kalkulationMfh";
import { MOCK_OBJEKTE } from "./mockDaten";
import type { Objekt } from "./objekte";

/** Excel „Einheiten“ (Kasernstr. 8 + 10). */
const E: [string, string, "wohnung" | "gewerbe", number, number, number, number][] = [
  ["EG links", "Kasernstr. 8", "wohnung", 51, 3999, 740, 1000],
  ["1.OG links", "Kasernstr. 8", "wohnung", 76, 3500, 680, 800],
  ["2.OG links", "Kasernstr. 8", "wohnung", 76, 3900, 1080, 1500],
  ["DG links", "Kasernstr. 8", "wohnung", 63, 3999, 980, 1000],
  ["Gewerbe EG rechts", "Kasernstr. 10", "gewerbe", 69.49, 3000, 700, 850],
  ["1.OG rechts", "Kasernstr. 10", "wohnung", 76.04, 3999, 1030, 1500],
  ["2.OG rechts", "Kasernstr. 10", "wohnung", 76.04, 3500, 686, 800],
  ["DG rechts", "Kasernstr. 10", "wohnung", 64.53, 3999, 900, 1000],
];
const einheiten: MfhEinheit[] = E.map(([lage, haus, typ, flaeche, vkQm, nkmIst, nkmNeu], i) => ({
  id: `we${i + 1}`,
  lage,
  haus,
  typ,
  status: "",
  flaeche,
  vkQm,
  sanierung: 0,
  nkmIst,
  nkmNeu,
}));

const objekt = (nk: [number, number, number]): Objekt => ({
  ...MOCK_OBJEKTE.find((o) => o.objektart === "mfh")!,
  bundesland: "BY",
  maklerprovision: null,
  kalkulationMfh: {
    einheiten,
    angebote: { "Kasernstr. 8": 750_000, "Kasernstr. 10": 750_000 },
    grestProzent: nk[0],
    notarProzent: nk[1],
    maklerProzent: nk[2],
    sanierungAllgemein: 10_000,
    vertriebProzent: 0,
    ruecklagen: 40_000,
    puffer: 15_000,
    ekQuoteProzent: 10,
    zinsProzent: 5.8,
    laufzeitMonate: 12,
    mietanteilProzent: 50,
    zielmargeProzent: 20,
  },
});

describe("Kalkulation MFH: Prüfwerte aus Timos Excel (NK pauschal 10 %)", () => {
  const r = berechneMfh(mfhEingabe(objekt([3.5, 2, 4.5]), STANDARD_MFH_VORGABEN));

  test("Objekt und Erlös", () => {
    expect(r.flaeche).toBeCloseTo(552.1, 6);
    expect(r.erloes).toBeCloseTo(2_055_035.43, 2);
    expect(r.nkmIstPa).toBe(81_552);
    expect(r.nkmNeuPa).toBe(101_400);
    expect(r.mieteWaehrendAbverkauf).toBe(40_776);
  });

  test("Maximaler Kaufpreis und Ergebnis bei Zielmarge", () => {
    expect(r.maxKaufpreis).toBeCloseTo(1_398_368.219, 2);
    const b = r.beiZielmarge;
    expect(b.nebenkosten).toBeCloseTo(139_836.8219, 2);
    expect(b.gik).toBeCloseTo(1_563_205.041, 2);
    expect(b.finanzierung).toBeCloseTo(40_823.30313, 2);
    expect(b.gesamtkosten).toBeCloseTo(1_644_028.344, 2);
    expect(b.gewinn).toBeCloseTo(411_007.086, 2);
    expect(b.margeErloes!).toBeCloseTo(0.2, 9);
    expect(b.margeGik!).toBeCloseTo(0.262925896, 8);
    expect(b.ekRendite!).toBeCloseTo(2.62925896, 7);
    expect(b.preisJeQm!).toBeCloseTo(2532.816915, 5);
    expect(b.faktorIst!).toBeCloseTo(17.14695187, 7);
  });

  test("Kaufpreis je Haus anteilig nach Verkaufserlös", () => {
    const nr10 = r.haeuser.find((h) => h.haus === "Kasernstr. 10")!;
    const nr8 = r.haeuser.find((h) => h.haus === "Kasernstr. 8")!;
    expect(nr10.max).toBeCloseTo(705_465.9169, 2);
    expect(nr8.max).toBeCloseTo(692_902.302, 2);
    expect(nr10.differenz).toBeCloseTo(-44_534.08307, 2);
    expect(r.angebot).toBe(1_500_000);
    expect(r.spielraum).toBeCloseTo(1_398_368.219 - 1_500_000, 2);
  });
});

describe("Kalkulation MFH: Entwurf (NK einzeln 3,5 + 2 + 3,57 %)", () => {
  const r = berechneMfh(mfhEingabe(objekt([3.5, 2, 3.57]), STANDARD_MFH_VORGABEN));
  test("Nebenkosten einzeln, Gewinn bei Zielmarge bleibt 20 %", () => {
    expect(r.nkSatz).toBeCloseTo(0.0907, 10);
    const R = 1_398_368.219 * 1.1; // Residual ist vom NK-Satz unabhängig
    expect(r.maxKaufpreis).toBeCloseTo(R / 1.0907, 1);
    expect(r.beiZielmarge.margeErloes!).toBeCloseTo(0.2, 9);
  });
  test("Zum Angebot: 1,5 Mio liegen über dem Max.", () => {
    expect(r.zumAngebot.kaufpreis).toBe(1_500_000);
    expect(r.zumAngebot.gewinn).toBeLessThan(r.beiZielmarge.gewinn);
  });
});

describe("Rendite-Check je Einheit", () => {
  const r = berechneMfh(mfhEingabe(objekt([3.5, 2, 4.5]), STANDARD_MFH_VORGABEN));
  test("Wohnung gegen Zielrendite Käufer 3,5 %, Gewerbe gegen eigene 5 %", () => {
    const we1 = r.einheiten[0];
    expect(we1.preis).toBe(203_949);
    expect(we1.preisBeiZielrendite).toBeCloseTo((1000 * 12) / 0.035, 6);
    expect(we1.check).toBeGreaterThan(0);
    const gew = r.einheiten.find((x) => x.typ === "gewerbe")!;
    expect(gew.preisBeiZielrendite).toBeCloseTo((850 * 12) / 0.05, 6);
    expect(gew.check).toBeCloseTo((850 * 12) / 0.05 - 208_470, 6);
    expect(we1.renditeIst!).toBeCloseTo(0.04354029684, 9);
  });
});

describe("Drumherum", () => {
  test("gilt für MFH und Wohn-/Geschäftshaus", () => {
    expect(hatMfhKalkulation({ objektart: "mfh" })).toBe(true);
    expect(hatMfhKalkulation({ objektart: "whg_geschaeftshaus" })).toBe(true);
    expect(hatMfhKalkulation({ objektart: "efh" })).toBe(false);
  });
  test("ohne Hausangabe: das Objekt selbst; Angebot = Kaufpreis", () => {
    const o: Objekt = {
      ...objekt([3.5, 2, 4.5]),
      kaufpreis: 900_000,
      kalkulationMfh: { einheiten: einheiten.map((x) => ({ ...x, haus: "" })) },
    };
    expect(haeuserVon(o.kalkulationMfh!.einheiten!, o.strasse)).toEqual([o.strasse]);
    expect(mfhEingabe(o, STANDARD_MFH_VORGABEN).angebote).toEqual([
      { haus: o.strasse, preis: 900_000 },
    ]);
    expect(berechneMfh(mfhEingabe(o, STANDARD_MFH_VORGABEN)).haeuser[0].anteil).toBe(1);
  });
  test("Katalog: Flächenposition × Gesamtfläche, Haus-Gewerk dabei", () => {
    const s = mfhKatalogSumme(
      { katalog: { komplette_elektriksanierung: 1, gegensprechanlage: 1 } },
      STANDARD_VORGABEN,
      552.1,
    );
    expect(s.jeGewerk.treppenhaus_gemeinschaft).toBe(3500);
    expect(s.gesamt).toBeCloseTo(3500 + s.jeGewerk.elektrik, 6);
    expect(s.jeGewerk.elektrik).toBeGreaterThan(0);
  });
  test("Als Einheiten anlegen: ergänzt, nichts gelöscht", () => {
    const o: Objekt = {
      ...objekt([3.5, 2, 4.5]),
      einheiten: [
        {
          id: "alt",
          bezeichnung: "EG links",
          geschoss: "EG",
          wohnflaeche: 50,
          zimmer: 2,
          kaltmiete: null,
          status: "geplant",
          kaeufer: null,
          kaeuferKontakt: null,
          verkaufspreis: null,
          verkauftAm: null,
        },
        {
          id: "bleibt",
          bezeichnung: "Keller",
          geschoss: "",
          wohnflaeche: 0,
          zimmer: 0,
          kaltmiete: null,
          status: "geplant",
          kaeufer: null,
          kaeuferKontakt: null,
          verkaufspreis: null,
          verkauftAm: null,
        },
      ],
    };
    let n = 0;
    const liste = alsEinheiten(o, einheiten, () => `neu${++n}`);
    expect(liste).toHaveLength(9);
    expect(liste[0]).toMatchObject({
      id: "alt",
      geschoss: "EG",
      wohnflaeche: 51,
      haus: "Kasernstr. 8",
      verkaufspreis: 203_949,
      nkmNeu: 1000,
    });
    expect(liste.find((e) => e.id === "bleibt")).toBeTruthy();
    expect(liste.find((e) => e.bezeichnung === "Gewerbe EG rechts")?.nutzung).toBe("gewerbe");
  });
});

describe("Anbindung: Zahlen und Abschluss nehmen die MFH-Kalkulation", () => {
  test("Soll zum Kaufpreis, Erlös und Miete aus der Kalkulation", async () => {
    const { sollAusStand, aktuelleDaten } = await import("./zahlen");
    const { sollWerte } = await import("./projektabschluss");
    const { mfhSoll } = await import("./kalkulationMfh");
    const o: Objekt = { ...objekt([3.5, 2, 4.5]), kaufpreis: 1_398_368.219, einheiten: [] };
    const s = mfhSoll(o, o.kalkulationMfh, o.kaufpreis);
    expect(s.gik).toBeCloseTo(1_563_205.041, 2);
    expect(s.gewinn).toBeCloseTo(411_007.086, 2);
    const z = sollAusStand(o, aktuelleDaten(o), STANDARD_VORGABEN, "aktuell");
    expect(z.erloes).toBeCloseTo(2_055_035.43, 2);
    expect(z.miete).toBe(40_776);
    expect(z.positionen.map((p) => p.id)).toContain("sanierung.allgemein");
    const summeKosten = z.positionen.reduce((x, p) => x + p.soll, 0);
    // Erlös − Kosten + Miete = Gewinn der Kalkulation
    expect(z.erloes - summeKosten + z.miete).toBeCloseTo(411_007.086, 2);
    const a = sollWerte(o, STANDARD_VORGABEN);
    expect(a.quelle).toBe("Kalkulation MFH");
    expect(a.verkauf).toBeCloseTo(2_055_035.43, 2);
  });
});
