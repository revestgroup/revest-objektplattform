import { describe, expect, test } from "bun:test";

import { gehoertZu, positionVorschlag, type Kostenregel } from "./kosten";

const regeln: Kostenregel[] = [
  { id: "r1", empfaengerMuster: "Muster Elektro", kalkPosition: "sanierung.elektrik", treffer: 3 },
  { id: "r2", empfaengerMuster: "Muster", kalkPosition: "sonst", treffer: 9 },
];

describe("Kosten", () => {
  test("Empfänger → Position, längstes Muster gewinnt", () => {
    expect(positionVorschlag("MUSTER ELEKTRO GmbH", regeln)).toBe("sanierung.elektrik");
    expect(positionVorschlag("Muster Maler", regeln)).toBe("sonst");
    expect(positionVorschlag("Unbekannt AG", regeln)).toBeNull();
  });
  test("Kostenstelle = Objektkürzel", () => {
    expect(gehoertZu({ kostenstelle: " uhl5 " }, "UHL5")).toBe(true);
    expect(gehoertZu({ kostenstelle: null }, "UHL5")).toBe(false);
  });
});
