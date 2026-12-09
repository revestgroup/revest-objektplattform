/**
 * Reiter „Zahlen“ (VEREINFACHUNG 17): Kalkulation gegen Ist.
 *
 * Soll kommt aus einem Kalkulationsstand — „Ankauf“ (beim Deal eingefroren)
 * oder „Aktuell“ (die laufende Kalkulation des Objekts). Ist kommt aus den
 * Buchungen (Qonto, bis zur Anbindung von Hand oder CSV), zugeordnet über die
 * Positions-ID. Gerechnet wird ungerundet; gerundet wird nur in der Anzeige.
 *
 * Prognose je Position: abgeschlossen → Ist, sonst max(Soll, Ist) — eine
 * offene Position kostet mindestens, was geplant ist.
 */
import {
  AUFWERTUNGSKATALOG,
  berechneEtw,
  etwEingabe,
  katalogSumme,
  type EtwVorgaben,
} from "./kalkulationEtw";
import type { Kostenbuchung } from "./kosten";
import {
  STANDARD_MFH_VORGABEN,
  hatMfhKalkulation,
  mfhSoll,
  type MfhVorgaben,
} from "./kalkulationMfh";
import {
  GEWERK_TITEL,
  GRUNDERWERBSTEUER,
  NOTAR_SATZ,
  type Einheit,
  type Kalkulationsstand,
  type Objekt,
} from "./objekte";

export type Positionsgruppe = "ankauf" | "sanierung" | "laufend" | "verkauf";

export const POSITIONSGRUPPEN: { id: Positionsgruppe; titel: string }[] = [
  { id: "ankauf", titel: "Ankauf" },
  { id: "sanierung", titel: "Sanierung" },
  { id: "laufend", titel: "Laufend" },
  { id: "verkauf", titel: "Verkauf" },
];

/** Mieteinnahmen während des Abverkaufs — mindern die Kosten. */
export const MIETE = "laufend.miete";

export interface Sollposition {
  /** Stabil: `ankauf.kaufpreis`, `sanierung.<gewerk>` … — darauf werden Buchungen gebucht. */
  id: string;
  gruppe: Positionsgruppe;
  titel: string;
  soll: number;
}

export interface Sollstand {
  positionen: Sollposition[];
  /** Geplanter Verkaufserlös (ETW: Mid-Case; Haus: Summe der Einheiten bzw. Verkaufsplan). */
  erloes: number;
  /** Geplante Mieteinnahmen bis zum Verkauf. */
  miete: number;
  /** Einheiten ohne Soll-Preis, wenn der Erlös aus der Einheitenliste kommt — dann ist er zu niedrig. */
  ohnePreis?: number;
}

/** Die Rechenstände, aus denen ein Soll entsteht — eingefroren oder aktuell. */
export type Standdaten = Kalkulationsstand["daten"];

export function aktuelleDaten(o: Objekt): Standdaten {
  return {
    kaufpreis: o.kaufpreis,
    kalkulationEtw: o.kalkulationEtw ?? null,
    verkaufsplan: o.verkaufsplan ?? null,
    kalkulationMfh: o.kalkulationMfh ?? null,
  };
}

export function ankaufsdaten(o: Objekt): { daten: Standdaten; am: string } | null {
  const s = (o.kalkulationStaende ?? []).find((x) => x.art === "ankauf" && x.eingefrorenAm);
  return s ? { daten: s.daten, am: s.eingefrorenAm! } : null;
}

/**
 * Soll-Positionen aus einem Stand.
 *  - ETW: Excel-Kalkulation (Mid-Case), Sanierung je Gewerk aus dem Katalog.
 *  - Haus/MFH: Kaufpreis + Nebenkosten, Sanierung aus den Gewerken (aktuell)
 *    bzw. der Schätzung der Verkaufsplanung (Ankauf), Vermarktung aus der
 *    Provision. Bis V4 (MFH-Kalkulation) keine Finanzierung im Soll.
 *  - Miete (Haus): Jahresnettokaltmiete / 12 × geplante Monate.
 */
