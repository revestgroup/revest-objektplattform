-- Datenbankänderung: Kalkulation Mehrfamilienhaus (Vereinfachung V4, Abschnitt 14).
-- Nur neue Spalten, nichts wird gelöscht oder umbenannt.
--  objekte.kalkulation_mfh: Eingaben der MFH-Kalkulation (Abweichungen von den Vorgaben,
--    Einheitenliste im Ankauf, Sanierungskatalog) — wie kalkulation_etw.
--  einheiten.haus: welches Haus im Paket (z. B. „Kasernstr. 8“) — für den anteiligen Kaufpreis
--    und die Übergabe je Haus.

alter table public.objekte add column kalkulation_mfh jsonb;
alter table public.einheiten add column haus text;
