/**
 * Backoffice-Karte (Auftrag 09.12.2026, K1–K4): „Richtig simpel.“
 *
 * Jede Karte ist ein **Dokument** (genau ein PDF/Bild als Hauptsache, wird
 * zugeordnet: Rechnung → Qonto · Ablage → Firmenordner · Projekt →
 * Projektordner) oder eine **Aufgabe** (alles andere, wird erledigt).
 * Hier steht die reine Logik: Kartentyp, Ziel und Vorschlag, was für den
 * Abschluss fehlt, gelernte Ordner. Die Ansicht liegt in
 * `components/KarteDokument.tsx` und `components/KarteAufgabe.tsx`.
 */
import {
  KARTENARTEN,
  titelAusName,
  type Backofficekarte,
  type Dokumentziel,
  type Kartentyp,
  type Weiterleitung,
} from "./backoffice";
import type { Ablageregel } from "./gesellschaften";
import { ordnerVorschlag } from "./objekte";
import { absenderVon, dateinameVorschlag, endungVon, ordnerVorauswahl } from "./scan";

export const DOKUMENTZIELE: Record<
  Dokumentziel,
  {
    titel: string;
    unter: string;
    knopf: string;
    weiterleitung: Weiterleitung;
    grund: string;
    gewaehlt: string;
    rahmen: string;
  }
> = {
  rechnung: {
    titel: "Rechnung",
    unter: "→ Qonto zahlt",
    knopf: "An Qonto",
    weiterleitung: "qonto",
    grund: "#eef1f8",
    gewaehlt: "#e3e8f4",
    rahmen: "#3d4f7a",
  },
  ablage: {
    titel: "Ablage",
    unter: "→ Firmenordner",
    knopf: "Ablegen",
    weiterleitung: "ablage",
    grund: "#f4f0e8",
    gewaehlt: "#ece5d8",
    rahmen: "#6b5a3a",
  },
  projekt: {
    titel: "Projekt",
    unter: "→ Projektordner",
    knopf: "Ins Projekt",
    weiterleitung: "projekt",
    grund: "#edf5f0",
    gewaehlt: "#dfeee5",
    rahmen: "#2f6b4a",
  },
};

export const DOKUMENTZIEL_REIHENFOLGE: Dokumentziel[] = ["rechnung", "ablage", "projekt"];

/** Ziel-Feld des Boards (Weiterleitung) → Dokumentziel. */
export function zielAusWeiterleitung(w: Weiterleitung): Dokumentziel {
  return w === "qonto" ? "rechnung" : w;
}

/**
 * Kartentyp. Ältere Karten ohne Feld: mit Datei und nicht To-do = Dokument
 * (Scan, Upload, Mail mit Anhang), sonst Aufgabe. Die alte Art bleibt
 * stehen und dient nur noch als Stichwort (Rechnung, Behörde …).
 */
export function kartentypVon(k: Pick<Backofficekarte, "kartentyp" | "datei" | "art">): Kartentyp {
  if (k.kartentyp) return k.kartentyp;
  return k.datei && k.art !== "todo" ? "dokument" : "aufgabe";
}

/** Was die Regeln im PDF erkannt haben (Teil von `Kartenvorschlag`). */
export interface Erkannt {
  art?: Backofficekarte["art"];
  objektId?: string;
  gesellschaft?: string;
  absender?: string;
}

/**
 * Ziel eines Dokuments: gewählt > laufende Übergabe > Vorschlag. Der
 * Vorschlag: Rechnung (Art oder erkannt) → Rechnung, mit Objekt → Projekt,
 * sonst Ablage.
 */
export function zielVon(
  k: Pick<Backofficekarte, "ziel" | "uebergabe" | "art" | "objektId">,
  erkannt: Erkannt = {},
): { ziel: Dokumentziel; vorschlag: boolean } {
  if (k.ziel) return { ziel: k.ziel, vorschlag: false };
  if (k.uebergabe) return { ziel: zielAusWeiterleitung(k.uebergabe.ziel), vorschlag: false };
  if ((erkannt.art ?? k.art) === "rechnung") return { ziel: "rechnung", vorschlag: true };
  if (k.objektId || erkannt.objektId) return { ziel: "projekt", vorschlag: true };
  return { ziel: "ablage", vorschlag: true };
}

/** Absender eines Dokuments: aus dem PDF, sonst „Von:“ der Mail, sonst ein bewusst gesetzter Titel. */
export function absenderDerKarte(
  k: Pick<Backofficekarte, "notizen" | "titel" | "datei">,
  erkannt: Erkannt = {},
): string | null {
  if (erkannt.absender) return erkannt.absender;
  const mail = absenderVon(k);
  if (mail) return mail;
  if (k.datei && k.titel !== titelAusName(k.datei.name)) return k.titel;
  return null;
}

