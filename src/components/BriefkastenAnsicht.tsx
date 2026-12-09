/**
 * Ansicht „Briefkasten“ im Backoffice (Nachtrag N3): das Posteingangsbuch der
 * Scans. Datumsfilter („Was kam am 24.01.?“), Suche in Absender und Volltext,
 * Filter Gesellschaft und Verbleib, Vorschau. Nichts lässt sich ändern oder
 * löschen — Korrekturen sind Einträge im Protokoll.
 */
import { ExternalLink, FileText, Lock, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  VERBLEIB,
  briefkastenFiltern,
  fundstelle,
  ortsdatum,
  type Briefkastenfilter,
  type Briefkastenstand,
  type Ereignisart,
} from "../lib/briefkasten";
import { useBriefkasten } from "../lib/briefkastenStore";
import { dateiLesen, dateiOeffnen } from "../lib/dateispeicher";
import { useEinstellungen } from "../lib/einstellungenStore";
import { f } from "../lib/objekte";
import { cn } from "../lib/utils";
import { GesellschaftOptionen } from "./GesellschaftFeld";

const datumText = (jjjjmmtt: string) => f.datum(`${jjjjmmtt}T12:00:00`);

export function BriefkastenAnsicht() {
  const { eintraege, bereit } = useBriefkasten();
  const { gesellschaftName } = useEinstellungen();
  const [filter, setFilter] = useState<Briefkastenfilter>({});
  const [offenId, setOffenId] = useState<string | null>(null);
  const liste = useMemo(() => briefkastenFiltern(eintraege, filter), [eintraege, filter]);
  const offen = eintraege.find((s) => s.eintrag.id === offenId) ?? null;
  const auswahl =
    "h-8 rounded-full border border-linie bg-flaeche px-3 text-[0.72rem] text-grau-stark focus:border-linie-stark focus:outline-none";

  if (!bereit) return <div className="h-64" />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span className="mini-label">Eingang am</span>
          <input
            type="date"
            value={filter.datum ?? ""}
            onChange={(e) => setFilter({ ...filter, datum: e.target.value || undefined })}
            aria-label="Eingang am"
            className={cn(auswahl, "zahl")}
          />
        </label>
        <button
          type="button"
          onClick={() => setFilter({ ...filter, datum: ortsdatum(new Date().toISOString()) })}
          className="druckbar h-8 rounded-full border border-linie px-3 text-[0.72rem] text-grau-stark"
        >
          Heute
        </button>
        <span className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grau"
          />
          <input
            value={filter.suche ?? ""}
            onChange={(e) => setFilter({ ...filter, suche: e.target.value })}
            placeholder="Absender oder Text …"
            aria-label="Suche in Absender und Volltext"
            className={cn(auswahl, "w-56 pl-8")}
          />
        </span>
        <select
          aria-label="Gesellschaft"
          value={filter.gesellschaft ?? ""}
          onChange={(e) => setFilter({ ...filter, gesellschaft: e.target.value || undefined })}
          className={auswahl}
        >
          <option value="">Alle Gesellschaften</option>
          <GesellschaftOptionen />
        </select>
        <select
          aria-label="Verbleib"
          value={filter.verbleib ?? ""}
          onChange={(e) =>
            setFilter({
              ...filter,
              verbleib: (e.target.value || "") as Briefkastenfilter["verbleib"],
            })
          }
          className={auswahl}
        >
          <option value="">Jeder Verbleib</option>
          {Object.entries(VERBLEIB).map(([w, v]) => (
            <option key={w} value={w}>
              {v.titel}
            </option>
          ))}
        </select>
        {(filter.datum || filter.suche || filter.gesellschaft || filter.verbleib) && (
          <button
            type="button"
            onClick={() => setFilter({})}
            className="druckbar h-8 rounded-full px-3 text-[0.72rem] text-grau hover:text-tinte"
          >
            Filter zurücksetzen
          </button>
        )}
        <span className="ml-auto flex items-center gap-1.5 text-[0.66rem] text-grau">
          <Lock size={11} />
          Nur Scans · unveränderlich · Weiterleiten kopiert
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ul className="flex flex-col gap-1.5">
          {liste.length === 0 && (
            <li className="rounded-2xl border border-dashed border-linie px-4 py-10 text-center text-[0.76rem] text-grau">
              {eintraege.length === 0
                ? "Noch keine Scans. Scans kommen über „Scan · … Posteingang“ oben ins Backoffice."
                : filter.datum
                  ? `Am ${datumText(filter.datum)} kam nichts.`
                  : "Nichts gefunden."}
            </li>
          )}
          {liste.map((s) => {
            const v = VERBLEIB[s.verbleib];
            const stelle = filter.suche ? fundstelle(s.eintrag.volltext, filter.suche) : null;
            return (
              <li key={s.eintrag.id}>
                <button
                  type="button"
                  onClick={() => setOffenId(s.eintrag.id)}
                  aria-pressed={offenId === s.eintrag.id}
                  className={cn(
                    "druckbar flex w-full flex-col gap-1 rounded-lg border px-3 py-2.5 text-left",
                    offenId === s.eintrag.id
                      ? "border-tinte bg-flaeche-hoch"
                      : "border-linie bg-flaeche hover:border-linie-stark",
                  )}
                >
                  <span className="flex items-center gap-2 text-[0.7rem]">
                    <span className="zahl font-semibold text-tinte">
                      {datumText(s.eingangsdatum)}
                    </span>
                    {s.eingangKorrigiert && <span className="text-grau">korrigiert</span>}
                    <span className="truncate text-grau-stark">
                      {s.gesellschaftId ? gesellschaftName(s.gesellschaftId) : "Gesellschaft offen"}
                    </span>
                    <span
                      className="ml-auto shrink-0 rounded-full px-2 py-0.5 text-[0.62rem] font-semibold"
                      style={{ background: v.weich, color: v.tief }}
                    >
                      {v.titel}
                    </span>
                  </span>
                  <span className="truncate text-[0.8rem] text-tinte">
                    {s.absender ?? <span className="text-grau">Absender unbekannt</span>}
                  </span>
                  <span className="zahl truncate text-[0.66rem] text-grau">
                    {s.eintrag.dateiname}
                    {s.eintrag.seiten ? ` · ${s.eintrag.seiten} S.` : ""}
                    {!s.eintrag.volltext && " · ohne Text"}
                  </span>
                  {stelle && (
                    <span className="text-[0.68rem] text-grau-stark italic">{stelle}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {offen ? (
          <Eintragsfenster key={offen.eintrag.id} s={offen} />
        ) : (
          <div className="hidden min-h-64 items-center justify-center rounded-2xl border border-dashed border-linie text-[0.74rem] text-grau lg:flex">
            Scan wählen für Vorschau
          </div>
        )}
      </div>
    </div>
  );
}

function Eintragsfenster({ s }: { s: Briefkastenstand }) {
  const { ereignisAnlegen } = useBriefkasten();
  const { gesellschaftName } = useEinstellungen();
  const [vorschau, setVorschau] = useState<string | null>(null);
  const [bearbeiten, setBearbeiten] = useState<Exclude<Ereignisart, "verbleib"> | null>(null);
  const [wert, setWert] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const e = s.eintrag;
  const v = VERBLEIB[s.verbleib];
  const pdf = /pdf/i.test(e.dateityp) || /\.pdf$/i.test(e.dateiname);
  const bild = e.dateityp.startsWith("image/");

  useEffect(() => {
    let url: string | null = null;
    let lebt = true;
    void dateiLesen(`briefkasten:${e.id}`).then((b) => {
      if (!b || !lebt) return;
      url = URL.createObjectURL(pdf ? new Blob([b], { type: "application/pdf" }) : b);
      setVorschau(url);
    });
    return () => {
      lebt = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [e.id, pdf]);

  async function speichern() {
    if (!bearbeiten) return;
    const f = await ereignisAnlegen(e.id, bearbeiten, wert);
    setFehler(f);
    if (!f) setBearbeiten(null);
  }

  const feld =
    "h-8 w-full rounded-lg border border-linie bg-flaeche px-2.5 text-[0.78rem] text-tinte focus:border-linie-stark focus:outline-none";

  function zeile(
    titel: string,
    inhalt: React.ReactNode,
    art: Exclude<Ereignisart, "verbleib"> | null,
    vorbelegt: string,
    knopf: string,
  ) {
    return (
      <div className="flex flex-col gap-1 border-b border-linie py-2 last:border-0">
        <div className="flex items-center gap-2">
          <span className="mini-label w-28 shrink-0">{titel}</span>
          <span className="min-w-0 flex-1 text-[0.78rem] text-tinte">{inhalt}</span>
          {art && bearbeiten !== art && (
            <button
              type="button"
              onClick={() => {
                setBearbeiten(art);
                setWert(vorbelegt);
                setFehler(null);
              }}
              className="druckbar shrink-0 rounded-full border border-linie px-2.5 py-1 text-[0.64rem] text-grau-stark"
            >
              {knopf}
            </button>
          )}
        </div>
        {art && bearbeiten === art && (
          <div className="flex flex-col gap-1.5 pl-30">
            <div className="flex gap-2">
              {art === "eingangsdatum" ? (
                <input
                  type="date"
                  value={wert}
                  onChange={(x) => setWert(x.target.value)}
                  className={cn(feld, "zahl")}
                />
              ) : art === "gesellschaft" ? (
                <select value={wert} onChange={(x) => setWert(x.target.value)} className={feld}>
                  <option value="">— wählen —</option>
                  <GesellschaftOptionen />
                </select>
              ) : (
                <input value={wert} onChange={(x) => setWert(x.target.value)} className={feld} />
              )}
              <button
                type="button"
                onClick={() => void speichern()}
                className="druckbar shrink-0 rounded-full bg-tinte px-3 text-[0.66rem] font-semibold text-grund"
              >
                Eintragen
              </button>
              <button
                type="button"
                onClick={() => setBearbeiten(null)}
                className="druckbar shrink-0 rounded-full px-2 text-[0.66rem] text-grau"
              >
                Abbrechen
              </button>
            </div>
            {art === "eingangsdatum" && (
              <span className="text-[0.64rem] text-grau">
                Nur einmal möglich, die Korrektur wird protokolliert.
              </span>
            )}
            {fehler && <span className="text-[0.66rem] text-[#9A2727]">{fehler}</span>}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-linie bg-grund p-4 lg:sticky lg:top-4 lg:self-start">
      {vorschau && pdf && (
        <iframe
          title={e.dateiname}
          src={vorschau}
          className="h-[28rem] w-full rounded-xl border border-linie"
        />
      )}
      {vorschau && bild && (
        <img
          src={vorschau}
          alt={e.dateiname}
          className="max-h-[28rem] w-full rounded-xl border border-linie object-contain"
        />
      )}
      {(!vorschau || (!pdf && !bild)) && (
        <button
          type="button"
          onClick={() => void dateiOeffnen(`briefkasten:${e.id}`)}
          className="flex items-center gap-2 rounded-xl bg-flaeche-hoch px-3 py-2.5 text-left text-[0.72rem] text-grau hover:text-tinte"
        >
          <FileText size={14} />
          {e.dateiname} · {vorschau ? "öffnen" : "Original wird geladen …"}
        </button>
      )}

      <div className="flex flex-col">
        {zeile(
          "Eingang",
          <span className="zahl">
            {datumText(s.eingangsdatum)}
            {s.eingangKorrigiert && (
              <span className="text-grau"> · gescannt {f.datum(e.eingangAm)}</span>
            )}
          </span>,
          s.eingangKorrigiert ? null : "eingangsdatum",
          s.eingangsdatum,
          "korrigieren",
        )}
        {zeile(
          "Gesellschaft",
          s.gesellschaftId ? (
            gesellschaftName(s.gesellschaftId)
          ) : (
            <span className="text-grau">offen</span>
          ),
          "gesellschaft",
          s.gesellschaftId ?? "",
          s.gesellschaftId ? "ändern" : "nachtragen",
        )}
        {zeile(
          "Absender",
          s.absender ?? <span className="text-grau">unbekannt</span>,
          "absender",
          s.absender ?? "",
          s.absender ? "ändern" : "nachtragen",
        )}
        {zeile(
          "Datei",
          <span className="zahl">
            {e.dateiname} · {e.seiten ? `${e.seiten} Seite${e.seiten === 1 ? "" : "n"} · ` : ""}
            {e.groesseKb} KB{e.volltext ? "" : " · ohne Text"}
          </span>,
          null,
          "",
          "",
        )}
        {zeile(
          "Verbleib",
          <span className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-2 py-0.5 text-[0.64rem] font-semibold"
              style={{ background: v.weich, color: v.tief }}
            >
              {v.titel}
            </span>
            {s.verbleibDetails && <span className="text-grau-stark">{s.verbleibDetails}</span>}
            {s.link && (
              <a
                href={/^https?:\/\//.test(s.link) ? s.link : undefined}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-[0.7rem] text-tinte underline"
              >
                <ExternalLink size={11} />
                {s.link}
              </a>
            )}
          </span>,
          null,
          "",
          "",
        )}
      </div>

      <div>
        <div className="mini-label">Protokoll</div>
        <ul className="mt-1.5 flex flex-col gap-1 text-[0.7rem] text-grau-stark">
          <li>
            <span className="zahl text-grau">{f.datum(e.eingangAm)}</span> · Gescannt
            {e.herkunft === "drive" ? " (Drive)" : ""}
          </li>
          {s.ereignisse.map((x) => (
            <li key={x.id}>
              <span className="zahl text-grau">{f.datum(x.am)}</span> ·{" "}
              {x.art === "eingangsdatum"
                ? `Eingangsdatum korrigiert auf ${datumText(x.wert ?? "")}`
                : x.art === "absender"
                  ? `Absender: ${x.wert ?? "—"}`
                  : x.art === "gesellschaft"
                    ? `Gesellschaft: ${x.wert ? gesellschaftName(x.wert) : "—"}`
                    : `Verbleib ${VERBLEIB[x.verbleib ?? "offen"].titel}${x.wert ? `: ${x.wert}` : ""}${x.link ? ` (${x.link})` : ""}`}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
