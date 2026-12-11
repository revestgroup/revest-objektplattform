# REVEST Objektplattform

Interne Ankaufs- und Projektverwaltung der Revest Projekt GmbH.

## Stand

Phase 1 ist abgeschlossen: Frontend mit Mock-Daten, alle Daten im Browser (localStorage).
Phase 2, Stufe 1 läuft: Umstellung auf Supabase (Datenbank, Anmeldung, Rechte), siehe
„Datenbank“. Entschieden 08.12.2026: erst S3 + S4 für alle Module fertig, dann alles auf einmal live
(Plan `docs/planung/PLAN_S4_BACKOFFICE.md`, lokal). Module, die noch nicht umgestellt sind, speichern weiter lokal.

## Datenbank (Phase 2, Supabase)

Vorgabe: `docs/planung/PHASE2_STUFE1_SUPABASE.md` (lokal, nicht im Repo). Zwei Projekte in
Frankfurt: **revest-test** (Entwicklung, Vorschau, nur erfundene Daten) und **revest-live**
(echte Daten, erst nach Freigabe). In beiden ist „Automatically expose new tables“ aus und
„Automatic RLS“ an — jede Migration gibt ihre Tabellen selbst frei (`grant … to authenticated`)
und legt eigene RLS-Regeln an; `anon` bekommt keine Rechte auf Firmendaten.

1. Jede Datenbankänderung als Migration unter `supabase/migrations/`, im Plan ausdrücklich
   ausgewiesen („Datenbankänderung: …“).
2. Nie Daten löschen, Tabellen oder Spalten entfernen oder umbenennen ohne ausdrückliche
   Freigabe von Timo.
3. Entwickelt und getestet wird immer gegen **revest-test**. Migrationen auf **revest-live**
   nur nach Timos Freigabe.
4. Keine Schlüssel im Code. Nur `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` (öffentlich,
   durch Rechte geschützt) als Umgebungsvariablen in `.env.local` bzw. später in Cloudflare.
   Der `service_role`-Schlüssel kommt nie ins Frontend, nie ins Repo, nie in den Chat.
5. Jede Tabelle hat Row Level Security aktiv. Keine Tabelle ohne Regeln.
6. Testdaten nur erfunden (keine echten Namen, Adressen, Codes).

Grundgerüst (S1): `supabase/` (Config, `migrations/`), verlinkt nur mit revest-test
(`supabase/.temp` bleibt aus dem Repo). Datenschicht unter `src/lib/db/`: `konfig.ts`
(Schalter `VITE_DATENQUELLE=local|supabase`, Standard `local`; weist geheime Schlüssel ab),
`client.ts` (Client nur bei `supabase`, `verbindungPruefen`), `umwandeln.ts` (camelCase ↔
snake_case, nur oberste Ebene). Komponenten und Speicher rufen nie direkt Supabase auf, sondern
die Datenschicht. Typen nach jeder Migration mit `bun run db:typen` neu erzeugen
(`src/lib/db/datenbank.ts`, nicht von Hand ändern).

Datenmodell (S2): `supabase/migrations/2026111220000{1..9}_*.sql`, auf revest-test eingespielt.
38 Tabellen, private Buckets `persoenlich` (je Nutzer) und `firma` (Zählerfotos, Übergabe-PDFs,
Belege; alle Revest-Nutzer). `gebaeude` ist der dauerhafte Datensatz zum Haus (mehrere Objekte
je Gebäude, WEG-Eigentümer am Gebäude oder Objekt). Stufenwechsel schreibt der Trigger
`objekte_stufenwechsel` selbst nach `stufenverlauf` — die App trägt dort nichts ein.
`herkunft`/`extern_id` (eindeutig je Herkunft) an objekte, kontakte, posteingang_mails,
dokumente für Importe. `geaendert_von` setzt der Trigger. Routine-Haken je Person
(`besitzer_id`), anlegen/ändern nur eigene. Neue Tabellen immer über
`select intern.einrichten('public.<tabelle>', '<regel>')` einrichten — das ergänzt die
Standardspalten (`erstellt_von`, `erstellt_am`, `geaendert_am`, `archiviert_am`), den Trigger,
RLS, `grant select, insert, update` und die Regeln: `firma` (alle Revest-Nutzer), `firma_gf`
(lesen alle, schreiben GF), `nur_gf` (`objekt_geheim`, `mieter_vertraulich`), `besitzer`
(persönliche Tabellen), `eigene` (Regeln selbst schreiben, z. B. `sprintpunkte`). IDs sind
`text` mit Standard `gen_random_uuid()::text`; sprechende IDs nur für importierte Altdaten.
Nie `delete` freigeben — entfernen heißt `archiviert_am` setzen. Prüffunktionen
`intern.ist_revest()`/`intern.ist_gf()` lesen `profile`; Schema `intern` ist nicht über die
Data API erreichbar. Antworten auf `fragen` darf nur die GF (Trigger). Nach jeder Migration
prüfen: `supabase db query --remote --read-only` auf Tabellen ohne RLS/Regeln, `anon`-Rechte
und Lösch-Rechte (alles muss leer sein), dazu `supabase db advisors --remote`.

Vereinfachung V1 (`2026111310001{0..3}_*.sql`, auf revest-test): `gesellschaften` (sprechende IDs,
`firma_gf`), `gesellschaft_unterlagen` (`nur_gf`, Bucket `vertraulich`), `ablage_regeln`, `ordner_sperren`,
`kalkulation_staende` (eingefroren = per Trigger unveränderbar), `kosten_buchungen`, `kosten_regeln`,
`scan_belege` (1:1 zu `aufgaben`). `sprintpunkte`, `fragen`, `backoffice_karten` und
`aufgaben.zeitblock_*` sind entfernt (Freigabe Timo 13.11.2026): Sprint-Punkte, Fragen und
Backoffice-Karten sind Aufgaben (`beginn`/`ende`, `art = frage`, `status`), private Aufgaben sieht nur
der Besitzer. `objekte.gesellschaft` und `einheiten.kaltmiete` sind veraltet, bleiben stehen.

Anmeldung (S3, `20261208100017_anmeldung.sql`): E-Mail-Link (Magic Link) über `src/lib/db/anmeldung.ts`.
Trigger auf `auth.users`: `anmeldung_pruefen` weist alles außer `@revest-projekt.de` ab, `profil_anlegen` legt das
Profil an (GF-Adresse → `gf`, sonst `backoffice`). `auth.tsx` nutzt im Modus `supabase` den Link (`ANMELDEART`),
im Modus `local` weiter die Kennwort-Tür. Backoffice-Nutzer haben im Cockpit keinen Rollenumschalter (`rolleFest`).
In Supabase (Authentication → URL Configuration) müssen Site-URL und Redirect-URLs zur App-Adresse passen.

Umstellung S4a (Modus `supabase`, Migration `20261208100018` Bucket `firma` alle Dateitypen):
- Speicher bleiben React-State; `db/spiegel.ts` (`useSpiegel`) gleicht nach jeder Änderung ab (400 ms gesammelt),
  schreibt nur Geändertes per upsert (Zeilen mit gleichen Feldern zusammen, `nachFeldern`), Entferntes wird
  archiviert. Fehler erscheinen als Meldung (`db/meldungen.ts`, `components/DbMeldung.tsx`), nie still.
