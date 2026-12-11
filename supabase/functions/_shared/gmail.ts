/**
 * Gmail API für das Postfach info@ (OAuth, nur `gmail.send`).
 * Client-ID/Secret kommen aus den Function-Secrets (`GOOGLE_OAUTH_CLIENT_ID`,
 * `GOOGLE_OAUTH_CLIENT_SECRET`), das Refresh-Token aus dem Vault — nie ins Frontend.
 */
import { datenbank } from "./zugang.ts";

export const POSTFACH = "info@revest-projekt.de";
export const SCOPE_SENDEN = "https://www.googleapis.com/auth/gmail.send";

export class Postfachfehler extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

export function clientDaten(): { id: string; secret: string } {
  const id = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
  const secret = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");
  if (!id || !secret) throw new Postfachfehler("Google-Anmeldung ist nicht eingerichtet.", 500);
  return { id, secret };
}

/** Frisches Zugriffstoken aus dem Refresh-Token im Vault. */
export async function zugriffstoken(): Promise<string> {
  const { data, error } = await datenbank().rpc("postfach_token_lesen");
  if (error) throw new Postfachfehler(`Postfach: ${error.message}`, 500);
  const refresh = data as string | null;
  if (!refresh)
    throw new Postfachfehler("Postfach info@ ist nicht verbunden (Einstellungen → Postfach).", 409);
  const { id, secret } = clientDaten();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secret,
      refresh_token: refresh,
      grant_type: "refresh_token",
    }),
  });
  const j = (await r.json()) as { access_token?: string; error?: string };
  if (!r.ok || !j.access_token)
    throw new Postfachfehler(
      j.error === "invalid_grant"
        ? "Die Verbindung zu info@ ist abgelaufen oder wurde widerrufen — bitte neu verbinden."
        : `Google: ${j.error ?? r.status}`,
      409,
    );
  return j.access_token;
}

/* ------------------------------------------------------------------ */
/* MIME                                                                 */
/* ------------------------------------------------------------------ */

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const utf8 = (t: string) => b64(new TextEncoder().encode(t));
/** Kopfzeile nach RFC 2047, wenn nötig. */
const kopf = (t: string) => (/^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${utf8(t)}?=`);
const zeilen = (t: string) => t.replace(/.{1,76}/g, "$&\r\n");

export interface Mail {
  an: string;
  betreff: string;
  text: string;
  anhang?: { name: string; typ: string; inhalt: Uint8Array };
}

export function mimeBauen(m: Mail, von = POSTFACH): string {
  const grenze = `revest-${crypto.randomUUID()}`;
  const teile = [
    `From: REVEST Plattform <${von}>`,
    `To: ${m.an}`,
    `Subject: ${kopf(m.betreff)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${grenze}"`,
    "",
    `--${grenze}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    zeilen(utf8(m.text)),
  ];
  if (m.anhang) {
    const name = m.anhang.name.replace(/"/g, "");
    teile.push(
      `--${grenze}`,
      `Content-Type: ${m.anhang.typ || "application/octet-stream"}; name="${kopf(name)}"`,
      `Content-Disposition: attachment; filename="${kopf(name)}"`,
      "Content-Transfer-Encoding: base64",
      "",
      zeilen(b64(m.anhang.inhalt)),
    );
  }
  teile.push(`--${grenze}--`, "");
  return teile.join("\r\n");
}

/** Sendet als info@. Gibt die Gmail-Nachrichten-ID zurück. */
export async function senden(m: Mail): Promise<string> {
  const token = await zugriffstoken();
  const roh = b64(new TextEncoder().encode(mimeBauen(m)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: roh }),
  });
  const j = (await r.json()) as { id?: string; error?: { message?: string } };
  if (!r.ok || !j.id) throw new Postfachfehler(`Gmail: ${j.error?.message ?? r.status}`);
  return j.id;
}
