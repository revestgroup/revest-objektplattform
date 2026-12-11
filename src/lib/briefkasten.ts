/**
 * Briefkasten / Posteingangsbuch (Nachtrag N3, VEREINFACHUNG 19) — nur Scans.
 *
 * Jeder Scan wird unverändert festgehalten (Eintrag). Was sich danach ändert,
 * ist ein Ereignis: Eingangsdatum korrigiert (genau einmal), Absender oder
 * Gesellschaft nachgetragen, Verbleib (Qonto · Projekt · Ablage · offen) mit
 * Link. Der Stand ergibt sich aus Eintrag + Ereignissen; nichts wird
 * überschrieben. Die Arbeitskarte im Backoffice ist eine Kopie.
 */
import type { Weiterleitung } from "./backoffice";

export type Verbleib = Weiterleitung | "offen" | "archiviert";

export const VERBLEIB: Record<Verbleib, { titel: string; weich: string; tief: string }> = {
  offen: { titel: "offen", weich: "#FBEBD1", tief: "#8A5A08" },
  qonto: { titel: "Qonto", weich: "#E4EAF2", tief: "#38506E" },
  projekt: { titel: "Projekt", weich: "#E2EFE9", tief: "#2D5646" },
  ablage: { titel: "Ablage", weich: "#EFEBE4", tief: "#5A5240" },
  archiviert: { titel: "archiviert", weich: "#ECEDEF", tief: "#5B6270" },
};

export interface Briefkasteneintrag {
  id: string;
  /** Scan-/Uploadzeitpunkt (ISO), vom Server gesetzt. */
  eingangAm: string;
  gesellschaftId: string | null;
  absender: string | null;
  seiten: number | null;
  dateiname: string;
  dateityp: string;
  groesseKb: number;
  volltext: string | null;
  herkunft: "scan" | "drive";
  /** Phase 2 (Drive, Variante B): Datei-ID im `01_Scan-Eingang`. */
  driveDateiId: string | null;
  /** MD5 des Originals (wie Drive `md5Checksum`) — für die Dublettenwarnung. */
  pruefsumme?: string | null;
  karteId: string | null;
  erstelltVon: string | null;
}

export type Ereignisart = "eingangsdatum" | "absender" | "gesellschaft" | "verbleib";

export interface Briefkastenereignis {
  id: string;
  briefkastenId: string;
  art: Ereignisart;
  /** Datum (JJJJ-MM-TT), Absender oder Gesellschafts-ID; beim Verbleib eine Angabe. */
  wert: string | null;
  verbleib: Verbleib | null;
  link: string | null;
  am: string;
  von: string | null;
}

export interface Briefkastenstand {
  eintrag: Briefkasteneintrag;
  /** JJJJ-MM-TT — korrigiert oder das Scan-Datum (Ortszeit). */
  eingangsdatum: string;
  eingangKorrigiert: boolean;
  absender: string | null;
  gesellschaftId: string | null;
  verbleib: Verbleib;
  verbleibDetails: string | null;
  link: string | null;
  ereignisse: Briefkastenereignis[];
}

