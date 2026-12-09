-- Backoffice-Karte neu (Auftrag 09.12.2026, K1–K4): zwei Kartentypen, Ziel für Dokumente, gelernter Projektordner.
--
--  - aufgaben.kartentyp: 'dokument' (genau ein PDF/Bild als Hauptsache) oder 'aufgabe' (alles andere).
--    Nur an Board-Karten gesetzt (quelle_id 'karte:…'); übrige Aufgaben bleiben leer.
--    Bestehende Karten: mit Datei und nicht To-do → dokument, sonst aufgabe.
--  - scan_belege: Ein Dokument kann sein Ziel (Ablage/Projekt, Ordner, Dateiname) haben, ohne dass eine
--    Übergabe läuft — Drive arbeitet die gespeicherten Ziele später ab. Bisher musste ziel genau dann
--    gesetzt sein, wenn eine Übergabe lief. Jetzt: eine Übergabe braucht ein Ziel, nicht umgekehrt.
--  - ablage_regeln.merkmal_art + 'projekt': Absender → Ordner im Projekt (gelernt beim „Ins Projekt“).
--
-- Nichts wird gelöscht oder umbenannt.

alter table public.aufgaben
  add column kartentyp text check (kartentyp in ('dokument', 'aufgabe'));

comment on column public.aufgaben.kartentyp is
  'Board-Karten: dokument (ein PDF/Bild als Hauptsache) oder aufgabe. Leer bei übrigen Aufgaben.';

update public.aufgaben a
set kartentyp = case
  when a.quelle_id <> 'karte:todo'
    and exists (select 1 from public.scan_belege b where b.aufgabe_id = a.id and b.datei_name is not null)
  then 'dokument'
  else 'aufgabe'
end
where a.quelle_id like 'karte:%' and a.kartentyp is null;

alter table public.scan_belege drop constraint scan_belege_uebergabe;
alter table public.scan_belege
  add constraint scan_belege_uebergabe_braucht_ziel check (uebergabe_status is null or ziel is not null);

comment on column public.scan_belege.ziel is
  'Ziel des Dokuments (qonto = Rechnung, ablage, projekt). Gesetzt beim Zuordnen; eine Übergabe braucht es.';

alter table public.ablage_regeln drop constraint ablage_regeln_merkmal_art_check;
alter table public.ablage_regeln
  add constraint ablage_regeln_merkmal_art_check check (merkmal_art in ('absender', 'stichwort', 'projekt'));

comment on column public.ablage_regeln.merkmal_art is
  'absender/stichwort: Firmenordner der Gesellschaft; projekt: Absender → Ordner im Projekt (ordner_pfad = Ordnerschlüssel).';
