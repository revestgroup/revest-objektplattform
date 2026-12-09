/**
 * Dokument-Karte (Auftrag Karte, K2): links groß das PDF, rechts nur
 * „Wohin?“ (Rechnung · Ablage · Projekt), zwei Felder je Ziel, ein Hinweis,
 * ein Kommentar und ein Hauptknopf. Ein Dokument wird nur zugeordnet.
 *
 * Was die Knöpfe heute tun (ehrlich, bis die Anbindungen da sind):
 *  - An Qonto: Karte wird „bereit für Qonto“ und steht im Ziel-Feld → Qonto.
 *  - Ablegen / Ins Projekt: Ziel, Ordner und Dateiname werden gespeichert,
 *    die Karte geht auf Erledigt. Drive verschiebt später nach diesen Angaben.
 */
import { Download, ListPlus } from "lucide-react";
import { useState, type ReactNode } from "react";

import { FrageAnTimo } from "./FrageAnTimo";
import { GesellschaftOptionen } from "./GesellschaftFeld";
import { AlsNachberechnung, Uebergabefeld, useKartenvorschlag, useVorschau } from "./KartenTeile";
import { PdfAnsicht } from "./PdfAnsicht";
import { ProjektKurzanlage } from "./ProjektKurzanlage";
import { useAuth } from "../lib/auth";
import { KARTENQUELLEN, type Backofficekarte, type Dokumentziel } from "../lib/backoffice";
import { useBackoffice } from "../lib/backofficeStore";
import { useCockpit } from "../lib/cockpitStore";
import { dateiLesen } from "../lib/dateispeicher";
import { useEinstellungen } from "../lib/einstellungenStore";
import { STANDARD_GESELLSCHAFT_ID } from "../lib/gesellschaften";
import {
  DOKUMENTZIELE,
  DOKUMENTZIEL_REIHENFOLGE,
  ablageordnerVorauswahl,
  absenderDerKarte,
  erwaehntTimo,
  fehltFuer,
  projektordnerVorauswahl,
  regelLernen,
  zielDateiname,
  zielVon,
  type Zuordnung,
  anzeigeTitel,
} from "../lib/karte";
import { DOKUMENT_ORDNER, UNSORTIERT, f, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { ablageBaum } from "../lib/scan";
import { cn } from "../lib/utils";

export const objektTitel = (o: Objekt) =>
  `${o.kuerzel ? `${o.kuerzel} · ` : ""}${o.bezeichnung?.trim() || o.strasse}`;

const ordnerTitel = (schluessel: string) => {
  const o = DOKUMENT_ORDNER.find((x) => x.schluessel === schluessel);
  return o ? `${o.nummer} · ${o.titel}` : schluessel || "Dateien";
};

/* ------------------------------------------------------------------ */
/* Zuordnen — auch für das Ziehen aufs Ziel-Feld und „Erledigt“          */
/* ------------------------------------------------------------------ */

/**
 * Führt die Zuordnung aus: Rechnung → Qonto (Übergabe wartet), Ablage bzw.
 * Projekt → gespeichert und erledigt, mit Lernen „Absender → Ordner“.
 */
export function useZuordnen() {
  const { aendern, weiterleiten, ablegen } = useBackoffice();
  const { objekte, dokumenteAnhaengen } = useObjekte();
  const { gesellschaftName, gesellschaften, ablageRegelnSetzen } = useEinstellungen();
  const { nutzer } = useAuth();

  return async function zuordnen(
    k: Backofficekarte,
    ziel: Dokumentziel,
    z: Zuordnung,
    angaben: { absender: string | null; titel?: string; art?: Backofficekarte["art"] },
  ) {
    // Im PDF erkannte Art (Rechnung, Bescheid …) gilt fürs Etikett und den Dateinamen.
    if (angaben.art && angaben.art !== k.art) {
      aendern(k.id, { art: angaben.art });
      k = { ...k, art: angaben.art };
    }
    const objekt = objekte.find((o) => o.id === z.objektId);
    const ges = gesellschaften.find((g) => g.id === z.gesellschaft);
    const titel = angaben.titel?.trim() || undefined;
    const neueId = () => `ar-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

    if (ziel === "rechnung") {
      aendern(k.id, {
        ziel: "rechnung",
        gesellschaft: z.gesellschaft,
        objektId: z.objektId,
        ...(titel ? { titel } : {}),
      });
      weiterleiten(
        k.id,
        "qonto",
        [
          ges?.name ?? gesellschaftName(z.gesellschaft ?? ""),
          objekt?.kuerzel && `Kostenstelle ${objekt.kuerzel}`,
        ]
          .filter(Boolean)
          .join(" · "),
      );
      return;
    }

    const kuerzel = objekt?.kuerzel ?? ges?.kuerzel ?? null;
    const zielname = zielDateiname(k, kuerzel, angaben.absender);

    if (ziel === "ablage") {
      const g = z.gesellschaft ?? STANDARD_GESELLSCHAFT_ID;
      ablegen(
        k.id,
        "ablage",
        {
          gesellschaft: g,
          objektId: k.objektId,
          ordner: z.ordner!,
          zielname,
          details: `${gesellschaftName(g)} / ${z.ordner} / ${zielname}`,
          titel,
        },
        nutzer?.name,
      );
      ablageRegelnSetzen((alt) =>
        regelLernen(
          alt,
          {
            gesellschaftId: g,
            merkmalArt: "absender",
            merkmal: angaben.absender,
            ordnerPfad: z.ordner!,
          },
          neueId,
        ),
      );
      return;
    }

    if (!objekt) return;
    // Im Projekt in den Ordner, im Ankauf unsortiert in die Dateien — die Datei kommt als Kopie mit.
    const ordner = objekt.stufe === "angekauft" ? z.ordner! : UNSORTIERT;
    const inhalt = k.datei ? await dateiLesen(`karte:${k.id}`) : null;
    dokumenteAnhaengen(objekt.id, [
      {
        name: zielname,
        ordner,
        groesseKb: k.datei?.groesseKb ?? 1,
        ...(inhalt ? { datei: inhalt } : {}),
      },
    ]);
    ablegen(
      k.id,
      "projekt",
      {
        gesellschaft: z.gesellschaft,
        objektId: objekt.id,
        ordner: z.ordner!,
        zielname,
        details: `Projekt ${objekt.kuerzel ?? objekt.strasse} / ${ordnerTitel(ordner)} / ${zielname}`,
        titel,
      },
      nutzer?.name,
    );
    ablageRegelnSetzen((alt) =>
      regelLernen(
        alt,
        {
          gesellschaftId: objekt.gesellschaft ?? z.gesellschaft ?? STANDARD_GESELLSCHAFT_ID,
          merkmalArt: "projekt",
          merkmal: angaben.absender,
          ordnerPfad: z.ordner!,
        },
        neueId,
      ),
    );
  };
}

/** Kommentar speichern; „@Timo“ legt zusätzlich eine Frage bei ihm an (Hinweis im Cockpit). */
export function useKommentieren() {
  const { kommentieren } = useBackoffice();
  const { frageStellen } = useCockpit();
  const { nutzer } = useAuth();
  return (k: Backofficekarte, text: string) => {
    const t = text.trim();
    if (!t) return;
    kommentieren(k.id, t, nutzer?.name ?? null);
    if (erwaehntTimo(t))
      frageStellen({
        text: t,
        von: "backoffice",
        bezug: { art: "karte", id: k.id, titel: k.titel },
        objektId: k.objektId,
        antworten: ["Gesehen", "Rückfrage"],
      });
  };
}

/* ------------------------------------------------------------------ */
/* Ansicht                                                              */
/* ------------------------------------------------------------------ */

function Feld({ label, quelle, children }: { label: string; quelle: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex justify-between text-[0.7rem] font-medium text-grau-stark">
        <span>{label}</span>
        {quelle && <span className="text-[0.62rem] text-grau">{quelle}</span>}
      </span>
      {children}
    </label>
  );
}

export function KarteDokument({
  karte: k,
  startZiel,
  weiter,
  oeffnen,
}: {
  karte: Backofficekarte;
  /** Vom Ziehen aufs Ziel-Feld: dieses Ziel vorauswählen. */
  startZiel?: Dokumentziel | null;
  /** Nach dem Hauptknopf: nächste offene Karte (oder schließen). */
  weiter: () => void;
  oeffnen: (id: string) => void;
}) {
  const { objekte } = useObjekte();
  const { gesellschaften, gesellschaftName, sperren, ablageRegeln } = useEinstellungen();
  const { rolle } = useCockpit();
  const { nutzer } = useAuth();
  const { aufgabeAusDokument, zurueckholen } = useBackoffice();
  const zuordnen = useZuordnen();
  const kommentieren = useKommentieren();
  const erkannt = useKartenvorschlag(k) ?? {};
  const vorschau = useVorschau(k);

  const [gewaehlt, setGewaehlt] = useState<Dokumentziel | null>(startZiel ?? null);
  const [ges, setGes] = useState<string | null>(null);
  const [obj, setObj] = useState<string | null>(null);
  const [ord, setOrd] = useState<string | null>(null);
  const [kommentar, setKommentar] = useState("");
  const [kurzanlage, setKurzanlage] = useState(false);
  const [laeuft, setLaeuft] = useState(false);

  const vorschlagZiel = zielVon(k, erkannt);
  const ziel = gewaehlt ?? vorschlagZiel.ziel;
  const z = DOKUMENTZIELE[ziel];
  const absender = absenderDerKarte(k, erkannt);
  const titel = anzeigeTitel(k, absender);
  const erledigt = !!k.uebergabe || (k.spalte === "erledigt" && !!k.ziel) || !!k.archiviertAm;
  const bestaetigt = !!k.ziel; // gespeichert = keine Vorschläge mehr

  // Feld: Gesellschaft
  const gesWert = ges ?? k.gesellschaft ?? erkannt.gesellschaft ?? null;
  const gesQuelle =
    ges || bestaetigt
      ? ""
      : k.gesellschaft
        ? k.quelle === "scan"
          ? "aus Scan-Ordner"
          : ""
        : erkannt.gesellschaft
          ? "aus PDF"
          : "";
  // Feld: Objekt / Projekt
  const objWert = obj ?? k.objektId ?? erkannt.objektId ?? null;
  const objQuelle = obj || bestaetigt || k.objektId ? "" : erkannt.objektId ? "aus PDF" : "";
  const objekt = objekte.find((o) => o.id === objWert);
  // Feld: Ordner
  const baum = ablageBaum(gesWert, sperren, rolle === "gf");
  const ablageVor = ablageordnerVorauswahl(
    { ...k, art: erkannt.art ?? k.art },
    gesWert,
    ablageRegeln,
    baum,
  );
  const projektVor = projektordnerVorauswahl(absender, k.datei?.name ?? k.titel, ablageRegeln);
  const vor = ziel === "projekt" ? projektVor : ablageVor;
  const ordWert = ord ?? (k.ziel === ziel ? k.zielordner : null) ?? vor.ordner;
  const ordQuelle =
    ord || (bestaetigt && k.ziel === ziel)
      ? ""
      : vor.regel
        ? "gelernt"
        : ziel === "projekt"
          ? "nach Dateiname"
          : "nach Art";

  const zuordnung: Zuordnung = { gesellschaft: gesWert, objektId: objWert, ordner: ordWert };
  const fehlt = fehltFuer(ziel, zuordnung);
  const zielname = zielDateiname(
    { ...k, art: erkannt.art ?? k.art },
    (ziel === "projekt" ? objekt?.kuerzel : null) ??
      gesellschaften.find((g) => g.id === gesWert)?.kuerzel ??
      null,
    absender,
  );
  const gesQonto = gesellschaften.find((g) => g.id === (k.gesellschaft ?? gesWert));

  async function ausfuehren() {
    if (fehlt.length || laeuft) return;
    setLaeuft(true);
    if (kommentar.trim()) kommentieren(k, kommentar);
    await zuordnen(k, ziel, zuordnung, { absender, titel, art: erkannt.art });
    setLaeuft(false);
    weiter();
  }

  function aufgabeDaraus() {
    const neu = aufgabeAusDokument(k.id, kommentar.trim() || null, nutzer?.name, {
      titel,
      gesellschaft: gesWert,
      objektId: objWert,
      art: erkannt.art,
    });
    oeffnen(neu.id);
  }

  async function dateiLaden() {
    const b = await dateiLesen(`karte:${k.id}`);
    if (!b) return;
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = k.datei?.name ?? "beleg.pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const eingang = `Eingang ${f.datum(k.eingangAm).slice(0, 6)} · ${
    k.quelle === "scan"
      ? `Scan-Eingang ${k.gesellschaft ? gesellschaftName(k.gesellschaft) : ""}`.trim()
      : KARTENQUELLEN[k.quelle]
  }`;

  const feldKlasse = (vorschlag: boolean) =>
    cn(
      "h-10 w-full rounded-[10px] border bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none",
      vorschlag ? "border-dashed border-[#9aa1ab] bg-[#fbfbfc]" : "border-linie",
    );

  const gesFeld = (
    <Feld
      label={ziel === "rechnung" ? "Gesellschaft = Qonto-Konto" : "Gesellschaft"}
      quelle={gesQuelle}
    >
      <select
        value={gesWert ?? ""}
        onChange={(e) => setGes(e.target.value || null)}
        disabled={erledigt}
        className={feldKlasse(!!gesQuelle)}
      >
        <option value="">Gesellschaft fehlt</option>
        <GesellschaftOptionen />
      </select>
    </Feld>
  );

  const ordnerFeld = (
    <Feld label={ziel === "projekt" ? "Ordner im Projekt" : "Ordner"} quelle={ordQuelle}>
      <select
        value={ordWert ?? ""}
        onChange={(e) => setOrd(e.target.value || null)}
        disabled={erledigt || (ziel === "projekt" && objekt?.stufe !== "angekauft")}
        className={feldKlasse(!!ordQuelle)}
      >
        {ziel === "projekt"
          ? DOKUMENT_ORDNER.map((o) => (
              <option key={o.schluessel} value={o.schluessel}>
                {" ".repeat(o.tiefe)}
                {o.nummer} · {o.titel}
              </option>
            ))
          : baum.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
      </select>
    </Feld>
  );

  return (
    <div className="grid min-h-[70vh] lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_28rem] lg:grid-rows-[minmax(0,1fr)]">
      <PdfAnsicht
        url={vorschau}
        name={k.datei?.name ?? ""}
        typ={k.datei?.typ ?? ""}
        className="max-h-[80vh] lg:max-h-none"
      />

      <div className="flex min-h-0 flex-col border-l border-linie bg-grund">
        <div className="flex flex-1 flex-col gap-5 overflow-auto px-5 py-5 md:px-6">
          <div className="flex flex-col gap-1">
            <span className="text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
              {eingang}
            </span>
            <h2 className="text-[1.25rem] leading-tight font-bold break-words text-tinte">
              {titel}
            </h2>
            {k.bezug && (
              <button
                type="button"
                onClick={() => oeffnen(k.bezug!.id)}
                className="w-fit text-[0.7rem] text-grau-stark underline"
              >
                Aufgabe dazu: {k.bezug.titel}
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
              Wohin?
            </span>
            <div className="grid grid-cols-3 gap-2">
              {DOKUMENTZIEL_REIHENFOLGE.map((id) => {
                const d = DOKUMENTZIELE[id];
                const an = id === ziel;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={erledigt}
                    onClick={() => {
                      // Ein neues Ziel bringt seinen eigenen Ordner mit.
                      setGewaehlt(id);
                      setOrd(null);
                    }}
                    aria-pressed={an}
                    className={cn(
                      "druckbar flex flex-col gap-0.5 rounded-xl border px-2 py-2.5 text-center transition-opacity",
                      an ? "opacity-100 shadow-karte" : "border-transparent opacity-75",
                      !an && erledigt && "opacity-40",
                    )}
                    style={{
                      background: an ? d.gewaehlt : d.grund,
                      borderColor: an ? d.rahmen : "transparent",
                      borderStyle:
                        an && !gewaehlt && vorschlagZiel.vorschlag && !erledigt
                          ? "dashed"
                          : "solid",
                    }}
                  >
                    <b className="text-[0.82rem]" style={{ color: d.rahmen }}>
                      {d.titel}
                    </b>
                    <span className="text-[0.64rem] text-grau">{d.unter}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {ziel === "rechnung" && (
              <>
                {gesFeld}
                <Feld label="Objektkürzel = Kostenstelle" quelle={objQuelle}>
                  <select
                    value={objWert ?? ""}
                    onChange={(e) => setObj(e.target.value || null)}
                    disabled={erledigt}
                    className={feldKlasse(!!objQuelle)}
                  >
                    <option value="">— ohne —</option>
                    {objekte
                      .filter((o) => o.kuerzel)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {objektTitel(o)}
                        </option>
                      ))}
                  </select>
                </Feld>
              </>
            )}
            {ziel === "ablage" && (
              <>
                {gesFeld}
                {ordnerFeld}
              </>
            )}
            {ziel === "projekt" && (
              <>
                <Feld label="Projekt" quelle={objQuelle}>
                  <div className="flex gap-1.5">
                    <select
                      value={objWert ?? ""}
                      onChange={(e) => setObj(e.target.value || null)}
                      disabled={erledigt}
                      className={feldKlasse(!!objQuelle)}
                    >
                      <option value="">Projekt wählen</option>
                      {objekte.map((o) => (
                        <option key={o.id} value={o.id}>
                          {objektTitel(o)}
                        </option>
                      ))}
                    </select>
                    {!erledigt && (
                      <button
                        type="button"
                        onClick={() => setKurzanlage(true)}
                        title="Neues Projekt: Kürzel, Adresse, Gesellschaft"
                        className="druckbar shrink-0 rounded-[10px] border border-linie px-2.5 text-[0.7rem] font-semibold text-tinte"
                      >
                        + Neu
                      </button>
                    )}
                  </div>
                </Feld>
                {ordnerFeld}
                {objekt && objekt.stufe !== "angekauft" && (
                  <span className="text-[0.68rem] text-grau">
                    Objekt im Ankauf — die Datei landet in „Dateien“ und wird beim Kauf einsortiert.
                  </span>
                )}
              </>
            )}

            <p className="text-[0.72rem] leading-relaxed text-grau">
              {ziel === "rechnung" ? (
                "Betrag, Datum, Lieferant und Zahlung macht Qonto. Das Original bleibt im Briefkasten."
              ) : (
                <>
                  Dateiname wird automatisch vergeben:{" "}
                  <code className="zahl text-[0.68rem] break-all text-tinte">
                    {k.zielname && k.ziel === ziel ? k.zielname : zielname}
                  </code>
                </>
              )}
            </p>
          </div>

          {/* Nach dem Zuordnen: ehrlich zeigen, was passiert ist und was noch kommt. */}
          {k.uebergabe && (
            <div className="flex flex-col gap-2">
              <Uebergabefeld karte={k} />
              {k.uebergabe.ziel === "qonto" && (
                <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-grau-stark">
                  {gesQonto?.qontoBelegEmail ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void dateiLaden()}
                        className="druckbar flex items-center gap-1.5 rounded-full border border-linie-stark px-3 py-1.5 font-semibold text-tinte"
                      >
                        <Download size={12} />
                        Datei laden
                      </button>
                      <span>
                        und an <b className="text-tinte">{gesQonto.qontoBelegEmail}</b>{" "}
                        weiterleiten.
                      </span>
                    </>
                  ) : (
                    <span>
                      Für {gesQonto?.name ?? "diese Gesellschaft"} ist keine Qonto-Belegadresse
                      hinterlegt (Einstellungen → Gesellschaften).
                    </span>
                  )}
                  <span className="w-full text-[0.64rem] text-grau">
                    Automatisch senden kommt mit Gmail bzw. der Qonto-Anbindung.
                  </span>
                </div>
              )}
            </div>
          )}
          {!k.uebergabe && erledigt && k.ziel && (
            <div
              className="flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-[0.72rem]"
              style={{ borderColor: z.rahmen, background: z.gewaehlt, color: z.rahmen }}
            >
              <b>
                {k.ziel === "projekt" ? "Ins Projekt" : "Abgelegt"}:{" "}
                {k.zielordner && (k.ziel === "projekt" ? ordnerTitel(k.zielordner) : k.zielordner)}
              </b>
              <span className="zahl break-all opacity-80">{k.zielname}</span>
              <span className="text-[0.64rem] opacity-80">
                Gespeichert. Verschoben wird mit der Drive-Anbindung.
              </span>
              <button
                type="button"
                onClick={() => zurueckholen(k.id)}
                className="druckbar mt-1 w-fit rounded-full border border-current px-2.5 py-1 text-[0.64rem] font-semibold"
              >
                Zurück in den Posteingang
              </button>
            </div>
          )}
          <AlsNachberechnung karte={k} />

          {!erledigt && (
            <div className="flex flex-col gap-2 border-t border-linie pt-4">
              <textarea
                value={kommentar}
                onChange={(e) => setKommentar(e.target.value)}
                rows={2}
                placeholder="Kommentar … (optional, z. B. „@Timo erst freigeben“)"
                aria-label="Kommentar"
                className="w-full resize-y rounded-[10px] border border-linie bg-flaeche px-3 py-2.5 text-[0.76rem] text-tinte focus:border-linie-stark focus:outline-none"
              />
              <button
                type="button"
                onClick={aufgabeDaraus}
                className="druckbar flex w-fit items-center gap-1.5 text-[0.72rem] font-semibold text-grau-stark hover:text-tinte"
              >
                <ListPlus size={13} />+ Aufgabe daraus machen
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-linie bg-flaeche px-5 py-3.5 md:px-6">
          <div className="min-w-0 flex-1">
            <FrageAnTimo bezug={{ art: "karte", id: k.id, titel: k.titel }} objektId={k.objektId} />
          </div>
          {!erledigt && (
            <button
              type="button"
              onClick={() => void ausfuehren()}
              disabled={fehlt.length > 0 || laeuft}
              title={
                fehlt.length
                  ? `Es fehlt: ${fehlt.map((x) => (x === "objekt" ? "Projekt" : x === "ordner" ? "Ordner" : "Gesellschaft")).join(", ")}`
                  : undefined
              }
              className="druckbar h-11 shrink-0 rounded-full bg-tinte px-5 text-[0.8rem] font-semibold text-grund disabled:opacity-30"
            >
              {z.knopf} ↵
            </button>
          )}
        </div>
      </div>

      {kurzanlage && (
        <ProjektKurzanlage
          schliessen={() => setKurzanlage(false)}
          angelegt={(o) => {
            setObj(o.id);
            setGewaehlt("projekt");
          }}
        />
      )}
    </div>
  );
}
