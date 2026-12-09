/**
 * Objektprüfung im Ankauf: welche Unterlagen da sind und welche Punkte
 * geklärt sind. Daraus eine Ampel und eine Warnung, wenn ein Objekt ins
 * Angebot oder in den Kauf geht, bevor das Wesentliche geprüft ist.
 *
 * Die Warnung sperrt nicht — Timo entscheidet. Sie sorgt nur dafür, dass
 * niemand aus Versehen ein Angebot abgibt, ohne die Teilungserklärung gesehen
 * zu haben.
 */
import type { Ankaufsstufe, Dokument, Objekt } from "./objekte";

/**
 * `teilweise` wird nie gespeichert: es ergibt sich, solange weniger Dateien
 * verknüpft sind als die Soll-Anzahl des Punkts (N6).
 */
export type Unterlagenstatus = "fehlt" | "angefordert" | "teilweise" | "liegt_vor" | "entfaellt";
export type Punktstatus = "offen" | "ok" | "kritisch";

export const UNTERLAGENSTATUS: Record<Unterlagenstatus, string> = {
  fehlt: "fehlt",
  angefordert: "angefordert",
  teilweise: "teilweise",
  liegt_vor: "liegt vor",
  entfaellt: "entfällt",
};

export const PUNKTSTATUS: Record<Punktstatus, string> = {
  offen: "offen",
  ok: "ok",
  kritisch: "kritisch",
};

/** Gespeichert am Objekt. Fehlt ein Eintrag, gilt „fehlt“ bzw. „offen“. */
export interface Pruefung {
  unterlagen?: Record<
    string,
    {
      status: Unterlagenstatus;
      dokumentId?: string | null;
      /** Stand der Unterlage (ISO-Datum), z. B. beim Grundbuchauszug. */
      datum?: string | null;
    }
  >;
  punkte?: Record<string, { status: Punktstatus; notiz?: string | null }>;
}

/**
 * Drei Gruppen (bestätigt von Timo): Basis = immer nötig, auch für die
 * Finanzierung · Objektart = je nach ETW/EFH/MFH bzw. vermietet/Erbbaurecht ·
 * Intern = für den weiteren Verlauf und die eigene Akquise.
 */
export type Unterlagengruppe = "basis" | "objektart" | "intern";
export const UNTERLAGENGRUPPEN: Record<Unterlagengruppe, string> = {
  basis: "Basis",
  objektart: "Objektart",
  intern: "Intern",
};

/** Für welche Objekte eine Unterlage gilt. */
type Gilt = "alle" | "haus" | "weg" | "vermietet" | "erbbau";

export interface Pruefposten {
  id: string;
  titel: string;
  /** Pflicht heißt: fehlt sie, warnt der Wechsel ins Angebot bzw. in den Kauf. */
  pflicht: boolean;
}

export interface Unterlage extends Pruefposten {
  nr: number;
  gruppe: Unterlagengruppe;
  gilt: Gilt;
}

const u = (
  nr: number,
  gruppe: Unterlagengruppe,
  id: string,
  titel: string,
  gilt: Gilt,
): Unterlage => ({
  nr,
  gruppe,
  id,
  titel,
  gilt,
  pflicht: gruppe === "basis",
});

