/**
 * Projekt-Kurzanlage (Nachtrag N2): ein gekauftes Objekt mit nur Kürzel,
 * Adresse und Gesellschaft — ein echter Eintrag in der Objekttabelle, kein
 * Provisorium. Alles Weitere wird später am Projekt ergänzt.
 */
import { kuerzelSaeubern, umrissAusMitte, type Objekt } from "./objekte";
import type { ObjektEntwurf } from "./objekteStore";
import { STADTKERN, STADTTEIL_NAMEN, stadtteilAnPunkt } from "./stadtteile";

export interface Kurzanlage {
  kuerzel: string;
  strasse: string;
  plz: string;
  stadt: string;
  gesellschaft: string;
}

/** Fehlertext oder null. Eindeutig über alle Objekte, auch archivierte. */
export function kuerzelFehler(kuerzel: string, alle: Pick<Objekt, "kuerzel">[]): string | null {
  const k = kuerzelSaeubern(kuerzel);
  if (!k) return "Bitte ein Kürzel angeben (Großbuchstaben und Ziffern).";
  if (k !== kuerzel) return "Nur Großbuchstaben und Ziffern, ohne Leerzeichen.";
  if (alle.some((o) => o.kuerzel?.toUpperCase() === k))
    return `Das Kürzel ${k} ist schon vergeben.`;
  return null;
}

export function kurzanlageFehler(
  e: Kurzanlage,
  alle: Pick<Objekt, "kuerzel">[],
): Partial<Record<keyof Kurzanlage, string>> {
  const fehler: Partial<Record<keyof Kurzanlage, string>> = {};
  const k = kuerzelFehler(e.kuerzel, alle);
  if (k) fehler.kuerzel = k;
  if (!e.strasse.trim()) fehler.strasse = "Bitte Straße und Hausnummer angeben.";
  if (!e.gesellschaft) fehler.gesellschaft = "Bitte die Gesellschaft wählen.";
  return fehler;
}

/** Entwurf für `anlegen`: Stufe „Gekauft“, Punkt aus der Adresssuche oder Stadtkern. */
export function kurzanlageEntwurf(e: Kurzanlage, punkt: [number, number] | null): ObjektEntwurf {
  const imGebiet = punkt && stadtteilAnPunkt(punkt[0], punkt[1]) ? punkt : null;
  const [laenge, breite] = imGebiet ?? STADTKERN[e.stadt.trim()] ?? STADTKERN.Ulm;
  const teil = imGebiet ? stadtteilAnPunkt(laenge, breite) : undefined;
  const stadt = teil?.stadt ?? (e.stadt.trim() || "Ulm");
  return {
    laenge,
    breite,
    umriss: umrissAusMitte(laenge, breite),
    bezeichnung: null,
    strasse: e.strasse.trim(),
    plz: e.plz.trim(),
    stadt,
    stadtteil: teil?.name ?? STADTTEIL_NAMEN.find((s) => s.stadt === stadt)?.name ?? "",
    bundesland: stadt === "Neu-Ulm" ? "BY" : "BW",
    objektart: "etw",
    zustand: "vermietet",
    stufe: "angekauft",
    kuerzel: e.kuerzel,
    gesellschaft: e.gesellschaft,
    kaufpreis: null,
    ankaufslimit: null,
    wohnflaeche: null,
    gewerbeflaeche: null,
    grundstuecksflaeche: null,
    anzahlEinheiten: null,
    baujahr: null,
    letzteSanierung: null,
    jahresNettokaltmiete: null,
    potenzialMiete: null,
    nichtUmlagefaehig: null,
    instandhaltungsruecklage: null,
    maklerprovision: null,
    energieklasse: null,
    energiekennwert: null,
    denkmalschutz: false,
    erbbaurecht: false,
    zimmer: null,
    kontakte: [],
    quelle: "Kurzanlage Backoffice",
    notiz: imGebiet ? null : "Lage nur ungefähr (Stadtkern) — Objektart und Punkt bitte prüfen.",
    bilder: [],
    angebote: [],
    sanierung: [],
    fristBis: null,
  };
}
