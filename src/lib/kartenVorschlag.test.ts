import { describe, expect, test } from "bun:test";

import { STANDARD_GESELLSCHAFTEN } from "./gesellschaften";
import {
  absenderImText,
  artImText,
  faelligImText,
  gesellschaftImText,
  kartenvorschlag,
  objektImText,
} from "./kartenVorschlag";
import type { Objekt } from "./objekte";

const objekte = [
  { id: "o1", kuerzel: "MW12", strasse: "Musterweg 12" },
  { id: "o2", kuerzel: "BG3", strasse: "Beispielgasse 3" },
  { id: "o3", kuerzel: null, strasse: "Probestraße 7" },
] as unknown as Objekt[];

const brief = `Malerbetrieb Beispiel GmbH · Farbweg 1 · 89073 Ulm
AUVERO GmbH
Testallee 5
89077 Ulm

Rechnung Nr. 2026-117
Bauvorhaben: Probestr. 7, Ulm
Rechnungsbetrag: 1.190,00 €
Zahlbar bis 15.01.2027 ohne Abzug.`;

describe("Vorausfüllen ohne KI (N4)", () => {
  test("Firmenname → Gesellschaft, auch in Versalien", () => {
    expect(gesellschaftImText(brief, STANDARD_GESELLSCHAFTEN)).toBe("auvero");
    expect(gesellschaftImText("Sehr geehrte Damen und Herren", STANDARD_GESELLSCHAFTEN)).toBeNull();
  });

  test("zwei Gesellschaften im Text: kein Vorschlag", () => {
    expect(
      gesellschaftImText("Revest Projekt GmbH an GT Projekt GmbH", STANDARD_GESELLSCHAFTEN),
    ).toBeNull();
  });

  test("Kürzel oder Adresse → Projekt", () => {
    expect(objektImText("Betreff: MW12 Wasserschaden", objekte)).toBe("o1");
    expect(objektImText("Objekt BG34", objekte)).toBeNull();
    expect(objektImText(brief, objekte)).toBe("o3");
  });

  test("Stichworte → Art", () => {
    expect(artImText(brief)).toBe("rechnung");
    expect(artImText("Grundsteuerbescheid der Stadt Ulm")).toBe("behoerde");
    expect(artImText("Ihr Versicherungsschein")).toBe("vertrag");
    expect(artImText("Hallo")).toBeNull();
  });

  test("Fälligkeits- und Ablaufdatum", () => {
    expect(faelligImText(brief)).toBe("2027-01-15");
    expect(faelligImText("Die Police läuft aus. Ablaufdatum: 31. März 2027")).toBe("2027-03-31");
    expect(faelligImText("Datum: 01.12.2026")).toBeNull();
    expect(faelligImText("fällig am 31.02.2027")).toBeNull();
  });

  test("Absender: erste Firmenzeile, die keine eigene Gesellschaft ist", () => {
    expect(absenderImText(brief, STANDARD_GESELLSCHAFTEN)).toBe("Malerbetrieb Beispiel GmbH");
  });

  test("alles zusammen, Dateiname nach Konvention", () => {
    expect(
      kartenvorschlag(brief, {
        gesellschaften: STANDARD_GESELLSCHAFTEN,
        objekte,
        eingangAm: "2026-12-08T09:00:00Z",
        dateiname: "scan_0001.pdf",
        titel: "scan 0001",
      }),
    ).toEqual({
      gesellschaft: "auvero",
      objektId: "o3",
      art: "rechnung",
      faelligAm: "2027-01-15",
      absender: "Malerbetrieb Beispiel GmbH",
      dateiname: "2026-12-08_AUV_Rechnung_Malerbetrieb-Beispiel.pdf",
    });
  });
});
