-- Auftrag Drive · Scan-Eingang (Variante B, ohne n8n)
--
-- Ein Scan landet in `00 Scan-Eingang/<Gesellschaft>/`. Die Edge Function
-- `drive-abholen` kopiert ihn ins `01 Originalarchiv`, legt Briefkasten-Eintrag
-- und Dokument-Karte an. Zugeordnet wird immer über Drive-IDs, nie über Namen.
-- Nichts wird gelöscht oder umbenannt.

-- Gesellschaft ↔ Ordner: Firmen-Ablage (drive_ordner_id) und Scan-Ordner
-- (posteingang_ordner_id) gibt es schon, dazu der Archiv-Ordner.
alter table public.gesellschaften add column archiv_ordner_id text;
comment on column public.gesellschaften.drive_ordner_id is
  'Drive-ID des Stammordners der Firmen-Ablage (Ziel für Ablage und 01_Projekte).';
comment on column public.gesellschaften.posteingang_ordner_id is
  'Drive-ID des Ordners in 00 Scan-Eingang, aus dem drive-abholen die Scans holt.';
comment on column public.gesellschaften.archiv_ordner_id is
  'Drive-ID des Ordners in 01 Originalarchiv; die Kopie liegt dort unter JJJJ/MM/.';

-- Die Kopie im Originalarchiv. Das Original dort wird nie angefasst.
alter table public.briefkasten add column archiv_datei_id text unique;
comment on column public.briefkasten.archiv_datei_id is
  'Drive-ID der Kopie im 01 Originalarchiv (herkunft = drive). speicherpfad ist dann drive:<id>.';

-- Abholläufe: wann zuletzt abgeholt, was neu kam, was schiefging.
-- Schreiben nur die Edge Function (service_role); alle Revest-Nutzer lesen.
create table public.drive_laeufe (
  id text primary key default gen_random_uuid()::text,
  ausgeloest text not null check (ausgeloest in ('zeitjob', 'hand')),
  gestartet_am timestamptz not null default now(),
  beendet_am timestamptz,
  neu integer not null default 0 check (neu >= 0),
  fehler text,
  details jsonb not null default '[]'::jsonb
);
select intern.einrichten('public.drive_laeufe', 'firma');
revoke insert, update on public.drive_laeufe from authenticated;
create index drive_laeufe_gestartet on public.drive_laeufe (gestartet_am desc);

-- Zeitjob alle 3 Minuten. Er ruft die Edge Function nur, wenn ihre Adresse und
-- das Zeitjob-Token im Vault stehen („Zeitjob an“, siehe Anleitung) — vorher tut er nichts.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function intern.drive_zeitjob()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  adresse text;
  token text;
begin
  select decrypted_secret into adresse from vault.decrypted_secrets where name = 'drive_abholen_url';
  select decrypted_secret into token from vault.decrypted_secrets where name = 'drive_zeitjob_token';
  if adresse is null or token is null then
    return;
  end if;
  perform net.http_post(
    url := adresse,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-zeitjob', token),
    body := '{"ausgeloest":"zeitjob"}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;
revoke all on function intern.drive_zeitjob() from public, anon, authenticated;

select cron.schedule('drive-abholen', '*/3 * * * *', 'select intern.drive_zeitjob()');
