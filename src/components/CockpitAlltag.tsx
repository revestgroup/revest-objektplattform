/**
 * Cockpit · Reiter Alltag (Ausbau 4, P2).
 *
 * Kennzahlen, Sprint als Zeitleiste, Gedanken-Eingang, Entscheidungen,
 * „Heute auf dem Tisch“, Kalender heute und die Postfächer. Alle Zahlen aus
 * den vorhandenen Daten; nichts aus dem Layout-Entwurf.
 */
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, Plus } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";

import { EingangKarte } from "./EingangKarte";
import { fristText, lokalerZeitpunkt, tageBis, uhrzeitVonBis, type Aufgabe } from "../lib/aufgaben";
import { useAufgaben } from "../lib/aufgabenStore";
import { WEITERLEITUNGEN, haengtFest } from "../lib/backoffice";
import { useBackoffice } from "../lib/backofficeStore";
import {
  googleTerminAdresse,
  jetztLage,
  kennzahlen,
  montagVon,
  sprintEintraege,
  sprintfenster,
  sprintZeilen,
  tagIso,
  tagesbeginn,
  uhrzeitAm,
  uhrzeitText,
  vermerkGilt,
  zeileSichtbar,
  type Frage,
  type Sprintansicht,
  type Sprintbalken,
  type Sprinteintrag,
  type Sprintpunkt,
  type Tischwahl,
} from "../lib/cockpit";
import { useCockpit } from "../lib/cockpitStore";
import { profilAbweichungen } from "../lib/eingang";
import { useEingang } from "../lib/eingangStore";
import { useEinstellungen } from "../lib/einstellungenStore";
import { offeneKaeuferanteile } from "../lib/nachberechnung";
import { f, wiedervorlagenFaellig, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { terminText } from "../lib/aktivitaeten";
import { UMMELDEARTEN, ueberfaelligeUmmeldungen } from "../lib/ummeldungen";
import { cn } from "../lib/utils";
import { alsZeitraum, griffAn, gezogen, neuerBlock, type Griff } from "../lib/zeitleiste";

/* ------------------------------------------------------------------ */
/* Farben                                                               */
/* ------------------------------------------------------------------ */

type Ton = "rot" | "gelb" | "gruen" | "blau" | "grau" | "dunkel";

const TON: Record<Ton, string> = {
  rot: "bg-[#FBE2E2] text-[#9A2727]",
  gelb: "bg-[#FBEBD1] text-[#8A5A08]",
  gruen: "bg-[#DBF2E6] text-[#0C5E3A]",
  blau: "bg-[#E4EAF2] text-[#38506E]",
  grau: "bg-flaeche-hoch text-grau-stark",
  dunkel: "bg-tinte text-grund",
};

const BALKEN: Record<Sprinteintrag["farbe"], string> = {
  dunkel: "#10131A",
  gold: "#A9740F",
  gruen: "#17935C",
  blau: "#38506E",
  grau: "#636A74",
};

function Plakette({
  ton,
  children,
  className,
}: {
  ton: Ton;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold whitespace-nowrap",
        TON[ton],
        className,
      )}
    >
      {children}
    </span>
  );
}

