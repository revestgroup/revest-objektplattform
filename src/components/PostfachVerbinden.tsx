/**
 * Einstellungen → Allgemein → Postfach (nur GF): info@ für den Versand verbinden.
 * „Verbunden: info@ · seit … · Trennen“. Gesendet wird nur per Klick (An Qonto).
 */
import { Mail } from "lucide-react";
import { useEffect, useState } from "react";

import {
  POSTFACH_ERGEBNIS,
  postfachLaden,
  postfachTrennen,
  postfachVerbinden,
  type Postfachverbindung,
} from "../lib/db/postfach";
import { fehlertext } from "../lib/db/meldungen";

export function PostfachVerbinden() {
  const [stand, setStand] = useState<Postfachverbindung | null | undefined>(undefined);
  const [laeuft, setLaeuft] = useState(false);
  const [hinweis, setHinweis] = useState<string | null>(() => {
    const e = new URLSearchParams(window.location.search).get("postfach");
    return e ? (POSTFACH_ERGEBNIS[e] ?? POSTFACH_ERGEBNIS.fehler) : null;
  });

  const laden = () =>
    postfachLaden()
      .then(setStand)
      .catch((e: unknown) => {
        setStand(null);
        setHinweis(fehlertext(e));
      });
  useEffect(() => {
    void laden();
    // Rückmeldung aus der Adresse nehmen, damit ein Neuladen sie nicht wiederholt.
    const u = new URL(window.location.href);
    if (u.searchParams.has("postfach")) {
      u.searchParams.delete("postfach");
      window.history.replaceState(null, "", u.toString());
    }
  }, []);

  const verbunden = !!stand?.verbundenAm && !stand.getrenntAm;
  const seit = stand?.verbundenAm
    ? new Date(stand.verbundenAm).toLocaleString("de-DE", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "";

  async function mit(f: () => Promise<void>) {
    setLaeuft(true);
    setHinweis(null);
    try {
      await f();
      await laden();
    } catch (e) {
      setHinweis(fehlertext(e));
    } finally {
      setLaeuft(false);
    }
  }

  return (
    <div className="mt-4 flex max-w-2xl flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-linie bg-flaeche px-4 py-3">
        <Mail className="size-4 text-grau-stark" aria-hidden />
        {stand === undefined ? (
          <span className="text-[0.78rem] text-grau">Lädt …</span>
        ) : verbunden ? (
          <span className="flex-1 text-[0.78rem] text-tinte">
            Verbunden: <b>{stand!.adresse}</b> · seit {seit}
            {stand!.verbundenVon ? ` · von ${stand!.verbundenVon}` : ""}
          </span>
        ) : (
          <span className="flex-1 text-[0.78rem] text-grau-stark">
            Nicht verbunden. Belege an Qonto gehen erst, wenn info@ verbunden ist.
          </span>
        )}
        {verbunden ? (
          <button
            type="button"
            disabled={laeuft}
            onClick={() => {
              if (
                window.confirm(
                  "Postfach info@ trennen? Belege können dann nicht mehr gesendet werden.",
                )
              )
                void mit(postfachTrennen);
            }}
            className="druckbar rounded-full border border-linie bg-grund px-3 py-1.5 text-[0.72rem] font-semibold text-grau-stark hover:text-tinte"
          >
            Trennen
          </button>
        ) : (
          <button
            type="button"
            disabled={laeuft || stand === undefined}
            onClick={() => void mit(postfachVerbinden)}
            className="druckbar rounded-full bg-tinte px-3 py-1.5 text-[0.72rem] font-semibold text-grund"
          >
            Postfach verbinden
          </button>
        )}
      </div>
      <p className="text-[0.68rem] leading-relaxed text-grau">
        Anmeldung bei Google als <b>info@revest-projekt.de</b>, nur mit dem Recht „E-Mails senden“.
        Lesen kommt erst mit der Gmail-Anbindung. Das Zugangstoken bleibt verschlüsselt auf dem
        Server.
      </p>
      {hinweis && (
        <p className="rounded-xl bg-flaeche-hoch px-3 py-2 text-[0.74rem] text-tinte">{hinweis}</p>
      )}
    </div>
  );
}
