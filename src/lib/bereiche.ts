/**
 * Bereiche freigeben (S4a): Die GF legt fest, welche Bereiche der Plattform
 * sichtbar sind. Nicht freigegebene Bereiche stehen nicht im Menü und sind per
 * Adresse nicht erreichbar — für alle, auch für die GF. Die Einstellungen
 * bleiben immer erreichbar (dort wird freigegeben).
 *
 * Im Modus `supabase` lassen sich nur Bereiche freigeben, deren Daten schon in
 * Supabase liegen (`IN_SUPABASE`) — sonst würde dort Eingegebenes nicht
 * gespeichert. Die Liste wächst mit S4b–d.
 *
 * Gespeichert in `einstellungen` (Schlüssel `bereiche`, nur GF darf ändern).
 */

export type BereichId =
  | "cockpit"
  | "ankauf"
  | "projekte"
  | "kontakte"
  | "aufgaben"
  | "backoffice"
  | "mietverwaltung"
  | "karte"
  | "kalender"
  | "auswertung";

export interface Bereich {
  id: BereichId;
  titel: string;
  /** Pfade, die zu diesem Bereich gehören (erster = Startseite des Bereichs). */
  pfade: string[];
}

export const BEREICHE: Bereich[] = [
  { id: "cockpit", titel: "Cockpit", pfade: ["/cockpit", "/dashboard"] },
  { id: "ankauf", titel: "Ankauf", pfade: ["/ankauf", "/objekte"] },
  { id: "projekte", titel: "Projekte", pfade: ["/projekte"] },
  { id: "kontakte", titel: "Kontakte", pfade: ["/kontakte"] },
  { id: "aufgaben", titel: "Aufgaben", pfade: ["/aufgaben"] },
  { id: "backoffice", titel: "Backoffice", pfade: ["/backoffice"] },
  { id: "mietverwaltung", titel: "Mietverwaltung", pfade: ["/mietverwaltung", "/leads"] },
  { id: "karte", titel: "Karte", pfade: ["/karte"] },
  { id: "kalender", titel: "Kalender", pfade: ["/kalender"] },
  { id: "auswertung", titel: "Auswertung", pfade: ["/auswertung"] },
];

export const ALLE_BEREICHE: BereichId[] = BEREICHE.map((b) => b.id);

/** Bereiche, deren Daten vollständig über Supabase laufen. */
export const IN_SUPABASE: BereichId[] = ["backoffice"];

/** Immer erreichbar (Anmeldung, Einstellungen). */
const IMMER = ["/", "/einstellungen"];

export type Modus = "local" | "supabase";

/** Welche Bereiche sich im jeweiligen Modus überhaupt freigeben lassen. */
export function freigebbar(modus: Modus): BereichId[] {
  return modus === "supabase" ? IN_SUPABASE : ALLE_BEREICHE;
}

/**
 * Freigegebene Bereiche. Ohne gespeicherte Wahl: im Modus local alles, im
 * Modus supabase alles, was schon in Supabase liegt.
 */
export function freigegeben(
  gespeichert: readonly string[] | null | undefined,
  modus: Modus,
): BereichId[] {
  const moeglich = freigebbar(modus);
  if (!gespeichert) return moeglich;
  return moeglich.filter((id) => gespeichert.includes(id));
}

export function bereichFuerPfad(pfad: string): BereichId | null {
  const p = pfad.replace(/\/+$/, "") || "/";
  for (const b of BEREICHE) if (b.pfade.some((x) => p === x || p.startsWith(`${x}/`))) return b.id;
  return null;
}

/** Darf diese Adresse geöffnet werden? Unbekannte Pfade (404) lässt der Router selbst zu. */
export function pfadErlaubt(pfad: string, frei: readonly BereichId[]): boolean {
  const p = pfad.replace(/\/+$/, "") || "/";
  if (IMMER.includes(p)) return true;
  const b = bereichFuerPfad(p);
  return b === null || frei.includes(b);
}

/** Wohin nach der Anmeldung bzw. bei gesperrter Adresse: erster freigegebener Bereich. */
export function startpfad(frei: readonly BereichId[]): string {
  const b = BEREICHE.find((x) => frei.includes(x.id));
  return b ? b.pfade[0] : "/einstellungen";
}
