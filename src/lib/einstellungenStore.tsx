/**
 * Einstellungen im Browser.
 *
 * Gleiche Bauart wie die übrigen Speicher. Unbekannte Schlüssel aus einem
 * älteren Stand werden still durch die Standardwerte ergänzt — sonst fehlt
 * nach jeder neuen Option ein Schalter.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { STANDARD_ZIELE, type Ziele } from "./auswertung";
import { STANDARD, type Einstellungen, type Schluessel } from "./einstellungen";
import { STANDARD_VORGABEN, type EtwVorgaben } from "./kalkulationEtw";
import { STANDARD_MFH_VORGABEN, type MfhVorgaben } from "./kalkulationMfh";
import {
  STANDARD_GESELLSCHAFTEN,
  STANDARD_SPERREN,
  gesellschaftName,
  type Ablageregel,
  type Firmenunterlage,
  type Gesellschaft,
  type Ordnersperre,
} from "./gesellschaften";
import { useAuth } from "./auth";
import { freigegeben, type BereichId } from "./bereiche";
import { DATENQUELLE } from "./db/client";
import {
  bereicheSchreiben,
  firmenstandLaden,
  gesellschaftenSchreiben,
  regelnSchreiben,
  sperrenSchreiben,
  unterlagenSchreiben,
} from "./db/einstellungen";
import { fehlertext, meldung } from "./db/meldungen";
import { useSpiegel } from "./db/spiegel";

/**
 * Modus supabase (S4a): Gesellschaften, Firmenunterlagen, Ordnersperren,
 * Ablage-Regeln und Bereiche kommen aus der Datenbank. Die übrigen
 * Einstellungen bleiben bis S4d im Browser.
 */
const DB = DATENQUELLE === "supabase";

const SPEICHER = "revest.einstellungen.v1";
/** Eigener Schlüssel: Zahlen statt Schalter, und ein Zurücksetzen der Schalter soll sie nicht treffen. */
const SPEICHER_VORGABEN = "revest.kalkulationsvorgaben.v1";
/** Bankverbindung für Abrechnungen an Käufer (Nachberechnung). */
const SPEICHER_BANK = "revest.bankverbindung.v1";
/** Ziele der Auswertung. */
const SPEICHER_ZIELE = "revest.ziele.v1";
/** Google-Kalender-ID für die eingebettete Ansicht. */
const SPEICHER_KALENDER = "revest.kalender.v1";
/** Gesellschaften, Firmenunterlagen (nur GF) und Sperrliste Ordner. */
const SPEICHER_GESELLSCHAFTEN = "revest.gesellschaften.v1";
/** Gelernte Ablage-Regeln (Absender/Stichwort → Ordner) je Gesellschaft — V6. */
const SPEICHER_ABLAGEREGELN = "revest.ablageregeln.v1";
/** Standardwerte der MFH-Kalkulation (V4). */
const SPEICHER_MFH = "revest.kalkulationsvorgaben.mfh.v1";
/** Vorlage Übergabeprotokoll — seit V2 zentral statt je Objekt. */
const SPEICHER_VORLAGE = "revest.uebergabevorlage.v1";
/** Bereichsfreigabe im Modus local (in Supabase: `einstellungen.bereiche`). */
const SPEICHER_BEREICHE = "revest.bereiche.v1";

export interface Vorlagendatei {
  name: string;
  groesseKb: number;
}

interface Gesellschaftsstand {
  gesellschaften: Gesellschaft[];
  unterlagen: Firmenunterlage[];
  sperren: Ordnersperre[];
}

const GESELLSCHAFTEN_START: Gesellschaftsstand = {
  gesellschaften: STANDARD_GESELLSCHAFTEN,
  unterlagen: [],
  sperren: STANDARD_SPERREN,
};

let zaehler = Date.now();
function neueId(praefix: string) {
  zaehler += 1;
  return `${praefix}-${zaehler.toString(36)}`;
}

export interface Bankverbindung {
  inhaber: string;
  iban: string;
}

