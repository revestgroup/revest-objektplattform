/**
 * Objekte in Supabase (S4a): Haupttabelle `objekte` (Stammdaten, Kennzahlen,
 * JSON-Felder wie Prüfung und Kalkulation), `dokumente` und `aktivitaeten`
 * (Verlauf). Die Unterlisten am Objekt — Kontakte, Einheiten, Angebote,
 * Sanierung, Ummeldungen, Zähler, Übergaben, Nachberechnung,
 * Kalkulationsstände, Eigentümer — folgen mit S4b (`NOCH_LOKAL`).
 */
import { gesellschaftAusAltwert } from "../gesellschaften";
import type { Dokument, Objekt, Verlaufseintrag } from "../objekte";
import { supabase } from "./client";
import type { Json, Tables, TablesInsert } from "./datenbank";
import { nachFeldern } from "./aufgaben";

/** Felder am Objekt, die in Supabase eigene Tabellen haben und erst mit S4b gespeichert werden. */
export const NOCH_LOKAL = [
  "kontakte",
  "einheiten",
  "angebote",
  "sanierung",
  "ummeldungen",
  "zaehler",
  "uebergaben",
  "nachberechnung",
  "kalkulationStaende",
  "eigentuemer",
] as const satisfies readonly (keyof Objekt)[];

const tag = (x: string | null | undefined) => (x ? x.slice(0, 10) : null);
const json = (x: unknown) => (x === undefined ? null : (x as Json));

/* ---------- Objekt ↔ objekte ---------- */

export function ohneSchluesselbox(infos: Objekt["infos"]): Objekt["infos"] {
  if (!infos || !("schluesselboxCode" in infos)) return infos;
  const { schluesselboxCode: _weg, ...rest } = infos as Record<string, unknown>;
  return rest as Objekt["infos"];
}

export function objektZuZeile(o: Objekt): TablesInsert<"objekte"> {
  return {
    id: o.id,
    bezeichnung: o.bezeichnung ?? null,
    strasse: o.strasse,
    plz: o.plz,
    stadt: o.stadt,
    stadtteil: o.stadtteil,
    bundesland: o.bundesland,
    laenge: o.laenge,
    breite: o.breite,
    umriss: json(o.umriss),
    objektart: o.objektart,
    zustand: o.zustand,
    stufe: o.stufe,
    kaufpreis: o.kaufpreis,
    ankaufslimit: o.ankaufslimit,
    wohnflaeche: o.wohnflaeche,
    gewerbeflaeche: o.gewerbeflaeche,
    grundstuecksflaeche: o.grundstuecksflaeche,
    anzahl_einheiten: o.anzahlEinheiten,
    zimmer: o.zimmer ?? null,
    baujahr: o.baujahr,
    letzte_sanierung: o.letzteSanierung,
    jahres_nettokaltmiete: o.jahresNettokaltmiete,
    potenzial_miete: o.potenzialMiete,
    nicht_umlagefaehig: o.nichtUmlagefaehig,
    instandhaltungsruecklage: o.instandhaltungsruecklage,
    maklerprovision: o.maklerprovision,
    hausgeld: o.hausgeld ?? null,
    energieklasse: o.energieklasse,
    energiekennwert: o.energiekennwert,
    denkmalschutz: o.denkmalschutz,
    erbbaurecht: o.erbbaurecht,
    paket: o.paket ?? false,
    etage: o.etage ?? null,
    stellplatz: o.stellplatz ?? null,
    quelle: o.quelle,
    kurznotiz: o.kurznotiz ?? null,
    notiz: o.notiz,
    vertriebsweg: o.vertriebsweg ?? null,
    wg_zimmer: o.wgZimmer ?? null,
    kuerzel: o.kuerzel ?? null,
    // Die alte Spalte `gesellschaft` (veraltet) wird nicht mehr beschrieben — es gilt gesellschaft_id.
    gesellschaft_id: gesellschaftAusAltwert(o.gesellschaft),
    drive_ordner_url: o.driveOrdnerUrl ?? null,
    absagegrund: o.absagegrund ?? null,
    absagegrund_art: o.absagegrundArt ?? null,
    angekauft_am: tag(o.angekauftAm),
    besitzuebergang_am: tag(o.besitzuebergangAm),
    frist_bis: o.fristBis,
    bilder: o.bilder,
    // Der Schlüsselbox-Code gehört nie in `infos` (Regel in der Datenbank); er zieht mit S4b nach objekt_geheim (nur GF).
    infos: json(ohneSchluesselbox(o.infos)),
    pruefung: json(o.pruefung),
    kalkulation_etw: json(o.kalkulationEtw),
    kalkulation_mfh: json(o.kalkulationMfh),
    verkaufsplan: json(o.verkaufsplan),
    aufteilung: json(o.aufteilung),
    teilung: json(o.teilung),
    nachkalkulation: json(o.nachkalkulation),
    datenraum: json(o.datenraum),
    abschluss: json(o.abschluss),
    nachberechnung_stichtage: json(o.nachberechnungStichtag),
    uebergabe_ankauf: json(o.uebergabeAnkauf),
    uebergabe_vorlage: json(o.uebergabeVorlage),
    verkaufsart: o.verkaufsart ?? null,
    naechster_schritt: o.naechsterSchritt ?? null,
    naechster_schritt_am: tag(o.naechsterSchrittAm),
    wiedervorlage_am: tag(o.wiedervorlageAm),
    rueckabwicklung: json(o.rueckabwicklung),
    positionen_abgeschlossen: (o.positionenAbgeschlossen ?? {}) as NonNullable<Json>,
    archiviert_am: o.archiviertAm ?? null,
    erstellt_am: o.angelegtAm,
  };
}

