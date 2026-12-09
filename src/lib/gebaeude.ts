/**
 * Adresse und Dubletten (VEREINFACHUNG 12). Lokal wird über die vereinheitlichte
 * Adresse gruppiert; in Supabase hängt das an `gebaeude`.
 *
 * `adressVorschlaege` ist die Stelle, an der später Google Places (über eine
 * Edge Function) oder Photon/OSM andockt — die Oberfläche bleibt gleich.
 */
import type { Angebotseingang } from "./eingang";
import { adresseNormalisieren, keinInteresse } from "./eingang";
import { STUFEN, absagegrundTitel, type Objekt } from "./objekte";

export interface Adressvorschlag {
  strasse: string;
  plz: string;
  stadt: string;
  stadtteil: string | null;
  laenge: number | null;
  breite: number | null;
  /** Woher: bekanntes Objekt oder früheres Angebot. */
  quelle: "objekt" | "eingang";
}

/** Bekannte Adressen, die mit dem Getippten beginnen (Straße vereinheitlicht). */
export function adressVorschlaege(
  text: string,
  objekte: Objekt[],
  eingaenge: Angebotseingang[],
  max = 6,
): Adressvorschlag[] {
  const t = adresseNormalisieren(text);
  if (t.length < 3) return [];
  const gesehen = new Set<string>();
  const aus: Adressvorschlag[] = [];
  const dazu = (v: Adressvorschlag) => {
    const k = `${adresseNormalisieren(v.strasse)}|${v.plz}`;
    if (gesehen.has(k) || !adresseNormalisieren(v.strasse).startsWith(t)) return;
    gesehen.add(k);
    aus.push(v);
  };
  for (const o of objekte)
    dazu({
      strasse: o.strasse,
      plz: o.plz,
      stadt: o.stadt,
      stadtteil: o.stadtteil || null,
      laenge: o.laenge,
      breite: o.breite,
      quelle: "objekt",
    });
  for (const e of eingaenge)
    dazu({
      strasse: e.strasse,
      plz: e.plz,
      stadt: e.stadt,
      stadtteil: e.stadtteil,
      laenge: null,
      breite: null,
      quelle: "eingang",
    });
  return aus.slice(0, max);
}

export interface Gebaeudehistorie {
  objekte: Objekt[];
  eingaenge: Angebotseingang[];
  /** Objekte und Angebote zusammen (ein Angebot, das zum Objekt wurde, zählt einmal). */
  anzahl: number;
  zuletzt: { datum: string; text: string } | null;
}

/** Wann ein Objekt auf seine heutige Stufe kam — für „zuletzt abgesagt 03/2026“. */
function stufeSeit(o: Objekt): string {
  const w = [...o.verlauf]
    .reverse()
    .find((v) => v.art === "status" && (v.stufe === o.stufe || !v.stufe));
  return w?.zeitpunkt ?? o.angelegtAm;
}

/** Gibt es die Adresse schon? Objekte (auch archivierte) und Angebote aus dem Eingang. */
export function gebaeudeHistorie(
  strasse: string,
  objekte: Objekt[],
  eingaenge: Angebotseingang[],
  ausserObjektId?: string,
): Gebaeudehistorie | null {
  const k = adresseNormalisieren(strasse);
  if (k.length < 5 || !/\d/.test(k)) return null;
  const os = objekte.filter(
    (o) => o.id !== ausserObjektId && adresseNormalisieren(o.strasse) === k,
  );
  const es = eingaenge.filter(
    (e) =>
      adresseNormalisieren(e.strasse) === k && !(e.objektId && os.some((o) => o.id === e.objektId)),
  );
  if (os.length === 0 && es.length === 0) return null;

  const ereignisse: { datum: string; text: string }[] = [
    ...os.map((o) => {
      const datum = stufeSeit(o);
      const grund =
        o.stufe === "abgesagt" ? (absagegrundTitel(o.absagegrundArt) ?? o.absagegrund) : null;
      const stufe = o.stufe === "abgesagt" ? "abgesagt" : STUFEN[o.stufe].titel;
      return { datum, text: `${stufe} ${monat(datum)}${grund ? ` (${grund})` : ""}` };
    }),
    ...es.map((e) => ({
      datum: e.eingangAm,
      text: `${keinInteresse(e) ? "gesichtet, kein Interesse" : "angeboten"} ${monat(e.eingangAm)}${e.grund ? ` (${e.grund})` : ""}`,
    })),
  ].sort((a, b) => b.datum.localeCompare(a.datum));

  return {
    objekte: os,
    eingaenge: es,
    anzahl: os.length + es.length,
    zuletzt: ereignisse[0] ?? null,
  };
}

/** „Gebäude bekannt · 2 frühere Angebote · zuletzt abgesagt 03/2026 (zu teuer)“ */
export function historieText(h: Gebaeudehistorie): string {
  const teile = [
    "Gebäude bekannt",
    `${h.anzahl} ${h.anzahl === 1 ? "früheres Angebot" : "frühere Angebote"}`,
  ];
  if (h.zuletzt) teile.push(`zuletzt ${h.zuletzt.text}`);
  return teile.join(" · ");
}

function monat(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}
