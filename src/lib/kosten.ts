/**
 * Ist-Kosten je Objekt (Vereinfachung 17) — Typen und Zuordnung.
 *
 * Quelle ist Qonto über die Kostenstelle (= Objektkürzel). Bis zur Anbindung
 * kommen Buchungen von Hand oder per CSV. Die Anzeige („Zahlen“: Soll · Ist ·
 * Abweichung) folgt in V2. In Supabase: `kosten_buchungen`, `kosten_regeln`.
 */

export type Buchungsherkunft = "hand" | "csv" | "qonto";

export interface Kostenbuchung {
  id: string;
  gesellschaftId: string | null;
  objektId: string | null;
  /** Eindeutig, sobald aus Qonto. */
  qontoId: string | null;
  datum: string;
  /** Ausgaben negativ, wie in Qonto. */
  betrag: number;
  empfaenger: string;
  verwendungszweck: string | null;
  /** Objektkürzel aus Qonto (z. B. UHL5). */
  kostenstelle: string | null;
  /** Kalkulationsposition, z. B. „sanierung.elektrik“. Null = noch zuzuordnen. */
  kalkPosition: string | null;
  belegLink: string | null;
  herkunft: Buchungsherkunft;
  zugeordnetAm: string | null;
}

/** „Empfänger → Position merken“. */
export interface Kostenregel {
  id: string;
  empfaengerMuster: string;
  kalkPosition: string;
  treffer: number;
}

const einfach = (t: string) =>
  t
    .toLowerCase()
    .replace(/\b(gmbh|ug|ag|kg|e\.?k\.?|& co\.?)\b/g, " ")
    .replace(/[^a-z0-9äöüß]+/g, " ")
    .trim();

/** Vorschlag aus den gemerkten Regeln: längstes passendes Muster gewinnt. */
export function positionVorschlag(empfaenger: string, regeln: Kostenregel[]): string | null {
  const e = einfach(empfaenger);
  if (!e) return null;
  const passend = regeln
    .filter((r) => {
      const m = einfach(r.empfaengerMuster);
      return m !== "" && e.includes(m);
    })
    .sort((a, b) => b.empfaengerMuster.length - a.empfaengerMuster.length || b.treffer - a.treffer);
  return passend[0]?.kalkPosition ?? null;
}

/** Buchung gehört zum Objekt, wenn die Kostenstelle dem Kürzel entspricht. */
export function gehoertZu(
  b: Pick<Kostenbuchung, "kostenstelle">,
  kuerzel: string | null | undefined,
): boolean {
  if (!kuerzel || !b.kostenstelle) return false;
  return b.kostenstelle.trim().toUpperCase() === kuerzel.trim().toUpperCase();
}

/* ------------------------------------------------------------------ */
/* CSV aus Qonto (bis zur Anbindung)                                    */
/* ------------------------------------------------------------------ */

/** Eine Zeile aus dem CSV, noch ohne ID und Zuordnung. */
export type Buchungsentwurf = Omit<
  Kostenbuchung,
  "id" | "kalkPosition" | "zugeordnetAm" | "objektId" | "gesellschaftId"
>;

/** Spalten des Qonto-Exports (deutsch und englisch), erkannt am Kopf. */
const SPALTEN: { feld: keyof Buchungsentwurf; muster: RegExp }[] = [
  { feld: "qontoId", muster: /^(transaction id|transaktions-?id|id)$/i },
  {
    feld: "datum",
    muster: /(settlement date|abwicklungsdatum|buchungsdatum|operation date|^datum|^date)/i,
  },
  { feld: "betrag", muster: /(total amount|^betrag|^amount)/i },
  { feld: "empfaenger", muster: /(counterparty|gegenpartei|empfänger|empfaenger)/i },
  { feld: "verwendungszweck", muster: /(reference|referenz|verwendungszweck)/i },
  { feld: "kostenstelle", muster: /(label|etikett|kostenstelle|cost cent)/i },
  { feld: "belegLink", muster: /(attachment|beleg|receipt)/i },
];

