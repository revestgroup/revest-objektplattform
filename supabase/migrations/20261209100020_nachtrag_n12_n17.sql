-- Datenbankänderung: Nachtrag N12, N15, N17 (09.12.2026). Nur Ergänzungen, nichts entfernt.
--
--  objekte.wiedervorlage_am   N12: Watchlist mit Wiedervorlage (1 · 3 · 6 Monate), erscheint
--                             zum Termin im Cockpit unter „Heute dran“.
--  objekte.rueckabwicklung    N15: „Kauf rückgängig“ (Grund, wer, wann, Ziel). Das Projekt wird
--                             archiviert (archiviert_am), nicht gelöscht.
--  angebotseingang            N17: jedes Angebot bleibt Datensatz. Verknüpfung zum Gebäude,
--                             Koordinate (Geocoding folgt), €/m² berechnet, neuer Status
--                             „gesichtet_kein_interesse“ (alter Wert „aussortiert“ bleibt gültig).

alter table public.objekte
  add column wiedervorlage_am date,
  add column rueckabwicklung jsonb;

create index objekte_wiedervorlage_idx on public.objekte (wiedervorlage_am)
  where wiedervorlage_am is not null and archiviert_am is null;

alter table public.angebotseingang
  add column gebaeude_id text references public.gebaeude (id) on delete restrict,
  add column breite double precision,
  add column laenge double precision,
  add column preis_qm numeric(12, 2)
    generated always as (case when flaeche > 0 then round(preis / flaeche, 2) end) stored;

alter table public.angebotseingang drop constraint angebotseingang_status_check;
alter table public.angebotseingang add constraint angebotseingang_status_check
  check (status in ('offen', 'interessant', 'aussortiert', 'gesichtet_kein_interesse'));

create index angebotseingang_gebaeude_idx on public.angebotseingang (gebaeude_id, eingang_am desc);
