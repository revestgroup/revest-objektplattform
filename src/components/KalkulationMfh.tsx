/**
 * Kalkulation Mehrfamilienhaus (V4, Entwurf „MFH“, von Timo freigegeben):
 * drei Reiter Hausübersicht · Einheiten · Sanierung im Detail.
 * Rechenkern `lib/kalkulationMfh.ts`; hier wird nur angezeigt und gerundet.
 */
import { Building, Plus, RotateCcw, Upload, X } from "lucide-react";
import { useState } from "react";

import { useEinstellungen } from "../lib/einstellungenStore";
import {
  MFH_KATALOG,
  STANDARD_MFH_VORGABEN,
  alsEinheiten,
  berechneMfh,
  haeuserVon,
  mfhEingabe,
  mfhKatalogSumme,
  mfhPreis,
  type MfhEinheit,
  type MfhKalkulation,
  type MfhSpalte,
  type MfhVorgaben,
} from "../lib/kalkulationMfh";
import { BUNDESLAND_NAMEN, f, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";
import { Eingabe, Karte, Katalog, Summenzeile, Zeile } from "./KalkulationEtw";

type Reiter = "haus" | "einheiten" | "sanierung";

const eur = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : f.eur(Math.round(n));
const pz = (n: number | null) =>
  n === null
    ? "—"
    : `${(n * 100).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const dez = (n: number) =>
  n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const GUT = "text-[#0C5E3A]";
const SCHLECHT = "text-[#9A2727]";

let zaehler = Date.now();
const neueId = (p: string) => `${p}-${(++zaehler).toString(36)}`;

export function KalkulationMfhBlatt({ objekt }: { objekt: Objekt }) {
  const { mfhVorgaben, vorgaben: etw } = useEinstellungen();
  const { aendern, einheitenSetzen } = useObjekte();
  const [reiter, setReiter] = useState<Reiter>("haus");
  const [meldung, setMeldung] = useState<string | null>(null);
  const kalk: MfhKalkulation = objekt.kalkulationMfh ?? {};
  const eingabe = mfhEingabe(objekt, mfhVorgaben);
  const r = berechneMfh(eingabe);

  function setze(teil: Partial<MfhKalkulation>) {
    aendern(objekt.id, { kalkulationMfh: { ...kalk, ...teil } });
  }

  /** Einheitenliste ändern — beim ersten Mal wird die abgeleitete Liste zur eigenen. */
  function einheitenSetzen2(liste: MfhEinheit[]) {
    setze({ einheiten: liste });
  }

  function vorgabe<K extends keyof MfhKalkulation>(
    schluessel: K,
    label: string,
    art: "betrag" | "satz" | "jahr",
    standard: number,
  ) {
    const wert = kalk[schluessel] as number | null | undefined;
    return {
      ueberschrieben: wert !== null && wert !== undefined,
      zuruecksetzen: () => setze({ [schluessel]: null } as Partial<MfhKalkulation>),
      feld: (
        <Eingabe
          label={label}
          art={art}
          wert={wert}
          vorgabe={standard}
          setWert={(v) => setze({ [schluessel]: v } as Partial<MfhKalkulation>)}
        />
      ),
    };
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-5 md:px-7">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-full bg-flaeche-hoch p-0.5">
          {(
            [
              ["haus", "Hausübersicht"],
              ["einheiten", "Einheiten"],
              ["sanierung", "Sanierung im Detail"],
            ] as const
          ).map(([w, t]) => (
            <button
              key={w}
              type="button"
              onClick={() => setReiter(w)}
              aria-pressed={reiter === w}
              className={cn(
                "druckbar rounded-full px-3.5 py-1.5 text-[0.7rem] font-semibold",
                reiter === w ? "bg-grund text-tinte shadow-sm" : "text-grau hover:text-grau-stark",
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <span className="text-[0.7rem] text-grau">
          {reiter === "haus"
            ? "Gesamtrechnung und maximaler Kaufpreis"
            : reiter === "einheiten"
              ? "Miete, Preis und Rendite je Einheit"
              : "optional statt Pauschalbetrag"}
          {" · "}
          {dez(r.flaeche)} m² · {eingabe.einheiten.length} Einheiten
        </span>
        <div className="ml-auto flex items-center gap-3.5 text-[0.72rem] text-grau-stark">
          <span className="flex items-center gap-1.5">
            <span className="size-3.5 rounded border border-[#F0D58A] bg-[#FFF8E1]" />
            Eingabe
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3.5 rounded border border-linie-stark bg-flaeche" />
            berechnet
          </span>
        </div>
      </div>

      {reiter === "haus" && (
        <Hausuebersicht
          objekt={objekt}
          kalk={kalk}
          eingabe={eingabe}
          r={r}
          setze={setze}
          vorgabe={vorgabe}
          mfh={mfhVorgaben}
        />
      )}

      {reiter === "einheiten" && (
        <Einheitenliste
          eingabe={eingabe}
          r={r}
          kalk={kalk}
          setzeListe={einheitenSetzen2}
          vorgabe={vorgabe}
          mfh={mfhVorgaben}
          meldung={meldung}
          anlegen={() => {
            const vorher = objekt.einheiten.length;
            const liste = alsEinheiten(objekt, eingabe.einheiten, () => neueId(`${objekt.id}-we`));
            einheitenSetzen(objekt.id, liste);
            setMeldung(
              `${liste.length - vorher} neu angelegt, ${Math.min(vorher, eingabe.einheiten.length)} ergänzt — siehe Einheiten im Objekt.`,
            );
          }}
        />
      )}

      {reiter === "sanierung" && (
        <SanierungDetail
          kalk={kalk}
          setze={setze}
          flaeche={r.flaeche}
          etw={etw}
          uebernehmen={(summe) => {
            setze({ sanierungAllgemein: Math.round(summe) });
            setReiter("haus");
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hausübersicht                                                        */
/* ------------------------------------------------------------------ */

type Vorgabe = <K extends keyof MfhKalkulation>(
  schluessel: K,
  label: string,
  art: "betrag" | "satz" | "jahr",
  standard: number,
) => { ueberschrieben: boolean; zuruecksetzen: () => void; feld: React.ReactNode };

function Hausuebersicht({
  objekt,
  kalk,
  eingabe: e,
  r,
  setze,
  vorgabe,
  mfh,
}: {
  objekt: Objekt;
  kalk: MfhKalkulation;
  eingabe: ReturnType<typeof mfhEingabe>;
  r: ReturnType<typeof berechneMfh>;
  setze: (t: Partial<MfhKalkulation>) => void;
  vorgabe: Vorgabe;
  mfh: MfhVorgaben;
}) {
  const wohn = e.einheiten.filter((x) => x.typ === "wohnung").length;
  const gew = e.einheiten.length - wohn;
  const grest = vorgabe("grestProzent", "Grunderwerbsteuer", "satz", e.grestProzent);
  const notar = vorgabe("notarProzent", "Notar / Grundbuch", "satz", mfh.notarProzent);
  const makler = vorgabe("maklerProzent", "Maklerprovision", "satz", objekt.maklerprovision ?? 0);
  const vertrieb = vorgabe("vertriebProzent", "Vertriebskosten", "satz", mfh.vertriebProzent);
  const ruecklagen = vorgabe("ruecklagen", "Rücklagen Verwaltung / WEG", "betrag", mfh.ruecklagen);
  const puffer = vorgabe("puffer", "Puffer", "betrag", mfh.puffer);
  const allgemein = vorgabe("sanierungAllgemein", "Sanierung Allgemein", "betrag", 0);
  const ek = vorgabe("ekQuoteProzent", "Eigenkapital-Quote", "satz", mfh.ekQuoteProzent);
  const zins = vorgabe("zinsProzent", "Zinssatz p. a.", "satz", mfh.zinsProzent);
  const laufzeit = vorgabe("laufzeitMonate", "Laufzeit Projekt", "satz", mfh.laufzeitMonate);
  const mietanteil = vorgabe(
    "mietanteilProzent",
    "Anteil vermietet während Abverkauf",
    "satz",
    mfh.mietanteilProzent,
  );
  const ziel = vorgabe("zielmargeProzent", "Zielmarge auf Erlös", "satz", mfh.zielmargeProzent);
  const baujahr = vorgabe("baujahr", "Baujahr", "jahr", objekt.baujahr ?? 0);
  const angebotSumme = r.angebot;
  const paket = e.angebote.length > 1;

  const zeilen: [string, (s: MfhSpalte) => string, ("summe" | "farbig")?][] = [
    ["Kaufpreis", (s) => eur(s.kaufpreis)],
    [`Kaufnebenkosten (${dez(r.nkSatz * 100)} %)`, (s) => eur(s.nebenkosten)],
    ["Sanierung", (s) => eur(s.sanierung)],
    ["Puffer", (s) => eur(s.puffer)],
    ["Gesamtinvestition (GIK)", (s) => eur(s.gik), "summe"],
    ["Finanzierung abzgl. Mieteinnahmen", (s) => eur(s.finanzierung)],
    ["Vertrieb", (s) => eur(s.vertrieb)],
    ["Rücklagen Verwaltung / WEG", (s) => eur(s.ruecklagen)],
    ["Gesamtkosten", (s) => eur(s.gesamtkosten), "summe"],
    ["Verkaufserlöse Einzelvertrieb", (s) => eur(s.erloes)],
    ["Gewinn", (s) => eur(s.gewinn), "farbig"],
    ["Marge auf Erlös", (s) => pz(s.margeErloes), "farbig"],
    ["Marge auf GIK", (s) => pz(s.margeGik), "farbig"],
    [`EK-Rendite (EK ${Math.round(e.ekQuoteProzent)} %)`, (s) => pz(s.ekRendite), "farbig"],
    ["Kaufpreis je m²", (s) => eur(s.preisJeQm)],
    ["Faktor Ist-Miete", (s) => (s.faktorIst === null ? "—" : `${dez(s.faktorIst)}-fach`)],
    [
      "Faktor Miete Neuvermietung",
      (s) => (s.faktorNeu === null ? "—" : `${dez(s.faktorNeu)}-fach`),
    ],
  ];
  const ton = (s: MfhSpalte) => (s.gewinn >= 0 ? GUT : SCHLECHT);

  return (
    <div className="flex flex-wrap items-start gap-4">
      {/* ----- Eingaben ----- */}
      <div className="flex min-w-0 flex-[999_1_34rem] flex-col gap-3.5 xl:flex-[0_0_calc(52%-0.5rem)]">
        <Karte
          titel="1. Objekt"
          hinweis="Fläche, Einheiten und Mieten kommen aus der Einheitenliste."
        >
          <Zeile label="Wohn- und Nutzfläche" ergebnis={`${dez(r.flaeche)} m²`} />
          <Zeile
            label="Einheiten"
            ergebnis={`${e.einheiten.length} (${wohn} Wohnungen · ${gew} Gewerbe)`}
          />
          <Zeile label="Baujahr" {...baujahr}>
            {baujahr.feld}
          </Zeile>
          <Zeile label="Nettokaltmiete Ist p. a." ergebnis={eur(r.nkmIstPa)} />
          <Zeile label="Nettokaltmiete Neuvermietung p. a." ergebnis={eur(r.nkmNeuPa)} />
        </Karte>

        <Karte
          titel="2. Ankauf"
          hinweis={`${paket ? "Paket: Angebot je Haus. " : ""}Grunderwerbsteuer aus dem Bundesland (${BUNDESLAND_NAMEN[objekt.bundesland] ?? objekt.bundesland}), überschreibbar.`}
        >
          {e.angebote.map((a) => (
            <Zeile
              key={a.haus}
              label={paket ? `Angebotspreis ${a.haus}` : "Angebotspreis"}
              einheit="€"
            >
              <Eingabe
                label={`Angebotspreis ${a.haus}`}
                art="betrag"
                wert={kalk.angebote?.[a.haus] ?? null}
                vorgabe={a.preis || null}
                setWert={(v) => setze({ angebote: { ...kalk.angebote, [a.haus]: v } })}
              />
            </Zeile>
          ))}
          <Zeile
            label="Grunderwerbsteuer"
            einheit="%"
            ergebnis={eur((angebotSumme * e.grestProzent) / 100)}
            {...grest}
          >
            {grest.feld}
          </Zeile>
          <Zeile
            label="Notar / Grundbuch"
            einheit="%"
            ergebnis={eur((angebotSumme * e.notarProzent) / 100)}
            {...notar}
          >
            {notar.feld}
          </Zeile>
          <Zeile
            label="Maklerprovision"
            einheit="%"
            ergebnis={eur((angebotSumme * e.maklerProzent) / 100)}
            {...makler}
          >
            {makler.feld}
          </Zeile>
          <Summenzeile label="Kaufnebenkosten zum Angebot" wert={eur(angebotSumme * r.nkSatz)} />
        </Karte>

        <Karte
          titel="3. Verkauf"
          hinweis="Einzelvertrieb nach Aufteilung. Preise je Einheit in der Einheitenliste."
        >
          <Zeile label="Verkaufserlöse gesamt" ergebnis={eur(r.erloes)} />
          <Zeile
            label="Ø Verkaufspreis je m²"
            ergebnis={r.flaeche > 0 ? eur(r.erloes / r.flaeche) : "—"}
          />
          <Zeile label="Vertriebskosten" einheit="%" ergebnis={eur(r.vertrieb)} {...vertrieb}>
            {vertrieb.feld}
          </Zeile>
        </Karte>

        <Karte
          titel="4. Kosten"
          hinweis="Sanierung = Allgemein + je Einheit (Einheitenliste), oder im Detail über den Reiter Sanierung."
        >
          <Zeile label="Sanierung Allgemein" einheit="€" {...allgemein}>
            {allgemein.feld}
          </Zeile>
          <Zeile label="Sanierung je Einheit" ergebnis={eur(r.sanierungEinheiten)} />
          <Summenzeile label="Sanierung gesamt" wert={eur(r.sanierung)} stark={false} />
          <Zeile label="Rücklagen Verwaltung / WEG" einheit="€" {...ruecklagen}>
            {ruecklagen.feld}
          </Zeile>
          <Zeile label="Puffer" einheit="€" {...puffer}>
            {puffer.feld}
          </Zeile>
        </Karte>

        <Karte
          titel="5. Finanzierung"
          hinweis="Mieteinnahmen während des Abverkaufs werden gegengerechnet."
        >
          <Zeile label="Eigenkapital-Quote" einheit="%" {...ek}>
            {ek.feld}
          </Zeile>
          <Zeile label="Zinssatz p. a." einheit="%" {...zins}>
            {zins.feld}
          </Zeile>
          <Zeile label="Laufzeit Projekt" einheit="Mon." {...laufzeit}>
            {laufzeit.feld}
          </Zeile>
          <Zeile
            label="Anteil vermietet während Abverkauf"
            einheit="%"
            ergebnis={eur(r.mieteWaehrendAbverkauf)}
            {...mietanteil}
          >
            {mietanteil.feld}
          </Zeile>
        </Karte>

        <Karte titel="6. Ziel" hinweis="Daraus rechnet sich rückwärts der maximale Kaufpreis.">
          <Zeile label="Zielmarge auf Erlös" einheit="%" ergebnis={eur(r.marge)} {...ziel}>
            {ziel.feld}
          </Zeile>
        </Karte>
      </div>

      {/* ----- Ergebnis ----- */}
      <div className="flex min-w-0 flex-[1_1_25rem] flex-col gap-3.5 md:sticky md:top-[calc(var(--kopf-hoehe,0px)+12px)] xl:flex-[0_0_calc(48%-0.5rem)]">
        <div className="grid grid-cols-3 gap-2.5">
          {[
            {
              name: "Max. Kaufpreis",
              wert: f.eurKurz(r.maxKaufpreis),
              unter: `bei ${pz(e.zielmargeProzent / 100)} Zielmarge`,
              ton: "",
            },
            {
              name: "Angebot gesamt",
              wert: f.eurKurz(r.angebot),
              unter: paket ? e.angebote.map((a) => a.haus).join(" + ") : "Angebotspreis",
              ton: "",
            },
            {
              name: "Spielraum",
              wert: f.eurKurz(r.spielraum),
              unter: r.spielraum >= 0 ? "Angebot passt" : "Angebot zu hoch",
              ton: r.spielraum >= 0 ? GUT : SCHLECHT,
            },
          ].map((k) => (
            <div key={k.name} className="rounded-xl border border-linie bg-flaeche px-3 py-2.5">
              <div className="truncate text-[0.56rem] font-semibold tracking-[0.18em] uppercase text-grau">
                {k.name}
              </div>
              <div className={cn("zahl mt-1 truncate text-[1rem] font-semibold text-tinte", k.ton)}>
                {k.wert}
              </div>
              <div className="truncate text-[0.62rem] text-grau">{k.unter}</div>
            </div>
          ))}
        </div>

        <Karte titel="Ergebnis · Projekt gesamt">
          <div className="grid min-h-7 grid-cols-[46%_27%_27%] items-center bg-flaeche-hoch text-[0.6rem] font-semibold tracking-[0.14em] uppercase text-grau">
            <div />
            <div className="px-2.5 text-right">Zum Angebot</div>
            <div className="px-2.5 text-right">Max. bei {pz(e.zielmargeProzent / 100)}</div>
          </div>
          {zeilen.map(([label, wert, art]) => (
            <div
              key={label}
              className={cn(
                "grid min-h-[28px] grid-cols-[46%_27%_27%] items-center border-b border-linie text-[0.78rem] last:border-b-0",
                art === "summe" && "border-t border-t-linie-stark font-bold",
              )}
            >
              <div className="truncate px-2.5 text-grau-stark">{label}</div>
              <div
                className={cn(
                  "zahl truncate px-2.5 text-right text-tinte",
                  art === "farbig" && ton(r.zumAngebot),
                )}
              >
                {wert(r.zumAngebot)}
              </div>
              <div
                className={cn(
                  "zahl truncate px-2.5 text-right text-tinte",
                  art === "farbig" && ton(r.beiZielmarge),
                )}
              >
                {wert(r.beiZielmarge)}
              </div>
            </div>
          ))}
        </Karte>

        <Karte
          titel="Je Haus · Kaufpreis anteilig nach Verkaufserlös"
          hinweis="Negativ = Angebot liegt über dem, was die Zielmarge erlaubt."
        >
          <div className="grid min-h-7 grid-cols-[34%_22%_22%_22%] items-center bg-flaeche-hoch text-[0.6rem] font-semibold tracking-[0.14em] uppercase text-grau">
            <div className="px-2.5">Haus</div>
            <div className="px-2.5 text-right">Angebot</div>
            <div className="px-2.5 text-right">Max. anteilig</div>
            <div className="px-2.5 text-right">Differenz</div>
          </div>
          {r.haeuser.map((h) => (
            <div
              key={h.haus}
              className="grid min-h-[28px] grid-cols-[34%_22%_22%_22%] items-center border-b border-linie text-[0.78rem] last:border-b-0"
            >
              <div className="flex items-center gap-1.5 truncate px-2.5 text-grau-stark">
                <Building size={12} className="shrink-0" />
                {h.haus}
              </div>
              <div className="zahl px-2.5 text-right">{eur(h.angebot)}</div>
              <div className="zahl px-2.5 text-right">{eur(h.max)}</div>
              <div
                className={cn(
                  "zahl px-2.5 text-right font-semibold",
                  h.differenz >= 0 ? GUT : SCHLECHT,
                )}
              >
                {eur(h.differenz)}
              </div>
            </div>
          ))}
        </Karte>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Einheiten                                                            */
/* ------------------------------------------------------------------ */

function Einheitenliste({
  eingabe: e,
  r,
  kalk,
  setzeListe,
  vorgabe,
  mfh,
  meldung,
  anlegen,
}: {
  eingabe: ReturnType<typeof mfhEingabe>;
  r: ReturnType<typeof berechneMfh>;
  kalk: MfhKalkulation;
  setzeListe: (l: MfhEinheit[]) => void;
  vorgabe: Vorgabe;
  mfh: MfhVorgaben;
  meldung: string | null;
  anlegen: () => void;
}) {
  const zielW = vorgabe(
    "zielrenditeProzent",
    "Zielrendite Käufer Wohnungen",
    "satz",
    mfh.zielrenditeProzent,
  );
  const zielG = vorgabe(
    "zielrenditeGewerbeProzent",
    "Zielrendite Käufer Gewerbe",
    "satz",
    mfh.zielrenditeGewerbeProzent,
  );
  const allgemein = vorgabe("sanierungAllgemein", "Sanierung Allgemein", "betrag", 0);
  const haeuser = haeuserVon(e.einheiten, "");

  function aendere(i: number, teil: Partial<MfhEinheit>) {
    setzeListe(e.einheiten.map((x, j) => (j === i ? { ...x, ...teil } : x)));
  }
  function hinzufuegen() {
    const letzte = e.einheiten.at(-1);
    setzeListe([
      ...e.einheiten,
      {
        id: neueId("mfh"),
        lage: `WE ${e.einheiten.length + 1}`,
        haus: letzte?.haus ?? "",
        typ: "wohnung",
        status: "",
        flaeche: 0,
        vkQm: letzte?.vkQm ?? 0,
        sanierung: 0,
        nkmIst: 0,
        nkmNeu: 0,
      },
    ]);
  }

  const zelle = "px-2 py-1";
  const feld =
    "zahl h-6 w-full min-w-0 rounded-md border border-[#F0D58A] bg-[#FFF8E1] px-1.5 text-right text-[0.76rem] text-tinte focus:outline focus:outline-2 focus:outline-tinte";
  const text = feld.replace("text-right", "text-left").replace("zahl ", "");

  const kacheln = [
    { name: "Fläche", wert: `${dez(r.flaeche)} m²`, unter: `${e.einheiten.length} Einheiten` },
    {
      name: "Verkaufserlöse",
      wert: f.eurKurz(r.erloes),
      unter: `Ø ${r.flaeche > 0 ? eur(r.erloes / r.flaeche) : "—"} je m²`,
    },
    {
      name: "Miete Ist",
      wert: f.eurKurz(r.nkmIstPa),
      unter: `p. a. · Rendite ${pz(r.erloes > 0 ? r.nkmIstPa / r.erloes : null)}`,
    },
    {
      name: "Miete neu",
      wert: f.eurKurz(r.nkmNeuPa),
      unter: `p. a. · Rendite ${pz(r.erloes > 0 ? r.nkmNeuPa / r.erloes : null)}`,
    },
    { name: "Sanierung", wert: f.eurKurz(r.sanierung), unter: "inkl. Allgemein" },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {kacheln.map((k) => (
          <div key={k.name} className="rounded-xl border border-linie bg-flaeche px-3 py-2.5">
            <div className="text-[0.56rem] font-semibold tracking-[0.18em] uppercase text-grau">
              {k.name}
            </div>
            <div className="zahl mt-1 truncate text-[1rem] font-semibold text-tinte">{k.wert}</div>
            <div className="truncate text-[0.62rem] text-grau">{k.unter}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-linie bg-flaeche px-3 py-2 text-[0.74rem] text-grau-stark">
        <span>Rendite, die Käufer erwarten:</span>
        <span className="flex items-center gap-1.5">
          Wohnungen <span className="w-16">{zielW.feld}</span> %
          {zielW.ueberschrieben && (
            <button
              type="button"
              onClick={zielW.zuruecksetzen}
              aria-label="Vorgabe"
              className="druckbar text-grau"
            >
              <RotateCcw size={10} />
            </button>
          )}
        </span>
        <span className="flex items-center gap-1.5">
          Gewerbe <span className="w-16">{zielG.feld}</span> %
          {zielG.ueberschrieben && (
            <button
              type="button"
              onClick={zielG.zuruecksetzen}
              aria-label="Vorgabe"
              className="druckbar text-grau"
            >
              <RotateCcw size={10} />
            </button>
          )}
        </span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-linie bg-flaeche">
        <table className="w-full min-w-[78rem] text-left text-[0.76rem]">
          <thead>
            <tr className="bg-flaeche-hoch text-[0.56rem] font-semibold tracking-[0.12em] uppercase text-grau">
              <th className={zelle}>Lage</th>
              <th className={zelle}>Haus</th>
              <th className={zelle}>Typ</th>
              <th className={zelle}>Status</th>
              <th className={cn(zelle, "text-right")}>m²</th>
              <th className={cn(zelle, "text-right")}>NKM Ist</th>
              <th className={cn(zelle, "text-right")}>€/m²</th>
              <th className={cn(zelle, "text-right")}>NKM neu</th>
              <th className={cn(zelle, "text-right")}>VK €/m²</th>
              <th className={cn(zelle, "text-right")}>Abgabepreis</th>
              <th className={cn(zelle, "text-right")}>Rend. Ist</th>
              <th className={cn(zelle, "text-right")}>Rend. neu</th>
              <th className={cn(zelle, "text-right")}>Sanierung</th>
              <th className={cn(zelle, "text-right")}>Check</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-linie bg-flaeche-hoch/40">
              <td className={cn(zelle, "font-medium text-tinte")} colSpan={12}>
                Allgemein (Haus, Aufteilung)
              </td>
              <td className={cn(zelle, "w-28")}>{allgemein.feld}</td>
              <td colSpan={2} />
            </tr>
            {r.einheiten.map((x, i) => (
              <tr key={x.id} className="border-t border-linie">
                <td className={cn(zelle, "w-36")}>
                  <input
                    defaultValue={x.lage}
                    onBlur={(ev) =>
                      ev.target.value !== x.lage && aendere(i, { lage: ev.target.value })
                    }
                    aria-label="Lage"
                    className={text}
                  />
                </td>
                <td className={cn(zelle, "w-32")}>
                  <input
                    defaultValue={x.haus}
                    list="mfh-haeuser"
                    onBlur={(ev) =>
                      ev.target.value !== x.haus && aendere(i, { haus: ev.target.value.trim() })
                    }
                    aria-label="Haus"
                    placeholder="—"
                    className={text}
                  />
                </td>
                <td className={zelle}>
                  <select
                    value={x.typ}
                    onChange={(ev) => aendere(i, { typ: ev.target.value as MfhEinheit["typ"] })}
                    aria-label="Typ"
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.66rem] font-semibold",
                      x.typ === "gewerbe"
                        ? "bg-[#E4EAF2] text-[#38506E]"
                        : "bg-flaeche-hoch text-grau-stark",
                    )}
                  >
                    <option value="wohnung">Wohnung</option>
                    <option value="gewerbe">Gewerbe</option>
                  </select>
                </td>
                <td className={cn(zelle, "w-40")}>
                  <input
                    defaultValue={x.status}
                    onBlur={(ev) =>
                      ev.target.value !== x.status && aendere(i, { status: ev.target.value })
                    }
                    aria-label="Status"
                    placeholder="Vermietet …"
                    className={text}
                  />
                </td>
                <td className={cn(zelle, "w-20")}>
                  <Eingabe
                    label="Fläche"
                    art="satz"
                    wert={x.flaeche || null}
                    setWert={(v) => aendere(i, { flaeche: v ?? 0 })}
                  />
                </td>
                <td className={cn(zelle, "w-24")}>
                  <Eingabe
                    label="NKM Ist"
                    art="betrag"
                    wert={x.nkmIst || null}
                    setWert={(v) => aendere(i, { nkmIst: v ?? 0 })}
                  />
                </td>
                <td className={cn(zelle, "zahl text-right text-grau")}>
                  {x.flaeche > 0 ? `${dez(x.nkmIst / x.flaeche)} €` : "—"}
                </td>
                <td className={cn(zelle, "w-24")}>
                  <Eingabe
                    label="NKM neu"
                    art="betrag"
                    wert={x.nkmNeu || null}
                    setWert={(v) => aendere(i, { nkmNeu: v ?? 0 })}
                  />
                </td>
                <td className={cn(zelle, "w-24")}>
                  <Eingabe
                    label="VK pro m²"
                    art="betrag"
                    wert={x.vkQm || null}
                    setWert={(v) => aendere(i, { vkQm: v ?? 0 })}
                  />
                </td>
                <td className={cn(zelle, "zahl text-right font-medium text-tinte")}>
                  {eur(x.preis)}
                </td>
                <td className={cn(zelle, "zahl text-right")}>{pz(x.renditeIst)}</td>
                <td className={cn(zelle, "zahl text-right")}>{pz(x.renditeNeu)}</td>
                <td className={cn(zelle, "w-24")}>
                  <Eingabe
                    label="Sanierung"
                    art="betrag"
                    wert={x.sanierung || null}
                    setWert={(v) => aendere(i, { sanierung: v ?? 0 })}
                  />
                </td>
                <td
                  className={cn(
                    zelle,
                    "zahl text-right font-semibold whitespace-nowrap",
                    x.check >= 0 ? GUT : SCHLECHT,
                  )}
                  title={`Preis bei ${pz((x.typ === "gewerbe" ? e.zielrenditeGewerbeProzent : e.zielrenditeProzent) / 100)} Rendite: ${eur(x.preisBeiZielrendite)}`}
                >
                  {x.check >= 0 ? "passt" : `−${f.eurKurz(Math.abs(x.check))}`}
                </td>
                <td className="pr-2">
                  <button
                    type="button"
                    onClick={() => setzeListe(e.einheiten.filter((_, j) => j !== i))}
                    aria-label={`${x.lage} entfernen`}
                    className="druckbar flex size-6 items-center justify-center rounded-full text-grau hover:text-[#9A2727]"
                  >
                    <X size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-linie-stark font-bold text-tinte">
              <td className={zelle} colSpan={4}>
                Gesamt
              </td>
              <td className={cn(zelle, "zahl text-right")}>{dez(r.flaeche)}</td>
              <td className={cn(zelle, "zahl text-right")}>{eur(r.nkmIstPa / 12)}</td>
              <td className={cn(zelle, "zahl text-right")}>
                {r.flaeche > 0 ? `${dez(r.nkmIstPa / 12 / r.flaeche)} €` : "—"}
              </td>
              <td className={cn(zelle, "zahl text-right")}>{eur(r.nkmNeuPa / 12)}</td>
              <td className={cn(zelle, "zahl text-right")}>
                {r.flaeche > 0 ? eur(r.erloes / r.flaeche) : "—"}
              </td>
              <td className={cn(zelle, "zahl text-right")}>{eur(r.erloes)}</td>
              <td className={cn(zelle, "zahl text-right")}>
                {pz(r.erloes > 0 ? r.nkmIstPa / r.erloes : null)}
              </td>
              <td className={cn(zelle, "zahl text-right")}>
                {pz(r.erloes > 0 ? r.nkmNeuPa / r.erloes : null)}
              </td>
              <td className={cn(zelle, "zahl text-right")}>{eur(r.sanierungEinheiten)}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
        <datalist id="mfh-haeuser">
          {haeuser.filter(Boolean).map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={hinzufuegen}
          className="druckbar flex items-center gap-1.5 rounded-full border border-linie-stark px-3.5 py-1.5 text-[0.66rem] font-semibold text-tinte"
        >
          <Plus size={12} /> Einheit
        </button>
        <button
          type="button"
          onClick={anlegen}
          disabled={e.einheiten.length === 0}
          title="Übernimmt die Liste in die Einheiten des Objekts — bestehende werden ergänzt, nichts gelöscht"
          className="druckbar flex items-center gap-1.5 rounded-full bg-tinte px-3.5 py-1.5 text-[0.66rem] font-semibold text-grund disabled:opacity-30"
        >
          <Upload size={12} /> Als Einheiten anlegen
        </button>
        {meldung && <span className="text-[0.7rem] text-[#0C5E3A]">{meldung}</span>}
        {!kalk.einheiten && e.einheiten.length > 0 && (
          <span className="text-[0.66rem] text-grau">
            Liste aus den Einheiten des Objekts übernommen.
          </span>
        )}
      </div>
      <p className="text-[0.66rem] leading-relaxed text-grau">
        Check: Abgabepreis gegen den Preis, bei dem ein Käufer mit der Neuvermietungsmiete seine
        Zielrendite erreicht (Gewerbe mit eigener Zielrendite). Grün = Preis trägt sich über die
        Miete, rot = Betrag, um den der Preis darüber liegt.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sanierung im Detail                                                  */
/* ------------------------------------------------------------------ */

function SanierungDetail({
  kalk,
  setze,
  flaeche,
  etw,
  uebernehmen,
}: {
  kalk: MfhKalkulation;
  setze: (t: Partial<MfhKalkulation>) => void;
  flaeche: number;
  etw: ReturnType<typeof useEinstellungen>["vorgaben"];
  uebernehmen: (summe: number) => void;
}) {
  const [alle, setAlle] = useState(false);
  const summen = mfhKatalogSumme(kalk, etw, flaeche);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-[0.72rem] leading-relaxed text-grau">
          Gleicher Katalog wie bei der Wohnung, dazu Treppenhaus & Gemeinschaft. Flächenpositionen
          rechnen mit der Gesamtfläche ({dez(flaeche)} m²). Einzelne Wohnungen pflegst du in der
          Einheitenliste.
        </p>
        <button
          type="button"
          onClick={() => uebernehmen(summen.gesamt)}
          disabled={summen.gesamt <= 0}
          className="druckbar rounded-full bg-tinte px-3.5 py-1.5 text-[0.66rem] font-semibold text-grund disabled:opacity-30"
        >
          Als Sanierung „Allgemein“ übernehmen ({f.eurKurz(summen.gesamt)})
        </button>
      </div>
      <Katalog
        kalk={kalk}
        vorgaben={etw}
        wohnflaeche={flaeche}
        summen={summen}
        alleZeigen={alle}
        setAlleZeigen={setAlle}
        setze={setze}
        gewerke={MFH_KATALOG}
        preisVon={(id, standard) => mfhPreis(id, standard, kalk, etw)}
        titel="Sanierung im Detail · ganzes Haus"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Einstellungen                                                        */
/* ------------------------------------------------------------------ */

export function KalkulationsVorgabenMfh() {
  const { mfhVorgaben: v, mfhVorgabenSetzen, mfhVorgabenZuruecksetzen } = useEinstellungen();
  const [runde, setRunde] = useState(0);
  const felder: [keyof MfhVorgaben, string, string, "betrag" | "satz"][] = [
    ["zielmargeProzent", "Zielmarge auf Erlös", "%", "satz"],
    ["zielrenditeProzent", "Zielrendite Käufer Wohnungen", "%", "satz"],
    ["zielrenditeGewerbeProzent", "Zielrendite Käufer Gewerbe", "%", "satz"],
    ["ekQuoteProzent", "Eigenkapital-Quote", "%", "satz"],
    ["zinsProzent", "Zinssatz p. a.", "%", "satz"],
    ["laufzeitMonate", "Laufzeit Projekt", "Mon.", "satz"],
    ["mietanteilProzent", "Anteil vermietet während Abverkauf", "%", "satz"],
    ["notarProzent", "Notar / Grundbuch", "%", "satz"],
    ["vertriebProzent", "Vertriebskosten", "%", "satz"],
    ["ruecklagen", "Rücklagen Verwaltung / WEG", "€", "betrag"],
    ["puffer", "Puffer", "€", "betrag"],
  ];
  return (
    <div key={runde}>
      <div className="mt-5 max-w-xl overflow-hidden rounded-[18px] border border-linie bg-flaeche">
        {felder.map(([k, titel, einheit, art]) => (
          <Zeile
            key={k}
            label={titel}
            einheit={einheit}
            ueberschrieben={v[k] !== STANDARD_MFH_VORGABEN[k]}
            zuruecksetzen={() => mfhVorgabenSetzen({ [k]: STANDARD_MFH_VORGABEN[k] })}
          >
            <Eingabe
              label={titel}
              art={art}
              wert={v[k] === STANDARD_MFH_VORGABEN[k] ? null : v[k]}
              vorgabe={STANDARD_MFH_VORGABEN[k]}
              setWert={(x) => mfhVorgabenSetzen({ [k]: x ?? STANDARD_MFH_VORGABEN[k] })}
            />
          </Zeile>
        ))}
      </div>
      <p className="mt-3 text-[0.64rem] text-grau">
        Grunderwerbsteuer aus dem Bundesland, Makler aus dem Objekt. Sanierungspreise wie bei der
        ETW (Katalogpreise oben).
      </p>
      <button
        type="button"
        onClick={() => {
          mfhVorgabenZuruecksetzen();
          setRunde((x) => x + 1);
        }}
        className="druckbar mt-4 flex items-center gap-2 rounded-full border border-linie px-4 py-2 text-[0.64rem] font-medium tracking-[0.12em] uppercase text-grau-stark"
      >
        <RotateCcw size={11} strokeWidth={2} />
        Auf Vorlage zurücksetzen
      </button>
    </div>
  );
}