/** Eine CSV-Zeile mit Anführungszeichen und Trennzeichen in Feldern. */
function felder(zeile: string, trenner: string): string[] {
  const aus: string[] = [];
  let feld = "";
  let inQuote = false;
  for (let i = 0; i < zeile.length; i++) {
    const c = zeile[i];
    if (inQuote) {
      if (c === '"' && zeile[i + 1] === '"') {
        feld += '"';
        i++;
      } else if (c === '"') inQuote = false;
      else feld += c;
    } else if (c === '"') inQuote = true;
    else if (c === trenner) {
      aus.push(feld.trim());
      feld = "";
    } else feld += c;
  }
  aus.push(feld.trim());
  return aus;
}

/** „-1.234,56“, „-1234.56“, „1 234,56 €“ → Zahl. */
export function betragLesen(text: string): number | null {
  let t = text.replace(/[€\s]/g, "").replace(/EUR/i, "");
  if (!t) return null;
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** „2026-11-11“, „11.11.2026“, „11/11/2026 10:00“ → „2026-11-11“. */
export function datumLesen(text: string): string | null {
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const de = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (de) return `${de[3]}-${de[2].padStart(2, "0")}-${de[1].padStart(2, "0")}`;
  return null;
}

/**
 * Qonto-CSV lesen. Erkennt Trennzeichen (; oder ,) und Spalten am Kopf.
 * Zeilen ohne Datum oder Betrag werden übersprungen und gezählt.
 */
export function csvLesen(text: string): {
  buchungen: Buchungsentwurf[];
  uebersprungen: number;
  fehler: string | null;
} {
  const zeilen = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((z) => z.trim() !== "");
  if (zeilen.length < 2)
    return { buchungen: [], uebersprungen: 0, fehler: "Keine Daten gefunden." };
  const trenner =
    (zeilen[0].match(/;/g)?.length ?? 0) > (zeilen[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const kopf = felder(zeilen[0], trenner);
  const index: Partial<Record<keyof Buchungsentwurf, number>> = {};
  for (const { feld, muster } of SPALTEN) {
    const i = kopf.findIndex((k, j) => muster.test(k) && !Object.values(index).includes(j));
    if (i >= 0) index[feld] = i;
  }
  if (index.datum === undefined || index.betrag === undefined)
    return {
      buchungen: [],
      uebersprungen: 0,
      fehler: "Spalten für Datum und Betrag nicht gefunden.",
    };

  const buchungen: Buchungsentwurf[] = [];
  let uebersprungen = 0;
  for (const z of zeilen.slice(1)) {
    const f = felder(z, trenner);
    const wert = (feld: keyof Buchungsentwurf) =>
      index[feld] !== undefined ? (f[index[feld]!] ?? "") : "";
    const datum = datumLesen(wert("datum"));
    const betrag = betragLesen(wert("betrag"));
    if (!datum || betrag === null) {
      uebersprungen++;
      continue;
    }
    buchungen.push({
      qontoId: wert("qontoId") || null,
      datum,
      betrag,
      empfaenger: wert("empfaenger"),
      verwendungszweck: wert("verwendungszweck") || null,
      kostenstelle: wert("kostenstelle") || null,
      belegLink: wert("belegLink") || null,
      herkunft: "csv",
    });
  }
  return { buchungen, uebersprungen, fehler: null };
}

/** Gleiche Buchung? Über die Qonto-ID, ohne ID über Datum, Betrag und Empfänger. */
export function istDieselbeBuchung(
  a: Pick<Kostenbuchung, "qontoId" | "datum" | "betrag" | "empfaenger">,
  b: typeof a,
): boolean {
  if (a.qontoId && b.qontoId) return a.qontoId === b.qontoId;
  return (
    a.datum === b.datum &&
    a.betrag === b.betrag &&
    a.empfaenger.trim().toLowerCase() === b.empfaenger.trim().toLowerCase()
  );
}

/** Regel merken: gleiches Muster zählt hoch bzw. bekommt die neue Position. */
export function regelMerken(
  regeln: Kostenregel[],
  empfaenger: string,
  position: string,
  neueId: () => string,
): Kostenregel[] {
  const muster = empfaenger.trim();
  if (!muster) return regeln;
  const vorhanden = regeln.find((r) => r.empfaengerMuster.toLowerCase() === muster.toLowerCase());
  if (vorhanden)
    return regeln.map((r) =>
      r === vorhanden ? { ...r, kalkPosition: position, treffer: r.treffer + 1 } : r,
    );
  return [
    ...regeln,
    { id: neueId(), empfaengerMuster: muster, kalkPosition: position, treffer: 1 },
  ];
}
