-- Datenbankänderung: Kalkulationsstände und Ist-Kosten (Vereinfachung V1, Abschnitt 17).
-- Neue Tabellen (alle Revest-Nutzer): kalkulation_staende, kosten_buchungen, kosten_regeln.
-- Ein eingefrorener Stand („Stand Ankauf“) ist per Trigger nicht mehr änderbar, nur archivierbar.
-- Nichts wird gelöscht.

-- ---------------------------------------------------------------------------
-- Kalkulationsstände: ankauf (eingefroren beim Deal) und aktuell (anpassbar)
-- ---------------------------------------------------------------------------
create table public.kalkulation_staende (
  id text primary key default gen_random_uuid()::text,
  objekt_id text not null references public.objekte (id) on delete restrict,
  art text not null check (art in ('ankauf', 'aktuell')),
  daten jsonb not null default '{}',
  eingefroren_am timestamptz,
  eingefroren_von uuid references public.profile (id) on delete restrict
);
select intern.einrichten('public.kalkulation_staende', 'firma');
create unique index kalkulation_staende_aktiv_eindeutig
  on public.kalkulation_staende (objekt_id, art) where archiviert_am is null;

create or replace function intern.kalkulation_einfrieren_pruefen()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.eingefroren_am is not null then
    if new.daten is distinct from old.daten
       or new.art is distinct from old.art
       or new.objekt_id is distinct from old.objekt_id
       or new.eingefroren_am is distinct from old.eingefroren_am
       or new.eingefroren_von is distinct from old.eingefroren_von then
      raise exception 'Ein eingefrorener Kalkulationsstand ist nicht mehr änderbar.';
    end if;
    return new;
  end if;
  if new.eingefroren_am is not null then
    new.eingefroren_von := coalesce((select auth.uid()), new.eingefroren_von);
  end if;
  return new;
end;
$$;
revoke all on function intern.kalkulation_einfrieren_pruefen() from public, anon, authenticated;

create trigger kalkulation_staende_einfrieren
  before insert or update on public.kalkulation_staende
  for each row execute function intern.kalkulation_einfrieren_pruefen();

-- ---------------------------------------------------------------------------
-- Ist-Kosten (Qonto, bis zur Anbindung von Hand oder per CSV)
-- ---------------------------------------------------------------------------
create table public.kosten_buchungen (
  id text primary key default gen_random_uuid()::text,
  gesellschaft_id text references public.gesellschaften (id) on delete restrict,
  objekt_id text references public.objekte (id) on delete restrict,
  qonto_id text,
  datum date not null,
  betrag numeric(12, 2) not null,
  empfaenger text not null default '',
  verwendungszweck text,
  -- Kostenstelle in Qonto = Objektkürzel (z. B. UHL5)
  kostenstelle text,
  kalk_position text,
  beleg_link text,
  herkunft text not null default 'hand' check (herkunft in ('hand', 'csv', 'qonto')),
  zugeordnet_am timestamptz
);
select intern.einrichten('public.kosten_buchungen', 'firma');
create unique index kosten_buchungen_qonto_eindeutig
  on public.kosten_buchungen (qonto_id) where qonto_id is not null;
create index kosten_buchungen_objekt_idx on public.kosten_buchungen (objekt_id, datum);
create index kosten_buchungen_kostenstelle_idx on public.kosten_buchungen (kostenstelle);

-- „Empfänger → Position merken“
create table public.kosten_regeln (
  id text primary key default gen_random_uuid()::text,
  empfaenger_muster text not null check (length(trim(empfaenger_muster)) > 0),
  kalk_position text not null,
  treffer integer not null default 0 check (treffer >= 0)
);
select intern.einrichten('public.kosten_regeln', 'firma');
create unique index kosten_regeln_eindeutig
  on public.kosten_regeln (lower(empfaenger_muster)) where archiviert_am is null;
