/**
 * Kalkulation Mehrfamilienhaus (VEREINFACHUNG 14, Timos Excel
 * „Grundkalkulation MFH Kasernstr. 8/10“, Entwurf „MFH“).
 *
 * Rechnet ungerundet; gerundet wird nur in der Anzeige. Abweichend vom Excel
 * stehen die Kaufnebenkosten einzeln (Grunderwerbsteuer nach Bundesland,
 * Notar/Grundbuch, Makler) statt pauschal 10 %.
 *
 * Residual zirkelfrei: die Finanzierung hängt am Kaufpreis, also wird nach
 * dem Kaufpreis aufgelöst:
 *   k = (1 − EK) × Zins × Laufzeit/12
 *   R = (Erlös − S − V − Rücklagen − Puffer − Marge + Miete − k·(S + Puffer)) / (1 + k)
 *   Max. Kaufpreis = R / (1 + NK-Satz)
 */
import {
  AUFWERTUNGSKATALOG,
  positionsBetrag,
  type EtwVorgaben,
  type Gewerk,
} from "./kalkulationEtw";
import { GRUNDERWERBSTEUER, type Einheit, type Objekt } from "./objekte";

/* ------------------------------------------------------------------ */
/* Daten                                                                */
/* ------------------------------------------------------------------ */

export type MfhTyp = "wohnung" | "gewerbe";

export interface MfhEinheit {
  id: string;
  /** „EG links“ */
  lage: string;
  /** „Kasernstr. 8“ — bei Paketen; leer = das Haus selbst. */
  haus: string;
  typ: MfhTyp;
  /** Mietverhältnis, frei: „Vermietet (WG)“, „Leerstand“ … */
  status: string;
  flaeche: number;
  /** Verkaufspreis €/m². */
  vkQm: number;
  sanierung: number;
  /** Nettokaltmiete heute (€/Monat). */
  nkmIst: number;
  /** Nettokaltmiete nach Neuvermietung (€/Monat). */
  nkmNeu: number;
}

/** Je Objekt gespeichert (`Objekt.kalkulationMfh`); fehlende Werte kommen aus den Vorgaben. */
export interface MfhKalkulation {
  /** Angebot je Haus (Schlüssel = Hausname). */
  angebote?: Record<string, number | null>;
  grestProzent?: number | null;
  notarProzent?: number | null;
  maklerProzent?: number | null;
  vertriebProzent?: number | null;
  ruecklagen?: number | null;
  puffer?: number | null;
  sanierungAllgemein?: number | null;
  ekQuoteProzent?: number | null;
  zinsProzent?: number | null;
  laufzeitMonate?: number | null;
  mietanteilProzent?: number | null;
  zielmargeProzent?: number | null;
  zielrenditeProzent?: number | null;
  zielrenditeGewerbeProzent?: number | null;
  baujahr?: number | null;
  /** Einheitenliste im Ankauf. Fehlt sie, gelten die Einheiten des Objekts. */
  einheiten?: MfhEinheit[];
  /** Sanierung im Detail: Menge je Position (Ja/Nein = 1). */
  katalog?: Record<string, number>;
  preise?: Record<string, number>;
}

export interface MfhVorgaben {
  notarProzent: number;
  vertriebProzent: number;
  ruecklagen: number;
  puffer: number;
  ekQuoteProzent: number;
  zinsProzent: number;
  laufzeitMonate: number;
  mietanteilProzent: number;
  zielmargeProzent: number;
  zielrenditeProzent: number;
  zielrenditeGewerbeProzent: number;
}

export const STANDARD_MFH_VORGABEN: MfhVorgaben = {
  notarProzent: 2,
  vertriebProzent: 0,
  ruecklagen: 40_000,
  puffer: 15_000,
  ekQuoteProzent: 10,
  zinsProzent: 5.8,
  laufzeitMonate: 12,
  mietanteilProzent: 50,
  zielmargeProzent: 20,
  zielrenditeProzent: 3.5,
  zielrenditeGewerbeProzent: 5,
};

