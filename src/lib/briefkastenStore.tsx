/**
 * Briefkasten (Nachtrag N3) — nur Scans, nur Einfügen und Lesen.
 * Modus supabase: Tabellen `briefkasten` + `briefkasten_ereignisse`, Original im
 * Bucket `firma` (`briefkasten/<id>`). Modus local: `revest.briefkasten.v1` und
 * IndexedDB — gleiche Regeln, damit sich beide gleich anfühlen.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { useAuth } from "./auth";
import {
  Briefkastenfehler,
  ereignisPruefen,
  stand,
  type Briefkasteneintrag,
  type Briefkastenereignis,
  type Briefkastenstand,
  type Ereignisart,
  type Verbleib,
  verbleibBeimArchivieren,
  verbleibBeimZurueckholen,
} from "./briefkasten";
import { dateiAblegen } from "./dateispeicher";
import { md5Datei } from "./md5";
import { briefkastenLaden, ereignisEinfuegen, eintragEinfuegen } from "./db/briefkasten";
import { DATENQUELLE } from "./db/client";
import { fehlertext, meldung } from "./db/meldungen";
import { absenderImText } from "./kartenVorschlag";
import { useEinstellungen } from "./einstellungenStore";
import { MOCK_BACKOFFICE } from "./mockBackoffice";
import { pdfLesen } from "./pdfText";

const DB = DATENQUELLE === "supabase";

/** Beispiel-Scans (nur Modus local): dieselben wie die Scan-Karten im Backoffice. */
function beispielEintraege(): Briefkasteneintrag[] {
  return MOCK_BACKOFFICE.filter((k) => k.quelle === "scan" && k.datei).map((k) => ({
    id: `bk-${k.id}`,
    eingangAm: k.eingangAm,
    gesellschaftId: k.gesellschaft ?? null,
    absender: null,
    seiten: 1,
    dateiname: k.datei!.name,
    dateityp: k.datei!.typ,
    groesseKb: k.datei!.groesseKb,
    volltext: null,
    herkunft: "scan",
    driveDateiId: null,
    karteId: k.id,
    erstelltVon: "Beispiel",
  }));
}
const SPEICHER = "revest.briefkasten.v1";

