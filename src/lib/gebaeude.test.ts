import { describe, expect, test } from "bun:test";

import type { Angebotseingang } from "./eingang";
import { adressVorschlaege, gebaeudeHistorie, historieText } from "./gebaeude";
import { MOCK_OBJEKTE } from "./mockDaten";
import type { Objekt } from "./objekte";

const basis = MOCK_OBJEKTE[0];
const objekt = (t: Partial<Objekt>): Objekt => ({ ...basis, verlauf: [], ...t });
const eingang = (t: Partial<Angebotseingang>): Angebotseingang =>
  ({
    id: "e1",
    strasse: "",
    plz: "89073",
    stadt: "Ulm",
    stadtteil: null,
    preis: null,
    eingangAm: "2026-01-05T00:00:00Z",
    status: "offen",
    grund: null,
    objektId: null,
    ...t,
  }) as Angebotseingang;

describe("Gebäude-Historie", () => {
  const abgesagt = objekt({
    id: "a",
    strasse: "Musterstr. 8",
    stufe: "abgesagt",
    absagegrundArt: "zu_teuer",
    angelegtAm: "2026-02-01T00:00:00Z",
    verlauf: [
      {
        id: "v",
        zeitpunkt: "2026-03-10T00:00:00Z",
        text: "Kein Deal",
        art: "status",
        stufe: "abgesagt",
      },
    ],
  });
  const frueher = eingang({
    id: "e1",
    strasse: "Musterstraße 8",
    eingangAm: "2025-11-02T00:00:00Z",
  });

  test("Schreibweisen gleich, Text wie im Entwurf", () => {
    const h = gebaeudeHistorie("musterstrasse 8", [abgesagt], [frueher])!;
    expect(h.anzahl).toBe(2);
    expect(historieText(h)).toBe(
      "Gebäude bekannt · 2 frühere Angebote · zuletzt abgesagt 03/2026 (Preis über unserem Limit)",
    );
  });
  test("ohne Hausnummer oder unbekannt: nichts; das Objekt selbst zählt nicht", () => {
    expect(gebaeudeHistorie("Musterstraße", [abgesagt], [])).toBeNull();
    expect(gebaeudeHistorie("Andere Str. 1", [abgesagt], [frueher])).toBeNull();
    expect(gebaeudeHistorie("Musterstr. 8", [abgesagt], [], "a")).toBeNull();
  });
  test("Angebot, das zum Objekt wurde, zählt einmal", () => {
    const h = gebaeudeHistorie("Musterstr. 8", [abgesagt], [{ ...frueher, objektId: "a" }])!;
    expect(h.anzahl).toBe(1);
  });
});

describe("Adressvorschläge", () => {
  test("Anfang der Straße, ohne Dubletten, mit Koordinate aus dem Objekt", () => {
    const o = objekt({ id: "a", strasse: "Musterstr. 8", plz: "89073", laenge: 10, breite: 48 });
    const v = adressVorschlaege(
      "Musterstraße",
      [o],
      [eingang({ strasse: "Musterstraße 8" }), eingang({ id: "e2", strasse: "Musterstraße 10" })],
    );
    expect(v.map((x) => x.strasse)).toEqual(["Musterstr. 8", "Musterstraße 10"]);
    expect(v[0]).toMatchObject({ laenge: 10, breite: 48, quelle: "objekt" });
    expect(adressVorschlaege("Mu", [o], [])).toEqual([]);
  });
});
