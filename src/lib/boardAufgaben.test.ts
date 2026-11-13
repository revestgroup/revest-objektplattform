import { describe, expect, test } from "bun:test";

import { aufgabeAlsKarte, karteAlsAufgabe } from "./boardAufgaben";
import { istListenaufgabe } from "./aufgaben";
import { MOCK_BACKOFFICE } from "./mockBackoffice";

describe("Board auf Aufgaben", () => {
  test("jede Beispielkarte hin und zurück ohne Verlust (Vorschau ausgenommen)", () => {
    for (const k of MOCK_BACKOFFICE) {
      const a = karteAlsAufgabe(k);
      const zurueck = aufgabeAlsKarte(a, k.datei?.vorschau ?? null);
      expect(zurueck).toEqual({
        ...k,
        zustaendig: k.zustaendig ?? "backoffice",
        datei: k.datei ? { ...k.datei, vorschau: k.datei.vorschau ?? null } : null,
      });
      expect(istListenaufgabe(a)).toBe(false);
    }
  });
  test("Felder der Aufgabe: Status, Art, Gesellschaft, erledigt", () => {
    const k = {
      ...MOCK_BACKOFFICE[0],
      spalte: "erledigt" as const,
      art: "rechnung" as const,
      gesellschaft: "Revest Projekt",
    };
    const a = karteAlsAufgabe(k);
    expect(a).toMatchObject({
      status: "erledigt",
      art: "beleg",
      gesellschaftId: "revest_projekt",
      zustaendig: "backoffice",
    });
    expect(a.erledigtAm).not.toBeNull();
    expect(a.karte?.datei?.vorschau ?? null).toBeNull();
  });
});
