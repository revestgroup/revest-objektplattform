/**
 * Kurze Anleitung je Checklistenpunkt (VEREINFACHUNG 3.4) — zwei, drei Sätze:
 * was es ist, woher man es bekommt, worauf man achtet. Zusammen das
 * Einarbeitungshandbuch fürs Backoffice. Texte hier pflegen, nicht in den Listen.
 */
import type { Ummeldeart } from "./ummeldungen";

/** Ankauf-Unterlagen, Schlüssel = ID aus `pruefung.ts`. */
export const ANLEITUNG_UNTERLAGE: Record<string, string> = {
  expose:
    "Kommt vom Makler oder Verkäufer, meist als PDF mit der ersten Mail. Ablegen, wie es kommt — die Bilder im Original fordern wir getrennt an.",
  wohnflaechenberechnung:
    "Beim Verkäufer bzw. der Hausverwaltung anfordern. Auf die Wohnflächenverordnung achten (Balkone meist zur Hälfte); weicht die Fläche vom Exposé ab, Timo Bescheid geben.",
  lageplan:
    "Auszug aus dem Liegenschaftskataster, beim Vermessungsamt bzw. online über das Geoportal des Landes. Zeigt Grundstücksgrenzen und Flurstücksnummer.",
  grundbuch:
    "Beim Verkäufer, Notar oder Grundbuchamt anfordern; darf höchstens 3 Monate alt sein. Garage bzw. Stellplatz mit eigenem Blatt nicht vergessen. Das Datum setzt sich beim Hochladen selbst.",
  objektfotos:
    "Innen und außen, gern vom Makler oder bei der Besichtigung selbst. Mindestens Küche, Bad, Wohnräume, Fassade, Treppenhaus.",
  teilungserklaerung:
    "Bei WEG: regelt Sonder- und Gemeinschaftseigentum. Über die Hausverwaltung oder das Grundbuchamt anfordern, samt aller Nachträge.",
  teilungsplaene:
    "Aufteilungspläne zur Teilungserklärung (Grundrisse, Schnitte, Ansichten) mit den Nummern der Einheiten. Gibt es meist zusammen mit der Teilungserklärung.",
  weg_protokolle:
    "Protokolle der letzten drei Eigentümerversammlungen von der Hausverwaltung. Beim Lesen auf Sonderumlagen, Schäden und geplante Maßnahmen achten.",
  wirtschaftsplan:
    "Aktueller Wirtschaftsplan der WEG von der Hausverwaltung — daraus ergibt sich das laufende Hausgeld.",
  hausgeldabrechnung:
    "Letzte Jahresabrechnung der Hausverwaltung. Zeigt tatsächliche Kosten, Nachzahlungen und den Anteil an der Rücklage.",
  energieausweis:
    "Pflicht beim Verkauf, der Verkäufer muss ihn vorlegen. Gültigkeit (10 Jahre) und Art (Bedarf/Verbrauch) prüfen.",
  kaufvertragsentwurf:
    "Kommt vom Notar, sobald der Termin vorbereitet wird. Zur Prüfung an Timo; Änderungswünsche gehen gesammelt an den Notar.",
  baugenehmigung:
    "Beim Verkäufer oder beim Bauamt (Akteneinsicht) anfordern. Wichtig bei Ausbauten, Dachgeschoss und Nutzungsänderungen.",
  mietvertrag:
    "Alle laufenden Mietverträge samt Nachträgen und aktueller Miethöhe vom Verkäufer. Kündigungsfristen und Kaution notieren.",
  umbauter_raum:
    "Berechnung des Bruttorauminhalts, meist aus den Bauunterlagen oder vom Architekten. Braucht die Bank bei Häusern.",
  gebaeudeversicherung:
    "Aktuelle Police mit Versicherungssumme vom Verkäufer. Geht nach dem Kauf auf uns über — Prämie und Deckung prüfen.",
  erbbaurechtsvertrag:
    "Nur bei Erbbaurecht: Vertrag und aktuelle Höhe des Erbbauzinses beim Verkäufer oder Erbbaurechtsgeber anfordern. Restlaufzeit notieren.",
  ruecklagennachweis:
    "Bestätigung der Hausverwaltung über die aktuelle Höhe der Erhaltungsrücklage (Kontostand), nicht nur der Wert aus dem Wirtschaftsplan.",
  bodenrichtwert:
    "Selbst nachsehen über BORIS (Bodenrichtwertportal des Landes), Ausdruck oder Bildschirmfoto ablegen.",
  baubeschreibung:
    "Beschreibung der Bauweise und Ausstattung, beim Verkäufer oder aus den Bauakten. Für Häuser und Neubauten.",
  baulasten:
    "Auszug aus dem Baulastenverzeichnis bei der Stadt (Bauordnungsamt) beantragen; kostet meist eine Gebühr. In Bayern gibt es kein Verzeichnis — dann vermerken.",
  altlasten:
    "Auskunft aus dem Altlastenkataster beim Landratsamt bzw. der Stadt (Umweltamt) beantragen. Die Bewertung macht Timo bei den Prüfpunkten.",
  eigentuemerliste:
    "Liste der Eigentümer der WEG von der Hausverwaltung — nur mit berechtigtem Interesse. Übernahme ins Kontaktregister über „Eigentümerliste“.",
  exposebilder:
    "Die Bilder des Exposés in voller Auflösung beim Makler anfordern, für unser eigenes Exposé später.",
};

