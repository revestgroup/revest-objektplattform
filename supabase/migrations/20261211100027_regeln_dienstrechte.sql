-- drive-abholen liest gelernte Regeln („Absender → Rechnung“).
-- Datenbankänderung: service_role darf ablage_regeln lesen. Kein Schreiben, kein delete.
grant select on public.ablage_regeln to service_role;