export function sollAusStand(
  o: Objekt,
  daten: Standdaten,
  vorgaben: EtwVorgaben,
  art: "ankauf" | "aktuell",
  mfh: MfhVorgaben = STANDARD_MFH_VORGABEN,
): Sollstand {
  // MFH / Wohn-/Geschäftshaus mit Kalkulation (V4): Soll aus der MFH-Kalkulation.
  if (hatMfhKalkulation(o) && daten.kalkulationMfh) {
    const s = mfhSoll(o, daten.kalkulationMfh, daten.kaufpreis, mfh);
    const pos: Sollposition[] = [
      { id: "ankauf.kaufpreis", gruppe: "ankauf", titel: "Kaufpreis", soll: s.kaufpreis },
      { id: "ankauf.grest", gruppe: "ankauf", titel: "Grunderwerbsteuer", soll: s.grest },
      { id: "ankauf.notar", gruppe: "ankauf", titel: "Notar / Grundbuch", soll: s.notar },
    ];
    if (s.makler > 0)
      pos.push({ id: "ankauf.makler", gruppe: "ankauf", titel: "Makler Ankauf", soll: s.makler });
    pos.push(
      {
        id: "sanierung.allgemein",
        gruppe: "sanierung",
        titel: "Allgemein",
        soll: s.sanierungAllgemein,
      },
      {
        id: "sanierung.einheiten",
        gruppe: "sanierung",
        titel: "Je Einheit",
        soll: s.sanierungEinheiten,
      },
      { id: "sanierung.puffer", gruppe: "sanierung", titel: "Puffer", soll: s.puffer },
      {
        id: "laufend.finanzierung",
        gruppe: "laufend",
        titel: "Finanzierung (Zinsen)",
        soll: s.zinsen,
      },
      {
        id: "laufend.ruecklagen",
        gruppe: "laufend",
        titel: "Rücklagen Verwaltung / WEG",
        soll: s.ruecklagen,
      },
      { id: "verkauf.vermarktung", gruppe: "verkauf", titel: "Vertrieb", soll: s.vertrieb },
    );
    const einheitenErloes = o.einheiten.reduce((x, e) => x + (sollpreis(e) ?? 0), 0);
    const vollstaendig = o.einheiten.length > 0 && o.einheiten.every((e) => sollpreis(e) !== null);
    return {
      positionen: pos,
      // Nach „Als Einheiten anlegen“ zählen die Preise der Einheiten, sonst die der Kalkulation.
      erloes: vollstaendig ? einheitenErloes : s.erloes,
      miete: s.miete,
      ohnePreis: 0,
    };
  }
  if (o.objektart === "etw") {
    const sicht: Objekt = {
      ...o,
      kaufpreis: daten.kaufpreis,
      kalkulationEtw: daten.kalkulationEtw,
    };
    const e = etwEingabe(sicht, vorgaben);
    const r = berechneEtw(e);
    const pos: Sollposition[] = [
      { id: "ankauf.kaufpreis", gruppe: "ankauf", titel: "Kaufpreis", soll: e.kaufpreis },
      {
        id: "ankauf.grest",
        gruppe: "ankauf",
        titel: `Grunderwerbsteuer ${zahl(e.grestProzent)} %`,
        soll: r.grest,
      },
      {
        id: "ankauf.notar",
        gruppe: "ankauf",
        titel: `Notar / Grundbuch ${zahl(e.notarProzent)} %`,
        soll: r.notar,
      },
    ];
    if (r.maklerAnkauf > 0)
      pos.push({
        id: "ankauf.makler",
        gruppe: "ankauf",
        titel: "Makler Ankauf",
        soll: r.maklerAnkauf,
      });
    const manuell = daten.kalkulationEtw?.aufwertungManuell;
    if (manuell != null) {
      pos.push({ id: "sanierung.gesamt", gruppe: "sanierung", titel: "Sanierung", soll: manuell });
    } else {
      const k = katalogSumme(daten.kalkulationEtw, vorgaben, e.wohnflaeche);
      for (const g of AUFWERTUNGSKATALOG)
        if ((k.jeGewerk[g.id] ?? 0) > 0)
          pos.push({
            id: `sanierung.${g.id}`,
            gruppe: "sanierung",
            titel: g.titel,
            soll: k.jeGewerk[g.id],
          });
    }
    pos.push(
      {
        id: "laufend.bewirtschaftung",
        gruppe: "laufend",
        titel: `Bewirtschaftung (${zahl(e.monate)} Mon.)`,
        soll: r.bewirtschaftung,
      },
      {
        id: "laufend.finanzierung",
        gruppe: "laufend",
        titel: "Finanzierung (Zinsen + Gebühr)",
        soll: r.finanzierungskosten,
      },
      {
        id: "verkauf.vermarktung",
        gruppe: "verkauf",
        titel: "Vermarktung",
        soll: r.szenarien.mid.vermarktung,
      },
    );
    return { positionen: pos, erloes: r.szenarien.mid.gesamtverkaufspreis ?? 0, miete: 0 };
  }

  const kp = daten.kaufpreis ?? 0;
  const grestSatz = GRUNDERWERBSTEUER[o.bundesland] ?? 5;
  const pos: Sollposition[] = [
    { id: "ankauf.kaufpreis", gruppe: "ankauf", titel: "Kaufpreis", soll: kp },
    {
      id: "ankauf.grest",
      gruppe: "ankauf",
      titel: `Grunderwerbsteuer ${zahl(grestSatz)} %`,
      soll: (kp * grestSatz) / 100,
    },
    {
      id: "ankauf.notar",
      gruppe: "ankauf",
      titel: `Notar / Grundbuch ${zahl(NOTAR_SATZ)} %`,
      soll: (kp * NOTAR_SATZ) / 100,
    },
  ];
  if (o.maklerprovision)
    pos.push({
      id: "ankauf.makler",
      gruppe: "ankauf",
      titel: "Makler Ankauf",
      soll: (kp * o.maklerprovision) / 100,
    });

  const gewerke = art === "aktuell" ? o.sanierung.filter((p) => (p.geplant ?? 0) > 0) : [];
  if (gewerke.length) {
    for (const p of gewerke)
      pos.push({
        id: `sanierung.${p.gewerk}`,
        gruppe: "sanierung",
        titel: GEWERK_TITEL[p.gewerk] ?? p.gewerk,
        soll: p.geplant ?? 0,
      });
  } else if (daten.verkaufsplan?.sanierungsschaetzung) {
    pos.push({
      id: "sanierung.gesamt",
      gruppe: "sanierung",
      titel: "Sanierung (Schätzung)",
      soll: daten.verkaufsplan.sanierungsschaetzung,
    });
  }

  const einheitenErloes = o.einheiten.reduce((s, e) => s + (sollpreis(e) ?? 0), 0);
  const planErloes = (daten.verkaufsplan?.posten ?? []).reduce(
    (s, p) => s + (p.wunschpreis ?? 0),
    0,
  );
  // Einheiten-Preise nur, wenn jede Einheit einen hat — sonst die Verkaufsplanung (halbe Liste = halber Erlös).
  const vollstaendig = o.einheiten.length > 0 && o.einheiten.every((e) => sollpreis(e) !== null);
  const erloes = vollstaendig || planErloes === 0 ? einheitenErloes : planErloes;
  const provision = daten.verkaufsplan?.verkaufsprovision ?? 0;
  pos.push({
    id: "verkauf.vermarktung",
    gruppe: "verkauf",
    titel: "Vermarktung",
    soll: (erloes * provision) / 100,
  });

  const miete = ((o.jahresNettokaltmiete ?? 0) / 12) * vorgaben.monate;
  const ohnePreis =
    vollstaendig || planErloes > 0 ? 0 : o.einheiten.filter((e) => sollpreis(e) === null).length;
  return { positionen: pos, erloes, miete, ohnePreis };
}

