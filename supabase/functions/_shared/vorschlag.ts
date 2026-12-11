/**
 * Art des Dokuments aus PDF-Text und Dateiname — ohne KI, gemeinsam für die
 * Karte (Browser) und drive-abholen (Edge Function).
 *
 * Rechnung wird gewichtet: Ein Rechnungswort im Dateinamen oder im Kopf/Betreff
 * zählt 3 Punkte, im übrigen Text 2. Zahlungshinweise (zahlbar, Zahlungsziel,
 * „Bitte überweisen“, Betrag … €, IBAN) zählen je 1. Ein „Bescheid“ im Kopf
 * zieht 2 ab. Ab 3 Punkten ist es eine Rechnung — Gutschrift und Mahnung auch.
 */

export type Dokumentart = "rechnung" | "behoerde" | "vertrag" | "brief";

const einfach = (t: string) =>
  t
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[ \t]+/g, " ");

/** Rechnungswörter: Rechnung samt Zusammensetzungen, Honorar, Gutschrift, Mahnung. */
const RECHNUNGSWORT =
  /(\w*rechnung\b|\brechnungs\w*|\binvoice\b|\bhonorar\w*|\bgutschrift\w*|\bmahnung\w*|\bzahlungserinnerung\w*)/;
/** „Rechnung“ in Wendungen, die keine Rechnung meinen. */
const KEINE_RECHNUNG =
  /(berechnung|abrechnungszeitraum|in rechnung gestellt werden|rechnungsanschrift)/;

const HINWEISE: [string, RegExp][] = [
  ["zahlbar", /\bzahlbar\b/],
  ["Zahlungsziel", /\bzahlungsziel\b/],
  ["Bitte überweisen", /bitte (ueberweisen|zahlen sie)/],
  ["Betrag in €", /(gesamt|rechnungs|end)?betrag[^\n]{0,40}?\d[\d.]*,\d{2}\s?(€|eur)/],
  ["IBAN", /\biban\b[:\s]*[a-z]{2}\s?\d{2}/],
];

export interface Rechnungsbefund {
  rechnung: boolean;
  punkte: number;
  gruende: string[];
}

export function rechnungErkennen(text: string, dateiname?: string | null): Rechnungsbefund {
  const t = einfach(text);
  const zeilen = t
    .split(/\n/)
    .map((z) => z.trim())
    .filter(Boolean);
  // Kopf: die ersten 15 Zeilen und jede Betreffzeile.
  const kopf = [
    ...zeilen.slice(0, 15),
    ...zeilen.filter((z) => /^(betreff|betr\.|re:)/.test(z)),
  ].join("\n");
  const rumpf = zeilen.slice(15).join("\n");
  const name = einfach((dateiname ?? "").replace(/[_\-.]+/g, " "));
  const wort = (s: string) => {
    const m = s.replace(KEINE_RECHNUNG, " ").match(RECHNUNGSWORT);
    return m ? m[0] : null;
  };

  let punkte = 0;
  const gruende: string[] = [];
  const imNamen = wort(name);
  const imKopf = wort(kopf);
  if (imNamen || imKopf) {
    punkte += 3;
    gruende.push(`„${imNamen ?? imKopf}“ im ${imNamen ? "Dateinamen" : "Kopf"}`);
  } else {
    const imText = wort(rumpf);
    if (imText) {
      punkte += 2;
      gruende.push(`„${imText}“ im Text`);
    }
  }
  for (const [titel, h] of HINWEISE)
    if (h.test(t)) {
      punkte += 1;
      gruende.push(titel);
    }
  if (/\bbescheid\b|\w+bescheid\b/.test(kopf)) {
    punkte -= 2;
    gruende.push("Bescheid im Kopf");
  }
  return { rechnung: punkte >= 3, punkte, gruende };
}

/**
 * Gelernt „Absender → Rechnung“ gilt nur, wenn das PDF nicht eindeutig etwas
 * anderes ist — ein Notar schickt auch Vertragsentwürfe, eine Stadt Bescheide.
 */
export function gelerntGilt(erkannt: string | null | undefined): boolean {
  return erkannt !== "vertrag" && erkannt !== "behoerde";
}

/** Art aus Stichworten; „Sonstiges“ ist kein Vorschlag. */
export function artErkennen(text: string, dateiname?: string | null): Dokumentart | null {
  if (rechnungErkennen(text, dateiname).rechnung) return "rechnung";
  const t = einfach(`${dateiname ?? ""}\n${text}`);
  if (/(bescheid|finanzamt|landratsamt|buergeramt|stadtverwaltung|grundsteuer)/.test(t))
    return "behoerde";
  if (/(vertrag|vereinbarung|versicherungsschein|\bpolice\b|kuendigung)/.test(t)) return "vertrag";
  if (/sehr geehrte/.test(t)) return "brief";
  return null;
}
