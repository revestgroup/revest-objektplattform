/**
 * Gesellschaften — eine Liste für Deal, Objekt, Backoffice, Bankpaket und Qonto.
 *
 * Gepflegt in den Einstellungen, nicht im Code. Die IDs sind sprechend
 * (`revest_projekt` …), weil sie schon am Objekt stehen; neue Einträge
 * bekommen eine ID aus dem Namen. In Supabase: Tabelle `gesellschaften`.
 */

export interface Gesellschaft {
  id: string;
  name: string;
  /** Kurz für Etiketten (RP, AUV …), eindeutig. */
  kuerzel: string;
  farbe: string;
  /** Beleg-Weiterleitung an das Qonto-Konto der Gesellschaft. */
  qontoBelegEmail: string | null;
  /** Stammordner der Firmen-Ablage in Drive (Ziel für die Ablage). */
  driveOrdnerId: string | null;
  /** Ordner in `00 Scan-Eingang`, den der Scanner füllt. */
  posteingangOrdnerId: string | null;
  /** Ordner in `01 Originalarchiv` (Kopie jedes Scans unter JJJJ/MM). */
  archivOrdnerId: string | null;
  /** Ordner, unter dem neue Projektordner entstehen (z. B. „02_Projekte“). */
  projekteOrdnerId: string | null;
  /** Belegordner ohne Qonto (Drive-Ordner-ID), z. B. „00_Belegeingang“. Qonto geht vor. */
  belegordnerId?: string | null;
  aktiv: boolean;
  reihenfolge: number;
}

export const STANDARD_GESELLSCHAFT_ID = "revest_projekt";

const leer = {
  qontoBelegEmail: null,
  driveOrdnerId: null,
  posteingangOrdnerId: null,
  archivOrdnerId: null,
  projekteOrdnerId: null,
  belegordnerId: null,
  aktiv: true,
};

export const STANDARD_GESELLSCHAFTEN: Gesellschaft[] = [
  {
    ...leer,
    id: "revest_projekt",
    name: "Revest Projekt GmbH",
    kuerzel: "RP",
    farbe: "#B46E06",
    reihenfolge: 1,
  },
  {
    ...leer,
    id: "revest_asset",
    name: "Revest Asset GmbH",
    kuerzel: "RA",
    farbe: "#17935C",
    reihenfolge: 2,
  },
  {
    ...leer,
    id: "gt_projekt",
    name: "GT Projekt GmbH",
    kuerzel: "GT",
    farbe: "#3A5068",
    reihenfolge: 3,
  },
  { ...leer, id: "auvero", name: "Auvero GmbH", kuerzel: "AUV", farbe: "#6F5AA6", reihenfolge: 4 },
  { ...leer, id: "sanero", name: "Sanero GmbH", kuerzel: "SAN", farbe: "#2F8A9A", reihenfolge: 5 },
];

/** Vereinheitlicht für den Vergleich: klein, ohne „GmbH“, Satzzeichen und Klammerzusatz. */
function schluessel(text: string): string {
  return text
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/\bgmbh\b/g, " ")
    .replace(/[^a-z0-9äöüß]+/g, " ")
    .trim();
}

/** Frühere Schreibweisen (Backoffice-Ablage, Scanner-Profile). */
const ALTE_NAMEN: Record<string, string> = {
  expozed: "sanero",
};

/**
 * Altwert (ID, Freitext „Revest Projekt“, „AUVERO“, „EXPOZED GmbH (Sanero)“)
 * auf eine ID der Liste abbilden. Unbekannt → null, der Altwert bleibt dann
 * als Text stehen. „Privat“ ist nie eine Gesellschaft.
 */
export function gesellschaftAusAltwert(
  wert: string | null | undefined,
  liste: Gesellschaft[] = STANDARD_GESELLSCHAFTEN,
): string | null {
  if (!wert) return null;
  if (liste.some((g) => g.id === wert)) return wert;
  const roh = wert.toLowerCase();
  if (/sanero/.test(roh)) return liste.find((g) => g.id === "sanero")?.id ?? null;
  const s = schluessel(wert);
  if (!s || s === "privat" || s.startsWith("timo birk")) return null;
  const alt = ALTE_NAMEN[s];
  if (alt && liste.some((g) => g.id === alt)) return alt;
  const treffer = liste.find(
    (g) =>
      schluessel(g.name) === s || g.kuerzel.toLowerCase() === s || g.id === s.replace(/ /g, "_"),
  );
  return treffer?.id ?? null;
}

/** Anzeigename; unbekannte IDs (Altwerte) erscheinen, wie sie sind. */
export function gesellschaftName(liste: Gesellschaft[], id: string | null | undefined): string {
  if (!id) return "";
  return liste.find((g) => g.id === id)?.name ?? id;
}

/** Auswahl im Formular: aktive, sortiert — die gewählte bleibt sichtbar, auch wenn inaktiv. */
export function gesellschaftOptionen(
  liste: Gesellschaft[],
  gewaehlt?: string | null,
): { wert: string; titel: string }[] {
  return [...liste]
    .filter((g) => g.aktiv || g.id === gewaehlt)
    .sort((a, b) => a.reihenfolge - b.reihenfolge || a.name.localeCompare(b.name))
    .map((g) => ({ wert: g.id, titel: g.aktiv ? g.name : `${g.name} (inaktiv)` }));
}

