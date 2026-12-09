/**
 * Dokument groß ansehen (Karte K2): PDF über pdf.js als Bild je Seite, Bilder
 * direkt. Zoom, Drehen, Laden, Vollbild. Kein Browser-PDF-Rahmen — so sieht
 * es überall gleich aus und die Knöpfe sind unsere.
 */
import { Download, Maximize2, Minus, Plus, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "../lib/utils";

const STUFEN = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export function PdfAnsicht({
  url,
  name,
  typ,
  className,
}: {
  /** blob:-Adresse der Datei; null = (noch) nicht da. */
  url: string | null;
  name: string;
  typ: string;
  className?: string;
}) {
  const [stufe, setStufe] = useState(2);
  const [drehung, setDrehung] = useState(0);
  const [seiten, setSeiten] = useState<number | null>(null);
  const [fehler, setFehler] = useState(false);
  const rahmen = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLDivElement>(null);
  const istPdf = /pdf/i.test(typ) || /\.pdf$/i.test(name);
  const istBild = typ.startsWith("image/");
  const zoom = STUFEN[stufe];

  useEffect(() => {
    if (!url || !istPdf || !flaeche.current) return;
    let lebt = true;
    const ziel = flaeche.current;
    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const daten = new Uint8Array(await (await fetch(url)).arrayBuffer());
        const dok = await pdfjs.getDocument({ data: daten }).promise;
        if (!lebt) return;
        setSeiten(dok.numPages);
        const breite = (ziel.parentElement?.clientWidth ?? 700) - 48;
        const leinwaende: HTMLCanvasElement[] = [];
        for (let i = 1; i <= dok.numPages; i++) {
          const seite = await dok.getPage(i);
          const roh = seite.getViewport({ scale: 1, rotation: drehung });
          // 100 % = Seitenbreite passt in die Fläche (höchstens 820 px).
          const passend = Math.min(breite, 820) / roh.width;
          const vp = seite.getViewport({ scale: passend * zoom, rotation: drehung });
          const dichte = window.devicePixelRatio || 1;
          const c = document.createElement("canvas");
          c.width = Math.floor(vp.width * dichte);
          c.height = Math.floor(vp.height * dichte);
          c.style.width = `${Math.floor(vp.width)}px`;
          c.style.height = `${Math.floor(vp.height)}px`;
          c.className = "mx-auto block rounded-md bg-white shadow-karte";
          const ctx = c.getContext("2d")!;
          ctx.scale(dichte, dichte);
          await seite.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
          if (!lebt) return;
          leinwaende.push(c);
        }
        ziel.replaceChildren(...leinwaende);
        setFehler(false);
        void dok.cleanup();
      } catch {
        if (lebt) setFehler(true);
      }
    })();
    return () => {
      lebt = false;
    };
  }, [url, istPdf, zoom, drehung]);

  function laden() {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
  }

  const knopf =
    "druckbar flex h-8 items-center gap-1 rounded-full px-2.5 text-[0.7rem] font-medium text-grau-stark hover:bg-flaeche hover:text-tinte disabled:opacity-30";

  return (
    <div
      ref={rahmen}
      className={cn(
        "flex min-h-0 flex-col gap-2 bg-flaeche-hoch px-4 pt-3 pb-4 md:px-6",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="zahl min-w-0 truncate text-[0.7rem] text-grau-stark">
          {name}
          {seiten ? ` · ${seiten} ${seiten === 1 ? "Seite" : "Seiten"}` : ""}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className={knopf}
            onClick={() => setStufe((x) => Math.max(0, x - 1))}
            disabled={stufe === 0}
            aria-label="Verkleinern"
          >
            <Minus size={13} />
          </button>
          <span className="zahl w-11 text-center text-[0.7rem] text-grau-stark">
            {Math.round(zoom * 100)} %
          </span>
          <button
            type="button"
            className={knopf}
            onClick={() => setStufe((x) => Math.min(STUFEN.length - 1, x + 1))}
            disabled={stufe === STUFEN.length - 1}
            aria-label="Vergrößern"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            className={knopf}
            onClick={() => setDrehung((d) => (d + 90) % 360)}
            aria-label="Drehen"
          >
            <RotateCw size={13} />
          </button>
          <button
            type="button"
            className={knopf}
            onClick={laden}
            disabled={!url}
            aria-label="Laden"
          >
            <Download size={13} />
          </button>
          <button
            type="button"
            className={knopf}
            onClick={() => void rahmen.current?.requestFullscreen?.()}
            aria-label="Vollbild"
          >
            <Maximize2 size={13} />
            Vollbild
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-xl">
        {url === "" ? (
          <p className="py-16 text-center text-[0.74rem] text-grau">
            Zu dieser Karte ist keine Datei gespeichert.
          </p>
        ) : !url ? (
          <p className="py-16 text-center text-[0.74rem] text-grau">Datei wird geladen …</p>
        ) : istBild ? (
          <img
            src={url}
            alt={name}
            className="mx-auto block rounded-md bg-white shadow-karte transition-transform duration-200"
            style={{
              width: `${Math.round(zoom * 100)}%`,
              maxWidth: "none",
              transform: `rotate(${drehung}deg)`,
            }}
          />
        ) : istPdf ? (
          <>
            <div ref={flaeche} className="flex flex-col gap-4 py-1" />
            {fehler && (
              <p className="py-10 text-center text-[0.74rem] text-grau">
                Vorschau nicht möglich — „Laden“ öffnet die Datei.
              </p>
            )}
          </>
        ) : (
          <p className="py-16 text-center text-[0.74rem] text-grau">
            Keine Vorschau für diesen Dateityp — „Laden“ öffnet die Datei.
          </p>
        )}
      </div>
    </div>
  );
}
