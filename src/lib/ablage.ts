/**
 * Ablageplan bei „Gekauft“ (VEREINFACHUNG 9): Drive-Ordner `JJJJ-MM_Ort_Straße Nr`,
 * verknüpfte Dateien in den Zielordner ihres Checklistenpunkts und nach
 * Konvention benannt, unverknüpfte nach Stichwort (sonst „Unterlagen zum Objekt“).
 *
 * Heute sortiert die Plattform die Dateien damit nur in ihre Ordner um und
 * merkt sich den Namen (`zielName`). Verschieben und Umbenennen im Drive
 * kommt mit der Drive-Anbindung (Stufe 2) — sie liest genau diesen Plan.
 */
import {
  driveOrdnerName,
  ordnerVorschlag,
  UNSORTIERT,
  type Dokument,
  type Objekt,
} from "./objekte";
import { ABLAGEZIEL, dateienFuer, datumAusName, grundbuchstand, verknuepfungen } from "./pruefung";

export interface Ablageschritt {
  dokument: Dokument;
  /** Checklistenpunkt, falls verknüpft. */
  unterlage: string | null;
  ordner: string;
  neuerName: string;
}

function endung(name: string): string {
  const m = name.match(/\.([a-z0-9]{2,5})$/i);
  return m ? `.${m[1].toLowerCase()}` : "";
}

export function ablageplan(
  o: Objekt,
  kuerzel?: string | null,
): { driveOrdner: string; schritte: Ablageschritt[] } {
  const verknuepft = verknuepfungen(o);
  const gb = grundbuchstand(o).datum;
  const schritte = o.dokumente.map((d) => {
    const u = verknuepft[d.id] ?? null;
    const ziel = u ? ABLAGEZIEL[u] : undefined;
    if (ziel) {
      // Mehrere Dateien je Punkt (N6): Datum aus dem Namen, sonst laufende Nummer.
      const gruppe = dateienFuer(o, u!);
      const j = gruppe.findIndex((x) => x.id === d.id);
      const datum =
        gruppe.length > 1
          ? `_${datumAusName(d.name) ?? j + 1}`
          : u === "grundbuch" && gb
            ? `_${gb}`
            : "";
      return {
        dokument: d,
        unterlage: u,
        ordner: ziel.ordner,
        neuerName: `${ziel.name}${datum}${endung(d.name)}`,
      };
    }
    // Schon einsortierte Dateien bleiben, wo sie sind.
    const ordner = d.ordner === UNSORTIERT ? ordnerVorschlag(d.name) : d.ordner;
    return { dokument: d, unterlage: null, ordner, neuerName: d.name };
  });
  return { driveOrdner: driveOrdnerName(o, kuerzel), schritte };
}

/** Plan anwenden: Ordner setzen, Zielname merken. Gibt das Objekt unverändert zurück, wenn nichts zu tun ist. */
export function ablageAnwenden(o: Objekt): Objekt {
  const { schritte } = ablageplan(o);
  let geaendert = false;
  const dokumente = o.dokumente.map((d) => {
    const s = schritte.find((x) => x.dokument.id === d.id)!;
    if (d.ordner === s.ordner && d.zielName === s.neuerName) return d;
    geaendert = true;
    return { ...d, ordner: s.ordner, zielName: s.neuerName };
  });
  return geaendert ? { ...o, dokumente } : o;
}
