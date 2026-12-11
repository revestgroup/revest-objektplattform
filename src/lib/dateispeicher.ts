import { DATENQUELLE } from "./db/client";
import { speicherAblegen, speicherLesen, speicherVorhanden } from "./db/dateien";
import { driveDatei } from "./db/drive";
import { fehlertext, meldung } from "./db/meldungen";

/** Modus supabase: Inhalte in Supabase Storage statt im Browser (S4a). */
const IN_SUPABASE = DATENQUELLE === "supabase";

/**
 * Dateiinhalte — im Modus `local` im Browser (IndexedDB), im Modus `supabase`
 * in den Buckets `firma` bzw. `vertraulich` (`db/dateien.ts`). Am Objekt steht weiter nur Name, Ordner
 * und Größe; der Inhalt hängt hier unter der Dokument-ID (bzw.
 * `unterlage:<id>` für Firmenunterlagen).
 *
 * Alles ist fehlertolerant: ohne IndexedDB (privates Fenster, Tests) läuft
 * die Plattform weiter, nur ohne Inhalte.
 */

const DB = "revest.dateien";
const ABLAGE = "dateien";

function oeffnen(): Promise<IDBDatabase | null> {
  return new Promise((fertig) => {
    try {
      if (typeof indexedDB === "undefined") return fertig(null);
      const anfrage = indexedDB.open(DB, 1);
      anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(ABLAGE);
      anfrage.onsuccess = () => fertig(anfrage.result);
      anfrage.onerror = () => fertig(null);
    } catch {
      fertig(null);
    }
  });
}

export async function dateiAblegen(schluessel: string, datei: Blob): Promise<boolean> {
  if (IN_SUPABASE)
    return speicherAblegen(schluessel, datei).catch((e: unknown) => {
      meldung(`Datei nicht hochgeladen — ${fehlertext(e)}`);
      return false;
    });
  const db = await oeffnen();
  if (!db) return false;
  return new Promise((fertig) => {
    try {
      const t = db.transaction(ABLAGE, "readwrite");
      t.objectStore(ABLAGE).put(datei, schluessel);
      t.oncomplete = () => fertig(true);
      t.onerror = () => fertig(false);
    } catch {
      fertig(false);
    }
  });
}

export async function dateiLesen(schluessel: string): Promise<Blob | null> {
  if (IN_SUPABASE) {
    // Scans aus Drive liegen nicht im Speicher: Arbeitsdatei bzw. Archivkopie über die Edge Function.
    const b = await speicherLesen(schluessel);
    if (b || !/^(karte|briefkasten):/.test(schluessel)) return b;
    return driveDatei(schluessel);
  }
  const db = await oeffnen();
  if (!db) return null;
  return new Promise((fertig) => {
    try {
      const anfrage = db.transaction(ABLAGE, "readonly").objectStore(ABLAGE).get(schluessel);
      anfrage.onsuccess = () => fertig((anfrage.result as Blob | undefined) ?? null);
      anfrage.onerror = () => fertig(null);
    } catch {
      fertig(null);
    }
  });
}

/** Welche der Schlüssel einen Inhalt haben — für „liegt nicht im Browser“. */
export async function vorhandene(schluessel: string[]): Promise<Set<string>> {
  if (IN_SUPABASE) return speicherVorhanden(schluessel).catch(() => new Set<string>());
  const da = new Set<string>();
  await Promise.all(
    schluessel.map(async (s) => {
      if (await dateiLesen(s)) da.add(s);
    }),
  );
  return da;
}

/** Datei im neuen Tab öffnen (Vorschau), falls ein Inhalt da ist. */
export async function dateiOeffnen(schluessel: string): Promise<boolean> {
  const b = await dateiLesen(schluessel);
  if (!b) return false;
  window.open(URL.createObjectURL(b), "_blank", "noopener");
  return true;
}

export const unterlagenSchluessel = (id: string) => `unterlage:${id}`;
