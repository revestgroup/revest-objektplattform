-- Einmalige Korrektur: Briefkasten-Einträge, deren Karte archiviert ist, deren Verbleib aber
-- noch „offen“ steht (archiviert, bevor die App den Verbleib nachzog), bekommen „archiviert“.
-- Datenbankänderung (nur Daten): je betroffenem Eintrag ein neues Verbleib-Ereignis. Nichts wird
-- überschrieben oder gelöscht; Einträge mit echtem Ziel (Qonto/Ablage/Projekt) bleiben, wie sie sind.
-- Mehrfach ausführbar: ein zweiter Lauf findet nichts mehr.
with letzt as (
  select distinct on (briefkasten_id) briefkasten_id, verbleib
  from public.briefkasten_ereignisse
  where art = 'verbleib'
  order by briefkasten_id, erstellt_am desc
)
insert into public.briefkasten_ereignisse (briefkasten_id, art, wert, verbleib)
select b.id, 'verbleib', 'Karte archiviert (Nachtrag)', 'archiviert'
from public.briefkasten b
join public.aufgaben a on a.id = b.karte_id
left join letzt l on l.briefkasten_id = b.id
where a.archiviert_am is not null
  and coalesce(l.verbleib, 'offen') = 'offen';
