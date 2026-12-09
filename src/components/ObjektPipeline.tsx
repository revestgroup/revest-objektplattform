/**
 * Der Ankauf als Pipeline.
 *
 * Dieselben Objekte wie in der Liste, nur nach Stufe gestapelt — der Stapel
 * zeigt sofort, wo sich etwas sammelt.
 *
 * Verschoben wird auf zwei Wegen, weil ein Zeigegerät und ein Finger
 * verschiedene Dinge gut können:
 *
 *  - Mit der Maus: die Karte anfassen und in die andere Spalte ziehen.
 *  - Mit dem Finger: das „…“-Menü am Kartenfuß (N13) oder die Stufenleiste im
 *    Objektfenster. Ziehen über eine seitwärts scrollende Fläche ist auf dem
 *    Telefon unzumutbar.
 *
 * Der Kartenfuß zeigt den nächsten Schritt mit Datum (Watchlist: die
 * Wiedervorlage). „Gekauft“ ist eine Einbahnstraße (N15): die Karten dort
 * tragen ein Schloss, lassen sich nicht ziehen und öffnen das Projekt; die
 * Spalte zeigt nur die letzten 30 Tage.
 *
 * Beides schreibt dasselbe: `stufeSetzen`. Es gibt keinen zweiten Zustand,
 * den man synchron halten müsste.
 *
 * Die Ablage (Watchlist, Unqualifiziert, No Deal) steht rechts und schmal
 * eingeklappt: sie soll erreichbar sein, aber die aktive Pipeline nicht
 * verdrängen. Auch eine zugeklappte Spalte nimmt Karten an.
 */
import { ChevronRight, Lock, MoreHorizontal, Phone } from "lucide-react";
import { useState } from "react";

import {
  KONTAKTROLLEN,
  STUFEN,
  ansprechpartnerVon,
  f,
  inPipeline,
  naechsterSchrittStand,
  type Ankaufsstufe,
  type Objekt,
} from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";
import { Bildflaeche } from "./Bilder";
import { useStufenwechsel } from "./Pruefung";
import { useSeitlichScroll } from "./SeitlichScroll";

