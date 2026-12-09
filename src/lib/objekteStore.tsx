/**
 * Der Datenbestand im Browser.
 *
 * Phase 1 hat kein Backend. Alles liegt im React-State und wird in den
 * localStorage gespiegelt, damit Timo die App zumachen und später
 * weitermachen kann. Die Mutations-Funktionen haben absichtlich schon die
 * Form, die sie in Phase 2 mit Supabase behalten: rein, raus, fertig.
 *
 * Bilder und Dokumente werden NICHT gespeichert — Blob-URLs überleben einen
 * Reload nicht, und Dateien im localStorage sprengen das Limit. Was Timo in
 * einer Sitzung hochlädt, bleibt in dieser Sitzung sichtbar.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

import type {
  Angebot,
  Aufteilung,
  Kontakt,
  Dokument,
  Eigentuemereintrag,
  Einheit,
  Gesellschaft,
  Objekt,
  Teilungserklaerung,
  Verkaufsplan,
  Verlaufseintrag,
  Absagegrund,
  Ankaufsstufe,
} from "./objekte";
import {
  absagegrundTitel,
  ankaufsstandEinfrieren,
  STUFEN,
  TEILUNGSSTATUS,
  andereKuerzel,
  f,
  kuerzelVorschlag,
  ordnerUmziehen,
  stufeUmstellen,
} from "./objekte";
import { MOCK_OBJEKTE } from "./mockDaten";
import { verkaufAusAltstand } from "./projekt";
import { dateiAblegen } from "./dateispeicher";
import { ablageAnwenden } from "./ablage";
import { MOCK_KONTAKTE } from "./mockKontakte";
import { useAuth } from "./auth";
import { DATENQUELLE } from "./db/client";
import { fehlertext, meldung } from "./db/meldungen";
import {
  NOCH_LOKAL,
  dokumenteSchreiben,
  eintraegeSchreiben,
  objektZuZeile,
  objekteLaden,
  objekteSchreiben,
  type Objektdokument,
  type Objekteintrag,
} from "./db/objekte";
import { useSpiegel } from "./db/spiegel";

/**
 * Modus supabase (S4a): Objekte (Haupttabelle), Dokumente und Verlauf aus der
 * Datenbank, keine Beispieldaten, nichts im localStorage. Kontakte-Register
 * und die Unterlisten am Objekt folgen mit S4b — Änderungen daran melden sich.
 */
const DB = DATENQUELLE === "supabase";
const abdruckNochLokal = (o: Objekt) =>
  JSON.stringify([...NOCH_LOKAL.map((k) => o[k] ?? null), o.infos?.schluesselboxCode ?? null]);
import {
  STANDARD_KATEGORIEN,
  istDerselbe,
  kopienAktualisieren,
  neueKontaktId,
  neuerDatensatz,
  namensfelderErgaenzen,
  registerAbgleichen,
  type Kategorie,
  type Kontaktdatensatz,
} from "./kontakte";
import { mitAbgleich, mitPlatzhaltern, ohnePlatzhalter } from "./nachberechnung";
import {
  mitAbmeldungen,
  mitUmmeldungen,
  ohneOffeneAbmeldungen,
  type Ummeldung,
} from "./ummeldungen";

/**
 * Versionierter Schlüssel. Ändert sich die Form von `Objekt`, wird die Zahl
 * erhöht — ein alter Stand ohne die neuen Felder würde sonst beim Rechnen
 * über halbe Objekte stolpern.
 */
const SPEICHER = "revest.objekte.v6";

/**
 * Gespeicherte Stände an die aktuelle Form anpassen, statt sie über eine neue
 * Version zu verwerfen: Dokumente aus der alten flachen Ablage ziehen in die
 * Drive-Ordner um, alte Stufen werden auf die neuen abgebildet, und gekaufte
 * Objekte ohne Kürzel bekommen den Vorschlag — ab „Gekauft“ ist es Pflicht.
 */
function ausSpeicher(objekte: Objekt[]): Objekt[] {
  const vergeben = objekte.flatMap((o) => (o.kuerzel ? [o.kuerzel] : []));
  return objekte.map((alt) => {
    // Stufen der ersten Fassung (beobachtung, kontakt …) auf Timos Ablauf umstellen.
    const o = { ...alt, stufe: stufeUmstellen(alt.stufe) };
    let kuerzel = o.kuerzel ?? null;
    if (!kuerzel && o.stufe === "angekauft") {
      kuerzel = kuerzelVorschlag(o.strasse, vergeben);
      vergeben.push(kuerzel);
    }
    // Seit V2: Käufer als Kontakt, tatsächlicher Preis in `verkaufspreisIst`.
    return mitUmmeldungen(
      verkaufAusAltstand({
        ...o,
        kuerzel,
        dokumente: (o.dokumente ?? []).map((d) => ({ ...d, ordner: ordnerUmziehen(d.ordner) })),
      }),
    );
  });
}

/** Felder, die einen Reload nicht überleben, werden vor dem Speichern geleert. */
function fuerSpeicher(objekte: Objekt[]) {
  return objekte.map((o) => ({
    ...o,
    bilder: o.bilder.filter((b) => !b.startsWith("blob:")),
  }));
}

/** Ein Objekt ohne die Felder, die erst beim Speichern entstehen. */
export type ObjektEntwurf = Omit<
  Objekt,
  "id" | "dokumente" | "einheiten" | "verlauf" | "angelegtAm"
>;

