-- Board: Schnell-Archivieren. Archivierte Karten vermerken im Briefkasten den Verbleib „archiviert“.
-- Datenbankänderung: Prüfregel briefkasten_ereignisse.verbleib erlaubt zusätzlich 'archiviert'.
-- Keine Daten, Spalten oder Tabellen werden entfernt; die bisherigen Werte bleiben gültig.
alter table public.briefkasten_ereignisse drop constraint briefkasten_ereignisse_verbleib_check;
alter table public.briefkasten_ereignisse add constraint briefkasten_ereignisse_verbleib_check
  check (verbleib in ('qonto', 'projekt', 'ablage', 'offen', 'archiviert'));
