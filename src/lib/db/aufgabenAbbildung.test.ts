import { describe, expect, test } from "bun:test";

import type { Aufgabe } from "../aufgaben";
import type { Backofficekarte } from "../backoffice";
import type { Tables } from "./datenbank";
import { aufgabeZuZeile, karteZuZeilen, zeileZuAufgabe, zeilenZuKarte } from "./aufgabenAbbildung";

/** Insert-Zeile wie aus der Datenbank gelesen (fehlende Spalten = null). */
function gelesen<T extends string>(
  zeile: Record<string, unknown>,
  spalten: T[],
): Record<T, unknown> {
  const aus = Object.fromEntries(spalten.map((s) => [s, null])) as Record<T, unknown>;
  return { ...aus, ...zeile };
}
const AUFGABEN_SPALTEN = [
  "antwort",
  "antworten",
  "archiviert_am",
  "beantwortet_am",
  "beantwortet_von",
  "beginn",
  "bereich",
  "beschreibung",
  "besitzer_id",
  "bezug_aufgabe_id",
  "bezug_mail_id",
  "bezug_titel",
  "ende",
  "erledigt_am",
  "faellig_am",
  "gesellschaft_id",
  "gestellt_von",
  "minuten",
  "objekt_id",
  "quelle_id",
  "zugewiesen_an",
];

const karte: Backofficekarte = {
  id: "bo-1",
  titel: "Rechnung Muster Elektro",
  spalte: "in_arbeit",
  art: "rechnung",
  quelle: "scan",
  eingangAm: "2026-11-10T08:00:00.000Z",
  datei: { name: "2026-11-10_Rechnung.pdf", typ: "application/pdf", groesseKb: 120 },
  objektId: "obj-001",
  gesellschaft: "Revest Projekt",
  faelligAm: new Date(2026, 10, 20).toISOString(),
  notizen: "Skonto bis Freitag",
  checkliste: [{ id: "c1", text: "prüfen", erledigt: true }],
  zugewiesen: null,
  zustaendig: "backoffice",
  uebergabe: {
    ziel: "qonto",
    status: "wartet",
    am: "2026-11-11T09:00:00.000Z",
    geaendertAm: "2026-11-11T09:00:00.000Z",
    details: "Label UHL5",
    link: null,
    grund: null,
    externeId: null,
  },
  verlauf: [{ zeitpunkt: "2026-11-10T08:00:00.000Z", text: "Eingang" }],
  archiviertAm: null,
};

describe("Karte ↔ aufgaben + scan_belege", () => {
  test("Zeilen", () => {
    const { aufgabe, beleg } = karteZuZeilen(karte);
    expect(aufgabe).toMatchObject({
      art: "beleg",
      status: "in_arbeit",
      zustaendig: "backoffice",
      quelle_art: "scan",
      gesellschaft_id: "revest_projekt",
      faellig_am: "2026-11-20",
    });
    expect(beleg).toMatchObject({ aufgabe_id: "bo-1", ziel: "qonto", uebergabe_status: "wartet" });
  });

  test("hin und zurück (ohne Dateigröße)", () => {
    const { aufgabe, beleg } = karteZuZeilen(karte);
    const a = gelesen(aufgabe, AUFGABEN_SPALTEN) as unknown as Tables<"aufgaben">;
    const b = gelesen(beleg!, ["archiviert_am"]) as unknown as Tables<"scan_belege">;
    const zurueck = zeilenZuKarte(a, b);
    expect({ ...zurueck, datei: { ...zurueck.datei!, groesseKb: 120 } }).toEqual({
      ...karte,
      gesellschaft: "revest_projekt",
      // Neu (Karte K1): Kartentyp und Ziel kommen ausgeschrieben zurück.
      kartentyp: "dokument",
      ziel: "rechnung",
      zielordner: null,
      zielname: null,
      bezug: null,
      // Drive (nur gelesen, schreibt drive-abholen): ohne Drive-Datei leer.
      driveDateiId: null,
    });
  });

  test("Dokument abgelegt: Ziel, Ordner, Dateiname ohne Übergabe", () => {
    const k = {
      ...karte,
      uebergabe: null,
      spalte: "erledigt" as const,
      kartentyp: "dokument" as const,
      ziel: "ablage" as const,
      zielordner: "04_Behörden",
      zielname: "2026-11-10_RP_Behoerde_Stadt.pdf",
      bezug: { id: "bo-2", titel: "Aufgabe dazu" },
    };
    const { aufgabe, beleg } = karteZuZeilen(k);
    expect(aufgabe).toMatchObject({ kartentyp: "dokument", bezug_aufgabe_id: "bo-2" });
    expect(beleg).toMatchObject({
      ziel: "ablage",
      uebergabe_status: null,
      zielordner_pfad: "04_Behörden",
      dateiname_vorschlag: "2026-11-10_RP_Behoerde_Stadt.pdf",
    });
    const zurueck = zeilenZuKarte(
      gelesen(aufgabe, AUFGABEN_SPALTEN) as unknown as Tables<"aufgaben">,
      gelesen(beleg!, ["archiviert_am"]) as unknown as Tables<"scan_belege">,
    );
    expect(zurueck).toMatchObject({
      ziel: "ablage",
      zielordner: "04_Behörden",
      zielname: k.zielname,
      uebergabe: null,
      bezug: { id: "bo-2", titel: "Aufgabe dazu" },
    });
  });

  test("To-do ohne Datei: kein Beleg, Art bleibt", () => {
    const k = { ...karte, art: "todo" as const, datei: null, uebergabe: null };
    const { aufgabe, beleg } = karteZuZeilen(k);
    expect(beleg).toBeNull();
    expect(
      zeilenZuKarte(gelesen(aufgabe, AUFGABEN_SPALTEN) as unknown as Tables<"aufgaben">, null).art,
    ).toBe("todo");
  });
});

