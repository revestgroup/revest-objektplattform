/**
 * Aufgaben-Karte (Auftrag Karte, K3), Trello-Prinzip: links worum es geht
 * (Titel mit Haken, Eckdaten als Chips, Beschreibung, Checkliste, Dateien),
 * rechts Kommentare bzw. die verknüpfte Mail. Fuß: Frage an Timo · Erledigt.
 * Hängt eine Datei dran, fragt „Erledigt“ einmal, wohin sie soll.
 */
import {
  Building2,
  CalendarClock,
  Check,
  FileText,
  Paperclip,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { FrageAnTimo } from "./FrageAnTimo";
import { GesellschaftName, GesellschaftOptionen } from "./GesellschaftFeld";
import { objektTitel, useKommentieren, useZuordnen } from "./KarteDokument";
import { AlsNachberechnung, Uebergabefeld, useVorschau } from "./KartenTeile";
import { PdfAnsicht } from "./PdfAnsicht";
import { useAuth } from "../lib/auth";
import {
  KARTENARTEN,
  istUeberfaellig,
  type Backofficekarte,
  type Kartenart,
} from "../lib/backoffice";
import { neueKartenId, useBackoffice } from "../lib/backofficeStore";
import { ROLLEN, ROLLEN_REIHENFOLGE, zustaendigKarte, type Zustaendig } from "../lib/cockpit";
import { useCockpit } from "../lib/cockpitStore";
import { dateiAblegen } from "../lib/dateispeicher";
import { useEinstellungen } from "../lib/einstellungenStore";
import { STANDARD_GESELLSCHAFT_ID } from "../lib/gesellschaften";
import {
  ablageordnerVorauswahl,
  absenderDerKarte,
  kommentareVon,
  mailsVon,
  projektordnerVorauswahl,
  vermerkeVon,
} from "../lib/karte";
import { f } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { ablageBaum } from "../lib/scan";
import { cn } from "../lib/utils";

type Ablagewahl = "projekt" | "qonto" | "ablage" | "keine";

const tagIn = (tage: number) => {
  const d = new Date();
  d.setDate(d.getDate() + tage);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function Umschalter<T extends string>({
  wert,
  setzen,
  wahl,
}: {
  wert: T;
  setzen: (w: T) => void;
  wahl: [T, string][];
}) {
  return (
    <div className="inline-flex rounded-full bg-flaeche-hoch p-[3px]">
      {wahl.map(([w, t]) => (
        <button
          key={w}
          type="button"
          onClick={() => setzen(w)}
          aria-pressed={wert === w}
          className={cn(
            "druckbar h-[30px] rounded-full px-3.5 text-[0.72rem] font-semibold",
            wert === w ? "bg-flaeche text-tinte shadow-karte" : "text-grau-stark",
          )}
        >
          {t}
        </button>
      ))}
    </div>
  );
}

function Chip({
  Zeichen,
  text,
  offen,
  umschalten,
  warnung,
  leer,
  children,
}: {
  Zeichen: typeof Tag;
  text: ReactNode;
  offen: boolean;
  umschalten: () => void;
  warnung?: boolean;
  leer?: boolean;
  children: ReactNode;
}) {
  return (
    <span className="relative">
      <button
        type="button"
        onClick={umschalten}
        aria-expanded={offen}
        className={cn(
          "druckbar flex h-8 items-center gap-1.5 rounded-full border px-3 text-[0.74rem]",
          warnung
            ? "border-[#e0b84a] bg-[#fdf8ea] text-tinte"
            : leer
              ? "border-dashed border-linie-stark text-grau"
              : "border-linie bg-flaeche text-grau-stark",
        )}
      >
        <Zeichen size={12} className="shrink-0 opacity-70" />
        {text}
      </button>
      {offen && (
        <span className="absolute top-full left-0 z-20 mt-1.5 flex min-w-[14rem] flex-col gap-1.5 rounded-xl border border-linie bg-flaeche p-2.5 shadow-karte">
          {children}
        </span>
      )}
    </span>
  );
}

export function KarteAufgabe({
  karte: k,
  oeffnen,
}: {
  karte: Backofficekarte;
  oeffnen: (id: string) => void;
}) {
  const { aendern, erledigen, wiederOeffnen, weiterleiten, zurueckholen } = useBackoffice();
  const { objekte } = useObjekte();
  const { ablageRegeln, sperren } = useEinstellungen();
  const { rolle } = useCockpit();
  const { nutzer } = useAuth();
  const zuordnen = useZuordnen();
  const kommentieren = useKommentieren();
  const vorschau = useVorschau(k);

  const [links, setLinks] = useState<"aufgabe" | "dokument">("aufgabe");
  const mails = mailsVon(k);
  const [rechts, setRechts] = useState<"kommentare" | "mail">("kommentare");
  const [chip, setChip] = useState<string | null>(null);
  const [punkt, setPunkt] = useState("");
  const [kommentar, setKommentar] = useState("");
  const [frage, setFrage] = useState(false);
  const [wahl, setWahl] = useState<Ablagewahl>(k.objektId ? "projekt" : "keine");
  const dateiRef = useRef<HTMLInputElement>(null);

  const setze = (teil: Partial<Backofficekarte>) => aendern(k.id, teil);
  const objekt = objekte.find((o) => o.id === k.objektId);
  const fertig = k.spalte === "erledigt" || !!k.archiviertAm;
  const erledigtePunkte = k.checkliste.filter((c) => c.erledigt).length;
  const umschalten = (name: string) => setChip((c) => (c === name ? null : name));
  const feld =
    "h-8 w-full rounded-lg border border-linie bg-flaeche px-2.5 text-[0.76rem] text-tinte focus:border-linie-stark focus:outline-none";

  /** „Erledigt“: mit Datei erst fragen, wohin sie soll; dann erledigt. */
  async function erledigtKlick() {
    if (fertig) {
      wiederOeffnen(k.id);
      return;
    }
    if (k.datei && !frage) {
      setFrage(true);
      return;
    }
    if (k.datei && wahl !== "keine") {
      const absender = absenderDerKarte(k);
      if (wahl === "qonto") {
        weiterleiten(k.id, "qonto", "aus Aufgabe");
      } else if (wahl === "projekt" && objekt) {
        const ordner = projektordnerVorauswahl(absender, k.datei.name, ablageRegeln).ordner;
        if (
          !(await zuordnen(
            k,
            "projekt",
            { gesellschaft: k.gesellschaft, objektId: objekt.id, ordner },
            { absender },
          ))
        )
          return;
      } else if (wahl === "ablage") {
        const g = k.gesellschaft ?? STANDARD_GESELLSCHAFT_ID;
        const baum = ablageBaum(g, sperren, rolle === "gf");
        const vor = ablageordnerVorauswahl(k, g, ablageRegeln, baum);
        if (
          !(await zuordnen(
            k,
            "ablage",
            { gesellschaft: g, objektId: k.objektId, ordner: vor.ordner },
            { absender, driveOrdnerId: vor.regel?.ordnerId ?? null },
          ))
        )
          return;
      }
    }
    erledigen(k.id, nutzer?.name);
    setFrage(false);
  }

  function dateiDazu(d: File) {
    setze({
      datei: {
        name: d.name,
        typ: d.type,
        groesseKb: Math.max(1, Math.round(d.size / 1024)),
        vorschau: URL.createObjectURL(d),
      },
    });
    void dateiAblegen(`karte:${k.id}`, d);
  }

  const faellig = k.faelligAm
    ? `fällig ${new Date(k.faelligAm).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}`
    : "Frist";

  return (
    <div className="grid min-h-[70vh] lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_28rem] lg:grid-rows-[minmax(0,1fr)]">
      {/* ----- Links: worum es geht ----- */}
      <div
        className={cn(
          "flex min-h-0 flex-col",
          links === "dokument" ? "bg-flaeche-hoch" : "bg-grund",
        )}
      >
        {k.datei && (
          <div className="flex items-center justify-between px-5 pt-4 md:px-8">
            <Umschalter
              wert={links}
              setzen={setLinks}
              wahl={[
                ["aufgabe", "Aufgabe"],
                ["dokument", "Dokument · 1"],
              ]}
            />
          </div>
        )}

        {links === "dokument" && k.datei ? (
          <PdfAnsicht url={vorschau} name={k.datei.name} typ={k.datei.typ} className="flex-1" />
        ) : (
          <div className="flex flex-1 flex-col gap-5 overflow-auto px-5 py-5 md:px-8">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => void erledigtKlick()}
                aria-label={fertig ? "Wieder öffnen" : "Erledigt"}
                className={cn(
                  "druckbar mt-1 flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px]",
                  fertig ? "border-[#2f8a57] bg-[#2f8a57] text-white" : "border-[#b9c0ca]",
                )}
              >
                {fertig && <Check size={13} strokeWidth={3} />}
              </button>
              <textarea
                value={k.titel}
                onChange={(e) => setze({ titel: e.target.value.replace(/\n/g, " ") })}
                aria-label="Titel"
                rows={1}
                className={cn(
                  "field-sizing-content w-full resize-none bg-transparent text-[1.35rem] leading-tight font-bold break-words text-tinte focus:outline-none",
                  fertig && "text-grau line-through",
                )}
              />
            </div>

            {/* Eckdaten als Chips — ein Klick öffnet die Auswahl. */}
            <div className="flex flex-wrap gap-1.5">
              <Chip
                Zeichen={Building2}
                text={objekt ? objektTitel(objekt) : "Objekt"}
                leer={!objekt}
                offen={chip === "objekt"}
                umschalten={() => umschalten("objekt")}
              >
                <select
                  autoFocus
                  value={k.objektId ?? ""}
                  onChange={(e) => {
                    setze({ objektId: e.target.value || null });
                    setChip(null);
                  }}
                  className={feld}
                >
                  <option value="">— keines —</option>
                  {objekte.map((o) => (
                    <option key={o.id} value={o.id}>
                      {objektTitel(o)}
                    </option>
                  ))}
                </select>
              </Chip>
              <Chip
                Zeichen={CalendarClock}
                text={faellig}
                leer={!k.faelligAm}
                warnung={
                  !!k.faelligAm && (istUeberfaellig(k) || k.faelligAm.slice(0, 10) <= tagIn(2))
                }
                offen={chip === "frist"}
                umschalten={() => umschalten("frist")}
              >
                <span className="flex flex-wrap gap-1">
                  {(
                    [
                      ["morgen", 1],
                      ["+3 Tage", 3],
                      ["+1 Woche", 7],
                    ] as const
                  ).map(([t, n]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setze({ faelligAm: tagIn(n) });
                        setChip(null);
                      }}
                      className="druckbar rounded-full border border-linie px-2.5 py-1 text-[0.7rem] font-semibold text-tinte"
                    >
                      {t}
                    </button>
                  ))}
                </span>
                <input
                  type="date"
                  value={k.faelligAm?.slice(0, 10) ?? ""}
                  onChange={(e) => setze({ faelligAm: e.target.value || null })}
                  aria-label="Fällig am"
                  className={cn(feld, "zahl")}
                />
                {k.faelligAm && (
                  <button
                    type="button"
                    onClick={() => {
                      setze({ faelligAm: null });
                      setChip(null);
                    }}
                    className="w-fit text-[0.68rem] text-grau hover:text-tinte"
                  >
                    Frist entfernen
                  </button>
                )}
              </Chip>
              <Chip
                Zeichen={UserRound}
                text={ROLLEN[zustaendigKarte(k)].titel}
                offen={chip === "zustaendig"}
                umschalten={() => umschalten("zustaendig")}
              >
                {ROLLEN_REIHENFOLGE.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setze({ zustaendig: r as Zustaendig });
                      setChip(null);
                    }}
                    className={cn(
                      "druckbar rounded-lg px-2.5 py-1.5 text-left text-[0.74rem]",
                      zustaendigKarte(k) === r
                        ? "bg-tinte text-grund"
                        : "text-grau-stark hover:bg-flaeche-hoch",
                    )}
                  >
                    {ROLLEN[r].titel}
                  </button>
                ))}
              </Chip>
              <Chip
                Zeichen={Building2}
                text={k.gesellschaft ? <GesellschaftName id={k.gesellschaft} /> : "Gesellschaft"}
                leer={!k.gesellschaft}
                offen={chip === "gesellschaft"}
                umschalten={() => umschalten("gesellschaft")}
              >
                <select
                  autoFocus
                  value={k.gesellschaft ?? ""}
                  onChange={(e) => {
                    setze({ gesellschaft: e.target.value || null });
                    setChip(null);
                  }}
                  className={feld}
                >
                  <option value="">— offen —</option>
                  <GesellschaftOptionen />
                </select>
              </Chip>
              <Chip
                Zeichen={Tag}
                text={k.art === "todo" ? "Etikett" : KARTENARTEN[k.art]}
                leer={k.art === "todo"}
                offen={chip === "etikett"}
                umschalten={() => umschalten("etikett")}
              >
                {(Object.entries(KARTENARTEN) as [Kartenart, string][]).map(([w, t]) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setze({ art: w });
                      setChip(null);
                    }}
                    className={cn(
                      "druckbar rounded-lg px-2.5 py-1.5 text-left text-[0.74rem]",
                      k.art === w ? "bg-tinte text-grund" : "text-grau-stark hover:bg-flaeche-hoch",
                    )}
                  >
                    {w === "todo" ? "ohne Etikett" : t}
                  </button>
                ))}
              </Chip>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
                Beschreibung
              </span>
              <textarea
                key={k.id}
                rows={3}
                defaultValue={k.notizen ?? ""}
                placeholder="Worum geht es?"
                onBlur={(e) =>
                  e.target.value !== (k.notizen ?? "") &&
                  setze({ notizen: e.target.value.trim() || null })
                }
                className="field-sizing-content min-h-[4.5rem] w-full resize-y rounded-[10px] border border-linie bg-flaeche px-3 py-2.5 text-[0.8rem] leading-relaxed text-tinte focus:border-linie-stark focus:outline-none"
              />
            </label>

            <div className="flex flex-col">
              <div className="mb-1 flex justify-between">
                <span className="text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
                  Checkliste
                </span>
                {k.checkliste.length > 0 && (
                  <span className="zahl text-[0.68rem] text-grau">
                    {erledigtePunkte} von {k.checkliste.length}
                  </span>
                )}
              </div>
              {k.checkliste.map((c) => (
                <div
                  key={c.id}
                  className="group flex items-center gap-2.5 border-t border-linie py-2"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setze({
                        checkliste: k.checkliste.map((x) =>
                          x.id === c.id ? { ...x, erledigt: !x.erledigt } : x,
                        ),
                      })
                    }
                    aria-label={c.text}
                    aria-pressed={c.erledigt}
                    className={cn(
                      "druckbar flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px]",
                      c.erledigt ? "border-[#2f8a57] bg-[#2f8a57] text-white" : "border-[#b9c0ca]",
                    )}
                  >
                    {c.erledigt && <Check size={11} strokeWidth={3} />}
                  </button>
                  <span
                    className={cn("flex-1 text-[0.8rem]", c.erledigt && "text-grau line-through")}
                  >
                    {c.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => setze({ checkliste: k.checkliste.filter((x) => x.id !== c.id) })}
                    aria-label={`${c.text} entfernen`}
                    className="druckbar text-grau opacity-0 group-hover:opacity-100 hover:text-tinte"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!punkt.trim()) return;
                  setze({
                    checkliste: [
                      ...k.checkliste,
                      { id: neueKartenId("c"), text: punkt.trim(), erledigt: false },
                    ],
                  });
                  setPunkt("");
                }}
                className="border-t border-linie pt-2"
              >
                <input
                  value={punkt}
                  onChange={(e) => setPunkt(e.target.value)}
                  placeholder="+ Punkt hinzufügen"
                  aria-label="Neuer Checklistenpunkt"
                  className="w-full bg-transparent text-[0.76rem] text-tinte placeholder:text-grau focus:outline-none"
                />
              </form>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
                Dateien
              </span>
              <div className="flex flex-wrap gap-2">
                {k.datei ? (
                  <button
                    type="button"
                    onClick={() => setLinks("dokument")}
                    className="druckbar flex h-9 items-center gap-2 rounded-[10px] border border-linie bg-flaeche pr-3 pl-1.5 text-[0.74rem]"
                  >
                    <span className="rounded bg-[#c23b3b] px-1 py-0.5 text-[0.56rem] font-bold text-white">
                      {/pdf/i.test(k.datei.typ) ? "PDF" : <FileText size={10} />}
                    </span>
                    {k.datei.name} <span className="text-grau">· ansehen</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => dateiRef.current?.click()}
                    className="druckbar flex h-9 items-center gap-1.5 rounded-[10px] border border-dashed border-linie-stark px-3 text-[0.74rem] text-grau"
                  >
                    <Paperclip size={12} />+ Datei
                  </button>
                )}
                <input
                  ref={dateiRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const d = e.target.files?.[0];
                    if (d) dateiDazu(d);
                    e.target.value = "";
                  }}
                />
              </div>
            </div>

            {k.bezug && (
              <button
                type="button"
                onClick={() => oeffnen(k.bezug!.id)}
                className="w-fit text-[0.72rem] text-grau-stark underline"
              >
                Entstanden aus: {k.bezug.titel}
              </button>
            )}
            {k.uebergabe && <Uebergabefeld karte={k} />}
            <AlsNachberechnung karte={k} />
            {k.archiviertAm && (
              <button
                type="button"
                onClick={() => zurueckholen(k.id)}
                className="druckbar w-fit rounded-full border border-linie-stark px-3.5 py-1.5 text-[0.7rem] font-semibold text-tinte"
              >
                Zurückholen in den Posteingang
              </button>
            )}
          </div>
        )}
      </div>

      {/* ----- Rechts: Kommentare | Mail ----- */}
      <div className="flex min-h-0 flex-col border-l border-linie bg-flaeche-hoch/40">
        <div className="px-5 pt-4 pb-3">
          <Umschalter
            wert={rechts}
            setzen={setRechts}
            wahl={[
              ["kommentare", "Kommentare"],
              ...(mails.length
                ? ([["mail", `Mail · ${mails.length}`]] as [typeof rechts, string][])
                : []),
            ]}
          />
        </div>

        {rechts === "mail" && mails.length ? (
          <div className="flex flex-1 flex-col gap-3 overflow-auto px-5 pb-4">
            {mails.map((m, i) => (
              <div
                key={i}
                className="flex flex-col gap-1.5 rounded-xl border border-linie bg-flaeche px-3.5 py-3 text-[0.74rem]"
              >
                <span>
                  <b>{m.mail!.von ?? "unbekannt"}</b>{" "}
                  <span className="zahl text-grau">
                    · {f.datum(m.mail!.datum ?? m.zeitpunkt)} · an board@
                  </span>
                </span>
                {m.mail!.betreff && <b className="text-[0.8rem]">{m.mail!.betreff}</b>}
                {m.mail!.text && (
                  <p className="line-clamp-[12] leading-relaxed whitespace-pre-line text-grau-stark">
                    {m.mail!.text}
                  </p>
                )}
                {m.mail!.anhaenge.length > 0 && (
                  <span className="flex items-center gap-1 text-grau-stark">
                    <Paperclip size={11} />
                    {m.mail!.anhaenge.join(", ")}
                  </span>
                )}
              </div>
            ))}
            <p className="text-[0.68rem] text-grau">
              Antworten kommt mit Gmail. Gesendet wird dann nur per Klick, von info@.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col gap-4 overflow-auto px-5 pb-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                kommentieren(k, kommentar);
                setKommentar("");
              }}
            >
              <textarea
                value={kommentar}
                onChange={(e) => setKommentar(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    kommentieren(k, kommentar);
                    setKommentar("");
                  }
                }}
                rows={2}
                placeholder="Kommentar schreiben … @Timo"
                aria-label="Kommentar schreiben"
                className="w-full resize-y rounded-[10px] border border-linie bg-flaeche px-3 py-2.5 text-[0.78rem] text-tinte focus:border-linie-stark focus:outline-none"
              />
            </form>
            {kommentareVon(k).map((c, i) => (
              <div key={i} className="flex gap-2.5">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-[0.62rem] font-bold text-white",
                    c.wer && /timo/i.test(c.wer) ? "bg-tinte" : "bg-[#8a9099]",
                  )}
                >
                  {(c.wer ?? "?")
                    .split(/\s+/)
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-[0.7rem]">
                    <b>{c.wer ?? "unbekannt"}</b>{" "}
                    <span className="zahl text-grau">
                      ·{" "}
                      {new Date(c.zeitpunkt).toLocaleString("de-DE", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </span>
                  <div className="rounded-[10px] border border-linie bg-flaeche px-3 py-2 text-[0.8rem] leading-relaxed break-words">
                    {c.text}
                  </div>
                </div>
              </div>
            ))}
            <div className="flex flex-col gap-1.5 border-t border-linie pt-3 text-[0.68rem] text-grau">
              {[...vermerkeVon(k)].reverse().map((v, i) => (
                <span key={i}>
                  <span className="zahl">{f.datum(v.zeitpunkt)}</span> · {v.text}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5 border-t border-linie bg-flaeche px-5 py-3.5">
          {frage && k.datei && !fertig && (
            <div className="flex flex-col gap-2">
              <span className="text-[0.74rem] font-semibold">
                Erledigt. {k.datei.name} ablegen?
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ...(objekt ? [["projekt", `Projekt ${objekt.kuerzel ?? objekt.strasse}`]] : []),
                    ["qonto", "Qonto"],
                    ["ablage", "Ablage"],
                    ["keine", "nicht ablegen"],
                  ] as [Ablagewahl, string][]
                ).map(([w, t]) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWahl(w)}
                    aria-pressed={wahl === w}
                    className={cn(
                      "druckbar h-8 rounded-full border px-3 text-[0.72rem] font-semibold",
                      wahl === w
                        ? "border-tinte bg-tinte text-grund"
                        : "border-linie-stark bg-flaeche text-tinte",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <FrageAnTimo
                bezug={{ art: "karte", id: k.id, titel: k.titel }}
                objektId={k.objektId}
              />
            </div>
            <button
              type="button"
              onClick={() => void erledigtKlick()}
              className="druckbar h-11 shrink-0 rounded-full bg-tinte px-5 text-[0.8rem] font-semibold text-grund"
            >
              {fertig
                ? "Wieder öffnen"
                : frage
                  ? `Fertig · ${wahl === "keine" ? "ohne Ablage" : `→ ${wahl === "projekt" ? `Projekt ${objekt?.kuerzel ?? ""}`.trim() : wahl === "qonto" ? "Qonto" : "Ablage"}`} ↵`
                  : "Erledigt ↵"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
