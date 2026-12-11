/**
 * Briefkasten in Supabase (Nachtrag N3): `briefkasten` und
 * `briefkasten_ereignisse` kennen nur Einfügen und Lesen (RLS). Das Original
 * liegt im Bucket `firma` unter `briefkasten/<id>` und wird nie ersetzt.
 */
import type {
  Briefkasteneintrag,
  Briefkastenereignis,
  Ereignisart,
  Verbleib,
} from "../briefkasten";
import { supabase } from "./client";
import type { Tables } from "./datenbank";

export function eintragAusZeile(z: Tables<"briefkasten">): Briefkasteneintrag {
  return {
    id: z.id,
    eingangAm: z.eingang_am,
    gesellschaftId: z.gesellschaft_id,
    absender: z.absender,
    seiten: z.seiten,
    dateiname: z.dateiname,
    dateityp: z.dateityp,
    groesseKb: z.groesse_kb,
    volltext: z.volltext,
    herkunft: z.herkunft === "drive" ? "drive" : "scan",
    driveDateiId: z.drive_datei_id,
    pruefsumme: z.pruefsumme,
    karteId: z.karte_id,
    erstelltVon: z.erstellt_von,
  };
}

export function ereignisAusZeile(z: Tables<"briefkasten_ereignisse">): Briefkastenereignis {
  return {
    id: z.id,
    briefkastenId: z.briefkasten_id,
    art: z.art as Ereignisart,
    wert: z.wert,
    verbleib: (z.verbleib as Verbleib | null) ?? null,
    link: z.link,
    am: z.erstellt_am,
    von: z.erstellt_von,
  };
}

export async function briefkastenLaden(): Promise<{
  eintraege: Briefkasteneintrag[];
  ereignisse: Briefkastenereignis[];
}> {
  const db = supabase();
  const [e, x] = await Promise.all([
    db.from("briefkasten").select("*").order("eingang_am", { ascending: false }),
    db.from("briefkasten_ereignisse").select("*").order("erstellt_am"),
  ]);
  if (e.error) throw e.error;
  if (x.error) throw x.error;
  return { eintraege: e.data.map(eintragAusZeile), ereignisse: x.data.map(ereignisAusZeile) };
}

/** Neuer Eintrag; Eingangszeit setzt der Server. */
export async function eintragEinfuegen(
  e: Omit<Briefkasteneintrag, "eingangAm" | "erstelltVon">,
): Promise<Briefkasteneintrag> {
  const { data, error } = await supabase()
    .from("briefkasten")
    .insert({
      id: e.id,
      gesellschaft_id: e.gesellschaftId,
      absender: e.absender,
      seiten: e.seiten,
      dateiname: e.dateiname,
      dateityp: e.dateityp,
      groesse_kb: e.groesseKb,
      speicherpfad: `briefkasten/${e.id}`,
      volltext: e.volltext,
      herkunft: e.herkunft,
      drive_datei_id: e.driveDateiId,
      pruefsumme: e.pruefsumme ?? null,
      karte_id: e.karteId,
    })
    .select()
    .single();
  if (error) throw error;
  return eintragAusZeile(data);
}

export async function ereignisEinfuegen(
  x: Omit<Briefkastenereignis, "am" | "von">,
): Promise<Briefkastenereignis> {
  const { data, error } = await supabase()
    .from("briefkasten_ereignisse")
    .insert({
      id: x.id,
      briefkasten_id: x.briefkastenId,
      art: x.art,
      wert: x.wert,
      verbleib: x.verbleib,
      link: x.link,
    })
    .select()
    .single();
  if (error) throw error;
  return ereignisAusZeile(data);
}
