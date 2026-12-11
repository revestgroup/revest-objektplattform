-- Q0 · Postfach info@ verbinden (Gmail API, OAuth, nur gmail.send).
-- Datenbankänderung:
--  - Tabelle postfach_verbindung (Regel firma_gf: lesen alle Revest-Nutzer, schreiben GF; die Edge Function
--    google-oauth schreibt mit service_role). Nur Anzeige: Adresse, Scope, seit wann, von wem, getrennt am.
--  - Das Refresh-Token liegt nur im Vault (Name 'postfach_refresh_token'), nie in einer Tabelle, nie im Frontend.
--    Zugriff nur über drei Funktionen, ausführbar allein für service_role.
-- Nichts wird entfernt.

create table public.postfach_verbindung (
  id text primary key default gen_random_uuid()::text,
  adresse text not null,
  scope text not null default '',
  verbunden_am timestamptz,
  verbunden_von text,
  getrennt_am timestamptz
);
select intern.einrichten('public.postfach_verbindung', 'firma_gf');
grant select, insert, update on public.postfach_verbindung to service_role;

create or replace function public.postfach_token_setzen(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'postfach_refresh_token';
  if v_id is null then
    perform vault.create_secret(p_token, 'postfach_refresh_token', 'Gmail info@ (gmail.send), gesetzt von google-oauth');
  else
    perform vault.update_secret(v_id, p_token);
  end if;
end;
$$;

create or replace function public.postfach_token_lesen()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'postfach_refresh_token' limit 1;
$$;

-- „Trennen“: Timos Vorgabe — das Token wird gelöscht (nur dieses eine Geheimnis im Vault).
create or replace function public.postfach_token_loeschen()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from vault.secrets where name = 'postfach_refresh_token';
$$;

revoke all on function public.postfach_token_setzen(text) from public, anon, authenticated;
revoke all on function public.postfach_token_lesen() from public, anon, authenticated;
revoke all on function public.postfach_token_loeschen() from public, anon, authenticated;
grant execute on function public.postfach_token_setzen(text) to service_role;
grant execute on function public.postfach_token_lesen() to service_role;
grant execute on function public.postfach_token_loeschen() to service_role;
