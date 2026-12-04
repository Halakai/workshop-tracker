export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      access_keys: {
        Row: {
          car_id: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          expires_at: string | null;
          id: string;
          job_id: string | null;
          kind: string;
          last_opened_at: string | null;
          note: string | null;
          opened_count: number;
          shows: Json | null;
          switched_off_at: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          car_id?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          job_id?: string | null;
          kind: string;
          last_opened_at?: string | null;
          note?: string | null;
          opened_count?: number;
          shows?: Json | null;
          switched_off_at?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          car_id?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          job_id?: string | null;
          kind?: string;
          last_opened_at?: string | null;
          note?: string | null;
          opened_count?: number;
          shows?: Json | null;
          switched_off_at?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "access_keys_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "access_keys_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "access_keys_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "access_keys_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "access_keys_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "access_keys_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      accounts: {
        Row: {
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["account_kind"];
          name: string | null;
          partner_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["account_kind"];
          name?: string | null;
          partner_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["account_kind"];
          name?: string | null;
          partner_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "accounts_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_log: {
        Row: {
          action: string;
          actor_id: string | null;
          at: string;
          entity_id: string | null;
          entity_type: string;
          id: number;
          summary: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          summary: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          summary?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      allocations: {
        Row: {
          amount_cents: number;
          created_at: string;
          created_by: string | null;
          id: string;
          occurred_on: string;
          partner_id: string;
          settlement_id: string | null;
          stock_movement_id: string | null;
          transaction_id: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          occurred_on: string;
          partner_id: string;
          settlement_id?: string | null;
          stock_movement_id?: string | null;
          transaction_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          occurred_on?: string;
          partner_id?: string;
          settlement_id?: string | null;
          stock_movement_id?: string | null;
          transaction_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "allocations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocations_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocations_settlement_id_fkey";
            columns: ["settlement_id"];
            isOneToOne: false;
            referencedRelation: "settlements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocations_stock_movement_id_fkey";
            columns: ["stock_movement_id"];
            isOneToOne: false;
            referencedRelation: "stock_movements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocations_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocations_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attachments: {
        Row: {
          album_id: string | null;
          created_at: string;
          created_by: string | null;
          drive_file_id: string;
          drive_thumb_id: string | null;
          entity_id: string;
          entity_type: string;
          file_name: string;
          id: string;
          is_cover: boolean;
          kind: string;
          mime_type: string;
          on_website: boolean;
          size_bytes: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          album_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          drive_file_id: string;
          drive_thumb_id?: string | null;
          entity_id: string;
          entity_type: string;
          file_name: string;
          id?: string;
          is_cover?: boolean;
          kind: string;
          mime_type: string;
          on_website?: boolean;
          size_bytes?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          album_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          drive_file_id?: string;
          drive_thumb_id?: string | null;
          entity_id?: string;
          entity_type?: string;
          file_name?: string;
          id?: string;
          is_cover?: boolean;
          kind?: string;
          mime_type?: string;
          on_website?: boolean;
          size_bytes?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_album_id_fkey";
            columns: ["album_id"];
            isOneToOne: false;
            referencedRelation: "photo_albums";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      brands: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "brands_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brands_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_engines: {
        Row: {
          created_at: string;
          created_by: string | null;
          fuel: string | null;
          generation_id: string;
          id: string;
          name: string;
          power_kw: number | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          fuel?: string | null;
          generation_id: string;
          id?: string;
          name: string;
          power_kw?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          fuel?: string | null;
          generation_id?: string;
          id?: string;
          name?: string;
          power_kw?: number | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_engines_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_engines_generation_id_fkey";
            columns: ["generation_id"];
            isOneToOne: false;
            referencedRelation: "car_generations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_engines_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_generations: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          model_id: string;
          name: string;
          updated_at: string;
          updated_by: string | null;
          year_from: number | null;
          year_to: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          model_id: string;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
          year_from?: number | null;
          year_to?: number | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          model_id?: string;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
          year_from?: number | null;
          year_to?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_generations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_generations_model_id_fkey";
            columns: ["model_id"];
            isOneToOne: false;
            referencedRelation: "car_models";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_generations_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_makes: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          logo: string | null;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          logo?: string | null;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          logo?: string | null;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_makes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_makes_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_manuals: {
        Row: {
          created_at: string;
          created_by: string | null;
          engine: string;
          generation: string;
          id: string;
          make: string;
          manual_slug: string;
          model: string;
          parts: string[];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          engine?: string;
          generation?: string;
          id?: string;
          make: string;
          manual_slug: string;
          model: string;
          parts?: string[];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          engine?: string;
          generation?: string;
          id?: string;
          make?: string;
          manual_slug?: string;
          model?: string;
          parts?: string[];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_manuals_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_manuals_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_models: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          make_id: string;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          make_id: string;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          make_id?: string;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_models_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_models_make_id_fkey";
            columns: ["make_id"];
            isOneToOne: false;
            referencedRelation: "car_makes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_models_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_parts: {
        Row: {
          bought_from: string | null;
          bought_on: string | null;
          brand_id: string | null;
          car_id: string;
          created_at: string;
          created_by: string | null;
          details: NonNullable<Json>;
          fitted_km: number | null;
          id: string;
          kind: string;
          name: string;
          notes: string | null;
          part_number: string | null;
          price_cents: number | null;
          service_id: string | null;
          state: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          bought_from?: string | null;
          bought_on?: string | null;
          brand_id?: string | null;
          car_id: string;
          created_at?: string;
          created_by?: string | null;
          details?: NonNullable<Json>;
          fitted_km?: number | null;
          id?: string;
          kind?: string;
          name: string;
          notes?: string | null;
          part_number?: string | null;
          price_cents?: number | null;
          service_id?: string | null;
          state?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          bought_from?: string | null;
          bought_on?: string | null;
          brand_id?: string | null;
          car_id?: string;
          created_at?: string;
          created_by?: string | null;
          details?: NonNullable<Json>;
          fitted_km?: number | null;
          id?: string;
          kind?: string;
          name?: string;
          notes?: string | null;
          part_number?: string | null;
          price_cents?: number | null;
          service_id?: string | null;
          state?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_parts_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_parts_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "car_parts_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_parts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_parts_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "car_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_parts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_service_lines: {
        Row: {
          created_at: string;
          created_by: string | null;
          detail: string | null;
          details: NonNullable<Json>;
          id: string;
          kind: string;
          name: string;
          next_due_km: number | null;
          next_due_on: string | null;
          price_cents: number | null;
          qty: number | null;
          service_id: string;
          sort_order: number;
          source: string | null;
          stock_movement_id: string | null;
          unit: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          detail?: string | null;
          details?: NonNullable<Json>;
          id?: string;
          kind: string;
          name: string;
          next_due_km?: number | null;
          next_due_on?: string | null;
          price_cents?: number | null;
          qty?: number | null;
          service_id: string;
          sort_order?: number;
          source?: string | null;
          stock_movement_id?: string | null;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          detail?: string | null;
          details?: NonNullable<Json>;
          id?: string;
          kind?: string;
          name?: string;
          next_due_km?: number | null;
          next_due_on?: string | null;
          price_cents?: number | null;
          qty?: number | null;
          service_id?: string;
          sort_order?: number;
          source?: string | null;
          stock_movement_id?: string | null;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_service_lines_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_service_lines_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "car_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_service_lines_stock_movement_id_fkey";
            columns: ["stock_movement_id"];
            isOneToOne: true;
            referencedRelation: "stock_movements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_service_lines_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_services: {
        Row: {
          car_id: string;
          cover: string | null;
          created_at: string;
          created_by: string | null;
          defects: string | null;
          description: string | null;
          garage: string | null;
          id: string;
          kind: string;
          labor_cents: number | null;
          mileage_km: number | null;
          next_due_km: number | null;
          next_due_on: string | null;
          notes: string | null;
          paid_by: string | null;
          performed_on: string;
          policy_number: string | null;
          problem: string | null;
          result: string | null;
          service_type_id: string | null;
          system: string | null;
          updated_at: string;
          updated_by: string | null;
          valid_from: string | null;
          valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          car_id: string;
          cover?: string | null;
          created_at?: string;
          created_by?: string | null;
          defects?: string | null;
          description?: string | null;
          garage?: string | null;
          id?: string;
          kind?: string;
          labor_cents?: number | null;
          mileage_km?: number | null;
          next_due_km?: number | null;
          next_due_on?: string | null;
          notes?: string | null;
          paid_by?: string | null;
          performed_on?: string;
          policy_number?: string | null;
          problem?: string | null;
          result?: string | null;
          service_type_id?: string | null;
          system?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          valid_from?: string | null;
          valid_until?: string | null;
        };
        Update: {
          car_id?: string;
          cover?: string | null;
          created_at?: string;
          created_by?: string | null;
          defects?: string | null;
          description?: string | null;
          garage?: string | null;
          id?: string;
          kind?: string;
          labor_cents?: number | null;
          mileage_km?: number | null;
          next_due_km?: number | null;
          next_due_on?: string | null;
          notes?: string | null;
          paid_by?: string | null;
          performed_on?: string;
          policy_number?: string | null;
          problem?: string | null;
          result?: string | null;
          service_type_id?: string | null;
          system?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          valid_from?: string | null;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_services_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "car_services_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_services_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_services_paid_by_fkey";
            columns: ["paid_by"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_services_service_type_id_fkey";
            columns: ["service_type_id"];
            isOneToOne: false;
            referencedRelation: "service_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_services_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_shares: {
        Row: {
          car_id: string;
          partner_id: string;
          share_bp: number;
        };
        ComputedFields: never;
        Insert: {
          car_id: string;
          partner_id: string;
          share_bp: number;
        };
        Update: {
          car_id?: string;
          partner_id?: string;
          share_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "car_shares_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "car_shares_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_shares_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      car_specs: {
        Row: {
          car_id: string;
          created_at: string;
          created_by: string | null;
          details: NonNullable<Json>;
          found_online: boolean;
          id: string;
          name: string;
          note: string | null;
          qty: number | null;
          source_url: string | null;
          unit: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          car_id: string;
          created_at?: string;
          created_by?: string | null;
          details?: NonNullable<Json>;
          found_online?: boolean;
          id?: string;
          name: string;
          note?: string | null;
          qty?: number | null;
          source_url?: string | null;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          car_id?: string;
          created_at?: string;
          created_by?: string | null;
          details?: NonNullable<Json>;
          found_online?: boolean;
          id?: string;
          name?: string;
          note?: string | null;
          qty?: number | null;
          source_url?: string | null;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "car_specs_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "car_specs_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_specs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "car_specs_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      cars: {
        Row: {
          asking_price_cents: number | null;
          bought_for_cents: number | null;
          buyer_id: string | null;
          colour: string | null;
          created_at: string;
          created_by: string | null;
          engine: string | null;
          for_sale: boolean;
          fuel: string | null;
          generation: string | null;
          id: string;
          is_private: boolean;
          listing_url: string | null;
          make: string;
          mileage_km: number | null;
          model: string;
          notes: string | null;
          owner_contact_id: string | null;
          owner_kind: string;
          owner_member_id: string | null;
          plate: string | null;
          purchase_date: string;
          ref: string;
          sale_date: string | null;
          sale_mileage_km: number | null;
          seller_id: string | null;
          settled_at: string | null;
          status: Database["public"]["Enums"]["car_status"];
          status_changed_at: string;
          updated_at: string;
          updated_by: string | null;
          vin: string | null;
          worth_cents: number | null;
          worth_on: string | null;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          asking_price_cents?: number | null;
          bought_for_cents?: number | null;
          buyer_id?: string | null;
          colour?: string | null;
          created_at?: string;
          created_by?: string | null;
          engine?: string | null;
          for_sale?: boolean;
          fuel?: string | null;
          generation?: string | null;
          id?: string;
          is_private?: boolean;
          listing_url?: string | null;
          make: string;
          mileage_km?: number | null;
          model: string;
          notes?: string | null;
          owner_contact_id?: string | null;
          owner_kind?: string;
          owner_member_id?: string | null;
          plate?: string | null;
          purchase_date?: string;
          ref: string;
          sale_date?: string | null;
          sale_mileage_km?: number | null;
          seller_id?: string | null;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["car_status"];
          status_changed_at?: string;
          updated_at?: string;
          updated_by?: string | null;
          vin?: string | null;
          worth_cents?: number | null;
          worth_on?: string | null;
          year?: number | null;
        };
        Update: {
          asking_price_cents?: number | null;
          bought_for_cents?: number | null;
          buyer_id?: string | null;
          colour?: string | null;
          created_at?: string;
          created_by?: string | null;
          engine?: string | null;
          for_sale?: boolean;
          fuel?: string | null;
          generation?: string | null;
          id?: string;
          is_private?: boolean;
          listing_url?: string | null;
          make?: string;
          mileage_km?: number | null;
          model?: string;
          notes?: string | null;
          owner_contact_id?: string | null;
          owner_kind?: string;
          owner_member_id?: string | null;
          plate?: string | null;
          purchase_date?: string;
          ref?: string;
          sale_date?: string | null;
          sale_mileage_km?: number | null;
          seller_id?: string | null;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["car_status"];
          status_changed_at?: string;
          updated_at?: string;
          updated_by?: string | null;
          vin?: string | null;
          worth_cents?: number | null;
          worth_on?: string | null;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "cars_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cars_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cars_owner_contact_id_fkey";
            columns: ["owner_contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cars_owner_member_id_fkey";
            columns: ["owner_member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cars_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cars_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contacts: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          notes: string | null;
          phone: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          phone?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          phone?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contacts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      counters: {
        Row: {
          name: string;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          name: string;
          value: number;
        };
        Update: {
          name?: string;
          value?: number;
        };
        Relationships: [];
      };
      drive_folders: {
        Row: {
          created_at: string;
          drive_folder_id: string;
          key: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          drive_folder_id: string;
          key: string;
        };
        Update: {
          created_at?: string;
          drive_folder_id?: string;
          key?: string;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "expense_categories_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expense_categories_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      item_categories: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "item_categories_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "item_categories_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      items: {
        Row: {
          archived_at: string | null;
          brand_id: string | null;
          category_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          location: string | null;
          manufacturer_ref: string | null;
          min_qty: number;
          name: string;
          notes: string | null;
          part_number: string;
          qty_on_hand: number;
          stock_value_cents: number;
          unit_id: string;
          updated_at: string;
          updated_by: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          brand_id?: string | null;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          location?: string | null;
          manufacturer_ref?: string | null;
          min_qty?: number;
          name: string;
          notes?: string | null;
          part_number: string;
          qty_on_hand?: number;
          stock_value_cents?: number;
          unit_id: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Update: {
          archived_at?: string | null;
          brand_id?: string | null;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          location?: string | null;
          manufacturer_ref?: string | null;
          min_qty?: number;
          name?: string;
          notes?: string | null;
          part_number?: string;
          qty_on_hand?: number;
          stock_value_cents?: number;
          unit_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "items_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "item_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_unit_id_fkey";
            columns: ["unit_id"];
            isOneToOne: false;
            referencedRelation: "units";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "items_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      job_lines: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string;
          done_at: string | null;
          done_by: string | null;
          hourly_rate_cents: number | null;
          id: string;
          job_id: string;
          kind: string;
          qty: number;
          sale_price_cents: number;
          sort_order: number;
          stock_movement_id: string | null;
          transaction_id: string | null;
          unit: string | null;
          updated_at: string;
          updated_by: string | null;
          work_kind: string | null;
          work_line_id: string | null;
          work_type_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description: string;
          done_at?: string | null;
          done_by?: string | null;
          hourly_rate_cents?: number | null;
          id?: string;
          job_id: string;
          kind: string;
          qty?: number;
          sale_price_cents: number;
          sort_order?: number;
          stock_movement_id?: string | null;
          transaction_id?: string | null;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          work_kind?: string | null;
          work_line_id?: string | null;
          work_type_id?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string;
          done_at?: string | null;
          done_by?: string | null;
          hourly_rate_cents?: number | null;
          id?: string;
          job_id?: string;
          kind?: string;
          qty?: number;
          sale_price_cents?: number;
          sort_order?: number;
          stock_movement_id?: string | null;
          transaction_id?: string | null;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          work_kind?: string | null;
          work_line_id?: string | null;
          work_type_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "job_lines_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "job_lines_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_stock_movement_id_fkey";
            columns: ["stock_movement_id"];
            isOneToOne: true;
            referencedRelation: "stock_movements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: true;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_work_line_id_fkey";
            columns: ["work_line_id"];
            isOneToOne: false;
            referencedRelation: "job_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_lines_work_type_id_fkey";
            columns: ["work_type_id"];
            isOneToOne: false;
            referencedRelation: "work_types";
            referencedColumns: ["id"];
          },
        ];
      };
      job_shares: {
        Row: {
          job_id: string;
          partner_id: string;
          share_bp: number;
        };
        ComputedFields: never;
        Insert: {
          job_id: string;
          partner_id: string;
          share_bp: number;
        };
        Update: {
          job_id?: string;
          partner_id?: string;
          share_bp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "job_shares_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "job_shares_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_shares_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      jobs: {
        Row: {
          car_engine: string | null;
          car_generation: string | null;
          car_id: string | null;
          car_make: string | null;
          car_model: string | null;
          car_plate: string | null;
          car_vin: string | null;
          car_year: number | null;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          description: string;
          done_on: string | null;
          id: string;
          invoice_date: string | null;
          invoice_number: string | null;
          labor_price_cents: number;
          mileage_km: number | null;
          notes: string | null;
          ref: string;
          settled_at: string | null;
          status: Database["public"]["Enums"]["job_status"];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          car_engine?: string | null;
          car_generation?: string | null;
          car_id?: string | null;
          car_make?: string | null;
          car_model?: string | null;
          car_plate?: string | null;
          car_vin?: string | null;
          car_year?: number | null;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          description: string;
          done_on?: string | null;
          id?: string;
          invoice_date?: string | null;
          invoice_number?: string | null;
          labor_price_cents?: number;
          mileage_km?: number | null;
          notes?: string | null;
          ref: string;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["job_status"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          car_engine?: string | null;
          car_generation?: string | null;
          car_id?: string | null;
          car_make?: string | null;
          car_model?: string | null;
          car_plate?: string | null;
          car_vin?: string | null;
          car_year?: number | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          description?: string;
          done_on?: string | null;
          id?: string;
          invoice_date?: string | null;
          invoice_number?: string | null;
          labor_price_cents?: number;
          mileage_km?: number | null;
          notes?: string | null;
          ref?: string;
          settled_at?: string | null;
          status?: Database["public"]["Enums"]["job_status"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "jobs_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "jobs_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      manual_indexes: {
        Row: {
          base: string;
          chapters: NonNullable<Json>;
          fetched_at: string;
          page_count: number;
          pages: string;
          slug: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          base: string;
          chapters: NonNullable<Json>;
          fetched_at?: string;
          page_count: number;
          pages: string;
          slug: string;
          title: string;
        };
        Update: {
          base?: string;
          chapters?: NonNullable<Json>;
          fetched_at?: string;
          page_count?: number;
          pages?: string;
          slug?: string;
          title?: string;
        };
        Relationships: [];
      };
      manual_lists: {
        Row: {
          fetched_at: string;
          id: number;
          slugs: string[];
        };
        ComputedFields: never;
        Insert: {
          fetched_at?: string;
          id?: number;
          slugs: string[];
        };
        Update: {
          fetched_at?: string;
          id?: number;
          slugs?: string[];
        };
        Relationships: [];
      };
      photo_albums: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "photo_albums_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "photo_albums_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          created_by: string | null;
          default_share_bp: number;
          display_name: string;
          email: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          default_share_bp?: number;
          display_name: string;
          email: string;
          id: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          default_share_bp?: number;
          display_name?: string;
          email?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      service_items: {
        Row: {
          created_at: string;
          created_by: string | null;
          fields: NonNullable<Json>;
          id: string;
          interval_km: number | null;
          interval_months: number | null;
          name: string;
          on_services: boolean;
          only_fuel: string | null;
          section: string;
          sort_order: number;
          unit: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          fields?: NonNullable<Json>;
          id?: string;
          interval_km?: number | null;
          interval_months?: number | null;
          name: string;
          on_services?: boolean;
          only_fuel?: string | null;
          section?: string;
          sort_order?: number;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          fields?: NonNullable<Json>;
          id?: string;
          interval_km?: number | null;
          interval_months?: number | null;
          name?: string;
          on_services?: boolean;
          only_fuel?: string | null;
          section?: string;
          sort_order?: number;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "service_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_items_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      service_type_items: {
        Row: {
          created_at: string;
          created_by: string | null;
          service_item_id: string;
          service_type_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          service_item_id: string;
          service_type_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          service_item_id?: string;
          service_type_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_type_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_type_items_service_item_id_fkey";
            columns: ["service_item_id"];
            isOneToOne: false;
            referencedRelation: "service_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_type_items_service_type_id_fkey";
            columns: ["service_type_id"];
            isOneToOne: false;
            referencedRelation: "service_types";
            referencedColumns: ["id"];
          },
        ];
      };
      service_types: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "service_types_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_types_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      settings: {
        Row: {
          address: string | null;
          created_at: string;
          created_by: string | null;
          email: string | null;
          hourly_rate_cents: number | null;
          iban: string | null;
          id: boolean;
          invoice_footer: string | null;
          invoice_title: string;
          last_export_at: string | null;
          logo_data_url: string | null;
          phone: string | null;
          updated_at: string;
          updated_by: string | null;
          website: string | null;
          workshop_name: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          hourly_rate_cents?: number | null;
          iban?: string | null;
          id?: boolean;
          invoice_footer?: string | null;
          invoice_title?: string;
          last_export_at?: string | null;
          logo_data_url?: string | null;
          phone?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          website?: string | null;
          workshop_name?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          hourly_rate_cents?: number | null;
          iban?: string | null;
          id?: boolean;
          invoice_footer?: string | null;
          invoice_title?: string;
          last_export_at?: string | null;
          logo_data_url?: string | null;
          phone?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          website?: string | null;
          workshop_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "settings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      settlements: {
        Row: {
          breakdown: NonNullable<Json>;
          car_id: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          job_id: string | null;
          payout_mode: string;
          reimburse: boolean;
          settled_on: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          breakdown?: NonNullable<Json>;
          car_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          job_id?: string | null;
          payout_mode: string;
          reimburse: boolean;
          settled_on?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          breakdown?: NonNullable<Json>;
          car_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          job_id?: string | null;
          payout_mode?: string;
          reimburse?: boolean;
          settled_on?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "settlements_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: true;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "settlements_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: true;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settlements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settlements_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "settlements_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settlements_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      spec_lookups: {
        Row: {
          car_id: string;
          codes: string[];
          cost_usd: number | null;
          created_at: string;
          created_by: string | null;
          engine_code: string | null;
          filled: string[];
          finished_at: string | null;
          found: NonNullable<Json>;
          id: string;
          input_tokens: number | null;
          message: string | null;
          model: string;
          output_tokens: number | null;
          searches: number | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          car_id: string;
          codes?: string[];
          cost_usd?: number | null;
          created_at?: string;
          created_by?: string | null;
          engine_code?: string | null;
          filled?: string[];
          finished_at?: string | null;
          found?: NonNullable<Json>;
          id?: string;
          input_tokens?: number | null;
          message?: string | null;
          model: string;
          output_tokens?: number | null;
          searches?: number | null;
          status?: string;
        };
        Update: {
          car_id?: string;
          codes?: string[];
          cost_usd?: number | null;
          created_at?: string;
          created_by?: string | null;
          engine_code?: string | null;
          filled?: string[];
          finished_at?: string | null;
          found?: NonNullable<Json>;
          id?: string;
          input_tokens?: number | null;
          message?: string | null;
          model?: string;
          output_tokens?: number | null;
          searches?: number | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "spec_lookups_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "spec_lookups_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "spec_lookups_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          car_id: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          item_id: string;
          job_id: string | null;
          note: string | null;
          occurred_on: string;
          qty_delta: number;
          reason: string | null;
          seq: number;
          service_id: string | null;
          supplier: string | null;
          transaction_id: string | null;
          type: Database["public"]["Enums"]["movement_type"];
          updated_at: string;
          updated_by: string | null;
          value_delta_cents: number;
        };
        ComputedFields: never;
        Insert: {
          car_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_id: string;
          job_id?: string | null;
          note?: string | null;
          occurred_on?: string;
          qty_delta: number;
          reason?: string | null;
          seq?: never;
          service_id?: string | null;
          supplier?: string | null;
          transaction_id?: string | null;
          type: Database["public"]["Enums"]["movement_type"];
          updated_at?: string;
          updated_by?: string | null;
          value_delta_cents: number;
        };
        Update: {
          car_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_id?: string;
          job_id?: string | null;
          note?: string | null;
          occurred_on?: string;
          qty_delta?: number;
          reason?: string | null;
          seq?: never;
          service_id?: string | null;
          supplier?: string | null;
          transaction_id?: string | null;
          type?: Database["public"]["Enums"]["movement_type"];
          updated_at?: string;
          updated_by?: string | null;
          value_delta_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "stock_movements_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "stock_movements_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "car_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: true;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "suppliers_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "suppliers_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tool_categories: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tool_categories_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tool_categories_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tools: {
        Row: {
          bought_from: string | null;
          bought_on: string | null;
          brand_id: string | null;
          category_id: string;
          code: string;
          condition: string;
          created_at: string;
          created_by: string | null;
          gone_on: string | null;
          gone_reason: string | null;
          id: string;
          lent_on: string | null;
          lent_to: string | null;
          location: string | null;
          model: string | null;
          name: string;
          notes: string | null;
          owner_id: string | null;
          price_cents: number | null;
          qty: number;
          serial_number: string | null;
          transaction_id: string | null;
          updated_at: string;
          updated_by: string | null;
          warranty_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          bought_from?: string | null;
          bought_on?: string | null;
          brand_id?: string | null;
          category_id: string;
          code: string;
          condition?: string;
          created_at?: string;
          created_by?: string | null;
          gone_on?: string | null;
          gone_reason?: string | null;
          id?: string;
          lent_on?: string | null;
          lent_to?: string | null;
          location?: string | null;
          model?: string | null;
          name: string;
          notes?: string | null;
          owner_id?: string | null;
          price_cents?: number | null;
          qty?: number;
          serial_number?: string | null;
          transaction_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          warranty_until?: string | null;
        };
        Update: {
          bought_from?: string | null;
          bought_on?: string | null;
          brand_id?: string | null;
          category_id?: string;
          code?: string;
          condition?: string;
          created_at?: string;
          created_by?: string | null;
          gone_on?: string | null;
          gone_reason?: string | null;
          id?: string;
          lent_on?: string | null;
          lent_to?: string | null;
          location?: string | null;
          model?: string | null;
          name?: string;
          notes?: string | null;
          owner_id?: string | null;
          price_cents?: number | null;
          qty?: number;
          serial_number?: string | null;
          transaction_id?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          warranty_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tools_brand_id_fkey";
            columns: ["brand_id"];
            isOneToOne: false;
            referencedRelation: "brands";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tools_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "tool_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tools_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tools_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tools_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: true;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tools_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          amount_cents: number;
          car_id: string | null;
          category: string;
          counterparty: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          description: string | null;
          expense_category_id: string | null;
          from_account_id: string;
          id: string;
          job_id: string | null;
          kind: Database["public"]["Enums"]["txn_kind"];
          made_by_service_id: string | null;
          occurred_on: string;
          service_id: string | null;
          settlement_id: string | null;
          to_account_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          car_id?: string | null;
          category: string;
          counterparty?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          description?: string | null;
          expense_category_id?: string | null;
          from_account_id: string;
          id?: string;
          job_id?: string | null;
          kind: Database["public"]["Enums"]["txn_kind"];
          made_by_service_id?: string | null;
          occurred_on?: string;
          service_id?: string | null;
          settlement_id?: string | null;
          to_account_id: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          amount_cents?: number;
          car_id?: string | null;
          category?: string;
          counterparty?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          description?: string | null;
          expense_category_id?: string | null;
          from_account_id?: string;
          id?: string;
          job_id?: string | null;
          kind?: Database["public"]["Enums"]["txn_kind"];
          made_by_service_id?: string | null;
          occurred_on?: string;
          service_id?: string | null;
          settlement_id?: string | null;
          to_account_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "transactions_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: false;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_expense_category_id_fkey";
            columns: ["expense_category_id"];
            isOneToOne: false;
            referencedRelation: "expense_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_from_account_id_fkey";
            columns: ["from_account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "transactions_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_made_by_service_id_fkey";
            columns: ["made_by_service_id"];
            isOneToOne: false;
            referencedRelation: "car_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "car_services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_settlement_id_fkey";
            columns: ["settlement_id"];
            isOneToOne: false;
            referencedRelation: "settlements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_to_account_id_fkey";
            columns: ["to_account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      units: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
          whole_only: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
          whole_only?: boolean;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
          whole_only?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "units_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "units_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      website_cars: {
        Row: {
          car_id: string | null;
          created_at: string;
          created_by: string | null;
          customer_agreed: boolean;
          id: string;
          is_public: boolean;
          job_id: string | null;
          pinned: boolean;
          show_engine: boolean;
          show_fuel: boolean;
          show_mileage: boolean;
          show_year: boolean;
          slug: string;
          story_en: string | null;
          story_hr: string | null;
          summary_en: string | null;
          summary_hr: string | null;
          title_en: string | null;
          title_hr: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          car_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_agreed?: boolean;
          id?: string;
          is_public?: boolean;
          job_id?: string | null;
          pinned?: boolean;
          show_engine?: boolean;
          show_fuel?: boolean;
          show_mileage?: boolean;
          show_year?: boolean;
          slug: string;
          story_en?: string | null;
          story_hr?: string | null;
          summary_en?: string | null;
          summary_hr?: string | null;
          title_en?: string | null;
          title_hr: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          car_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_agreed?: boolean;
          id?: string;
          is_public?: boolean;
          job_id?: string | null;
          pinned?: boolean;
          show_engine?: boolean;
          show_fuel?: boolean;
          show_mileage?: boolean;
          show_year?: boolean;
          slug?: string;
          story_en?: string | null;
          story_hr?: string | null;
          summary_en?: string | null;
          summary_hr?: string | null;
          title_en?: string | null;
          title_hr?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "website_cars_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: true;
            referencedRelation: "car_summaries";
            referencedColumns: ["car_id"];
          },
          {
            foreignKeyName: "website_cars_car_id_fkey";
            columns: ["car_id"];
            isOneToOne: true;
            referencedRelation: "cars";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_cars_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_cars_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "job_summaries";
            referencedColumns: ["job_id"];
          },
          {
            foreignKeyName: "website_cars_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: true;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_cars_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      website_contacts: {
        Row: {
          call: boolean;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          phone: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
          viber: boolean;
          whatsapp: boolean;
        };
        ComputedFields: never;
        Insert: {
          call?: boolean;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          phone: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
          viber?: boolean;
          whatsapp?: boolean;
        };
        Update: {
          call?: boolean;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          phone?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
          viber?: boolean;
          whatsapp?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "website_contacts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_contacts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      website_hours: {
        Row: {
          closes: string | null;
          opens: string | null;
          updated_at: string;
          updated_by: string | null;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          closes?: string | null;
          opens?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          weekday: number;
        };
        Update: {
          closes?: string | null;
          opens?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "website_hours_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      website_pairs: {
        Row: {
          after_photo_id: string;
          before_photo_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
          website_car_id: string;
        };
        ComputedFields: never;
        Insert: {
          after_photo_id: string;
          before_photo_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
          website_car_id: string;
        };
        Update: {
          after_photo_id?: string;
          before_photo_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
          website_car_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "website_pairs_after_photo_id_fkey";
            columns: ["after_photo_id"];
            isOneToOne: false;
            referencedRelation: "attachments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_pairs_before_photo_id_fkey";
            columns: ["before_photo_id"];
            isOneToOne: false;
            referencedRelation: "attachments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_pairs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_pairs_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_pairs_website_car_id_fkey";
            columns: ["website_car_id"];
            isOneToOne: false;
            referencedRelation: "website_cars";
            referencedColumns: ["id"];
          },
        ];
      };
      website_reviews: {
        Row: {
          author: string;
          created_at: string;
          created_by: string | null;
          id: string;
          sort_order: number;
          stars: number | null;
          text_en: string | null;
          text_hr: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          author: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          sort_order?: number;
          stars?: number | null;
          text_en?: string | null;
          text_hr: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          author?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          sort_order?: number;
          stars?: number | null;
          text_en?: string | null;
          text_hr?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "website_reviews_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_reviews_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      website_services: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          sort_order: number;
          text_en: string | null;
          text_hr: string | null;
          title_en: string | null;
          title_hr: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          sort_order?: number;
          text_en?: string | null;
          text_hr?: string | null;
          title_en?: string | null;
          title_hr: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          sort_order?: number;
          text_en?: string | null;
          text_hr?: string | null;
          title_en?: string | null;
          title_hr?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "website_services_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_services_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      website_settings: {
        Row: {
          about_en: string | null;
          about_hr: string | null;
          created_at: string;
          created_by: string | null;
          facebook_url: string | null;
          headline_en: string | null;
          headline_hr: string | null;
          hours_note_en: string | null;
          hours_note_hr: string | null;
          id: boolean;
          instagram_url: string | null;
          intro_en: string | null;
          intro_hr: string | null;
          map_url: string | null;
          photos_id: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          about_en?: string | null;
          about_hr?: string | null;
          created_at?: string;
          created_by?: string | null;
          facebook_url?: string | null;
          headline_en?: string | null;
          headline_hr?: string | null;
          hours_note_en?: string | null;
          hours_note_hr?: string | null;
          id?: boolean;
          instagram_url?: string | null;
          intro_en?: string | null;
          intro_hr?: string | null;
          map_url?: string | null;
          photos_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          about_en?: string | null;
          about_hr?: string | null;
          created_at?: string;
          created_by?: string | null;
          facebook_url?: string | null;
          headline_en?: string | null;
          headline_hr?: string | null;
          hours_note_en?: string | null;
          hours_note_hr?: string | null;
          id?: boolean;
          instagram_url?: string | null;
          intro_en?: string | null;
          intro_hr?: string | null;
          map_url?: string | null;
          photos_id?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "website_settings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "website_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      work_types: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          kind: string | null;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string | null;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: string | null;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "work_types_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_types_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      car_summaries: {
        Row: {
          car_id: string | null;
          other_costs_cents: number | null;
          parts_cents: number | null;
          purchase_cents: number | null;
          sale_cents: number | null;
          sale_count: number | null;
          stock_cents: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      item_last_purchases: {
        Row: {
          item_id: string | null;
          occurred_on: string | null;
          qty: number | null;
          supplier: string | null;
          total_cents: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "items";
            referencedColumns: ["id"];
          },
        ];
      };
      job_summaries: {
        Row: {
          job_id: string | null;
          labor_cents: number | null;
          lines_cents: number | null;
          parts_cents: number | null;
          payments_cents: number | null;
          stock_cents: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      supplier_usage: {
        Row: {
          id: string | null;
          name: string | null;
          uses: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      add_job_stock_line: {
        Args: {
          p_description: string;
          p_expected_version: number;
          p_item_id: string;
          p_job_id: string;
          p_occurred_on?: string;
          p_qty_delta: number;
          p_sale_price_cents: number;
          p_value_delta_cents: number;
        };
        Returns: string;
      };
      add_service_stock_line: {
        Args: {
          p_detail?: string;
          p_details?: Json;
          p_movement_id: string;
          p_name: string;
          p_next_due_km?: number;
          p_next_due_on?: string;
          p_service_id: string;
        };
        Returns: string;
      };
      admin_restore: { Args: { p_backup: Json }; Returns: Json };
      admin_set_default_shares: {
        Args: { p_actor: string; p_shares: Json };
        Returns: undefined;
      };
      backup_table: { Args: { p_table: string }; Returns: Json };
      backup_tables: { Args: Record<PropertyKey, never>; Returns: string[] };
      create_access_key: {
        Args: {
          p_car_id?: string;
          p_expires_at?: string;
          p_job_id?: string;
          p_kind: string;
          p_note?: string;
          p_shows?: Json;
        };
        Returns: {
          car_id: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          expires_at: string | null;
          id: string;
          job_id: string | null;
          kind: string;
          last_opened_at: string | null;
          note: string | null;
          opened_count: number;
          shows: Json | null;
          switched_off_at: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "access_keys";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      issue_invoice_number: { Args: { p_job_id: string }; Returns: string };
      keepalive: { Args: Record<PropertyKey, never>; Returns: boolean };
      move_photo_to_album: {
        Args: { p_album_id: string; p_attachment_id: string };
        Returns: undefined;
      };
      open_access_key: {
        Args: { p_code: string; p_count?: boolean; p_ip?: string };
        Returns: Json;
      };
      post_stock_movement: {
        Args: {
          p_allocations?: Json;
          p_car_id?: string;
          p_expected_version: number;
          p_item_id: string;
          p_job_id?: string;
          p_note?: string;
          p_occurred_on?: string;
          p_paid_by?: string;
          p_qty_delta: number;
          p_reason?: string;
          p_supplier?: string;
          p_type: Database["public"]["Enums"]["movement_type"];
          p_value_delta_cents: number;
        };
        Returns: string;
      };
      record_settlement: {
        Args: {
          p_allocations: Json;
          p_breakdown?: Json;
          p_car_id?: string;
          p_job_id?: string;
          p_payout_mode: string;
          p_reimburse: boolean;
          p_settled_on: string;
          p_transfers: Json;
        };
        Returns: string;
      };
      remove_job_stock_line: {
        Args: {
          p_expected_version: number;
          p_line_id: string;
          p_value_delta_cents: number;
        };
        Returns: undefined;
      };
      rename_supplier: {
        Args: { p_id: string; p_name: string };
        Returns: undefined;
      };
      rename_work_type: {
        Args: { p_id: string; p_name: string };
        Returns: undefined;
      };
      save_car_service: {
        Args: {
          p_car_id: string;
          p_entry: Json;
          p_id: string;
          p_lines?: Json;
          p_paid_by?: string;
          p_request_id?: string;
          p_tyres?: Json;
        };
        Returns: string;
      };
      save_car_spec: {
        Args: {
          p_car_id: string;
          p_details?: Json;
          p_name: string;
          p_note?: string;
          p_qty?: number;
          p_unit?: string;
        };
        Returns: string;
      };
      save_found_specs: {
        Args: { p_car_id: string; p_rows: Json; p_user_id: string };
        Returns: string[];
      };
      save_job_bought_line: {
        Args: {
          p_cost_cents: number;
          p_description: string;
          p_job_id: string;
          p_line_id: string;
          p_occurred_on?: string;
          p_paid_by: string;
          p_qty: number;
          p_sale_price_cents: number;
          p_supplier: string;
        };
        Returns: string;
      };
      save_tool_payment: {
        Args: { p_account_id: string; p_allocations?: Json; p_tool_id: string };
        Returns: string;
      };
      save_workshop_money: {
        Args: {
          p_account_id: string;
          p_allocations?: Json;
          p_amount_cents: number;
          p_counterparty?: string;
          p_description?: string;
          p_expense_category_id?: string;
          p_id: string;
          p_kind: Database["public"]["Enums"]["txn_kind"];
          p_occurred_on: string;
        };
        Returns: string;
      };
      set_car_shares: {
        Args: { p_car_id: string; p_shares: Json };
        Returns: undefined;
      };
      set_cover_photo: {
        Args: { p_attachment_id: string; p_cover?: boolean };
        Returns: undefined;
      };
      set_job_line_done: {
        Args: { p_done: boolean; p_line_id: string };
        Returns: undefined;
      };
      set_job_shares: {
        Args: { p_job_id: string; p_shares: Json };
        Returns: undefined;
      };
      set_movement_service: {
        Args: { p_movement_id: string; p_service_id: string };
        Returns: undefined;
      };
      set_photo_on_website: {
        Args: { p_attachment_id: string; p_on: boolean };
        Returns: undefined;
      };
      set_website_pairs: {
        Args: { p_pairs: Json; p_website_car_id: string };
        Returns: undefined;
      };
      undo_settlement: {
        Args: { p_car_id?: string; p_job_id?: string };
        Returns: undefined;
      };
      undo_stock_movement: {
        Args: { p_movement_id: string };
        Returns: undefined;
      };
      website_photo: {
        Args: { p_attachment_id: string };
        Returns: {
          drive_file_id: string;
          mime_type: string;
        }[];
      };
      website_preview: { Args: Record<PropertyKey, never>; Returns: Json };
      website_snapshot: { Args: Record<PropertyKey, never>; Returns: Json };
    };
    Enums: {
      account_kind: "wallet" | "partner" | "external";
      car_status:
        "bought" | "in_repair" | "ready" | "listed" | "sold" | "scrapped";
      job_status: "open" | "done" | "paid";
      movement_type:
        | "purchase"
        | "use_car"
        | "use_job"
        | "overhead"
        | "adjustment"
        | "return";
      txn_kind: "deposit" | "withdrawal" | "expense" | "income" | "transfer";
      user_role: "admin" | "member";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_kind: ["wallet", "partner", "external"],
      car_status: [
        "bought",
        "in_repair",
        "ready",
        "listed",
        "sold",
        "scrapped",
      ],
      job_status: ["open", "done", "paid"],
      movement_type: [
        "purchase",
        "use_car",
        "use_job",
        "overhead",
        "adjustment",
        "return",
      ],
      txn_kind: ["deposit", "withdrawal", "expense", "income", "transfer"],
      user_role: ["admin", "member"],
    },
  },
} as const;
