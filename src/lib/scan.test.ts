import { describe, expect, test } from "bun:test";

import { STANDARD_SPERREN, type Ordnersperre } from "./gesellschaften";
import {
  ablageBaum,
  ablageRegelMerken,
  absenderVon,
  dateinameVorschlag,
  endungVon,
  ordnerVorauswahl,
} from "./scan";

const karte = {
  notizen: "Von: Muster Elektro GmbH <info@muster-elektro.de>\n\nRechnung anbei",
  titel: "Rechnung 4711",
  datei: { name: "scan_0815.PDF", typ: "application/pdf", groesseKb: 10 },
  art: "rechnung" as const,
};

describe("Scan-Eingang", () => {
  test("Ordnerbaum ohne gesperrte Ordner", () => {
    const sperren: Ordnersperre[] = [
      ...STANDARD_SPERREN,
      { id: "x", gesellschaftId: "auvero", ordnerName: "07_Personal", sperre: "nur_gf" },
    ];
    expect(ablageBaum("auvero", sperren, false)).not.toContain("07_Personal");
    expect(ablageBaum("auvero", sperren, true)).toContain("07_Personal");
    expect(ablageBaum("revest_projekt", sperren, false)).toContain("07_Personal");
  });

  test("Absender aus der Mail, Vorauswahl: Regel vor Art", () => {
    expect(absenderVon(karte)).toBe("Muster Elektro GmbH");
    const baum = ablageBaum("revest_projekt", STANDARD_SPERREN, true);
    expect(ordnerVorauswahl(karte, "revest_projekt", [], baum)).toEqual({
      ordner: "01_Eingangsrechnungen",
      regel: null,
    });
    const regeln = ablageRegelMerken(
      [],
      {
        gesellschaftId: "revest_projekt",
        merkmalArt: "absender",
        merkmal: "Muster Elektro GmbH",
        ordnerPfad: "03_Verträge",
      },
      () => "r1",
    );
    expect(ordnerVorauswahl(karte, "revest_projekt", regeln, baum).ordner).toBe("03_Verträge");
    // Regel einer anderen Gesellschaft gilt nicht.
    expect(ordnerVorauswahl(karte, "auvero", regeln, baum).ordner).toBe("01_Eingangsrechnungen");
  });

  test("Regel lernen zählt hoch und folgt dem neuen Ordner", () => {
    const r1 = ablageRegelMerken(
      [],
      { gesellschaftId: "g", merkmalArt: "absender", merkmal: "A", ordnerPfad: "x" },
      () => "r1",
    );
    const r2 = ablageRegelMerken(
      r1,
      { gesellschaftId: "g", merkmalArt: "absender", merkmal: "a", ordnerPfad: "y" },
      () => "r2",
    );
    expect(r2).toEqual([
      {
        id: "r1",
        gesellschaftId: "g",
        merkmalArt: "absender",
        merkmal: "A",
        ordnerPfad: "y",
        ordnerId: null,
        treffer: 2,
      },
    ]);
  });

  test("Dateiname nach Konvention JJJJ-MM-TT_Kürzel_Dokumentart_Beschreibung", () => {
    expect(
      dateinameVorschlag(
        "2026-11-13T10:00:00Z",
        "MW12",
        "Rechnung",
        "Muster Elektro GmbH",
        endungVon("scan_0815.PDF"),
      ),
    ).toBe("2026-11-13_MW12_Rechnung_Muster-Elektro.pdf");
    expect(dateinameVorschlag("2026-11-13", null, "Behörde", "Grundsteuerbescheid Stadt Ulm")).toBe(
      "2026-11-13_Behoerde_Grundsteuerbescheid-Stadt-Ulm.pdf",
    );
  });
});
