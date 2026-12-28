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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      absences: {
        Row: {
          certificate_file_name: string | null
          certificate_url: string | null
          created_at: string
          date: string
          id: string
          justification: string | null
          organization_id: string
          reported_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["absence_status"]
          type: Database["public"]["Enums"]["absence_type"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certificate_file_name?: string | null
          certificate_url?: string | null
          created_at?: string
          date: string
          id?: string
          justification?: string | null
          organization_id: string
          reported_by: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["absence_status"]
          type?: Database["public"]["Enums"]["absence_type"]
          user_id: string
        }
        Update: {
          certificate_file_name?: string | null
          certificate_url?: string | null
          created_at?: string
          date?: string
          id?: string
          justification?: string | null
          organization_id?: string
          reported_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["absence_status"]
          type?: Database["public"]["Enums"]["absence_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "absences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_corrections: {
        Row: {
          action: string
          actor_id: string
          attendance_record_id: string | null
          created_at: string
          id: string
          new_value: Json | null
          organization_id: string
          previous_value: Json | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          attendance_record_id?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          organization_id: string
          previous_value?: Json | null
          reason: string
          user_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          attendance_record_id?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          organization_id?: string
          previous_value?: Json | null
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_corrections_attendance_record_id_fkey"
            columns: ["attendance_record_id"]
            isOneToOne: false
            referencedRelation: "attendance_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_corrections_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          created_at: string
          distance_meters: number | null
          flag_reason: string | null
          gps_accuracy_m: number | null
          gps_lat: number | null
          gps_lng: number | null
          id: string
          location_id: string
          qr_code_id: string | null
          record_type: string
          recorded_at: string
          request_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          selfie_path: string | null
          user_id: string
          verification_method: string
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_meters?: number | null
          flag_reason?: string | null
          gps_accuracy_m?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location_id: string
          qr_code_id?: string | null
          record_type: string
          recorded_at?: string
          request_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          selfie_path?: string | null
          user_id: string
          verification_method?: string
          verification_status?: string
        }
        Update: {
          created_at?: string
          distance_meters?: number | null
          flag_reason?: string | null
          gps_accuracy_m?: number | null
          gps_lat?: number | null
          gps_lng?: number | null
          id?: string
          location_id?: string
          qr_code_id?: string | null
          record_type?: string
          recorded_at?: string
          request_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          selfie_path?: string | null
          user_id?: string
          verification_method?: string
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_qr_code_id_fkey"
            columns: ["qr_code_id"]
            isOneToOne: false
            referencedRelation: "qr_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_webhook_events: {
        Row: {
          event_id: string
          id: string
          payload: Json | null
          processed_at: string
          provider: string
          resource_id: string | null
          signature_valid: boolean
          topic: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          id?: string
          payload?: Json | null
          processed_at?: string
          provider?: string
          resource_id?: string | null
          signature_valid?: boolean
          topic: string
        }
        Update: {
          event_id?: string
          id?: string
          payload?: Json | null
          processed_at?: string
          provider?: string
          resource_id?: string | null
          signature_valid?: boolean
          topic?: string
        }
        Relationships: []
      }
      device_push_tokens: {
        Row: {
          created_at: string
          device_name: string | null
          expo_push_token: string
          id: string
          is_active: boolean
          last_seen_at: string
          organization_id: string | null
          platform: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_name?: string | null
          expo_push_token: string
          id?: string
          is_active?: boolean
          last_seen_at?: string
          organization_id?: string | null
          platform: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_name?: string | null
          expo_push_token?: string
          id?: string
          is_active?: boolean
          last_seen_at?: string
          organization_id?: string | null
          platform?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_push_tokens_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_assignments: {
        Row: {
          created_at: string
          dni: string | null
          id: string
          kiosk_pin: string | null
          location_id: string | null
          organization_id: string
          shift_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dni?: string | null
          id?: string
          kiosk_pin?: string | null
          location_id?: string | null
          organization_id: string
          shift_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dni?: string | null
          id?: string
          kiosk_pin?: string | null
          location_id?: string | null
          organization_id?: string
          shift_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_assignments_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assignments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_assignments_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "work_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_documents: {
        Row: {
          category: Database["public"]["Enums"]["document_category"]
          created_at: string
          description: string | null
          file_name: string
          file_size: number
          file_url: string
          id: string
          organization_id: string
          status: Database["public"]["Enums"]["document_status"]
          updated_at: string
          uploaded_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          description?: string | null
          file_name: string
          file_size?: number
          file_url: string
          id?: string
          organization_id: string
          status?: Database["public"]["Enums"]["document_status"]
          updated_at?: string
          uploaded_by: string
          user_id: string
        }
        Update: {
          category?: Database["public"]["Enums"]["document_category"]
          created_at?: string
          description?: string | null
          file_name?: string
          file_size?: number
          file_url?: string
          id?: string
          organization_id?: string
          status?: Database["public"]["Enums"]["document_status"]
          updated_at?: string
          uploaded_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_templates: {
        Row: {
          created_at: string
          created_by: string
          criteria: NonNullable<Json>
          id: string
          name: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          criteria?: NonNullable<Json>
          id?: string
          name: string
          organization_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          criteria?: NonNullable<Json>
          id?: string
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          created_at: string
          created_by: string
          geofence_radius_meters: number
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          name: string
          organization_id: string | null
          require_selfie: boolean
          static_poster_token: string | null
          updated_at: string
          verification_mode: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by: string
          geofence_radius_meters?: number
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          organization_id?: string | null
          require_selfie?: boolean
          static_poster_token?: string | null
          updated_at?: string
          verification_mode?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string
          geofence_radius_meters?: number
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          organization_id?: string | null
          require_selfie?: boolean
          static_poster_token?: string | null
          updated_at?: string
          verification_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          accepted_at: string | null
          created_at: string
          id: string
          invited_by: string
          invited_email: string
          organization_id: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invited_by: string
          invited_email: string
          organization_id: string
          status?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invited_by?: string
          invited_email?: string
          organization_id?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_subscriptions: {
        Row: {
          billing_cycle: string
          cancellation_code: string | null
          cancelled_at: string | null
          created_at: string
          current_period_end: string | null
          employee_limit: number
          grace_until: string | null
          id: string
          mp_payer_email: string | null
          mp_preapproval_id: string | null
          organization_id: string
          plan_code: string
          price_ars: number
          status: string
          trial_ends_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_cycle?: string
          cancellation_code?: string | null
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          employee_limit?: number
          grace_until?: string | null
          id?: string
          mp_payer_email?: string | null
          mp_preapproval_id?: string | null
          organization_id: string
          plan_code?: string
          price_ars?: number
          status?: string
          trial_ends_at?: string
          updated_at?: string
        }
        Update: {
          billing_cycle?: string
          cancellation_code?: string | null
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          employee_limit?: number
          grace_until?: string | null
          id?: string
          mp_payer_email?: string | null
          mp_preapproval_id?: string | null
          organization_id?: string
          plan_code?: string
          price_ars?: number
          status?: string
          trial_ends_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_subscriptions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      pay_stubs: {
        Row: {
          created_at: string
          downloaded_at: string | null
          file_name: string
          file_size: number
          file_url: string
          id: string
          organization_id: string
          period_month: number
          period_year: number
          uploaded_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          downloaded_at?: string | null
          file_name: string
          file_size?: number
          file_url: string
          id?: string
          organization_id: string
          period_month: number
          period_year: number
          uploaded_by: string
          user_id: string
        }
        Update: {
          created_at?: string
          downloaded_at?: string | null
          file_name?: string
          file_size?: number
          file_url?: string
          id?: string
          organization_id?: string
          period_month?: number
          period_year?: number
          uploaded_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pay_stubs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_evaluations: {
        Row: {
          comments: string | null
          created_at: string
          evaluator_id: string
          id: string
          organization_id: string
          overall_score: number | null
          period_end: string
          period_start: string
          scores: NonNullable<Json>
          shared_at: string | null
          status: Database["public"]["Enums"]["evaluation_status"]
          template_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          created_at?: string
          evaluator_id: string
          id?: string
          organization_id: string
          overall_score?: number | null
          period_end: string
          period_start: string
          scores?: NonNullable<Json>
          shared_at?: string | null
          status?: Database["public"]["Enums"]["evaluation_status"]
          template_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          comments?: string | null
          created_at?: string
          evaluator_id?: string
          id?: string
          organization_id?: string
          overall_score?: number | null
          period_end?: string
          period_start?: string
          scores?: NonNullable<Json>
          shared_at?: string | null
          status?: Database["public"]["Enums"]["evaluation_status"]
          template_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_evaluations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_evaluations_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "evaluation_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_consents: {
        Row: {
          accepted_at: string
          id: string
          organization_id: string
          policy_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          id?: string
          organization_id: string
          policy_version?: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          id?: string
          organization_id?: string
          policy_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_consents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          phone_number: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          phone_number?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      qr_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string
          id: string
          location_id: string
          signature: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          location_id: string
          signature?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          location_id?: string
          signature?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "qr_codes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: Json | null
          event: string
          id: string
          organization_id: string | null
          resource_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          event: string
          id?: string
          organization_id?: string | null
          resource_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          event?: string
          id?: string
          organization_id?: string | null
          resource_id?: string | null
        }
        Relationships: []
      }
      security_rate_limits: {
        Row: {
          attempts: number
          expires_at: string
          key: string
        }
        ComputedFields: never
        Insert: {
          attempts: number
          expires_at: string
          key: string
        }
        Update: {
          attempts?: number
          expires_at?: string
          key?: string
        }
        Relationships: []
      }
      subscription_cancellation_requests: {
        Row: {
          confirmation_code: string
          created_at: string
          id: string
          mp_cancelled: boolean
          organization_id: string
          reason: string | null
          requested_by: string
        }
        ComputedFields: never
        Insert: {
          confirmation_code: string
          created_at?: string
          id?: string
          mp_cancelled?: boolean
          organization_id: string
          reason?: string | null
          requested_by: string
        }
        Update: {
          confirmation_code?: string
          created_at?: string
          id?: string
          mp_cancelled?: boolean
          organization_id?: string
          reason?: string | null
          requested_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_cancellation_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vacation_balances: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          total_days: number
          updated_at: string
          used_days: number
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          total_days?: number
          updated_at?: string
          used_days?: number
          user_id: string
          year: number
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          total_days?: number
          updated_at?: string
          used_days?: number
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "vacation_balances_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vacation_requests: {
        Row: {
          created_at: string
          days_count: number
          end_date: string
          id: string
          organization_id: string
          reason: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: Database["public"]["Enums"]["vacation_request_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days_count: number
          end_date: string
          id?: string
          organization_id: string
          reason?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["vacation_request_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          days_count?: number
          end_date?: string
          id?: string
          organization_id?: string
          reason?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["vacation_request_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacation_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      work_shifts: {
        Row: {
          active_days: number[]
          created_at: string
          end_time: string
          entry_grace_minutes: number
          exit_grace_minutes: number
          id: string
          is_default: boolean
          name: string
          organization_id: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_days?: number[]
          created_at?: string
          end_time?: string
          entry_grace_minutes?: number
          exit_grace_minutes?: number
          id?: string
          is_default?: boolean
          name?: string
          organization_id: string
          start_time?: string
          updated_at?: string
        }
        Update: {
          active_days?: number[]
          created_at?: string
          end_time?: string
          entry_grace_minutes?: number
          exit_grace_minutes?: number
          id?: string
          is_default?: boolean
          name?: string
          organization_id?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_shifts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_security_quota: {
        Args: { _action: string; _actor: string }
        Returns: boolean
      }
      get_organization_access_status: {
        Args: { _org_id: string }
        Returns: Json
      }
      record_flexible_attendance: {
        Args: {
          _desired_event?: string
          _distance_meters?: number
          _flag_reason?: string
          _force?: boolean
          _gps_accuracy_m?: number
          _gps_lat?: number
          _gps_lng?: number
          _location: string
          _qr?: string
          _recorded_at?: string
          _request: string
          _selfie_path?: string
          _user: string
          _verification_method?: string
          _verification_status?: string
        }
        Returns: Json
      }
      record_verified_attendance: {
        Args: { _force?: boolean; _qr: string; _request: string; _user: string }
        Returns: Json
      }
    }
    Enums: {
      absence_status: "pending" | "approved" | "rejected"
      absence_type:
        | "unjustified"
        | "justified"
        | "medical_certificate"
        | "birth_leave"
        | "other_leave"
      app_role: "admin" | "user"
      document_category:
        | "curriculum"
        | "arca_registration"
        | "signed_receipt"
        | "other"
      document_status: "pending" | "approved" | "rejected"
      evaluation_status: "draft" | "completed" | "shared"
      vacation_request_status: "pending" | "approved" | "rejected" | "cancelled"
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
    Enums: {
      absence_status: ["pending", "approved", "rejected"],
      absence_type: [
        "unjustified",
        "justified",
        "medical_certificate",
        "birth_leave",
        "other_leave",
      ],
      app_role: ["admin", "user"],
      document_category: [
        "curriculum",
        "arca_registration",
        "signed_receipt",
        "other",
      ],
      document_status: ["pending", "approved", "rejected"],
      evaluation_status: ["draft", "completed", "shared"],
      vacation_request_status: ["pending", "approved", "rejected", "cancelled"],
    },
  },
} as const
