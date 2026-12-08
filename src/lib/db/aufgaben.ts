/**
 * Aufgaben in Supabase (S4a): `aufgaben` + `scan_belege`. Board-Karten sind
 * Aufgaben mit Kartenteil (V6); welche Zeile eine Karte ist, steht im Merker
 * `quelle_id = 'karte:<art>'`. Archivierte Karten werden mitgeladen (Archiv im
 * Board), andere archivierte Aufgaben nicht.
 */
import type { Aufgabe } from "../aufgaben";
import { karteAlsAufgabe } from "../boardAufgaben";
import { aufgabeZuZeilen, zeileZuAufgabe, zeilenZuKarte } from "./aufgabenAbbildung";
import { supabase } from "./client";
import type { Tables } from "./datenbank";

const KARTE = "karte:";

export function zeilenZuAufgabe(a: Tables<"aufgaben">, b: Tables<"scan_belege"> | null): Aufgabe {
  if (a.quelle_id?.startsWith(KARTE)) return karteAlsAufgabe(zeilenZuKarte(a, b));
  return zeileZuAufgabe(a);
}

export async function aufgabenLaden(): Promise<Aufgabe[]> {
  const db = supabase();
  const [a, b] = await Promise.all([
    db
      .from("aufgaben")
      .select("*")
      .or(`archiviert_am.is.null,quelle_id.like.${KARTE}%`)
      .order("erstellt_am", { ascending: false }),
    db.from("scan_belege").select("*"),
  ]);
  if (a.error) throw a.error;
  if (b.error) throw b.error;
  const belege = new Map((b.data ?? []).map((z) => [z.aufgabe_id, z]));
  return (a.data ?? []).map((z) => zeilenZuAufgabe(z, belege.get(z.id) ?? null));
}

/**
 * Zeilen mit gleichen Feldern zusammen schreiben: Bei gemischten Feldern
 * würde ein gemeinsamer upsert fehlende Felder anderer Zeilen leeren.
 */
export function nachFeldern<T extends object>(zeilen: T[]): T[][] {
  const gruppen = new Map<string, T[]>();
  for (const z of zeilen) {
    const k = Object.keys(z).sort().join(",");
    gruppen.set(k, [...(gruppen.get(k) ?? []), z]);
  }
  return [...gruppen.values()];
}

export async function aufgabenSchreiben(u: { geaendert: Aufgabe[]; entfernt: string[] }) {
  const db = supabase();
  if (u.geaendert.length) {
    const zeilen = u.geaendert.map(aufgabeZuZeilen);
    for (const gruppe of nachFeldern(zeilen.map((z) => z.aufgabe))) {
      const { error } = await db.from("aufgaben").upsert(gruppe);
      if (error) throw error;
    }
    const belege = zeilen.flatMap((z) => (z.beleg ? [z.beleg] : []));
    for (const gruppe of nachFeldern(belege)) {
      const r = await db.from("scan_belege").upsert(gruppe);
      if (r.error) throw r.error;
    }
  }
  if (u.entfernt.length) {
    const { error } = await db
      .from("aufgaben")
      .update({ archiviert_am: new Date().toISOString() })
      .in("id", u.entfernt)
      .is("archiviert_am", null);
    if (error) throw error;
  }
}