const neueId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `bk-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

interface StoreWert {
  eintraege: Briefkastenstand[];
  bereit: boolean;
  /** Scan festhalten (Original + Text); gibt die ID zurück oder null bei Fehler. */
  scanAufnehmen: (
    datei: File,
    angaben: { gesellschaftId: string | null; karteId: string | null },
  ) => Promise<string | null>;
  /** Korrektur bzw. Nachtrag als Ereignis. Gibt den Fehlertext zurück, sonst null. */
  ereignisAnlegen: (
    briefkastenId: string,
    art: Exclude<Ereignisart, "verbleib">,
    wert: string | null,
  ) => Promise<string | null>;
  /** Verbleib zur Arbeitskarte vermerken (Weiterleiten, Bestätigen, Zurückholen). */
  verbleibFuerKarte: (
    karteId: string,
    verbleib: Verbleib,
    details: string | null,
    link: string | null,
  ) => void;
  /** Karte archiviert / zurückgeholt: Verbleib nachziehen (alle Wege laufen hier durch). */
  verbleibArchiviert: (karteId: string) => void;
  verbleibZurueckgeholt: (karteId: string, uebergabeEndet: boolean) => void;
  /** Einträge, die anderswo entstanden sind (drive-abholen), dazuholen. */
  nachladen: () => Promise<void>;
}

const Kontext = createContext<StoreWert | null>(null);

export function BriefkastenProvider({ children }: { children: ReactNode }) {
  const { nutzer } = useAuth();
  const { gesellschaften } = useEinstellungen();
  const [eintraege, setEintraege] = useState<Briefkasteneintrag[]>([]);
  const [ereignisse, setEreignisse] = useState<Briefkastenereignis[]>([]);
  const [bereit, setBereit] = useState(false);
  const nutzerId = nutzer?.id ?? null;

  useEffect(() => {
    if (DB) {
      if (!nutzerId) return;
      let lebt = true;
      briefkastenLaden()
        .then((d) => {
          if (!lebt) return;
          setEintraege(d.eintraege);
          setEreignisse(d.ereignisse);
          setBereit(true);
        })
        .catch((e: unknown) => {
          meldung(`Briefkasten: nicht geladen — ${fehlertext(e)}`);
          setBereit(true);
        });
      return () => {
        lebt = false;
      };
    }
    try {
      const roh = localStorage.getItem(SPEICHER);
      // Befund 8: ohne gespeicherten Stand die Beispiel-Scans aus dem Backoffice
      // führen — so ist die Ansicht im Modus local testbar. Nie in Supabase.
      if (!roh) setEintraege(beispielEintraege());
      if (roh) {
        const d = JSON.parse(roh) as {
          eintraege: Briefkasteneintrag[];
          ereignisse: Briefkastenereignis[];
        };
        setEintraege(d.eintraege?.length ? d.eintraege : beispielEintraege());
        setEreignisse(d.ereignisse ?? []);
      }
    } catch {
      // Beschädigter Stand: leer weiter.
    }
    setBereit(true);
  }, [nutzerId]);

  // Modus local: nur anhängen, nie umschreiben — der ganze Stand wird gespiegelt.
  useEffect(() => {
    if (DB || !bereit) return;
    try {
      localStorage.setItem(SPEICHER, JSON.stringify({ eintraege, ereignisse }));
    } catch {
      meldung("Briefkasten: Browser-Speicher voll — Eintrag nicht gesichert.");
    }
  }, [eintraege, ereignisse, bereit]);

  const ereignisSpeichern = useCallback(
    async (x: Omit<Briefkastenereignis, "am" | "von">) => {
      const neu = DB
        ? await ereignisEinfuegen(x)
        : { ...x, am: new Date().toISOString(), von: nutzer?.name ?? null };
      setEreignisse((alt) => [...alt, neu]);
    },
    [nutzer?.name],
  );

  const staende = useMemo(
    () => eintraege.map((e) => stand(e, ereignisse)),
    [eintraege, ereignisse],
  );

  const wert = useMemo<StoreWert>(
    () => ({
      eintraege: staende,
      bereit,

      nachladen: async () => {
        if (!DB) return;
        const d = await briefkastenLaden();
        const vereinen = <T extends { id: string }>(alt: T[], neu: T[]) => {
          const da = new Set(alt.map((x) => x.id));
          return [...alt, ...neu.filter((x) => !da.has(x.id))];
        };
        setEintraege((alt) => vereinen(alt, d.eintraege));
        setEreignisse((alt) => vereinen(alt, d.ereignisse));
      },

      scanAufnehmen: async (datei, { gesellschaftId, karteId }) => {
        const id = neueId();
        const inhalt = await pdfLesen(datei);
        const roh: Omit<Briefkasteneintrag, "eingangAm" | "erstelltVon"> = {
          id,
          gesellschaftId,
          absender: inhalt.text ? absenderImText(inhalt.text, gesellschaften) : null,
          seiten: inhalt.seiten,
          dateiname: datei.name,
          dateityp: datei.type,
          groesseKb: Math.max(1, Math.round(datei.size / 1024)),
          volltext: inhalt.text,
          herkunft: "scan",
          driveDateiId: null,
          karteId,
          pruefsumme: await md5Datei(datei),
        };
        const abgelegt = await dateiAblegen(`briefkasten:${id}`, datei);
        if (!abgelegt) {
          meldung(`Briefkasten: Original von ${datei.name} nicht gespeichert.`);
          return null;
        }
        try {
          const neu = DB
            ? await eintragEinfuegen(roh)
            : { ...roh, eingangAm: new Date().toISOString(), erstelltVon: nutzer?.name ?? null };
          setEintraege((alt) => [neu, ...alt]);
          return id;
        } catch (e) {
          meldung(`Briefkasten: ${datei.name} nicht eingetragen — ${fehlertext(e)}`);
          return null;
        }
      },

      ereignisAnlegen: async (briefkastenId, art, wert) => {
        const s = staende.find((x) => x.eintrag.id === briefkastenId);
        if (!s) return "Eintrag nicht gefunden.";
        try {
          ereignisPruefen(s, art, wert);
          await ereignisSpeichern({
            id: neueId(),
            briefkastenId,
            art,
            wert: wert?.trim() || null,
            verbleib: null,
            link: null,
          });
          return null;
        } catch (e) {
          return e instanceof Briefkastenfehler ? e.message : fehlertext(e);
        }
      },

      verbleibArchiviert: (karteId) => {
        const s = staende.find((x) => x.eintrag.karteId === karteId);
        const v = s && verbleibBeimArchivieren(s);
        if (!s || !v) return;
        ereignisSpeichern({
          id: neueId(),
          briefkastenId: s.eintrag.id,
          art: "verbleib",
          wert: "Karte archiviert",
          verbleib: v,
          link: null,
        }).catch((e: unknown) =>
          meldung(`Briefkasten: Verbleib nicht vermerkt — ${fehlertext(e)}`),
        );
      },

      verbleibZurueckgeholt: (karteId, uebergabeEndet) => {
        const s = staende.find((x) => x.eintrag.karteId === karteId);
        const v = s && verbleibBeimZurueckholen(s, uebergabeEndet);
        if (!s || !v) return;
        ereignisSpeichern({
          id: neueId(),
          briefkastenId: s.eintrag.id,
          art: "verbleib",
          wert: "Karte zurückgeholt",
          verbleib: v.verbleib,
          link: v.link,
        }).catch((e: unknown) =>
          meldung(`Briefkasten: Verbleib nicht vermerkt — ${fehlertext(e)}`),
        );
      },

      verbleibFuerKarte: (karteId, verbleib, details, link) => {
        const s = staende.find((x) => x.eintrag.karteId === karteId);
        if (!s) return;
        ereignisSpeichern({
          id: neueId(),
          briefkastenId: s.eintrag.id,
          art: "verbleib",
          wert: details?.trim() || null,
          verbleib,
          link: link?.trim() || null,
        }).catch((e: unknown) =>
          meldung(`Briefkasten: Verbleib nicht vermerkt — ${fehlertext(e)}`),
        );
      },
    }),
    [staende, bereit, gesellschaften, nutzer?.name, ereignisSpeichern],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useBriefkasten(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useBriefkasten braucht einen BriefkastenProvider.");
  return wert;
}
