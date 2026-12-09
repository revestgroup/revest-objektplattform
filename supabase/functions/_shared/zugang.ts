/**
 * Gemeinsames der Edge Functions: CORS, Prüfung des Aufrufers, Datenbank-Client.
 * Der Client mit service_role läuft nur hier im Server (Supabase setzt die
 * Variable selbst) — nie im Frontend, nie im Repo.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-zeitjob",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(daten: unknown, status = 200): Response {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

let admin: SupabaseClient | null = null;
export function datenbank(): SupabaseClient {
  admin ??= createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  return admin;
}

export interface Aufrufer {
  art: "zeitjob" | "nutzer";
  nutzerId: string | null;
  istGf: boolean;
}

/** Zeitjob (Token aus dem Vault) oder angemeldeter Revest-Nutzer (GF/Backoffice). */
export async function aufruferPruefen(req: Request, zeitjobErlaubt = false): Promise<Aufrufer> {
  const zeitjob = req.headers.get("x-zeitjob");
  const erwartet = Deno.env.get("DRIVE_ZEITJOB_TOKEN");
  if (zeitjobErlaubt && zeitjob && erwartet && zeitjob === erwartet)
    return { art: "zeitjob", nutzerId: null, istGf: false };

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Zugriff("Nicht angemeldet.", 401);
  const db = datenbank();
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new Zugriff("Anmeldung ungültig.", 401);
  const { data: profil } = await db
    .from("profile")
    .select("rolle, aktiv")
    .eq("id", data.user.id)
    .maybeSingle();
  const p = profil as { rolle?: string; aktiv?: boolean } | null;
  const rolle = p?.rolle;
  if (!p?.aktiv || (rolle !== "gf" && rolle !== "backoffice"))
    throw new Zugriff("Keine Berechtigung.", 403);
  return { art: "nutzer", nutzerId: data.user.id, istGf: rolle === "gf" };
}

export class Zugriff extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Fehler als JSON mit Status — die Meldung ist für den Nutzer gedacht. */
export function fehlerAntwort(e: unknown): Response {
  const status =
    e && typeof e === "object" && "status" in e && typeof e.status === "number" ? e.status : 500;
  const text = e instanceof Error ? e.message : "Unbekannter Fehler.";
  return json({ fehler: text }, status);
}