/** Gilt für MFH und Wohn-/Geschäftshaus (Timo 13.11.2026); das EFH behält die Verkaufsplanung. */
export function hatMfhKalkulation(o: Pick<Objekt, "objektart">): boolean {
  return o.objektart === "mfh" || o.objektart === "whg_geschaeftshaus";
}

/* ------------------------------------------------------------------ */
/* Sanierung im Detail                                                  */
/* ------------------------------------------------------------------ */

/** Nur beim Haus: Gemeinschaftsflächen. Alles andere wie bei der ETW. */
export const HAUS_GEWERKE: Gewerk[] = [
  {
    id: "treppenhaus_gemeinschaft",
    titel: "Treppenhaus & Gemeinschaft",
    positionen: [
      {
        id: "treppenhaus_renovieren",
        titel: "Treppenhaus renovieren",
        art: "menge",
        einheit: "Stück",
        preis: 1000,
      },
      {
        id: "briefkastenanlage",
        titel: "Briefkastenanlage",
        art: "menge",
        einheit: "Stück",
        preis: 150,
      },
      {
        id: "gegensprechanlage",
        titel: "Klingel- / Gegensprechanlage",
        art: "pauschal",
        preis: 3500,
      },
      {
        id: "kellerdecke_daemmen",
        titel: "Kellerdecke dämmen",
        art: "menge",
        einheit: "m²",
        preis: 25,
      },
    ],
  },
];

export const MFH_KATALOG: Gewerk[] = [...AUFWERTUNGSKATALOG, ...HAUS_GEWERKE];

export function mfhPreis(
  id: string,
  standard: number,
  kalk: MfhKalkulation | null | undefined,
  etw: EtwVorgaben,
): number {
  return kalk?.preise?.[id] ?? etw.preise[id] ?? standard;
}

/** Summe des Katalogs; Flächenpositionen × Gesamtfläche des Hauses. */
export function mfhKatalogSumme(
  kalk: MfhKalkulation | null | undefined,
  etw: EtwVorgaben,
  flaeche: number,
): { jeGewerk: Record<string, number>; gesamt: number } {
  const jeGewerk: Record<string, number> = {};
  let gesamt = 0;
  for (const g of MFH_KATALOG) {
    let s = 0;
    for (const p of g.positionen)
      s += positionsBetrag(
        p,
        kalk?.katalog?.[p.id] ?? 0,
        mfhPreis(p.id, p.preis, kalk, etw),
        flaeche,
      );
    jeGewerk[g.id] = s;
    gesamt += s;
  }
  return { jeGewerk, gesamt };
}

/* ------------------------------------------------------------------ */
/* Eingabe auflösen                                                     */
/* ------------------------------------------------------------------ */

export interface MfhEingabe {
  angebote: { haus: string; preis: number }[];
  grestProzent: number;
  notarProzent: number;
  maklerProzent: number;
  vertriebProzent: number;
  ruecklagen: number;
  puffer: number;
  sanierungAllgemein: number;
  ekQuoteProzent: number;
  zinsProzent: number;
  laufzeitMonate: number;
  mietanteilProzent: number;
  zielmargeProzent: number;
  zielrenditeProzent: number;
  zielrenditeGewerbeProzent: number;
  einheiten: MfhEinheit[];
}

/** Einheiten des Objekts als Kalkulationszeilen (wenn die Kalkulation noch keine eigene Liste hat). */
export function ausObjektEinheiten(o: Objekt): MfhEinheit[] {
  return o.einheiten.map((e: Einheit) => ({
    id: e.id,
    lage: e.bezeichnung,
    haus: e.haus ?? "",
    typ: e.nutzung === "gewerbe" ? "gewerbe" : "wohnung",
    status: "",
    flaeche: e.wohnflaeche || 0,
    vkQm: e.vkQm ?? (e.verkaufspreis && e.wohnflaeche ? e.verkaufspreis / e.wohnflaeche : 0),
    sanierung: e.sanierung ?? 0,
    nkmIst: e.nkmIst ?? e.kaltmiete ?? 0,
    nkmNeu: e.nkmNeu ?? 0,
  }));
}

