/**
 * Nächster Schritt: jedes laufende Objekt hat genau einen, mit Datum.
 * Ohne (oder überfällig) steht das Objekt rot in Liste und Pipeline.
 */
import { CalendarClock } from "lucide-react";
import { useState } from "react";

import { f, naechsterSchrittStand, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";

const ROT = "border-[#E3BDB9] bg-[#FBEDED]";

/** Leiste über der Übersicht: Text und Datum, direkt bearbeitbar. */
export function NaechsterSchrittLeiste({ objekt }: { objekt: Objekt }) {
  const { aendern } = useObjekte();
  const stand = naechsterSchrittStand(objekt);
  const [text, setText] = useState(objekt.naechsterSchritt ?? "");
  if (stand === null) return null;
  const rot = stand === "fehlt" || stand === "ueberfaellig";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 px-6 py-3 md:px-9",
        rot ? "bg-[#FBEDED]" : "bg-flaeche",
      )}
    >
      <CalendarClock size={14} className={rot ? "text-[#9A2727]" : "text-grau-stark"} />
      <span className={cn("mini-label", rot && "text-[#9A2727]")}>Nächster Schritt</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() =>
          text.trim() !== (objekt.naechsterSchritt ?? "") &&
          aendern(objekt.id, { naechsterSchritt: text.trim() || null })
        }
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        placeholder="Was passiert als Nächstes? z. B. Exposé anfordern"
        aria-label="Nächster Schritt"
        className={cn(
          "h-8 min-w-[12rem] flex-1 rounded-xl border bg-grund px-3 text-[0.78rem] text-tinte focus:border-linie-stark focus:outline-none",
          rot && !objekt.naechsterSchritt ? ROT : "border-linie",
        )}
      />
      <input
        type="date"
        value={objekt.naechsterSchrittAm ?? ""}
        onChange={(e) => aendern(objekt.id, { naechsterSchrittAm: e.target.value || null })}
        aria-label="Datum nächster Schritt"
        className={cn(
          "zahl h-8 rounded-xl border bg-grund px-2.5 text-[0.74rem] text-tinte focus:outline-none",
          stand === "ueberfaellig" || !objekt.naechsterSchrittAm ? ROT : "border-linie",
        )}
      />
      {stand === "ueberfaellig" && (
        <span className="text-[0.66rem] font-semibold text-[#9A2727]">überfällig</span>
      )}
    </div>
  );
}

/** Kleine Marke für Liste und Pipeline — nur wenn etwas fehlt oder überfällig ist. */
export function SchrittMarke({ objekt, kurz }: { objekt: Objekt; kurz?: boolean }) {
  const stand = naechsterSchrittStand(objekt);
  if (stand !== "fehlt" && stand !== "ueberfaellig") return null;
  const titel =
    stand === "fehlt"
      ? "Kein nächster Schritt mit Datum"
      : `Nächster Schritt überfällig (${f.datum(objekt.naechsterSchrittAm!)})`;
  return (
    <span
      title={titel}
      className="inline-flex items-center gap-1 rounded-full bg-[#FBE2E2] px-1.5 py-0.5 text-[0.56rem] font-semibold text-[#9A2727]"
    >
      <span className="size-1.5 rounded-full bg-[#CF4848]" />
      {!kurz && (stand === "fehlt" ? "kein Schritt" : "überfällig")}
    </span>
  );
}
