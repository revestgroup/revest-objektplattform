/**
 * Postfach info@ (Q0): Verbindung über die Edge Function `google-oauth`.
 * Das Frontend sieht nur Adresse, Zeitpunkt und Scope — nie ein Token.
 */
import { supabase } from "./client";
import { DRIVE_MOEGLICH, aufruf } from "./drive";

export interface Postfachverbindung {
  adresse: string;
  scope: string;
  verbundenAm: string | null;
  verbundenVon: string | null;
  getrenntAm: string | null;
}

export const POSTFACH_MOEGLICH = DRIVE_MOEGLICH;

export async function postfachLaden(): Promise<Postfachverbindung | null> {
  const { data, error } = await supabase()
    .from("postfach_verbindung")
    .select("adresse, scope, verbunden_am, verbunden_von, getrennt_am")
    .eq("id", "info")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    adresse: data.adresse,
    scope: data.scope,
    verbundenAm: data.verbunden_am,
    verbundenVon: data.verbunden_von,
    getrenntAm: data.getrennt_am,
  };
}

/** Startet die Google-Anmeldung; danach kommt der Browser mit `?postfach=…` hierher zurück. */
export async function postfachVerbinden(): Promise<void> {
  const rueckkehr = `${window.location.origin}${window.location.pathname}?reiter=allgemein`;
  const r = await aufruf("google-oauth", { aktion: "start", rueckkehr });
  const { url } = (await r.json()) as { url: string };
  window.location.assign(url);
}

export async function postfachTrennen(): Promise<void> {
  await aufruf("google-oauth", { aktion: "trennen" });
}

/** Rückmeldung der Anmeldung (`?postfach=`) als Satz. */
export const POSTFACH_ERGEBNIS: Record<string, string> = {
  verbunden: "Postfach info@ ist verbunden.",
  abgebrochen: "Anmeldung abgebrochen — nichts verbunden.",
  falsches_konto:
    "Bitte mit info@revest-projekt.de anmelden — andere Konten werden nicht verbunden.",
  ohne_senderecht:
    "Ohne das Recht „E-Mails senden“ geht es nicht — bitte bei der Zustimmung erlauben.",
  fehler: "Verbinden hat nicht geklappt. Bitte noch einmal versuchen.",
};
