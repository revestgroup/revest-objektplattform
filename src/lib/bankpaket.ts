/**
 * Bankpaket (VEREINFACHUNG 11): alle Basis-Unterlagen in fester Reihenfolge,
 * nummeriert und umbenannt, ein Deckblatt und die Firmenunterlagen der
 * kaufenden Gesellschaft. Hier nur der Inhalt (rein, getestet); ZIP und PDF
 * entstehen im Browser (`components/Bankpaket.tsx`).
 */
import { UNTERLAGENARTEN, unterlageVeraltet, type Firmenunterlage } from "./gesellschaften";
import { berechneEtw, etwEingabe, type EtwVorgaben } from "./kalkulationEtw";
import {
  STANDARD_MFH_VORGABEN,
  berechneMfh,
  hatMfhKalkulation,
  mfhEingabe,
  mfhSoll,
  type MfhVorgaben,
} from "./kalkulationMfh";
import { OBJEKTARTEN, adresse, berechneKennzahlen, f, type Dokument, type Objekt } from "./objekte";
import {
  ABLAGEZIEL,
  UNTERLAGENSTATUS,
  grundbuchstand,
  unterlagenFuer,
  dateienFuer,
  unterlagenstatus,
  type Unterlagenstatus,
} from "./pruefung";

export interface Paketeintrag {
  nr: number;
  id: string;
  titel: string;
  status: Unterlagenstatus;
  /** Erste (jüngste) Datei — null, wenn keine da ist. */
  datei: Dokument | null;
  /** Name in der ZIP, z. B. „03_Grundbuchauszug_2026-11-02.pdf“. Null, wenn die Datei fehlt. */
  zipName: string | null;
  /** Alle Dateien des Punkts (N6); ab zwei als „05a_…“, „05b_…“ nummeriert. */
  dateien: { datei: Dokument; zipName: string }[];
  hinweis: string | null;
}

export interface Firmeneintrag {
  unterlage: Firmenunterlage;
  zipName: string;
  veraltet: boolean;
}

export interface Bankpaket {
  name: string;
  eintraege: Paketeintrag[];
  fehlend: Paketeintrag[];
  firmen: Firmeneintrag[];
  deckblatt: {
    titel: string;
    /** Objektbeschreibung als Ersatz, wenn kein Exposé dabei ist. */
    beschreibung: string | null;
    objekt: [string, string][];
    kalkulation: [string, string][];
  };
}

function endung(name: string): string {
  const m = name.match(/\.([a-z0-9]{2,5})$/i);
  return m ? `.${m[1].toLowerCase()}` : "";
}

const zwei = (n: number) => String(n).padStart(2, "0");

/** „Handelsregisterauszug“ → „Handelsregisterauszug“, „Ausweis GF“ → „Ausweis_GF“. */
const dateiTeil = (t: string) =>
  t
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/Ä/g, "Ae")
    .replace(/Ö/g, "Oe")
    .replace(/Ü/g, "Ue")
    .replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9-]+/g, "_")
    .replace(/^_|_$/g, "");

