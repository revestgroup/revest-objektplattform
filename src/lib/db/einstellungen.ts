/**
 * Einstellungen in Supabase (S4a): Gesellschaften, Firmenunterlagen (nur GF),
 * Ordnersperren, Ablage-Regeln und die Bereichsfreigabe (`einstellungen`,
 * Schlüssel `bereiche`). Ändern dürfen Gesellschaften, Sperren und Bereiche
 * nur die GF (RLS `firma_gf`), Unterlagen sieht nur die GF (`nur_gf`).
 */
import type { Ablageregel, Firmenunterlage, Gesellschaft, Ordnersperre } from "../gesellschaften";
import { supabase } from "./client";
import type { Tables, TablesInsert } from "./datenbank";
import { nachFeldern } from "./aufgaben";

const jetzt = () => new Date().toISOString();

/* ---------- Abbildungen (rein, getestet) ---------- */

export function gesellschaftAusZeile(z: Tables<"gesellschaften">): Gesellschaft {
  return {
    id: z.id,
    name: z.name,
    kuerzel: z.kuerzel,
    farbe: z.farbe ?? "#3A5068",
    qontoBelegEmail: z.qonto_beleg_email,
    driveOrdnerId: z.drive_ordner_id,
    posteingangOrdnerId: z.posteingang_ordner_id,
    archivOrdnerId: z.archiv_ordner_id,
    projekteOrdnerId: z.projekte_ordner_id,
    belegordnerId: z.belegordner_id,
    aktiv: z.aktiv ?? true,
    reihenfolge: z.reihenfolge ?? 0,
  };
}

export function gesellschaftZuZeile(g: Gesellschaft): TablesInsert<"gesellschaften"> {
  return {
    id: g.id,
    name: g.name,
    kuerzel: g.kuerzel,
    farbe: g.farbe,
    qonto_beleg_email: g.qontoBelegEmail,
    drive_ordner_id: g.driveOrdnerId,
    posteingang_ordner_id: g.posteingangOrdnerId,
    archiv_ordner_id: g.archivOrdnerId,
    projekte_ordner_id: g.projekteOrdnerId,
    belegordner_id: g.belegordnerId ?? null,
    aktiv: g.aktiv,
    reihenfolge: g.reihenfolge,
  };
}

export function unterlageAusZeile(z: Tables<"gesellschaft_unterlagen">): Firmenunterlage {
  return {
    id: z.id,
    gesellschaftId: z.gesellschaft_id ?? "",
    art: (z.art ?? "sonst") as Firmenunterlage["art"],
    titel: z.titel ?? "",
    dateiName: z.datei_name,
    standAm: z.stand_am,
    gueltigBis: z.gueltig_bis,
  };
}

export function unterlageZuZeile(u: Firmenunterlage): TablesInsert<"gesellschaft_unterlagen"> {
  return {
    id: u.id,
    gesellschaft_id: u.gesellschaftId,
    art: u.art,
    titel: u.titel,
    datei_name: u.dateiName,
    stand_am: u.standAm,
    gueltig_bis: u.gueltigBis,
  };
}

export function sperreAusZeile(z: Tables<"ordner_sperren">): Ordnersperre {
  return {
    id: z.id,
    gesellschaftId: z.gesellschaft_id,
    ordnerName: z.ordner_name ?? "",
    sperre: (z.sperre === "nur_gf" ? "nur_gf" : "nie") as Ordnersperre["sperre"],
  };
}

export function sperreZuZeile(s: Ordnersperre): TablesInsert<"ordner_sperren"> {
  return {
    id: s.id,
    gesellschaft_id: s.gesellschaftId,
    ordner_name: s.ordnerName,
    sperre: s.sperre,
  };
}

export function regelAusZeile(z: Tables<"ablage_regeln">): Ablageregel {
  return {
    id: z.id,
    gesellschaftId: z.gesellschaft_id,
    merkmalArt:
      z.merkmal_art === "stichwort" || z.merkmal_art === "projekt" || z.merkmal_art === "rechnung"
        ? z.merkmal_art
        : "absender",
    merkmal: z.merkmal,
    ordnerId: z.ordner_id,
    ordnerPfad: z.ordner_pfad,
    treffer: z.treffer ?? 0,
  };
}

