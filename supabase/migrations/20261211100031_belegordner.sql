-- Q1 · Gesellschaften ohne Qonto: Belegordner in der Firmen-Ablage (Drive-Ordner-ID).
-- Datenbankänderung: neue Spalte gesellschaften.belegordner_id (text, leer erlaubt). Nichts wird entfernt.
-- Regel: Qonto-Adresse vor Belegordner. Der Unterordner „bezahlt“ wird nie angefasst.
alter table public.gesellschaften add column belegordner_id text;
comment on column public.gesellschaften.belegordner_id is
  'Drive-Ordner für Belege ohne Qonto (z. B. 00_Belegeingang). Dateien direkt dort, keine Unterordner; „bezahlt“ pflegt Timo von Hand.';
