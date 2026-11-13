/**
 * Löschen absichern (VEREINFACHUNG 10): Archivieren mit Bestätigung und
 * 10 Sekunden „Rückgängig“, Zurückholen im Archiv, endgültig löschen nur GF
 * mit Eintippen des Namens.
 */
import { Archive, RotateCcw, Trash2 } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { cn } from "../lib/utils";
import { Dialog } from "./Dialog";

/* ------------------------------------------------------------------ */
/* Rückgängig-Leiste                                                    */
/* ------------------------------------------------------------------ */

interface Meldung {
  id: number;
  text: string;
  rueckgaengig: () => void;
}

const Kontext = createContext<(text: string, rueckgaengig: () => void) => void>(() => {});

export const RUECKGAENGIG_SEKUNDEN = 10;

export function RueckgaengigProvider({ children }: { children: ReactNode }) {
  const [meldung, setMeldung] = useState<Meldung | null>(null);
  const zeit = useRef<ReturnType<typeof setTimeout> | null>(null);

  const zeigen = useCallback((text: string, rueckgaengig: () => void) => {
    if (zeit.current) clearTimeout(zeit.current);
    const id = Date.now();
    setMeldung({ id, text, rueckgaengig });
    zeit.current = setTimeout(
      () => setMeldung((m) => (m?.id === id ? null : m)),
      RUECKGAENGIG_SEKUNDEN * 1000,
    );
  }, []);

  useEffect(() => () => void (zeit.current && clearTimeout(zeit.current)), []);

  return (
    <Kontext.Provider value={zeigen}>
      {children}
      {meldung && (
        <div
          role="status"
          className="eintritt fixed bottom-5 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-3 overflow-hidden rounded-full bg-tinte py-2 pr-2 pl-4 text-[0.74rem] text-grund shadow-schwebe"
        >
          <span className="max-w-[60vw] truncate">{meldung.text}</span>
          <button
            type="button"
            onClick={() => {
              meldung.rueckgaengig();
              setMeldung(null);
            }}
            className="druckbar flex items-center gap-1 rounded-full bg-grund/15 px-3 py-1 text-[0.68rem] font-semibold"
          >
            <RotateCcw size={12} />
            Rückgängig
          </button>
          <span
            key={meldung.id}
            aria-hidden
            className="absolute bottom-0 left-0 h-0.5 w-full origin-left bg-grund/50"
            style={{ animation: `schwinden ${RUECKGAENGIG_SEKUNDEN}s linear forwards` }}
          />
        </div>
      )}
      <style>{`@keyframes schwinden { from { transform: scaleX(1) } to { transform: scaleX(0) } }`}</style>
    </Kontext.Provider>
  );
}

/** `zeigen("Objekt archiviert", () => zurueckholen(id))` */
export function useRueckgaengig() {
  return useContext(Kontext);
}

/* ------------------------------------------------------------------ */
/* Dialoge                                                              */
/* ------------------------------------------------------------------ */

export function ArchivierenDialog({
  art,
  name,
  hinweis,
  bestaetigen,
  schliessen,
}: {
  /** „Objekt“, „Projekt“, „Kontakt“ */
  art: string;
  name: string;
  hinweis?: string;
  bestaetigen: () => void;
  schliessen: () => void;
}) {
  return (
    <Dialog titel={`${art} archivieren?`} unterzeile={`„${name}“`} schliessen={schliessen}>
      <p className="text-[0.78rem] leading-relaxed text-grau-stark">
        {hinweis ??
          `Für Fehleinträge und Doppelte. Der ${art.toLowerCase() === "kontakt" ? "Kontakt" : "Eintrag"} verschwindet aus allen Listen und lässt sich jederzeit im Archiv zurückholen. Gelöscht wird nichts.`}
      </p>
      <div className="mt-6 flex justify-end gap-2.5 border-t border-linie pt-5">
        <button
          type="button"
          onClick={schliessen}
          className="druckbar rounded-full border border-linie-stark px-4 py-2.5 text-[0.7rem] font-medium text-tinte"
        >
          Abbrechen
        </button>
        <button
          type="button"
          onClick={() => {
            bestaetigen();
            schliessen();
          }}
          className="druckbar flex items-center gap-1.5 rounded-full bg-[#9A2727] px-5 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-white"
        >
          <Archive size={12} />
          Archivieren
        </button>
      </div>
    </Dialog>
  );
}

