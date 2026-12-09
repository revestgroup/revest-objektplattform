/**
 * Bausteine der Backoffice-Karte, die Dokument- und Aufgaben-Ansicht teilen:
 * Übergabe-Feld (wartet → bestätigt), Vorschläge aus dem PDF, Vorschau der
 * Datei, „Als Nachberechnung erfassen“.
 */
import { useEffect, useMemo, useState } from "react";

import {
  UEBERGABESTATUS,
  WEITERLEITUNGEN,
  uebergabestatus,
  type Backofficekarte,
} from "../lib/backoffice";
import { useBackoffice } from "../lib/backofficeStore";
import { useAuth } from "../lib/auth";
import { dateiLesen } from "../lib/dateispeicher";
import { DATENQUELLE } from "../lib/db/client";
import { useEinstellungen } from "../lib/einstellungenStore";
import { kartenvorschlag, type Kartenvorschlag } from "../lib/kartenVorschlag";
import type { Nachberechnungsart } from "../lib/nachberechnung";
import { useObjekte } from "../lib/objekteStore";
import { pdfLesen } from "../lib/pdfText";

/* ------------------------------------------------------------------ */
/* Übergabe im Kartenfenster                                            */
/* ------------------------------------------------------------------ */

/**
 * wartet → übertragen → bestätigt (mit Link/Nachweis, dann ins Archiv) oder
 * fehlgeschlagen (mit Grund, „Erneut senden“). Mit der Anbindung setzen Qonto und Drive das selbst.
 */
