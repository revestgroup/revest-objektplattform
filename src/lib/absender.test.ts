import { describe, expect, test } from "bun:test";

import { absenderErkennen } from "../../supabase/functions/_shared/absender";

const eigene = ["Revest Projekt GmbH", "GT Projekt GmbH", "Impera GmbH"];

describe("Absender aus dem PDF-Text (erfundene Briefe)", () => {
  test("Absenderzeile im Fenster ohne Rechtsform", () => {
    const brief = `Notare Dr. Winkler & Stelzer · Hauptstraße 1 · 89073 Ulm
Revest Projekt GmbH
Musterweg 12
89077 Ulm

Kaufvertrag UR-Nr. 1234/2026`;
    expect(absenderErkennen(brief, eigene)).toBe("Notare Dr. Winkler & Stelzer");
  });

  test("Absenderzeile mit Kommas", () => {
    expect(
      absenderErkennen(
        "Kanzlei Beispiel, Am Markt 3, 12345 Musterstadt\nRevest Projekt GmbH",
        eigene,
      ),
    ).toBe("Kanzlei Beispiel");
  });

  test("eigene Gesellschaft in der Fensterzeile zählt nicht", () => {
    expect(
      absenderErkennen("Revest Projekt GmbH · Musterweg 12 · 89077 Ulm\nHallo", eigene),
    ).toBeNull();
  });

  test("Rechtsform-Zeile, wenn keine Fensterzeile", () => {
    expect(absenderErkennen("Malerbetrieb Beispiel GmbH\nRechnung", eigene)).toBe(
      "Malerbetrieb Beispiel GmbH",
    );
  });

  test("Briefkopf oben mit Absenderwort", () => {
    const brief = `Stadt Musterhausen - Steueramt
Musterweg 1
12345 Musterhausen

Revest Projekt GmbH
Grundsteuerbescheid 2027`;
    expect(absenderErkennen(brief, eigene)).toBe("Stadt Musterhausen");
  });

  test("lieber leer als falsch", () => {
    expect(absenderErkennen("Sehr geehrte Damen und Herren,\nvielen Dank.", eigene)).toBeNull();
    expect(absenderErkennen("Telefon 0731 12345 · Fax 0731 12346 · 89073 Ulm", eigene)).toBeNull();
  });
});
