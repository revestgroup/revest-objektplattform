import { useState } from "react";

import { cn } from "../lib/utils";

/**
 * Kurzanleitung je Checklistenpunkt (Texte in `lib/anleitungen.ts`): ein „?“
 * neben dem Titel klappt zwei, drei Sätze auf. `knopf` steht neben dem Titel,
 * `text` dort, wo die Zeile Platz hat (in Rastern über die ganze Breite).
 */
export function useAnleitung(text: string | undefined, titel: string) {
  const [offen, setOffen] = useState(false);
  const knopf = text ? (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setOffen((x) => !x);
      }}
      aria-expanded={offen}
      aria-label={`Anleitung ${titel}`}
      title="So geht's"
      className={cn(
        "druckbar grid size-4 shrink-0 place-items-center rounded-full text-[0.58rem] font-semibold",
        offen ? "bg-tinte text-white" : "bg-flaeche-hoch text-grau hover:text-tinte",
      )}
    >
      ?
    </button>
  ) : null;
  const anzeige =
    offen && text ? (
      <span className="block max-w-prose rounded-xl bg-flaeche-hoch px-3 py-2 text-[0.68rem] leading-snug font-normal text-grau-stark">
        {text}
      </span>
    ) : null;
  return { knopf, text: anzeige };
}
