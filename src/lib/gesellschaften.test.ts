import { describe, expect, test } from "bun:test";

import {
  STANDARD_GESELLSCHAFTEN,
  STANDARD_SPERREN,
  gesellschaftAusAltwert,
  gesellschaftName,
  gesellschaftOptionen,
  gesellschaftPruefen,
  neueGesellschaftId,
  ordnerSichtbar,
} from "./gesellschaften";

describe("gesellschaftAusAltwert", () => {
  test("IDs bleiben, Freitexte der Ablage werden IDs", () => {
    expect(gesellschaftAusAltwert("revest_projekt")).toBe("revest_projekt");
    expect(gesellschaftAusAltwert("Revest Projekt")).toBe("revest_projekt");
    expect(gesellschaftAusAltwert("Revest Asset GmbH")).toBe("revest_asset");
    expect(gesellschaftAusAltwert("GT Projekt")).toBe("gt_projekt");
    expect(gesellschaftAusAltwert("AUVERO")).toBe("auvero");
    expect(gesellschaftAusAltwert("Sanero")).toBe("sanero");
    expect(gesellschaftAusAltwert("EXPOZED GmbH (Sanero)")).toBe("sanero");
  });
  test("Privat und Unbekanntes werden keine Gesellschaft", () => {
    expect(gesellschaftAusAltwert("Privat")).toBeNull();
    expect(gesellschaftAusAltwert("Timo Birk Privat")).toBeNull();
    expect(gesellschaftAusAltwert("IMPERA")).toBeNull();
    expect(gesellschaftAusAltwert("")).toBeNull();
    expect(gesellschaftAusAltwert(null)).toBeNull();
  });
});

describe("Auswahl und Namen", () => {
  test("inaktive nur, wenn gewählt", () => {
    const liste = STANDARD_GESELLSCHAFTEN.map((g) =>
      g.id === "gt_projekt" ? { ...g, aktiv: false } : g,
    );
    expect(gesellschaftOptionen(liste).map((o) => o.wert)).not.toContain("gt_projekt");
    expect(
      gesellschaftOptionen(liste, "gt_projekt").find((o) => o.wert === "gt_projekt")?.titel,
    ).toBe("GT Projekt GmbH (inaktiv)");
  });
  test("Name, Altwert als Text", () => {
    expect(gesellschaftName(STANDARD_GESELLSCHAFTEN, "auvero")).toBe("Auvero GmbH");
    expect(gesellschaftName(STANDARD_GESELLSCHAFTEN, "IMPERA")).toBe("IMPERA");
  });
  test("neue ID eindeutig, Prüfung", () => {
    expect(neueGesellschaftId("Revest Projekt GmbH", STANDARD_GESELLSCHAFTEN)).toBe(
      "revest_projekt_2",
    );
    expect(neueGesellschaftId("Müller Bau GmbH", STANDARD_GESELLSCHAFTEN)).toBe("mueller_bau");
    const g = { ...STANDARD_GESELLSCHAFTEN[0], id: "x", kuerzel: "rp", farbe: "rot" };
    expect(gesellschaftPruefen(g, STANDARD_GESELLSCHAFTEN)).toEqual([
      "Kürzel schon vergeben",
      "Farbe als #RRGGBB",
    ]);
  });
});

describe("ordnerSichtbar", () => {
  test("Zugangsdaten nie, Konflikt nur GF", () => {
    expect(ordnerSichtbar("09_Zugangsdaten", "revest_projekt", STANDARD_SPERREN, true)).toBe(false);
    expect(ordnerSichtbar("11_Konflikt", "auvero", STANDARD_SPERREN, false)).toBe(false);
    expect(ordnerSichtbar("11_Konflikt", "auvero", STANDARD_SPERREN, true)).toBe(true);
    expect(ordnerSichtbar("01_Projekte", "auvero", STANDARD_SPERREN, false)).toBe(true);
  });
});

describe("Beleg-Weg (Q1)", () => {
  test("Qonto vor Belegordner, sonst keiner", async () => {
    const { belegWeg } = await import("./gesellschaften");
    expect(belegWeg({ qontoBelegEmail: "belege@example.test", belegordnerId: "x" })).toBe("qonto");
    expect(belegWeg({ qontoBelegEmail: " ", belegordnerId: "x" })).toBe("belegordner");
    expect(belegWeg({ qontoBelegEmail: null, belegordnerId: null })).toBe("keiner");
    expect(belegWeg(null)).toBe("keiner");
  });
});
