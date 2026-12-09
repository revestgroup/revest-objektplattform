/**
 * Objektprüfung: der Reiter „Prüfung“, das Ampel-Abzeichen für Liste und
 * Übersicht, und der Hinweis beim Stufenwechsel.
 */
import {
  AlertTriangle,
  Banknote,
  Check,
  ChevronDown,
  GripVertical,
  Send,
  StickyNote,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { dateiOeffnen } from "../lib/dateispeicher";
import { STUFEN, UNSORTIERT, type Ankaufsstufe, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { Anforderungsdialog } from "./PruefungDialoge";
import { Bankpaketdialog } from "./Bankpaket";
import { Eigentuemerdialog } from "./Eigentuemerliste";
import {
  AMPEL_FARBE,
  UNTERLAGENGRUPPEN,
  UNTERLAGENSTATUS,
  grundbuchstand,
  anzeigeName,
  dateiAnzahl,
  dateienFuer,
  istDirektangebot,
  kannEntfallen,
  pruefpunkteFuer,
  pruefstand,
  punktstatus,
  unterlagenFuer,
  unterlagenstatus,
  grundbuchDatum,
  verknuepfungen,
  vorschlagFuer,
  warnungFuer,
  zugeordneteDatei,
  type Pruefstand,
  type Pruefung,
  type Punktstatus,
  type Unterlagenstatus,
} from "../lib/pruefung";
import { cn } from "../lib/utils";
import { Dialog } from "./Dialog";
import { useAnleitung } from "./Anleitung";
import { FehltKopf } from "./WasFehltNoch";
import { ANLEITUNG_PRUEFPUNKT, ANLEITUNG_UNTERLAGE } from "../lib/anleitungen";
import { AbsageDialog } from "./Deal";

/* ------------------------------------------------------------------ */
/* Abzeichen                                                            */
/* ------------------------------------------------------------------ */

export function Pruefzeichen({
  objekt,
  className,
  kurz,
}: {
  objekt: Objekt;
  className?: string;
  /** Nur „x/18“ — wenn die Überschrift daneben schon „Checkliste Ankauf“ sagt. */
  kurz?: boolean;
}) {
  const s = pruefstand(objekt);
  const t = AMPEL_FARBE[s.ampel];
  return (
    <span
      title={
        s.kritisch.length > 0
          ? `Kritisch: ${s.kritisch.join(", ")}`
          : s.offenePflicht.length > 0
            ? `Basis fehlt: ${s.offenePflicht.join(", ")}`
            : "Alle Basis-Unterlagen da, nichts kritisch"
      }
      className={cn(
        "zahl inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.6rem] font-semibold",
        className,
      )}
      style={{ background: t.weich, color: t.tief }}
    >
      <span aria-hidden className="size-[7px] rounded-full" style={{ background: t.farbe }} />
      {kurz ? "" : "Checkliste "}
      {s.erledigt}/{s.gesamt}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Reiter                                                               */
/* ------------------------------------------------------------------ */

const HAKEN =
  "druckbar flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-150";

function Haken({
  an,
  kritisch,
  beiKlick,
  titel,
}: {
  an: boolean;
  kritisch?: boolean;
  beiKlick: () => void;
  titel: string;
}) {
  return (
    <button
      type="button"
      onClick={beiKlick}
      aria-label={titel}
      aria-pressed={an}
      className={cn(
        HAKEN,
        kritisch
          ? "border-[#CF4848] bg-[#CF4848]"
          : an
            ? "border-[#17935C] bg-[#17935C]"
            : "border-linie-stark bg-flaeche hover:border-grau",
      )}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <path
          d="M2.5 6.2l2.3 2.3 4.7-4.9"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** Nur Anzeige (V3): grün = liegt vor, grau = entfällt, sonst leer. Bedient wird über den Schalter. */
function Kreis({ status }: { status: Unterlagenstatus }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px]",
        status === "liegt_vor"
          ? "border-[#17935C] bg-[#17935C]"
          : status === "entfaellt"
            ? "border-[#C9CDD3] bg-[#C9CDD3]"
            : status === "teilweise"
              ? "border-[#C48A00] bg-[linear-gradient(90deg,#C48A00_50%,transparent_50%)]"
              : "border-linie-stark",
      )}
    >
      {status === "liegt_vor" && (
        <svg width="10" height="10" viewBox="0 0 12 12">
          <path
            d="M2.5 6.2l2.3 2.3 4.7-4.9"
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}

/** N10: gewählter Zustand weiß/schwarz; nur „fehlt“ bei Basis bleibt (dezent) rot. */
const GEWAEHLT = "bg-flaeche text-tinte font-semibold shadow-[0_1px_2px_rgba(16,19,26,0.12)]";

/** N10: Etiketten nur als graue Kontur. */
const GRUPPE_TON = "border border-linie-stark text-grau";

const ALLE_STATUS: Unterlagenstatus[] = ["fehlt", "angefordert", "liegt_vor", "entfaellt"];

/** Ab so vielen Dateien stehen die Chips eingeklappt („3 Dateien ▾“). */
const EINKLAPPEN_AB = 3;

/** Kennung beim Ziehen einer Datei aus dem Block „Dateien“ auf einen Punkt. */
const ZIEH_TYP = "text/revest-dokument";

/**
 * Checkliste Ankauf (V3): links die Unterlagen, rechts oben die Dateien des
 * Objekts, darunter die Prüfpunkte. Eine Datei auf einen Punkt ziehen heißt:
 * liegt vor, verknüpft, Datum gesetzt. Passt ein Dateiname, steht am Punkt ein
 * gestrichelter Vorschlag — erst ein Klick verknüpft.
 */
export function Pruefblatt({ objekt }: { objekt: Objekt }) {
  const { aendern, dokumenteAnhaengen } = useObjekte();
  const [dialog, setDialog] = useState<"anfordern" | "bankpaket" | "eigentuemer" | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const [datumOffen, setDatumOffen] = useState(false);
  const grundbuch = grundbuchstand(objekt);
  const p: Pruefung = objekt.pruefung ?? {};
  const s = pruefstand(objekt);
  const unterlagen = unterlagenFuer(objekt);
  const punkte = pruefpunkteFuer(objekt);
  const uErledigt = unterlagen.filter((u) => unterlagenstatus(objekt, u.id) === "liegt_vor").length;
  const uZaehlen = unterlagen.filter((u) => unterlagenstatus(objekt, u.id) !== "entfaellt").length;
  const pErledigt = punkte.filter((pp) => punktstatus(objekt, pp.id) === "ok").length;

  /** Prüfeintrag eines Punkts ändern (Status, Datum, alte 1:1-Verknüpfung). */
  function eintragNeu(
    id: string,
    teil: { status?: Unterlagenstatus; dokumentId?: string | null; datum?: string | null },
    basis: Pruefung = p,
  ): Pruefung {
    const alt = basis.unterlagen?.[id];
    return {
      ...basis,
      unterlagen: {
        ...basis.unterlagen,
        [id]: {
          status: teil.status ?? alt?.status ?? "fehlt",
          dokumentId: teil.dokumentId !== undefined ? teil.dokumentId : alt?.dokumentId,
          datum: teil.datum !== undefined ? teil.datum : (alt?.datum ?? null),
        },
      },
    };
  }

  /** Klick auf den Schalter. „teilweise“ ergibt sich nur aus den Dateien. */
  function unterlage(id: string, status: Unterlagenstatus, datum?: string | null) {
    let d = datum;
    // Grundbuch: Datum setzt sich selbst, sobald er vorliegt (aus dem Dateinamen, sonst heute).
    if (id === "grundbuch" && status === "liegt_vor" && d === undefined && !grundbuch.datum)
      d = grundbuchDatum(zugeordneteDatei(objekt, id));
    aendern(objekt.id, { pruefung: eintragNeu(id, { status, datum: d }) });
  }

  /** Datei an einen Punkt hängen (N6: beliebig viele). Hing sie woanders, wandert sie. */
  function verknuepfen(id: string, dokumentId: string) {
    const datei = objekt.dokumente.find((x) => x.id === dokumentId);
    if (!datei) return;
    let neu = p;
    // Alte 1:1-Verknüpfung derselben Datei an einem anderen Punkt lösen.
    for (const [pid, e] of Object.entries(p.unterlagen ?? {}))
      if (pid !== id && e.dokumentId === dokumentId)
        neu = eintragNeu(pid, { dokumentId: null }, neu);
    if (id === "grundbuch") {
      const juengste = [datei, ...dateienFuer(objekt, id)]
        .map((x) => grundbuchDatum(x))
        .sort()
        .at(-1);
      neu = eintragNeu(id, { datum: juengste ?? null }, neu);
    }
    aendern(objekt.id, {
      dokumente: objekt.dokumente.map((x) =>
        x.id === dokumentId ? { ...x, checklistenpunkt: id } : x,
      ),
      pruefung: neu,
    });
  }

  function loesen(id: string, dokumentId: string) {
    const rest = dateienFuer(objekt, id).filter((x) => x.id !== dokumentId);
    const alt = p.unterlagen?.[id];
    const teil: { status?: Unterlagenstatus; dokumentId?: string | null; datum?: string | null } =
      {};
    if (alt?.dokumentId === dokumentId || (alt && alt.dokumentId === undefined))
      teil.dokumentId = null;
    if (rest.length === 0 && alt?.status === "liegt_vor") teil.status = "fehlt";
    if (id === "grundbuch") teil.datum = rest.length ? grundbuchDatum(rest[0]) : null;
    aendern(objekt.id, {
      dokumente: objekt.dokumente.map((x) =>
        x.id === dokumentId ? { ...x, checklistenpunkt: null } : x,
      ),
      pruefung: alt || teil.datum !== undefined ? eintragNeu(id, teil) : p,
    });
  }

  function ablegen(id: string, e: React.DragEvent) {
    e.preventDefault();
    setUeber(null);
    const dokId = e.dataTransfer.getData(ZIEH_TYP);
    if (dokId) return verknuepfen(id, dokId);
    const dateien = Array.from(e.dataTransfer.files);
    if (dateien.length === 0) return;
    // Alle gezogenen Dateien hängen am Punkt (N6).
    dokumenteAnhaengen(
      objekt.id,
      dateien.map((d) => ({
        name: d.name,
        ordner: UNSORTIERT,
        groesseKb: Math.max(1, Math.round(d.size / 1024)),
        checklistenpunkt: id,
        datei: d,
      })),
    );
    if (id === "grundbuch") {
      const juengste =
        dateien
          .map((d) => grundbuchDatum(d))
          .sort()
          .at(-1) ?? null;
      if (!grundbuch.datum || (juengste && juengste > grundbuch.datum))
        aendern(objekt.id, { pruefung: eintragNeu(id, { datum: juengste }) });
    }
  }

  function punkt(id: string, teil: { status?: Punktstatus; notiz?: string | null }) {
    const alt = p.punkte?.[id];
    aendern(objekt.id, {
      pruefung: {
        ...p,
        punkte: {
          ...p.punkte,
          [id]: {
            status: teil.status ?? alt?.status ?? punktstatus(objekt, id),
            notiz: teil.notiz !== undefined ? teil.notiz : (alt?.notiz ?? null),
          },
        },
      },
    });
  }

  const [anleitung, setAnleitung] = useState<string | null>(null);
  const [aufgeklappt, setAufgeklappt] = useState<string | null>(null);
  const titelVon = Object.fromEntries(unterlagen.map((u) => [u.id, kurzTitel(u.titel)]));

  return (
    <div className="flex flex-col gap-3.5 px-4 py-5 md:px-7">
      {/* ----- Kopf ----- */}
      <FehltKopf
        titel="Checkliste Ankauf"
        erledigt={s.erledigt}
        gesamt={s.gesamt}
        kritisch={s.kritisch.length}
        rechts={
          <>
            <button
              type="button"
              onClick={() => setDialog("anfordern")}
              className="druckbar flex h-8 items-center gap-1.5 rounded-full bg-tinte px-3.5 text-[0.66rem] font-semibold text-grund"
            >
              <Send size={12} strokeWidth={2} />
              Fehlende Unterlagen anfordern
            </button>
            <button
              type="button"
              onClick={() => setDialog("bankpaket")}
              className="druckbar flex h-8 items-center gap-1.5 rounded-full border border-linie-stark px-3.5 text-[0.66rem] font-semibold text-tinte"
            >
              <Banknote size={12} strokeWidth={2} />
              Bankpaket
            </button>
          </>
        }
      />

      <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* ----- Unterlagen ----- */}
        <section className="overflow-hidden rounded-2xl border border-linie bg-flaeche">
          <div className="flex justify-between px-3 pt-3 pb-2 text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau">
            <span>Unterlagen</span>
            <span className="zahl">
              {uErledigt} / {uZaehlen}
            </span>
          </div>
          {unterlagen.map((u) => {
            const status = unterlagenstatus(objekt, u.id);
            const dateien = dateienFuer(objekt, u.id);
            const { soll } = dateiAnzahl(objekt, u.id);
            const vorschlag = vorschlagFuer(objekt, u.id);
            const eingeklappt = dateien.length >= EINKLAPPEN_AB && aufgeklappt !== u.id;
            return (
              <div
                key={u.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setUeber(u.id);
                }}
                onDragLeave={() => setUeber((x) => (x === u.id ? null : x))}
                onDrop={(e) => ablegen(u.id, e)}
                className={cn(
                  "grid min-h-9 grid-cols-[1.25rem_minmax(0,1fr)_4.4rem_auto] items-center gap-x-2.5 border-t border-linie px-3 py-1.5 text-[0.8rem] transition-colors duration-150",
                  ueber === u.id &&
                    "bg-[#E2EFE9] outline-2 -outline-offset-2 outline-[#17935C] outline-dashed",
                )}
              >
                <Kreis status={status} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      title={u.titel}
                      className={cn(
                        "min-w-0 truncate",
                        status === "liegt_vor" || status === "entfaellt"
                          ? "text-grau-stark"
                          : "text-tinte",
                        status === "entfaellt" && "line-through",
                      )}
                    >
                      {u.titel}
                    </span>
                    {ANLEITUNG_UNTERLAGE[u.id] && (
                      <button
                        type="button"
                        onClick={() => setAnleitung((x) => (x === u.id ? null : u.id))}
                        aria-expanded={anleitung === u.id}
                        aria-label={`Anleitung ${u.titel}`}
                        title="So geht's"
                        className={cn(
                          "druckbar grid size-4 shrink-0 place-items-center rounded-full text-[0.58rem] font-semibold",
                          anleitung === u.id
                            ? "bg-tinte text-white"
                            : "bg-flaeche-hoch text-grau hover:text-tinte",
                        )}
                      >
                        ?
                      </button>
                    )}
                  </span>
                  {(dateien.length > 0 ||
                    vorschlag ||
                    soll > 1 ||
                    u.id === "grundbuch" ||
                    u.id === "eigentuemerliste") && (
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-[0.64rem]">
                      {soll > 1 && status !== "entfaellt" && (
                        <span
                          className={cn(
                            "zahl shrink-0 font-semibold",
                            status === "teilweise" ? "text-[#8A5A08]" : "text-grau",
                          )}
                        >
                          {/* Befund 1: von Hand „liegt vor“ ohne genug Dateien — kein „0 von 3“. */}
                          {status === "liegt_vor" && dateien.length < soll
                            ? dateien.length === 0
                              ? "ohne Datei bestätigt"
                              : `${dateien.length} von ${soll} · bestätigt`
                            : `${Math.min(dateien.length, soll)} von ${soll}`}
                        </span>
                      )}
                      {eingeklappt ? (
                        <button
                          type="button"
                          onClick={() => setAufgeklappt(u.id)}
                          className="druckbar flex items-center gap-1 rounded-full bg-flaeche-hoch px-2 py-px text-grau-stark"
                        >
                          {dateien.length} Dateien <ChevronDown size={10} />
                        </button>
                      ) : (
                        dateien.map((datei) => (
                          <span
                            key={datei.id}
                            className="flex max-w-full min-w-0 items-center gap-1 rounded-full bg-flaeche-hoch py-px pr-1 pl-2 text-grau-stark"
                          >
                            <button
                              type="button"
                              onClick={() => void dateiOeffnen(datei.id)}
                              title={`${datei.name} — öffnen (wenn der Inhalt im Browser liegt)`}
                              className="druckbar min-w-0 truncate"
                            >
                              {anzeigeName(datei.name)}
                            </button>
                            <button
                              type="button"
                              onClick={() => loesen(u.id, datei.id)}
                              aria-label={`${anzeigeName(datei.name)} von ${u.titel} lösen`}
                              className="druckbar shrink-0 rounded-full p-0.5 hover:bg-linie"
                            >
                              <X size={10} />
                            </button>
                          </span>
                        ))
                      )}
                      {dateien.length >= EINKLAPPEN_AB && aufgeklappt === u.id && (
                        <button
                          type="button"
                          onClick={() => setAufgeklappt(null)}
                          className="druckbar text-grau hover:text-tinte"
                        >
                          einklappen
                        </button>
                      )}
                      {vorschlag && (
                        <button
                          type="button"
                          onClick={() => verknuepfen(u.id, vorschlag.id)}
                          title="Vorschlag aus dem Dateinamen — noch nicht verknüpft. Klick übernimmt."
                          className="druckbar flex min-w-0 items-center gap-1 rounded-full border border-dashed border-linie-stark px-2 py-px text-grau hover:border-tinte hover:text-tinte"
                        >
                          <span className="shrink-0 italic">Vorschlag:</span>
                          <span className="min-w-0 truncate">{anzeigeName(vorschlag.name)}</span>
                          <span className="shrink-0 font-semibold text-tinte">übernehmen</span>
                        </button>
                      )}
                      {u.id === "grundbuch" && (grundbuch.datum || status === "liegt_vor") && (
                        <span className="flex shrink-0 items-center gap-1 text-grau">
                          {datumOffen ? (
                            <input
                              type="date"
                              autoFocus={datumOffen}
                              value={grundbuch.datum ?? ""}
                              onChange={(e) =>
                                aendern(objekt.id, {
                                  pruefung: eintragNeu(u.id, { datum: e.target.value || null }),
                                })
                              }
                              onBlur={() => setDatumOffen(false)}
                              aria-label="Datum des Grundbuchauszugs"
                              className="zahl h-5 rounded bg-flaeche-hoch px-1 text-[0.64rem] text-grau-stark focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDatumOffen(true)}
                              title="Klicken zum Ändern"
                              className="druckbar zahl hover:text-tinte"
                            >
                              {grundbuch.datum
                                ? `Stand ${new Date(grundbuch.datum).toLocaleDateString("de-DE")}`
                                : "Stand setzen"}
                            </button>
                          )}
                          {grundbuch.alt && (
                            <span className="font-semibold text-[#9A2727]">
                              älter als 3 Monate — neu anfordern
                            </span>
                          )}
                        </span>
                      )}
                      {u.id === "eigentuemerliste" && (
                        <button
                          type="button"
                          onClick={() => setDialog("eigentuemer")}
                          className="druckbar shrink-0 rounded-full border border-linie px-2 py-px text-[0.6rem] font-semibold text-tinte"
                        >
                          Eigentümer erfassen
                          {objekt.eigentuemer?.length ? ` (${objekt.eigentuemer.length})` : ""}
                        </button>
                      )}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "justify-self-start rounded-full px-1.5 py-px text-[0.54rem] font-semibold",
                    GRUPPE_TON,
                  )}
                >
                  {UNTERLAGENGRUPPEN[u.gruppe]}
                </span>
                <span
                  role="radiogroup"
                  aria-label={u.titel}
                  className="grid w-[16.5rem] grid-cols-4 rounded-full bg-flaeche-hoch p-0.5"
                >
                  {ALLE_STATUS.map((st) =>
                    // Basis kann nicht entfallen (außer Exposé, N8) — leerer Platz, damit alle Schalter gleich breit sind.
                    st === "entfaellt" && !kannEntfallen(u) ? (
                      <span key={st} aria-hidden />
                    ) : (
                      <button
                        key={st}
                        type="button"
                        role="radio"
                        aria-checked={status === st}
                        onClick={() => unterlage(u.id, st)}
                        title={
                          u.id === "expose" && st === "entfaellt" && istDirektangebot(objekt)
                            ? "Direktangebot ohne Makler — Exposé entfällt von selbst"
                            : undefined
                        }
                        className={cn(
                          "druckbar truncate rounded-full px-1 py-0.5 text-center text-[0.62rem] whitespace-nowrap",
                          status === st
                            ? cn(
                                GEWAEHLT,
                                st === "fehlt" && u.gruppe === "basis" && "text-[#9A2727]",
                              )
                            : "text-grau hover:text-grau-stark",
                        )}
                      >
                        {UNTERLAGENSTATUS[st]}
                      </button>
                    ),
                  )}
                </span>
                {anleitung === u.id && (
                  <span className="col-span-full mt-1.5 mb-0.5 block rounded-xl bg-flaeche-hoch px-3 py-2 text-[0.68rem] leading-snug text-grau-stark">
                    {ANLEITUNG_UNTERLAGE[u.id]}
                  </span>
                )}
              </div>
            );
          })}
        </section>

        <div className="flex flex-col gap-3.5">
          <Dateiblock objekt={objekt} verknuepft={verknuepfungen(objekt)} titelVon={titelVon} />

          {/* ----- Prüfpunkte ----- */}
          <section className="overflow-hidden rounded-2xl border border-linie bg-flaeche">
            <div className="flex justify-between px-3 pt-3 pb-2 text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau">
              <span>Prüfpunkte</span>
              <span className="zahl">
                {pErledigt} / {punkte.length}
              </span>
            </div>
            {punkte.map((pp) => (
              <Pruefpunktzeile
                key={pp.id}
                titel={pp.titel}
                anleitung={ANLEITUNG_PRUEFPUNKT[pp.id]}
                status={punktstatus(objekt, pp.id)}
                notiz={p.punkte?.[pp.id]?.notiz ?? ""}
                setStatus={(v) => punkt(pp.id, { status: v })}
                setNotiz={(v) => punkt(pp.id, { notiz: v })}
              />
            ))}
            <p className="px-3 pt-2 pb-3 text-[0.64rem] text-grau">
              Haken = geprüft und ok · Dreieck = kritisch (Haken wird rot, Warnung beim Ankauf)
            </p>
          </section>
        </div>
      </div>
      <p className="text-[0.64rem] text-grau">
        Basis = immer nötig, auch für die Finanzierung · Objektart = je nach Objekt (ausblendbar
        über „entfällt“) · Intern = für den weiteren Verlauf. Datei aus dem Block „Dateien“ (oder
        vom Rechner) auf einen Punkt ziehen verknüpft sie. Gewarnt wird beim Angebot und beim Kauf
        nur, wenn Basis-Unterlagen fehlen oder ein Punkt kritisch ist.
      </p>

      {dialog === "anfordern" && (
        <Anforderungsdialog objekt={objekt} schliessen={() => setDialog(null)} />
      )}
      {dialog === "bankpaket" && (
        <Bankpaketdialog objekt={objekt} schliessen={() => setDialog(null)} />
      )}
      {dialog === "eigentuemer" && (
        <Eigentuemerdialog objekt={objekt} schliessen={() => setDialog(null)} />
      )}
    </div>
  );
}

/** „Aktueller Grundbuchauszug (max. 3 Monate, inkl. Garage)“ → „Aktueller Grundbuchauszug“. */
function kurzTitel(t: string): string {
  return t.replace(/\s*\(.*\)\s*$/, "").replace(/^Aktueller\s+/, "");
}

/**
 * Alle Dateien des Objekts querbeet. Unverknüpfte oben — das ist, was noch zu
 * sortieren ist. Jede Zeile lässt sich auf einen Checklistenpunkt ziehen.
 */
function Dateiblock({
  objekt,
  verknuepft,
  titelVon,
}: {
  objekt: Objekt;
  verknuepft: Record<string, string>;
  titelVon: Record<string, string>;
}) {
  const { dokumenteAnhaengen } = useObjekte();
  const eingabe = useRef<HTMLInputElement>(null);
  const [ueber, setUeber] = useState(false);
  const liste = [...objekt.dokumente].sort(
    (a, b) =>
      Number(a.id in verknuepft) - Number(b.id in verknuepft) ||
      b.hochgeladenAm.localeCompare(a.hochgeladenAm),
  );
  const offen = liste.filter((d) => !(d.id in verknuepft)).length;

  function hochladen(dateien: FileList | File[] | null) {
    if (!dateien || dateien.length === 0) return;
    dokumenteAnhaengen(
      objekt.id,
      Array.from(dateien).map((d) => ({
        name: d.name,
        ordner: UNSORTIERT,
        groesseKb: Math.max(1, Math.round(d.size / 1024)),
        datei: d,
      })),
    );
  }

  return (
    <section
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setUeber(true);
        }
      }}
      onDragLeave={() => setUeber(false)}
      onDrop={(e) => {
        e.preventDefault();
        setUeber(false);
        hochladen(e.dataTransfer.files);
      }}
      className={cn(
        "overflow-hidden rounded-2xl border bg-flaeche",
        ueber ? "border-dashed border-[#17935C]" : "border-linie",
      )}
    >
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <span className="text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau">
          Dateien
          <span className="zahl ml-2 tracking-normal normal-case">
            {objekt.dokumente.length}
            {offen > 0 && ` · ${offen} zu sortieren`}
          </span>
        </span>
        <button
          type="button"
          onClick={() => eingabe.current?.click()}
          className="druckbar flex items-center gap-1 rounded-full border border-linie-stark px-2.5 py-1 text-[0.62rem] font-semibold text-tinte"
        >
          <Upload size={11} /> Hochladen
        </button>
        <input
          ref={eingabe}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            hochladen(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {liste.length === 0 ? (
        <p className="border-t border-linie px-3 py-4 text-[0.72rem] text-grau">
          Noch keine Dateien. Hierher ziehen oder hochladen — Mail-Anhänge landen später auch hier.
        </p>
      ) : (
        <ul className="max-h-[22rem] overflow-y-auto border-t border-linie">
          {liste.map((d) => {
            const an = verknuepft[d.id];
            return (
              <li
                key={d.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(ZIEH_TYP, d.id);
                  e.dataTransfer.effectAllowed = "link";
                }}
                className="flex cursor-grab items-center gap-2 border-b border-linie/70 px-3 py-1.5 last:border-b-0 active:cursor-grabbing"
              >
                <GripVertical size={12} className="shrink-0 text-linie-stark" />
                <button
                  type="button"
                  onClick={() => void dateiOeffnen(d.id)}
                  title={d.name}
                  className="druckbar min-w-0 flex-1 truncate text-left text-[0.74rem] text-tinte hover:underline"
                >
                  {anzeigeName(d.name)}
                </button>
                {an ? (
                  <span className="shrink-0 rounded-full bg-flaeche-hoch px-1.5 py-px text-[0.56rem] text-grau">
                    {titelVon[an] ?? an}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full border border-dashed border-tinte px-1.5 py-px text-[0.56rem] font-semibold text-tinte">
                    unsortiert
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Pruefpunktzeile({
  titel,
  anleitung,
  status,
  notiz,
  setStatus,
  setNotiz,
}: {
  titel: string;
  anleitung?: string;
  status: Punktstatus;
  notiz: string;
  setStatus: (v: Punktstatus) => void;
  setNotiz: (v: string | null) => void;
}) {
  const [text, setText] = useState(notiz);
  const [offen, setOffen] = useState(false);
  const kritisch = status === "kritisch";
  const hilfe = useAnleitung(anleitung, titel);
  return (
    <div className="border-t border-linie px-3 py-1.5 text-[0.8rem]">
      <div className="grid min-h-6 grid-cols-[1.25rem_minmax(0,1fr)_1.6rem_1.6rem] items-center gap-x-2">
        <Haken
          an={status === "ok"}
          kritisch={kritisch}
          titel={`${titel} geprüft`}
          beiKlick={() => setStatus(status === "ok" ? "offen" : "ok")}
        />
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            title={titel}
            className={cn("shrink truncate", status === "ok" ? "text-grau-stark" : "text-tinte")}
          >
            {titel}
          </span>
          {hilfe.knopf}
          {notiz && !offen && (
            <span title={notiz} className="min-w-0 truncate text-[0.66rem] text-grau">
              {notiz}
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={() => setOffen((x) => !x)}
          aria-label={`Notiz zu ${titel}`}
          aria-expanded={offen}
          title={notiz ? "Notiz ändern" : "Notiz hinzufügen"}
          className={cn(
            "druckbar flex size-6 items-center justify-center rounded-full",
            notiz ? "text-grau-stark" : "text-linie-stark hover:text-grau",
          )}
        >
          <StickyNote size={13} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={() => setStatus(kritisch ? "offen" : "kritisch")}
          aria-label={`${titel} als kritisch markieren`}
          aria-pressed={kritisch}
          title="Als kritisch markieren"
          className={cn(
            "druckbar flex size-6 items-center justify-center rounded-full",
            kritisch ? "bg-[#FBE2E2] text-[#9A2727]" : "text-linie-stark hover:text-grau",
          )}
        >
          <AlertTriangle size={13} strokeWidth={1.75} />
        </button>
      </div>
      {hilfe.text && <div className="mt-1.5 mb-0.5">{hilfe.text}</div>}
      {offen && (
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          // Gespeichert beim Verlassen — sonst schreibt jeder Buchstabe einen Stand.
          onBlur={() => {
            if (text !== notiz) setNotiz(text.trim() || null);
            setOffen(false);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          placeholder="Notiz"
          aria-label={`Notiz zu ${titel} bearbeiten`}
          className="mt-1 ml-[1.75rem] h-7 w-[calc(100%-1.75rem)] min-w-0 rounded-md bg-flaeche-hoch px-2 text-[0.72rem] text-grau-stark placeholder:text-grau focus:bg-grund focus:outline focus:outline-1 focus:outline-linie-stark"
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hinweis beim Stufenwechsel                                           */
/* ------------------------------------------------------------------ */

/**
 * Stufe setzen mit Prüfhinweis. Wer ins Angebot oder in den Kauf will,
 * obwohl Basis-Unterlagen fehlen oder ein Punkt kritisch ist, bekommt die Liste zu sehen
 * — und kann trotzdem wechseln. Keine Sperre, nur kein Versehen.
 *
 * Jede Stelle, die die Stufe setzt, rendert `dialog` mit.
 */
export function useStufenwechsel(zurPruefung?: (objektId: string) => void): {
  setze: (objekt: Objekt, stufe: Ankaufsstufe) => void;
  dialog: ReactNode;
} {
  const { stufeSetzen } = useObjekte();
  // No Deal geht nur mit Grund — auch per Ziehen oder Stufenknopf.
  const [absage, setAbsage] = useState<{
    objekt: Objekt;
    vorwahl?: "watchlist" | "unqualifiziert";
  } | null>(null);
  const [offen, setOffen] = useState<{
    objekt: Objekt;
    stufe: Ankaufsstufe;
    stand: Pruefstand;
  } | null>(null);

  function setze(objekt: Objekt, stufe: Ankaufsstufe) {
    // N15: Aus „Gekauft“ führt kein Stufenwechsel zurück.
    if (objekt.stufe === "angekauft") return;
    if (stufe === "abgesagt" && objekt.stufe !== "abgesagt") {
      setAbsage({ objekt });
      return;
    }
    // N12: Watchlist und Unqualifiziert sind No-Deal-Gründe — mit Dialog (Wiedervorlage).
    if ((stufe === "watchlist" || stufe === "unqualifiziert") && objekt.stufe !== stufe) {
      setAbsage({ objekt, vorwahl: stufe });
      return;
    }
    const stand = warnungFuer(objekt, stufe);
    if (stand) setOffen({ objekt, stufe, stand });
    else stufeSetzen(objekt.id, stufe);
  }

  const absageDialog = absage && (
    <AbsageDialog
      objekt={absage.objekt}
      vorwahl={absage.vorwahl}
      schliessen={() => setAbsage(null)}
    />
  );

  const pruefDialog = offen && (
    <Dialog
      titel="Prüfung noch nicht fertig"
      unterzeile={`${offen.objekt.bezeichnung?.trim() || offen.objekt.strasse} auf „${STUFEN[offen.stufe].titel}“ setzen?`}
      schliessen={() => setOffen(null)}
    >
      <Pruefhinweis stand={offen.stand} />
      <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-linie pt-5">
        {zurPruefung && (
          <button
            type="button"
            onClick={() => {
              zurPruefung(offen.objekt.id);
              setOffen(null);
            }}
            className="druckbar rounded-full border border-linie-stark px-4 py-2.5 text-[0.7rem] font-medium text-tinte"
          >
            Zur Prüfung
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            stufeSetzen(offen.objekt.id, offen.stufe);
            setOffen(null);
          }}
          className="druckbar rounded-full bg-tinte px-5 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-grund"
        >
          Trotzdem wechseln
        </button>
      </div>
    </Dialog>
  );

  return { setze, dialog: absageDialog || pruefDialog };
}

/** Die offenen und kritischen Punkte als gelbe Box — auch im Deal-Dialog. */
export function Pruefhinweis({ stand }: { stand: Pruefstand }) {
  return (
    <div className="rounded-xl border border-[#EFD9A6] bg-[#FDF8EC] px-4 py-3">
      <div className="flex items-center gap-2 text-[0.74rem] font-semibold text-[#8A5608]">
        <AlertTriangle size={14} strokeWidth={2} />
        Checkliste {stand.erledigt}/{stand.gesamt} — Basis-Unterlagen fehlen oder ein Punkt ist
        kritisch
      </div>
      {stand.kritisch.length > 0 && (
        <p className="mt-2 text-[0.72rem] leading-relaxed text-[#9A2727]">
          <span className="font-semibold">Kritisch:</span> {stand.kritisch.join(", ")}
        </p>
      )}
      {stand.offenePflicht.length > 0 && (
        <p className="mt-1.5 text-[0.72rem] leading-relaxed text-grau-stark">
          <span className="font-semibold">Basis fehlt:</span> {stand.offenePflicht.join(", ")}
        </p>
      )}
    </div>
  );
}
