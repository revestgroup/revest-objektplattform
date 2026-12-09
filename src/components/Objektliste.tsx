/**
 * Die Objektliste — einmal gebaut, zweimal gezeigt.
 *
 * „Ankauf“ und „Projekte“ sind keine zwei Bestände, sondern zwei Sichten auf
 * denselben. Getrennt werden sie allein durch die Stufe: alles vor dem Kauf
 * steht im Ankauf, alles danach in den Projekten. Ein Objekt wandert von
 * selbst hinüber, sobald die Stufe auf „Angekauft“ springt — niemand muss es
 * umziehen, und es kann nicht an zwei Orten gleichzeitig stehen.
 *
 * Die Karte bleibt davon unberührt. Sie liest den ganzen Bestand, weil die
 * Frage „was liegt hier?“ nichts mit der Frage „kaufen wir das?“ zu tun hat.
 *
 * Was sich zwischen beiden Sichten unterscheidet, steht in BEREICHE: die
 * Sortierung, die Stufen im Filter und ob es eine Pipeline gibt. Der Rest ist
 * identisch, damit man sich beim Wechsel nicht neu orientieren muss.
 *
 * Der Ankauf kennt zusätzlich zwei Darstellungen desselben Bestands: das
 * Raster für „welche Objekte haben wir?“ und die Pipeline für „woran hängt
 * es?“. Gefiltert und sortiert wird nur einmal; beide Ansichten bekommen
 * dieselbe Liste.
 *
 * Summen stehen hier bewusst nicht. Wer eine Liste öffnet, will Objekte sehen
 * und nicht erst vier Kacheln wegscrollen; die Zahlen zum Bestand stehen in
 * der Auswertung.
 */
import { useNavigate } from "@tanstack/react-router";
import {
  Archive,
  Columns3,
  Inbox,
  LayoutGrid,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Fenster, Seitenkopf } from "./AppLayout";
import { Eingangsansicht } from "./Eingang";
import type { NeuesDokument } from "./Dokumente";
import { ObjektDetail, ObjektKachel } from "./ObjektDetail";
import { ObjektFormular } from "./ObjektFormular";
import { ObjektPipeline } from "./ObjektPipeline";
import { ArchivierenDialog, Archivliste, useRueckgaengig } from "./Archiv";
import { AbsageDialog, KaufRueckgaengigDialog } from "./Deal";
import { useAuth } from "../lib/auth";
import { useCockpit } from "../lib/cockpitStore";
import {
  STUFEN,
  STUFEN_REIHENFOLGE,
  berechneKennzahlen,
  gekauftSeit,
  istEinzelobjekt,
  kontakteAlsText,
  type Ankaufsstufe,
  type Objekt,
} from "../lib/objekte";
import { useEingang } from "../lib/eingangStore";
import { useObjekte, type ObjektEntwurf } from "../lib/objekteStore";
import { cn } from "../lib/utils";

export type Bereich = "ankauf" | "projekte";

const SORTIERUNGEN = {
  neu: "Zuletzt angelegt",
  preis: "Kaufpreis",
  faktor: "Faktor",
  rendite: "Rendite",
  stufe: "Ankaufsstufe",
  einheiten: "Einheiten",
} as const;

type Sortierung = keyof typeof SORTIERUNGEN;

/** Dieselben Objekte, zwei Fragen: welche haben wir, und woran hängt es. */
/** „eingang“ gibt es nur im Ankauf: Angebote sichten, bevor sie Objekte werden. */
type Ansicht = "liste" | "pipeline" | "eingang";

interface Bereichsangaben {
  titel: string;
  /** Welche Stufen gehören hierher. */
  stufen: Ankaufsstufe[];
  sortierungen: Sortierung[];
  standardSortierung: Sortierung;
  /** Stufenfilter nur dort, wo es mehr als eine Stufe zu filtern gibt. */
  stufenfilter: boolean;
  /** Pipeline nur dort, wo es Stufen zum Verschieben gibt. */
  pipeline: boolean;
  /** Womit der Bereich aufgeht. */
  startAnsicht: Ansicht;
  /**
   * Spalten der Pipeline. Im Ankauf kommt „Gekauft“ als Abschluss dazu —
   * dort liegen aber nur frische Käufe, ältere stehen in den Projekten.
   */
  pipelineStufen: Ankaufsstufe[];
  leer: string;
}