/** Die Häuser im Paket, in der Reihenfolge der Einheiten. Ohne Angabe: das Objekt selbst. */
export function haeuserVon(einheiten: MfhEinheit[], fallback: string): string[] {
  const liste = [...new Set(einheiten.map((e) => e.haus.trim()).filter(Boolean))];
  return liste.length ? liste : [fallback];
}

export function mfhEingabe(o: Objekt, v: MfhVorgaben): MfhEingabe {
  const k = o.kalkulationMfh ?? {};
  const einheiten = k.einheiten ?? ausObjektEinheiten(o);
  const haeuser = haeuserVon(einheiten, o.strasse);
  const angebote = haeuser.map((haus, i) => ({
    haus,
    // Ohne Angabe: der Kaufpreis des Objekts beim ersten Haus.
    preis: k.angebote?.[haus] ?? (i === 0 && haeuser.length === 1 ? (o.kaufpreis ?? 0) : 0),
  }));
  return {
    angebote,
    grestProzent: k.grestProzent ?? GRUNDERWERBSTEUER[o.bundesland] ?? 5,
    notarProzent: k.notarProzent ?? v.notarProzent,
    maklerProzent: k.maklerProzent ?? o.maklerprovision ?? 0,
    vertriebProzent: k.vertriebProzent ?? v.vertriebProzent,
    ruecklagen: k.ruecklagen ?? v.ruecklagen,
    puffer: k.puffer ?? v.puffer,
    sanierungAllgemein: k.sanierungAllgemein ?? 0,
    ekQuoteProzent: k.ekQuoteProzent ?? v.ekQuoteProzent,
    zinsProzent: k.zinsProzent ?? v.zinsProzent,
    laufzeitMonate: k.laufzeitMonate ?? v.laufzeitMonate,
    mietanteilProzent: k.mietanteilProzent ?? v.mietanteilProzent,
    zielmargeProzent: k.zielmargeProzent ?? v.zielmargeProzent,
    zielrenditeProzent: k.zielrenditeProzent ?? v.zielrenditeProzent,
    zielrenditeGewerbeProzent: k.zielrenditeGewerbeProzent ?? v.zielrenditeGewerbeProzent,
    einheiten,
  };
}

/* ------------------------------------------------------------------ */
/* Rechnung                                                             */
/* ------------------------------------------------------------------ */

export interface MfhSpalte {
  kaufpreis: number;
  nebenkosten: number;
  sanierung: number;
  puffer: number;
  /** Gesamtinvestition = Kaufpreis + Nebenkosten + Sanierung + Puffer. */
  gik: number;
  /** Zinsen abzüglich Mieteinnahmen. */
  finanzierung: number;
  vertrieb: number;
  ruecklagen: number;
  gesamtkosten: number;
  erloes: number;
  gewinn: number;
  margeErloes: number | null;
  margeGik: number | null;
  ekRendite: number | null;
  preisJeQm: number | null;
  faktorIst: number | null;
  faktorNeu: number | null;
}

export interface MfhEinheitErgebnis extends MfhEinheit {
  preis: number;
  renditeIst: number | null;
  renditeNeu: number | null;
  /** Preis, den die neue Miete bei der Zielrendite trägt. */
  preisBeiZielrendite: number;
  /** ≥ 0 passt, < 0 = so viel liegt der Preis darüber. */
  check: number;
}

export interface MfhErgebnis {
  flaeche: number;
  erloes: number;
  nkmIstPa: number;
  nkmNeuPa: number;
  sanierungEinheiten: number;
  sanierung: number;
  vertrieb: number;
  nkSatz: number;
  mieteWaehrendAbverkauf: number;
  marge: number;
  maxKaufpreis: number;
  angebot: number;
  spielraum: number;
  zumAngebot: MfhSpalte;
  beiZielmarge: MfhSpalte;
  haeuser: { haus: string; angebot: number; anteil: number; max: number; differenz: number }[];
  einheiten: MfhEinheitErgebnis[];
}

