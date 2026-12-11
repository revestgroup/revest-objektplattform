/**
 * Einstellungen · Gesellschaften: Liste, Farbe, Kürzel, Qonto-Belegadresse,
 * Drive-Ordner (Firmen-Ablage, Scan-Ordner, Archiv-Ordner), aktiv. Darunter Firmenunterlagen fürs Bankpaket
 * (nur GF) und die Sperrliste der Ordner.
 *
 * Entfernt wird eine Gesellschaft nie — sie hängt an Objekten und Belegen.
 * „Inaktiv“ nimmt sie aus allen Auswahllisten.
 */
import { Lock, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { useCockpit } from "../lib/cockpitStore";
import { useEinstellungen } from "../lib/einstellungenStore";
import {
  UNTERLAGENARTEN,
  gesellschaftPruefen,
  neueGesellschaftId,
  unterlageVeraltet,
  type Gesellschaft,
  type Unterlagenart,
} from "../lib/gesellschaften";
import { DRIVE_MOEGLICH } from "../lib/db/drive";
import { cn } from "../lib/utils";
import { DriveOrdnerFeld } from "./DriveOrdnerWahl";
import { projekteOrdnerName } from "../../supabase/functions/_shared/drivelogik";
import { dateiAblegen, unterlagenSchluessel } from "../lib/dateispeicher";

const feld =
  "h-9 w-full min-w-0 rounded-xl border border-linie bg-flaeche px-3 text-[0.8rem] text-tinte focus:border-linie-stark focus:outline-none";
const knopf =
  "druckbar flex w-fit items-center gap-1.5 rounded-full border border-linie-stark px-3.5 py-1.5 text-[0.68rem] font-semibold text-tinte";

export function GesellschaftenPflegen() {
  const { gesellschaften, gesellschaftSpeichern } = useEinstellungen();
  const { rolle } = useCockpit();
  const [neu, setNeu] = useState("");
  const sortiert = [...gesellschaften].sort((a, b) => a.reihenfolge - b.reihenfolge);

  function anlegen() {
    const name = neu.trim();
    if (!name) return;
    const max = Math.max(0, ...gesellschaften.map((g) => g.reihenfolge));
    gesellschaftSpeichern({
      id: neueGesellschaftId(name, gesellschaften),
      name,
      kuerzel: name.replace(/gmbh/i, "").trim().slice(0, 3).toUpperCase(),
      farbe: "#6F8AA6",
      qontoBelegEmail: null,
      driveOrdnerId: null,
      posteingangOrdnerId: null,
      archivOrdnerId: null,
      projekteOrdnerId: null,
      belegordnerId: null,
      aktiv: true,
      reihenfolge: max + 1,
    });
    setNeu("");
  }

  return (
    <div className="mt-5 flex max-w-5xl flex-col gap-8">
      <div className="flex flex-col gap-2">
        {sortiert.map((g) => (
          <Zeile key={JSON.stringify(g)} g={g} />
        ))}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input
            value={neu}
            onChange={(e) => setNeu(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && anlegen()}
            placeholder="Neue Gesellschaft, z. B. Muster Bau GmbH"
            aria-label="Neue Gesellschaft"
            className={`${feld} max-w-xs`}
          />
          <button type="button" onClick={anlegen} className={knopf}>
            <Plus size={12} />
            Hinzufügen
          </button>
        </div>
      </div>

      {rolle === "gf" ? (
        <Firmenunterlagen />
      ) : (
        <p className="flex items-center gap-1.5 text-[0.7rem] text-grau">
          <Lock size={12} /> Firmenunterlagen sieht nur die Geschäftsführung.
        </p>
      )}

      <Sperrliste istGf={rolle === "gf"} />
    </div>
  );
}

function Zeile({ g }: { g: Gesellschaft }) {
  const { gesellschaften, gesellschaftSpeichern } = useEinstellungen();
  const [fehler, setFehler] = useState<string[]>([]);

  function setze(teil: Partial<Gesellschaft>) {
    const neu = { ...g, ...teil };
    const f = gesellschaftPruefen(neu, gesellschaften);
    setFehler(f);
    if (f.length === 0)
      gesellschaftSpeichern({ ...neu, kuerzel: neu.kuerzel.trim().toUpperCase() });
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-linie p-2 sm:border-0 sm:p-0",
        !g.aktiv && "opacity-60",
      )}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2.25rem_minmax(0,2fr)_5rem_minmax(0,2fr)_auto]">
        <input
          type="color"
          defaultValue={g.farbe}
          onBlur={(e) => setze({ farbe: e.target.value.toUpperCase() })}
          aria-label={`Farbe ${g.name}`}
          className="size-9 cursor-pointer rounded-full border border-linie bg-flaeche p-1"
        />
        <input
          defaultValue={g.name}
          onBlur={(e) => setze({ name: e.target.value.trim() })}
          aria-label="Name"
          className={feld}
        />
        <input
          defaultValue={g.kuerzel}
          onBlur={(e) => setze({ kuerzel: e.target.value })}
          aria-label={`Kürzel ${g.name}`}
          className={`${feld} uppercase`}
        />
        <input
          type="email"
          defaultValue={g.qontoBelegEmail ?? ""}
          onBlur={(e) => setze({ qontoBelegEmail: e.target.value.trim() || null })}
          placeholder="Qonto-Belegadresse"
          aria-label={`Qonto-Belegadresse ${g.name}`}
          className={`${feld} col-span-2 sm:col-span-1`}
        />
        <label className="flex items-center gap-1.5 justify-self-end text-[0.7rem] text-grau-stark">
          <input
            type="checkbox"
            checked={g.aktiv}
            onChange={(e) => setze({ aktiv: e.target.checked })}
            aria-label={`${g.name} aktiv`}
          />
          aktiv
        </label>
      </div>
      {fehler.length > 0 && (
        <p className="mt-1 text-[0.66rem] text-[#9A2727]">{fehler.join(" · ")}</p>
      )}
      {/* Drive (Auftrag Drive, D1): über das Dienstkonto, gespeichert wird die Ordner-ID. */}
      {DRIVE_MOEGLICH && (
        <div className="mt-2 mb-3 grid gap-2 sm:ml-[2.75rem] sm:grid-cols-2 lg:grid-cols-4">
          <DriveOrdnerFeld
            titel="Firmen-Ablage"
            wert={g.driveOrdnerId}
            setzen={(id) => setze({ driveOrdnerId: id })}
            gesellschaftId={g.id}
          />
          <DriveOrdnerFeld
            titel="Projekte-Ordner"
            wert={g.projekteOrdnerId}
            setzen={(id) => setze({ projekteOrdnerId: id })}
            gesellschaftId={g.id}
            unter={g.driveOrdnerId}
            vorschlag={projekteOrdnerName}
          />
          <DriveOrdnerFeld
            titel="Scan-Ordner"
            wert={g.posteingangOrdnerId}
            setzen={(id) => setze({ posteingangOrdnerId: id })}
            gesellschaftId={g.id}
          />
          <DriveOrdnerFeld
            titel="Archiv-Ordner"
            wert={g.archivOrdnerId}
            setzen={(id) => setze({ archivOrdnerId: id })}
            gesellschaftId={g.id}
          />
          <DriveOrdnerFeld
            titel="Belegordner (ohne Qonto)"
            wert={g.belegordnerId ?? null}
            setzen={(id) => setze({ belegordnerId: id })}
            gesellschaftId={g.id}
            unter={g.driveOrdnerId}
          />
        </div>
      )}
    </div>
  );
}