/** Prüfpunkte (Timo bewertet, das Backoffice bereitet vor). */
export const ANLEITUNG_PRUEFPUNKT: Record<string, string> = {
  sonderumlagen:
    "In den Protokollen nach beschlossenen oder angekündigten Sonderumlagen suchen; Betrag und Fälligkeit notieren.",
  erhaltungsruecklage:
    "Rücklage aus Rücklagennachweis bzw. Abrechnung ins Verhältnis zum Haus setzen (Alter, Zustand, anstehende Maßnahmen).",
  beschluesse:
    "Protokolle auf anstehende Maßnahmen durchsehen (Dach, Fassade, Heizung, Aufzug) und kurz in der Notiz festhalten.",
  hausgeld:
    "Hausgeld laut Wirtschaftsplan mit Fläche und Ausstattung vergleichen; auffällig hohe oder niedrige Werte notieren.",
  stellplatz:
    "Im Grundbuch prüfen, ob Stellplatz/TG ein eigenes Blatt hat oder nur ein Sondernutzungsrecht ist.",
  mietverhaeltnis:
    "Aus den Mietverträgen: Miethöhe, Staffel/Index, Kündigungsfristen, Kündigungsschutz (z. B. nach Umwandlung). Kurz notieren.",
  denkmal_erbbau:
    "Denkmalliste der Gemeinde bzw. Grundbuch (Erbbaurecht) prüfen und das Ergebnis notieren.",
  altlasten: "Auszüge Baulasten und Altlasten lesen und bewerten; Ergebnis in die Notiz.",
};

/** Abwicklung nach Kauf und Verkauf: Um- und Abmeldungen. */
export const ANLEITUNG_UMMELDUNG: Record<Ummeldeart, string> = {
  hausverwaltung:
    "Der Hausverwaltung den Eigentümerwechsel mit Kaufvertrag bzw. Grundbuchauszug mitteilen, Stichtag Besitzübergang. Neue Anschrift und Bankverbindung angeben.",
  sepa_hausgeld:
    "Der Hausverwaltung ein SEPA-Mandat für das Hausgeld ab Besitzübergang schicken; beim Verkauf das Mandat zum Stichtag widerrufen.",
  verwaltungsliste:
    "Bitten, uns in die Eigentümerliste aufzunehmen (bzw. beim Verkauf auszutragen), damit Einladungen und Abrechnungen richtig ankommen.",
  gas: "Zählerstand vom Übergabeprotokoll an den Versorger melden, Vertrag auf uns um- bzw. abmelden. Bestätigung ablegen.",
  strom:
    "Zählerstand vom Übergabeprotokoll an den Versorger melden, Vertrag auf uns um- bzw. abmelden. Bestätigung ablegen.",
  wasser:
    "Bei den Stadtwerken mit Zählerstand und Stichtag um- bzw. abmelden; bei WEG läuft Wasser oft über die Hausverwaltung.",
  versicherung:
    "Der Versicherung den Eigentümerwechsel mitteilen; die Gebäudeversicherung geht kraft Gesetz über, kann aber gekündigt werden.",
  grundbuch_versicherung:
    "Nach der Umschreibung im Grundbuch den neuen Auszug an die Versicherung schicken, damit der Vertrag auf uns läuft.",
  versicherung_abrechnung:
    "Prämie zum Stichtag anteilig mit der Gegenseite abrechnen — läuft über die Nachberechnung.",
  schornsteinfeger:
    "Dem zuständigen Bezirksschornsteinfeger den neuen Eigentümer mit Anschrift mitteilen.",
  grundbesitzabgaben:
    "Der Stadt (Steueramt) den Wechsel melden; Grundsteuer, Müll und Abwasser laufen ab dem Folgejahr auf den neuen Eigentümer.",
  grundsteuer_anteilig:
    "Grundsteuer des laufenden Jahres anteilig zum Stichtag mit der Gegenseite abrechnen — über die Nachberechnung.",
  mieter_informieren:
    "Mieter schriftlich über den Eigentümerwechsel informieren: ab wann, an wen die Miete geht, neue Bankverbindung, Ansprechpartner.",
  mietvertraege_kautionen:
    "Original-Mietverträge und Kautionen (Sparbuch, Bürgschaft, Überweisung) vom Verkäufer übernehmen und die Übergabe bestätigen lassen.",
  kautionen_uebergeben:
    "Kautionen samt Nachweis an den Käufer übergeben bzw. überweisen und die Übergabe quittieren lassen.",
  allgemeinstrom:
    "Den Stromvertrag fürs Treppenhaus/Allgemeinflächen mit Zählerstand um- bzw. abmelden.",
  muell:
    "Müllabfuhr bei der Stadt bzw. dem Entsorger auf uns um- oder abmelden, Tonnengrößen prüfen.",
  wartungsvertraege:
    "Laufende Verträge (Heizung, Aufzug, Rauchmelder, Hausmeister, Reinigung) sammeln, prüfen und übernehmen oder kündigen.",
  mietverwaltung:
    "Entscheiden, ob eine Mietverwaltung beauftragt wird; falls ja, Vertrag schließen und Unterlagen übergeben.",
};
