/**
 * Backoffice im Browser — gleiche Bauart wie die übrigen Speicher: State plus
 * localStorage-Spiegel. Dateivorschauen (blob:) überleben keinen Reload und
 * werden vor dem Speichern geleert; die Karte selbst bleibt.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  artAusName,
  titelAusName,
  Uebergabefehler,
  archivieren as archivierenRein,
  uebergabeSetzen as uebergabeSetzenRein,
  weiterleiten as weiterleitenRein,
  zurueckholen as zurueckholenRein,
  type Uebergabestatus,
  type Backofficekarte,
  type Spalte,
  type Weiterleitung,
} from "./backoffice";
import type { Mail } from "./mailToBoard";
import { MOCK_BACKOFFICE } from "./mockBackoffice";

import { gesellschaftAusAltwert } from "./gesellschaften";
import { useAufgaben } from "./aufgabenStore";
import { aufgabeAlsKarte, istKarte, karteAlsAufgabe } from "./boardAufgaben";
import { dateiAblegen } from "./dateispeicher";
import { useBriefkasten } from "./briefkastenStore";
import { DATENQUELLE } from "./db/client";

const SPEICHER = "revest.backoffice.v1";

let zaehler = Date.now();
export function neueKartenId(praefix = "bo") {
  zaehler += 1;
  return `${praefix}-${zaehler.toString(36)}`;
}

interface StoreWert {
  karten: Backofficekarte[];
  bereit: boolean;
  /**
   * Je Datei eine Karte im Posteingang. Mit Gesellschaft = Scan aus deren
   * „000 Posteingang“ (bis Drive von Hand gewählt); der Inhalt landet bis S4 im Browser.
   */
  dateienAufnehmen: (dateien: File[], scan?: { gesellschaft: string } | null) => void;
  /** Reines To-do ohne Datei. */
  todoAnlegen: (titel: string) => Backofficekarte;
  /** Mail to Board: eine Karte im Posteingang, Anhang als Datei, Text als Notiz. */
  mailAufnehmen: (mail: Mail, objektId: string | null) => Backofficekarte;
  aendern: (id: string, teil: Partial<Backofficekarte>) => void;
  verschieben: (id: string, spalte: Spalte) => void;
  weiterleiten: (id: string, ziel: Weiterleitung, details: string) => void;
  /** Gibt den Fehlertext zurück, wenn etwas fehlt (Nachweis, Grund) — sonst null. */
  uebergabeSetzen: (
    id: string,
    status: Uebergabestatus,
    angaben: { link?: string | null; grund?: string | null },
    wer?: string | null,
  ) => string | null;
  archivieren: (id: string, wer?: string | null) => void;
  zurueckholen: (id: string) => void;
}

const Kontext = createContext<StoreWert | null>(null);

function vermerk(k: Backofficekarte, text: string): Backofficekarte {
  return { ...k, verlauf: [...k.verlauf, { zeitpunkt: new Date().toISOString(), text }] };
}

/** Vorschauen (blob:) nur in dieser Sitzung — sie überleben keinen Reload. */
const VORSCHAU = new Map<string, string>();
/** Merker der einmaligen Übernahme der Karten in die Aufgaben (V6). */
const SPEICHER_UEBERNAHME = "revest.backoffice.uebernahme.v1";

/**
 * Seit V6 liegt das Board in der Aufgabenliste (Karten = Aufgaben mit
 * Kartenteil, wie `aufgaben` + `scan_belege` in Supabase). Dieser Speicher
 * behält seine Funktionen; gelesen und geschrieben wird über die Aufgaben.
 * Der alte Schlüssel `revest.backoffice.v1` bleibt unangetastet.
 */
