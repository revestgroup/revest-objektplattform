import { describe, expect, test } from "bun:test";

import { nutzerAusProfil } from "../auth";
import { adresseErlaubt } from "./anmeldung";

describe("Anmeldung", () => {
  test("nur Adressen @revest-projekt.de", () => {
    expect(adresseErlaubt("max.muster@revest-projekt.de")).toBe(true);
    expect(adresseErlaubt(" Max.Muster@REVEST-PROJEKT.DE ")).toBe(true);
    expect(adresseErlaubt("max@revest-projekt.de.example.com")).toBe(false);
    expect(adresseErlaubt("max@gmail.com")).toBe(false);
    expect(adresseErlaubt("max@sub.revest-projekt.de")).toBe(false);
  });

  test("Nutzer aus dem Profil: Name aus der Adresse, wenn keiner gepflegt ist", () => {
    const n = nutzerAusProfil({
      id: "u1",
      email: "erika.beispiel@revest-projekt.de",
      name: null,
      rolle: "backoffice",
      aktiv: true,
    });
    expect(n).toMatchObject({
      name: "Erika Beispiel",
      initialen: "EB",
      rolle: "Backoffice",
      profilRolle: "backoffice",
    });
    expect(
      nutzerAusProfil({
        id: "u2",
        email: "x@revest-projekt.de",
        name: "Max Muster",
        rolle: "gf",
        aktiv: true,
      }).rolle,
    ).toBe("Geschäftsführung");
  });
});
