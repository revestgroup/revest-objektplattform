/**
 * „Straße und Hausnummer“ mit Vorschlägen beim Tippen und Dublettenprüfung
 * (VEREINFACHUNG 12). Vorschläge kommen heute aus bekannten Adressen
 * (Objekte, Ankauf-Eingang); später steckt Google Places (Edge Function)
 * oder Photon hinter `adressVorschlaege` — die Oberfläche bleibt.
 */
import { Building2, ChevronDown, ChevronRight, MapPin } from "lucide-react";
import { useMemo, useState } from "react";

import { useEingang } from "../lib/eingangStore";
import {
  adressVorschlaege,
  gebaeudeHistorie,
  historieText,
  type Adressvorschlag,
} from "../lib/gebaeude";
import { STUFEN, f } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";
import { Huelle } from "./Felder";

export function AdressFeld({
  wert,
  setWert,
  auswaehlen,
  fehler,
  ausserObjektId,
}: {
  wert: string;
  setWert: (v: string) => void;
  /** Ein Vorschlag wurde gewählt: PLZ, Stadt, Stadtteil, Koordinate übernehmen. */
  auswaehlen: (v: Adressvorschlag) => void;
  fehler?: string;
  /** Beim Bearbeiten: das Objekt selbst ist keine Dublette. */
  ausserObjektId?: string;
}) {
  const { objekte, archivierte } = useObjekte();
  const { eingaenge } = useEingang();
  const [offen, setOffen] = useState(false);
  const [aktiv, setAktiv] = useState(0);
  const [historieOffen, setHistorieOffen] = useState(false);
  const alle = useMemo(() => [...objekte, ...archivierte], [objekte, archivierte]);

  const vorschlaege = useMemo(
    () => (offen ? adressVorschlaege(wert, alle, eingaenge).filter((v) => v.strasse !== wert) : []),
    [offen, wert, alle, eingaenge],
  );
  const historie = useMemo(
    () => gebaeudeHistorie(wert, alle, eingaenge, ausserObjektId),
    [wert, alle, eingaenge, ausserObjektId],
  );

  function nehmen(v: Adressvorschlag) {
    auswaehlen(v);
    setOffen(false);
  }

  return (
    <Huelle id="strasse" label="Straße und Hausnummer" pflicht fehler={fehler} breit>
      <div className="relative">
        <input
          id="strasse"
          type="text"
          autoComplete="off"
          value={wert}
          placeholder="Ahornhof 15"
          onChange={(e) => {
            setWert(e.target.value);
            setOffen(true);
            setAktiv(0);
          }}
          onFocus={() => setOffen(true)}
          onBlur={() => setTimeout(() => setOffen(false), 120)}
          onKeyDown={(e) => {
            if (!vorschlaege.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setAktiv((a) => Math.min(a + 1, vorschlaege.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setAktiv((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              nehmen(vorschlaege[aktiv]);
            } else if (e.key === "Escape") setOffen(false);
          }}
          aria-autocomplete="list"
          aria-expanded={vorschlaege.length > 0}
          className={cn(
            "h-11 w-full rounded-xl border bg-flaeche px-3.5 text-[0.86rem] text-tinte placeholder:text-grau focus:border-linie-stark focus:outline-none",
            fehler ? "border-grau-stark" : "border-linie",
          )}
        />
        {vorschlaege.length > 0 && (
          <ul
            role="listbox"
            className="absolute inset-x-0 top-12 z-20 overflow-hidden rounded-xl border border-linie bg-grund shadow-schwebe"
          >
            {vorschlaege.map((v, i) => (
              <li key={`${v.strasse}-${v.plz}`} role="option" aria-selected={i === aktiv}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => nehmen(v)}
                  className={cn(
                    "druckbar flex w-full items-center gap-2 px-3 py-2 text-left text-[0.78rem]",
                    i === aktiv ? "bg-flaeche-hoch" : "hover:bg-flaeche",
                  )}
                >
                  <MapPin size={12} className="shrink-0 text-grau" />
                  <span className="min-w-0 flex-1 truncate text-tinte">{v.strasse}</span>
                  <span className="shrink-0 text-[0.66rem] text-grau">
                    {v.plz} {v.stadt}
                    {v.quelle === "objekt" ? " · bekannt" : " · aus Eingang"}
                  </span>
                </button>
              </li>
            ))}
            <li className="border-t border-linie px-3 py-1.5 text-[0.6rem] text-grau">
              Vorschläge aus bekannten Adressen · Adresssuche (Google/OSM) folgt
            </li>
          </ul>
        )}
      </div>

      {historie && (
        <div className="mt-2 rounded-xl border border-[#EFD9A6] bg-[#FDF8EC] text-[0.72rem] text-[#8A5608]">
          <button
            type="button"
            onClick={() => setHistorieOffen((x) => !x)}
            aria-expanded={historieOffen}
            className="druckbar flex w-full items-center gap-2 px-3 py-2 text-left"
          >
            <Building2 size={13} className="shrink-0" />
            <span className="min-w-0 flex-1 font-medium">{historieText(historie)}</span>
            {historieOffen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>
          {historieOffen && (
            <ul className="border-t border-[#EFD9A6] px-3 py-2">
              {historie.objekte.map((o) => (
                <li key={o.id} className="flex flex-wrap items-baseline gap-x-2 py-0.5">
                  <a
                    href={`/${o.stufe === "angekauft" ? "projekte" : "ankauf"}?objekt=${o.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold underline-offset-2 hover:underline"
                  >
                    {o.bezeichnung?.trim() || o.strasse}
                  </a>
                  <span>{STUFEN[o.stufe].titel}</span>
                  {o.kaufpreis !== null && <span className="zahl">{f.eur(o.kaufpreis)}</span>}
                  {o.archiviertAm && <span className="text-grau">archiviert</span>}
                </li>
              ))}
              {historie.eingaenge.map((e) => (
                <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 py-0.5">
                  <span>Angebot {f.datum(e.eingangAm)}</span>
                  {e.preis !== null && <span className="zahl">{f.eur(e.preis)}</span>}
                  <span className="text-grau">{e.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Huelle>
  );
}