interface StoreWert {
  einstellungen: Einstellungen;
  bereit: boolean;
  setzen: (schluessel: Schluessel, wert: boolean) => void;
  umschalten: (schluessel: Schluessel) => void;
  zuruecksetzen: () => void;
  /** Standardwerte der ETW-Kalkulation. */
  vorgaben: EtwVorgaben;
  vorgabenSetzen: (teil: Partial<Omit<EtwVorgaben, "preise">>) => void;
  /** Null nimmt den Katalogpreis zurück. */
  preisSetzen: (id: string, preis: number | null) => void;
  vorgabenZuruecksetzen: () => void;
  bank: Bankverbindung;
  bankSetzen: (b: Bankverbindung) => void;
  ziele: Ziele;
  zieleSetzen: (teil: Partial<Ziele>) => void;
  kalenderId: string;
  kalenderIdSetzen: (id: string) => void;
  /** Gesellschaften (Einstellungen), auch inaktive. */
  gesellschaften: Gesellschaft[];
  gesellschaftSpeichern: (g: Gesellschaft) => void;
  /** Anzeigename zu einer ID; Altwerte erscheinen, wie sie sind. */
  gesellschaftName: (id: string | null | undefined) => string;
  unterlagen: Firmenunterlage[];
  unterlageSpeichern: (u: Omit<Firmenunterlage, "id"> & { id?: string }) => void;
  unterlageEntfernen: (id: string) => void;
  sperren: Ordnersperre[];
  sperreSpeichern: (s: Omit<Ordnersperre, "id"> & { id?: string }) => void;
  sperreEntfernen: (id: string) => void;
  ablageRegeln: Ablageregel[];
  ablageRegelnSetzen: (bauen: (alt: Ablageregel[]) => Ablageregel[]) => void;
  mfhVorgaben: MfhVorgaben;
  mfhVorgabenSetzen: (teil: Partial<MfhVorgaben>) => void;
  mfhVorgabenZuruecksetzen: () => void;
  uebergabeVorlage: Vorlagendatei | null;
  uebergabeVorlageSetzen: (v: Vorlagendatei | null) => void;
  /** Freigegebene Bereiche (Menü, Adressen) — gilt für alle. */
  bereiche: BereichId[];
  /** Nur GF (in Supabase per Regel geprüft). */
  bereicheSetzen: (frei: BereichId[]) => void;
  /** Firmendaten (Gesellschaften, Bereiche) geladen — vorher nichts umleiten. */
  firmaBereit: boolean;
}

const Kontext = createContext<StoreWert | null>(null);

