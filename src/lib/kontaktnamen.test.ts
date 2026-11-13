import { describe, expect, test } from "bun:test";

import {
  briefanrede,
  nameAusTeilen,
  namenVorschlag,
  namensfelderErgaenzen,
  neuerDatensatz,
} from "./kontakte";

describe("namenVorschlag", () => {
  test("Anrede, Titel, Nachname", () => {
    expect(namenVorschlag("Herr Dr. Brenner")).toEqual({
      typ: "person",
      anrede: "herr",
      titel: "Dr.",
      vorname: null,
      nachname: "Brenner",
      sicher: true,
    });
    expect(namenVorschlag("Frau Prof. Dr. Erika Musterfrau")).toMatchObject({
      anrede: "frau",
      titel: "Prof. Dr.",
      vorname: "Erika",
      nachname: "Musterfrau",
      sicher: true,
    });
  });
  test("Firmen und Institutionen", () => {
    expect(namenVorschlag("Stadtwerke Ulm").typ).toBe("firma");
    expect(namenVorschlag("Erbengemeinschaft Beispiel").typ).toBe("firma");
    expect(namenVorschlag("Muster Hausverwaltung GmbH").typ).toBe("firma");
    expect(namenVorschlag("", "Allianz Versicherung")).toMatchObject({
      typ: "firma",
      sicher: true,
    });
  });
  test("unsicher → prüfen", () => {
    expect(namenVorschlag("Max Albrecht")).toMatchObject({
      vorname: "Max",
      nachname: "Albrecht",
      anrede: null,
      sicher: false,
    });
    expect(namenVorschlag("Brenner").sicher).toBe(false);
    expect(namenVorschlag("Hans Peter Muster").sicher).toBe(false);
  });
  test("Komma-Schreibweise und Namenszusatz", () => {
    expect(namenVorschlag("Brenner, Max")).toMatchObject({ vorname: "Max", nachname: "Brenner" });
    expect(namenVorschlag("Herr Karl von Beispielheim")).toMatchObject({
      vorname: "Karl",
      nachname: "von Beispielheim",
      sicher: true,
    });
  });
});

describe("briefanrede", () => {
  test("Sie, Du, Firma", () => {
    const basis = { typ: "person" as const, duSie: "sie" as const };
    expect(briefanrede({ ...basis, anrede: "herr", titel: "Dr.", nachname: "Albrecht" })).toBe(
      "Sehr geehrter Herr Dr. Albrecht",
    );
    expect(briefanrede({ ...basis, anrede: "frau", nachname: "Brenner" })).toBe(
      "Sehr geehrte Frau Brenner",
    );
    expect(briefanrede({ ...basis, duSie: "du", vorname: "Max", nachname: "Albrecht" })).toBe(
      "Hallo Max",
    );
    expect(briefanrede({ typ: "firma", nachname: null })).toBe("Sehr geehrte Damen und Herren");
    expect(briefanrede({ ...basis, nachname: "Brenner" })).toBe("Sehr geehrte Damen und Herren");
    expect(briefanrede({ ...basis, anrede: "ohne", vorname: "Kim", nachname: "Muster" })).toBe(
      "Guten Tag Kim Muster",
    );
  });
});

describe("nameAusTeilen und Übergang", () => {
  test("zusammensetzen", () => {
    expect(nameAusTeilen({ titel: "Dr.", vorname: "Max", nachname: "Albrecht" })).toBe(
      "Dr. Max Albrecht",
    );
    expect(nameAusTeilen({ anrede: "herr", titel: "Dr.", nachname: "Brenner" })).toBe(
      "Herr Dr. Brenner",
    );
  });
  test("nur sicher aufteilen, Rest markieren", () => {
    const a = namensfelderErgaenzen(neuerDatensatz({ name: "Herr Ostermann" }));
    expect(a).toMatchObject({
      typ: "person",
      anrede: "herr",
      nachname: "Ostermann",
      namePruefen: false,
    });
    const b = namensfelderErgaenzen(neuerDatensatz({ name: "Max Albrecht" }));
    expect(b.namePruefen).toBe(true);
    expect(b.vorname).toBeUndefined();
    const c = namensfelderErgaenzen(neuerDatensatz({ name: "", firma: "Stadtwerke Ulm" }));
    expect(c.typ).toBe("firma");
    const d = namensfelderErgaenzen({ ...neuerDatensatz({ name: "Max" }), typ: "person" });
    expect(d.namePruefen).toBeUndefined();
  });
});
