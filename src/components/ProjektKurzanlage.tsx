/**
 * „Neues Projekt“ (Nachtrag N2): Kürzel, Adresse, Gesellschaft — fertig.
 * Steht im Backoffice und im Dialog „→ Projekt“, damit es auch ohne den
 * Bereich Projekte erreichbar ist.
 */
import { useState } from "react";

import { geocode } from "../lib/geocode";
import { kuerzelSaeubern, kuerzelVorschlag, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { kurzanlageEntwurf, kurzanlageFehler, type Kurzanlage } from "../lib/projektKurzanlage";
import { Dialog } from "./Dialog";
import { GesellschaftOptionen } from "./GesellschaftFeld";

export function ProjektKurzanlage({
  schliessen,
  angelegt,
}: {
  schliessen: () => void;
  /** Das neue Projekt, z. B. um es im Dialog „→ Projekt“ gleich zu wählen. */
  angelegt?: (o: Objekt) => void;
}) {
  const { objekte, archivierte, anlegen } = useObjekte();
  const alle = [...objekte, ...archivierte];
  const [e, setE] = useState<Kurzanlage>({
    kuerzel: "",
    strasse: "",
    plz: "",
    stadt: "Ulm",
    gesellschaft: "",
  });
  const [kuerzelSelbst, setKuerzelSelbst] = useState(false);
  const [gezeigt, setGezeigt] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const fehler = kurzanlageFehler(e, alle);
  const feld =
    "h-9 w-full rounded-xl border border-linie bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";
  const vergeben = alle.flatMap((o) => (o.kuerzel ? [o.kuerzel] : []));

  function strasseSetzen(strasse: string) {
    setE((alt) => ({
      ...alt,
      strasse,
      // Solange niemand selbst tippt, folgt das Kürzel der Adresse („RAV134“).
      kuerzel: kuerzelSelbst || !strasse.trim() ? alt.kuerzel : kuerzelVorschlag(strasse, vergeben),
    }));
  }

  async function speichern() {
    setGezeigt(true);
    if (Object.keys(fehler).length) return;
    setLaeuft(true);
    let punkt: [number, number] | null = null;
    try {
      punkt = await geocode({ strasse: e.strasse, plz: e.plz, stadt: e.stadt });
    } catch {
      // Ohne Treffer: Stadtkern, mit Hinweis in der Notiz.
    }
    const neu = anlegen(kurzanlageEntwurf(e, punkt));
    setLaeuft(false);
    angelegt?.(neu);
    schliessen();
  }

  const hinweis = (f?: string) =>
    gezeigt && f ? <span className="text-[0.66rem] text-[#9A2727]">{f}</span> : null;

  return (
    <Dialog
      titel="Neues Projekt"
      unterzeile="Kürzel, Adresse, Gesellschaft"
      schliessen={schliessen}
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="mini-label">Straße und Hausnummer</span>
          <input
            value={e.strasse}
            onChange={(x) => strasseSetzen(x.target.value)}
            autoFocus
            className={feld}
          />
          {hinweis(fehler.strasse)}
        </label>
        <div className="grid grid-cols-[7rem_1fr] gap-2.5">
          <label className="flex flex-col gap-1.5">
            <span className="mini-label">PLZ</span>
            <input
              value={e.plz}
              onChange={(x) => setE({ ...e, plz: x.target.value })}
              inputMode="numeric"
              className={feld}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="mini-label">Ort</span>
            <input
              value={e.stadt}
              onChange={(x) => setE({ ...e, stadt: x.target.value })}
              className={feld}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="mini-label">Kürzel (eindeutig)</span>
          <input
            value={e.kuerzel}
            onChange={(x) => {
              setKuerzelSelbst(true);
              setE({ ...e, kuerzel: kuerzelSaeubern(x.target.value) });
            }}
            placeholder="z. B. RAV134"
            className={`${feld} font-mono tracking-wider`}
          />
          {hinweis(fehler.kuerzel)}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="mini-label">Gesellschaft</span>
          <select
            value={e.gesellschaft}
            onChange={(x) => setE({ ...e, gesellschaft: x.target.value })}
            className={feld}
          >
            <option value="">— wählen —</option>
            <GesellschaftOptionen />
          </select>
          {hinweis(fehler.gesellschaft)}
        </label>
        <p className="text-[0.68rem] leading-relaxed text-grau">
          Das Projekt steht danach als „Gekauft“ in der Objektliste. Objektart, Zahlen und
          Unterlagen kommen später am Projekt dazu.
        </p>
        <div className="mt-1 flex justify-end gap-2.5 border-t border-linie pt-4">
          <button
            type="button"
            onClick={schliessen}
            className="druckbar rounded-full px-4 py-2.5 text-[0.7rem] font-medium text-grau-stark"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={() => void speichern()}
            disabled={laeuft}
            className="druckbar rounded-full bg-tinte px-5 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-grund disabled:opacity-40"
          >
            {laeuft ? "Lege an …" : "Projekt anlegen"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