/** Timos „Checklist Advanced“ (SAMMLUNG 5), ergänzt um Punkte der Trello-Projektkarte. */
export const UNTERLAGEN: Unterlage[] = [
  u(1, "basis", "expose", "Exposé", "alle"),
  u(2, "basis", "wohnflaechenberechnung", "Wohnflächenberechnung", "alle"),
  u(3, "basis", "lageplan", "Katasterauszug / Lageplan", "haus"),
  u(4, "basis", "grundbuch", "Aktueller Grundbuchauszug (max. 3 Monate, inkl. Garage)", "alle"),
  u(5, "basis", "objektfotos", "Objektfotos innen/außen", "alle"),
  u(6, "basis", "teilungserklaerung", "Teilungserklärung", "weg"),
  u(7, "basis", "teilungsplaene", "Teilungspläne (Ansichten, Grundrisse, Schnitte)", "weg"),
  u(8, "basis", "weg_protokolle", "Protokolle Eigentümerversammlungen, letzte 3 Jahre", "weg"),
  u(9, "basis", "wirtschaftsplan", "Wirtschaftsplan aktuell", "weg"),
  u(10, "basis", "hausgeldabrechnung", "Letzte Hausgeldabrechnung", "weg"),
  u(11, "basis", "energieausweis", "Energieausweis", "alle"),
  u(12, "basis", "kaufvertragsentwurf", "Kaufvertragsentwurf", "alle"),
  u(13, "objektart", "baugenehmigung", "Baugenehmigung", "alle"),
  u(14, "objektart", "mietvertrag", "Mietverträge", "vermietet"),
  u(15, "objektart", "umbauter_raum", "Berechnung umbauter Raum", "haus"),
  u(16, "objektart", "gebaeudeversicherung", "Wohngebäudeversicherung", "haus"),
  u(
    17,
    "objektart",
    "erbbaurechtsvertrag",
    "Erbbaurechtsvertrag und aktuelle Höhe Erbpacht",
    "erbbau",
  ),
  u(18, "objektart", "ruecklagennachweis", "Rücklagennachweis", "weg"),
  u(19, "intern", "bodenrichtwert", "Bodenrichtwert", "alle"),
  u(20, "intern", "baubeschreibung", "Baubeschreibung", "haus"),
  u(21, "intern", "baulasten", "Auszug Baulastenverzeichnis", "alle"),
  u(22, "intern", "altlasten", "Auszug Altlastenregister", "alle"),
  u(23, "intern", "eigentuemerliste", "Eigentümerliste WEG", "weg"),
  u(24, "intern", "exposebilder", "Exposébilder im Original vom Makler", "alle"),
];

/**
 * Soll-Anzahl Dateien je Punkt (N6). Bis sie erreicht ist: „teilweise“.
 * Punkte ohne Eintrag liegen ab der ersten Datei vor.
 */
export const SOLL_ANZAHL: Record<string, number> = {
  weg_protokolle: 3,
  hausgeldabrechnung: 3,
  wirtschaftsplan: 1,
};

/** Darf „entfällt“: alles außer Basis — und das Exposé (N8, bei Direktangeboten gibt es keins). */
export function kannEntfallen(x: Pick<Unterlage, "id" | "gruppe">): boolean {
  return x.gruppe !== "basis" || x.id === "expose";
}

/** Objekt ohne Makler und Portal: Eigentümer, Direktansprache, Tippgeber (N8). */
export function istDirektangebot(o: Objekt): boolean {
  if (o.kontakte.some((k) => k.rolle === "makler")) return false;
  return /eigent(ü|ue)mer|direkt|tippgeber/i.test(o.quelle ?? "");
}

/** Bis 11.11.2026 hießen einige Unterlagen anders — gespeicherte Stände gelten weiter. */
const ALTE_IDS: Record<string, string[]> = {
  teilungsplaene: ["aufteilungsplan", "grundriss", "bauplaene"],
  mietvertrag: ["mietaufstellung"],
};

/** `nurWeg`: ergibt nur bei einer Eigentümergemeinschaft Sinn. */
const PRUEFPUNKTE: (Pruefposten & { nurWeg?: boolean })[] = [
  {
    id: "sonderumlagen",
    titel: "Sonderumlagen beschlossen oder geplant",
    pflicht: true,
    nurWeg: true,
  },
  { id: "erhaltungsruecklage", titel: "Höhe der Erhaltungsrücklage", pflicht: true, nurWeg: true },
  { id: "beschluesse", titel: "Anstehende Beschlüsse / Maßnahmen", pflicht: true },
  { id: "hausgeld", titel: "Hausgeld plausibel", pflicht: true, nurWeg: true },
  { id: "stellplatz", titel: "Stellplatz/TG mit eigenem Grundbuch", pflicht: true },
  { id: "mietverhaeltnis", titel: "Mietverhältnis und Kündigungsfristen", pflicht: true },
  { id: "denkmal_erbbau", titel: "Denkmalschutz / Erbbaurecht", pflicht: true },
  // Die Auszüge selbst sind Unterlagen (Nr. 21, 22) — hier nur die Bewertung.
  { id: "altlasten", titel: "Baulasten / Altlasten: Bewertung", pflicht: true },
];

export function istWeg(o: Objekt): boolean {
  return o.objektart === "etw";
}

/** Haus = eigenes Gebäude mit Grundstück: EFH, MFH, Wohn- & Geschäftshaus. */
export function istHaus(o: Objekt): boolean {
  return o.objektart === "mfh" || o.objektart === "whg_geschaeftshaus" || o.objektart === "efh";
}

function gilt(x: Unterlage, o: Objekt): boolean {
  switch (x.gilt) {
    case "alle":
      return true;
    case "weg":
      return istWeg(o);
    case "haus":
      return istHaus(o);
    case "vermietet":
      return o.zustand === "vermietet";
    case "erbbau":
      return o.erbbaurecht;
  }
}

