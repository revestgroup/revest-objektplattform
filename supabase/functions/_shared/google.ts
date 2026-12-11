/**
 * Google Drive über das Dienstkonto. Der Schlüssel liegt nur als Supabase-Secret
 * `GOOGLE_SA_KEY` vor (JSON des Dienstkontos) und verlässt die Edge Function nie.
 * Alle Aufrufe mit supportsAllDrives — die Ablagen sind geteilte Ablagen.
 */
import { ORDNER_MIME, qWert } from "./drivelogik.ts";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

interface Schluessel {
  client_email: string;
  private_key: string;
}

let zwischen: { token: string; bis: number } | null = null;

function base64url(daten: ArrayBuffer | Uint8Array | string): string {
  const bytes =
    typeof daten === "string"
      ? new TextEncoder().encode(daten)
      : daten instanceof Uint8Array
        ? daten
        : new Uint8Array(daten);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function schluesselLesen(): Schluessel {
  const roh = Deno.env.get("GOOGLE_SA_KEY");
  if (!roh)
    throw new DriveFehler("Drive ist nicht eingerichtet (Secret GOOGLE_SA_KEY fehlt).", 503);
  try {
    const k = JSON.parse(roh) as Schluessel;
    if (!k.client_email || !k.private_key) throw new Error();
    return k;
  } catch {
    throw new DriveFehler("Secret GOOGLE_SA_KEY ist kein gültiger Dienstkonto-Schlüssel.", 503);
  }
}

export class DriveFehler extends Error {
  constructor(
    message: string,
    public status = 502,
    /** Status, den Google selbst geantwortet hat (403 = keine Berechtigung). */
    public googleStatus?: number,
  ) {
    super(message);
  }
}

/** Zugriffstoken (1 h), zwischengespeichert solange die Funktion warm ist. */
export async function googleToken(): Promise<string> {
  if (zwischen && zwischen.bis > Date.now() + 60_000) return zwischen.token;
  const k = schluesselLesen();
  const jetzt = Math.floor(Date.now() / 1000);
  const kopf = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const inhalt = base64url(
    JSON.stringify({
      iss: k.client_email,
      scope: "https://www.googleapis.com/auth/drive",
      aud: "https://oauth2.googleapis.com/token",
      iat: jetzt,
      exp: jetzt + 3600,
    }),
  );
  const pem = k.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const schl = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signatur = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    schl,
    new TextEncoder().encode(`${kopf}.${inhalt}`),
  );
  const antwort = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${kopf}.${inhalt}.${base64url(signatur)}`,
    }),
  });
  if (!antwort.ok) throw new DriveFehler(`Google-Anmeldung fehlgeschlagen (${antwort.status}).`);
  const j = (await antwort.json()) as { access_token: string; expires_in: number };
  zwischen = { token: j.access_token, bis: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

export interface DriveDatei {
  id: string;
  name: string;
  mimeType: string;
  createdTime?: string;
  size?: string;
  parents?: string[];
  driveId?: string;
  webViewLink?: string;
  /** MD5 des Inhalts (nur bei hochgeladenen Dateien, nicht bei Google-Dokumenten). */
  md5Checksum?: string;
}

const FELDER = "id,name,mimeType,createdTime,size,parents,driveId,webViewLink,md5Checksum";

async function drive<T>(pfad: string, init: RequestInit = {}, basis = API): Promise<T> {
  const token = await googleToken();
  const url = `${basis}${pfad}${pfad.includes("?") ? "&" : "?"}supportsAllDrives=true`;
  const antwort = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  if (!antwort.ok) {
    const text = await antwort.text().catch(() => "");
    const grund = text.match(/"message":\s*"([^"]+)"/)?.[1] ?? antwort.statusText;
    throw new DriveFehler(
      `Drive ${antwort.status}: ${grund}`,
      antwort.status === 404 ? 404 : 502,
      antwort.status,
    );
  }
  return (await antwort.json()) as T;
}

/** Inhalt eines Ordners (nicht im Papierkorb), alle Seiten. */
export async function auflisten(ordnerId: string, nurOrdner = false): Promise<DriveDatei[]> {
  const alle: DriveDatei[] = [];
  let seite: string | undefined;
  const q = `'${qWert(ordnerId)}' in parents and trashed = false${
    nurOrdner ? ` and mimeType = '${ORDNER_MIME}'` : ""
  }`;
  do {
    const p = new URLSearchParams({
      q,
      fields: `nextPageToken,files(${FELDER})`,
      pageSize: "200",
      includeItemsFromAllDrives: "true",
      corpora: "allDrives",
      orderBy: "name",
      ...(seite ? { pageToken: seite } : {}),
    });
    const j = await drive<{ files: DriveDatei[]; nextPageToken?: string }>(`/files?${p}`);
    alle.push(...j.files);
    seite = j.nextPageToken;
  } while (seite);
  return alle;
}

export function dateiInfo(id: string): Promise<DriveDatei> {
  return drive<DriveDatei>(`/files/${encodeURIComponent(id)}?fields=${FELDER}`);
}

export async function ablageName(driveId: string): Promise<string | null> {
  try {
    const j = await drive<{ name: string }>(`/drives/${encodeURIComponent(driveId)}?fields=name`);
    return j.name;
  } catch {
    return null;
  }
}

/** Geteilte Ablagen, die das Dienstkonto sieht (Einstieg im Ordner-Picker). */
export async function ablagenListe(): Promise<{ id: string; name: string }[]> {
  const j = await drive<{ drives: { id: string; name: string }[] }>(
    `/drives?pageSize=100&fields=drives(id,name)`,
  );
  return j.drives ?? [];
}

export async function herunterladen(id: string): Promise<Response> {
  const token = await googleToken();
  const antwort = await fetch(
    `${API}/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!antwort.ok) throw new DriveFehler(`Drive ${antwort.status}: Datei nicht lesbar.`);
  return antwort;
}