/**
 * Was beim Deal festgehalten wird.
 *
 * Alles in einem Zug, weil ein Ankauf ein Vorgang ist und kein Umschalter:
 * Preis, Datum, Verwertung und die Frage, ob aufgeteilt wird. Wer das in vier
 * Einzelschritte zerlegt, hat am Ende drei halb gepflegte Objekte.
 */
export interface Dealabschluss {
  /** Beurkundeter Kaufpreis. Kann vom letzten Gebot abweichen. */
  preis: number | null;
  /** Tag der Beurkundung, als ISO-Datum. */
  datum: string;
  /** Nur bei Einzelwohnungen: ETW-Vertrieb oder WG-Vermietung. */
  vertriebsweg: "etw" | "wg" | null;
  wgZimmer: number | null;
  /** Nur bei Häusern: wie viele Einheiten wohin. */
  aufteilung: Aufteilung | null;
  /** Haken gesetzt heißt: die Teilungserklärung läuft an, der Reiter wird nutzbar. */
  teilungStarten: boolean;
  notar: string | null;
  /** Pflicht ab hier — der Dialog füllt den Vorschlag vor. */
  kuerzel: string;
  gesellschaft: Gesellschaft;
  /** Steht beim Deal oft noch nicht fest. */
  besitzuebergangAm: string | null;
}

/**
 * Was beim Verkauf einer Einheit festgehalten wird.
 *
 * Dieselbe Idee wie `Dealabschluss`, eine Ebene tiefer: der Verkauf einer
 * Wohnung ist ein Vorgang, bei dem vier Angaben gleichzeitig entstehen. Wer
 * nur den Status umschaltet, hat am Ende verkaufte Wohnungen ohne Käufer —
 * genau das ist bisher passiert, weil `kaeufer` und `verkaufspreis` im Modell
 * standen, aber von keiner Oberfläche je geschrieben wurden.
 */
export interface Einheitverkauf {
  kaeufer: string;
  kontakt: string | null;
  preis: number | null;
  /** Tag der Beurkundung, als ISO-Datum. */
  datum: string;
}

interface StoreWert {
  objekte: Objekt[];
  /** Vor dem ersten Hydrieren rendert die Liste nichts — sonst blitzt der Mock-Stand auf. */
  bereit: boolean;
  /** Auch archivierte — für das Archiv und Verweise. */
  objekt: (id: string) => Objekt | undefined;
  /** Archivierte Objekte (V3). `objekte` enthält sie nicht. */
  archivierte: Objekt[];
  archivieren: (id: string) => void;
  zurueckholen: (id: string) => void;
  /** Kontakt archivieren bzw. zurückholen (`false`). */
  kontaktArchivieren: (kontaktId: string, archiviert: boolean) => void;
  anlegen: (entwurf: ObjektEntwurf) => Objekt;
  aendern: (id: string, teil: Partial<Objekt>, verlaufstext?: string) => void;
  loeschen: (id: string) => void;
  stufeSetzen: (id: string, stufe: Objekt["stufe"]) => void;
  /** Der Deal. Macht aus einem Ankaufsobjekt ein Projekt. */
  dealAbschliessen: (id: string, abschluss: Dealabschluss) => void;
  /** Kein Deal — mit Grund, weil die Frage in zwei Jahren wiederkommt. */
  /** No Deal: Grund aus der Auswahl ist Pflicht, die Notiz frei. */
  absagen: (id: string, art: Absagegrund, notiz: string) => void;
  /**
   * N15: „Kauf rückgängig“ (nur GF). Das Projekt endet, alle Daten bleiben am
   * Objekt; es geht zurück in eine Ankauf-Stufe oder auf No Deal (mit Grund).
   */
  kaufRueckgaengig: (
    id: string,
    a: {
      grund: string;
      ziel: Ankaufsstufe;
      absagegrundArt?: Absagegrund | null;
      von: string | null;
    },
  ) => void;
  /**
   * No Deal mit Grund „Unqualifiziert“ oder „Watchlist“ (N12): Objekt verlässt
   * die Pipeline. Watchlist mit Wiedervorlage — dann im Cockpit unter „Heute auf dem Tisch“.
   */
  ablegen: (
    id: string,
    ziel: "watchlist" | "unqualifiziert",
    notiz: string,
    wiedervorlageAm?: string | null,
  ) => void;
  /** Teilungserklärung nachträglich anstoßen oder ändern. */
  teilungSetzen: (id: string, teilung: Teilungserklaerung | null) => void;
  notizAnhaengen: (id: string, text: string) => void;
  /** Mail, Telefonat, Termin oder Notiz in „Mail & Aktivitäten“ eintragen. */
  aktivitaetEintragen: (
    id: string,
    eintrag: Omit<Verlaufseintrag, "id" | "zeitpunkt"> & { zeitpunkt?: string },
  ) => void;
  /** Gibt die neuen Dokument-IDs zurück; Inhalte (`datei`) landen im Dateispeicher. */
  dokumenteAnhaengen: (
    id: string,
    dokumente: (Omit<Dokument, "id" | "hochgeladenAm"> & { datei?: Blob })[],
  ) => string[];
  dokumentLoeschen: (id: string, dokumentId: string) => void;
  /** Ankaufsdateien in die Projektstruktur einsortieren: Dokument-ID → Ordner. */
  dokumenteEinsortieren: (id: string, ziele: Record<string, string>) => void;
  einheitenSetzen: (id: string, einheiten: Einheit[]) => void;
  /** Eine Einheit verkaufen. Setzt Status, Käufer, Preis und Datum in einem Zug. */
  einheitVerkaufen: (id: string, einheitId: string, verkauf: Einheitverkauf) => void;
  /**
   * Der Verkauf war keiner. Nimmt dieselben vier Angaben wieder weg, die
   * `einheitVerkaufen` gesetzt hat — sonst bliebe ein Käufer an einer Einheit
   * hängen, die wieder im Angebot steht.
   */
  einheitVerkaufZurueck: (
    id: string,
    einheitId: string,
    status: Einheit["status"],
    grund: string,
  ) => void;
  verkaufsplanSetzen: (id: string, plan: Verkaufsplan) => void;
  ummeldungSetzen: (id: string, ummeldungId: string, teil: Partial<Ummeldung>) => void;
  /** Neue Preisnennung an ein Objekt hängen — etwa ein wiedererkanntes Angebot aus dem Eingang. */
  angebotHinzufuegen: (id: string, angebot: Omit<Angebot, "id">, verlaufstext: string) => void;
  zuruecksetzen: () => void;

