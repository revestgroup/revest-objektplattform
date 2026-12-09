/**
 * Meldungen der Datenschicht (S4): Was nicht gespeichert werden konnte, soll
 * man sehen — nie still verlieren. Die Oberfläche hört über `meldungenHoeren`
 * zu (`components/DbMeldung.tsx`).
 */

export interface Datenmeldung {
  id: number;
  text: string;
  art: "fehler" | "hinweis";
}

let liste: Datenmeldung[] = [];
let zaehler = 0;
const hoerer = new Set<(l: Datenmeldung[]) => void>();

function melden(l: Datenmeldung[]) {
  liste = l;
  for (const h of hoerer) h(liste);
}

/** Gleiche Texte nur einmal zeigen. */
export function meldung(text: string, art: Datenmeldung["art"] = "fehler"): void {
  if (liste.some((m) => m.text === text)) return;
  zaehler += 1;
  melden([...liste, { id: zaehler, text, art }]);
}

export function meldungWeg(id: number): void {
  melden(liste.filter((m) => m.id !== id));
}

export function meldungenHoeren(h: (l: Datenmeldung[]) => void): () => void {
  hoerer.add(h);
  h(liste);
  return () => hoerer.delete(h);
}

/** Meldungen entfernen, deren Text so beginnt (z. B. der Fehler, wenn es später doch geklappt hat). */
export function meldungWegMitAnfang(anfang: string): void {
  melden(liste.filter((m) => !m.text.startsWith(anfang)));
}

/** Fehlertext aus Supabase-/JS-Fehlern, kurz und ohne Technik-Ballast. */
export function fehlertext(e: unknown): string {
  const text =
    e && typeof e === "object" && "message" in e
      ? String((e as { message: unknown }).message)
      : String(e);
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(text))
    return "keine Verbindung. Wird erneut versucht, sobald das Netz wieder da ist.";
  return text;
}
