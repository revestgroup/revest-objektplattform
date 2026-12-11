/**
 * drive (Auftrag Drive, D1/D3/D4): alles, was das Frontend in Drive braucht —
 * immer über die Edge Function, nie mit dem Schlüssel im Browser.
 *
 *   ablagen      geteilte Ablagen des Dienstkontos (Einstieg im Ordner-Picker)
 *   ordner       Unterordner eines Ordners, ohne gesperrte (ordner_sperren)
 *   ordnerInfo   Link oder ID prüfen → Name und Ablage
 *   datei        Inhalt einer Karte (Arbeitsdatei) bzw. eines Briefkasten-Eintrags (Archivkopie)
 *   ablegen      Arbeitsdatei verschieben + umbenennen: Ablage · Projekt · Qonto (_Qonto)
 *   projektordner  Projektordner im Projekte-Ordner der Gesellschaft anlegen (Vorlage) oder vorhandenen verknüpfen
 *
 * Nur GF und Backoffice. Das Original im Archiv wird nie angefasst.
 */
import {
  ordnerErlaubt,
  ordnerIdAus,
  projekteOrdnerName,
  pfadTeile,
  sichererName,
  type Sperre,
} from "../_shared/drivelogik.ts";
import {
  ablageName,
  ablagenListe,
  auflisten,
  dateiInfo,
  DriveFehler,
  herunterladen,
  ordnerFinden,
  ordnerSichern,
  ablegenInOrdner,
} from "../_shared/google.ts";
import {
  aufruferPruefen,
  CORS,
  datenbank,
  fehlerAntwort,
  json,
  type Aufrufer,
} from "../_shared/zugang.ts";

const ordnerLink = (id: string) => `https://drive.google.com/drive/folders/${id}`;

async function sperrenLaden(): Promise<Sperre[]> {
  const { data } = await datenbank()
    .from("ordner_sperren")
    .select("gesellschaft_id, ordner_name, sperre")
    .is("archiviert_am", null);
  return (data ?? []) as Sperre[];
}

async function gesellschaft(id: string) {
  const { data, error } = await datenbank()
    .from("gesellschaften")
    .select("id, name, drive_ordner_id, posteingang_ordner_id, projekte_ordner_id")
    .eq("id", id)
    .single();
  if (error || !data) throw new DriveFehler("Gesellschaft nicht gefunden.", 404);
  return data as {
    id: string;
    name: string;
    drive_ordner_id: string | null;
    posteingang_ordner_id: string | null;
    projekte_ordner_id: string | null;
  };
}

/** Arbeitsdatei einer Karte. */
async function karteDatei(karteId: string) {
  const { data } = await datenbank()
    .from("scan_belege")
    .select("drive_datei_id, gesellschaft_id")
    .eq("aufgabe_id", karteId)
    .maybeSingle();
  const z = data as { drive_datei_id: string | null; gesellschaft_id: string | null } | null;
  if (!z?.drive_datei_id) throw new DriveFehler("Zu dieser Karte gibt es keine Drive-Datei.", 404);
  return z as { drive_datei_id: string; gesellschaft_id: string | null };
}

/** Pfad im Ordner sichern (fehlende Unterordner werden angelegt), gesperrte nie. */
async function pfadSichern(
  startId: string,
  pfad: string,
  gesellschaftId: string | null,
  wer: Aufrufer,
  anlegen = true,
): Promise<string> {
  const sperren = await sperrenLaden();
  let id = startId;
  for (const teil of pfadTeile(pfad)) {
    if (!ordnerErlaubt(teil, gesellschaftId, sperren, wer.istGf))
      throw new DriveFehler(`Ordner „${teil}“ ist gesperrt.`, 403);
    if (anlegen) id = await ordnerSichern(id, teil);
    else {
      const gefunden = await ordnerFinden(id, teil);
      if (!gefunden)
        throw new DriveFehler(
          `Ordner „${teil}“ gibt es in der Firmen-Ablage nicht — bitte im Baum wählen.`,
          409,
        );
      id = gefunden;
    }
  }
  return id;
}

/** Ordnerbaum der Vorlage (nur Ordner, bis Tiefe 4) als Pfade. */
async function vorlagePfade(wurzelId: string): Promise<string[] | null> {
  const oben = await auflisten(wurzelId, true);
  const vorlagen = oben.find((o) => /^08[_ ]?vorlagen$/i.test(o.name.trim()));
  if (!vorlagen) return null;
  const innen = await auflisten(vorlagen.id, true);
  const muster = innen.find((o) => /projekt/i.test(o.name));
  if (!muster) return null;
  const pfade: string[] = [];
  async function lauf(id: string, vor: string, tiefe: number) {
    if (tiefe > 4) return;
    for (const o of await auflisten(id, true)) {
      const p = vor ? `${vor}/${o.name}` : o.name;
      pfade.push(p);
      await lauf(o.id, p, tiefe + 1);
    }
  }
  await lauf(muster.id, "", 1);
  return pfade.length ? pfade : null;
}

