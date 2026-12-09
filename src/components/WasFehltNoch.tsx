/**
 * Ein Baustein für alle „Was fehlt noch“-Listen (VEREINFACHUNG 3.5): Checkliste
 * Ankauf, Ummeldungen, Übergabe, Verkaufsunterlagen und Abschluss tragen
 * denselben Kopf — Titel, „x von y erledigt“, grüner Balken, rechts Platz für
 * Knöpfe. Die Inhalte bleiben, wie sie sind.
 */
import { CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../lib/utils";

export function FehltKopf({
  titel,
  erledigt,
  gesamt,
  kritisch = 0,
  fertigText,
  unterzeile,
  rechts,
  className,
}: {
  titel: ReactNode;
  erledigt: number;
  gesamt: number;
  /** Anzahl kritischer Punkte — erscheint rot neben dem Zähler. */
  kritisch?: number;
  /** Erscheint grün, sobald alles erledigt ist (z. B. „Datenraum vollständig“). */
  fertigText?: ReactNode;
  unterzeile?: ReactNode;
  rechts?: ReactNode;
  className?: string;
}) {
  const fertig = gesamt > 0 && erledigt >= gesamt;
  const anteil = gesamt ? Math.min(100, Math.round((erledigt / gesamt) * 100)) : 0;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="mini-label">{titel}</span>
          <span className="zahl text-[0.72rem] text-grau-stark">
            {erledigt} von {gesamt} erledigt
          </span>
          {kritisch > 0 && (
            <span className="text-[0.72rem] font-semibold text-[#9A2727]">{kritisch} kritisch</span>
          )}
          {fertig && fertigText && (
            <span className="flex items-center gap-1 text-[0.72rem] font-semibold text-[#0C5E3A]">
              <CheckCircle2 size={13} /> {fertigText}
            </span>
          )}
        </div>
        {rechts && <div className="flex flex-wrap items-center gap-2">{rechts}</div>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-flaeche-hoch">
        <div
          className="h-1.5 rounded-full bg-[#17935C] transition-[width] duration-200"
          style={{ width: `${anteil}%` }}
        />
      </div>
      {unterzeile && <div className="text-[0.68rem] text-grau">{unterzeile}</div>}
    </div>
  );
}
