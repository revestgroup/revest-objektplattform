/**
 * Briefkasten in Supabase (S4a): Mails des Posteingangs (`posteingang_mails`).
 * Bis zur Gmail-Anbindung von Hand erfasst; der Vorschlag (Kategorie, Objekt,
 * Aktion, zuständig, Frist) steht in eigenen Spalten.
 */
import type { Mailaktion, Postfach, Posteingangsmail } from "../posteingang";
import type { Zustaendig } from "../cockpit";
import { supabase } from "./client";
import type { Tables, TablesInsert } from "./datenbank";

export function mailAusZeile(z: Tables<"posteingang_mails">): Posteingangsmail {
  return {
    id: z.id,
    postfach: z.postfach as Postfach,
    absender: z.absender ?? "",
    absenderEmail: z.absender_email,
    betreff: z.betreff ?? "",
    text: z.text ?? "",
    eingangAm: z.eingang_am ?? z.erstellt_am,
    vorschlag: {
      kategorie: z.kategorie ?? "",
      objektId: z.objekt_id,
      aktion: (z.aktion ?? "karte") as Mailaktion,
      zustaendig: (z.zustaendig ?? "backoffice") as Zustaendig,
      frist: z.frist,
    },
    status: z.status === "uebernommen" ? "uebernommen" : "offen",
    erledigtAm: z.erledigt_am,
    verweis: z.verweis,
    quelle: z.quelle === "gmail" ? "gmail" : "hand",
    externeId: z.extern_id,
  };
}

export function mailZuZeile(m: Posteingangsmail): TablesInsert<"posteingang_mails"> {
  return {
    id: m.id,
    postfach: m.postfach,
    absender: m.absender,
    absender_email: m.absenderEmail,
    betreff: m.betreff,
    text: m.text,
    eingang_am: m.eingangAm,
    kategorie: m.vorschlag.kategorie || null,
    objekt_id: m.vorschlag.objektId,
    aktion: m.vorschlag.aktion,
    zustaendig: m.vorschlag.zustaendig,
    frist: m.vorschlag.frist,
    status: m.status,
    erledigt_am: m.erledigtAm,
    verweis: m.verweis,
    quelle: m.quelle,
    extern_id: m.externeId,
  };
}

export async function mailsLaden(): Promise<Posteingangsmail[]> {
  const { data, error } = await supabase()
    .from("posteingang_mails")
    .select("*")
    .is("archiviert_am", null)
    .order("eingang_am", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mailAusZeile);
}

export async function mailsSchreiben(u: { geaendert: Posteingangsmail[]; entfernt: string[] }) {
  const db = supabase();
  if (u.geaendert.length) {
    const { error } = await db.from("posteingang_mails").upsert(u.geaendert.map(mailZuZeile));
    if (error) throw error;
  }
  if (u.entfernt.length) {
    const { error } = await db
      .from("posteingang_mails")
      .update({ archiviert_am: new Date().toISOString() })
      .in("id", u.entfernt);
    if (error) throw error;
  }
}