/** Die Liste stellt sich nach Objektart und Steckbrief selbst zusammen. */
export function unterlagenFuer(o: Objekt): Unterlage[] {
  return UNTERLAGEN.filter((x) => gilt(x, o));
}

export function pruefpunkteFuer(o: Objekt): Pruefposten[] {
  return PRUEFPUNKTE.filter((p) => istWeg(o) || !p.nurWeg);
}

/**
 * Woran man eine Datei als Unterlage erkennt. Der Name wird vorher klein
 * geschrieben und von Umlauten befreit („Teilungserklärung“ → „teilungserklaerung“).
 */
const DATEIMUSTER: Record<string, RegExp> = {
  expose: /expose(?!bild)/,
  wohnflaechenberechnung: /wohnflaeche|wfl/,
  lageplan: /lageplan|kataster|flurkarte/,
  grundbuch: /grundbuch/,
  objektfotos: /objektfoto|fotos?[_ -]|innen|aussen/,
  teilungserklaerung: /teilungserkl/,
  teilungsplaene: /teilungsplan|aufteilungsplan|grundriss|ansicht|schnitt/,
  weg_protokolle: /weg.?protokoll|eigentuemerversammlung|etv/,
  wirtschaftsplan: /wirtschaftsplan/,
  hausgeldabrechnung: /hausgeld/,
  energieausweis: /energieausweis/,
  kaufvertragsentwurf: /kaufvertrag|kv.?entwurf/,
  baugenehmigung: /baugenehmigung/,
  mietvertrag: /mietvertrag|mieterliste|mietaufstellung/,
  umbauter_raum: /umbauter|bri\b|kubatur/,
  gebaeudeversicherung: /versicherung/,
  erbbaurechtsvertrag: /erbbau|erbpacht/,
  ruecklagennachweis: /ruecklage/,
  bodenrichtwert: /bodenrichtwert|brw/,
  baubeschreibung: /baubeschreibung/,
  baulasten: /baulast/,
  altlasten: /altlast/,
  eigentuemerliste: /eigentuemerliste/,
  exposebilder: /exposebild|bilder.?original/,
};

function dateiname(n: string): string {
  return n
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss");
}

/** Gespeicherter Eintrag, auch unter einer früheren ID. */
function eintrag(o: Objekt, id: string) {
  const alle = o.pruefung?.unterlagen;
  if (!alle) return undefined;
  if (alle[id]) return alle[id];
  for (const alt of ALTE_IDS[id] ?? []) if (alle[alt]) return alle[alt];
  return undefined;
}

function automatisch(o: Objekt, id: string, ausser: Set<string> = new Set()): Dokument | null {
  const muster = DATEIMUSTER[id];
  return muster
    ? (o.dokumente.find((d) => !ausser.has(d.id) && muster.test(dateiname(d.name))) ?? null)
    : null;
}

/** Dokument-ID → Unterlage, für alle bewusst verknüpften Dateien (Etikett im Block „Dateien“). */
export function verknuepfungen(o: Objekt): Record<string, string> {
  const aus: Record<string, string> = {};
  for (const u of unterlagenFuer(o)) for (const d of dateienFuer(o, u.id)) aus[d.id] = u.id;
  return aus;
}

function gehoertZu(d: Dokument, id: string): boolean {
  return d.checklistenpunkt === id || (ALTE_IDS[id] ?? []).includes(d.checklistenpunkt ?? "");
}

/**
 * Alle Dateien eines Punkts (N6): Dokumente mit `checklistenpunkt` = Punkt.
 * Ältere Stände hatten genau eine Datei im Prüfeintrag (`dokumentId`) — die
 * zählt weiter mit, solange sie keinem Punkt fest zugeordnet ist. Nur bewusst
 * verknüpft; eine passende Datei ist ein Vorschlag (`vorschlagFuer`).
 * Reihenfolge: jüngste zuerst (Datum im Namen, sonst Hochladen).
 */
