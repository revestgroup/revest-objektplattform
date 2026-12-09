/**
 * Spiegel (S4): Die Speicher behalten ihre Logik im React-State; im Modus
 * `supabase` vergleicht der Spiegel nach jeder Änderung den neuen Stand mit dem
 * zuletzt geschriebenen und schreibt nur, was sich geändert hat. Entfernte
 * Einträge werden in der Datenbank archiviert (`archiviert_am`), nie gelöscht.
 *
 * Schreiben läuft nacheinander (Warteschlange), damit sich zwei schnelle
 * Änderungen nicht überholen. Schlägt es fehl, erscheint eine Meldung und der
 * Stand gilt als nicht geschrieben. Erneut versucht wird bei der nächsten
 * Änderung, sobald der Browser wieder online ist, und alle 15 Sekunden; klappt
 * es, verschwindet die Fehlermeldung und ein Hinweis bestätigt das Speichern.
 * Solange etwas offen ist, warnt der Browser vor dem Schließen der Seite.
 */
import { useEffect, useRef } from "react";

import { fehlertext, meldung, meldungWegMitAnfang } from "./meldungen";

const WARTEN_MS = 400;
const ERNEUT_MS = 15_000;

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
  /** Von anderswo angelegt (z. B. drive-abholen): diese Einträge stehen schon in der Datenbank. */
  dazu: (liste: T[]) => void;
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

  // Beim Verlassen der Seite nicht auf den Takt warten; wieder online → gleich erneut versuchen.
  useEffect(() => {
    if (!aktiv) return;
    const jetzt = () => abgleichenRef.current();
    const warnen = (e: BeforeUnloadEvent) => {
      if (!fehlgeschlagen.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("pagehide", jetzt);
    window.addEventListener("online", jetzt);
    window.addEventListener("beforeunload", warnen);
    return () => {
      window.removeEventListener("pagehide", jetzt);
      window.removeEventListener("online", jetzt);
      window.removeEventListener("beforeunload", warnen);
    };
  }, [aktiv]);

  // Solange etwas nicht gespeichert ist: regelmäßig erneut versuchen.
  const fehlgeschlagen = useRef(false);
  const erneut = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (erneut.current) clearTimeout(erneut.current);
    },
    [],
  );

  function abgleichen() {
    if (!stand.current) return;
    const u = unterschied(stand.current, listeRef.current, abdruckRef.current);
    if (u.geaendert.length === 0 && u.entfernt.length === 0) return;
    const vorher = stand.current;
    stand.current = u.stand;
    kette.current = kette.current
      .then(() => schreibenRef.current({ geaendert: u.geaendert, entfernt: u.entfernt }))
      .then(() => {
        if (!fehlgeschlagen.current) return;
        fehlgeschlagen.current = false;
        meldungWegMitAnfang(`${name}: nicht gespeichert`);
        meldung(`${name}: nachträglich gespeichert.`, "hinweis");
      })
      .catch((e: unknown) => {
        fehlgeschlagen.current = true;
        if (erneut.current) clearTimeout(erneut.current);
        erneut.current = setTimeout(() => abgleichenRef.current(), ERNEUT_MS);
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
    dazu: (l) => {
      if (!stand.current) return;
      for (const [id, a] of abdruckVon(l, abdruckRef.current)) stand.current.set(id, a);
    },
  };
}
