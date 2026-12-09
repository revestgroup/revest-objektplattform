import { describe, expect, test } from "bun:test";

import { STANDARD_ROUTINEN } from "../routine";
import { punkteAusRoutinen, routinenAusPunkten } from "./routine";

describe("Routinen ↔ Zeilen", () => {
  test("hin und zurück ergibt dieselbe Routine, Reihenfolge bleibt", () => {
    const zeilen = punkteAusRoutinen(STANDARD_ROUTINEN);
    expect(zeilen.length).toBe(STANDARD_ROUTINEN.tag.length + STANDARD_ROUTINEN.woche.length);
    expect(routinenAusPunkten([...zeilen].reverse())).toEqual(STANDARD_ROUTINEN);
  });
  test("Wochenpunkte tragen ihre Art", () => {
    const zeilen = punkteAusRoutinen(STANDARD_ROUTINEN);
    expect(zeilen.filter((z) => z.art === "woche").every((z) => z.wochentag !== undefined)).toBe(
      true,
    );
  });
});
