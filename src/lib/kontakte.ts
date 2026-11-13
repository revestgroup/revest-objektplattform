/**
 * Kontaktregister — ersetzt das monday-Board „Kontakte“.
 *
 * Ein Kontakt existiert einmal, egal an wie vielen Objekten er hängt: ein
 * Makler mit zwölf Objekten ist ein Datensatz, und an seiner Karte sieht man
 * alle zwölf. Das Objekt verweist nur (`Kontakt.kontaktId` + Rolle) und hält
 * eine Kopie von Name, Telefon und E-Mail, die das Register aktuell hält.
 */
import type { Kontakt, Kontaktrolle, Objekt, Verlaufseintrag } from "./objekte";

/* ------------------------------------------------------------------ */
/* Kategorien und Status                                                */
/* ------------------------------------------------------------------ */

export type Kategoriegruppe = "ankauf" | "kapital" | "abwicklung" | "sonstiges";

export const KATEGORIEGRUPPEN: Record<
  Kategoriegruppe,
  { titel: string; farbe: string; weich: string; tief: string }
> = {
  ankauf: { titel: "Ankauf / Quellen", farbe: "#C79A3E", weich: "#F7EEDB", tief: "#6E5212" },
  kapital: { titel: "Kapital / Käufer", farbe: "#5E8F7A", weich: "#E2EFE9", tief: "#2D5646" },
  abwicklung: { titel: "Objekt / Abwicklung", farbe: "#6F86A6", weich: "#E4EAF2", tief: "#38506E" },
  sonstiges: { titel: "Sonstiges", farbe: "#9A9A9A", weich: "#EDEDED", tief: "#555555" },
};

export interface Kategorie {
  titel: string;
  gruppe: Kategoriegruppe;
}

/** Aus monday übernommen. In den Einstellungen erweiterbar. */
export const STANDARD_KATEGORIEN: Kategorie[] = [
  { titel: "Makler", gruppe: "ankauf" },
  { titel: "Eigentümer", gruppe: "ankauf" },
  { titel: "Tippgeber", gruppe: "ankauf" },
  { titel: "Projektentwickler", gruppe: "ankauf" },
  { titel: "Insolvenzverwalter", gruppe: "ankauf" },
  { titel: "Genossenschaft / Wohnungsbaugesellschaft", gruppe: "ankauf" },
  { titel: "Immobilieninvestor", gruppe: "kapital" },
  { titel: "Family Office", gruppe: "kapital" },
  { titel: "Kaufinteressent", gruppe: "kapital" },
  { titel: "Bank", gruppe: "kapital" },
  { titel: "Finanzberater", gruppe: "kapital" },
  { titel: "Hausverwaltung", gruppe: "abwicklung" },
  { titel: "Notar", gruppe: "abwicklung" },
  { titel: "Handwerker / Dienstleister", gruppe: "abwicklung" },
  { titel: "Versicherung", gruppe: "abwicklung" },
  { titel: "Versorger", gruppe: "abwicklung" },
  { titel: "Amt / Behörde", gruppe: "abwicklung" },
  { titel: "Berater (Anwalt, Steuer)", gruppe: "abwicklung" },
  { titel: "Sonstiges", gruppe: "sonstiges" },
];

export type Kontaktstatus = "neu" | "todo" | "kontaktiert" | "aktiv" | "inaktiv";

export const KONTAKTSTATUS: Record<Kontaktstatus, { titel: string; weich: string; tief: string }> =
  {
    neu: { titel: "Neu", weich: "#E4EAF2", tief: "#38506E" },
    todo: { titel: "ToDo", weich: "#FBEBD1", tief: "#8A5A08" },
    kontaktiert: { titel: "Kontaktiert", weich: "#F1F3F6", tief: "#424954" },
    aktiv: { titel: "Aktiv", weich: "#DBF2E6", tief: "#0C5E3A" },
    inaktiv: { titel: "Inaktiv", weich: "#EDEDED", tief: "#777777" },
  };