const VOR_DEM_KAUF = STUFEN_REIHENFOLGE.filter((s) => s !== "angekauft");

/** So lange bleibt ein Kauf in der Pipeline-Spalte „Gekauft“ stehen. */
const FRISCH_GEKAUFT_TAGE = 30;

function frischGekauft(o: Objekt, jetzt: number): boolean {
  const seit = gekauftSeit(o);
  return seit !== null && jetzt - new Date(seit).getTime() <= FRISCH_GEKAUFT_TAGE * 86_400_000;
}

const BEREICHE: Record<Bereich, Bereichsangaben> = {
  ankauf: {
    titel: "Ankauf",
    stufen: VOR_DEM_KAUF,
    sortierungen: ["neu", "stufe", "preis", "faktor", "rendite"],
    standardSortierung: "neu",
    stufenfilter: true,
    pipeline: true,
    // Die Pipeline ist Timos Arbeitsfläche im Ankauf, die Liste das Archiv.
    startAnsicht: "pipeline",
    pipelineStufen: STUFEN_REIHENFOLGE,
    leer: "Noch kein Objekt in Prüfung.",
  },
  projekte: {
    titel: "Projekte",
    stufen: ["angekauft"],
    sortierungen: ["neu", "preis", "einheiten", "rendite"],
    standardSortierung: "neu",
    stufenfilter: false,
    // Alle Projekte stehen auf derselben Stufe. Eine Pipeline mit einer Spalte
    // wäre eine Liste mit Rahmen drumherum.
    pipeline: false,
    startAnsicht: "liste",
    pipelineStufen: ["angekauft"],
    leer: "Noch kein Objekt angekauft.",
  },
};

type Modus =
  | { art: "zu" }
  | { art: "detail"; id: string }
  | { art: "bearbeiten"; id: string }
  | { art: "anlegen" };

