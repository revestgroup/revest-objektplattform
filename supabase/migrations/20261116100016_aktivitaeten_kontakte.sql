-- Datenbankänderung: Mail & Aktivitäten am Kontakt (Vereinfachung V5, Abschnitt 7).
-- Nichts wird gelöscht oder umbenannt.
--  aktivitaeten.kontakt_ids: welche Kontakte an einem Eintrag beteiligt sind (Empfänger, Gesprächspartner,
--    Teilnehmer) — daraus entsteht die Zeitleiste am Kontakt über alle Objekte.
--  aktivitaeten.objekt_id wird optional: Einträge nur am Kontakt (ohne Objekt) sind möglich. Ein Eintrag
--    braucht ein Objekt oder mindestens einen Kontakt.

alter table public.aktivitaeten
  add column kontakt_ids text[] not null default '{}';
create index aktivitaeten_kontakte_idx on public.aktivitaeten using gin (kontakt_ids);

alter table public.aktivitaeten alter column objekt_id drop not null;
alter table public.aktivitaeten
  add constraint aktivitaeten_objekt_oder_kontakt
  check (objekt_id is not null or cardinality(kontakt_ids) > 0);
