/**
 * Anmeldung über Supabase Auth (Phase 2, S3) — per E-Mail-Link (Magic Link).
 *
 * Nur Adressen @revest-projekt.de: Das prüft die Datenbank selbst (Trigger
 * `anmeldung_pruefen` auf `auth.users`); die Prüfung hier ist nur ein früher,
 * freundlicher Hinweis. Das Profil (Rolle gf/backoffice) legt der Trigger
 * `profil_anlegen` an.
 *
 * Konten nur per Einladung (Live): `shouldCreateUser: false` — der Link geht
 * nur an Adressen, die Timo im Dashboard eingeladen hat. Unbekannte Adressen
 * bekommen eine verständliche Meldung statt eines neuen Kontos.
 */
import { supabase } from "./client";

export type Profilrolle = "gf" | "backoffice";

export interface Profil {
  id: string;
  email: string;
  name: string | null;
  rolle: Profilrolle;
  aktiv: boolean;
}

const DOMAIN = /^[^@\s]+@revest-projekt\.de$/i;

export function adresseErlaubt(email: string): boolean {
  return DOMAIN.test(email.trim());
}

/** Ziel des Links in der Mail: zurück auf die Startseite dieser App. */
function rueckkehrAdresse(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

export async function anmeldelinkSenden(email: string): Promise<{ ok: boolean; fehler?: string }> {
  const adresse = email.trim().toLowerCase();
  if (!adresseErlaubt(adresse))
    return { ok: false, fehler: "Bitte die Adresse @revest-projekt.de verwenden." };
  const { error } = await supabase().auth.signInWithOtp({
    email: adresse,
    options: { emailRedirectTo: rueckkehrAdresse(), shouldCreateUser: false },
  });
  if (!error) return { ok: true };
  if (/rate|too many|seconds/i.test(error.message))
    return { ok: false, fehler: "Zu viele Versuche — bitte kurz warten und erneut senden." };
  if (
    /signups? not allowed|user not found|otp_disabled/i.test(`${error.message} ${error.code ?? ""}`)
  )
    return {
      ok: false,
      fehler: "Für diese Adresse gibt es noch kein Konto. Bitte von Timo einladen lassen.",
    };
  if (/saving new user|revest-projekt/i.test(error.message))
    return { ok: false, fehler: "Diese Adresse ist für die Plattform nicht freigeschaltet." };
  return { ok: false, fehler: "Der Link konnte nicht gesendet werden." };
}

export async function abmeldenBeiSupabase(): Promise<void> {
  await supabase().auth.signOut();
}

/** Profil der angemeldeten Person — null, wenn keine Sitzung oder kein aktives Profil. */
export async function profilLaden(): Promise<Profil | null> {
  const { data } = await supabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) return null;
  const { data: zeile, error } = await supabase()
    .from("profile")
    .select("id, email, name, rolle, aktiv, archiviert_am")
    .eq("id", id)
    .maybeSingle();
  if (error || !zeile || !zeile.aktiv || zeile.archiviert_am) return null;
  return {
    id: zeile.id,
    email: zeile.email,
    name: zeile.name,
    rolle: zeile.rolle === "gf" ? "gf" : "backoffice",
    aktiv: zeile.aktiv,
  };
}

/** Meldet Änderungen der Sitzung (Anmelden über den Link, Abmelden, Ablauf). */
export function sitzungBeobachten(beiAenderung: () => void): () => void {
  const { data } = supabase().auth.onAuthStateChange(() => {
    // Nicht direkt im Callback abfragen (Supabase-Hinweis), sondern im nächsten Takt.
    setTimeout(beiAenderung, 0);
  });
  return () => data.subscription.unsubscribe();
}
