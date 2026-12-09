import { describe, expect, test } from "bun:test";

import { ANLEITUNG_PRUEFPUNKT, ANLEITUNG_UMMELDUNG, ANLEITUNG_UNTERLAGE } from "./anleitungen";
import { MOCK_OBJEKTE } from "./mockDaten";
import { UNTERLAGEN, pruefpunkteFuer } from "./pruefung";
import { UMMELDEARTEN } from "./ummeldungen";

describe("Anleitungen", () => {
  test("jede Unterlage hat eine Anleitung", () => {
    for (const u of UNTERLAGEN) expect(ANLEITUNG_UNTERLAGE[u.id]?.length ?? 0).toBeGreaterThan(20);
  });

  test("jeder Prüfpunkt hat eine Anleitung (WEG = alle Punkte)", () => {
    const weg = { ...MOCK_OBJEKTE.find((o) => o.objektart === "etw")! };
    const punkte = pruefpunkteFuer(weg);
    expect(punkte.length).toBe(8);
    for (const p of punkte) expect(ANLEITUNG_PRUEFPUNKT[p.id]?.length ?? 0).toBeGreaterThan(20);
  });

  test("jede Um-/Abmeldung hat eine Anleitung", () => {
    for (const a of UMMELDEARTEN) expect(ANLEITUNG_UMMELDUNG[a.art].length).toBeGreaterThan(20);
  });
});