describe("Aufgabe ↔ aufgaben", () => {
  test("Frage an Timo", () => {
    const frage: Aufgabe = {
      id: "frg-1",
      titel: "Rechnung freigeben?",
      beschreibung: null,
      objektId: null,
      art: "frage",
      dringlichkeit: "normal",
      faelligAm: null,
      erledigtAm: null,
      angelegtAm: "2026-11-12T10:00:00.000Z",
      zustaendig: "gf",
      bereich: null,
      beginn: null,
      ende: null,
      status: "offen",
      privat: false,
      quelleArt: "frage",
      quelleId: "bo-1",
      minuten: null,
      gesellschaftId: null,
      antworten: ["Freigeben", "Rückfrage"],
      antwort: null,
      beantwortetAm: null,
      gestelltVon: "backoffice",
      bezug: { art: "karte", id: "bo-1", titel: "Rechnung Muster Elektro" },
    };
    const z = aufgabeZuZeile(frage);
    expect(z).toMatchObject({ art: "frage", bezug_aufgabe_id: "bo-1", gestellt_von: "backoffice" });
    expect(zeileZuAufgabe(gelesen(z, AUFGABEN_SPALTEN) as unknown as Tables<"aufgaben">)).toEqual(
      frage,
    );
  });

  test("Sprint-Punkt: lokaler Zeitraum ↔ timestamptz", () => {
    const z = aufgabeZuZeile({
      id: "spr-1",
      titel: "Bankgespräch",
      beschreibung: null,
      objektId: null,
      art: "sonst",
      dringlichkeit: "normal",
      faelligAm: null,
      erledigtAm: null,
      angelegtAm: "2026-11-12T10:00:00.000Z",
      bereich: "Finanzierung",
      beginn: "2026-11-14T09:00",
      ende: "2026-11-16T12:30",
    });
    expect(z.beginn).toBe(new Date("2026-11-14T09:00").toISOString());
    const a = zeileZuAufgabe(gelesen(z, AUFGABEN_SPALTEN) as unknown as Tables<"aufgaben">);
    expect([a.beginn, a.ende, a.bereich]).toEqual([
      "2026-11-14T09:00",
      "2026-11-16T12:30",
      "Finanzierung",
    ]);
  });
});

describe("Seit V6: Board-Karte als Aufgabe → aufgaben + scan_belege", () => {
  test("gleiche Zeilen wie direkt aus der Karte", async () => {
    const { karteAlsAufgabe } = await import("../boardAufgaben");
    const { aufgabeZuZeilen } = await import("./aufgabenAbbildung");
    const z = aufgabeZuZeilen(karteAlsAufgabe(karte));
    const direkt = karteZuZeilen({ ...karte, datei: { ...karte.datei!, vorschau: null } });
    expect(z).toEqual(direkt);
  });
});
