/**
 * Anlage- und Bearbeitungsmaske für ein Objekt.
 *
 * Zwei Gestaltungsentscheidungen tragen diese Maske:
 *
 *  1. Die Kennzahlen rechnen MIT. Kaufpreis, Miete und Bundesland sind in
 *     einem Ankaufsgespräch die drei Zahlen, die sich ständig ändern — der
 *     Faktor und die Nebenkosten müssen sofort danebenstehen, nicht erst
 *     nach dem Speichern.
 *
 *  2. Die Grunderwerbsteuer folgt der Stadt. Ulm liegt in Baden-Württemberg
 *     (5,0 %), Neu-Ulm in Bayern (3,5 %). Bei 1,5 Mio sind das 22.500 €
 *     Unterschied — niemand soll das von Hand nachschlagen müssen.
 */
import { AlertCircle } from "lucide-react";
import { useMemo, useState } from "react";

import {
  BUNDESLAND_NAMEN,
  GRUNDERWERBSTEUER,
  KUERZEL_MUSTER,
  OBJEKTARTEN,
  STANDARD_GESELLSCHAFT,
  STUFEN,
  STUFEN_REIHENFOLGE,
  ZUSTAENDE,
  andereKuerzel,
  f,
  kuerzelSaeubern,
  kuerzelVorschlag,
  umrissAusMitte,
  type Ankaufsstufe,
  type Gesellschaft,
  type Objekt,
  type Objektart,
  type Zustand,
} from "../lib/objekte";
import { stadtteilAnPunkt, stadtteileDerStadt } from "../lib/stadtteile";
import { useObjekte, type ObjektEntwurf } from "../lib/objekteStore";
import { cn } from "../lib/utils";
import { GesellschaftFeld } from "./GesellschaftFeld";
import { AnlegeEinstieg } from "./AnlegeEinstieg";
import { Bilderfeld } from "./Bilder";
import { Dokumentenfeld, type NeuesDokument } from "./Dokumente";
import { PunktWaehler } from "./PunktWaehler";
import { AdressFeld } from "./AdressFeld";
import {
  Auswahlfeld,
  Bereich,
  Huelle,
  Klappbereich,
  Schalter,
  Segmente,
  Textfeld,
  Zahlfeld,
} from "./Felder";

type Stadt = "Ulm" | "Neu-Ulm";

/** Das Bundesland ist durch die Stadt bestimmt, nicht frei wählbar. */
const BUNDESLAND: Record<Stadt, string> = { Ulm: "BW", "Neu-Ulm": "BY" };

interface FormularZustand {
  bezeichnung: string;
  strasse: string;
  plz: string;
  stadt: Stadt;
  stadtteil: string;
  laenge: string;
  breite: string;
  objektart: Objektart;
  zustand: Zustand;
  stufe: Ankaufsstufe;
  kaufpreis: string;
  ankaufslimit: string;
  wohnflaeche: string;
  gewerbeflaeche: string;
  grundstuecksflaeche: string;
  anzahlEinheiten: string;
  paket: boolean;
  baujahr: string;
  letzteSanierung: string;
  jahresNettokaltmiete: string;
  potenzialMiete: string;
  nichtUmlagefaehig: string;
  instandhaltungsruecklage: string;
  maklerprovision: string;
  energieklasse: string;
  energiekennwert: string;
  denkmalschutz: boolean;
  erbbaurecht: boolean;
  quelle: string;
  /** Nur bei Wohnungen: klassischer ETW-Verkauf oder WG-Vermietung. */
  vertriebsweg: "etw" | "wg";
  wgZimmer: string;
  notiz: string;
  /** 48-Stunden-Uhr starten? Nur bei frischen Objekten sinnvoll. */
  fristStarten: boolean;
  zimmer: string;
  etage: string;
  hausgeld: string;
  stellplatz: string;
  kuerzel: string;
  gesellschaft: Gesellschaft;
  driveOrdnerUrl: string;
  besitzuebergangAm: string;
}