export function berechneMfh(e: MfhEingabe): MfhErgebnis {
  const einheiten0 = e.einheiten.map((x) => ({ ...x, preis: x.flaeche * x.vkQm }));
  const flaeche = einheiten0.reduce((s, x) => s + x.flaeche, 0);
  const erloes = einheiten0.reduce((s, x) => s + x.preis, 0);
  const nkmIstPa = einheiten0.reduce((s, x) => s + x.nkmIst, 0) * 12;
  const nkmNeuPa = einheiten0.reduce((s, x) => s + x.nkmNeu, 0) * 12;
  const sanierungEinheiten = einheiten0.reduce((s, x) => s + x.sanierung, 0);
  const S = e.sanierungAllgemein + sanierungEinheiten;
  const P = e.puffer;
  const Rue = e.ruecklagen;
  const V = (erloes * e.vertriebProzent) / 100;
  const nk = (e.grestProzent + e.notarProzent + e.maklerProzent) / 100;
  const ek = e.ekQuoteProzent / 100;
  const k = (((1 - ek) * e.zinsProzent) / 100) * (e.laufzeitMonate / 12);
  const miete = ((nkmIstPa * e.laufzeitMonate) / 12) * (e.mietanteilProzent / 100);
  const M = (erloes * e.zielmargeProzent) / 100;
  const R = (erloes - S - V - Rue - P - M + miete - k * (S + P)) / (1 + k);
  const maxKaufpreis = R / (1 + nk);
  const angebot = e.angebote.reduce((s, a) => s + a.preis, 0);

  const spalte = (kp: number): MfhSpalte => {
    const nebenkosten = kp * nk;
    const gik = kp + nebenkosten + S + P;
    const finanzierung = k * gik - miete;
    const gesamtkosten = gik + finanzierung + V + Rue;
    const gewinn = erloes - gesamtkosten;
    const ekBetrag = gik * ek;
    return {
      kaufpreis: kp,
      nebenkosten,
      sanierung: S,
      puffer: P,
      gik,
      finanzierung,
      vertrieb: V,
      ruecklagen: Rue,
      gesamtkosten,
      erloes,
      gewinn,
      margeErloes: erloes > 0 ? gewinn / erloes : null,
      margeGik: gik > 0 ? gewinn / gik : null,
      ekRendite: ekBetrag > 0 ? gewinn / ekBetrag : null,
      preisJeQm: flaeche > 0 ? kp / flaeche : null,
      faktorIst: nkmIstPa > 0 ? kp / nkmIstPa : null,
      faktorNeu: nkmNeuPa > 0 ? kp / nkmNeuPa : null,
    };
  };

  const erloesJeHaus = new Map<string, number>();
  for (const x of einheiten0) {
    const h = x.haus.trim() || e.angebote[0]?.haus || "";
    erloesJeHaus.set(h, (erloesJeHaus.get(h) ?? 0) + x.preis);
  }
  const haeuser = e.angebote.map((a) => {
    const anteil =
      erloes > 0 ? (erloesJeHaus.get(a.haus) ?? 0) / erloes : e.angebote.length === 1 ? 1 : 0;
    const max = maxKaufpreis * anteil;
    return { haus: a.haus, angebot: a.preis, anteil, max, differenz: max - a.preis };
  });

  const einheiten = einheiten0.map((x) => {
    const ziel = (x.typ === "gewerbe" ? e.zielrenditeGewerbeProzent : e.zielrenditeProzent) / 100;
    const preisBeiZielrendite = ziel > 0 ? (x.nkmNeu * 12) / ziel : 0;
    return {
      ...x,
      renditeIst: x.preis > 0 ? (x.nkmIst * 12) / x.preis : null,
      renditeNeu: x.preis > 0 ? (x.nkmNeu * 12) / x.preis : null,
      preisBeiZielrendite,
      check: preisBeiZielrendite - x.preis,
    };
  });

  return {
    flaeche,
    erloes,
    nkmIstPa,
    nkmNeuPa,
    sanierungEinheiten,
    sanierung: S,
    vertrieb: V,
    nkSatz: nk,
    mieteWaehrendAbverkauf: miete,
    marge: M,
    maxKaufpreis,
    angebot,
    spielraum: maxKaufpreis - angebot,
    zumAngebot: spalte(angebot),
    beiZielmarge: spalte(maxKaufpreis),
    haeuser,
    einheiten,
  };
}