  /* ----- Kontaktregister ----- */
  register: Kontaktdatensatz[];
  kategorien: Kategorie[];
  /** Anlegen oder ändern; die Kopien an allen Objekten ziehen nach. */
  kontaktSpeichern: (k: Kontaktdatensatz) => void;
  kontaktNotiz: (kontaktId: string, text: string) => void;
  /** Mail, Telefonat oder Termin nur am Kontakt (ohne Objekt) — V5. */
  kontaktAktivitaetEintragen: (
    kontaktId: string,
    eintrag: Omit<Verlaufseintrag, "id" | "zeitpunkt"> & { zeitpunkt?: string },
  ) => void;
  /** Nur ohne verknüpfte Objekte — sonst bliebe ein Verweis ins Leere. */
  kontaktLoeschen: (kontaktId: string) => void;
  /** Einen Register-Kontakt mit einer Rolle an ein Objekt hängen. */
  kontaktVerknuepfen: (
    objektId: string,
    kontaktId: string,
    rolle: Kontakt["rolle"],
    /** Bei Käufern: die gekaufte Einheit. */
    einheitId?: string | null,
  ) => void;
  /**
   * N18: neuen Kontakt im Register anlegen und sofort mit Rolle ans Objekt
   * hängen — in einem Zug, damit die Verknüpfung den neuen Datensatz kennt.
   */
  kontaktAnlegenUndVerknuepfen: (
    objektId: string,
    datensatz: Kontaktdatensatz,
    rolle: Kontakt["rolle"],
    einheitId?: string | null,
  ) => void;
  /** N18: Rolle an der Verknüpfung ändern (der Kontakt selbst bleibt). */
  kontaktRolleSetzen: (objektId: string, verknuepfungId: string, rolle: Kontakt["rolle"]) => void;
  /** N18: Verknüpfung lösen — der Kontakt bleibt im Register. */
  kontaktLoesen: (objektId: string, verknuepfungId: string) => void;
  kategorienSetzen: (k: Kategorie[]) => void;
  /**
   * Eigentümerliste WEG speichern und jeden Eigentümer ins Register übernehmen
   * (Kategorie „Eigentümer“, Dubletten über den Namen). Bestehende Einträge
   * bleiben verknüpft.
   */
  eigentuemerSpeichern: (objektId: string, liste: Eigentuemereintrag[]) => void;
}

const SPEICHER_REGISTER = "revest.kontakte.v1";
const SPEICHER_KATEGORIEN = "revest.kontaktkategorien.v1";

/** Mock-Stand: Objekte und Register, schon miteinander abgeglichen. */
const START = registerAbgleichen(MOCK_OBJEKTE.map(verkaufAusAltstand), MOCK_KONTAKTE);

const Kontext = createContext<StoreWert | null>(null);

let zaehler = Date.now();
function neueId(praefix: string) {
  zaehler += 1;
  return `${praefix}-${zaehler.toString(36)}`;
}

function eintrag(art: Verlaufseintrag["art"], text: string, vonHand?: boolean): Verlaufseintrag {
  return { id: neueId("v"), zeitpunkt: new Date().toISOString(), art, text, vonHand };
}