/* ------------------------------------------------------------------ */
/* Gelernte Ordner                                                      */
/* ------------------------------------------------------------------ */

const einfach = (t: string) =>
  t
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .trim();

/** Gelernt: Dieser Absender wurde schon einmal als Rechnung zugeordnet (gleich welche Gesellschaft). */
export function rechnungGelernt(absender: string | null, regeln: Ablageregel[]): boolean {
  if (!absender) return false;
  const a = einfach(absender);
  return regeln.some((r) => r.merkmalArt === "rechnung" && a.includes(einfach(r.merkmal)));
}

/** Ordner im Projekt: gelernt (Absender → Ordner), sonst nach Dateiname. */
export function projektordnerVorauswahl(
  absender: string | null,
  dateiname: string,
  regeln: Ablageregel[],
): { ordner: string; regel: Ablageregel | null } {
  const a = einfach(absender ?? "");
  const regel =
    (a &&
      regeln
        .filter((r) => r.merkmalArt === "projekt" && a.includes(einfach(r.merkmal)))
        .sort((x, y) => y.treffer - x.treffer)[0]) ||
    null;
  return regel
    ? { ordner: regel.ordnerPfad, regel }
    : { ordner: ordnerVorschlag(dateiname), regel: null };
}

/** Ordner in der Ablage: gelernt je Gesellschaft, sonst nach Art. */
export function ablageordnerVorauswahl(
  k: Pick<Backofficekarte, "notizen" | "titel" | "datei" | "art">,
  gesellschaftId: string | null,
  regeln: Ablageregel[],
  baum: string[],
): { ordner: string; regel: Ablageregel | null } {
  return ordnerVorauswahl(
    k,
    gesellschaftId,
    regeln.filter((r) => r.merkmalArt !== "projekt"),
    baum,
  );
}

/**
 * Lernen beim Ablegen: gleicher Absender (Art) je Gesellschaft zählt hoch bzw.
 * zeigt auf den neuen Ordner. Ohne Absender wird nichts gelernt.
 */
