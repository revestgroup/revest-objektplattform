/**
 * Ein Eingang (V6, VEREINFACHUNG 1): Angebote · Mails · Gedanken in einer
 * Karte, je Eintrag drei Wege — zum Objekt · wird Aufgabe · erledigt.
 * Sonderwege (Qonto, Antwort, Idee, Backoffice …) über „…“. Was heute
 * bearbeitet wurde, bleibt sichtbar und lässt sich zurücknehmen.
 */
import { Check, CheckCheck, ListTodo, MoreHorizontal, RotateCcw, Send, X } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { useAufgaben } from "../lib/aufgabenStore";
import { useBackoffice } from "../lib/backofficeStore";
import { useCockpit } from "../lib/cockpitStore";
import { tagIso, type Gedanke } from "../lib/cockpit";
import {
  EINGANGSQUELLEN,
  profilAbweichungen,
  wiedererkennen,
  type Angebotseingang,
} from "../lib/eingang";
import {
  EINGANGSREITER,
  WEGE,
  heuteSichtbar,
  offeneZahlen,
  wegAngebot,
  wegGedanke,
  wegMail,
  type Eingangsquelle,
  type Eingangsweg,
} from "../lib/eingangEinheit";
import { useEingang } from "../lib/eingangStore";
import { OBJEKTARTEN, f, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import type { Mailaktion, Posteingangsmail } from "../lib/posteingang";
import { cn } from "../lib/utils";
import { useRueckgaengig } from "./Archiv";
import { useMailUebernehmen } from "./CockpitBackoffice";
import { useAngebotUebernehmen } from "./Eingang";

const pille =
  "druckbar flex items-center gap-1 rounded-full border border-linie px-2.5 py-1 text-[0.64rem] font-semibold whitespace-nowrap text-grau-stark hover:border-tinte hover:text-tinte";
const feld =
  "h-8 min-w-0 rounded-lg border border-linie bg-grund px-2 text-[0.74rem] text-tinte focus:border-linie-stark focus:outline-none";

const in2Tagen = () => new Date(Date.now() + 2 * 86_400_000).toISOString();
const objektName = (o: Objekt) =>
  `${o.kuerzel ? `${o.kuerzel} · ` : ""}${o.bezeichnung?.trim() || o.strasse}`;

const WEG_TON: Record<Exclude<Eingangsweg, "offen">, string> = {
  zum_objekt: "bg-[#E2EFE9] text-[#2D5646]",
  aufgabe: "bg-[#E4EAF2] text-[#38506E]",
  erledigt: "bg-flaeche-hoch text-grau",
};

export function EingangKarte({
  reiter = ["angebot", "mail", "gedanke"],
}: {
  reiter?: Eingangsquelle[];
}) {
  const { eingaenge } = useEingang();
  const { mails, gedanken, gedankeErfassen } = useCockpit();
  const [aktiv, setAktiv] = useState<Eingangsquelle>(reiter[0]);
  const [text, setText] = useState("");
  const zahlen = offeneZahlen({ angebote: eingaenge, mails, gedanken });
  const summe = reiter.reduce((s, r) => s + zahlen[r], 0);

  return (
    <section className="min-w-0 rounded-2xl border border-linie bg-flaeche shadow-karte">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-2 md:px-6">
        <h2 className="text-[0.72rem] font-semibold tracking-[0.18em] uppercase text-tinte">
          Eingang
        </h2>
        <span className="zahl text-[0.68rem] text-grau">{summe} offen</span>
      </div>
      <div className="flex gap-1 px-5 pb-2 md:px-6">
        {reiter.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setAktiv(r)}
            aria-pressed={aktiv === r}
            className={cn(
              "druckbar flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.68rem] font-semibold",
              aktiv === r ? "bg-tinte text-grund" : "text-grau-stark hover:text-tinte",
            )}
          >
            {EINGANGSREITER[r]}
            {zahlen[r] > 0 && (
              <span
                className={cn(
                  "zahl rounded-full px-1.5 text-[0.6rem]",
                  aktiv === r ? "bg-grund text-tinte" : "bg-flaeche-hoch",
                )}
              >
                {zahlen[r]}
              </span>
            )}
          </button>
        ))}
      </div>

      {aktiv === "gedanke" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            gedankeErfassen(text);
            setText("");
          }}
          className="flex gap-2 px-5 pb-3 md:px-6"
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Gedanke festhalten …"
            aria-label="Neuer Gedanke"
            className={cn(feld, "h-9 flex-1")}
          />
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Gedanke festhalten"
            className="druckbar flex size-9 shrink-0 items-center justify-center rounded-full bg-tinte text-grund disabled:opacity-30"
          >
            <Send size={13} />
          </button>
        </form>
      )}

      <ul className="divide-y divide-linie border-t border-linie">
        {aktiv === "angebot" && <Angebote />}
        {aktiv === "mail" && <Mails />}
        {aktiv === "gedanke" && <Gedanken />}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Zeile mit drei Wegen                                                 */
