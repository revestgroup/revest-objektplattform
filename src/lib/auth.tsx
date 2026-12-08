/**
 * Anmeldung.
 *
 * Modus `local` (Phase 1): ein Zugang mit Kennwort-Tür, Sitzung im
 * localStorage. Modus `supabase` (Phase 2, S3): Anmeldung per E-Mail-Link über
 * die Datenschicht (`db/anmeldung.ts`), Rolle aus `profile`. Die Schnittstelle
 * (`useAuth`) ist in beiden Modi gleich.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { DATENQUELLE } from "./db/client";
import {
  abmeldenBeiSupabase,
  anmeldelinkSenden,
  profilLaden,
  sitzungBeobachten,
  type Profil,
  type Profilrolle,
} from "./db/anmeldung";

export interface Nutzer {
  name: string;
  rolle: string;
  email: string;
  initialen: string;
  /** Rolle aus der Datenbank; im Modus local immer gf. */
  profilRolle: Profilrolle;
  /** Profil-ID (auth.users.id), nur im Modus supabase. */
  id?: string;
}

/** Wie angemeldet wird: Kennwort-Tür (local) oder E-Mail-Link (supabase). */
export const ANMELDEART: "kennwort" | "link" = DATENQUELLE === "supabase" ? "link" : "kennwort";

const ROLLENNAME: Record<Profilrolle, string> = {
  gf: "Geschäftsführung",
  backoffice: "Backoffice",
};

function initialenVon(text: string): string {
  const teile = text.split(/[\s.@_-]+/).filter(Boolean);
  return ((teile[0]?.[0] ?? "") + (teile[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function nutzerAusProfil(p: Profil): Nutzer {
  const name =
    p.name?.trim() ||
    p.email
      .split("@")[0]
      .split(/[._-]+/)
      .filter(Boolean)
      .map((t) => t[0].toUpperCase() + t.slice(1))
      .join(" ");
  return {
    id: p.id,
    name,
    email: p.email,
    rolle: ROLLENNAME[p.rolle],
    profilRolle: p.rolle,
    initialen: initialenVon(name),
  };
}

const TIMO: Nutzer = {
  name: "Timo Birk",
  rolle: "Geschäftsführung",
  email: "timo.birk@revest-projekt.de",
  initialen: "TB",
  profilRolle: "gf",
};

/**
 * Phase 1: ein Zugang. Das Kennwort steht nicht im Code, sondern nur als
 * SHA-256-Hash in `VITE_ZUGANG_KENNWORT_HASH` (siehe `.env.example`).
 * Achtung: Auch der Hash landet im ausgelieferten JavaScript — das ist eine
 * Tür, kein Schloss. Echten Schutz bringt erst Supabase Auth in Phase 2.
 */
const ZUGANG = {
  kennung: "timo.birk@revest-projekt.de",
  kennwortHash: (import.meta.env.VITE_ZUGANG_KENNWORT_HASH ?? "").trim().toLowerCase(),
};

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

const SPEICHER = "revest.sitzung";

interface AuthWert {
  nutzer: Nutzer | null;
  bereit: boolean;
  /** Modus supabase: `kennwort` wird nicht gebraucht, es geht ein Link per Mail raus (`linkGesendet`). */
  anmelden: (
    kennung: string,
    kennwort: string,
  ) => Promise<{ ok: boolean; fehler?: string; linkGesendet?: boolean }>;
  abmelden: () => void;
}

const Kontext = createContext<AuthWert | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [nutzer, setNutzer] = useState<Nutzer | null>(null);
  const [bereit, setBereit] = useState(false);

  // Erst nach dem Mount lesen — auf dem Server gibt es kein localStorage.
  useEffect(() => {
    if (ANMELDEART === "link") {
      let aktiv = true;
      const laden = () =>
        profilLaden()
          .then((p) => aktiv && setNutzer(p ? nutzerAusProfil(p) : null))
          .catch(() => aktiv && setNutzer(null))
          .finally(() => aktiv && setBereit(true));
      laden();
      const aus = sitzungBeobachten(laden);
      return () => {
        aktiv = false;
        aus();
      };
    }
    try {
      if (localStorage.getItem(SPEICHER) === "1") setNutzer(TIMO);
    } catch {
      // Privater Modus ohne Speicherzugriff: dann eben ohne Sitzung.
    }
    setBereit(true);
  }, []);

  const anmelden = useCallback(async (kennung: string, kennwort: string) => {
    if (ANMELDEART === "link") {
      const r = await anmeldelinkSenden(kennung);
      return r.ok ? { ok: true, linkGesendet: true } : r;
    }
    if (!ZUGANG.kennwortHash) {
      return { ok: false, fehler: "Kein Zugang eingerichtet (VITE_ZUGANG_KENNWORT_HASH fehlt)." };
    }
    const passt =
      kennung.trim().toLowerCase() === ZUGANG.kennung &&
      (await sha256(kennwort)) === ZUGANG.kennwortHash;
    if (!passt) return { ok: false, fehler: "E-Mail oder Passwort stimmt nicht." };
    try {
      localStorage.setItem(SPEICHER, "1");
    } catch {
      /* siehe oben */
    }
    setNutzer(TIMO);
    return { ok: true };
  }, []);

  const abmelden = useCallback(() => {
    if (ANMELDEART === "link") {
      void abmeldenBeiSupabase().finally(() => setNutzer(null));
      return;
    }
    try {
      localStorage.removeItem(SPEICHER);
    } catch {
      /* siehe oben */
    }
    setNutzer(null);
  }, []);

  const wert = useMemo(
    () => ({ nutzer, bereit, anmelden, abmelden }),
    [nutzer, bereit, anmelden, abmelden],
  );

  return <Kontext.Provider value={wert}>{children}</Kontext.Provider>;
}

export function useAuth(): AuthWert {
  const wert = useContext(Kontext);
  if (!wert) throw new Error("useAuth braucht einen AuthProvider.");
  return wert;
}
