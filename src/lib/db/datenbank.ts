export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ablage_regeln: {
        Row: {
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string
          id: string
          merkmal: string
          merkmal_art: string
          ordner_id: string | null
          ordner_pfad: string
          treffer: number
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id: string
          id?: string
          merkmal: string
          merkmal_art: string
          ordner_id?: string | null
          ordner_pfad: string
          treffer?: number
        }
        Update: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string
          id?: string
          merkmal?: string
          merkmal_art?: string
          ordner_id?: string | null
          ordner_pfad?: string
          treffer?: number
        }
        Relationships: [
          {
            foreignKeyName: "ablage_regeln_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ablage_regeln_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ablage_regeln_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
        ]
      }
      aktivitaeten: {
        Row: {
          archiviert_am: string | null
          art: string
          erstellt_am: string
          erstellt_von: string | null
          extern_id: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kontakt_ids: string[]
          mail: Json | null
          objekt_id: string | null
          quelle: string | null
          stufe: string | null
          telefonat: Json | null
          termin: Json | null
          text: string
          verfasser: string | null
          von_hand: boolean | null
          zeitpunkt: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art: string
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kontakt_ids?: string[]
          mail?: Json | null
          objekt_id?: string | null
          quelle?: string | null
          stufe?: string | null
          telefonat?: Json | null
          termin?: Json | null
          text?: string
          verfasser?: string | null
          von_hand?: boolean | null
          zeitpunkt?: string
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kontakt_ids?: string[]
          mail?: Json | null
          objekt_id?: string | null
          quelle?: string | null
          stufe?: string | null
          telefonat?: Json | null
          termin?: Json | null
          text?: string
          verfasser?: string | null
          von_hand?: boolean | null
          zeitpunkt?: string
        }
        Relationships: [
          {
            foreignKeyName: "aktivitaeten_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aktivitaeten_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aktivitaeten_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      angebote: {
        Row: {
          archiviert_am: string | null
          art: string
          datum: string
          ergebnis: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          notiz: string | null
          objekt_id: string
          preis: number
          quelle: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art: string
          datum: string
          ergebnis?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          notiz?: string | null
          objekt_id: string
          preis: number
          quelle?: string | null
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          datum?: string
          ergebnis?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          notiz?: string | null
          objekt_id?: string
          preis?: number
          quelle?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "angebote_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebote_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebote_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      angebotseingang: {
        Row: {
          absender: string | null
          absender_email: string | null
          archiviert_am: string | null
          aufgabe_id: string | null
          breite: number | null
          eingang_am: string
          eingang_erledigt_am: string | null
          eingang_status: string
          erstellt_am: string
          erstellt_von: string | null
          expose_name: string | null
          flaeche: number | null
          geaendert_am: string
          geaendert_von: string | null
          gebaeude_id: string | null
          gesichtet_am: string | null
          grund: string | null
          id: string
          kontakt_id: string | null
          laenge: number | null
          mailtext: string | null
          objekt_id: string | null
          objektart: string | null
          plz: string
          preis: number | null
          preis_qm: number | null
          quelle: string
          stadt: string
          stadtteil: string | null
          status: string
          strasse: string
          zimmer: number | null
        }
        ComputedFields: never
        Insert: {
          absender?: string | null
          absender_email?: string | null
          archiviert_am?: string | null
          aufgabe_id?: string | null
          breite?: number | null
          eingang_am?: string
          eingang_erledigt_am?: string | null
          eingang_status?: string
          erstellt_am?: string
          erstellt_von?: string | null
          expose_name?: string | null
          flaeche?: number | null
          geaendert_am?: string
          geaendert_von?: string | null
          gebaeude_id?: string | null
          gesichtet_am?: string | null
          grund?: string | null
          id?: string
          kontakt_id?: string | null
          laenge?: number | null
          mailtext?: string | null
          objekt_id?: string | null
          objektart?: string | null
          plz?: string
          preis?: number | null
          preis_qm?: never
          quelle?: string
          stadt?: string
          stadtteil?: string | null
          status?: string
          strasse: string
          zimmer?: number | null
        }
        Update: {
          absender?: string | null
          absender_email?: string | null
          archiviert_am?: string | null
          aufgabe_id?: string | null
          breite?: number | null
          eingang_am?: string
          eingang_erledigt_am?: string | null
          eingang_status?: string
          erstellt_am?: string
          erstellt_von?: string | null
          expose_name?: string | null
          flaeche?: number | null
          geaendert_am?: string
          geaendert_von?: string | null
          gebaeude_id?: string | null
          gesichtet_am?: string | null
          grund?: string | null
          id?: string
          kontakt_id?: string | null
          laenge?: number | null
          mailtext?: string | null
          objekt_id?: string | null
          objektart?: string | null
          plz?: string
          preis?: number | null
          preis_qm?: never
          quelle?: string
          stadt?: string
          stadtteil?: string | null
          status?: string
          strasse?: string
          zimmer?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "angebotseingang_aufgabe_id_fkey"
            columns: ["aufgabe_id"]
            isOneToOne: false
            referencedRelation: "aufgaben"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebotseingang_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebotseingang_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebotseingang_gebaeude_id_fkey"
            columns: ["gebaeude_id"]
            isOneToOne: false
            referencedRelation: "gebaeude"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebotseingang_kontakt_id_fkey"
            columns: ["kontakt_id"]
            isOneToOne: false
            referencedRelation: "kontakte"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "angebotseingang_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      aufgaben: {
        Row: {
          antwort: string | null
          antworten: string[] | null
          archiviert_am: string | null
          art: string
          beantwortet_am: string | null
          beantwortet_von: string | null
          beginn: string | null
          bereich: string | null
          beschreibung: string | null
          besitzer_id: string | null
          bezug_aufgabe_id: string | null
          bezug_mail_id: string | null
          bezug_titel: string | null
          checkliste: NonNullable<Json>
          dringlichkeit: string
          ende: string | null
          erledigt_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          faellig_am: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string | null
          gestellt_von: string | null
          id: string
          kartentyp: string | null
          minuten: number | null
          objekt_id: string | null
          privat: boolean
          quelle_art: string
          quelle_id: string | null
          status: string
          titel: string
          verlauf: NonNullable<Json>
          zugewiesen_an: string | null
          zustaendig: string
        }
        ComputedFields: never
        Insert: {
          antwort?: string | null
          antworten?: string[] | null
          archiviert_am?: string | null
          art?: string
          beantwortet_am?: string | null
          beantwortet_von?: string | null
          beginn?: string | null
          bereich?: string | null
          beschreibung?: string | null
          besitzer_id?: string | null
          bezug_aufgabe_id?: string | null
          bezug_mail_id?: string | null
          bezug_titel?: string | null
          checkliste?: NonNullable<Json>
          dringlichkeit?: string
          ende?: string | null
          erledigt_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          faellig_am?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          gestellt_von?: string | null
          id?: string
          kartentyp?: string | null
          minuten?: number | null
          objekt_id?: string | null
          privat?: boolean
          quelle_art?: string
          quelle_id?: string | null
          status?: string
          titel: string
          verlauf?: NonNullable<Json>
          zugewiesen_an?: string | null
          zustaendig?: string
        }
        Update: {
          antwort?: string | null
          antworten?: string[] | null
          archiviert_am?: string | null
          art?: string
          beantwortet_am?: string | null
          beantwortet_von?: string | null
          beginn?: string | null
          bereich?: string | null
          beschreibung?: string | null
          besitzer_id?: string | null
          bezug_aufgabe_id?: string | null
          bezug_mail_id?: string | null
          bezug_titel?: string | null
          checkliste?: NonNullable<Json>
          dringlichkeit?: string
          ende?: string | null
          erledigt_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          faellig_am?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          gestellt_von?: string | null
          id?: string
          kartentyp?: string | null
          minuten?: number | null
          objekt_id?: string | null
          privat?: boolean
          quelle_art?: string
          quelle_id?: string | null
          status?: string
          titel?: string
          verlauf?: NonNullable<Json>
          zugewiesen_an?: string | null
          zustaendig?: string
        }
        Relationships: [
          {
            foreignKeyName: "aufgaben_beantwortet_von_fkey"
            columns: ["beantwortet_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_bezug_aufgabe_id_fkey"
            columns: ["bezug_aufgabe_id"]
            isOneToOne: false
            referencedRelation: "aufgaben"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_bezug_mail_id_fkey"
            columns: ["bezug_mail_id"]
            isOneToOne: false
            referencedRelation: "posteingang_mails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aufgaben_zugewiesen_an_fkey"
            columns: ["zugewiesen_an"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      briefkasten: {
        Row: {
          absender: string | null
          archiv_datei_id: string | null
          archiviert_am: string | null
          dateiname: string
          dateityp: string
          drive_datei_id: string | null
          eingang_am: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string | null
          groesse_kb: number
          herkunft: string
          id: string
          karte_id: string | null
          pruefsumme: string | null
          seiten: number | null
          speicherpfad: string
          volltext: string | null
        }
        ComputedFields: never
        Insert: {
          absender?: string | null
          archiv_datei_id?: string | null
          archiviert_am?: string | null
          dateiname: string
          dateityp?: string
          drive_datei_id?: string | null
          eingang_am?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          groesse_kb?: number
          herkunft?: string
          id?: string
          karte_id?: string | null
          pruefsumme?: string | null
          seiten?: number | null
          speicherpfad: string
          volltext?: string | null
        }
        Update: {
          absender?: string | null
          archiv_datei_id?: string | null
          archiviert_am?: string | null
          dateiname?: string
          dateityp?: string
          drive_datei_id?: string | null
          eingang_am?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          groesse_kb?: number
          herkunft?: string
          id?: string
          karte_id?: string | null
          pruefsumme?: string | null
          seiten?: number | null
          speicherpfad?: string
          volltext?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "briefkasten_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "briefkasten_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "briefkasten_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
        ]
      }
      briefkasten_ereignisse: {
        Row: {
          archiviert_am: string | null
          art: string
          briefkasten_id: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          link: string | null
          verbleib: string | null
          wert: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art: string
          briefkasten_id: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          link?: string | null
          verbleib?: string | null
          wert?: string | null
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          briefkasten_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          link?: string | null
          verbleib?: string | null
          wert?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "briefkasten_ereignisse_briefkasten_id_fkey"
            columns: ["briefkasten_id"]
            isOneToOne: false
            referencedRelation: "briefkasten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "briefkasten_ereignisse_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "briefkasten_ereignisse_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      dokumente: {
        Row: {
          archiviert_am: string | null
          checklistenpunkt: string | null
          drive_link: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          extern_id: string | null
          geaendert_am: string
          geaendert_von: string | null
          groesse_kb: number | null
          herkunft: string
          hochgeladen_am: string
          id: string
          name: string
          objekt_id: string
          ordner: string
          speicherpfad: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          checklistenpunkt?: string | null
          drive_link?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          groesse_kb?: number | null
          herkunft?: string
          hochgeladen_am?: string
          id?: string
          name: string
          objekt_id: string
          ordner?: string
          speicherpfad?: string | null
        }
        Update: {
          archiviert_am?: string | null
          checklistenpunkt?: string | null
          drive_link?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          groesse_kb?: number | null
          herkunft?: string
          hochgeladen_am?: string
          id?: string
          name?: string
          objekt_id?: string
          ordner?: string
          speicherpfad?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dokumente_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dokumente_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dokumente_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dokumente_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_laeufe: {
        Row: {
          archiviert_am: string | null
          ausgeloest: string
          beendet_am: string | null
          details: NonNullable<Json>
          erstellt_am: string
          erstellt_von: string | null
          fehler: string | null
          geaendert_am: string
          geaendert_von: string | null
          gestartet_am: string
          id: string
          neu: number
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          ausgeloest: string
          beendet_am?: string | null
          details?: NonNullable<Json>
          erstellt_am?: string
          erstellt_von?: string | null
          fehler?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gestartet_am?: string
          id?: string
          neu?: number
        }
        Update: {
          archiviert_am?: string | null
          ausgeloest?: string
          beendet_am?: string | null
          details?: NonNullable<Json>
          erstellt_am?: string
          erstellt_von?: string | null
          fehler?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gestartet_am?: string
          id?: string
          neu?: number
        }
        Relationships: [
          {
            foreignKeyName: "drive_laeufe_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drive_laeufe_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      einheiten: {
        Row: {
          abstellraum_nr: string | null
          archiviert_am: string | null
          bezeichnung: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          geschoss: string
          haus: string | null
          id: string
          kaeufer: string | null
          kaeufer_kontakt: string | null
          kaltmiete: number | null
          nkm_ist: number | null
          nkm_neu: number | null
          nutzung: string | null
          objekt_id: string
          sanierung: number | null
          status: string
          stellplatz_nr: string | null
          uebergabe_am: string | null
          verkaufspreis: number | null
          verkaufspreis_ist: number | null
          verkaufsstatus: string
          verkauft_am: string | null
          vk_qm: number | null
          wohnflaeche: number | null
          wohnungs_nr: string | null
          zimmer: number | null
        }
        ComputedFields: never
        Insert: {
          abstellraum_nr?: string | null
          archiviert_am?: string | null
          bezeichnung?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geschoss?: string
          haus?: string | null
          id?: string
          kaeufer?: string | null
          kaeufer_kontakt?: string | null
          kaltmiete?: number | null
          nkm_ist?: number | null
          nkm_neu?: number | null
          nutzung?: string | null
          objekt_id: string
          sanierung?: number | null
          status?: string
          stellplatz_nr?: string | null
          uebergabe_am?: string | null
          verkaufspreis?: number | null
          verkaufspreis_ist?: number | null
          verkaufsstatus?: string
          verkauft_am?: string | null
          vk_qm?: number | null
          wohnflaeche?: number | null
          wohnungs_nr?: string | null
          zimmer?: number | null
        }
        Update: {
          abstellraum_nr?: string | null
          archiviert_am?: string | null
          bezeichnung?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geschoss?: string
          haus?: string | null
          id?: string
          kaeufer?: string | null
          kaeufer_kontakt?: string | null
          kaltmiete?: number | null
          nkm_ist?: number | null
          nkm_neu?: number | null
          nutzung?: string | null
          objekt_id?: string
          sanierung?: number | null
          status?: string
          stellplatz_nr?: string | null
          uebergabe_am?: string | null
          verkaufspreis?: number | null
          verkaufspreis_ist?: number | null
          verkaufsstatus?: string
          verkauft_am?: string | null
          vk_qm?: number | null
          wohnflaeche?: number | null
          wohnungs_nr?: string | null
          zimmer?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "einheiten_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "einheiten_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "einheiten_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      einstellungen: {
        Row: {
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          schluessel: string
          wert: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          schluessel: string
          wert?: NonNullable<Json>
        }
        Update: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          schluessel?: string
          wert?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "einstellungen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "einstellungen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      garantie_zimmer: {
        Row: {
          archiviert_am: string | null
          bezeichnung: string
          erstellt_am: string
          erstellt_von: string | null
          flaeche: number | null
          garantie_id: string
          geaendert_am: string
          geaendert_von: string | null
          id: string
          miete: number
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          bezeichnung?: string
          erstellt_am?: string
          erstellt_von?: string | null
          flaeche?: number | null
          garantie_id: string
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          miete?: number
        }
        Update: {
          archiviert_am?: string | null
          bezeichnung?: string
          erstellt_am?: string
          erstellt_von?: string | null
          flaeche?: number | null
          garantie_id?: string
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          miete?: number
        }
        Relationships: [
          {
            foreignKeyName: "garantie_zimmer_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garantie_zimmer_garantie_id_fkey"
            columns: ["garantie_id"]
            isOneToOne: false
            referencedRelation: "mietgarantien"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garantie_zimmer_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      gebaeude: {
        Row: {
          archiviert_am: string | null
          breite: number
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          infostufe: string
          ist_weg: boolean
          laenge: number
          notiz: string | null
          plz: string
          stadt: string
          stadtteil: string
          strasse: string
          umriss: Json | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          breite: number
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          infostufe?: string
          ist_weg?: boolean
          laenge: number
          notiz?: string | null
          plz?: string
          stadt?: string
          stadtteil?: string
          strasse: string
          umriss?: Json | null
        }
        Update: {
          archiviert_am?: string | null
          breite?: number
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          infostufe?: string
          ist_weg?: boolean
          laenge?: number
          notiz?: string | null
          plz?: string
          stadt?: string
          stadtteil?: string
          strasse?: string
          umriss?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "gebaeude_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gebaeude_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      gedanken: {
        Row: {
          archiviert_am: string | null
          aufgabe_id: string | null
          besitzer_id: string
          eingang_erledigt_am: string | null
          eingang_status: string
          erstellt_am: string
          erstellt_von: string | null
          extern_id: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          ki_vorschlag: string | null
          quelle: string
          sortiert_am: string | null
          text: string
          verweis_id: string | null
          ziel: string | null
          zustaendig: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          aufgabe_id?: string | null
          besitzer_id?: string
          eingang_erledigt_am?: string | null
          eingang_status?: string
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          ki_vorschlag?: string | null
          quelle?: string
          sortiert_am?: string | null
          text: string
          verweis_id?: string | null
          ziel?: string | null
          zustaendig?: string
        }
        Update: {
          archiviert_am?: string | null
          aufgabe_id?: string | null
          besitzer_id?: string
          eingang_erledigt_am?: string | null
          eingang_status?: string
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          ki_vorschlag?: string | null
          quelle?: string
          sortiert_am?: string | null
          text?: string
          verweis_id?: string | null
          ziel?: string | null
          zustaendig?: string
        }
        Relationships: [
          {
            foreignKeyName: "gedanken_aufgabe_id_fkey"
            columns: ["aufgabe_id"]
            isOneToOne: false
            referencedRelation: "aufgaben"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gedanken_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gedanken_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gedanken_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      gesellschaft_unterlagen: {
        Row: {
          archiviert_am: string | null
          art: string
          datei_name: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string
          gueltig_bis: string | null
          id: string
          speicherpfad: string | null
          stand_am: string | null
          titel: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art?: string
          datei_name?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id: string
          gueltig_bis?: string | null
          id?: string
          speicherpfad?: string | null
          stand_am?: string | null
          titel?: string
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          datei_name?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string
          gueltig_bis?: string | null
          id?: string
          speicherpfad?: string | null
          stand_am?: string | null
          titel?: string
        }
        Relationships: [
          {
            foreignKeyName: "gesellschaft_unterlagen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gesellschaft_unterlagen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gesellschaft_unterlagen_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
        ]
      }
      gesellschaften: {
        Row: {
          aktiv: boolean
          archiv_ordner_id: string | null
          archiviert_am: string | null
          belegordner_id: string | null
          drive_ordner_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          farbe: string
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kuerzel: string
          name: string
          posteingang_ordner_id: string | null
          projekte_ordner_id: string | null
          qonto_beleg_email: string | null
          reihenfolge: number
        }
        ComputedFields: never
        Insert: {
          aktiv?: boolean
          archiv_ordner_id?: string | null
          archiviert_am?: string | null
          belegordner_id?: string | null
          drive_ordner_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          farbe?: string
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kuerzel: string
          name: string
          posteingang_ordner_id?: string | null
          projekte_ordner_id?: string | null
          qonto_beleg_email?: string | null
          reihenfolge?: number
        }
        Update: {
          aktiv?: boolean
          archiv_ordner_id?: string | null
          archiviert_am?: string | null
          belegordner_id?: string | null
          drive_ordner_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          farbe?: string
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kuerzel?: string
          name?: string
          posteingang_ordner_id?: string | null
          projekte_ordner_id?: string | null
          qonto_beleg_email?: string | null
          reihenfolge?: number
        }
        Relationships: [
          {
            foreignKeyName: "gesellschaften_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gesellschaften_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      ideen: {
        Row: {
          archiviert_am: string | null
          besitzer_id: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          besitzer_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          text: string
        }
        Update: {
          archiviert_am?: string | null
          besitzer_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "ideen_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      kalkulation_staende: {
        Row: {
          archiviert_am: string | null
          art: string
          daten: NonNullable<Json>
          eingefroren_am: string | null
          eingefroren_von: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          objekt_id: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art: string
          daten?: NonNullable<Json>
          eingefroren_am?: string | null
          eingefroren_von?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          objekt_id: string
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          daten?: NonNullable<Json>
          eingefroren_am?: string | null
          eingefroren_von?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          objekt_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kalkulation_staende_eingefroren_von_fkey"
            columns: ["eingefroren_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kalkulation_staende_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kalkulation_staende_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kalkulation_staende_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      kontakt_notizen: {
        Row: {
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kontakt_id: string
          text: string
          verfasser: string | null
          zeitpunkt: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kontakt_id: string
          text: string
          verfasser?: string | null
          zeitpunkt?: string
        }
        Update: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kontakt_id?: string
          text?: string
          verfasser?: string | null
          zeitpunkt?: string
        }
        Relationships: [
          {
            foreignKeyName: "kontakt_notizen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kontakt_notizen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kontakt_notizen_kontakt_id_fkey"
            columns: ["kontakt_id"]
            isOneToOne: false
            referencedRelation: "kontakte"
            referencedColumns: ["id"]
          },
        ]
      }
      kontakte: {
        Row: {
          angabe_am: string | null
          anrede: string | null
          anschrift: string | null
          archiviert_am: string | null
          du_sie: string
          einwilligung_am: string | null
          einwilligung_mailing: boolean
          einwilligung_quelle: string | null
          email: string | null
          erstellt_am: string
          erstellt_von: string | null
          extern_id: string | null
          firma: string | null
          geaendert_am: string
          geaendert_von: string | null
          herkunft: string
          id: string
          kategorien: string[]
          kontakt_nicht_gewuenscht: boolean
          letzter_kontakt: string | null
          mobil: string | null
          nachname: string | null
          name: string
          name_pruefen: boolean
          ort: string | null
          quelle: string | null
          status: string
          telefon: string | null
          titel: string | null
          typ: string
          vorname: string | null
        }
        ComputedFields: never
        Insert: {
          angabe_am?: string | null
          anrede?: string | null
          anschrift?: string | null
          archiviert_am?: string | null
          du_sie?: string
          einwilligung_am?: string | null
          einwilligung_mailing?: boolean
          einwilligung_quelle?: string | null
          email?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          firma?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          herkunft?: string
          id?: string
          kategorien?: string[]
          kontakt_nicht_gewuenscht?: boolean
          letzter_kontakt?: string | null
          mobil?: string | null
          nachname?: string | null
          name?: string
          name_pruefen?: boolean
          ort?: string | null
          quelle?: string | null
          status?: string
          telefon?: string | null
          titel?: string | null
          typ?: string
          vorname?: string | null
        }
        Update: {
          angabe_am?: string | null
          anrede?: string | null
          anschrift?: string | null
          archiviert_am?: string | null
          du_sie?: string
          einwilligung_am?: string | null
          einwilligung_mailing?: boolean
          einwilligung_quelle?: string | null
          email?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          firma?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          herkunft?: string
          id?: string
          kategorien?: string[]
          kontakt_nicht_gewuenscht?: boolean
          letzter_kontakt?: string | null
          mobil?: string | null
          nachname?: string | null
          name?: string
          name_pruefen?: boolean
          ort?: string | null
          quelle?: string | null
          status?: string
          telefon?: string | null
          titel?: string | null
          typ?: string
          vorname?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kontakte_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kontakte_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      kontaktkategorien: {
        Row: {
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gruppe: string
          id: string
          reihenfolge: number
          titel: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gruppe: string
          id?: string
          reihenfolge?: number
          titel: string
        }
        Update: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gruppe?: string
          id?: string
          reihenfolge?: number
          titel?: string
        }
        Relationships: [
          {
            foreignKeyName: "kontaktkategorien_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kontaktkategorien_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      kosten_buchungen: {
        Row: {
          archiviert_am: string | null
          beleg_link: string | null
          betrag: number
          datum: string
          empfaenger: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string | null
          herkunft: string
          id: string
          kalk_position: string | null
          kostenstelle: string | null
          objekt_id: string | null
          qonto_id: string | null
          verwendungszweck: string | null
          zugeordnet_am: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          beleg_link?: string | null
          betrag: number
          datum: string
          empfaenger?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          herkunft?: string
          id?: string
          kalk_position?: string | null
          kostenstelle?: string | null
          objekt_id?: string | null
          qonto_id?: string | null
          verwendungszweck?: string | null
          zugeordnet_am?: string | null
        }
        Update: {
          archiviert_am?: string | null
          beleg_link?: string | null
          betrag?: number
          datum?: string
          empfaenger?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          herkunft?: string
          id?: string
          kalk_position?: string | null
          kostenstelle?: string | null
          objekt_id?: string | null
          qonto_id?: string | null
          verwendungszweck?: string | null
          zugeordnet_am?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kosten_buchungen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kosten_buchungen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kosten_buchungen_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kosten_buchungen_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      kosten_regeln: {
        Row: {
          archiviert_am: string | null
          empfaenger_muster: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kalk_position: string
          treffer: number
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          empfaenger_muster: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kalk_position: string
          treffer?: number
        }
        Update: {
          archiviert_am?: string | null
          empfaenger_muster?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kalk_position?: string
          treffer?: number
        }
        Relationships: [
          {
            foreignKeyName: "kosten_regeln_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kosten_regeln_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      mieter: {
        Row: {
          archiviert_am: string | null
          auszug_am: string | null
          beruf: string | null
          einzug_am: string | null
          email: string | null
          erstellt_am: string
          erstellt_von: string | null
          garantie_id: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          miete: number | null
          name: string
          notiz: string | null
          quelle: string
          status: string
          telefon: string | null
          vertrag: Json | null
          zimmer_id: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          auszug_am?: string | null
          beruf?: string | null
          einzug_am?: string | null
          email?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          garantie_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          miete?: number | null
          name: string
          notiz?: string | null
          quelle?: string
          status?: string
          telefon?: string | null
          vertrag?: Json | null
          zimmer_id?: string | null
        }
        Update: {
          archiviert_am?: string | null
          auszug_am?: string | null
          beruf?: string | null
          einzug_am?: string | null
          email?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          garantie_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          miete?: number | null
          name?: string
          notiz?: string | null
          quelle?: string
          status?: string
          telefon?: string | null
          vertrag?: Json | null
          zimmer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mieter_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mieter_garantie_id_fkey"
            columns: ["garantie_id"]
            isOneToOne: false
            referencedRelation: "mietgarantien"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mieter_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mieter_zimmer_id_fkey"
            columns: ["zimmer_id"]
            isOneToOne: false
            referencedRelation: "garantie_zimmer"
            referencedColumns: ["id"]
          },
        ]
      }
      mieter_vertraulich: {
        Row: {
          arbeitgeber: string | null
          archiviert_am: string | null
          buerge: Json | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          geburtsdatum: string | null
          id: string
          mieter_id: string
          nettoeinkommen: number | null
          unterlagen: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          arbeitgeber?: string | null
          archiviert_am?: string | null
          buerge?: Json | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geburtsdatum?: string | null
          id?: string
          mieter_id: string
          nettoeinkommen?: number | null
          unterlagen?: NonNullable<Json>
        }
        Update: {
          arbeitgeber?: string | null
          archiviert_am?: string | null
          buerge?: Json | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geburtsdatum?: string | null
          id?: string
          mieter_id?: string
          nettoeinkommen?: number | null
          unterlagen?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "mieter_vertraulich_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mieter_vertraulich_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mieter_vertraulich_mieter_id_fkey"
            columns: ["mieter_id"]
            isOneToOne: true
            referencedRelation: "mieter"
            referencedColumns: ["id"]
          },
        ]
      }
      mietgarantien: {
        Row: {
          adresse: string
          archiviert_am: string | null
          art: string
          beginn: string
          einheit_id: string | null
          einheit_titel: string
          erstellt_am: string
          erstellt_von: string | null
          garantiemiete: number
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kaeufer: string
          kaeufer_kontakt: string | null
          laufzeit_monate: number
          notiz: string | null
          objekt_id: string | null
          sollmiete: number | null
          verkaufspreis: number | null
          verkauft_am: string | null
        }
        ComputedFields: never
        Insert: {
          adresse?: string
          archiviert_am?: string | null
          art: string
          beginn: string
          einheit_id?: string | null
          einheit_titel?: string
          erstellt_am?: string
          erstellt_von?: string | null
          garantiemiete: number
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kaeufer?: string
          kaeufer_kontakt?: string | null
          laufzeit_monate: number
          notiz?: string | null
          objekt_id?: string | null
          sollmiete?: number | null
          verkaufspreis?: number | null
          verkauft_am?: string | null
        }
        Update: {
          adresse?: string
          archiviert_am?: string | null
          art?: string
          beginn?: string
          einheit_id?: string | null
          einheit_titel?: string
          erstellt_am?: string
          erstellt_von?: string | null
          garantiemiete?: number
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kaeufer?: string
          kaeufer_kontakt?: string | null
          laufzeit_monate?: number
          notiz?: string | null
          objekt_id?: string | null
          sollmiete?: number | null
          verkaufspreis?: number | null
          verkauft_am?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mietgarantien_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mietgarantien_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mietgarantien_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mietgarantien_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      nachberechnung: {
        Row: {
          abgerechnet_am: string | null
          archiviert_am: string | null
          art: string
          beleg_dokument_id: string | null
          beleg_name: string | null
          betrag: number | null
          bis: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          extern_id: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          manuell_revest: number | null
          objekt_id: string
          platzhalter: boolean
          seite: string
          status: string
          titel: string | null
          von: string | null
          zahlungseingang: string | null
        }
        ComputedFields: never
        Insert: {
          abgerechnet_am?: string | null
          archiviert_am?: string | null
          art: string
          beleg_dokument_id?: string | null
          beleg_name?: string | null
          betrag?: number | null
          bis?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          manuell_revest?: number | null
          objekt_id: string
          platzhalter?: boolean
          seite: string
          status?: string
          titel?: string | null
          von?: string | null
          zahlungseingang?: string | null
        }
        Update: {
          abgerechnet_am?: string | null
          archiviert_am?: string | null
          art?: string
          beleg_dokument_id?: string | null
          beleg_name?: string | null
          betrag?: number | null
          bis?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          manuell_revest?: number | null
          objekt_id?: string
          platzhalter?: boolean
          seite?: string
          status?: string
          titel?: string | null
          von?: string | null
          zahlungseingang?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nachberechnung_beleg_dokument_id_fkey"
            columns: ["beleg_dokument_id"]
            isOneToOne: false
            referencedRelation: "dokumente"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nachberechnung_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nachberechnung_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nachberechnung_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nachberechnung_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      objekt_geheim: {
        Row: {
          archiviert_am: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          objekt_id: string
          schluesselbox_code: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          objekt_id: string
          schluesselbox_code?: string | null
        }
        Update: {
          archiviert_am?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          objekt_id?: string
          schluesselbox_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "objekt_geheim_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_geheim_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_geheim_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_geheim_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      objekt_kontakte: {
        Row: {
          archiviert_am: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kontakt_id: string
          notiz: string | null
          objekt_id: string
          rolle: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kontakt_id: string
          notiz?: string | null
          objekt_id: string
          rolle: string
        }
        Update: {
          archiviert_am?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kontakt_id?: string
          notiz?: string | null
          objekt_id?: string
          rolle?: string
        }
        Relationships: [
          {
            foreignKeyName: "objekt_kontakte_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_kontakte_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_kontakte_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_kontakte_kontakt_id_fkey"
            columns: ["kontakt_id"]
            isOneToOne: false
            referencedRelation: "kontakte"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekt_kontakte_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      objekte: {
        Row: {
          absagegrund: string | null
          absagegrund_art: string | null
          abschluss: Json | null
          angekauft_am: string | null
          ankaufslimit: number | null
          anzahl_einheiten: number | null
          archiviert_am: string | null
          aufteilung: Json | null
          baujahr: number | null
          besitzuebergang_am: string | null
          bezeichnung: string | null
          bilder: string[]
          breite: number
          bundesland: string
          datenraum: Json | null
          denkmalschutz: boolean
          drive_ordner_url: string | null
          energiekennwert: number | null
          energieklasse: string | null
          erbbaurecht: boolean
          erstellt_am: string
          erstellt_von: string | null
          etage: string | null
          extern_id: string | null
          frist_bis: string | null
          geaendert_am: string
          geaendert_von: string | null
          gebaeude_id: string | null
          gesellschaft: string | null
          gesellschaft_id: string | null
          gewerbeflaeche: number | null
          grundstuecksflaeche: number | null
          hausgeld: number | null
          herkunft: string
          id: string
          infos: Json | null
          instandhaltungsruecklage: number | null
          jahres_nettokaltmiete: number | null
          kalkulation_etw: Json | null
          kalkulation_mfh: Json | null
          kaufpreis: number | null
          kuerzel: string | null
          kurznotiz: string | null
          laenge: number
          letzte_sanierung: number | null
          maklerprovision: number | null
          nachberechnung_stichtage: Json | null
          nachkalkulation: Json | null
          naechster_schritt: string | null
          naechster_schritt_am: string | null
          nicht_umlagefaehig: number | null
          notiz: string | null
          objektart: string
          paket: boolean
          plz: string
          positionen_abgeschlossen: NonNullable<Json>
          potenzial_miete: number | null
          pruefung: Json | null
          quelle: string | null
          rueckabwicklung: Json | null
          stadt: string
          stadtteil: string
          stellplatz: string | null
          strasse: string
          stufe: string
          teilung: Json | null
          uebergabe_ankauf: Json | null
          uebergabe_vorlage: Json | null
          umriss: Json | null
          verkaufsart: string | null
          verkaufsplan: Json | null
          vertriebsweg: string | null
          wg_zimmer: number | null
          wiedervorlage_am: string | null
          wohnflaeche: number | null
          zimmer: number | null
          zustand: string
        }
        ComputedFields: never
        Insert: {
          absagegrund?: string | null
          absagegrund_art?: string | null
          abschluss?: Json | null
          angekauft_am?: string | null
          ankaufslimit?: number | null
          anzahl_einheiten?: number | null
          archiviert_am?: string | null
          aufteilung?: Json | null
          baujahr?: number | null
          besitzuebergang_am?: string | null
          bezeichnung?: string | null
          bilder?: string[]
          breite: number
          bundesland?: string
          datenraum?: Json | null
          denkmalschutz?: boolean
          drive_ordner_url?: string | null
          energiekennwert?: number | null
          energieklasse?: string | null
          erbbaurecht?: boolean
          erstellt_am?: string
          erstellt_von?: string | null
          etage?: string | null
          extern_id?: string | null
          frist_bis?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gebaeude_id?: string | null
          gesellschaft?: string | null
          gesellschaft_id?: string | null
          gewerbeflaeche?: number | null
          grundstuecksflaeche?: number | null
          hausgeld?: number | null
          herkunft?: string
          id?: string
          infos?: Json | null
          instandhaltungsruecklage?: number | null
          jahres_nettokaltmiete?: number | null
          kalkulation_etw?: Json | null
          kalkulation_mfh?: Json | null
          kaufpreis?: number | null
          kuerzel?: string | null
          kurznotiz?: string | null
          laenge: number
          letzte_sanierung?: number | null
          maklerprovision?: number | null
          nachberechnung_stichtage?: Json | null
          nachkalkulation?: Json | null
          naechster_schritt?: string | null
          naechster_schritt_am?: string | null
          nicht_umlagefaehig?: number | null
          notiz?: string | null
          objektart: string
          paket?: boolean
          plz?: string
          positionen_abgeschlossen?: NonNullable<Json>
          potenzial_miete?: number | null
          pruefung?: Json | null
          quelle?: string | null
          rueckabwicklung?: Json | null
          stadt?: string
          stadtteil?: string
          stellplatz?: string | null
          strasse: string
          stufe?: string
          teilung?: Json | null
          uebergabe_ankauf?: Json | null
          uebergabe_vorlage?: Json | null
          umriss?: Json | null
          verkaufsart?: string | null
          verkaufsplan?: Json | null
          vertriebsweg?: string | null
          wg_zimmer?: number | null
          wiedervorlage_am?: string | null
          wohnflaeche?: number | null
          zimmer?: number | null
          zustand?: string
        }
        Update: {
          absagegrund?: string | null
          absagegrund_art?: string | null
          abschluss?: Json | null
          angekauft_am?: string | null
          ankaufslimit?: number | null
          anzahl_einheiten?: number | null
          archiviert_am?: string | null
          aufteilung?: Json | null
          baujahr?: number | null
          besitzuebergang_am?: string | null
          bezeichnung?: string | null
          bilder?: string[]
          breite?: number
          bundesland?: string
          datenraum?: Json | null
          denkmalschutz?: boolean
          drive_ordner_url?: string | null
          energiekennwert?: number | null
          energieklasse?: string | null
          erbbaurecht?: boolean
          erstellt_am?: string
          erstellt_von?: string | null
          etage?: string | null
          extern_id?: string | null
          frist_bis?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gebaeude_id?: string | null
          gesellschaft?: string | null
          gesellschaft_id?: string | null
          gewerbeflaeche?: number | null
          grundstuecksflaeche?: number | null
          hausgeld?: number | null
          herkunft?: string
          id?: string
          infos?: Json | null
          instandhaltungsruecklage?: number | null
          jahres_nettokaltmiete?: number | null
          kalkulation_etw?: Json | null
          kalkulation_mfh?: Json | null
          kaufpreis?: number | null
          kuerzel?: string | null
          kurznotiz?: string | null
          laenge?: number
          letzte_sanierung?: number | null
          maklerprovision?: number | null
          nachberechnung_stichtage?: Json | null
          nachkalkulation?: Json | null
          naechster_schritt?: string | null
          naechster_schritt_am?: string | null
          nicht_umlagefaehig?: number | null
          notiz?: string | null
          objektart?: string
          paket?: boolean
          plz?: string
          positionen_abgeschlossen?: NonNullable<Json>
          potenzial_miete?: number | null
          pruefung?: Json | null
          quelle?: string | null
          rueckabwicklung?: Json | null
          stadt?: string
          stadtteil?: string
          stellplatz?: string | null
          strasse?: string
          stufe?: string
          teilung?: Json | null
          uebergabe_ankauf?: Json | null
          uebergabe_vorlage?: Json | null
          umriss?: Json | null
          verkaufsart?: string | null
          verkaufsplan?: Json | null
          vertriebsweg?: string | null
          wg_zimmer?: number | null
          wiedervorlage_am?: string | null
          wohnflaeche?: number | null
          zimmer?: number | null
          zustand?: string
        }
        Relationships: [
          {
            foreignKeyName: "objekte_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekte_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekte_gebaeude_id_fkey"
            columns: ["gebaeude_id"]
            isOneToOne: false
            referencedRelation: "gebaeude"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "objekte_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
        ]
      }
      ordner_sperren: {
        Row: {
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string | null
          id: string
          ordner_name: string
          sperre: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          id?: string
          ordner_name: string
          sperre: string
        }
        Update: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          id?: string
          ordner_name?: string
          sperre?: string
        }
        Relationships: [
          {
            foreignKeyName: "ordner_sperren_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordner_sperren_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ordner_sperren_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
        ]
      }
      persoenliche_einstellungen: {
        Row: {
          archiviert_am: string | null
          besitzer_id: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          geschaeft_quartale: NonNullable<Json>
          id: string
          impuls: NonNullable<Json>
          tisch_vermerke: NonNullable<Json>
          warum: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          besitzer_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geschaeft_quartale?: NonNullable<Json>
          id?: string
          impuls?: NonNullable<Json>
          tisch_vermerke?: NonNullable<Json>
          warum?: string
        }
        Update: {
          archiviert_am?: string | null
          besitzer_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geschaeft_quartale?: NonNullable<Json>
          id?: string
          impuls?: NonNullable<Json>
          tisch_vermerke?: NonNullable<Json>
          warum?: string
        }
        Relationships: [
          {
            foreignKeyName: "persoenliche_einstellungen_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: true
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "persoenliche_einstellungen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "persoenliche_einstellungen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      posteingang_mails: {
        Row: {
          absender: string
          absender_email: string | null
          aktion: string
          archiviert_am: string | null
          aufgabe_id: string | null
          betreff: string
          eingang_am: string
          eingang_erledigt_am: string | null
          eingang_status: string
          erledigt_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          extern_id: string | null
          frist: string | null
          geaendert_am: string
          geaendert_von: string | null
          herkunft: string
          id: string
          kategorie: string | null
          objekt_id: string | null
          postfach: string
          quelle: string
          status: string
          text: string
          verweis: string | null
          zustaendig: string
        }
        ComputedFields: never
        Insert: {
          absender?: string
          absender_email?: string | null
          aktion?: string
          archiviert_am?: string | null
          aufgabe_id?: string | null
          betreff?: string
          eingang_am?: string
          eingang_erledigt_am?: string | null
          eingang_status?: string
          erledigt_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          frist?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          herkunft?: string
          id?: string
          kategorie?: string | null
          objekt_id?: string | null
          postfach: string
          quelle?: string
          status?: string
          text?: string
          verweis?: string | null
          zustaendig?: string
        }
        Update: {
          absender?: string
          absender_email?: string | null
          aktion?: string
          archiviert_am?: string | null
          aufgabe_id?: string | null
          betreff?: string
          eingang_am?: string
          eingang_erledigt_am?: string | null
          eingang_status?: string
          erledigt_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          extern_id?: string | null
          frist?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          herkunft?: string
          id?: string
          kategorie?: string | null
          objekt_id?: string | null
          postfach?: string
          quelle?: string
          status?: string
          text?: string
          verweis?: string | null
          zustaendig?: string
        }
        Relationships: [
          {
            foreignKeyName: "posteingang_mails_aufgabe_id_fkey"
            columns: ["aufgabe_id"]
            isOneToOne: false
            referencedRelation: "aufgaben"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posteingang_mails_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posteingang_mails_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posteingang_mails_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      postfach_verbindung: {
        Row: {
          adresse: string
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          getrennt_am: string | null
          id: string
          scope: string
          verbunden_am: string | null
          verbunden_von: string | null
        }
        ComputedFields: never
        Insert: {
          adresse: string
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          getrennt_am?: string | null
          id?: string
          scope?: string
          verbunden_am?: string | null
          verbunden_von?: string | null
        }
        Update: {
          adresse?: string
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          getrennt_am?: string | null
          id?: string
          scope?: string
          verbunden_am?: string | null
          verbunden_von?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "postfach_verbindung_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "postfach_verbindung_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      private_ziele: {
        Row: {
          archiviert_am: string | null
          besitzer_id: string
          erstellt_am: string
          erstellt_von: string | null
          fortschritt: number
          geaendert_am: string
          geaendert_von: string | null
          id: string
          jahr: number
          name: string
          quartale: boolean[]
          stand: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          besitzer_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          fortschritt?: number
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          jahr: number
          name: string
          quartale?: boolean[]
          stand?: string
        }
        Update: {
          archiviert_am?: string | null
          besitzer_id?: string
          erstellt_am?: string
          erstellt_von?: string | null
          fortschritt?: number
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          jahr?: number
          name?: string
          quartale?: boolean[]
          stand?: string
        }
        Relationships: [
          {
            foreignKeyName: "private_ziele_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "private_ziele_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "private_ziele_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      profile: {
        Row: {
          aktiv: boolean
          archiviert_am: string | null
          email: string
          erstellt_am: string
          geaendert_am: string
          geaendert_von: string | null
          id: string
          name: string | null
          rolle: string
        }
        ComputedFields: never
        Insert: {
          aktiv?: boolean
          archiviert_am?: string | null
          email: string
          erstellt_am?: string
          geaendert_am?: string
          geaendert_von?: string | null
          id: string
          name?: string | null
          rolle?: string
        }
        Update: {
          aktiv?: boolean
          archiviert_am?: string | null
          email?: string
          erstellt_am?: string
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          name?: string | null
          rolle?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_haken: {
        Row: {
          archiviert_am: string | null
          besitzer_id: string
          datum: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kategorie: string
          minuten: number
          punkt_id: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          besitzer_id?: string
          datum: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kategorie: string
          minuten: number
          punkt_id: string
        }
        Update: {
          archiviert_am?: string | null
          besitzer_id?: string
          datum?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kategorie?: string
          minuten?: number
          punkt_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_haken_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_haken_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_haken_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_haken_punkt_id_fkey"
            columns: ["punkt_id"]
            isOneToOne: false
            referencedRelation: "routinepunkte"
            referencedColumns: ["id"]
          },
        ]
      }
      routinepunkte: {
        Row: {
          archiviert_am: string | null
          art: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          hinweis: string
          id: string
          kategorie: string
          minuten: number
          reihenfolge: number
          titel: string
          wochentag: number | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          hinweis?: string
          id?: string
          kategorie: string
          minuten?: number
          reihenfolge?: number
          titel: string
          wochentag?: number | null
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          hinweis?: string
          id?: string
          kategorie?: string
          minuten?: number
          reihenfolge?: number
          titel?: string
          wochentag?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "routinepunkte_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routinepunkte_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      sanierungsposten: {
        Row: {
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          firma: string | null
          geaendert_am: string
          geaendert_von: string | null
          geplant: number | null
          gewerk: string
          id: string
          notiz: string | null
          objekt_id: string
          status: string
          tatsaechlich: number | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          firma?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geplant?: number | null
          gewerk: string
          id?: string
          notiz?: string | null
          objekt_id: string
          status?: string
          tatsaechlich?: number | null
        }
        Update: {
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          firma?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          geplant?: number | null
          gewerk?: string
          id?: string
          notiz?: string | null
          objekt_id?: string
          status?: string
          tatsaechlich?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sanierungsposten_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sanierungsposten_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sanierungsposten_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      scan_belege: {
        Row: {
          archiviert_am: string | null
          aufgabe_id: string
          datei_name: string | null
          datei_typ: string | null
          dateiname_vorschlag: string | null
          drive_datei_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gesellschaft_id: string | null
          grund: string | null
          id: string
          ki_vorschlag: Json | null
          link: string | null
          uebergabe_am: string | null
          uebergabe_details: string | null
          uebergabe_extern_id: string | null
          uebergabe_geaendert_am: string | null
          uebergabe_status: string | null
          ziel: string | null
          zielordner_id: string | null
          zielordner_pfad: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          aufgabe_id: string
          datei_name?: string | null
          datei_typ?: string | null
          dateiname_vorschlag?: string | null
          drive_datei_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          grund?: string | null
          id?: string
          ki_vorschlag?: Json | null
          link?: string | null
          uebergabe_am?: string | null
          uebergabe_details?: string | null
          uebergabe_extern_id?: string | null
          uebergabe_geaendert_am?: string | null
          uebergabe_status?: string | null
          ziel?: string | null
          zielordner_id?: string | null
          zielordner_pfad?: string | null
        }
        Update: {
          archiviert_am?: string | null
          aufgabe_id?: string
          datei_name?: string | null
          datei_typ?: string | null
          dateiname_vorschlag?: string | null
          drive_datei_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gesellschaft_id?: string | null
          grund?: string | null
          id?: string
          ki_vorschlag?: Json | null
          link?: string | null
          uebergabe_am?: string | null
          uebergabe_details?: string | null
          uebergabe_extern_id?: string | null
          uebergabe_geaendert_am?: string | null
          uebergabe_status?: string | null
          ziel?: string | null
          zielordner_id?: string | null
          zielordner_pfad?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scan_belege_aufgabe_id_fkey"
            columns: ["aufgabe_id"]
            isOneToOne: true
            referencedRelation: "aufgaben"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scan_belege_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scan_belege_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scan_belege_gesellschaft_id_fkey"
            columns: ["gesellschaft_id"]
            isOneToOne: false
            referencedRelation: "gesellschaften"
            referencedColumns: ["id"]
          },
        ]
      }
      stufenverlauf: {
        Row: {
          archiviert_am: string | null
          durch: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          nach_stufe: string
          objekt_id: string
          von_stufe: string | null
          zeitpunkt: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          durch?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          nach_stufe: string
          objekt_id: string
          von_stufe?: string | null
          zeitpunkt?: string
        }
        Update: {
          archiviert_am?: string | null
          durch?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          nach_stufe?: string
          objekt_id?: string
          von_stufe?: string | null
          zeitpunkt?: string
        }
        Relationships: [
          {
            foreignKeyName: "stufenverlauf_durch_fkey"
            columns: ["durch"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stufenverlauf_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stufenverlauf_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stufenverlauf_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      tagesfokus: {
        Row: {
          archiviert_am: string | null
          besitzer_id: string
          datum: string
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          besitzer_id?: string
          datum: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          text?: string
        }
        Update: {
          archiviert_am?: string | null
          besitzer_id?: string
          datum?: string
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "tagesfokus_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tagesfokus_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tagesfokus_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      uebergaben: {
        Row: {
          anwesende: string[]
          archiviert_am: string | null
          bemerkungen: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          maengel: NonNullable<Json>
          objekt_id: string
          pdf_name: string | null
          richtung: string
          schluessel: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          anwesende?: string[]
          archiviert_am?: string | null
          bemerkungen?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          maengel?: NonNullable<Json>
          objekt_id: string
          pdf_name?: string | null
          richtung: string
          schluessel?: NonNullable<Json>
        }
        Update: {
          anwesende?: string[]
          archiviert_am?: string | null
          bemerkungen?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          maengel?: NonNullable<Json>
          objekt_id?: string
          pdf_name?: string | null
          richtung?: string
          schluessel?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "uebergaben_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uebergaben_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uebergaben_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uebergaben_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      ummeldungen: {
        Row: {
          anbieter: string | null
          archiviert_am: string | null
          art: string
          bestaetigt_am: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gemeldet_am: string | null
          id: string
          notiz: string | null
          objekt_id: string
          richtung: string
          status: string
          zaehlernummer: string | null
          zaehlerstand: string | null
        }
        ComputedFields: never
        Insert: {
          anbieter?: string | null
          archiviert_am?: string | null
          art: string
          bestaetigt_am?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gemeldet_am?: string | null
          id?: string
          notiz?: string | null
          objekt_id: string
          richtung: string
          status?: string
          zaehlernummer?: string | null
          zaehlerstand?: string | null
        }
        Update: {
          anbieter?: string | null
          archiviert_am?: string | null
          art?: string
          bestaetigt_am?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gemeldet_am?: string | null
          id?: string
          notiz?: string | null
          objekt_id?: string
          richtung?: string
          status?: string
          zaehlernummer?: string | null
          zaehlerstand?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ummeldungen_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ummeldungen_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ummeldungen_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ummeldungen_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      visionboard_kacheln: {
        Row: {
          archiviert_am: string | null
          besitzer_id: string
          bild_pfad: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          kategorie: string
          reihenfolge: number
          satz: string
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          besitzer_id?: string
          bild_pfad?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kategorie?: string
          reihenfolge?: number
          satz?: string
        }
        Update: {
          archiviert_am?: string | null
          besitzer_id?: string
          bild_pfad?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          kategorie?: string
          reihenfolge?: number
          satz?: string
        }
        Relationships: [
          {
            foreignKeyName: "visionboard_kacheln_besitzer_id_fkey"
            columns: ["besitzer_id"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visionboard_kacheln_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visionboard_kacheln_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
        ]
      }
      weg_eigentuemer: {
        Row: {
          angabe_am: string | null
          anschrift: string | null
          archiviert_am: string | null
          erstellt_am: string
          erstellt_von: string | null
          geaendert_am: string
          geaendert_von: string | null
          gebaeude_id: string | null
          id: string
          kontakt_id: string | null
          kontakt_nicht_gewuenscht: boolean
          name: string
          objekt_id: string | null
          quelle: string | null
          we_nr: string | null
        }
        ComputedFields: never
        Insert: {
          angabe_am?: string | null
          anschrift?: string | null
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gebaeude_id?: string | null
          id?: string
          kontakt_id?: string | null
          kontakt_nicht_gewuenscht?: boolean
          name: string
          objekt_id?: string | null
          quelle?: string | null
          we_nr?: string | null
        }
        Update: {
          angabe_am?: string | null
          anschrift?: string | null
          archiviert_am?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          gebaeude_id?: string | null
          id?: string
          kontakt_id?: string | null
          kontakt_nicht_gewuenscht?: boolean
          name?: string
          objekt_id?: string | null
          quelle?: string | null
          we_nr?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "weg_eigentuemer_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weg_eigentuemer_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weg_eigentuemer_gebaeude_id_fkey"
            columns: ["gebaeude_id"]
            isOneToOne: false
            referencedRelation: "gebaeude"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weg_eigentuemer_kontakt_id_fkey"
            columns: ["kontakt_id"]
            isOneToOne: false
            referencedRelation: "kontakte"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weg_eigentuemer_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
      zaehler: {
        Row: {
          archiviert_am: string | null
          art: string
          datum: string | null
          einheit_id: string | null
          erstellt_am: string
          erstellt_von: string | null
          foto_name: string | null
          geaendert_am: string
          geaendert_von: string | null
          id: string
          malo_id: string | null
          nummer: string | null
          objekt_id: string
          richtung: string
          stand: string | null
        }
        ComputedFields: never
        Insert: {
          archiviert_am?: string | null
          art: string
          datum?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          foto_name?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          malo_id?: string | null
          nummer?: string | null
          objekt_id: string
          richtung: string
          stand?: string | null
        }
        Update: {
          archiviert_am?: string | null
          art?: string
          datum?: string | null
          einheit_id?: string | null
          erstellt_am?: string
          erstellt_von?: string | null
          foto_name?: string | null
          geaendert_am?: string
          geaendert_von?: string | null
          id?: string
          malo_id?: string | null
          nummer?: string | null
          objekt_id?: string
          richtung?: string
          stand?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "zaehler_einheit_id_fkey"
            columns: ["einheit_id"]
            isOneToOne: false
            referencedRelation: "einheiten"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zaehler_erstellt_von_fkey"
            columns: ["erstellt_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zaehler_geaendert_von_fkey"
            columns: ["geaendert_von"]
            isOneToOne: false
            referencedRelation: "profile"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zaehler_objekt_id_fkey"
            columns: ["objekt_id"]
            isOneToOne: false
            referencedRelation: "objekte"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      postfach_token_lesen: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      postfach_token_loeschen: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      postfach_token_setzen: { Args: { p_token: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
