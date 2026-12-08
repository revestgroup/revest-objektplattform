/**
 * Reiter „Ummeldungen“ im Projekt — die Abwicklung nach Kauf und Verkauf:
 * oben der Ankauf (Übergabe, Objektinfos, Zähler, Ummeldungen), darunter je
 * verkaufter Einheit dasselbe für die Abmeldungen an den Käufer. Die Listen
 * stellen sich nach der Objektart zusammen (SAMMLUNG 1).
 */
import { AlertTriangle, FolderOpen } from "lucide-react";
import { useState } from "react";

import { f, liegtIn, type Einheit, type Gesellschaft, type Objekt } from "../lib/objekte";
import {
  Objektinfofelder,
  Protokollfeld,
  Protokollvorlage,
  Uebergabekopf,
  Zaehlerstaende,
} from "./Abwicklung";
import { useObjekte } from "../lib/objekteStore";
import {
  UMMELDEARTEN,
  UMMELDESTATUS,
  istUeberfaellig,
  objektgruppe,
  sichtbareUmmeldungen,
  stichtag,
  ummeldeTitel,
  type Ummeldestatus,
  type Ummeldung,
} from "../lib/ummeldungen";
import { cn } from "../lib/utils";
import { anzeigename } from "../lib/kontakte";
import { zaehlerFuer } from "../lib/uebergabe";
import { ANLEITUNG_UMMELDUNG } from "../lib/anleitungen";
import { useAnleitung } from "./Anleitung";
import { FehltKopf } from "./WasFehltNoch";

/** Welche Kategorien im Register als Anbieter in Frage kommen. */
const ANBIETER_KATEGORIEN: Record<Ummeldung["art"], string[]> = {
  hausverwaltung: ["Hausverwaltung"],
  sepa_hausgeld: ["Hausverwaltung"],
  verwaltungsliste: ["Hausverwaltung"],
  grundsteuer_anteilig: ["Amt / Behörde"],
  grundbuch_versicherung: ["Versicherung"],
  versicherung_abrechnung: ["Versicherung"],
  gas: ["Versorger"],
  strom: ["Versorger"],
  wasser: ["Versorger"],
  versicherung: ["Versicherung"],
  schornsteinfeger: ["Handwerker / Dienstleister"],
  grundbesitzabgaben: ["Amt / Behörde"],
  mieter_informieren: [],
  mietvertraege_kautionen: [],
  kautionen_uebergeben: [],
  allgemeinstrom: ["Versorger"],
  muell: ["Amt / Behörde", "Versorger"],
  wartungsvertraege: ["Handwerker / Dienstleister"],
  mietverwaltung: ["Hausverwaltung"],
};

const TON: Record<Ummeldestatus, string> = {
  offen: "bg-tinte text-grund",
  gemeldet: "bg-[#FAE8CD] text-[#8A5608]",
  bestaetigt: "bg-[#DBF2E6] text-[#0C5E3A]",
  entfaellt: "bg-[#EDEDED] text-[#555555]",
};

function heute() {
  return new Date().toISOString().slice(0, 10);
}