/** Welche Kategorie eine Rolle am Objekt im Register bekommt. */
const KATEGORIE_DER_ROLLE: Record<Kontaktrolle, string> = {
  eigentuemer: "Eigentümer",
  makler: "Makler",
  verwalter: "Hausverwaltung",
  notar: "Notar",
  handwerker: "Handwerker / Dienstleister",
  sonst: "Sonstiges",
  kaeufer: "Kaufinteressent",
};

/* ------------------------------------------------------------------ */
/* Datensatz                                                            */
/* ------------------------------------------------------------------ */

export interface Kontaktnotiz {
  id: string;
  zeitpunkt: string;
  text: string;
  verfasser?: string | null;
}

export interface Kontaktdatensatz {
  id: string;
  /** Person. Bei reinen Firmenkontakten leer. */
  name: string;
  /** Freitext mit Vorschlägen aus bestehenden Firmennamen — keine eigenen Firmen-Datensätze. */
  firma: string | null;
  kategorien: string[];
  telefon: string | null;
  mobil: string | null;
  email: string | null;
  ort: string | null;
  status: Kontaktstatus;
  quelle: string | null;
  notizen: Kontaktnotiz[];
  /** Von Hand gesetzt; sonst gilt die jüngste Notiz. */
  letzterKontakt: string | null;
  angelegtAm: string;
  /** Postanschrift, z. B. aus einer Eigentümerliste. */
  anschrift?: string | null;
  /** Ausdrücklich keine Ansprache — gilt vor jeder Kampagne. */
  kontaktNichtGewuenscht?: boolean;

  /* ----- seit V1; optional, damit ältere Stände gültig bleiben ----- */
  /** Person oder Firma/Institution (Stadtwerke, Versicherung, Erbengemeinschaft …). */
  typ?: Kontakttyp;
  anrede?: Anrede | null;
  /** „Dr.“, „Prof. Dr.“ … */
  titel?: string | null;
  vorname?: string | null;
  nachname?: string | null;
  duSie?: "sie" | "du";
  /** Mailing (Brevo später): ohne Einwilligung kein Export. */
  einwilligungMailing?: boolean;
  einwilligungAm?: string | null;
  einwilligungQuelle?: string | null;
  /** Name beim Übergang nicht sicher aufgeteilt → von Hand prüfen. */
  namePruefen?: boolean;
  /** Archiviert — nicht mehr in der Liste, im Archiv zurückholbar (V3). */
  archiviertAm?: string | null;
  /** Mails, Telefonate, Termine ohne Objekt — nur an diesem Kontakt (V5). */
  aktivitaeten?: Verlaufseintrag[];
}

export type Kontakttyp = "person" | "firma";
export type Anrede = "herr" | "frau" | "ohne";

export const ANREDEN: Record<Anrede, string> = { herr: "Herr", frau: "Frau", ohne: "ohne" };

/** Wie der Kontakt am Objekt heißt: „Firma, Person“ oder was es gibt. */
export function anzeigename(k: Pick<Kontaktdatensatz, "name" | "firma">): string {
  const name = k.name.trim();
  const firma = k.firma?.trim() ?? "";
  if (firma && name) return `${firma}, ${name}`;
  return firma || name;
}

export function letzterKontaktVon(k: Kontaktdatensatz): string | null {
  const notiz =
    [...k.notizen].sort((a, b) => b.zeitpunkt.localeCompare(a.zeitpunkt))[0]?.zeitpunkt ?? null;
  if (!k.letzterKontakt) return notiz;
  if (!notiz) return k.letzterKontakt;
  return k.letzterKontakt > notiz ? k.letzterKontakt : notiz;
}

/** Alle Objekte, an denen der Kontakt hängt, mit seiner Rolle dort. */
export function objekteVon(
  kontaktId: string,
  objekte: Objekt[],
): { objekt: Objekt; rolle: Kontaktrolle }[] {
  return objekte.flatMap((o) =>
    o.kontakte.filter((k) => k.kontaktId === kontaktId).map((k) => ({ objekt: o, rolle: k.rolle })),
  );
}

/* ------------------------------------------------------------------ */
/* Übernahme und Dubletten                                              */
/* ------------------------------------------------------------------ */

