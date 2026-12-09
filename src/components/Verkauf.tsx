/**
 * Reiter „Verkauf“ im Projekt (VEREINFACHUNG 15/17): Teilung, Einheiten und
 * Vertrieb an einer Stelle. Oben die Verkaufsart (steuert die Übergabe),
 * dann die eine Einheitenliste mit Soll-Preis und Verkaufsstatus, darunter
 * Teilung und Vertriebsplanung.
 */
import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";

import { useEinstellungen } from "../lib/einstellungenStore";
import {
  VERKAUFSARTEN,
  VERKAUFSSTATUS as VERKAUFSSTAENDE,
  f,
  istEinzelobjekt,
  type Einheit,
  type Objekt,
  type Verkaufsart,
  type Verkaufsstatus,
} from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { verkaufsstandVon } from "../lib/projekt";
import { sollWerte } from "../lib/projektabschluss";
import { sollpreis } from "../lib/zahlen";
import { cn } from "../lib/utils";
import { KontaktChip, KontaktSuche } from "./KontaktWahl";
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
  const { vorgaben, mfhVorgaben } = useEinstellungen();
  const einzel = istEinzelobjekt(objekt);
  const haus = !einzel && objekt.objektart !== "etw" && objekt.objektart !== "grundstueck";
  // N16: Soll aus der Kalkulation, solange die Einheiten keinen Preis tragen — nie „0 €“.
  const sollKalkulation = sollWerte(objekt, vorgaben, mfhVorgaben).verkauf;
  const verkauft = objekt.einheiten.filter(
    (e) => verkaufsstandVon(e) === "beurkundet" || verkaufsstandVon(e) === "uebergeben",
  );
  const soll =
    objekt.einheiten.reduce((s, e) => s + (sollpreis(e) ?? 0), 0) || sollKalkulation || 0;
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
              {einzel
                ? verkauft.length > 0
                  ? "ja"
                  : "nein"
                : `${verkauft.length} von ${objekt.einheiten.length}`}
            </span>
            {ist > 0 && <span className="zahl"> · {f.eurKurz(ist)}</span>}
          </span>
        </div>
      </div>

      {einzel && objekt.einheiten[0] ? (
        <Verkaufskarte
          objekt={objekt}
          einheit={objekt.einheiten[0]}
          sollKalkulation={sollKalkulation}
        />
      ) : (
        einheitenliste
      )}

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

/**
 * N16: Verkauf eines Einzelobjekts — eine Karte statt Einheitenliste.
 * Soll (vorbelegt aus der Kalkulation, änderbar), Ist-Preis, Käufer, Stand und
 * Notartermin. „Beurkundet“ geht über `einheitVerkaufen` (legt den Käufer als
 * Kontakt an); zurück auf frei/reserviert über `einheitVerkaufZurueck`.
 */
