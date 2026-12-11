/**
 * Der Ankaufsabschluss — und sein Gegenteil.
 *
 * Ein Deal ist kein Statuswechsel, sondern ein Vorgang: es gibt einen Preis,
 * ein Datum, eine Entscheidung über die Verwertung und die Frage, ob
 * aufgeteilt wird. Genau das fragt dieser Dialog ab, in einem Zug. Danach
 * liegt das Objekt in den Projekten und die Reiter im Detail wechseln mit.
 *
 * Deshalb sitzt der Knopf oben im Objekt und nicht unten bei den Stufenpillen:
 * wer kauft, sucht keine Einstellung.
 */
import { Handshake, X } from "lucide-react";
import { useState } from "react";

import {
  DOKUMENT_ORDNER,
  KUERZEL_MUSTER,
  NODEAL_WAHL,
  STUFEN,
  STUFEN_REIHENFOLGE,
  OBJEKTARTEN,
  STANDARD_GESELLSCHAFT,
  absagegrundTitel,
  andereKuerzel,
  inMonaten,
  istEinzelobjekt,
  istEinzelwohnung,
  f,
  kuerzelSaeubern,
  kuerzelVorschlag,
  type Absagegrund,
  type Ankaufsstufe,
  type Gesellschaft,
  type NoDealWahl,
  type Objekt,
  driveOrdnerName,
} from "../lib/objekte";
import { DRIVE_MOEGLICH, driveProjektordner } from "../lib/db/drive";
import { fehlertext, meldung } from "../lib/db/meldungen";
import { useEinstellungen } from "../lib/einstellungenStore";
import { useObjekte } from "../lib/objekteStore";
import { cn } from "../lib/utils";
import { GesellschaftFeld } from "./GesellschaftFeld";
import { Dialog, Leiste } from "./Dialog";
import { Auswahlfeld, Schalter, Segmente, Textfeld, Zahlfeld } from "./Felder";
import { Pruefhinweis } from "./Pruefung";
import { warnungFuer } from "../lib/pruefung";
import { ablageplan } from "../lib/ablage";

/** Heute als ISO-Datum — die Vorbelegung für jeden Notartermin. */
function heute() {
  return new Date().toISOString().slice(0, 10);
}

function zahl(s: string): number | null {
  const n = Number(s.replace(",", "."));
  return s.trim() === "" || Number.isNaN(n) ? null : n;
}

/* ------------------------------------------------------------------ */
/* Deal                                                                 */
/* ------------------------------------------------------------------ */