- In Supabase: Aufgaben + Board (`db/aufgaben.ts`), Gesellschaften/Unterlagen/Sperren/Ablage-Regeln/Bereiche
  (`db/einstellungen.ts`), Briefkasten = Mails (`db/posteingang.ts`, Ansicht „Briefkasten“ auf `/backoffice`),
  Objekte-Haupttabelle + Dokumente + Verlauf (`db/objekte.ts`), Dateien in Storage (`db/dateien.ts` hinter
  `dateispeicher.ts`: `unterlage:` → `vertraulich`, sonst `firma`). Keine Beispieldaten, kein localStorage dafür.
- Noch lokal bis S4b (`NOCH_LOKAL`): Kontakte-Register und Unterlisten am Objekt (Einheiten, Ummeldungen …),
  Schlüsselbox-Code; Änderungen daran melden sich. Ankauf-Eingang (Mail → Eingang wird Karte), übrige Einstellungen,
  Cockpit-Rest, Vermietung, Kosten, Persönlich folgen in S4b–d.
- Bereiche freigeben: `lib/bereiche.ts` (`IN_SUPABASE` wächst mit S4b–d), Einstellung nur GF (`einstellungen.bereiche`),
  Menü (`useNavigation`), Adressschutz in `Schleuse`, Startseite = erster freier Bereich.
- Testdaten nur revest-test: `supabase/testdaten/revest_test.sql` (erfunden, mehrfach ausführbar).

Nachtrag N1–N4 (`docs/planung/AUFTRAG_NACHTRAG.md`, lokal; Migration `20261208100019_briefkasten.sql`):
- Projekt-Kurzanlage (`components/ProjektKurzanlage.tsx`, `lib/projektKurzanlage.ts`): Kürzel (eindeutig), Adresse,
  Gesellschaft → echtes Objekt auf „Gekauft“. Im Backoffice-Kopf und in „→ Projekt“, also ohne Bereich Projekte erreichbar.
- Briefkasten = Posteingangsbuch, **nur Scans** (`lib/briefkasten.ts`, `briefkastenStore.tsx`, `db/briefkasten.ts`,
  Ansicht `components/BriefkastenAnsicht.tsx`). Tabellen `briefkasten` + `briefkasten_ereignisse` nur Einfügen und
  Lesen; Korrekturen (Eingangsdatum genau einmal, Absender, Gesellschaft) und Verbleib sind Ereignisse. Original unter
  `briefkasten/<id>` im Bucket `firma`, Ersetzen per Regel gesperrt; die Karte ist eine Kopie (`karte_id`).
  Drive (Variante B) dockt über `herkunft = 'drive'` und `drive_datei_id` an. Der frühere Mail-Reiter heißt „Mails“
  (`Mailpostfach` in `CockpitBackoffice.tsx`).
- Karte: „Archivieren“ mit Bestätigung und 10 s Rückgängig statt Löschen. Vorschläge ohne KI aus dem PDF-Text
  (`lib/pdfText.ts` mit pdf.js, Regeln in `lib/kartenVorschlag.ts`): gestrichelt, einzeln oder „Alles übernehmen“.
  Dateiname überall `JJJJ-MM-TT_Kürzel_Dokumentart_Beschreibung` (`dateinameVorschlag` in `lib/scan.ts`).

## Lücken V1–V6 (V7)

- Anleitung je Checklistenpunkt: Texte zentral in `lib/anleitungen.ts` (Unterlagen, Prüfpunkte, Um-/Abmeldungen; Test
  prüft, dass jeder Punkt einen Text hat), „?“ über `useAnleitung` (`components/Anleitung.tsx`), Text über die ganze Zeile.
- Ausgangskriterium je Stufe: `STUFEN[…].ausgang`, steht unter der Stufenleiste und im Tooltip der Segmente.
- Auswertung: oben nur die fünf Zahlen gegen ihr Ziel, alles Weitere (auch der Rest der Seite als `children`) unter
  „Alle Zahlen“ zugeklappt (`Leadauswertung`).
- Ziele an einer Stelle: `revest.ziele.v1` in den Einstellungen. Persönlich rechnet die Geschäftsziele je Quartal
  (`jahresziele` in `lib/cockpit.ts`), abgehakt wird dort nur Privates; `geschaeftQuartale` bleibt gespeichert, wird
  nicht mehr gezeigt.
- „Was fehlt noch“: ein Kopf für alle fünf Listen (`FehltKopf` in `components/WasFehltNoch.tsx`) — Checkliste Ankauf,
  Ummeldungen, Übergabe, Verkaufsunterlagen, Abschluss.

## Vereinfachung V1 (App, Modus local)

- Gesellschaften: `lib/gesellschaften.ts`, gepflegt in den Einstellungen (`revest.gesellschaften.v1`),
  Auswahl immer über `GesellschaftFeld`/`GesellschaftOptionen`; Altwerte über `gesellschaftAusAltwert`.
  Am Objekt steht die ID in `gesellschaft`.
- Aufgaben: Sprint-Punkte (Zeitraum ohne Frist) und Fragen (`art: "frage"`) liegen in
  `revest.aufgaben.v2`; `useAufgaben().aufgaben` ist die Liste ohne beides. Zeitblock heißt jetzt
  `beginn`/`ende` (lokal „JJJJ-MM-TTTHH:MM“). Übernahme aus `revest.cockpit.v1` einmalig
  (`revest.aufgaben.uebernahme.v1`), der alte Schlüssel bleibt. Board-Karten ↔ DB:
  `lib/db/aufgabenAbbildung.ts`, das Board selbst folgt in V6.
- Kontakte: `typ`, Anrede, Titel, Vor-/Nachname, Sie/Du, Einwilligung Mailing; `namenVorschlag`
  teilt nur sicher auf, sonst `namePruefen`; Briefanrede über `briefanrede`.
- Objekt: nächster Schritt mit Datum (`NaechsterSchritt.tsx`, rot ohne/überfällig), No Deal nur mit
  `absagegrundArt` (`AbsageDialog`, auch per Ziehen über `useStufenwechsel`), Verkaufsart, beim Deal
  friert `ankaufsstandEinfrieren` den Stand „Ankauf“ ein. Ist-Kosten: Typen in `lib/kosten.ts`.

## Projektansicht (Vereinfachung V2)

Projekt = gekauftes Objekt, 8 Reiter: Übersicht (mit `AufgabenKarte`) · Drive · Übergabe · Sanierung ·
Zahlen · Verkauf · Abschluss · Mail & Aktivitäten; alte Reiter-Schlüssel leiten über `REITER_UMZUG` um, die
aktuelle Phase (`projektphase` in `lib/projekt.ts`) bekommt einen Punkt. Migration `20261114100014`.
- Übergabe: `components/Uebergabe.tsx` — Eckdaten (Datum/Gesellschaft aus Deal, Verkäufer/Käufer und
  Hausverwaltung als Kontakte), Protokoll, „Was fehlt noch“ (Klick: offen → gemeldet → bestätigt).
  Listen nach Objektart · Richtung · Verkaufsart · WEG in `artenFuer` (`istWeg`, `mitGlobalAbmeldungen`).
  Vorlage Übergabeprotokoll zentral in den Einstellungen (`revest.uebergabevorlage.v1`).
