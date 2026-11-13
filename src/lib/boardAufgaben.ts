/**
 * Backoffice-Board auf Aufgaben (V6, Abschluss aus V1): eine Karte ist eine
 * Aufgabe „zuständig Backoffice“ mit Kartenteil (Datei, Übergabe, Checkliste,
 * Verlauf …). In Supabase: `aufgaben` + `scan_belege`
 * (`lib/db/aufgabenAbbildung.ts`). Hin und zurück verlustfrei — bis auf die
 * Vorschau (blob:), die nur in der Sitzung lebt.
 */
import type { Aufgabe, Aufgabenart, Aufgabenstatus, Quellart } from "./aufgaben";
import type { Backofficekarte, Kartenart, Spalte } from "./backoffice";
import { gesellschaftAusAltwert } from "./gesellschaften";

/** Was eine Karte über die Aufgabe hinaus trägt. */
export type Kartenteil = Omit<
  Backofficekarte,
  "id" | "titel" | "objektId" | "faelligAm" | "notizen" | "zustaendig"
>;

const ART: Record<Kartenart, Aufgabenart> = {
  rechnung: "beleg",
  brief: "brief",
  vertrag: "vertrag",
  behoerde: "behoerde",
  todo: "sonst",
  sonstiges: "sonst",
};

const STATUS: Record<Spalte, Aufgabenstatus> = {
  posteingang: "offen",
  besprechung: "besprechung",
  in_arbeit: "in_arbeit",
  erledigt: "erledigt",
};

export function istKarte(a: Aufgabe): boolean {
  return !!a.karte;
}

export function karteAlsAufgabe(k: Backofficekarte): Aufgabe {
  const { id, titel, objektId, faelligAm, notizen, zustaendig, ...rest } = k;
  const teil: Kartenteil = {
    ...rest,
    datei: rest.datei ? { ...rest.datei, vorschau: null } : null,
  };
  const erledigt = k.spalte === "erledigt" || !!k.archiviertAm;
  return {
    id,
    titel,
    beschreibung: notizen,
    objektId,
    art: ART[k.art],
    dringlichkeit: "normal",
    faelligAm,
    erledigtAm: erledigt
      ? (k.archiviertAm ?? k.uebergabe?.geaendertAm ?? k.verlauf.at(-1)?.zeitpunkt ?? k.eingangAm)
      : null,
    angelegtAm: k.eingangAm,
    zustaendig: zustaendig ?? "backoffice",
    status: STATUS[k.spalte],
    quelleArt: k.quelle as Quellart,
    gesellschaftId: gesellschaftAusAltwert(k.gesellschaft),
    karte: teil,
  };
}

export function aufgabeAlsKarte(a: Aufgabe, vorschau?: string | null): Backofficekarte {
  const t = a.karte!;
  return {
    ...t,
    id: a.id,
    titel: a.titel,
    objektId: a.objektId,
    faelligAm: a.faelligAm,
    notizen: a.beschreibung,
    zustaendig: a.zustaendig ?? null,
    datei: t.datei ? { ...t.datei, vorschau: vorschau ?? null } : null,
  };
}
