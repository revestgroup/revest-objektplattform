-- Auftrag Drive: Rechte für die Edge Functions `drive-abholen` und `drive`.
-- Datenbankänderung: service_role bekommt genau die Tabellenrechte, die die
-- Funktionen brauchen („Automatically expose new tables“ ist aus, ohne Grant
-- scheitert jeder Zugriff). Kein delete, keine Rechte für anon/authenticated.
grant select, insert, update on public.drive_laeufe to service_role;
grant select, insert on public.briefkasten to service_role;
grant select, insert on public.aufgaben to service_role;
grant select, insert, update on public.scan_belege to service_role;
grant select on public.gesellschaften to service_role;
grant select, update on public.objekte to service_role;
grant select on public.ordner_sperren to service_role;
grant select on public.profile to service_role;
