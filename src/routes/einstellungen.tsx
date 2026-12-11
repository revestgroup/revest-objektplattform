/**
 * Einstellungen.
 *
 * Aufgebaut nach dem, was man einstellen kann, nicht nach dem, was im Code
 * zusammenliegt: erst die Schalter, dann die festen Angaben zu Region und
 * Ablage, zuletzt die Vorschaudaten.
 *
 * Ein Schalter, der heute nichts bewirkt, trägt sichtbar „Phase 2“. Lieber
 * ein ehrlicher Vermerk als die Täuschung, man hätte gerade etwas umgestellt.
 */
import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, Minus, RotateCcw } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { Seitenkopf } from "../components/AppLayout";
import { Regler } from "../components/Felder";
import { SuchprofilPflegen } from "../components/Eingang";
import { KalkulationsVorgaben } from "../components/KalkulationEtw";
import { KategorienPflegen } from "./kontakte";
import { useAuth } from "../lib/auth";
import {
  DATENQUELLE,
  supabaseKonfiguration,
  verbindungPruefen,
  type Verbindung,
} from "../lib/db/client";
import { GRUPPEN } from "../lib/einstellungen";
import { useEingang } from "../lib/eingangStore";
import { useEinstellungen } from "../lib/einstellungenStore";
import { DOKUMENT_ORDNER, BUNDESLAND_NAMEN, GRUNDERWERBSTEUER, f } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { STADTTEIL_NAMEN } from "../lib/stadtteile";
import { RoutinenPflegen } from "../components/RoutinenPflegen";
import { GesellschaftenPflegen } from "../components/GesellschaftenPflegen";
import { PostfachVerbinden } from "../components/PostfachVerbinden";
import { POSTFACH_MOEGLICH } from "../lib/db/postfach";
import { VorlagePflegen } from "../components/Uebergabe";
import { KalkulationsVorgabenMfh } from "../components/KalkulationMfh";
import { cn } from "../lib/utils";
import { BEREICHE, freigebbar } from "../lib/bereiche";
import { useVermietung } from "../lib/vermietungStore";

const REITER = [
  ["allgemein", "Allgemein"],
  ["gesellschaften", "Gesellschaften"],
  ["ankauf", "Ankauf / Suchprofil"],
  ["backoffice", "Backoffice"],
  ["darstellung", "Darstellung"],
  ["ziele", "Ziele"],
] as const;
type Reiter = (typeof REITER)[number][0];

export const Route = createFileRoute("/einstellungen")({
  component: EinstellungenSeite,
  validateSearch: (s: Record<string, unknown>): { reiter?: Reiter } =>
    REITER.some(([id]) => id === s.reiter) ? { reiter: s.reiter as Reiter } : {},
});

const ReiterKontext = createContext<Reiter>("allgemein");
/**
 * `lokal`: speichert bis S4b–d nur im Browser — im Modus supabase ausgeblendet, damit nichts eingegeben
 * wird, das verloren geht.
 */
function Teil({ r, lokal, children }: { r: Reiter; lokal?: boolean; children: ReactNode }) {
  const aktiv = useContext(ReiterKontext);
  if (lokal && DATENQUELLE === "supabase") return null;
  return aktiv === r ? <>{children}</> : null;
}

/** Reiter, die im Modus supabase nur Lokales enthalten. */
const NUR_LOKAL: Reiter[] = ["ankauf", "darstellung", "ziele"];

const PHASE_2 = [
  "Supabase als Datenbank — Objekte, Einheiten und Verlauf werden echt gespeichert",
  "Google Drive: jeder Ordner der Ablage wird im Shared Drive angelegt und gespiegelt",
  "Dateien liegen im Drive, die Plattform zeigt nur noch darauf",
  "Übergabe an AUVERO, sobald eine Einheit auf „Im Vertrieb“ geht",
  "Weitere Städte: Augsburg, Stuttgart, Memmingen",
  "Mehrere Nutzer mit Rollen statt eines festen Zugangs",
];

