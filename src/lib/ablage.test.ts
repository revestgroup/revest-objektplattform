import { describe, expect, test } from "bun:test";

import { ablageAnwenden, ablageplan } from "./ablage";
import { MOCK_OBJEKTE } from "./mockDaten";
import type { Dokument, Objekt } from "./objekte";

const dok = (id: string, name: string, ordner = ""): Dokument => ({
  id,
  name,
  ordner,
  groesseKb: 10,
  hochgeladenAm: "2026-11-01T00:00:00.000Z",
});

const o: Objekt = {
  ...MOCK_OBJEKTE.find((x) => x.objektart === "etw")!,
  stadt: "Ulm",
  strasse: "Musterweg 3",
  angelegtAm: "2026-11-02T00:00:00.000Z",
  stufe: "neu",
  dokumente: [
    dok("g", "scan_0815.pdf"),
    dok("e", "Expose Musterweg.PDF"),
    dok("f", "IMG_1.jpg"),
    dok("x", "irgendwas.docx"),
    dok("s", "Notarentwurf.pdf", "01_Unterlagen/03_Notar_Grundbuchsachen"),
  ],
  pruefung: {
    unterlagen: {
      grundbuch: { status: "liegt_vor", dokumentId: "g", datum: "2026-11-02" },
      expose: { status: "liegt_vor", dokumentId: "e" },
    },
  },
};

describe("Ablageplan", () => {
  test("verknüpft → Zielordner und Name, sonst Stichwort bzw. Standard", () => {
    const { driveOrdner, schritte } = ablageplan(o);
    expect(driveOrdner).toBe("2026-11_Ulm_Musterweg 3");
    // Gemeinsamer Projekte-Ordner zweier Gesellschaften: das Kürzel unterscheidet.
    expect(ablageplan(o, "RP").driveOrdner).toBe("2026-11_Ulm_Musterweg 3 (RP)");
    expect(ablageplan(o, "SAN").driveOrdner).toBe("2026-11_Ulm_Musterweg 3 (SAN)");
    const nach = Object.fromEntries(schritte.map((s) => [s.dokument.id, [s.ordner, s.neuerName]]));
    expect(nach.g).toEqual([
      "01_Unterlagen/03_Notar_Grundbuchsachen",
      "Grundbuchauszug_2026-11-02.pdf",
    ]);
    expect(nach.e).toEqual(["01_Unterlagen/01_Unterlagen zum Objekt", "Expose.pdf"]);
    expect(nach.f[0]).toBe("04_Bilder/01_Ankauf - vor Renovierung");
    expect(nach.x).toEqual(["01_Unterlagen/01_Unterlagen zum Objekt", "irgendwas.docx"]);
    expect(nach.s[0]).toBe("01_Unterlagen/03_Notar_Grundbuchsachen");
  });
  test("anwenden setzt Ordner und Zielnamen, zweites Mal ohne Änderung", () => {
    const a = ablageAnwenden(o);
    expect(a.dokumente.find((d) => d.id === "g")).toMatchObject({
      ordner: "01_Unterlagen/03_Notar_Grundbuchsachen",
      zielName: "Grundbuchauszug_2026-11-02.pdf",
    });
    expect(ablageAnwenden(a)).toBe(a);
  });
});
