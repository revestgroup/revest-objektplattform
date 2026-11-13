import { describe, expect, test } from "bun:test";

import {
  aufgabeAlsFrage,
  aufgabeAlsSprintpunkt,
  aufgabeAusAltstand,
  cockpitUebernehmen,
  istListenaufgabe,
  uhrzeitVonBis,
  type Aufgabe,
} from "./aufgaben";
import type { Frage, Sprintpunkt } from "./cockpit";

const basis: Aufgabe = {
  id: "a1",
  titel: "Besichtigung",
  beschreibung: null,
  objektId: "obj-1",
  art: "besichtigung",
  dringlichkeit: "normal",
  faelligAm: new Date(2026, 10, 14).toISOString(),
  erledigtAm: null,
  angelegtAm: "2026-11-01T00:00:00.000Z",
};

describe("Zeitblock → Beginn/Ende", () => {
  test("alter Stand wird umgestellt", () => {
    const a = aufgabeAusAltstand({ ...basis, zeitblock: { von: "08:30", bis: "09:15" } });
    expect(a.beginn).toBe("2026-11-14T08:30");
    expect(a.ende).toBe("2026-11-14T09:15");
    expect(a.zeitblock).toBeUndefined();
    expect(uhrzeitVonBis(a)).toEqual({ von: "08:30", bis: "09:15" });
  });
  test("mehrtägig: keine Uhrzeit von–bis", () => {
    expect(uhrzeitVonBis({ beginn: "2026-11-14T08:00", ende: "2026-11-15T09:00" })).toBeNull();
  });
});

describe("Übernahme aus dem Cockpit", () => {
  const p: Sprintpunkt = {
    id: "spr-1",
    bereich: "Ankauf",
    titel: "Touren",
    von: "2026-11-14T09:00",
    bis: "2026-11-14T12:00",
  };
  const f: Frage = {
    id: "frg-1",
    text: "Rechnung freigeben?",
    gestelltAm: "2026-11-12T10:00:00.000Z",
    von: "backoffice",
    bezug: { art: "karte", id: "bo-1", titel: "Rechnung" },
    objektId: null,
    antworten: ["Ja", "Nein"],
    antwort: "Ja",
    beantwortetAm: "2026-11-12T11:00:00.000Z",
  };
  test("einmal, gleiche IDs, keine Dubletten", () => {
    const nach = cockpitUebernehmen([basis], { sprintpunkte: [p], fragen: [f] });
    expect(nach.map((a) => a.id)).toEqual(["a1", "spr-1", "frg-1"]);
    expect(cockpitUebernehmen(nach, { sprintpunkte: [p], fragen: [f] })).toBe(nach);
    const [, sp, fr] = nach;
    expect(istListenaufgabe(sp)).toBe(false);
    expect(istListenaufgabe(fr)).toBe(false);
    expect(istListenaufgabe(basis)).toBe(true);
    expect(aufgabeAlsSprintpunkt(sp)).toEqual(p);
    expect(aufgabeAlsFrage(fr)).toEqual(f);
  });
});