export function BackofficeProvider({ children }: { children: ReactNode }) {
  const { alleAufgaben, alleSetzen, bereit: aufgabenBereit } = useAufgaben();
  const { scanAufnehmen, verbleibFuerKarte } = useBriefkasten();
  const [uebernommen, setUebernommen] = useState(false);

  useEffect(() => {
    if (!aufgabenBereit || uebernommen) return;
    // Modus supabase: keine Übernahme aus dem Browser (das macht S5 gezielt), keine Beispielkarten.
    if (DATENQUELLE === "supabase") {
      setUebernommen(true);
      return;
    }
    try {
      if (!localStorage.getItem(SPEICHER_UEBERNAHME)) {
        const roh = localStorage.getItem(SPEICHER);
        const alt = roh ? (JSON.parse(roh) as Backofficekarte[]) : MOCK_BACKOFFICE;
        const karten = alt.map((k) => ({
          ...k,
          // Seit V1 IDs aus der Gesellschaftsliste; Unbekanntes bleibt als Text.
          gesellschaft: k.gesellschaft
            ? (gesellschaftAusAltwert(k.gesellschaft) ?? k.gesellschaft)
            : null,
        }));
        alleSetzen((alle) => {
          const ids = new Set(alle.map((a) => a.id));
          return [...alle, ...karten.filter((k) => !ids.has(k.id)).map(karteAlsAufgabe)];
        });
        localStorage.setItem(SPEICHER_UEBERNAHME, new Date().toISOString());
      }
    } catch {
      // Beschädigter alter Stand: ohne Übernahme weiter.
    }
    setUebernommen(true);
  }, [aufgabenBereit, uebernommen, alleSetzen]);

  const bereit = aufgabenBereit && uebernommen;
  const karten = useMemo(
    () => alleAufgaben.filter(istKarte).map((a) => aufgabeAlsKarte(a, VORSCHAU.get(a.id))),
    [alleAufgaben],
  );

  /** Wie früher `setKarten`, nur auf den Karten innerhalb der Aufgaben. */
  const setKarten = useCallback(
    (bauen: (alt: Backofficekarte[]) => Backofficekarte[]) =>
      alleSetzen((alle) => {
        const vorher = alle.filter(istKarte).map((a) => aufgabeAlsKarte(a, VORSCHAU.get(a.id)));
        const nachher = bauen(vorher);
        for (const k of nachher) if (k.datei?.vorschau) VORSCHAU.set(k.id, k.datei.vorschau);
        const neu = new Map(nachher.map((k) => [k.id, karteAlsAufgabe(k)]));
        const ohneKarten = alle.filter((a) => !istKarte(a));
        // Bestehende Karten an ihrer Stelle, neue vorn (wie bisher im Board).
        const bleiben = alle.filter((a) => istKarte(a) && neu.has(a.id)).map((a) => neu.get(a.id)!);
        const dazu = nachher
          .filter((k) => !alle.some((a) => a.id === k.id))
          .map((k) => neu.get(k.id)!);
        return [...dazu, ...ohneKarten, ...bleiben];
      }),
    [alleSetzen],
  );

  const mutieren = useCallback(
    (id: string, bauen: (k: Backofficekarte) => Backofficekarte) =>
      setKarten((alt) => alt.map((k) => (k.id === id ? bauen(k) : k))),
    [setKarten],
  );

  const wert = useMemo<StoreWert>(
    () => ({
      karten,
      bereit,

      dateienAufnehmen: (dateien, scan) => {
        const jetzt = new Date().toISOString();
        const neu = dateien.map((d): Backofficekarte => ({
          id: neueKartenId(),
          titel: titelAusName(d.name),
          spalte: "posteingang",
          art: artAusName(d.name),
          quelle: scan ? "scan" : "upload",
          eingangAm: jetzt,
          datei: {
            name: d.name,
            typ: d.type,
            groesseKb: Math.max(1, Math.round(d.size / 1024)),
            vorschau: URL.createObjectURL(d),
          },
          objektId: null,
          // Gesellschaft ergibt sich aus dem Posteingang, in den gescannt wurde.
          gesellschaft: scan?.gesellschaft ?? null,
          faelligAm: null,
          notizen: null,
          checkliste: [],
          zugewiesen: null,
          uebergabe: null,
          verlauf: [
            { zeitpunkt: jetzt, text: scan ? `Gescannt: ${d.name}` : `Hochgeladen: ${d.name}` },
          ],
        }));
        neu.forEach((k, i) => void dateiAblegen(`karte:${k.id}`, dateien[i]));
        // Nur Scans kommen in den Briefkasten (Posteingangsbuch) — dort bleibt das Original unverändert.
        if (scan)
          dateien.forEach(
            (d, i) =>
              void scanAufnehmen(d, { gesellschaftId: scan.gesellschaft, karteId: neu[i].id }),
          );
        setKarten((alt) => [...neu, ...alt]);
      },

      mailAufnehmen: (mail, objektId) => {
        const jetzt = new Date().toISOString();
        const [erster, ...weitere] = mail.anhaenge;
        const von = mail.absender
          ? `${mail.absender}${mail.absenderEmail ? ` <${mail.absenderEmail}>` : ""}`
          : mail.absenderEmail;
        const k: Backofficekarte = {
          id: neueKartenId(),
          titel: mail.betreff ?? (mail.absender ? `Mail von ${mail.absender}` : "Mail"),
          spalte: "posteingang",
          art: artAusName(`${mail.betreff ?? ""} ${mail.anhaenge.map((a) => a.name).join(" ")}`),
          quelle: "mail",
          eingangAm: mail.datum ?? jetzt,
          datei: erster
            ? {
                name: erster.name,
                typ: erster.typ,
                groesseKb: erster.inhalt ? Math.max(1, Math.round(erster.inhalt.length / 1024)) : 1,
                vorschau: erster.inhalt
                  ? URL.createObjectURL(
                      new Blob([erster.inhalt as BlobPart], { type: erster.typ || undefined }),
                    )
                  : null,
              }
            : null,
          objektId,
          gesellschaft: null,
          faelligAm: null,
          notizen:
            [
              von ? `Von: ${von}` : null,
              mail.text || null,
              weitere.length ? `Weitere Anhänge: ${weitere.map((a) => a.name).join(", ")}` : null,
            ]
              .filter(Boolean)
              .join("\n\n") || null,
          checkliste: [],
          zugewiesen: null,
          uebergabe: null,
          verlauf: [{ zeitpunkt: jetzt, text: `Per Mail eingegangen${von ? ` von ${von}` : ""}` }],
        };
        // Den ersten Anhang wie einen Scan ablegen (Browser bzw. Supabase), damit er nach dem Neuladen noch da ist.
        if (erster?.inhalt)
          void dateiAblegen(
            `karte:${k.id}`,
            new Blob([erster.inhalt as BlobPart], { type: erster.typ || undefined }),
          );
        setKarten((alt) => [k, ...alt]);
        return k;
      },

      todoAnlegen: (titel) => {
        const jetzt = new Date().toISOString();
        const k: Backofficekarte = {
          id: neueKartenId(),
          titel,
          spalte: "posteingang",
          art: "todo",
          quelle: "hand",
          eingangAm: jetzt,
          datei: null,
          objektId: null,
          gesellschaft: null,
          faelligAm: null,
          notizen: null,
          checkliste: [],
          zugewiesen: null,
          uebergabe: null,
          verlauf: [{ zeitpunkt: jetzt, text: "Karte angelegt" }],
        };
        setKarten((alt) => [k, ...alt]);
        return k;
      },

      aendern: (id, teil) => mutieren(id, (k) => ({ ...k, ...teil })),

      verschieben: (id, spalte) =>
        mutieren(id, (k) =>
          k.spalte === spalte
            ? k
            : vermerk({ ...k, spalte }, `Verschoben nach ${spalte.replace("_", " ")}`),
        ),

      weiterleiten: (id, ziel, details) => {
        mutieren(id, (k) => weiterleitenRein(k, ziel, details));
        verbleibFuerKarte(id, ziel, details, null);
      },

      uebergabeSetzen: (id, status, angaben, wer) => {
        const k = karten.find((x) => x.id === id);
        if (!k) return "Karte nicht gefunden.";
        try {
          const neu = uebergabeSetzenRein(k, status, angaben, new Date(), wer);
          mutieren(id, () => neu);
          if (status === "bestaetigt" && neu.uebergabe)
            verbleibFuerKarte(
              id,
              neu.uebergabe.ziel,
              neu.uebergabe.details,
              neu.uebergabe.link ?? null,
            );
          return null;
        } catch (e) {
          if (e instanceof Uebergabefehler) return e.message;
          throw e;
        }
      },

      archivieren: (id, wer) => mutieren(id, (k) => archivierenRein(k, new Date(), wer)),

      zurueckholen: (id) => {
        const k = karten.find((x) => x.id === id);
        mutieren(id, (x) => zurueckholenRein(x));
        if (k?.uebergabe) verbleibFuerKarte(id, "offen", "Zurückgeholt in den Posteingang", null);
      },
    }),
    [karten, bereit, mutieren, setKarten, scanAufnehmen, verbleibFuerKarte],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useBackoffice(): StoreWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useBackoffice braucht einen BackofficeProvider.");
  return wert;
}