export function Ummeldungsblatt({ objekt }: { objekt: Objekt }) {
  const { aendern } = useObjekte();
  const [datum, setDatum] = useState("");
  const liste = objekt.ummeldungen ?? [];
  const an = liste.filter((u) => u.richtung === "an");

  if (!objekt.besitzuebergangAm && an.length === 0) {
    return (
      <div className="px-6 py-10 md:px-9">
        <div className="max-w-md rounded-2xl border border-linie bg-flaeche px-5 py-5">
          <div className="text-[0.84rem] font-medium text-tinte">
            Besitzübergang noch nicht eingetragen
          </div>
          <p className="mt-1.5 text-[0.72rem] leading-relaxed text-grau">
            Mit dem Übergang von Besitz, Nutzen und Lasten entsteht die Liste der Ummeldungen —
            zusammengestellt nach der Objektart (ETW oder EFH/MFH).
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1.5">
              <span className="mini-label">Besitzübergang am</span>
              <input
                type="date"
                value={datum}
                onChange={(e) => setDatum(e.target.value)}
                className="zahl rounded-xl border border-linie bg-grund px-3 py-2 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none"
              />
            </label>
            <button
              type="button"
              disabled={!datum}
              onClick={() => aendern(objekt.id, { besitzuebergangAm: datum })}
              className="druckbar rounded-full bg-tinte px-4 py-2.5 text-[0.66rem] font-medium tracking-[0.12em] uppercase text-grund disabled:opacity-30"
            >
              Eintragen
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Besitzübergang steht, aber die Liste fehlt (etwa nach einem Import):
  // ein Knopf statt einer leeren Seite. Jede Änderung legt sie an.
  if (an.length === 0) {
    return (
      <div className="px-6 py-10 md:px-9">
        <div className="max-w-md rounded-2xl border border-linie bg-flaeche px-5 py-5">
          <div className="text-[0.84rem] font-medium text-tinte">
            Besitzübergang am {f.datum(objekt.besitzuebergangAm!)}, aber noch keine Ummeldungen
          </div>
          <button
            type="button"
            onClick={() => aendern(objekt.id, {})}
            className="druckbar mt-4 rounded-full bg-tinte px-4 py-2.5 text-[0.66rem] font-medium tracking-[0.12em] uppercase text-grund"
          >
            Ummeldungen anlegen
          </button>
        </div>
      </div>
    );
  }

  const verkaufte = objekt.einheiten.filter((e) =>
    liste.some((u) => u.richtung === "ab" && u.einheitId === e.id),
  );

  return (
    <div className="flex flex-col gap-10 px-6 py-8 md:px-9">
      <Protokollvorlage objekt={objekt} />
      <Ankaufsabwicklung objekt={objekt} />
      {verkaufte.map((e) => (
        <Verkaufsabwicklung key={e.id} objekt={objekt} einheit={e} />
      ))}
    </div>
  );
}

/** Verwalter aus den Kontakten des Objekts — Vorschläge für die Hausverwaltung. */
function verwalterVon(o: Objekt): string[] {
  return o.kontakte.filter((k) => k.rolle === "verwalter" && k.name).map((k) => k.name);
}

function Ankaufsabwicklung({ objekt }: { objekt: Objekt }) {
  const { aendern } = useObjekte();
  const gruppe = objektgruppe(objekt, "an");
  const ue = objekt.uebergabeAnkauf ?? {};
  return (
    <section className="flex flex-col gap-4">
      <Uebergabekopf
        titel="Übergabe Ankauf"
        gruppe={gruppe}
        emailTitel="E-Mail Verkäufer"
        hausverwaltungen={verwalterVon(objekt)}
        angaben={{
          datum: objekt.besitzuebergangAm ?? null,
          gesellschaft: objekt.gesellschaft ?? null,
          email:
            ue.verkaeuferEmail ??
            objekt.kontakte.find((k) => k.rolle === "eigentuemer")?.email ??
            null,
          hausverwaltung: ue.hausverwaltung ?? verwalterVon(objekt)[0] ?? null,
        }}
        setze={(t) =>
          aendern(objekt.id, {
            ...(t.datum !== undefined ? { besitzuebergangAm: t.datum } : {}),
            ...(t.gesellschaft !== undefined
              ? { gesellschaft: (t.gesellschaft as Gesellschaft | null) ?? null }
              : {}),
            ...(t.email !== undefined || t.hausverwaltung !== undefined
              ? {
                  uebergabeAnkauf: {
                    ...ue,
                    ...(t.email !== undefined ? { verkaeuferEmail: t.email } : {}),
                    ...(t.hausverwaltung !== undefined ? { hausverwaltung: t.hausverwaltung } : {}),
                  },
                }
              : {}),
          })
        }
      />
      <div className="rounded-2xl border border-linie bg-flaeche px-4 py-3.5">
        <div className="mini-label mb-2">Objektinfos</div>
        <Objektinfofelder
          infos={objekt.infos}
          setze={(t) => aendern(objekt.id, { infos: { ...objekt.infos, ...t } })}
        />
      </div>
      <Protokollfeld objekt={objekt} richtung="an" einheitId={null} />
      <Zaehlerstaende objekt={objekt} richtung="an" einheitId={null} />
      <Liste
        objekt={objekt}
        titel={`Nach Einkauf · ${gruppe === "etw" ? "ETW" : gruppe === "haus" ? "EFH/MFH" : "Grundstück"}`}
        unterzeile={
          objekt.besitzuebergangAm
            ? `Besitzübergang ${f.datum(objekt.besitzuebergangAm)}`
            : undefined
        }
        eintraege={sichtbareUmmeldungen(objekt, "an", null)}
      />
    </section>
  );
}

function Verkaufsabwicklung({ objekt, einheit: e }: { objekt: Objekt; einheit: Einheit }) {
  const { aendern, einheitenSetzen } = useObjekte();
  const setzeEinheit = (teil: Partial<Einheit>) =>
    einheitenSetzen(
      objekt.id,
      objekt.einheiten.map((x) => (x.id === e.id ? { ...x, ...teil } : x)),
    );
  const gruppe = objektgruppe(objekt, "ab", e.id);
  return (
    <section className="flex flex-col gap-4 border-t border-linie pt-8">
      <Uebergabekopf
        titel={`Übergabe Verkauf ${e.bezeichnung}${e.kaeufer ? ` → ${e.kaeufer}` : ""}${
          e.status !== "verkauft" ? " (Verkauf zurückgenommen)" : ""
        }`}
        gruppe={gruppe}
        emailTitel="E-Mail Käufer"
        hausverwaltungen={verwalterVon(objekt)}
        angaben={{
          datum: e.uebergabeAm ?? e.verkauftAm ?? null,
          gesellschaft: objekt.gesellschaft ?? null,
          email: e.kaeuferKontakt?.includes("@") ? e.kaeuferKontakt : null,
          hausverwaltung: objekt.uebergabeAnkauf?.hausverwaltung ?? verwalterVon(objekt)[0] ?? null,
        }}
        setze={(t) => {
          if (t.datum !== undefined) setzeEinheit({ uebergabeAm: t.datum });
          if (t.email !== undefined) setzeEinheit({ kaeuferKontakt: t.email });
          if (t.gesellschaft !== undefined)
            aendern(objekt.id, { gesellschaft: (t.gesellschaft as Gesellschaft | null) ?? null });
          if (t.hausverwaltung !== undefined)
            aendern(objekt.id, {
              uebergabeAnkauf: { ...objekt.uebergabeAnkauf, hausverwaltung: t.hausverwaltung },
            });
        }}
      />
      <div className="rounded-2xl border border-linie bg-flaeche px-4 py-3.5">
        <div className="mini-label mb-2">Objektinfos {e.bezeichnung}</div>
        <Objektinfofelder
          infos={e.infos}
          setze={(t) => setzeEinheit({ infos: { ...e.infos, ...t } })}
        />
      </div>
      <Protokollfeld objekt={objekt} richtung="ab" einheitId={e.id} />
      <Zaehlerstaende objekt={objekt} richtung="ab" einheitId={e.id} />
      <Liste
        objekt={objekt}
        titel="Nach Verkauf · ETW"
        unterzeile={e.verkauftAm ? `verkauft ${f.datum(e.verkauftAm)}` : undefined}
        eintraege={sichtbareUmmeldungen(objekt, "ab", e.id)}
      />
    </section>
  );
}

function Liste({
  objekt,
  titel,
  unterzeile,
  eintraege,
}: {
  objekt: Objekt;
  titel: string;
  unterzeile?: string;
  eintraege: Ummeldung[];
}) {
  const erledigt = eintraege.filter(
    (u) => u.status === "bestaetigt" || u.status === "entfaellt",
  ).length;
  return (
    <section>
      <FehltKopf
        titel={titel}
        erledigt={erledigt}
        gesamt={eintraege.length}
        unterzeile={unterzeile}
      />
      <ul className="mt-3 divide-y divide-linie overflow-hidden rounded-2xl border border-linie bg-flaeche">
        {eintraege.map((u) => {
          const a = UMMELDEARTEN.find((x) => x.art === u.art)!;
          return (
            <Eintrag
              key={u.id}
              objekt={objekt}
              u={u}
              art={{ ...a, titel: ummeldeTitel(u.art, u.richtung) }}
            />
          );
        })}
      </ul>
    </section>
  );
}

/** Ein Punkt mit allen Feldern — im Reiter Übergabe als Aufklapper unter der Zeile. */
export function UmmeldungEintrag(p: {
  objekt: Objekt;
  u: Ummeldung;
  art: (typeof UMMELDEARTEN)[number];
}) {
  return <Eintrag {...p} />;
}

function Eintrag({
  objekt,
  u,
  art,
}: {
  objekt: Objekt;
  u: Ummeldung;
  art: (typeof UMMELDEARTEN)[number];
}) {
  const { ummeldungSetzen, register } = useObjekte();
  const vorschlaege = register
    .filter((r) => r.kategorien.some((k) => ANBIETER_KATEGORIEN[u.art].includes(k)))
    .map((r) => anzeigename(r));
  const setze = (teil: Partial<Ummeldung>) => ummeldungSetzen(objekt.id, u.id, teil);
  const ueberfaellig = istUeberfaellig(objekt, u);
  const hilfe = useAnleitung(ANLEITUNG_UMMELDUNG[u.art], art.titel);
  // Zählerdaten aus dem Übergabeprotokoll — überschreibbar.
  const ausProtokoll = zaehlerFuer(objekt, u);
  const dateien = objekt.dokumente.filter((d) => liegtIn(d.ordner, art.ordner)).length;

  function status(neu: Ummeldestatus) {
    // Wer „gemeldet“ oder „bestätigt“ klickt, hat es heute getan — das Datum
    // steht schon drin und lässt sich ändern.
    const teil: Partial<Ummeldung> = { status: neu };
    if (neu === "gemeldet" && !u.gemeldetAm) teil.gemeldetAm = heute();
    if (neu === "bestaetigt") {
      if (!u.bestaetigtAm) teil.bestaetigtAm = heute();
      if (!u.gemeldetAm) teil.gemeldetAm = heute();
    }
    setze(teil);
  }

  return (
    <li className={cn("px-4 py-3.5", ueberfaellig && "bg-[#FDF8EC]")}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[0.8rem] font-medium text-tinte">
            {art.titel}
            {hilfe.knopf}
            {ueberfaellig && (
              <span
                title={`Seit mehr als 14 Tagen ohne Fortschritt (Stichtag ${stichtag(objekt, u) ? f.datum(stichtag(objekt, u)!) : "—"})`}
                className="flex items-center gap-1 text-[0.6rem] font-semibold text-[#8A5608]"
              >
                <AlertTriangle size={11} strokeWidth={2.25} />
                überfällig
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[0.62rem] text-grau">
            <FolderOpen size={11} strokeWidth={1.75} />
            {dateien === 0
              ? "keine Dateien"
              : dateien === 1
                ? "1 Datei"
                : `${dateien} Dateien`} in {art.ordner.split("/").at(-1)}
          </div>
        </div>
        <div
          role="radiogroup"
          aria-label={`Status ${art.titel}`}
          className="flex shrink-0 rounded-full bg-flaeche-hoch p-0.5"
        >
          {(Object.keys(UMMELDESTATUS) as Ummeldestatus[]).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={u.status === s}
              onClick={() => status(s)}
              className={cn(
                "druckbar rounded-full px-2.5 py-1 text-[0.64rem] font-medium whitespace-nowrap",
                u.status === s ? TON[s] : "text-grau hover:text-grau-stark",
              )}
            >
              {UMMELDESTATUS[s]}
            </button>
          ))}
        </div>
      </div>

      {hilfe.text && <div className="mt-2">{hilfe.text}</div>}

      <div className={cn("mt-3 grid gap-2", art.zaehler ? "sm:grid-cols-5" : "sm:grid-cols-3")}>
        <Feld
          label="Anbieter / Kontakt"
          wert={u.anbieter}
          setWert={(v) => setze({ anbieter: v })}
          breit
          vorschlaege={vorschlaege}
          listeId={`anbieter-${u.id}`}
        />
        {art.zaehler && (
          <>
            <Feld
              key={`nummer-${u.zaehlernummer ?? ausProtokoll?.nummer ?? ""}`}
              label="Zählernummer"
              wert={u.zaehlernummer ?? ausProtokoll?.nummer}
              setWert={(v) => setze({ zaehlernummer: v })}
            />
            <Feld
              key={`stand-${u.zaehlerstand ?? ausProtokoll?.stand ?? ""}`}
              label="Zählerstand"
              wert={u.zaehlerstand ?? ausProtokoll?.stand}
              setWert={(v) => setze({ zaehlerstand: v })}
            />
          </>
        )}
        <Datum label="Gemeldet am" wert={u.gemeldetAm} setWert={(v) => setze({ gemeldetAm: v })} />
        <Datum
          label="Bestätigt am"
          wert={u.bestaetigtAm}
          setWert={(v) => setze({ bestaetigtAm: v })}
        />
      </div>
      <Feld label="Notiz" wert={u.notiz} setWert={(v) => setze({ notiz: v })} ohneLabel />
    </li>
  );
}

function Feld({
  label,
  wert,
  setWert,
  breit,
  ohneLabel,
  vorschlaege,
  listeId,
}: {
  label: string;
  wert: string | null | undefined;
  setWert: (v: string | null) => void;
  breit?: boolean;
  ohneLabel?: boolean;
  /** Vorschläge aus dem Kontaktregister; frei tippen bleibt möglich. */
  vorschlaege?: string[];
  listeId?: string;
}) {
  const [text, setText] = useState(wert ?? "");
  return (
    <label className={cn("flex flex-col gap-1", breit && "sm:col-span-1", ohneLabel && "mt-2")}>
      {!ohneLabel && (
        <span className="text-[0.58rem] tracking-[0.12em] uppercase text-grau">{label}</span>
      )}
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        // Gespeichert beim Verlassen — sonst schreibt jeder Buchstabe einen Stand.
        onBlur={() => text !== (wert ?? "") && setWert(text.trim() || null)}
        placeholder={ohneLabel ? "Notiz …" : undefined}
        aria-label={label}
        list={vorschlaege?.length ? listeId : undefined}
        className="w-full rounded-lg border border-linie bg-grund px-2.5 py-1.5 text-[0.72rem] text-grau-stark placeholder:text-grau focus:border-linie-stark focus:outline-none"
      />
      {vorschlaege?.length ? (
        <datalist id={listeId}>
          {vorschlaege.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      ) : null}
    </label>
  );
}

function Datum({
  label,
  wert,
  setWert,
}: {
  label: string;
  wert: string | null | undefined;
  setWert: (v: string | null) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[0.58rem] tracking-[0.12em] uppercase text-grau">{label}</span>
      <input
        type="date"
        value={wert ?? ""}
        onChange={(e) => setWert(e.target.value || null)}
        aria-label={label}
        className="zahl w-full rounded-lg border border-linie bg-grund px-2 py-1.5 text-[0.72rem] text-grau-stark focus:border-linie-stark focus:outline-none"
      />
    </label>
  );
}
