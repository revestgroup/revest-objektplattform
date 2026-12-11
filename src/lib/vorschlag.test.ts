import { describe, expect, test } from "bun:test";

import { artErkennen, rechnungErkennen } from "../../supabase/functions/_shared/vorschlag";
import { rechnungGelernt } from "./karte";
import type { Ablageregel } from "./gesellschaften";

/** Erfundene Notar-Kostenrechnung (wie ScanSnap-Text, zeilenweise). */
const kostenrechnung = `Notare Dr. Winkler & Stelzer - Hauptstrasse 1 - 89073 Ulm
Revest Projekt GmbH
Musterweg 12
89077 Ulm
Kostenrechnung Nr. 0000/2026
gemäß § 19 GNotKG
Gesamtbetrag 1.234,56 €
Bitte überweisen Sie den Betrag innerhalb von 14 Tagen.
IBAN DE00 1234 5678 9012 3456 78`;

describe("Rechnung erkennen (gewichtet)", () => {
  test("Kostenrechnung vom Notar", () => {
    const b = rechnungErkennen(kostenrechnung);
    expect(b.rechnung).toBe(true);
    expect(b.punkte).toBeGreaterThanOrEqual(6);
  });

  test("Rechnungswort nur im Dateinamen reicht", () => {
    expect(
      rechnungErkennen("Sehr geehrte Damen und Herren", "2026-12-01_Schlussrechnung.pdf").rechnung,
    ).toBe(true);
    expect(rechnungErkennen("", "Honorar_Architekt.pdf").rechnung).toBe(true);
  });

  test("Gutschrift und Mahnung sind Rechnung", () => {
    expect(artErkennen("Gutschrift Nr. 12\nBetrag 50,00 €")).toBe("rechnung");
    expect(artErkennen("Mahnung\nBitte zahlen Sie bis 31.12.2026")).toBe("rechnung");
  });

  test("Zahlungshinweise ohne Rechnungswort: erst ab drei", () => {
    expect(rechnungErkennen("zahlbar sofort").rechnung).toBe(false);
    expect(
      rechnungErkennen("Gesamtbetrag 99,00 €\nzahlbar bis 01.01.2027\nIBAN DE00 1111").rechnung,
    ).toBe(true);
  });

  test("Bescheid mit Zahlungshinweisen bleibt Behörde", () => {
    const bescheid = `Stadt Musterhausen - Steueramt
Grundsteuerbescheid 2027
zahlbar am 15.02.2027
IBAN DE00 9999 8888`;
    expect(artErkennen(bescheid)).toBe("behoerde");
  });

  test("Berechnung ist keine Rechnung", () => {
    expect(rechnungErkennen("Wohnflächenberechnung nach WoFlV").rechnung).toBe(false);
  });

  test("Vertrag und Brief", () => {
    expect(artErkennen("Kaufvertrag UR-Nr. 1/2026")).toBe("vertrag");
    expect(artErkennen("Sehr geehrte Damen und Herren,")).toBe("brief");
    expect(artErkennen("Hallo")).toBeNull();
  });
});

describe("Gelernt: Absender → Rechnung", () => {
  const regel: Ablageregel = {
    id: "r1",
    gesellschaftId: "revest_projekt",
    merkmalArt: "rechnung",
    merkmal: "Notare Dr. Winkler & Stelzer",
    ordnerId: null,
    ordnerPfad: "_Qonto",
    treffer: 1,
  };
  test("gleicher Absender wird erkannt, andere nicht", () => {
    expect(rechnungGelernt("Notare Dr. Winkler & Stelzer", [regel])).toBe(true);
    expect(rechnungGelernt("Stadt Musterhausen", [regel])).toBe(false);
    expect(rechnungGelernt(null, [regel])).toBe(false);
    expect(
      rechnungGelernt("Notare Dr. Winkler & Stelzer", [{ ...regel, merkmalArt: "absender" }]),
    ).toBe(false);
  });
});

describe("Gelernt gilt nicht gegen eindeutige Art", () => {
  test("Vertrag und Bescheid bleiben, Brief und Unbekannt werden Rechnung", async () => {
    const { gelerntGilt } = await import("../../supabase/functions/_shared/vorschlag");
    expect(gelerntGilt("vertrag")).toBe(false);
    expect(gelerntGilt("behoerde")).toBe(false);
    expect(gelerntGilt("brief")).toBe(true);
    expect(gelerntGilt(null)).toBe(true);
  });
});