const zahl = (x: number | string | null) => (x === null ? null : Number(x));

export function zeileZuObjekt(
  z: Tables<"objekte">,
  dokumente: Dokument[],
  verlauf: Verlaufseintrag[],
): Objekt {
  return {
    id: z.id,
    bezeichnung: z.bezeichnung,
    strasse: z.strasse,
    plz: z.plz,
    stadt: z.stadt,
    stadtteil: z.stadtteil,
    bundesland: z.bundesland,
    laenge: Number(z.laenge),
    breite: Number(z.breite),
    umriss: z.umriss as Objekt["umriss"],
    objektart: z.objektart as Objekt["objektart"],
    zustand: z.zustand as Objekt["zustand"],
    stufe: z.stufe as Objekt["stufe"],
    kaufpreis: zahl(z.kaufpreis),
    ankaufslimit: zahl(z.ankaufslimit),
    wohnflaeche: zahl(z.wohnflaeche),
    gewerbeflaeche: zahl(z.gewerbeflaeche),
    grundstuecksflaeche: zahl(z.grundstuecksflaeche),
    anzahlEinheiten: z.anzahl_einheiten,
    zimmer: zahl(z.zimmer),
    baujahr: z.baujahr,
    letzteSanierung: z.letzte_sanierung,
    jahresNettokaltmiete: zahl(z.jahres_nettokaltmiete),
    potenzialMiete: zahl(z.potenzial_miete),
    nichtUmlagefaehig: zahl(z.nicht_umlagefaehig),
    instandhaltungsruecklage: zahl(z.instandhaltungsruecklage),
    maklerprovision: zahl(z.maklerprovision),
    hausgeld: zahl(z.hausgeld),
    energieklasse: z.energieklasse,
    energiekennwert: zahl(z.energiekennwert),
    denkmalschutz: z.denkmalschutz,
    erbbaurecht: z.erbbaurecht,
    paket: z.paket,
    etage: z.etage,
    stellplatz: z.stellplatz,
    quelle: z.quelle,
    kurznotiz: z.kurznotiz,
    notiz: z.notiz,
    vertriebsweg: z.vertriebsweg as Objekt["vertriebsweg"],
    wgZimmer: z.wg_zimmer,
    kuerzel: z.kuerzel,
    gesellschaft: (z.gesellschaft_id ?? z.gesellschaft) as Objekt["gesellschaft"],
    driveOrdnerUrl: z.drive_ordner_url,
    absagegrund: z.absagegrund,
    absagegrundArt: z.absagegrund_art as Objekt["absagegrundArt"],
    angekauftAm: z.angekauft_am,
    besitzuebergangAm: z.besitzuebergang_am,
    fristBis: z.frist_bis,
    bilder: z.bilder ?? [],
    infos: (z.infos ?? undefined) as Objekt["infos"],
    pruefung: z.pruefung as Objekt["pruefung"],
    kalkulationEtw: z.kalkulation_etw as Objekt["kalkulationEtw"],
    kalkulationMfh: z.kalkulation_mfh as Objekt["kalkulationMfh"],
    verkaufsplan: z.verkaufsplan as Objekt["verkaufsplan"],
    aufteilung: z.aufteilung as Objekt["aufteilung"],
    teilung: z.teilung as Objekt["teilung"],
    nachkalkulation: (z.nachkalkulation ?? undefined) as Objekt["nachkalkulation"],
    datenraum: (z.datenraum ?? undefined) as Objekt["datenraum"],
    abschluss: (z.abschluss ?? undefined) as Objekt["abschluss"],
    nachberechnungStichtag: (z.nachberechnung_stichtage ??
      undefined) as Objekt["nachberechnungStichtag"],
    uebergabeAnkauf: (z.uebergabe_ankauf ?? undefined) as Objekt["uebergabeAnkauf"],
    uebergabeVorlage: z.uebergabe_vorlage as Objekt["uebergabeVorlage"],
    verkaufsart: z.verkaufsart as Objekt["verkaufsart"],
    naechsterSchritt: z.naechster_schritt,
    naechsterSchrittAm: z.naechster_schritt_am,
    wiedervorlageAm: z.wiedervorlage_am,
    rueckabwicklung: (z.rueckabwicklung as unknown as Objekt["rueckabwicklung"]) ?? null,
    positionenAbgeschlossen: (z.positionen_abgeschlossen ?? {}) as Record<string, string>,
    archiviertAm: z.archiviert_am,
    angelegtAm: z.erstellt_am,
    // Unterlisten folgen mit S4b.
    kontakte: [],
    einheiten: [],
    angebote: [],
    sanierung: [],
    dokumente,
    verlauf,
  };
}

