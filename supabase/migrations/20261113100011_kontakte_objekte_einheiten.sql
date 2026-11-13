-- Datenbankänderung: Kontakte, Objekte und Einheiten ergänzen (Vereinfachung V1, Abschnitte 3, 6, 14, 17).
-- Nur neue Spalten, nichts wird gelöscht oder umbenannt.
--  kontakte:  typ, anrede, titel, vorname, nachname, du_sie, Einwilligung Mailing.
--             `name` bleibt der Anzeigename.
--  einheiten: nkm_ist, nkm_neu, vk_qm, sanierung, verkaufsstatus, verkaufspreis_ist.
--             `status` bleibt für die Bauphase, `kaltmiete` bleibt (wird als nkm_ist übernommen),
--             `verkaufspreis` ist der Soll-Abgabepreis.
--  objekte:   verkaufsart, absagegrund_art (Pflicht bei Stufe abgesagt), naechster_schritt(_am).
--             `absagegrund` bleibt als Notiz.

-- ---------------------------------------------------------------------------
-- Kontakte
-- ---------------------------------------------------------------------------
alter table public.kontakte
  add column typ text not null default 'person' check (typ in ('person', 'firma')),
  add column anrede text check (anrede in ('herr', 'frau', 'ohne')),
  add column titel text,
  add column vorname text,
  add column nachname text,
  add column du_sie text not null default 'sie' check (du_sie in ('sie', 'du')),
  add column einwilligung_mailing boolean not null default false,
  add column einwilligung_am timestamptz,
  add column einwilligung_quelle text,
  -- Namen beim Übergang nicht sicher aufgeteilt → von Hand prüfen.
  add column name_pruefen boolean not null default false,
  add constraint kontakte_einwilligung_belegt
    check (not einwilligung_mailing or einwilligung_am is not null),
  add constraint kontakte_firma_ohne_anrede
    check (typ = 'person' or anrede is null or anrede = 'ohne');

-- ---------------------------------------------------------------------------
-- Einheiten
-- ---------------------------------------------------------------------------
alter table public.einheiten
  add column nkm_ist numeric(12, 2),
  add column nkm_neu numeric(12, 2),
  add column vk_qm numeric(12, 2),
  add column sanierung numeric(12, 2),
  add column verkaufsstatus text not null default 'frei'
    check (verkaufsstatus in ('frei', 'reserviert', 'beurkundet', 'uebergeben')),
  add column verkaufspreis_ist numeric(12, 2);

update public.einheiten set nkm_ist = kaltmiete where nkm_ist is null and kaltmiete is not null;
comment on column public.einheiten.kaltmiete is 'Veraltet seit V1, ersetzt durch nkm_ist.';
comment on column public.einheiten.verkaufspreis is 'Soll-Abgabepreis (Kalkulation).';
comment on column public.einheiten.status is 'Bauphase der Einheit; der Verkauf steht in verkaufsstatus.';

-- ---------------------------------------------------------------------------
-- Objekte
-- ---------------------------------------------------------------------------
alter table public.objekte
  add column verkaufsart text check (verkaufsart in ('einzeln', 'global')),
  add column absagegrund_art text
    check (absagegrund_art in ('zu_teuer', 'lage', 'zustand', 'rendite', 'anderweitig_verkauft',
                               'verkaeufer_abgesprungen', 'finanzierung', 'rechtliches', 'sonst',
                               'unbekannt')),
  add column naechster_schritt text,
  add column naechster_schritt_am date,
  -- „unbekannt“ nur für Altbestände beim Import; die App bietet es nicht an.
  add constraint objekte_absage_mit_grund
    check (stufe <> 'abgesagt' or absagegrund_art is not null);
comment on column public.objekte.absagegrund is 'Notiz zum Absagegrund; die Auswahl steht in absagegrund_art.';
create index objekte_naechster_schritt_idx on public.objekte (naechster_schritt_am)
  where archiviert_am is null;
