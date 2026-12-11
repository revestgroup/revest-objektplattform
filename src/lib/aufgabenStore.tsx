/**
 * Die Aufgabenliste im Browser.
 *
 * Gleiche Bauart wie die anderen Speicher: React-State, Spiegel im
 * localStorage, eine Mutations-Funktion pro Handgriff. Der Haken ist
 * absichtlich umkehrbar — man verklickt sich, und eine erledigte Aufgabe
 * wiederherzustellen darf nicht bedeuten, sie neu zu tippen.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  aufgabeAlsFrage,
  aufgabeAlsSprintpunkt,
  aufgabeAusAltstand,
  cockpitUebernehmen,
  istFrage,
  istListenaufgabe,
  istSprintpunkt,
  type Aufgabe,
  type AufgabenEntwurf,
} from "./aufgaben";
import { ANTWORTEN_STANDARD, type Frage, type Sprintpunkt } from "./cockpit";
import { MOCK_AUFGABEN } from "./mockAufgaben";
import { useAuth } from "./auth";
import { DATENQUELLE } from "./db/client";
import { aufgabenLaden, aufgabenSchreiben } from "./db/aufgaben";
import { fehlertext, meldung } from "./db/meldungen";
import { useSpiegel } from "./db/spiegel";

/** Modus supabase: Datenbank statt localStorage, keine Beispieldaten. */
const DB = DATENQUELLE === "supabase";

const SPEICHER = "revest.aufgaben.v2";
/** Bis V1 lagen Sprint-Punkte und Fragen hier; der Schlüssel bleibt unangetastet. */
const SPEICHER_COCKPIT = "revest.cockpit.v1";
/** Merker der einmaligen Übernahme (Zeitpunkt). */
const SPEICHER_UEBERNAHME = "revest.aufgaben.uebernahme.v1";

interface StoreWert {
  /** Die Aufgabenliste — ohne Sprint-Punkte und Fragen. */
  aufgaben: Aufgabe[];
  /** Alles, auch Sprint-Punkte, Fragen und Board-Karten (für die Datenschicht). */
  alleAufgaben: Aufgabe[];
  /** Rohzugriff für das Backoffice-Board (V6) — es führt Karten als Aufgaben. */
  alleSetzen: (bauen: (alle: Aufgabe[]) => Aufgabe[]) => void;
  /**
   * Neu in der Datenbank, was nicht hier angelegt wurde (Scans aus Drive):
   * fehlende Einträge holen, vorhandene bleiben wie sie sind. Gibt die Zahl der neuen zurück.
   */
  nachladen: () => Promise<number>;
  /** Sicht für Sprint und „Frage an Timo“ — beides sind Aufgaben. */
  sprintpunkte: Sprintpunkt[];
  fragen: Frage[];
  sprintpunktSpeichern: (p: Omit<Sprintpunkt, "id"> & { id?: string }) => void;
  sprintpunktLoeschen: (id: string) => void;
  frageStellen: (
    f: Omit<Frage, "id" | "gestelltAm" | "antwort" | "beantwortetAm" | "antworten"> & {
      antworten?: [string, string];
    },
  ) => Frage;
  frageBeantworten: (id: string, antwort: string | null) => void;
  bereit: boolean;
  anlegen: (entwurf: AufgabenEntwurf) => Aufgabe;
  aendern: (id: string, teil: Partial<Aufgabe>) => void;
  loeschen: (id: string) => void;
  /** Haken setzen oder wieder entfernen. */
  umschalten: (id: string) => void;
  zuruecksetzen: () => void;
}

const Kontext = createContext<StoreWert | null>(null);

let zaehler = Date.now();
function neueId(praefix: string) {
  zaehler += 1;
  return `${praefix}-${zaehler.toString(36)}`;
}

