import { describe, expect, test } from "bun:test";

import {
  archivName,
  archivPfad,
  istScanDatei,
  ordnerErlaubt,
  ordnerIdAus,
  projekteOrdnerName,
  pfadTeile,
  qWert,
  sichererName,
  titelAusName,
} from "../../supabase/functions/_shared/drivelogik";

describe("Drive · Scan-Eingang", () => {
  test("nur PDF, JPG, PNG — keine Google-Dokumente, keine Ordner", () => {
    expect(istScanDatei("application/pdf", "a.pdf")).toBe(true);
    expect(istScanDatei("image/png", "a.png")).toBe(true);
    expect(istScanDatei("application/vnd.google-apps.folder", "_Qonto")).toBe(false);
    expect(istScanDatei("application/vnd.google-apps.document", "notiz.pdf")).toBe(false);
    expect(istScanDatei("text/plain", "a.txt")).toBe(false);
  });

  test("Archivname und -ordner nach Ortszeit Berlin", () => {
    // 23:30 UTC am 31.12. ist in Berlin schon das neue Jahr.
    expect(archivName("2026-12-31T23:30:05.000Z", "Scan.pdf")).toBe("2027-01-01_00-30-05_Scan.pdf");
    expect(archivPfad("2026-12-31T23:30:05.000Z")).toEqual(["2027", "01"]);
    expect(archivPfad("2026-07-01T08:00:00.000Z")).toEqual(["2026", "07"]);
    expect(archivName("2026-07-01T08:00:00.000Z", "x.pdf")).toBe("2026-07-01_10-00-00_x.pdf");
  });

  test("Titel und Ordner-IDs", () => {
    expect(titelAusName("2026-12-09_0824_Scan.pdf")).toBe("0824 Scan");
    expect(ordnerIdAus("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMn?usp=sharing")).toBe(
      "1AbCdEfGhIjKlMn",
    );
    expect(ordnerIdAus("https://drive.google.com/open?id=1AbCdEfGhIjKlMn")).toBe("1AbCdEfGhIjKlMn");
    expect(ordnerIdAus("0AbCdEfGhIjKlMnOp")).toBe("0AbCdEfGhIjKlMnOp");
    expect(ordnerIdAus("Revest Projekt GmbH")).toBeNull();
  });
});

describe("Drive · Ablegen", () => {
  const sperren = [
    { gesellschaft_id: null, ordner_name: "09_Zugangsdaten", sperre: "nie" as const },
    {
      gesellschaft_id: "revest_projekt",
      ordner_name: "07_Gesellschafter",
      sperre: "nur_gf" as const,
    },
  ];
  test("gesperrte Ordner erscheinen nie, nur_gf nur für die GF", () => {
    expect(ordnerErlaubt("09_Zugangsdaten", "revest_projekt", sperren, true)).toBe(false);
    expect(ordnerErlaubt(" 09_zugangsdaten ", "gt_projekt", sperren, false)).toBe(false);
    expect(ordnerErlaubt("07_Gesellschafter", "revest_projekt", sperren, false)).toBe(false);
    expect(ordnerErlaubt("07_Gesellschafter", "revest_projekt", sperren, true)).toBe(true);
    expect(ordnerErlaubt("07_Gesellschafter", "gt_projekt", sperren, false)).toBe(true);
    expect(ordnerErlaubt("01_Eingangsrechnungen", "revest_projekt", sperren, false)).toBe(true);
  });

  test("Pfade, Namen und Abfragewerte sind sicher", () => {
    expect(pfadTeile("01_Unterlagen/ 03_Notar /")).toEqual(["01_Unterlagen", "03_Notar"]);
    expect(() => pfadTeile("01/../09_Zugangsdaten")).toThrow();
    expect(sichererName("2026-12-09_RP_Rechnung_Musterbau", "scan.pdf")).toBe(
      "2026-12-09_RP_Rechnung_Musterbau.pdf",
    );
    expect(sichererName("a/b.pdf", "scan.pdf")).toBe("a-b.pdf");
    expect(sichererName("  ", "scan.pdf")).toBe("scan.pdf");
    expect(qWert("O'Brien\\")).toBe("O\\'Brien\\\\");
  });
});

describe("Projekte-Ordner", () => {
  test("Vorschlag über den Namen", () => {
    expect(projekteOrdnerName("02_Projekte")).toBe(true);
    expect(projekteOrdnerName("01 PROJEKTE")).toBe(true);
    expect(projekteOrdnerName("03_Verträge")).toBe(false);
    expect(projekteOrdnerName(null)).toBe(false);
  });
});
