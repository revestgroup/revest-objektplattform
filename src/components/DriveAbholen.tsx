/**
 * Scan-Eingang (Auftrag Drive, D2) im Backoffice-Kopf: „Zuletzt abgeholt: vor
 * 2 Min.“ und „Jetzt abholen“. Schaut jede Minute nach dem letzten Lauf des
 * Zeitjobs; kam etwas Neues, holt es Karten und Briefkasten nach. Fehler des
 * Laufs (Rechte, Netz) erscheinen als Meldung — nie still.
 */
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAufgaben } from "../lib/aufgabenStore";
import { useBriefkasten } from "../lib/briefkastenStore";
import {
  DRIVE_MOEGLICH,
  jetztAbholen,
  letzterLauf,
  vorWieviel,
  type DriveLauf,
} from "../lib/db/drive";
import { fehlertext, meldung } from "../lib/db/meldungen";
import { useEinstellungen } from "../lib/einstellungenStore";
import { cn } from "../lib/utils";

const TAKT_MS = 60_000;

export function DriveAbholen() {
  const { gesellschaften } = useEinstellungen();
  const { nachladen: kartenNachladen } = useAufgaben();
  const { nachladen: briefkastenNachladen } = useBriefkasten();
  const [lauf, setLauf] = useState<DriveLauf | null>(null);
  const [holt, setHolt] = useState(false);
  const [, setTick] = useState(0);
  const gesehen = useRef<string | null>(null);
  const verknuepft = gesellschaften.some((g) => g.aktiv && g.posteingangOrdnerId);

  const nachladen = useRef(async () => {});
  nachladen.current = async () => {
    await Promise.all([kartenNachladen(), briefkastenNachladen()]);
  };

  const pruefen = useCallback(async () => {
    const l = await letzterLauf();
    setLauf(l);
    if (!l || !l.beendetAm || gesehen.current === l.id) return;
    const erstes = gesehen.current === null;
    gesehen.current = l.id;
    if (l.fehler && !erstes) meldung(`Scan-Eingang nicht erreichbar — ${l.fehler}`);
    if (l.neu > 0 && !erstes) await nachladen.current();
  }, []);

  useEffect(() => {
    if (!DRIVE_MOEGLICH || !verknuepft) return;
    void pruefen().then(() => nachladen.current());
    const t = setInterval(() => {
      void pruefen();
      setTick((x) => x + 1);
    }, TAKT_MS);
    return () => clearInterval(t);
  }, [verknuepft, pruefen]);

  if (!DRIVE_MOEGLICH || !verknuepft) return null;

  async function abholen() {
    setHolt(true);
    try {
      const r = await jetztAbholen();
      await nachladen.current();
      if (r.uebersprungen) meldung("Scan-Eingang: Es läuft gerade schon eine Abholung.", "hinweis");
      else
        meldung(
          r.neu ? `Scan-Eingang: ${r.neu} neu abgeholt.` : "Scan-Eingang: nichts Neues.",
          "hinweis",
        );
    } catch (e) {
      meldung(`Scan-Eingang nicht erreichbar — ${fehlertext(e)}`);
    } finally {
      setHolt(false);
      void pruefen();
    }
  }

  const fehler = lauf?.fehler;
  return (
    <span
      className={cn(
        "flex h-8 items-center gap-1.5 rounded-full border px-1 pl-3 text-[0.64rem]",
        fehler ? "border-[#e8b4b4] bg-[#fbeeee] text-[#9A2727]" : "border-linie text-grau-stark",
      )}
      title={
        fehler ? `Letzter Lauf: ${fehler}` : "Scans aus 00 Scan-Eingang (Drive), alle 3 Minuten"
      }
    >
      {fehler
        ? "Scan-Eingang: Fehler"
        : lauf
          ? `Zuletzt abgeholt: ${vorWieviel(lauf.beendetAm ?? lauf.gestartetAm)}`
          : "Noch nicht abgeholt"}
      <button
        type="button"
        onClick={() => void abholen()}
        disabled={holt}
        className="druckbar flex h-6 items-center gap-1 rounded-full bg-flaeche-hoch px-2.5 font-semibold text-tinte disabled:opacity-60"
      >
        <RefreshCw size={11} className={cn(holt && "animate-spin")} />
        Jetzt abholen
      </button>
    </span>
  );
}
