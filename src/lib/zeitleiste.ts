/**
 * Zeitleiste im Cockpit (VEREINFACHUNG 13): Blöcke ziehen, verlängern,
 * anlegen. Reine Rechnung — Pixel kommen als Anteil (0…1) der Zeilenbreite.
 *
 * Raster: Tagesansicht Viertelstunde, Woche/Monat ganzer Tag.
 */
import { lokalerZeitpunkt } from "./aufgaben";
import type { Sprintansicht, Sprintfenster } from "./cockpit";

const MIN = 60_000;
const TAG = 86_400_000;

export type Griff = "anfang" | "mitte" | "ende";

export function raster(ansicht: Sprintansicht): number {
  return ansicht === "tag" ? 15 * MIN : TAG;
}

/** Auf das Raster runden — beim Tag auf lokale Mitternacht, sonst auf die Viertelstunde. */
export function aufRaster(ms: number, ansicht: Sprintansicht): number {
  if (ansicht !== "tag") {
    const d = new Date(ms + TAG / 2);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  const r = raster(ansicht);
  return Math.round(ms / r) * r;
}

/** Welcher Griff: am Rand (< 8 px) verlängern, sonst verschieben. */
export function griffAn(offsetPx: number, breitePx: number): Griff {
  if (breitePx > 24 && offsetPx <= 8) return "anfang";
  if (breitePx > 24 && offsetPx >= breitePx - 8) return "ende";
  return "mitte";
}

/**
 * Neuer Zeitraum nach dem Ziehen um `delta` (Anteil der Zeilenbreite).
 * Mindestens ein Rasterschritt lang; verschoben bleibt die Dauer gleich.
 */
export function gezogen(
  start: number,
  ende: number,
  griff: Griff,
  delta: number,
  fenster: Pick<Sprintfenster, "von" | "bis">,
  ansicht: Sprintansicht,
): { start: number; ende: number } {
  const ms = delta * (fenster.bis - fenster.von);
  const min = raster(ansicht);
  // Woche/Monat: um ganze Tage, die Uhrzeit bleibt.
  if (ansicht !== "tag") {
    const tage = Math.round(ms / TAG) * TAG;
    if (griff === "mitte") return { start: start + tage, ende: ende + tage };
    if (griff === "anfang") return { start: Math.min(start + tage, ende - 15 * MIN), ende };
    return { start, ende: Math.max(ende + tage, start + 15 * MIN) };
  }
  if (griff === "mitte") {
    const neu = aufRaster(start + ms, ansicht);
    return { start: neu, ende: neu + (ende - start) };
  }
  if (griff === "anfang") {
    const neu = Math.min(aufRaster(start + ms, ansicht), ende - min);
    return { start: neu, ende };
  }
  const neu = Math.max(aufRaster(ende + ms, ansicht), start + min);
  return { start, ende: neu };
}

/**
 * Klick in eine freie Stelle: Beginn an der Klickposition (aufs Raster),
 * eine Stunde lang. In Woche/Monat: der Tag, 9–10 Uhr.
 */
export function neuerBlock(
  lage: number,
  fenster: Pick<Sprintfenster, "von" | "bis">,
  ansicht: Sprintansicht,
): { start: number; ende: number } {
  const ms = fenster.von + Math.min(Math.max(lage, 0), 1) * (fenster.bis - fenster.von);
  if (ansicht === "tag") {
    const s = Math.min(Math.floor(ms / (15 * MIN)) * 15 * MIN, fenster.bis - 60 * MIN);
    return { start: s, ende: s + 60 * MIN };
  }
  const d = new Date(ms);
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9).getTime();
  return { start: s, ende: s + 60 * MIN };
}

/** Für die Speicher: lokale Zeitpunkte „JJJJ-MM-TTTHH:MM“. */
export function alsZeitraum(z: { start: number; ende: number }): { beginn: string; ende: string } {
  return { beginn: lokalerZeitpunkt(new Date(z.start)), ende: lokalerZeitpunkt(new Date(z.ende)) };
}