- Käufer ist ein Kontakt mit Rolle `kaeufer` und `einheitId`; `einheitVerkaufen` legt ihn an.
  `einheit.verkaufspreis` = Soll-Abgabepreis, `verkaufspreisIst` = tatsächlicher Preis,
  `verkaufsstatus` = Verkaufsstand (frei · reserviert · beurkundet · übergeben). Ältere Stände stellt
  `verkaufAusAltstand` beim Laden um.
- Zahlen: Rechenkern `lib/zahlen.ts` (Tests mit den Entwurfswerten), Ansicht `components/Zahlen.tsx`.
  Soll aus Stand Ankauf (eingefroren) oder Aktuell (laufende Kalkulation), Ist aus Buchungen
  (`kostenStore.tsx`, `revest.kosten.v1`; von Hand oder Qonto-CSV über `csvLesen`, Dubletten über
  `qontoId`), Position merken über `regelMerken`. Gewerke ohne Buchung nehmen das Ist von Hand aus dem
  Reiter Sanierung. Miete beim Haus = Jahresnettokaltmiete / 12 × geplante Monate. Abschluss misst gegen
  den Stand Ankauf.
- Verkauf: `components/Verkauf.tsx` — Verkaufsart, die eine Einheitenliste (`Einheiten mitVerkauf`),
  Teilung, Verkaufsplanung.

## Ankauf (Vereinfachung V3)

- Checkliste (`components/Pruefung.tsx`): Etikett-Spalte, gleich breite Schalter, Kreis nur Anzeige, Notiz als
  Symbol. Eine passende Datei ist nur ein **Vorschlag** (`vorschlagFuer`), verknüpft wird per Klick oder Ziehen
  (Block „Dateien“ bzw. vom Rechner auf den Punkt). Grundbuch-Datum setzt sich selbst (`grundbuchDatum`).
- Dateiinhalte bis S4 im Browser (IndexedDB, `lib/dateispeicher.ts`, Schlüssel = Dokument-ID bzw.
  `unterlage:<id>`); `dokumenteAnhaengen` nimmt `datei` mit und gibt die IDs zurück.
- Ablageplan bei „Gekauft“: `lib/ablage.ts` (`ABLAGEZIEL` in `pruefung.ts`), Vorschau im Deal-Dialog;
  `dealAbschliessen` sortiert ein und merkt `zielName`. Drive-Umbenennen folgt mit der Anbindung.
- Bankpaket: Inhalt `lib/bankpaket.ts`, Datei (jszip + pdf-lib) `lib/bankpaketDatei.ts`, Dialog
  `components/Bankpaket.tsx`. Firmenunterlagen nur für die GF.
- Archivieren statt Löschen: `components/Archiv.tsx` (Bestätigung, 10 s Rückgängig, Archivliste).
  `useObjekte().objekte` enthält keine archivierten (`archivierte`, `objekt(id)` findet alle). Endgültig löschen
  nur GF im Archiv mit Namenseingabe, **nur lokal** — in Supabase gibt es weiter keine Löschrechte.
- Adresse: `components/AdressFeld.tsx` mit `adressVorschlaege` und `gebaeudeHistorie` (`lib/gebaeude.ts`); hier
  docken später Google Places/Photon an.

## Cockpit und Backoffice (Vereinfachung V6)

- Zeitleiste: Logik `lib/zeitleiste.ts` (Viertelstunden-Raster, Ziehen/Verlängern, Woche/Monat in Tagesschritten mit
  Uhrzeit), Tests. Im Cockpit Stundenleiste oben, KW im Kopf; Blöcke mit Maus ziehen (auch in einen anderen
  Bereich), Klick in eine freie Stelle legt einen Sprint-Block an. Google-Kalender-Rückschreiben folgt mit der Anbindung.
- Ein Eingang: `components/EingangKarte.tsx` (Reiter Angebote · Mails · Gedanken), Logik `lib/eingangEinheit.ts`.
  Je Eintrag zum Objekt · Aufgabe · erledigt, Sonderwege im „…“-Menü. Mail-Übernahme über `useMailUebernehmen`
  aus `CockpitBackoffice.tsx`. „Fragen vom Backoffice“ bleibt eigener Block.
- Backoffice-Board liest/schreibt Aufgaben mit `karte` (`lib/boardAufgaben.ts`, `istKarte`); einmalige Übernahme aus
  `revest.backoffice.v1` (Merker `revest.backoffice.uebernahme.v1`, alter Schlüssel bleibt). Abbildung auf
  `aufgaben` + `scan_belege` über `aufgabeZuZeilen`.
- Scan: Posteingang wählen → Gesellschaft steht fest. Ablage mit Ordnerliste aus `ABLAGE_ORDNER` (bis Drive für alle
  Gesellschaften gleich), Vorauswahl über gelernte Regeln (`revest.ablageregeln.v1`), Dateiname
  `JJJJ-MM-TT_Absender_Stichwort.pdf` (`lib/scan.ts`). Mit Drive kommt der echte Baum live.

## Nachtrag N6–N17 (ohne N14)

Migration `20261209100020_nachtrag_n12_n17.sql` (revest-test): `objekte.wiedervorlage_am`, `objekte.rueckabwicklung`,
`angebotseingang.gebaeude_id/breite/laenge/preis_qm` (berechnet), Status `gesichtet_kein_interesse`.
- Checkliste (N6–N8, N10): mehrere Dateien je Punkt (`Dokument.checklistenpunkt`, `dateienFuer`), Soll-Anzahl
  (`SOLL_ANZAHL`, „2 von 3“ = teilweise), Exposé „entfällt“ bei Direktangebot (`istDirektangebot`), kein Drive-Ordner
  im Ankauf (Hinweis `kuenftigerDriveOrdner`), Farben ruhig: nur „fehlt“ bei Basis rot.
- Ankauf-Objekt (N9–N12): vier Reiter (Übersicht · Checkliste · Kalkulation · Mail & Aktivitäten; alte über
  `ANKAUF_UMZUG`), Zahl am Reiter nur „x offen“. Übersicht: Kontakte als Chips (`Kontaktkacheln chips`),
  `AufgabenKarte`, `ChecklisteKarte` (ein Zähler, rot nur Basis offen ab Angebot), Kurznotiz weiß, „Alle Dateien“
  unter der Checkliste. Stufenleiste nur die sechs aktiven Stufen (Gelbtöne `ERLEDIGT`), Ausgänge als Kontur-Knöpfe.
  Nächster Schritt: `SCHRITT_VORSCHLAEGE` je Stufe, Datumsknöpfe, „Erledigt“ schreibt in den Verlauf; nur roter Punkt.