export function ObjektPipeline({
  objekte,
  stufen,
  oeffnen,
}: {
  /** Schon gefiltert und sortiert — die Pipeline stapelt nur noch. */
  objekte: Objekt[];
  stufen: Ankaufsstufe[];
  oeffnen: (id: string) => void;
}) {
  // Stufe setzen mit Prüfhinweis; „Zur Prüfung“ öffnet das Objekt.
  const wechsel = useStufenwechsel(oeffnen);
  // Was gerade in der Hand liegt, und über welcher Spalte. Beides nur für die
  // Dauer des Ziehens — danach zählt allein die Stufe am Objekt.
  const [zieht, setZieht] = useState<string | null>(null);
  const [ueber, setUeber] = useState<Ankaufsstufe | null>(null);
  const [offeneAblage, setOffeneAblage] = useState<Set<Ankaufsstufe>>(new Set());

  // Vor und zurück nur entlang des Ablaufs bis „Gekauft“. In die Ablage
  // kommt man per Ziehen oder über die Stufen im Objekt — ein Knopf
  // „Unqualifiziert“ an jeder Karte wäre eine Einladung zum Fehlgriff.
  const ablauf = stufen.filter((s) => STUFEN[s].bereich !== "ablage");

  function ablageUmschalten(s: Ankaufsstufe) {
    setOffeneAblage((alt) => {
      const neu = new Set(alt);
      if (neu.has(s)) neu.delete(s);
      else neu.add(s);
      return neu;
    });
  }

  const seitlich = useSeitlichScroll([objekte.length, offeneAblage]);

  function ablegen(stufe: Ankaufsstufe) {
    const o = zieht ? objekte.find((x) => x.id === zieht) : undefined;
    if (o) wechsel.setze(o, stufe);
    setZieht(null);
    setUeber(null);
  }

  return (
    <>
      {wechsel.dialog}
      <div className="relative">
        {seitlich.pfeile}
        <div
          {...seitlich.leisteProps}
          onDragOver={(e) => zieht && seitlich.randScroll(e)}
          className="scroll-pipeline flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-4 pt-5 pb-3 md:cursor-grab md:snap-none md:gap-2 md:px-6"
        >
          {stufen.map((s) => {
            const spalte = objekte.filter((o) => o.stufe === s && inPipeline(o));
            const summe = spalte.reduce((x, o) => x + (o.kaufpreis ?? 0), 0);
            const ziel = ueber === s && zieht !== null;
            const zu = STUFEN[s].bereich === "ablage" && !offeneAblage.has(s);

            if (zu) {
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => ablageUmschalten(s)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setUeber(s);
                  }}
                  onDragLeave={() => setUeber((alt) => (alt === s ? null : alt))}
                  onDrop={() => ablegen(s)}
                  aria-label={`${STUFEN[s].titel} aufklappen, ${spalte.length} Objekte`}
                  className={cn(
                    "druckbar flex w-12 shrink-0 flex-col items-center gap-3 self-stretch overflow-hidden rounded-2xl bg-flaeche-hoch pb-4 transition-colors duration-150 ease-out",
                    ziel && "bg-flaeche-aktiv",
                  )}
                >
                  <span
                    aria-hidden
                    className="h-1 w-full"
                    style={{ background: STUFEN[s].farbe }}
                  />
                  <span className="zahl rounded-full bg-flaeche px-2 py-0.5 text-[0.64rem] font-semibold text-grau-stark tabular-nums">
                    {spalte.length}
                  </span>
                  <span className="text-[0.66rem] font-semibold tracking-[0.1em] whitespace-nowrap uppercase text-grau-stark [writing-mode:vertical-rl]">
                    {STUFEN[s].titel}
                  </span>
                </button>
              );
            }

            return (
              <section
                key={s}
                onDragOver={(e) => {
                  // Ohne preventDefault lehnt der Browser das Ablegen ab.
                  e.preventDefault();
                  setUeber(s);
                }}
                onDragLeave={() => setUeber((alt) => (alt === s ? null : alt))}
                onDrop={() => ablegen(s)}
                className={cn(
                  // Auf dem Telefon füllt eine Spalte den Blick und rastet ein.
                  // Am Rechner schmal genug, dass alle sieben Stufen bis
                  // „Gekauft“ bei 1440 px nebeneinander stehen.
                  "flex w-[80vw] max-w-[19rem] shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-flaeche-hoch transition-colors duration-150 ease-out sm:w-[15rem] md:w-[9.5rem]",
                  ziel && "bg-flaeche-aktiv",
                )}
              >
                {/* Der farbige Streifen trägt die Stufe. Dadurch bleibt im Kopf
                Platz für Namen und Zahl, und die Spalte ist beim Wischen auch
                dann erkennbar, wenn nur ihr Rand im Bild steht. */}
                <span aria-hidden className="h-1 w-full" style={{ background: STUFEN[s].farbe }} />

                {/* Zweizeilig erlaubt: „Unterlagen angefordert“ passt in die
                    schmale Spalte nicht auf eine Zeile. Nach „/“ darf umbrochen
                    werden („Terminiert/ Besichtigt“). */}
                <header className="flex items-start gap-1.5 px-3 pt-3 pb-1.5">
                  <h3
                    title={STUFEN[s].titel}
                    className="line-clamp-2 min-w-0 flex-1 text-[0.62rem] leading-snug font-semibold tracking-[0.06em] break-words uppercase text-tinte"
                  >
                    {STUFEN[s].titel.replace("/", "/\u200b")}
                  </h3>
                  <span className="zahl shrink-0 rounded-full bg-flaeche px-2 py-0.5 text-[0.64rem] font-semibold text-grau-stark tabular-nums">
                    {spalte.length}
                  </span>
                  {STUFEN[s].bereich === "ablage" && (
                    <button
                      type="button"
                      onClick={() => ablageUmschalten(s)}
                      aria-label={`${STUFEN[s].titel} zuklappen`}
                      className="druckbar flex size-6 shrink-0 items-center justify-center rounded-full text-grau hover:text-tinte"
                    >
                      <ChevronRight size={13} strokeWidth={2.2} />
                    </button>
                  )}
                </header>

                <p className="zahl px-3 pb-2 text-[0.62rem] text-grau tabular-nums">
                  {summe > 0 ? f.eurKurz(summe) : "—"}
                </p>

                {/* ----- Stapel ----- */}
                {spalte.length === 0 ? (
                  // Nur eine dünne Ablagefläche — ein großer „Leer“-Kasten
                  // ließ die halbe Pipeline nach Arbeit aussehen, die es nicht gibt.
                  <div className="px-2 pb-2">
                    <p
                      className={cn(
                        "flex h-8 items-center justify-center rounded-lg border border-dashed text-[0.6rem]",
                        ziel ? "border-tinte text-tinte" : "border-linie-stark text-transparent",
                      )}
                    >
                      Hier ablegen
                    </p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-2 px-2 pb-2">
                    {spalte.map((o, i) => (
                      <Pipelinekarte
                        key={o.id}
                        objekt={o}
                        stufen={[...ablauf, "abgesagt"]}
                        verzoegerung={Math.min(i, 8) * 20}
                        haengt={zieht === o.id}
                        beiKlick={() => oeffnen(o.id)}
                        beiAnfassen={() => setZieht(o.id)}
                        beiLoslassen={() => {
                          setZieht(null);
                          setUeber(null);
                        }}
                        beiStufe={(neu) => wechsel.setze(o, neu)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {/* Platz hinter der letzten Spalte, damit der Pfeilknopf am Rand
              sie nicht verdeckt, wenn ganz nach rechts geschoben ist. */}
          <span aria-hidden className="w-8 shrink-0 md:w-12" />
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Karte                                                                */
/* ------------------------------------------------------------------ */

/**
 * Die Karte zeigt nur, was beim Durchgehen der Pipeline zählt: Bild,
 * Bezeichnung, Adresse, Fläche, Angebotspreis und wen man anruft. Kennzahlen
 * stehen in der Liste und im Objekt — hier würden sie den Stapel aufblähen.
 * Das Bild bleibt flach, damit trotzdem mehrere Karten auf den Schirm passen.
 */
function Pipelinekarte({
  objekt,
  stufen,
  verzoegerung,
  haengt,
  beiKlick,
  beiAnfassen,
  beiLoslassen,
  beiStufe,
}: {
  objekt: Objekt;
  /** Ziele im „…“-Menü: der Ablauf und No Deal. */
  stufen: Ankaufsstufe[];
  verzoegerung: number;
  haengt: boolean;
  beiKlick: () => void;
  beiAnfassen: () => void;
  beiLoslassen: () => void;
  beiStufe: (neu: Ankaufsstufe) => void;
}) {
  const kontakt = ansprechpartnerVon(objekt);
  const titel = objekt.bezeichnung?.trim() || objekt.strasse;
  const gesperrt = objekt.stufe === "angekauft";

  return (
    <li
      draggable={!gesperrt}
      onDragStart={gesperrt ? undefined : beiAnfassen}
      onDragEnd={gesperrt ? undefined : beiLoslassen}
      className={cn(
        // Weiß auf der getönten Spalte, dazu ein feiner Schatten: so liegt die
        // Karte sichtbar im Stapel statt mit ihm zu verschwimmen.
        "eintritt kachel overflow-hidden rounded-xl border border-linie bg-flaeche shadow-karte",
        haengt && "opacity-40",
      )}
      style={{ animationDelay: `${verzoegerung}ms` }}
    >
      <button
        type="button"
        onClick={beiKlick}
        title={gesperrt ? "Gekauft — öffnet das Projekt" : undefined}
        className={cn("block w-full text-left", !gesperrt && "cursor-grab active:cursor-grabbing")}
      >
        <div className="relative h-16 w-full overflow-hidden bg-flaeche-hoch">
          <Bildflaeche eintrag={objekt.bilder[0] ?? "Kein Bild"} />
          {gesperrt && (
            <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-flaeche/90 text-grau-stark">
              <Lock size={10} strokeWidth={2.25} />
            </span>
          )}
        </div>

        <span className="block px-2.5 pt-2">
          <span
            title={titel}
            className="line-clamp-2 block text-[0.74rem] leading-snug font-semibold break-words text-tinte"
          >
            {titel}
          </span>
          <span className="mt-0.5 block truncate text-[0.62rem] text-grau">
            {objekt.paket && (
              <span className="mr-1 font-semibold text-grau-stark">
                Paket · {objekt.einheiten.length || objekt.anzahlEinheiten || "?"} WE ·
              </span>
            )}
            {objekt.strasse}, {objekt.stadt}
          </span>
        </span>

        <span className="flex items-baseline justify-between gap-1.5 px-2.5 pt-1.5 pb-2">
          <span className="zahl text-[0.74rem] font-semibold text-tinte tabular-nums">
            {f.eur(objekt.kaufpreis)}
          </span>
          <span className="zahl shrink-0 text-[0.6rem] text-grau-stark tabular-nums">
            {f.qm(objekt.wohnflaeche)}
          </span>
        </span>
      </button>

      {/* Firma oder Person — bei „Brandt & Partner, Herr Ostermann“ die Firma.
          Das Telefon nur als Symbol, sonst schneidet die schmale Karte den
          Namen ab. Außerhalb des Kartenknopfs: antippen ruft an. */}
      {kontakt && (
        <div className="flex items-center gap-1.5 border-t border-linie py-1 pr-1 pl-2.5">
          <span
            title={`${kontakt.name} · ${KONTAKTROLLEN[kontakt.rolle]}${kontakt.telefon ? ` · ${kontakt.telefon}` : ""}`}
            className="min-w-0 flex-1 truncate text-[0.62rem] text-grau-stark"
          >
            {kontakt.name.split(",")[0].trim()}
          </span>
          {kontakt.telefon && (
            <a
              href={`tel:${kontakt.telefon.replace(/\s+/g, "")}`}
              aria-label={`${kontakt.name} anrufen`}
              title={kontakt.telefon}
              className="druckbar flex size-6 shrink-0 items-center justify-center rounded-full text-tinte hover:bg-flaeche-hoch"
            >
              <Phone size={11} strokeWidth={2} />
            </a>
          )}
        </div>
      )}

      {!gesperrt && <Kartenfuss objekt={objekt} stufen={stufen} beiStufe={beiStufe} />}
    </li>
  );
}

/**
 * Fuß der Karte (N13): nächster Schritt mit Datum, klein und grau — fehlt er
 * oder ist er überfällig, ein roter Punkt. Auf der Watchlist die Wiedervorlage.
 * Rechts das „…“-Menü zum Verschieben, für alle ohne Maus.
 */
function Kartenfuss({
  objekt,
  stufen,
  beiStufe,
}: {
  objekt: Objekt;
  stufen: Ankaufsstufe[];
  beiStufe: (neu: Ankaufsstufe) => void;
}) {
  const [menue, setMenue] = useState(false);
  const stand = naechsterSchrittStand(objekt);
  const rot = stand === "fehlt" || stand === "ueberfaellig";
  const text =
    objekt.stufe === "watchlist"
      ? objekt.wiedervorlageAm
        ? `Wiedervorlage ${f.datum(objekt.wiedervorlageAm)}`
        : "Watchlist"
      : stand === null
        ? null
        : stand === "fehlt"
          ? "Nächster Schritt fehlt"
          : `${objekt.naechsterSchritt} · ${f.datum(objekt.naechsterSchrittAm!)}`;

  return (
    <div className="border-t border-linie">
      <div className="flex items-center gap-1.5 py-1 pr-1 pl-2.5">
        {rot && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[#CF4848]" />}
        <span
          title={stand === "ueberfaellig" ? `überfällig — ${text}` : (text ?? undefined)}
          className={cn(
            "min-w-0 flex-1 truncate text-[0.6rem]",
            rot ? "text-[#9A2727]" : "text-grau",
          )}
        >
          {text ?? STUFEN[objekt.stufe].titel}
        </span>
        <button
          type="button"
          onClick={() => setMenue((m) => !m)}
          aria-label={`${objekt.strasse} verschieben`}
          aria-expanded={menue}
          className="druckbar flex size-6 shrink-0 items-center justify-center rounded-full text-grau hover:bg-flaeche-hoch hover:text-tinte"
        >
          <MoreHorizontal size={13} strokeWidth={2} />
        </button>
      </div>
      {/* Aufgeklappt unter dem Fuß statt schwebend — Spalte und Karte schneiden nichts ab. */}
      {menue && (
        <div role="menu" className="border-t border-linie bg-flaeche-hoch/60 py-1">
          <p className="px-3 pt-1 pb-1.5 text-[0.56rem] font-semibold tracking-[0.14em] uppercase text-grau">
            Verschieben nach
          </p>
          {stufen
            .filter((s) => s !== objekt.stufe)
            .map((s) => (
              <button
                key={s}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenue(false);
                  beiStufe(s);
                }}
                className="block w-full px-3 py-1.5 text-left text-[0.68rem] text-tinte hover:bg-flaeche"
              >
                {STUFEN[s].titel}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