/** Soll-Abgabepreis einer Einheit: gesetzter Preis, sonst €/m² × Fläche. */
export function sollpreis(e: Einheit): number | null {
  if (e.verkaufspreis != null) return e.verkaufspreis;
  if (e.vkQm != null && e.wohnflaeche) return e.vkQm * e.wohnflaeche;
  return null;
}

/* ------------------------------------------------------------------ */
/* Ist aus Buchungen                                                    */
/* ------------------------------------------------------------------ */

/** Buchungen dieses Objekts: zugeordnet oder mit seinem Kürzel als Kostenstelle. */
export function buchungenVon(o: Objekt, alle: Kostenbuchung[]): Kostenbuchung[] {
  const k = o.kuerzel?.trim().toUpperCase();
  return alle.filter(
    (b) =>
      b.objektId === o.id || (!b.objektId && !!k && b.kostenstelle?.trim().toUpperCase() === k),
  );
}

/**
 * Ist je Position: Ausgaben (negative Beträge) als Kosten, Miete als Einnahme.
 * Der Kaufpreis gilt ohne Buchung als bezahlt — er ist beurkundet. Gewerke
 * ohne Buchung nehmen den von Hand eingetragenen Ist-Betrag (Reiter Sanierung).
 */
export function istJePosition(o: Objekt, buchungen: Kostenbuchung[]): Record<string, number> {
  const ist: Record<string, number> = {};
  for (const b of buchungen) {
    if (!b.kalkPosition) continue;
    ist[b.kalkPosition] =
      (ist[b.kalkPosition] ?? 0) + (b.kalkPosition === MIETE ? b.betrag : -b.betrag);
  }
  if (ist["ankauf.kaufpreis"] === undefined && o.kaufpreis && o.stufe === "angekauft")
    ist["ankauf.kaufpreis"] = o.kaufpreis;
  // Bis zur Qonto-Anbindung: von Hand eingetragene Ist-Beträge der Gewerke gelten, solange keine Buchung da ist.
  for (const p of o.sanierung) {
    const id = `sanierung.${p.gewerk}`;
    if (ist[id] === undefined && (p.tatsaechlich ?? 0) > 0) ist[id] = p.tatsaechlich!;
  }
  return ist;
}