- No Deal (N12): `AbsageDialog` mit `NODEAL_WAHL` (Pflicht) inkl. Unqualifiziert und Watchlist (`ablegen`,
  Wiedervorlage 1/3/6 Monate über `inMonaten`). Fällige Wiedervorlagen (`wiedervorlagenFaellig`) stehen im Cockpit
  unter „Heute auf dem Tisch“. Ziehen in Watchlist/Unqualifiziert öffnet denselben Dialog.
- Pipeline (N13/N15): keine ‹ ›, Fuß mit nächstem Schritt (Watchlist: Wiedervorlage), „…“-Menü zum Verschieben.
  Gekauft ist Einbahnstraße: Schloss, nicht ziehbar, nur 30 Tage (`inPipeline`), `stufeSetzen` verlässt „angekauft“
  nie. „Kauf rückgängig machen“ nur GF (`profilRolle`) im „…“-Menü (`KaufRueckgaengigDialog`, `kaufRueckgaengig`):
  Name + Grund, zurück auf Ankauf-Stufe oder No Deal, Daten bleiben, `rueckabwicklung` am Objekt. Drive-Suffix
  `_rueckabgewickelt` folgt mit Drive.
- Einzelobjekt (N16): `istEinzelobjekt` (ETW/EFH, kein Paket, ≤ 1 Einheit) — eine Einheit entsteht im Hintergrund
  (`einzelEinheit`, Soll aus `sollWerte`), Verkauf-Reiter zeigt die `Verkaufskarte`, keine Teilung (Ausnahme „…“).
- Angebote (N17, vorbereitet): `keinInteresse`, `preisJeQm`, `preisHistorie`; nie löschen. Karte als
  Marktdatenbank ist ein eigener Auftrag.

## Live Backoffice (Cloudflare Pages, `live/backoffice`)

- Build: `bun run build:cloudflare` → statische SPA (Basis `/`) in **`dist/client`**; `scripts/cloudflare-nachbau.ts`
  kopiert die Hülle nach `index.html` (keine 404.html → Pages liefert jede Adresse als SPA aus) und setzt die Hashes
  der TanStack-Inline-Skripte in die CSP von `public/_headers`. Vorschau wie Pages: `bun run vorschau:cloudflare`
  (Port 5190). Der GitHub-Pages-Weg (`PAGES_BASE`) bleibt, bis Cloudflare läuft. Die Schleuse rendert nur im
  Browser (`ClientOnly`), sonst passt das erste Bild nicht zur Hülle; keine Inline-`<style>` in Komponenten.
- `public/_headers`: X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, CSP. Neue Fremddienste
  (Kacheln, APIs, iframes) dort eintragen, sonst blockt der Browser sie.
- Cache (Fix 09.12.2026, weiße Seite nach Deploy): Nur unter `/assets` liegt eine `404.html` (`public/assets/404.html`),
  damit fehlende Skripte ein echtes 404 bekommen statt der index.html (SPA-Fallback, Status 200). Oben bleibt **keine**
  404.html. „immutable“ setzt `cloudflare-nachbau.ts` je vorhandener Datei (`/assets/<datei>`), nie als `/assets/*` —
  sonst landet auch ein 404 ein Jahr im Cache (Pages: höchstens 100 Regeln; über 90 Dateien entfällt immutable).
  Prüfen: `curl -I https://revest-plattform.pages.dev/assets/gibtesnicht.js` → 404, `…/backoffice` → 200 HTML.
- Umgebungsvariablen in Cloudflare (Werte von revest-live, nie im Repo): `VITE_DATENQUELLE=supabase`,
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (publishable), `BUN_VERSION`. `VITE_ZUGANG_KENNWORT_HASH` nur im Modus local.
- Konten nur per Einladung: In Supabase ist „Allow new users to sign up“ aus, der Link geht mit
  `shouldCreateUser: false`; Timo lädt ein (Authentication → Users → Invite). Die Domain-Sperre bleibt.
- Im Modus supabase zeigen die Einstellungen nur, was in Supabase liegt (`Teil lokal` blendet den Rest aus).
  Routinen und Haken liegen in `routinepunkte`/`routine_haken` (`db/routine.ts`). Das Backoffice hat die Ansicht
  „Mein Tag“ (`BackofficeTag`: Routine, Zeit, Meine Aufgaben, Fragen an Timo).
- Spiegel: nach einem Schreibfehler erneut bei `online` und alle 15 s, Warnung vor dem Schließen, solange etwas offen ist.

## Backoffice-Karte (Auftrag Karte)

Migration `20261210100021_backoffice_karte.sql` (nur revest-test, live nach Freigabe): `aufgaben.kartentyp`
(`dokument`|`aufgabe`, alte Karten nachgetragen), `scan_belege.ziel` ohne Übergabe erlaubt, Ablage-Regel `projekt`.
- Jede Karte ist **Dokument** oder **Aufgabe** (`kartentypVon` in `lib/karte.ts`: fehlt der Typ, gilt Datei und nicht
  `todo` → Dokument). Ziel des Dokuments `rechnung | ablage | projekt` (`DOKUMENTZIELE`, Farben, Knöpfe);
  `zielVon` leitet es aus Übergabe, Art, Objekt ab (dann gestrichelt = Vorschlag). Alte Arten bleiben, das Etikett
  rechnet `etikettVon`.
- Dokument-Ansicht `components/KarteDokument.tsx`: PDF links (`PdfAnsicht`, pdf.js: Zoom, Drehen, Laden, Vollbild),
  rechts „Wohin?“ mit zwei Feldern je Ziel, Herkunft (aus Scan-Ordner / aus PDF / gelernt / nach Art). Zuordnen über
  `useZuordnen`: Rechnung → Qonto-Übergabe, Ablage/Projekt → `ablegen` (Ziel, Ordner, Dateiname, Spalte Erledigt,
  Verbleib im Briefkasten; Drive verschiebt später) und lernt Absender → Ordner (`regelLernen`, `merkmalArt
  absender|projekt`). Danach öffnet die nächste offene Karte (`naechsteOffene`). „+ Aufgabe daraus machen“
  (`aufgabeAusDokument`) kopiert die Datei, beide Karten zeigen aufeinander (`bezug`).
- Aufgaben-Ansicht `components/KarteAufgabe.tsx` (Trello-Prinzip): Haken, Chips, Beschreibung, Checkliste, Dateien,
  rechts Kommentare | Mail. „Erledigt“ mit Datei fragt einmal, wohin sie soll. `@Timo` im Kommentar legt eine Frage an.
- Titel des Dokuments ist der Absender, im Kopf „Scan · <Absender>“; ältere Titel bereinigt `anzeigeTitel` nur in der
  Anzeige (führendes „Sonstiges “, „Rechnung “ … fällt weg), in der Datenbank bleibt der Titel stehen.
- Kommentare und Mails stehen im `verlauf` (jsonb) mit `art: "kommentar" | "mail"` — keine eigene Tabelle.
- Mail to Board: je PDF-Anhang eine Dokument-Karte, ohne PDF eine Aufgabe; Adresse `board@revest-projekt.de`
  (wirkt mit Gmail, `GMAIL_ANGEBUNDEN` in `lib/posteingang.ts`).
