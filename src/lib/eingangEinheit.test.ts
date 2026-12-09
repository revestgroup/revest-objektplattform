import { describe, expect, test } from "bun:test";

import type { Gedanke } from "./cockpit";
import type { Angebotseingang } from "./eingang";
import { heuteSichtbar, offeneZahlen, wegAngebot, wegGedanke, wegMail } from "./eingangEinheit";
import type { Posteingangsmail } from "./posteingang";

const a = (t: Partial<Angebotseingang>) =>
  ({ status: "offen", aufgabeId: null, ...t }) as Angebotseingang;
const m = (t: Partial<Posteingangsmail>) =>
  ({ status: "offen", verweis: null, ...t }) as Posteingangsmail;
const g = (t: Partial<Gedanke>) => ({ ziel: null, ...t }) as Gedanke;

describe("Ein Eingang: Wege", () => {
  test("Angebote", () => {
    expect(wegAngebot(a({}))).toBe("offen");
    expect(wegAngebot(a({ status: "interessant" }))).toBe("zum_objekt");
    expect(wegAngebot(a({ aufgabeId: "x" }))).toBe("aufgabe");
    expect(wegAngebot(a({ status: "aussortiert" }))).toBe("erledigt");
  });
  test("Mails nach Verweis, Gedanken nach Ziel", () => {
    expect(wegMail(m({}))).toBe("offen");
    expect(wegMail(m({ status: "uebernommen", verweis: "Objekt: Rebhangweg 9" }))).toBe(
      "zum_objekt",
    );
    expect(wegMail(m({ status: "uebernommen", verweis: "Aufgabe bis 20.11.2026" }))).toBe(
      "aufgabe",
    );
    expect(wegMail(m({ status: "uebernommen", verweis: "Karte → Qonto" }))).toBe("aufgabe");
    expect(wegMail(m({ status: "uebernommen", verweis: "erledigt" }))).toBe("erledigt");
    expect(wegGedanke(g({ ziel: "objekt" }))).toBe("zum_objekt");
    expect(wegGedanke(g({ ziel: "backoffice" }))).toBe("aufgabe");
    expect(wegGedanke(g({ ziel: "idee" }))).toBe("erledigt");
  });
  test("Zahlen und Sichtbarkeit", () => {
    expect(
      offeneZahlen({
        angebote: [a({}), a({ status: "interessant" })],
        mails: [m({})],
        gedanken: [],
      }),
    ).toEqual({
      angebot: 1,
      mail: 1,
      gedanke: 0,
    });
    const heute = new Date("2026-11-13T12:00:00");
    expect(heuteSichtbar("2026-11-13T08:00:00", false, heute)).toBe(true);
    expect(heuteSichtbar("2026-11-12T08:00:00", false, heute)).toBe(false);
    expect(heuteSichtbar(null, true, heute)).toBe(true);
  });
});
