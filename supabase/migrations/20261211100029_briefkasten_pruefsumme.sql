-- Dublettenwarnung: MD5-Prüfsumme des Originals (wie Google Drive `md5Checksum`).
-- Datenbankänderung: neue Spalte briefkasten.pruefsumme (text, leer erlaubt) + Index.
-- Nichts wird entfernt; ältere Einträge bleiben ohne Prüfsumme (keine Warnung für sie).
alter table public.briefkasten add column pruefsumme text;
create index briefkasten_pruefsumme on public.briefkasten (pruefsumme) where pruefsumme is not null;
comment on column public.briefkasten.pruefsumme is
  'MD5 des Originals (hex). Gleiche Prüfsumme in 30 Tagen = Hinweis „Gleiches Dokument schon eingegangen“; nichts geschieht automatisch.';
