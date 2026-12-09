/**
 * Stufenleiste (N12/N10): die sechs echten Schritte als durchgehende
 * Pfeil-Segmente — erledigte in sanften Gelbtönen, die aktuelle schwarz,
 * kommende hellgrau. Ein Klick setzt die Stufe. Rechts als ruhige
 * Kontur-Knöpfe die beiden Ausgänge: „Gekauft“ öffnet den Deal-Dialog,
 * „No Deal“ fragt nach dem Grund (auch Watchlist und Unqualifiziert).
 *
 * Einzige Ausnahme vom sofortigen Wechsel: „Angebot abgegeben“ zeigt den
 * Prüfhinweis, solange Pflichtpunkte der Checkliste offen oder kritisch sind.
 */
import { Check, X } from "lucide-react";
import { useState } from "react";

import {
  STUFEN,
  STUFEN_REIHENFOLGE,
  f,
  istAktiv,
  type Ankaufsstufe,
  type Objekt,
} from "../lib/objekte";
import { cn } from "../lib/utils";
import { AbsageDialog, DealDialog } from "./Deal";
import { useStufenwechsel } from "./Pruefung";

/** Nur die Schritte des Ablaufs — Watchlist und Unqualifiziert sind No-Deal-Gründe. */
const SEGMENTE: Ankaufsstufe[] = STUFEN_REIHENFOLGE.filter((s) => STUFEN[s].bereich === "aktiv");

/** Erledigte Stufen, von links nach rechts leicht kräftiger (Board „Ankauf · Übersicht neu“). */
const ERLEDIGT = ["#F6E7BF", "#F1DCA8", "#EBD08F", "#E5C477", "#DFB964", "#D9AE52"];

export function Stufenleiste({
  objekt,
  zurCheckliste,
}: {
  objekt: Objekt;
  zurCheckliste: () => void;
}) {
  const wechsel = useStufenwechsel(zurCheckliste);
  const [dialog, setDialog] = useState<"deal" | "absage" | null>(null);
  const aktuell = SEGMENTE.indexOf(objekt.stufe);
  const inAblage = STUFEN[objekt.stufe].bereich === "ablage";

  return (
    <div className="border-b border-linie px-4 py-2.5 md:px-7">
      <div className="flex flex-wrap items-center justify-end gap-2 md:flex-nowrap">
        {wechsel.dialog}
        {/* Am Telefon wischbar — sechs Segmente passen dort nicht nebeneinander. */}
        <div className="scroll-reihe flex min-w-0 basis-full overflow-x-auto md:flex-1 md:basis-auto">
          <div className="flex min-w-[36rem] flex-1 md:min-w-0">
            {SEGMENTE.map((s, i) => {
              const ist = s === objekt.stufe;
              const erledigt = istAktiv(objekt.stufe) && aktuell > i;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => !ist && wechsel.setze(objekt, s)}
                  aria-pressed={ist}
                  title={`${STUFEN[s].titel} — ${STUFEN[s].ausgang}`}
                  style={erledigt ? { background: ERLEDIGT[i], color: "#5C4400" } : undefined}
                  className={cn(
                    "druckbar relative -ml-[6px] flex h-9 min-w-0 flex-1 items-center justify-center px-4 text-center text-[0.6rem] leading-[1.15] font-medium first:ml-0 first:pl-3 [clip-path:polygon(0_0,calc(100%-10px)_0,100%_50%,calc(100%-10px)_100%,0_100%,10px_50%)] first:[clip-path:polygon(0_0,calc(100%-10px)_0,100%_50%,calc(100%-10px)_100%,0_100%)] first:rounded-l-full",
                    ist
                      ? "bg-tinte text-grund"
                      : erledigt
                        ? ""
                        : "bg-[#EEF1F5] text-[#8A9099] hover:text-grau-stark",
                  )}
                >
                  {/* Zweizeilig statt abgeschnitten: „Unterlagen angefordert“. */}
                  <span className="line-clamp-2 break-words">
                    {STUFEN[s].titel.replace("/", "/​")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {objekt.stufe !== "abgesagt" && (
          <button
            type="button"
            onClick={() => setDialog("absage")}
            className="druckbar flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#CCD2DB] bg-flaeche px-3 text-[0.64rem] font-semibold text-grau-stark hover:border-[#9A2727] hover:text-[#9A2727]"
          >
            <X size={12} strokeWidth={2.25} />
            No Deal
          </button>
        )}
        <button
          type="button"
          onClick={() => setDialog("deal")}
          className="druckbar flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#CCD2DB] bg-flaeche px-3.5 text-[0.64rem] font-semibold text-grau-stark hover:border-[#2F8A57] hover:text-[#2F8A57]"
        >
          <Check size={12} strokeWidth={2.5} />
          Gekauft
        </button>

        {dialog === "deal" && <DealDialog objekt={objekt} schliessen={() => setDialog(null)} />}
        {dialog === "absage" && <AbsageDialog objekt={objekt} schliessen={() => setDialog(null)} />}
      </div>
      {/* Ausgangskriterium der aktuellen Stufe: wann es weitergeht. */}
      <p className="mt-1.5 text-[0.66rem] leading-snug text-grau">
        <span className="font-semibold text-grau-stark">{STUFEN[objekt.stufe].titel}:</span>{" "}
        {STUFEN[objekt.stufe].ausgang}
        {objekt.stufe === "watchlist" && objekt.wiedervorlageAm && (
          <> Wiedervorlage am {f.datum(objekt.wiedervorlageAm)}.</>
        )}
        {inAblage && " Ein Klick auf einen Schritt holt es zurück in die Pipeline."}
      </p>
      {objekt.rueckabwicklung && (
        <p className="mt-1 text-[0.66rem] leading-snug text-grau">
          <span className="font-semibold text-grau-stark">Kauf rückgängig</span> am{" "}
          {f.datum(objekt.rueckabwicklung.am)}
          {objekt.rueckabwicklung.von && ` von ${objekt.rueckabwicklung.von}`}:{" "}
          {objekt.rueckabwicklung.grund}
        </p>
      )}
    </div>
  );
}
