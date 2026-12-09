/**
 * Bankpaket mit einem Klick (VEREINFACHUNG 11): Liste mit Stand, darunter die
 * Firmenunterlagen der Gesellschaft, „ZIP herunterladen“ mit Deckblatt-PDF.
 * Inhalte kommen aus dem Dateispeicher im Browser (bis S4); was dort nicht
 * liegt, steht auf dem Deckblatt.
 */
import { AlertTriangle, Download, FileText, Lock } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { bankpaketInhalt } from "../lib/bankpaket";
import { useCockpit } from "../lib/cockpitStore";
import { unterlagenSchluessel, vorhandene } from "../lib/dateispeicher";
import { zipBauen } from "../lib/bankpaketDatei";
import { useEinstellungen } from "../lib/einstellungenStore";
import { UNTERLAGENARTEN } from "../lib/gesellschaften";
import { f, type Objekt } from "../lib/objekte";
import { cn } from "../lib/utils";
import { Dialog } from "./Dialog";

export function Bankpaketdialog({
  objekt,
  schliessen,
}: {
  objekt: Objekt;
  schliessen: () => void;
}) {
  const { vorgaben, mfhVorgaben, unterlagen, gesellschaftName } = useEinstellungen();
  const { rolle } = useCockpit();
  const gf = rolle === "gf";
  const paket = useMemo(
    () =>
      bankpaketInhalt(
        objekt,
        vorgaben,
        gf ? unterlagen : [],
        gesellschaftName(objekt.gesellschaft),
        new Date(),
        mfhVorgaben,
      ),
    [objekt, vorgaben, mfhVorgaben, unterlagen, gf, gesellschaftName],
  );
  const [imBrowser, setImBrowser] = useState<Set<string> | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let aktiv = true;
    const schluessel = [
      ...paket.eintraege.flatMap((e) => e.dateien.map((x) => x.datei.id)),
      ...paket.firmen.map((x) => unterlagenSchluessel(x.unterlage.id)),
    ];
    void vorhandene(schluessel).then((s) => aktiv && setImBrowser(s));
    return () => {
      aktiv = false;
    };
  }, [paket]);

  async function herunterladen() {
    setLaeuft(true);
    setFehler(null);
    try {
      const blob = await zipBauen(paket, imBrowser ?? new Set());
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${paket.name}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "ZIP konnte nicht erstellt werden.");
    } finally {
      setLaeuft(false);
    }
  }

  const dabei = paket.eintraege.filter((e) => e.datei && imBrowser?.has(e.datei.id)).length;

  return (
    <Dialog
      titel="Bankpaket"
      unterzeile={`${objekt.strasse}, ${objekt.stadt} · ZIP mit Deckblatt, Basis-Unterlagen und Firmenunterlagen`}
      schliessen={schliessen}
    >
      <div className="mini-label">Basis-Unterlagen</div>
      <ul className="mt-2 divide-y divide-linie overflow-hidden rounded-xl border border-linie">
        {paket.eintraege.map((e) => {
          const da = !!e.datei && !!imBrowser?.has(e.datei.id);
          return (
            <li key={e.id} className="flex items-center gap-2.5 px-3 py-2 text-[0.74rem]">
              <span className="zahl w-5 shrink-0 text-grau">{String(e.nr).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-tinte">{e.titel}</span>
                <span className="block truncate text-[0.64rem] text-grau">
                  {e.dateien.length > 1
                    ? `${e.dateien.length} Dateien · ${e.dateien.map((x) => x.zipName).join(", ")}`
                    : (e.zipName ?? (e.status === "entfaellt" ? "entfällt" : "keine Datei"))}
                  {e.datei &&
                    imBrowser &&
                    !da &&
                    " · Inhalt nicht im Browser, kommt nicht ins Paket"}
                </span>
                {e.hinweis && (
                  <span className="flex items-center gap-1 text-[0.64rem] font-semibold text-[#9A2727]">
                    <AlertTriangle size={10} /> {e.hinweis}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[0.6rem] font-semibold",
                  da
                    ? "bg-[#DBF2E6] text-[#0C5E3A]"
                    : e.datei
                      ? "bg-[#FCEFD7] text-[#8A600C]"
                      : e.status === "entfaellt"
                        ? "bg-flaeche-hoch text-grau"
                        : "bg-[#FBE2E2] text-[#9A2727]",
                )}
              >
                {da
                  ? "im Paket"
                  : e.datei
                    ? "ohne Inhalt"
                    : e.status === "entfaellt"
                      ? "entfällt"
                      : "fehlt"}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 mini-label">
        Firmenunterlagen · {gesellschaftName(objekt.gesellschaft) || "keine Gesellschaft gewählt"}
      </div>
      {!gf ? (
        <p className="mt-2 flex items-center gap-1.5 text-[0.7rem] text-grau">
          <Lock size={11} /> Firmenunterlagen legt nur die Geschäftsführung dazu.
        </p>
      ) : paket.firmen.length === 0 ? (
        <p className="mt-2 text-[0.7rem] text-grau">
          Keine hinterlegt — in den Einstellungen unter „Gesellschaften“ einmal ablegen.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-linie overflow-hidden rounded-xl border border-linie">
          {paket.firmen.map((x) => (
            <li key={x.unterlage.id} className="flex items-center gap-2.5 px-3 py-2 text-[0.74rem]">
              <FileText size={13} className="shrink-0 text-grau" />
              <span className="min-w-0 flex-1 truncate text-tinte">
                {UNTERLAGENARTEN[x.unterlage.art]}
                {x.unterlage.standAm && (
                  <span className="text-grau"> · Stand {f.datum(x.unterlage.standAm)}</span>
                )}
              </span>
              {x.veraltet && (
                <span className="shrink-0 rounded-full bg-[#FCEFD7] px-2 py-0.5 text-[0.6rem] font-semibold text-[#8A600C]">
                  veraltet
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {fehler && <p className="mt-3 text-[0.72rem] text-[#9A2727]">{fehler}</p>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-linie pt-5">
        <span className="text-[0.68rem] text-grau">
          {dabei} von {paket.eintraege.length} Unterlagen im Paket
          {paket.fehlend.length > 0 && ` · ${paket.fehlend.length} fehlen (rot auf dem Deckblatt)`}
        </span>
        <button
          type="button"
          onClick={() => void herunterladen()}
          disabled={laeuft || imBrowser === null}
          className="druckbar flex items-center gap-1.5 rounded-full bg-tinte px-4 py-2.5 text-[0.66rem] font-semibold tracking-[0.1em] uppercase text-grund disabled:opacity-40"
        >
          <Download size={12} />
          {laeuft ? "Wird gepackt …" : "ZIP herunterladen"}
        </button>
      </div>
    </Dialog>
  );
}
