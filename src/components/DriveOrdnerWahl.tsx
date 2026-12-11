/**
 * Drive-Ordner wählen (Auftrag Drive, D1/D3) — über das Dienstkonto, also nur
 * Ablagen, die es sieht. Zwei Wege: Link einfügen oder im Baum klicken.
 * Gespeichert wird immer die Ordner-ID, nie der Name (Umbenennen ist erlaubt).
 * Gesperrte Ordner (ordner_sperren) zeigt die Edge Function gar nicht erst.
 */
import { ChevronRight, FolderClosed, HardDrive, Link2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Dialog } from "./Dialog";
import { driveAblagen, driveOrdner, driveOrdnerInfo, type DriveOrdner } from "../lib/db/drive";
import { fehlertext } from "../lib/db/meldungen";
import { cn } from "../lib/utils";

export interface GewaehlterOrdner {
  id: string;
  name: string;
  /** Pfad ab dem Startordner, z. B. „01_Eingangsrechnungen/2026“. */
  pfad: string;
}

/** Namen bekannter Ordner-IDs — einmal je Sitzung nachgeschlagen. */
const NAMEN = new Map<string, Promise<string | null>>();
export function ordnerName(id: string): Promise<string | null> {
  if (!NAMEN.has(id))
    NAMEN.set(
      id,
      driveOrdnerInfo(id)
        .then((i) => i.name ?? i.ablage ?? null)
        .catch(() => null),
    );
  return NAMEN.get(id)!;
}

export function useOrdnerName(id: string | null): string | null | undefined {
  const [name, setName] = useState<{ id: string; name: string | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let lebt = true;
    void ordnerName(id).then((n) => lebt && setName({ id, name: n }));
    return () => {
      lebt = false;
    };
  }, [id]);
  if (!id) return null;
  return name?.id === id ? name.name : undefined;
}

/**
 * Baum-Auswahl. Ohne `start` beginnt sie bei den geteilten Ablagen; mit `start`
 * (z. B. Stamm der Firmen-Ablage) nur darunter — höher geht es dann nicht.
 */
