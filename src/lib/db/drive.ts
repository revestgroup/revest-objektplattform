/**
 * Drive-Anbindung (Auftrag Drive) aus Sicht des Frontends: alles läuft über die
 * Edge Functions `drive` und `drive-abholen` — der Schlüssel des Dienstkontos
 * liegt nur dort. Hier stehen nur Aufrufe mit dem Token des angemeldeten Nutzers.
 */
import { DATENQUELLE, supabase, supabaseKonfiguration } from "./client";

export interface DriveOrdner {
  id: string;
  name: string;
}

export interface DriveLauf {
  id: string;
  ausgeloest: "zeitjob" | "hand";
  gestartetAm: string;
  beendetAm: string | null;
  neu: number;
  fehler: string | null;
}

export class DriveAntwortFehler extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string | null,
  ) {
    super(message);
  }
}

/** Drive gibt es nur im Modus supabase. */
export const DRIVE_MOEGLICH = DATENQUELLE === "supabase";

export async function aufruf(
  funktion: "drive" | "drive-abholen" | "google-oauth" | "beleg-senden",
  eingabe: object,
): Promise<Response> {
  const konfig = supabaseKonfiguration();
  if (!DRIVE_MOEGLICH || !konfig)
    throw new DriveAntwortFehler("Drive gibt es nur mit Supabase.", 0, null);
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new DriveAntwortFehler("Nicht angemeldet.", 401, null);
  let antwort: Response;
  try {
    antwort = await fetch(`${konfig.url}/functions/v1/${funktion}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: konfig.schluessel,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(eingabe),
    });
  } catch {
    throw new DriveAntwortFehler("Drive nicht erreichbar (Netz).", 0, null);
  }
  if (!antwort.ok) {
    const j = (await antwort.json().catch(() => null)) as { fehler?: string; code?: string } | null;
    throw new DriveAntwortFehler(
      j?.fehler ?? `Drive antwortet mit ${antwort.status}.`,
      antwort.status,
      j?.code ?? null,
    );
  }
  return antwort;
}

async function alsJson<T>(eingabe: object): Promise<T> {
  return (await (await aufruf("drive", eingabe)).json()) as T;
}

export const driveAblagen = () =>
  alsJson<{ ablagen: DriveOrdner[] }>({ aktion: "ablagen" }).then((j) => j.ablagen);

export const driveOrdner = (id: string, gesellschaftId: string | null) =>
  alsJson<{ ordner: DriveOrdner; unterordner: DriveOrdner[] }>({
    aktion: "ordner",
    id,
    gesellschaftId,
  });

export const driveOrdnerInfo = (link: string) =>
  alsJson<{ id: string; name: string | null; ablage: string | null }>({
    aktion: "ordnerInfo",
    link,
  });

/** Inhalt einer Karte (`karte:<id>`) oder eines Briefkasten-Eintrags (`briefkasten:<id>`). */
export async function driveDatei(schluessel: string): Promise<Blob | null> {
  if (!DRIVE_MOEGLICH) return null;
  try {
    return await (await aufruf("drive", { aktion: "datei", schluessel })).blob();
  } catch {
    return null;
  }
}

export interface Abgelegt {
  link: string;
  ordnerLink: string;
  pfad: string;
  name: string;
}

export const driveAblegen = (
  eingabe:
    | { karteId: string; ziel: "qonto"; gesellschaftId: string | null; name?: string }
    | {
        karteId: string;
        ziel: "ablage";
        gesellschaftId: string | null;
        /** Im Baum gewählt; sonst wird `pfad` unter der Firmen-Ablage gesucht bzw. angelegt. */
        ordnerId?: string | null;
        pfad: string;
        name: string;
      }
    | { karteId: string; ziel: "projekt"; objektId: string; pfad: string; name: string },
) => alsJson<Abgelegt>({ aktion: "ablegen", ...eingabe });

export const driveProjektordner = (
  eingabe:
    | { objektId: string; name: string; struktur: string[]; gesellschaftId?: string | null }
    | { objektId: string; link: string },
) =>
  alsJson<{ id: string; url: string; name?: string; neu: boolean }>({
    aktion: "projektordner",
    ...eingabe,
  });

export async function jetztAbholen(): Promise<{ neu: number; uebersprungen?: boolean }> {
  return (await (await aufruf("drive-abholen", { ausgeloest: "hand" })).json()) as {
    neu: number;
  };
}

export async function letzterLauf(): Promise<DriveLauf | null> {
  const { data, error } = await supabase()
    .from("drive_laeufe")
    .select("id, ausgeloest, gestartet_am, beendet_am, neu, fehler")
    .order("gestartet_am", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: data.id,
    ausgeloest: data.ausgeloest as DriveLauf["ausgeloest"],
    gestartetAm: data.gestartet_am,
    beendetAm: data.beendet_am,
    neu: data.neu,
    fehler: data.fehler,
  };
}

/** „vor 2 Min.“ */
export function vorWieviel(iso: string, jetzt = Date.now()): string {
  const min = Math.max(0, Math.round((jetzt - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  return `vor ${Math.round(std / 24)} Tagen`;
}
