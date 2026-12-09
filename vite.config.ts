// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

/**
 * Statische SPA ohne Server:
 * - Cloudflare Pages: `bun run build:cloudflare` (SPA_BUILD=1, Basis "/") → .output/public
 * - GitHub Pages (bis Cloudflare läuft): `PAGES_BASE=/repo-name/ bun run build`
 * Ohne beides bleibt alles beim Lovable-Standard (Nitro/Cloudflare-Target mit Server).
 */
const pagesBase = process.env.PAGES_BASE;
const spa = pagesBase !== undefined || process.env.SPA_BUILD === "1";

export default defineConfig({
  vite: { base: pagesBase ?? "/" },
  ...(spa
    ? {
        tanstackStart: { spa: { enabled: true } },
        nitro: false,
      }
    : {}),
});
