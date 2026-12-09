import { describe, expect, test } from "bun:test";

import { MOCK_OBJEKTE } from "./mockDaten";
import {
  NODEAL_WAHL,
  ankaufsstandEinfrieren,
  inMonaten,
  einzelEinheit,
  inPipeline,
  istEinzelobjekt,
  naechsterSchrittStand,
  schrittRot,
  wiedervorlagenFaellig,
  type Objekt,
} from "./objekte";

const basis: Objekt = { ...MOCK_OBJEKTE[0], stufe: "qualifiziert" };
const jetzt = new Date(2026, 10, 13, 10, 0);

describe("naechsterSchrittStand", () => {
  test("fehlt, überfällig, heute, geplant", () => {
    expect(naechsterSchrittStand({ ...basis, naechsterSchritt: null }, jetzt)).toBe("fehlt");
    expect(
      naechsterSchrittStand(
        { ...basis, naechsterSchritt: "Anrufen", naechsterSchrittAm: null },
        jetzt,
      ),
    ).toBe("fehlt");
    const mit = { ...basis, naechsterSchritt: "Anrufen" };
    expect(naechsterSchrittStand({ ...mit, naechsterSchrittAm: "2026-11-12" }, jetzt)).toBe(
      "ueberfaellig",
    );
    expect(naechsterSchrittStand({ ...mit, naechsterSchrittAm: "2026-11-13" }, jetzt)).toBe(
      "heute",
    );
    expect(naechsterSchrittStand({ ...mit, naechsterSchrittAm: "2026-11-20" }, jetzt)).toBe(
      "geplant",
    );
  });
  test("Ablage braucht keinen Schritt, rot nur bei fehlt/überfällig", () => {
    expect(naechsterSchrittStand({ ...basis, stufe: "abgesagt" }, jetzt)).toBeNull();
    expect(schrittRot({ ...basis, stufe: "watchlist" }, jetzt)).toBe(false);
    expect(schrittRot({ ...basis, naechsterSchritt: null }, jetzt)).toBe(true);
    expect(
      schrittRot({ ...basis, naechsterSchritt: "x", naechsterSchrittAm: "2026-11-13" }, jetzt),
    ).toBe(false);
  });
});

describe("ankaufsstandEinfrieren", () => {
  test("einmal einfrieren, danach unverändert", () => {
    const o = { ...basis, kaufpreis: 300_000 };
    const st = ankaufsstandEinfrieren(o, jetzt);
    expect(st).toHaveLength(1);
    expect(st[0]).toMatchObject({ art: "ankauf", daten: { kaufpreis: 300_000 } });
    expect(st[0].eingefrorenAm).toBe(jetzt.toISOString());
    const nochmal = ankaufsstandEinfrieren({ ...o, kaufpreis: 1, kalkulationStaende: st });
    expect(nochmal).toBe(st);
  });
});

describe("Watchlist (N12)", () => {
  test("Wiedervorlage in 1 · 3 · 6 Monaten", () => {
    expect(inMonaten(1, jetzt)).toBe("2026-12-13");
    expect(inMonaten(3, jetzt)).toBe("2027-02-13");
    expect(inMonaten(6, jetzt)).toBe("2027-05-13");
  });
  test("fällig nur auf der Watchlist, heute oder früher, nicht archiviert", () => {
    const w = { ...basis, stufe: "watchlist" as const };
    const liste = [
      { ...w, id: "a", wiedervorlageAm: "2026-11-13" },
      { ...w, id: "b", wiedervorlageAm: "2026-11-01" },
      { ...w, id: "c", wiedervorlageAm: "2026-11-14" },
      { ...w, id: "d", wiedervorlageAm: null },
      { ...w, id: "e", wiedervorlageAm: "2026-11-01", archiviertAm: "2026-11-02" },
      { ...basis, id: "f", wiedervorlageAm: "2026-11-01" },
    ];
    expect(wiedervorlagenFaellig(liste, jetzt).map((o) => o.id)).toEqual(["a", "b"]);
  });
  test("No-Deal-Auswahl: sieben Gründe, Watchlist und Unqualifiziert dabei", () => {
    const ids = NODEAL_WAHL.map(([g]) => g);
    expect(ids).toHaveLength(7);
    expect(ids).toContain("watchlist");
    expect(ids).toContain("unqualifiziert");
  });
});

describe("Gekauft in der Pipeline (N15)", () => {
  test("nur die letzten 30 Tage", () => {
    const g = { ...basis, stufe: "angekauft" as const };
    expect(inPipeline({ ...g, angekauftAm: "2026-10-20" }, jetzt)).toBe(true);
    expect(inPipeline({ ...g, angekauftAm: "2026-10-01" }, jetzt)).toBe(false);
    expect(inPipeline({ ...basis, angekauftAm: "2020-01-01" }, jetzt)).toBe(true);
  });
});

describe("Einzelobjekt (N16)", () => {
  test("ETW und EFH ohne Paket mit höchstens einer Einheit", () => {
    expect(istEinzelobjekt({ ...basis, objektart: "etw", paket: false, einheiten: [] })).toBe(true);
    expect(istEinzelobjekt({ ...basis, objektart: "efh", paket: false, einheiten: [] })).toBe(true);
    expect(istEinzelobjekt({ ...basis, objektart: "mfh", einheiten: [] })).toBe(false);
    const e = einzelEinheit({ ...basis, objektart: "etw" }, 300_000);
    expect(istEinzelobjekt({ ...basis, objektart: "etw", paket: true, einheiten: [] })).toBe(false);
    expect(istEinzelobjekt({ ...basis, objektart: "etw", einheiten: [e, { ...e, id: "x" }] })).toBe(
      false,
    );
  });
  test("die eine Einheit trägt Soll und Stand frei", () => {
    const e = einzelEinheit({ ...basis, objektart: "efh", wohnflaeche: 120 }, 450_000);
    expect(e.bezeichnung).toBe("Haus");
    expect(e.verkaufspreis).toBe(450_000);
    expect(e.wohnflaeche).toBe(120);
    expect(e.verkaufsstatus).toBe("frei");
  });
});
