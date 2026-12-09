/**
 * Meldungen der Datenschicht (S4): nicht Gespeichertes bleibt sichtbar, bis man
 * es wegklickt. Unten rechts, über allem, am Telefon über der Leiste.
 */
import { AlertTriangle, Info, X } from "lucide-react";
import { useEffect, useState } from "react";

import { meldungWeg, meldungenHoeren, type Datenmeldung } from "../lib/db/meldungen";
import { cn } from "../lib/utils";

export function DbMeldung() {
  const [liste, setListe] = useState<Datenmeldung[]>([]);
  useEffect(() => meldungenHoeren(setListe), []);
  if (liste.length === 0) return null;
  return (
    <div
      className="fixed right-4 bottom-[4.5rem] z-[80] flex w-[min(26rem,calc(100vw-2rem))] flex-col gap-2 md:bottom-4"
      aria-live="assertive"
    >
      {liste.map((m) => (
        <div
          key={m.id}
          role={m.art === "fehler" ? "alert" : "status"}
          className={cn(
            "eintritt flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[0.76rem] leading-relaxed shadow-karte",
            m.art === "fehler"
              ? "border-[#FBE2E2] bg-flaeche text-[#9A2727]"
              : "border-linie bg-flaeche text-tinte",
          )}
        >
          {m.art === "fehler" ? (
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          ) : (
            <Info size={15} className="mt-0.5 shrink-0 text-grau" />
          )}
          <span className="min-w-0 flex-1">{m.text}</span>
          <button
            type="button"
            onClick={() => meldungWeg(m.id)}
            aria-label="Meldung schließen"
            className="druckbar -mr-1 rounded-full p-1 text-grau hover:text-tinte"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