export function dateienFuer(o: Objekt, id: string): Dokument[] {
  const fest = o.dokumente.filter((d) => gehoertZu(d, id));
  const gesetzt = eintrag(o, id);
  let alt: Dokument | null = null;
  if (gesetzt?.dokumentId) alt = o.dokumente.find((d) => d.id === gesetzt.dokumentId) ?? null;
  else if (gesetzt && gesetzt.dokumentId === undefined && gesetzt.status === "liegt_vor")
    alt = automatisch(o, id);
  if (alt && !alt.checklistenpunkt && !fest.some((d) => d.id === alt.id)) fest.push(alt);
  const stand = (d: Dokument) => datumAusName(d.name) ?? d.hochgeladenAm.slice(0, 10);
  return fest.sort((a, b) => stand(b).localeCompare(stand(a)));
}

/** Die (jüngste) Datei eines Punkts — für Grundbuch-Stand, Abschluss und Ablage. */
export function zugeordneteDatei(o: Objekt, id: string): Dokument | null {
  return dateienFuer(o, id)[0] ?? null;
}

/** Dateien und Soll-Anzahl eines Punkts: „2 von 3“. */
export function dateiAnzahl(o: Objekt, id: string): { ist: number; soll: number } {
  return { ist: dateienFuer(o, id).length, soll: SOLL_ANZAHL[id] ?? 1 };
}

/**
 * Vorschlag: eine Datei, deren Name passt und die noch an keinem Punkt hängt.
 * Nur solange der Punkt keine Datei hat und nicht „entfällt“.
 */
export function vorschlagFuer(o: Objekt, id: string): Dokument | null {
  const e = eintrag(o, id);
  if (unterlagenstatus(o, id) === "entfaellt") return null;
  if (dateienFuer(o, id).length > 0) return null;
  if (e && e.dokumentId === null && e.status === "fehlt") return null; // bewusst „keine Datei“
  return automatisch(o, id, new Set(Object.keys(verknuepfungen(o))));
}

/**
 * Status eines Punkts: „entfällt“ von Hand gewinnt. Sonst zählen die Dateien —
 * Soll erreicht = liegt vor, weniger = teilweise (es sei denn, jemand hat
 * „liegt vor“ von Hand gesetzt). Ohne Datei der gespeicherte Stand; das
 * Exposé entfällt bei Direktangeboten von selbst (N8), bis jemand es anders setzt.
 */
export function unterlagenstatus(o: Objekt, id: string): Unterlagenstatus {
  const gesetzt = eintrag(o, id)?.status;
  if (gesetzt === "entfaellt") return "entfaellt";
  const { ist, soll } = dateiAnzahl(o, id);
  if (ist >= soll) return "liegt_vor";
  if (ist > 0) return gesetzt === "liegt_vor" ? "liegt_vor" : "teilweise";
  if (gesetzt) return gesetzt;
  if (id === "expose" && istDirektangebot(o)) return "entfaellt";
  return "fehlt";
}

/** „Kopie von “ (Drive/Mail) gehört nicht in den Anzeigenamen. */
export function anzeigeName(name: string): string {
  return name.replace(/^(kopie von |copy of )+/i, "");
}

/** Datum des Grundbuchauszugs beim Verknüpfen bzw. „liegt vor“: aus dem Dateinamen, sonst heute. */
export function grundbuchDatum(
  datei: Pick<Dokument, "name"> | null,
  heute: Date = new Date(),
): string {
  return (datei && datumAusName(datei.name)) || heute.toISOString().slice(0, 10);
}

/* ----- Ablage nach dem Kauf: Zielordner und Dateiname je Unterlage ----- */

const NOTAR = "01_Unterlagen/03_Notar_Grundbuchsachen";
const OBJEKT = "01_Unterlagen/01_Unterlagen zum Objekt";
const BANK = "01_Unterlagen/04_Finanzierung_Bank";
const HV = "01_Unterlagen/02_Bewirtschaftung/00_Hausverwaltung";

