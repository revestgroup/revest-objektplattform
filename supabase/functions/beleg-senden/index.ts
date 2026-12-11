/**
 * Q1 · „An Qonto“: Beleg einer Rechnungs-Karte per Mail von info@ an die
 * Qonto-Belegadresse der Gesellschaft senden. Nur auf Klick, eine Karte je Aufruf.
 *
 * POST { karteId, gesellschaftId, objektKuerzel?, absender?, dateiname? }
 *   → { gesendetAm, an, nachricht }
 *
 * Datei: Drive-Scan über das Dienstkonto, sonst die hochgeladene Datei aus dem
 * Bucket `firma` (`karte/<id>`). Fehler → klare Meldung, an der Karte ändert sich nichts.
 */
import { herunterladen } from "../_shared/google.ts";
import { Postfachfehler, senden } from "../_shared/gmail.ts";
import { CORS, aufruferPruefen, datenbank, fehlerAntwort, json } from "../_shared/zugang.ts";

const MAX_BYTES = 20 * 1024 * 1024; // Gmail: 25 MB inkl. Base64-Aufschlag

function tag(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    await aufruferPruefen(req);
    const e = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const text = (k: string) => (typeof e[k] === "string" ? (e[k] as string).trim() : "");
    const karteId = text("karteId");
    if (!karteId) throw new Postfachfehler("Karte fehlt.", 400);
    const db = datenbank();

    const { data: karte } = await db
      .from("aufgaben")
      .select("id, titel, erstellt_am, archiviert_am")
      .eq("id", karteId)
      .maybeSingle();
    const k = karte as { titel: string; erstellt_am: string; archiviert_am: string | null } | null;
    if (!k) throw new Postfachfehler("Karte nicht gefunden.", 404);
    if (k.archiviert_am) throw new Postfachfehler("Karte ist archiviert.", 409);

    const { data: belegZeile } = await db
      .from("scan_belege")
      .select("drive_datei_id, datei_name, datei_typ, gesellschaft_id")
      .eq("aufgabe_id", karteId)
      .maybeSingle();
    const b = belegZeile as {
      drive_datei_id: string | null;
      datei_name: string | null;
      datei_typ: string | null;
      gesellschaft_id: string | null;
    } | null;

    const gid = text("gesellschaftId") || b?.gesellschaft_id || "";
    const { data: gz } = await db
      .from("gesellschaften")
      .select("id, name, qonto_beleg_email")
      .eq("id", gid)
      .maybeSingle();
    const g = gz as { name: string; qonto_beleg_email: string | null } | null;
    if (!g) throw new Postfachfehler("Gesellschaft fehlt.", 400);
    const an = g.qonto_beleg_email?.trim();
    if (!an || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(an))
      throw new Postfachfehler(`Für ${g.name} ist keine Qonto-Belegadresse hinterlegt.`, 409);

    // Datei holen.
    let inhalt: Uint8Array;
    if (b?.drive_datei_id) {
      inhalt = new Uint8Array(await (await herunterladen(b.drive_datei_id)).arrayBuffer());
    } else {
      const { data, error } = await db.storage.from("firma").download(`karte/${karteId}`);
      if (error || !data)
        throw new Postfachfehler("Die Datei der Karte ist nicht auffindbar.", 404);
      inhalt = new Uint8Array(await data.arrayBuffer());
    }
    if (inhalt.length > MAX_BYTES)
      throw new Postfachfehler("Datei ist zu groß für eine Mail (über 20 MB).", 413);

    const kuerzel = text("objektKuerzel");
    const absender = text("absender") || k.titel;
    const datum = tag(k.erstellt_am);
    const name = text("dateiname") || b?.datei_name || "Beleg.pdf";
    const betreff = [kuerzel || g.name, absender, datum].filter(Boolean).join(" · ");
    const zeilen = [
      `Beleg: ${absender}, Eingang ${datum}.`,
      kuerzel ? `Kostenstelle / Objekt: ${kuerzel}` : `Gesellschaft: ${g.name}`,
      "",
      "Gesendet aus der REVEST Plattform.",
    ];
    const nachricht = await senden({
      an,
      betreff,
      text: zeilen.join("\n"),
      anhang: { name, typ: b?.datei_typ || "application/pdf", inhalt },
    });
    return json({ gesendetAm: new Date().toISOString(), an, nachricht });
  } catch (e) {
    return fehlerAntwort(e);
  }
});