export function Objektliste({ bereich, oeffne }: { bereich: Bereich; oeffne?: string }) {
  const b = BEREICHE[bereich];
  const {
    objekte,
    objekt,
    archivierte,
    archivieren,
    zurueckholen,
    loeschen,
    bereit,
    anlegen,
    aendern,
    dokumenteAnhaengen,
    teilungSetzen,
  } = useObjekte();
  const { rolle } = useCockpit();
  const zeigeRueckgaengig = useRueckgaengig();
  const [archivAnsicht, setArchivAnsicht] = useState(false);
  const [dialog, setDialog] = useState<"absage" | "archiv" | "rueckgaengig" | null>(null);
  const { nutzer } = useAuth();
  // N15: nur die Geschäftsführung (echte Rolle, nicht der Umschalter im Cockpit).
  const istGf = nutzer?.profilRolle === "gf";

  const [suche, setSuche] = useState("");
  const [stufen, setStufen] = useState<Set<Ankaufsstufe>>(new Set());
  const [stadt, setStadt] = useState<"" | "Ulm" | "Neu-Ulm">("");
  const [sortierung, setSortierung] = useState<Sortierung>(b.standardSortierung);
  const [ansicht, setAnsicht] = useState<Ansicht>(b.startAnsicht);
  const { eingaenge } = useEingang();
  const offenImEingang = eingaenge.filter((e) => e.status === "offen").length;
  // Kommt eine Objekt-ID aus der Adresse — etwa aus einer Aufgabe —, öffnet
  // sich das Detail sofort. Danach ist es normaler Zustand: Zumachen soll
  // nicht die Adresse umschreiben müssen.
  const [modus, setModus] = useState<Modus>(() =>
    oeffne ? { art: "detail", id: oeffne } : { art: "zu" },
  );
  const navigate = useNavigate();

  // Das offene Objekt steht in der Adresse (`?objekt=`): so schließt „Zurück“
  // im Browser das Objekt, Neuladen behält es offen, und ein Link führt direkt
  // hin. Anlegen bleibt ohne Adresse — es gibt noch nichts zu verlinken.
  // `ersetzen` beim Blättern im Fenster: so schließt „Zurück“ das Fenster,
  // statt sich durch jedes angesehene Objekt zurückzuarbeiten.
  function wechsle(neu: Modus, ersetzen = false) {
    setModus(neu);
    const id = neu.art === "detail" || neu.art === "bearbeiten" ? neu.id : undefined;
    if (id !== oeffne) {
      void navigate({
        to: bereich === "ankauf" ? "/ankauf" : "/projekte",
        search: id ? { objekt: id } : {},
        replace: ersetzen,
      });
    }
  }

  // Umgekehrt: ändert sich die Adresse von außen (Zurück, Vor), folgt die Ansicht.
  useEffect(() => {
    setModus((alt) => {
      const offenId = alt.art === "detail" || alt.art === "bearbeiten" ? alt.id : undefined;
      if (oeffne && oeffne !== offenId) return { art: "detail", id: oeffne };
      if (!oeffne && offenId) return { art: "zu" };
      return alt;
    });
  }, [oeffne]);

  // Der Bestand dieses Bereichs. Alles Weitere — Suche, Stadt, Stufe — filtert
  // nur noch darin, damit die Zahl unter der Liste eine ehrliche Bezugsgröße hat.
  const bestand = useMemo(() => {
    const jetzt = Date.now();
    return objekte.filter(
      (o) =>
        b.stufen.includes(o.stufe) ||
        (ansicht === "pipeline" && b.pipelineStufen.includes(o.stufe) && frischGekauft(o, jetzt)),
    );
  }, [objekte, b.stufen, b.pipelineStufen, ansicht]);

  const gewaehlt =
    modus.art === "detail" || modus.art === "bearbeiten" ? (objekt(modus.id) ?? null) : null;
  const archivHier = archivierte.filter(
    (o) => b.stufen.includes(o.stufe) || b.pipelineStufen.includes(o.stufe),
  );

  const liste = useMemo(() => {
    const begriff = suche.trim().toLowerCase();
    const gefiltert = bestand.filter((o) => {
      if (stufen.size > 0 && !stufen.has(o.stufe)) return false;
      if (stadt && o.stadt !== stadt) return false;
      if (!begriff) return true;
      // Auch über die Kontakte: „Albrecht“ findet das Objekt, von dem man nur
      // noch weiß, dass der Makler so hieß.
      return [
        o.kuerzel ?? "",
        o.bezeichnung ?? "",
        o.strasse,
        o.stadtteil,
        o.stadt,
        o.plz,
        o.quelle ?? "",
        kontakteAlsText(o),
      ]
        .join(" ")
        .toLowerCase()
        .includes(begriff);
    });

    const nach = [...gefiltert];
    nach.sort((a, c) => {
      switch (sortierung) {
        case "preis":
          return (c.kaufpreis ?? 0) - (a.kaufpreis ?? 0);
        case "faktor":
          return (berechneKennzahlen(a).faktor ?? 99) - (berechneKennzahlen(c).faktor ?? 99);
        case "rendite":
          return (
            (berechneKennzahlen(c).bruttoMietrendite ?? 0) -
            (berechneKennzahlen(a).bruttoMietrendite ?? 0)
          );
        case "einheiten":
          return (
            (c.einheiten.length || (c.anzahlEinheiten ?? 0)) -
            (a.einheiten.length || (a.anzahlEinheiten ?? 0))
          );
        case "stufe":
          return STUFEN_REIHENFOLGE.indexOf(c.stufe) - STUFEN_REIHENFOLGE.indexOf(a.stufe);
        default:
          return c.angelegtAm.localeCompare(a.angelegtAm);
      }
    });
    return nach;
  }, [bestand, suche, stufen, stadt, sortierung]);

  function speichern(entwurf: ObjektEntwurf, dokumente: NeuesDokument[]) {
    if (modus.art === "bearbeiten") {
      aendern(modus.id, entwurf, "Objektdaten bearbeitet");
      if (dokumente.length > 0) dokumenteAnhaengen(modus.id, dokumente);
      wechsle({ art: "detail", id: modus.id });
      return;
    }
    // Ein direkt angelegtes Projekt braucht ein Kaufdatum — sonst fehlt es in
    // der Pipeline-Spalte „Gekauft“ und in der Übersicht.
    const neu = anlegen(
      entwurf.stufe === "angekauft" && !entwurf.angekauftAm
        ? { ...entwurf, angekauftAm: new Date().toISOString().slice(0, 10) }
        : entwurf,
    );
    if (dokumente.length > 0) dokumenteAnhaengen(neu.id, dokumente);
    wechsle({ art: "detail", id: neu.id });
  }

  // Zwei Dinge gehören in der Pipeline nicht mehr: ein Stufenfilter, der
  // Spalten leer aussehen lässt, und eine Sortierung nach Stufe, die dort
  // keine Wirkung hat.
  function ansichtWechseln(neu: Ansicht) {
    setAnsicht(neu);
    if (neu === "pipeline") {
      setStufen(new Set());
      if (sortierung === "stufe") setSortierung(b.standardSortierung);
    }
  }

  function stufeUmschalten(s: Ankaufsstufe) {
    setStufen((alt) => {
      const neu = new Set(alt);
      if (neu.has(s)) neu.delete(s);
      else neu.add(s);
      return neu;
    });
  }

  const gefiltert = stufen.size > 0 || stadt !== "" || suche.trim() !== "";

  // Blättern im Fenster: die Nachbarn derselben Stufe, in der Reihenfolge der Liste.
  const nachbarn = useMemo(() => {
    if (modus.art !== "detail" || !gewaehlt) return { vorher: null, nachher: null };
    const gleiche = liste.filter((o) => o.stufe === gewaehlt.stufe);
    const i = gleiche.findIndex((o) => o.id === gewaehlt.id);
    return {
      vorher: i > 0 ? gleiche[i - 1].id : null,
      nachher: i >= 0 && i < gleiche.length - 1 ? gleiche[i + 1].id : null,
    };
  }, [modus, gewaehlt, liste]);

  return (
    <>
      <Seitenkopf
        titel={b.titel}
        aktion={
          // Normal entsteht ein Projekt aus dem Ankauf, wenn der Kauf durch ist.
          // Für Bestand, der nie durch die Pipeline lief, lässt es sich auch
          // direkt als Projekt anlegen — das Formular steht dann auf „Gekauft“.
          <button
            type="button"
            onClick={() => wechsle({ art: "anlegen" })}
            className="druckbar flex items-center gap-2 rounded-full bg-tinte px-5 py-3 text-[0.68rem] font-semibold tracking-[0.14em] uppercase text-grund shadow-karte"
          >
            <Plus size={14} strokeWidth={2.25} />
            {bereich === "ankauf" ? "Objekt anlegen" : "Projekt anlegen"}
          </button>
        }
      />

      {/* ----- Filterleiste ----- */}
      <div className="sticky top-0 z-20 border-b border-linie bg-grund/95 backdrop-blur-sm">
        {/* Auf dem Telefon bekommt die Suche eine eigene Zeile. Zusammen mit
            Sortierung und Umschalter blieben sonst vier Zeichen Platz für den
            Straßennamen. */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:flex-nowrap sm:px-6 md:gap-3 md:px-10">
          {ansicht === "eingang" && (
            <p className="min-w-0 flex-1 text-[0.76rem] text-grau-stark">
              Angebote aus Mails und ImmoMetrica — sichten, bevor sie Objekte werden.
            </p>
          )}
          {ansicht !== "eingang" && (
            <label className="relative order-1 w-full min-w-0 sm:order-none sm:flex-1">
              <Search
                size={14}
                strokeWidth={1.75}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grau"
              />
              <input
                type="search"
                value={suche}
                onChange={(e) => setSuche(e.target.value)}
                placeholder="Straße, Stadtteil, Eigentümer, Quelle"
                aria-label="Objekte durchsuchen"
                className="w-full rounded-full border border-linie bg-flaeche py-2.5 pr-4 pl-9 text-[0.8rem] text-tinte placeholder:text-grau focus:border-linie-stark focus:outline-none"
              />
            </label>
          )}

          {/* Die Sortierung ordnet in der Liste das Raster und in der Pipeline
              den Stapel innerhalb der Spalte — nach Stufe zu sortieren ist
              dort aber sinnlos, weil die Spalte schon die Stufe ist. */}
          {ansicht !== "eingang" && (
            <select
              value={sortierung}
              onChange={(e) => setSortierung(e.target.value as Sortierung)}
              aria-label="Sortierung"
              className="order-2 min-w-0 flex-1 border border-linie bg-flaeche px-3 py-2.5 text-[0.76rem] text-tinte focus:border-linie-stark focus:outline-none sm:order-none sm:flex-none sm:shrink md:px-3.5"
            >
              {b.sortierungen
                .filter((s) => !(ansicht === "pipeline" && s === "stufe"))
                .map((s) => (
                  <option key={s} value={s}>
                    {SORTIERUNGEN[s]}
                  </option>
                ))}
            </select>
          )}

          {b.pipeline && (
            <div className="order-3 flex shrink-0 items-center gap-1 rounded-full border border-linie bg-flaeche-hoch p-1 sm:order-none">
              {(
                [
                  { wert: "liste", titel: "Liste", Zeichen: LayoutGrid },
                  { wert: "pipeline", titel: "Pipeline", Zeichen: Columns3 },
                ] as const
              ).map((a) => (
                <button
                  key={a.wert}
                  type="button"
                  onClick={() => ansichtWechseln(a.wert)}
                  aria-pressed={ansicht === a.wert}
                  aria-label={`Ansicht ${a.titel}`}
                  title={a.titel}
                  className={cn(
                    "druckbar flex size-8 items-center justify-center rounded-full",
                    ansicht === a.wert
                      ? "bg-tinte text-grund shadow-karte"
                      : "text-grau-stark hover:text-tinte",
                  )}
                >
                  <a.Zeichen size={14} strokeWidth={1.9} />
                </button>
              ))}
              {bereich === "ankauf" && (
                <button
                  type="button"
                  onClick={() => ansichtWechseln("eingang")}
                  aria-pressed={ansicht === "eingang"}
                  aria-label={`Ansicht Eingang, ${offenImEingang} zu sichten`}
                  title="Eingang"
                  className={cn(
                    "druckbar flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[0.68rem] font-medium",
                    ansicht === "eingang"
                      ? "bg-tinte text-grund shadow-karte"
                      : "text-grau-stark hover:text-tinte",
                  )}
                >
                  <Inbox size={14} strokeWidth={1.9} />
                  Eingang
                  {offenImEingang > 0 && (
                    <span
                      className={cn(
                        "zahl rounded-full px-1.5 text-[0.6rem] font-semibold",
                        ansicht === "eingang" ? "bg-grund text-tinte" : "bg-tinte text-grund",
                      )}
                    >
                      {offenImEingang}
                    </span>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Stadt und Stufe teilen sich eine Reihe. Auf dem Telefon schiebt sie
            sich seitwärts, statt in drei Zeilen die halbe Höhe zu fressen. */}
        {ansicht !== "eingang" && (
          <div className="scroll-reihe flex gap-2 overflow-x-auto px-4 pb-3 sm:px-6 md:flex-wrap md:px-10">
            <div className="flex shrink-0 gap-1 rounded-full border border-linie bg-flaeche-hoch p-1">
              {(["", "Ulm", "Neu-Ulm"] as const).map((s) => (
                <button
                  key={s || "alle"}
                  type="button"
                  onClick={() => setStadt(s)}
                  aria-pressed={stadt === s}
                  className={cn(
                    "druckbar rounded-full px-3 py-1 text-[0.68rem] whitespace-nowrap",
                    stadt === s ? "bg-tinte text-grund shadow-karte" : "text-grau-stark",
                  )}
                >
                  {s || "Beide"}
                </button>
              ))}
            </div>

            {/* In der Pipeline ist die Spalte schon der Stufenfilter. Zwei
              Filter auf dieselbe Eigenschaft würden sich gegenseitig
              widersprechen — leere Spalten, obwohl Objekte da sind. */}
            {b.stufenfilter && ansicht === "liste" && (
              <>
                <span aria-hidden className="my-1 w-px shrink-0 bg-linie" />

                {b.stufen.map((s) => {
                  const aktiv = stufen.has(s);
                  const anzahl = bestand.filter((o) => o.stufe === s).length;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => stufeUmschalten(s)}
                      aria-pressed={aktiv}
                      className={cn(
                        "druckbar flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.68rem] whitespace-nowrap",
                        aktiv
                          ? "border-tinte bg-tinte text-grund"
                          : "border-linie bg-flaeche text-grau-stark",
                      )}
                    >
                      <span
                        aria-hidden
                        className="size-[7px] shrink-0 rounded-full"
                        style={{ background: aktiv ? "#ffffff" : STUFEN[s].farbe }}
                      />
                      {STUFEN[s].titel}
                      <span className="zahl text-[0.6rem] opacity-60">{anzahl}</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}
      </div>

      {/* ----- Bestand ----- */}
      {archivAnsicht ? (
        <div className="py-4">
          <div className="flex items-center justify-between px-4 pb-3 sm:px-6 md:px-10">
            <span className="mini-label">Archiv · {archivHier.length}</span>
            <button
              type="button"
              onClick={() => setArchivAnsicht(false)}
              className="druckbar flex items-center gap-1 rounded-full border border-linie-stark px-3 py-1.5 text-[0.66rem] font-semibold text-tinte"
            >
              <X size={11} /> Archiv schließen
            </button>
          </div>
          <Archivliste
            eintraege={archivHier.map((o) => ({
              id: o.id,
              name: o.bezeichnung?.trim() || o.strasse,
              unterzeile: `${o.strasse}, ${o.stadt} · ${STUFEN[o.stufe].titel}`,
              archiviertAm: o.archiviertAm,
            }))}
            istGf={rolle === "gf"}
            zurueckholen={zurueckholen}
            loeschen={loeschen}
            leer="Nichts archiviert."
          />
        </div>
      ) : ansicht === "eingang" ? (
        <Eingangsansicht oeffneObjekt={(id) => wechsle({ art: "detail", id })} />
      ) : !bereit ? (
        <div className="h-48" />
      ) : liste.length === 0 ? (
        <div className="flex flex-col items-center gap-4 px-6 py-20 text-center">
          <p className="text-[0.85rem] text-grau">
            {gefiltert ? "Kein Objekt passt zu diesen Filtern." : b.leer}
          </p>
          {gefiltert && (
            <button
              type="button"
              onClick={() => {
                setSuche("");
                setStufen(new Set());
                setStadt("");
              }}
              className="druckbar flex items-center gap-2 rounded-full border border-linie-stark px-4 py-2 text-[0.66rem] tracking-[0.14em] uppercase text-tinte"
            >
              <X size={12} strokeWidth={2} />
              Filter zurücksetzen
            </button>
          )}
        </div>
      ) : (
        <>
          {ansicht === "pipeline" ? (
            <ObjektPipeline
              objekte={liste}
              stufen={b.pipelineStufen}
              oeffnen={(id) => wechsle({ art: "detail", id })}
            />
          ) : (
            /* Auf dem Telefon eine Kachel pro Reihe: Straßenname, Preis und
               Frist müssen vollständig lesbar bleiben, nicht nur angedeutet. */
            <ul className="grid grid-cols-1 gap-3 px-4 py-6 sm:grid-cols-2 sm:px-6 md:gap-4 md:px-10 lg:grid-cols-3 xl:grid-cols-4">
              {liste.map((o, i) => (
                <ObjektKachel
                  key={o.id}
                  objekt={o}
                  beiKlick={() => wechsle({ art: "detail", id: o.id })}
                  verzoegerung={Math.min(i, 10) * 24}
                />
              ))}
            </ul>
          )}
          <p className="flex flex-wrap items-center gap-3 border-t border-linie px-4 py-5 text-[0.68rem] text-grau sm:px-6 md:px-10">
            <span>
              {liste.length} {liste.length === 1 ? "Objekt" : "Objekte"}
              {gefiltert && ` von ${bestand.length}`}
            </span>
            {archivHier.length > 0 && (
              <button
                type="button"
                onClick={() => setArchivAnsicht(true)}
                className="druckbar flex items-center gap-1 text-grau underline-offset-2 hover:text-tinte hover:underline"
              >
                <Archive size={11} /> Archiv ({archivHier.length})
              </button>
            )}
          </p>
        </>
      )}

      <Fenster
        menue={
          modus.art === "detail" && gewaehlt && !gewaehlt.archiviertAm
            ? [
                ...(gewaehlt.stufe !== "angekauft" && gewaehlt.stufe !== "abgesagt"
                  ? [{ titel: "Absagen (No Deal)", Zeichen: X, aktion: () => setDialog("absage") }]
                  : []),
                // N16: Teilung bei Einzelobjekten nur als Ausnahme über „…“.
                ...(gewaehlt.stufe === "angekauft" && istEinzelobjekt(gewaehlt) && !gewaehlt.teilung
                  ? [
                      {
                        titel: "Teilung anstoßen (Ausnahme)",
                        Zeichen: Scale,
                        aktion: () =>
                          teilungSetzen(gewaehlt.id, {
                            gestartetAm: new Date().toISOString().slice(0, 10),
                            status: "vorbereitung",
                            notar: gewaehlt.kontakte.find((k) => k.rolle === "notar")?.name ?? null,
                            einheiten: gewaehlt.anzahlEinheiten,
                            erwartetAm: null,
                            notiz: null,
                          }),
                      },
                    ]
                  : []),
                ...(gewaehlt.stufe === "angekauft" && istGf
                  ? [
                      {
                        titel: "Kauf rückgängig machen",
                        Zeichen: Undo2,
                        gefahr: true,
                        aktion: () => setDialog("rueckgaengig"),
                      },
                    ]
                  : []),
                {
                  titel: "Archivieren",
                  Zeichen: Archive,
                  gefahr: true,
                  aktion: () => setDialog("archiv"),
                },
              ]
            : modus.art === "detail" && gewaehlt?.archiviertAm
              ? [
                  {
                    titel: "Aus dem Archiv zurückholen",
                    Zeichen: RotateCcw,
                    aktion: () => zurueckholen(gewaehlt.id),
                  },
                ]
              : undefined
        }
        offen={modus.art !== "zu"}
        schliessen={() => wechsle({ art: "zu" })}
        vorher={
          nachbarn.vorher ? () => wechsle({ art: "detail", id: nachbarn.vorher! }, true) : undefined
        }
        nachher={
          nachbarn.nachher
            ? () => wechsle({ art: "detail", id: nachbarn.nachher! }, true)
            : undefined
        }
        titel={
          modus.art === "anlegen"
            ? bereich === "projekte"
              ? "Projekt anlegen"
              : "Objekt anlegen"
            : modus.art === "bearbeiten"
              ? "Objekt bearbeiten"
              : (gewaehlt?.strasse ?? "Objekt")
        }
      >
        {modus.art === "anlegen" && (
          <ObjektFormular
            startStufe={bereich === "projekte" ? "angekauft" : undefined}
            onSpeichern={speichern}
            onAbbrechen={() => wechsle({ art: "zu" })}
          />
        )}
        {modus.art === "bearbeiten" && gewaehlt && (
          <ObjektFormular
            bestehend={gewaehlt}
            onSpeichern={speichern}
            onAbbrechen={() => wechsle({ art: "detail", id: gewaehlt.id })}
          />
        )}
        {modus.art === "detail" && gewaehlt && (
          <ObjektDetail
            objekt={gewaehlt}
            onBearbeiten={() => wechsle({ art: "bearbeiten", id: gewaehlt.id })}
          />
        )}
        {dialog === "rueckgaengig" && gewaehlt && (
          <KaufRueckgaengigDialog
            objekt={gewaehlt}
            von={nutzer?.name ?? null}
            schliessen={() => setDialog(null)}
          />
        )}
        {dialog === "absage" && gewaehlt && (
          <AbsageDialog objekt={gewaehlt} schliessen={() => setDialog(null)} />
        )}
        {dialog === "archiv" && gewaehlt && (
          <ArchivierenDialog
            art={gewaehlt.stufe === "angekauft" ? "Projekt" : "Objekt"}
            name={gewaehlt.bezeichnung?.trim() || gewaehlt.strasse}
            bestaetigen={() => {
              const id = gewaehlt.id;
              const name = gewaehlt.bezeichnung?.trim() || gewaehlt.strasse;
              archivieren(id);
              wechsle({ art: "zu" });
              zeigeRueckgaengig(`„${name}“ archiviert`, () => zurueckholen(id));
            }}
            schliessen={() => setDialog(null)}
          />
        )}
      </Fenster>
    </>
  );
}