/* ---------- Dokument ↔ dokumente ---------- */

export interface Objektdokument extends Dokument {
  objektId: string;
}

export function dokumentZuZeile(d: Objektdokument): TablesInsert<"dokumente"> {
  return {
    id: d.id,
    objekt_id: d.objektId,
    name: d.name,
    ordner: d.ordner,
    groesse_kb: d.groesseKb,
    hochgeladen_am: d.hochgeladenAm,
    // Inhalt im Bucket firma unter datei/<id> (lib/db/dateien.ts).
    speicherpfad: `datei/${d.id}`,
    drive_link: null,
    checklistenpunkt: d.checklistenpunkt ?? null,
  };
}

export function zeileZuDokument(z: Tables<"dokumente">): Dokument {
  return {
    id: z.id,
    name: z.name,
    ordner: z.ordner ?? "",
    groesseKb: z.groesse_kb ?? 0,
    hochgeladenAm: z.hochgeladen_am ?? z.erstellt_am,
    checklistenpunkt: z.checklistenpunkt ?? null,
  };
}

/* ---------- Verlaufseintrag ↔ aktivitaeten ---------- */

export interface Objekteintrag extends Verlaufseintrag {
  objektId: string;
}

export function eintragZuZeile(e: Objekteintrag): TablesInsert<"aktivitaeten"> {
  return {
    id: e.id,
    objekt_id: e.objektId,
    zeitpunkt: e.zeitpunkt,
    art: e.art,
    text: e.text,
    stufe: e.stufe ?? null,
    mail: json(e.mail),
    telefonat: json(e.telefonat),
    termin: json(e.termin),
    quelle: e.quelle ?? null,
    extern_id: e.externeId ?? null,
    von_hand: e.vonHand ?? null,
    verfasser: e.verfasser ?? null,
    kontakt_ids: e.kontaktIds ?? [],
  };
}

