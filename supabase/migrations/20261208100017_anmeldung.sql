-- Datenbankänderung (Phase 2, S3): Anmeldung.
-- Neue Funktionen intern.anmeldung_pruefen() und intern.profil_anlegen() mit Triggern auf auth.users:
--  - Nur Adressen @revest-projekt.de dürfen ein Konto anlegen (serverseitig, nicht nur im Frontend).
--  - Jedes neue Konto bekommt ein Profil; die GF-Adresse bekommt die Rolle gf, alle anderen backoffice.
-- Nichts wird gelöscht oder umbenannt.

create or replace function intern.anmeldung_pruefen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null or lower(new.email) !~ '^[^@]+@revest-projekt\.de$' then
    raise exception 'Anmeldung nur mit einer Adresse @revest-projekt.de.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create or replace function intern.profil_anlegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profile (id, email, name, rolle)
  values (
    new.id,
    lower(new.email),
    nullif(new.raw_user_meta_data ->> 'name', ''),
    case when lower(new.email) = 'timo.birk@revest-projekt.de' then 'gf' else 'backoffice' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function intern.anmeldung_pruefen() from public, anon, authenticated;
revoke all on function intern.profil_anlegen() from public, anon, authenticated;

create trigger anmeldung_pruefen
  before insert or update of email on auth.users
  for each row execute function intern.anmeldung_pruefen();

create trigger profil_anlegen
  after insert on auth.users
  for each row execute function intern.profil_anlegen();
