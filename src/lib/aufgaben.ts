/**
 * Aufgaben.
 *
 * Eine Aufgabe ist das, was zwischen zwei Stufen passieren muss: anrufen,
 * nachrechnen, Unterlagen anfordern, Termin machen. Sie hängt fast immer an
 * einem Objekt — deshalb ist `objektId` auch kein Pflichtfeld, aber die
 * Oberfläche fragt danach, bevor sie nach allem anderen fragt.
 *
 * Bewusst klein gehalten: kein Zuweisen an Personen, keine Teilaufgaben, keine
 * Abhängigkeiten. Timo arbeitet allein an dieser Liste, und jedes Feld, das
 * niemand füllt, macht die drei wichtigen schwerer zu finden.
 */

import type { Frage, Sprintpunkt, Zeitblock, Zustaendig } from "./cockpit";
import type { Kartenteil } from "./boardAufgaben";

export type Dringlichkeit = "hoch" | "normal" | "niedrig";

export const DRINGLICHKEITEN: Record<
  Dringlichkeit,
  { titel: string; farbe: string; reihe: number }
> = {
  hoch: { titel: "Hoch", farbe: "#CF4848", reihe: 0 },
  normal: { titel: "Normal", farbe: "#C79A3C", reihe: 1 },
  niedrig: { titel: "Niedrig", farbe: "#9BA3AE", reihe: 2 },
};

export const DRINGLICHKEIT_REIHENFOLGE: Dringlichkeit[] = ["hoch", "normal", "niedrig"];

/**
 * Wofür die Aufgabe steht. Keine Pflicht, aber sie erlaubt, eine Liste von
 * vierzig Zeilen auf „alles, was Telefonieren ist“ zu verkürzen.
 */
export type Aufgabenart =
  | "anruf"
  | "unterlagen"
  | "besichtigung"
  | "rechnen"
  | "termin"
  | "sonst"
  // seit V1 (Backoffice-Karten und Fragen werden Aufgaben)
  | "beleg"
  | "brief"
  | "vertrag"
  | "behoerde"
  | "frage";

export const AUFGABENARTEN: Record<Aufgabenart, string> = {
  anruf: "Anruf",
  unterlagen: "Unterlagen",
  besichtigung: "Besichtigung",
  rechnen: "Kalkulation",
  termin: "Termin",
  sonst: "Sonstiges",
  beleg: "Beleg",
  brief: "Brief",
  vertrag: "Vertrag",
  behoerde: "Behörde",
  frage: "Frage an Timo",
};

/** Auswahl im Formular. „Frage“ entsteht nur über „Frage an Timo“. */
export const AUFGABENART_REIHENFOLGE: Aufgabenart[] = [
  "anruf",
  "unterlagen",
  "besichtigung",
  "rechnen",
  "termin",
  "beleg",
  "brief",
  "vertrag",
  "behoerde",
  "sonst",
];

export interface Aufgabe {
  id: string;
  titel: string;
  /** Was genau zu tun ist, wenn der Titel nicht reicht. */
  beschreibung: string | null;
  /** Das Objekt, zu dem die Aufgabe gehört. Null heißt: allgemein. */
  objektId: string | null;
  art: Aufgabenart;
  dringlichkeit: Dringlichkeit;
  /** ISO-Datum. Null heißt: irgendwann — und landet entsprechend hinten. */
  faelligAm: string | null;
  /** ISO-Zeitpunkt des Hakens. Null heißt: offen. */
  erledigtAm: string | null;
  angelegtAm: string;
  /**
   * Wer sich kümmert (Cockpit). Fehlt bei älteren Ständen und heißt dann
   * Geschäftsführung — siehe `zustaendigAufgabe` in `cockpit.ts`.
   */
  zustaendig?: Zustaendig | null;
  /**
   * Veraltet seit V1: Uhrzeit am Fälligkeitstag. Wird beim Laden in
   * `beginn`/`ende` übernommen und danach nicht mehr geschrieben.
   */
  zeitblock?: Zeitblock | null;
  /** Zeile im Sprint („Ankauf“, „Projekte“ …). Fehlt: aus Objekt und Art abgeleitet. */
  bereich?: string | null;

  /* ----- seit V1: eine Aufgabenliste für Sprint, Fragen und Backoffice ----- */
  /** Beginn und Ende (lokal „JJJJ-MM-TTTHH:MM“), auch mehrtägig. Macht die Aufgabe zum Balken. */
  beginn?: string | null;
  ende?: string | null;
  /** Spalte im Board; fehlt = offen bzw. erledigt nach `erledigtAm`. */
  status?: Aufgabenstatus;
  /** Nur für den Besitzer sichtbar (Supabase: besitzer_id). */
  privat?: boolean;
  /** Woher die Aufgabe kommt. */
  quelleArt?: Quellart;
  quelleId?: string | null;
  /** Zeiterfassung in Minuten. */
  minuten?: number | null;
  gesellschaftId?: string | null;
  /* Frage an Timo (art = frage) */
  antworten?: [string, string] | null;
  antwort?: string | null;
  beantwortetAm?: string | null;
  gestelltVon?: Zustaendig | null;
  bezug?: { art: "karte" | "mail" | "frei"; id: string | null; titel: string } | null;
  /** Seit V6: Backoffice-Karte (Board) — Datei, Übergabe, Checkliste, Verlauf. */
  karte?: Kartenteil;
}