- Board: Ziehen aufs Ziel-Feld ist die Abkürzung — steht alles fest (`festeZuordnung`, `fehltFuer`), sofort erledigt,
  sonst öffnet die Karte mit `?ziel=`. Filter „Dokumente · Aufgaben“, Upload-Auswahl „Gesellschaft“ (ohne Auswahl
  „Gesellschaft fehlt“). Ein späterer monday-Import gleicht Projekte über das Kürzel ab (noch nicht gebaut).

## Drive (Auftrag Drive, Variante B ohne n8n)

Migrationen `20261210100022_drive.sql` (`gesellschaften.archiv_ordner_id`, `briefkasten.archiv_datei_id`, Tabelle
`drive_laeufe`, pg_cron-Job `drive-abholen` alle 3 Min. → `intern.drive_zeitjob()`) und `20261211100023_drive_dienstrechte.sql`
(Grants für `service_role`, sonst scheitert jeder Zugriff der Funktionen). Beide nur revest-test, live nach Freigabe.
- Edge Functions `supabase/functions/drive-abholen` (Zeitjob/„Jetzt abholen“) und `drive` (Ordnerbaum, Vorschau,
  Ablegen, Projektordner); gemeinsamer Code in `_shared/` (`drivelogik.ts` rein und mit bun getestet, `google.ts`
  Dienstkonto-JWT + Drive v3, `zugang.ts` Aufrufer-Prüfung). `verify_jwt = false`, die Funktionen prüfen selbst:
  angemeldete Revest-Nutzer (gf/backoffice, aktiv) oder Header `x-zeitjob`.
- Secrets (nur Namen): Funktionen `GOOGLE_SA_KEY`, `DRIVE_ZEITJOB_TOKEN`; Vault `drive_abholen_url`,
  `drive_zeitjob_token`. Fehlt eins im Vault, tut der Zeitjob nichts. Der Schlüssel kommt nie ins Frontend.
- Abholen: je aktiver Gesellschaft mit Scan-Ordner (`posteingang_ordner_id`) und Archiv-Ordner. Kopie nach
  `<Archiv>/JJJJ/MM/JJJJ-MM-TT_HH-MM-SS_<Name>`, Briefkasten (`herkunft = drive`, `speicherpfad = drive:<archivId>`),
  Dokument-Karte. Doppelt verhindert über `drive_datei_id` (eindeutig) und Archivname. Frontend: `db/drive.ts`,
  `components/DriveAbholen.tsx` (lädt neue Karten über `nachladen`/`Spiegel.dazu`), Vorschau über `dateispeicher.ts`.
- Ablegen (`useZuordnen`, nur Karten mit `driveDateiId`): Rechnung → `<Scan-Ordner>/_Qonto`, Ablage → Ordner im echten
  Baum (`DriveOrdnerPicker`, gelernt mit `ordnerId`), Projekt → `<Projektordner>/<Unterordner>`. Drive zuerst; scheitert
  es, Meldung und die Karte bleibt offen. Zwischen zwei geteilten Ablagen darf ein Mitbearbeiter nicht verschieben:
  dann Kopie unter neuem Namen + Arbeitsdatei in den Papierkorb (`ablegenInOrdner`). Das Archiv-Original bleibt immer.
- Projektordner `<Projekte-Ordner>/JJJJ-MM_Ort_Straße Nr` mit Struktur aus `08_Vorlagen/*Projekt*` oder `DOKUMENT_ORDNER`:
  bei „Gekauft“ (`Deal.tsx`) automatisch, sonst im Reiter Drive „Drive-Ordner anlegen“ / „Vorhandenen wählen“.
- Einstellungen → Gesellschaften (GF): Firmen-Ablage, Projekte-Ordner, Scan-Ordner, Archiv-Ordner per Link oder Baum
  (`DriveOrdnerFeld`). Projekte-Ordner (`projekte_ordner_id`, Migration `20261211100024`): Vorschlag = einziger
  Unterordner der Firmen-Ablage mit „Projekte“ im Namen (`projekteOrdnerName`); ohne Wahl sucht die Funktion genauso,
  bei keinem oder mehreren Treffern fragt sie nach. Angelegt wird er nie (in 02 Fix & Flip heißt er „02_Projekte“).
- revest-test ist nur mit der Ablage „99 Test Plattform“ verknüpft (nie mit echten Ordnern), Zeitjob dort aus.

## Vorschläge bei Scans (Regeln, ohne KI)

Gemeinsam für Karte (Browser) und `drive-abholen` in `supabase/functions/_shared/`: `absender.ts` (Fensterzeile über der
Empfängeradresse → Rechtsform-Zeile → Briefkopf mit Absenderwort; eigene Gesellschaften nie) und `vorschlag.ts`
(`rechnungErkennen` gewichtet: Rechnungswort inkl. Kosten-/Gebühren-/Abschlags-/Schlussrechnung, Honorar, Gutschrift,
Mahnung im Dateinamen oder Kopf/Betreff 3, im Text 2, Zahlungshinweise zahlbar/Zahlungsziel/Bitte überweisen/Betrag €/IBAN je 1,
„Bescheid“ im Kopf −2, ab 3 = Rechnung). Ziel: Rechnung → Projekt (Kürzel/Adresse) → Ablage (`zielVon`). Gelernt: „An Qonto“
speichert `ablage_regeln` mit `merkmal_art = 'rechnung'` (Migration `20261211100026`, Leserecht `service_role` in `…27`);
gilt beim nächsten Brief des Absenders, außer das PDF ist eindeutig Vertrag oder Bescheid (`gelerntGilt`). Die Karte zeigt
„Vorschlag aus PDF / gelernt / nach Objekt“ neben „Wohin?“. `drive-abholen` setzt Absender (Briefkasten + Titel) und Art.
- Verbleib synchron: `archivieren`/`zurueckholen` im Backoffice-Speicher ziehen den Briefkasten selbst nach
  (`verbleibArchiviert`, `verbleibZurueckgeholt`; Regeln `verbleibBeimArchivieren`/`…Zurueckholen` in `lib/briefkasten.ts`):
  nur ein offener Eintrag wird „archiviert“, Zurückholen stellt den Verbleib davor her. Kein Weg setzt den Verbleib selbst.
  Archiv-Spalte „Ziel“ über `archivZiel` (Übergabe → gewähltes Ziel → „archiviert“). Nachtrag Altbestand: Migration `…28`.
- Dublettenwarnung (Migration `20261211100029`): `briefkasten.pruefsumme` = MD5 (Drive `md5Checksum` beim Abholen, `lib/md5.ts`
  beim Upload). `dubletteVon` (`lib/briefkasten.ts`): frühester Eintrag gleicher Prüfsumme bis 30 Tage davor; die Karte zeigt
  „Gleiches Dokument schon am … unter … eingegangen“ mit „Ersten Eingang öffnen“ / „Als Dublette archivieren“. Nichts automatisch.