/** Endgültig löschen — nur GF, nur im Archiv, mit Eintippen des Namens. */
export function LoeschenDialog({
  name,
  hinweis,
  bestaetigen,
  schliessen,
}: {
  name: string;
  hinweis?: string;
  bestaetigen: () => void;
  schliessen: () => void;
}) {
  const [eingabe, setEingabe] = useState("");
  const passt = eingabe.trim().toLowerCase() === name.trim().toLowerCase();
  return (
    <Dialog titel="Endgültig löschen" unterzeile={name} schliessen={schliessen}>
      <p className="text-[0.78rem] leading-relaxed text-grau-stark">
        {hinweis ??
          "Das lässt sich nicht rückgängig machen. Nur für echte Löschwünsche (z. B. DSGVO). Zum Bestätigen den Namen eintippen:"}
      </p>
      <p className="mt-2 rounded-lg bg-flaeche-hoch px-3 py-1.5 font-mono text-[0.74rem] text-tinte">
        {name}
      </p>
      <input
        autoFocus
        value={eingabe}
        onChange={(e) => setEingabe(e.target.value)}
        aria-label="Name zur Bestätigung"
        className="mt-3 h-10 w-full rounded-xl border border-linie-stark bg-grund px-3 text-[0.8rem] text-tinte focus:outline-none"
      />
      <div className="mt-6 flex justify-end gap-2.5 border-t border-linie pt-5">
        <button
          type="button"
          onClick={schliessen}
          className="druckbar rounded-full border border-linie-stark px-4 py-2.5 text-[0.7rem] font-medium text-tinte"
        >
          Abbrechen
        </button>
        <button
          type="button"
          disabled={!passt}
          onClick={() => {
            bestaetigen();
            schliessen();
          }}
          className="druckbar flex items-center gap-1.5 rounded-full bg-[#9A2727] px-5 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-white disabled:opacity-30"
        >
          <Trash2 size={12} />
          Endgültig löschen
        </button>
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Archivliste                                                          */
/* ------------------------------------------------------------------ */

export interface Archiveintrag {
  id: string;
  name: string;
  unterzeile: string;
  archiviertAm: string | null | undefined;
  /** Endgültig löschen gesperrt (z. B. Kontakt hängt noch an Objekten) — mit Grund. */
  gesperrt?: string | null;
}

export function Archivliste({
  eintraege,
  istGf,
  zurueckholen,
  loeschen,
  leer,
}: {
  eintraege: Archiveintrag[];
  istGf: boolean;
  zurueckholen: (id: string) => void;
  loeschen: (id: string) => void;
  leer: string;
}) {
  const [loeschDialog, setLoeschDialog] = useState<Archiveintrag | null>(null);
  if (eintraege.length === 0)
    return (
      <p className="px-4 py-10 text-center text-[0.78rem] text-grau sm:px-6 md:px-10">{leer}</p>
    );
  return (
    <>
      <ul className="divide-y divide-linie border-y border-linie">
        {eintraege.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6 md:px-10">
            <Archive size={14} className="shrink-0 text-grau" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.82rem] font-medium text-tinte">{e.name}</span>
              <span className="block truncate text-[0.66rem] text-grau">
                {e.unterzeile}
                {e.archiviertAm &&
                  ` · archiviert am ${new Date(e.archiviertAm).toLocaleDateString("de-DE")}`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => zurueckholen(e.id)}
              className="druckbar flex items-center gap-1 rounded-full border border-linie-stark px-3 py-1.5 text-[0.66rem] font-semibold text-tinte"
            >
              <RotateCcw size={11} />
              Zurückholen
            </button>
            {istGf && (
              <button
                type="button"
                disabled={!!e.gesperrt}
                title={e.gesperrt ?? "Nur Geschäftsführung, mit Eintippen des Namens"}
                onClick={() => setLoeschDialog(e)}
                className={cn(
                  "druckbar flex items-center gap-1 rounded-full px-3 py-1.5 text-[0.66rem] text-grau hover:text-[#9A2727]",
                  e.gesperrt && "cursor-not-allowed opacity-40 hover:text-grau",
                )}
              >
                <Trash2 size={11} />
                Endgültig löschen
              </button>
            )}
          </li>
        ))}
      </ul>
      {loeschDialog && (
        <LoeschenDialog
          name={loeschDialog.name}
          bestaetigen={() => loeschen(loeschDialog.id)}
          schliessen={() => setLoeschDialog(null)}
        />
      )}
    </>
  );
}