/** Ortsdatum JJJJ-MM-TT eines Zeitpunkts. */
export function ortsdatum(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Verbleib beim Archivieren der Karte: nur ein offener Eintrag wird „archiviert“ —
 * ein echtes Ziel (Qonto/Ablage/Projekt) bleibt stehen. Sonst null (nichts eintragen).
 */
export function verbleibBeimArchivieren(s: Briefkastenstand): Verbleib | null {
  return s.verbleib === "offen" ? "archiviert" : null;
}

/**
 * Verbleib beim Zurückholen der Karte: war sie „archiviert“, gilt wieder der Verbleib
 * davor (sonst „offen“); endet eine laufende Übergabe, „offen“. Sonst null.
 */
export function verbleibBeimZurueckholen(
  s: Briefkastenstand,
  uebergabeEndet: boolean,
): { verbleib: Verbleib; link: string | null } | null {
  if (s.verbleib === "archiviert") {
    const verbleibe = s.ereignisse.filter((x) => x.art === "verbleib");
    const letztesArchiv = verbleibe.map((x) => x.verbleib).lastIndexOf("archiviert");
    const davor = verbleibe
      .slice(0, letztesArchiv)
      .filter((x) => x.verbleib !== "archiviert")
      .at(-1);
    return { verbleib: davor?.verbleib ?? "offen", link: davor?.link ?? null };
  }
  if (uebergabeEndet && s.verbleib !== "offen") return { verbleib: "offen", link: null };
  return null;
}

/**
 * Dublette: frühester Eintrag mit derselben Prüfsumme, der bis zu `tage` Tage vor diesem
 * eingegangen ist. Der erste Scan eines Dokuments warnt nie, nur die späteren.
 */
export function dubletteVon(
  e: Briefkasteneintrag,
  alle: Briefkasteneintrag[],
  tage = 30,
): Briefkasteneintrag | null {
  if (!e.pruefsumme) return null;
  const bis = new Date(e.eingangAm).getTime();
  const ab = bis - tage * 86_400_000;
  const frueher = alle
    .filter((x) => x.id !== e.id && x.pruefsumme === e.pruefsumme)
    .filter((x) => {
      const t = new Date(x.eingangAm).getTime();
      return t >= ab && (t < bis || (t === bis && x.id < e.id));
    })
    .sort((a, b) => a.eingangAm.localeCompare(b.eingangAm));
  return frueher[0] ?? null;
}

export function stand(e: Briefkasteneintrag, alle: Briefkastenereignis[]): Briefkastenstand {
  const eigene = alle
    .filter((x) => x.briefkastenId === e.id)
    .sort((a, b) => a.am.localeCompare(b.am));
  const letztes = (art: Ereignisart) => eigene.filter((x) => x.art === art).at(-1);
  const datum = letztes("eingangsdatum");
  const verbleib = letztes("verbleib");
  // Ein späteres Ereignis ohne Link (z. B. „übertragen“) löscht einen früheren Link nicht.
  const link = eigene.filter((x) => x.art === "verbleib" && x.link).at(-1)?.link ?? null;
  return {
    eintrag: e,
    eingangsdatum: datum?.wert ?? ortsdatum(e.eingangAm),
    eingangKorrigiert: !!datum,
    absender: letztes("absender")?.wert ?? e.absender,
    gesellschaftId: letztes("gesellschaft")?.wert ?? e.gesellschaftId,
    verbleib: verbleib?.verbleib ?? "offen",
    verbleibDetails: verbleib?.wert ?? null,
    link: verbleib?.verbleib === "offen" ? null : link,
    ereignisse: eigene,
  };
}

export interface Briefkastenfilter {
  /** JJJJ-MM-TT: „Was kam am 24.01.?“ */
  datum?: string;
  suche?: string;
  gesellschaft?: string;
  verbleib?: Verbleib | "";
}

const einfach = (t: string) =>
  t.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

/** Filter; Suche über Absender, Dateiname und Volltext. Neueste zuerst. */
export function briefkastenFiltern(
  liste: Briefkastenstand[],
  f: Briefkastenfilter,
): Briefkastenstand[] {
  const b = einfach(f.suche?.trim() ?? "");
  return liste
    .filter((s) => !f.datum || s.eingangsdatum === f.datum)
    .filter((s) => !f.gesellschaft || s.gesellschaftId === f.gesellschaft)
    .filter((s) => !f.verbleib || s.verbleib === f.verbleib)
    .filter(
      (s) =>
        !b || einfach([s.absender, s.eintrag.dateiname, s.eintrag.volltext].join(" ")).includes(b),
    )
    .sort(
      (a, c) =>
        c.eingangsdatum.localeCompare(a.eingangsdatum) ||
        c.eintrag.eingangAm.localeCompare(a.eintrag.eingangAm),
    );
}

/** Fundstelle im Volltext für die Trefferliste: „… Rechnung Nr. 2026-117 …“. */
export function fundstelle(text: string | null, suche: string, breite = 60): string | null {
  const b = einfach(suche.trim());
  if (!text || !b) return null;
  const i = einfach(text).indexOf(b);
  if (i < 0) return null;
  const von = Math.max(0, i - breite / 2);
  const bis = Math.min(text.length, i + b.length + breite / 2);
  return `${von > 0 ? "… " : ""}${text.slice(von, bis).replace(/\s+/g, " ").trim()}${bis < text.length ? " …" : ""}`;
}

export class Briefkastenfehler extends Error {}

/** Prüft ein neues Ereignis gegen den Stand — die Datenbank prüft dasselbe noch einmal. */
export function ereignisPruefen(s: Briefkastenstand, art: Ereignisart, wert: string | null): void {
  if (art === "eingangsdatum") {
    if (s.eingangKorrigiert)
      throw new Briefkastenfehler("Das Eingangsdatum wurde schon einmal korrigiert.");
    if (!wert || !/^\d{4}-\d{2}-\d{2}$/.test(wert))
      throw new Briefkastenfehler("Bitte ein Datum angeben.");
    if (wert === s.eingangsdatum) throw new Briefkastenfehler("Das Datum ist unverändert.");
    if (wert > ortsdatum(new Date().toISOString()))
      throw new Briefkastenfehler("Das Eingangsdatum kann nicht in der Zukunft liegen.");
  }
  if (art === "gesellschaft" && !wert)
    throw new Briefkastenfehler("Bitte eine Gesellschaft wählen.");
}
