-- Datenbankänderung: Eine Aufgabenliste (Vereinfachung V1, Abschnitte 1, 5, 13).
-- Sprint-Punkte, Fragen an Timo und Backoffice-Karten werden Aufgaben.
--  - aufgaben ergänzt: status, beginn/ende (ersetzt Zeitblock und Sprint-Punkte, auch mehrtägig),
--    privat + besitzer_id, quelle_art/quelle_id, minuten, gesellschaft_id, zugewiesen_an,
--    checkliste, verlauf; art erweitert (beleg, brief, vertrag, behoerde, frage);
--    Fragen: antworten, antwort, beantwortet_am/von, gestellt_von, bezug_aufgabe_id,
--    bezug_mail_id, bezug_titel. Antworten nur GF (Trigger wandert von fragen nach aufgaben).
--  - Neue Tabelle scan_belege (1:1 zu aufgaben): Datei, Ziel, Zielordner, Übergabe-Status.
--  - Regeln aufgaben neu: private Einträge sieht und ändert nur der Besitzer.
--  - Eingang: gedanken, posteingang_mails, angebotseingang bekommen eingang_status,
--    aufgabe_id, eingang_erledigt_am.
--  - ENTFERNT (Freigabe Timo 13.11.2026, nur revest-test, dort leer): Tabellen sprintpunkte,
--    fragen, backoffice_karten; Spalten aufgaben.zeitblock_von/_bis. Die Migration bricht ab,
--    falls eine davon doch Daten enthält.

-- ---------------------------------------------------------------------------
-- Sicherung: nur entfernen, was leer ist
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.sprintpunkte)
     or exists (select 1 from public.fragen)
     or exists (select 1 from public.backoffice_karten)
     or exists (select 1 from public.aufgaben where zeitblock_von is not null or zeitblock_bis is not null) then
    raise exception 'Abbruch: sprintpunkte, fragen, backoffice_karten oder aufgaben.zeitblock_* enthalten Daten.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- aufgaben ergänzen
-- ---------------------------------------------------------------------------
alter table public.aufgaben drop constraint aufgaben_art_check;
alter table public.aufgaben add constraint aufgaben_art_check
  check (art in ('anruf', 'unterlagen', 'besichtigung', 'rechnen', 'termin', 'sonst',
                 'beleg', 'brief', 'vertrag', 'behoerde', 'frage'));

alter table public.aufgaben
  add column status text not null default 'offen'
    check (status in ('offen', 'in_arbeit', 'besprechung', 'erledigt')),
  add column beginn timestamptz,
  add column ende timestamptz,
  add column privat boolean not null default false,
  add column besitzer_id uuid default auth.uid() references public.profile (id) on delete restrict,
  add column quelle_art text not null default 'hand'
    check (quelle_art in ('hand', 'upload', 'gedanke', 'mail', 'angebot', 'scan', 'routine', 'frage')),
  add column quelle_id text,
  add column minuten integer check (minuten >= 0),
  add column gesellschaft_id text references public.gesellschaften (id) on delete restrict,
  add column zugewiesen_an uuid references public.profile (id) on delete restrict,
  add column checkliste jsonb not null default '[]',
  add column verlauf jsonb not null default '[]',
  -- Fragen an Timo (art = frage)
  add column antworten text[] check (antworten is null or cardinality(antworten) = 2),
  add column antwort text,
  add column beantwortet_am timestamptz,
  add column beantwortet_von uuid references public.profile (id) on delete restrict,
  add column gestellt_von text check (gestellt_von in ('gf', 'backoffice')),
  add column bezug_aufgabe_id text references public.aufgaben (id) on delete restrict,
  add column bezug_mail_id text references public.posteingang_mails (id) on delete restrict,
  add column bezug_titel text,
  add constraint aufgaben_zeitraum check (
    (beginn is null and ende is null) or (beginn is not null and ende is not null and ende > beginn)
  ),
  add constraint aufgaben_privat_mit_besitzer check (not privat or besitzer_id is not null);

create index aufgaben_zeit_idx on public.aufgaben (beginn, ende) where beginn is not null;
create index aufgaben_status_idx on public.aufgaben (zustaendig, status) where archiviert_am is null;
create index aufgaben_fragen_offen_idx on public.aufgaben (erstellt_am desc)
  where art = 'frage' and antwort is null;
