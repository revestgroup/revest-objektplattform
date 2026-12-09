-- Testdaten NUR für revest-test (Phase 2, S4a). Alles erfunden — keine echten Namen, Adressen oder Codes.
-- Ausführen:  supabase db query --remote --yes -f supabase/testdaten/revest_test.sql
-- Mehrfach ausführbar (on conflict do nothing). Nie gegen revest-live ausführen.

do $$
begin
  -- Schutz: In einer Datenbank mit vielen Objekten (live) läuft das nicht.
  if (select count(*) from public.objekte where herkunft <> 'test') > 20 then
    raise exception 'Abbruch: Das sieht nicht nach revest-test aus.';
  end if;
end $$;

-- Objekte (Projektliste) ------------------------------------------------------
insert into public.objekte (id, strasse, plz, stadt, stadtteil, bundesland, laenge, breite, objektart, zustand, stufe,
  kuerzel, gesellschaft_id, kaufpreis, wohnflaeche, anzahl_einheiten, baujahr, denkmalschutz, erbbaurecht, paket,
  herkunft, angekauft_am, besitzuebergang_am, notiz)
values
  ('test-obj-1', 'Musterweg 12', '89073', 'Ulm', 'Mitte', 'BW', 9.9916, 48.3984, 'mfh', 'vermietet', 'angekauft',
   'MW12', 'revest_projekt', 1250000, 520, 8, 1962, false, false, false, 'test', '2026-10-01', '2026-11-15',
   'Testobjekt (erfunden)'),
  ('test-obj-2', 'Beispielgasse 3', '89231', 'Neu-Ulm', 'Offenhausen', 'BY', 10.0101, 48.3901, 'etw', 'leerstand', 'angekauft',
   'BG3', 'revest_asset', 189000, 64, 1, 1974, false, false, false, 'test', '2026-09-12', '2026-10-01',
   'Testobjekt (erfunden)'),
  ('test-obj-3', 'Probestraße 7', '89075', 'Ulm', 'Söflingen', 'BW', 9.9632, 48.3961, 'efh', 'sanierungsbedarf', 'besichtigt',
   null, null, 420000, 140, 1, 1958, false, false, false, 'test', null, null,
   'Testobjekt im Ankauf (erfunden)')
on conflict (id) do nothing;

-- Board-Karten (Aufgaben mit Kartenteil) ----------------------------------------
insert into public.aufgaben (id, titel, beschreibung, objekt_id, art, dringlichkeit, zustaendig, status, quelle_art,
  quelle_id, gesellschaft_id, checkliste, verlauf, erstellt_am)
values
  ('test-karte-1', 'Rechnung Malerbetrieb Beispiel – Abschlag 1', null, 'test-obj-1', 'beleg', 'normal', 'backoffice',
   'offen', 'scan', 'karte:rechnung', 'revest_projekt', '[]',
   '[{"zeitpunkt":"2026-12-01T08:10:00Z","text":"Gescannt: 2026-12-01_Malerbetrieb-Beispiel.pdf"}]', '2026-12-01T08:10:00Z'),
  ('test-karte-2', 'Finanzamt – Bescheid (Testdaten)', null, null, 'behoerde', 'normal', 'backoffice',
   'besprechung', 'upload', 'karte:behoerde', 'revest_asset', '[]',
   '[{"zeitpunkt":"2026-12-02T09:00:00Z","text":"Hochgeladen"}]', '2026-12-02T09:00:00Z'),
  ('test-karte-3', 'Versicherung Musterweg – neue Police prüfen', 'Erfundene Testkarte', 'test-obj-1', 'vertrag',
   'normal', 'backoffice', 'in_arbeit', 'hand', 'karte:vertrag', 'revest_projekt',
   '[{"id":"c1","text":"Police lesen","erledigt":true},{"id":"c2","text":"Ablaufdatum notieren","erledigt":false}]',
   '[{"zeitpunkt":"2026-12-03T10:00:00Z","text":"Karte angelegt"}]', '2026-12-03T10:00:00Z'),
  ('test-karte-4', 'Handelsregisterauszug anfordern', null, null, 'sonst', 'normal', 'backoffice',
   'offen', 'hand', 'karte:todo', 'revest_asset', '[]',
   '[{"zeitpunkt":"2026-12-04T11:00:00Z","text":"Karte angelegt"}]', '2026-12-04T11:00:00Z')
on conflict (id) do nothing;

insert into public.scan_belege (id, aufgabe_id, gesellschaft_id, datei_name, datei_typ)
values
  ('test-karte-1-beleg', 'test-karte-1', 'revest_projekt', '2026-12-01_Malerbetrieb-Beispiel.pdf', 'application/pdf'),
  ('test-karte-2-beleg', 'test-karte-2', 'revest_asset', 'Bescheid_Test.pdf', 'application/pdf')
on conflict (id) do nothing;

-- Briefkasten ------------------------------------------------------------------
insert into public.posteingang_mails (id, postfach, absender, absender_email, betreff, text, eingang_am, kategorie,
  objekt_id, aktion, zustaendig, status, quelle, herkunft)
values
  ('test-mail-1', 'info@', 'Hausverwaltung Beispiel', 'hv@example.com', 'Wirtschaftsplan Musterweg 12',
   'Guten Tag, anbei der Wirtschaftsplan (Testdaten).', '2026-12-05T07:30:00Z', 'Hausverwaltung / Mieter',
   'test-obj-1', 'karte', 'backoffice', 'offen', 'hand', 'test'),
  ('test-mail-2', 'info@', 'Stadtwerke Beispiel', 'rechnung@example.com', 'Rechnung Strom Beispielgasse 3',
   'Ihre Rechnung (Testdaten).', '2026-12-05T08:15:00Z', 'Rechnung / Beleg', 'test-obj-2', 'qonto', 'backoffice',
   'offen', 'hand', 'test'),
  ('test-mail-3', 'timo.birk@', 'Notariat Beispiel', 'notar@example.com', 'Terminvorschlag Beurkundung',
   'Wir schlagen folgende Termine vor (Testdaten).', '2026-12-06T09:00:00Z', 'Bank / Behörde / Notar', null,
   'aufgabe', 'gf', 'offen', 'hand', 'test')
on conflict (id) do nothing;

-- Ablage-Regel ----------------------------------------------------------------
insert into public.ablage_regeln (id, gesellschaft_id, merkmal_art, merkmal, ordner_pfad, treffer)
values ('test-regel-1', 'revest_asset', 'absender', 'finanzamt', '04_Behörden', 1)
on conflict (id) do nothing;