/** ID für eine neue Gesellschaft aus dem Namen, eindeutig in der Liste. */
export function neueGesellschaftId(name: string, liste: Gesellschaft[]): string {
  const basis =
    schluessel(name)
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/ /g, "_") || "gesellschaft";
  let id = basis;
  let n = 2;
  while (liste.some((g) => g.id === id)) id = `${basis}_${n++}`;
  return id;
}

/** Fehler beim Speichern einer Gesellschaft — leer heißt: in Ordnung. */
export function gesellschaftPruefen(g: Gesellschaft, liste: Gesellschaft[]): string[] {
  const fehler: string[] = [];
  if (!g.name.trim()) fehler.push("Name fehlt");
  if (!g.kuerzel.trim()) fehler.push("Kürzel fehlt");
  else if (
    liste.some((x) => x.id !== g.id && x.kuerzel.toUpperCase() === g.kuerzel.trim().toUpperCase())
  )
    fehler.push("Kürzel schon vergeben");
  if (!/^#[0-9A-Fa-f]{6}$/.test(g.farbe)) fehler.push("Farbe als #RRGGBB");
  if (g.qontoBelegEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.qontoBelegEmail))
    fehler.push("Qonto-Belegadresse ist keine E-Mail");
  return fehler;
}

/* ------------------------------------------------------------------ */
/* Firmenunterlagen fürs Bankpaket (nur GF)                             */
/* ------------------------------------------------------------------ */

export type Unterlagenart =
  | "handelsregister"
  | "gesellschaftsvertrag"
  | "jahresabschluss"
  | "bwa"
  | "ausweis_gf"
  | "selbstauskunft"
  | "sonst";

export const UNTERLAGENARTEN: Record<Unterlagenart, string> = {
  handelsregister: "Handelsregisterauszug",
  gesellschaftsvertrag: "Gesellschaftsvertrag",
  jahresabschluss: "Jahresabschluss",
  bwa: "BWA",
  ausweis_gf: "Ausweis GF",
  selbstauskunft: "Selbstauskunft",
  sonst: "Sonstiges",
};

export interface Firmenunterlage {
  id: string;
  gesellschaftId: string;
  art: Unterlagenart;
  titel: string;
  dateiName: string | null;
  standAm: string | null;
  gueltigBis: string | null;
}

/** Veraltet, wenn „gültig bis“ vorbei ist. */
export function unterlageVeraltet(u: Firmenunterlage, heute: Date = new Date()): boolean {
  if (!u.gueltigBis) return false;
  return u.gueltigBis < heute.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Sperrliste Ordner                                                    */
/* ------------------------------------------------------------------ */

export interface Ordnersperre {
  id: string;
  /** Null = gilt für alle Gesellschaften. */
  gesellschaftId: string | null;
  ordnerName: string;
  sperre: "nie" | "nur_gf";
}

export const STANDARD_SPERREN: Ordnersperre[] = [
  { id: "sperre-zugangsdaten", gesellschaftId: null, ordnerName: "09_Zugangsdaten", sperre: "nie" },
  { id: "sperre-konflikt", gesellschaftId: null, ordnerName: "11_Konflikt", sperre: "nur_gf" },
];

/** Darf die Plattform diesen Ordner zeigen? */
export function ordnerSichtbar(
  ordnerName: string,
  gesellschaftId: string | null,
  sperren: Ordnersperre[],
  istGf: boolean,
): boolean {
  const name = ordnerName.trim().toLowerCase();
  for (const s of sperren) {
    if (s.gesellschaftId && s.gesellschaftId !== gesellschaftId) continue;
    if (s.ordnerName.trim().toLowerCase() !== name) continue;
    if (s.sperre === "nie") return false;
    if (s.sperre === "nur_gf" && !istGf) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Ablage-Regeln (Typ; das Lernen kommt mit dem Board-Umbau in V6)     */
/* ------------------------------------------------------------------ */

export interface Ablageregel {
  id: string;
  gesellschaftId: string;
  /**
   * absender/stichwort: Firmenordner; projekt: Absender → Ordner im Projekt (Ordnerschlüssel);
   * rechnung: Absender → Ziel Rechnung (ordnerPfad „_Qonto“).
   */
  merkmalArt: "absender" | "stichwort" | "projekt" | "rechnung";
  merkmal: string;
  ordnerId: string | null;
  ordnerPfad: string;
  treffer: number;
}

/**
 * Wohin eine Rechnung geht: Qonto-Belegadresse vor Belegordner (Timo 11.12.: GT ohne Qonto,
 * Expozed bis Januar). „keiner“ = weder noch → nur „Datei laden“.
 */
export function belegWeg(
  g: Pick<Gesellschaft, "qontoBelegEmail" | "belegordnerId"> | null | undefined,
): "qonto" | "belegordner" | "keiner" {
  if (g?.qontoBelegEmail?.trim()) return "qonto";
  if (g?.belegordnerId) return "belegordner";
  return "keiner";
}
