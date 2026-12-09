-- Datenbankänderung: Projektansicht (Vereinfachung V2, Abschnitte 15–17).
-- Nichts wird gelöscht oder umbenannt.
--  1. objekt_kontakte: Rolle `kaeufer` und Spalte einheit_id (der Käufer gehört zu einer Einheit).
--     Die Eindeutigkeit (objekt, kontakt, rolle) gilt jetzt je Einheit — wer zwei Wohnungen kauft,
--     steht zweimal da. Dafür wird die Unique-Bedingung durch einen Index mit Einheit ersetzt
--     (keine Daten betroffen).
--  2. ummeldungen.art: neue Punkte für Häuser/MFH (Mieter, Kautionen, Allgemeinstrom, Müll,
--     Wartungsverträge, Mietverwaltung).
--  3. objekte.positionen_abgeschlossen: Kalkulationspositionen, die im Reiter Zahlen als
--     abgeschlossen markiert sind (Positions-ID → Datum).
--  4. Übergabevorlage zentral: Eintrag `uebergabe_vorlage` in einstellungen (nur Daten-Eintrag);
--     objekte.uebergabe_vorlage ist damit veraltet und bleibt stehen.

-- 1. Käufer als Kontakt -------------------------------------------------------
alter table public.objekt_kontakte drop constraint objekt_kontakte_rolle_check;
alter table public.objekt_kontakte add constraint objekt_kontakte_rolle_check
  check (rolle in ('eigentuemer', 'makler', 'verwalter', 'notar', 'handwerker', 'sonst', 'kaeufer'));

alter table public.objekt_kontakte
  add column einheit_id text references public.einheiten (id) on delete restrict;
create index objekt_kontakte_einheit_idx on public.objekt_kontakte (einheit_id);

alter table public.objekt_kontakte drop constraint objekt_kontakte_objekt_id_kontakt_id_rolle_key;
create unique index objekt_kontakte_eindeutig
  on public.objekt_kontakte (objekt_id, kontakt_id, rolle, coalesce(einheit_id, ''))
  where archiviert_am is null;

-- 2. Um- und Abmeldungen beim Haus -------------------------------------------
alter table public.ummeldungen drop constraint ummeldungen_art_check;
alter table public.ummeldungen add constraint ummeldungen_art_check
  check (art in ('hausverwaltung', 'sepa_hausgeld', 'verwaltungsliste', 'gas', 'strom', 'wasser',
                 'versicherung', 'grundbuch_versicherung', 'versicherung_abrechnung',
                 'schornsteinfeger', 'grundbesitzabgaben', 'grundsteuer_anteilig',
                 'mieter_informieren', 'mietvertraege_kautionen', 'kautionen_uebergeben',
                 'allgemeinstrom', 'muell', 'wartungsvertraege', 'mietverwaltung'));

-- 3. Abgeschlossene Positionen im Reiter Zahlen -------------------------------
alter table public.objekte
  add column positionen_abgeschlossen jsonb not null default '{}';

-- 4. Übergabevorlage zentral ---------------------------------------------------
insert into public.einstellungen (schluessel, wert)
values ('uebergabe_vorlage', '{}')
on conflict (schluessel) do nothing;
comment on column public.objekte.uebergabe_vorlage is
  'Veraltet seit V2: Vorlage zentral in einstellungen (uebergabe_vorlage).';