export function ObjekteProvider({ children }: { children: ReactNode }) {
  const [objekte, setObjekte] = useState<Objekt[]>(DB ? [] : START.objekte);
  const [register, setRegister] = useState<Kontaktdatensatz[]>(DB ? [] : START.register);
  const [kategorien, setKategorien] = useState<Kategorie[]>(STANDARD_KATEGORIEN);
  const [bereit, setBereit] = useState(false);

  // ----- Modus supabase -----
  const { nutzer } = useAuth();
  const nutzerId = nutzer?.id ?? null;
  const dbAktiv = DB && bereit;
  const dokumente = useMemo<Objektdokument[]>(
    () => objekte.flatMap((o) => o.dokumente.map((d) => ({ ...d, objektId: o.id }))),
    [objekte],
  );
  const eintraege = useMemo<Objekteintrag[]>(
    () => objekte.flatMap((o) => o.verlauf.map((e) => ({ ...e, objektId: o.id }))),
    [objekte],
  );
  const spObjekte = useSpiegel("Objekte", dbAktiv, objekte, objekteSchreiben, (o) =>
    JSON.stringify(objektZuZeile(o)),
  );
  const spDokumente = useSpiegel("Dokumente", dbAktiv, dokumente, dokumenteSchreiben);
  const spEintraege = useSpiegel("Verlauf", dbAktiv, eintraege, eintraegeSchreiben);
  const nochLokal = useRef(new Map<string, string>());

  useEffect(() => {
    if (!DB || !nutzerId) return;
    let lebt = true;
    objekteLaden()
      .then((geladen) => {
        if (!lebt) return;
        // Wie beim Mutieren ergänzen, damit selbst angelegte Ummeldungen/Platzhalter
        // nicht als Änderung an den S4b-Listen zählen.
        const liste = geladen.map((o) => mitAbgleich(mitUmmeldungen(o)));
        spObjekte.basis(liste);
        spDokumente.basis(liste.flatMap((o) => o.dokumente.map((d) => ({ ...d, objektId: o.id }))));
        spEintraege.basis(liste.flatMap((o) => o.verlauf.map((e) => ({ ...e, objektId: o.id }))));
        nochLokal.current = new Map(liste.map((o) => [o.id, abdruckNochLokal(o)]));
        setObjekte(liste);
        setBereit(true);
      })
      .catch((e: unknown) => meldung(`Objekte: nicht geladen — ${fehlertext(e)}`));
    return () => {
      lebt = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Anmeldung neu laden
  }, [nutzerId]);

  // Unterlisten, die erst mit S4b in Supabase landen: nicht still verlieren, sondern melden.
  useEffect(() => {
    if (!dbAktiv) return;
    for (const o of objekte) {
      const a = abdruckNochLokal(o);
      const vorher = nochLokal.current.get(o.id);
      if (vorher !== undefined && vorher !== a) {
        nochLokal.current.set(o.id, a);
        meldung(
          `${o.kuerzel ?? o.strasse}: Kontakte, Einheiten und weitere Listen am Objekt werden erst mit S4b in Supabase gespeichert — diese Änderung geht beim Neuladen verloren.`,
          "hinweis",
        );
      }
      // Neu angelegt: Grundstand wie nach dem ersten Mutieren, sonst meldet sich die Selbstergänzung.
      if (vorher === undefined)
        nochLokal.current.set(o.id, abdruckNochLokal(mitAbgleich(mitUmmeldungen(o))));
    }
  }, [objekte, dbAktiv]);

  useEffect(() => {
    if (DB) return;
    try {
      const roh = localStorage.getItem(SPEICHER);
      const rohR = localStorage.getItem(SPEICHER_REGISTER);
      const rohK = localStorage.getItem(SPEICHER_KATEGORIEN);
      // Gespeicherte Objekte ohne Register (Stand vor Feinschliff D): ihre
      // Kontakte werden jetzt übernommen, Dubletten zusammengeführt.
      const obj = roh ? ausSpeicher(JSON.parse(roh) as Objekt[]) : START.objekte;
      const reg = rohR ? (JSON.parse(rohR) as Kontaktdatensatz[]) : MOCK_KONTAKTE;
      const abgeglichen = registerAbgleichen(obj, reg);
      setObjekte(abgeglichen.objekte);
      // Seit V1: Anrede, Titel, Vor- und Nachname — nur sicher Erkanntes, Rest „prüfen“.
      setRegister(abgeglichen.register.map(namensfelderErgaenzen));
      if (rohK) setKategorien(JSON.parse(rohK) as Kategorie[]);
    } catch {
      // Beschädigter Stand: lieber mit den Mock-Daten weiterarbeiten.
    }
    setBereit(true);
  }, []);

  useEffect(() => {
    if (DB || !bereit) return;
    try {
      localStorage.setItem(SPEICHER_REGISTER, JSON.stringify(register));
      localStorage.setItem(SPEICHER_KATEGORIEN, JSON.stringify(kategorien));
    } catch {
      // siehe unten
    }
  }, [register, kategorien, bereit]);

  // Ein Kontakt, der am Objekt neu eingetragen wurde, kommt ins Register —
  // oder findet dort seinen Zwilling. An einer Stelle statt an jedem Formular.
  useEffect(() => {
    if (DB || !bereit) return;
    const offen = objekte.some((o) =>
      o.kontakte.some(
        (k) => k.name.trim() && (!k.kontaktId || !register.some((r) => r.id === k.kontaktId)),
      ),
    );
    if (!offen) return;
    const r = registerAbgleichen(objekte, register);
    setRegister(r.register);
    setObjekte(r.objekte);
  }, [objekte, register, bereit]);

  useEffect(() => {
    if (DB || !bereit) return;
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(fuerSpeicher(objekte)));
    } catch {
      // Speicher voll oder gesperrt — die Sitzung läuft trotzdem weiter.
    }
  }, [objekte, bereit]);

  /** Einzige Stelle, die ein Objekt verändert. Hält den Verlauf automatisch mit. */
  // Nach jeder Änderung: ist ein Besitzübergang neu eingetragen — im Deal,
  // im Formular oder im Reiter —, entstehen die Ummeldungen. An einer Stelle,
  // damit kein Weg sie vergisst.
  const mutieren = useCallback(
    (id: string, bauen: (o: Objekt) => Objekt) =>
      setObjekte((alt) =>
        alt.map((o) => (o.id === id ? mitAbgleich(mitUmmeldungen(bauen(o))) : o)),
      ),
    [],
  );

  const wert = useMemo<StoreWert>(
    () => ({
      // Archivierte stehen nirgends mehr — nur im Archiv (V3).
      objekte: objekte.filter((o) => !o.archiviertAm),
      archivierte: objekte.filter((o) => !!o.archiviertAm),
      bereit,

      objekt: (id) => objekte.find((o) => o.id === id),

      archivieren: (id) =>
        mutieren(id, (o) => ({
          ...o,
          archiviertAm: new Date().toISOString(),
          verlauf: [...o.verlauf, eintrag("notiz", "Archiviert", false)],
        })),
      zurueckholen: (id) =>
        mutieren(id, (o) => ({
          ...o,
          archiviertAm: null,
          verlauf: [...o.verlauf, eintrag("notiz", "Aus dem Archiv zurückgeholt", false)],
        })),

      kontaktArchivieren: (kontaktId, archiviert) =>
        setRegister((alt) =>
          alt.map((r) =>
            r.id === kontaktId
              ? { ...r, archiviertAm: archiviert ? new Date().toISOString() : null }
              : r,
          ),
        ),

      anlegen: (entwurf) => {
        const neu: Objekt = {
          ...entwurf,
          id: neueId("obj"),
          dokumente: [],
          einheiten: [],
          verlauf: [eintrag("anlage", "Objekt angelegt")],
          angelegtAm: new Date().toISOString(),
        };
        setObjekte((alt) => [neu, ...alt]);
        return neu;
      },

      aendern: (id, teil, verlaufstext) =>
        mutieren(id, (o) => ({
          ...o,
          ...teil,
          verlauf: verlaufstext ? [...o.verlauf, eintrag("notiz", verlaufstext, false)] : o.verlauf,
        })),

      loeschen: (id) => {
        // In Supabase gibt es kein endgültiges Löschen — archiviert bleibt archiviert.
        if (DB) {
          meldung(
            "Endgültig löschen gibt es in der Datenbank nicht — das Objekt bleibt im Archiv.",
            "hinweis",
          );
          return;
        }
        setObjekte((alt) => alt.filter((o) => o.id !== id));
      },

      // Ab „Angekauft“ ist das Kürzel Pflicht. Wer per Drag & Drop oder
      // Stufenknopf dorthin springt, statt den Deal-Dialog zu nehmen, bekommt
      // den Vorschlag automatisch — ein gekauftes Objekt ohne Kürzel hätte
      // kein Qonto-Label und keinen Dateinamen.
      stufeSetzen: (id, stufe) =>
        setObjekte((alle) =>
          alle.map((o) => {
            if (o.id !== id || o.stufe === stufe) return o;
            // N15: Gekauft ist eine Einbahnstraße — zurück nur über „Kauf rückgängig“.
            if (o.stufe === "angekauft") return o;
            const verlauf = [
              ...o.verlauf,
              { ...eintrag("status", `Stufe auf ${STUFEN[stufe].titel} gesetzt`), stufe },
            ];
            // Wer die Watchlist verlässt, braucht keine Wiedervorlage mehr.
            const wv = stufe === "watchlist" ? o.wiedervorlageAm : null;
            if (stufe !== "angekauft" || o.kuerzel)
              return { ...o, stufe, verlauf, wiedervorlageAm: wv ?? null };
            const kuerzel = kuerzelVorschlag(o.strasse, andereKuerzel(alle, o.id));
            return {
              ...o,
              stufe,
              kuerzel,
              verlauf: [...verlauf, eintrag("notiz", `Kürzel ${kuerzel} vergeben`, false)],
            };
          }),
        ),

      // Ein Deal schreibt an fünf Stellen gleichzeitig: Stufe, Datum, Preis,
      // Verwertung und Preisgeschichte. Deshalb liegt er hier und nicht als
      // fünf Aufrufe in der Oberfläche — sonst gibt es Objekte, die angekauft
      // sind, ohne dass jemand weiß, zu welchem Preis.
      dealAbschliessen: (id, a) =>
        mutieren(id, (o) => {
          const preis = a.preis ?? o.kaufpreis;
          const texte = [
            `Deal: angekauft${preis !== null ? ` für ${f.eur(preis)}` : ""}, beurkundet am ${f.datum(a.datum)}`,
          ];
          if (a.teilungStarten) texte.push("Teilungserklärung angestoßen");
          if (a.kuerzel !== o.kuerzel) texte.push(`Kürzel ${a.kuerzel} vergeben`);

          return {
            ...o,
            stufe: "angekauft",
            angekauftAm: a.datum,
            besitzuebergangAm: a.besitzuebergangAm ?? o.besitzuebergangAm ?? null,
            kuerzel: a.kuerzel,
            gesellschaft: a.gesellschaft,
            kaufpreis: preis,
            // Die Frist war die Zusage an den Verkäufer. Sie ist eingelöst.
            fristBis: null,
            absagegrund: null,
            absagegrundArt: null,
            // „Stand Ankauf“ einfrieren: daran wird im Projekt alles gemessen.
            kalkulationStaende: ankaufsstandEinfrieren({ ...o, kaufpreis: preis }),
            // Ablageplan: Dateien in die Projektordner, Name nach Konvention (V3).
            dokumente: ablageAnwenden(o).dokumente,
            vertriebsweg: a.vertriebsweg,
            wgZimmer: a.wgZimmer,
            aufteilung: a.aufteilung,
            teilung: a.teilungStarten
              ? {
                  gestartetAm: a.datum,
                  status: "vorbereitung",
                  notar: a.notar,
                  einheiten: a.aufteilung
                    ? a.aufteilung.etw + a.aufteilung.wg || o.anzahlEinheiten
                    : o.anzahlEinheiten,
                  erwartetAm: null,
                  notiz: null,
                }
              : null,
            // Der beurkundete Preis gehört in die Preisgeschichte, sonst endet
            // sie beim letzten Gebot und das Objekt sieht aus wie offen.
            angebote:
              preis === null
                ? o.angebote
                : [
                    ...o.angebote,
                    {
                      id: neueId("a"),
                      datum: a.datum,
                      art: "notarpreis" as const,
                      preis,
                      quelle: a.notar,
                      ergebnis: "angenommen" as const,
                      notiz: null,
                    },
                  ],
            verlauf: [...o.verlauf, ...texte.map((t) => eintrag("status", t))],
          };
        }),

      ablegen: (id, ziel, notiz, wiedervorlageAm) =>
        mutieren(id, (o) => {
          const text =
            ziel === "watchlist"
              ? `Watchlist${wiedervorlageAm ? ` · Wiedervorlage ${f.datum(wiedervorlageAm)}` : ""}`
              : "Unqualifiziert (passt nicht ins Profil)";
          return {
            ...o,
            stufe: ziel,
            fristBis: null,
            wiedervorlageAm: ziel === "watchlist" ? (wiedervorlageAm ?? null) : null,
            absagegrund: notiz.trim() || o.absagegrund || null,
            verlauf: [
              ...o.verlauf,
              {
                ...eintrag(
                  "status",
                  `No Deal: ${[text, notiz.trim()].filter(Boolean).join(" — ")}`,
                ),
                stufe: ziel,
              },
            ],
          };
        }),

      kaufRueckgaengig: (id, a) =>
        mutieren(id, (o) => {
          if (o.stufe !== "angekauft") return o;
          const jetzt = new Date().toISOString();
          const ziel = a.ziel === "abgesagt" && !a.absagegrundArt ? "angebot" : a.ziel;
          return {
            ...o,
            stufe: ziel,
            absagegrundArt: ziel === "abgesagt" ? (a.absagegrundArt ?? null) : o.absagegrundArt,
            absagegrund: ziel === "abgesagt" ? a.grund : o.absagegrund,
            rueckabwicklung: { grund: a.grund, am: jetzt, von: a.von, ziel },
            verlauf: [
              ...o.verlauf,
              {
                ...eintrag(
                  "status",
                  `Kauf rückgängig: ${a.grund} — zurück auf ${STUFEN[ziel].titel}`,
                ),
                stufe: ziel,
              },
            ],
          };
        }),

      absagen: (id, art, notiz) =>
        mutieren(id, (o) => {
          const text = [absagegrundTitel(art), notiz.trim()].filter(Boolean).join(" — ");
          return {
            ...o,
            stufe: "abgesagt",
            fristBis: null,
            absagegrundArt: art,
            absagegrund: notiz.trim() || null,
            verlauf: [
              ...o.verlauf,
              { ...eintrag("status", `Kein Deal: ${text}`), stufe: "abgesagt" as const },
            ],
          };
        }),

      teilungSetzen: (id, teilung) =>
        mutieren(id, (o) => {
          const text = !teilung
            ? "Teilungserklärung zurückgezogen"
            : !o.teilung
              ? "Teilungserklärung angestoßen"
              : o.teilung.status !== teilung.status
                ? `Teilungserklärung: ${TEILUNGSSTATUS[teilung.status].titel}`
                : null;
          return {
            ...o,
            teilung,
            verlauf: text ? [...o.verlauf, eintrag("status", text)] : o.verlauf,
          };
        }),

      notizAnhaengen: (id, text) =>
        mutieren(id, (o) => ({ ...o, verlauf: [...o.verlauf, eintrag("notiz", text, true)] })),

      aktivitaetEintragen: (id, e) =>
        mutieren(id, (o) => ({
          ...o,
          verlauf: [
            ...o.verlauf,
            {
              vonHand: true,
              quelle: "hand",
              ...e,
              id: neueId("v"),
              zeitpunkt: e.zeitpunkt ?? new Date().toISOString(),
            },
          ],
        })),

      dokumenteAnhaengen: (id, neue) => {
        // IDs und Inhalte außerhalb des State-Updates — sonst doppelt im Strict Mode.
        const am = new Date().toISOString();
        const angelegt = neue.map(({ datei, ...d }) => {
          const neuId = neueId("d");
          if (datei) void dateiAblegen(neuId, datei);
          return { ...d, id: neuId, hochgeladenAm: am };
        });
        mutieren(id, (o) => {
          const text =
            angelegt.length === 1
              ? `Dokument hinterlegt: ${angelegt[0].name}`
              : `${angelegt.length} Dokumente hinterlegt`;
          return {
            ...o,
            dokumente: [...o.dokumente, ...angelegt],
            verlauf: [...o.verlauf, eintrag("dokument", text)],
          };
        });
        return angelegt.map((d) => d.id);
      },

      dokumentLoeschen: (id, dokumentId) =>
        mutieren(id, (o) => ({
          ...o,
          dokumente: o.dokumente.filter((d) => d.id !== dokumentId),
        })),

      dokumenteEinsortieren: (id, ziele) =>
        mutieren(id, (o) => {
          const anzahl = o.dokumente.filter((d) => d.id in ziele).length;
          if (anzahl === 0) return o;
          return {
            ...o,
            dokumente: o.dokumente.map((d) => (d.id in ziele ? { ...d, ordner: ziele[d.id] } : d)),
            verlauf: [
              ...o.verlauf,
              eintrag(
                "dokument",
                anzahl === 1 ? "1 Datei einsortiert" : `${anzahl} Dateien einsortiert`,
              ),
            ],
          };
        }),

      einheitenSetzen: (id, einheiten) => mutieren(id, (o) => ({ ...o, einheiten })),

      einheitVerkaufen: (id, einheitId, v) =>
        mutieren(id, (o) => {
          const e = o.einheiten.find((x) => x.id === einheitId);
          // Mit dem Verkauf entstehen die Abmeldungen an den Käufer und die
          // Platzhalter der Nachberechnung (was an Rechnungen noch kommt).
          return mitPlatzhaltern(
            mitAbmeldungen(
              {
                ...o,
                einheiten: o.einheiten.map((x) =>
                  x.id === einheitId
                    ? {
                        ...x,
                        status: "verkauft" as const,
                        kaeufer: v.kaeufer,
                        kaeuferKontakt: v.kontakt,
                        // Seit V2: `verkaufspreis` bleibt der Soll-Abgabepreis, der
                        // tatsächliche Preis steht in `verkaufspreisIst`.
                        verkaufspreis: x.verkaufspreis ?? v.preis,
                        verkaufspreisIst: v.preis,
                        verkaufsstatus: "beurkundet" as const,
                        verkauftAm: v.datum,
                      }
                    : x,
                ),
                // Der Käufer als Kontakt an der Einheit (ins Register übernimmt der Abgleich).
                kontakte: o.kontakte.some(
                  (k) => k.rolle === "kaeufer" && k.einheitId === einheitId && k.name === v.kaeufer,
                )
                  ? o.kontakte
                  : [
                      ...o.kontakte,
                      {
                        id: neueId("kon"),
                        rolle: "kaeufer" as const,
                        name: v.kaeufer,
                        telefon: v.kontakt && !v.kontakt.includes("@") ? v.kontakt : null,
                        email: v.kontakt?.includes("@") ? v.kontakt : null,
                        notiz: null,
                        einheitId,
                      },
                    ],
                verlauf: [
                  ...o.verlauf,
                  eintrag(
                    "status",
                    `${e?.bezeichnung ?? "Einheit"} verkauft an ${v.kaeufer}${
                      v.preis !== null ? ` für ${f.eur(v.preis)}` : ""
                    }`,
                  ),
                ],
              },
              einheitId,
            ),
            einheitId,
          );
        }),

      einheitVerkaufZurueck: (id, einheitId, status, grund) =>
        mutieren(id, (o) => {
          const e = o.einheiten.find((x) => x.id === einheitId);
          // Der Wunschpreis bleibt stehen: er war vor dem Verkauf der geführte
          // Preis und ist nach der Rücknahme wieder genau das.
          return ohnePlatzhalter(
            ohneOffeneAbmeldungen(
              {
                ...o,
                einheiten: o.einheiten.map((x) =>
                  x.id === einheitId
                    ? {
                        ...x,
                        status,
                        kaeufer: null,
                        kaeuferKontakt: null,
                        verkauftAm: null,
                        verkaufspreisIst: null,
                        verkaufsstatus: "frei" as const,
                      }
                    : x,
                ),
                // Die Verknüpfung zum Käufer fällt weg, der Kontakt bleibt im Register.
                kontakte: o.kontakte.filter(
                  (k) => !(k.rolle === "kaeufer" && k.einheitId === einheitId),
                ),
                verlauf: [
                  ...o.verlauf,
                  eintrag(
                    "status",
                    `Verkauf zurückgenommen: ${e?.bezeichnung ?? "Einheit"}${
                      e?.kaeufer ? ` (${e.kaeufer})` : ""
                    }${grund.trim() ? ` — ${grund.trim()}` : ""}`,
                  ),
                ],
              },
              einheitId,
            ),
            einheitId,
          );
        }),

      angebotHinzufuegen: (id, angebot, verlaufstext) =>
        mutieren(id, (o) => ({
          ...o,
          angebote: [...o.angebote, { ...angebot, id: neueId("a") }],
          verlauf: [...o.verlauf, eintrag("status", verlaufstext)],
        })),

      ummeldungSetzen: (id, ummeldungId, teil) =>
        mutieren(id, (o) => ({
          ...o,
          ummeldungen: (o.ummeldungen ?? []).map((u) =>
            u.id === ummeldungId ? { ...u, ...teil } : u,
          ),
        })),

      // Nur das ausdrückliche Speichern schreibt in den Verlauf — beim Tippen
      // in der Planung wäre das eine Flut aus bedeutungslosen Einträgen.
      verkaufsplanSetzen: (id, plan) =>
        mutieren(id, (o) => ({
          ...o,
          verkaufsplan: { ...plan, stand: new Date().toISOString() },
          verlauf: [
            ...o.verlauf,
            eintrag(
              "notiz",
              plan.posten.length === 1
                ? "Verkaufsplanung gespeichert: 1 Posten"
                : `Verkaufsplanung gespeichert: ${plan.posten.length} Posten`,
            ),
          ],
        })),

      zuruecksetzen: () => {
        // Nie Beispieldaten in die Datenbank schreiben.
        if (DB) return;
        setObjekte(START.objekte);
        setRegister(START.register);
      },

      register,
      kategorien,

      kontaktSpeichern: (eingabe) => {
        const k = namensfelderErgaenzen(eingabe);
        const neu = register.some((r) => r.id === k.id)
          ? register.map((r) => (r.id === k.id ? k : r))
          : [...register, k];
        setRegister(neu);
        setObjekte((alt) => alt.map((o) => kopienAktualisieren(o, neu)));
      },

      kontaktAktivitaetEintragen: (kontaktId, e) =>
        setRegister((alt) =>
          alt.map((r) =>
            r.id === kontaktId
              ? {
                  ...r,
                  letzterKontakt: e.art === "notiz" ? r.letzterKontakt : new Date().toISOString(),
                  aktivitaeten: [
                    ...(r.aktivitaeten ?? []),
                    {
                      vonHand: true,
                      quelle: "hand" as const,
                      ...e,
                      kontaktIds: [kontaktId],
                      id: neueKontaktId(),
                      zeitpunkt: e.zeitpunkt ?? new Date().toISOString(),
                    },
                  ],
                }
              : r,
          ),
        ),

      kontaktNotiz: (kontaktId, text) =>
        setRegister((alt) =>
          alt.map((r) =>
            r.id === kontaktId
              ? {
                  ...r,
                  notizen: [
                    ...r.notizen,
                    { id: neueKontaktId(), zeitpunkt: new Date().toISOString(), text },
                  ],
                }
              : r,
          ),
        ),

      kontaktLoeschen: (kontaktId) => {
        if (objekte.some((o) => o.kontakte.some((k) => k.kontaktId === kontaktId))) return;
        setRegister((alt) => alt.filter((r) => r.id !== kontaktId));
      },

      eigentuemerSpeichern: (objektId, liste) => {
        const o = objekte.find((x) => x.id === objektId);
        if (!o) return;
        const adresse = `${o.strasse}, ${o.plz} ${o.stadt}`;
        let neuesRegister = [...register];
        const verknuepft = liste.map((e) => {
          const bisher = e.kontaktId ? neuesRegister.find((r) => r.id === e.kontaktId) : undefined;
          const treffer =
            bisher ??
            neuesRegister.find((r) => istDerselbe(r, { name: e.name, telefon: null, email: null }));
          const vermerk = `Miteigentümer WEG ${adresse}${e.weNr ? `, WE ${e.weNr}` : ""}${
            e.quelle ? ` · Quelle: ${e.quelle}` : ""
          }${e.angabeAm ? ` vom ${e.angabeAm.split("-").reverse().join(".")}` : ""}`;
          const datensatz = treffer
            ? {
                ...treffer,
                kategorien: treffer.kategorien.includes("Eigentümer")
                  ? treffer.kategorien
                  : [...treffer.kategorien, "Eigentümer"],
                anschrift: e.anschrift ?? treffer.anschrift ?? null,
                kontaktNichtGewuenscht: e.kontaktNichtGewuenscht,
                notizen: treffer.notizen.some((n) => n.text === vermerk)
                  ? treffer.notizen
                  : [
                      ...treffer.notizen,
                      { id: neueKontaktId(), zeitpunkt: new Date().toISOString(), text: vermerk },
                    ],
              }
            : neuerDatensatz({
                name: e.name,
                kategorien: ["Eigentümer"],
                anschrift: e.anschrift,
                ort: e.anschrift?.match(/\d{5}\s+([^,]+)/)?.[1]?.trim() ?? null,
                quelle: e.quelle ?? "Eigentümerliste WEG",
                kontaktNichtGewuenscht: e.kontaktNichtGewuenscht,
                notizen: [
                  { id: neueKontaktId(), zeitpunkt: new Date().toISOString(), text: vermerk },
                ],
              });
          neuesRegister = treffer
            ? neuesRegister.map((r) => (r.id === datensatz.id ? datensatz : r))
            : [...neuesRegister, datensatz];
          return { ...e, kontaktId: datensatz.id };
        });
        setRegister(neuesRegister);
        mutieren(objektId, (x) => ({
          ...x,
          eigentuemer: verknuepft,
          verlauf: [
            ...x.verlauf,
            eintrag(
              "notiz",
              `Eigentümerliste WEG: ${verknuepft.length} Eigentümer übernommen`,
              false,
            ),
          ],
        }));
      },

      kontaktVerknuepfen: (objektId, kontaktId, rolle, einheitId = null) => {
        const r = register.find((x) => x.id === kontaktId);
        if (!r) return;
        mutieren(objektId, (o) =>
          kopienAktualisieren(
            {
              ...o,
              kontakte: [
                ...o.kontakte,
                {
                  id: neueId("kon"),
                  rolle,
                  name: "",
                  telefon: null,
                  email: null,
                  notiz: null,
                  kontaktId,
                  einheitId,
                },
              ],
              verlauf: [...o.verlauf, eintrag("notiz", "Kontakte gepflegt", false)],
            },
            register,
          ),
        );
      },

      kontaktAnlegenUndVerknuepfen: (objektId, eingabe, rolle, einheitId = null) => {
        const k = namensfelderErgaenzen(eingabe);
        const neu = register.some((r) => r.id === k.id)
          ? register.map((r) => (r.id === k.id ? k : r))
          : [...register, k];
        setRegister(neu);
        setObjekte((alt) =>
          alt.map((o) => {
            if (o.id !== objektId) return kopienAktualisieren(o, neu);
            return kopienAktualisieren(
              {
                ...o,
                kontakte: [
                  ...o.kontakte,
                  {
                    id: neueId("kon"),
                    rolle,
                    name: "",
                    telefon: null,
                    email: null,
                    notiz: null,
                    kontaktId: k.id,
                    einheitId,
                  },
                ],
                verlauf: [...o.verlauf, eintrag("notiz", "Kontakte gepflegt", false)],
              },
              neu,
            );
          }),
        );
      },

      kontaktRolleSetzen: (objektId, verknuepfungId, rolle) =>
        mutieren(objektId, (o) => ({
          ...o,
          kontakte: o.kontakte.map((k) => (k.id === verknuepfungId ? { ...k, rolle } : k)),
        })),

      kontaktLoesen: (objektId, verknuepfungId) =>
        mutieren(objektId, (o) => ({
          ...o,
          kontakte: o.kontakte.filter((k) => k.id !== verknuepfungId),
          verlauf: [...o.verlauf, eintrag("notiz", "Kontakte gepflegt", false)],
        })),

      kategorienSetzen: (k) => setKategorien(k),
    }),
    [objekte, register, kategorien, bereit, mutieren],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useObjekte(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useObjekte braucht einen ObjekteProvider.");
  return wert;
}
