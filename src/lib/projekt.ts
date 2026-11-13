/**
 * Projekt (gekauftes Objekt): in welcher Phase es steht und wie weit die
 * Übergabe je Einheit ist. Daraus markiert die Projektansicht den Reiter der
 * aktuellen Phase (VEREINFACHUNG 15) und zeigt die Einheitenliste im Reiter
 * Übergabe (VEREINFACHUNG 16).
 */
import type { Einheit, Objekt } from "./objekte";
import { sichtbareUmmeldungen } from "./ummeldungen";

export type Projektphase = "uebergabe" | "sanierung" | "verkauf" | "abschluss";

export const PROJEKTPHASEN: Record<Projektphase, string> = {
  uebergabe: "Übergabe",
  sanierung: "Sanierung",
  verkauf: "Verkauf",
  abschluss: "Abschluss",
};

const erledigt = (s: string) => s === "bestaetigt" || s === "entfaellt";

/**
 * Übergabe, solange Besitzübergang oder Ankaufsliste offen sind; Sanierung,
 * solange ein Gewerk nicht abgenommen ist; Verkauf, solange eine Einheit
 * nicht übergeben ist; danach Abschluss.
 */
export function projektphase(o: Objekt): Projektphase {
  if (!o.besitzuebergangAm) return "uebergabe";
  const an = sichtbareUmmeldungen(o, "an", null);
  if (an.length === 0 || an.some((u) => !erledigt(u.status))) return "uebergabe";
  if (o.sanierung.some((p) => p.status !== "abgenommen")) return "sanierung";
  const einheiten = o.einheiten;
  if (einheiten.length === 0) return o.verkaufsart === "global" ? "verkauf" : "sanierung";
  if (einheiten.some((e) => verkaufsstandVon(e) !== "uebergeben")) return "verkauf";
  return "abschluss";
}

/** Verkaufsstand einer Einheit; ältere Stände ohne Feld aus Status und Datum. */
export function verkaufsstandVon(
  e: Einheit,
  heute: string = tag(),
): NonNullable<Einheit["verkaufsstatus"]> {
  if (e.verkaufsstatus) return e.verkaufsstatus;
  if (e.verkauftAm) return e.uebergabeAm && e.uebergabeAm <= heute ? "uebergeben" : "beurkundet";
  if (e.status === "reserviert") return "reserviert";
  return "frei";
}

export type Uebergabestand = "offen" | "termin" | "uebergeben" | "abgerechnet";

export const UEBERGABESTAENDE: Record<Uebergabestand, string> = {
  offen: "offen",
  termin: "Termin",
  uebergeben: "übergeben",
  abgerechnet: "abgerechnet",
};

function tag(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Übergabe je verkaufter Einheit: Termin (Datum in der Zukunft), übergeben
 * (Datum erreicht oder Status übergeben), abgerechnet (alle Zeilen der
 * Nachberechnung dieser Einheit bezahlt oder erledigt).
 */
export function uebergabestand(o: Objekt, e: Einheit, heute: string = tag()): Uebergabestand {
  const zeilen = (o.nachberechnung ?? []).filter(
    (z) => z.seite === "verkauf" && z.einheitId === e.id,
  );
  const uebergeben =
    e.verkaufsstatus === "uebergeben" || (!!e.uebergabeAm && e.uebergabeAm <= heute);
  if (
    uebergeben &&
    zeilen.length > 0 &&
    zeilen.every((z) => z.status === "bezahlt" || z.status === "erledigt")
  )
    return "abgerechnet";
  if (uebergeben) return "uebergeben";
  if (e.uebergabeAm) return "termin";
  return "offen";
}

/**
 * Ältere Stände (vor V2): Käufer stand nur als Text an der Einheit, der
 * Verkaufspreis war der tatsächliche Preis. Einmal beim Laden: Käufer als
 * Kontakt (Rolle Käufer, an der Einheit), `verkaufspreisIst` aus dem Preis,
 * Verkaufsstand aus Status und Datum. Bereits umgestellte bleiben, wie sie sind.
 */
export function verkaufAusAltstand(o: Objekt): Objekt {
  let geaendert = false;
  const einheiten = o.einheiten.map((e) => {
    if (!e.verkauftAm || e.verkaufsstatus) return e;
    geaendert = true;
    return {
      ...e,
      verkaufspreisIst: e.verkaufspreisIst ?? e.verkaufspreis,
      verkaufsstatus: verkaufsstandVon(e),
    };
  });
  const fehlend = einheiten.filter(
    (e) =>
      e.verkauftAm &&
      e.kaeufer?.trim() &&
      !o.kontakte.some((k) => k.rolle === "kaeufer" && k.einheitId === e.id),
  );
  if (!geaendert && fehlend.length === 0) return o;
  return {
    ...o,
    einheiten,
    kontakte: [
      ...o.kontakte,
      ...fehlend.map((e) => ({
        id: `kon-kaeufer-${e.id}`,
        rolle: "kaeufer" as const,
        name: e.kaeufer!.trim(),
        telefon: e.kaeuferKontakt && !e.kaeuferKontakt.includes("@") ? e.kaeuferKontakt : null,
        email: e.kaeuferKontakt?.includes("@") ? e.kaeuferKontakt : null,
        notiz: null,
        einheitId: e.id,
      })),
    ],
  };
}
