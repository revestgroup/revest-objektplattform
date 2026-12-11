/**
 * Abbildung Aufgaben ↔ Supabase (V1, vorbereitet für S4).
 *
 * Seit V1 gibt es in der Datenbank nur noch `aufgaben` (+ `scan_belege` für
 * Datei und Übergabe einer Backoffice-Aufgabe). Lokal bleiben in V1 zwei
 * Formen: die Aufgabe (Liste, Sprint, Fragen) und die Backoffice-Karte (Board,
 * Optik bleibt bis V6). Diese Datei übersetzt beide in Zeilen und zurück.
 *
 * Lokal ohne Gegenstück in der Datenbank (bewusst): Dateigröße und Vorschau
 * der Karte, `zugewiesen` als Freitext (in Supabase eine Person, ab S3),
 * Gesellschafts-Altwerte, die keiner Gesellschaft entsprechen (z. B. „IMPERA“).
 */
import type { Aufgabe, Aufgabenart, Aufgabenstatus, Quellart } from "../aufgaben";
import type { Backofficekarte, Kartenart, Kartenquelle, Spalte, Uebergabe } from "../backoffice";
import { zustaendigKarte } from "../cockpit";
import { gesellschaftAusAltwert } from "../gesellschaften";
import { aufgabeAlsKarte } from "../boardAufgaben";
import { DOKUMENTZIELE, kartentypVon, zielAusWeiterleitung } from "../karte";
import type { Json, Tables, TablesInsert } from "./datenbank";

export type AufgabeZeile = TablesInsert<"aufgaben">;
export type ScanbelegZeile = TablesInsert<"scan_belege">;

/* ------------------------------------------------------------------ */
/* Zeit: lokal „JJJJ-MM-TTTHH:MM“ bzw. ISO ↔ timestamptz / date          */
/* ------------------------------------------------------------------ */

const zwei = (n: number) => String(n).padStart(2, "0");

/** ISO-Zeitpunkt der Frist → Kalendertag (lokal). */
function alsTag(iso: string | null | undefined): string | null {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}

/** Kalendertag → ISO um 00:00 lokal (wie die Formulare ihn anlegen). */
function ausTag(tag: string | null): string | null {
  if (!tag) return null;
  const [j, m, t] = tag.split("-").map(Number);
  return new Date(j, m - 1, t).toISOString();
}

