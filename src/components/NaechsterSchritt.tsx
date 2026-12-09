/**
 * Nächster Schritt: jedes laufende Objekt hat genau einen, mit Datum.
 * N9/N10: Vorschläge je Stufe als Chips, Datum per Knopf (morgen · +3 Tage ·
 * +1 Woche), Haken „Erledigt“ schreibt in den Verlauf und fragt nach dem
 * nächsten. Weiß statt rote Fläche — fehlt oder überfällig nur als roter Punkt.
 */
import { CalendarClock, Check } from "lucide-react";
import { useState } from "react";

import { f, naechsterSchrittStand, type Ankaufsstufe, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";

/** Vorschläge je Stufe (Board „Ankauf · Übersicht neu“). */
export const SCHRITT_VORSCHLAEGE: Partial<Record<Ankaufsstufe, string[]>> = {
  neu: ["Unterlagen anfordern", "Exposé prüfen", "Absagen"],
  unterlagen: ["Beim Makler nachfassen", "Unterlagen sichten"],
  qualifiziert: ["Besichtigung vereinbaren", "Kalkulation grob rechnen"],
  besichtigt: ["Angebot schreiben", "Kalkulation prüfen", "Nachfassen"],
  angebot: ["Beim Makler nachfassen", "Bankpaket senden"],
  nachfassen: ["Nachfassen", "Notartermin klären"],
};

function inTagen(n: number, heute: Date = new Date()): string {
  const d = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const DATUMSKNOEPFE: [string, number][] = [
  ["morgen", 1],
  ["+3 Tage", 3],
  ["+1 Woche", 7],
];

/** Leiste über der Übersicht: Text und Datum, direkt bearbeitbar. */
export function NaechsterSchrittLeiste({ objekt }: { objekt: Objekt }) {
  const { aendern, notizAnhaengen } = useObjekte();
  const stand = naechsterSchrittStand(objekt);
  const [text, setText] = useState(objekt.naechsterSchritt ?? "");
  const [gerade, setGerade] = useState<string | null>(null);
  if (stand === null) return null;
  const rot = stand === "fehlt" || stand === "ueberfaellig";
  const vorschlaege = (SCHRITT_VORSCHLAEGE[objekt.stufe] ?? []).filter(
    (v) => v !== objekt.naechsterSchritt,
  );

  function setzen(neu: string) {
    setText(neu);
    aendern(objekt.id, {
      naechsterSchritt: neu,
      naechsterSchrittAm: objekt.naechsterSchrittAm ?? inTagen(1),
    });
  }

  function erledigt() {
    const t = objekt.naechsterSchritt?.trim();
    if (!t) return;
    notizAnhaengen(objekt.id, `Erledigt: ${t}`);
    aendern(objekt.id, { naechsterSchritt: null, naechsterSchrittAm: null });
    setText("");
    setGerade(t);
  }

  return (
    <div className="bg-grund px-6 py-3 md:px-9">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarClock size={14} className="text-grau-stark" />
        <span className="mini-label">Nächster Schritt</span>
        {rot && (
          <span className="flex items-center gap-1 text-[0.66rem] font-semibold text-[#9A2727]">
            <span className="size-1.5 rounded-full bg-[#CF4848]" />
            {stand === "fehlt" ? "fehlt" : "überfällig"}
          </span>
        )}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() =>
            text.trim() !== (objekt.naechsterSchritt ?? "") &&
            aendern(objekt.id, { naechsterSchritt: text.trim() || null })
          }
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          placeholder={gerade ? `„${gerade}“ erledigt — und jetzt?` : "Was passiert als Nächstes?"}
          aria-label="Nächster Schritt"
          className="h-8 min-w-[12rem] flex-1 rounded-xl border border-linie bg-grund px-3 text-[0.78rem] text-tinte focus:border-linie-stark focus:outline-none"
        />
        <input
          type="date"
          value={objekt.naechsterSchrittAm ?? ""}
          onChange={(e) => aendern(objekt.id, { naechsterSchrittAm: e.target.value || null })}
          aria-label="Datum nächster Schritt"
          className="zahl h-8 rounded-xl border border-linie bg-grund px-2.5 text-[0.74rem] text-tinte focus:outline-none"
        />
        {DATUMSKNOEPFE.map(([titel, n]) => (
          <button
            key={titel}
            type="button"
            onClick={() => aendern(objekt.id, { naechsterSchrittAm: inTagen(n) })}
            className="druckbar rounded-full border border-linie px-2.5 py-1 text-[0.64rem] font-medium text-grau-stark hover:border-linie-stark"
          >
            {titel}
          </button>
        ))}
        {objekt.naechsterSchritt?.trim() && (
          <button
            type="button"
            onClick={erledigt}
            title="Erledigt — in den Verlauf schreiben und den nächsten Schritt festlegen"
            className="druckbar flex items-center gap-1 rounded-full border border-linie px-2.5 py-1 text-[0.64rem] font-medium text-grau-stark hover:border-[#2F8A57] hover:text-[#2F8A57]"
          >
            <Check size={11} strokeWidth={2.5} />
            Erledigt
          </button>
        )}
      </div>
      {vorschlaege.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[1.4rem]">
          {gerade && <span className="mr-1 text-[0.64rem] text-grau">Nächster Schritt?</span>}
          {vorschlaege.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setzen(v);
                setGerade(null);
              }}
              className={cn(
                "druckbar rounded-full border border-dashed border-linie-stark px-2.5 py-0.5 text-[0.64rem] text-grau-stark hover:border-tinte hover:text-tinte",
              )}
            >
              {v}
            </button>
          ))}
        </div>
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