export function DealDialog({ objekt, schliessen }: { objekt: Objekt; schliessen: () => void }) {
  const { objekte, dealAbschliessen, aendern } = useObjekte();
  const { gesellschaften } = useEinstellungen();
  const wohnung = istEinzelwohnung(objekt);
  const vergeben = andereKuerzel(objekte, objekt.id);
  const pruefwarnung = warnungFuer(objekt, "angekauft");

  const [preis, setPreis] = useState(objekt.kaufpreis !== null ? String(objekt.kaufpreis) : "");
  const [datum, setDatum] = useState(heute());
  // Der Notar aus den Kontakten ist fast immer der richtige — und wenn nicht,
  // steht er schon im Feld und muss nur überschrieben werden.
  const [notar, setNotar] = useState(objekt.kontakte.find((k) => k.rolle === "notar")?.name ?? "");
  const [weg, setWeg] = useState<"etw" | "wg">(objekt.vertriebsweg === "wg" ? "wg" : "etw");
  const [zimmer, setZimmer] = useState(objekt.wgZimmer ? String(objekt.wgZimmer) : "");
  const [etw, setEtw] = useState(String(objekt.aufteilung?.etw ?? objekt.anzahlEinheiten ?? 0));
  const [wg, setWg] = useState(String(objekt.aufteilung?.wg ?? 0));
  const [teilung, setTeilung] = useState(Boolean(objekt.teilung));
  const [kuerzel, setKuerzel] = useState(
    () => objekt.kuerzel ?? kuerzelVorschlag(objekt.strasse, vergeben),
  );
  const [gesellschaft, setGesellschaft] = useState<Gesellschaft>(
    objekt.gesellschaft ?? STANDARD_GESELLSCHAFT,
  );
  const [besitz, setBesitz] = useState(objekt.besitzuebergangAm ?? "");
  const [versucht, setVersucht] = useState(false);

  const preisWert = zahl(preis);
  const etwWert = Math.max(0, Math.round(zahl(etw) ?? 0));
  const wgWert = Math.max(0, Math.round(zahl(wg) ?? 0));
  const summe = etwWert + wgWert;
  const soll = objekt.anzahlEinheiten;

  const preisFehler = versucht && preisWert === null ? "Ohne Preis ist der Deal nicht belegt." : "";
  const kuerzelProblem = !KUERZEL_MUSTER.test(kuerzel)
    ? "2 bis 12 Zeichen, nur Großbuchstaben und Ziffern."
    : vergeben.includes(kuerzel)
      ? `${kuerzel} ist schon vergeben.`
      : "";

  function bestaetigen() {
    setVersucht(true);
    if (preisWert === null || kuerzelProblem) return;
    dealAbschliessen(objekt.id, {
      preis: preisWert,
      datum,
      vertriebsweg: wohnung ? weg : null,
      wgZimmer: wohnung && weg === "wg" ? Math.round(zahl(zimmer) ?? 0) || null : null,
      aufteilung: wohnung ? null : { etw: etwWert, wg: wgWert },
      teilungStarten: teilung,
      notar: notar.trim() || null,
      kuerzel,
      gesellschaft,
      besitzuebergangAm: besitz || null,
    });
    // Auftrag Drive (D4): Hat die Gesellschaft eine Firmen-Ablage, entsteht der Projektordner gleich mit.
    const firma = gesellschaften.find((g) => g.id === gesellschaft);
    if (DRIVE_MOEGLICH && firma?.driveOrdnerId && !objekt.driveOrdnerUrl) {
      const name = driveOrdnerName(objekt, firma.kuerzel, datum);
      void driveProjektordner({
        objektId: objekt.id,
        gesellschaftId: gesellschaft,
        name,
        struktur: DOKUMENT_ORDNER.map((o) => o.schluessel),
      })
        .then((o) =>
          aendern(objekt.id, { driveOrdnerUrl: o.url }, `Drive-Projektordner angelegt: ${name}`),
        )
        .catch((e: unknown) =>
          meldung(
            `Drive-Projektordner nicht angelegt — ${fehlertext(e)} (im Reiter Drive nachholen)`,
          ),
        );
    }
    schliessen();
  }

  return (
    <Dialog
      titel="Deal abschließen"
      unterzeile={`${objekt.strasse}, ${objekt.stadt} · ${OBJEKTARTEN[objekt.objektart]}. Danach liegt das Objekt in den Projekten.`}
      schliessen={schliessen}
    >
      {/* Ein Hinweis, keine Sperre: wer trotzdem kauft, hat es gesehen. */}
      {pruefwarnung && (
        <div className="mb-6">
          <Pruefhinweis stand={pruefwarnung} />
        </div>
      )}
      <div className="grid gap-6 sm:grid-cols-2">
        <Zahlfeld
          id="deal-preis"
          label="Beurkundeter Kaufpreis"
          wert={preis}
          setWert={setPreis}
          einheit="€"
          pflicht
          fehler={preisFehler}
          hinweis={
            objekt.kaufpreis !== null && preisWert !== null && preisWert !== objekt.kaufpreis
              ? `Zuvor geführt mit ${f.eur(objekt.kaufpreis)} — die Kennzahlen rechnen ab jetzt mit dem neuen Wert.`
              : "Wird in die Preisgeschichte übernommen."
          }
        />

        <div>
          <label htmlFor="deal-datum" className="mini-label block">
            Beurkundet am
          </label>
          <input
            id="deal-datum"
            type="date"
            value={datum}
            onChange={(e) => setDatum(e.target.value)}
            className="zahl mt-2 w-full rounded-xl border border-linie bg-flaeche px-3 py-2.5 text-[0.82rem] text-tinte focus:border-linie-stark focus:outline-none"
          />
        </div>

        <Textfeld
          id="deal-notar"
          label="Notariat"
          wert={notar}
          setWert={setNotar}
          platzhalter="Notariat Dr. Winterberg, Ulm"
          breit
        />
      </div>

      {/* ----- Ablage ----- */}
      <div className="mt-7 border-t border-linie pt-6">
        <div className="mini-label">Ablage</div>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <Textfeld
            id="deal-kuerzel"
            label="Objektkürzel"
            wert={kuerzel}
            setWert={(v) => setKuerzel(kuerzelSaeubern(v))}
            pflicht
            fehler={versucht ? kuerzelProblem : ""}
            hinweis="Schlüssel für Drive-Dateinamen und Qonto-Label."
          />
          <GesellschaftFeld id="deal-gesellschaft" wert={gesellschaft} setWert={setGesellschaft} />
          <div>
            <label htmlFor="deal-besitz" className="mini-label block">
              Besitzübergang am
            </label>
            <input
              id="deal-besitz"
              type="date"
              value={besitz}
              onChange={(e) => setBesitz(e.target.value)}
              className="zahl mt-2 w-full rounded-xl border border-linie bg-flaeche px-3 py-2.5 text-[0.82rem] text-tinte focus:border-linie-stark focus:outline-none"
            />
            <p className="mt-1.5 text-[0.62rem] leading-relaxed text-grau">
              Kann später nachgetragen werden.
            </p>
          </div>
        </div>
      </div>

      {/* ----- Verwertung ----- */}
      <div className="mt-7 border-t border-linie pt-6">
        <div className="mini-label">Verwertung</div>

        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {wohnung ? (
            <>
              <Segmente
                label="Nutzung"
                wert={weg}
                setWert={setWeg}
                optionen={[
                  { wert: "etw", titel: "Eigentum (ETW)" },
                  { wert: "wg", titel: "WG-Vermietung" },
                ]}
                breit={weg === "etw"}
              />
              {weg === "wg" && (
                <Zahlfeld
                  id="deal-zimmer"
                  label="Zimmer in der WG"
                  wert={zimmer}
                  setWert={setZimmer}
                  einheit="Zi."
                />
              )}
            </>
          ) : (
            <>
              <Zahlfeld
                id="deal-etw"
                label="Als ETW verkaufen"
                wert={etw}
                setWert={setEtw}
                einheit="Einh."
              />
              <Zahlfeld
                id="deal-wg"
                label="Als WG halten"
                wert={wg}
                setWert={setWg}
                einheit="Einh."
              />
            </>
          )}
        </div>

        {/* Die Summenprüfung ist ein Hinweis, keine Sperre: eine Einheit darf
            unverplant bleiben, etwa eine Gewerbefläche im Erdgeschoss. */}
        {!wohnung && soll !== null && summe !== soll && (
          <p className="mt-3.5 rounded-xl bg-flaeche-hoch px-3.5 py-2.5 text-[0.72rem] leading-relaxed text-grau-stark">
            <span className="zahl">{summe}</span> von <span className="zahl">{soll}</span> Einheiten
            verplant
            {summe < soll ? " — der Rest bleibt offen." : " — mehr als im Bestand hinterlegt."}
          </p>
        )}
      </div>

      {/* ----- Teilungserklärung ----- (N16: nicht bei Einzelobjekten) */}
      {!istEinzelobjekt(objekt) && (
        <div className="mt-7 border-t border-linie pt-6">
          <div className="mini-label">Teilungserklärung</div>
          <div className="mt-3.5">
            <Schalter
              label="Teilungserklärung jetzt anstoßen"
              hinweis={
                !wohnung && etwWert > 0
                  ? "Für den Verkauf einzelner Wohnungen ist sie Voraussetzung."
                  : "Kann später im Objekt nachgeholt werden."
              }
              an={teilung}
              setAn={setTeilung}
            />
          </div>
        </div>
      )}

      {objekt.dokumente.length > 0 && (
        <Ablagevorschau
          objekt={{ ...objekt, kuerzel }}
          kuerzel={gesellschaften.find((g) => g.id === gesellschaft)?.kuerzel}
        />
      )}

      <Leiste
        abbrechen={schliessen}
        bestaetigen={bestaetigen}
        titel="Deal bestätigen"
        ton="gruen"
      />
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Absage                                                               */
/* ------------------------------------------------------------------ */

/**
 * No Deal. Der Grund ist eine Pflicht-Auswahl (Auswertung, Wiederauftauchen
 * des Objekts) — ein freies Feld hieße nach zwei Jahren „zu teuer gewesen“.
 * Die Notiz darunter hält fest, was genau nicht gepasst hat.
 */
export function AbsageDialog({
  objekt,
  schliessen,
  fertig,
  vorwahl,
}: {
  objekt: Objekt;
  schliessen: () => void;
  /** Nach dem Festhalten, z. B. um einen Stufenwechsel abzuschließen. */
  fertig?: () => void;
  /** Beim Ziehen in die Spalte Watchlist bzw. Unqualifiziert schon gewählt. */
  vorwahl?: "watchlist" | "unqualifiziert";
}) {
  const { absagen, ablegen } = useObjekte();
  const [art, setArt] = useState<NoDealWahl | null>(
    vorwahl ??
      (objekt.absagegrundArt && objekt.absagegrundArt !== "unbekannt"
        ? objekt.absagegrundArt
        : null),
  );
  const [monate, setMonate] = useState(3);
  const [notiz, setNotiz] = useState(objekt.absagegrund ?? "");
  const [versucht, setVersucht] = useState(false);
  // Ältere Gründe (Finanzierung, Rechtliches …) bleiben wählbar, wenn sie schon gesetzt sind.
  const wahl =
    NODEAL_WAHL.some(([g]) => g === objekt.absagegrundArt) ||
    !objekt.absagegrundArt ||
    objekt.absagegrundArt === "unbekannt"
      ? NODEAL_WAHL
      : [
          ...NODEAL_WAHL,
          [objekt.absagegrundArt, absagegrundTitel(objekt.absagegrundArt) ?? ""] as [
            NoDealWahl,
            string,
          ],
        ];

  const knopf =
    art === "watchlist"
      ? `Auf Watchlist legen · Wiedervorlage in ${monate} ${monate === 1 ? "Monat" : "Monaten"}`
      : art
        ? "Als No Deal ablegen"
        : "Grund wählen";

  return (
    <Dialog
      titel="No Deal"
      unterzeile={`${objekt.strasse}, ${objekt.stadt}. Das Objekt bleibt mit allen Kontakten erhalten.`}
      schliessen={schliessen}
    >
      <div className="mini-label">
        Grund <span className="text-[#9A2727]">*</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {wahl.map(([g, titel]) => {
          const aktiv = art === g;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setArt(aktiv ? null : g)}
              aria-pressed={aktiv}
              // Befund 3: gewählt immer schwarz/weiß, unabhängig von Hover-Regeln.
              style={
                aktiv
                  ? { background: "#10131A", color: "#FFFFFF", borderColor: "#10131A" }
                  : undefined
              }
              className={cn(
                "druckbar rounded-full border px-3.5 py-2 text-[0.7rem] font-medium",
                aktiv
                  ? "border-tinte bg-tinte text-grund hover:bg-tinte"
                  : "border-linie bg-flaeche text-grau-stark hover:border-linie-stark",
              )}
            >
              {titel}
            </button>
          );
        })}
      </div>
      {versucht && !art && (
        <p className="mt-2 text-[0.7rem] text-[#9A2727]">Bitte einen Grund wählen.</p>
      )}
      {art === "watchlist" && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-flaeche-hoch px-3.5 py-2.5 text-[0.74rem] text-grau-stark">
          Aus der Pipeline nehmen und wieder vorlegen in
          {[1, 3, 6].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonate(m)}
              aria-pressed={monate === m}
              className={cn(
                "druckbar rounded-full px-2.5 py-1 text-[0.68rem] font-medium",
                monate === m ? "bg-tinte text-grund" : "bg-flaeche text-grau-stark",
              )}
            >
              {m} {m === 1 ? "Monat" : "Monaten"}
            </button>
          ))}
          <span className="text-[0.66rem] text-grau">
            — am {f.datum(inMonaten(monate))} im Cockpit unter „Heute auf dem Tisch“.
          </span>
        </div>
      )}

      <div className="mt-6">
        <Textfeld
          id="absage-grund"
          label="Notiz (optional)"
          wert={notiz}
          setWert={setNotiz}
          platzhalter="Was genau nicht gepasst hat"
          zeilen={3}
          breit
        />
      </div>

      <Leiste
        abbrechen={schliessen}
        bestaetigen={() => {
          if (!art) {
            setVersucht(true);
            return;
          }
          if (art === "watchlist") ablegen(objekt.id, "watchlist", notiz, inMonaten(monate));
          else if (art === "unqualifiziert") ablegen(objekt.id, "unqualifiziert", notiz);
          else absagen(objekt.id, art, notiz);
          fertig?.();
          schliessen();
        }}
        titel={knopf}
        ton="still"
      />
    </Dialog>
  );
}

