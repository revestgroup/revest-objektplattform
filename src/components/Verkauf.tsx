/**
 * Reiter „Verkauf“ im Projekt (VEREINFACHUNG 15/17): Teilung, Einheiten und
 * Vertrieb an einer Stelle. Oben die Verkaufsart (steuert die Übergabe),
 * dann die eine Einheitenliste mit Soll-Preis und Verkaufsstatus, darunter
 * Teilung und Vertriebsplanung.
 */
import type { ReactNode } from "react";

import { VERKAUFSARTEN, f, type Objekt, type Verkaufsart } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { verkaufsstandVon } from "../lib/projekt";
import { sollpreis } from "../lib/zahlen";
import { cn } from "../lib/utils";
import { Teilung } from "./Teilung";
import { Verkaufsplanung } from "./Verkaufsplanung";

export function Verkaufsblatt({
  objekt,
  einheitenliste,
}: {
  objekt: Objekt;
  einheitenliste: ReactNode;
}) {
  const { aendern } = useObjekte();
  const haus = objekt.objektart !== "etw" && objekt.objektart !== "grundstueck";
  const verkauft = objekt.einheiten.filter(
    (e) => verkaufsstandVon(e) === "beurkundet" || verkaufsstandVon(e) === "uebergeben",
  );
  const soll = objekt.einheiten.reduce((s, e) => s + (sollpreis(e) ?? 0), 0);
  const ist = verkauft.reduce((s, e) => s + (e.verkaufspreisIst ?? sollpreis(e) ?? 0), 0);

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-linie px-4 py-4 md:px-7">
        {haus && (
          <div className="flex items-center gap-2.5">
            <span className="mini-label">Verkaufsart</span>
            <div className="flex rounded-full bg-flaeche-hoch p-0.5">
              {(Object.keys(VERKAUFSARTEN) as Verkaufsart[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() =>
                    aendern(objekt.id, { verkaufsart: v }, `Verkaufsart: ${VERKAUFSARTEN[v]}`)
                  }
                  aria-pressed={objekt.verkaufsart === v}
                  className={cn(
                    "druckbar rounded-full px-3.5 py-1.5 text-[0.68rem] font-semibold",
                    objekt.verkaufsart === v
                      ? "bg-grund text-tinte shadow-sm"
                      : "text-grau hover:text-grau-stark",
                  )}
                >
                  {VERKAUFSARTEN[v]}
                </button>
              ))}
            </div>
            {!objekt.verkaufsart && (
              <span className="text-[0.66rem] text-[#8A5608]">noch offen</span>
            )}
          </div>
        )}
        <div className="flex gap-6 text-[0.7rem] text-grau">
          <span>
            Soll <span className="zahl font-semibold text-tinte">{f.eurKurz(soll)}</span>
          </span>
          <span>
            Verkauft{" "}
            <span className="zahl font-semibold text-tinte">
              {verkauft.length} von {objekt.einheiten.length}
            </span>
            {ist > 0 && <span className="zahl"> · {f.eurKurz(ist)}</span>}
          </span>
        </div>
      </div>

      {einheitenliste}

      {objekt.teilung && (
        <div className="border-t border-linie">
          <div className="px-4 pt-6 md:px-7">
            <span className="mini-label">Teilung</span>
          </div>
          <Teilung objekt={objekt} />
        </div>
      )}

      <div className="border-t border-linie">
        <div className="px-4 pt-6 md:px-7">
          <span className="mini-label">Vertrieb · Verkaufsplanung</span>
        </div>
        <Verkaufsplanung objekt={objekt} />
      </div>
    </div>
  );
}