export function AufgabenProvider({ children }: { children: ReactNode }) {
  const [aufgaben, setAufgaben] = useState<Aufgabe[]>(DB ? [] : MOCK_AUFGABEN);
  const [bereit, setBereit] = useState(false);
  const { nutzer } = useAuth();
  const spiegel = useSpiegel("Aufgaben", DB && bereit, aufgaben, aufgabenSchreiben);
  const nutzerId = nutzer?.id ?? null;

  useEffect(() => {
    if (!DB || !nutzerId) return;
    let aktiv = true;
    aufgabenLaden()
      .then((liste) => {
        if (!aktiv) return;
        spiegel.basis(liste);
        setAufgaben(liste);
      })
      .catch((e: unknown) => meldung(`Aufgaben: nicht geladen — ${fehlertext(e)}`))
      .finally(() => aktiv && setBereit(true));
    return () => {
      aktiv = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Anmeldung neu laden
  }, [nutzerId]);

  useEffect(() => {
    if (DB) return;
    try {
      const roh = localStorage.getItem(SPEICHER);
      let liste = roh ? (JSON.parse(roh) as Aufgabe[]).map(aufgabeAusAltstand) : MOCK_AUFGABEN;
      if (!localStorage.getItem(SPEICHER_UEBERNAHME)) {
        const rohC = localStorage.getItem(SPEICHER_COCKPIT);
        if (rohC) liste = cockpitUebernehmen(liste, JSON.parse(rohC));
        localStorage.setItem(SPEICHER_UEBERNAHME, new Date().toISOString());
      }
      setAufgaben(liste);
    } catch {
      // Beschädigter Stand: lieber mit den Mock-Daten weiterarbeiten.
    }
    setBereit(true);
  }, []);

  useEffect(() => {
    if (DB || !bereit) return;
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(aufgaben));
    } catch {
      // Speicher voll oder gesperrt — die Sitzung läuft trotzdem weiter.
    }
  }, [aufgaben, bereit]);

  const mutieren = useCallback(
    (id: string, bauen: (a: Aufgabe) => Aufgabe) =>
      setAufgaben((alt) => alt.map((a) => (a.id === id ? bauen(a) : a))),
    [],
  );

  const wert = useMemo<StoreWert>(
    () => ({
      aufgaben: aufgaben.filter(istListenaufgabe),
      alleAufgaben: aufgaben,
      alleSetzen: (bauen) => setAufgaben(bauen),
      nachladen: async () => {
        if (!DB || !bereit) return 0;
        const liste = await aufgabenLaden();
        const da = new Set(aufgaben.map((a) => a.id));
        const neu = liste.filter((a) => !da.has(a.id));
        if (!neu.length) return 0;
        spiegel.dazu(neu);
        setAufgaben((alt) => {
          const jetzt = new Set(alt.map((a) => a.id));
          return [...neu.filter((a) => !jetzt.has(a.id)), ...alt];
        });
        return neu.length;
      },
      sprintpunkte: aufgaben.filter(istSprintpunkt).map(aufgabeAlsSprintpunkt),
      fragen: aufgaben.filter(istFrage).map(aufgabeAlsFrage),
      bereit,

      sprintpunktSpeichern: (p) =>
        setAufgaben((alt) => {
          if (p.id && alt.some((a) => a.id === p.id))
            return alt.map((a) =>
              a.id === p.id
                ? { ...a, titel: p.titel, bereich: p.bereich, beginn: p.von, ende: p.bis }
                : a,
            );
          const neu: Aufgabe = {
            id: neueId("spr"),
            titel: p.titel,
            beschreibung: null,
            objektId: null,
            art: "sonst",
            dringlichkeit: "normal",
            faelligAm: null,
            erledigtAm: null,
            angelegtAm: new Date().toISOString(),
            zustaendig: "gf",
            bereich: p.bereich,
            beginn: p.von,
            ende: p.bis,
            quelleArt: "hand",
          };
          return [...alt, neu];
        }),
      sprintpunktLoeschen: (id) => setAufgaben((alt) => alt.filter((a) => a.id !== id)),

      frageStellen: (f) => {
        const jetzt = new Date().toISOString();
        const neu: Aufgabe = {
          id: neueId("frg"),
          titel: f.text,
          beschreibung: null,
          objektId: f.objektId,
          art: "frage",
          dringlichkeit: "normal",
          faelligAm: null,
          erledigtAm: null,
          angelegtAm: jetzt,
          zustaendig: "gf",
          status: "offen",
          quelleArt: "frage",
          quelleId: f.bezug?.id ?? null,
          antworten: f.antworten ?? ANTWORTEN_STANDARD,
          antwort: null,
          beantwortetAm: null,
          gestelltVon: f.von,
          bezug: f.bezug,
        };
        setAufgaben((alt) => [neu, ...alt]);
        return aufgabeAlsFrage(neu);
      },
      frageBeantworten: (id, antwort) =>
        mutieren(id, (a) => {
          const am = antwort ? new Date().toISOString() : null;
          return {
            ...a,
            antwort,
            beantwortetAm: am,
            erledigtAm: am,
            status: antwort ? "erledigt" : "offen",
          };
        }),

      anlegen: (entwurf) => {
        const neu: Aufgabe = {
          ...entwurf,
          id: neueId("auf"),
          erledigtAm: null,
          angelegtAm: new Date().toISOString(),
        };
        setAufgaben((alt) => [neu, ...alt]);
        return neu;
      },

      aendern: (id, teil) => mutieren(id, (a) => ({ ...a, ...teil })),

      loeschen: (id) => setAufgaben((alt) => alt.filter((a) => a.id !== id)),

      umschalten: (id) =>
        mutieren(id, (a) => ({
          ...a,
          erledigtAm: a.erledigtAm ? null : new Date().toISOString(),
        })),

      zuruecksetzen: () => {
        if (!DB) setAufgaben(MOCK_AUFGABEN);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- spiegel ist stabil genug (Refs)
    [aufgaben, bereit, mutieren],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useAufgaben(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useAufgaben braucht einen AufgabenProvider.");
  return wert;
}