function z(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function s(v: string): string | null {
  return v.trim() === "" ? null : v.trim();
}

/** Wie viele dieser Felder sind ausgefüllt — Zählwert am zugeklappten Bereich. */
function zaehle(...werte: string[]): number {
  return werte.filter((w) => w.trim() !== "").length;
}

function leerZustand(stufe: Ankaufsstufe = "neu"): FormularZustand {
  return {
    bezeichnung: "",
    strasse: "",
    plz: "",
    stadt: "Ulm",
    stadtteil: "",
    laenge: "",
    breite: "",
    objektart: "mfh",
    zustand: "vermietet",
    stufe,
    kaufpreis: "",
    ankaufslimit: "",
    wohnflaeche: "",
    gewerbeflaeche: "",
    grundstuecksflaeche: "",
    anzahlEinheiten: "",
    paket: false,
    baujahr: "",
    letzteSanierung: "",
    jahresNettokaltmiete: "",
    potenzialMiete: "",
    nichtUmlagefaehig: "",
    instandhaltungsruecklage: "",
    maklerprovision: "",
    energieklasse: "",
    energiekennwert: "",
    denkmalschutz: false,
    erbbaurecht: false,
    quelle: "",
    vertriebsweg: "etw",
    wgZimmer: "",
    notiz: "",
    fristStarten: true,
    zimmer: "",
    etage: "",
    hausgeld: "",
    stellplatz: "",
    kuerzel: "",
    gesellschaft: STANDARD_GESELLSCHAFT,
    driveOrdnerUrl: "",
    besitzuebergangAm: "",
  };
}

function ausObjekt(o: Objekt): FormularZustand {
  const t = (v: number | null) => (v === null ? "" : String(v));
  return {
    bezeichnung: o.bezeichnung ?? "",
    strasse: o.strasse,
    plz: o.plz,
    stadt: o.stadt as Stadt,
    stadtteil: o.stadtteil,
    laenge: o.laenge.toFixed(5),
    breite: o.breite.toFixed(5),
    objektart: o.objektart,
    zustand: o.zustand,
    stufe: o.stufe,
    kaufpreis: t(o.kaufpreis),
    ankaufslimit: t(o.ankaufslimit),
    wohnflaeche: t(o.wohnflaeche),
    gewerbeflaeche: t(o.gewerbeflaeche),
    grundstuecksflaeche: t(o.grundstuecksflaeche),
    anzahlEinheiten: t(o.anzahlEinheiten),
    paket: Boolean(o.paket),
    baujahr: t(o.baujahr),
    letzteSanierung: t(o.letzteSanierung),
    jahresNettokaltmiete: t(o.jahresNettokaltmiete),
    potenzialMiete: t(o.potenzialMiete),
    nichtUmlagefaehig: t(o.nichtUmlagefaehig),
    instandhaltungsruecklage: t(o.instandhaltungsruecklage),
    maklerprovision: t(o.maklerprovision),
    energieklasse: o.energieklasse ?? "",
    energiekennwert: t(o.energiekennwert),
    denkmalschutz: o.denkmalschutz,
    erbbaurecht: o.erbbaurecht,
    quelle: o.quelle ?? "",
    vertriebsweg: o.vertriebsweg ?? "etw",
    wgZimmer: t(o.wgZimmer ?? null),
    notiz: o.notiz ?? "",
    fristStarten: o.fristBis !== null,
    zimmer: t(o.zimmer ?? null),
    etage: o.etage ?? "",
    hausgeld: t(o.hausgeld ?? null),
    stellplatz: o.stellplatz ?? "",
    kuerzel: o.kuerzel ?? "",
    gesellschaft: o.gesellschaft ?? STANDARD_GESELLSCHAFT,
    driveOrdnerUrl: o.driveOrdnerUrl ?? "",
    besitzuebergangAm: o.besitzuebergangAm ?? "",
  };
}

const ENERGIEKLASSEN = ["A+", "A", "B", "C", "D", "E", "F", "G", "H"];

const QUELLEN = [
  "Direktakquise Anschreiben",
  "Direktakquise Telefon",
  "Makler",
  "Portal ImmoScout",
  "Portal Immowelt",
  "Off-Market über Netzwerk",
  "Empfehlung",
  "Bieterverfahren",
  "Städtische Ausschreibung",
  "Insolvenzverwertung",
];

export function ObjektFormular({
  bestehend,
  startStufe,
  onSpeichern,
  onAbbrechen,
}: {
  /** Gesetzt heißt: bearbeiten statt anlegen. */
  bestehend?: Objekt;
  /** Beim Anlegen: mit welcher Stufe das Formular aufgeht (Projekte: „Gekauft“). */
  startStufe?: Ankaufsstufe;
  onSpeichern: (entwurf: ObjektEntwurf, dokumente: NeuesDokument[]) => void;
  onAbbrechen: () => void;
}) {
  const [v, setV] = useState<FormularZustand>(() =>
    bestehend ? ausObjekt(bestehend) : leerZustand(startStufe),
  );
  const [bilder, setBilder] = useState<string[]>(bestehend?.bilder ?? []);
  const [dokumente, setDokumente] = useState<NeuesDokument[]>([]);
  const [geprueft, setGeprueft] = useState(false);
  // Beim Anlegen zuerst die Weggabelung: Wohnung, MFH oder KI-Exposé.
  // Beim Bearbeiten ist die Entscheidung längst gefallen.
  const [einstieg, setEinstieg] = useState(!bestehend);

  /** Ein Setter für alles — bei 30 Feldern ist alles andere Lärm. */
  function setze<K extends keyof FormularZustand>(feld: K, wert: FormularZustand[K]) {
    setV((alt) => ({ ...alt, [feld]: wert }));
  }

  const { objekte } = useObjekte();
  const vergeben = useMemo(
    () => andereKuerzel(objekte, bestehend?.id ?? null),
    [objekte, bestehend?.id],
  );
  const vorschlag = kuerzelVorschlag(v.strasse, vergeben);

  const stadtteile = useMemo(() => stadtteileDerStadt(v.stadt), [v.stadt]);
  const bundesland = BUNDESLAND[v.stadt];

  const fehler = useMemo(() => {
    const m: Partial<Record<keyof FormularZustand, string>> = {};
    if (!v.strasse.trim()) m.strasse = "Straße und Hausnummer fehlen.";
    if (!/^\d{5}$/.test(v.plz.trim())) m.plz = "Fünfstellige Postleitzahl.";
    if (!v.stadtteil) m.stadtteil = "Stadtteil wählen.";
    const ln = z(v.laenge);
    const br = z(v.breite);
    if (ln === null || br === null) {
      m.laenge = "Punkt auf der Karte setzen.";
    } else if (ln < 9.7 || ln > 10.3 || br < 48.2 || br > 48.55) {
      m.laenge = "Der Punkt liegt außerhalb von Ulm und Neu-Ulm.";
    }
    // Leer ist erlaubt — ab „Gekauft“ springt dann der Vorschlag ein.
    if (v.kuerzel && !KUERZEL_MUSTER.test(v.kuerzel)) {
      m.kuerzel = "2 bis 12 Zeichen, nur Großbuchstaben und Ziffern.";
    } else if (v.kuerzel && vergeben.includes(v.kuerzel)) {
      m.kuerzel = `${v.kuerzel} ist schon vergeben.`;
    }
    return m;
  }, [v.strasse, v.plz, v.stadtteil, v.laenge, v.breite, v.kuerzel, vergeben]);

  const gueltig = Object.keys(fehler).length === 0;

  /**
   * Probeobjekt für die Vorschau. Kein State, nur eine Ableitung — damit
   * Kennzahlen und gespeichertes Objekt garantiert dieselbe Rechnung sehen.
   */
  const entwurf = useMemo<ObjektEntwurf>(() => {
    const ln = z(v.laenge) ?? 9.99;
    const br = z(v.breite) ?? 48.4;
    return {
      laenge: ln,
      breite: br,
      // Umriss bleibt erhalten, wenn er schon mal aus der Karte kam.
      umriss: bestehend?.umriss ?? umrissAusMitte(ln, br),
      bezeichnung: s(v.bezeichnung),
      strasse: v.strasse.trim(),
      plz: v.plz.trim(),
      stadt: v.stadt,
      stadtteil: v.stadtteil,
      bundesland,
      objektart: v.objektart,
      zustand: v.zustand,
      stufe: v.stufe,
      kaufpreis: z(v.kaufpreis),
      ankaufslimit: z(v.ankaufslimit),
      wohnflaeche: z(v.wohnflaeche),
      gewerbeflaeche: z(v.gewerbeflaeche),
      grundstuecksflaeche: z(v.grundstuecksflaeche),
      anzahlEinheiten: z(v.anzahlEinheiten),
      paket: v.paket,
      baujahr: z(v.baujahr),
      letzteSanierung: z(v.letzteSanierung),
      jahresNettokaltmiete: z(v.jahresNettokaltmiete),
      potenzialMiete: z(v.potenzialMiete),
      nichtUmlagefaehig: z(v.nichtUmlagefaehig),
      instandhaltungsruecklage: z(v.instandhaltungsruecklage),
      maklerprovision: z(v.maklerprovision),
      energieklasse: s(v.energieklasse),
      energiekennwert: z(v.energiekennwert),
      denkmalschutz: v.denkmalschutz,
      erbbaurecht: v.erbbaurecht,
      quelle: s(v.quelle),
      vertriebsweg: v.objektart === "etw" ? v.vertriebsweg : null,
      wgZimmer: v.objektart === "etw" && v.vertriebsweg === "wg" ? z(v.wgZimmer) : null,
      notiz: s(v.notiz),
      // Ab „Gekauft“ ist das Kürzel Pflicht — leer gelassen gilt der Vorschlag.
      kuerzel: s(v.kuerzel) ?? (v.stufe === "angekauft" ? vorschlag : null),
      zimmer: z(v.zimmer),
      etage: s(v.etage),
      hausgeld: z(v.hausgeld),
      stellplatz: s(v.stellplatz),
      gesellschaft: v.gesellschaft,
      driveOrdnerUrl: s(v.driveOrdnerUrl),
      besitzuebergangAm: s(v.besitzuebergangAm),
      bilder,
      // Kontakte, Angebotshistorie und Gewerkeliste werden im Detail gepflegt,
      // nicht hier — durchreichen, damit das Bearbeiten sie nicht löscht.
      kontakte: bestehend?.kontakte ?? [],
      angebote: bestehend?.angebote ?? [],
      sanierung: bestehend?.sanierung ?? [],
      fristBis: v.fristStarten ? new Date(Date.now() + 48 * 3_600_000).toISOString() : null,
    };
  }, [v, bilder, bundesland, bestehend, vorschlag]);

  function absenden(e: React.FormEvent) {
    e.preventDefault();
    setGeprueft(true);
    if (!gueltig) {
      // Liegt der einzige Fehler im Kürzel, dorthin springen statt zur Lage.
      const ziel = Object.keys(fehler).every((k) => k === "kuerzel")
        ? "formular-ablage"
        : "formular-lage";
      document.getElementById(ziel)?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    onSpeichern(entwurf, dokumente);
  }

  const zeig = (feld: keyof FormularZustand) => (geprueft ? fehler[feld] : undefined);

  if (einstieg) {
    return (
      <AnlegeEinstieg
        onWahl={(art) => {
          // Eine Wohnung ist genau eine Einheit — das Feld ist damit beantwortet.
          setV((alt) => ({
            ...alt,
            objektart: art,
            anzahlEinheiten: art === "etw" ? "1" : alt.anzahlEinheiten,
          }));
          setEinstieg(false);
        }}
        onAbbrechen={onAbbrechen}
      />
    );
  }

  return (
    <form onSubmit={absenden} className="flex min-h-full flex-col">
      {/* Nach der Weggabelung tritt die Maske weich ein statt hart umzuschalten.
          Die Maske öffnet vollflächig — der Inhalt bleibt als lesbare Spalte
          in der Mitte stehen. */}
      <div className="eintritt mx-auto w-full max-w-3xl flex-1">
        <div id="formular-lage" />

        <Bereich titel="Lage">
          <AdressFeld
            wert={v.strasse}
            setWert={(x) => setze("strasse", x)}
            fehler={zeig("strasse")}
            ausserObjektId={bestehend?.id}
            auswaehlen={(a) =>
              setV((alt) => ({
                ...alt,
                strasse: a.strasse,
                plz: a.plz || alt.plz,
                stadt: a.stadt === "Ulm" || a.stadt === "Neu-Ulm" ? a.stadt : alt.stadt,
                stadtteil: a.stadtteil ?? alt.stadtteil,
                ...(a.laenge !== null && a.breite !== null
                  ? { laenge: a.laenge.toFixed(5), breite: a.breite.toFixed(5) }
                  : {}),
              }))
            }
          />
          <Textfeld
            id="plz"
            label="Postleitzahl"
            wert={v.plz}
            setWert={(x) => setze("plz", x)}
            platzhalter="89077"
            pflicht
            fehler={zeig("plz")}
          />
          <Auswahlfeld
            id="stadt"
            label="Stadt"
            wert={v.stadt}
            setWert={(x) => {
              // Stadtteil gehört zur alten Stadt und wird mit ihr ungültig.
              setV((alt) => ({ ...alt, stadt: x, stadtteil: "" }));
            }}
            optionen={[
              { wert: "Ulm", titel: "Ulm" },
              { wert: "Neu-Ulm", titel: "Neu-Ulm" },
            ]}
            pflicht
            hinweis={`${BUNDESLAND_NAMEN[bundesland]} · ${f.prozent(GRUNDERWERBSTEUER[bundesland])} Grunderwerbsteuer`}
          />
          <Auswahlfeld
            id="stadtteil"
            label="Stadtteil"
            wert={v.stadtteil}
            setWert={(x) => setze("stadtteil", x)}
            optionen={stadtteile.map((t) => ({ wert: t.name, titel: t.name }))}
            leerText="— wählen —"
            pflicht
            fehler={zeig("stadtteil")}
            breit
          />
          {/* Keine Koordinatenfelder: sobald die Adresse vollständig ist, setzt
              das Geocoding den Punkt — nachjustieren geht auf der Minikarte. */}
          <PunktWaehler
            laenge={z(v.laenge)}
            breite={z(v.breite)}
            adresse={
              v.strasse.trim() && /^\d{5}$/.test(v.plz.trim())
                ? { strasse: v.strasse.trim(), plz: v.plz.trim(), stadt: v.stadt }
                : null
            }
            onSetzen={(ln, br) => {
              const treffer = stadtteilAnPunkt(ln, br);
              setV((alt) => ({
                ...alt,
                laenge: ln.toFixed(5),
                breite: br.toFixed(5),
                ...(treffer ? { stadt: treffer.stadt, stadtteil: treffer.name } : {}),
              }));
            }}
            fehler={zeig("laenge")}
          />
        </Bereich>

        <Bereich titel="Objekt">
          <Textfeld
            id="bezeichnung"
            label="Bezeichnung"
            wert={v.bezeichnung}
            setWert={(x) => setze("bezeichnung", x)}
            platzhalter="WHG – 2Z – Eselsberg"
            hinweis="Titel auf der Pipeline-Karte. Leer gelassen steht dort die Straße."
            breit
          />
          {/* Zehn Stufen sprengen jede Segmentleiste — deshalb eine Auswahl. */}
          <Auswahlfeld
            id="stufe"
            label="Ankaufsstufe"
            wert={v.stufe}
            setWert={(x) => setze("stufe", x)}
            optionen={STUFEN_REIHENFOLGE.map((st) => ({ wert: st, titel: STUFEN[st].titel }))}
          />
          <Auswahlfeld
            id="objektart"
            label="Objektart"
            wert={v.objektart}
            setWert={(x) => setze("objektart", x)}
            optionen={Object.entries(OBJEKTARTEN).map(([wert, titel]) => ({
              wert: wert as Objektart,
              titel,
            }))}
            pflicht
          />
          <Auswahlfeld
            id="zustand"
            label="Zustand"
            wert={v.zustand}
            setWert={(x) => setze("zustand", x)}
            optionen={Object.entries(ZUSTAENDE).map(([wert, titel]) => ({
              wert: wert as Zustand,
              titel,
            }))}
            pflicht
          />
          <Zahlfeld
            id="wohnflaeche"
            label="Wohnfläche"
            wert={v.wohnflaeche}
            setWert={(x) => setze("wohnflaeche", x)}
            einheit="m²"
            platzhalter="612"
          />
          <Zahlfeld
            id="anzahlEinheiten"
            label="Anzahl Einheiten"
            wert={v.anzahlEinheiten}
            setWert={(x) => setze("anzahlEinheiten", x)}
            platzhalter="8"
          />
          <Schalter
            label="Paket (mehrere Wohnungen)"
            hinweis="Mehrere Wohnungen in einem Angebot — im Objekt mit Einheiten-Liste."
            an={v.paket}
            setAn={(x) => setze("paket", x)}
          />
          <Zahlfeld
            id="baujahr"
            label="Baujahr"
            wert={v.baujahr}
            setWert={(x) => setze("baujahr", x)}
            platzhalter="1958"
          />
          {/* Nach der Prüfung entscheidet Timo je Wohnung: klassischer
              ETW-Verkauf oder WG-Vermietung. Mietgarantie und WG-Verwaltung
              bekommen später einen eigenen Reiter. */}
          {v.objektart === "etw" && (
            <>
              <Segmente
                label="Vertrieb als"
                wert={v.vertriebsweg}
                setWert={(x) => setze("vertriebsweg", x)}
                optionen={[
                  { wert: "etw", titel: "ETW-Verkauf" },
                  { wert: "wg", titel: "WG-Vermietung" },
                ]}
                breit={v.vertriebsweg !== "wg"}
              />
              {v.vertriebsweg === "wg" && (
                <Zahlfeld
                  id="wgZimmer"
                  label="WG-Zimmer"
                  wert={v.wgZimmer}
                  setWert={(x) => setze("wgZimmer", x)}
                  platzhalter="4"
                />
              )}
            </>
          )}
        </Bereich>

        {/* Drei Zahlen, keine Rechnung. Faktor, Rendite und Gesamtinvestition
            stehen im Objekt unter „Übersicht" und „Verkaufsplanung" — beim
            Anlegen kennt man den Kaufpreis und die Ist-Miete, alles andere
            wäre geraten und würde später als Wahrheit gelesen. */}
        <Bereich titel="Preis und Miete">
          <Zahlfeld
            id="kaufpreis"
            label="Kaufpreis"
            wert={v.kaufpreis}
            setWert={(x) => setze("kaufpreis", x)}
            einheit="€"
            platzhalter="1480000"
          />
          <Zahlfeld
            id="ankaufslimit"
            label="Ankaufslimit"
            wert={v.ankaufslimit}
            setWert={(x) => setze("ankaufslimit", x)}
            einheit="€"
            platzhalter="1425000"
          />
          <Zahlfeld
            id="jahresNettokaltmiete"
            label="Jahresnettokaltmiete"
            wert={v.jahresNettokaltmiete}
            setWert={(x) => setze("jahresNettokaltmiete", x)}
            einheit="€"
            platzhalter="68400"
          />
          <Zahlfeld
            id="maklerprovision"
            label="Maklerprovision"
            wert={v.maklerprovision}
            setWert={(x) => setze("maklerprovision", x)}
            einheit="%"
            schritt="0.01"
            platzhalter="3.57"
          />
        </Bereich>

        {/*
          Hier standen Eigentümer und Kontakt. Sie sind in den Reiter „Kontakt“
          gewandert, wo auch Makler, Verwalter und Notar stehen — zwei Felder
          hätten nie gereicht, und zwei Orte für dieselbe Telefonnummer wären
          einer zu viel. Nach dem Anlegen öffnet sich das Objekt ohnehin, der
          Reiter liegt dann einen Klick entfernt.

          Die Quelle bleibt: sie ist keine Person, sondern die Antwort auf
          „woher wissen wir davon?“ — und die kennt man beim Anlegen.
        */}
        <Bereich titel="Herkunft">
          <Auswahlfeld
            id="quelle"
            label="Quelle"
            wert={v.quelle}
            setWert={(x) => setze("quelle", x)}
            optionen={QUELLEN.map((q) => ({ wert: q, titel: q }))}
            leerText="— keine Angabe —"
            breit
          />
        </Bereich>

        <Bereich titel="Bilder" spalten={1}>
          <Bilderfeld bilder={bilder} setBilder={setBilder} />
        </Bereich>

        <Bereich titel="Notiz und Frist" spalten={1}>
          <Textfeld
            id="notiz"
            label="Interne Notiz"
            wert={v.notiz}
            setWert={(x) => setze("notiz", x)}
            zeilen={4}
            platzhalter="Was ist der Hebel? Was ist das Risiko? Was ist der nächste Schritt?"
          />
          <Schalter
            label="48-Stunden-Prüffrist starten"
            an={v.fristStarten}
            setAn={(x) => setze("fristStarten", x)}
          />
        </Bereich>

        {/*
          Ab hier nur noch Nachträge. Beim Anlegen eines Objekts weiß Timo den
          Energiekennwert selten und die Hausverwaltungsunterlagen hat er noch
          nicht — zugeklappt bleibt die Maske ein kurzes Formular, verliert aber
          kein Feld.
        */}
        <Klappbereich
          titel="Steckbrief und Gebäude"
          gefuellt={zaehle(
            v.zimmer,
            v.etage,
            v.hausgeld,
            v.stellplatz,
            v.gewerbeflaeche,
            v.grundstuecksflaeche,
            v.letzteSanierung,
          )}
        >
          <Zahlfeld
            id="zimmer"
            label="Zimmer"
            wert={v.zimmer}
            setWert={(x) => setze("zimmer", x)}
            schritt="0.5"
            platzhalter="3"
          />
          <Textfeld
            id="etage"
            label="Etage"
            wert={v.etage}
            setWert={(x) => setze("etage", x)}
            platzhalter="2. OG"
          />
          <Zahlfeld
            id="hausgeld"
            label="Hausgeld im Monat"
            wert={v.hausgeld}
            setWert={(x) => setze("hausgeld", x)}
            einheit="€"
            platzhalter="320"
          />
          <Textfeld
            id="stellplatz"
            label="Stellplatz / TG"
            wert={v.stellplatz}
            setWert={(x) => setze("stellplatz", x)}
            platzhalter="TG-Stellplatz, eigenes Grundbuch"
          />
          <Zahlfeld
            id="gewerbeflaeche"
            label="Gewerbefläche"
            wert={v.gewerbeflaeche}
            setWert={(x) => setze("gewerbeflaeche", x)}
            einheit="m²"
            platzhalter="0"
          />
          <Zahlfeld
            id="grundstuecksflaeche"
            label="Grundstück"
            wert={v.grundstuecksflaeche}
            setWert={(x) => setze("grundstuecksflaeche", x)}
            einheit="m²"
            platzhalter="486"
          />
          <Zahlfeld
            id="letzteSanierung"
            label="Letzte Sanierung"
            wert={v.letzteSanierung}
            setWert={(x) => setze("letzteSanierung", x)}
            platzhalter="1994"
          />
          <Auswahlfeld
            id="energieklasse"
            label="Energieklasse"
            wert={v.energieklasse}
            setWert={(x) => setze("energieklasse", x)}
            optionen={ENERGIEKLASSEN.map((k) => ({ wert: k, titel: k }))}
            leerText="— unbekannt —"
          />
          <Zahlfeld
            id="energiekennwert"
            label="Energiekennwert"
            wert={v.energiekennwert}
            setWert={(x) => setze("energiekennwert", x)}
            einheit="kWh"
            platzhalter="182"
          />
          <Schalter
            label="Denkmalschutz"
            an={v.denkmalschutz}
            setAn={(x) => setze("denkmalschutz", x)}
          />
          <Schalter label="Erbbaurecht" an={v.erbbaurecht} setAn={(x) => setze("erbbaurecht", x)} />
        </Klappbereich>

        {/*
          Nur beim Bearbeiten. Potenzialmiete und laufende Kosten stehen in
          keinem Exposé — sie entstehen, wenn das Objekt schon geprüft wird.
          Beim Anlegen wären es vier Felder, die niemand füllen kann.
        */}
        {bestehend && (
          <Klappbereich
            titel="Laufende Kosten und Potenzial"
            gefuellt={zaehle(v.potenzialMiete, v.nichtUmlagefaehig, v.instandhaltungsruecklage)}
          >
            <Zahlfeld
              id="potenzialMiete"
              label="Potenzialmiete"
              wert={v.potenzialMiete}
              setWert={(x) => setze("potenzialMiete", x)}
              einheit="€"
              platzhalter="101000"
            />
            <Zahlfeld
              id="nichtUmlagefaehig"
              label="Nicht umlagefähige Kosten"
              wert={v.nichtUmlagefaehig}
              setWert={(x) => setze("nichtUmlagefaehig", x)}
              einheit="€"
              platzhalter="7200"
            />
            <Zahlfeld
              id="instandhaltungsruecklage"
              label="Instandhaltungsrücklage"
              wert={v.instandhaltungsruecklage}
              setWert={(x) => setze("instandhaltungsruecklage", x)}
              einheit="€"
              platzhalter="0"
            />
          </Klappbereich>
        )}

        {/* Kürzel, Gesellschaft und Drive-Link brauchen erst gekaufte Objekte.
            Steht ein Fehler drin, öffnet der Bereich sich — ein Fehler hinter
            einem zugeklappten Bereich wäre unauffindbar. */}
        <div id="formular-ablage" />
        <Klappbereich
          key={geprueft && fehler.kuerzel ? "fehler" : "ruhe"}
          titel="Gesellschaft und Ablage"
          hinweis="Kürzel, Gesellschaft, Drive-Ordner und Besitzübergang"
          gefuellt={zaehle(v.kuerzel, v.driveOrdnerUrl, v.besitzuebergangAm)}
          offenAnfangs={geprueft && Boolean(fehler.kuerzel)}
        >
          <Textfeld
            id="kuerzel"
            label="Objektkürzel"
            wert={v.kuerzel}
            setWert={(x) => setze("kuerzel", kuerzelSaeubern(x))}
            platzhalter={v.strasse.trim() ? vorschlag : "RAV134"}
            pflicht={v.stufe === "angekauft"}
            fehler={zeig("kuerzel")}
            hinweis={
              v.stufe === "angekauft" && !v.kuerzel
                ? `Leer gelassen wird ${vorschlag} vergeben.`
                : "Schlüssel für Drive-Dateinamen und Qonto-Label. Pflicht ab „Gekauft“."
            }
          />
          <GesellschaftFeld
            id="gesellschaft"
            wert={v.gesellschaft}
            setWert={(x) => setze("gesellschaft", x)}
          />
          <Textfeld
            id="driveOrdnerUrl"
            label="Drive-Ordner"
            wert={v.driveOrdnerUrl}
            setWert={(x) => setze("driveOrdnerUrl", x)}
            platzhalter="https://drive.google.com/drive/folders/…"
            breit
          />
          <Huelle
            id="besitzuebergangAm"
            label="Besitzübergang am"
            hinweis="Übergang von Besitz, Nutzen und Lasten — getrennt von der Beurkundung."
          >
            <input
              id="besitzuebergangAm"
              type="date"
              value={v.besitzuebergangAm}
              onChange={(e) => setze("besitzuebergangAm", e.target.value)}
              className="zahl w-full rounded-xl border border-linie bg-flaeche px-3 py-2.5 text-[0.82rem] text-tinte focus:border-linie-stark focus:outline-none"
            />
          </Huelle>
        </Klappbereich>

        <Klappbereich titel="Unterlagen" gefuellt={dokumente.length} spalten={1}>
          <Dokumentenfeld
            dokumente={dokumente}
            setDokumente={setDokumente}
            mitOrdnerwahl={bestehend?.stufe === "angekauft"}
          />
        </Klappbereich>
      </div>

      <Fussleiste
        gueltig={gueltig}
        geprueft={geprueft}
        anzahlFehler={Object.keys(fehler).length}
        bearbeiten={Boolean(bestehend)}
        projekt={startStufe === "angekauft"}
        onAbbrechen={onAbbrechen}
      />
    </form>
  );
}

/**
 * Nur Aktionen.
 *
 * Hier stand eine mitlaufende Kennzahlenleiste mit Faktor, Rendite und
 * Gesamtinvestition. Sie ist weg: beim Anlegen ist noch nichts geprüft, und
 * eine Rendite neben leeren Feldern lädt dazu ein, die erste Zahl zu glauben.
 * Gerechnet wird im Objekt — unter „Übersicht" mit dem Ist-Stand, unter
 * „Verkaufsplanung" mit den Wunschwerten.
 */
function Fussleiste({
  gueltig,
  geprueft,
  anzahlFehler,
  bearbeiten,
  projekt,
  onAbbrechen,
}: {
  gueltig: boolean;
  geprueft: boolean;
  anzahlFehler: number;
  bearbeiten: boolean;
  projekt?: boolean;
  onAbbrechen: () => void;
}) {
  return (
    <div className="sticky bottom-0 border-t border-linie bg-flaeche/97 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-end gap-3 px-6 py-4 md:px-10">
        {geprueft && !gueltig && (
          <span className="mr-auto flex items-center gap-2 text-[0.72rem] text-tinte">
            <AlertCircle size={14} strokeWidth={2} />
            {anzahlFehler === 1 ? "Ein Pflichtfeld fehlt" : `${anzahlFehler} Pflichtfelder fehlen`}
          </span>
        )}
        <button
          type="button"
          onClick={onAbbrechen}
          className="druckbar rounded-full px-4 py-3 text-[0.68rem] font-medium tracking-[0.16em] uppercase text-grau hover:text-tinte"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          className="druckbar rounded-full bg-tinte px-6 py-3 text-[0.68rem] font-semibold tracking-[0.16em] uppercase text-grund shadow-karte hover:bg-grau-stark"
        >
          {bearbeiten ? "Änderungen speichern" : projekt ? "Projekt anlegen" : "Objekt anlegen"}
        </button>
      </div>
    </div>
  );
}
