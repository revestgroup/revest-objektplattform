import { describe, expect, test } from "bun:test";
import JSZip from "jszip";

import { bankpaketInhalt } from "./bankpaket";
import { deckblattPdf, sicher, zipBauen } from "./bankpaketDatei";
import { STANDARD_VORGABEN } from "./kalkulationEtw";
import { MOCK_OBJEKTE } from "./mockDaten";

const o = {
  ...MOCK_OBJEKTE.find((x) => x.objektart === "etw")!,
  strasse: "Größweg 5 – Süd",
  kuerzel: "GRO5",
};
const p = bankpaketInhalt(o, STANDARD_VORGABEN, [], "Revest Projekt GmbH", new Date("2026-11-13"));

describe("Bankpaket als Datei", () => {
  test("Deckblatt-PDF mit Umlauten, € und Gedankenstrich", async () => {
    const pdf = await deckblattPdf(p, new Set());
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
  test("ZIP enthält das Deckblatt (ohne IndexedDB keine Dateien)", async () => {
    const blob = await zipBauen(p, new Set());
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(["00_Deckblatt.pdf"]);
  });
  test("unbekannte Zeichen werden ersetzt", () => {
    expect(sicher("≥ 3 · ä €")).toBe("? 3 · ä €");
  });
});