const ziffern = (t: string | null | undefined) => (t ?? "").replace(/\D/g, "");
const klein = (t: string | null | undefined) => (t ?? "").trim().toLowerCase();

/** Gleicher Mensch? E-Mail, dann Telefon, dann Name. */
export function istDerselbe(
  a: Kontaktdatensatz,
  b: { name: string; telefon: string | null; email: string | null },
): boolean {
  if (b.email && klein(a.email) === klein(b.email)) return true;
  const tel = ziffern(b.telefon);
  if (tel.length >= 6 && (ziffern(a.telefon) === tel || ziffern(a.mobil) === tel)) return true;
  return klein(anzeigename(a)) === klein(b.name) && klein(b.name) !== "";
}

/**
 * „Brandt & Partner, Herr Ostermann“ → Firma „Brandt & Partner“, Name „Herr
 * Ostermann“. Nur wenn hinter dem Komma eine Anrede steht — „Notariat Dr.
 * Winterberg, Ulm“ bleibt ein Name.
 */
export function nameZerlegen(roh: string): { name: string; firma: string | null } {
  const treffer = roh.match(/^(.+?),\s*((?:Herr|Frau|Hr\.|Fr\.)\s.+)$/);
  return treffer
    ? { firma: treffer[1].trim(), name: treffer[2].trim() }
    : { firma: null, name: roh.trim() };
}

let zaehler = 0;
export function neueKontaktId(): string {
  zaehler += 1;
  return `k-${Date.now().toString(36)}-${zaehler}`;
}

export function neuerDatensatz(teil: Partial<Kontaktdatensatz> = {}): Kontaktdatensatz {
  return {
    id: neueKontaktId(),
    name: "",
    firma: null,
    kategorien: [],
    telefon: null,
    mobil: null,
    email: null,
    ort: null,
    status: "neu",
    quelle: null,
    notizen: [],
    letzterKontakt: null,
    angelegtAm: new Date().toISOString(),
    ...teil,
  };
}

/**
 * Bringt Objekt-Kontakte ins Register: jeder Kontakt ohne `kontaktId` wird
 * einem bestehenden Datensatz zugeordnet (Dublette) oder legt einen an.
 * Danach ziehen alle Kopien am Objekt die Stammdaten aus dem Register.
 */
export function registerAbgleichen(
  objekte: Objekt[],
  register: Kontaktdatensatz[],
): { objekte: Objekt[]; register: Kontaktdatensatz[] } {
  const reg = register.map((r) => ({ ...r, kategorien: [...r.kategorien] }));

  const verknuepft = objekte.map((o) => ({
    ...o,
    kontakte: (o.kontakte ?? []).map((k) => {
      if (k.kontaktId && reg.some((r) => r.id === k.kontaktId)) return k;
      if (!k.name.trim()) return k;
      let ziel = reg.find((r) => istDerselbe(r, k));
      const kategorie = KATEGORIE_DER_ROLLE[k.rolle];
      if (!ziel) {
        ziel = neuerDatensatz({
          ...nameZerlegen(k.name),
          telefon: k.telefon,
          email: k.email,
          kategorien: [kategorie],
          status: "kontaktiert",
          quelle: "Übernahme aus Objekt",
        });
        reg.push(ziel);
      } else {
        if (!ziel.kategorien.includes(kategorie)) ziel.kategorien.push(kategorie);
        ziel.telefon ??= k.telefon;
        ziel.email ??= k.email;
      }
      return { ...k, kontaktId: ziel.id };
    }),
  }));

  return { objekte: verknuepft.map((o) => kopienAktualisieren(o, reg)), register: reg };
}

/** Name, Telefon und E-Mail an den Objekt-Kontakten aus dem Register nachziehen. */
export function kopienAktualisieren(o: Objekt, register: Kontaktdatensatz[]): Objekt {
  let geaendert = false;
  const kontakte = o.kontakte.map((k): Kontakt => {
    const r = k.kontaktId ? register.find((x) => x.id === k.kontaktId) : undefined;
    if (!r) return k;
    const name = anzeigename(r);
    const telefon = r.telefon ?? r.mobil;
    if (k.name === name && k.telefon === telefon && k.email === r.email) return k;
    geaendert = true;
    return { ...k, name, telefon, email: r.email };
  });
  return geaendert ? { ...o, kontakte } : o;
}