async function aktion(wer: Aufrufer, a: Record<string, unknown>): Promise<Response> {
  const db = datenbank();
  const text = (k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");

  switch (a.aktion) {
    case "ablagen":
      return json({ ablagen: await ablagenListe() });

    case "ordner": {
      const id = text("id");
      if (!id) throw new DriveFehler("Ordner fehlt.", 400);
      const gid = text("gesellschaftId") || null;
      const sperren = await sperrenLaden();
      const [info, kinder] = await Promise.all([dateiInfo(id), auflisten(id, true)]);
      return json({
        ordner: { id: info.id, name: info.name },
        unterordner: kinder
          .filter((o) => ordnerErlaubt(o.name, gid, sperren, wer.istGf))
          .map((o) => ({ id: o.id, name: o.name })),
      });
    }

    case "ordnerInfo": {
      const id = ordnerIdAus(text("link"));
      if (!id) throw new DriveFehler("Kein Drive-Ordner-Link erkannt.", 400);
      const info = await dateiInfo(id);
      if (info.mimeType !== "application/vnd.google-apps.folder")
        throw new DriveFehler("Der Link zeigt auf eine Datei, nicht auf einen Ordner.", 400);
      // Der Stamm einer geteilten Ablage hat als Ordner-Name nur „Drive“ — dann der Ablagename.
      const ablage = info.driveId ? await ablageName(info.driveId) : null;
      return json({ id: info.id, name: info.id === info.driveId ? ablage : info.name, ablage });
    }

    case "datei": {
      const schluessel = text("schluessel");
      let dateiId: string | null = null;
      if (schluessel.startsWith("karte:")) {
        dateiId = (await karteDatei(schluessel.slice(6))).drive_datei_id;
      } else if (schluessel.startsWith("briefkasten:")) {
        const { data } = await db
          .from("briefkasten")
          .select("archiv_datei_id")
          .eq("id", schluessel.slice(12))
          .maybeSingle();
        dateiId = (data as { archiv_datei_id: string | null } | null)?.archiv_datei_id ?? null;
      }
      if (!dateiId) throw new DriveFehler("Datei liegt nicht in Drive.", 404);
      const [info, inhalt] = await Promise.all([dateiInfo(dateiId), herunterladen(dateiId)]);
      return new Response(inhalt.body, {
        headers: {
          ...CORS,
          "Content-Type": info.mimeType || "application/octet-stream",
          "Cache-Control": "private, no-store",
        },
      });
    }

    case "ablegen": {
      const karteId = text("karteId");
      const ziel = text("ziel");
      const beleg = await karteDatei(karteId);
      const info = await dateiInfo(beleg.drive_datei_id);
      const name = sichererName(text("name") || info.name, info.name);
      let zielId: string;
      let pfad: string;
      if (ziel === "qonto") {
        const g = await gesellschaft(text("gesellschaftId") || beleg.gesellschaft_id || "");
        if (!g.posteingang_ordner_id) throw new DriveFehler("Scan-Ordner nicht verknüpft.", 409);
        zielId = await ordnerSichern(g.posteingang_ordner_id, "_Qonto");
        pfad = `00 Scan-Eingang/${g.name}/_Qonto`;
      } else if (ziel === "ablage") {
        const g = await gesellschaft(text("gesellschaftId") || beleg.gesellschaft_id || "");
        // Gewählt im Baum (ID) oder nach Name unter der Firmen-Ablage (z. B. „01_Eingangsrechnungen“).
        zielId = text("ordnerId");
        if (!zielId) {
          if (!g.drive_ordner_id)
            throw new DriveFehler(`Für ${g.name} ist keine Firmen-Ablage verknüpft.`, 409);
          if (!text("pfad")) throw new DriveFehler("Zielordner fehlt.", 400);
          zielId = await pfadSichern(g.drive_ordner_id, text("pfad"), g.id, wer, false);
        }
        const zielInfo = await dateiInfo(zielId);
        const sperren = await sperrenLaden();
        if (!ordnerErlaubt(zielInfo.name, g.id, sperren, wer.istGf))
          throw new DriveFehler(`Ordner „${zielInfo.name}“ ist gesperrt.`, 403);
        pfad = text("pfad") || zielInfo.name;
      } else if (ziel === "projekt") {
        const { data } = await db
          .from("objekte")
          .select("drive_ordner_url, gesellschaft_id, kuerzel")
          .eq("id", text("objektId"))
          .single();
        const o = data as {
          drive_ordner_url: string | null;
          gesellschaft_id: string | null;
          kuerzel: string | null;
        } | null;
        const projektId = ordnerIdAus(o?.drive_ordner_url);
        if (!projektId)
          return json({ fehler: "Projektordner fehlt.", code: "projektordner_fehlt" }, 409);
        zielId = await pfadSichern(projektId, text("pfad"), o?.gesellschaft_id ?? null, wer);
        pfad = `${o?.kuerzel ?? "Projekt"}/${text("pfad")}`;
      } else {
        throw new DriveFehler("Unbekanntes Ziel.", 400);
      }
      const neu = await ablegenInOrdner(beleg.drive_datei_id, zielId, name);
      // Bei Kopie hat die Datei eine neue ID — die Karte zeigt ab jetzt auf sie.
      // (Der Briefkasten behält die ID des Scans, daran hängt das Abholen.)
      await db
        .from("scan_belege")
        .update({ zielordner_id: zielId, drive_datei_id: neu.id })
        .eq("aufgabe_id", karteId);
      return json({
        link: neu.webViewLink ?? `https://drive.google.com/file/d/${neu.id}/view`,
        ordnerLink: ordnerLink(zielId),
        pfad,
        name: neu.name,
      });
    }

    case "projektordner": {
      const objektId = text("objektId");
      const { data } = await db
        .from("objekte")
        .select("id, gesellschaft_id, drive_ordner_url")
        .eq("id", objektId)
        .single();
      const o = data as {
        id: string;
        gesellschaft_id: string | null;
        drive_ordner_url: string | null;
      };
      if (!o) throw new DriveFehler("Objekt nicht gefunden.", 404);

      // Vorhandenen Ordner verknüpfen.
      if (text("link")) {
        const id = ordnerIdAus(text("link"));
        if (!id) throw new DriveFehler("Kein Drive-Ordner-Link erkannt.", 400);
        const info = await dateiInfo(id);
        await db
          .from("objekte")
          .update({ drive_ordner_url: ordnerLink(id) })
          .eq("id", objektId);
        return json({ id, name: info.name, url: ordnerLink(id), neu: false });
      }
      if (ordnerIdAus(o.drive_ordner_url))
        return json({ id: ordnerIdAus(o.drive_ordner_url), url: o.drive_ordner_url, neu: false });

      // Direkt nach „Gekauft“ hat der Spiegel die Gesellschaft evtl. noch nicht geschrieben.
      const gid = o.gesellschaft_id ?? (text("gesellschaftId") || null);
      if (!gid) throw new DriveFehler("Objekt hat keine Gesellschaft.", 409);
      const g = await gesellschaft(gid);
      if (!g.drive_ordner_id)
        throw new DriveFehler(`Für ${g.name} ist keine Firmen-Ablage verknüpft.`, 409);
      const name = text("name");
      if (!name) throw new DriveFehler("Ordnername fehlt.", 400);
      // Projekte-Ordner: gewählt in den Einstellungen, sonst genau ein Unterordner mit „Projekte“
      // im Namen (z. B. „02_Projekte“). Angelegt wird er nie — lieber fragen als raten.
      let projekte = g.projekte_ordner_id;
      if (!projekte) {
        const treffer = (await auflisten(g.drive_ordner_id, true)).filter((f) =>
          projekteOrdnerName(f.name),
        );
        if (treffer.length !== 1)
          throw new DriveFehler(
            `Für ${g.name} ist kein Projekte-Ordner gewählt (Einstellungen → Gesellschaften).`,
            409,
          );
        projekte = treffer[0].id;
      }
      const id = await ordnerSichern(projekte, sichererName(name, ""));
      const struktur =
        (await vorlagePfade(g.drive_ordner_id)) ??
        (Array.isArray(a.struktur)
          ? (a.struktur as unknown[]).filter((x) => typeof x === "string")
          : []);
      for (const p of struktur as string[]) await pfadSichern(id, p, g.id, { ...wer, istGf: true });
      await db
        .from("objekte")
        .update({ drive_ordner_url: ordnerLink(id) })
        .eq("id", objektId);
      return json({ id, name, url: ordnerLink(id), neu: true });
    }

    default:
      throw new DriveFehler("Unbekannte Aktion.", 400);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const wer = await aufruferPruefen(req);
    const eingabe = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return await aktion(wer, eingabe);
  } catch (e) {
    return fehlerAntwort(e);
  }
});
