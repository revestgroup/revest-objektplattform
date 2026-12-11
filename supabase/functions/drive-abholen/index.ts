/**
 * drive-abholen (Auftrag Drive, D2): Für jede aktive Gesellschaft mit Scan-Ordner
 * neue Scans (PDF/JPG/PNG) aus `00 Scan-Eingang/<Ges>` übernehmen:
 *   1. Kopie ins `01 Originalarchiv/<Ges>/JJJJ/MM/` („JJJJ-MM-TT_HH-MM-SS_<Name>“)
 *   2. Dokument-Karte im Posteingang (aufgaben + scan_belege, drive_datei_id)
 *   3. Briefkasten-Eintrag (herkunft drive, Seiten, Volltext)
 * Die Arbeitsdatei bleibt im Scan-Eingang, bis sie per Klick abgelegt wird.
 *
 * Idempotent: bekannt ist, was über die Drive-Datei-ID schon in scan_belege bzw.
 * briefkasten steht; die Archivkopie wird über ihren Namen wiedergefunden.
 * Aufruf durch den Zeitjob (x-zeitjob) oder „Jetzt abholen“ (GF/Backoffice).
 */
import { absenderErkennen } from "../_shared/absender.ts";
import { artErkennen, gelerntGilt } from "../_shared/vorschlag.ts";

/** Kartenart → Spalte aufgaben.art (wie db/aufgabenAbbildung.ts). */
const ART_ZU_DB: Record<string, string> = {
  rechnung: "beleg",
  brief: "brief",
  vertrag: "vertrag",
  behoerde: "behoerde",
  sonstiges: "sonst",
};

const einfach = (t: string) =>
  t
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .trim();
import { archivName, archivPfad, istScanDatei, titelAusName } from "../_shared/drivelogik.ts";
import {
  auflisten,
  dateiMitNamen,
  herunterladen,
  kopieren,
  ordnerSichern,
  type DriveDatei,
} from "../_shared/google.ts";
import { aufruferPruefen, CORS, datenbank, fehlerAntwort, json } from "../_shared/zugang.ts";

interface Gesellschaft {
  id: string;
  name: string;
  posteingang_ordner_id: string;
  archiv_ordner_id: string | null;
}

/** Seiten und Text aus einem PDF — fällt das aus, bleibt beides leer. */
async function pdfLesen(
  bytes: Uint8Array,
): Promise<{ seiten: number | null; text: string | null }> {
  try {
    const { extractText, getDocumentProxy } = await import("npm:unpdf@1");
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    const t = (Array.isArray(text) ? text.join("\n") : text).trim();
    return { seiten: pdf.numPages || null, text: t ? t.slice(0, 200_000) : null };
  } catch {
    return { seiten: null, text: null };
  }
}

async function einenUebernehmen(
  g: Gesellschaft,
  f: DriveDatei,
  kenntBeleg: boolean,
  eigeneNamen: string[],
  rechnungsAbsender: string[],
) {
  const db = datenbank();
  const erstellt = f.createdTime ?? new Date().toISOString();

  // 1. Kopie im Archiv (über den Namen wiederfinden — so legt ein zweiter Lauf nichts doppelt an).
  const [jahr, monat] = archivPfad(erstellt);
  const jahrId = await ordnerSichern(g.archiv_ordner_id!, jahr);
  const monatId = await ordnerSichern(jahrId, monat);
  const name = archivName(erstellt, f.name);
  const archivId = (await dateiMitNamen(monatId, name)) ?? (await kopieren(f.id, monatId, name)).id;

  // Seiten und Volltext (nur PDF, nur bis 25 MB).
  let seiten: number | null = f.mimeType.startsWith("image/") ? 1 : null;
  let volltext: string | null = null;
  if (f.mimeType === "application/pdf" && Number(f.size ?? 0) < 25 * 1024 * 1024) {
    const bytes = new Uint8Array(await (await herunterladen(f.id)).arrayBuffer());
    ({ seiten, text: volltext } = await pdfLesen(bytes));
  }

  // Absender als Vorschlag (dieselbe Regel wie beim Upload): Briefkasten und Kartentitel.
  const absender = volltext ? absenderErkennen(volltext, eigeneNamen) : null;
  // Art: gewichtete Erkennung aus Text und Dateiname; gelernt „Absender → Rechnung“ geht vor.
  const erkannt = artErkennen(volltext ?? "", f.name);
  const gelernt =
    !!absender &&
    gelerntGilt(erkannt) &&
    rechnungsAbsender.some((m) => einfach(absender).includes(einfach(m)));
  const art = gelernt ? "rechnung" : (erkannt ?? "sonstiges");

  // 2. Karte (wie eine Upload-Karte, Quelle Scan).
  let karteId: string;
  if (kenntBeleg) {
    const { data } = await db
      .from("scan_belege")
      .select("aufgabe_id")
      .eq("drive_datei_id", f.id)
      .single();
    karteId = (data as { aufgabe_id: string }).aufgabe_id;
  } else {
    karteId = crypto.randomUUID();
    const jetzt = new Date().toISOString();
    const a = await db.from("aufgaben").insert({
      id: karteId,
      titel: absender ?? titelAusName(f.name),
      art: ART_ZU_DB[art],
      dringlichkeit: "normal",
      erstellt_am: erstellt,
      zustaendig: "backoffice",
      status: "offen",
      quelle_art: "scan",
      quelle_id: `karte:${art}`,
      gesellschaft_id: g.id,
      checkliste: [],
      verlauf: [{ zeitpunkt: jetzt, text: `Aus dem Scan-Eingang übernommen (${g.name})` }],
      kartentyp: "dokument",
    });
    if (a.error) throw new Error(`Karte: ${a.error.message}`);
    const b = await db.from("scan_belege").insert({
      id: `${karteId}-beleg`,
      aufgabe_id: karteId,
      gesellschaft_id: g.id,
      drive_datei_id: f.id,
      datei_name: f.name,
      datei_typ: f.mimeType,
    });
    if (b.error) throw new Error(`Beleg: ${b.error.message}`);
  }

  // 3. Briefkasten — unveränderlich, das Original ist die Archivkopie.
  const e = await db.from("briefkasten").insert({
    eingang_am: erstellt,
    gesellschaft_id: g.id,
    seiten,
    dateiname: f.name,
    dateityp: f.mimeType,
    groesse_kb: Math.max(1, Math.round(Number(f.size ?? 1024) / 1024)),
    speicherpfad: `drive:${archivId}`,
    volltext,
    absender,
    herkunft: "drive",
    drive_datei_id: f.id,
    archiv_datei_id: archivId,
    karte_id: karteId,
    // Dublettenwarnung: gleiche Prüfsumme = gleiches Dokument (die Karte zeigt den Hinweis).
    pruefsumme: f.md5Checksum ?? null,
  });
  // 23505 = schon da (paralleler Lauf) — dann ist nichts zu tun.
  if (e.error && e.error.code !== "23505") throw new Error(`Briefkasten: ${e.error.message}`);
}