/** Suche im Register: Name, Firma, Telefon, E-Mail, Ort. */
export function sucheKontakte(register: Kontaktdatensatz[], begriff: string): Kontaktdatensatz[] {
  const b = klein(begriff);
  if (b.length < 2) return [];
  const tel = ziffern(begriff);
  return register.filter(
    (r) =>
      [r.name, r.firma, r.email, r.ort].some((f) => klein(f).includes(b)) ||
      (tel.length >= 3 && (ziffern(r.telefon).includes(tel) || ziffern(r.mobil).includes(tel))),
  );
}

/* ------------------------------------------------------------------ */
/* Namen: aufteilen, zusammensetzen, Briefanrede                        */
/* ------------------------------------------------------------------ */

/** Wörter, an denen man eine Firma oder Institution erkennt. */
const FIRMENWORT =
  /\b(gmbh|mbh|ag|kg|ohg|gbr|ug|e\.\s?v\.|e\.\s?k\.|se|stadtwerke|versicherung\w*|erbengemeinschaft|bank|sparkasse|volksbank|notariat|kanzlei|hausverwaltung|verwaltung|immobilien|makler\w*|partner|genossenschaft|wohnungsbau\w*|stadt|gemeinde|landratsamt|finanzamt|amt|grundbuchamt|bauamt|handwerk\w*|bau|elektro|sanitär|heizung|gmbh & co)\b/i;
const ANREDE_WORT: Record<string, Anrede> = {
  herr: "herr",
  "hr.": "herr",
  hr: "herr",
  frau: "frau",
  "fr.": "frau",
  fr: "frau",
};
const TITEL_WORT = /^(dr\.|prof\.|dipl\.-[a-z]+\.?|dr\.-ing\.|mag\.|ing\.)$/i;
const NAMENSZUSATZ = /^(von|van|de|der|zu|vom|ten|ter)$/i;

export interface Namensvorschlag {
  typ: Kontakttyp;
  anrede: Anrede | null;
  titel: string | null;
  vorname: string | null;
  nachname: string | null;
  /** Alles erkannt — sonst „prüfen“. */
  sicher: boolean;
}

/**
 * „Herr Dr. Brenner“ → Anrede Herr, Titel Dr., Nachname Brenner (sicher).
 * „Stadtwerke Ulm“ → Firma (sicher). „Max Albrecht“ → Vorname/Nachname, aber
 * ohne Anrede → prüfen. Lieber „prüfen“ als falsch.
 */