export function zeileZuEintrag(z: Tables<"aktivitaeten">): Verlaufseintrag {
  const e: Verlaufseintrag = {
    id: z.id,
    zeitpunkt: z.zeitpunkt,
    text: z.text,
    art: z.art as Verlaufseintrag["art"],
  };
  if (z.mail) e.mail = z.mail as unknown as Verlaufseintrag["mail"];
  if (z.telefonat) e.telefonat = z.telefonat as unknown as Verlaufseintrag["telefonat"];
  if (z.termin) e.termin = z.termin as unknown as Verlaufseintrag["termin"];
  if (z.stufe) e.stufe = z.stufe as Verlaufseintrag["stufe"];
  if (z.quelle) e.quelle = z.quelle as Verlaufseintrag["quelle"];
  if (z.extern_id) e.externeId = z.extern_id;
  if (z.von_hand !== null) e.vonHand = z.von_hand;
  if (z.verfasser) e.verfasser = z.verfasser;
  if (z.kontakt_ids?.length) e.kontaktIds = z.kontakt_ids;
  return e;
}

/* ---------- Laden und Schreiben ---------- */

export async function objekteLaden(): Promise<Objekt[]> {
  const db = supabase();
  const [o, d, a] = await Promise.all([
    db.from("objekte").select("*").order("erstellt_am", { ascending: false }),
    db.from("dokumente").select("*").is("archiviert_am", null),
    db
      .from("aktivitaeten")
      .select("*")
      .not("objekt_id", "is", null)
      .is("archiviert_am", null)
      .order("zeitpunkt"),
  ]);
  for (const x of [o, d, a]) if (x.error) throw x.error;
  const doks = new Map<string, Dokument[]>();
  for (const z of d.data ?? [])
    doks.set(z.objekt_id, [...(doks.get(z.objekt_id) ?? []), zeileZuDokument(z)]);
  const verl = new Map<string, Verlaufseintrag[]>();
  for (const z of a.data ?? [])
    if (z.objekt_id) verl.set(z.objekt_id, [...(verl.get(z.objekt_id) ?? []), zeileZuEintrag(z)]);
  return (o.data ?? []).map((z) => zeileZuObjekt(z, doks.get(z.id) ?? [], verl.get(z.id) ?? []));
}

/** Ein Objekt ohne Dokumente, Verlauf und Unterlisten — das, was in `objekte` steht. */
export function kern(o: Objekt): TablesInsert<"objekte"> {
  return objektZuZeile(o);
}

async function upsertUndArchivieren(
  tabelle: "objekte" | "dokumente" | "aktivitaeten",
  zeilen: object[],
  entfernt: string[],
) {
  const db = supabase();
  for (const gruppe of nachFeldern(zeilen)) {
    const { error } = await db.from(tabelle).upsert(gruppe as never);
    if (error) throw error;
  }
  if (entfernt.length) {
    const { error } = await db
      .from(tabelle)
      .update({ archiviert_am: new Date().toISOString() } as never)
      .in("id", entfernt);
    if (error) throw error;
  }
}

/** Objekte werden nie entfernt, nur archiviert (`archiviertAm` am Objekt). */
export const objekteSchreiben = (u: { geaendert: Objekt[]; entfernt: string[] }) =>
  upsertUndArchivieren("objekte", u.geaendert.map(objektZuZeile), u.entfernt);

export const dokumenteSchreiben = (u: { geaendert: Objektdokument[]; entfernt: string[] }) =>
  upsertUndArchivieren("dokumente", u.geaendert.map(dokumentZuZeile), u.entfernt);

export const eintraegeSchreiben = (u: { geaendert: Objekteintrag[]; entfernt: string[] }) =>
  upsertUndArchivieren("aktivitaeten", u.geaendert.map(eintragZuZeile), u.entfernt);