export function Uebergabefeld({ karte: k }: { karte: Backofficekarte }) {
  const { uebergabeSetzen } = useBackoffice();
  const { nutzer } = useAuth();
  const u = k.uebergabe!;
  const status = uebergabestatus(u);
  const w = WEITERLEITUNGEN.find((x) => x.id === u.ziel)!;
  const [link, setLink] = useState(u.link ?? "");
  const [grund, setGrund] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const feld =
    "h-8 w-full rounded-lg border border-linie bg-flaeche px-2.5 text-[0.76rem] text-tinte focus:border-linie-stark focus:outline-none";

  const setze = (st: Parameters<typeof uebergabeSetzen>[1]) =>
    setFehler(uebergabeSetzen(k.id, st, { link, grund }, nutzer?.name));

  return (
    <div
      className="flex flex-col gap-2 rounded-xl border px-3 py-2.5"
      style={{ borderColor: w.farbe, background: w.weich }}
    >
      <div className="flex flex-wrap items-center gap-2 text-[0.72rem]" style={{ color: w.tief }}>
        <span className="font-semibold">{w.titel}</span>
        {u.details && <span className="opacity-80">{u.details}</span>}
        <span
          className="ml-auto rounded-full px-2 py-0.5 text-[0.62rem] font-semibold"
          style={{ background: UEBERGABESTATUS[status].weich, color: UEBERGABESTATUS[status].tief }}
        >
          {UEBERGABESTATUS[status].titel}
        </span>
      </div>
      {status === "fehlgeschlagen" && u.grund && (
        <p className="text-[0.7rem] font-semibold text-[#9A2727]">Grund: {u.grund}</p>
      )}
      {status !== "bestaetigt" && (
        <>
          <input
            className={feld}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Link zum Ziel / Nachweis (Pflicht für „bestätigt“)"
            aria-label="Link oder Nachweis"
          />
          <div className="flex flex-wrap gap-1.5">
            {status === "wartet" && (
              <button
                type="button"
                onClick={() => setze("uebertragen")}
                className="druckbar rounded-full border border-linie-stark bg-flaeche px-3 py-1 text-[0.66rem] font-semibold text-tinte"
              >
                übertragen
              </button>
            )}
            {status === "fehlgeschlagen" && (
              <button
                type="button"
                onClick={() => setze("wartet")}
                className="druckbar rounded-full border border-linie-stark bg-flaeche px-3 py-1 text-[0.66rem] font-semibold text-tinte"
              >
                Erneut senden
              </button>
            )}
            <button
              type="button"
              onClick={() => setze("bestaetigt")}
              className="druckbar rounded-full px-3 py-1 text-[0.66rem] font-semibold text-white"
              style={{ background: "#17935C" }}
            >
              bestätigt · ins Archiv
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              className={feld}
              value={grund}
              onChange={(e) => setGrund(e.target.value)}
              placeholder="Grund, falls fehlgeschlagen"
              aria-label="Grund"
            />
            <button
              type="button"
              onClick={() => setze("fehlgeschlagen")}
              className="druckbar shrink-0 rounded-full border border-[#E3BDB9] bg-[#FBE2E2] px-3 py-1 text-[0.66rem] font-semibold text-[#9A2727]"
            >
              fehlgeschlagen
            </button>
          </div>
        </>
      )}
      {u.link && status === "bestaetigt" && (
        <a
          href={u.link}
          target="_blank"
          rel="noreferrer"
          className="truncate text-[0.7rem] text-tinte underline"
        >
          {u.link}
        </a>
      )}
      {fehler && <p className="text-[0.7rem] font-semibold text-[#9A2727]">{fehler}</p>}
      <p className="text-[0.62rem] opacity-80" style={{ color: w.tief }}>
        Bis zur Anbindung von Hand; danach melden Qonto bzw. Drive das selbst.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Rechnung → Nachberechnung                                            */
/* ------------------------------------------------------------------ */

/** Art aus dem Kartentitel raten — korrigierbar im Reiter. */
function nachberechnungsart(t: string): Nachberechnungsart {
  const n = t.toLowerCase();
  if (/grundsteuer/.test(n)) return "grundsteuer";
  if (/grundbesitz|abfall|abwasser/.test(n)) return "grundbesitzabgaben";
  if (/hausgeldabrechnung|jahresabrechnung/.test(n)) return "hausgeldabrechnung";
  if (/hausgeld/.test(n)) return "hausgeld";
  if (/versicherung/.test(n)) return "versicherung";
  if (/strom|gas|wasser|stadtwerke|swu|energie/.test(n)) return "versorger";
  if (/schornstein/.test(n)) return "schornsteinfeger";
  return "sonst";
}

/**
 * Vorausfüllen Stufe 1 ohne KI (Nachtrag N4): PDF-Text im Browser lesen und
 * nach festen Regeln Vorschläge machen. Nur solange die Karte in Arbeit ist.
 */
export function useKartenvorschlag(k: Backofficekarte): Kartenvorschlag | null {
  const { gesellschaften } = useEinstellungen();
  const { objekte } = useObjekte();
  const [text, setText] = useState<string | null>(null);
  const name = k.datei?.name ?? "";
  const aktiv =
    !!k.datei &&
    !k.archiviertAm &&
    !k.uebergabe &&
    (/pdf/i.test(k.datei.typ) || /\.pdf$/i.test(k.datei.name));
  useEffect(() => {
    if (!aktiv) return;
    let lebt = true;
    void dateiLesen(`karte:${k.id}`).then(async (b) => {
      if (!b || !lebt) return;
      const r = await pdfLesen(new File([b], name || "scan.pdf", { type: "application/pdf" }));
      if (lebt) setText(r.text);
    });
    return () => {
      lebt = false;
    };
    // Einmal je Karte lesen; ein neuer Dateiname ändert den Inhalt nicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k.id, aktiv]);
  return useMemo(
    () =>
      aktiv && text
        ? kartenvorschlag(text, {
            gesellschaften,
            objekte,
            eingangAm: k.eingangAm,
            dateiname: name,
            titel: k.titel,
          })
        : null,
    [aktiv, text, gesellschaften, objekte, k.eingangAm, name, k.titel],
  );
}

/**
 * Vorschau einer Karte: in dieser Sitzung hochgeladen (blob:) oder aus dem
 * Dateispeicher geholt (Supabase bzw. Browser) — so auch nach dem Neuladen.
 */
/** Adresse der Datei; `null` solange sie lädt, `""` wenn sie nicht vorliegt. */
export function useVorschau(k: Backofficekarte): string | null {
  const da = k.datei?.vorschau ?? null;
  const name = k.datei?.name ?? null;
  const [geholt, setGeholt] = useState<string | null>(null);
  useEffect(() => {
    if (da || !name) return;
    let lebt = true;
    let url: string | null = null;
    void dateiLesen(`karte:${k.id}`).then((b) => {
      if (!lebt) return;
      // Leerer Text = Datei liegt hier nicht vor (z. B. Beispielkarte ohne Inhalt).
      if (!b) return setGeholt("");
      url = URL.createObjectURL(b);
      setGeholt(url);
    });
    return () => {
      lebt = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [k.id, da, name]);
  return da ?? geholt;
}

/**
 * Rechnung zu einem gekauften oder verkauften Objekt: als Zeile der
 * Nachberechnung erfassen. Der Beleg geht trotzdem an Qonto.
 */
export function AlsNachberechnung({ karte: k }: { karte: Backofficekarte }) {
  const { objekte, aendern } = useObjekte();
  const o = objekte.find((x) => x.id === k.objektId);
  const [erfasst, setErfasst] = useState(false);
  // Die Nachberechnung zieht erst mit S4b in Supabase um.
  if (!o || DATENQUELLE === "supabase") return null;
  const abschnitte = [
    ...(o.besitzuebergangAm ? [{ id: null as string | null, titel: "Ankauf" }] : []),
    ...o.einheiten
      .filter((e) => e.verkauftAm)
      .map((e) => ({ id: e.id as string | null, titel: e.bezeichnung })),
  ];
  if (abschnitte.length === 0) return null;
  const schon = (o.nachberechnung ?? []).some((z) => z.beleg?.name === k.datei?.name && k.datei);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-linie px-3 py-2 text-[0.7rem]">
      <span className="text-grau-stark">Als Nachberechnung erfassen:</span>
      {abschnitte.map((a) => (
        <button
          key={a.id ?? "ankauf"}
          type="button"
          disabled={erfasst || schon}
          onClick={() => {
            aendern(
              o.id,
              {
                nachberechnung: [
                  ...(o.nachberechnung ?? []),
                  {
                    id: `nb-${k.id}`,
                    seite: a.id ? "verkauf" : "ankauf",
                    einheitId: a.id,
                    art: nachberechnungsart(k.titel),
                    titel: k.titel,
                    betrag: null,
                    von: null,
                    bis: null,
                    beleg: k.datei ? { name: k.datei.name } : null,
                    status: "offen",
                    manuellRevest: null,
                  },
                ],
              },
              `Nachberechnung aus dem Backoffice: ${k.titel}`,
            );
            setErfasst(true);
          }}
          className="druckbar rounded-full border border-linie-stark px-2.5 py-1 font-semibold text-tinte disabled:opacity-40"
        >
          {a.titel}
        </button>
      ))}
      {(erfasst || schon) && (
        <span className="text-[#0C5E3A]">erfasst — Betrag und Zeitraum im Projekt ergänzen</span>
      )}
    </div>
  );
}
