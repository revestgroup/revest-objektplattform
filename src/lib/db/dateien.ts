/**
 * Dateiinhalte in Supabase Storage (S4a) — dieselbe Schnittstelle wie
 * `lib/dateispeicher.ts` (Schlüssel → Inhalt). Firmenunterlagen
 * (`unterlage:<id>`) liegen im Bucket `vertraulich` (nur GF), alles andere im
 * Bucket `firma`. Pfad = Schlüssel mit „/“ statt „:“ (z. B. `karte/bo-123`).
 * Gelöscht wird nie; neu hochladen ersetzt den Inhalt — außer im Briefkasten
 * (`briefkasten:<id>`): das Original wird nur einmal abgelegt, nie ersetzt.
 */
import { supabase } from "./client";

export function speicherort(schluessel: string): { bucket: string; pfad: string } {
  const bucket = schluessel.startsWith("unterlage:") ? "vertraulich" : "firma";
  const i = schluessel.indexOf(":");
  const pfad =
    i > 0 ? `${schluessel.slice(0, i)}/${schluessel.slice(i + 1)}` : `datei/${schluessel}`;
  return { bucket, pfad: pfad.replace(/[^A-Za-z0-9/_.-]/g, "_") };
}

export async function speicherAblegen(schluessel: string, datei: Blob): Promise<boolean> {
  const { bucket, pfad } = speicherort(schluessel);
  const { error } = await supabase()
    .storage.from(bucket)
    .upload(pfad, datei, {
      upsert: !schluessel.startsWith("briefkasten:"),
      contentType: datei.type || "application/octet-stream",
    });
  if (error) throw error;
  return true;
}

export async function speicherLesen(schluessel: string): Promise<Blob | null> {
  const { bucket, pfad } = speicherort(schluessel);
  const { data, error } = await supabase().storage.from(bucket).download(pfad);
  if (error || !data) return null;
  return data;
}

/** Welche Schlüssel einen Inhalt haben — ein Aufruf je Ordner. */
export async function speicherVorhanden(schluessel: string[]): Promise<Set<string>> {
  const da = new Set<string>();
  const nachOrdner = new Map<string, { bucket: string; namen: Map<string, string> }>();
  for (const s of schluessel) {
    const { bucket, pfad } = speicherort(s);
    const ordner = pfad.slice(0, pfad.lastIndexOf("/"));
    const k = `${bucket}|${ordner}`;
    const eintrag = nachOrdner.get(k) ?? { bucket, namen: new Map() };
    eintrag.namen.set(pfad.slice(pfad.lastIndexOf("/") + 1), s);
    nachOrdner.set(k, eintrag);
  }
  await Promise.all(
    [...nachOrdner.entries()].map(async ([k, { bucket, namen }]) => {
      const ordner = k.slice(k.indexOf("|") + 1);
      const { data } = await supabase().storage.from(bucket).list(ordner, { limit: 1000 });
      for (const d of data ?? []) {
        const s = namen.get(d.name);
        if (s) da.add(s);
      }
    }),
  );
  return da;
}
