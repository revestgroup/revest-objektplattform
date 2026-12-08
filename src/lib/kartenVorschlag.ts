/**
 * Vorausfüllen Stufe 1 ohne KI (Nachtrag N4): Regeln auf dem PDF-Text.
 *  - Firmenname → Gesellschaft („AUVERO GmbH“ → Auvero)
 *  - Objektkürzel bzw. Adresse → Projekt
 *  - Stichworte → Art (Rechnung, Bescheid, Vertrag …)
 *  - Ablauf-/Fälligkeitsdatum → Fällig am
 *  - Dateiname nach Konvention JJJJ-MM-TT_Kürzel_Dokumentart_Beschreibung
 * Lieber kein Vorschlag als ein falscher: was nicht sicher erkannt wird, bleibt leer.
 */
import { KARTENARTEN, type Kartenart } from "./backoffice";
import type { Gesellschaft } from "./gesellschaften";
import type { Objekt } from "./objekte";
import { dateinameVorschlag, endungVon } from "./scan";

export interface Kartenvorschlag {
  gesellschaft?: string;
  objektId?: string;
  art?: Kartenart;
  faelligAm?: string;
  absender?: string;
  dateiname?: string;
}

const einfach = (t: string) =>
  t
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/\s+/g, " ");

const RECHTSFORM = /\b(gmbh\s*&\s*co\.?\s*kg|gmbh|ag|kg|ug|mbh|ohg|gbr|e\.\s?k\.|e\.v\.)/i;

/** Gesellschaft, deren Name (mit oder ohne Rechtsform) im Text steht — nur bei genau einem Treffer. */
export function gesellschaftImText(text: string, gesellschaften: Gesellschaft[]): string | null {
  const t = einfach(text);
  const voll = gesellschaften.filter((g) => t.includes(einfach(g.name)));
  if (voll.length === 1) return voll[0].id;
  if (voll.length > 1) return null;
  const kurz = gesellschaften.filter((g) => {
    const ohne = einfach(g.name.replace(RECHTSFORM, "")).trim();
    return (
      ohne.length >= 4 && new RegExp(`\\b${ohne.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)
    );
  });
  return kurz.length === 1 ? kurz[0].id : null;
}

/** Objekt über Kürzel (als ganzes Wort) oder Straße mit Hausnummer — nur bei genau einem Treffer. */
export function objektImText(text: string, objekte: Objekt[]): string | null {
  const gross = text.toUpperCase();
  const perKuerzel = objekte.filter(
    (o) => o.kuerzel && o.kuerzel.length >= 3 && new RegExp(`\\b${o.kuerzel}\\b`).test(gross),
  );
  if (perKuerzel.length === 1) return perKuerzel[0].id;
  if (perKuerzel.length > 1) return null;
  const t = einfach(text).replace(/str\.\s?/g, "strasse ");
  const perAdresse = objekte.filter((o) => {
    const s = einfach(o.strasse)
      .replace(/str\.\s?/g, "strasse ")
      .trim();
    return /\d/.test(s) && s.length >= 6 && t.includes(s);
  });
  return perAdresse.length === 1 ? perAdresse[0].id : null;
}

/** Art aus Stichworten; „Sonstiges“ ist kein Vorschlag. */
export function artImText(text: string): Kartenart | null {
  const t = einfach(text);
  if (/(rechnung|invoice|gutschrift)/.test(t)) return "rechnung";
  if (/(bescheid|finanzamt|landratsamt|buergeramt|stadtverwaltung|grundsteuer)/.test(t))
    return "behoerde";
  if (/(vertrag|vereinbarung|versicherungsschein|\bpolice\b|kuendigung)/.test(t)) return "vertrag";
  if (/(mahnung|zahlungserinnerung|sehr geehrte)/.test(t)) return "brief";
  return null;
}

const MONATE: Record<string, number> = {
  januar: 1,
  februar: 2,
  maerz: 3,
  april: 4,
  mai: 5,
  juni: 6,
  juli: 7,
  august: 8,
  september: 9,
  oktober: 10,
  november: 11,
  dezember: 12,
};

function isoDatum(tag: number, monat: number, jahr: number): string | null {
  const j = jahr < 100 ? 2000 + jahr : jahr;
  const d = new Date(Date.UTC(j, monat - 1, tag));
  if (d.getUTCDate() !== tag || d.getUTCMonth() !== monat - 1) return null;
  return d.toISOString().slice(0, 10);
}

/** Datum nach „fällig“, „zahlbar bis“, „Ablauf“, „gültig bis“ … (bis 60 Zeichen dahinter). */
export function faelligImText(text: string): string | null {
  const t = einfach(text);
  const ausloeser =
    /(faellig(?:keit)?(?: am| bis)?|zahlbar (?:bis|am)|zahlungsziel|bitte (?:bis|zahlen sie bis)|spaetestens (?:bis|am)|ablauf(?:datum)?|gueltig bis|frist(?: bis)?|endet am|bis zum)\b/g;
  let m: RegExpExecArray | null;
  while ((m = ausloeser.exec(t))) {
    const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 60);
    const zahl = rest.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{2,4})/);
    const wort = rest.match(/(\d{1,2})\.\s?([a-z]+)\s(\d{4})/);
    const datum = zahl
      ? isoDatum(+zahl[1], +zahl[2], +zahl[3])
      : wort && MONATE[wort[2]]
        ? isoDatum(+wort[1], MONATE[wort[2]], +wort[3])
        : null;
    if (datum) return datum;
  }
  return null;
}

/**
 * Absender: die erste Zeile mit Rechtsform, die keine eigene Gesellschaft ist
 * (Briefkopf steht oben). Sonst nichts.
 */
export function absenderImText(text: string, gesellschaften: Gesellschaft[]): string | null {
  const eigene = gesellschaften.map((g) => einfach(g.name.replace(RECHTSFORM, "")).trim());
  for (const zeile of text.split(/\n/).slice(0, 40)) {
    const z = zeile.trim();
    if (z.length < 4 || z.length > 80 || !RECHTSFORM.test(z)) continue;
    const e = einfach(z);
    if (eigene.some((n) => n && e.includes(n))) continue;
    // Absenderzeile im Fenster („Muster GmbH · Weg 1 · 89073 Ulm“): nur der Name.
    return z.split(/\s[·|•,–-]\s|\s{2,}/)[0].trim();
  }
  return null;
}

export function kartenvorschlag(
  text: string,
  angaben: {
    gesellschaften: Gesellschaft[];
    objekte: Objekt[];
    eingangAm: string;
    dateiname?: string | null;
    titel: string;
  },
): Kartenvorschlag {
  const v: Kartenvorschlag = {};
  const gesellschaft = gesellschaftImText(text, angaben.gesellschaften);
  const objektId = objektImText(text, angaben.objekte);
  const art = artImText(text);
  const faelligAm = faelligImText(text);
  const absender = absenderImText(text, angaben.gesellschaften);
  if (gesellschaft) v.gesellschaft = gesellschaft;
  if (objektId) v.objektId = objektId;
  if (art) v.art = art;
  if (faelligAm) v.faelligAm = faelligAm;
  if (absender) v.absender = absender;
  const objekt = angaben.objekte.find((o) => o.id === objektId);
  const ges = angaben.gesellschaften.find((g) => g.id === gesellschaft);
  if (art || absender)
    v.dateiname = dateinameVorschlag(
      angaben.eingangAm,
      objekt?.kuerzel ?? ges?.kuerzel ?? null,
      art ? KARTENARTEN[art] : null,
      absender ?? angaben.titel,
      endungVon(angaben.dateiname),
    );
  return v;
}