function Karte({
  titel,
  zusatz,
  aktion,
  children,
  className,
}: {
  titel: string;
  zusatz?: ReactNode;
  aktion?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("min-w-0 rounded-2xl border border-linie bg-flaeche shadow-karte", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-2 md:px-6">
        <h2 className="text-[0.72rem] font-semibold tracking-[0.18em] uppercase text-tinte">
          {titel}
        </h2>
        <div className="flex items-center gap-2">
          {zusatz && <span className="zahl text-[0.68rem] text-grau">{zusatz}</span>}
          {aktion}
        </div>
      </div>
      {children}
    </section>
  );
}

const pille =
  "druckbar rounded-full border border-linie px-2.5 py-1 text-[0.64rem] font-semibold whitespace-nowrap text-grau-stark hover:border-tinte hover:text-tinte";
const pilleAn = "border-tinte bg-tinte text-grund hover:text-grund";
const feld =
  "h-9 w-full min-w-0 rounded-lg border border-linie bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";

const objektName = (o: Objekt) =>
  `${o.kuerzel ? `${o.kuerzel} · ` : ""}${o.bezeichnung?.trim() || o.strasse}`;
const objektZiel = (o: Objekt) => ({
  to: o.stufe === "angekauft" ? ("/projekte" as const) : ("/ankauf" as const),
  search: { objekt: o.id },
});

/* ------------------------------------------------------------------ */
/* Reiter                                                               */
/* ------------------------------------------------------------------ */

export function CockpitAlltag() {
  return (
    <div className="flex flex-col gap-3">
      <Kennzahlleiste />
      <Sprint />
      {/* Links das, was entschieden werden will; rechts Kalender und Postfächer. */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          {/* Ein Eingang (V6): Angebote · Mails · Gedanken, je drei Wege. */}
          <EingangKarte />
          <Entscheidungen />
          <Tisch />
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <KalenderHeute />
          {/* Befund 12: erst zeigen, wenn Gmail angebunden ist. */}
          {GMAIL_ANGEBUNDEN && <Postfaecher />}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kennzahlen                                                           */
/* ------------------------------------------------------------------ */

function Kennzahlleiste() {
  const { objekte } = useObjekte();
  const { eingaenge } = useEingang();
  const { vorgaben, ziele } = useEinstellungen();
  const liste = useMemo(
    () => kennzahlen(objekte, eingaenge, vorgaben, ziele),
    [objekte, eingaenge, vorgaben, ziele],
  );
  const wert = (n: number, geld: boolean) => (geld ? f.eurKurz(n) : n.toLocaleString("de-DE"));
  const navigate = useNavigate();

  return (
    <Link
      to="/auswertung"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      aria-label="Zur Auswertung"
    >
      {liste.map((k) => {
        const anteil = k.ziel ? Math.min(1, Math.max(0, k.ist / k.ziel)) : null;
        return (
          <div
            key={k.titel}
            className="druckbar flex min-w-0 flex-col gap-1.5 rounded-xl border border-linie bg-flaeche px-4 py-3 shadow-karte"
          >
            <span className="mini-label truncate">{k.titel}</span>
            <span className="flex items-baseline gap-1.5">
              <span className="headline zahl text-[1.3rem] leading-none">
                {wert(k.ist, k.geld)}
              </span>
              {k.ziel !== null && (
                <span className="zahl text-[0.7rem] text-grau">/ {wert(k.ziel, k.geld)}</span>
              )}
            </span>
            {anteil !== null ? (
              <span className="h-1.5 overflow-hidden rounded-full bg-flaeche-aktiv">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${anteil * 100}%`,
                    background: k.farbe === "gold" ? BALKEN.gold : BALKEN.gruen,
                  }}
                />
              </span>
            ) : (
              // Befund 11: statt „kein Ziel gesetzt“ ein leiser Weg dorthin.
              <span
                role="link"
                tabIndex={0}
                onClick={(ev) => {
                  ev.preventDefault();
                  ev.stopPropagation();
                  void navigate({ to: "/einstellungen", search: { reiter: "ziele" } });
                }}
                className="w-fit text-[0.6rem] text-grau underline-offset-2 hover:text-tinte hover:underline"
              >
                Ziel setzen
              </span>
            )}
          </div>
        );
      })}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Sprint                                                               */
/* ------------------------------------------------------------------ */

const ANSICHTEN: [Sprintansicht, string][] = [
  ["tag", "Tag"],
  ["woche", "Woche"],
  ["monat", "Monat"],
];

const LABEL_BREITE = "7.5rem";

function Sprint() {
  const { aufgaben } = useAufgaben();
  const { objekte } = useObjekte();
  const { sprintpunkte, bereiche } = useCockpit();
  const navigate = useNavigate();
  const [ansicht, setAnsicht] = useState<Sprintansicht>("tag");
  const [tag, setTag] = useState(() => tagesbeginn(new Date()));
  const [formular, setFormular] = useState<Sprintpunkt | "neu" | null>(null);
  const { aendern: aufgabeAendern } = useAufgaben();
  const { sprintpunktSpeichern } = useCockpit();
  // Ziehen (nur Maus): Vorschau während der Bewegung, gespeichert beim Loslassen.
  const [ziehen, setZiehen] = useState<{
    schluessel: string;
    balken: Sprintbalken;
    griff: Griff;
    x0: number;
    breite: number;
    start: number;
    ende: number;
    bereich: string;
    bewegt: boolean;
  } | null>(null);
  const perMaus = useRef(false);
  // Klick in eine freie Stelle: neuer Block mit Titelfeld.
  const [neu, setNeu] = useState<{ bereich: string; start: number; ende: number } | null>(null);
  const [neuTitel, setNeuTitel] = useState("");

  const fenster = sprintfenster(ansicht, tag);
  const zeilen = useMemo(() => {
    const stufe = (id: string) => objekte.find((o) => o.id === id)?.stufe ?? null;
    return sprintZeilen(sprintEintraege(aufgaben, sprintpunkte, stufe), fenster, ansicht, bereiche);
  }, [aufgaben, sprintpunkte, objekte, fenster, ansicht, bereiche]);
  const jetzt = ansicht === "tag" ? jetztLage(fenster) : null;

  const heute = tagesbeginn(new Date());
  const montag = montagVon(heute);
  const tage = Array.from(
    { length: 14 },
    (_, i) => new Date(montag.getFullYear(), montag.getMonth(), montag.getDate() + i),
  );

  const spanne = fenster.bis - fenster.von;
  const schluesselVon = (b: Sprintbalken) => `${b.ziel.art}-${b.ziel.id}`;

  function ziehenStart(e: React.PointerEvent<HTMLButtonElement>, b: Sprintbalken) {
    if (e.pointerType !== "mouse" || b.ganztag || e.button !== 0) return;
    const zeile = e.currentTarget.parentElement!.getBoundingClientRect();
    const knopf = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    perMaus.current = true;
    setZiehen({
      schluessel: schluesselVon(b),
      balken: b,
      griff: griffAn(e.clientX - knopf.left, knopf.width),
      x0: e.clientX,
      breite: zeile.width,
      start: b.start,
      ende: b.ende,
      bereich: b.bereich,
      bewegt: false,
    });
  }

  function ziehenBewegen(e: React.PointerEvent) {
    if (!ziehen) return;
    const dx = e.clientX - ziehen.x0;
    const z = gezogen(
      ziehen.balken.start,
      ziehen.balken.ende,
      ziehen.griff,
      dx / ziehen.breite,
      fenster,
      ansicht,
    );
    const zeile = (
      document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    )?.closest<HTMLElement>("[data-bereich]");
    setZiehen({
      ...ziehen,
      ...z,
      bereich:
        ziehen.griff === "mitte" ? (zeile?.dataset.bereich ?? ziehen.bereich) : ziehen.bereich,
      bewegt: ziehen.bewegt || Math.abs(dx) > 3,
    });
  }

  function ziehenEnde() {
    if (!ziehen) return;
    const z = ziehen;
    setZiehen(null);
    if (!z.bewegt) {
      oeffnen(z.balken);
      return;
    }
    const zeitraum = alsZeitraum(z);
    if (z.balken.ziel.art === "sprint") {
      sprintpunktSpeichern({
        id: z.balken.ziel.id,
        bereich: z.bereich,
        titel: z.balken.titel,
        von: zeitraum.beginn,
        bis: zeitraum.ende,
      });
    } else {
      // Aufgabe mit Uhrzeit: Frist wandert mit dem Tag. Später schreibt Google Kalender hier zurück.
      aufgabeAendern(z.balken.ziel.id, {
        ...zeitraum,
        faelligAm: tagesbeginn(new Date(z.start)).toISOString(),
        bereich: z.bereich,
      });
    }
  }

  function freiGeklickt(e: React.MouseEvent<HTMLDivElement>, bereich: string) {
    if (e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    setNeu({ bereich, ...neuerBlock((e.clientX - r.left) / r.width, fenster, ansicht) });
    setNeuTitel("");
  }

  function neuSpeichern() {
    if (!neu || !neuTitel.trim()) return setNeu(null);
    const z = alsZeitraum(neu);
    sprintpunktSpeichern({
      bereich: neu.bereich,
      titel: neuTitel.trim(),
      von: z.beginn,
      bis: z.ende,
    });
    setNeu(null);
  }

  function oeffnen(b: Sprintbalken) {
    if (b.ziel.art === "sprint") {
      const id = b.ziel.id;
      setFormular(sprintpunkte.find((p) => p.id === id) ?? null);
      return;
    }
    const objektId = b.ziel.objektId;
    const o = objektId ? objekte.find((x) => x.id === objektId) : null;
    if (o) navigate(objektZiel(o));
    else navigate({ to: "/aufgaben" });
  }

  return (
    <Karte
      titel={`Sprint · ${fenster.titel}`}
      aktion={
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Zeitraum"
            className="flex gap-0.5 rounded-full border border-linie bg-flaeche-hoch p-0.5"
          >
            {ANSICHTEN.map(([w, t]) => (
              <button
                key={w}
                type="button"
                aria-pressed={ansicht === w}
                onClick={() => setAnsicht(w)}
                className={cn(
                  "druckbar rounded-full px-3 py-1 text-[0.66rem] font-semibold",
                  ansicht === w ? "bg-tinte text-grund" : "text-grau-stark hover:text-tinte",
                )}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFormular("neu")}
            className="druckbar flex items-center gap-1 rounded-full bg-tinte px-3 py-1.5 text-[0.66rem] font-semibold text-grund"
          >
            <Plus size={12} strokeWidth={2.25} />
            Sprint-Punkt
          </button>
        </div>
      }
    >
      {formular && (
        <Sprintformular
          key={formular === "neu" ? "neu" : formular.id}
          punkt={formular === "neu" ? null : formular}
          tag={tag}
          schliessen={() => setFormular(null)}
        />
      )}

      {ansicht === "tag" && (
        <div
          role="group"
          aria-label="Tag wählen"
          className="flex gap-1.5 overflow-x-auto px-5 pt-1 pb-3 md:px-6"
        >
          {tage.map((d) => {
            const gewaehlt = tagIso(d) === tagIso(tag);
            const istHeute = tagIso(d) === tagIso(heute);
            const wochenende = d.getDay() === 0 || d.getDay() === 6;
            return (
              <button
                key={tagIso(d)}
                type="button"
                onClick={() => setTag(d)}
                aria-pressed={gewaehlt}
                aria-label={d.toLocaleDateString("de-DE", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                className="druckbar flex min-w-11 flex-col items-center gap-1 text-[0.6rem] text-grau"
              >
                <span
                  className={cn(
                    "zahl flex size-9 items-center justify-center rounded-full border text-[0.78rem] font-semibold",
                    gewaehlt
                      ? "border-tinte bg-tinte text-grund"
                      : wochenende
                        ? "border-flaeche-hoch bg-flaeche-hoch text-grau"
                        : "border-linie bg-flaeche text-tinte",
                    istHeute && !gewaehlt && "border-tinte",
                  )}
                >
                  {d.getDate()}
                </span>
                {d.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "")}
              </button>
            );
          })}
        </div>
      )}

      <div className="overflow-x-auto px-5 pb-4 md:px-6">
        <div className="relative min-w-[640px]">
          {jetzt !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 bottom-6 z-10 border-l-[1.5px] border-dashed border-[#C94A4A]"
              style={{ left: `calc(${LABEL_BREITE} + (100% - ${LABEL_BREITE}) * ${jetzt})` }}
            >
              {/* Befund 4: Beschriftung unter der Stundenleiste — oben verdeckte sie die Stundenzahl. */}
              <span className="zahl absolute top-[1.15rem] left-1 rounded bg-flaeche px-1 text-[0.58rem] font-bold whitespace-nowrap text-[#B03A3A]">
                jetzt{" "}
                {new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          )}
          {/* Stundenleiste oben (V6), direkt unter den Tag-Kreisen. */}
          <div
            className="grid pb-1.5"
            style={{ gridTemplateColumns: `${LABEL_BREITE} minmax(0,1fr)` }}
          >
            <span />
            <div className="relative h-4">
              {fenster.achse.map((a) => (
                <span
                  key={a.text + a.lage}
                  className={cn(
                    "zahl absolute text-[0.62rem] whitespace-nowrap text-grau",
                    ansicht !== "monat" && a.lage > 0 && a.lage < 1 && "-translate-x-1/2",
                    ansicht === "tag" && a.lage >= 1 && "-translate-x-full",
                  )}
                  style={{ left: `${a.lage * 100}%` }}
                >
                  {a.text}
                </span>
              ))}
            </div>
          </div>
          {zeilen.map((z) => (
            <div
              key={z.bereich}
              className="grid items-center border-t border-dashed border-linie"
              style={{ gridTemplateColumns: `${LABEL_BREITE} minmax(0,1fr)` }}
            >
              <span className="truncate pr-2 text-[0.72rem] font-medium text-grau-stark">
                {z.bereich}
              </span>
              <div
                data-bereich={z.bereich}
                onClick={(e) => freiGeklickt(e, z.bereich)}
                title="Klick in eine freie Stelle legt einen Block an"
                className="relative cursor-copy"
                // Befund 13: leere Zeilen schmal — klickbar bleiben sie.
                style={{
                  height:
                    z.balken.length === 0 && neu?.bereich !== z.bereich
                      ? "1.6rem"
                      : `${0.4 + z.spuren * 2.85}rem`,
                }}
              >
                {z.balken.map((b, i) => {
                  const zieht = ziehen?.schluessel === schluesselVon(b) && ziehen.bewegt;
                  return (
                    <button
                      key={i}
                      type="button"
                      onPointerDown={(e) => ziehenStart(e, b)}
                      onPointerMove={ziehenBewegen}
                      onPointerUp={ziehenEnde}
                      onPointerCancel={() => setZiehen(null)}
                      onClick={() => {
                        // Maus läuft über pointerup; Tippen am Telefon öffnet hier.
                        if (perMaus.current) {
                          perMaus.current = false;
                          return;
                        }
                        oeffnen(b);
                      }}
                      title={
                        b.ganztag
                          ? `${b.titel} · ${b.unter}`
                          : `${b.titel} · ${b.unter} — ziehen zum Verschieben, Rand zum Verlängern`
                      }
                      className={cn(
                        "druckbar group/balken absolute flex h-[2.45rem] min-w-1.5 touch-pan-y flex-col justify-center overflow-hidden rounded-xl px-2.5 text-left text-grund select-none",
                        !b.ganztag && "cursor-grab active:cursor-grabbing",
                        zieht && "opacity-35",
                      )}
                      style={{
                        top: `${0.4 + b.spur * 2.85}rem`,
                        left: `${b.links * 100}%`,
                        width: `${b.breite * 100}%`,
                        background: BALKEN[b.farbe],
                      }}
                    >
                      {!b.ganztag && (
                        <>
                          <span
                            aria-hidden
                            className="absolute inset-y-0 left-0 w-2 cursor-ew-resize"
                          />
                          <span
                            aria-hidden
                            className="absolute inset-y-0 right-0 w-2 cursor-ew-resize"
                          />
                        </>
                      )}
                      <span className="truncate text-[0.7rem] font-semibold">{b.titel}</span>
                      <span className="zahl truncate text-[0.58rem] opacity-75">{b.unter}</span>
                    </button>
                  );
                })}
                {ziehen?.bewegt && ziehen.bereich === z.bereich && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute flex h-[2.45rem] flex-col justify-center overflow-hidden rounded-xl border-2 border-dashed border-tinte bg-flaeche/80 px-2.5"
                    style={{
                      top: "0.4rem",
                      left: `${((Math.max(ziehen.start, fenster.von) - fenster.von) / spanne) * 100}%`,
                      width: `${((Math.min(ziehen.ende, fenster.bis) - Math.max(ziehen.start, fenster.von)) / spanne) * 100}%`,
                    }}
                  >
                    <span className="truncate text-[0.7rem] font-semibold text-tinte">
                      {ziehen.balken.titel}
                    </span>
                    <span className="zahl truncate text-[0.58rem] text-grau-stark">
                      {ansicht === "tag"
                        ? `${uhrzeitText(new Date(ziehen.start))} – ${uhrzeitText(new Date(ziehen.ende))}`
                        : new Date(ziehen.start).toLocaleDateString("de-DE", {
                            weekday: "short",
                            day: "numeric",
                            month: "numeric",
                          })}
                    </span>
                  </div>
                )}
                {neu && neu.bereich === z.bereich && (
                  <div
                    className="absolute z-20 flex h-[2.45rem] items-center gap-1 rounded-xl border-2 border-tinte bg-grund px-1.5 shadow-karte"
                    style={{
                      top: "0.4rem",
                      left: `${Math.min((neu.start - fenster.von) / spanne, 0.75) * 100}%`,
                      minWidth: "11rem",
                    }}
                  >
                    <input
                      autoFocus
                      value={neuTitel}
                      onChange={(e) => setNeuTitel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") neuSpeichern();
                        if (e.key === "Escape") setNeu(null);
                      }}
                      onBlur={() => (neuTitel.trim() ? neuSpeichern() : setNeu(null))}
                      placeholder={`Titel · ${ansicht === "tag" ? uhrzeitText(new Date(neu.start)) : new Date(neu.start).toLocaleDateString("de-DE", { day: "numeric", month: "numeric" })}`}
                      aria-label="Titel des neuen Blocks"
                      className="h-7 min-w-0 flex-1 bg-transparent text-[0.74rem] text-tinte placeholder:text-grau focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
          {zeilen.every((z) => z.balken.length === 0) && (
            <p className="pt-3 text-center text-[0.72rem] text-grau">
              Nichts geplant. Klick in eine Zeile legt einen Block an; Termine und Aufgaben mit
              Uhrzeit erscheinen hier.
            </p>
          )}
        </div>
      </div>
    </Karte>
  );
}

function Sprintformular({
  punkt,
  tag,
  schliessen,
}: {
  punkt: Sprintpunkt | null;
  tag: Date;
  schliessen: () => void;
}) {
  const { bereiche, sprintpunktSpeichern, sprintpunktLoeschen, bereichHinzufuegen } = useCockpit();
  const t = tagIso(tag);
  const [bereich, setBereich] = useState(punkt?.bereich ?? bereiche[0] ?? "Ankauf");
  const [neuerBereich, setNeuerBereich] = useState("");
  const [titel, setTitel] = useState(punkt?.titel ?? "");
  const [von, setVon] = useState(punkt?.von ?? `${t}T09:00`);
  const [bis, setBis] = useState(punkt?.bis ?? `${t}T10:00`);
  const fehler = !titel.trim()
    ? "Titel fehlt."
    : !(new Date(bis) > new Date(von))
      ? "Ende muss nach dem Beginn liegen."
      : null;

  function speichern(e: React.FormEvent) {
    e.preventDefault();
    if (fehler) return;
    const b = bereich === "__neu" ? neuerBereich.trim() : bereich;
    if (!b) return;
    if (bereich === "__neu") bereichHinzufuegen(b);
    sprintpunktSpeichern({ id: punkt?.id, bereich: b, titel: titel.trim(), von, bis });
    schliessen();
  }

  return (
    <form
      onSubmit={speichern}
      className="mx-5 mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-linie bg-flaeche-hoch p-3 md:mx-6"
    >
      <label className="flex min-w-[8rem] flex-1 flex-col gap-1">
        <span className="mini-label">Bereich</span>
        <select value={bereich} onChange={(e) => setBereich(e.target.value)} className={feld}>
          {bereiche.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
          <option value="__neu">+ neuer Bereich …</option>
        </select>
      </label>
      {bereich === "__neu" && (
        <label className="flex min-w-[8rem] flex-1 flex-col gap-1">
          <span className="mini-label">Neuer Bereich</span>
          <input
            value={neuerBereich}
            onChange={(e) => setNeuerBereich(e.target.value)}
            className={feld}
          />
        </label>
      )}
      <label className="flex min-w-[10rem] flex-[2] flex-col gap-1">
        <span className="mini-label">Titel</span>
        <input
          autoFocus
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          className={feld}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="mini-label">Von</span>
        <input
          type="datetime-local"
          value={von}
          onChange={(e) => setVon(e.target.value)}
          className={cn(feld, "zahl")}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="mini-label">Bis</span>
        <input
          type="datetime-local"
          value={bis}
          onChange={(e) => setBis(e.target.value)}
          className={cn(feld, "zahl")}
        />
      </label>
      <div className="flex items-center gap-2">
        {punkt && (
          <button
            type="button"
            onClick={() => {
              sprintpunktLoeschen(punkt.id);
              schliessen();
            }}
            className="druckbar rounded-full px-3 py-1.5 text-[0.66rem] text-grau hover:text-[#9A2727]"
          >
            Löschen
          </button>
        )}
        <button
          type="button"
          onClick={schliessen}
          className="druckbar rounded-full px-3 py-1.5 text-[0.66rem] text-grau hover:text-tinte"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          disabled={!!fehler}
          title={fehler ?? undefined}
          className="druckbar rounded-full bg-tinte px-3.5 py-1.5 text-[0.66rem] font-semibold text-grund disabled:opacity-30"
        >
          Speichern
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Gedanken-Eingang                                                     */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */

/** Fragen vom Backoffice an Timo — die Angebote stehen seit V6 im Eingang. */
function Entscheidungen() {
  const { fragen, frageBeantworten } = useCockpit();
  const { objekte } = useObjekte();
  const heute = tagIso(new Date());
  const sichtbareFragen = fragen.filter(
    (x) => !x.antwort || (x.beantwortetAm && tagIso(new Date(x.beantwortetAm)) === heute),
  );
  if (sichtbareFragen.length === 0) return null;
  const offen = sichtbareFragen.filter((x) => !x.antwort).length;
  return (
    <Karte titel="Fragen vom Backoffice" zusatz={`${offen} offen`}>
      <ul className="divide-y divide-linie border-t border-linie">
        {sichtbareFragen.map((x) => (
          <Fragezeile
            key={x.id}
            frage={x}
            objekt={objekte.find((o) => o.id === x.objektId) ?? null}
            antworten={(a) => frageBeantworten(x.id, a)}
          />
        ))}
      </ul>
    </Karte>
  );
}

function Fragezeile({
  frage: x,
  objekt,
  antworten,
}: {
  frage: Frage;
  objekt: Objekt | null;
  antworten: (a: string | null) => void;
}) {
  const freigabe = x.antworten[0] === "Freigeben";
  return (
    <li className="flex flex-wrap items-start gap-2 px-5 py-2.5 md:px-6">
      <Plakette ton={freigabe ? "blau" : "gelb"}>{freigabe ? "Freigabe" : "Frage"}</Plakette>
      <span className="min-w-0 flex-[1_1_14rem]">
        <span className="block text-[0.8rem] leading-snug text-tinte">{x.text}</span>
        <span className="mt-0.5 block truncate text-[0.64rem] text-grau">
          vom Backoffice
          {x.bezug ? ` · ${x.bezug.titel}` : ""}
          {objekt ? ` · ${objekt.kuerzel ?? objekt.strasse}` : ""}
        </span>
      </span>
      {x.antwort ? (
        <span className="flex items-center gap-2">
          <Plakette ton="gruen">✓ {x.antwort}</Plakette>
          <button
            type="button"
            onClick={() => antworten(null)}
            className="druckbar text-[0.62rem] text-grau hover:text-tinte"
          >
            ändern
          </button>
        </span>
      ) : (
        <span className="flex gap-1">
          <button
            type="button"
            onClick={() => antworten(x.antworten[0])}
            className="druckbar rounded-full bg-[#17935C] px-2.5 py-1 text-[0.64rem] font-semibold text-white"
          >
            {x.antworten[0]}
          </button>
          <button type="button" className={pille} onClick={() => antworten(x.antworten[1])}>
            {x.antworten[1]}
          </button>
        </span>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Heute auf dem Tisch                                                  */
/* ------------------------------------------------------------------ */

const TERMINARTEN = new Set(["besichtigung", "termin"]);

interface Tischzeile {
  schluessel: string;
  typ: string;
  ton: Ton;
  titel: string;
  unter: string;
  wahl: Tischwahl | null;
  link: { to: string; search?: Record<string, string> } | null;
  setzen: (w: Tischwahl) => void;
}

function Tisch() {
  const { aufgaben, aendern: aufgabeAendern } = useAufgaben();
  const { karten, aendern: karteAendern, todoAnlegen } = useBackoffice();
  const { eingaenge, suchprofil } = useEingang();
  const { objekte, aendern: objektAendern } = useObjekte();
  const { tisch, tischSetzen } = useCockpit();
  const heute = new Date();
  const heuteIso = tagIso(heute);

  const zeilen: Tischzeile[] = [];
  const objekt = (id: string | null) => (id ? objekte.find((o) => o.id === id) : undefined);

  // Andere Quellen haben kein eigenes Feld: „Backoffice“ legt dort eine Karte an.
  const anBackoffice =
    (schluessel: string, titel: string, objektId: string | null) => (w: Tischwahl) => {
      if (w === "backoffice" && vermerkGilt(tisch[schluessel], heute) !== "backoffice") {
        const k = todoAnlegen(titel);
        if (objektId) karteAendern(k.id, { objektId });
      }
      tischSetzen(schluessel, w);
    };

  // Aufgaben: fällig bis heute und bei der Geschäftsführung — oder heute schon entschieden.
  for (const a of aufgaben) {
    if (a.erledigtAm || TERMINARTEN.has(a.art)) continue;
    const s = `aufgabe:${a.id}`;
    const v = tisch[s];
    const heuteEntschieden = v?.am === heuteIso;
    const t = tageBis(a.faelligAm);
    const faellig = t !== null && t <= 0 && (a.zustaendig ?? "gf") === "gf";
    if (!faellig && !heuteEntschieden) continue;
    const o = objekt(a.objektId);
    zeilen.push({
      schluessel: s,
      typ: "Aufgabe",
      ton: t !== null && t < 0 ? "rot" : "grau",
      titel: a.titel,
      unter: [o ? objektName(o) : null, fristText(a.faelligAm)].filter(Boolean).join(" · "),
      wahl: vermerkGilt(v, heute),
      link: o ? objektZiel(o) : { to: "/aufgaben" },
      setzen: (w) => {
        if (w === "backoffice") aufgabeAendern(a.id, { zustaendig: "backoffice" });
        if (w === "ich") aufgabeAendern(a.id, { zustaendig: "gf" });
        if (w === "spaeter" && vermerkGilt(v, heute) !== "spaeter") {
          const morgen = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
          aufgabeAendern(a.id, { faelligAm: new Date(morgen).toISOString() });
        }
        tischSetzen(s, w);
      },
    });
  }

  // Ankauf-Eingang: eine Zeile je Tag.
  const offenImEingang = eingaenge.filter((e) => e.status === "offen");
  if (offenImEingang.length) {
    const imProfil = offenImEingang.filter(
      (e) => profilAbweichungen(e, suchprofil).length === 0,
    ).length;
    const s = `eingang:${heuteIso}`;
    const titel = `${offenImEingang.length} ${offenImEingang.length === 1 ? "Angebot" : "Angebote"} im Ankauf-Eingang, ${imProfil} im Suchprofil`;
    zeilen.push({
      schluessel: s,
      typ: "Eingang",
      ton: "dunkel",
      titel,
      unter: "Ankauf-Eingang sichten",
      wahl: vermerkGilt(tisch[s], heute),
      link: { to: "/ankauf" },
      setzen: anBackoffice(s, `Ankauf-Eingang sichten (${titel})`, null),
    });
  }

  // Übergaben, die seit 2 Tagen hängen.
  for (const k of karten.filter((x) => haengtFest(x))) {
    const s = `karte:${k.id}`;
    zeilen.push({
      schluessel: s,
      typ: "Übergabe",
      ton: "gelb",
      titel: `${k.titel} nicht bestätigt`,
      unter: `${WEITERLEITUNGEN.find((w) => w.id === k.uebergabe?.ziel)?.titel ?? "Übergabe"} · seit ${f.datum(k.uebergabe?.geaendertAm ?? k.uebergabe?.am ?? k.eingangAm)}`,
      wahl: vermerkGilt(tisch[s], heute) ?? (k.zustaendig === "gf" ? "ich" : null),
      link: { to: "/backoffice", search: { karte: k.id } },
      setzen: (w) => {
        if (w !== "spaeter") karteAendern(k.id, { zustaendig: w === "ich" ? "gf" : "backoffice" });
        tischSetzen(s, w);
      },
    });
  }

  // Watchlist: Wiedervorlage fällig (N12). „Später“ schiebt um eine Woche.
  for (const o of wiedervorlagenFaellig(objekte, heute)) {
    const s = `wiedervorlage:${o.id}`;
    zeilen.push({
      schluessel: s,
      typ: "Watchlist",
      ton: "gelb",
      titel: `${objektName(o)} wieder vorlegen`,
      unter: [o.absagegrund, `Wiedervorlage ${f.datum(o.wiedervorlageAm!)}`]
        .filter(Boolean)
        .join(" · "),
      wahl: vermerkGilt(tisch[s], heute),
      link: objektZiel(o),
      setzen: (w) => {
        if (w === "spaeter" && vermerkGilt(tisch[s], heute) !== "spaeter") {
          const d = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + 7);
          objektAendern(o.id, { wiedervorlageAm: tagIso(d) });
        }
        if (w === "backoffice") anBackoffice(s, `Wiedervorlage ${objektName(o)} prüfen`, o.id)(w);
        else tischSetzen(s, w);
      },
    });
  }

  // Offene Nachberechnungen je Objekt.
  for (const o of offeneKaeuferanteile(objekte).objekte) {
    const s = `nachberechnung:${o.id}`;
    const summe = offeneKaeuferanteile([o]).summe;
    zeilen.push({
      schluessel: s,
      typ: "Nachber.",
      ton: "gelb",
      titel: `${objektName(o)}: Käuferanteile offen`,
      unter: summe.toLocaleString("de-DE", { style: "currency", currency: "EUR" }),
      wahl: vermerkGilt(tisch[s], heute),
      link: objektZiel(o),
      setzen: anBackoffice(s, `Nachberechnung ${objektName(o)} nachfassen`, o.id),
    });
  }

  // Ummeldungen ohne Bewegung seit 14 Tagen.
  for (const o of objekte) {
    const faellig = ueberfaelligeUmmeldungen(o);
    if (!faellig.length) continue;
    const s = `ummeldung:${o.id}`;
    zeilen.push({
      schluessel: s,
      typ: "Ummeldung",
      ton: "gelb",
      titel: `${objektName(o)}: ${faellig.length} überfällig`,
      unter: faellig
        .map((u) => UMMELDEARTEN.find((a) => a.art === u.art)?.titel ?? u.art)
        .join(", "),
      wahl: vermerkGilt(tisch[s], heute),
      link: objektZiel(o),
      setzen: anBackoffice(s, `Ummeldungen ${objektName(o)} nachfassen`, o.id),
    });
  }

  const sichtbar = zeilen.filter((z) => zeileSichtbar(tisch[z.schluessel], heute));
  const zahl = (w: Tischwahl | null) => sichtbar.filter((z) => z.wahl === w).length;

  return (
    <Karte
      titel="Heute auf dem Tisch"
      zusatz={`${zahl("ich")} bei mir · ${zahl("backoffice")} Backoffice · ${zahl(null)} offen`}
    >
      {sichtbar.length === 0 ? (
        <p className="mx-5 mb-4 rounded-xl border border-dashed border-linie-stark px-4 py-6 text-center text-[0.74rem] text-grau md:mx-6">
          Nichts fällig. Der Tisch ist leer.
        </p>
      ) : (
        <ul className="divide-y divide-linie border-t border-linie">
          {sichtbar.map((z) => {
            const weg = z.wahl === "backoffice" || z.wahl === "spaeter";
            return (
              <li
                key={z.schluessel}
                className="flex flex-wrap items-center gap-2 px-5 py-2.5 md:px-6"
              >
                <Plakette ton={z.ton} className="min-w-[4.6rem] text-center">
                  {z.typ}
                </Plakette>
                <span className="min-w-0 flex-[1_1_12rem]">
                  {z.link ? (
                    <Link
                      to={z.link.to}
                      search={z.link.search}
                      className={cn(
                        "block truncate text-[0.8rem] hover:underline",
                        weg ? "text-grau line-through" : "text-tinte",
                      )}
                    >
                      {z.titel}
                    </Link>
                  ) : (
                    <span className="block truncate text-[0.8rem] text-tinte">{z.titel}</span>
                  )}
                  <span className="mt-0.5 block truncate text-[0.64rem] text-grau">{z.unter}</span>
                </span>
                <span className="flex gap-1">
                  {(
                    [
                      ["ich", "mache ich"],
                      ["backoffice", "Backoffice"],
                      ["spaeter", "später"],
                    ] as const
                  ).map(([w, t]) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={z.wahl === w}
                      onClick={() => z.wahl !== w && z.setzen(w)}
                      className={cn(pille, z.wahl === w && pilleAn)}
                    >
                      {t}
                    </button>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Karte>
  );
}

/* ------------------------------------------------------------------ */
/* Kalender heute                                                       */
/* ------------------------------------------------------------------ */

function KalenderHeute() {
  const { aufgaben } = useAufgaben();
  const { objekte } = useObjekte();
  const [formular, setFormular] = useState(false);
  const heute = tagIso(new Date());

  const termine = aufgaben
    .filter(
      (a) =>
        !a.erledigtAm &&
        TERMINARTEN.has(a.art) &&
        a.faelligAm &&
        tagIso(new Date(a.faelligAm)) === heute,
    )
    .sort((a, b) => (a.beginn ?? "").localeCompare(b.beginn ?? ""));

  return (
    <Karte
      titel="Kalender heute"
      aktion={
        <button
          type="button"
          onClick={() => setFormular((x) => !x)}
          aria-expanded={formular}
          className="druckbar flex items-center gap-1 rounded-full bg-tinte px-3 py-1.5 text-[0.66rem] font-semibold text-grund"
        >
          <Plus size={12} strokeWidth={2.25} />
          Termin
        </button>
      }
    >
      {formular && <Terminformular schliessen={() => setFormular(false)} />}
      {termine.length === 0 ? (
        <p className="mx-5 mb-3 rounded-xl border border-dashed border-linie-stark px-4 py-6 text-center text-[0.74rem] text-grau md:mx-6">
          Heute keine Termine in der Plattform.
        </p>
      ) : (
        <ul className="divide-y divide-linie border-t border-linie">
          {termine.map((a) => (
            <Terminzeile
              key={a.id}
              aufgabe={a}
              objekt={objekte.find((o) => o.id === a.objektId) ?? null}
            />
          ))}
        </ul>
      )}
      <div className="border-t border-linie px-5 py-2.5 md:px-6">
        <Link
          to="/kalender"
          className="druckbar inline-flex items-center gap-1.5 text-[0.66rem] text-grau-stark hover:text-tinte"
        >
          <CalendarDays size={12} />
          Google Kalender ansehen
        </Link>
      </div>
    </Karte>
  );
}

function Terminzeile({ aufgabe: a, objekt }: { aufgabe: Aufgabe; objekt: Objekt | null }) {
  const farbe = objekt?.stufe === "angekauft" ? BALKEN.dunkel : objekt ? BALKEN.gold : BALKEN.grau;
  return (
    <li className="flex items-center gap-3 px-5 py-2.5 md:px-6">
      <span className="zahl w-11 shrink-0 text-[0.78rem] font-semibold text-tinte">
        {uhrzeitVonBis(a)?.von ?? "ganzt."}
      </span>
      <span
        aria-hidden
        className="w-[3px] self-stretch rounded-full"
        style={{ background: farbe }}
      />
      <span className="min-w-0 flex-1">
        {objekt ? (
          <Link
            {...objektZiel(objekt)}
            className="block truncate text-[0.8rem] text-tinte hover:underline"
          >
            {a.titel}
          </Link>
        ) : (
          <span className="block truncate text-[0.8rem] text-tinte">{a.titel}</span>
        )}
        <span className="mt-0.5 block truncate text-[0.64rem] text-grau">
          {[
            uhrzeitVonBis(a) ? `bis ${uhrzeitVonBis(a)!.bis}` : null,
            objekt ? objektName(objekt) : null,
          ]
            .filter(Boolean)
            .join(" · ") || "ohne Objekt"}
        </span>
      </span>
    </li>
  );
}

/**
 * „+ Termin“: speichert in der Plattform (Aufgabe der Art Termin mit
 * Zeitblock), schreibt bei gewähltem Objekt in dessen Verlauf und öffnet
 * Google Kalender vorausgefüllt. Phase 2: direkt in Google.
 */
function Terminformular({ schliessen }: { schliessen: () => void }) {
  const { anlegen } = useAufgaben();
  const { objekte, aktivitaetEintragen } = useObjekte();
  const [datum, setDatum] = useState(tagIso(new Date()));
  const [von, setVon] = useState("");
  const [bis, setBis] = useState("");
  const [titel, setTitel] = useState("");
  const [objektId, setObjektId] = useState("");
  const auswahl = useMemo(
    () =>
      [...objekte]
        .filter((o) => o.stufe !== "abgesagt")
        .sort((a, b) => objektName(a).localeCompare(objektName(b), "de")),
    [objekte],
  );

  const tag = new Date(`${datum}T00:00`);
  const start = von ? uhrzeitAm(tag, von) : null;
  const ende = bis ? uhrzeitAm(tag, bis) : start ? new Date(start.getTime() + 3_600_000) : null;
  const fehler = !titel.trim()
    ? "Titel fehlt."
    : !start || !ende
      ? "Uhrzeit fehlt."
      : ende <= start
        ? "Ende muss nach dem Beginn liegen."
        : null;

  function speichern(e: React.FormEvent) {
    e.preventDefault();
    if (fehler || !start || !ende) return;
    const o = objekte.find((x) => x.id === objektId) ?? null;
    const voll = `${o?.kuerzel ? `[${o.kuerzel}] ` : ""}${titel.trim()}`;
    const ort = o ? `${o.strasse}, ${o.plz} ${o.stadt}` : null;
    const zeitblock = {
      von: start.toTimeString().slice(0, 5),
      bis: ende.toTimeString().slice(0, 5),
    };
    const zeitraum = { beginn: lokalerZeitpunkt(start), ende: lokalerZeitpunkt(ende) };
    anlegen({
      titel: voll,
      beschreibung: null,
      objektId: o?.id ?? null,
      art: "termin",
      dringlichkeit: "normal",
      faelligAm: new Date(datum).toISOString(),
      ...zeitraum,
      zustaendig: "gf",
    });
    if (o) {
      const termin = { art: titel.trim(), datum, uhrzeit: zeitblock.von, ort };
      aktivitaetEintragen(o.id, {
        art: "termin",
        text: terminText(termin),
        termin,
        quelle: "hand",
      });
    }
    window.open(
      googleTerminAdresse({ titel: voll, start, ende, ort, details: "Angelegt im Revest-Cockpit" }),
      "_blank",
      "noopener",
    );
    schliessen();
  }

  return (
    <form
      onSubmit={speichern}
      className="mx-5 mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-linie bg-flaeche-hoch p-3 md:mx-6"
    >
      <label className="flex flex-col gap-1">
        <span className="mini-label">Tag</span>
        <input
          type="date"
          value={datum}
          onChange={(e) => setDatum(e.target.value)}
          className={cn(feld, "zahl")}
        />
      </label>
      <label className="flex w-[5.5rem] flex-col gap-1">
        <span className="mini-label">Von</span>
        <input
          type="time"
          value={von}
          onChange={(e) => setVon(e.target.value)}
          className={cn(feld, "zahl")}
        />
      </label>
      <label className="flex w-[5.5rem] flex-col gap-1">
        <span className="mini-label">Bis</span>
        <input
          type="time"
          value={bis}
          onChange={(e) => setBis(e.target.value)}
          className={cn(feld, "zahl")}
        />
      </label>
      <label className="flex min-w-[10rem] flex-1 flex-col gap-1">
        <span className="mini-label">Titel</span>
        <input
          value={titel}
          onChange={(e) => setTitel(e.target.value)}
          placeholder="z. B. Besichtigung"
          className={feld}
        />
      </label>
      <label className="flex min-w-[10rem] flex-1 flex-col gap-1">
        <span className="mini-label">Objekt</span>
        <select value={objektId} onChange={(e) => setObjektId(e.target.value)} className={feld}>
          <option value="">ohne Objekt</option>
          {auswahl.map((o) => (
            <option key={o.id} value={o.id}>
              {objektName(o)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex w-full items-center justify-end gap-2">
        {fehler && <span className="mr-auto text-[0.64rem] text-grau">{fehler}</span>}
        <button
          type="button"
          onClick={schliessen}
          className="druckbar rounded-full px-3 py-1.5 text-[0.66rem] text-grau hover:text-tinte"
        >
          Abbrechen
        </button>
        <button
          type="submit"
          disabled={!!fehler}
          className="druckbar rounded-full bg-[#17935C] px-3.5 py-1.5 text-[0.66rem] font-semibold text-white disabled:opacity-30"
        >
          Speichern und in Google eintragen
        </button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Postfächer                                                           */
/* ------------------------------------------------------------------ */

/** Bis zur Gmail-Anbindung bleibt der Block „Postfächer vorsortiert“ verborgen. */
const GMAIL_ANGEBUNDEN = false;

const POSTFAECHER = [
  { adresse: "ankauf@revest-projekt.de", zweck: "Angebote → Ankauf-Eingang" },
  { adresse: "info@revest-projekt.de", zweck: "Allgemein → Backoffice" },
  { adresse: "timo.birk@revest-projekt.de", zweck: "Persönlich, vorsortiert nach zuständig" },
];

function Postfaecher() {
  return (
    <Karte titel="Postfächer vorsortiert">
      <ul className="divide-y divide-linie border-t border-linie">
        {POSTFAECHER.map((p) => (
          <li key={p.adresse} className="flex items-start gap-2 px-5 py-2.5 md:px-6">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8rem] text-tinte">{p.adresse}</span>
              <span className="mt-0.5 block text-[0.64rem] text-grau">{p.zweck}</span>
            </span>
            <Plakette ton="grau">Anbindung folgt</Plakette>
          </li>
        ))}
      </ul>
      <p className="border-t border-linie px-5 py-2.5 text-[0.64rem] text-grau md:px-6">
        Mit Phase 2 sortiert die KI jede Mail vor (Kategorie, Objekt, Aktion, zuständig). Sie
        schlägt nur vor, sendet und löscht nie.
      </p>
    </Karte>
  );
}