export function regelZuZeile(r: Ablageregel): TablesInsert<"ablage_regeln"> {
  return {
    id: r.id,
    gesellschaft_id: r.gesellschaftId,
    merkmal_art: r.merkmalArt,
    merkmal: r.merkmal,
    ordner_id: r.ordnerId,
    ordner_pfad: r.ordnerPfad,
    treffer: r.treffer,
  };
}

/* ---------- Laden ---------- */

export interface Firmenstand {
  gesellschaften: Gesellschaft[];
  unterlagen: Firmenunterlage[];
  sperren: Ordnersperre[];
  ablageRegeln: Ablageregel[];
  /** null = noch nie gespeichert (dann gilt der Standard je Modus). */
  bereiche: string[] | null;
}

export async function firmenstandLaden(): Promise<Firmenstand> {
  const db = supabase();
  const [g, u, s, r, b] = await Promise.all([
    db.from("gesellschaften").select("*").is("archiviert_am", null).order("reihenfolge"),
    // Nur die GF bekommt hier Zeilen (RLS), alle anderen eine leere Liste.
    db.from("gesellschaft_unterlagen").select("*").is("archiviert_am", null),
    db.from("ordner_sperren").select("*").is("archiviert_am", null),
    db.from("ablage_regeln").select("*").is("archiviert_am", null),
    db.from("einstellungen").select("wert").eq("schluessel", "bereiche").maybeSingle(),
  ]);
  for (const x of [g, u, s, r, b]) if (x.error) throw x.error;
  const wert = b.data?.wert as { freigegeben?: unknown } | undefined;
  return {
    gesellschaften: (g.data ?? []).map(gesellschaftAusZeile),
    unterlagen: (u.data ?? []).map(unterlageAusZeile),
    sperren: (s.data ?? []).map(sperreAusZeile),
    ablageRegeln: (r.data ?? []).map(regelAusZeile),
    bereiche: Array.isArray(wert?.freigegeben)
      ? (wert.freigegeben as unknown[]).filter((x): x is string => typeof x === "string")
      : null,
  };
}

/* ---------- Schreiben (für den Spiegel) ---------- */

type Tabelle = "gesellschaften" | "gesellschaft_unterlagen" | "ordner_sperren" | "ablage_regeln";

function schreiber<T extends { id: string }>(tabelle: Tabelle, zuZeile: (x: T) => object) {
  return async (u: { geaendert: T[]; entfernt: string[] }) => {
    const db = supabase();
    for (const gruppe of nachFeldern(u.geaendert.map(zuZeile))) {
      // Typen der Zeilen passen je Tabelle (zuZeile); upsert über die ID.
      const { error } = await db.from(tabelle).upsert(gruppe as never);
      if (error) throw error;
    }
    if (u.entfernt.length) {
      const { error } = await db
        .from(tabelle)
        .update({ archiviert_am: jetzt() } as never)
        .in("id", u.entfernt);
      if (error) throw error;
    }
  };
}

export const gesellschaftenSchreiben = schreiber<Gesellschaft>(
  "gesellschaften",
  gesellschaftZuZeile,
);
export const unterlagenSchreiben = schreiber<Firmenunterlage>(
  "gesellschaft_unterlagen",
  unterlageZuZeile,
);
export const sperrenSchreiben = schreiber<Ordnersperre>("ordner_sperren", sperreZuZeile);
export const regelnSchreiben = schreiber<Ablageregel>("ablage_regeln", regelZuZeile);

export async function bereicheSchreiben(freigegeben: string[]): Promise<void> {
  const { error } = await supabase()
    .from("einstellungen")
    .upsert({ schluessel: "bereiche", wert: { freigegeben } }, { onConflict: "schluessel" });
  if (error) throw error;
}
