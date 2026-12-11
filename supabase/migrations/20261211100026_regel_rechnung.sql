-- Vorschläge bei Scans: gelernte Regel „Absender → Rechnung“.
-- Datenbankänderung: Prüfregel ablage_regeln.merkmal_art erlaubt zusätzlich 'rechnung'
-- (ordner_pfad = '_Qonto'). Keine Daten oder Spalten werden entfernt; bisherige Werte bleiben gültig.
alter table public.ablage_regeln drop constraint ablage_regeln_merkmal_art_check;
alter table public.ablage_regeln
  add constraint ablage_regeln_merkmal_art_check
  check (merkmal_art in ('absender', 'stichwort', 'projekt', 'rechnung'));
comment on column public.ablage_regeln.merkmal_art is
  'absender/stichwort: Firmenordner; projekt: Absender → Ordner im Projekt; rechnung: Absender → Ziel Rechnung (gelernt).';
