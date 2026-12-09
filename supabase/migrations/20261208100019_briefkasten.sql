-- Nachtrag N3 · Briefkasten / Posteingangsbuch (VEREINFACHUNG 19)
--
-- Jeder Scan wird unverändert festgehalten. Die Tabellen kennen nur Einfügen
-- und Lesen (kein update, kein delete). Korrekturen (Eingangsdatum einmal,
-- Absender, Gesellschaft) und der Verbleib (Qonto · Projekt · Ablage · offen)
-- sind eigene Ereignisse — so bleibt jede Änderung protokolliert.
-- Original im Bucket `firma` unter `briefkasten/<id>`; Ersetzen ist gesperrt.
-- Drive (Variante B) dockt später über `herkunft = 'drive'` und `drive_datei_id` an.

create table public.briefkasten (
  id text primary key default gen_random_uuid()::text,
  eingang_am timestamptz not null default now(),
  gesellschaft_id text references public.gesellschaften (id),
  absender text,
  seiten integer check (seiten is null or seiten > 0),
  dateiname text not null,
  dateityp text not null default '',
  groesse_kb integer not null default 1 check (groesse_kb > 0),
  speicherpfad text not null unique,
  volltext text,
  herkunft text not null default 'scan' check (herkunft in ('scan', 'drive')),
  drive_datei_id text unique,
  -- Die Arbeitskarte im Backoffice (Kopie); der Briefkasten bleibt, wie er ist.
  karte_id text
);

select intern.einrichten('public.briefkasten', 'eigene');

create index briefkasten_eingang on public.briefkasten (eingang_am desc);
create index briefkasten_karte on public.briefkasten (karte_id);

create table public.briefkasten_ereignisse (
  id text primary key default gen_random_uuid()::text,
  briefkasten_id text not null references public.briefkasten (id),
  art text not null check (art in ('eingangsdatum', 'absender', 'gesellschaft', 'verbleib')),
  wert text,
  verbleib text check (verbleib in ('qonto', 'projekt', 'ablage', 'offen')),
  link text,
  check ((art = 'verbleib') = (verbleib is not null)),
  check (art <> 'eingangsdatum' or wert ~ '^\d{4}-\d{2}-\d{2}$'),
  check (art <> 'gesellschaft' or wert is not null)
);

select intern.einrichten('public.briefkasten_ereignisse', 'eigene');

-- Das Eingangsdatum lässt sich genau einmal korrigieren.
create unique index briefkasten_eingangsdatum_einmal
  on public.briefkasten_ereignisse (briefkasten_id) where art = 'eingangsdatum';
create index briefkasten_ereignisse_eintrag on public.briefkasten_ereignisse (briefkasten_id);

-- Nur Einfügen und Lesen. `intern.einrichten` hat update freigegeben — zurücknehmen.
revoke update on public.briefkasten, public.briefkasten_ereignisse from authenticated;

create policy briefkasten_lesen on public.briefkasten
  for select to authenticated using ((select intern.ist_revest()));
create policy briefkasten_anlegen on public.briefkasten
  for insert to authenticated
  with check (
    (select intern.ist_revest())
    and erstellt_von = (select auth.uid())
    and archiviert_am is null
    and eingang_am > now() - interval '1 hour'
    and eingang_am < now() + interval '5 minutes'
  );

create policy briefkasten_ereignisse_lesen on public.briefkasten_ereignisse
  for select to authenticated using ((select intern.ist_revest()));
create policy briefkasten_ereignisse_anlegen on public.briefkasten_ereignisse
  for insert to authenticated
  with check (
    (select intern.ist_revest())
    and erstellt_von = (select auth.uid())
    and archiviert_am is null
  );

-- Originale im Bucket `firma` unter `briefkasten/` dürfen nicht ersetzt werden.
create policy briefkasten_original_unveraenderlich on storage.objects
  as restrictive for update to authenticated
  using (not (bucket_id = 'firma' and name like 'briefkasten/%'));
