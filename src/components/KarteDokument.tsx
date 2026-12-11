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
import { useMemo, useState, type ReactNode } from "react";

import { FrageAnTimo } from "./FrageAnTimo";
import { DriveOrdnerPicker } from "./DriveOrdnerWahl";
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
import { STANDARD_GESELLSCHAFT_ID, belegWeg } from "../lib/gesellschaften";
import { belegSenden, gesendetText, type Gesendet } from "../lib/db/beleg";
import {
  DOKUMENTZIELE,
  DOKUMENTZIEL_REIHENFOLGE,
  ablageordnerVorauswahl,
  absenderDerKarte,
  erwaehntTimo,
  fehltFuer,
  projektordnerVorauswahl,
  rechnungGelernt,
  regelLernen,
  zielDateiname,
  zielVon,
  type Zuordnung,
  anzeigeTitel,
} from "../lib/karte";
import {
  DRIVE_MOEGLICH,
  DriveAntwortFehler,
  driveAblegen,
  driveProjektordner,
  type Abgelegt,
} from "../lib/db/drive";
import { fehlertext, meldung } from "../lib/db/meldungen";
import { DOKUMENT_ORDNER, UNSORTIERT, driveOrdnerName, f, type Objekt } from "../lib/objekte";
import { useObjekte } from "../lib/objekteStore";
import { ablageBaum } from "../lib/scan";
import { cn } from "../lib/utils";
import { dubletteVon } from "../lib/briefkasten";
import { useBriefkasten } from "../lib/briefkastenStore";
import { gelerntGilt } from "../../supabase/functions/_shared/vorschlag";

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
  const { aendern, weiterleiten, ablegen, anQontoGesendet } = useBackoffice();
  const { objekte, dokumenteAnhaengen, aendern: objektAendern } = useObjekte();
  const { gesellschaftName, gesellschaften, ablageRegelnSetzen } = useEinstellungen();
  const { nutzer } = useAuth();

  /**
   * Arbeitsdatei in Drive verschieben (nur Scans aus dem Scan-Eingang). Gibt den
   * Link zurück, `null` ohne Drive-Datei, `false` bei Fehler (Meldung erscheint).
   */
  async function inDrive(
    k: Backofficekarte,
    eingabe: Parameters<typeof driveAblegen>[0],
    objekt?: Objekt,
  ): Promise<Abgelegt | null | false> {
    if (!DRIVE_MOEGLICH || !k.driveDateiId) return null;
    try {
      return await driveAblegen(eingabe);
    } catch (e) {
      if (e instanceof DriveAntwortFehler && e.code === "projektordner_fehlt" && objekt) {
        const name = driveOrdnerName(
          objekt,
          gesellschaften.find((g) => g.id === objekt.gesellschaft)?.kuerzel,
        );
        if (!window.confirm(`Projektordner jetzt anlegen?\n\n${name}`)) return false;
        try {
          const o = await driveProjektordner({
            objektId: objekt.id,
            name,
            struktur: DOKUMENT_ORDNER.map((x) => x.schluessel),
          });
          objektAendern(
            objekt.id,
            { driveOrdnerUrl: o.url },
            `Drive-Projektordner angelegt: ${name}`,
          );
          return await driveAblegen(eingabe);
        } catch (e2) {
          meldung(`Drive: ${fehlertext(e2)}`);
          return false;
        }
      }
      meldung(`Drive: ${fehlertext(e)}`);
      return false;
    }
  }

  /** Gibt `false` zurück, wenn nichts geschah (Drive-Fehler, abgebrochen). */
  return async function zuordnen(
    k: Backofficekarte,
    ziel: Dokumentziel,
    z: Zuordnung,
    angaben: {
      absender: string | null;
      titel?: string;
      art?: Backofficekarte["art"];
      /** Im Drive-Baum gewählter Ablage-Ordner. */
      driveOrdnerId?: string | null;
    },
  ): Promise<boolean> {
    const objekt = objekte.find((o) => o.id === z.objektId);
    const ges = gesellschaften.find((g) => g.id === z.gesellschaft);
    const titel = angaben.titel?.trim() || undefined;
    const art = angaben.art && angaben.art !== k.art ? angaben.art : null;
    const kArt = art ? { ...k, art } : k;
    const neueId = () => `ar-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const kuerzel = objekt?.kuerzel ?? ges?.kuerzel ?? null;
    const zielname = zielDateiname(kArt, kuerzel, angaben.absender);

    // Q1 (nur mit Supabase): Qonto-Adresse → Mail von info@; sonst Belegordner; sonst nichts.
    const weg = DRIVE_MOEGLICH && ziel === "rechnung" ? belegWeg(ges) : null;
    const lernenRechnung = () =>
      ablageRegelnSetzen((alt) =>
        regelLernen(
          alt,
          {
            gesellschaftId: z.gesellschaft ?? STANDARD_GESELLSCHAFT_ID,
            merkmalArt: "rechnung",
            merkmal: angaben.absender,
            ordnerPfad: "_Qonto",
          },
          neueId,
        ),
      );
    if (weg === "keiner") {
      meldung(
        `${ges?.name ?? "Gesellschaft"}: Weder Qonto-Adresse noch Belegordner hinterlegt — Datei laden und selbst weitergeben.`,
      );
      return false;
    }
    if (weg === "belegordner") {
      if (!k.driveDateiId) {
        meldung(
          "In den Belegordner gehen nur Scans aus Drive — bitte Datei laden und selbst ablegen.",
        );
        return false;
      }
      const d = await inDrive(k, {
        karteId: k.id,
        ziel: "ablage",
        gesellschaftId: z.gesellschaft,
        ordnerId: ges!.belegordnerId!,
        pfad: "",
        name: zielname,
      });
      if (!d) return false;
      if (art) aendern(k.id, { art });
      lernenRechnung();
      ablegen(
        k.id,
        "ablage",
        {
          gesellschaft: z.gesellschaft,
          objektId: z.objektId,
          ordner: d.pfad,
          zielname: d.name,
          details: `Belegordner ${d.pfad}/${d.name}`,
          titel,
          link: d.link,
        },
        nutzer?.name,
      );
      return true;
    }
    if (weg === "qonto") {
      let s: Gesendet;
      try {
        s = await belegSenden({
          karteId: k.id,
          gesellschaftId: z.gesellschaft,
          objektKuerzel: objekt?.kuerzel ?? null,
          absender: angaben.absender,
          dateiname: zielname,
        });
      } catch (e) {
        meldung(`An Qonto: ${fehlertext(e)} — die Karte bleibt offen.`);
        return false;
      }
      // Gesendet ist gesendet: Drive-Ablage nach „_Qonto“ ist nur noch Ordnung (Fehler → Meldung).
      const d = await inDrive(k, {
        karteId: k.id,
        ziel: "qonto",
        gesellschaftId: z.gesellschaft,
        name: zielname,
      });
      const jetzt = new Date().toISOString();
      aendern(k.id, {
        ziel: "rechnung",
        gesellschaft: z.gesellschaft,
        objektId: z.objektId,
        ...(art ? { art } : {}),
        ...(titel ? { titel } : {}),
        verlauf: [
          ...k.verlauf,
          { zeitpunkt: jetzt, text: `Beleg an Qonto ${gesendetText(s)}` },
          ...(d ? [{ zeitpunkt: jetzt, text: `In Drive: ${d.pfad}/${d.name}` }] : []),
        ],
      });
      lernenRechnung();
      anQontoGesendet(
        k.id,
        `→ Qonto (${gesendetText(s)})${objekt?.kuerzel ? ` · Kostenstelle ${objekt.kuerzel}` : ""}`,
        `Gmail ${s.nachricht}`,
        nutzer?.name,
      );
      return true;
    }

    if (ziel === "rechnung") {
      const d = await inDrive(k, {
        karteId: k.id,
        ziel: "qonto",
        gesellschaftId: z.gesellschaft,
        name: zielname,
      });
      if (d === false) return false;
      aendern(k.id, {
        ziel: "rechnung",
        gesellschaft: z.gesellschaft,
        objektId: z.objektId,
        ...(art ? { art } : {}),
        ...(titel ? { titel } : {}),
        ...(d
          ? {
              verlauf: [
                ...k.verlauf,
                { zeitpunkt: new Date().toISOString(), text: `In Drive: ${d.pfad}/${d.name}` },
              ],
            }
          : {}),
      });
      // Lernen: dieser Absender ist eine Rechnung — nächstes Mal gleich vorschlagen.
      ablageRegelnSetzen((alt) =>
        regelLernen(
          alt,
          {
            gesellschaftId: z.gesellschaft ?? STANDARD_GESELLSCHAFT_ID,
            merkmalArt: "rechnung",
            merkmal: angaben.absender,
            ordnerPfad: "_Qonto",
          },
          neueId,
        ),
      );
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
      return true;
    }

    if (ziel === "ablage") {
      const g = z.gesellschaft ?? STANDARD_GESELLSCHAFT_ID;
      const d = await inDrive(k, {
        karteId: k.id,
        ziel: "ablage",
        gesellschaftId: g,
        ordnerId: angaben.driveOrdnerId ?? null,
        pfad: z.ordner!,
        name: zielname,
      });
      if (d === false) return false;
      if (art) aendern(k.id, { art });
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
          link: d ? d.link : null,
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
            ordnerId: angaben.driveOrdnerId ?? null,
          },
          neueId,
        ),
      );
      return true;
    }

    if (!objekt) return false;
    // Im Projekt in den Ordner, im Ankauf unsortiert in die Dateien — die Datei kommt als Kopie mit.
    const imProjekt = objekt.stufe === "angekauft";
    const ordner = imProjekt ? z.ordner! : UNSORTIERT;
    // Drive: nur ins Projekt (im Ankauf gibt es keinen Projektordner, die Datei bleibt im Scan-Eingang).
    const d = imProjekt
      ? await inDrive(
          k,
          { karteId: k.id, ziel: "projekt", objektId: objekt.id, pfad: ordner, name: zielname },
          objekt,
        )
      : null;
    if (d === false) return false;
    if (art) aendern(k.id, { art });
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
        link: d ? d.link : null,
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
    return true;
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
  alsDublette,
}: {
  karte: Backofficekarte;
  /** Vom Ziehen aufs Ziel-Feld: dieses Ziel vorauswählen. */
  startZiel?: Dokumentziel | null;
  /** Nach dem Hauptknopf: nächste offene Karte (oder schließen). */
  weiter: () => void;
  oeffnen: (id: string) => void;
  /** „Als Dublette archivieren“ (mit Vermerk, auf welchen Eingang sie zeigt). */
  alsDublette?: (vermerk: string) => void;
}) {
  const { objekte } = useObjekte();
  const { gesellschaften, gesellschaftName, sperren, ablageRegeln } = useEinstellungen();
  const { rolle } = useCockpit();
  const { nutzer } = useAuth();
  const { aufgabeAusDokument, zurueckholen } = useBackoffice();
  // Dublettenwarnung: gleiches Original (Prüfsumme) in den letzten 30 Tagen schon eingegangen?
  const { eintraege: briefkasten } = useBriefkasten();
  const dublette = useMemo(() => {
    const eigen = briefkasten.find((s) => s.eintrag.karteId === k.id)?.eintrag;
    return eigen
      ? dubletteVon(
          eigen,
          briefkasten.map((s) => s.eintrag),
        )
      : null;
  }, [briefkasten, k.id]);
  const zuordnen = useZuordnen();
  const kommentieren = useKommentieren();
  const erkannt = useKartenvorschlag(k) ?? {};
  const vorschau = useVorschau(k);

  const [gewaehlt, setGewaehlt] = useState<Dokumentziel | null>(startZiel ?? null);
  const [ges, setGes] = useState<string | null>(null);
  const [obj, setObj] = useState<string | null>(null);
  const [ord, setOrd] = useState<string | null>(null);
  // Drive: im Baum gewählter Ablage-Ordner (ID) und ob der Baum offen ist.
  const [ordId, setOrdId] = useState<string | null>(null);
  const [baumOffen, setBaumOffen] = useState(false);
  const [kommentar, setKommentar] = useState("");
  const [kurzanlage, setKurzanlage] = useState(false);
  const [laeuft, setLaeuft] = useState(false);

  const absender = absenderDerKarte(k, erkannt);
  // Gelernt: dieser Absender ging schon einmal als Rechnung raus → wieder Rechnung vorschlagen.
  const gelernt = rechnungGelernt(absender, ablageRegeln) && gelerntGilt(erkannt.art);
  const vorschlagZiel = zielVon(k, gelernt ? { ...erkannt, art: "rechnung" } : erkannt);
  const zielQuelle =
    gewaehlt || !vorschlagZiel.vorschlag
      ? ""
      : vorschlagZiel.ziel === "rechnung"
        ? gelernt && erkannt.art !== "rechnung"
          ? "gelernt"
          : erkannt.art === "rechnung"
            ? "aus PDF"
            : "nach Art"
        : vorschlagZiel.ziel === "projekt"
          ? k.objektId
            ? "nach Objekt"
            : "aus PDF"
          : "";
  const ziel = gewaehlt ?? vorschlagZiel.ziel;
  const z = DOKUMENTZIELE[ziel];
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
  // Drive-Ablage: Scan aus dem Scan-Eingang und Firmen-Ablage verknüpft → echter Baum.
  const firma = gesellschaften.find((g) => g.id === gesWert);
  const driveBaum = DRIVE_MOEGLICH && !!k.driveDateiId && !!firma?.driveOrdnerId;
  const driveOrdnerId =
    ordId ??
    (ord === null && vor.regel?.ordnerId && vor.regel.ordnerPfad === ordWert
      ? vor.regel.ordnerId
      : null);
  const fehlt = fehltFuer(ziel, zuordnung);
  const zielname = zielDateiname(
    { ...k, art: erkannt.art ?? k.art },
    (ziel === "projekt" ? objekt?.kuerzel : null) ??
      gesellschaften.find((g) => g.id === gesWert)?.kuerzel ??
      null,
    absender,
  );
  const gesQonto = gesellschaften.find((g) => g.id === (k.gesellschaft ?? gesWert));
  // Q1: Knopf je nach Gesellschaft — An Qonto senden · In Belegordner · (weder noch) nur Datei laden.
  const weg =
    DRIVE_MOEGLICH && ziel === "rechnung"
      ? belegWeg(gesellschaften.find((g) => g.id === gesWert))
      : null;
  const knopf =
    weg === "qonto" ? "An Qonto senden" : weg === "belegordner" ? "In Belegordner" : z.knopf;

  async function ausfuehren() {
    if (fehlt.length || laeuft) return;
    setLaeuft(true);
    if (kommentar.trim()) kommentieren(k, kommentar);
    const ok = await zuordnen(k, ziel, zuordnung, {
      absender,
      titel,
      art: erkannt.art,
      driveOrdnerId: ziel === "ablage" ? driveOrdnerId : null,
    });
    setLaeuft(false);
    if (ok) weiter();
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

  const ordnerFeld =
    ziel === "ablage" && driveBaum ? (
      <Feld label="Ordner in der Firmen-Ablage" quelle={ordId ? "" : ordQuelle}>
        <span className="flex gap-1.5">
          <span
            className={cn(feldKlasse(!ordId && !!ordQuelle), "flex min-w-0 items-center truncate")}
            title={
              driveOrdnerId
                ? "Ordner aus Drive (ID)"
                : "Wird in der Firmen-Ablage nach Namen gesucht"
            }
          >
            {ordWert ?? "Ordner wählen"}
          </span>
          <button
            type="button"
            disabled={erledigt}
            onClick={() => setBaumOffen(true)}
            className="druckbar h-10 shrink-0 rounded-[10px] border border-linie bg-flaeche px-3 text-[0.72rem] font-semibold text-tinte"
          >
            Wählen
          </button>
        </span>
        {baumOffen && firma?.driveOrdnerId && (
          <DriveOrdnerPicker
            titel={`Ablage · ${firma.name}`}
            start={{ id: firma.driveOrdnerId, name: firma.name }}
            gesellschaftId={firma.id}
            schliessen={() => setBaumOffen(false)}
            waehlen={(o) => {
              setOrd(o.pfad || o.name);
              setOrdId(o.id);
              setBaumOffen(false);
            }}
          />
        )}
      </Feld>
    ) : (
      <Feld label={ziel === "projekt" ? "Ordner im Projekt" : "Ordner"} quelle={ordQuelle}>
        <select
          value={ordWert ?? ""}
          onChange={(e) => {
            setOrd(e.target.value || null);
            setOrdId(null);
          }}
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
            {dublette && !k.archiviertAm && (
              <div className="mt-2 flex flex-col gap-2 rounded-xl border border-[#E8C77A] bg-[#FFF6E0] px-3 py-2.5 text-[0.74rem] text-[#7A5A12]">
                <span>
                  Gleiches Dokument schon am{" "}
                  <b>{new Date(dublette.eingangAm).toLocaleDateString("de-DE")}</b> unter{" "}
                  <b>{gesellschaftName(dublette.gesellschaftId ?? "") || "ohne Gesellschaft"}</b>{" "}
                  eingegangen.
                </span>
                <span className="flex flex-wrap gap-2">
                  {dublette.karteId && dublette.karteId !== k.id && (
                    <button
                      type="button"
                      onClick={() => oeffnen(dublette.karteId!)}
                      className="druckbar rounded-full border border-[#E8C77A] bg-white px-3 py-1 font-semibold"
                    >
                      Ersten Eingang öffnen
                    </button>
                  )}
                  {alsDublette && (
                    <button
                      type="button"
                      onClick={() =>
                        alsDublette(
                          `Als Dublette archiviert (gleiches Dokument wie Eingang vom ${new Date(
                            dublette.eingangAm,
                          ).toLocaleDateString("de-DE")}, ${dublette.dateiname})`,
                        )
                      }
                      className="druckbar rounded-full bg-[#7A5A12] px-3 py-1 font-semibold text-white"
                    >
                      Als Dublette archivieren
                    </button>
                  )}
                </span>
              </div>
            )}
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
            <span className="flex justify-between text-[0.6rem] font-semibold tracking-[0.18em] uppercase text-grau-stark">
              <span>Wohin?</span>
              {zielQuelle && !erledigt && (
                <span className="font-normal tracking-normal normal-case text-grau">
                  Vorschlag {zielQuelle}
                </span>
              )}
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
                      setOrdId(null);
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
          {!erledigt && weg === "keiner" && gesWert && (
            <span className="flex items-center gap-2 text-[0.7rem] text-grau-stark">
              Weder Qonto-Adresse noch Belegordner hinterlegt.
              <button
                type="button"
                onClick={() => void dateiLaden()}
                className="druckbar flex items-center gap-1.5 rounded-full border border-linie-stark px-3 py-1.5 font-semibold text-tinte"
              >
                <Download size={12} />
                Datei laden
              </button>
            </span>
          )}
          {!erledigt && !(weg === "keiner" && gesWert) && (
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
              {laeuft && weg === "qonto" ? "Sendet …" : knopf} ↵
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
