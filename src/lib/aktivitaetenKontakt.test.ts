import { describe, expect, test } from "bun:test";

import { anredeFuerEmpfaenger, eintraegeFuerKontakt, gehoertZuKontakt } from "./aktivitaeten";
import { neuerDatensatz } from "./kontakte";
import { MOCK_OBJEKTE } from "./mockDaten";
import type { Objekt, Verlaufseintrag } from "./objekte";

const k = neuerDatensatz({
  id: "k1",
  name: "Herr Dr. Albrecht",
  email: "albrecht@beispiel.de",
  typ: "person",
  anrede: "herr",
  titel: "Dr.",
  nachname: "Albrecht",
  duSie: "sie",
  notizen: [{ id: "n1", zeitpunkt: "2026-11-01T10:00:00Z", text: "Will verkaufen" }],
  aktivitaeten: [
    {
      id: "a1",
      zeitpunkt: "2026-11-03T10:00:00Z",
      art: "telefonat",
      text: "Telefonat",
      kontaktIds: ["k1"],
    },
  ],
});
const v = (t: Partial<Verlaufseintrag>): Verlaufseintrag => ({
  id: Math.random().toString(36),
  zeitpunkt: "2026-11-02T10:00:00Z",
  text: "",
  art: "notiz",
  ...t,
});

describe("Zuordnung zum Kontakt", () => {
  test("kontaktIds gewinnen, sonst E-Mail bzw. Name", () => {
    expect(gehoertZuKontakt(v({ kontaktIds: ["k1"] }), k)).toBe(true);
    expect(
      gehoertZuKontakt(
        v({
          kontaktIds: ["k2"],
          mail: { richtung: "aus", von: null, an: "albrecht@beispiel.de", betreff: null, text: "" },
        }),
        k,
      ),
    ).toBe(false);
    expect(
      gehoertZuKontakt(
        v({
          art: "mail",
          mail: {
            richtung: "ein",
            von: "Dr. Albrecht <Albrecht@Beispiel.de>",
            an: null,
            betreff: null,
            text: "",
          },
        }),
        k,
      ),
    ).toBe(true);
    expect(
      gehoertZuKontakt(
        v({
          art: "telefonat",
          telefonat: { mit: "herr dr. albrecht", ergebnis: "", wiedervorlage: null },
        }),
        k,
      ),
    ).toBe(true);
    expect(
      gehoertZuKontakt(
        v({ art: "telefonat", telefonat: { mit: "Albrecht", ergebnis: "", wiedervorlage: null } }),
        k,
      ),
    ).toBe(false);
    expect(gehoertZuKontakt(v({ text: "Albrecht angerufen" }), k)).toBe(false);
  });

  test("Zeitleiste über alle Objekte, mit eigenen Einträgen und Notizen, neueste oben", () => {
    const o1: Objekt = {
      ...MOCK_OBJEKTE[0],
      id: "o1",
      verlauf: [v({ id: "x", kontaktIds: ["k1"], zeitpunkt: "2026-11-05T10:00:00Z" })],
    };
    const o2: Objekt = {
      ...MOCK_OBJEKTE[1],
      id: "o2",
      verlauf: [
        v({
          id: "y",
          art: "mail",
          mail: {
            richtung: "aus",
            von: "Timo",
            an: "albrecht@beispiel.de",
            betreff: "x",
            text: "",
          },
        }),
        v({ id: "z" }),
      ],
    };
    const l = eintraegeFuerKontakt(k, [o1, o2]);
    expect(l.map((e) => [e.id, e.objektId])).toEqual([
      ["x", "o1"],
      ["a1", null],
      ["y", "o2"],
      ["n1", null],
    ]);
  });
});

describe("Anrede aus dem Kontakt", () => {
  test("Briefanrede, wenn gepflegt; sonst wie bisher", () => {
    expect(anredeFuerEmpfaenger("ALBRECHT@beispiel.de", [k])).toBe(
      "Sehr geehrter Herr Dr. Albrecht,",
    );
    const du = { ...k, email: "max@beispiel.de", duSie: "du" as const, vorname: "Max" };
    expect(anredeFuerEmpfaenger("max@beispiel.de", [du])).toBe("Hallo Max,");
    const ohne = neuerDatensatz({ name: "Herr Ostermann", email: "o@beispiel.de" });
    expect(anredeFuerEmpfaenger("o@beispiel.de", [ohne])).toBe("Guten Tag Herr Ostermann,");
    expect(anredeFuerEmpfaenger("fremd@beispiel.de", [k], "Frau Muster")).toBe(
      "Guten Tag Frau Muster,",
    );
  });
});
