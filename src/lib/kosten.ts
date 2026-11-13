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
