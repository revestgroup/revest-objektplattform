/**
 * Spiegel (S4): Die Speicher behalten ihre Logik im React-State; im Modus
 * `supabase` vergleicht der Spiegel nach jeder Änderung den neuen Stand mit dem
 * zuletzt geschriebenen und schreibt nur, was sich geändert hat. Entfernte
 * Einträge werden in der Datenbank archiviert (`archiviert_am`), nie gelöscht.
 *
 * Schreiben läuft nacheinander (Warteschlange), damit sich zwei schnelle
 * Änderungen nicht überholen. Schlägt es fehl, erscheint eine Meldung und der
 * Stand gilt als nicht geschrieben — beim nächsten Mal wird es erneut versucht.
 */
import { useEffect, useRef } from "react";

import { fehlertext, meldung } from "./meldungen";

const WARTEN_MS = 400;

export interface Unterschied<T> {
  geaendert: T[];
  entfernt: string[];
  stand: Map<string, string>;
}

/** Reiner Vergleich — für Tests und den Hook. */
export function unterschied<T extends { id: string }>(
  vorher: Map<string, string>,
  liste: T[],
  abdruck: (x: T) => string = (x) => JSON.stringify(x),
): Unterschied<T> {
  const stand = new Map<string, string>();
  const geaendert: T[] = [];
  for (const x of liste) {
    const a = abdruck(x);
    stand.set(x.id, a);
    if (vorher.get(x.id) !== a) geaendert.push(x);
  }
  const entfernt = [...vorher.keys()].filter((id) => !stand.has(id));
  return { geaendert, entfernt, stand };
}

export function abdruckVon<T extends { id: string }>(
  liste: T[],
  abdruck: (x: T) => string = (x) => JSON.stringify(x),
): Map<string, string> {
  return new Map(liste.map((x) => [x.id, abdruck(x)]));
}

export interface Spiegel<T extends { id: string }> {
  /** Nach dem Laden aus der Datenbank: dieser Stand ist schon geschrieben. */
  basis: (liste: T[]) => void;
}

/**
 * Hält `liste` mit der Datenbank gleich. `aktiv` = Modus supabase und
 * geladen; vorher wird nichts geschrieben.
 */
export function useSpiegel<T extends { id: string }>(
  name: string,
  aktiv: boolean,
  liste: T[],
  schreiben: (u: { geaendert: T[]; entfernt: string[] }) => Promise<void>,
  abdruck?: (x: T) => string,
): Spiegel<T> {
  const stand = useRef<Map<string, string> | null>(null);
  const kette = useRef<Promise<void>>(Promise.resolve());
  const schreibenRef = useRef(schreiben);
  schreibenRef.current = schreiben;
  const abdruckRef = useRef(abdruck);
  abdruckRef.current = abdruck;

  const listeRef = useRef(liste);
  listeRef.current = liste;

  useEffect(() => {
    if (!aktiv || !stand.current) return;
    // Kurz sammeln (Tippen im Titel), dann einmal schreiben.
    const t = setTimeout(() => abgleichenRef.current(), WARTEN_MS);
    return () => clearTimeout(t);
  }, [aktiv, liste]);

  // Beim Verlassen der Seite nicht auf den Takt warten.
  useEffect(() => {
    if (!aktiv) return;
    const jetzt = () => abgleichenRef.current();
    window.addEventListener("pagehide", jetzt);
    return () => window.removeEventListener("pagehide", jetzt);
  }, [aktiv]);

  function abgleichen() {
    if (!stand.current) return;
    const u = unterschied(stand.current, listeRef.current, abdruckRef.current);
    if (u.geaendert.length === 0 && u.entfernt.length === 0) return;
    const vorher = stand.current;
    stand.current = u.stand;
    kette.current = kette.current
      .then(() => schreibenRef.current({ geaendert: u.geaendert, entfernt: u.entfernt }))
      .catch((e: unknown) => {
        // Nicht geschrieben: alter Abdruck für diese Einträge, damit es beim nächsten Mal erneut versucht wird.
        const zurueck = new Map(stand.current ?? []);
        for (const x of u.geaendert) {
          const alt = vorher.get(x.id);
          if (alt === undefined) zurueck.delete(x.id);
          else zurueck.set(x.id, alt);
        }
        for (const id of u.entfernt) zurueck.set(id, vorher.get(id) ?? "");
        stand.current = zurueck;
        meldung(`${name}: nicht gespeichert — ${fehlertext(e)}`);
      });
  }
  const abgleichenRef = useRef(abgleichen);
  abgleichenRef.current = abgleichen;

  return {
    basis: (l) => {
      stand.current = abdruckVon(l, abdruckRef.current);
    },
  };
}