/**
 * N15: „Kauf rückgängig machen“ — nur GF, über das „…“-Menü im Projekt.
 * Name eintippen, Grund ist Pflicht. Das Projekt endet, alle Daten bleiben;
 * das Objekt geht in eine Ankauf-Stufe (Standard: Angebot) oder auf No Deal.
 * Das Umbenennen des Drive-Ordners (`_rueckabgewickelt`) folgt mit Drive.
 */
export function KaufRueckgaengigDialog({
  objekt,
  von,
  schliessen,
}: {
  objekt: Objekt;
  von: string | null;
  schliessen: () => void;
}) {
  const { kaufRueckgaengig } = useObjekte();
  const name = objekt.kuerzel || objekt.strasse;
  const [eingabe, setEingabe] = useState("");
  const [grund, setGrund] = useState("");
  const [ziel, setZiel] = useState<Ankaufsstufe>("angebot");
  const [absage, setAbsage] = useState<Absagegrund | null>(null);
  const [versucht, setVersucht] = useState(false);
  const ziele = STUFEN_REIHENFOLGE.filter((s) => STUFEN[s].bereich === "aktiv");
  const passt = eingabe.trim().toLowerCase() === name.trim().toLowerCase();
  const fertig = passt && grund.trim() !== "" && (ziel !== "abgesagt" || absage !== null);

  return (
    <Dialog
      titel="Kauf rückgängig machen"
      unterzeile={`${objekt.strasse}, ${objekt.stadt}. Das Projekt endet, alle Daten bleiben erhalten.`}
      schliessen={schliessen}
    >
      <Textfeld
        id="rueck-grund"
        label="Grund"
        pflicht
        wert={grund}
        setWert={setGrund}
        platzhalter="Warum der Kauf nicht zustande kommt"
        zeilen={2}
        breit
        fehler={versucht && !grund.trim() ? "Bitte einen Grund angeben." : undefined}
      />

      <div className="mini-label mt-5">Zurück auf</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {[...ziele, "abgesagt" as const].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setZiel(s)}
            aria-pressed={ziel === s}
            className={cn(
              "druckbar rounded-full border px-3 py-1.5 text-[0.68rem] font-medium",
              ziel === s
                ? "border-tinte bg-tinte text-grund"
                : "border-linie bg-flaeche text-grau-stark hover:border-linie-stark",
            )}
          >
            {STUFEN[s].titel}
          </button>
        ))}
      </div>
      {ziel === "abgesagt" && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {NODEAL_WAHL.filter(([g]) => g !== "watchlist" && g !== "unqualifiziert").map(
            ([g, titel]) => (
              <button
                key={g}
                type="button"
                onClick={() => setAbsage(g as Absagegrund)}
                aria-pressed={absage === g}
                className={cn(
                  "druckbar rounded-full border px-3 py-1.5 text-[0.66rem]",
                  absage === g
                    ? "border-tinte bg-tinte text-grund"
                    : "border-dashed border-linie-stark text-grau-stark",
                )}
              >
                {titel}
              </button>
            ),
          )}
        </div>
      )}

      <div className="mt-5">
        <Textfeld
          id="rueck-name"
          label={`Zur Bestätigung „${name}“ eintippen`}
          wert={eingabe}
          setWert={setEingabe}
          platzhalter={name}
          breit
        />
      </div>

      <Leiste
        abbrechen={schliessen}
        bestaetigen={() => {
          if (!fertig) {
            setVersucht(true);
            return;
          }
          kaufRueckgaengig(objekt.id, { grund: grund.trim(), ziel, absagegrundArt: absage, von });
          schliessen();
        }}
        gesperrt={!passt}
        titel="Kauf rückgängig machen"
        ton="still"
      />
    </Dialog>
  );
}