async function abholen(ausgeloest: "zeitjob" | "hand") {
  const db = datenbank();

  // Läuft gerade ein anderer Lauf (jünger als 5 Minuten), nicht doppelt arbeiten.
  const { data: laufend } = await db
    .from("drive_laeufe")
    .select("id")
    .is("beendet_am", null)
    .gt("gestartet_am", new Date(Date.now() - 5 * 60_000).toISOString())
    .limit(1);
  if (laufend?.length) return { neu: 0, fehler: [], uebersprungen: true };

  const { data: lauf, error: le } = await db
    .from("drive_laeufe")
    .insert({ ausgeloest })
    .select("id")
    .single();
  if (le) throw new Error(le.message);

  const { data: ges, error: ge } = await db
    .from("gesellschaften")
    .select("id, name, posteingang_ordner_id, archiv_ordner_id")
    .eq("aktiv", true)
    .is("archiviert_am", null)
    .not("posteingang_ordner_id", "is", null);
  // Alle Gesellschaften (auch inaktive) sind Empfänger, nie Absender.
  const { data: alle } = await db.from("gesellschaften").select("name");
  const eigeneNamen = ((alle ?? []) as { name: string }[]).map((x) => x.name);
  const { data: regeln } = await db
    .from("ablage_regeln")
    .select("merkmal")
    .eq("merkmal_art", "rechnung")
    .is("archiviert_am", null);
  const rechnungsAbsender = ((regeln ?? []) as { merkmal: string }[]).map((x) => x.merkmal);
  const details: { gesellschaft: string; neu: number; fehler?: string }[] = [];
  let neu = 0;
  try {
    if (ge) throw new Error(ge.message);
    for (const g of (ges ?? []) as Gesellschaft[]) {
      const d: (typeof details)[number] = { gesellschaft: g.name, neu: 0 };
      details.push(d);
      try {
        if (!g.archiv_ordner_id) throw new Error("Archiv-Ordner nicht verknüpft");
        const dateien = (await auflisten(g.posteingang_ordner_id)).filter((f) =>
          istScanDatei(f.mimeType, f.name),
        );
        if (!dateien.length) continue;
        const ids = dateien.map((f) => f.id);
        const [b, k] = await Promise.all([
          db.from("briefkasten").select("drive_datei_id").in("drive_datei_id", ids),
          db.from("scan_belege").select("drive_datei_id").in("drive_datei_id", ids),
        ]);
        const imBriefkasten = new Set((b.data ?? []).map((z) => z.drive_datei_id as string));
        const alsKarte = new Set((k.data ?? []).map((z) => z.drive_datei_id as string));
        const offen = dateien
          .filter((f) => !imBriefkasten.has(f.id))
          .sort((x, y) => (x.createdTime ?? "").localeCompare(y.createdTime ?? ""));
        for (const f of offen) {
          await einenUebernehmen(g, f, alsKarte.has(f.id), eigeneNamen, rechnungsAbsender);
          d.neu++;
          neu++;
        }
      } catch (e) {
        d.fehler = e instanceof Error ? e.message : String(e);
      }
    }
  } finally {
    const fehler = details.filter((d) => d.fehler).map((d) => `${d.gesellschaft}: ${d.fehler}`);
    await db
      .from("drive_laeufe")
      .update({
        beendet_am: new Date().toISOString(),
        neu,
        fehler: (ge ? ge.message : fehler.join(" · ")) || null,
        details,
      })
      .eq("id", lauf.id);
  }
  return { neu, fehler: details.filter((d) => d.fehler) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const wer = await aufruferPruefen(req, true);
    const ergebnis = await abholen(wer.art === "zeitjob" ? "zeitjob" : "hand");
    return json(ergebnis);
  } catch (e) {
    return fehlerAntwort(e);
  }
});