- Gemeinsame Ordner: Zwei Gesellschaften dürfen dieselbe Firmen-Ablage und denselben Projekte-Ordner haben (RP und SAN in
  „02 Fix & Flip“/`02_Projekte`). Projektordner heißen deshalb `JJJJ-MM_Ort_Straße Nr (Kürzel)` (`driveOrdnerName(o, kuerzel)`).

## Qonto Stufe 1 (Auftrag Qonto, Q0/Q1)

- Postfach info@ (Q0, Migration `20261211100030_postfach.sql`): Edge Function `google-oauth` (OAuth-Client „Webanwendung“, Secrets
  `GOOGLE_OAUTH_CLIENT_ID`/`GOOGLE_OAUTH_CLIENT_SECRET`), Scope nur `gmail.send`, nur `info@revest-projekt.de` wird angenommen.
  Refresh-Token nur im Vault (`postfach_refresh_token`), Zugriff über `postfach_token_setzen/lesen/loeschen` (nur service_role).
  Anzeige `postfach_verbindung`, Einstellungen → Allgemein → Postfach (`PostfachVerbinden`, nur GF). Senden: `_shared/gmail.ts`.
- „An Qonto senden“ (Q1): Edge Function `beleg-senden` mailt das PDF von info@ an `gesellschaften.qonto_beleg_email`
  (Betreff `<Kürzel bzw. Gesellschaft> · <Absender> · <Datum>`), danach Drive nach `_Qonto`, Übergabe gleich bestätigt
  (`anQontoGesendet`, Nachweis „Gmail <ID>“), Verbleib „→ Qonto (gesendet TT.MM. HH:MM an …)“. Nur per Klick; Ziehen aufs
  Qonto-Feld öffnet die Karte. Ohne Qonto: `gesellschaften.belegordner_id` (Migration `…31`) → „In Belegordner“, Datei direkt
  dort, `bezahlt` nie anfassen. Weder noch: Hinweis + „Datei laden“. Regel `belegWeg` (Qonto vor Belegordner).
- revest-test: Qonto-Adresse von Revest Projekt = info@ (Testadresse, nie die echte Qonto-Adresse), Belegordner in „99 Test Plattform“.

## Nachtrag N18 und Befunde 09.12.2026

- Kontakte am Objekt nur aus dem Register (N18): `components/KontaktWahl.tsx` — `KontaktSuche` (Register-Suche,
  „Neu anlegen: ‚…‘“, Dublettenhinweis „Meinst du …?“), `KontaktChip` (Klick → Kontaktkarte, Rolle am Chip, × löst nur),
  `KontaktChips` für die Übersicht in Ankauf und Projekt. Auch in Übergabe (Verkäufer/Käufer/Hausverwaltung) und
  Verkaufskarte (Käufer). Speicher: `kontaktAnlegenUndVerknuepfen`, `kontaktRolleSetzen`, `kontaktLoesen`.
  Verkäufer = Rolle `eigentuemer` (Anzeige „Eigentümer / Verkäufer“, `rollenTitel`) — keine eigene Rolle in der DB.
- Cockpit-Eingang: Dublette zu einem Objekt zeigt „bereits als Objekt vorhanden → öffnen“ (`wiedererkennen`), Angebote
  „kein Interesse“ statt „erledigt“.
- Einstellungen in Unterreitern (`?reiter=allgemein|gesellschaften|ankauf|backoffice|darstellung|ziele`, `Teil`).
- „Aufgaben“ statt „To Do's“ überall. Handy-Leiste: Backoffice-Rolle sieht Backoffice statt Miete.
- „Postfächer vorsortiert“ verborgen bis Gmail (`GMAIL_ANGEBUNDEN`). Kartenlegende unten links.

## Design-Regeln

- **Hell und freundlich.** Grund hell, Flächen leicht abgesetzt. Tokens in `src/styles.css`.
- **Alles leicht abgerundet.** Fester Wortschatz, keine Einzelfallentscheidungen:
  - `rounded-full` — Icon-Buttons, Aktionspillen, Plaketten, Filterchips, Balken
  - `rounded-lg` (14 px) — Listenzeilen, Navigationspunkte
  - `rounded-xl` (18 px) — innere Steuerelemente, Dropzones, Kennzahlkacheln
  - `rounded-2xl` (24 px) — Karten, Container, Schubladenkante
  - Eingaben und Buttons holen ihren Radius zentral aus `@layer base` in `styles.css`.
- **Status ist eine Ampel, keine Helligkeit.** Grün angekauft, Gelb in Prüfung, Rot abgesagt.
  Jede Stufe trägt in `STUFEN` (`src/lib/objekte.ts`) ein Tripel `{farbe, weich, tief}`:
  `farbe` für Punkte auf der Karte, `weich` als Fläche, `tief` als Schrift.
- Versal-Labels gesperrt (`tracking-[0.18em] uppercase`), Headlines in Archivo.
- Animationen unter 300 ms, nur `transform` und `opacity`, Staffelung 24–28 ms,
  `.druckbar` drückt beim Klick auf `scale(0.97)`.
- **Alles ist deutsch benannt** — Komponenten, Props, Variablen, Dateien.

## Breite Beträge