/**
 * „So wird abgelegt“ — der Ablageplan bei „Gekauft“ (V3). Die Plattform
 * sortiert die Dateien mit dem Deal in diese Ordner; Verschieben und
 * Umbenennen im Drive folgt mit der Drive-Anbindung.
 */
function Ablagevorschau({ objekt, kuerzel }: { objekt: Objekt; kuerzel?: string | null }) {
  const [offen, setOffen] = useState(false);
  const { driveOrdner, schritte } = ablageplan(
    {
      ...objekt,
      stufe: "angekauft",
      angekauftAm: objekt.angekauftAm ?? new Date().toISOString().slice(0, 10),
    },
    kuerzel,
  );
  const verknuepft = schritte.filter((s) => s.unterlage).length;
  return (
    <div className="mt-6 border-t border-linie pt-5">
      <button
        type="button"
        onClick={() => setOffen((x) => !x)}
        aria-expanded={offen}
        className="druckbar flex w-full items-baseline justify-between text-left"
      >
        <span className="mini-label">So wird abgelegt</span>
        <span className="text-[0.68rem] text-grau">
          {schritte.length} Dateien · {verknuepft} aus der Checkliste ·{" "}
          {offen ? "zuklappen" : "ansehen"}
        </span>
      </button>
      {offen && (
        <div className="mt-3 rounded-xl border border-linie bg-flaeche px-3 py-2.5">
          <div className="text-[0.7rem] font-semibold text-tinte">Drive: {driveOrdner}</div>
          <ul className="mt-2 flex flex-col gap-1.5">
            {schritte.map((s) => (
              <li
                key={s.dokument.id}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2 text-[0.66rem]"
              >
                <span className="truncate text-grau" title={s.dokument.name}>
                  {s.dokument.name}
                </span>
                <span className="truncate text-grau-stark" title={`${s.ordner}/${s.neuerName}`}>
                  → {s.ordner.split("/").at(-1)}/
                  <span className="font-medium text-tinte">{s.neuerName}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[0.62rem] text-grau">
            Mit dem Deal werden die Dateien in diese Ordner einsortiert. Verschieben und Umbenennen
            im Google Drive kommt mit der Drive-Anbindung.
          </p>
        </div>
      )}
    </div>
  );
}