/** Unterordner mit genau diesem Namen (oder null). */
export async function ordnerFinden(elternId: string, name: string): Promise<string | null> {
  const p = new URLSearchParams({
    q: `'${qWert(elternId)}' in parents and trashed = false and mimeType = '${ORDNER_MIME}' and name = '${qWert(name)}'`,
    fields: "files(id)",
    includeItemsFromAllDrives: "true",
    corpora: "allDrives",
  });
  const j = await drive<{ files: { id: string }[] }>(`/files?${p}`);
  return j.files[0]?.id ?? null;
}

/** Unterordner mit genau diesem Namen finden oder anlegen. */
export async function ordnerSichern(elternId: string, name: string): Promise<string> {
  const da = await ordnerFinden(elternId, name);
  if (da) return da;
  const neu = await drive<{ id: string }>(`/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: ORDNER_MIME, parents: [elternId] }),
  });
  return neu.id;
}

/** Datei mit genau diesem Namen im Ordner (für idempotentes Kopieren). */
export async function dateiMitNamen(elternId: string, name: string): Promise<string | null> {
  const p = new URLSearchParams({
    q: `'${qWert(elternId)}' in parents and trashed = false and name = '${qWert(name)}'`,
    fields: "files(id)",
    includeItemsFromAllDrives: "true",
    corpora: "allDrives",
  });
  const j = await drive<{ files: { id: string }[] }>(`/files?${p}`);
  return j.files[0]?.id ?? null;
}

export function kopieren(id: string, elternId: string, name: string): Promise<DriveDatei> {
  return drive<DriveDatei>(`/files/${encodeURIComponent(id)}/copy?fields=${FELDER}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, parents: [elternId] }),
  });
}

/** Verschieben (alle bisherigen Eltern weg) und dabei umbenennen. */
export async function verschieben(id: string, zielId: string, name?: string): Promise<DriveDatei> {
  const vorher = await dateiInfo(id);
  const weg = (vorher.parents ?? []).filter((p) => p !== zielId).join(",");
  const p = new URLSearchParams({ addParents: zielId, fields: FELDER });
  if (weg) p.set("removeParents", weg);
  return drive<DriveDatei>(`/files/${encodeURIComponent(id)}?${p}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(name ? { name } : {}),
  });
}

/**
 * Ablegen: verschieben, und wo Drive das zwischen zwei geteilten Ablagen nicht
 * erlaubt (Mitbearbeiter im Ziel), unter neuem Namen ins Ziel kopieren und die
 * Arbeitsdatei in den Papierkorb legen (30 Tage wiederherstellbar; das Original
 * liegt ohnehin im Originalarchiv).
 */
export async function ablegenInOrdner(
  id: string,
  zielId: string,
  name: string,
): Promise<DriveDatei & { kopiert: boolean }> {
  try {
    return { ...(await verschieben(id, zielId, name)), kopiert: false };
  } catch (e) {
    if (!(e instanceof DriveFehler) || e.googleStatus !== 403) throw e;
    const neu = (await dateiMitNamen(zielId, name))
      ? await dateiInfo((await dateiMitNamen(zielId, name))!)
      : await kopieren(id, zielId, name);
    await drive(`/files/${encodeURIComponent(id)}?fields=id`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    });
    return { ...neu, kopiert: true };
  }
}

export const _intern = { UPLOAD };