export function EinstellungenProvider({ children }: { children: ReactNode }) {
  const [einstellungen, setEinstellungen] = useState<Einstellungen>(STANDARD);
  const [vorgaben, setVorgaben] = useState<EtwVorgaben>(STANDARD_VORGABEN);
  const [bereit, setBereit] = useState(false);
  const [bank, setBank] = useState<Bankverbindung>({ inhaber: "Revest Projekt GmbH", iban: "" });
  const [ziele, setZiele] = useState<Ziele>(STANDARD_ZIELE);
  const [kalenderId, setKalenderId] = useState("");
  const [ges, setGes] = useState<Gesellschaftsstand>(GESELLSCHAFTEN_START);
  const [vorlage, setVorlage] = useState<Vorlagendatei | null>(null);
  const [mfh, setMfh] = useState<MfhVorgaben>(STANDARD_MFH_VORGABEN);
  const [ablageRegeln, setAblageRegeln] = useState<Ablageregel[]>([]);
  const [bereicheRoh, setBereicheRoh] = useState<string[] | null>(null);
  const [firmaBereit, setFirmaBereit] = useState(!DB);
  const { nutzer } = useAuth();
  const nutzerId = nutzer?.id ?? null;
  const aktiv = DB && firmaBereit;
  const spGes = useSpiegel("Gesellschaften", aktiv, ges.gesellschaften, gesellschaftenSchreiben);
  const spUnt = useSpiegel("Firmenunterlagen", aktiv, ges.unterlagen, unterlagenSchreiben);
  const spSperren = useSpiegel("Ordnersperren", aktiv, ges.sperren, sperrenSchreiben);
  const spRegeln = useSpiegel("Ablage-Regeln", aktiv, ablageRegeln, regelnSchreiben);

  useEffect(() => {
    if (!DB || !nutzerId) return;
    let lebt = true;
    firmenstandLaden()
      .then((f) => {
        if (!lebt) return;
        spGes.basis(f.gesellschaften);
        spUnt.basis(f.unterlagen);
        spSperren.basis(f.sperren);
        spRegeln.basis(f.ablageRegeln);
        setGes({ gesellschaften: f.gesellschaften, unterlagen: f.unterlagen, sperren: f.sperren });
        setAblageRegeln(f.ablageRegeln);
        setBereicheRoh(f.bereiche);
        setFirmaBereit(true);
      })
      .catch((e: unknown) => {
        meldung(`Einstellungen: nicht geladen — ${fehlertext(e)}`);
        // Weiterarbeiten mit Standard-Freigabe; geschrieben wird ohne geladenen Stand nichts.
        if (lebt) setFirmaBereit(true);
      });
    return () => {
      lebt = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei Anmeldung neu laden
  }, [nutzerId]);

  useEffect(() => {
    try {
      const roh = localStorage.getItem(SPEICHER);
      if (roh) setEinstellungen({ ...STANDARD, ...(JSON.parse(roh) as Partial<Einstellungen>) });
      setKalenderId(localStorage.getItem(SPEICHER_KALENDER) ?? "");
      const rohBereiche = DB ? null : localStorage.getItem(SPEICHER_BEREICHE);
      if (rohBereiche) setBereicheRoh(JSON.parse(rohBereiche) as string[]);
      const rohRegeln = DB ? null : localStorage.getItem(SPEICHER_ABLAGEREGELN);
      if (rohRegeln) setAblageRegeln(JSON.parse(rohRegeln) as Ablageregel[]);
      const rohMfh = localStorage.getItem(SPEICHER_MFH);
      if (rohMfh)
        setMfh({ ...STANDARD_MFH_VORGABEN, ...(JSON.parse(rohMfh) as Partial<MfhVorgaben>) });
      const rohVorlage = localStorage.getItem(SPEICHER_VORLAGE);
      if (rohVorlage) setVorlage(JSON.parse(rohVorlage) as Vorlagendatei | null);
      const rohG = DB ? null : localStorage.getItem(SPEICHER_GESELLSCHAFTEN);
      if (rohG)
        setGes({ ...GESELLSCHAFTEN_START, ...(JSON.parse(rohG) as Partial<Gesellschaftsstand>) });
      const rohZ = localStorage.getItem(SPEICHER_ZIELE);
      if (rohZ) setZiele({ ...STANDARD_ZIELE, ...(JSON.parse(rohZ) as Partial<Ziele>) });
      const rohB = localStorage.getItem(SPEICHER_BANK);
      if (rohB) setBank(JSON.parse(rohB) as Bankverbindung);
      const rohV = localStorage.getItem(SPEICHER_VORGABEN);
      if (rohV) {
        const v = JSON.parse(rohV) as Partial<EtwVorgaben>;
        // Bis Feinschliff B war der Abzug „für die €/m²-Betrachtung“ mit
        // 30.000 € vorbelegt und wurde mitgespeichert. Seit er „Abzug
        // Stellplatz / Garage“ heißt, ist der Standard 0.
        if (v.abzugQm === 30_000) delete v.abzugQm;
        setVorgaben({ ...STANDARD_VORGABEN, ...v, preise: { ...(v.preise ?? {}) } });
      }
    } catch {
      // Beschädigter Stand: mit den Standardwerten weiterarbeiten.
    }
    setBereit(true);
  }, []);

  useEffect(() => {
    if (!bereit) return;
    try {
      localStorage.setItem(SPEICHER_VORGABEN, JSON.stringify(vorgaben));
      localStorage.setItem(SPEICHER_BANK, JSON.stringify(bank));
      localStorage.setItem(SPEICHER_ZIELE, JSON.stringify(ziele));
      localStorage.setItem(SPEICHER_KALENDER, kalenderId);
      if (!DB) localStorage.setItem(SPEICHER_GESELLSCHAFTEN, JSON.stringify(ges));
      localStorage.setItem(SPEICHER_VORLAGE, JSON.stringify(vorlage));
      localStorage.setItem(SPEICHER_MFH, JSON.stringify(mfh));
      if (!DB) localStorage.setItem(SPEICHER_ABLAGEREGELN, JSON.stringify(ablageRegeln));
    } catch {
      // siehe unten
    }
  }, [vorgaben, bank, ziele, kalenderId, ges, vorlage, mfh, ablageRegeln, bereit]);

  useEffect(() => {
    if (!bereit) return;
    try {
      localStorage.setItem(SPEICHER, JSON.stringify(einstellungen));
    } catch {
      // Speicher voll oder gesperrt — die Sitzung läuft trotzdem weiter.
    }
  }, [einstellungen, bereit]);

  const setzen = useCallback(
    (schluessel: Schluessel, wert: boolean) =>
      setEinstellungen((alt) => ({ ...alt, [schluessel]: wert })),
    [],
  );

  const wert = useMemo<StoreWert>(
    () => ({
      einstellungen,
      bereit,
      setzen,
      umschalten: (schluessel) =>
        setEinstellungen((alt) => ({ ...alt, [schluessel]: !alt[schluessel] })),
      zuruecksetzen: () => setEinstellungen(STANDARD),
      vorgaben,
      vorgabenSetzen: (teil) => setVorgaben((alt) => ({ ...alt, ...teil })),
      preisSetzen: (id, preis) =>
        setVorgaben((alt) => {
          const preise = { ...alt.preise };
          if (preis === null) delete preise[id];
          else preise[id] = preis;
          return { ...alt, preise };
        }),
      vorgabenZuruecksetzen: () => setVorgaben(STANDARD_VORGABEN),
      bank,
      bankSetzen: setBank,
      ziele,
      zieleSetzen: (teil) => setZiele((alt) => ({ ...alt, ...teil })),
      kalenderId,
      kalenderIdSetzen: setKalenderId,
      gesellschaften: ges.gesellschaften,
      gesellschaftSpeichern: (g) =>
        setGes((alt) => ({
          ...alt,
          gesellschaften: alt.gesellschaften.some((x) => x.id === g.id)
            ? alt.gesellschaften.map((x) => (x.id === g.id ? g : x))
            : [...alt.gesellschaften, g],
        })),
      gesellschaftName: (id) => gesellschaftName(ges.gesellschaften, id),
      unterlagen: ges.unterlagen,
      unterlageSpeichern: (u) =>
        setGes((alt) => {
          if (u.id && alt.unterlagen.some((x) => x.id === u.id))
            return {
              ...alt,
              unterlagen: alt.unterlagen.map((x) => (x.id === u.id ? { ...x, ...u, id: x.id } : x)),
            };
          return { ...alt, unterlagen: [...alt.unterlagen, { ...u, id: neueId("unt") }] };
        }),
      unterlageEntfernen: (id) =>
        setGes((alt) => ({ ...alt, unterlagen: alt.unterlagen.filter((x) => x.id !== id) })),
      sperren: ges.sperren,
      sperreSpeichern: (sp) =>
        setGes((alt) => {
          if (sp.id && alt.sperren.some((x) => x.id === sp.id))
            return {
              ...alt,
              sperren: alt.sperren.map((x) => (x.id === sp.id ? { ...x, ...sp, id: x.id } : x)),
            };
          return { ...alt, sperren: [...alt.sperren, { ...sp, id: neueId("sperre") }] };
        }),
      ablageRegeln,
      ablageRegelnSetzen: (bauen) => setAblageRegeln(bauen),
      mfhVorgaben: mfh,
      mfhVorgabenSetzen: (teil) => setMfh((alt) => ({ ...alt, ...teil })),
      mfhVorgabenZuruecksetzen: () => setMfh(STANDARD_MFH_VORGABEN),
      uebergabeVorlage: vorlage,
      uebergabeVorlageSetzen: setVorlage,
      sperreEntfernen: (id) =>
        setGes((alt) => ({ ...alt, sperren: alt.sperren.filter((x) => x.id !== id) })),
      bereiche: freigegeben(bereicheRoh, DB ? "supabase" : "local"),
      bereicheSetzen: (frei) => {
        setBereicheRoh(frei);
        if (DB)
          bereicheSchreiben(frei).catch((e: unknown) =>
            meldung(`Bereiche: nicht gespeichert — ${fehlertext(e)}`),
          );
        else
          try {
            localStorage.setItem(SPEICHER_BEREICHE, JSON.stringify(frei));
          } catch {
            /* Speicher gesperrt */
          }
      },
      firmaBereit,
    }),
    [
      einstellungen,
      vorgaben,
      bank,
      ziele,
      kalenderId,
      ges,
      vorlage,
      mfh,
      ablageRegeln,
      bereicheRoh,
      firmaBereit,
      bereit,
      setzen,
    ],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useEinstellungen(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useEinstellungen braucht einen EinstellungenProvider.");
  return wert;
}
