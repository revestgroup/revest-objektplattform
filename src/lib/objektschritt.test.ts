import { describe, expect, test } from "bun:test";

import { MOCK_OBJEKTE } from "./mockDaten";
import { ankaufsstandEinfrieren, naechsterSchrittStand, schrittRot, type Objekt } from "./objekte";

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