Schmale Kacheln bekommen `f.eurKurz` („2,45 Mio €"), nicht `f.eur`. Ausgeschrieben
läuft ein Millionenbetrag auf dem Telefon über den Rand.

## Objektfenster

Ein Objekt öffnet als großes Fenster über der Liste (`Fenster` in `AppLayout.tsx`): 92 % breit,
höchstens 1440 px, am Telefon Vollbild. Esc, X oder Klick daneben schließen; J/K blättern in
derselben Stufe. Das offene Objekt steht in `?objekt=`. Kopf, Stufenleiste und Reiter stehen
fest (sticky), nur der Inhalt scrollt. Die Übersicht steht ab `lg:` in drei Spalten.

## Kalkulation ETW

Vorgabe ist `KALKULATION_ETW.md` (Timos Excel, liegt lokal unter `docs/planung`, nicht im Repo). Der Rechenkern steht in
`src/lib/kalkulationEtw.ts` und rechnet ungerundet; gerundet wird nur in der Anzeige.
`src/lib/kalkulationEtw.test.ts` prüft die Werte aus Abschnitt 3 der Vorgabe. Stellplatz/Garage steht je Szenario, zählt zum Gesamtverkaufspreis (Vermarktung, Gewinn), nicht zum €/m² —
nach jeder Änderung an der Rechnung `bun run test` laufen lassen. Standardwerte und
Katalogpreise liegen in den Einstellungen, Abweichungen je Objekt in `kalkulationEtw`.

## Kalkulation MFH (Vereinfachung V4)

Für MFH und Wohn-/Geschäftshaus (EFH bleibt bei der Verkaufsplanung). Rechenkern `src/lib/kalkulationMfh.ts`
(Tests mit den Werten aus Timos Excel „Grundkalkulation MFH“, Nebenkosten hier einzeln statt pauschal 10 %),
Reiter `components/KalkulationMfh.tsx` (Hausübersicht · Einheiten · Sanierung im Detail). Residual zirkelfrei,
zwei Spalten „Zum Angebot“ / „Max. bei Zielmarge“, Kaufpreis je Haus anteilig nach Erlös, Rendite-Check je Einheit
(Gewerbe mit eigener Zielrendite). Eingaben in `Objekt.kalkulationMfh`, Standardwerte in den Einstellungen
(`revest.kalkulationsvorgaben.mfh.v1`). „Als Einheiten anlegen“ (`alsEinheiten`) ergänzt `Objekt.einheiten`
(mit `haus`), nichts wird gelöscht. Zahlen, Abschluss, Bankpaket und Stand Ankauf nehmen das Soll über `mfhSoll`.

## Checkliste Ankauf

`src/lib/pruefung.ts` (Tests daneben): 24 Unterlagen in drei Gruppen (Basis · Objektart · Intern),
die Liste stellt sich nach Objektart (WEG = ETW, Haus = EFH/MFH/WGH) und Steckbrief (vermietet,
Erbbaurecht) selbst zusammen. Gewarnt wird beim Wechsel ins Angebot/Gekauft nur bei fehlenden
Basis-Unterlagen oder kritischen Prüfpunkten. Frühere IDs (z. B. `aufteilungsplan`) gelten über
`ALTE_IDS` weiter. Wer irgendwo eine Stufe setzt, nimmt `useStufenwechsel()` aus
`components/Pruefung.tsx` statt `stufeSetzen` direkt und rendert dessen `dialog` mit.
„Fehlende Unterlagen anfordern“ öffnet nur einen Gmail-Entwurf (nichts wird gesendet).
Eigentümerliste WEG: `lib/eigentuemerliste.ts`, Übernahme ins Register über `eigentuemerSpeichern`.

## Abwicklung nach Kauf und Verkauf (Ummeldungen)

`src/lib/ummeldungen.ts` (Tests daneben). Die Liste je Richtung stellt sich nach der Objektart
zusammen (`artenFuer`: ETW, Haus = EFH/MFH/WGH, Grundstück; verkaufte Einheit = ETW). Angelegt
bzw. ergänzt wird zentral in `mutieren` (`mitUmmeldungen`), Abmeldungen in `einheitVerkaufen`;
gelöscht wird nichts, `sichtbareUmmeldungen` blendet unberührte, nicht zutreffende Punkte aus.
Kopf „Übergabe“, Zähler, Objektinfos und Vorlage: `components/Abwicklung.tsx`. Der
Schlüsselbox-Code steht nur in `infos.schluesselboxCode` (verdecktes Feld) — nie in Notizen,
Verlauf, Listen oder Beispieldaten; `infosText` lässt ihn weg.
Übergabeprotokoll (Block O): `lib/uebergabe.ts` (Tests daneben), `Objekt.uebergaben` je Richtung
und Einheit; Zähler bleiben in `Objekt.zaehler` (eine Liste für Protokoll und Ab-/Ummeldungen).
`ausAnkaufUebernehmen` übernimmt Zähler/Schlüssel in den Verkauf, nur Stände sind neu.

## Nachberechnung

`src/lib/nachberechnung.ts` (Tests daneben, inkl. Prüfwert 480 €/Jahr, Stichtag 15.08. → 297,21 /
182,79), Reiter `components/Nachberechnung.tsx`. Taggenau, von/bis eingeschlossen, der Stichtag
zählt zur neuen Seite; Revest-Anteil auf Cent gerundet, die Gegenseite ist der Rest. Platzhalter
entstehen in `einheitVerkaufen` (`mitPlatzhaltern`), der Abgleich mit den Abmeldungen läuft in
`mutieren` (`mitAbgleich`). Beträge hier immer mit Cent anzeigen.

## Projektabschluss

`src/lib/projektabschluss.ts` (Tests daneben), Reiter `components/Abschluss.tsx`: Verkaufsunterlagen
für den Datenraum (Vorrang Ordner `05_Verkauf/00_Vertrieb`), Nachkalkulation Soll (ETW-Kalkulation
Mid-Case bzw. Verkaufsplanung) gegen Ist (von Hand, vorbelegt aus Kaufpreis, Gewerken,
Nachberechnung, verkauften Einheiten), Abschluss-Checkliste mit automatisch erkannten Punkten.

## Auswertung

`src/lib/auswertung.ts` (Tests daneben), oberer Teil der Seite in `components/Leadauswertung.tsx`.
Alles aus der Pipeline-Historie: Stufenwechsel tragen seit Block M `stufe` im Verlaufseintrag,
ältere werden aus dem Text gelesen (`ALTE_NAMEN`). Übersprungene Stufen zählen mit. Ziele stehen
in den Einstellungen (`revest.ziele.v1`) und werden auf den gewählten Zeitraum umgerechnet.

## Cockpit

Startseite `/cockpit` (`routes/cockpit.tsx`, `/dashboard` leitet um), Logik `src/lib/cockpit.ts` +
`cockpitStore.tsx` (Tests daneben). Rollen **Geschäftsführung** und **Backoffice** über den Umschalter
„Ich arbeite gerade als …“ (`revest.rolle.v1`), bis Phase 2 ohne echte Rechte. GF sieht die Reiter
Alltag und Persönlich · Visionboard, das Backoffice nur seine Ansicht — `reiterWaehlen` lässt den
persönlichen Reiter für das Backoffice nie zu, auch nicht über `?reiter=`. `zustaendig` an Aufgaben
und Backoffice-Karten ist optional: fehlt es, gilt `zustaendigAufgabe` (GF) bzw. `zustaendigKarte`
(Backoffice). Keine Beispielzahlen aus dem Entwurf — alles aus den vorhandenen Daten zählen.

Reiter Alltag: `components/CockpitAlltag.tsx`. Kennzahlen über `kennzahlen` (dieselben Funktionen
wie die Auswertung). Sprint-Balken kommen aus Terminen (Aufgaben der Art Termin/Besichtigung),
Aufgaben mit `zeitblock` (von–bis am Fälligkeitstag) und eigenen `Sprintpunkt`en; `sprintZeilen`
schneidet aufs Fenster, belegt in Woche/Monat ganze Tage und legt Überschneidungen in Spuren.
Gedanken, Fragen an Timo, Sprint-Punkte, Bereiche und Tisch-Vermerke stehen in `revest.cockpit.v1`.
„Heute auf dem Tisch“: „Backoffice“ setzt `zustaendig` (Aufgabe/Karte) oder legt eine Backoffice-Karte
an, „später“ gilt nur heute (Aufgaben rücken auf morgen). „Frage an Timo“ (`components/FrageAnTimo.tsx`)
hängt am Kartenfenster im Backoffice; „Interessant“ in den Entscheidungen nimmt
`useAngebotUebernehmen` aus `components/Eingang.tsx`. „+ Termin“ legt eine Termin-Aufgabe an, schreibt
in den Objektverlauf und öffnet Google Kalender vorausgefüllt (`googleTerminAdresse`).

Reiter Persönlich · Visionboard: `components/CockpitPersoenlich.tsx`, Logik `lib/persoenlich.ts`,
Speicher `persoenlichStore.tsx` unter eigenem Schlüssel `revest.persoenlich.v1` (getrennt von den
Geschäftsdaten). Keine Beispielinhalte: Das Board startet mit leeren Kacheln je Startkategorie.
Tagesfokus je Datum (`fokusSerie` zählt die Tage in Folge), täglicher Impuls über `impulsFuer` (nur
gefüllte Kacheln, „nächste“ gilt nur am selben Tag). Bilder werden im Browser auf 800 px verkleinert
und als data:-URL gespeichert; ist der Speicher voll, zeigt der Reiter einen Hinweis. Kachel-Sätze
nicht mit `.headline` setzen (Versalien), sondern `font-display`.

Backoffice-Ansicht: `components/CockpitBackoffice.tsx`. Routinen und Zeit in `lib/routine.ts`
(Tests daneben): Tages- und Wochenroutine stehen in `revest.cockpit.v1` und werden in den
Einstellungen gepflegt (`components/RoutinenPflegen.tsx`). Ein Haken (`Routinehaken`) schreibt
Minuten und Kategorie fest und ist zugleich die Zeiterfassung; dazu kommen Schätzwerte je erledigter
Karte (`KARTENMINUTEN`, erledigt = Archiv, Weiterleitung oder Spalte Erledigt) und je übernommener
Mail. Hochrechnung pro Monat = Ø der letzten vier Wochen mit Einträgen × 52/12. Posteingang in
`lib/posteingang.ts`: Mails bis Phase 2 von Hand, Vorschlag von Hand (erster Vorschlag aus dem
Postfach, Objekt über `objektInMail`). „Übernehmen“ führt die Aktion aus (Eingang, Karte → Qonto,
Karte, Aufgabe, Gmail-Antwortentwurf, Ablage) und schreibt bei gewähltem Objekt in dessen Verlauf;
gesendet wird nie etwas. „Frage an Timo“ hängt auch an jeder Mail.

## Kontaktregister

`src/lib/kontakte.ts` (Tests daneben), Seite `routes/kontakte.tsx`. Ein Kontakt ist ein
Datensatz im Register; am Objekt steht eine Verknüpfung (`Kontakt.kontaktId`, Rolle, Notiz)
mit einer Kopie von Name, Telefon, E-Mail. Stammdaten nur über `kontaktSpeichern` ändern —
das zieht alle Kopien nach. Neue Kontakte am Objekt ohne `kontaktId` übernimmt der
Objektspeicher automatisch ins Register (Dubletten über E-Mail, Telefon, Name).

## Backoffice

`src/lib/backoffice.ts` + `backofficeStore.tsx` (Tests daneben), Seite `routes/backoffice.tsx`.
Grundregel: Nichts verschwindet, bis die Übergabe bestätigt ist. Weiterleiten (→ Qonto / Projekt /
Ablage) startet eine Übergabe (wartet → übertragen → bestätigt | fehlgeschlagen); die Karte steht
bis dahin in der Spalte ihres Ziels (`ortVon`). „bestätigt“ braucht einen Link/Nachweis und legt
sie ins Archiv (`archiviertAm`); `haengtFest` (2 Tage) speist die Warnung auf der Startseite. Seitliches Ziehen für breite Boards:
`useSeitlichScroll` in `components/SeitlichScroll.tsx` (auch die Pipeline nutzt ihn).

## Mail to Board

`src/lib/mailToBoard.ts` (Tests daneben) liest eingefügten Mailtext und rohe .eml (MIME,
RFC 2047, quoted-printable/base64, Anhänge) und erkennt das Objekt über Kürzel oder Adresse.
Dialog `components/MailToBoard.tsx`, Karte über `mailAufnehmen` im Backoffice-Speicher.
`BOARD_ADRESSE` (`board@revest-projekt.de`) legt Karten an, sobald Gmail angebunden ist.

## Mail & Aktivitäten

`src/lib/aktivitaeten.ts` (Tests daneben), Oberfläche `components/Aktivitaeten.tsx`. Der Verlauf
ist die Zeitleiste: Einträge vom Typ `mail`, `telefonat`, `termin` tragen ihre Details in eigenen
Feldern, `quelle`/`externeId` sind für Gmail und Kalender in Phase 2 vorbereitet. Neue Einträge
über `aktivitaetEintragen`. Termin und Telefonat mit Wiedervorlage legen zusätzlich eine Aufgabe an.
Seit V5 derselbe Baustein auch am **Kontakt** (`KontaktAktivitaeten`, im Kontaktfenster statt „Notizen“):
Einträge aller Objekte, die die Person betreffen (`eintraegeFuerKontakt`: `kontaktIds`, bei Altbestand E-Mail
bzw. Name), eigene Einträge ohne Objekt (`Kontaktdatensatz.aktivitaeten`, `kontaktAktivitaetEintragen`) und die
Kontakt-Notizen — mit Objekt-Etikett. Die Dialoge nehmen Objekt und/oder Kontakt (`useBezug`), am Kontakt mit
Objekt-Auswahl. Mail-Anrede über `anredeFuerEmpfaenger` (Briefanrede aus dem Register). Kontaktliste mit
Initialen, Hover und Schnellknöpfen (Anrufen · Mail · kopieren).

## Ankauf-Eingang

`src/lib/eingang.ts` + `eingangStore.tsx` (Tests daneben), Ansicht `components/Eingang.tsx`,
im Ankauf als dritte Ansicht „Eingang“ neben Liste und Pipeline. `textAuslesen` füllt nur,
was sicher erkannt wird — lieber leer als falsch. `wiedererkennen` gleicht über die
vereinheitlichte Adresse mit Objekten und früheren Angeboten ab. „Interessant“ legt das Objekt
auf „Neu“ an (Punkt per `geocode`, Treffer außerhalb Ulm/Neu-Ulm zählen nicht) oder hängt bei
bekannten Objekten die Preisnennung an. Das Suchprofil steht in den Einstellungen.

## Anlegemaske

Offen stehen nur Lage, Objekt, Preis und Miete, Bilder, Notiz. Alles weitere liegt in
`Klappbereich`en (`src/components/Felder.tsx`) und ist zugeklappt — die Maske soll beim
Öffnen wie ein kurzes Formular wirken, ohne ein Feld zu verlieren.

## Karte

MapLibre GL JS mit CARTO Positron als Basiskarte (kein API-Key nötig), Esri World Imagery
als zuschaltbares Luftbild darunter. Objekte werden als **eigene GeoJSON-Ebene** darüber
gezeichnet — nicht als OSM-Gebäude markiert.

**Wichtig:** OSM-Gebäude-IDs sind nicht stabil und dürfen nie als Schlüssel dienen.
Jedes Objekt speichert seine eigene Koordinate und seinen eigenen Umriss als Snapshot.

## Später (Phase 2)

- Supabase für Daten + echtes Auth
- Google-Drive-Spiegelung der Dokumentenordner (Struktur steht schon in `DOKUMENT_ORDNER`)
- Übergabe von Einheiten an AUVERO, sobald Status `im_vertrieb`
