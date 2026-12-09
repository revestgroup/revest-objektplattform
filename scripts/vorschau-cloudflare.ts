/**
 * Lokale Vorschau von dist/client wie auf Cloudflare Pages: statische Dateien, sonst index.html
 * (SPA), Header aus `_headers` (nur die Regeln `/*` und `/assets/*`). Nur zum Prüfen, nicht für Betrieb.
 * Aufruf: `bun run build:cloudflare && bun run vorschau:cloudflare` → http://localhost:5190
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, normalize } from "node:path";

const ORDNER = "dist/client";
const PORT = Number(process.env.PORT ?? 5190);

function regelnLesen(): { muster: string; kopf: [string, string][] }[] {
  const regeln: { muster: string; kopf: [string, string][] }[] = [];
  for (const zeile of readFileSync(join(ORDNER, "_headers"), "utf8").split("\n")) {
    if (!zeile.trim() || zeile.trim().startsWith("#")) continue;
    if (!/^\s/.test(zeile)) regeln.push({ muster: zeile.trim(), kopf: [] });
    else {
      const i = zeile.indexOf(":");
      regeln.at(-1)?.kopf.push([zeile.slice(0, i).trim(), zeile.slice(i + 1).trim()]);
    }
  }
  return regeln;
}
Bun.serve({
  port: PORT,
  fetch(req) {
    const pfad = decodeURIComponent(new URL(req.url).pathname);
    const datei = normalize(join(ORDNER, pfad));
    const vorhanden =
      datei.startsWith(normalize(ORDNER)) && existsSync(datei) && statSync(datei).isFile();
    const antwort = new Response(Bun.file(vorhanden ? datei : join(ORDNER, "index.html")));
    // Bei jeder Anfrage neu lesen — nach einem neuen Build stimmen sonst die Skript-Hashes nicht.
    for (const r of regelnLesen()) {
      const passt =
        r.muster === "/*" || (r.muster.endsWith("/*") && pfad.startsWith(r.muster.slice(0, -1)));
      if (passt) for (const [k, v] of r.kopf) antwort.headers.set(k, v);
    }
    return antwort;
  },
});
console.log(`Vorschau: http://localhost:${PORT}`);
