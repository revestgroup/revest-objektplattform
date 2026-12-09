/**
 * PDF im Browser lesen (pdf.js): Seitenzahl und Text, ohne KI und ohne Server.
 * Gescannte PDFs ohne Textebene liefern keinen Text — dann bleibt `text` null.
 * pdf.js wird erst beim ersten Aufruf geladen.
 */
export interface Pdfinhalt {
  seiten: number | null;
  text: string | null;
}

/** Mehr braucht keine Regel; hält Supabase-Zeilen und Speicher klein. */
const HOECHSTENS_ZEICHEN = 200_000;

export async function pdfLesen(datei: Blob): Promise<Pdfinhalt> {
  if (!/pdf/i.test(datei.type) && !(datei instanceof File && /\.pdf$/i.test(datei.name)))
    return { seiten: datei.type.startsWith("image/") ? 1 : null, text: null };
  try {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const dok = await pdfjs.getDocument({ data: new Uint8Array(await datei.arrayBuffer()) })
      .promise;
    const teile: string[] = [];
    for (let i = 1; i <= dok.numPages; i++) {
      const seite = await dok.getPage(i);
      const inhalt = await seite.getTextContent();
      teile.push(
        inhalt.items
          .map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : " ") : ""))
          .join("")
          .replace(/[ \t]+/g, " "),
      );
      if (teile.join("\n").length > HOECHSTENS_ZEICHEN) break;
    }
    const text = teile.join("\n").trim().slice(0, HOECHSTENS_ZEICHEN);
    const seiten = dok.numPages;
    void dok.cleanup();
    return { seiten, text: text || null };
  } catch {
    // Beschädigt oder verschlüsselt: ohne Text weiter, die Datei bleibt.
    return { seiten: null, text: null };
  }
}
