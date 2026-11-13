/**
 * Reiter „Übergabe“ im Projekt (VEREINFACHUNG 15/16, Entwurf „Übergabe kompakt“).
 *
 * Umschalter Ankauf/Verkauf. Links die Karte „Eckdaten“ (Datum und
 * Gesellschaft aus dem Deal, Verkäufer bzw. Käufer und Hausverwaltung als
 * Kontakte) und das Protokoll (Zähler, Schlüssel), rechts „Was fehlt noch“:
 * die Um- und Abmeldungen als Abhakliste, zusammengestellt nach Objektart,
 * Richtung, Verkaufsart und WEG (`lib/ummeldungen.ts`).
 *
 * Beim Einzelverkauf steht oben die Einheitenliste mit dem Stand der
 * Übergabe je Einheit; ein Klick öffnet die Übergabe dieser Einheit.
 */
import { ChevronDown, ChevronRight, Download, FileText, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";

import { useEinstellungen } from "../lib/einstellungenStore";
import { anzeigename, sucheKontakte } from "../lib/kontakte";
import { f, type Einheit, type Kontakt, type Kontaktrolle, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import {
  UEBERGABESTAENDE,
  uebergabestand,
  verkaufsstandVon,
  type Uebergabestand,
} from "../lib/projekt";
import {
  UMMELDEARTEN,
  UMMELDESTATUS,
  istWeg,
  mitGlobalAbmeldungen,
  naechsterStatus,
  sichtbareUmmeldungen,
  stichtag,
  ummeldeTitel,
  type Ummeldestatus,
  type Ummeldung,
} from "../lib/ummeldungen";
import { cn } from "../lib/utils";
import { Objektinfofelder, Protokollfeld, Zaehlerstaende } from "./Abwicklung";
import { GesellschaftFeld } from "./GesellschaftFeld";
import { UmmeldungEintrag } from "./Ummeldungen";

type Richtung = "ankauf" | "verkauf";

const heute = () => new Date().toISOString().slice(0, 10);

/** Vorschau-Links der Vorlage in dieser Sitzung (blob:). Ab Phase 2 aus dem Drive. */
export const VORLAGE_VORSCHAU = new Map<string, string>();

export function Uebergabeblatt({ objekt }: { objekt: Objekt }) {
  const { uebergabeVorlage, uebergabeVorlageSetzen } = useEinstellungen();
  // Bis V2 lag die Vorlage am Objekt: die erste gefundene wird einmal zentral übernommen.
  useEffect(() => {
    if (!uebergabeVorlage && objekt.uebergabeVorlage)
      uebergabeVorlageSetzen(objekt.uebergabeVorlage);
  }, [uebergabeVorlage, objekt.uebergabeVorlage, uebergabeVorlageSetzen]);
  const verkauft = objekt.einheiten.filter((e) => verkaufsstandVon(e) !== "frei");
  const [richtung, setRichtung] = useState<Richtung>(
    verkauft.length > 0 && objekt.besitzuebergangAm ? "verkauf" : "ankauf",
  );

  return (
    <div className="flex flex-col gap-5 px-4 py-6 md:px-7">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-full bg-flaeche-hoch p-0.5">
          {(["ankauf", "verkauf"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRichtung(r)}
              className={cn(
                "druckbar rounded-full px-4 py-1.5 text-[0.7rem] font-semibold",
                richtung === r
                  ? "bg-grund text-tinte shadow-sm"
                  : "text-grau hover:text-grau-stark",
              )}
            >
              {r === "ankauf" ? "Übergabe Ankauf" : "Übergabe Verkauf"}
            </button>
          ))}
        </div>
        <span className="text-[0.68rem] text-grau">
          {richtung === "ankauf"
            ? objekt.besitzuebergangAm
              ? `Stichtag ${f.datum(objekt.besitzuebergangAm)} gilt für Nachberechnung und Ummeldungen`
              : "Mit dem Besitzübergang entsteht die Liste."
            : "Zähler und Schlüssel aus dem Ankaufsprotokoll übernommen, nur Stände neu."}
        </span>
        <VorlageLink />
      </div>

      {richtung === "ankauf" ? (
        <Uebergabe objekt={objekt} richtung="ankauf" einheit={null} />
      ) : (
        <Verkaufsuebergabe objekt={objekt} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Verkauf: einzeln (je Einheit) oder global                            */
/* ------------------------------------------------------------------ */

const STAND_TON: Record<Uebergabestand, string> = {
  offen: "bg-flaeche-hoch text-grau-stark",
  termin: "bg-[#FCEFD7] text-[#8A600C]",
  uebergeben: "bg-[#DBF2E6] text-[#0C5E3A]",
  abgerechnet: "bg-tinte text-grund",
};

function Verkaufsuebergabe({ objekt }: { objekt: Objekt }) {
  const { aendern } = useObjekte();
  const verkaufte = objekt.einheiten.filter((e) => verkaufsstandVon(e) !== "frei" || e.verkauftAm);
  const [gewaehlt, setGewaehlt] = useState<string | null>(verkaufte[0]?.id ?? null);

  // Globalverkauf: eine Übergabe fürs ganze Haus.
  if (objekt.verkaufsart === "global") {
    const hatListe = (objekt.ummeldungen ?? []).some((u) => u.richtung === "ab" && !u.einheitId);
    if (!hatListe)
      return (
        <Hinweis
          titel="Globalverkauf: eine Übergabe für das ganze Haus"
          text="Die Liste ist die Ankaufsliste umgekehrt: Mieter informieren, Kautionen übergeben, Verträge abmelden."
        >
          <button
            type="button"
            onClick={() =>
              aendern(objekt.id, { ummeldungen: mitGlobalAbmeldungen(objekt).ummeldungen })
            }
            className="druckbar mt-4 rounded-full bg-tinte px-4 py-2 text-[0.66rem] font-semibold tracking-[0.12em] uppercase text-grund"
          >
            Übergabe Verkauf anlegen
          </button>
        </Hinweis>
      );
    return <Uebergabe objekt={objekt} richtung="verkauf" einheit={null} />;
  }

  if (verkaufte.length === 0)
    return (
      <Hinweis
        titel="Noch keine Einheit verkauft"
        text="Mit dem Verkauf einer Einheit (Reiter Verkauf) entsteht ihre Übergabe — Datum, Käufer, Zähler, Schlüssel und Abmeldungen je Einheit."
      />
    );

  const einheit = verkaufte.find((e) => e.id === gewaehlt) ?? verkaufte[0];
  const haus = objekt.objektart !== "etw";

  return (
    <div className="flex flex-col gap-5">
      {(haus || verkaufte.length > 1) && (
        <div className="overflow-hidden rounded-2xl border border-linie bg-flaeche">
          <div className="flex items-baseline justify-between px-4 pt-3 pb-2">
            <span className="mini-label">Einheiten im Verkauf</span>
            <span className="zahl text-[0.66rem] text-grau">
              {
                verkaufte.filter((e) =>
                  ["uebergeben", "abgerechnet"].includes(uebergabestand(objekt, e)),
                ).length
              }{" "}
              von {objekt.einheiten.length} übergeben
            </span>
          </div>
          <ul className="divide-y divide-linie border-t border-linie">
            {verkaufte.map((e) => {
              const st = uebergabestand(objekt, e);
              const aktiv = e.id === einheit.id;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setGewaehlt(e.id)}
                    className={cn(
                      "druckbar flex w-full items-center gap-3 px-4 py-2 text-left",
                      aktiv ? "bg-flaeche-hoch" : "hover:bg-flaeche-hoch/60",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate text-[0.78rem] font-medium text-tinte">
                      {e.bezeichnung || "Einheit"}
                    </span>
                    <span className="hidden truncate text-[0.68rem] text-grau sm:block">
                      {e.kaeufer ?? "—"}
                    </span>
                    <span className="zahl w-20 shrink-0 text-right text-[0.68rem] text-grau-stark">
                      {e.uebergabeAm ? f.datum(e.uebergabeAm) : "—"}
                    </span>
                    <span
                      className={cn(
                        "w-24 shrink-0 rounded-full px-2 py-0.5 text-center text-[0.6rem] font-semibold",
                        STAND_TON[st],
                      )}
                    >
                      {UEBERGABESTAENDE[st]}
                    </span>
                    <ChevronRight size={13} className={aktiv ? "text-tinte" : "text-grau"} />
                  </button>
                </li>
              );
            })}
          </ul>
          {haus && istWeg(objekt, "ab") && (
            <p className="border-t border-linie bg-[#FDF8EC] px-4 py-2 text-[0.68rem] text-[#8A5608]">
              Ab dem ersten Verkauf ist eine WEG da — Verwaltung und Hausgeld für die übrigen
              Einheiten beachten.
            </p>
          )}
        </div>
      )}
      <Uebergabe key={einheit.id} objekt={objekt} richtung="verkauf" einheit={einheit} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Eine Übergabe: Eckdaten + Protokoll | Was fehlt noch                 */
/* ------------------------------------------------------------------ */

function Uebergabe({
  objekt,
  richtung,
  einheit,
}: {
  objekt: Objekt;
  richtung: Richtung;
  einheit: Einheit | null;
}) {
  const r = richtung === "ankauf" ? "an" : "ab";
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Eckdaten objekt={objekt} richtung={richtung} einheit={einheit} />
        {(richtung === "verkauf" || objekt.besitzuebergangAm) && (
          <>
            <Protokollfeld objekt={objekt} richtung={r} einheitId={einheit?.id ?? null} />
            <Zaehlerstaende objekt={objekt} richtung={r} einheitId={einheit?.id ?? null} />
          </>
        )}
      </div>
      <WasFehltNoch objekt={objekt} richtung={richtung} einheit={einheit} />
    </div>
  );
}

/** Wer zu dieser Übergabe gehört: Verkäufer/Käufer und Hausverwaltung. */
function beteiligte(objekt: Objekt, richtung: Richtung, einheit: Einheit | null) {
  const gegenueber =
    richtung === "ankauf"
      ? objekt.kontakte.find((k) => k.rolle === "eigentuemer" && k.name.trim())
      : objekt.kontakte.find(
          (k) =>
            k.rolle === "kaeufer" &&
            (einheit ? k.einheitId === einheit.id : !k.einheitId) &&
            k.name.trim(),
        );
  const verwaltung = objekt.kontakte.find((k) => k.rolle === "verwalter" && k.name.trim());
  return { gegenueber, verwaltung };
}

function Eckdaten({
  objekt,
  richtung,
  einheit,
}: {
  objekt: Objekt;
  richtung: Richtung;
  einheit: Einheit | null;
}) {
  const { aendern, einheitenSetzen } = useObjekte();
  const { gesellschaftName } = useEinstellungen();
  const [aendernOffen, setAendernOffen] = useState<"datum" | "gesellschaft" | null>(null);
  const { gegenueber, verwaltung } = beteiligte(objekt, richtung, einheit);

  const datum =
    richtung === "ankauf"
      ? (objekt.besitzuebergangAm ?? null)
      : (einheit?.uebergabeAm ?? einheit?.verkauftAm?.slice(0, 10) ?? null);
  const setzeDatum = (v: string | null) => {
    if (richtung === "ankauf") aendern(objekt.id, { besitzuebergangAm: v });
    else if (einheit)
      einheitenSetzen(
        objekt.id,
        objekt.einheiten.map((x) => (x.id === einheit.id ? { ...x, uebergabeAm: v } : x)),
      );
  };
  const brauchtVerwaltung = istWeg(objekt, richtung === "ankauf" ? "an" : "ab");
  const fehlen =
    (datum ? 0 : 1) +
    (objekt.gesellschaft ? 0 : 1) +
    (gegenueber ? 0 : 1) +
    (brauchtVerwaltung && !verwaltung ? 1 : 0);
  const infos = einheit ? einheit.infos : objekt.infos;

  return (
    <section className="rounded-2xl border border-linie bg-flaeche px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="mini-label">Eckdaten{einheit ? ` · ${einheit.bezeichnung}` : ""}</span>
        {fehlen > 0 && (
          <span className="text-[0.64rem] font-medium text-[#8A5608]">
            {fehlen} {fehlen === 1 ? "Angabe fehlt" : "Angaben fehlen"}
          </span>
        )}
      </div>

      <div className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <Angabe titel="Übergabe am" herkunft={richtung === "ankauf" ? "aus Deal" : "aus Verkauf"}>
          {aendernOffen === "datum" || !datum ? (
            <input
              type="date"
              value={datum ?? ""}
              onChange={(e) => setzeDatum(e.target.value || null)}
              onBlur={() => setAendernOffen(null)}
              aria-label="Übergabe am"
              className={cn(
                "zahl h-9 w-full rounded-xl border bg-grund px-3 text-[0.8rem] text-tinte focus:outline-none",
                datum ? "border-linie" : "border-[#EFD9A6] bg-[#FDF8EC]",
              )}
            />
          ) : (
            <Wert onClick={() => setAendernOffen("datum")}>{f.datum(datum)}</Wert>
          )}
        </Angabe>
        <Angabe titel="Gesellschaft" herkunft="aus Deal">
          {aendernOffen === "gesellschaft" || !objekt.gesellschaft ? (
            <GesellschaftFeld
              id={`ges-${einheit?.id ?? "objekt"}`}
              label=""
              wert={objekt.gesellschaft ?? ""}
              leerText="— wählen —"
              setWert={(v) => {
                aendern(objekt.id, { gesellschaft: v || null });
                setAendernOffen(null);
              }}
            />
          ) : (
            <Wert onClick={() => setAendernOffen("gesellschaft")}>
              {gesellschaftName(objekt.gesellschaft)}
            </Wert>
          )}
        </Angabe>
        <Angabe titel={richtung === "ankauf" ? "Verkäufer" : "Käufer"}>
          <KontaktChip
            objekt={objekt}
            kontakt={gegenueber}
            rolle={richtung === "ankauf" ? "eigentuemer" : "kaeufer"}
            einheitId={richtung === "verkauf" ? (einheit?.id ?? null) : null}
          />
        </Angabe>
        <Angabe
          titel="Hausverwaltung"
          herkunft={brauchtVerwaltung ? undefined : "nur bei WEG nötig"}
        >
          <KontaktChip objekt={objekt} kontakt={verwaltung} rolle="verwalter" einheitId={null} />
        </Angabe>
      </div>

      <div className="mt-4 border-t border-linie pt-3">
        <Objektinfofelder
          infos={infos}
          setze={(t) =>
            einheit
              ? einheitenSetzen(
                  objekt.id,
                  objekt.einheiten.map((x) =>
                    x.id === einheit.id ? { ...x, infos: { ...x.infos, ...t } } : x,
                  ),
                )
              : aendern(objekt.id, { infos: { ...objekt.infos, ...t } })
          }
        />
      </div>
    </section>
  );
}

function Angabe({
  titel,
  herkunft,
  children,
}: {
  titel: string;
  herkunft?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex items-baseline gap-1.5 text-[0.58rem] tracking-[0.12em] uppercase text-grau">
        {titel}
        {herkunft && <span className="tracking-normal normal-case text-grau/80">· {herkunft}</span>}
      </span>
      {children}
    </div>
  );
}

function Wert({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Klicken zum Ändern"
      className="druckbar flex h-9 items-center truncate rounded-xl px-3 text-left text-[0.8rem] font-medium text-tinte hover:bg-flaeche-hoch"
    >
      {children}
    </button>
  );
}

/** Kontakt als Chip; fehlt er, „+ Kontakt zuordnen“ mit Suche im Register. */
function KontaktChip({
  objekt,
  kontakt,
  rolle,
  einheitId,
}: {
  objekt: Objekt;
  kontakt: Kontakt | undefined;
  rolle: Kontaktrolle;
  einheitId: string | null;
}) {
  const { register, kontaktVerknuepfen } = useObjekte();
  const [suche, setSuche] = useState<string | null>(null);

  if (kontakt)
    return (
      <span className="flex h-9 min-w-0 items-center gap-2 rounded-full border border-linie bg-grund px-1 pr-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#E2EFE9] text-[0.6rem] font-semibold text-[#2D5646]">
          {initialen(kontakt.name)}
        </span>
        <span className="min-w-0 truncate text-[0.76rem] text-tinte">{kontakt.name}</span>
        {kontakt.email && (
          <span className="hidden truncate text-[0.66rem] text-grau xl:block">{kontakt.email}</span>
        )}
      </span>
    );

  if (suche === null)
    return (
      <button
        type="button"
        onClick={() => setSuche("")}
        className="druckbar flex h-9 w-fit items-center gap-1.5 rounded-full border border-dashed border-[#EFD9A6] bg-[#FDF8EC] px-3 text-[0.7rem] font-semibold text-[#8A5608]"
      >
        <Plus size={12} />
        Kontakt zuordnen
      </button>
    );

  const treffer = sucheKontakte(register, suche).slice(0, 6);
  return (
    <div className="relative">
      <div className="flex items-center gap-1">
        <input
          autoFocus
          value={suche}
          onChange={(e) => setSuche(e.target.value)}
          placeholder="Name, Firma, E-Mail …"
          aria-label="Kontakt suchen"
          className="h-9 w-full rounded-xl border border-linie-stark bg-grund px-3 text-[0.78rem] text-tinte focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setSuche(null)}
          aria-label="Abbrechen"
          className="druckbar p-1 text-grau"
        >
          <X size={14} />
        </button>
      </div>
      {suche.trim().length >= 2 && (
        <ul className="absolute inset-x-0 top-10 z-10 overflow-hidden rounded-xl border border-linie bg-grund shadow-karte">
          {treffer.length === 0 && (
            <li className="px-3 py-2 text-[0.7rem] text-grau">
              Nichts gefunden — im Reiter Übersicht anlegen.
            </li>
          )}
          {treffer.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  kontaktVerknuepfen(objekt.id, t.id, rolle, einheitId);
                  setSuche(null);
                }}
                className="druckbar block w-full truncate px-3 py-2 text-left text-[0.76rem] text-tinte hover:bg-flaeche"
              >
                {anzeigename(t)}
                {t.email && <span className="ml-2 text-[0.66rem] text-grau">{t.email}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function initialen(name: string): string {
  const teile = name
    .replace(/^(Herr|Frau)\s+/i, "")
    .split(/[\s,]+/)
    .filter((w) => /^\p{L}/u.test(w));
  return ((teile[0]?.[0] ?? "") + (teile[1]?.[0] ?? "")).toUpperCase() || "?";
}

/* ------------------------------------------------------------------ */
/* Was fehlt noch                                                       */
/* ------------------------------------------------------------------ */

const CHIP: Record<Ummeldestatus, string> = {
  offen: "bg-flaeche-hoch text-grau-stark",
  gemeldet: "bg-[#FCEFD7] text-[#8A600C]",
  bestaetigt: "bg-[#DBF2E6] text-[#0C5E3A]",
  entfaellt: "bg-[#EDEDED] text-[#777777]",
};

function WasFehltNoch({
  objekt,
  richtung,
  einheit,
}: {
  objekt: Objekt;
  richtung: Richtung;
  einheit: Einheit | null;
}) {
  const { ummeldungSetzen } = useObjekte();
  const [offen, setOffen] = useState<string | null>(null);
  const r = richtung === "ankauf" ? "an" : "ab";
  const liste = sichtbareUmmeldungen(objekt, r, einheit?.id ?? null);
  const { gegenueber, verwaltung } = beteiligte(objekt, richtung, einheit);
  const brauchtVerwaltung = istWeg(objekt, r);

  const kontaktpunkte = [
    {
      titel: richtung === "ankauf" ? "Verkäufer zuordnen" : "Käufer zuordnen",
      da: !!gegenueber,
      name: gegenueber?.name,
    },
    ...(brauchtVerwaltung
      ? [{ titel: "Hausverwaltung zuordnen", da: !!verwaltung, name: verwaltung?.name }]
      : []),
  ];
  const fertig =
    kontaktpunkte.filter((k) => k.da).length +
    liste.filter((u) => u.status === "bestaetigt" || u.status === "entfaellt").length;
  const gesamt = kontaktpunkte.length + liste.length;

  function weiter(u: Ummeldung, neu: Ummeldestatus) {
    const teil: Partial<Ummeldung> = { status: neu };
    if (neu === "gemeldet" && !u.gemeldetAm) teil.gemeldetAm = heute();
    if (neu === "bestaetigt") {
      if (!u.bestaetigtAm) teil.bestaetigtAm = heute();
      if (!u.gemeldetAm) teil.gemeldetAm = heute();
    }
    ummeldungSetzen(objekt.id, u.id, teil);
  }

  return (
    <section className="rounded-2xl border border-linie bg-flaeche lg:sticky lg:top-4">
      <div className="px-4 pt-3.5">
        <div className="flex items-baseline justify-between">
          <span className="mini-label">Was fehlt noch</span>
          <span className="zahl text-[0.66rem] text-grau-stark">
            {fertig} von {gesamt} erledigt
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-flaeche-hoch">
          <div
            className="h-1.5 rounded-full bg-[#17935C] transition-transform duration-200"
            style={{ width: `${gesamt ? Math.round((fertig / gesamt) * 100) : 0}%` }}
          />
        </div>
      </div>

      {liste.length === 0 && richtung === "ankauf" && (
        <p className="px-4 pt-3 text-[0.72rem] text-grau">
          Mit dem Übergabedatum (links) entsteht die Liste der Ummeldungen.
        </p>
      )}

      <div className="mt-3 border-t border-linie">
        <Gruppe titel="Eckdaten">
          {kontaktpunkte.map((k) => (
            <li key={k.titel} className="flex items-center gap-2.5 px-4 py-2">
              <Kreis stand={k.da ? "voll" : "leer"} />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-[0.76rem]",
                  k.da ? "text-grau" : "text-tinte",
                )}
              >
                {k.titel}
                {k.name && <span className="ml-1.5 text-[0.66rem] text-grau">{k.name}</span>}
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[0.6rem] font-semibold",
                  k.da ? CHIP.bestaetigt : CHIP.offen,
                )}
              >
                {k.da ? "zugeordnet" : "fehlt"}
              </span>
            </li>
          ))}
        </Gruppe>
        {liste.length > 0 && (
          <Gruppe titel={richtung === "ankauf" ? "Ummelden" : "Abmelden"}>
            {liste.map((u) => {
              const art = UMMELDEARTEN.find((a) => a.art === u.art)!;
              const titel = ummeldeTitel(u.art, u.richtung);
              const auf = offen === u.id;
              const st = stichtag(objekt, u);
              return (
                <li key={u.id}>
                  <div className="flex items-center gap-2.5 px-4 py-2">
                    <Kreis
                      stand={
                        u.status === "bestaetigt" || u.status === "entfaellt"
                          ? "voll"
                          : u.status === "gemeldet"
                            ? "halb"
                            : "leer"
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setOffen(auf ? null : u.id)}
                      aria-expanded={auf}
                      className="druckbar flex min-w-0 flex-1 items-center gap-1 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span
                          title={titel}
                          className={cn(
                            "block truncate text-[0.76rem]",
                            u.status === "bestaetigt" || u.status === "entfaellt"
                              ? "text-grau line-through decoration-linie-stark"
                              : "text-tinte",
                          )}
                        >
                          {titel}
                        </span>
                        <span className="block truncate text-[0.62rem] text-grau">
                          {[
                            u.anbieter,
                            u.zaehlerstand ? `Stand ${u.zaehlerstand}` : null,
                            !u.anbieter && st ? `ab ${f.datum(st)}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || art.ordner.split("/").at(-1)}
                        </span>
                      </span>
                      {auf ? (
                        <ChevronDown size={12} className="text-grau" />
                      ) : (
                        <ChevronRight size={12} className="text-grau" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        weiter(u, u.status === "entfaellt" ? "offen" : naechsterStatus(u.status))
                      }
                      title="Klick schaltet weiter: offen → gemeldet → bestätigt"
                      className={cn(
                        "druckbar w-[4.6rem] shrink-0 rounded-full px-2 py-0.5 text-center text-[0.6rem] font-semibold",
                        CHIP[u.status],
                      )}
                    >
                      {UMMELDESTATUS[u.status]}
                    </button>
                  </div>
                  {auf && (
                    <div className="border-t border-linie bg-grund">
                      <ul>
                        <UmmeldungEintrag objekt={objekt} u={u} art={{ ...art, titel }} />
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </Gruppe>
        )}
      </div>
      <p className="border-t border-linie px-4 py-2.5 text-[0.62rem] leading-relaxed text-grau">
        Klick auf den Status schaltet weiter: offen → gemeldet → bestätigt. „Entfällt“ und Details
        über den Pfeil. Die Liste stellt sich nach Objektart, Richtung, Verkaufsart und WEG selbst
        zusammen.
      </p>
    </section>
  );
}

function Gruppe({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-linie last:border-b-0">
      <div className="px-4 pt-2.5 pb-1 text-[0.58rem] font-semibold tracking-[0.18em] uppercase text-grau">
        {titel}
      </div>
      <ul className="pb-1">{children}</ul>
    </div>
  );
}

function Kreis({ stand }: { stand: "leer" | "halb" | "voll" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-3.5 shrink-0 rounded-full border",
        stand === "voll" && "border-[#17935C] bg-[#17935C]",
        stand === "halb" &&
          "border-[#C48A00] bg-[linear-gradient(90deg,#C48A00_50%,transparent_50%)]",
        stand === "leer" && "border-linie-stark",
      )}
    />
  );
}

function Hinweis({
  titel,
  text,
  children,
}: {
  titel: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="max-w-lg rounded-2xl border border-linie bg-flaeche px-5 py-5">
      <div className="text-[0.84rem] font-medium text-tinte">{titel}</div>
      <p className="mt-1.5 text-[0.72rem] leading-relaxed text-grau">{text}</p>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Vorlage Übergabeprotokoll (zentral in den Einstellungen)             */
/* ------------------------------------------------------------------ */

function VorlageLink() {
  const { uebergabeVorlage } = useEinstellungen();
  const link = VORLAGE_VORSCHAU.get("zentral");
  if (!uebergabeVorlage)
    return (
      <a
        href="/einstellungen"
        className="ml-auto text-[0.66rem] text-grau underline-offset-2 hover:underline"
      >
        Vorlage Übergabeprotokoll hinterlegen
      </a>
    );
  return link ? (
    <a
      href={link}
      download={uebergabeVorlage.name}
      className="ml-auto flex items-center gap-1 text-[0.66rem] font-medium text-tinte underline-offset-2 hover:underline"
    >
      <Download size={11} />
      Vorlage öffnen
    </a>
  ) : (
    <span
      className="ml-auto flex items-center gap-1 text-[0.66rem] text-grau"
      title="Download mit der Drive-Anbindung"
    >
      <FileText size={11} />
      Vorlage: {uebergabeVorlage.name}
    </span>
  );
}

/** Einstellungen: Vorlage einmal zentral hinterlegen. */
export function VorlagePflegen() {
  const { uebergabeVorlage, uebergabeVorlageSetzen } = useEinstellungen();
  const [, neu] = useState(0);
  return (
    <div className="mt-4 flex max-w-xl flex-wrap items-center gap-2 rounded-2xl border border-dashed border-linie-stark px-4 py-3">
      <div className="min-w-0 flex-1 truncate text-[0.74rem] text-grau-stark">
        {uebergabeVorlage
          ? uebergabeVorlage.name
          : "Noch keine Vorlage hinterlegt (xlsx oder pdf)."}
      </div>
      <label className="druckbar flex cursor-pointer items-center gap-1.5 rounded-full bg-tinte px-3 py-1.5 text-[0.66rem] font-semibold text-grund">
        {uebergabeVorlage ? "Ersetzen" : "Vorlage hinterlegen"}
        <input
          type="file"
          accept=".xlsx,.xls,.pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const d = e.target.files?.[0];
            if (!d) return;
            VORLAGE_VORSCHAU.set("zentral", URL.createObjectURL(d));
            uebergabeVorlageSetzen({
              name: d.name,
              groesseKb: Math.max(1, Math.round(d.size / 1024)),
            });
            neu((n) => n + 1);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}