export type Aufgabenstatus = "offen" | "in_arbeit" | "besprechung" | "erledigt";
export type Quellart =
  "hand" | "upload" | "gedanke" | "mail" | "angebot" | "scan" | "routine" | "frage";

export type AufgabenEntwurf = Omit<Aufgabe, "id" | "erledigtAm" | "angelegtAm">;

/* ------------------------------------------------------------------ */
/* Fälligkeit                                                           */
/* ------------------------------------------------------------------ */

/**
 * Tage bis zur Fälligkeit, auf den Kalendertag gerechnet.
 *
 * Auf Mitternacht normiert, weil „heute 23 Uhr“ und „heute 7 Uhr“ für eine
 * Aufgabenliste derselbe Tag sind. Ohne das wäre eine Aufgabe am Nachmittag
 * plötzlich „morgen“.
 */
export function tageBis(faelligAm: string | null, jetzt: Date = new Date()): number | null {
  if (!faelligAm) return null;
  const ziel = new Date(faelligAm);
  if (Number.isNaN(ziel.getTime())) return null;
  const a = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate()).getTime();
  const b = new Date(ziel.getFullYear(), ziel.getMonth(), ziel.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

export type Faelligkeit = "ueberfaellig" | "heute" | "bald" | "spaeter" | "ohne";

export function faelligkeit(aufgabe: Aufgabe, jetzt: Date = new Date()): Faelligkeit {
  const t = tageBis(aufgabe.faelligAm, jetzt);
  if (t === null) return "ohne";
  if (t < 0) return "ueberfaellig";
  if (t === 0) return "heute";
  if (t <= 7) return "bald";
  return "spaeter";
}

/** Wie die Frist im Text erscheint — relativ, solange das genauer trifft. */
export function fristText(faelligAm: string | null, jetzt: Date = new Date()): string {
  const t = tageBis(faelligAm, jetzt);
  if (t === null) return "ohne Frist";
  if (t === 0) return "heute";
  if (t === 1) return "morgen";
  if (t === -1) return "gestern";
  if (t < 0) return `${Math.abs(t)} Tage überfällig`;
  if (t <= 14) return `in ${t} Tagen`;
  return new Date(faelligAm!).toLocaleDateString("de-DE", { day: "2-digit", month: "short" });
}

/**
 * Sortierung der offenen Liste.
 *
 * Erst die Frist, dann die Dringlichkeit — nicht umgekehrt. Eine überfällige
 * Nebensache blockiert echte Arbeit; eine wichtige Aufgabe in drei Wochen
 * nicht. Aufgaben ohne Frist stehen hinten, weil „irgendwann“ keine
 * Entscheidung erzwingt.
 */
export function sortiereOffen(a: Aufgabe, b: Aufgabe): number {
  const ta = tageBis(a.faelligAm);
  const tb = tageBis(b.faelligAm);
  if (ta === null && tb !== null) return 1;
  if (tb === null && ta !== null) return -1;
  if (ta !== null && tb !== null && ta !== tb) return ta - tb;
  const da = DRINGLICHKEITEN[a.dringlichkeit].reihe;
  const db = DRINGLICHKEITEN[b.dringlichkeit].reihe;
  if (da !== db) return da - db;
  return a.angelegtAm.localeCompare(b.angelegtAm);
}

/* ------------------------------------------------------------------ */
/* Eine Aufgabenliste (V1): Zeitraum, Sprint-Punkte, Fragen             */
/* ------------------------------------------------------------------ */

const zwei = (n: number) => String(n).padStart(2, "0");

/** Lokaler Zeitpunkt „JJJJ-MM-TTTHH:MM“ (wie im Sprint-Formular). */
export function lokalerZeitpunkt(d: Date): string {
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

/** Fälligkeitstag + Uhrzeit von–bis → Beginn/Ende. */
export function zeitraumAm(
  faelligAm: string,
  von: string,
  bis: string,
): { beginn: string; ende: string } | null {
  const tag = new Date(faelligAm);
  if (Number.isNaN(tag.getTime()) || !/^\d{2}:\d{2}$/.test(von) || !/^\d{2}:\d{2}$/.test(bis))
    return null;
  if (bis <= von) return null;
  const d = `${tag.getFullYear()}-${zwei(tag.getMonth() + 1)}-${zwei(tag.getDate())}`;
  return { beginn: `${d}T${von}`, ende: `${d}T${bis}` };
}

/** Uhrzeit von–bis, wenn Beginn und Ende am selben Tag liegen — für die Anzeige. */
export function uhrzeitVonBis(a: Pick<Aufgabe, "beginn" | "ende">): Zeitblock | null {
  if (!a.beginn || !a.ende) return null;
  const b = new Date(a.beginn);
  const e = new Date(a.ende);
  if (Number.isNaN(b.getTime()) || Number.isNaN(e.getTime())) return null;
  if (b.toDateString() !== e.toDateString()) return null;
  return {
    von: `${zwei(b.getHours())}:${zwei(b.getMinutes())}`,
    bis: `${zwei(e.getHours())}:${zwei(e.getMinutes())}`,
  };
}

/** Älterer Stand: Zeitblock → Beginn/Ende. Bereits umgestellte bleiben, wie sie sind. */
export function aufgabeAusAltstand(a: Aufgabe): Aufgabe {
  if (a.beginn || !a.zeitblock || !a.faelligAm) return a;
  const z = zeitraumAm(a.faelligAm, a.zeitblock.von, a.zeitblock.bis);
  const { zeitblock: _alt, ...rest } = a;
  return z ? { ...rest, ...z } : rest;
}

/** Ein Sprint-Punkt ist eine Aufgabe mit Zeitraum, aber ohne Frist. */
export function istSprintpunkt(a: Aufgabe): boolean {
  return Boolean(a.beginn && a.ende) && !a.faelligAm && a.art !== "frage";
}

export function istFrage(a: Aufgabe): boolean {
  return a.art === "frage";
}

/** Was in der Aufgabenliste steht: ohne Sprint-Punkte und Fragen (die zeigt das Cockpit). */
export function istListenaufgabe(a: Aufgabe): boolean {
  return !istSprintpunkt(a) && !istFrage(a) && !a.karte;
}

export function sprintpunktAlsAufgabe(p: Sprintpunkt, angelegtAm: string): Aufgabe {
  return {
    id: p.id,
    titel: p.titel,
    beschreibung: null,
    objektId: null,
    art: "sonst",
    dringlichkeit: "normal",
    faelligAm: null,
    erledigtAm: null,
    angelegtAm,
    zustaendig: "gf",
    bereich: p.bereich,
    beginn: p.von,
    ende: p.bis,
    quelleArt: "hand",
  };
}

export function aufgabeAlsSprintpunkt(a: Aufgabe): Sprintpunkt {
  return {
    id: a.id,
    bereich: a.bereich ?? "Sonstiges",
    titel: a.titel,
    von: a.beginn!,
    bis: a.ende!,
  };
}

export function frageAlsAufgabe(f: Frage): Aufgabe {
  return {
    id: f.id,
    titel: f.text,
    beschreibung: null,
    objektId: f.objektId,
    art: "frage",
    dringlichkeit: "normal",
    faelligAm: null,
    erledigtAm: f.beantwortetAm,
    angelegtAm: f.gestelltAm,
    // Antworten darf nur die Geschäftsführung.
    zustaendig: "gf",
    status: f.antwort ? "erledigt" : "offen",
    quelleArt: "frage",
    quelleId: f.bezug?.id ?? null,
    antworten: f.antworten,
    antwort: f.antwort,
    beantwortetAm: f.beantwortetAm,
    gestelltVon: f.von,
    bezug: f.bezug,
  };
}

export function aufgabeAlsFrage(a: Aufgabe): Frage {
  return {
    id: a.id,
    text: a.titel,
    gestelltAm: a.angelegtAm,
    von: a.gestelltVon ?? "backoffice",
    bezug: a.bezug ?? null,
    objektId: a.objektId,
    antworten: a.antworten ?? ["Ja", "Nein"],
    antwort: a.antwort ?? null,
    beantwortetAm: a.beantwortetAm ?? null,
  };
}

/**
 * Einmalige Übernahme aus dem Cockpit-Speicher: Sprint-Punkte und Fragen
 * werden Aufgaben (gleiche IDs, Dubletten übersprungen). Der alte Speicher
 * bleibt unangetastet.
 */
export function cockpitUebernehmen(
  aufgaben: Aufgabe[],
  alt: { sprintpunkte?: Sprintpunkt[]; fragen?: Frage[] },
  jetzt: Date = new Date(),
): Aufgabe[] {
  const ids = new Set(aufgaben.map((a) => a.id));
  const neu: Aufgabe[] = [];
  for (const p of alt.sprintpunkte ?? [])
    if (!ids.has(p.id)) neu.push(sprintpunktAlsAufgabe(p, jetzt.toISOString()));
  for (const f of alt.fragen ?? []) if (!ids.has(f.id)) neu.push(frageAlsAufgabe(f));
  return neu.length ? [...aufgaben, ...neu] : aufgaben;
}