/* ------------------------------------------------------------------ */
/* Rechnung                                                             */
/* ------------------------------------------------------------------ */

export interface Zahlenzeile extends Sollposition {
  ist: number;
  abgeschlossen: boolean;
  prognose: number;
  /** Ist − Soll (positiv = teurer als geplant). */
  abweichung: number;
}

export interface Zahlengruppe {
  id: Positionsgruppe;
  titel: string;
  soll: number;
  ist: number;
  zeilen: Zahlenzeile[];
  /** Ist / Soll, null ohne Soll. */
  verbrauch: number | null;
}

export interface Zahlenergebnis {
  gruppen: Zahlengruppe[];
  kostenSoll: number;
  kostenIst: number;
  kostenPrognose: number;
  miete: { soll: number; ist: number; prognose: number };
  erloesSoll: number;
  erloesPrognose: number;
  gewinnSoll: number;
  gewinnPrognose: number;
  /** Gewinn Prognose − Gewinn Soll (negativ = schlechter). */
  abweichung: number;
  /** Bisher bezahlt (Kosten Ist) im Verhältnis zum Soll. */
  bezahltQuote: number | null;
}

export function zahlenRechnen(
  soll: Sollstand,
  ist: Record<string, number>,
  abgeschlossen: Record<string, string | null | undefined>,
  erloesPrognose: number = soll.erloes,
): Zahlenergebnis {
  // Positionen mit Buchungen, die im Stand fehlen (z. B. ein später dazugekommenes Gewerk), erscheinen mit Soll 0.
  const bekannt = new Set(soll.positionen.map((p) => p.id));
  const extra: Sollposition[] = Object.keys(ist)
    .filter((id) => !bekannt.has(id) && id !== MIETE)
    .map((id) => {
      const [g, rest] = id.split(".");
      const gruppe = (POSITIONSGRUPPEN.some((x) => x.id === g) ? g : "laufend") as Positionsgruppe;
      return { id, gruppe, titel: GEWERK_TITEL[rest] ?? rest ?? id, soll: 0 };
    });

  const zeilen: Zahlenzeile[] = [...soll.positionen, ...extra].map((p) => {
    const i = ist[p.id] ?? 0;
    const fertig = !!abgeschlossen[p.id];
    return {
      ...p,
      ist: i,
      abgeschlossen: fertig,
      prognose: fertig ? i : Math.max(p.soll, i),
      abweichung: i - p.soll,
    };
  });

  const gruppen = POSITIONSGRUPPEN.map((g) => {
    const z = zeilen.filter((x) => x.gruppe === g.id);
    const s = z.reduce((a, x) => a + x.soll, 0);
    const i = z.reduce((a, x) => a + x.ist, 0);
    return { ...g, soll: s, ist: i, zeilen: z, verbrauch: s > 0 ? i / s : null };
  }).filter((g) => g.zeilen.length > 0);

  const kostenSoll = zeilen.reduce((a, x) => a + x.soll, 0);
  const kostenIst = zeilen.reduce((a, x) => a + x.ist, 0);
  const kostenPrognose = zeilen.reduce((a, x) => a + x.prognose, 0);
  const mieteIst = ist[MIETE] ?? 0;
  const mieteFertig = !!abgeschlossen[MIETE];
  const miete = {
    soll: soll.miete,
    ist: mieteIst,
    // Einnahmen vorsichtig: offen → was geplant ist, höchstens was schon da ist, wenn mehr.
    prognose: mieteFertig ? mieteIst : Math.max(soll.miete, mieteIst),
  };
  const gewinnSoll = soll.erloes - kostenSoll + miete.soll;
  const gewinnPrognose = erloesPrognose - kostenPrognose + miete.prognose;
  return {
    gruppen,
    kostenSoll,
    kostenIst,
    kostenPrognose,
    miete,
    erloesSoll: soll.erloes,
    erloesPrognose,
    gewinnSoll,
    gewinnPrognose,
    abweichung: gewinnPrognose - gewinnSoll,
    bezahltQuote: kostenSoll > 0 ? kostenIst / kostenSoll : null,
  };
}