export function namenVorschlag(name: string, firma?: string | null): Namensvorschlag {
  const roh = name.trim();
  const leer: Namensvorschlag = {
    typ: "person",
    anrede: null,
    titel: null,
    vorname: null,
    nachname: null,
    sicher: false,
  };
  if (!roh) return firma?.trim() ? { ...leer, typ: "firma", sicher: true } : leer;
  if (FIRMENWORT.test(roh)) return { ...leer, typ: "firma", sicher: true };

  // „Brenner, Max“
  const komma = roh.match(/^([^,]+),\s*([^,]+)$/);
  let woerter: string[];
  if (komma && !/^(herr|frau|hr\.?|fr\.?)\b/i.test(komma[2])) {
    woerter = [...komma[2].trim().split(/\s+/), ...komma[1].trim().split(/\s+/)];
  } else {
    woerter = roh.split(/\s+/);
  }

  let anrede: Anrede | null = null;
  const titel: string[] = [];
  while (woerter.length) {
    const w = woerter[0];
    const a = ANREDE_WORT[w.toLowerCase()];
    if (a && !anrede) {
      anrede = a;
      woerter.shift();
    } else if (TITEL_WORT.test(w)) {
      titel.push(w.replace(/^dr\.$/i, "Dr.").replace(/^prof\.$/i, "Prof."));
      woerter.shift();
    } else break;
  }
  if (woerter.some((w) => /[^\p{L}.'-]/u.test(w))) return { ...leer, anrede, sicher: false };

  const t = titel.length ? titel.join(" ") : null;
  if (woerter.length === 0) return { ...leer, anrede, titel: t };
  if (woerter.length === 1) {
    // Ein Wort: mit Anrede der Nachname, ohne Anrede unklar (Vor- oder Nachname?).
    return anrede
      ? { typ: "person", anrede, titel: t, vorname: null, nachname: woerter[0], sicher: true }
      : { ...leer, titel: t, nachname: woerter[0] };
  }
  // Namenszusatz („von Weizsäcker“) gehört zum Nachnamen.
  let i = woerter.length - 1;
  while (i > 1 && NAMENSZUSATZ.test(woerter[i - 1])) i -= 1;
  if (i > 0 && NAMENSZUSATZ.test(woerter[i - 1])) i -= 1;
  const vorname = woerter.slice(0, i).join(" ") || null;
  const nachname = woerter.slice(i).join(" ");
  const eindeutig = woerter.length === 2 || woerter.length - i > 1;
  return {
    typ: "person",
    anrede,
    titel: t,
    vorname,
    nachname,
    sicher: eindeutig && anrede !== null,
  };
}

/** Anzeigename aus den Teilen: „Dr. Max Albrecht“ bzw. „Herr Dr. Albrecht“. */
export function nameAusTeilen(k: {
  anrede?: Anrede | null;
  titel?: string | null;
  vorname?: string | null;
  nachname?: string | null;
}): string {
  const nach = k.nachname?.trim() ?? "";
  const vor = k.vorname?.trim() ?? "";
  if (!nach && !vor) return "";
  const teile =
    vor || !k.anrede || k.anrede === "ohne"
      ? [k.titel, vor, nach]
      : [ANREDEN[k.anrede], k.titel, nach];
  return teile.filter((x) => x && x.trim()).join(" ");
}

/**
 * Anrede für Brief und Mail, ohne Komma:
 * „Sehr geehrter Herr Dr. Albrecht“ · „Sehr geehrte Frau Brenner“ · „Hallo Max“ ·
 * Firma oder unbekannt: „Sehr geehrte Damen und Herren“.
 */
export function briefanrede(
  k: Pick<Kontaktdatensatz, "typ" | "anrede" | "titel" | "vorname" | "nachname" | "duSie">,
): string {
  const nach = k.nachname?.trim();
  const vor = k.vorname?.trim();
  if (k.typ !== "firma" && k.duSie === "du" && (vor || nach)) return `Hallo ${vor || nach}`;
  if (k.typ === "firma" || !nach) return "Sehr geehrte Damen und Herren";
  const titel = k.titel?.trim() ? `${k.titel.trim()} ` : "";
  if (k.anrede === "herr") return `Sehr geehrter Herr ${titel}${nach}`;
  if (k.anrede === "frau") return `Sehr geehrte Frau ${titel}${nach}`;
  if (k.anrede === "ohne" && vor) return `Guten Tag ${titel}${vor} ${nach}`;
  return "Sehr geehrte Damen und Herren";
}

/**
 * Beim Laden älterer Stände: Namensfelder ergänzen, nur was sicher erkannt
 * wird; der Rest bekommt „prüfen“. Bereits gesetzte Felder bleiben unberührt.
 */
export function namensfelderErgaenzen(k: Kontaktdatensatz): Kontaktdatensatz {
  if (k.typ) return k;
  const v = namenVorschlag(k.name, k.firma);
  if (v.typ === "firma") return { ...k, typ: "firma", anrede: null, namePruefen: false };
  if (!v.sicher) return { ...k, typ: "person", namePruefen: Boolean(k.name.trim()) };
  return {
    ...k,
    typ: "person",
    anrede: v.anrede,
    titel: v.titel,
    vorname: v.vorname,
    nachname: v.nachname,
    namePruefen: false,
  };
}
