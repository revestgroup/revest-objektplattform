/**
 * Reiter „Zahlen“ im Projekt (VEREINFACHUNG 17, Entwürfe „Zahlen“ und
 * „Zahlen MFH“): Kalkulation gegen Ist, Ist-Kosten aus Qonto (bis zur
 * Anbindung von Hand oder als CSV), darunter die Nachberechnung.
 *
 * Rechenkern `lib/zahlen.ts`; hier wird nur angezeigt und gerundet.
 */
import { ChevronDown, ChevronRight, FileUp, Lock, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";

import { useEinstellungen } from "../lib/einstellungenStore";
import { csvLesen, positionVorschlag, type Kostenbuchung } from "../lib/kosten";
import { useKosten } from "../lib/kostenStore";
import { ankaufsstandEinfrieren, f, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { verkaufsstandVon } from "../lib/projekt";
import { cn } from "../lib/utils";
import {
  MIETE,
  aktuelleDaten,
  ankaufsdaten,
  buchungenVon,
  erloesPrognose,
  istJePosition,
  jeEinheit,
  sollAusStand,
  zahlenRechnen,
  type Zahlenzeile,
} from "../lib/zahlen";
import { Nachberechnungsblatt } from "./Nachberechnung";

const eur = (n: number) => f.eur(Math.round(n));
function dif(n: number): string {
  if (Math.abs(n) < 0.5) return "±0 €";
  return `${n > 0 ? "+" : "−"}${f.eur(Math.round(Math.abs(n)))}`;
}
const pz = (n: number | null) =>
  n === null
    ? "—"
    : `${(n * 100).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

const GUT = "text-[#0C5E3A]";
const SCHLECHT = "text-[#9A2727]";

export function Zahlenblatt({ objekt }: { objekt: Objekt }) {
  const { vorgaben, mfhVorgaben } = useEinstellungen();
  const { buchungen } = useKosten();
  const { aendern } = useObjekte();
  const ankauf = ankaufsdaten(objekt);
  const [stand, setStand] = useState<"ankauf" | "aktuell">(ankauf ? "ankauf" : "aktuell");
  const haus = objekt.objektart !== "etw";
  const [ansicht, setAnsicht] = useState<"haus" | "einheit">("haus");

  const eigene = useMemo(() => buchungenVon(objekt, buchungen), [objekt, buchungen]);
  const daten = stand === "ankauf" && ankauf ? ankauf.daten : aktuelleDaten(objekt);
  const soll = useMemo(
    () =>
      sollAusStand(
        objekt,
        daten,
        vorgaben,
        stand === "ankauf" && ankauf ? "ankauf" : "aktuell",
        mfhVorgaben,
      ),
    [objekt, daten, vorgaben, stand, ankauf, mfhVorgaben],
  );
  const r = useMemo(
    () =>
      zahlenRechnen(
        soll,
        istJePosition(objekt, eigene),
        objekt.positionenAbgeschlossen ?? {},
        erloesPrognose(objekt, soll.erloes),
      ),
    [soll, objekt, eigene],
  );
  const positionen = useMemo(
    () => [
      ...r.gruppen.flatMap((g) =>
        g.zeilen.map((z) => ({ id: z.id, titel: `${g.titel} · ${z.titel}` })),
      ),
      ...(haus ? [{ id: MIETE, titel: "Laufend · Mieteinnahmen" }] : []),
    ],
    [r, haus],
  );

  function abschliessen(id: string) {
    const alt = objekt.positionenAbgeschlossen ?? {};
    const neu = { ...alt };
    if (neu[id]) delete neu[id];
    else neu[id] = new Date().toISOString().slice(0, 10);
    aendern(objekt.id, { positionenAbgeschlossen: neu });
  }

  const verkauftAnzahl = objekt.einheiten.filter((e) =>
    ["beurkundet", "uebergeben"].includes(verkaufsstandVon(e)),
  ).length;
  const kacheln = haus
    ? [
        {
          name: "Gewinn kalkuliert",
          wert: eur(r.gewinnSoll),
          unter: `${pz(r.erloesSoll ? r.gewinnSoll / r.erloesSoll : null)} auf Erlös`,
          ton: "",
        },
        {
          name: "Gewinn Prognose",
          wert: eur(r.gewinnPrognose),
          unter: "verkaufte Einheiten mit Ist-Preis",
          ton: r.abweichung >= 0 ? GUT : SCHLECHT,
        },
        {
          name: "Verkauft",
          wert: `${verkauftAnzahl} von ${objekt.einheiten.length}`,
          unter: objekt.verkaufsart === "global" ? "Globalverkauf" : "Einzelverkauf",
          ton: "",
        },
        {
          name: "Mieteinnahmen bisher",
          wert: eur(r.miete.ist),
          unter: `von ${eur(r.miete.soll)} geplant`,
          ton: "",
        },
      ]
    : [
        {
          name: "Gewinn kalkuliert",
          wert: eur(r.gewinnSoll),
          unter: `bei ${eur(r.erloesSoll)} Verkauf · ${pz(r.kostenSoll ? r.gewinnSoll / r.kostenSoll : null)}`,
          ton: "",
        },
        {
          name: "Gewinn Prognose",
          wert: eur(r.gewinnPrognose),
          unter: "offene Positionen mit Soll gerechnet",
          ton: r.abweichung >= 0 ? GUT : SCHLECHT,
        },
        {
          name: "Abweichung",
          wert: dif(r.abweichung),
          unter: "gegen Kalkulation",
          ton: r.abweichung >= 0 ? GUT : SCHLECHT,
        },
        {
          name: "Bisher bezahlt",
          wert: eur(r.kostenIst),
          unter: `${r.bezahltQuote === null ? "—" : Math.round(r.bezahltQuote * 100)} % des Budgets`,
          ton: "",
        },
      ];

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-7">
      {/* ----- Kopf: Stand und Ansicht ----- */}
      <div className="flex flex-wrap items-center gap-3">
        <Umschalter
          werte={[
            ["ankauf", "Stand Ankauf"],
            ["aktuell", "Aktuell"],
          ]}
          wert={stand}
          setze={(v) => setStand(v as "ankauf" | "aktuell")}
        />
        {haus && objekt.einheiten.length > 0 && (
          <Umschalter
            werte={[
              ["haus", "Haus gesamt"],
              ["einheit", "Je Einheit"],
            ]}
            wert={ansicht}
            setze={(v) => setAnsicht(v as "haus" | "einheit")}
          />
        )}
        <span className="flex items-center gap-1.5 text-[0.68rem] text-grau">
          {stand === "ankauf" && ankauf ? (
            <>
              <Lock size={11} /> Eingefroren beim Deal am {f.datum(ankauf.am)} · nicht änderbar
            </>
          ) : (
            "Die laufende Kalkulation des Objekts — anpassen im Reiter Verkauf bzw. in der Kalkulation."
          )}
        </span>
        {stand === "ankauf" && !ankauf && (
          <button
            type="button"
            onClick={() =>
              aendern(
                objekt.id,
                { kalkulationStaende: ankaufsstandEinfrieren(objekt) },
                "Kalkulation als Stand Ankauf festgehalten",
              )
            }
            className="druckbar rounded-full border border-linie-stark px-3 py-1.5 text-[0.66rem] font-semibold text-tinte"
          >
            Jetzt als Stand Ankauf festhalten
          </button>
        )}
      </div>
      {!ankauf && (
        <p className="-mt-3 max-w-2xl text-[0.68rem] text-[#8A5608]">
          Für dieses Objekt gibt es noch keinen eingefrorenen Stand Ankauf (vor V1 gekauft).
          „Aktuell“ zeigt die laufende Kalkulation.{" "}
          <button
            type="button"
            onClick={() =>
              aendern(
                objekt.id,
                { kalkulationStaende: ankaufsstandEinfrieren(objekt) },
                "Kalkulation als Stand Ankauf festgehalten",
              )
            }
            className="font-semibold underline underline-offset-2"
          >
            Jetzt festhalten
          </button>
        </p>
      )}

      {(soll.ohnePreis ?? 0) > 0 && (
        <p className="-mt-2 rounded-xl border border-[#EFD9A6] bg-[#FDF8EC] px-3.5 py-2 text-[0.7rem] text-[#8A5608]">
          Erlös unvollständig: {soll.ohnePreis} von {objekt.einheiten.length} Einheiten haben noch
          keinen Soll-Preis (Reiter Verkauf) und es gibt keine Verkaufsplanung. Gewinn und Marge
          sind deshalb zu niedrig.
        </p>
      )}

      {/* ----- Kacheln ----- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kacheln.map((k) => (
          <div key={k.name} className="rounded-xl border border-linie bg-flaeche px-4 py-3">
            <div className="text-[0.58rem] font-semibold tracking-[0.18em] uppercase text-grau">
              {k.name}
            </div>
            <div className={cn("zahl mt-1 text-[1.15rem] font-semibold text-tinte", k.ton)}>
              {k.wert}
            </div>
            <div className="mt-0.5 truncate text-[0.64rem] text-grau">{k.unter}</div>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        {ansicht === "einheit" && haus ? (
          <JeEinheit objekt={objekt} kostenNetto={r.kostenSoll - r.miete.soll} />
        ) : (
          <Kalkulationstabelle r={r} haus={haus} buchungen={eigene} abschliessen={abschliessen} />
        )}
        <NeuAusQonto objekt={objekt} eigene={eigene} positionen={positionen} />
      </div>

      {/* ----- Nachberechnung ----- */}
      <div className="-mx-4 border-t border-linie md:-mx-7">
        <div className="px-6 pt-6 md:px-9">
          <span className="mini-label">Nachberechnung</span>
        </div>
        <Nachberechnungsblatt objekt={objekt} />
      </div>
    </div>
  );
}

function Umschalter({
  werte,
  wert,
  setze,
}: {
  werte: [string, string][];
  wert: string;
  setze: (v: string) => void;
}) {
  return (
    <div className="flex rounded-full bg-flaeche-hoch p-0.5">
      {werte.map(([w, t]) => (
        <button
          key={w}
          type="button"
          onClick={() => setze(w)}
          aria-pressed={wert === w}
          className={cn(
            "druckbar rounded-full px-3.5 py-1.5 text-[0.68rem] font-semibold",
            wert === w ? "bg-grund text-tinte shadow-sm" : "text-grau hover:text-grau-stark",
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Soll · Ist · Abweichung                                              */
/* ------------------------------------------------------------------ */

function Kalkulationstabelle({
  r,
  haus,
  buchungen,
  abschliessen,
}: {
  r: ReturnType<typeof zahlenRechnen>;
  haus: boolean;
  buchungen: Kostenbuchung[];
  abschliessen: (id: string) => void;
}) {
  const [offen, setOffen] = useState<Record<string, boolean>>({ sanierung: true });
  const [position, setPosition] = useState<string | null>(null);
  const zelle = "px-3 py-2";

  return (
    <div className="overflow-x-auto rounded-2xl border border-linie bg-flaeche">
      <div className="flex items-baseline justify-between px-4 pt-3 pb-2">
        <span className="mini-label">{haus ? "Haus gesamt · " : ""}Kalkulation gegen Ist</span>
        <span className="text-[0.62rem] text-grau">
          Klick auf eine Position zeigt die Buchungen
        </span>
      </div>
      <table className="w-full min-w-[38rem] text-left text-[0.76rem]">
        <thead>
          <tr className="border-t border-linie bg-flaeche-hoch text-[0.58rem] font-semibold tracking-[0.14em] uppercase text-grau">
            <th className={zelle}>Position</th>
            <th className={cn(zelle, "text-right")}>Soll</th>
            <th className={cn(zelle, "text-right")}>Ist (Qonto)</th>
            <th className={cn(zelle, "text-right")}>Abweichung</th>
            <th className={zelle}>Verbrauch</th>
          </tr>
        </thead>
        <tbody>
          {r.gruppen.map((g) => {
            const auf = !!offen[g.id];
            const q = g.verbrauch ?? 0;
            return (
              <FragmentGruppe key={g.id}>
                <tr
                  className="cursor-pointer border-t border-linie bg-grund/40 font-semibold text-tinte hover:bg-flaeche-hoch/60"
                  onClick={() => setOffen({ ...offen, [g.id]: !auf })}
                >
                  <td className={cn(zelle, "flex items-center gap-1.5")}>
                    {auf ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    {g.titel}
                  </td>
                  <td className={cn(zelle, "zahl text-right")}>{eur(g.soll)}</td>
                  <td className={cn(zelle, "zahl text-right")}>{g.ist > 0 ? eur(g.ist) : "–"}</td>
                  <td
                    className={cn(
                      zelle,
                      "zahl text-right",
                      g.ist > g.soll ? SCHLECHT : "text-grau",
                    )}
                  >
                    {g.ist > g.soll
                      ? dif(g.ist - g.soll)
                      : g.soll > 0
                        ? `offen ${eur(g.soll - g.ist)}`
                        : "–"}
                  </td>
                  <td className={zelle}>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-flaeche-hoch">
                        <div
                          className="h-1.5 rounded-full"
                          style={{
                            width: `${Math.min(100, Math.round(q * 100))}%`,
                            background: q > 1 ? "#9A2727" : q > 0.85 ? "#C48A00" : "#0C5E3A",
                          }}
                        />
                      </div>
                      <span className="zahl text-[0.62rem] font-normal text-grau">
                        {g.verbrauch === null ? "" : `${Math.round(q * 100)} %`}
                      </span>
                    </div>
                  </td>
                </tr>
                {auf &&
                  g.zeilen.map((z) => (
                    <Positionszeile
                      key={z.id}
                      z={z}
                      buchungen={buchungen.filter((b) => b.kalkPosition === z.id)}
                      offen={position === z.id}
                      umschalten={() => setPosition(position === z.id ? null : z.id)}
                      abschliessen={() => abschliessen(z.id)}
                    />
                  ))}
              </FragmentGruppe>
            );
          })}
          {(haus || r.miete.ist > 0) && (
            <tr className="border-t border-linie text-[#0C5E3A]">
              <td className={cn(zelle, "pl-8")}>Mieteinnahmen während Abverkauf</td>
              <td className={cn(zelle, "zahl text-right")}>−{eur(r.miete.soll)}</td>
              <td className={cn(zelle, "zahl text-right")}>
                {r.miete.ist > 0 ? `−${eur(r.miete.ist)}` : "–"}
              </td>
              <td className={cn(zelle, "zahl text-right text-grau")}>
                {r.miete.ist >= r.miete.soll
                  ? dif(r.miete.ist - r.miete.soll)
                  : `noch ${eur(r.miete.soll - r.miete.ist)}`}
              </td>
              <td className={cn(zelle, "text-[0.62rem] text-grau")}>mindert die Kosten</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="border-t border-linie-stark font-bold text-tinte">
            <td className={zelle}>Gesamtkosten</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(r.kostenSoll - r.miete.soll)}</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(r.kostenIst - r.miete.ist)}</td>
            <td className={cn(zelle, "zahl text-right text-grau")}>
              Prognose {eur(r.kostenPrognose - r.miete.prognose)}
            </td>
            <td />
          </tr>
          <tr className="border-t border-linie text-tinte">
            <td className={zelle}>Erlös</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(r.erloesSoll)}</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(r.erloesPrognose)}</td>
            <td
              className={cn(
                zelle,
                "zahl text-right",
                r.erloesPrognose >= r.erloesSoll ? GUT : SCHLECHT,
              )}
            >
              {dif(r.erloesPrognose - r.erloesSoll)}
            </td>
            <td className={cn(zelle, "text-[0.62rem] text-grau")}>
              Ist = verkaufte Einheiten, Rest Soll
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Kleine Hülle, damit eine Gruppe mehrere <tr> liefern kann. */
function FragmentGruppe({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

function Positionszeile({
  z,
  buchungen,
  offen,
  umschalten,
  abschliessen,
}: {
  z: Zahlenzeile;
  buchungen: Kostenbuchung[];
  offen: boolean;
  umschalten: () => void;
  abschliessen: () => void;
}) {
  const { zuordnungLoesen } = useKosten();
  const zelle = "px-3 py-1.5";
  const klar = z.abgeschlossen || z.ist > z.soll;
  const status = z.abgeschlossen ? "abgeschlossen" : z.ist > 0 ? "läuft" : "offen";
  return (
    <>
      <tr className="border-t border-linie/60 text-grau-stark hover:bg-flaeche-hoch/40">
        <td className={cn(zelle, "pl-8")}>
          <button
            type="button"
            onClick={umschalten}
            className="druckbar text-left text-tinte hover:underline"
          >
            {z.titel}
          </button>
          <button
            type="button"
            onClick={abschliessen}
            title={
              z.abgeschlossen
                ? "Wieder öffnen"
                : "Als abgeschlossen markieren — die Prognose rechnet dann mit dem Ist"
            }
            className={cn(
              "druckbar ml-2 rounded-full px-1.5 py-0.5 text-[0.56rem] font-semibold",
              z.abgeschlossen
                ? "bg-[#DBF2E6] text-[#0C5E3A]"
                : z.ist > 0
                  ? "bg-[#FCEFD7] text-[#8A600C]"
                  : "bg-flaeche-hoch text-grau",
            )}
          >
            {status}
          </button>
        </td>
        <td className={cn(zelle, "zahl text-right")}>{eur(z.soll)}</td>
        <td className={cn(zelle, "zahl text-right")}>{z.ist > 0 ? eur(z.ist) : "–"}</td>
        <td
          className={cn(
            zelle,
            "zahl text-right",
            klar ? (z.abweichung > 0 ? SCHLECHT : GUT) : "text-grau",
          )}
        >
          {klar ? dif(z.abweichung) : `offen ${eur(z.soll - z.ist)}`}
        </td>
        <td className={cn(zelle, "zahl text-[0.62rem] text-grau")}>
          {z.soll > 0 ? `${Math.round((z.ist / z.soll) * 100)} % verbraucht` : ""}
        </td>
      </tr>
      {offen && (
        <tr className="bg-grund">
          <td colSpan={5} className="px-8 py-2">
            {buchungen.length === 0 ? (
              <span className="text-[0.68rem] text-grau">
                Keine Buchungen
                {z.id === "ankauf.kaufpreis"
                  ? " — der Kaufpreis gilt als bezahlt (beurkundet)."
                  : "."}
              </span>
            ) : (
              <ul className="flex flex-col gap-1">
                {buchungen.map((b) => (
                  <li key={b.id} className="flex items-center gap-3 text-[0.7rem]">
                    <span className="zahl w-20 text-grau">{f.datum(b.datum)}</span>
                    <span className="min-w-0 flex-1 truncate text-tinte">{b.empfaenger}</span>
                    <span className="zahl text-grau-stark">{f.eurGenau(-b.betrag)}</span>
                    {b.belegLink && (
                      <a
                        href={b.belegLink}
                        target="_blank"
                        rel="noreferrer"
                        className="text-grau underline"
                      >
                        Beleg
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => zuordnungLoesen(b.id)}
                      className="druckbar text-[0.62rem] text-grau hover:text-[#9A2727]"
                    >
                      lösen
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Je Einheit (MFH)                                                     */
/* ------------------------------------------------------------------ */

function JeEinheit({ objekt, kostenNetto }: { objekt: Objekt; kostenNetto: number }) {
  const { zeilen, summe } = jeEinheit(objekt.einheiten, kostenNetto);
  const zelle = "px-3 py-2";
  return (
    <div className="overflow-x-auto rounded-2xl border border-linie bg-flaeche">
      <div className="flex items-baseline justify-between px-4 pt-3 pb-2">
        <span className="mini-label">Je Einheit · Erlös und Gewinn</span>
        <span className="text-[0.62rem] text-grau">Kosten anteilig nach geplantem Abgabepreis</span>
      </div>
      <table className="w-full min-w-[44rem] text-left text-[0.76rem]">
        <thead>
          <tr className="border-t border-linie bg-flaeche-hoch text-[0.58rem] font-semibold tracking-[0.14em] uppercase text-grau">
            <th className={zelle}>Einheit</th>
            <th className={cn(zelle, "text-right")}>m²</th>
            <th className={cn(zelle, "text-right")}>Soll-Preis</th>
            <th className={cn(zelle, "text-right")}>Verkauft für</th>
            <th className={zelle}>Status</th>
            <th className={cn(zelle, "text-right")}>Kosten anteilig</th>
            <th className={cn(zelle, "text-right")}>Gewinn</th>
            <th className={cn(zelle, "text-right")}>Marge</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z) => (
            <tr key={z.einheit.id} className="border-t border-linie">
              <td className={cn(zelle, "font-medium text-tinte")}>{z.einheit.bezeichnung}</td>
              <td className={cn(zelle, "zahl text-right")}>{f.qm(z.einheit.wohnflaeche)}</td>
              <td className={cn(zelle, "zahl text-right")}>{z.soll ? eur(z.soll) : "—"}</td>
              <td
                className={cn(
                  zelle,
                  "zahl text-right",
                  z.verkauft ? (z.ist >= z.soll ? GUT : SCHLECHT) : "text-grau",
                )}
              >
                {eur(z.ist)}
              </td>
              <td className={cn(zelle, "text-[0.66rem] text-grau-stark")}>
                {verkaufsstandVon(z.einheit)}
              </td>
              <td className={cn(zelle, "zahl text-right")}>{eur(z.kosten)}</td>
              <td className={cn(zelle, "zahl text-right", z.gewinn < 0 && SCHLECHT)}>
                {eur(z.gewinn)}
              </td>
              <td className={cn(zelle, "zahl text-right")}>{pz(z.marge)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-linie-stark font-bold text-tinte">
            <td className={zelle}>Gesamt</td>
            <td />
            <td className={cn(zelle, "zahl text-right")}>{eur(summe.soll)}</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(summe.ist)}</td>
            <td className={cn(zelle, "text-[0.66rem] font-normal")}>{summe.verkauft} verkauft</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(summe.kosten)}</td>
            <td className={cn(zelle, "zahl text-right")}>{eur(summe.gewinn)}</td>
            <td className={cn(zelle, "zahl text-right")}>
              {pz(summe.ist ? summe.gewinn / summe.ist : null)}
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="border-t border-linie px-4 py-2 text-[0.62rem] text-grau">
        Verkauft für: ab Beurkundung der tatsächliche Preis, sonst Soll. Grün über Plan, rot unter
        Plan. Nachberechnung läuft je verkaufter Einheit (unten).
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Neu aus Qonto (Handbetrieb bis zur Anbindung)                        */
/* ------------------------------------------------------------------ */

function NeuAusQonto({
  objekt,
  eigene,
  positionen,
}: {
  objekt: Objekt;
  eigene: Kostenbuchung[];
  positionen: { id: string; titel: string }[];
}) {
  const { regeln, zuordnen, buchungAnlegen, buchungenEinlesen, buchungEntfernen } = useKosten();
  const [formular, setFormular] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const offen = eigene.filter((b) => !b.kalkPosition);
  const kuerzel = objekt.kuerzel ?? "—";

  async function csv(datei: File) {
    const r = csvLesen(await datei.text());
    if (r.fehler) {
      setMeldung(r.fehler);
      return;
    }
    const { neu, doppelt } = buchungenEinlesen(r.buchungen, {
      gesellschaftId: objekt.gesellschaft ?? null,
    });
    const hier = r.buchungen.filter(
      (b) => b.kostenstelle?.trim().toUpperCase() === objekt.kuerzel?.toUpperCase(),
    ).length;
    setMeldung(
      `${neu} neu, ${doppelt} schon vorhanden${r.uebersprungen ? `, ${r.uebersprungen} übersprungen` : ""} · ${hier} mit Kostenstelle ${kuerzel}`,
    );
  }

  return (
    <aside className="rounded-2xl border border-linie bg-flaeche xl:sticky xl:top-4">
      <div className="px-4 pt-3.5">
        <div className="flex items-baseline justify-between">
          <span className="mini-label">Neu aus Qonto</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[0.6rem] font-semibold",
              offen.length ? "bg-[#FCEFD7] text-[#8A600C]" : "bg-[#DBF2E6] text-[#0C5E3A]",
            )}
          >
            {offen.length} offen
          </span>
        </div>
        <p className="mt-1.5 text-[0.66rem] leading-relaxed text-grau">
          Buchungen mit Kostenstelle{" "}
          <span className="font-semibold text-grau-stark">{kuerzel}</span>. Vorschlag prüfen, ein
          Klick ordnet zu. Bis zur Qonto-Anbindung von Hand oder als CSV-Export.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setFormular((x) => !x)}
            className="druckbar flex items-center gap-1 rounded-full border border-linie-stark px-2.5 py-1 text-[0.64rem] font-semibold text-tinte"
          >
            <Plus size={11} /> Buchung
          </button>
          <label className="druckbar flex cursor-pointer items-center gap-1 rounded-full border border-linie-stark px-2.5 py-1 text-[0.64rem] font-semibold text-tinte">
            <FileUp size={11} /> CSV einlesen
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const d = e.target.files?.[0];
                if (d) void csv(d);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {meldung && <p className="mt-2 text-[0.64rem] text-grau-stark">{meldung}</p>}
        {formular && (
          <Buchungsformular
            schliessen={() => setFormular(false)}
            speichern={(b) =>
              buchungAnlegen({
                ...b,
                gesellschaftId: objekt.gesellschaft ?? null,
                objektId: objekt.id,
                qontoId: null,
                kostenstelle: objekt.kuerzel ?? null,
                kalkPosition: null,
                belegLink: null,
                herkunft: "hand",
                zugeordnetAm: null,
              })
            }
          />
        )}
      </div>

      <ul className="mt-3 divide-y divide-linie border-t border-linie">
        {offen.length === 0 && (
          <li className="px-4 py-3 text-[0.7rem] text-grau">
            Alles zugeordnet. Die Plattform merkt sich Empfänger → Position.
          </li>
        )}
        {offen.map((b) => (
          <Eingangszeile
            key={b.id}
            b={b}
            vorschlag={positionVorschlag(b.empfaenger, regeln)}
            positionen={positionen}
            zuordnen={(p) => zuordnen(b.id, p, objekt.id)}
            entfernen={() => buchungEntfernen(b.id)}
          />
        ))}
      </ul>
    </aside>
  );
}

function Eingangszeile({
  b,
  vorschlag,
  positionen,
  zuordnen,
  entfernen,
}: {
  b: Kostenbuchung;
  vorschlag: string | null;
  positionen: { id: string; titel: string }[];
  zuordnen: (position: string) => void;
  entfernen: () => void;
}) {
  const bekannt = vorschlag && positionen.some((p) => p.id === vorschlag) ? vorschlag : "";
  const [wahl, setWahl] = useState(bekannt || (b.betrag > 0 ? MIETE : ""));
  return (
    <li className="px-4 py-2.5">
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-[0.76rem] font-medium text-tinte">
          {b.empfaenger || "ohne Empfänger"}
        </span>
        <span className={cn("zahl text-[0.74rem]", b.betrag > 0 ? GUT : "text-tinte")}>
          {f.eurGenau(b.betrag)}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-[0.62rem] text-grau">
        {f.datum(b.datum)}
        {b.verwendungszweck && <span className="truncate">· {b.verwendungszweck}</span>}
        {b.belegLink && <span>· Beleg vorhanden</span>}
        <button
          type="button"
          onClick={entfernen}
          title="Fehleingabe entfernen"
          className="druckbar ml-auto text-grau hover:text-[#9A2727]"
        >
          <X size={11} />
        </button>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <select
          value={wahl}
          onChange={(e) => setWahl(e.target.value)}
          aria-label={`Position für ${b.empfaenger}`}
          className={cn(
            "h-8 min-w-0 flex-1 rounded-xl border bg-grund px-2 text-[0.7rem] text-tinte",
            bekannt && wahl === bekannt ? "border-dashed border-[#17935C]" : "border-linie",
          )}
        >
          <option value="">Position wählen …</option>
          {positionen.map((p) => (
            <option key={p.id} value={p.id}>
              {p.titel}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!wahl}
          onClick={() => zuordnen(wahl)}
          className="druckbar h-8 shrink-0 rounded-full bg-tinte px-3 text-[0.64rem] font-semibold text-grund disabled:opacity-30"
        >
          Zuordnen
        </button>
      </div>
    </li>
  );
}

function Buchungsformular({
  speichern,
  schliessen,
}: {
  speichern: (b: {
    datum: string;
    betrag: number;
    empfaenger: string;
    verwendungszweck: string | null;
  }) => void;
  schliessen: () => void;
}) {
  const [datum, setDatum] = useState(new Date().toISOString().slice(0, 10));
  const [betrag, setBetrag] = useState("");
  const [empfaenger, setEmpfaenger] = useState("");
  const [zweck, setZweck] = useState("");
  const [einnahme, setEinnahme] = useState(false);
  const zahl = Number(betrag.replace(/\./g, "").replace(",", "."));
  const gueltig = datum && Number.isFinite(zahl) && zahl > 0 && empfaenger.trim();
  const feld =
    "h-8 w-full rounded-xl border border-linie bg-grund px-2.5 text-[0.72rem] text-tinte focus:border-linie-stark focus:outline-none";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!gueltig) return;
        speichern({
          datum,
          betrag: einnahme ? zahl : -zahl,
          empfaenger: empfaenger.trim(),
          verwendungszweck: zweck.trim() || null,
        });
        schliessen();
      }}
      className="mt-3 flex flex-col gap-1.5 rounded-xl border border-linie bg-grund p-2.5"
    >
      <div className="grid grid-cols-2 gap-1.5">
        <input
          type="date"
          value={datum}
          onChange={(e) => setDatum(e.target.value)}
          aria-label="Datum"
          className={feld}
        />
        <input
          value={betrag}
          onChange={(e) => setBetrag(e.target.value)}
          inputMode="decimal"
          placeholder="Betrag €"
          aria-label="Betrag"
          className={cn(feld, "zahl text-right")}
        />
      </div>
      <input
        value={empfaenger}
        onChange={(e) => setEmpfaenger(e.target.value)}
        placeholder="Empfänger / Zahler"
        aria-label="Empfänger"
        className={feld}
      />
      <input
        value={zweck}
        onChange={(e) => setZweck(e.target.value)}
        placeholder="Verwendungszweck"
        aria-label="Verwendungszweck"
        className={feld}
      />
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5 text-[0.66rem] text-grau-stark">
          <input
            type="checkbox"
            checked={einnahme}
            onChange={(e) => setEinnahme(e.target.checked)}
          />
          Einnahme (z. B. Miete)
        </label>
        <button
          type="button"
          onClick={schliessen}
          className="druckbar ml-auto text-[0.64rem] text-grau"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          disabled={!gueltig}
          className="druckbar rounded-full bg-tinte px-3 py-1 text-[0.64rem] font-semibold text-grund disabled:opacity-30"
        >
          Speichern
        </button>
      </div>
    </form>
  );
}