/* ------------------------------------------------------------------ */

function Zeile({
  titel,
  unter,
  weg,
  hinweis,
  zumObjekt,
  objektVorschlag,
  aufgabe,
  erledigt,
  erledigtGruende,
  mehr,
  zuruecknehmen,
  erledigtTitel = "erledigt",
  vorhanden,
}: {
  titel: string;
  unter: string;
  weg: Eingangsweg;
  hinweis?: string | null;
  /** Mit Objekt-ID, wenn eine Auswahl nötig ist; ohne, wenn der Weg sie selbst findet. */
  zumObjekt: ((objektId: string | null) => void | Promise<void>) | null;
  objektVorschlag?: string | null;
  aufgabe: () => void;
  erledigt: (grund: string | null) => void;
  erledigtGruende?: string[];
  mehr?: { titel: string; aktion: () => void }[];
  zuruecknehmen: () => void;
  /** N17: bei Angeboten „kein Interesse“ — der Datensatz bleibt. */
  erledigtTitel?: string;
  /** Befund 21: Dublette — das Haus steht schon als Objekt. */
  vorhanden?: { titel: string; oeffnen: () => void } | null;
}) {
  const { objekte } = useObjekte();
  const [modus, setModus] = useState<"objekt" | "grund" | "mehr" | null>(null);
  const [objektId, setObjektId] = useState(objektVorschlag ?? "");
  const [arbeitet, setArbeitet] = useState(false);
  const auswahl = useMemo(
    () =>
      [...objekte]
        .filter((o) => o.stufe !== "abgesagt")
        .sort((a, b) => objektName(a).localeCompare(objektName(b), "de")),
    [objekte],
  );
  const braucht = zumObjekt && zumObjekt.length > 0;

  return (
    <li className="px-5 py-2.5 md:px-6">
      <div className="flex flex-wrap items-start gap-2">
        <span className="min-w-0 flex-[1_1_14rem]">
          <span
            className={cn(
              "block text-[0.8rem] leading-snug",
              weg === "offen" ? "text-tinte" : "text-grau",
            )}
          >
            {titel}
          </span>
          <span className="mt-0.5 block truncate text-[0.64rem] text-grau">
            {unter}
            {hinweis && <span className="ml-1.5 text-[#8A5608]">· {hinweis}</span>}
          </span>
          {vorhanden && (
            <button
              type="button"
              onClick={vorhanden.oeffnen}
              className="druckbar mt-0.5 block text-left text-[0.64rem] font-semibold text-grau-stark hover:text-tinte"
            >
              bereits als Objekt vorhanden ({vorhanden.titel}) → öffnen
            </button>
          )}
        </span>
        {weg === "offen" ? (
          <span className="flex flex-wrap gap-1">
            {zumObjekt && (
              <button
                type="button"
                disabled={arbeitet}
                onClick={async () => {
                  if (braucht) return setModus(modus === "objekt" ? null : "objekt");
                  setArbeitet(true);
                  try {
                    await zumObjekt(null);
                  } finally {
                    setArbeitet(false);
                  }
                }}
                className="druckbar rounded-full border border-linie-stark bg-flaeche px-2.5 py-1 text-[0.64rem] font-semibold text-tinte hover:border-[#17935C] hover:text-[#17935C] disabled:opacity-40"
              >
                zum Objekt
              </button>
            )}
            <button type="button" onClick={aufgabe} className={pille}>
              <ListTodo size={11} /> Aufgabe
            </button>
            <button
              type="button"
              onClick={() =>
                erledigtGruende ? setModus(modus === "grund" ? null : "grund") : erledigt(null)
              }
              className={pille}
            >
              <Check size={11} /> {erledigtTitel}
            </button>
            {mehr && mehr.length > 0 && (
              <button
                type="button"
                onClick={() => setModus(modus === "mehr" ? null : "mehr")}
                aria-label="Weitere Wege"
                className={cn(pille, "px-1.5")}
              >
                <MoreHorizontal size={12} />
              </button>
            )}
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            <span
              className={cn("rounded-full px-2 py-0.5 text-[0.6rem] font-semibold", WEG_TON[weg])}
            >
              {weg === "erledigt" ? erledigtTitel : WEGE[weg]}
            </span>
            <button
              type="button"
              onClick={zuruecknehmen}
              title="Zurück in den Eingang"
              className="druckbar text-grau hover:text-tinte"
            >
              <RotateCcw size={12} />
            </button>
          </span>
        )}
      </div>

      {modus === "objekt" && zumObjekt && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <select
            value={objektId}
            onChange={(e) => setObjektId(e.target.value)}
            aria-label="Objekt wählen"
            className={cn(feld, "flex-1")}
          >
            <option value="">Objekt wählen …</option>
            {auswahl.map((o) => (
              <option key={o.id} value={o.id}>
                {objektName(o)}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!objektId}
            onClick={() => {
              void zumObjekt(objektId);
              setModus(null);
            }}
            className="druckbar rounded-full bg-tinte px-3 py-1.5 text-[0.64rem] font-semibold text-grund disabled:opacity-30"
          >
            Übernehmen
          </button>
          <button
            type="button"
            onClick={() => setModus(null)}
            aria-label="Abbrechen"
            className="druckbar text-grau"
          >
            <X size={13} />
          </button>
        </div>
      )}
      {modus === "grund" && erledigtGruende && (
        <div className="mt-2 flex flex-wrap gap-1">
          {erledigtGruende.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                erledigt(g);
                setModus(null);
              }}
              className={pille}
            >
              {g}
            </button>
          ))}
        </div>
      )}
      {modus === "mehr" && mehr && (
        <div className="mt-2 flex flex-wrap gap-1">
          {mehr.map((m) => (
            <button
              key={m.titel}
              type="button"
              onClick={() => {
                m.aktion();
                setModus(null);
              }}
              className={pille}
            >
              {m.titel}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

function Leer({ text }: { text: string }) {
  return (
    <li className="px-5 py-5 text-center text-[0.74rem] text-grau md:px-6">
      <CheckCheck size={14} className="mx-auto mb-1.5 text-linie-stark" />
      {text}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Angebote                                                             */
/* ------------------------------------------------------------------ */

function Angebote() {
  const { eingaenge, suchprofil, sichten, aendern, zuruecknehmen } = useEingang();
  const { objekte } = useObjekte();
  const navigate = useNavigate();
  const { anlegen } = useAufgaben();
  const uebernehmen = useAngebotUebernehmen();
  const zeigeRueckgaengig = useRueckgaengig();
  const liste = eingaenge
    .filter((e) => heuteSichtbar(e.gesichtetAm, wegAngebot(e) === "offen"))
    .sort(
      (a, b) =>
        Number(wegAngebot(a) !== "offen") - Number(wegAngebot(b) !== "offen") ||
        b.eingangAm.localeCompare(a.eingangAm),
    );
  if (liste.length === 0) return <Leer text="Keine neuen Angebote." />;
  return (
    <>
      {liste.slice(0, 12).map((e: Angebotseingang) => {
        const abw = profilAbweichungen(e, suchprofil);
        return (
          <Zeile
            key={e.id}
            titel={[
              `${e.strasse}${e.stadt ? `, ${e.stadt}` : ""}`,
              e.objektart ? OBJEKTARTEN[e.objektart] : null,
              e.preis ? f.eurKurz(e.preis) : null,
              e.preis && e.flaeche
                ? `${Math.round(e.preis / e.flaeche).toLocaleString("de-DE")} €/m²`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
            unter={`${e.absender ?? EINGANGSQUELLEN[e.quelle]} · ${f.datum(e.eingangAm)}`}
            hinweis={abw.length ? `außerhalb Suchprofil: ${abw.join(", ")}` : null}
            weg={wegAngebot(e)}
            erledigtTitel="kein Interesse"
            vorhanden={(() => {
              const b = wegAngebot(e) === "offen" ? wiedererkennen(e, objekte, eingaenge) : null;
              const o = b?.objekt;
              return o
                ? {
                    titel: objektName(o),
                    oeffnen: () =>
                      void navigate({
                        to: o.stufe === "angekauft" ? "/projekte" : "/ankauf",
                        search: { objekt: o.id } as never,
                      }),
                  }
                : null;
            })()}
            zumObjekt={async () => {
              await uebernehmen(e);
            }}
            aufgabe={() => {
              const a = anlegen({
                titel: `Angebot prüfen: ${e.strasse}`,
                beschreibung: e.mailtext?.slice(0, 600) ?? null,
                objektId: e.objektId,
                art: "unterlagen",
                dringlichkeit: "normal",
                faelligAm: in2Tagen(),
                zustaendig: "gf",
                quelleArt: "angebot",
                quelleId: e.id,
              });
              aendern(e.id, { aufgabeId: a.id, gesichtetAm: new Date().toISOString() });
            }}
            erledigtGruende={[
              "zu teuer",
              "Lage passt nicht",
              "Objektart passt nicht",
              "kein Interesse",
            ]}
            erledigt={(grund) => {
              sichten(e.id, "gesichtet_kein_interesse", { grund });
              zeigeRueckgaengig(`${e.strasse}: gesichtet, kein Interesse`, () =>
                zuruecknehmen(e.id),
              );
            }}
            zuruecknehmen={() =>
              e.aufgabeId && e.status === "offen"
                ? aendern(e.id, { aufgabeId: null, gesichtetAm: null })
                : zuruecknehmen(e.id)
            }
          />
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Mails                                                                */
/* ------------------------------------------------------------------ */

function Mails() {
  const { mails, mailUebernommen, mailZuruecknehmen } = useCockpit();
  const { objekte } = useObjekte();
  const uebernehmen = useMailUebernehmen();
  const zeigeRueckgaengig = useRueckgaengig();
  const liste = mails
    .filter((m) => heuteSichtbar(m.erledigtAm, m.status === "offen"))
    .sort(
      (a, b) =>
        Number(a.status !== "offen") - Number(b.status !== "offen") ||
        b.eingangAm.localeCompare(a.eingangAm),
    );
  if (liste.length === 0)
    return <Leer text="Keine offenen Mails. Neue kommen mit der Gmail-Anbindung von selbst." />;
  const weg = (m: Posteingangsmail, aktion: Mailaktion) => () => uebernehmen(m, { aktion });
  return (
    <>
      {liste.map((m) => (
        <Zeile
          key={m.id}
          titel={m.betreff || "(ohne Betreff)"}
          unter={`${m.postfach} · ${m.absender} · ${f.datum(m.eingangAm)}`}
          weg={wegMail(m)}
          objektVorschlag={m.vorschlag.objektId}
          zumObjekt={(objektId: string | null) => {
            const o = objekte.find((x) => x.id === objektId);
            if (!o) return;
            // In den Verlauf des Objekts (wie „Ablage“), Verweis zeigt den Weg.
            uebernehmen(m, { aktion: "ablage", objektId: o.id });
            mailUebernommen(m.id, `Objekt: ${objektName(o)}`);
          }}
          aufgabe={weg(m, "aufgabe")}
          erledigt={() => {
            mailUebernommen(m.id, "erledigt");
            zeigeRueckgaengig(`„${m.betreff}“ erledigt`, () => mailZuruecknehmen(m.id));
          }}
          mehr={[
            { titel: "→ Ankauf-Eingang", aktion: weg(m, "eingang") },
            { titel: "→ Qonto", aktion: weg(m, "qonto") },
            { titel: "→ Backoffice-Karte", aktion: weg(m, "karte") },
            { titel: "Antwort-Entwurf", aktion: weg(m, "antwort") },
          ]}
          zuruecknehmen={() => mailZuruecknehmen(m.id)}
        />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Gedanken                                                             */
/* ------------------------------------------------------------------ */

function Gedanken() {
  const { gedanken, gedankeSortieren, gedankeZuruecknehmen } = useCockpit();
  const { notizAnhaengen } = useObjekte();
  const { anlegen } = useAufgaben();
  const { todoAnlegen } = useBackoffice();
  const zeigeRueckgaengig = useRueckgaengig();
  const heute = tagIso(new Date());
  const liste = gedanken
    .filter((g: Gedanke) => !g.ziel || (g.sortiertAm && tagIso(new Date(g.sortiertAm)) === heute))
    .sort(
      (a, b) => Number(!!a.ziel) - Number(!!b.ziel) || b.angelegtAm.localeCompare(a.angelegtAm),
    );
  if (liste.length === 0) return <Leer text="Kopf frei. Neue Gedanken oben eintippen." />;
  return (
    <>
      {liste.map((g) => (
        <Zeile
          key={g.id}
          titel={g.text}
          unter={`${g.quelle === "hand" ? "von Hand" : g.quelle} · ${f.datum(g.angelegtAm)}`}
          weg={wegGedanke(g)}
          zumObjekt={(objektId: string | null) => {
            if (!objektId) return;
            notizAnhaengen(objektId, g.text);
            gedankeSortieren(g.id, "objekt", objektId);
          }}
          aufgabe={() => {
            const a = anlegen({
              titel: g.text,
              beschreibung: "Aus dem Eingang (Gedanke)",
              objektId: null,
              art: "sonst",
              dringlichkeit: "normal",
              faelligAm: null,
              zustaendig: "gf",
              quelleArt: "gedanke",
              quelleId: g.id,
            });
            gedankeSortieren(g.id, "aufgabe", a.id);
          }}
          erledigt={() => {
            gedankeSortieren(g.id, "verworfen");
            zeigeRueckgaengig("Gedanke erledigt", () => gedankeZuruecknehmen(g.id));
          }}
          mehr={[
            {
              titel: "→ Backoffice",
              aktion: () => {
                const k = todoAnlegen(g.text);
                gedankeSortieren(g.id, "backoffice", k.id);
              },
            },
            { titel: "→ Ideen (Visionboard)", aktion: () => gedankeSortieren(g.id, "idee") },
          ]}
          zuruecknehmen={() => gedankeZuruecknehmen(g.id)}
        />
      ))}
    </>
  );
}
