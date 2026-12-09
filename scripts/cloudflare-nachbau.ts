/**
 * Nach `vite build` (SPA_BUILD=1) für Cloudflare Pages:
 * 1. `_shell.html` → `index.html`. Ohne eigene 404.html behandelt Pages die Seite als SPA und liefert
 *    für jede unbekannte Adresse (/backoffice, /einstellungen …) die index.html aus. Nur unter /assets
 *    liegt eine 404.html (aus public/assets): fehlende Skripte bekommen ein echtes 404 statt der
 *    index.html, die der Browser sonst mit „immutable“ ein Jahr lang als JS/CSS speichern würde.
 * 2. In `_headers` die Hashes der Inline-Skripte einsetzen (CSP ohne 'unsafe-inline') und
 *    „immutable“ je vorhandener Asset-Datei (nie als /assets/*, das träfe auch 404s).
 * 3. Den Server-Teil (dist/server) braucht Pages nicht — Ausgabeordner ist dist/client.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const ORDNER = "dist/client";
const shell = readFileSync(`${ORDNER}/_shell.html`, "utf8");
writeFileSync(`${ORDNER}/index.html`, shell);

const hashes = new Set<string>();
for (const m of shell.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
  if (!m[1]) continue;
  hashes.add(`'sha256-${createHash("sha256").update(m[1], "utf8").digest("base64")}'`);
}

const pfad = `${ORDNER}/_headers`;
if (!existsSync(pfad)) throw new Error("_headers fehlt im Build (public/_headers).");
const kopf = readFileSync(pfad, "utf8");
if (!kopf.includes("__SKRIPT_HASHES__")) throw new Error("Platzhalter __SKRIPT_HASHES__ fehlt.");
if (!kopf.includes("# __ASSET_REGELN__")) throw new Error("Platzhalter __ASSET_REGELN__ fehlt.");

// Pages erlaubt höchstens 100 Regeln in _headers. Werden es zu viele Dateien, lieber ohne
// „immutable“ (Pages prüft dann per ETag) als mit einer Platzhalter-Regel, die auch 404s trifft.
const dateien = readdirSync(`${ORDNER}/assets`).filter((d) => d !== "404.html");
const regeln =
  dateien.length <= 90
    ? dateien
        .map((d) => `/assets/${d}\n  Cache-Control: public, max-age=31536000, immutable`)
        .join("\n\n")
    : (console.warn(`${dateien.length} Assets — zu viele Regeln, ohne immutable.`), "");
writeFileSync(
  pfad,
  kopf.replaceAll("__SKRIPT_HASHES__", [...hashes].join(" ")).replace("# __ASSET_REGELN__", regeln),
);

if (existsSync(`${ORDNER}/404.html`))
  throw new Error("404.html im Build — Pages würde nicht als SPA ausliefern.");
if (!existsSync(`${ORDNER}/assets/404.html`))
  throw new Error("assets/404.html fehlt — fehlende Assets bekämen sonst die index.html.");
console.log(
  `Cloudflare-Build fertig: ${ORDNER} (index.html, ${hashes.size} Skript-Hashes in _headers)`,
);