create index aufgaben_besitzer_idx on public.aufgaben (besitzer_id);

-- Antworten nur GF: dieselbe Prüfung wie bisher an fragen (gleiche Spaltennamen).
create trigger aufgaben_antwort_pruefen
  before insert or update on public.aufgaben
  for each row execute function intern.frage_antwort_pruefen();

-- Regeln neu: lesen = nicht privat oder Besitzer; private Einträge ändert nur der Besitzer.
drop policy aufgaben_lesen on public.aufgaben;
drop policy aufgaben_anlegen on public.aufgaben;
drop policy aufgaben_aendern on public.aufgaben;

create policy aufgaben_lesen on public.aufgaben
  for select to authenticated
  using ((select intern.ist_revest()) and (not privat or besitzer_id = (select auth.uid())));

create policy aufgaben_anlegen on public.aufgaben
  for insert to authenticated
  with check ((select intern.ist_revest()) and (not privat or besitzer_id = (select auth.uid())));

create policy aufgaben_aendern on public.aufgaben
  for update to authenticated
  using ((select intern.ist_revest()) and (not privat or besitzer_id = (select auth.uid())))
  with check ((select intern.ist_revest()) and (not privat or besitzer_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- scan_belege: die Datei und ihre Übergabe zu einer Backoffice-Aufgabe
-- ---------------------------------------------------------------------------
create table public.scan_belege (
  id text primary key default gen_random_uuid()::text,
  aufgabe_id text not null unique references public.aufgaben (id) on delete restrict,
  gesellschaft_id text references public.gesellschaften (id) on delete restrict,
  drive_datei_id text,
  datei_name text,
  datei_typ text,
  ziel text check (ziel in ('qonto', 'projekt', 'ablage')),
  zielordner_id text,
  zielordner_pfad text,
  dateiname_vorschlag text,
  ki_vorschlag jsonb,
  -- Übergabe: wartet → übertragen → bestätigt | fehlgeschlagen
  uebergabe_status text
    check (uebergabe_status in ('wartet', 'uebertragen', 'bestaetigt', 'fehlgeschlagen')),
  uebergabe_am timestamptz,
  uebergabe_geaendert_am timestamptz,
  uebergabe_details text,
  uebergabe_extern_id text,
  link text,
  grund text,
  constraint scan_belege_uebergabe check ((ziel is null) = (uebergabe_status is null))
);
select intern.einrichten('public.scan_belege', 'firma');
create index scan_belege_offen_idx
  on public.scan_belege (uebergabe_status, uebergabe_geaendert_am)
  where archiviert_am is null;
create unique index scan_belege_drive_eindeutig
  on public.scan_belege (drive_datei_id) where drive_datei_id is not null;

-- ---------------------------------------------------------------------------
-- Eingang: drei Wege je Eintrag (zum Objekt · wird Aufgabe · erledigt)
-- ---------------------------------------------------------------------------
alter table public.gedanken
  add column eingang_status text not null default 'offen'
    check (eingang_status in ('offen', 'zum_objekt', 'aufgabe', 'erledigt')),
  add column aufgabe_id text references public.aufgaben (id) on delete restrict,
  add column eingang_erledigt_am timestamptz;

alter table public.posteingang_mails
  add column eingang_status text not null default 'offen'
    check (eingang_status in ('offen', 'zum_objekt', 'aufgabe', 'erledigt')),
  add column aufgabe_id text references public.aufgaben (id) on delete restrict,
  add column eingang_erledigt_am timestamptz;

alter table public.angebotseingang
  add column eingang_status text not null default 'offen'
    check (eingang_status in ('offen', 'zum_objekt', 'aufgabe', 'erledigt')),
  add column aufgabe_id text references public.aufgaben (id) on delete restrict,
  add column eingang_erledigt_am timestamptz;

-- ---------------------------------------------------------------------------
-- Entfernen (Freigabe Timo 13.11.2026)
-- ---------------------------------------------------------------------------
alter table public.aufgaben drop constraint aufgaben_zeitblock;
alter table public.aufgaben drop column zeitblock_von;
alter table public.aufgaben drop column zeitblock_bis;

drop table public.sprintpunkte;
drop table public.fragen;
drop table public.backoffice_karten;