export function regelLernen(
  regeln: Ablageregel[],
  r: {
    gesellschaftId: string;
    merkmalArt: Ablageregel["merkmalArt"];
    merkmal: string | null;
    ordnerPfad: string;
    /** Drive-ID des Ordners, wenn er im Baum gewählt wurde. */
    ordnerId?: string | null;
  },
  neueId: () => string,
): Ablageregel[] {
  const merkmal = r.merkmal?.trim();
  if (!merkmal || !r.ordnerPfad) return regeln;
  const i = regeln.findIndex(
    (x) =>
      x.gesellschaftId === r.gesellschaftId &&
      x.merkmalArt === r.merkmalArt &&
      einfach(x.merkmal) === einfach(merkmal),
  );
  if (i >= 0)
    return regeln.map((x, j) =>
      j === i
        ? {
            ...x,
            ordnerPfad: r.ordnerPfad,
            ordnerId: r.ordnerId ?? (x.ordnerPfad === r.ordnerPfad ? x.ordnerId : null),
            treffer: x.treffer + 1,
          }
        : x,
    );
  return [
    ...regeln,
    {
      id: neueId(),
      gesellschaftId: r.gesellschaftId,
      merkmalArt: r.merkmalArt,
      merkmal,
      ordnerId: r.ordnerId ?? null,
      ordnerPfad: r.ordnerPfad,
      treffer: 1,
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Felder und Abschluss                                                 */
/* ------------------------------------------------------------------ */

export interface Zuordnung {
  gesellschaft: string | null;
  objektId: string | null;
  ordner: string | null;
}

export type Fehlend = "gesellschaft" | "objekt" | "ordner";

/** Was fehlt, damit das Ziel abgeschlossen werden kann. Bei Rechnung darf das Kürzel leer bleiben. */
export function fehltFuer(ziel: Dokumentziel, z: Zuordnung): Fehlend[] {
  const f: Fehlend[] = [];
  if (ziel !== "projekt" && !z.gesellschaft) f.push("gesellschaft");
  if (ziel === "projekt" && !z.objektId) f.push("objekt");
  if (ziel !== "rechnung" && !z.ordner) f.push("ordner");
  return f;
}

/**
 * Ziehen aufs Ziel-Feld (K4): Was steht an der Karte schon fest? Gelernte
 * Ordner zählen, geratene (nach Art/Dateiname) nicht.
 */
export function festeZuordnung(
  k: Pick<
    Backofficekarte,
    "gesellschaft" | "objektId" | "zielordner" | "notizen" | "titel" | "datei" | "art"
  >,
  ziel: Dokumentziel,
  regeln: Ablageregel[],
  baum: string[],
): Zuordnung {
  let ordner = k.zielordner ?? null;
  if (!ordner && ziel === "ablage") {
    const v = ablageordnerVorauswahl(k, k.gesellschaft, regeln, baum);
    if (v.regel) ordner = v.ordner;
  }
  if (!ordner && ziel === "projekt") {
    const v = projektordnerVorauswahl(absenderDerKarte(k), k.datei?.name ?? k.titel, regeln);
    if (v.regel) ordner = v.ordner;
  }
  return { gesellschaft: k.gesellschaft, objektId: k.objektId, ordner };
}

/** Dateiname im Ziel: JJJJ-MM-TT_Kürzel_Art_Stichwort.pdf. */
export function zielDateiname(
  k: Pick<Backofficekarte, "eingangAm" | "art" | "titel" | "datei">,
  kuerzel: string | null,
  absender: string | null,
): string {
  return dateinameVorschlag(
    k.eingangAm,
    kuerzel,
    k.art === "todo" || k.art === "sonstiges" ? null : KARTENARTEN[k.art],
    absender ?? k.titel,
    endungVon(k.datei?.name),
  );
}

/* ------------------------------------------------------------------ */
/* Board                                                                */
/* ------------------------------------------------------------------ */

/** Etikett auf der Kachel: Dokumente in der Ziel-Farbe (gestrichelt = Vorschlag), Aufgaben neutral. */
export function etikettVon(k: Backofficekarte): {
  text: string;
  grund: string;
  rahmen: string;
  gestrichelt: boolean;
} {
  if (kartentypVon(k) === "aufgabe")
    return { text: "Aufgabe", grund: "#eef0f3", rahmen: "#9aa1ab", gestrichelt: false };
  const { ziel, vorschlag } = zielVon(k);
  const z = DOKUMENTZIELE[ziel];
  return { text: z.titel, grund: z.grund, rahmen: z.rahmen, gestrichelt: vorschlag };
}

/** Nächste offene Karte im Posteingang nach der aktuellen (für „danach die nächste“). */
export function naechsteOffene(
  karten: Backofficekarte[],
  aktuellId: string,
  istOffen: (k: Backofficekarte) => boolean,
): Backofficekarte | null {
  const offen = karten.filter((k) => k.id === aktuellId || istOffen(k));
  const i = offen.findIndex((k) => k.id === aktuellId);
  const rest = [...offen.slice(i + 1), ...offen.slice(0, Math.max(0, i))].filter(
    (k) => k.id !== aktuellId,
  );
  return rest[0] ?? null;
}

/** Kommentare (Unterhaltung) und Mails einer Karte aus dem Verlauf. */
export function kommentareVon(k: Pick<Backofficekarte, "verlauf">) {
  return k.verlauf.filter((v) => v.art === "kommentar");
}
export function mailsVon(k: Pick<Backofficekarte, "verlauf">) {
  return k.verlauf.filter((v) => v.art === "mail" && v.mail);
}
export function vermerkeVon(k: Pick<Backofficekarte, "verlauf">) {
  return k.verlauf.filter((v) => !v.art);
}

/** Wer in einem Kommentar Timo erwähnt (@Timo). */
export function erwaehntTimo(text: string): boolean {
  return /@timo\b/i.test(text);
}

/* ------------------------------------------------------------------ */
/* Titel in der Anzeige                                                 */
/* ------------------------------------------------------------------ */

const ARTWORTE = [...Object.values(KARTENARTEN), "Behoerde", "Todo", "To do"];
const ART_VORNE = new RegExp(
  `^(?:${ARTWORTE.map((w) => w.replace(/[-]/g, "[- ]?")).join("|")})(?:[\\s_:·–-]+)`,
  "i",
);

/**
 * Titel einer Karte, wie er angezeigt wird: beim Dokument nur der Absender —
 * ein führendes „Sonstiges “, „Rechnung “ … aus älteren Titeln fällt weg.
 * Gespeichert wird nichts; Aufgaben behalten ihren Titel.
 */
export function anzeigeTitel(
  k: Pick<Backofficekarte, "titel" | "datei" | "art" | "kartentyp">,
  absender?: string | null,
): string {
  if (kartentypVon(k) !== "dokument") return k.titel;
  if (absender?.trim()) return absender.trim();
  const ohne = k.titel.replace(ART_VORNE, "").trim();
  return ohne || k.titel;
}