function EinstellungenSeite() {
  const gewuenscht = Route.useSearch().reiter ?? "allgemein";
  const reiter: Reiter =
    DATENQUELLE === "supabase" && NUR_LOKAL.includes(gewuenscht) ? "allgemein" : gewuenscht;
  const { nutzer } = useAuth();
  const { objekte, zuruecksetzen: objekteZurueck } = useObjekte();
  const { garantien, mieter, zuruecksetzen: garantienZurueck } = useVermietung();
  const { einstellungen, umschalten, zuruecksetzen: einstellungenZurueck } = useEinstellungen();
  const { zuruecksetzen: eingangZurueck } = useEingang();
  const [frage, setFrage] = useState(false);

  const ulm = STADTTEIL_NAMEN.filter((s) => s.stadt === "Ulm").length;
  const neuUlm = STADTTEIL_NAMEN.filter((s) => s.stadt === "Neu-Ulm").length;

  const aktiveSchalter = GRUPPEN.flatMap((g) => g.eintraege).filter(
    (e) => einstellungen[e.schluessel],
  ).length;

  return (
    <>
      <Seitenkopf titel="Einstellungen" />

      {/* Befund 17: Unterreiter statt einer langen Seite. */}
      <nav className="flex flex-wrap gap-1.5 border-b border-linie px-4 py-3 sm:px-6 md:px-10">
        {REITER.filter(([id]) => DATENQUELLE !== "supabase" || !NUR_LOKAL.includes(id)).map(
          ([id, titel]) => (
            <Link
              key={id}
              to="/einstellungen"
              search={{ reiter: id }}
              className={cn(
                "druckbar rounded-full border px-3.5 py-1.5 text-[0.7rem] font-medium",
                reiter === id
                  ? "border-tinte bg-tinte text-grund"
                  : "border-linie bg-flaeche text-grau-stark hover:text-tinte",
              )}
            >
              {titel}
            </Link>
          ),
        )}
      </nav>

      {/* Trennlinien nur zwischen den Großabschnitten — innerhalb reicht der
          Abstand. Jede Zeile ihre eigene Linie ergäbe ein Gitter aus Strichen. */}
      <ReiterKontext.Provider value={reiter}>
        <div className="divide-y divide-linie">
          {/* ----- Konto ----- */}
          <Teil r="allgemein">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Zugang</h2>
              {nutzer && (
                <dl className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:max-w-2xl">
                  {[
                    ["Name", nutzer.name],
                    ["Rolle", nutzer.rolle],
                    ["E-Mail", nutzer.email],
                    ["Gesellschaft", "Revest Projekt GmbH"],
                  ].map(([titel, wert]) => (
                    <div key={titel}>
                      <dt className="mini-label">{titel}</dt>
                      <dd className="mt-1.5 text-[0.84rem] text-tinte">{wert}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </Teil>

          {/* ----- Bereiche freigeben (nur GF) ----- */}
          <Teil r="allgemein">
            {nutzer?.profilRolle === "gf" && (
              <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
                <h2 className="mini-label">Bereiche freigeben</h2>
                <BereicheFreigeben />
              </section>
            )}
          </Teil>

          {/* ----- Postfach info@ (Q0, nur GF) ----- */}
          <Teil r="allgemein">
            {nutzer?.profilRolle === "gf" && POSTFACH_MOEGLICH && (
              <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
                <h2 className="mini-label">Postfach</h2>
                <PostfachVerbinden />
              </section>
            )}
          </Teil>

          {/* ----- Datenquelle (Phase 2) ----- */}
          <Teil r="allgemein">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Datenquelle</h2>
              <Datenquellefeld />
            </section>
          </Teil>

          {/* ----- Schalter ----- */}
          <Teil r="darstellung" lokal>
            {GRUPPEN.map((gruppe) => (
              <section key={gruppe.titel} className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
                <h2 className="mini-label">{gruppe.titel}</h2>
                {/* Weder Kästen noch Striche: die Zeilen gehören zusammen, und der
                Schalter rechts markiert den Rand jeder Zeile schon selbst. */}
                <div className="mt-6 -ml-2 flex max-w-3xl flex-col gap-1">
                  {gruppe.eintraege.map((e) => (
                    <Regler
                      key={e.schluessel}
                      titel={e.titel}
                      vermerk={e.wirkt ? undefined : "kommt noch"}
                      an={einstellungen[e.schluessel]}
                      umschalten={() => umschalten(e.schluessel)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </Teil>

          {/* ----- Gesellschaften ----- */}
          <Teil r="gesellschaften">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Gesellschaften</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Eine Liste für Deal, Objekt, Backoffice, Bankpaket und Qonto. Entfernt wird nichts —
                „aktiv“ aus nimmt eine Gesellschaft aus den Auswahllisten.
              </p>
              <GesellschaftenPflegen />
            </section>
          </Teil>

          {/* ----- Übergabe ----- */}
          <Teil r="ankauf" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Vorlage Übergabeprotokoll</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Einmal für alle Projekte. Im Reiter Übergabe steht dann nur noch „Vorlage öffnen“.
              </p>
              <VorlagePflegen />
            </section>
          </Teil>

          {/* ----- Kontakte ----- */}
          <Teil r="ankauf" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Kontaktkategorien</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Aus monday übernommen, in vier Gruppen. Genutzte Kategorien lassen sich nicht
                entfernen.
              </p>
              <KategorienPflegen />
            </section>
          </Teil>

          {/* ----- Ankauf-Eingang ----- */}
          <Teil r="ankauf" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Suchprofil Ankauf</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Was nicht passt, steht im Eingang unten und ist markiert — aussortiert wird es nicht
                automatisch.
              </p>
              <SuchprofilPflegen />
            </section>
          </Teil>

          {/* ----- Backoffice-Routine ----- */}
          <Teil r="backoffice">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Backoffice-Routine</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Checkliste in der Backoffice-Ansicht des Cockpits, täglich frisch. Minuten und
                Kategorie ergeben die Zeit je Woche und die Hochrechnung pro Monat.
              </p>
              <RoutinenPflegen />
            </section>
          </Teil>

          {/* ----- Kalender ----- */}
          <Teil r="backoffice" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Google Kalender</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Kalender-ID für „Kalender“ und die Termine auf der Startseite. Zu finden in Google
                Kalender → Einstellungen → Kalender auswählen → „Kalender integrieren“ → Kalender-ID
                (beim eigenen Kalender die E-Mail-Adresse). Ein privater Kalender ist nur sichtbar,
                wenn du im selben Browser bei Google angemeldet bist.
              </p>
              <Kalenderfeld />
            </section>
          </Teil>

          {/* ----- Ziele ----- */}
          <Teil r="ziele" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Ziele</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Die eine Stelle für alle Ziele: Cockpit (Zahlenleiste), Persönlich (Ziele des
                Jahres, je Quartal gerechnet) und Auswertung (umgerechnet auf den gewählten
                Zeitraum) lesen von hier. Leer heißt: kein Ziel.
              </p>
              <Zielfelder />
            </section>
          </Teil>

          {/* ----- Bankverbindung ----- */}
          <Teil r="gesellschaften" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Bankverbindung für Abrechnungen</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Steht in der Abrechnung an Käufer (Nachberechnung). Nur in diesem Browser
                gespeichert.
              </p>
              <Bankfelder />
            </section>
          </Teil>

          {/* ----- Kalkulation ----- */}
          <Teil r="ankauf" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Kalkulation ETW</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Standardwerte für jede neue Kalkulation. Ein Objekt, das einen Wert selbst
                überschreibt, behält ihn. Leere Felder rechnen mit der Vorlage aus Timos Excel.
              </p>
              <KalkulationsVorgaben />
            </section>
          </Teil>

          <Teil r="ankauf" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Kalkulation MFH</h2>
              <p className="mt-2 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
                Standardwerte für Mehrfamilien- und Wohn-/Geschäftshäuser (Timos Excel
                „Grundkalkulation MFH“). Ein Objekt, das einen Wert selbst überschreibt, behält ihn.
              </p>
              <KalkulationsVorgabenMfh />
            </section>
          </Teil>

          {/* ----- Region ----- */}
          <Teil r="allgemein">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Region</h2>
              <dl className="mt-5 grid gap-x-10 gap-y-5 sm:grid-cols-3 lg:max-w-2xl">
                {[
                  [
                    "Ulm",
                    `${ulm} Stadtteile`,
                    `Grunderwerbsteuer ${f.prozent(GRUNDERWERBSTEUER.BW)}`,
                  ],
                  [
                    "Neu-Ulm",
                    `${neuUlm} Stadtteile`,
                    `Grunderwerbsteuer ${f.prozent(GRUNDERWERBSTEUER.BY)}`,
                  ],
                  ["Objekte", `${objekte.length} erfasst`, "in dieser Vorschau"],
                ].map(([titel, wert, unten]) => (
                  <div key={titel}>
                    <dt className="mini-label">{titel}</dt>
                    <dd className="zahl mt-1.5 text-[0.84rem] text-tinte">{wert}</dd>
                    <div className="mt-0.5 text-[0.65rem] text-grau">{unten}</div>
                  </div>
                ))}
              </dl>
              <p className="mt-5 text-[0.68rem] text-grau">
                Steuersätze hinterlegt für{" "}
                {Object.keys(GRUNDERWERBSTEUER)
                  .map((k) => `${BUNDESLAND_NAMEN[k]} ${f.prozent(GRUNDERWERBSTEUER[k])}`)
                  .join(" · ")}
              </p>
            </section>
          </Teil>

          {/* ----- Ordner ----- */}
          <Teil r="allgemein">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Ordnerstruktur</h2>
              {/* So wie im Google Drive: Hauptordner mit eingerückten Unterordnern.
              Die Nummer kommt aus dem Drive-Namen und trägt die Ordnung. */}
              <ol className="mt-5 flex flex-col gap-y-3 lg:max-w-2xl">
                {DOKUMENT_ORDNER.map((o) => (
                  <li
                    key={o.schluessel}
                    className={cn(
                      "flex items-baseline gap-3.5 text-[0.78rem]",
                      o.tiefe === 0 ? "text-tinte" : "text-grau-stark",
                    )}
                    style={{ paddingLeft: `${o.tiefe * 1.5}rem` }}
                  >
                    <span className="zahl shrink-0 text-[0.62rem] text-grau">{o.nummer}</span>
                    {o.titel}
                  </li>
                ))}
              </ol>
            </section>
          </Teil>

          {/* ----- Phase 2 ----- */}
          <Teil r="allgemein">
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Was noch kommt</h2>
              <ul className="mt-5 flex max-w-2xl flex-col gap-3.5">
                <li className="flex items-start gap-3">
                  <Spur fertig />
                  <span className="text-[0.8rem] text-tinte">
                    Vollständiges Frontend — Karte, Anlagemaske, Einheiten, Dokumente, Verlauf
                  </span>
                </li>
                {PHASE_2.map((t) => (
                  <li key={t} className="flex items-start gap-3">
                    <Spur />
                    <span className="text-[0.8rem] leading-relaxed text-grau">{t}</span>
                  </li>
                ))}
              </ul>
            </section>
          </Teil>

          {/* ----- Daten ----- */}
          <Teil r="allgemein" lokal>
            <section className="px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <h2 className="mini-label">Vorschaudaten</h2>
              <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-5">
                {[
                  ["Objekte", objekte.length],
                  ["Mietgarantien", garantien.length],
                  ["Mieter", mieter.length],
                  ["Schalter aktiv", aktiveSchalter],
                ].map(([titel, anzahl]) => (
                  <div key={titel}>
                    <dt className="mini-label">{titel}</dt>
                    <dd className="zahl mt-1 text-[0.84rem] text-tinte">{anzahl}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {!frage ? (
                  <button
                    type="button"
                    onClick={() => setFrage(true)}
                    className="druckbar flex items-center gap-2 rounded-full border border-linie-stark px-4 py-2.5 text-[0.66rem] font-medium tracking-[0.14em] uppercase text-tinte"
                  >
                    <RotateCcw size={13} strokeWidth={2} />
                    Zurücksetzen
                  </button>
                ) : (
                  <div className="eintritt flex flex-wrap items-center gap-3">
                    <span className="text-[0.76rem] text-tinte">Eigene Eingaben verwerfen?</span>
                    <button
                      type="button"
                      onClick={() => {
                        objekteZurueck();
                        garantienZurueck();
                        einstellungenZurueck();
                        eingangZurueck();
                        setFrage(false);
                      }}
                      className="druckbar rounded-full bg-tinte px-4 py-2.5 text-[0.66rem] font-semibold tracking-[0.14em] uppercase text-grund shadow-karte"
                    >
                      Ja, zurücksetzen
                    </button>
                    <button
                      type="button"
                      onClick={() => setFrage(false)}
                      className="druckbar rounded-full px-3 py-2.5 text-[0.66rem] tracking-[0.14em] uppercase text-grau hover:text-tinte"
                    >
                      Abbrechen
                    </button>
                  </div>
                )}
              </div>
            </section>
          </Teil>
          {DATENQUELLE === "supabase" && (
            <p className="px-4 py-6 text-[0.74rem] text-grau sm:px-6 md:px-10">
              Weitere Einstellungen (Suchprofil, Ziele, Kalkulation, Darstellung, Kontaktkategorien,
              Übergabevorlage, Bankverbindung, Kalender) kommen mit den nächsten Bereichen.
            </p>
          )}
        </div>
      </ReiterKontext.Provider>
    </>
  );
}

/** Erledigt oder offen — als Zeichen, nicht als Farbe. */
function Spur({ fertig }: { fertig?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "mt-[0.2rem] flex size-4 shrink-0 items-center justify-center rounded-full border",
        fertig ? "border-tinte bg-tinte text-grund" : "border-linie-stark text-grau",
      )}
    >
      {fertig ? <Check size={10} strokeWidth={3} /> : <Minus size={10} strokeWidth={2.5} />}
    </span>
  );
}

function Bankfelder() {
  const { bank, bankSetzen } = useEinstellungen();
  const feld =
    "h-9 w-full rounded-xl border border-linie bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";
  return (
    // key: nach dem Laden aus dem Speicher die Felder neu vorbelegen.
    <div
      key={`${bank.inhaber}|${bank.iban}`}
      className="mt-4 grid max-w-2xl gap-2.5 sm:grid-cols-2"
    >
      <label className="flex flex-col gap-1">
        <span className="mini-label">Kontoinhaber</span>
        <input
          className={feld}
          defaultValue={bank.inhaber}
          onBlur={(e) => bankSetzen({ ...bank, inhaber: e.target.value.trim() })}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="mini-label">IBAN</span>
        <input
          className={cn(feld, "zahl")}
          defaultValue={bank.iban}
          placeholder="DE.."
          onBlur={(e) => bankSetzen({ ...bank, iban: e.target.value.replace(/\s+/g, " ").trim() })}
        />
      </label>
    </div>
  );
}

function Zielfelder() {
  const { ziele, zieleSetzen } = useEinstellungen();
  const feld =
    "zahl h-9 w-full rounded-xl border border-linie bg-flaeche px-3 text-right text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";
  const zahl = (t: string) => {
    const n = Number(t.replace(/\./g, "").replace(",", "."));
    return t.trim() === "" || !Number.isFinite(n) ? null : n;
  };
  const felder = [
    ["leadsWoche", "Leads pro Woche"],
    ["besichtigungenMonat", "Besichtigungen pro Monat"],
    ["angeboteMonat", "Angebote pro Monat"],
    ["ankaeufeJahr", "Ankäufe pro Jahr"],
    ["jahresgewinn", "Jahresgewinn €"],
    ["haengtNachTagen", "Lead hängt nach Tagen"],
  ] as const;
  return (
    <div key={JSON.stringify(ziele)} className="mt-4 grid max-w-3xl gap-2.5 sm:grid-cols-3">
      {felder.map(([k, t]) => (
        <label key={k} className="flex flex-col gap-1">
          <span className="mini-label">{t}</span>
          <input
            className={feld}
            inputMode="numeric"
            defaultValue={ziele[k] ?? ""}
            onBlur={(e) => {
              const n = zahl(e.target.value);
              zieleSetzen(k === "haengtNachTagen" ? { haengtNachTagen: n ?? 21 } : { [k]: n });
            }}
          />
        </label>
      ))}
    </div>
  );
}

function Kalenderfeld() {
  const { kalenderId, kalenderIdSetzen } = useEinstellungen();
  return (
    <input
      key={kalenderId}
      defaultValue={kalenderId}
      onBlur={(e) => kalenderIdSetzen(e.target.value.trim())}
      placeholder="name@revest-projekt.de"
      aria-label="Google-Kalender-ID"
      className="mt-4 h-9 w-full max-w-md rounded-xl border border-linie bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none"
    />
  );
}

/** Phase 2, S1: Wo liegen die Daten, und erreicht die App Supabase? */
/**
 * Welche Bereiche sichtbar sind — für alle Nutzer, auch die GF. Im Modus
 * supabase lassen sich nur Bereiche freigeben, die schon in Supabase speichern.
 */
function BereicheFreigeben() {
  const { bereiche, bereicheSetzen } = useEinstellungen();
  const moeglich = freigebbar(DATENQUELLE);
  return (
    <>
      <p className="mt-3 max-w-prose text-[0.72rem] leading-relaxed text-grau">
        Nicht freigegebene Bereiche stehen nicht im Menü und sind per Adresse nicht erreichbar — für
        alle. Die Einstellungen bleiben immer erreichbar.
      </p>
      <div className="mt-5 -ml-2 flex max-w-3xl flex-col gap-1">
        {BEREICHE.map((b) => {
          const geht = moeglich.includes(b.id);
          const an = bereiche.includes(b.id);
          return (
            <Regler
              key={b.id}
              titel={b.titel}
              vermerk={geht ? undefined : "Noch nicht in Supabase"}
              an={an}
              umschalten={() => {
                if (!geht) return;
                bereicheSetzen(an ? bereiche.filter((x) => x !== b.id) : [...bereiche, b.id]);
              }}
            />
          );
        })}
      </div>
    </>
  );
}

function Datenquellefeld() {
  const [verbindung, setVerbindung] = useState<Verbindung | null>(null);
  useEffect(() => {
    let aktiv = true;
    void verbindungPruefen().then((v) => aktiv && setVerbindung(v));
    return () => {
      aktiv = false;
    };
  }, []);
  const projekt = supabaseKonfiguration()?.projekt;
  return (
    <div className="mt-4 flex max-w-2xl flex-col gap-1.5 text-[0.8rem] text-tinte">
      <span>
        {DATENQUELLE === "local"
          ? "Lokal — alle Daten liegen nur in diesem Browser."
          : `Supabase${projekt ? ` (Projekt ${projekt.slice(0, 6)}…)` : ""}`}
      </span>
      {verbindung && verbindung.stand !== "lokal" && (
        <span
          className={cn(
            "text-[0.72rem]",
            verbindung.stand === "ok" ? "text-[#0C5E3A]" : "text-[#9A2727]",
          )}
        >
          {verbindung.stand === "ok" ? "Verbindung ok" : `Keine Verbindung: ${verbindung.fehler}`}
        </span>
      )}
      <span className="text-[0.68rem] text-grau">
        Umschalten über VITE_DATENQUELLE in .env.local (local | supabase). Mit Supabase laufen die
        Bereiche ohne Vermerk „Noch nicht in Supabase“ über die Datenbank, der Rest bleibt lokal.
      </span>
    </div>
  );
}
