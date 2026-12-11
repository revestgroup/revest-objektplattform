-- Auftrag Drive, Nachtrag: Zielordner für neue Projektordner je Gesellschaft.
-- Datenbankänderung: neue Spalte gesellschaften.projekte_ordner_id (Drive-Ordner-ID),
-- nichts wird entfernt oder umbenannt. Rechte erben die bestehenden Regeln der Tabelle.
alter table public.gesellschaften add column projekte_ordner_id text;
comment on column public.gesellschaften.projekte_ordner_id is
  'Drive-Ordner, unter dem neue Projektordner entstehen (z. B. 02_Projekte in der Firmen-Ablage). Nur die ID.';
