/**
 * Ein Eingang (VEREINFACHUNG 1): Angebote · Mails · Gedanken in einer Sicht.
 * Je Eintrag drei Wege — zum Objekt · wird Aufgabe · erledigt. Die Quellen
 * behalten ihre eigenen Speicher; hier wird nur einheitlich gelesen.
 * In Supabase steht der Weg in `eingang_status` (offen · zum_objekt ·
 * aufgabe · erledigt) an gedanken, posteingang_mails und angebotseingang.
 */
import type { Gedanke } from "./cockpit";
import { keinInteresse, type Angebotseingang } from "./eingang";
import type { Posteingangsmail } from "./posteingang";

export type Eingangsquelle = "angebot" | "mail" | "gedanke";
export type Eingangsweg = "offen" | "zum_objekt" | "aufgabe" | "erledigt";

export const EINGANGSREITER: Record<Eingangsquelle, string> = {
  angebot: "Angebote",
  mail: "Mails",
  gedanke: "Gedanken",
};

export const WEGE: Record<Exclude<Eingangsweg, "offen">, string> = {
  zum_objekt: "zum Objekt",
  aufgabe: "wird Aufgabe",
  erledigt: "erledigt",
};

export function wegAngebot(e: Angebotseingang): Eingangsweg {
  if (e.status === "interessant") return "zum_objekt";
  if (keinInteresse(e)) return "erledigt";
  return e.aufgabeId ? "aufgabe" : "offen";
}

export function wegMail(m: Posteingangsmail): Eingangsweg {
  if (m.status === "offen") return "offen";
  const v = (m.verweis ?? "").toLowerCase();
  if (v.startsWith("objekt") || v.includes("ankauf-eingang")) return "zum_objekt";
  if (v.startsWith("aufgabe") || v.includes("karte")) return "aufgabe";
  return "erledigt";
}

export function wegGedanke(g: Gedanke): Eingangsweg {
  if (!g.ziel) return "offen";
  if (g.ziel === "objekt") return "zum_objekt";
  if (g.ziel === "aufgabe" || g.ziel === "backoffice") return "aufgabe";
  return "erledigt";
}

/** Offen je Reiter — für die Zahl am Reiter. */
export function offeneZahlen(q: {
  angebote: Angebotseingang[];
  mails: Posteingangsmail[];
  gedanken: Gedanke[];
}): Record<Eingangsquelle, number> {
  return {
    angebot: q.angebote.filter((e) => wegAngebot(e) === "offen").length,
    mail: q.mails.filter((m) => wegMail(m) === "offen").length,
    gedanke: q.gedanken.filter((g) => wegGedanke(g) === "offen").length,
  };
}

/** Was im Reiter steht: alles Offene, dazu was heute bearbeitet wurde (zum Zurücknehmen). */
export function heuteSichtbar(
  datum: string | null | undefined,
  offen: boolean,
  heute: Date = new Date(),
): boolean {
  if (offen) return true;
  if (!datum) return false;
  const d = new Date(datum);
  return d.toDateString() === heute.toDateString();
}