/** Wohin eine verknüpfte Datei nach „Gekauft“ wandert und wie sie heißt (ohne Endung). */
export const ABLAGEZIEL: Record<string, { ordner: string; name: string }> = {
  expose: { ordner: OBJEKT, name: "Expose" },
  wohnflaechenberechnung: { ordner: OBJEKT, name: "Wohnflaechenberechnung" },
  lageplan: { ordner: OBJEKT, name: "Lageplan" },
  grundbuch: { ordner: NOTAR, name: "Grundbuchauszug" },
  objektfotos: { ordner: "04_Bilder/01_Ankauf - vor Renovierung", name: "Objektfotos" },
  teilungserklaerung: { ordner: NOTAR, name: "Teilungserklaerung" },
  teilungsplaene: { ordner: NOTAR, name: "Teilungsplaene" },
  weg_protokolle: { ordner: HV, name: "Protokolle_Eigentuemerversammlung" },
  wirtschaftsplan: { ordner: HV, name: "Wirtschaftsplan" },
  hausgeldabrechnung: { ordner: HV, name: "Hausgeldabrechnung" },
  energieausweis: { ordner: OBJEKT, name: "Energieausweis" },
  kaufvertragsentwurf: { ordner: NOTAR, name: "Kaufvertragsentwurf" },
  baugenehmigung: { ordner: OBJEKT, name: "Baugenehmigung" },
  mietvertrag: { ordner: "01_Unterlagen/02_Bewirtschaftung/07_Mieter", name: "Mietvertraege" },
  umbauter_raum: { ordner: OBJEKT, name: "Umbauter_Raum" },
  gebaeudeversicherung: {
    ordner: "01_Unterlagen/02_Bewirtschaftung/04_Versicherung",
    name: "Wohngebaeudeversicherung",
  },
  erbbaurechtsvertrag: { ordner: NOTAR, name: "Erbbaurechtsvertrag" },
  ruecklagennachweis: { ordner: HV, name: "Ruecklagennachweis" },
  bodenrichtwert: { ordner: "02_Kalkulation", name: "Bodenrichtwert" },
  baubeschreibung: { ordner: OBJEKT, name: "Baubeschreibung" },
  baulasten: { ordner: NOTAR, name: "Baulastenverzeichnis" },
  altlasten: { ordner: NOTAR, name: "Altlastenregister" },
  eigentuemerliste: { ordner: HV, name: "Eigentuemerliste" },
  exposebilder: { ordner: "04_Bilder/01_Ankauf - vor Renovierung", name: "Exposebilder" },
};
export const ABLAGE_UNVERKNUEPFT = OBJEKT;
export const ABLAGE_BANK = BANK;

/* ----- Grundbuchauszug: nicht älter als 3 Monate ----- */

