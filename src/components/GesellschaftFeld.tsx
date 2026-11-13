/**
 * Auswahl der Gesellschaft — eine Stelle für Deal, Objekt und Abwicklung.
 * Die Liste kommt aus den Einstellungen; inaktive erscheinen nur, wenn gewählt.
 */
import { useEinstellungen } from "../lib/einstellungenStore";
import { gesellschaftOptionen } from "../lib/gesellschaften";
import { Auswahlfeld } from "./Felder";

export function GesellschaftFeld({
  id,
  wert,
  setWert,
  label = "Gesellschaft",
  leerText,
  hinweis,
}: {
  id: string;
  wert: string;
  setWert: (v: string) => void;
  label?: string;
  leerText?: string;
  hinweis?: string;
}) {
  const { gesellschaften } = useEinstellungen();
  return (
    <Auswahlfeld
      id={id}
      label={label}
      wert={wert}
      setWert={setWert}
      leerText={leerText}
      hinweis={hinweis}
      optionen={gesellschaftOptionen(gesellschaften, wert)}
    />
  );
}

/** Nur die Optionen, für eigene <select>-Felder. */
export function useGesellschaftOptionen(gewaehlt?: string | null) {
  const { gesellschaften } = useEinstellungen();
  return gesellschaftOptionen(gesellschaften, gewaehlt);
}

/** Die <option>-Liste für ein eigenes <select>. */
export function GesellschaftOptionen({ gewaehlt }: { gewaehlt?: string | null }) {
  const optionen = useGesellschaftOptionen(gewaehlt);
  return (
    <>
      {optionen.map((o) => (
        <option key={o.wert} value={o.wert}>
          {o.titel}
        </option>
      ))}
    </>
  );
}

/** Name zur ID — Altwerte (Freitext) erscheinen, wie sie sind. */
export function GesellschaftName({ id }: { id: string | null | undefined }) {
  const { gesellschaftName } = useEinstellungen();
  return <>{gesellschaftName(id)}</>;
}