function alsZeitpunkt(lokal: string | null | undefined): string | null {
  if (!lokal) return null;
  const d = new Date(lokal);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function ausZeitpunkt(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

/* ------------------------------------------------------------------ */
/* Aufgabe ↔ aufgaben                                                   */
/* ------------------------------------------------------------------ */

export function aufgabeZuZeile(a: Aufgabe): AufgabeZeile {
  return {
    id: a.id,
    titel: a.titel,
    beschreibung: a.beschreibung,
    objekt_id: a.objektId,
    art: a.art,
    dringlichkeit: a.dringlichkeit,
    faellig_am: alsTag(a.faelligAm),
    erledigt_am: a.erledigtAm,
    erstellt_am: a.angelegtAm,
    zustaendig: a.zustaendig ?? "gf",
    bereich: a.bereich ?? null,
    beginn: alsZeitpunkt(a.beginn),
    ende: alsZeitpunkt(a.ende),
    status: a.status ?? (a.erledigtAm ? "erledigt" : "offen"),
    privat: a.privat ?? false,
    quelle_art: a.quelleArt ?? "hand",
    quelle_id: a.quelleId ?? null,
    minuten: a.minuten ?? null,
    gesellschaft_id: a.gesellschaftId ?? null,
    antworten: a.antworten ?? null,
    antwort: a.antwort ?? null,
    beantwortet_am: a.beantwortetAm ?? null,
    gestellt_von: a.gestelltVon ?? null,
    bezug_aufgabe_id: a.bezug?.art === "karte" ? a.bezug.id : null,
    bezug_mail_id: a.bezug?.art === "mail" ? a.bezug.id : null,
    bezug_titel: a.bezug?.titel ?? null,
  };
}

export function zeileZuAufgabe(z: Tables<"aufgaben">): Aufgabe {
  const bezug: Aufgabe["bezug"] = z.bezug_aufgabe_id
    ? { art: "karte", id: z.bezug_aufgabe_id, titel: z.bezug_titel ?? "" }
    : z.bezug_mail_id
      ? { art: "mail", id: z.bezug_mail_id, titel: z.bezug_titel ?? "" }
      : z.bezug_titel
        ? { art: "frei", id: null, titel: z.bezug_titel }
        : null;
  return {
    id: z.id,
    titel: z.titel,
    beschreibung: z.beschreibung,
    objektId: z.objekt_id,
    art: z.art as Aufgabenart,
    dringlichkeit: z.dringlichkeit as Aufgabe["dringlichkeit"],
    faelligAm: ausTag(z.faellig_am),
    erledigtAm: z.erledigt_am,
    angelegtAm: z.erstellt_am,
    zustaendig: z.zustaendig as Aufgabe["zustaendig"],
    bereich: z.bereich,
    beginn: ausZeitpunkt(z.beginn),
    ende: ausZeitpunkt(z.ende),
    status: z.status as Aufgabenstatus,
    privat: z.privat,
    quelleArt: z.quelle_art as Quellart,
    quelleId: z.quelle_id,
    minuten: z.minuten,
    gesellschaftId: z.gesellschaft_id,
    antworten: z.antworten ? [z.antworten[0], z.antworten[1]] : null,
    antwort: z.antwort,
    beantwortetAm: z.beantwortet_am,
    gestelltVon: z.gestellt_von as Aufgabe["gestelltVon"],
    bezug,
  };
}

/* ------------------------------------------------------------------ */
/* Backoffice-Karte ↔ aufgaben + scan_belege                            */
/* ------------------------------------------------------------------ */

const ART_ZU_DB: Record<Kartenart, Aufgabenart> = {
  rechnung: "beleg",
  brief: "brief",
  vertrag: "vertrag",
  behoerde: "behoerde",
  todo: "sonst",
  sonstiges: "sonst",
};

const SPALTE_ZU_STATUS: Record<Spalte, Aufgabenstatus> = {
  posteingang: "offen",
  besprechung: "besprechung",
  in_arbeit: "in_arbeit",
  erledigt: "erledigt",
};

const STATUS_ZU_SPALTE: Record<Aufgabenstatus, Spalte> = {
  offen: "posteingang",
  besprechung: "besprechung",
  in_arbeit: "in_arbeit",
  erledigt: "erledigt",
};

/** Merker in `quelle_id`, damit „To-do“ und „Sonstiges“ nach dem Rückweg wieder stimmen. */
const ART_MERKER = "karte:";

export function karteZuZeilen(k: Backofficekarte): {
  aufgabe: AufgabeZeile;
  beleg: ScanbelegZeile | null;
} {
  const gesellschaftId = gesellschaftAusAltwert(k.gesellschaft);
  const aufgabe: AufgabeZeile = {
    id: k.id,
    titel: k.titel,
    beschreibung: k.notizen,
    objekt_id: k.objektId,
    art: ART_ZU_DB[k.art],
    dringlichkeit: "normal",
    faellig_am: alsTag(k.faelligAm),
    erstellt_am: k.eingangAm,
    erledigt_am: k.spalte === "erledigt" ? (k.archiviertAm ?? null) : null,
    archiviert_am: k.archiviertAm ?? null,
    zustaendig: zustaendigKarte(k),
    status: SPALTE_ZU_STATUS[k.spalte],
    quelle_art: k.quelle as Quellart,
    quelle_id: `${ART_MERKER}${k.art}`,
    gesellschaft_id: gesellschaftId,
    checkliste: (k.checkliste ?? []) as unknown as NonNullable<Json>,
    verlauf: (k.verlauf ?? []) as unknown as NonNullable<Json>,
    kartentyp: kartentypVon(k),
    bezug_aufgabe_id: k.bezug?.id ?? null,
    bezug_titel: k.bezug?.titel ?? null,
  };
  const u = k.uebergabe;
  // Ziel des Dokuments: die laufende Übergabe, sonst das gewählte Ziel (Ablage/Projekt ohne Übergabe).
  const ziel = u?.ziel ?? (k.ziel ? DOKUMENTZIELE[k.ziel].weiterleitung : null);
  const beleg: ScanbelegZeile | null =
    k.datei || u || ziel
      ? {
          id: `${k.id}-beleg`,
          aufgabe_id: k.id,
          gesellschaft_id: gesellschaftId,
          datei_name: k.datei?.name ?? null,
          datei_typ: k.datei?.typ ?? null,
          ziel,
          zielordner_pfad: k.zielordner ?? null,
          dateiname_vorschlag: k.zielname ?? null,
          uebergabe_status: u ? (u.status === "erledigt" ? "bestaetigt" : u.status) : null,
          uebergabe_am: u?.am ?? null,
          uebergabe_geaendert_am: u ? (u.geaendertAm ?? u.am) : null,
          uebergabe_details: u?.details ?? null,
          uebergabe_extern_id: u?.externeId ?? null,
          link: u?.link ?? null,
          grund: u?.grund ?? null,
        }
      : null;
  return { aufgabe, beleg };
}

export function zeilenZuKarte(
  a: Tables<"aufgaben">,
  b: Tables<"scan_belege"> | null,
): Backofficekarte {
  const merker = a.quelle_id?.startsWith(ART_MERKER)
    ? (a.quelle_id.slice(ART_MERKER.length) as Kartenart)
    : null;
  const artZurueck: Record<string, Kartenart> = {
    beleg: "rechnung",
    brief: "brief",
    vertrag: "vertrag",
    behoerde: "behoerde",
  };
  const uebergabe: Uebergabe | null =
    b?.ziel && b.uebergabe_status
      ? {
          ziel: b.ziel as Uebergabe["ziel"],
          status: b.uebergabe_status as Uebergabe["status"],
          am: b.uebergabe_am ?? a.erstellt_am,
          geaendertAm: b.uebergabe_geaendert_am ?? undefined,
          details: b.uebergabe_details ?? "",
          link: b.link,
          grund: b.grund,
          externeId: b.uebergabe_extern_id,
        }
      : null;
  return {
    id: a.id,
    titel: a.titel,
    spalte: STATUS_ZU_SPALTE[(a.status as Aufgabenstatus) ?? "offen"],
    art: merker ?? artZurueck[a.art] ?? "sonstiges",
    quelle: (["scan", "upload", "mail", "hand"].includes(a.quelle_art)
      ? a.quelle_art
      : "hand") as Kartenquelle,
    eingangAm: a.erstellt_am,
    datei: b?.datei_name ? { name: b.datei_name, typ: b.datei_typ ?? "", groesseKb: 0 } : null,
    objektId: a.objekt_id,
    gesellschaft: a.gesellschaft_id ?? b?.gesellschaft_id ?? null,
    faelligAm: ausTag(a.faellig_am),
    notizen: a.beschreibung,
    checkliste: (a.checkliste as unknown as Backofficekarte["checkliste"]) ?? [],
    zugewiesen: null,
    zustaendig: a.zustaendig as Backofficekarte["zustaendig"],
    uebergabe,
    verlauf: (a.verlauf as unknown as Backofficekarte["verlauf"]) ?? [],
    archiviertAm: a.archiviert_am,
    kartentyp: (a.kartentyp as Backofficekarte["kartentyp"]) ?? null,
    ziel: b?.ziel ? zielAusWeiterleitung(b.ziel as Uebergabe["ziel"]) : null,
    zielordner: b?.zielordner_pfad ?? null,
    zielname: b?.dateiname_vorschlag ?? null,
    bezug: a.bezug_aufgabe_id ? { id: a.bezug_aufgabe_id, titel: a.bezug_titel ?? "" } : null,
    driveDateiId: b?.drive_datei_id ?? null,
  };
}

/**
 * Seit V6: eine Aufgabe → Zeilen. Board-Karten (mit Kartenteil) werden zu
 * `aufgaben` + `scan_belege`, alle anderen zu einer Zeile in `aufgaben`.
 */
export function aufgabeZuZeilen(a: Aufgabe): {
  aufgabe: AufgabeZeile;
  beleg: ScanbelegZeile | null;
} {
  if (a.karte) return karteZuZeilen(aufgabeAlsKarte(a));
  return { aufgabe: aufgabeZuZeile(a), beleg: null };
}
