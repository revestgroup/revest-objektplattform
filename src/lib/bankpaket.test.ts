import { describe, expect, test } from "bun:test";

import { bankpaketInhalt, deckblattZeile } from "./bankpaket";
import type { Firmenunterlage } from "./gesellschaften";
import { STANDARD_VORGABEN } from "./kalkulationEtw";
import { MOCK_OBJEKTE } from "./mockDaten";
import type { Objekt } from "./objekte";

const o: Objekt = {
  ...MOCK_OBJEKTE.find((x) => x.objektart === "etw")!,
  kuerzel: "MUS3",
  gesellschaft: "revest_projekt",
  dokumente: [
    { id: "e", name: "expose.PDF", ordner: "", groesseKb: 1, hochgeladenAm: "2026-11-01" },
    { id: "g", name: "gb.pdf", ordner: "", groesseKb: 1, hochgeladenAm: "2026-11-01" },
  ],
  pruefung: {
    unterlagen: {
      expose: { status: "liegt_vor", dokumentId: "e" },
      grundbuch: { status: "liegt_vor", dokumentId: "g", datum: "2026-06-01" },
    },
  },
};
const firma: Firmenunterlage[] = [
  {
    id: "u1",
    gesellschaftId: "revest_projekt",
    art: "handelsregister",
    titel: "",
    dateiName: "HR.pdf",
    standAm: "2026-01-10",
    gueltigBis: "2026-04-10",
  },
  {
    id: "u2",
    gesellschaftId: "auvero",
    art: "bwa",
    titel: "",
    dateiName: "bwa.pdf",
    standAm: null,
    gueltigBis: null,
  },
  {
    id: "u3",
    gesellschaftId: "revest_projekt",
    art: "ausweis_gf",
    titel: "",
    dateiName: null,
    standAm: null,
    gueltigBis: null,
  },
];

describe("Bankpaket", () => {
  const heute = new Date("2026-11-13T10:00:00Z");
  const p = bankpaketInhalt(o, STANDARD_VORGABEN, firma, "Revest Projekt GmbH", heute);

  test("Basis in fester Reihenfolge, nummeriert und umbenannt", () => {
    expect(p.eintraege[0]).toMatchObject({ nr: 1, id: "expose", zipName: "01_Expose.pdf" });
    const gb = p.eintraege.find((e) => e.id === "grundbuch")!;
    expect(gb.zipName).toBe(`${String(gb.nr).padStart(2, "0")}_Grundbuchauszug_2026-06-01.pdf`);
    expect(gb.hinweis).toContain("älter als 3 Monate");
    expect(p.fehlend.every((e) => e.zipName === null)).toBe(true);
    expect(p.fehlend.length).toBe(p.eintraege.length - 2);
  });

  test("Firmenunterlagen nur der Gesellschaft, mit Datei, veraltet markiert", () => {
    expect(p.firmen).toHaveLength(1);
    expect(p.firmen[0]).toMatchObject({
      zipName: "Gesellschaft/Handelsregisterauszug_2026-01-10.pdf",
      veraltet: true,
    });
  });

  test("Deckblatt", () => {
    expect(p.name).toBe("Bankpaket_MUS3_2026-11-13");
    expect(p.deckblatt.objekt.find(([k]) => k === "Käufer")?.[1]).toBe("Revest Projekt GmbH");
    expect(p.deckblatt.kalkulation.map(([k]) => k)).toContain("Finanzierungsbedarf");
    expect(deckblattZeile(p.fehlend[0], true).rot).toBe(true);
    expect(deckblattZeile(p.eintraege[0], true)).toEqual({
      text: "01  Exposé — liegt vor",
      rot: false,
    });
  });
});

describe("Bankpaket: mehrere Dateien je Punkt (N6) und Exposé-Ersatz (N8)", () => {
  test("Protokolle als 08a_, 08b_; ohne Exposé steht die Beschreibung auf dem Deckblatt", () => {
    const mehr: Objekt = {
      ...o,
      notiz: "Helle 2-Zimmer-Wohnung im 1. OG.",
      dokumente: [
        {
          id: "p1",
          name: "ETV_2025.pdf",
          ordner: "",
          groesseKb: 1,
          hochgeladenAm: "2026-11-01",
          checklistenpunkt: "weg_protokolle",
        },
        {
          id: "p2",
          name: "ETV_2024.pdf",
          ordner: "",
          groesseKb: 1,
          hochgeladenAm: "2026-11-01",
          checklistenpunkt: "weg_protokolle",
        },
      ],
      pruefung: {},
    };
    const p = bankpaketInhalt(
      mehr,
      STANDARD_VORGABEN,
      [],
      "Revest Projekt GmbH",
      new Date("2026-12-09"),
    );
    const prot = p.eintraege.find((e) => e.id === "weg_protokolle")!;
    expect(prot.dateien.map((x) => x.zipName)).toEqual([
      `${String(prot.nr).padStart(2, "0")}a_Protokolle_Eigentuemerversammlung.pdf`,
      `${String(prot.nr).padStart(2, "0")}b_Protokolle_Eigentuemerversammlung.pdf`,
    ]);
    expect(p.deckblatt.beschreibung).toBe("Helle 2-Zimmer-Wohnung im 1. OG.");
    expect(bankpaketInhalt(o, STANDARD_VORGABEN, [], "x").deckblatt.beschreibung).toBeNull();
  });
});
