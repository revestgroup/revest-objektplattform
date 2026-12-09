-- Datenbankänderung: Gesellschaften als Tabelle statt Freitext (Vereinfachung V1, Abschnitte 5 und 11).
-- Neue Tabellen: gesellschaften (lesen alle, schreiben GF), gesellschaft_unterlagen (nur GF),
-- ablage_regeln (alle), ordner_sperren (lesen alle, schreiben GF).
-- Neuer privater Bucket `vertraulich` (nur GF) für Firmenunterlagen wie den Ausweis der GF.
-- Neue Spalte objekte.gesellschaft_id. Die alte Textspalte objekte.gesellschaft bleibt
-- stehen (gleiche Werte = dieselben IDs); entfernt wird sie nur mit Freigabe.
-- backoffice_karten bekommt keine gesellschaft_id mehr: die Tabelle geht in 0013 auf
-- aufgaben + scan_belege über (scan_belege.gesellschaft_id). Nichts wird gelöscht.

-- ---------------------------------------------------------------------------
-- Gesellschaften
-- ---------------------------------------------------------------------------
create table public.gesellschaften (
  -- Sprechende IDs, damit die Werte der alten Textspalte objekte.gesellschaft gültig bleiben.
  id text primary key default gen_random_uuid()::text,
  name text not null,
  kuerzel text not null,
  farbe text not null default '#6F8AA6' check (farbe ~ '^#[0-9A-Fa-f]{6}$'),
  qonto_beleg_email text,
  drive_ordner_id text,
  posteingang_ordner_id text,
  aktiv boolean not null default true,
  reihenfolge integer not null default 0
);
select intern.einrichten('public.gesellschaften', 'firma_gf');
create unique index gesellschaften_kuerzel_eindeutig on public.gesellschaften (upper(kuerzel));

insert into public.gesellschaften (id, name, kuerzel, farbe, reihenfolge) values
  ('revest_projekt', 'Revest Projekt GmbH', 'RP', '#B46E06', 1),
  ('revest_asset', 'Revest Asset GmbH', 'RA', '#17935C', 2),
  ('gt_projekt', 'GT Projekt GmbH', 'GT', '#3A5068', 3),
  ('auvero', 'Auvero GmbH', 'AUV', '#6F5AA6', 4),
  ('sanero', 'Sanero GmbH', 'SAN', '#2F8A9A', 5);

alter table public.objekte
  add column gesellschaft_id text references public.gesellschaften (id) on delete restrict;
update public.objekte set gesellschaft_id = gesellschaft where gesellschaft is not null;
create index objekte_gesellschaft_idx on public.objekte (gesellschaft_id);
comment on column public.objekte.gesellschaft is
  'Veraltet seit V1, ersetzt durch gesellschaft_id. Bleibt bis zur Freigabe stehen.';

-- ---------------------------------------------------------------------------
-- Firmenunterlagen fürs Bankpaket (nur GF)
-- ---------------------------------------------------------------------------
create table public.gesellschaft_unterlagen (
  id text primary key default gen_random_uuid()::text,
  gesellschaft_id text not null references public.gesellschaften (id) on delete restrict,
  art text not null default 'sonst'
    check (art in ('handelsregister', 'gesellschaftsvertrag', 'jahresabschluss', 'bwa',
                   'ausweis_gf', 'selbstauskunft', 'sonst')),
  titel text not null default '',
  datei_name text,
  -- Pfad im Bucket vertraulich: <gesellschaft_id>/<datei>
  speicherpfad text,
  stand_am date,
  gueltig_bis date
);
select intern.einrichten('public.gesellschaft_unterlagen', 'nur_gf');
create index gesellschaft_unterlagen_gesellschaft_idx
  on public.gesellschaft_unterlagen (gesellschaft_id);

-- ---------------------------------------------------------------------------
-- Ablage lernt: Absender oder Stichwort → Ordner (je Gesellschaft)
-- ---------------------------------------------------------------------------
create table public.ablage_regeln (
  id text primary key default gen_random_uuid()::text,
  gesellschaft_id text not null references public.gesellschaften (id) on delete restrict,
  merkmal_art text not null check (merkmal_art in ('absender', 'stichwort')),
  merkmal text not null check (length(trim(merkmal)) > 0),
  ordner_id text,
  ordner_pfad text not null,
  treffer integer not null default 0 check (treffer >= 0)
);
select intern.einrichten('public.ablage_regeln', 'firma');
create unique index ablage_regeln_eindeutig
  on public.ablage_regeln (gesellschaft_id, merkmal_art, lower(merkmal))
  where archiviert_am is null;

-- ---------------------------------------------------------------------------
-- Sperrliste Ordner: nie lesen bzw. nur GF. Leere gesellschaft_id = gilt für alle.
-- Das Scan-Profil „Privat“ ist keine Gesellschaft und wird nie gelesen.
-- ---------------------------------------------------------------------------
create table public.ordner_sperren (
  id text primary key default gen_random_uuid()::text,
  gesellschaft_id text references public.gesellschaften (id) on delete restrict,
  ordner_name text not null check (length(trim(ordner_name)) > 0),
  sperre text not null check (sperre in ('nie', 'nur_gf'))
);
select intern.einrichten('public.ordner_sperren', 'firma_gf');

insert into public.ordner_sperren (gesellschaft_id, ordner_name, sperre) values
  (null, '09_Zugangsdaten', 'nie'),
  (null, '11_Konflikt', 'nur_gf');

-- ---------------------------------------------------------------------------
-- Bucket vertraulich: Firmenunterlagen (Ausweis GF …), nur GF, kein Löschen
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vertraulich', 'vertraulich', false, 26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

create policy vertraulich_lesen on storage.objects
  for select to authenticated
  using (bucket_id = 'vertraulich' and (select intern.ist_gf()));

create policy vertraulich_anlegen on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vertraulich' and (select intern.ist_gf()));

create policy vertraulich_aendern on storage.objects
  for update to authenticated
  using (bucket_id = 'vertraulich' and (select intern.ist_gf()))
  with check (bucket_id = 'vertraulich' and (select intern.ist_gf()));
