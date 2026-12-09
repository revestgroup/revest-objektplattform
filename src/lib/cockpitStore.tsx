/**
 * Cockpit im Browser — gleiche Bauart wie die übrigen Speicher.
 *
 * Die Rolle steht unter eigenem Schlüssel. Gedanken, Bereiche und die Vermerke von „Heute auf dem Tisch“ liegen
 * zusammen unter `revest.cockpit.v1`, ebenso Backoffice-Routinen, ihre Haken
 * (zugleich Zeiterfassung) und die von Hand angelegten Mails des Posteingangs.
 * Persönliches liegt getrennt in `persoenlichStore.tsx`.
 */
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { useAufgaben } from "./aufgabenStore";
import { useAuth } from "./auth";
import { DATENQUELLE } from "./db/client";
import { fehlertext, meldung } from "./db/meldungen";
import { mailsLaden, mailsSchreiben } from "./db/posteingang";
import {
  hakenLaden,
  hakenSchreiben,
  punkteAusRoutinen,
  punkteLaden,
  punkteSchreiben,
  routinenAusPunkten,
  type Haken,
} from "./db/routine";
import { useSpiegel } from "./db/spiegel";

/**
 * Modus supabase: Mails des Posteingangs (S4a) sowie Routinen und Routine-Haken (Live Backoffice) aus der
 * Datenbank; der Rest des Cockpits bis S4d im Browser.
 */
const DB = DATENQUELLE === "supabase";
import {
  STANDARD_BEREICHE,
  rolleLesen,
  tagIso,
  type Frage,
  type Gedanke,
  type Gedankenziel,
  type Rolle,
  type Sprintpunkt,
  type Tischvermerk,
  type Tischwahl,
} from "./cockpit";
import type { Mailvorschlag, Posteingangsmail } from "./posteingang";
import {
  STANDARD_ROUTINEN,
  abgehakt,
  type Routinehaken,
  type Routinen,
  type Routinepunkt,
} from "./routine";

const SPEICHER_ROLLE = "revest.rolle.v1";
const SPEICHER = "revest.cockpit.v1";

interface Stand {
  gedanken: Gedanke[];
  fragen: Frage[];
  sprintpunkte: Sprintpunkt[];
  bereiche: string[];
  tisch: Record<string, Tischvermerk>;
  routinen: Routinen;
  haken: Routinehaken[];
  mails: Posteingangsmail[];
}

const LEER: Stand = {
  gedanken: [],
  fragen: [],
  sprintpunkte: [],
  bereiche: STANDARD_BEREICHE,
  tisch: {},
  routinen: STANDARD_ROUTINEN,
  haken: [],
  mails: [],
};

/**
 * Fragen an Timo und Sprint-Punkte sind seit V1 Aufgaben (`aufgabenStore`).
 * Der Cockpit-Speicher behält die alten Listen unangetastet; gelesen und
 * geschrieben wird über die Aufgaben.
 */
interface StoreWert extends Omit<Stand, "fragen" | "sprintpunkte"> {
  fragen: Frage[];
  sprintpunkte: Sprintpunkt[];
  rolle: Rolle;
  bereit: boolean;
  rolleSetzen: (r: Rolle) => void;
  /** true für Backoffice-Nutzer: kein Umschalter. */
  rolleFest: boolean;

  gedankeErfassen: (text: string) => void;
  /** Ziel setzen; `verweisId` ist die Aufgabe/Karte, die daraus wurde. */
  gedankeSortieren: (id: string, ziel: Gedankenziel, verweisId?: string | null) => void;
  gedankeZuruecknehmen: (id: string) => void;

  frageStellen: (
    f: Omit<Frage, "id" | "gestelltAm" | "antwort" | "beantwortetAm" | "antworten"> & {
      antworten?: [string, string];
    },
  ) => Frage;
  frageBeantworten: (id: string, antwort: string | null) => void;

  sprintpunktSpeichern: (p: Omit<Sprintpunkt, "id"> & { id?: string }) => void;
  sprintpunktLoeschen: (id: string) => void;
  bereichHinzufuegen: (name: string) => void;

  tischSetzen: (schluessel: string, wahl: Tischwahl | null) => void;

  /** Haken setzen oder (am selben Tag bzw. in derselben Woche) wieder entfernen. */
  routineUmschalten: (punkt: Routinepunkt, art: "tag" | "woche") => void;
  routinenSetzen: (r: Routinen) => void;