export function DriveOrdnerPicker({
  titel,
  start,
  gesellschaftId,
  waehlen,
  schliessen,
}: {
  titel: string;
  start?: DriveOrdner | null;
  gesellschaftId: string | null;
  waehlen: (o: GewaehlterOrdner) => void;
  schliessen: () => void;
}) {
  const [weg, setWeg] = useState<DriveOrdner[]>(start ? [start] : []);
  const [liste, setListe] = useState<DriveOrdner[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const hier = weg.at(-1) ?? null;

  useEffect(() => {
    let lebt = true;
    setListe(null);
    setFehler(null);
    (hier ? driveOrdner(hier.id, gesellschaftId).then((r) => r.unterordner) : driveAblagen())
      .then((l) => lebt && setListe(l))
      .catch((e: unknown) => lebt && setFehler(fehlertext(e)));
    return () => {
      lebt = false;
    };
  }, [hier, gesellschaftId]);

  const pfad = weg
    .slice(start ? 1 : 0)
    .map((o) => o.name)
    .join("/");

  return (
    <Dialog
      titel={titel}
      unterzeile="Ordner in Drive — gespeichert wird die Ordner-ID."
      schliessen={schliessen}
    >
      <div className="flex flex-col gap-3">
        <nav className="flex flex-wrap items-center gap-1 text-[0.72rem] text-grau-stark">
          {!start && (
            <button type="button" onClick={() => setWeg([])} className="hover:text-tinte">
              Ablagen
            </button>
          )}
          {weg.map((o, i) => (
            <span key={o.id} className="flex items-center gap-1">
              {(i > 0 || !start) && <ChevronRight size={11} />}
              <button
                type="button"
                onClick={() => setWeg(weg.slice(0, i + 1))}
                className={cn(
                  "hover:text-tinte",
                  i === weg.length - 1 && "font-semibold text-tinte",
                )}
              >
                {o.name}
              </button>
            </span>
          ))}
        </nav>
        <div className="max-h-[50vh] min-h-[12rem] overflow-auto rounded-xl border border-linie">
          {fehler ? (
            <p className="p-4 text-[0.74rem] text-[#9A2727]">{fehler}</p>
          ) : !liste ? (
            <p className="p-4 text-[0.74rem] text-grau">Lädt …</p>
          ) : liste.length === 0 ? (
            <p className="p-4 text-[0.74rem] text-grau">Keine Unterordner.</p>
          ) : (
            <ul className="divide-y divide-linie">
              {liste.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setWeg([...weg, o])}
                    className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[0.78rem] text-tinte hover:bg-flaeche-hoch"
                  >
                    {hier ? (
                      <FolderClosed size={14} className="text-grau" />
                    ) : (
                      <HardDrive size={14} className="text-grau" />
                    )}
                    <span className="flex-1 truncate">{o.name}</span>
                    <ChevronRight size={12} className="text-grau" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-[0.7rem] text-grau">
            {hier ? hier.name : "Erst eine Ablage öffnen"}
          </span>
          <button
            type="button"
            disabled={!hier}
            onClick={() => hier && waehlen({ id: hier.id, name: hier.name, pfad })}
            className="druckbar h-10 shrink-0 rounded-full bg-tinte px-5 text-[0.76rem] font-semibold text-grund disabled:opacity-40"
          >
            Diesen Ordner nehmen
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * Feld in den Einstellungen: zeigt den verknüpften Ordner (Name aus Drive),
 * „Wählen“ öffnet den Baum, ein eingefügter Link wird geprüft.
 */
export function DriveOrdnerFeld({
  titel,
  wert,
  setzen,
  gesellschaftId,
  unter,
  vorschlag,
}: {
  titel: string;
  wert: string | null;
  setzen: (id: string | null) => void;
  gesellschaftId: string | null;
  /** Startordner für den Baum und Ort für den Vorschlag (z. B. die Firmen-Ablage). */
  unter?: string | null;
  /** Vorschlag: genau ein Unterordner von `unter`, dessen Name hierzu passt. */
  vorschlag?: (name: string) => boolean;
}) {
  const name = useOrdnerName(wert);
  const startName = useOrdnerName(unter ?? null);
  const [kandidat, setKandidat] = useState<DriveOrdner | null>(null);
  useEffect(() => {
    if (wert || !unter || !vorschlag) return;
    let lebt = true;
    driveOrdner(unter, gesellschaftId)
      .then((r) => {
        const t = r.unterordner.filter((o) => vorschlag(o.name));
        if (lebt) setKandidat(t.length === 1 ? t[0] : null);
      })
      .catch(() => lebt && setKandidat(null));
    return () => {
      lebt = false;
    };
  }, [wert, unter, vorschlag, gesellschaftId]);
  const [picker, setPicker] = useState(false);
  const [link, setLink] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [prueft, setPrueft] = useState(false);

  async function linkNehmen() {
    const l = link.trim();
    if (!l) return;
    setPrueft(true);
    setFehler(null);
    try {
      const i = await driveOrdnerInfo(l);
      NAMEN.set(i.id, Promise.resolve(i.name ?? i.ablage));
      setzen(i.id);
      setLink("");
    } catch (e) {
      setFehler(fehlertext(e));
    } finally {
      setPrueft(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[0.58rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
        {titel}
      </span>
      {wert ? (
        <span className="flex h-9 items-center gap-1.5 rounded-xl border border-linie bg-flaeche pr-1 pl-3 text-[0.76rem]">
          <FolderClosed size={13} className="shrink-0 text-grau" />
          <a
            href={`https://drive.google.com/drive/folders/${wert}`}
            target="_blank"
            rel="noreferrer"
            className="min-w-0 flex-1 truncate text-tinte hover:underline"
            title={wert}
          >
            {name === undefined ? "…" : (name ?? "nicht erreichbar — Rechte prüfen")}
          </a>
          <button
            type="button"
            onClick={() => setzen(null)}
            aria-label={`${titel} lösen`}
            className="druckbar flex size-7 items-center justify-center rounded-full text-grau hover:text-tinte"
          >
            <X size={12} />
          </button>
        </span>
      ) : (
        <span className="flex h-9 items-center gap-1 rounded-xl border border-dashed border-linie-stark pr-1 pl-2.5">
          <Link2 size={12} className="shrink-0 text-grau" />
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onBlur={() => void linkNehmen()}
            onKeyDown={(e) => e.key === "Enter" && void linkNehmen()}
            placeholder={prueft ? "prüft …" : "Link einfügen"}
            aria-label={`${titel}: Drive-Link`}
            className="min-w-0 flex-1 bg-transparent text-[0.74rem] text-tinte placeholder:text-grau focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setPicker(true)}
            className="druckbar h-7 shrink-0 rounded-full bg-flaeche-hoch px-2.5 text-[0.66rem] font-semibold text-tinte"
          >
            Wählen
          </button>
        </span>
      )}
      {!wert && kandidat && (
        <button
          type="button"
          onClick={() => {
            NAMEN.set(kandidat.id, Promise.resolve(kandidat.name));
            setzen(kandidat.id);
          }}
          className="w-fit text-left text-[0.64rem] text-grau-stark underline-offset-2 hover:text-tinte hover:underline"
        >
          Vorschlag: {kandidat.name} übernehmen
        </button>
      )}
      {fehler && <span className="text-[0.64rem] text-[#9A2727]">{fehler}</span>}
      {picker && (
        <DriveOrdnerPicker
          titel={titel}
          start={unter ? { id: unter, name: startName ?? "Firmen-Ablage" } : null}
          gesellschaftId={gesellschaftId}
          schliessen={() => setPicker(false)}
          waehlen={(o) => {
            NAMEN.set(o.id, Promise.resolve(o.name));
            setzen(o.id);
            setPicker(false);
          }}
        />
      )}
    </div>
  );
}