/** Datum aus dem Dateinamen: „2026-09-14“, „14.09.2026“ oder „20260914“. */
export function datumAusName(name: string): string | null {
  const iso = name.match(/(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const de = name.match(/(0?[1-9]|[12]\d|3[01])\.(0?[1-9]|1[0-2])\.(20\d{2})/);
  if (de) return `${de[3]}-${de[2].padStart(2, "0")}-${de[1].padStart(2, "0")}`;
  return null;
}

export interface Grundbuchstand {
  /** ISO-Datum des Auszugs: eingegeben, sonst aus dem Dateinamen. */
  datum: string | null;
  ausName: boolean;
  /** Älter als drei Monate → neu anfordern. */
  alt: boolean;
}

export function grundbuchstand(o: Objekt, heute = new Date()): Grundbuchstand {
  const eingegeben = eintrag(o, "grundbuch")?.datum ?? null;
  const datei = zugeordneteDatei(o, "grundbuch");
  const ausName = !eingegeben && datei ? datumAusName(datei.name) : null;
  const datum = eingegeben ?? ausName;
  if (!datum) return { datum: null, ausName: false, alt: false };
  const grenze = new Date(heute);
  grenze.setMonth(grenze.getMonth() - 3);
  return { datum, ausName: Boolean(ausName), alt: new Date(datum) < grenze };
}

/**
 * Denkmalschutz und Erbbaurecht stehen schon als Haken am Objekt. Sind beide
 * aus, ist der Punkt vorbelegt „ok“ — solange niemand ihn selbst setzt.
 */
export function punktstatus(o: Objekt, id: string): Punktstatus {
  const gesetzt = o.pruefung?.punkte?.[id]?.status;
  if (gesetzt) return gesetzt;
  if (id === "denkmal_erbbau" && !o.denkmalschutz && !o.erbbaurecht) return "ok";
  return "offen";
}

/* ----- Finanzierung und Anforderung ----- */

/** Alle Basis-Unterlagen mit Stand — die Liste für die Bank. */
export function finanzierungsunterlagen(o: Objekt) {
  return unterlagenFuer(o)
    .filter((x) => x.gruppe === "basis")
    .map((x) => ({
      unterlage: x,
      status: unterlagenstatus(o, x.id),
      datei: zugeordneteDatei(o, x.id),
    }));
}

/** Was beim Makler anzufordern ist: fehlende Basis- und zutreffende Objektart-Unterlagen. */
export function fehlendeZumAnfordern(o: Objekt): Unterlage[] {
  return unterlagenFuer(o).filter(
    (x) => x.gruppe !== "intern" && ["fehlt", "teilweise"].includes(unterlagenstatus(o, x.id)),
  );
}

export interface Anforderung {
  an: string;
  betreff: string;
  text: string;
  ids: string[];
}

/** Text des Gmail-Entwurfs. Betreff mit Kürzel, damit die Antwort zuordenbar bleibt. */
export function anforderungsMail(
  o: Objekt,
  makler: { name: string; email: string | null } | null,
  absender = "Timo Birk",
): Anforderung {
  const fehlend = fehlendeZumAnfordern(o);
  const adresse = `${o.strasse}, ${o.plz} ${o.stadt}`.trim();
  const kennung = o.kuerzel ? `[${o.kuerzel}] ` : "";
  const nachname = makler?.name.split(",").pop()?.trim() ?? "";
  const anrede = /^(herr|frau)\b/i.test(nachname) ? `Guten Tag ${nachname},` : "Guten Tag,";
  const text = [
    anrede,
    "",
    `vielen Dank für das Angebot ${adresse}. Für unsere Prüfung und die Finanzierung benötigen wir noch folgende Unterlagen:`,
    "",
    ...fehlend.map((x) => `- ${x.titel}`),
    "",
    "Gerne als PDF per Mail oder als Link zum Datenraum.",
    "",
    "Viele Grüße",
    absender,
    "Revest Projekt GmbH",
  ].join("\n");
  return {
    an: makler?.email ?? "",
    betreff: `${kennung}Unterlagen ${o.strasse}`,
    text,
    ids: fehlend.map((x) => x.id),
  };
}

/** Gmail-Entwurf im Browser: öffnet das Verfassen-Fenster, sendet nichts. */
export function gmailEntwurfLink(a: Pick<Anforderung, "an" | "betreff" | "text">): string {
  const q = new URLSearchParams({ view: "cm", fs: "1", to: a.an, su: a.betreff, body: a.text });
  return `https://mail.google.com/mail/?${q.toString()}`;
}

export type Ampel = "gruen" | "gelb" | "rot";

export interface Pruefstand {
  erledigt: number;
  gesamt: number;
  ampel: Ampel;
  /** Basis-Unterlagen, die noch fehlen oder angefordert sind. */
  offenePflicht: string[];
  /** Prüfpunkte auf „kritisch“. */
  kritisch: string[];
}

export function pruefstand(o: Objekt): Pruefstand {
  const unterlagen = unterlagenFuer(o);
  const punkte = pruefpunkteFuer(o);
  let erledigt = 0;
  const offenePflicht: string[] = [];
  const kritisch: string[] = [];

  let entfallen = 0;
  for (const u of unterlagen) {
    const s = unterlagenstatus(o, u.id);
    if (s === "liegt_vor") erledigt += 1;
    else if (s === "entfaellt") entfallen += 1;
    // Gewarnt wird nur bei fehlenden Basis-Unterlagen.
    else if (u.pflicht) offenePflicht.push(u.titel);
  }
  for (const p of punkte) {
    const s = punktstatus(o, p.id);
    if (s === "ok") erledigt += 1;
    else if (s === "kritisch") kritisch.push(p.titel);
  }

  return {
    erledigt,
    gesamt: unterlagen.length - entfallen + punkte.length,
    ampel: kritisch.length > 0 ? "rot" : offenePflicht.length > 0 ? "gelb" : "gruen",
    offenePflicht,
    kritisch,
  };
}

export const AMPEL_FARBE: Record<Ampel, { farbe: string; weich: string; tief: string }> = {
  gruen: { farbe: "#17935C", weich: "#DBF2E6", tief: "#0C5E3A" },
  gelb: { farbe: "#E0992A", weich: "#FAE8CD", tief: "#8A5608" },
  rot: { farbe: "#CF4848", weich: "#FBE2E2", tief: "#9A2727" },
};

/**
 * Bei diesen Wechseln wird gewarnt: das Angebot (früher „Verhandlung“) und
 * der Kauf. Früher ist Prüfen Arbeit, keine Bedingung.
 */
const WARNSTUFEN: Ankaufsstufe[] = ["angebot", "angekauft"];

/** Was vor dem Wechsel noch offen ist — oder null, wenn nichts zu sagen ist. */
export function warnungFuer(o: Objekt, ziel: Ankaufsstufe): Pruefstand | null {
  if (!WARNSTUFEN.includes(ziel) || o.stufe === ziel || o.stufe === "angekauft") return null;
  const s = pruefstand(o);
  return s.offenePflicht.length > 0 || s.kritisch.length > 0 ? s : null;
}