/* ------------------------------------------------------------------ */
/* Je Einheit (MFH)                                                     */
/* ------------------------------------------------------------------ */

export interface Einheitenzeile {
  einheit: Einheit;
  soll: number;
  /** Tatsächlicher Preis ab Beurkundung, sonst Soll. */
  ist: number;
  verkauft: boolean;
  /** Kosten anteilig nach Soll-Abgabepreis. */
  kosten: number;
  gewinn: number;
  marge: number | null;
}

/**
 * Erlös und Gewinn je Einheit. `kostenNetto` = Gesamtkosten abzüglich Miete;
 * verteilt nach dem geplanten Abgabepreis (teure Wohnung trägt mehr).
 */
export function jeEinheit(
  einheiten: Einheit[],
  kostenNetto: number,
): {
  zeilen: Einheitenzeile[];
  summe: { soll: number; ist: number; kosten: number; gewinn: number; verkauft: number };
} {
  const sollSumme = einheiten.reduce((s, e) => s + (sollpreis(e) ?? 0), 0);
  const zeilen = einheiten.map((e) => {
    const soll = sollpreis(e) ?? 0;
    const verkauft = e.verkaufspreisIst != null;
    const ist = e.verkaufspreisIst ?? soll;
    const kosten = sollSumme > 0 ? (kostenNetto * soll) / sollSumme : 0;
    const gewinn = ist - kosten;
    return {
      einheit: e,
      soll,
      ist,
      verkauft,
      kosten,
      gewinn,
      marge: ist > 0 ? gewinn / ist : null,
    };
  });
  return {
    zeilen,
    summe: {
      soll: sollSumme,
      ist: zeilen.reduce((s, z) => s + z.ist, 0),
      kosten: zeilen.reduce((s, z) => s + z.kosten, 0),
      gewinn: zeilen.reduce((s, z) => s + z.gewinn, 0),
      verkauft: zeilen.filter((z) => z.verkauft).length,
    },
  };
}

/** Erlös-Prognose: verkaufte Einheiten mit Ist-Preis, der Rest mit Soll. */
export function erloesPrognose(o: Objekt, sollErloes: number): number {
  if (o.einheiten.length === 0) return sollErloes;
  const verkauft = o.einheiten.filter((e) => e.verkaufspreisIst != null);
  if (verkauft.length === 0) return sollErloes;
  const differenz = verkauft.reduce((s, e) => s + (e.verkaufspreisIst! - (sollpreis(e) ?? 0)), 0);
  return sollErloes + differenz;
}

function zahl(n: number): string {
  return n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
}
