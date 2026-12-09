/**
 * Routinen in Supabase (Live Backoffice, L2): Tages- und Wochenroutine in
 * `routinepunkte` (für alle Revest-Nutzer), Haken je Person in `routine_haken`
 * (`besitzer_id` setzt die Datenbank). Haken zurücknehmen = archivieren.
 */
import type { Routinehaken, Routinen, Routinepunkt } from "../routine";
import { supabase } from "./client";
import type { Tables, TablesInsert } from "./datenbank";

/** Eine Zeile je Punkt; `art` und Reihenfolge kommen aus der Liste. */
export interface Punktzeile extends Routinepunkt {
  art: "tag" | "woche";
  reihenfolge: number;
}

export function punkteAusRoutinen(r: Routinen): Punktzeile[] {
  return [
    ...r.tag.map((p, i) => ({ ...p, art: "tag" as const, reihenfolge: i })),
    ...r.woche.map((p, i) => ({ ...p, art: "woche" as const, reihenfolge: i })),
  ];
}

export function routinenAusPunkten(zeilen: Punktzeile[]): Routinen {
  const sortiert = [...zeilen].sort((a, b) => a.reihenfolge - b.reihenfolge);
  const ohne = ({ art: _a, reihenfolge: _r, ...p }: Punktzeile): Routinepunkt => p;
  return {
    tag: sortiert.filter((z) => z.art === "tag").map(ohne),
    woche: sortiert.filter((z) => z.art === "woche").map(ohne),
  };
}

function punktAusZeile(z: Tables<"routinepunkte">): Punktzeile {
  return {
    id: z.id,
    titel: z.titel,
    hinweis: z.hinweis,
    minuten: z.minuten,
    kategorie: z.kategorie,
    ...(z.wochentag != null ? { wochentag: z.wochentag } : {}),
    art: z.art === "woche" ? "woche" : "tag",
    reihenfolge: z.reihenfolge,
  };
}

function punktZuZeile(p: Punktzeile): TablesInsert<"routinepunkte"> {
  return {
    id: p.id,
    art: p.art,
    titel: p.titel,
    hinweis: p.hinweis,
    minuten: p.minuten,
    kategorie: p.kategorie,
    // Die Tabelle verlangt bei Wochenpunkten einen Tag, bei Tagespunkten keinen.
    wochentag: p.art === "woche" ? (p.wochentag ?? 1) : null,
    reihenfolge: p.reihenfolge,
  };
}

/** `null` = noch keine Routine in der Datenbank (dann gelten die Standardpunkte). */
export async function punkteLaden(): Promise<Punktzeile[] | null> {
  const { data, error } = await supabase()
    .from("routinepunkte")
    .select("*")
    .is("archiviert_am", null);
  if (error) throw error;
  return data && data.length ? data.map(punktAusZeile) : null;
}

export async function punkteSchreiben(u: { geaendert: Punktzeile[]; entfernt: string[] }) {
  const db = supabase();
  if (u.geaendert.length) {
    const { error } = await db.from("routinepunkte").upsert(u.geaendert.map(punktZuZeile));
    if (error) throw error;
  }
  if (u.entfernt.length) {
    const { error } = await db
      .from("routinepunkte")
      .update({ archiviert_am: new Date().toISOString() })
      .in("id", u.entfernt);
    if (error) throw error;
  }
}

export type Haken = Routinehaken & { id: string };

/** Eigene Haken der letzten 90 Tage — genug für Woche und die Hochrechnung (vier Wochen). */
export async function hakenLaden(nutzerId: string): Promise<Haken[]> {
  const ab = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase()
    .from("routine_haken")
    .select("id, punkt_id, datum, minuten, kategorie")
    .eq("besitzer_id", nutzerId)
    .is("archiviert_am", null)
    .gte("datum", ab);
  if (error) throw error;
  return (data ?? []).map((z) => ({
    id: z.id,
    punktId: z.punkt_id,
    datum: z.datum,
    minuten: z.minuten,
    kategorie: z.kategorie,
  }));
}

export async function hakenSchreiben(u: { geaendert: Haken[]; entfernt: string[] }) {
  const db = supabase();
  // Erst zurücknehmen, dann setzen: je Punkt, Tag und Person darf nur ein Haken aktiv sein.
  if (u.entfernt.length) {
    const { error } = await db
      .from("routine_haken")
      .update({ archiviert_am: new Date().toISOString() })
      .in("id", u.entfernt);
    if (error) throw error;
  }
  if (u.geaendert.length) {
    const { error } = await db.from("routine_haken").upsert(
      u.geaendert.map((h) => ({
        id: h.id,
        punkt_id: h.punktId,
        datum: h.datum,
        minuten: h.minuten,
        kategorie: h.kategorie,
      })),
    );
    if (error) throw error;
  }
}
