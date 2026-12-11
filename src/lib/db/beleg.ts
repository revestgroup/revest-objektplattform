/**
 * Q1 · Beleg an Qonto senden (Edge Function `beleg-senden`, Mail von info@).
 * Gesendet wird nur auf Klick, eine Karte je Aufruf.
 */
import { aufruf } from "./drive";

export interface Gesendet {
  gesendetAm: string;
  an: string;
  /** Gmail-Nachrichten-ID als Nachweis. */
  nachricht: string;
}

export async function belegSenden(eingabe: {
  karteId: string;
  gesellschaftId: string | null;
  objektKuerzel?: string | null;
  absender?: string | null;
  dateiname?: string | null;
}): Promise<Gesendet> {
  return (await (await aufruf("beleg-senden", eingabe)).json()) as Gesendet;
}

/** „gesendet 11.12. 14:05 an …“ */
export function gesendetText(g: Gesendet): string {
  const d = new Date(g.gesendetAm);
  const z = d.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `gesendet ${z.replace(",", "")} an ${g.an}`;
}
