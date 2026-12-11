/**
 * Reine Regeln der Drive-Anbindung — ohne Deno- oder Browser-APIs, damit
 * Edge Functions und Tests (bun) dieselbe Datei nutzen.
 */

export const ORDNER_MIME = "application/vnd.google-apps.folder";

/** Welche Dateien der Scan-Eingang übernimmt. */
export function istScanDatei(mime: string, name: string): boolean {
  if (mime === "application/pdf" || mime === "image/jpeg" || mime === "image/png") return true;
  return /\.(pdf|jpe?g|png)$/i.test(name) && !mime.startsWith("application/vnd.google-apps");
}

/** Ortszeit Berlin als Teile — der Scan-Zeitpunkt in Drive kommt in UTC. */
export function berlin(iso: string): {
  jahr: string;
  monat: string;
  tag: string;
  stunde: string;
  minute: string;
  sekunde: string;
} {
  const teile = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const t = (art: string) => teile.find((x) => x.type === art)?.value ?? "00";
  return {
    jahr: t("year"),
    monat: t("month"),
    tag: t("day"),
    stunde: t("hour"),
    minute: t("minute"),
    sekunde: t("second"),
  };
}

/** Name der Kopie im Originalarchiv: „JJJJ-MM-TT_HH-MM-SS_<Originalname>“. */
export function archivName(erstelltAm: string, originalName: string): string {
  const z = berlin(erstelltAm);
  return `${z.jahr}-${z.monat}-${z.tag}_${z.stunde}-${z.minute}-${z.sekunde}_${originalName}`;
}

/** Unterordner im Archiv: JJJJ/MM nach Ortszeit. */
export function archivPfad(erstelltAm: string): [string, string] {
  const z = berlin(erstelltAm);
  return [z.jahr, z.monat];
}

/** „2026-12-09_0824_Scan.pdf“ → „0824 Scan“ (wie titelAusName im Frontend). */
export function titelAusName(name: string): string {
  return (
    name
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .replace(/^\d{4}-\d{2}-\d{2}[_ -]*/, "")
      .replace(/[_]+/g, " ")
      .trim() || name
  );
}

/** Ordner-ID aus einem Drive-Link oder eine nackte ID. */
/** Vorschlag für den Projekte-Ordner: Name enthält „Projekte“ (02_Projekte, Projekte …). */
export function projekteOrdnerName(name: string | null | undefined): boolean {
  return /projekte/i.test(name ?? "");
}

export function ordnerIdAus(text: string | null | undefined): string | null {
  if (!text) return null;
  const s = text.trim();
  const treffer = s.match(/\/folders\/([\w-]{10,})/) ?? s.match(/[?&]id=([\w-]{10,})/);
  if (treffer) return treffer[1];
  return /^[\w-]{10,}$/.test(s) ? s : null;
}

export interface Sperre {
  gesellschaft_id: string | null;
  ordner_name: string;
  sperre: "nie" | "nur_gf";
}

const einfach = (t: string) => t.trim().toLowerCase();

/**
 * Darf der Ordner im Picker erscheinen? Gesperrt über den Namen (z. B.
 * „09_Zugangsdaten“): `nie` für alle, `nur_gf` nur für die GF. Leere
 * Gesellschaft in der Sperre = gilt überall.
 */
export function ordnerErlaubt(
  name: string,
  gesellschaftId: string | null,
  sperren: Sperre[],
  istGf: boolean,
): boolean {
  return !sperren.some(
    (s) =>
      (s.gesellschaft_id === null || s.gesellschaft_id === gesellschaftId) &&
      einfach(s.ordner_name) === einfach(name) &&
      (s.sperre === "nie" || !istGf),
  );
}

/** Pfad aus „a/b/c“ — leere Teile fallen weg, „..“ ist nicht erlaubt. */
export function pfadTeile(pfad: string): string[] {
  const teile = pfad
    .split("/")
    .map((t) => t.trim())
    .filter(Boolean);
  if (teile.some((t) => t === "." || t === "..")) throw new Error("Ungültiger Ordnerpfad.");
  return teile;
}

/** Dateiname für Drive: keine Schrägstriche, Endung bleibt erhalten. */
export function sichererName(name: string, original: string): string {
  const endung = original.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? "";
  let n = name.replace(/[/\\]+/g, "-").trim();
  if (!n) return original;
  if (endung && !n.toLowerCase().endsWith(endung.toLowerCase())) n += endung;
  return n;
}

/** Abfragewert für die Drive-Suche (q=…): Apostroph und Backslash maskieren. */
export function qWert(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}
