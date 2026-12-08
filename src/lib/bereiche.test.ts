import { describe, expect, test } from "bun:test";

import { ALLE_BEREICHE, bereichFuerPfad, freigegeben, pfadErlaubt, startpfad } from "./bereiche";

describe("Bereiche freigeben", () => {
  test("ohne Wahl: lokal alles, in Supabase nur Umgestelltes", () => {
    expect(freigegeben(null, "local")).toEqual(ALLE_BEREICHE);
    expect(freigegeben(null, "supabase")).toEqual(["backoffice"]);
  });

  test("gespeicherte Wahl gilt nur für freigebbare Bereiche", () => {
    expect(freigegeben(["backoffice", "ankauf"], "supabase")).toEqual(["backoffice"]);
    expect(freigegeben(["ankauf", "kontakte"], "local")).toEqual(["ankauf", "kontakte"]);
    expect(freigegeben([], "supabase")).toEqual([]);
  });

  test("Pfade gehören zu ihrem Bereich, auch Umleitungen und Unterseiten", () => {
    expect(bereichFuerPfad("/dashboard")).toBe("cockpit");
    expect(bereichFuerPfad("/objekte")).toBe("ankauf");
    expect(bereichFuerPfad("/backoffice/")).toBe("backoffice");
    expect(bereichFuerPfad("/einstellungen")).toBeNull();
  });

  test("gesperrte Adressen sind nicht erreichbar, Einstellungen immer", () => {
    const frei = freigegeben(null, "supabase");
    expect(pfadErlaubt("/backoffice", frei)).toBe(true);
    expect(pfadErlaubt("/ankauf", frei)).toBe(false);
    expect(pfadErlaubt("/cockpit", frei)).toBe(false);
    expect(pfadErlaubt("/einstellungen", frei)).toBe(true);
    expect(pfadErlaubt("/", frei)).toBe(true);
    expect(pfadErlaubt("/gibt-es-nicht", frei)).toBe(true);
  });

  test("Startseite ist der erste freigegebene Bereich", () => {
    expect(startpfad(["backoffice"])).toBe("/backoffice");
    expect(startpfad(ALLE_BEREICHE)).toBe("/cockpit");
    expect(startpfad([])).toBe("/einstellungen");
  });
});
