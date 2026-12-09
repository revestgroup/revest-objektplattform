/**
 * Ist-Kosten im Browser: Buchungen und „Empfänger → Position“-Regeln.
 *
 * Bis zur Qonto-Anbindung kommen Buchungen von Hand oder als CSV-Export.
 * Später liefert die Anbindung dieselben Buchungen (herkunft „qonto“,
 * `qontoId` eindeutig) — die Oberfläche bleibt. Gelöscht wird nichts
 * Zugeordnetes; „Zuordnung lösen“ setzt die Position zurück.
 */
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  istDieselbeBuchung,
  regelMerken,
  type Buchungsentwurf,
  type Kostenbuchung,
  type Kostenregel,
} from "./kosten";

const SPEICHER = "revest.kosten.v1";

interface Stand {
  buchungen: Kostenbuchung[];
  regeln: Kostenregel[];
}

interface StoreWert extends Stand {
  bereit: boolean;
  buchungAnlegen: (b: Omit<Kostenbuchung, "id">) => void;
  /** CSV-Zeilen übernehmen; Dubletten (Qonto-ID bzw. Datum/Betrag/Empfänger) werden übersprungen. */
  buchungenEinlesen: (
    liste: Buchungsentwurf[],
    vorgabe: Partial<Kostenbuchung>,
  ) => { neu: number; doppelt: number };
  /** Position zuordnen und die Regel „Empfänger → Position“ merken. */
  zuordnen: (id: string, position: string, objektId: string | null) => void;
  zuordnungLoesen: (id: string) => void;
  /** Nur nicht zugeordnete Buchungen (Fehleingabe). */
  buchungEntfernen: (id: string) => void;
}

const Kontext = createContext<StoreWert | null>(null);

let zaehler = Date.now();
const neueId = (p: string) => `${p}-${(++zaehler).toString(36)}`;

export function KostenProvider({ children }: { children: ReactNode }) {
  const [stand, setStand] = useState<Stand>({ buchungen: [], regeln: [] });
  const [bereit, setBereit] = useState(false);

  useEffect(() => {
    try {
      const roh = localStorage.getItem(SPEICHER);
      if (roh) setStand({ buchungen: [], regeln: [], ...(JSON.parse(roh) as Partial<Stand>) });
    } catch {
      // Beschädigter Stand: leer anfangen.
    }
    setBereit(true);
  }, []);

  useEffect(() => {
    if (!bereit) return;
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(stand));
    } catch {
      // Speicher voll oder gesperrt — die Sitzung läuft trotzdem weiter.
    }
  }, [stand, bereit]);

  const wert = useMemo<StoreWert>(
    () => ({
      ...stand,
      bereit,
      buchungAnlegen: (b) =>
        setStand((s) => ({ ...s, buchungen: [{ ...b, id: neueId("bu") }, ...s.buchungen] })),
      buchungenEinlesen: (liste, vorgabe) => {
        let neu = 0;
        let doppelt = 0;
        const vorhanden = [...stand.buchungen];
        const dazu: Kostenbuchung[] = [];
        for (const e of liste) {
          if ([...vorhanden, ...dazu].some((b) => istDieselbeBuchung(b, e))) {
            doppelt++;
            continue;
          }
          dazu.push({
            gesellschaftId: null,
            objektId: null,
            kalkPosition: null,
            zugeordnetAm: null,
            ...e,
            ...vorgabe,
            id: neueId("bu"),
          });
          neu++;
        }
        if (dazu.length) setStand((s) => ({ ...s, buchungen: [...dazu, ...s.buchungen] }));
        return { neu, doppelt };
      },
      zuordnen: (id, position, objektId) =>
        setStand((s) => {
          const b = s.buchungen.find((x) => x.id === id);
          if (!b) return s;
          return {
            buchungen: s.buchungen.map((x) =>
              x.id === id
                ? {
                    ...x,
                    kalkPosition: position,
                    objektId: objektId ?? x.objektId,
                    zugeordnetAm: new Date().toISOString(),
                  }
                : x,
            ),
            regeln: regelMerken(s.regeln, b.empfaenger, position, () => neueId("kr")),
          };
        }),
      zuordnungLoesen: (id) =>
        setStand((s) => ({
          ...s,
          buchungen: s.buchungen.map((x) =>
            x.id === id ? { ...x, kalkPosition: null, zugeordnetAm: null } : x,
          ),
        })),
      buchungEntfernen: (id) =>
        setStand((s) => ({
          ...s,
          buchungen: s.buchungen.filter((x) => x.id !== id || x.kalkPosition !== null),
        })),
    }),
    [stand, bereit],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useKosten(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useKosten braucht einen KostenProvider.");
  return wert;
}
