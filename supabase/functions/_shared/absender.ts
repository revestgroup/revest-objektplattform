/**
 * Absender aus dem PDF-Text — ohne KI, gemeinsam für Upload (Browser) und
 * drive-abholen (Edge Function). Lieber leer als falsch.
 *
 * Reihenfolge:
 *  1. Absenderzeile im Fenster über der Empfängeradresse
 *     („Notare Dr. Winkler & Stelzer · Hauptstr. 1 · 89073 Ulm“) → nur der Name.
 *  2. Erste Zeile mit Rechtsform (GmbH, AG, KG …).
 *  3. Briefkopf oben (erste Zeilen) mit typischem Absenderwort (Notar, Kanzlei, Finanzamt …).
 * Eigene Gesellschaften (Empfänger) zählen nie als Absender.
 */

const einfach = (t: string) =>
  t
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/\s+/g, " ");

export const RECHTSFORM = /\b(gmbh\s*&\s*co\.?\s*kg|gmbh|ag|kg|ug|mbh|ohg|gbr|e\.\s?k\.|e\.v\.)/i;

/** Trennzeichen in der Absenderzeile: · | • , – - (mit Leerraum) oder große Lücken. */
const TRENNER = /\s[·|•,–-]\s|\s*[·|•]\s*|,\s|\s{2,}/;

/** Zeilenanfänge, die nie ein Absender sind (Kontakt, Bank, Datum …). */
const KEIN_NAME =
  /^(tel|telefon|fax|e-?mail|mail|www|http|iban|bic|ust|steuer|st\.?-?nr|seite|datum|ihr zeichen|unser zeichen|aktenzeichen|az\b|betreff|bankverbindung|amtsgericht hrb|hrb|sitz)/i;

/** Wörter, die einen Briefkopf ohne Rechtsform verraten. */
const ABSENDERWORT =
  /\b(notar\w*|rechtsanw\w*|anwaltskanzlei|kanzlei|steuerberat\w*|wirtschaftspruef\w*|finanzamt|landratsamt|amtsgericht|grundbuchamt|stadt|gemeinde|stadtverwaltung|buergermeisteramt|landeshauptstadt|sparkasse|volksbank|raiffeisenbank|bank|versicherung\w*|hausverwaltung|stadtwerke|ihk|handwerkskammer|vermessung\w*|gutachter\w*|architekt\w*|ingenieur\w*)\b/;

function eigen(zeile: string, eigeneNamen: string[]): boolean {
  const e = einfach(zeile);
  return eigeneNamen.some((n) => {
    const kern = einfach(n.replace(RECHTSFORM, "")).trim();
    return kern.length >= 3 && e.includes(kern);
  });
}

function sauber(name: string): string {
  return name
    .replace(/\s+/g, " ")
    .replace(/[\s,;:·|•–-]+$/, "")
    .trim();
}

/** Plausibler Name: Buchstaben, keine langen Ziffernfolgen, keine Straße mit Hausnummer. */
function istName(t: string): boolean {
  if (t.length < 3 || t.length > 80) return false;
  if (!/[a-zäöüß]{2,}/i.test(t)) return false;
  if (/\d{3,}/.test(t)) return false;
  if (KEIN_NAME.test(t)) return false;
  if (/(str\.|straße|strasse|weg|platz|allee|gasse|ring)\s*\d/i.test(t)) return false;
  return true;
}

export function absenderErkennen(text: string, eigeneNamen: string[]): string | null {
  const zeilen = text
    .split(/\n/)
    .map((z) => z.trim())
    .filter(Boolean)
    .slice(0, 40);

  // 1. Absenderzeile im Fenster: mehrere Teile, einer davon mit Postleitzahl.
  for (const z of zeilen) {
    if (z.length > 140 || !/\b\d{5}\b/.test(z)) continue;
    const teile = z.split(TRENNER).map(sauber).filter(Boolean);
    if (teile.length < 2) continue;
    const name = teile[0];
    if (!istName(name) || eigen(name, eigeneNamen)) continue;
    return name;
  }

  // 2. Erste Zeile mit Rechtsform, die keine eigene Gesellschaft ist.
  for (const z of zeilen) {
    if (z.length < 4 || z.length > 80 || !RECHTSFORM.test(z) || eigen(z, eigeneNamen)) continue;
    const name = sauber(z.split(TRENNER)[0]);
    if (istName(name) || RECHTSFORM.test(name)) return name;
  }

  // 3. Briefkopf: in den ersten Zeilen ein typisches Absenderwort.
  for (const z of zeilen.slice(0, 8)) {
    const name = sauber(z.split(TRENNER)[0]);
    if (!istName(name) || eigen(name, eigeneNamen)) continue;
    if (ABSENDERWORT.test(einfach(name))) return name;
  }
  return null;
}
