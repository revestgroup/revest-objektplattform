import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";

import { ANMELDEART, useAuth } from "../lib/auth";
import { startpfad } from "../lib/bereiche";
import { useEinstellungen } from "../lib/einstellungenStore";

export const Route = createFileRoute("/")({ component: Anmeldung });

function Anmeldung() {
  const { nutzer, bereit, anmelden } = useAuth();
  const navigate = useNavigate();
  const { bereiche, firmaBereit } = useEinstellungen();

  const [kennung, setKennung] = useState("");
  const [kennwort, setKennwort] = useState("");
  const [fehler, setFehler] = useState<string | null>(null);
  const [gesendetAn, setGesendetAn] = useState<string | null>(null);
  const [sendet, setSendet] = useState(false);
  const perLink = ANMELDEART === "link";

  // Abgelaufener oder schon benutzter Link: Supabase hängt den Fehler an die Adresse.
  useEffect(() => {
    const roh = window.location.hash.replace(/^#/, "") || window.location.search.replace(/^\?/, "");
    const p = new URLSearchParams(roh);
    if (p.get("error_code") || p.get("error")) {
      setFehler(
        p.get("error_code") === "otp_expired"
          ? "Der Link ist abgelaufen oder wurde schon benutzt. Bitte neu anfordern."
          : "Die Anmeldung über den Link hat nicht geklappt. Bitte neu anfordern.",
      );
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  // Wer schon angemeldet ist, landet im ersten freigegebenen Bereich.
  useEffect(() => {
    if (bereit && nutzer && firmaBereit) navigate({ to: startpfad(bereiche), replace: true });
  }, [bereit, nutzer, navigate, firmaBereit, bereiche]);

  async function absenden(e: React.FormEvent) {
    e.preventDefault();
    if (sendet) return;
    setSendet(true);
    const ergebnis = await anmelden(kennung, kennwort).finally(() => setSendet(false));
    if (!ergebnis.ok) {
      setFehler(ergebnis.fehler ?? "Anmeldung fehlgeschlagen.");
      return;
    }
    setFehler(null);
    if (ergebnis.linkGesendet) {
      setGesendetAn(kennung.trim().toLowerCase());
      return;
    }
    // Kennwort-Tür (local): Weiterleitung übernimmt der Effekt oben.
  }

  return (
    <div className="flex min-h-dvh flex-col bg-flaeche">
      <div className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-[360px]">
          <img
            src={`${import.meta.env.BASE_URL}logo/revest-wortmarke-schwarz.png`}
            alt="REVEST"
            className="eintritt mx-auto h-[72px] w-auto"
            width={443}
            height={72}
            style={{ animationDelay: "0ms" }}
          />

          {gesendetAn ? (
            <div
              className="eintritt mt-12 space-y-4 text-center"
              style={{ animationDelay: "0ms" }}
              aria-live="polite"
            >
              <div className="text-sm font-medium text-tinte">Link ist unterwegs.</div>
              <p className="text-[0.8rem] leading-relaxed text-grau-stark">
                Wir haben einen Anmeldelink an <span className="text-tinte">{gesendetAn}</span>{" "}
                geschickt. Öffne ihn in diesem Browser — er gilt eine Stunde.
              </p>
              <button
                type="button"
                onClick={() => setGesendetAn(null)}
                className="text-[0.72rem] text-grau underline-offset-4 hover:text-tinte hover:underline"
              >
                Andere Adresse oder neu senden
              </button>
            </div>
          ) : (
            <form
              onSubmit={absenden}
              className="eintritt mt-12 space-y-5"
              style={{ animationDelay: "80ms" }}
            >
              <Feld
                id="kennung"
                label="E-Mail"
                typ="email"
                wert={kennung}
                setWert={setKennung}
                autoComplete="username"
                autoFocus
              />
              {!perLink && (
                <Feld
                  id="kennwort"
                  label="Passwort"
                  typ="password"
                  wert={kennwort}
                  setWert={setKennwort}
                  autoComplete="current-password"
                />
              )}

              {/* Höhe reserviert, damit das Formular beim Fehler nicht springt. */}
              <div className="min-h-[1.1rem] text-[0.72rem] text-grau-stark" aria-live="polite">
                {fehler}
              </div>

              <button
                type="submit"
                className="druckbar group flex w-full items-center justify-center gap-2.5 rounded-full bg-tinte px-6 py-3.5 text-[0.7rem] font-semibold tracking-[0.18em] uppercase text-grund shadow-karte hover:bg-grau-stark"
              >
                {perLink ? (sendet ? "Wird gesendet …" : "Anmeldelink senden") : "Anmelden"}
                <ArrowRight
                  size={14}
                  strokeWidth={2.25}
                  className="transition-transform duration-200 ease-out-stark group-hover:translate-x-1"
                />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function Feld({
  id,
  label,
  typ,
  wert,
  setWert,
  autoComplete,
  autoFocus,
}: {
  id: string;
  label: string;
  typ: string;
  wert: string;
  setWert: (v: string) => void;
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="mini-label block">
        {label}
      </label>
      <input
        id={id}
        type={typ}
        value={wert}
        onChange={(e) => setWert(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className="mt-2 w-full border border-linie bg-flaeche px-3.5 py-3 text-sm text-tinte transition-colors duration-150 ease-out placeholder:text-grau focus:border-linie-stark focus:outline-none"
      />
    </div>
  );
}
