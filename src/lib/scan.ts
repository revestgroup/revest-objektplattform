/**
 * Scan-Eingang (VEREINFACHUNG 5): Ablage nur einmal anfassen.
 *  - Ordnerbaum der Gesellschaft, gesperrte Ordner ausgeblendet
 *    (`09_Zugangsdaten` nie, `11_Konflikt` nur GF). Bis zur Drive-Anbindung
 *    der bisherige Ablagebaum für alle Gesellschaften (Timo 13.11.2026); mit
 *    Drive liest die Plattform den echten Baum live.
 *  - Vorauswahl: gelernte Regel (Absender bzw. Stichwort → Ordner), sonst nach Art.
 *  - Dateiname nach Konvention (Nachtrag N4): JJJJ-MM-TT_Kürzel_Dokumentart_Beschreibung.pdf
 */
import { ABLAGE_ORDNER, ablageOrdnerVorschlag, type Backofficekarte } from "./backoffice";
import { ordnerSichtbar, type Ablageregel, type Ordnersperre } from "./gesellschaften";

export function ablageBaum(
  gesellschaftId: string | null,
  sperren: Ordnersperre[],
  istGf: boolean,
): string[] {
  return ABLAGE_ORDNER.filter((o) => ordnerSichtbar(o, gesellschaftId, sperren, istGf));
}

/** Absender aus der Karte: „Von: Name <mail>“ in den Notizen, sonst nichts. */
export function absenderVon(k: Pick<Backofficekarte, "notizen">): string | null {
  const m = k.notizen?.match(/^Von:\s*(.+)$/m);
  if (!m) return null;
  const roh = m[1].trim();
  const name = roh.replace(/<[^>]+>/, "").trim();
  return name || roh.match(/<([^>]+)>/)?.[1] || null;
}

const einfach = (t: string) =>
  t.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

/** Vorausgewählter Ordner: Regel der Gesellschaft (Absender vor Stichwort), sonst nach Art. */
export function ordnerVorauswahl(
  k: Pick<Backofficekarte, "notizen" | "titel" | "datei" | "art">,
  gesellschaftId: string | null,
  regeln: Ablageregel[],
  baum: string[],
): { ordner: string; regel: Ablageregel | null } {
  const absender = einfach(absenderVon(k) ?? "");
  const text = einfach(`${k.titel} ${k.datei?.name ?? ""}`);
  const eigene = regeln.filter(
    (r) => r.gesellschaftId === gesellschaftId && baum.includes(r.ordnerPfad),
  );
  const treffer =
    eigene.find(
      (r) => r.merkmalArt === "absender" && absender && absender.includes(einfach(r.merkmal)),
    ) ?? eigene.find((r) => r.merkmalArt === "stichwort" && text.includes(einfach(r.merkmal)));
  if (treffer) return { ordner: treffer.ordnerPfad, regel: treffer };
  const nachArt = ablageOrdnerVorschlag(k.art);
  return { ordner: baum.includes(nachArt) ? nachArt : (baum.at(-1) ?? nachArt), regel: null };
}

const teil = (t: string) =>
  einfach(t)
    .replace(/\b(gmbh|ag|kg|ug|mbh|e\.?k\.?)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("-");

/**
 * „2026-11-13_MW12_Rechnung_Muster-Elektro.pdf“ — Kürzel ist das Objektkürzel,
 * ohne Projekt das der Gesellschaft; fehlt etwas, fällt der Teil weg.
 */
export function dateinameVorschlag(
  datum: string,
  kuerzel: string | null,
  dokumentart: string | null,
  beschreibung: string,
  endung = ".pdf",
): string {
  const teile = [
    datum.slice(0, 10),
    kuerzel ? kuerzel.toUpperCase().replace(/[^A-Z0-9]/g, "") : "",
    dokumentart ? teil(dokumentart) : "",
    teil(beschreibung),
  ].filter(Boolean);
  return `${teile.join("_")}${endung}`;
}

export function endungVon(name: string | null | undefined): string {
  return name?.match(/\.[a-z0-9]{2,5}$/i)?.[0].toLowerCase() ?? ".pdf";
}

/** Regel merken: gleicher Absender (bzw. Stichwort) zählt hoch bzw. zeigt auf den neuen Ordner. */
export function ablageRegelMerken(
  regeln: Ablageregel[],
  r: Omit<Ablageregel, "id" | "treffer" | "ordnerId">,
  neueId: () => string,
): Ablageregel[] {
  if (!r.merkmal.trim()) return regeln;
  const i = regeln.findIndex(
    (x) =>
      x.gesellschaftId === r.gesellschaftId &&
      x.merkmalArt === r.merkmalArt &&
      einfach(x.merkmal) === einfach(r.merkmal),
  );
  if (i >= 0)
    return regeln.map((x, j) =>
      j === i ? { ...x, ordnerPfad: r.ordnerPfad, treffer: x.treffer + 1 } : x,
    );
  return [...regeln, { ...r, id: neueId(), ordnerId: null, treffer: 1 }];
}
