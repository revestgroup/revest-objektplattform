/**
 * Backoffice — der Posteingang für alles, was reinkommt. Simpel wie Trello.
 *
 * Links die Arbeitsspalten (Posteingang · Besprechung · In Arbeit · Erledigt),
 * rechts farblich abgesetzt die Weiterleitungen (→ Qonto · → Projekt · →
 * Ablage). Eine Karte, die dort abgelegt wird, fragt kurz nach dem Ziel und
 * landet dann vermerkt in „Erledigt“.
 *
 * Dateien auf den Posteingang ziehen = je Datei eine Karte. „+ Karte“ für
 * reine To-dos. „Mail“ (Mail to Board) macht aus Mailtext oder .eml eine
 * Karte; eine aufs Board gezogene .eml öffnet denselben Dialog. Eine Karte öffnet im großen Fenster wie ein Objekt.
 */
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Archive,
  CalendarClock,
  CheckSquare,
  FileText,
  FolderOpen,
  ListPlus,
  Mail as MailZeichen,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Fenster, Seitenkopf } from "../components/AppLayout";
import { Dialog } from "../components/Dialog";
import { Backofficearchiv } from "../components/Backofficearchiv";
import { BackofficeTag, Mailpostfach } from "../components/CockpitBackoffice";
import { BriefkastenAnsicht } from "../components/BriefkastenAnsicht";
import { useBriefkasten } from "../lib/briefkastenStore";
import { dateiLesen, dateiOeffnen } from "../lib/dateispeicher";
import { DATENQUELLE } from "../lib/db/client";
import { MailToBoardDialog, emlDateiLesen, istEml } from "../components/MailToBoard";
import type { Mail } from "../lib/mailToBoard";
import { useSeitlichScroll } from "../components/SeitlichScroll";
import { useAufgaben } from "../lib/aufgabenStore";
import { useAuth } from "../lib/auth";
import {
  KARTENARTEN,
  KARTENQUELLEN,
  SPALTEN,
  UEBERGABESTATUS,
  WEITERLEITUNGEN,
  haengtFest,
  istUeberfaellig,
  ortVon,
  titelAusName,
  uebergabestatus,
  type Backofficekarte,
  type Kartenart,
  type Spalte,
  type Weiterleitung,
} from "../lib/backoffice";
import { neueKartenId, useBackoffice } from "../lib/backofficeStore";
import { DOKUMENT_ORDNER, UNSORTIERT, f, ordnerVorschlag, type Objekt } from "../lib/objekte";
import type { Nachberechnungsart } from "../lib/nachberechnung";
import { useObjekte } from "../lib/objekteStore";
import { FrageAnTimo } from "../components/FrageAnTimo";
import { ProjektKurzanlage } from "../components/ProjektKurzanlage";
import { ArchivierenDialog, useRueckgaengig } from "../components/Archiv";
import { kartenvorschlag, type Kartenvorschlag } from "../lib/kartenVorschlag";
import { pdfLesen } from "../lib/pdfText";
import { ROLLEN, ROLLEN_REIHENFOLGE, zustaendigKarte, type Zustaendig } from "../lib/cockpit";
import { cn } from "../lib/utils";
import { GesellschaftName, GesellschaftOptionen } from "../components/GesellschaftFeld";
import { useEinstellungen } from "../lib/einstellungenStore";
import { STANDARD_GESELLSCHAFT_ID } from "../lib/gesellschaften";
import { useCockpit } from "../lib/cockpitStore";
import {
  ablageBaum,
  ablageRegelMerken,
  absenderVon,
  dateinameVorschlag,
  endungVon,
  ordnerVorauswahl,
} from "../lib/scan";

export const Route = createFileRoute("/backoffice")({
  validateSearch: (such: Record<string, unknown>): { karte?: string } =>
    typeof such.karte === "string" ? { karte: such.karte } : {},
  component: BackofficeSeite,
});

const objektTitel = (o: Objekt) =>
  `${o.kuerzel ? `${o.kuerzel} · ` : ""}${o.bezeichnung?.trim() || o.strasse}`;

/* ------------------------------------------------------------------ */
/* Seite                                                                */
/* ------------------------------------------------------------------ */

