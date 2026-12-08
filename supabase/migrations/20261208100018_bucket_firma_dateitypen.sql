-- Datenbankänderung (Phase 2, S4a): Bucket firma nimmt alle Dateitypen.
-- Bisher nur Bilder und PDF; im Backoffice kommen auch Mail-Anhänge (Word, Excel, .eml, ZIP …)
-- und Uploads ohne erkannten Typ. Größenlimit (25 MB) und Regeln (nur Revest-Nutzer) bleiben.
-- Nichts wird gelöscht.
update storage.buckets set allowed_mime_types = null where id = 'firma';