export function bankpaketInhalt(
  o: Objekt,
  vorgaben: EtwVorgaben,
  firmenunterlagen: Firmenunterlage[],
  gesellschaftName: string,
  heute: Date = new Date(),
  mfh: MfhVorgaben = STANDARD_MFH_VORGABEN,
): Bankpaket {
  const gb = grundbuchstand(o, heute);
  const eintraege: Paketeintrag[] = unterlagenFuer(o)
    .filter((u) => u.gruppe === "basis")
    .map((u, i) => {
      const nr = i + 1;
      const status = unterlagenstatus(o, u.id);
      const alle = status === "entfaellt" ? [] : dateienFuer(o, u.id);
      const basis = ABLAGEZIEL[u.id]?.name ?? dateiTeil(u.titel);
      const datum = u.id === "grundbuch" && gb.datum ? `_${gb.datum}` : "";
      const dateien = alle.map((d, j) => ({
        datei: d,
        zipName: `${zwei(nr)}${alle.length > 1 ? String.fromCharCode(97 + j) : ""}_${basis}${
          j === 0 ? datum : ""
        }${endung(d.name)}`,
      }));
      return {
        nr,
        id: u.id,
        titel: u.titel.replace(/\s*\(.*\)\s*$/, ""),
        status,
        datei: dateien[0]?.datei ?? null,
        zipName: dateien[0]?.zipName ?? null,
        dateien,
        hinweis: u.id === "grundbuch" && gb.alt ? "älter als 3 Monate — neu anfordern" : null,
      };
    });

  const firmen = firmenunterlagen
    .filter((u) => u.gesellschaftId === o.gesellschaft && u.dateiName)
    .map((u) => ({
      unterlage: u,
      zipName: `Gesellschaft/${dateiTeil(UNTERLAGENARTEN[u.art])}${u.titel ? `_${dateiTeil(u.titel)}` : ""}${u.standAm ? `_${u.standAm}` : ""}${endung(u.dateiName ?? "")}`,
      veraltet: unterlageVeraltet(u, heute),
    }));

  // Kalkulation in Kurzform: ETW nach Timos Excel (Mid-Case), sonst Kennzahlen.
  let kalkulation: [string, string][];
  if (o.objektart === "etw") {
    const e = etwEingabe(o, vorgaben);
    const r = berechneEtw(e);
    kalkulation = [
      ["Kaufpreis", f.eur(e.kaufpreis)],
      ["Kaufnebenkosten", f.eur(Math.round(r.ankaufsnebenkosten))],
      ["Sanierung / Aufwertung", f.eur(Math.round(e.aufwertung))],
      ["Gesamtinvestition (Mid-Case)", f.eur(Math.round(r.szenarien.mid.gesamtinvestition))],
      ["Finanzierungsbedarf", f.eur(Math.round(e.finanzierungsbetrag))],
      ["Verkaufspreis (Mid-Case)", f.eur(r.szenarien.mid.gesamtverkaufspreis)],
    ];
  } else if (hatMfhKalkulation(o) && o.kalkulationMfh) {
    // MFH / Wohn-/Geschäftshaus (V4): aus der MFH-Kalkulation.
    const s = mfhSoll(o, o.kalkulationMfh, o.kaufpreis, mfh);
    const r = berechneMfh(mfhEingabe(o, mfh));
    kalkulation = [
      ["Kaufpreis", f.eur(Math.round(s.kaufpreis))],
      ["Kaufnebenkosten", f.eur(Math.round(s.nebenkosten))],
      [
        "Sanierung inkl. Puffer",
        f.eur(Math.round(s.sanierungAllgemein + s.sanierungEinheiten + s.puffer)),
      ],
      ["Gesamtinvestition (GIK)", f.eur(Math.round(s.gik))],
      [
        "Finanzierungsbedarf (Fremdkapital)",
        f.eur(Math.round(s.gik * (1 - mfhEingabe(o, mfh).ekQuoteProzent / 100))),
      ],
      ["Verkaufserlöse Einzelvertrieb", f.eur(Math.round(s.erloes))],
      ["Nettokaltmiete Ist p. a.", f.eur(Math.round(r.nkmIstPa))],
    ];
  } else {
    const k = berechneKennzahlen(o);
    kalkulation = [
      ["Kaufpreis", f.eur(o.kaufpreis)],
      ["Kaufnebenkosten", f.eur(k.kaufnebenkosten === null ? null : Math.round(k.kaufnebenkosten))],
      [
        "Sanierung (geplant)",
        f.eur(k.sanierungGeplant || o.verkaufsplan?.sanierungsschaetzung || 0),
      ],
      [
        "Gesamtinvestition",
        f.eur(k.gesamtkostenPlan === null ? null : Math.round(k.gesamtkostenPlan)),
      ],
      ["Finanzierungsbedarf", f.eur(o.kaufpreis)],
      ["Jahresnettokaltmiete", f.eur(o.jahresNettokaltmiete)],
    ];
  }

  const name = dateiTeil(`Bankpaket_${o.kuerzel ?? o.strasse}_${heute.toISOString().slice(0, 10)}`);
  return {
    name,
    eintraege,
    fehlend: eintraege.filter((x) => !x.datei),
    firmen,
    deckblatt: {
      titel: `Bankpaket · ${o.bezeichnung?.trim() || o.strasse}`,
      // Ohne Exposé (z. B. Direktangebot, N8) steht die Objektbeschreibung auf dem Deckblatt.
      beschreibung:
        !eintraege.find((e) => e.id === "expose")?.datei && o.notiz?.trim() ? o.notiz.trim() : null,
      objekt: [
        ["Adresse", adresse(o)],
        ["Objektart", OBJEKTARTEN[o.objektart]],
        ["Wohnfläche", o.wohnflaeche ? `${o.wohnflaeche.toLocaleString("de-DE")} m²` : "—"],
        ["Baujahr", o.baujahr ? String(o.baujahr) : "—"],
        ["Käufer", gesellschaftName || "—"],
        ["Objektkürzel", o.kuerzel ?? "—"],
      ],
      kalkulation,
    },
  };
}

/** Zeile fürs Deckblatt: „03 Grundbuchauszug — liegt vor“ bzw. „fehlt“. */
export function deckblattZeile(
  e: Paketeintrag,
  imBrowser: boolean,
): { text: string; rot: boolean } {
  const status = !e.datei
    ? e.status === "entfaellt"
      ? "entfällt"
      : "fehlt"
    : imBrowser
      ? UNTERLAGENSTATUS[e.status]
      : "Datei nur in der Plattform, nicht im Paket";
  return {
    text: `${zwei(e.nr)}  ${e.titel} — ${status}${e.hinweis ? ` (${e.hinweis})` : ""}`,
    rot: !e.datei || !!e.hinweis,
  };
}