function Verkaufskarte({
  objekt,
  einheit: e,
  sollKalkulation,
}: {
  objekt: Objekt;
  einheit: Einheit;
  sollKalkulation: number | null;
}) {
  const { einheitenSetzen, einheitVerkaufen, einheitVerkaufZurueck } = useObjekte();
  const stand = verkaufsstandVon(e);
  const [kaeuferSuche, setKaeuferSuche] = useState(false);
  const kaeuferKontakt = objekt.kontakte.find(
    (k) => k.rolle === "kaeufer" && k.einheitId === e.id && k.name.trim(),
  );
  const [termin, setTermin] = useState(e.verkauftAm?.slice(0, 10) ?? "");
  const [ist, setIst] = useState(e.verkaufspreisIst != null ? String(e.verkaufspreisIst) : "");
  const [fehler, setFehler] = useState<string | null>(null);
  // Verkauf zurücknehmen braucht einen Grund (wie in der Einheitenliste).
  const [zurueck, setZurueck] = useState<Verkaufsstatus | null>(null);
  const [grund, setGrund] = useState("");

  function aendern(teil: Partial<Einheit>) {
    einheitenSetzen(
      objekt.id,
      objekt.einheiten.map((x) => (x.id === e.id ? { ...x, ...teil } : x)),
    );
  }
  const zahl = (t: string) => {
    const n = Number(t.replace(/\./g, "").replace(",", "."));
    return t.trim() && Number.isFinite(n) ? n : null;
  };

  function standSetzen(neu: Verkaufsstatus) {
    setFehler(null);
    const verkauft = !!e.verkauftAm;
    if ((neu === "beurkundet" || neu === "uebergeben") && !verkauft) {
      if (!kaeuferKontakt || !termin) {
        setFehler("Für „beurkundet“ bitte Käufer und Notartermin eintragen.");
        return;
      }
      einheitVerkaufen(objekt.id, e.id, {
        kaeufer: kaeuferKontakt.name,
        kontakt: kaeuferKontakt.email ?? kaeuferKontakt.telefon ?? null,
        preis: zahl(ist) ?? sollpreis(e),
        datum: termin,
      });
      if (neu === "uebergeben") aendern({ verkaufsstatus: "uebergeben" });
      return;
    }
    if ((neu === "frei" || neu === "reserviert") && verkauft) {
      setZurueck(neu);
      return;
    }
    const heute = new Date().toISOString().slice(0, 10);
    aendern({
      verkaufsstatus: neu,
      ...(neu === "uebergeben" && !e.uebergabeAm ? { uebergabeAm: heute } : {}),
      ...(neu === "reserviert" ? { status: "reserviert" as const } : {}),
    });
  }

  const feld =
    "zahl h-9 w-full rounded-xl border border-linie bg-grund px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";

  return (
    <div className="px-4 py-5 md:px-7">
      <div className="rounded-2xl border border-linie bg-flaeche p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="mini-label">Verkauf · {e.bezeichnung}</span>
          <div className="flex rounded-full bg-flaeche-hoch p-0.5">
            {(Object.keys(VERKAUFSSTAENDE) as Verkaufsstatus[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => v !== stand && standSetzen(v)}
                aria-pressed={stand === v}
                className={cn(
                  "druckbar rounded-full px-3 py-1.5 text-[0.66rem] font-semibold",
                  stand === v ? "bg-grund text-tinte shadow-sm" : "text-grau hover:text-grau-stark",
                )}
              >
                {VERKAUFSSTAENDE[v]}
              </button>
            ))}
          </div>
        </div>
        {fehler && <p className="mt-2 text-[0.7rem] text-[#9A2727]">{fehler}</p>}
        {zurueck && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-flaeche-hoch px-3 py-2.5">
            <span className="text-[0.72rem] text-grau-stark">Verkauf zurücknehmen — warum?</span>
            <input
              value={grund}
              onChange={(ev) => setGrund(ev.target.value)}
              autoFocus
              className="h-8 min-w-[12rem] flex-1 rounded-xl border border-linie bg-grund px-3 text-[0.76rem] focus:outline-none"
            />
            <button
              type="button"
              disabled={!grund.trim()}
              onClick={() => {
                einheitVerkaufZurueck(
                  objekt.id,
                  e.id,
                  zurueck === "reserviert" ? "reserviert" : "im_vertrieb",
                  grund.trim(),
                );
                setZurueck(null);
                setGrund("");
              }}
              className="druckbar rounded-full bg-tinte px-3.5 py-1.5 text-[0.66rem] font-semibold text-grund disabled:opacity-40"
            >
              Zurücknehmen
            </button>
            <button
              type="button"
              onClick={() => setZurueck(null)}
              className="text-[0.66rem] text-grau hover:text-tinte"
            >
              Abbrechen
            </button>
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block">
            <span className="mini-label">Soll-Preis</span>
            <input
              defaultValue={e.verkaufspreis ?? sollKalkulation ?? ""}
              key={e.verkaufspreis ?? "leer"}
              onBlur={(ev) => {
                const n = zahl(ev.target.value);
                if (n !== e.verkaufspreis) aendern({ verkaufspreis: n });
              }}
              inputMode="decimal"
              className={cn(feld, "mt-1.5")}
            />
            <span className="mt-1 block text-[0.62rem] text-grau">
              {sollKalkulation != null
                ? `Kalkulation Mid: ${f.eur(sollKalkulation)}`
                : "Aus der Kalkulation, sobald gerechnet"}
            </span>
          </label>
          <label className="block">
            <span className="mini-label">Ist-Preis</span>
            <input
              value={ist}
              onChange={(ev) => setIst(ev.target.value)}
              onBlur={() => {
                const n = zahl(ist);
                if (n !== (e.verkaufspreisIst ?? null)) aendern({ verkaufspreisIst: n });
              }}
              inputMode="decimal"
              placeholder="Tatsächlicher Preis"
              className={cn(feld, "mt-1.5")}
            />
          </label>
          <label className="block">
            <span className="mini-label">Notartermin</span>
            <input
              type="date"
              value={termin}
              onChange={(ev) => setTermin(ev.target.value)}
              onBlur={() => e.verkauftAm && termin && aendern({ verkauftAm: termin })}
              className={cn(feld, "mt-1.5")}
            />
          </label>
          {/* N18: Käufer aus dem Kontaktregister, an dieser Einheit. */}
          <div className="sm:col-span-2">
            <span className="mini-label">Käufer</span>
            <div className="mt-1.5">
              {kaeuferKontakt ? (
                <KontaktChip objekt={objekt} kontakt={kaeuferKontakt} rolleAenderbar={false} />
              ) : kaeuferSuche ? (
                <KontaktSuche
                  objekt={objekt}
                  rolle="kaeufer"
                  einheitId={e.id}
                  schliessen={() => setKaeuferSuche(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setKaeuferSuche(true)}
                  className="druckbar flex h-9 items-center gap-1.5 rounded-full border border-dashed border-linie-stark px-3 text-[0.7rem] font-semibold text-grau-stark hover:text-tinte"
                >
                  <Plus size={12} /> Käufer zuordnen
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
