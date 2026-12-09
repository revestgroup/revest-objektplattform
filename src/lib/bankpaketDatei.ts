/**
 * Bankpaket als Datei: ZIP (jszip) mit Deckblatt-PDF (pdf-lib). Läuft im
 * Browser; Inhalte kommen aus dem Dateispeicher (IndexedDB, bis S4).
 */
import { deckblattZeile, type Bankpaket } from "./bankpaket";
import { dateiLesen, unterlagenSchluessel } from "./dateispeicher";
import { UNTERLAGENARTEN } from "./gesellschaften";
import { f } from "./objekte";

export async function zipBauen(p: Bankpaket, imBrowser: Set<string>): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("00_Deckblatt.pdf", await deckblattPdf(p, imBrowser));
  for (const e of p.eintraege) {
    for (const x of e.dateien) {
      if (!imBrowser.has(x.datei.id)) continue;
      const b = await dateiLesen(x.datei.id);
      if (b) zip.file(x.zipName, b);
    }
  }
  for (const x of p.firmen) {
    const b = await dateiLesen(unterlagenSchluessel(x.unterlage.id));
    if (b) zip.file(x.zipName, b);
  }
  return zip.generateAsync({ type: "blob" });
}

/** Nur Zeichen, die die Standardschrift (WinAnsi) kennt — sonst bricht pdf-lib ab. */
export function sicher(t: string): string {
  return t.replace(/[^\x20-\x7E\xA0-\xFF€„“”‚‘’–—…•]/g, "?");
}

export async function deckblattPdf(p: Bankpaket, imBrowser: Set<string>): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const seite = doc.addPage([595.28, 841.89]); // A4
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const fett = await doc.embedFont(StandardFonts.HelveticaBold);
  const tinte = rgb(0.06, 0.07, 0.1);
  const grau = rgb(0.42, 0.45, 0.5);
  const rot = rgb(0.6, 0.15, 0.15);
  let y = 790;
  const zeile = (
    text: string,
    o: { groesse?: number; schrift?: typeof normal; farbe?: typeof tinte; x?: number } = {},
  ) => {
    seite.drawText(sicher(text), {
      x: o.x ?? 56,
      y,
      size: o.groesse ?? 10,
      font: o.schrift ?? normal,
      color: o.farbe ?? tinte,
    });
  };

  zeile("REVEST", { groesse: 9, schrift: fett, farbe: grau });
  y -= 26;
  zeile(p.deckblatt.titel, { groesse: 18, schrift: fett });
  y -= 30;

  const block = (titel: string, paare: [string, string][]) => {
    zeile(titel.toUpperCase(), { groesse: 8, schrift: fett, farbe: grau });
    y -= 16;
    for (const [k, v] of paare) {
      zeile(k, { farbe: grau });
      zeile(v, { x: 220 });
      y -= 15;
    }
    y -= 12;
  };
  block("Objekt", p.deckblatt.objekt);
  if (p.deckblatt.beschreibung) {
    // Kein Exposé dabei: die Beschreibung aus dem Steckbrief, umbrochen, höchstens 12 Zeilen.
    zeile("OBJEKTBESCHREIBUNG", { groesse: 8, schrift: fett, farbe: grau });
    y -= 16;
    const zeilen: string[] = [];
    for (const absatz of p.deckblatt.beschreibung.split(/\n+/)) {
      let akt = "";
      for (const wort of absatz.split(/\s+/)) {
        if ((akt + " " + wort).trim().length > 95) {
          zeilen.push(akt);
          akt = wort;
        } else akt = (akt + " " + wort).trim();
      }
      if (akt) zeilen.push(akt);
    }
    for (const z of zeilen.slice(0, 12)) {
      zeile(z);
      y -= 14;
    }
    y -= 12;
  }
  block("Kalkulation (Kurzform)", p.deckblatt.kalkulation);

  zeile("ENTHALTENE UNTERLAGEN", { groesse: 8, schrift: fett, farbe: grau });
  y -= 16;
  for (const e of p.eintraege) {
    const z = deckblattZeile(e, !!e.datei && imBrowser.has(e.datei.id));
    zeile(z.text, { farbe: z.rot ? rot : tinte });
    y -= 15;
  }
  if (p.firmen.length > 0) {
    y -= 12;
    zeile("FIRMENUNTERLAGEN", { groesse: 8, schrift: fett, farbe: grau });
    y -= 16;
    for (const x of p.firmen) {
      zeile(
        `${UNTERLAGENARTEN[x.unterlage.art]}${x.unterlage.standAm ? ` · Stand ${f.datum(x.unterlage.standAm)}` : ""}${x.veraltet ? " — veraltet" : ""}`,
        {
          farbe: x.veraltet ? rot : tinte,
        },
      );
      y -= 15;
    }
  }
  y = 48;
  zeile(`Erstellt am ${new Date().toLocaleDateString("de-DE")} mit der REVEST Objektplattform`, {
    groesse: 8,
    farbe: grau,
  });
  return doc.save();
}
