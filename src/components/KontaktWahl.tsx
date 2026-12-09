/**
 * N18 · Kontakte am Objekt immer aus dem zentralen Register.
 *
 * `KontaktSuche`: Suchfeld über das Register (Name, Firma, Telefon, Mail).
 * Auswahl → Verknüpfung mit Rolle. Kein Treffer → „Neu anlegen: ‚Müller‘“
 * öffnet ein kleines Formular; gespeichert wird im Register und sofort
 * verknüpft. Vorher Dublettenprüfung („Meinst du …?“).
 *
 * `KontaktChip`: Initialen, Name, Rolle. Klick öffnet die zentrale
 * Kontaktkarte, die Rolle ist am Chip änderbar, „×“ löst nur die Verknüpfung.
 *
 * Überall gleich: Übersicht, Übergabe (Verkäufer/Käufer/Hausverwaltung), Verkauf (Käufer).
 */
import { useNavigate } from "@tanstack/react-router";
import { Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import {
  ANREDEN,
  anzeigename,
  istDerselbe,
  nameAusTeilen,
  neuerDatensatz,
  sucheKontakte,
  type Anrede,
  type Kontaktdatensatz,
  type Kontakttyp,
} from "../lib/kontakte";
import {
  KONTAKTROLLEN,
  KONTAKTROLLEN_REIHENFOLGE,
  type Kontakt,
  type Kontaktrolle,
  type Objekt,
} from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";

/** „Eigentümer“ ist im Ankauf zugleich der Verkäufer — eine Rolle, zwei Namen. */
export function rollenTitel(r: Kontaktrolle): string {
  return r === "eigentuemer" ? "Eigentümer / Verkäufer" : KONTAKTROLLEN[r];
}

export function initialen(name: string): string {
  const teile = name
    .replace(/^(Herr|Frau)\s+/i, "")
    .split(/[\s,]+/)
    .filter((w) => /^\p{L}/u.test(w));
  return ((teile[0]?.[0] ?? "") + (teile[1]?.[0] ?? "")).toUpperCase() || "?";
}

const feld =
  "h-8 w-full min-w-0 rounded-xl border border-linie bg-grund px-2.5 text-[0.76rem] text-tinte focus:border-linie-stark focus:outline-none";

/* ------------------------------------------------------------------ */
/* Chip                                                                 */
/* ------------------------------------------------------------------ */

export function KontaktChip({
  objekt,
  kontakt,
  rolleAenderbar = true,
  loesbar = true,
}: {
  objekt: Objekt;
  kontakt: Kontakt;
  rolleAenderbar?: boolean;
  loesbar?: boolean;
}) {
  const { kontaktRolleSetzen, kontaktLoesen } = useObjekte();
  const navigate = useNavigate();
  const titel = [kontakt.name, kontakt.telefon, kontakt.email].filter(Boolean).join(" · ");

  return (
    <span className="flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-linie bg-grund py-0.5 pr-1 pl-0.5">
      <button
        type="button"
        onClick={() =>
          kontakt.kontaktId &&
          void navigate({ to: "/kontakte", search: { kontakt: kontakt.kontaktId } as never })
        }
        disabled={!kontakt.kontaktId}
        title={kontakt.kontaktId ? `${titel} — Kontaktkarte öffnen` : titel}
        className="druckbar flex min-w-0 items-center gap-1.5 text-left"
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-flaeche-hoch text-[0.58rem] font-semibold text-grau-stark">
          {initialen(kontakt.name)}
        </span>
        <span className="min-w-0 truncate text-[0.74rem] font-medium text-tinte">
          {kontakt.name}
        </span>
      </button>
      {rolleAenderbar ? (
        <select
          value={kontakt.rolle}
          onChange={(e) =>
            kontaktRolleSetzen(objekt.id, kontakt.id, e.target.value as Kontaktrolle)
          }
          aria-label={`Rolle von ${kontakt.name}`}
          className="h-6 max-w-[9rem] shrink-0 cursor-pointer appearance-none rounded-full bg-transparent px-1.5 text-[0.62rem] text-grau hover:bg-flaeche-hoch focus:outline-none"
        >
          {KONTAKTROLLEN_REIHENFOLGE.map((r) => (
            <option key={r} value={r}>
              {rollenTitel(r)}
            </option>
          ))}
        </select>
      ) : (
        <span className="shrink-0 px-1 text-[0.62rem] text-grau">{rollenTitel(kontakt.rolle)}</span>
      )}
      {loesbar && (
        <button
          type="button"
          onClick={() => kontaktLoesen(objekt.id, kontakt.id)}
          aria-label={`${kontakt.name} vom Objekt lösen`}
          title="Verknüpfung lösen — der Kontakt bleibt im Register"
          className="druckbar flex size-5 shrink-0 items-center justify-center rounded-full text-grau hover:bg-flaeche-hoch hover:text-tinte"
        >
          <X size={11} />
        </button>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Suche + Neu anlegen                                                  */
/* ------------------------------------------------------------------ */

export function KontaktSuche({
  objekt,
  rolle: startRolle,
  rollen,
  einheitId = null,
  schliessen,
  fertig,
}: {
  objekt: Objekt;
  rolle: Kontaktrolle;
  /** Mehr als eine: Rolle vorher wählbar (Übersicht). Eine: fest (Übergabe, Verkauf). */
  rollen?: Kontaktrolle[];
  einheitId?: string | null;
  schliessen: () => void;
  /** Nach dem Verknüpfen, mit dem Register-Datensatz. */
  fertig?: (k: Kontaktdatensatz) => void;
}) {
  const { register, kategorien, kontaktVerknuepfen, kontaktAnlegenUndVerknuepfen } = useObjekte();
  const [rolle, setRolle] = useState<Kontaktrolle>(startRolle);
  const [suche, setSuche] = useState("");
  const [neu, setNeu] = useState(false);

  const schonDa = useMemo(
    () => new Set(objekt.kontakte.filter((k) => k.rolle === rolle).map((k) => k.kontaktId)),
    [objekt.kontakte, rolle],
  );
  const treffer = useMemo(
    () =>
      sucheKontakte(
        register.filter((r) => !r.archiviertAm),
        suche,
      )
        .filter((r) => !schonDa.has(r.id))
        .slice(0, 6),
    [register, suche, schonDa],
  );

  function waehlen(k: Kontaktdatensatz) {
    kontaktVerknuepfen(objekt.id, k.id, rolle, einheitId);
    fertig?.(k);
    schliessen();
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-linie bg-flaeche p-3">
      {rollen && rollen.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {rollen.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRolle(r)}
              aria-pressed={rolle === r}
              style={
                rolle === r
                  ? { background: "#10131A", color: "#FFFFFF", borderColor: "#10131A" }
                  : undefined
              }
              className="druckbar rounded-full border border-linie bg-grund px-2.5 py-0.5 text-[0.64rem] text-grau-stark"
            >
              {rollenTitel(r)}
            </button>
          ))}
        </div>
      )}

      {!neu && (
        <>
          <div className="relative flex items-center gap-1.5">
            <Search size={12} className="pointer-events-none absolute left-2.5 text-grau" />
            <input
              autoFocus
              value={suche}
              onChange={(e) => setSuche(e.target.value)}
              placeholder="Im Kontaktregister suchen: Name, Firma, Telefon, Mail"
              aria-label="Kontakt suchen"
              className={cn(feld, "pl-7")}
            />
            <button
              type="button"
              onClick={schliessen}
              aria-label="Abbrechen"
              className="druckbar p-1 text-grau hover:text-tinte"
            >
              <X size={14} />
            </button>
          </div>
          {suche.trim().length >= 2 && (
            <ul className="overflow-hidden rounded-xl border border-linie bg-grund">
              {treffer.map((t) => (
                <li key={t.id} className="border-b border-linie last:border-b-0">
                  <button
                    type="button"
                    onClick={() => waehlen(t)}
                    className="druckbar flex w-full items-baseline gap-2 px-3 py-1.5 text-left hover:bg-flaeche"
                  >
                    <span className="truncate text-[0.76rem] text-tinte">{anzeigename(t)}</span>
                    {t.firma && t.name && (
                      <span className="truncate text-[0.64rem] text-grau">{t.firma}</span>
                    )}
                    <span className="ml-auto truncate text-[0.64rem] text-grau">
                      {t.telefon ?? t.email ?? ""}
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setNeu(true)}
                  className="druckbar flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-[0.74rem] font-semibold text-tinte hover:bg-flaeche"
                >
                  <Plus size={12} /> Neu anlegen: „{suche.trim()}“
                </button>
              </li>
            </ul>
          )}
        </>
      )}

      {neu && (
        <NeuerKontakt
          start={suche.trim()}
          register={register}
          kategorien={kategorien.map((k) => k.titel)}
          abbrechen={() => setNeu(false)}
          vorhandenWaehlen={waehlen}
          speichern={(d) => {
            kontaktAnlegenUndVerknuepfen(objekt.id, d, rolle, einheitId);
            fertig?.(d);
            schliessen();
          }}
        />
      )}
    </div>
  );
}

/** Kleines Formular direkt unter der Suche — legt im Register an. */
function NeuerKontakt({
  start,
  register,
  kategorien,
  abbrechen,
  vorhandenWaehlen,
  speichern,
}: {
  start: string;
  register: Kontaktdatensatz[];
  kategorien: string[];
  abbrechen: () => void;
  vorhandenWaehlen: (k: Kontaktdatensatz) => void;
  speichern: (k: Kontaktdatensatz) => void;
}) {
  // Firmenwort im Suchbegriff → gleich als Firma.
  const firmaVermutet =
    /\b(gmbh|ag|kg|partner|immobilien|verwaltung|bank|notariat|kanzlei)\b/i.test(start);
  const teile = start.split(/\s+/).filter(Boolean);
  const [typ, setTyp] = useState<Kontakttyp>(firmaVermutet ? "firma" : "person");
  const [anrede, setAnrede] = useState<Anrede>("ohne");
  const [vorname, setVorname] = useState(teile.length > 1 ? teile.slice(0, -1).join(" ") : "");
  const [nachname, setNachname] = useState(teile.length > 1 ? teile.at(-1)! : start);
  const [firma, setFirma] = useState(firmaVermutet ? start : "");
  const [telefon, setTelefon] = useState("");
  const [email, setEmail] = useState("");
  const [kategorie, setKategorie] = useState("");
  const [dubletteGeprueft, setDubletteGeprueft] = useState(false);

  const name =
    typ === "firma"
      ? ""
      : nameAusTeilen({ anrede, vorname: vorname || null, nachname: nachname || null });
  const anzeige = typ === "firma" ? firma.trim() : name;
  const dublette = register.find(
    (r) =>
      !r.archiviertAm &&
      istDerselbe(r, { name: anzeige, telefon: telefon || null, email: email || null }),
  );

  function anlegen() {
    if (!anzeige) return;
    if (dublette && !dubletteGeprueft) {
      setDubletteGeprueft(true);
      return;
    }
    speichern(
      neuerDatensatz({
        typ,
        anrede: typ === "person" ? anrede : null,
        vorname: typ === "person" ? vorname.trim() || null : null,
        nachname: typ === "person" ? nachname.trim() || null : null,
        name: typ === "person" ? name : "",
        firma: typ === "firma" ? firma.trim() : null,
        telefon: telefon.trim() || null,
        email: email.trim() || null,
        kategorien: kategorie ? [kategorie] : [],
        quelle: "Objekt",
      }),
    );
  }

  const beschriftung = "mb-0.5 block text-[0.58rem] tracking-[0.12em] uppercase text-grau";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex rounded-full bg-flaeche-hoch p-0.5 text-[0.66rem] font-semibold">
        {(["person", "firma"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTyp(t)}
            aria-pressed={typ === t}
            className={cn(
              "druckbar flex-1 rounded-full px-3 py-1",
              typ === t ? "bg-grund text-tinte shadow-sm" : "text-grau",
            )}
          >
            {t === "person" ? "Person" : "Firma"}
          </button>
        ))}
      </div>
      {typ === "person" ? (
        <div className="grid grid-cols-[6rem_1fr_1fr] gap-2">
          <label>
            <span className={beschriftung}>Anrede</span>
            <select
              value={anrede}
              onChange={(e) => setAnrede(e.target.value as Anrede)}
              className={feld}
            >
              {(Object.keys(ANREDEN) as Anrede[]).map((a) => (
                <option key={a} value={a}>
                  {a === "ohne" ? "—" : ANREDEN[a]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={beschriftung}>Vorname</span>
            <input value={vorname} onChange={(e) => setVorname(e.target.value)} className={feld} />
          </label>
          <label>
            <span className={beschriftung}>Nachname</span>
            <input
              autoFocus
              value={nachname}
              onChange={(e) => setNachname(e.target.value)}
              className={feld}
            />
          </label>
        </div>
      ) : (
        <label>
          <span className={beschriftung}>Firma</span>
          <input
            autoFocus
            value={firma}
            onChange={(e) => setFirma(e.target.value)}
            className={feld}
          />
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={beschriftung}>Telefon</span>
          <input value={telefon} onChange={(e) => setTelefon(e.target.value)} className={feld} />
        </label>
        <label>
          <span className={beschriftung}>E-Mail</span>
          <input value={email} onChange={(e) => setEmail(e.target.value)} className={feld} />
        </label>
      </div>
      <label>
        <span className={beschriftung}>Kategorie</span>
        <select value={kategorie} onChange={(e) => setKategorie(e.target.value)} className={feld}>
          <option value="">—</option>
          {kategorien.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>

      {dublette && dubletteGeprueft && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-flaeche-hoch px-3 py-2 text-[0.72rem] text-grau-stark">
          Meinst du {anzeigename(dublette)}
          {dublette.firma && dublette.name ? ` (${dublette.firma})` : ""}?
          <button
            type="button"
            onClick={() => vorhandenWaehlen(dublette)}
            className="druckbar rounded-full bg-tinte px-2.5 py-1 text-[0.64rem] font-semibold text-grund"
          >
            Ja, verknüpfen
          </button>
          <button
            type="button"
            onClick={anlegen}
            className="druckbar text-[0.64rem] text-grau underline-offset-2 hover:underline"
          >
            Nein, neu anlegen
          </button>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={abbrechen}
          className="druckbar px-3 py-1.5 text-[0.68rem] text-grau hover:text-tinte"
        >
          Zurück zur Suche
        </button>
        <button
          type="button"
          onClick={anlegen}
          disabled={!anzeige}
          className="druckbar rounded-full bg-tinte px-3.5 py-1.5 text-[0.68rem] font-semibold text-grund disabled:opacity-30"
        >
          Im Register anlegen und verknüpfen
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kontakte am Objekt als Chips (Übersicht Ankauf und Projekt)          */
/* ------------------------------------------------------------------ */

/** Reihenfolge der Chips: wen man zuerst anruft. */
const FOLGE = KONTAKTROLLEN_REIHENFOLGE;

export function KontaktChips({ objekt }: { objekt: Objekt }) {
  const [suche, setSuche] = useState(false);
  const kontakte = [...objekt.kontakte]
    .filter((k) => k.name.trim() !== "")
    .sort((a, b) => FOLGE.indexOf(a.rolle) - FOLGE.indexOf(b.rolle));
  const projekt = objekt.stufe === "angekauft";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {kontakte.map((k) => (
          <KontaktChip key={k.id} objekt={objekt} kontakt={k} />
        ))}
        {!suche && (
          <button
            type="button"
            onClick={() => setSuche(true)}
            className="druckbar flex items-center gap-1 rounded-full border border-dashed border-linie-stark px-3 py-1 text-[0.7rem] font-medium text-grau-stark hover:text-tinte"
          >
            <Plus size={12} strokeWidth={2} />
            Kontakt
          </button>
        )}
      </div>
      {suche && (
        <KontaktSuche
          objekt={objekt}
          rolle={projekt ? "handwerker" : "makler"}
          rollen={FOLGE}
          schliessen={() => setSuche(false)}
        />
      )}
    </div>
  );
}