/* ------------------------------------------------------------------ */
/* „Als Einheiten anlegen“                                              */
/* ------------------------------------------------------------------ */

/**
 * Kalkulationszeilen → Einheiten des Objekts. Bestehende (gleiche ID oder
 * gleiche Bezeichnung) werden ergänzt, neue angelegt, nichts gelöscht.
 */
export function alsEinheiten(o: Objekt, zeilen: MfhEinheit[], neueId: () => string): Einheit[] {
  const liste = [...o.einheiten];
  for (const z of zeilen) {
    const i = liste.findIndex(
      (e) => e.id === z.id || e.bezeichnung.trim().toLowerCase() === z.lage.trim().toLowerCase(),
    );
    const teil: Partial<Einheit> = {
      bezeichnung: z.lage,
      haus: z.haus || null,
      wohnflaeche: z.flaeche,
      nutzung: z.typ === "gewerbe" ? "gewerbe" : "etw",
      nkmIst: z.nkmIst,
      kaltmiete: z.nkmIst,
      nkmNeu: z.nkmNeu,
      vkQm: z.vkQm,
      sanierung: z.sanierung,
      verkaufspreis: z.flaeche * z.vkQm,
    };
    if (i >= 0) liste[i] = { ...liste[i], ...teil };
    else
      liste.push({
        id: neueId(),
        geschoss: "",
        zimmer: 0,
        status: "geplant",
        kaeufer: null,
        kaeuferKontakt: null,
        verkauftAm: null,
        verkaufspreis: null,
        kaltmiete: null,
        bezeichnung: "",
        wohnflaeche: 0,
        ...teil,
      } as Einheit);
  }
  return liste;
}

/* ------------------------------------------------------------------ */
/* Für Zahlen, Abschluss, Bankpaket: Soll zu einem Kaufpreis            */
/* ------------------------------------------------------------------ */

export interface MfhSoll {
  kaufpreis: number;
  grest: number;
  notar: number;
  makler: number;
  nebenkosten: number;
  sanierungAllgemein: number;
  sanierungEinheiten: number;
  puffer: number;
  /** Zinsen brutto (ohne Mieteinnahmen). */
  zinsen: number;
  ruecklagen: number;
  vertrieb: number;
  miete: number;
  erloes: number;
  gewinn: number;
  gik: number;
}

/**
 * Das Soll der MFH-Kalkulation zu einem Kaufpreis — dem beurkundeten, sonst
 * der Summe der Angebote. `kalk` ist der Stand (eingefroren oder aktuell).
 */
export function mfhSoll(
  o: Objekt,
  kalk: MfhKalkulation | null | undefined,
  kaufpreis: number | null,
  v: MfhVorgaben = STANDARD_MFH_VORGABEN,
): MfhSoll {
  const e = mfhEingabe({ ...o, kalkulationMfh: kalk ?? {} }, v);
  const kp = kaufpreis ?? e.angebote.reduce((s, a) => s + a.preis, 0);
  const r = berechneMfh({ ...e, angebote: [{ haus: e.angebote[0]?.haus ?? "", preis: kp }] });
  const s = r.zumAngebot;
  return {
    kaufpreis: kp,
    grest: (kp * e.grestProzent) / 100,
    notar: (kp * e.notarProzent) / 100,
    makler: (kp * e.maklerProzent) / 100,
    nebenkosten: s.nebenkosten,
    sanierungAllgemein: e.sanierungAllgemein,
    sanierungEinheiten: r.sanierungEinheiten,
    puffer: s.puffer,
    zinsen: s.finanzierung + r.mieteWaehrendAbverkauf,
    ruecklagen: s.ruecklagen,
    vertrieb: s.vertrieb,
    miete: r.mieteWaehrendAbverkauf,
    erloes: r.erloes,
    gewinn: s.gewinn,
    gik: s.gik,
  };
}