function BackofficeSeite() {
  const { karte: offenId } = Route.useSearch();
  const navigate = useNavigate();
  const { karten, bereit, dateienAufnehmen, todoAnlegen, verschieben, archivieren } =
    useBackoffice();
  const { objekte } = useObjekte();
  const { nutzer } = useAuth();

  const [filter, setFilter] = useState<{
    art: string;
    gesellschaft: string;
    objekt: string;
    meine: boolean;
  }>({
    art: "",
    gesellschaft: "",
    objekt: "",
    meine: false,
  });
  const [zieht, setZieht] = useState<string | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const [weiter, setWeiter] = useState<{ id: string; ziel: Weiterleitung } | null>(null);
  const [neuerTitel, setNeuerTitel] = useState<string | null>(null);
  const [kurzanlage, setKurzanlage] = useState(false);
  const dateiRef = useRef<HTMLInputElement>(null);
  // Scan-Eingang (V6): in welchen „000 Posteingang“ gescannt wurde — daraus die Gesellschaft.
  const [scanVon, setScanVon] = useState("");
  const { gesellschaften } = useEinstellungen();
  // Mail to Board: offen mit optional schon gelesener .eml.
  const [mailDialog, setMailDialog] = useState<{ vorab: Mail | null } | null>(null);
  // Board oder Archiv. Ins Archiv kommt erst, was bestätigt ist.
  const [ansicht, setAnsicht] = useState<"board" | "tag" | "briefkasten" | "mails" | "archiv">(
    "board",
  );
  const { eintraege: briefkasten } = useBriefkasten();
  const { mails } = useCockpit();

  const sichtbar = useMemo(
    () =>
      karten.filter(
        (k) =>
          (!filter.art || k.art === filter.art) &&
          (!filter.gesellschaft || k.gesellschaft === filter.gesellschaft) &&
          (!filter.objekt || k.objektId === filter.objekt) &&
          (!filter.meine || k.zugewiesen === nutzer?.name) &&
          !k.archiviertAm,
      ),
    [karten, filter, nutzer?.name],
  );
  const seitlich = useSeitlichScroll([sichtbar.length]);

  const offen = offenId ? karten.find((k) => k.id === offenId) : undefined;

  function oeffnen(id: string | undefined) {
    void navigate({ to: "/backoffice", search: id ? { karte: id } : {} });
  }

  function ablegen(e: React.DragEvent, ziel: Spalte | Weiterleitung) {
    e.preventDefault();
    setUeber(null);
    // Dateien vom Rechner: nur auf den Posteingang, je Datei eine Karte.
    if (e.dataTransfer.files.length > 0 && !zieht) {
      if (ziel !== "posteingang") return;
      const dateien = Array.from(e.dataTransfer.files);
      // Eine .eml ist eine Mail, keine Datei: sie geht durch Mail to Board.
      const mails = dateien.filter(istEml);
      const rest = dateien.filter((d) => !istEml(d));
      if (rest.length) dateienAufnehmen(rest, scanVon ? { gesellschaft: scanVon } : null);
      if (mails[0]) void emlDateiLesen(mails[0]).then((m) => setMailDialog({ vorab: m }));
      return;
    }
    if (!zieht) return;
    if (ziel === "qonto" || ziel === "projekt" || ziel === "ablage") setWeiter({ id: zieht, ziel });
    else verschieben(zieht, ziel);
    setZieht(null);
  }

  const ziel = (id: string) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setUeber(id);
    },
    onDragLeave: () => setUeber((alt) => (alt === id ? null : alt)),
  });

  if (!bereit) return <div className="h-96" />;

  const auswahl =
    "h-8 rounded-full border border-linie bg-flaeche px-3 text-[0.72rem] text-grau-stark focus:border-linie-stark focus:outline-none";

  return (
    <>
      <Seitenkopf
        titel="Backoffice"
        aktion={
          <div className="flex flex-wrap gap-2">
            <span className="flex items-center rounded-full border border-linie-stark">
              <select
                value={scanVon}
                onChange={(e) => setScanVon(e.target.value)}
                aria-label="Posteingang"
                title="Gescannt in den Posteingang einer Gesellschaft — die Gesellschaft steht dann fest"
                className="h-full max-w-[13rem] truncate rounded-l-full bg-transparent pr-1 pl-3.5 text-[0.68rem] text-grau-stark focus:outline-none"
              >
                <option value="">Upload</option>
                {gesellschaften
                  .filter((g) => g.aktiv)
                  .sort((a, b) => a.reihenfolge - b.reihenfolge)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      Scan · {g.kuerzel} 000 Posteingang
                    </option>
                  ))}
              </select>
              <button
                type="button"
                onClick={() => dateiRef.current?.click()}
                className="druckbar flex items-center gap-2 rounded-full bg-flaeche px-4 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-tinte"
              >
                <Upload size={14} strokeWidth={2} />
                {scanVon ? "Scan" : "Dateien"}
              </button>
            </span>
            <button
              type="button"
              onClick={() => setKurzanlage(true)}
              title="Neues Projekt: Kürzel, Adresse, Gesellschaft"
              className="druckbar flex items-center gap-2 rounded-full border border-linie-stark px-4 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-tinte"
            >
              <Plus size={14} strokeWidth={2} />
              Projekt
            </button>
            <button
              type="button"
              onClick={() => setMailDialog({ vorab: null })}
              className="druckbar flex items-center gap-2 rounded-full border border-linie-stark px-4 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-tinte"
            >
              <MailZeichen size={14} strokeWidth={2} />
              Mail
            </button>
            <button
              type="button"
              onClick={() => setNeuerTitel("")}
              className="druckbar flex items-center gap-2 rounded-full bg-tinte px-5 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-grund"
            >
              <Plus size={14} strokeWidth={2.25} />
              Karte
            </button>
            <input
              ref={dateiRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length)
                  dateienAufnehmen(
                    Array.from(e.target.files),
                    scanVon ? { gesellschaft: scanVon } : null,
                  );
                e.target.value = "";
              }}
            />
          </div>
        }
      />

      {/* ----- Filter ----- */}
      <div className="flex flex-wrap items-center gap-2 border-b border-linie px-4 py-3 sm:px-6 md:px-10">
        <div className="flex gap-1 rounded-full border border-linie bg-flaeche-hoch p-1">
          {(
            [
              ["board", "Board"],
              // Routine, Zeit und eigene Aufgaben — live ist das Cockpit nicht freigegeben.
              ["tag", "Mein Tag"],
              [
                "briefkasten",
                `Briefkasten · ${briefkasten.filter((b) => b.verbleib === "offen").length}`,
              ],
              ["mails", `Mails · ${mails.filter((m) => m.status === "offen").length}`],
              ["archiv", `Archiv · ${karten.filter((k) => k.archiviertAm).length}`],
            ] as const
          ).map(([w, t]) => (
            <button
              key={w}
              type="button"
              onClick={() => setAnsicht(w)}
              aria-pressed={ansicht === w}
              className={cn(
                "druckbar rounded-full px-3 py-1 text-[0.7rem] font-medium",
                ansicht === w ? "bg-tinte text-grund" : "text-grau-stark",
              )}
            >
              {t}
            </button>
          ))}
        </div>
        {ansicht === "board" && (
          <>
            <select
              aria-label="Art"
              value={filter.art}
              onChange={(e) => setFilter({ ...filter, art: e.target.value })}
              className={auswahl}
            >
              <option value="">Alle Arten</option>
              {Object.entries(KARTENARTEN).map(([w, t]) => (
                <option key={w} value={w}>
                  {t}
                </option>
              ))}
            </select>
            <select
              aria-label="Gesellschaft"
              value={filter.gesellschaft}
              onChange={(e) => setFilter({ ...filter, gesellschaft: e.target.value })}
              className={auswahl}
            >
              <option value="">Alle Gesellschaften</option>
              <GesellschaftOptionen />
            </select>
            <select
              aria-label="Objekt"
              value={filter.objekt}
              onChange={(e) => setFilter({ ...filter, objekt: e.target.value })}
              className={auswahl}
            >
              <option value="">Alle Objekte</option>
              {objekte.map((o) => (
                <option key={o.id} value={o.id}>
                  {objektTitel(o)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setFilter({ ...filter, meine: !filter.meine })}
              aria-pressed={filter.meine}
              className={cn(
                "druckbar h-8 rounded-full border px-3 text-[0.72rem] font-medium",
                filter.meine
                  ? "border-tinte bg-tinte text-grund"
                  : "border-linie bg-flaeche text-grau-stark",
              )}
            >
              Mir zugewiesen
            </button>
          </>
        )}
      </div>

      {ansicht === "briefkasten" ? (
        <div className="px-4 py-5 sm:px-6 md:px-10">
          <BriefkastenAnsicht />
        </div>
      ) : ansicht === "mails" ? (
        <div className="px-4 py-5 sm:px-6 md:px-10">
          <Mailpostfach />
        </div>
      ) : ansicht === "tag" ? (
        <div className="px-4 py-5 sm:px-6 md:px-10">
          <BackofficeTag />
        </div>
      ) : ansicht === "archiv" ? (
        <Backofficearchiv oeffnen={oeffnen} />
      ) : (
        /* ----- Board ----- */
        <div className="relative">
          {seitlich.pfeile}
          <div
            {...seitlich.leisteProps}
            onDragOver={(e) => zieht && seitlich.randScroll(e)}
            className="scroll-pipeline flex items-start gap-3 overflow-x-auto px-4 pt-5 pb-3 md:cursor-grab md:px-6"
          >
            {SPALTEN.map((s) => {
              const spalte = sichtbar.filter((k) => ortVon(k) === s.id);
              const hier = ueber === s.id;
              return (
                <section
                  key={s.id}
                  {...ziel(s.id)}
                  onDrop={(e) => ablegen(e, s.id)}
                  className={cn(
                    "flex w-[80vw] max-w-[19rem] shrink-0 flex-col overflow-hidden rounded-2xl bg-flaeche-hoch transition-colors duration-150 sm:w-[15rem] xl:w-[13.5rem]",
                    hier && "bg-flaeche-aktiv",
                  )}
                >
                  <header className="flex items-center gap-2 px-3 pt-3 pb-2">
                    <h3 className="min-w-0 flex-1 truncate text-[0.68rem] font-semibold tracking-[0.1em] uppercase text-tinte">
                      {s.titel}
                    </h3>
                    <span className="zahl rounded-full bg-flaeche px-2 py-0.5 text-[0.62rem] font-semibold text-grau-stark">
                      {spalte.length}
                    </span>
                  </header>
                  {s.id === "erledigt" && spalte.length > 0 && (
                    <button
                      type="button"
                      onClick={() => spalte.forEach((k) => archivieren(k.id, nutzer?.name))}
                      title="Erledigt bestätigen — die Karten wandern ins Archiv, gelöscht wird nichts"
                      className="druckbar mx-2 mb-2 rounded-lg border border-linie bg-flaeche px-3 py-1.5 text-[0.64rem] font-semibold text-grau-stark hover:text-tinte"
                    >
                      Alle ins Archiv
                    </button>
                  )}

                  {s.id === "posteingang" && neuerTitel !== null && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!neuerTitel.trim()) return;
                        todoAnlegen(neuerTitel.trim());
                        setNeuerTitel(null);
                      }}
                      className="px-2 pb-2"
                    >
                      <input
                        autoFocus
                        value={neuerTitel}
                        onChange={(e) => setNeuerTitel(e.target.value)}
                        onBlur={() => !neuerTitel.trim() && setNeuerTitel(null)}
                        placeholder="Was ist zu tun?"
                        aria-label="Titel der neuen Karte"
                        className="w-full rounded-xl border border-tinte bg-flaeche px-3 py-2 text-[0.78rem] text-tinte focus:outline-none"
                      />
                    </form>
                  )}

                  <ul className="flex flex-col gap-2 px-2 pb-2">
                    {spalte.map((k) => (
                      <Kartenkachel
                        key={k.id}
                        karte={k}
                        objekt={objekte.find((o) => o.id === k.objektId)}
                        haengt={zieht === k.id}
                        beiKlick={() => oeffnen(k.id)}
                        beiAnfassen={() => setZieht(k.id)}
                        beiLoslassen={() => {
                          setZieht(null);
                          setUeber(null);
                        }}
                      />
                    ))}
                  </ul>
                  {s.id === "posteingang" && (
                    <p
                      className={cn(
                        "mx-2 mb-2 rounded-lg border border-dashed px-3 py-3 text-center text-[0.66rem]",
                        hier ? "border-tinte text-tinte" : "border-linie-stark text-grau",
                      )}
                    >
                      Dateien hierher ziehen — je Datei eine Karte
                    </p>
                  )}
                </section>
              );
            })}

            {/* Weiterleitungen: keine Ablage, sondern Arbeitsliste. Was hier
              liegt, wartet auf Bestätigung — erst dann geht es ins Archiv. */}
            <div className="flex w-52 shrink-0 flex-col gap-2 self-stretch">
              {WEITERLEITUNGEN.map((w) => {
                const offen = sichtbar.filter((k) => ortVon(k) === w.id);
                const haengen = offen.filter((k) => haengtFest(k)).length;
                return (
                  <section
                    key={w.id}
                    {...ziel(w.id)}
                    onDrop={(e) => ablegen(e, w.id)}
                    className="flex min-h-[6.5rem] flex-1 flex-col gap-1.5 rounded-2xl border-2 border-dashed px-2 py-2 transition-colors duration-150"
                    style={{
                      borderColor: ueber === w.id ? w.tief : w.farbe,
                      background: ueber === w.id ? w.farbe : w.weich,
                      color: ueber === w.id ? "#fff" : w.tief,
                    }}
                  >
                    <div className="flex items-baseline gap-1.5 px-1">
                      <span className="text-[0.8rem] font-semibold">{w.titel}</span>
                      <span className="zahl text-[0.62rem] opacity-80">{offen.length} offen</span>
                      {haengen > 0 && (
                        <span className="zahl ml-auto rounded-full bg-[#FBE2E2] px-1.5 text-[0.58rem] font-semibold text-[#9A2727]">
                          {haengen} hängt
                        </span>
                      )}
                    </div>
                    <ul className="flex flex-col gap-1">
                      {offen.map((k) => {
                        const st = UEBERGABESTATUS[uebergabestatus(k.uebergabe!)];
                        return (
                          <li key={k.id}>
                            <button
                              type="button"
                              onClick={() => oeffnen(k.id)}
                              className={cn(
                                "druckbar flex w-full items-center gap-1.5 rounded-lg bg-flaeche px-2 py-1.5 text-left text-tinte",
                                haengtFest(k) && "ring-1 ring-[#CF4848]",
                              )}
                            >
                              <span className="min-w-0 flex-1 truncate text-[0.68rem]">
                                {k.titel}
                              </span>
                              <span
                                className="shrink-0 rounded-full px-1.5 py-px text-[0.56rem] font-semibold"
                                style={{ background: st.weich, color: st.tief }}
                              >
                                {st.titel}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {offen.length === 0 && (
                      <span className="mt-auto px-1 text-[0.6rem] opacity-80">
                        Karte hierher ziehen
                      </span>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Fenster
        offen={!!offen}
        schliessen={() => oeffnen(undefined)}
        titel={offen?.titel ?? "Karte"}
      >
        {offen && (
          <Kartenfenster
            key={offen.id}
            karte={offen}
            weiterleiten={(ziel) => setWeiter({ id: offen.id, ziel })}
            schliessen={() => oeffnen(undefined)}
          />
        )}
      </Fenster>

      {kurzanlage && <ProjektKurzanlage schliessen={() => setKurzanlage(false)} />}
      {mailDialog && (
        <MailToBoardDialog
          vorab={mailDialog.vorab}
          schliessen={() => setMailDialog(null)}
          angelegt={(id) => {
            setMailDialog(null);
            oeffnen(id);
          }}
        />
      )}

      {weiter && (
        <Weiterleitendialog id={weiter.id} ziel={weiter.ziel} schliessen={() => setWeiter(null)} />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Karte im Board                                                       */
/* ------------------------------------------------------------------ */

function Kartenkachel({
  karte: k,
  objekt,
  haengt,
  beiKlick,
  beiAnfassen,
  beiLoslassen,
}: {
  karte: Backofficekarte;
  objekt: Objekt | undefined;
  haengt: boolean;
  beiKlick: () => void;
  beiAnfassen: () => void;
  beiLoslassen: () => void;
}) {
  const bild = k.datei?.vorschau && k.datei.typ.startsWith("image/");
  const erledigt = k.checkliste.filter((c) => c.erledigt).length;
  return (
    <li
      draggable
      onDragStart={beiAnfassen}
      onDragEnd={beiLoslassen}
      className={cn(
        "eintritt overflow-hidden rounded-xl border border-linie bg-flaeche shadow-karte",
        haengt && "opacity-40",
      )}
    >
      <button
        type="button"
        onClick={beiKlick}
        className="block w-full cursor-grab text-left active:cursor-grabbing"
      >
        {bild ? (
          <img src={k.datei!.vorschau!} alt="" className="h-20 w-full object-cover" />
        ) : k.datei ? (
          <span className="flex items-center gap-2 bg-flaeche-hoch px-3 py-2 text-[0.64rem] text-grau">
            <FileText size={13} className="shrink-0" />
            <span className="truncate">{k.datei.name}</span>
          </span>
        ) : null}
        <span className="block px-3 pt-2.5 pb-1 text-[0.78rem] font-semibold leading-snug text-tinte">
          {k.titel}
        </span>
        <span className="flex flex-wrap items-center gap-1 px-3 pb-2.5">
          <span className="rounded-full bg-flaeche-hoch px-2 py-0.5 text-[0.58rem] font-semibold text-grau-stark">
            {KARTENARTEN[k.art]}
          </span>
          {objekt && (
            <span className="rounded-full bg-[#E2EFE9] px-2 py-0.5 text-[0.58rem] font-semibold text-[#2D5646]">
              {objekt.kuerzel ?? objekt.strasse}
            </span>
          )}
          {k.gesellschaft && (
            <span className="text-[0.58rem] text-grau">
              <GesellschaftName id={k.gesellschaft} />
            </span>
          )}
          {k.faelligAm && (
            <span
              className={cn(
                "flex items-center gap-0.5 text-[0.6rem]",
                istUeberfaellig(k) ? "font-semibold text-[#9A2727]" : "text-grau",
              )}
            >
              <CalendarClock size={10} />
              {f.datum(k.faelligAm)}
            </span>
          )}
          {k.checkliste.length > 0 && (
            <span className="flex items-center gap-0.5 text-[0.6rem] text-grau">
              <CheckSquare size={10} />
              {erledigt}/{k.checkliste.length}
            </span>
          )}
          {k.uebergabe && (
            <span
              className="rounded-full px-2 py-0.5 text-[0.58rem] font-semibold"
              style={{
                background: UEBERGABESTATUS[uebergabestatus(k.uebergabe)].weich,
                color: UEBERGABESTATUS[uebergabestatus(k.uebergabe)].tief,
              }}
            >
              {UEBERGABESTATUS[uebergabestatus(k.uebergabe)].titel}
            </span>
          )}
        </span>
        <span className="zahl block border-t border-linie px-3 py-1.5 text-[0.6rem] text-grau">
          {KARTENQUELLEN[k.quelle]} · {f.datum(k.eingangAm)}
        </span>
      </button>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Weiterleiten                                                         */
/* ------------------------------------------------------------------ */

function Weiterleitendialog({
  id,
  ziel,
  schliessen,
}: {
  id: string;
  ziel: Weiterleitung;
  schliessen: () => void;
}) {
  const { karten, weiterleiten, aendern } = useBackoffice();
  const { objekte, dokumenteAnhaengen } = useObjekte();
  const { gesellschaftName, gesellschaften, sperren, ablageRegeln, ablageRegelnSetzen } =
    useEinstellungen();
  const { rolle } = useCockpit();
  const k = karten.find((x) => x.id === id)!;
  const w = WEITERLEITUNGEN.find((x) => x.id === ziel)!;

  const [objektId, setObjektId] = useState(k.objektId ?? "");
  const [suche, setSuche] = useState("");
  const [kurzanlage, setKurzanlage] = useState(false);
  const objekt = objekte.find((o) => o.id === objektId);
  const dateiname = k.datei?.name ?? `${k.titel}.pdf`;
  const [ordner, setOrdner] = useState(() => ordnerVorschlag(dateiname));
  const [gesellschaft, setGesellschaft] = useState(k.gesellschaft ?? STANDARD_GESELLSCHAFT_ID);
  // Ablage (V6): Baum der Gesellschaft ohne gesperrte Ordner, Vorauswahl aus gelernten Regeln.
  const baum = ablageBaum(gesellschaft, sperren, rolle === "gf");
  const vorauswahl = ordnerVorauswahl(k, gesellschaft, ablageRegeln, baum);
  const [ablageOrdner, setAblageOrdner] = useState<string | null>(null);
  const ordnerAblage =
    ablageOrdner && baum.includes(ablageOrdner) ? ablageOrdner : vorauswahl.ordner;
  const absender = absenderVon(k);
  const ges = gesellschaften.find((g) => g.id === (k.gesellschaft ?? gesellschaft));
  const [zielname, setZielname] = useState(() =>
    dateinameVorschlag(
      k.eingangAm,
      objekte.find((o) => o.id === k.objektId)?.kuerzel ?? ges?.kuerzel ?? null,
      KARTENARTEN[k.art],
      absender ?? k.titel,
      endungVon(k.datei?.name),
    ),
  );

  const treffer = objekte.filter((o) =>
    objektTitel(o).toLowerCase().includes(suche.trim().toLowerCase()),
  );
  const feld =
    "h-9 w-full rounded-xl border border-linie bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";

  async function bestaetigen() {
    if (ziel === "qonto") {
      weiterleiten(id, "qonto", objekt?.kuerzel ? `Label ${objekt.kuerzel}` : "");
    } else if (ziel === "projekt") {
      if (!objekt) return;
      // Im Projekt in den gewählten Ordner, im Ankauf unsortiert in die Dateien.
      const zielordner = objekt.stufe === "angekauft" ? ordner : UNSORTIERT;
      // Den Inhalt mitnehmen: aus dem Dateispeicher der Karte ins Dokument am Objekt (kopiert, nicht verschoben).
      const inhalt = k.datei ? await dateiLesen(`karte:${k.id}`) : null;
      dokumenteAnhaengen(objekt.id, [
        {
          name: dateiname,
          ordner: zielordner,
          groesseKb: k.datei?.groesseKb ?? 1,
          ...(inhalt ? { datei: inhalt } : {}),
        },
      ]);
      aendern(id, { objektId: objekt.id });
      const ordnerTitel =
        DOKUMENT_ORDNER.find((o) => o.schluessel === zielordner)?.titel ?? "Dateien";
      weiterleiten(id, "projekt", `${objektTitel(objekt)} / ${ordnerTitel}`);
    } else {
      aendern(id, { gesellschaft });
      weiterleiten(
        id,
        "ablage",
        `${gesellschaftName(gesellschaft)} / ${ordnerAblage} / ${zielname}`,
      );
      // Lernt: Absender (sonst erstes Stichwort des Titels) → Ordner, je Gesellschaft.
      const merkmal = absender ?? k.titel.split(/\s+/)[0] ?? "";
      ablageRegelnSetzen((alt) =>
        ablageRegelMerken(
          alt,
          {
            gesellschaftId: gesellschaft,
            merkmalArt: absender ? "absender" : "stichwort",
            merkmal,
            ordnerPfad: ordnerAblage,
          },
          () => `ar-${Date.now().toString(36)}`,
        ),
      );
    }
    schliessen();
  }

  return (
    <Dialog titel={w.titel} unterzeile={k.titel} schliessen={schliessen}>
      <div className="flex flex-col gap-3">
        {ziel === "qonto" && (
          <>
            <p className="text-[0.76rem] leading-relaxed text-grau-stark">
              Die Rechnung geht als Beleg an Qonto
              {ges?.qontoBelegEmail ? ` (${ges.name}: ${ges.qontoBelegEmail})` : ""}. Bis zur
              Anbindung wird das nur vermerkt — die Karte zeigt „wartet auf Übergabe“.
            </p>
            <label className="flex flex-col gap-1.5">
              <span className="mini-label">Objektkürzel als Label (optional)</span>
              <select
                value={objektId}
                onChange={(e) => setObjektId(e.target.value)}
                className={feld}
              >
                <option value="">— ohne —</option>
                {objekte
                  .filter((o) => o.kuerzel)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {objektTitel(o)}
                    </option>
                  ))}
              </select>
            </label>
          </>
        )}

        {ziel === "projekt" && (
          <>
            <label className="flex flex-col gap-1.5">
              <span className="mini-label">Objekt (Kürzel oder Adresse)</span>
              <input
                value={suche}
                onChange={(e) => setSuche(e.target.value)}
                placeholder="Suchen …"
                aria-label="Objekt suchen"
                className={feld}
              />
            </label>
            <div className="flex max-h-44 flex-col gap-1 overflow-y-auto">
              {treffer.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setObjektId(o.id)}
                  aria-pressed={o.id === objektId}
                  className={cn(
                    "druckbar rounded-lg border px-3 py-2 text-left text-[0.76rem]",
                    o.id === objektId
                      ? "border-tinte bg-flaeche-hoch text-tinte"
                      : "border-linie text-grau-stark",
                  )}
                >
                  {objektTitel(o)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setKurzanlage(true)}
              className="druckbar flex w-fit items-center gap-1.5 rounded-full border border-linie-stark px-3 py-1.5 text-[0.68rem] font-semibold text-tinte"
            >
              <Plus size={12} />
              Neues Projekt
            </button>
            {kurzanlage && (
              <ProjektKurzanlage
                schliessen={() => setKurzanlage(false)}
                angelegt={(o) => {
                  setObjektId(o.id);
                  setOrdner(ordnerVorschlag(dateiname));
                }}
              />
            )}
            {objekt?.stufe === "angekauft" ? (
              <label className="flex flex-col gap-1.5">
                <span className="mini-label">Zielordner (Vorschlag nach Dokumentart)</span>
                <select value={ordner} onChange={(e) => setOrdner(e.target.value)} className={feld}>
                  {DOKUMENT_ORDNER.map((o) => (
                    <option key={o.schluessel} value={o.schluessel}>
                      {"   ".repeat(o.tiefe)}
                      {o.nummer} · {o.titel}
                    </option>
                  ))}
                </select>
              </label>
            ) : objekt ? (
              <p className="text-[0.7rem] text-grau">
                Objekt im Ankauf — die Datei landet in „Dateien“ und wird beim Kauf einsortiert.
              </p>
            ) : null}
          </>
        )}

        {ziel === "ablage" && (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="mini-label">
                Gesellschaft{k.quelle === "scan" && k.gesellschaft ? " · aus dem Posteingang" : ""}
              </span>
              <select
                value={gesellschaft}
                onChange={(e) => {
                  setGesellschaft(e.target.value);
                  setAblageOrdner(null);
                }}
                className={feld}
              >
                <GesellschaftOptionen />
              </select>
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="mini-label">
                Ordner
                {vorauswahl.regel && ordnerAblage === vorauswahl.ordner && (
                  <span className="ml-2 tracking-normal normal-case text-[#0C5E3A]">
                    vorausgewählt · gelernt von „{vorauswahl.regel.merkmal}“
                  </span>
                )}
              </span>
              <ul className="max-h-56 overflow-y-auto rounded-xl border border-linie bg-flaeche">
                {baum.map((o) => (
                  <li key={o}>
                    <button
                      type="button"
                      onClick={() => setAblageOrdner(o)}
                      aria-pressed={ordnerAblage === o}
                      className={cn(
                        "druckbar flex w-full items-center gap-2 px-3 py-1.5 text-left text-[0.76rem]",
                        ordnerAblage === o
                          ? "bg-tinte text-grund"
                          : "text-grau-stark hover:bg-flaeche-hoch",
                      )}
                    >
                      <FolderOpen size={13} className="shrink-0 opacity-70" />
                      {o}
                    </button>
                  </li>
                ))}
              </ul>
              <span className="text-[0.62rem] text-grau">
                Bis zur Drive-Anbindung der Ablagebaum der Plattform; danach der echte Baum der
                Gesellschaft. Gesperrte Ordner erscheinen nicht.
              </span>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="mini-label">Dateiname</span>
              <input
                value={zielname}
                onChange={(e) => setZielname(e.target.value)}
                className={feld}
              />
            </label>
          </div>
        )}

        <div className="mt-3 flex justify-end gap-2.5 border-t border-linie pt-4">
          <button
            type="button"
            onClick={schliessen}
            className="druckbar rounded-full px-4 py-2.5 text-[0.7rem] font-medium text-grau-stark"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={bestaetigen}
            disabled={ziel === "projekt" && !objekt}
            className="druckbar rounded-full px-5 py-2.5 text-[0.7rem] font-semibold tracking-[0.1em] uppercase text-white disabled:opacity-30"
            style={{ background: w.tief }}
          >
            Übergeben
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Karte im Fenster                                                     */
/* ------------------------------------------------------------------ */

function Kartenfenster({
  karte: k,
  weiterleiten,
  schliessen,
}: {
  karte: Backofficekarte;
  weiterleiten: (ziel: Weiterleitung) => void;
  schliessen: () => void;
}) {
  const { aendern, verschieben, archivieren, zurueckholen } = useBackoffice();
  const zeigeRueckgaengig = useRueckgaengig();
  const [archivFrage, setArchivFrage] = useState(false);
  const vorschlag = useKartenvorschlag(k);
  const { gesellschaftName } = useEinstellungen();
  const [verworfen, setVerworfen] = useState(false);
  const offen = offeneVorschlaege(k, vorschlag);
  const zeigen = !verworfen;

  /** Alle offenen Vorschläge auf einmal; der Titel folgt, solange er noch der Dateiname ist. */
  function allesUebernehmen() {
    const teil: Partial<Backofficekarte> = {};
    if (offen.gesellschaft) teil.gesellschaft = offen.gesellschaft;
    if (offen.objektId) teil.objektId = offen.objektId;
    if (offen.art) teil.art = offen.art;
    if (offen.faelligAm) teil.faelligAm = offen.faelligAm;
    if (offen.dateiname && k.datei) teil.datei = { ...k.datei, name: offen.dateiname };
    if (vorschlag?.absender && k.datei && k.titel === titelAusName(k.datei.name))
      teil.titel = `${KARTENARTEN[offen.art ?? k.art]} ${vorschlag.absender}`;
    setze({
      ...teil,
      verlauf: [
        ...k.verlauf,
        { zeitpunkt: new Date().toISOString(), text: "Vorschläge aus dem PDF übernommen" },
      ],
    });
  }
  const { objekte } = useObjekte();
  const { anlegen: aufgabeAnlegen } = useAufgaben();
  const { nutzer } = useAuth();
  const [punkt, setPunkt] = useState("");
  const setze = (teil: Partial<Backofficekarte>) => aendern(k.id, teil);
  const feld =
    "h-8 w-full rounded-lg border border-linie bg-flaeche px-2.5 text-[0.78rem] text-tinte focus:border-linie-stark focus:outline-none";
  const vorschau = useVorschau(k);
  const pdf = vorschau && k.datei?.typ === "application/pdf";
  const bild = vorschau && k.datei?.typ.startsWith("image/");

  /** Punkt 31: aus der Karte eine Aufgabe am Objekt machen. */
  function zurAufgabe() {
    if (!k.objektId) return;
    aufgabeAnlegen({
      titel: k.titel,
      beschreibung: k.notizen,
      objektId: k.objektId,
      art: k.art === "todo" ? "sonst" : "unterlagen",
      dringlichkeit: "normal",
      faelligAm: k.faelligAm,
    });
    setze({
      spalte: "erledigt",
      verlauf: [
        ...k.verlauf,
        { zeitpunkt: new Date().toISOString(), text: "In Aufgabe am Objekt umgewandelt" },
      ],
    });
  }

  return (
    <div className="grid gap-px bg-linie lg:grid-cols-[1.2fr_1fr]">
      {/* ----- Vorschau und Angaben ----- */}
      <section className="flex flex-col gap-3 bg-grund px-4 py-5 md:px-7">
        {/* Befund 5: lange Titel umbrechen statt abschneiden — mitwachsendes Feld. */}
        <textarea
          value={k.titel}
          onChange={(e) => setze({ titel: e.target.value.replace(/\n/g, " ") })}
          aria-label="Titel"
          rows={1}
          className="headline field-sizing-content w-full resize-none bg-transparent text-[1.3rem] leading-tight break-words text-tinte focus:outline-none"
        />
        {bild && (
          <img
            src={vorschau!}
            alt={k.datei!.name}
            className="max-h-[26rem] w-full rounded-2xl border border-linie object-contain"
          />
        )}
        {pdf && (
          <iframe
            title={k.datei!.name}
            src={vorschau!}
            className="h-[26rem] w-full rounded-2xl border border-linie"
          />
        )}
        {k.datei && !bild && !pdf && (
          <button
            type="button"
            onClick={() => void dateiOeffnen(`karte:${k.id}`)}
            className="flex items-center gap-2 rounded-xl bg-flaeche-hoch px-3 py-2.5 text-left text-[0.72rem] text-grau hover:text-tinte"
          >
            <FileText size={14} />
            {k.datei.name} · {vorschau ? "öffnen" : "keine Vorschau — öffnen, falls gespeichert"}
          </button>
        )}

        {Object.keys(offen).length > 0 && !verworfen && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-[#5E8F7A] bg-[#E2EFE9]/40 px-3 py-2">
            <span className="text-[0.7rem] text-[#2D5646]">
              Aus dem PDF erkannt: {Object.keys(offen).length} Vorschl
              {Object.keys(offen).length === 1 ? "ag" : "äge"} (gestrichelt)
            </span>
            <button
              type="button"
              onClick={allesUebernehmen}
              className="druckbar ml-auto rounded-full bg-[#2D5646] px-3 py-1 text-[0.66rem] font-semibold text-white"
            >
              Alles übernehmen
            </button>
            <button
              type="button"
              onClick={() => setVerworfen(true)}
              className="druckbar rounded-full px-2 py-1 text-[0.66rem] text-grau"
            >
              Verwerfen
            </button>
          </div>
        )}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="mini-label">Art</span>
            <select
              value={k.art}
              onChange={(e) => setze({ art: e.target.value as Kartenart })}
              className={feld}
            >
              {Object.entries(KARTENARTEN).map(([w, t]) => (
                <option key={w} value={w}>
                  {t}
                </option>
              ))}
            </select>
            {zeigen && offen.art && (
              <VorschlagChip
                text={KARTENARTEN[offen.art]}
                uebernehmen={() => setze({ art: offen.art })}
              />
            )}
          </label>
          <label className="flex flex-col gap-1">
            <span className="mini-label">Spalte</span>
            <select
              value={k.spalte}
              onChange={(e) => verschieben(k.id, e.target.value as Spalte)}
              className={feld}
            >
              {SPALTEN.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.titel}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="mini-label">Objekt</span>
            <select
              value={k.objektId ?? ""}
              onChange={(e) => setze({ objektId: e.target.value || null })}
              className={feld}
            >
              <option value="">— keines —</option>
              {objekte.map((o) => (
                <option key={o.id} value={o.id}>
                  {objektTitel(o)}
                </option>
              ))}
            </select>
            {zeigen && offen.objektId && (
              <VorschlagChip
                text={objektTitel(objekte.find((o) => o.id === offen.objektId)!)}
                uebernehmen={() => setze({ objektId: offen.objektId })}
              />
            )}
          </label>
          <label className="flex flex-col gap-1">
            <span className="mini-label">Gesellschaft</span>
            <select
              value={k.gesellschaft ?? ""}
              onChange={(e) => setze({ gesellschaft: e.target.value || null })}
              className={feld}
            >
              <option value="">— offen —</option>
              <GesellschaftOptionen />
            </select>
            {zeigen && offen.gesellschaft && (
              <VorschlagChip
                text={gesellschaftName(offen.gesellschaft)}
                uebernehmen={() => setze({ gesellschaft: offen.gesellschaft })}
              />
            )}
          </label>
          <label className="flex flex-col gap-1">
            <span className="mini-label">Fällig am</span>
            <input
              type="date"
              value={k.faelligAm ?? ""}
              onChange={(e) => setze({ faelligAm: e.target.value || null })}
              className={cn(feld, "zahl")}
            />
            {zeigen && offen.faelligAm && (
              <VorschlagChip
                text={f.datum(`${offen.faelligAm}T12:00:00`)}
                uebernehmen={() => setze({ faelligAm: offen.faelligAm })}
              />
            )}
          </label>
          <label className="flex flex-col gap-1">
            <span className="mini-label">Zugewiesen</span>
            <select
              value={k.zugewiesen ?? ""}
              onChange={(e) => setze({ zugewiesen: e.target.value || null })}
              className={feld}
            >
              <option value="">— niemand —</option>
              {nutzer && <option value={nutzer.name}>{nutzer.name}</option>}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="mini-label">Zuständig</span>
            <select
              value={zustaendigKarte(k)}
              onChange={(e) => setze({ zustaendig: e.target.value as Zustaendig })}
              className={feld}
            >
              {ROLLEN_REIHENFOLGE.map((r) => (
                <option key={r} value={r}>
                  {ROLLEN[r].titel}
                </option>
              ))}
            </select>
          </label>
        </div>
        {zeigen && offen.dateiname && (
          <div className="flex flex-col gap-1">
            <span className="mini-label">Dateiname</span>
            <span className="zahl truncate text-[0.72rem] text-grau-stark">{k.datei?.name}</span>
            <VorschlagChip
              text={offen.dateiname}
              uebernehmen={() =>
                k.datei && setze({ datei: { ...k.datei, name: offen.dateiname! } })
              }
            />
          </div>
        )}
        <p className="zahl text-[0.66rem] text-grau">
          {KARTENQUELLEN[k.quelle]} · Eingang {f.datum(k.eingangAm)}
          {k.archiviertAm && ` · im Archiv seit ${f.datum(k.archiviertAm)}`}
        </p>
        {k.uebergabe && <Uebergabefeld karte={k} />}
        {k.objektId && <AlsNachberechnung karte={k} />}
        {!k.uebergabe && !k.archiviertAm && k.spalte === "erledigt" && (
          <button
            type="button"
            onClick={() => archivieren(k.id, nutzer?.name)}
            className="druckbar self-start rounded-full border border-linie-stark px-3.5 py-1.5 text-[0.68rem] font-semibold text-tinte"
          >
            Erledigt bestätigen · ins Archiv
          </button>
        )}
        {k.archiviertAm && (
          <button
            type="button"
            onClick={() => zurueckholen(k.id)}
            className="druckbar self-start rounded-full border border-linie-stark px-3.5 py-1.5 text-[0.68rem] font-semibold text-tinte"
          >
            Zurückholen in den Posteingang
          </button>
        )}
      </section>

      {/* ----- Notizen, Checkliste, Aktionen ----- */}
      <section className="flex flex-col gap-4 bg-grund px-4 py-5 md:px-7">
        <div>
          <div className="mini-label">Weiterleiten</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {WEITERLEITUNGEN.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => weiterleiten(w.id)}
                className="druckbar rounded-full px-3.5 py-2 text-[0.68rem] font-semibold"
                style={{ background: w.weich, color: w.tief }}
              >
                {w.titel}
              </button>
            ))}
            <button
              type="button"
              onClick={zurAufgabe}
              disabled={!k.objektId}
              title={k.objektId ? "Als Aufgabe am Objekt anlegen" : "Erst ein Objekt wählen"}
              className="druckbar flex items-center gap-1.5 rounded-full border border-linie-stark px-3.5 py-2 text-[0.68rem] font-semibold text-tinte disabled:opacity-30"
            >
              <ListPlus size={12} />
              In Aufgabe umwandeln
            </button>
          </div>
        </div>

        <div>
          <div className="mini-label">Rückfrage</div>
          <div className="mt-2">
            <FrageAnTimo bezug={{ art: "karte", id: k.id, titel: k.titel }} objektId={k.objektId} />
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="mini-label">Notizen</span>
          <textarea
            rows={4}
            defaultValue={k.notizen ?? ""}
            onBlur={(e) =>
              e.target.value !== (k.notizen ?? "") &&
              setze({ notizen: e.target.value.trim() || null })
            }
            className="w-full resize-y rounded-xl border border-linie bg-flaeche px-3 py-2 text-[0.78rem] leading-relaxed text-tinte focus:border-linie-stark focus:outline-none"
          />
        </label>

        <div>
          <div className="mini-label">Checkliste</div>
          <ul className="mt-2 flex flex-col gap-1">
            {k.checkliste.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-[0.78rem]">
                <input
                  type="checkbox"
                  checked={c.erledigt}
                  onChange={() =>
                    setze({
                      checkliste: k.checkliste.map((x) =>
                        x.id === c.id ? { ...x, erledigt: !x.erledigt } : x,
                      ),
                    })
                  }
                  className="size-4 accent-[#17935C]"
                />
                <span className={cn("flex-1", c.erledigt && "text-grau line-through")}>
                  {c.text}
                </span>
                <button
                  type="button"
                  onClick={() => setze({ checkliste: k.checkliste.filter((x) => x.id !== c.id) })}
                  aria-label={`${c.text} entfernen`}
                  className="druckbar text-grau hover:text-tinte"
                >
                  <Trash2 size={11} />
                </button>
              </li>
            ))}
          </ul>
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
            className="mt-2"
          >
            <input
              value={punkt}
              onChange={(e) => setPunkt(e.target.value)}
              placeholder="+ Punkt hinzufügen"
              aria-label="Neuer Checklistenpunkt"
              className={feld}
            />
          </form>
        </div>

        <div>
          <div className="mini-label">Verlauf</div>
          <ul className="mt-2 flex flex-col gap-1.5">
            {[...k.verlauf].reverse().map((v, i) => (
              <li key={i} className="text-[0.7rem] text-grau-stark">
                <span className="zahl text-grau">{f.datum(v.zeitpunkt)}</span> · {v.text}
              </li>
            ))}
          </ul>
        </div>

        {!k.archiviertAm && (
          <button
            type="button"
            onClick={() => setArchivFrage(true)}
            className="druckbar flex w-fit items-center gap-1.5 rounded-full border border-linie px-3 py-2 text-[0.64rem] text-grau hover:text-[#9A2727]"
          >
            <Archive size={12} />
            Archivieren
          </button>
        )}
        {archivFrage && (
          <ArchivierenDialog
            art="Karte"
            name={k.titel}
            hinweis="Für Fehleinträge und Doppelte. Die Karte verschwindet vom Board und lässt sich im Archiv jederzeit zurückholen. Gelöscht wird nichts — auch der Scan im Briefkasten bleibt."
            bestaetigen={() => {
              const vorher = k;
              archivieren(k.id, nutzer?.name);
              schliessen();
              zeigeRueckgaengig(`„${k.titel}“ archiviert`, () =>
                aendern(vorher.id, {
                  spalte: vorher.spalte,
                  archiviertAm: null,
                  verlauf: [
                    ...vorher.verlauf,
                    { zeitpunkt: new Date().toISOString(), text: "Archivieren rückgängig gemacht" },
                  ],
                }),
              );
            }}
            schliessen={() => setArchivFrage(false)}
          />
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Übergabe im Kartenfenster                                            */
/* ------------------------------------------------------------------ */

/**
 * wartet → übertragen → bestätigt (mit Link/Nachweis, dann ins Archiv) oder
 * fehlgeschlagen (mit Grund, „Erneut senden“). Phase 2 setzt das selbst.
 */
function Uebergabefeld({ karte: k }: { karte: Backofficekarte }) {
  const { uebergabeSetzen } = useBackoffice();
  const { nutzer } = useAuth();
  const u = k.uebergabe!;
  const status = uebergabestatus(u);
  const w = WEITERLEITUNGEN.find((x) => x.id === u.ziel)!;
  const [link, setLink] = useState(u.link ?? "");
  const [grund, setGrund] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const feld =
    "h-8 w-full rounded-lg border border-linie bg-flaeche px-2.5 text-[0.76rem] text-tinte focus:border-linie-stark focus:outline-none";

  const setze = (st: Parameters<typeof uebergabeSetzen>[1]) =>
    setFehler(uebergabeSetzen(k.id, st, { link, grund }, nutzer?.name));

  return (
    <div
      className="flex flex-col gap-2 rounded-xl border px-3 py-2.5"
      style={{ borderColor: w.farbe, background: w.weich }}
    >
      <div className="flex flex-wrap items-center gap-2 text-[0.72rem]" style={{ color: w.tief }}>
        <span className="font-semibold">{w.titel}</span>
        {u.details && <span className="opacity-80">{u.details}</span>}
        <span
          className="ml-auto rounded-full px-2 py-0.5 text-[0.62rem] font-semibold"
          style={{ background: UEBERGABESTATUS[status].weich, color: UEBERGABESTATUS[status].tief }}
        >
          {UEBERGABESTATUS[status].titel}
        </span>
      </div>
      {status === "fehlgeschlagen" && u.grund && (
        <p className="text-[0.7rem] font-semibold text-[#9A2727]">Grund: {u.grund}</p>
      )}
      {status !== "bestaetigt" && (
        <>
          <input
            className={feld}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Link zum Ziel / Nachweis (Pflicht für „bestätigt“)"
            aria-label="Link oder Nachweis"
          />
          <div className="flex flex-wrap gap-1.5">
            {status === "wartet" && (
              <button
                type="button"
                onClick={() => setze("uebertragen")}
                className="druckbar rounded-full border border-linie-stark bg-flaeche px-3 py-1 text-[0.66rem] font-semibold text-tinte"
              >
                übertragen
              </button>
            )}
            {status === "fehlgeschlagen" && (
              <button
                type="button"
                onClick={() => setze("wartet")}
                className="druckbar rounded-full border border-linie-stark bg-flaeche px-3 py-1 text-[0.66rem] font-semibold text-tinte"
              >
                Erneut senden
              </button>
            )}
            <button
              type="button"
              onClick={() => setze("bestaetigt")}
              className="druckbar rounded-full px-3 py-1 text-[0.66rem] font-semibold text-white"
              style={{ background: "#17935C" }}
            >
              bestätigt · ins Archiv
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              className={feld}
              value={grund}
              onChange={(e) => setGrund(e.target.value)}
              placeholder="Grund, falls fehlgeschlagen"
              aria-label="Grund"
            />
            <button
              type="button"
              onClick={() => setze("fehlgeschlagen")}
              className="druckbar shrink-0 rounded-full border border-[#E3BDB9] bg-[#FBE2E2] px-3 py-1 text-[0.66rem] font-semibold text-[#9A2727]"
            >
              fehlgeschlagen
            </button>
          </div>
        </>
      )}
      {u.link && status === "bestaetigt" && (
        <a
          href={u.link}
          target="_blank"
          rel="noreferrer"
          className="truncate text-[0.7rem] text-tinte underline"
        >
          {u.link}
        </a>
      )}
      {fehler && <p className="text-[0.7rem] font-semibold text-[#9A2727]">{fehler}</p>}
      <p className="text-[0.62rem] opacity-80" style={{ color: w.tief }}>
        Phase 2: Qonto und Drive melden „übertragen“ und „bestätigt“ selbst.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rechnung → Nachberechnung                                            */
/* ------------------------------------------------------------------ */

/** Art aus dem Kartentitel raten — korrigierbar im Reiter. */
function nachberechnungsart(t: string): Nachberechnungsart {
  const n = t.toLowerCase();
  if (/grundsteuer/.test(n)) return "grundsteuer";
  if (/grundbesitz|abfall|abwasser/.test(n)) return "grundbesitzabgaben";
  if (/hausgeldabrechnung|jahresabrechnung/.test(n)) return "hausgeldabrechnung";
  if (/hausgeld/.test(n)) return "hausgeld";
  if (/versicherung/.test(n)) return "versicherung";
  if (/strom|gas|wasser|stadtwerke|swu|energie/.test(n)) return "versorger";
  if (/schornstein/.test(n)) return "schornsteinfeger";
  return "sonst";
}

/**
 * Vorausfüllen Stufe 1 ohne KI (Nachtrag N4): PDF-Text im Browser lesen und
 * nach festen Regeln Vorschläge machen. Nur solange die Karte in Arbeit ist.
 */
function useKartenvorschlag(k: Backofficekarte): Kartenvorschlag | null {
  const { gesellschaften } = useEinstellungen();
  const { objekte } = useObjekte();
  const [text, setText] = useState<string | null>(null);
  const name = k.datei?.name ?? "";
  const aktiv =
    !!k.datei &&
    !k.archiviertAm &&
    !k.uebergabe &&
    (/pdf/i.test(k.datei.typ) || /\.pdf$/i.test(k.datei.name));
  useEffect(() => {
    if (!aktiv) return;
    let lebt = true;
    void dateiLesen(`karte:${k.id}`).then(async (b) => {
      if (!b || !lebt) return;
      const r = await pdfLesen(new File([b], name || "scan.pdf", { type: "application/pdf" }));
      if (lebt) setText(r.text);
    });
    return () => {
      lebt = false;
    };
    // Einmal je Karte lesen; ein neuer Dateiname ändert den Inhalt nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k.id, aktiv]);
  return useMemo(
    () =>
      aktiv && text
        ? kartenvorschlag(text, {
            gesellschaften,
            objekte,
            eingangAm: k.eingangAm,
            dateiname: name,
            titel: k.titel,
          })
        : null,
    [aktiv, text, gesellschaften, objekte, k.eingangAm, name, k.titel],
  );
}

/** Was vom Vorschlag noch nicht in der Karte steht. */
function offeneVorschlaege(k: Backofficekarte, v: Kartenvorschlag | null): Kartenvorschlag {
  if (!v) return {};
  const o: Kartenvorschlag = {};
  if (v.gesellschaft && !k.gesellschaft) o.gesellschaft = v.gesellschaft;
  if (v.objektId && !k.objektId) o.objektId = v.objektId;
  if (v.art && v.art !== k.art) o.art = v.art;
  if (v.faelligAm && !k.faelligAm) o.faelligAm = v.faelligAm;
  if (v.dateiname && k.datei && v.dateiname !== k.datei.name) o.dateiname = v.dateiname;
  return o;
}

/** Vorschlag unter einem Feld: gestrichelt, Klick übernimmt. */
function VorschlagChip({ text, uebernehmen }: { text: string; uebernehmen: () => void }) {
  return (
    <button
      type="button"
      onClick={uebernehmen}
      title="Vorschlag aus dem PDF — Klick übernimmt"
      className="druckbar w-fit max-w-full truncate rounded-full border border-dashed border-[#5E8F7A] px-2.5 py-0.5 text-left text-[0.66rem] text-[#2D5646]"
    >
      Vorschlag: {text}
    </button>
  );
}

/**
 * Vorschau einer Karte: in dieser Sitzung hochgeladen (blob:) oder aus dem
 * Dateispeicher geholt (Supabase bzw. Browser) — so auch nach dem Neuladen.
 */
function useVorschau(k: Backofficekarte): string | null {
  const da = k.datei?.vorschau ?? null;
  const name = k.datei?.name ?? null;
  const [geholt, setGeholt] = useState<string | null>(null);
  useEffect(() => {
    if (da || !name) return;
    let lebt = true;
    let url: string | null = null;
    void dateiLesen(`karte:${k.id}`).then((b) => {
      if (!b || !lebt) return;
      url = URL.createObjectURL(b);
      setGeholt(url);
    });
    return () => {
      lebt = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [k.id, da, name]);
  return da ?? geholt;
}

/**
 * Rechnung zu einem gekauften oder verkauften Objekt: als Zeile der
 * Nachberechnung erfassen. Der Beleg geht trotzdem an Qonto.
 */
function AlsNachberechnung({ karte: k }: { karte: Backofficekarte }) {
  const { objekte, aendern } = useObjekte();
  const o = objekte.find((x) => x.id === k.objektId);
  const [erfasst, setErfasst] = useState(false);
  // Die Nachberechnung zieht erst mit S4b in Supabase um.
  if (!o || DATENQUELLE === "supabase") return null;
  const abschnitte = [
    ...(o.besitzuebergangAm ? [{ id: null as string | null, titel: "Ankauf" }] : []),
    ...o.einheiten
      .filter((e) => e.verkauftAm)
      .map((e) => ({ id: e.id as string | null, titel: e.bezeichnung })),
  ];
  if (abschnitte.length === 0) return null;
  const schon = (o.nachberechnung ?? []).some((z) => z.beleg?.name === k.datei?.name && k.datei);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-linie px-3 py-2 text-[0.7rem]">
      <span className="text-grau-stark">Als Nachberechnung erfassen:</span>
      {abschnitte.map((a) => (
        <button
          key={a.id ?? "ankauf"}
          type="button"
          disabled={erfasst || schon}
          onClick={() => {
            aendern(
              o.id,
              {
                nachberechnung: [
                  ...(o.nachberechnung ?? []),
                  {
                    id: `nb-${k.id}`,
                    seite: a.id ? "verkauf" : "ankauf",
                    einheitId: a.id,
                    art: nachberechnungsart(k.titel),
                    titel: k.titel,
                    betrag: null,
                    von: null,
                    bis: null,
                    beleg: k.datei ? { name: k.datei.name } : null,
                    status: "offen",
                    manuellRevest: null,
                  },
                ],
              },
              `Nachberechnung aus dem Backoffice: ${k.titel}`,
            );
            setErfasst(true);
          }}
          className="druckbar rounded-full border border-linie-stark px-2.5 py-1 font-semibold text-tinte disabled:opacity-40"
        >
          {a.titel}
        </button>
      ))}
      {(erfasst || schon) && (
        <span className="text-[#0C5E3A]">erfasst — Betrag und Zeitraum im Projekt ergänzen</span>
      )}
    </div>
  );
}
