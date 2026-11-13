import { describe, expect, test } from "bun:test";

import {
  betragLesen,
  csvLesen,
  datumLesen,
  gehoertZu,
  istDieselbeBuchung,
  positionVorschlag,
  regelMerken,
  type Kostenregel,
} from "./kosten";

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

describe("Qonto-CSV", () => {
  test("Semikolon, deutsche Zahlen, Anführungszeichen", () => {
    const csv = [
      "Transaktions-ID;Abwicklungsdatum;Betrag;Name der Gegenpartei;Referenz;Etiketten",
      'tx-1;11.11.2026;-1.200,00;Muster Elektro GmbH;"RE 4711; Abschlag";UHL5',
      "tx-2;10.11.2026;-312,40;Baumarkt Beispiel;;UHL5",
      ";kaputt;;;;",
    ].join("\n");
    const r = csvLesen(csv);
    expect(r.fehler).toBeNull();
    expect(r.uebersprungen).toBe(1);
    expect(r.buchungen[0]).toMatchObject({
      qontoId: "tx-1",
      datum: "2026-11-11",
      betrag: -1200,
      empfaenger: "Muster Elektro GmbH",
      verwendungszweck: "RE 4711; Abschlag",
      kostenstelle: "UHL5",
      herkunft: "csv",
    });
    expect(r.buchungen[1].betrag).toBe(-312.4);
  });
  test("englischer Export mit Komma", () => {
    const csv =
      "Status,Settlement date (UTC),Total amount (incl. VAT),Counterparty name,Reference,Label 1,Transaction ID\n" +
      "settled,2026-11-03 09:12:00,-86.00,Stadtwerke Beispiel,Abschlag,UHL5,abc";
    const r = csvLesen(csv);
    expect(r.buchungen).toEqual([
      expect.objectContaining({
        datum: "2026-11-03",
        betrag: -86,
        qontoId: "abc",
        kostenstelle: "UHL5",
      }),
    ]);
  });
  test("ohne Datum/Betrag: Fehler", () => {
    expect(csvLesen("a;b\n1;2").fehler).not.toBeNull();
  });
  test("Dubletten und Regeln", () => {
    const a = { qontoId: null, datum: "2026-11-01", betrag: -10, empfaenger: "X" };
    expect(istDieselbeBuchung(a, { ...a, empfaenger: " x " })).toBe(true);
    expect(istDieselbeBuchung({ ...a, qontoId: "1" }, { ...a, qontoId: "2" })).toBe(false);
    const r1 = regelMerken([], "Muster Elektro", "sanierung.elektro", () => "r1");
    const r2 = regelMerken(r1, "muster elektro", "sanierung.elektrik", () => "r2");
    expect(r2).toEqual([
      {
        id: "r1",
        empfaengerMuster: "Muster Elektro",
        kalkPosition: "sanierung.elektrik",
        treffer: 2,
      },
    ]);
  });
  test("Beträge und Daten", () => {
    expect(betragLesen("1 234,56 €")).toBe(1234.56);
    expect(betragLesen("-1234.5")).toBe(-1234.5);
    expect(datumLesen("3/7/2026")).toBe("2026-07-03");
  });
});