  mailAnlegen: (
    m: Omit<Posteingangsmail, "id" | "status" | "erledigtAm" | "verweis" | "quelle" | "externeId">,
  ) => void;
  mailVorschlagSetzen: (id: string, teil: Partial<Mailvorschlag>) => void;
  mailUebernommen: (id: string, verweis: string | null) => void;
  mailZuruecknehmen: (id: string) => void;
  mailLoeschen: (id: string) => void;
}

const Kontext = createContext<StoreWert | null>(null);

let zaehler = Date.now();
function neueId(praefix: string) {
  zaehler += 1;
  return `${praefix}-${zaehler.toString(36)}`;
}

export function CockpitProvider({ children }: { children: ReactNode }) {
  const [gewaehlt, setRolle] = useState<Rolle>("gf");
  // Backoffice-Nutzer (Rolle aus der Datenbank) arbeiten immer als Backoffice; nur die GF darf umschalten.
  const { nutzer } = useAuth();
  const festeRolle = nutzer?.profilRolle === "backoffice";
  const rolle: Rolle = festeRolle ? "backoffice" : gewaehlt;
  const [stand, setStand] = useState<Stand>(LEER);
  const [bereit, setBereit] = useState(false);
  const nutzerId = nutzer?.id ?? null;
  const [mailsBereit, setMailsBereit] = useState(false);
  const spMails = useSpiegel("Mails", DB && mailsBereit, stand.mails, mailsSchreiben);
  const [routineBereit, setRoutineBereit] = useState(false);
  const punkte = useMemo(() => punkteAusRoutinen(stand.routinen), [stand.routinen]);
  const spPunkte = useSpiegel("Routinen", DB && routineBereit, punkte, punkteSchreiben);
  const hakenMitId = useMemo(
    () => stand.haken.filter((h): h is Haken => typeof h.id === "string"),
    [stand.haken],
  );
  const spHaken = useSpiegel("Routine-Haken", DB && routineBereit, hakenMitId, hakenSchreiben);

  useEffect(() => {
    if (!DB || !nutzerId) return;
    let lebt = true;
    Promise.all([punkteLaden(), hakenLaden(nutzerId)])
      .then(([geladen, haken]) => {
        if (!lebt) return;
        // Leere Datenbank: die Standardroutine gilt und wird beim ersten Abgleich angelegt.
        spPunkte.basis(geladen ?? []);
        spHaken.basis(haken);
        setStand((s) => ({
          ...s,
          routinen: geladen ? routinenAusPunkten(geladen) : STANDARD_ROUTINEN,
          haken,
        }));
        setRoutineBereit(true);
      })
      .catch((e: unknown) => meldung(`Routinen: nicht geladen — ${fehlertext(e)}`));
    return () => {
      lebt = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Anmeldung neu laden
  }, [nutzerId]);

  useEffect(() => {
    if (!DB || !nutzerId) return;
    let lebt = true;
    mailsLaden()
      .then((mails) => {
        if (!lebt) return;
        spMails.basis(mails);
        setStand((s) => ({ ...s, mails }));
        setMailsBereit(true);
      })
      .catch((e: unknown) => meldung(`Mails: nicht geladen — ${fehlertext(e)}`));
    return () => {
      lebt = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Anmeldung neu laden
  }, [nutzerId]);

  useEffect(() => {
    try {
      setRolle(rolleLesen(localStorage.getItem(SPEICHER_ROLLE)));
      const roh = localStorage.getItem(SPEICHER);
      if (roh) {
        const alt = { ...LEER, ...(JSON.parse(roh) as Partial<Stand>) };
        // In Supabase kommen die Mails aus der Datenbank, nicht aus dem Browser.
        setStand(DB ? { ...alt, mails: [], routinen: STANDARD_ROUTINEN, haken: [] } : alt);
      }
    } catch {
      // Beschädigter oder gesperrter Speicher: leer anfangen.
    }
    setBereit(true);
  }, []);

  useEffect(() => {
    if (!bereit) return;
    try {
      localStorage.setItem(SPEICHER_ROLLE, gewaehlt);
      // Modus supabase: Mails nie in den Browser schreiben. Ein früherer lokaler Stand bleibt dabei stehen.
      if (DB) {
        const roh = localStorage.getItem(SPEICHER);
        // Mails, Routinen und Haken kommen aus der Datenbank — der frühere lokale Stand bleibt unberührt.
        const alt = roh ? (JSON.parse(roh) as Partial<Stand>) : {};
        localStorage.setItem(
          SPEICHER,
          JSON.stringify({
            ...stand,
            mails: alt.mails ?? [],
            routinen: alt.routinen ?? STANDARD_ROUTINEN,
            haken: alt.haken ?? [],
          }),
        );
      } else localStorage.setItem(SPEICHER, JSON.stringify(stand));
    } catch {
      // Speicher voll oder gesperrt — die Sitzung läuft trotzdem weiter.
    }
  }, [gewaehlt, stand, bereit]);

  const auf = useAufgaben();

  const wert = useMemo<StoreWert>(() => {
    const aendern = (bauen: (s: Stand) => Stand) => setStand(bauen);
    return {
      ...stand,
      fragen: auf.fragen,
      sprintpunkte: auf.sprintpunkte,
      frageStellen: auf.frageStellen,
      frageBeantworten: auf.frageBeantworten,
      sprintpunktSpeichern: auf.sprintpunktSpeichern,
      sprintpunktLoeschen: auf.sprintpunktLoeschen,
      rolle,
      bereit,
      rolleSetzen: (r: Rolle) => {
        if (!festeRolle) setRolle(r);
      },
      rolleFest: festeRolle,

      gedankeErfassen: (text) => {
        const t = text.trim();
        if (!t) return;
        const g: Gedanke = {
          id: neueId("ged"),
          text: t,
          angelegtAm: new Date().toISOString(),
          ziel: null,
          sortiertAm: null,
          verweisId: null,
          zustaendig: "gf",
          quelle: "hand",
          externeId: null,
          kiVorschlag: null,
        };
        aendern((s) => ({ ...s, gedanken: [g, ...s.gedanken] }));
      },
      gedankeSortieren: (id, ziel, verweisId = null) =>
        aendern((s) => ({
          ...s,
          gedanken: s.gedanken.map((g) =>
            g.id === id
              ? {
                  ...g,
                  ziel,
                  verweisId,
                  sortiertAm: new Date().toISOString(),
                  zustaendig: ziel === "backoffice" ? "backoffice" : "gf",
                }
              : g,
          ),
        })),
      gedankeZuruecknehmen: (id) =>
        aendern((s) => ({
          ...s,
          gedanken: s.gedanken.map((g) =>
            g.id === id
              ? { ...g, ziel: null, sortiertAm: null, verweisId: null, zustaendig: "gf" }
              : g,
          ),
        })),

      bereichHinzufuegen: (name) => {
        const n = name.trim();
        if (!n) return;
        aendern((s) => (s.bereiche.includes(n) ? s : { ...s, bereiche: [...s.bereiche, n] }));
      },

      routineUmschalten: (punkt, art) =>
        aendern((s) => {
          const heute = new Date();
          const treffer = abgehakt(s.haken, punkt.id, art, heute);
          if (treffer) return { ...s, haken: s.haken.filter((h) => h !== treffer) };
          const neu: Routinehaken = {
            id: crypto.randomUUID(),
            punktId: punkt.id,
            datum: tagIso(heute),
            minuten: punkt.minuten,
            kategorie: punkt.kategorie,
          };
          return { ...s, haken: [...s.haken, neu] };
        }),
      routinenSetzen: (r) => aendern((s) => ({ ...s, routinen: r })),

      mailAnlegen: (m) =>
        aendern((s) => ({
          ...s,
          mails: [
            {
              ...m,
              id: neueId("mail"),
              status: "offen",
              erledigtAm: null,
              verweis: null,
              quelle: "hand",
              externeId: null,
            },
            ...s.mails,
          ],
        })),
      mailVorschlagSetzen: (id, teil) =>
        aendern((s) => ({
          ...s,
          mails: s.mails.map((m) =>
            m.id === id ? { ...m, vorschlag: { ...m.vorschlag, ...teil } } : m,
          ),
        })),
      mailUebernommen: (id, verweis) =>
        aendern((s) => ({
          ...s,
          mails: s.mails.map((m) =>
            m.id === id
              ? { ...m, status: "uebernommen", erledigtAm: new Date().toISOString(), verweis }
              : m,
          ),
        })),
      mailZuruecknehmen: (id) =>
        aendern((s) => ({
          ...s,
          mails: s.mails.map((m) =>
            m.id === id ? { ...m, status: "offen", erledigtAm: null, verweis: null } : m,
          ),
        })),
      mailLoeschen: (id) => aendern((s) => ({ ...s, mails: s.mails.filter((m) => m.id !== id) })),

      tischSetzen: (schluessel, wahl) =>
        aendern((s) => {
          const tisch = { ...s.tisch };
          if (wahl) tisch[schluessel] = { wahl, am: tagIso(new Date()) };
          else delete tisch[schluessel];
          return { ...s, tisch };
        }),
    };
  }, [stand, rolle, festeRolle, bereit, auf]);

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useCockpit(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useCockpit braucht einen CockpitProvider.");
  return wert;
}
