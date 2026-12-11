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
  Mail as MailZeichen,
  Plus,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";

import { Fenster, Seitenkopf } from "../components/AppLayout";
import { ArchivierenDialog, useRueckgaengig } from "../components/Archiv";
import { Backofficearchiv } from "../components/Backofficearchiv";
import { BriefkastenAnsicht } from "../components/BriefkastenAnsicht";
import { BackofficeTag, Mailpostfach } from "../components/CockpitBackoffice";
import { DriveAbholen } from "../components/DriveAbholen";
import { GesellschaftName, GesellschaftOptionen } from "../components/GesellschaftFeld";
import { KarteAufgabe } from "../components/KarteAufgabe";
import { KarteDokument, objektTitel, useZuordnen } from "../components/KarteDokument";
import { MailToBoardDialog, emlDateiLesen, istEml } from "../components/MailToBoard";
import { ProjektKurzanlage } from "../components/ProjektKurzanlage";
import { useSeitlichScroll } from "../components/SeitlichScroll";
import { useAuth } from "../lib/auth";
import {
  KARTENQUELLEN,
  SPALTEN,
  UEBERGABESTATUS,
  WEITERLEITUNGEN,
  haengtFest,
  istUeberfaellig,
  ortVon,
  uebergabestatus,
  type Backofficekarte,
  type Dokumentziel,
  type Kartentyp,
  type Spalte,
  type Weiterleitung,
} from "../lib/backoffice";
import { useBackoffice } from "../lib/backofficeStore";
import { useBriefkasten } from "../lib/briefkastenStore";
import { useCockpit } from "../lib/cockpitStore";
import { useEinstellungen } from "../lib/einstellungenStore";
import {
  absenderDerKarte,
  anzeigeTitel,
  etikettVon,
  festeZuordnung,
  fehltFuer,
  kartentypVon,
  naechsteOffene,
  zielAusWeiterleitung,
} from "../lib/karte";
import type { Mail } from "../lib/mailToBoard";
import { f, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { GMAIL_ANGEBUNDEN } from "../lib/posteingang";
import { ablageBaum } from "../lib/scan";
import { cn } from "../lib/utils";
import { DRIVE_MOEGLICH } from "../lib/db/drive";

export const Route = createFileRoute("/backoffice")({
  validateSearch: (such: Record<string, unknown>): { karte?: string; ziel?: Dokumentziel } => ({
    ...(typeof such.karte === "string" ? { karte: such.karte } : {}),
    ...(such.ziel === "rechnung" || such.ziel === "ablage" || such.ziel === "projekt"
      ? { ziel: such.ziel }
      : {}),
  }),
  component: BackofficeSeite,
});

/* ------------------------------------------------------------------ */
/* Seite                                                                */
/* ------------------------------------------------------------------ */

/**
 * Archivieren ohne Rückfrage (Board: Icon, langes Drücken, Mehrfachauswahl) und
 * nach der Rückfrage in der Karte: Karte ins Archiv, Briefkasten-Verbleib
 * „archiviert“, 10 s „Rückgängig“. Gelöscht wird nichts.
 */
function useArchivierenMitRueckgaengig() {
  const { archivieren, aendern } = useBackoffice();
  const { verbleibFuerKarte, eintraege } = useBriefkasten();
  const zeigeRueckgaengig = useRueckgaengig();
  const { nutzer } = useAuth();
  return (liste: Backofficekarte[]) => {
    if (!liste.length) return;
    const vorher = liste.map((k) => ({ ...k }));
    // Verbleib vorher je Karte — „Rückgängig“ stellt ihn wieder her (nicht pauschal „offen“).
    const verbleibVorher = new Map(
      eintraege
        .filter((s) => s.eintrag.karteId && vorher.some((k) => k.id === s.eintrag.karteId))
        .map((s) => [s.eintrag.karteId!, s]),
    );
    for (const k of vorher) {
      archivieren(k.id, nutzer?.name); // setzt auch den Verbleib „archiviert“
    }
    zeigeRueckgaengig(
      vorher.length === 1
        ? `„${anzeigeTitel(vorher[0])}“ archiviert`
        : `${vorher.length} Karten archiviert`,
      () => {
        for (const k of vorher) {
          aendern(k.id, {
            spalte: k.spalte,
            archiviertAm: null,
            verlauf: [
              ...k.verlauf,
              { zeitpunkt: new Date().toISOString(), text: "Archivieren rückgängig gemacht" },
            ],
          });
          const s = verbleibVorher.get(k.id);
          if (s) verbleibFuerKarte(k.id, s.verbleib, s.verbleibDetails, s.link);
        }
      },
    );
  };
}

function BackofficeSeite() {
  const { karte: offenId, ziel: startZiel } = Route.useSearch();
  const navigate = useNavigate();
  const { karten, bereit, dateienAufnehmen, todoAnlegen, verschieben, archivieren, aendern } =
    useBackoffice();
  const zuordnen = useZuordnen();
  const { rolle } = useCockpit();
  const archivierenMitRueckgaengig = useArchivierenMitRueckgaengig();
  const [archivFrage, setArchivFrage] = useState(false);
  // Mehrfachauswahl per Shift-Klick auf dem Board.
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!auswahl.size) return;
    const taste = (e: KeyboardEvent) => e.key === "Escape" && setAuswahl(new Set());
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [auswahl.size]);
  const auswahlUmschalten = (id: string) =>
    setAuswahl((alt) => {
      const neu = new Set(alt);
      if (neu.has(id)) neu.delete(id);
      else neu.add(id);
      return neu;
    });
  const { objekte } = useObjekte();
  const { nutzer } = useAuth();

  const [filter, setFilter] = useState<{
    typ: "" | Kartentyp;
    gesellschaft: string;
    objekt: string;
    meine: boolean;
  }>({
    typ: "",
    gesellschaft: "",
    objekt: "",
    meine: false,
  });
  const [zieht, setZieht] = useState<string | null>(null);
  const [ueber, setUeber] = useState<string | null>(null);
  const [neuerTitel, setNeuerTitel] = useState<string | null>(null);
  const [kurzanlage, setKurzanlage] = useState(false);
  const dateiRef = useRef<HTMLInputElement>(null);
  // Scan-Eingang (V6): in welchen „000 Posteingang“ gescannt wurde — daraus die Gesellschaft.
  const [scanVon, setScanVon] = useState("");
  const { gesellschaften, sperren, ablageRegeln } = useEinstellungen();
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
          (!filter.typ || kartentypVon(k) === filter.typ) &&
          (!filter.gesellschaft || k.gesellschaft === filter.gesellschaft) &&
          (!filter.objekt || k.objektId === filter.objekt) &&
          (!filter.meine || k.zugewiesen === nutzer?.name) &&
          !k.archiviertAm,
      ),
    [karten, filter, nutzer?.name],
  );
  const seitlich = useSeitlichScroll([sichtbar.length]);

  const offen = offenId ? karten.find((k) => k.id === offenId) : undefined;

  function oeffnen(id: string | undefined, ziel?: Dokumentziel) {
    void navigate({
      to: "/backoffice",
      search: id ? { karte: id, ...(ziel ? { ziel } : {}) } : {},
    });
  }

  /** Blättern ‹ › in derselben Spalte bzw. demselben Ziel-Feld. */
  const nachbarn = useMemo(() => {
    if (!offen) return { vorher: undefined, nachher: undefined };
    const ort = ortVon(offen);
    const liste = (offen.archiviertAm ? karten : sichtbar).filter((k) => ortVon(k) === ort);
    const i = liste.findIndex((k) => k.id === offen.id);
    return {
      vorher: i > 0 ? liste[i - 1].id : undefined,
      nachher: i >= 0 && i < liste.length - 1 ? liste[i + 1].id : undefined,
    };
  }, [offen, karten, sichtbar]);

  /** Nach dem Zuordnen: die nächste offene Karte im Posteingang, sonst schließen. */
  function weiterZurNaechsten(id: string) {
    const n = naechsteOffene(sichtbar, id, (k) => ortVon(k) === "posteingang");
    oeffnen(n?.id);
  }

  /**
   * Ziehen aufs Ziel-Feld (K4) ist die Abkürzung: steht alles fest, ist die
   * Karte sofort erledigt; sonst öffnet sie sich mit dem Ziel und fragt das Fehlende.
   */
  function aufsZiel(id: string, w: Weiterleitung) {
    const k = karten.find((x) => x.id === id);
    if (!k) return;
    const ziel = zielAusWeiterleitung(w);
    if (kartentypVon(k) !== "dokument" || !k.datei) {
      oeffnen(id);
      return;
    }
    const baum = ablageBaum(k.gesellschaft, sperren, rolle === "gf");
    const z = festeZuordnung(k, ziel, ablageRegeln, baum);
    // Q1: Senden an Qonto nur per Klick in der Karte — Ziehen öffnet sie mit Ziel Rechnung.
    if (ziel === "rechnung" && DRIVE_MOEGLICH) oeffnen(id, ziel);
    else if (fehltFuer(ziel, z).length === 0)
      void zuordnen(k, ziel, z, { absender: absenderDerKarte(k) });
    else oeffnen(id, ziel);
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
    if (ziel === "qonto" || ziel === "projekt" || ziel === "ablage") aufsZiel(zieht, ziel);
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

  const filterFeld =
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
                aria-label="Gesellschaft"
                title="Für welche Gesellschaft — ohne Auswahl entsteht die Karte mit „Gesellschaft fehlt“"
                className="h-full max-w-[13rem] truncate rounded-l-full bg-transparent pr-1 pl-3.5 text-[0.68rem] text-grau-stark focus:outline-none"
              >
                <option value="">Gesellschaft</option>
                {gesellschaften
                  .filter((g) => g.aktiv)
                  .sort((a, b) => a.reihenfolge - b.reihenfolge)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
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
              aria-label="Kartentyp"
              value={filter.typ}
              onChange={(e) => setFilter({ ...filter, typ: e.target.value as "" | Kartentyp })}
              className={filterFeld}
            >
              <option value="">Dokumente · Aufgaben</option>
              <option value="dokument">Dokumente</option>
              <option value="aufgabe">Aufgaben</option>
            </select>
            <select
              aria-label="Gesellschaft"
              value={filter.gesellschaft}
              onChange={(e) => setFilter({ ...filter, gesellschaft: e.target.value })}
              className={filterFeld}
            >
              <option value="">Alle Gesellschaften</option>
              <GesellschaftOptionen />
            </select>
            <select
              aria-label="Objekt"
              value={filter.objekt}
              onChange={(e) => setFilter({ ...filter, objekt: e.target.value })}
              className={filterFeld}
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
        <span className="ml-auto">
          <DriveAbholen />
        </span>
      </div>

      {ansicht === "briefkasten" ? (
        <div className="px-4 py-5 sm:px-6 md:px-10">
          <BriefkastenAnsicht />
        </div>
      ) : ansicht === "mails" ? (
        <div className="px-4 py-5 sm:px-6 md:px-10">
          {!GMAIL_ANGEBUNDEN && (
            <p className="mb-4 rounded-2xl border border-dashed border-linie-stark bg-flaeche px-5 py-4 text-[0.8rem] text-grau-stark">
              Kommt mit der Gmail-Anbindung (info@).
            </p>
          )}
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
          {auswahl.size > 0 && (
            <div className="sticky top-0 z-20 mx-4 mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-linie bg-flaeche px-4 py-2.5 shadow-karte md:mx-6">
              <span className="zahl text-[0.76rem] font-semibold text-tinte">
                {auswahl.size} ausgewählt
              </span>
              <span className="text-[0.66rem] text-grau">Shift-Klick wählt weitere</span>
              <span className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    archivierenMitRueckgaengig(karten.filter((k) => auswahl.has(k.id)));
                    setAuswahl(new Set());
                  }}
                  className="druckbar flex items-center gap-1.5 rounded-full bg-tinte px-3.5 py-1.5 text-[0.68rem] font-semibold text-grund"
                >
                  <Archive size={12} />
                  Archivieren
                </button>
                <button
                  type="button"
                  onClick={() => setAuswahl(new Set())}
                  className="druckbar rounded-full border border-linie-stark px-3.5 py-1.5 text-[0.68rem] font-semibold text-tinte"
                >
                  Abbrechen
                </button>
              </span>
            </div>
          )}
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
                        ausgewaehlt={auswahl.has(k.id)}
                        beiKlick={(e) => {
                          if (e.shiftKey || auswahl.size > 0) auswahlUmschalten(k.id);
                          else oeffnen(k.id);
                        }}
                        beiArchivieren={() => archivierenMitRueckgaengig([k])}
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
                                {anzeigeTitel(k)}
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
        titel={
          offen
            ? `${kartentypVon(offen) === "dokument" && offen.datei ? KARTENQUELLEN[offen.quelle] : "Aufgabe"} · ${anzeigeTitel(offen)}`
            : "Karte"
        }
        vorher={nachbarn.vorher ? () => oeffnen(nachbarn.vorher) : undefined}
        nachher={nachbarn.nachher ? () => oeffnen(nachbarn.nachher) : undefined}
        menue={
          offen && !offen.archiviertAm
            ? [
                {
                  titel: "Archivieren",
                  Zeichen: Archive,
                  gefahr: true,
                  aktion: () => setArchivFrage(true),
                },
              ]
            : []
        }
      >
        {offen && (
          <Kartenfenster
            key={offen.id}
            karte={offen}
            startZiel={startZiel ?? null}
            weiter={() => weiterZurNaechsten(offen.id)}
            oeffnen={(id) => oeffnen(id)}
            alsDublette={(vermerk) => {
              aendern(offen.id, {
                verlauf: [...offen.verlauf, { zeitpunkt: new Date().toISOString(), text: vermerk }],
              });
              archivierenMitRueckgaengig([offen]);
              weiterZurNaechsten(offen.id);
            }}
          />
        )}
      </Fenster>
      {archivFrage && offen && (
        <ArchivierenDialog
          art="Karte"
          name={offen.titel}
          hinweis="Für Fehleinträge und Doppelte. Die Karte verschwindet vom Board und lässt sich im Archiv jederzeit zurückholen. Gelöscht wird nichts — auch der Scan im Briefkasten bleibt."
          bestaetigen={() => {
            archivierenMitRueckgaengig([offen]);
            oeffnen(undefined);
          }}
          schliessen={() => setArchivFrage(false)}
        />
      )}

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
  ausgewaehlt,
  beiKlick,
  beiArchivieren,
  beiAnfassen,
  beiLoslassen,
}: {
  karte: Backofficekarte;
  objekt: Objekt | undefined;
  haengt: boolean;
  ausgewaehlt: boolean;
  beiKlick: (e: MouseEvent) => void;
  beiArchivieren: () => void;
  beiAnfassen: () => void;
  beiLoslassen: () => void;
}) {
  // Mobil: langes Drücken öffnet ein kleines Menü (statt Hover-Icon).
  const [menue, setMenue] = useState(false);
  const druck = useRef<{ zeit: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const langGedrueckt = useRef(false);
  const druckEnde = () => {
    if (druck.current) clearTimeout(druck.current.zeit);
    druck.current = null;
  };
  const bild = k.datei?.vorschau && k.datei.typ.startsWith("image/");
  const erledigt = k.checkliste.filter((c) => c.erledigt).length;
  const etikett = etikettVon(k);
  return (
    <li
      draggable
      onDragStart={beiAnfassen}
      onDragEnd={beiLoslassen}
      onPointerDown={(e) => {
        if (e.pointerType !== "touch") return;
        langGedrueckt.current = false;
        druck.current = {
          x: e.clientX,
          y: e.clientY,
          zeit: setTimeout(() => {
            langGedrueckt.current = true;
            setMenue(true);
          }, 500),
        };
      }}
      onPointerMove={(e) => {
        const d = druck.current;
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) druckEnde();
      }}
      onPointerUp={druckEnde}
      onPointerCancel={druckEnde}
      onContextMenu={(e) => langGedrueckt.current && e.preventDefault()}
      className={cn(
        "eintritt group relative overflow-hidden rounded-xl border border-linie bg-flaeche shadow-karte",
        haengt && "opacity-40",
        ausgewaehlt && "ring-2 ring-tinte ring-offset-1",
      )}
    >
      <button
        type="button"
        onClick={beiArchivieren}
        title="Archivieren"
        aria-label={`„${anzeigeTitel(k)}“ archivieren`}
        className="absolute top-1.5 right-1.5 z-10 hidden size-7 items-center justify-center rounded-full bg-flaeche/90 text-grau opacity-0 shadow-karte transition-opacity duration-150 group-hover:opacity-100 hover:text-tinte focus-visible:opacity-100 md:flex"
      >
        <Archive size={13} />
      </button>
      {menue && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center gap-2 bg-flaeche/95"
          onClick={() => setMenue(false)}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenue(false);
              beiArchivieren();
            }}
            className="druckbar flex items-center gap-1.5 rounded-full bg-tinte px-4 py-2 text-[0.72rem] font-semibold text-grund"
          >
            <Archive size={13} />
            Archivieren
          </button>
          <button
            type="button"
            onClick={() => setMenue(false)}
            className="druckbar rounded-full border border-linie-stark px-4 py-2 text-[0.72rem] font-semibold text-tinte"
          >
            Abbrechen
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={(e) => {
          if (langGedrueckt.current) {
            langGedrueckt.current = false;
            return;
          }
          beiKlick(e);
        }}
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
          {anzeigeTitel(k)}
        </span>
        <span className="flex flex-wrap items-center gap-1 px-3 pb-2.5">
          <span
            className="rounded-full border px-2 py-0.5 text-[0.58rem] font-semibold"
            style={{
              background: etikett.grund,
              color: etikett.rahmen,
              borderColor: etikett.gestrichelt ? etikett.rahmen : "transparent",
              borderStyle: etikett.gestrichelt ? "dashed" : "solid",
            }}
            title={etikett.gestrichelt ? "Vorschlag — noch nicht zugeordnet" : undefined}
          >
            {etikett.text}
          </span>
          {objekt && (
            <span className="rounded-full bg-[#E2EFE9] px-2 py-0.5 text-[0.58rem] font-semibold text-[#2D5646]">
              {objekt.kuerzel ?? objekt.strasse}
            </span>
          )}
          {k.gesellschaft ? (
            <span className="text-[0.58rem] text-grau">
              <GesellschaftName id={k.gesellschaft} />
            </span>
          ) : (
            etikett.text !== "Aufgabe" && (
              <span className="text-[0.58rem] font-semibold text-[#9A2727]">
                Gesellschaft fehlt
              </span>
            )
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
/* Karte im Fenster                                                     */
/* ------------------------------------------------------------------ */

/** Dokument oder Aufgabe — je Kartentyp die eigene Ansicht (K2/K3). */
function Kartenfenster({
  karte: k,
  startZiel,
  weiter,
  oeffnen,
  alsDublette,
}: {
  karte: Backofficekarte;
  startZiel: Dokumentziel | null;
  weiter: () => void;
  oeffnen: (id: string) => void;
  alsDublette: (vermerk: string) => void;
}) {
  return kartentypVon(k) === "dokument" && k.datei ? (
    <KarteDokument
      karte={k}
      startZiel={startZiel}
      weiter={weiter}
      oeffnen={oeffnen}
      alsDublette={alsDublette}
    />
  ) : (
    <KarteAufgabe karte={k} oeffnen={oeffnen} />
  );
}
