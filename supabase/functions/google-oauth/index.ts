/**
 * Q0 · Postfach info@ verbinden (Gmail API, OAuth, nur `gmail.send`).
 *
 * POST {aktion:"start", rueckkehr}  (nur GF) → Google-Anmeldeadresse
 * GET  ?code&state                   ← Google leitet nach der Zustimmung hierher zurück
 * POST {aktion:"trennen"}            (nur GF) → Token bei Google widerrufen, im Vault löschen
 *
 * Nur info@revest-projekt.de wird angenommen. Das Refresh-Token geht in den Vault,
 * nie ans Frontend. `verify_jwt = false`, weil Google ohne Anmeldung zurückleitet —
 * „start“ und „trennen“ prüfen den Aufrufer selbst, der Rückweg über den signierten `state`.
 */
import { POSTFACH, Postfachfehler, SCOPE_SENDEN, clientDaten } from "../_shared/gmail.ts";
import { CORS, aufruferPruefen, datenbank, fehlerAntwort, json } from "../_shared/zugang.ts";

const EIGENE_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-oauth`;
const GUELTIG_MS = 10 * 60 * 1000;

/** Wohin nach der Anmeldung zurück — nur bekannte App-Adressen (sonst offene Weiterleitung). */
export function rueckkehrErlaubt(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"))
    return true;
  if (u.protocol !== "https:") return false;
  const extra = (Deno.env.get("APP_ORIGINS") ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  return (
    u.hostname === "app.revest-projekt.de" ||
    u.hostname === "revest-plattform.pages.dev" ||
    u.hostname.endsWith(".revest-plattform.pages.dev") ||
    extra.includes(u.origin)
  );
}

async function hmac(text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(clientDaten().secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

const b64url = (t: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(t)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const vonB64url = (t: string) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
  );

interface Zustand {
  rueckkehr: string;
  nutzer: string;
  bis: number;
}

async function zustandBauen(z: Zustand): Promise<string> {
  const teil = b64url(JSON.stringify(z));
  return `${teil}.${await hmac(teil)}`;
}

async function zustandPruefen(state: string): Promise<Zustand> {
  const [teil, sig] = state.split(".");
  if (!teil || !sig || sig !== (await hmac(teil)))
    throw new Postfachfehler("Ungültige Rückmeldung.", 400);
  const z = JSON.parse(vonB64url(teil)) as Zustand;
  if (Date.now() > z.bis)
    throw new Postfachfehler("Anmeldung abgelaufen — bitte neu starten.", 400);
  if (!rueckkehrErlaubt(z.rueckkehr)) throw new Postfachfehler("Unbekannte Rückkehradresse.", 400);
  return z;
}

function zurueck(rueckkehr: string, ergebnis: string): Response {
  const u = new URL(rueckkehr);
  u.searchParams.set("postfach", ergebnis);
  return new Response(null, { status: 302, headers: { Location: u.toString() } });
}

async function rueckweg(url: URL): Promise<Response> {
  const state = url.searchParams.get("state") ?? "";
  const z = await zustandPruefen(state);
  const fehler = url.searchParams.get("error");
  if (fehler) return zurueck(z.rueckkehr, fehler === "access_denied" ? "abgebrochen" : "fehler");
  const code = url.searchParams.get("code");
  if (!code) return zurueck(z.rueckkehr, "fehler");

  const { id, secret } = clientDaten();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: id,
      client_secret: secret,
      redirect_uri: EIGENE_URL,
      grant_type: "authorization_code",
    }),
  });
  const t = (await r.json()) as {
    refresh_token?: string;
    id_token?: string;
    scope?: string;
    access_token?: string;
  };
  if (!r.ok || !t.id_token) return zurueck(z.rueckkehr, "fehler");
  // Das id_token kommt direkt vom Token-Endpunkt (TLS) — der Inhalt genügt hier.
  const daten = JSON.parse(vonB64url(t.id_token.split(".")[1])) as {
    email?: string;
    email_verified?: boolean;
  };
  const adresse = (daten.email ?? "").toLowerCase();
  if (adresse !== POSTFACH || !daten.email_verified) {
    // Falsches Konto: Zugriff sofort wieder abgeben, nichts speichern.
    if (t.access_token)
      await fetch(`https://oauth2.googleapis.com/revoke?token=${t.access_token}`, {
        method: "POST",
      }).catch(() => {});
    return zurueck(z.rueckkehr, "falsches_konto");
  }
  if (!(t.scope ?? "").split(" ").includes(SCOPE_SENDEN))
    return zurueck(z.rueckkehr, "ohne_senderecht");
  if (!t.refresh_token) return zurueck(z.rueckkehr, "fehler");

  const db = datenbank();
  const s = await db.rpc("postfach_token_setzen", { p_token: t.refresh_token });
  if (s.error) return zurueck(z.rueckkehr, "fehler");
  const { data: prof } = await db
    .from("profile")
    .select("name, email")
    .eq("id", z.nutzer)
    .maybeSingle();
  const zeile = {
    id: "info",
    adresse: POSTFACH,
    scope: t.scope ?? SCOPE_SENDEN,
    verbunden_am: new Date().toISOString(),
    verbunden_von:
      (prof as { name?: string | null; email?: string } | null)?.name ??
      (prof as { email?: string } | null)?.email ??
      null,
    getrennt_am: null,
  };
  const u = await db.from("postfach_verbindung").upsert(zeile);
  if (u.error) return zurueck(z.rueckkehr, "fehler");
  return zurueck(z.rueckkehr, "verbunden");
}

async function trennen(): Promise<Response> {
  const db = datenbank();
  const { data } = await db.rpc("postfach_token_lesen");
  if (data)
    await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data as string)}`,
      {
        method: "POST",
      },
    ).catch(() => {});
  const l = await db.rpc("postfach_token_loeschen");
  if (l.error) throw new Postfachfehler(`Trennen: ${l.error.message}`, 500);
  await db
    .from("postfach_verbindung")
    .update({ getrennt_am: new Date().toISOString() })
    .eq("id", "info");
  return json({ getrennt: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.method === "GET") return await rueckweg(new URL(req.url));
    const wer = await aufruferPruefen(req);
    if (!wer.istGf)
      throw new Postfachfehler("Nur die Geschäftsführung verbindet das Postfach.", 403);
    const e = (await req.json().catch(() => ({}))) as { aktion?: string; rueckkehr?: string };
    if (e.aktion === "trennen") return await trennen();
    if (e.aktion !== "start") throw new Postfachfehler("Unbekannte Aktion.", 400);
    if (!e.rueckkehr || !rueckkehrErlaubt(e.rueckkehr))
      throw new Postfachfehler("Unbekannte Rückkehradresse.", 400);
    const state = await zustandBauen({
      rueckkehr: e.rueckkehr,
      nutzer: wer.nutzerId!,
      bis: Date.now() + GUELTIG_MS,
    });
    const p = new URLSearchParams({
      client_id: clientDaten().id,
      redirect_uri: EIGENE_URL,
      response_type: "code",
      scope: `openid email ${SCOPE_SENDEN}`,
      access_type: "offline",
      prompt: "consent select_account",
      login_hint: POSTFACH,
      hd: "revest-projekt.de",
      state,
    });
    return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${p}` });
  } catch (e) {
    if (req.method === "GET") {
      // Rückweg ohne gültigen Zustand: kurze Seite statt JSON.
      const text = e instanceof Error ? e.message : "Fehler";
      return new Response(`Postfach verbinden: ${text}`, {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    return fehlerAntwort(e);
  }
});