function Firmenunterlagen() {
  const { gesellschaften, unterlagen, unterlageSpeichern, unterlageEntfernen } = useEinstellungen();
  const aktive = gesellschaften
    .filter((g) => g.aktiv)
    .sort((a, b) => a.reihenfolge - b.reihenfolge);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <span className="text-[0.78rem] font-medium text-tinte">
          Firmenunterlagen fürs Bankpaket
        </span>
        <p className="mt-1 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
          Einmal hinterlegen, das Bankpaket legt sie automatisch dazu. Nur für die Geschäftsführung;
          die Dateien liegen im geschützten Speicher „vertraulich“.
        </p>
      </div>
      {aktive.map((g) => {
        const eigene = unterlagen.filter((u) => u.gesellschaftId === g.id);
        return (
          <div key={g.id} className="rounded-2xl border border-linie bg-flaeche px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: g.farbe }} />
              <span className="text-[0.78rem] font-semibold text-tinte">{g.name}</span>
              <span className="zahl text-[0.66rem] text-grau">{eigene.length}</span>
            </div>
            <div className="mt-2 flex flex-col gap-2">
              {eigene.map((u) => (
                <div
                  key={JSON.stringify(u)}
                  className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)_minmax(0,1.6fr)_8.5rem_8.5rem_auto]"
                >
                  <select
                    value={u.art}
                    onChange={(e) =>
                      unterlageSpeichern({ ...u, art: e.target.value as Unterlagenart })
                    }
                    aria-label="Art"
                    className={feld}
                  >
                    {Object.entries(UNTERLAGENARTEN).map(([w, t]) => (
                      <option key={w} value={w}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    defaultValue={u.titel}
                    onBlur={(e) => unterlageSpeichern({ ...u, titel: e.target.value.trim() })}
                    placeholder="Titel"
                    aria-label="Titel"
                    className={feld}
                  />
                  <label
                    className={cn(
                      feld,
                      "flex cursor-pointer items-center truncate text-grau-stark",
                    )}
                  >
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(e) => {
                        const d = e.target.files?.[0];
                        if (!d) return;
                        unterlageSpeichern({ ...u, dateiName: d.name });
                        // Inhalt fürs Bankpaket; ab S4 im Bucket „vertraulich“.
                        void dateiAblegen(unterlagenSchluessel(u.id), d);
                      }}
                    />
                    {u.dateiName ?? "Datei wählen …"}
                  </label>
                  <input
                    type="date"
                    defaultValue={u.standAm ?? ""}
                    onBlur={(e) => unterlageSpeichern({ ...u, standAm: e.target.value || null })}
                    aria-label="Stand am"
                    title="Stand am"
                    className={feld}
                  />
                  <input
                    type="date"
                    defaultValue={u.gueltigBis ?? ""}
                    onBlur={(e) => unterlageSpeichern({ ...u, gueltigBis: e.target.value || null })}
                    aria-label="Gültig bis"
                    title="Gültig bis"
                    className={cn(feld, unterlageVeraltet(u) && "border-[#EFC4C4] bg-[#FBEDED]")}
                  />
                  <button
                    type="button"
                    onClick={() => unterlageEntfernen(u.id)}
                    aria-label="Unterlage entfernen"
                    className="druckbar flex size-9 items-center justify-center justify-self-end rounded-full text-grau hover:text-[#9A2727]"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  unterlageSpeichern({
                    gesellschaftId: g.id,
                    art: "handelsregister",
                    titel: "",
                    dateiName: null,
                    standAm: null,
                    gueltigBis: null,
                  })
                }
                className={knopf}
              >
                <Plus size={12} />
                Unterlage
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Sperrliste({ istGf }: { istGf: boolean }) {
  const { gesellschaften, sperren, sperreSpeichern, sperreEntfernen } = useEinstellungen();
  return (
    <div className="flex flex-col gap-2">
      <div>
        <span className="text-[0.78rem] font-medium text-tinte">Gesperrte Ordner</span>
        <p className="mt-1 max-w-2xl text-[0.7rem] leading-relaxed text-grau">
          „Nie“ zeigt die Plattform in keiner Ordnerauswahl, „nur GF“ nur der Geschäftsführung. Das
          Scan-Profil „Privat“ ist keine Gesellschaft und wird nie gelesen.
          {!istGf && " Ändern darf nur die Geschäftsführung."}
        </p>
      </div>
      {sperren.map((s) => (
        <div
          key={JSON.stringify(s)}
          className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_8rem_auto]"
        >
          <input
            defaultValue={s.ordnerName}
            disabled={!istGf}
            onBlur={(e) =>
              e.target.value.trim() && sperreSpeichern({ ...s, ordnerName: e.target.value.trim() })
            }
            aria-label="Ordnername"
            className={feld}
          />
          <select
            value={s.gesellschaftId ?? ""}
            disabled={!istGf}
            onChange={(e) => sperreSpeichern({ ...s, gesellschaftId: e.target.value || null })}
            aria-label="Gilt für"
            className={feld}
          >
            <option value="">alle Gesellschaften</option>
            {gesellschaften.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <select
            value={s.sperre}
            disabled={!istGf}
            onChange={(e) => sperreSpeichern({ ...s, sperre: e.target.value as "nie" | "nur_gf" })}
            aria-label="Sperre"
            className={feld}
          >
            <option value="nie">nie</option>
            <option value="nur_gf">nur GF</option>
          </select>
          {istGf && (
            <button
              type="button"
              onClick={() => sperreEntfernen(s.id)}
              aria-label={`${s.ordnerName} entsperren`}
              className="druckbar flex size-9 items-center justify-center justify-self-end rounded-full text-grau hover:text-[#9A2727]"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
      {istGf && (
        <button
          type="button"
          onClick={() =>
            sperreSpeichern({ gesellschaftId: null, ordnerName: "Neuer Ordner", sperre: "nie" })
          }
          className={knopf}
        >
          <Plus size={12} />
          Ordner sperren
        </button>
      )}
    </div>
  );
}
