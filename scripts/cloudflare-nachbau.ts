/**
 * Nach `vite build` (SPA_BUILD=1) für Cloudflare Pages:
 * 1. `_shell.html` → `index.html`. Ohne eigene 404.html behandelt Pages die Seite als SPA und liefert
 *    für jede unbekannte Adresse (/backoffice, /einstellungen …) die index.html aus.
 * 2. In `_headers` die Hashes der Inline-Skripte einsetzen (CSP ohne 'unsafe-inline').
 * 3. Den Server-Teil (dist/server) braucht Pages nicht — Ausgabeordner ist dist/client.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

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
writeFileSync(pfad, kopf.replaceAll("__SKRIPT_HASHES__", [...hashes].join(" ")));

if (existsSync(`${ORDNER}/404.html`))
  throw new Error("404.html im Build — Pages würde nicht als SPA ausliefern.");
console.log(
  `Cloudflare-Build fertig: ${ORDNER} (index.html, ${hashes.size} Skript-Hashes in _headers)`,
);
