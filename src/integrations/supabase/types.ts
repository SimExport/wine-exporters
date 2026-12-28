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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      admin_invitations: {
        Row: {
          created_at: string
          domain_name: string | null
          email: string
          error_message: string | null
          id: string
          imported_count: number | null
          invitation_type: string
          invited_by: string | null
          invited_user_id: string | null
          mission_name: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain_name?: string | null
          email: string
          error_message?: string | null
          id?: string
          imported_count?: number | null
          invitation_type?: string
          invited_by?: string | null
          invited_user_id?: string | null
          mission_name?: string | null
          status: string
        }
        Update: {
          created_at?: string
          domain_name?: string | null
          email?: string
          error_message?: string | null
          id?: string
          imported_count?: number | null
          invitation_type?: string
          invited_by?: string | null
          invited_user_id?: string | null
          mission_name?: string | null
          status?: string
        }
        Relationships: []
      }
      admin_tasks: {
        Row: {
          admin_comment: string | null
          assignee: string | null
          campaign_id: string | null
          created_at: string
          id: string
          resolved_at: string | null
          status: string
          type: string
        }
        ComputedFields: never
        Insert: {
          admin_comment?: string | null
          assignee?: string | null
          campaign_id?: string | null
          created_at?: string
          id?: string
          resolved_at?: string | null
          status?: string
          type: string
        }
        Update: {
          admin_comment?: string | null
          assignee?: string | null
          campaign_id?: string | null
          created_at?: string
          id?: string
          resolved_at?: string | null
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      billing_accounts: {
        Row: {
          access_closed_at: string | null
          access_closed_reason: string | null
          access_until: string | null
          cancel_at_period_end: boolean
          closed_credits: Json | null
          created_at: string
          currency: string | null
          current_period_end: string | null
          paid_through: string | null
          price_id: string | null
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string | null
          synced_at: string | null
          unit_amount: number | null
          unpaid_amount: number | null
          unpaid_invoice_id: string | null
          unpaid_invoice_url: string | null
          unpaid_since: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_closed_at?: string | null
          access_closed_reason?: string | null
          access_until?: string | null
          cancel_at_period_end?: boolean
          closed_credits?: Json | null
          created_at?: string
          currency?: string | null
          current_period_end?: string | null
          paid_through?: string | null
          price_id?: string | null
          status?: string
          stripe_customer_id: string
          stripe_subscription_id?: string | null
          synced_at?: string | null
          unit_amount?: number | null
          unpaid_amount?: number | null
          unpaid_invoice_id?: string | null
          unpaid_invoice_url?: string | null
          unpaid_since?: string | null
          user_id: string
        }
        Update: {
          access_closed_at?: string | null
          access_closed_reason?: string | null
          access_until?: string | null
          cancel_at_period_end?: boolean
          closed_credits?: Json | null
          created_at?: string
          currency?: string | null
          current_period_end?: string | null
          paid_through?: string | null
          price_id?: string | null
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string | null
          synced_at?: string | null
          unit_amount?: number | null
          unpaid_amount?: number | null
          unpaid_invoice_id?: string | null
          unpaid_invoice_url?: string | null
          unpaid_since?: string | null
          user_id?: string
        }
        Relationships: []
      }
      billing_credit_grants: {
        Row: {
          granted_at: string
          invoice_id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          invoice_id: string
          kind: string
          user_id: string
        }
        Update: {
          granted_at?: string
          invoice_id?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      billing_reminders: {
        Row: {
          created_at: string
          invoice_id: string
          resend_id: string | null
          state: string
          step: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invoice_id: string
          resend_id?: string | null
          state?: string
          step: number
          user_id: string
        }
        Update: {
          created_at?: string
          invoice_id?: string
          resend_id?: string | null
          state?: string
          step?: number
          user_id?: string
        }
        Relationships: []
      }
      brochure_leads: {
        Row: {
          created_at: string
          domain_name: string
          email: string
          first_name: string
          id: string
          locale: string
          phone: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain_name: string
          email: string
          first_name: string
          id?: string
          locale?: string
          phone?: string | null
          source?: string
        }
        Update: {
          created_at?: string
          domain_name?: string
          email?: string
          first_name?: string
          id?: string
          locale?: string
          phone?: string | null
          source?: string
        }
        Relationships: []
      }
      buyer_contact_enrichment_emails: {
        Row: {
          buyer_contact_id: string
          confidence: string
          created_at: string
          email: string
          email_purpose: string | null
          id: string
          last_verified_at: string | null
          source_url: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_contact_id: string
          confidence?: string
          created_at?: string
          email: string
          email_purpose?: string | null
          id?: string
          last_verified_at?: string | null
          source_url?: string | null
        }
        Update: {
          buyer_contact_id?: string
          confidence?: string
          created_at?: string
          email?: string
          email_purpose?: string | null
          id?: string
          last_verified_at?: string | null
          source_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contact_enrichment_emails_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contact_enrichment_evidence: {
        Row: {
          buyer_contact_id: string
          confidence: string
          created_at: string
          field_name: string
          field_value: string | null
          id: string
          source_url: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_contact_id: string
          confidence?: string
          created_at?: string
          field_name: string
          field_value?: string | null
          id?: string
          source_url: string
          verified_at?: string
        }
        Update: {
          buyer_contact_id?: string
          confidence?: string
          created_at?: string
          field_name?: string
          field_value?: string | null
          id?: string
          source_url?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contact_enrichment_evidence_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contact_enrichment_people: {
        Row: {
          business_email: string | null
          business_phone: string | null
          buyer_contact_id: string
          confidence: string
          created_at: string
          full_name: string
          id: string
          job_title: string | null
          last_verified_at: string | null
          linkedin_url: string | null
          source_url: string | null
        }
        ComputedFields: never
        Insert: {
          business_email?: string | null
          business_phone?: string | null
          buyer_contact_id: string
          confidence?: string
          created_at?: string
          full_name: string
          id?: string
          job_title?: string | null
          last_verified_at?: string | null
          linkedin_url?: string | null
          source_url?: string | null
        }
        Update: {
          business_email?: string | null
          business_phone?: string | null
          buyer_contact_id?: string
          confidence?: string
          created_at?: string
          full_name?: string
          id?: string
          job_title?: string | null
          last_verified_at?: string | null
          linkedin_url?: string | null
          source_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contact_enrichment_people_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contact_enrichment_pilot: {
        Row: {
          additional_emails: string[] | null
          buyer_contact_id: string
          commercial_notes: string | null
          company_name: string
          company_type: string | null
          confidence: string
          country: string
          decision_makers: NonNullable<Json>
          description_fr: string | null
          direct_import_status: string
          distribution_channels: string[] | null
          featured_producers: string[] | null
          researched_at: string
          source_urls: string[]
          status: string
          wine_origins: string[] | null
          wine_styles: string[] | null
        }
        ComputedFields: never
        Insert: {
          additional_emails?: string[] | null
          buyer_contact_id: string
          commercial_notes?: string | null
          company_name: string
          company_type?: string | null
          confidence?: string
          country: string
          decision_makers?: NonNullable<Json>
          description_fr?: string | null
          direct_import_status?: string
          distribution_channels?: string[] | null
          featured_producers?: string[] | null
          researched_at?: string
          source_urls?: string[]
          status?: string
          wine_origins?: string[] | null
          wine_styles?: string[] | null
        }
        Update: {
          additional_emails?: string[] | null
          buyer_contact_id?: string
          commercial_notes?: string | null
          company_name?: string
          company_type?: string | null
          confidence?: string
          country?: string
          decision_makers?: NonNullable<Json>
          description_fr?: string | null
          direct_import_status?: string
          distribution_channels?: string[] | null
          featured_producers?: string[] | null
          researched_at?: string
          source_urls?: string[]
          status?: string
          wine_origins?: string[] | null
          wine_styles?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contact_enrichment_pilot_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: true
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contact_enrichment_runs: {
        Row: {
          batch: string
          buyer_contact_id: string
          claimed_at: string
          completed_at: string | null
          notes: string | null
          outcome: string
          source_urls: string[]
        }
        ComputedFields: never
        Insert: {
          batch: string
          buyer_contact_id: string
          claimed_at?: string
          completed_at?: string | null
          notes?: string | null
          outcome?: string
          source_urls?: string[]
        }
        Update: {
          batch?: string
          buyer_contact_id?: string
          claimed_at?: string
          completed_at?: string | null
          notes?: string | null
          outcome?: string
          source_urls?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contact_enrichment_runs_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: true
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contact_enrichments: {
        Row: {
          buyer_contact_id: string
          commercial_notes: string | null
          company_type: string | null
          confidence: string
          created_at: string
          description_en: string | null
          description_fr: string | null
          direct_import_status: string
          distribution_channels: string[]
          featured_producers: string[]
          last_enriched_at: string | null
          next_enrichment_at: string | null
          price_positioning: string | null
          source_urls: string[]
          status: string
          updated_at: string
          wine_appellations: string[]
          wine_origins: string[]
          wine_regions: string[]
          wine_specialties: string[]
          wine_styles: string[]
        }
        ComputedFields: never
        Insert: {
          buyer_contact_id: string
          commercial_notes?: string | null
          company_type?: string | null
          confidence?: string
          created_at?: string
          description_en?: string | null
          description_fr?: string | null
          direct_import_status?: string
          distribution_channels?: string[]
          featured_producers?: string[]
          last_enriched_at?: string | null
          next_enrichment_at?: string | null
          price_positioning?: string | null
          source_urls?: string[]
          status?: string
          updated_at?: string
          wine_appellations?: string[]
          wine_origins?: string[]
          wine_regions?: string[]
          wine_specialties?: string[]
          wine_styles?: string[]
        }
        Update: {
          buyer_contact_id?: string
          commercial_notes?: string | null
          company_type?: string | null
          confidence?: string
          created_at?: string
          description_en?: string | null
          description_fr?: string | null
          direct_import_status?: string
          distribution_channels?: string[]
          featured_producers?: string[]
          last_enriched_at?: string | null
          next_enrichment_at?: string | null
          price_positioning?: string | null
          source_urls?: string[]
          status?: string
          updated_at?: string
          wine_appellations?: string[]
          wine_origins?: string[]
          wine_regions?: string[]
          wine_specialties?: string[]
          wine_styles?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contact_enrichments_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: true
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_contacts: {
        Row: {
          Address: string | null
          city: string | null
          company_name: string | null
          country: string
          created_at: string
          email: string
          email_status: string | null
          Facebook: string | null
          full_address: string | null
          id: string
          import_batch_id: string | null
          Instagram: string | null
          last_verified_at: string | null
          LinkedIn: string | null
          phone: string | null
          postal_code: string | null
          source: string | null
          source_record_id: string | null
          state: string | null
          street: string | null
          trade_shows: string[]
          updated_at: string
          vat_number: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          Address?: string | null
          city?: string | null
          company_name?: string | null
          country: string
          created_at?: string
          email: string
          email_status?: string | null
          Facebook?: string | null
          full_address?: string | null
          id?: string
          import_batch_id?: string | null
          Instagram?: string | null
          last_verified_at?: string | null
          LinkedIn?: string | null
          phone?: string | null
          postal_code?: string | null
          source?: string | null
          source_record_id?: string | null
          state?: string | null
          street?: string | null
          trade_shows?: string[]
          updated_at?: string
          vat_number?: string | null
          website_url?: string | null
        }
        Update: {
          Address?: string | null
          city?: string | null
          company_name?: string | null
          country?: string
          created_at?: string
          email?: string
          email_status?: string | null
          Facebook?: string | null
          full_address?: string | null
          id?: string
          import_batch_id?: string | null
          Instagram?: string | null
          last_verified_at?: string | null
          LinkedIn?: string | null
          phone?: string | null
          postal_code?: string | null
          source?: string | null
          source_record_id?: string | null
          state?: string | null
          street?: string | null
          trade_shows?: string[]
          updated_at?: string
          vat_number?: string | null
          website_url?: string | null
        }
        Relationships: []
      }
      buyer_contacts_import_staging: {
        Row: {
          batch_id: string
          company_name: string | null
          country: string | null
          created_at: string
          email: string | null
          email_normalized: string | null
          email_status: string | null
          id: string
          match_status: string | null
          matched_buyer_contact_id: string | null
          notes: string | null
          phone: string | null
          source_record_id: string | null
          vat_number: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          company_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          email_normalized?: string | null
          email_status?: string | null
          id?: string
          match_status?: string | null
          matched_buyer_contact_id?: string | null
          notes?: string | null
          phone?: string | null
          source_record_id?: string | null
          vat_number?: string | null
        }
        Update: {
          batch_id?: string
          company_name?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          email_normalized?: string | null
          email_status?: string | null
          id?: string
          match_status?: string | null
          matched_buyer_contact_id?: string | null
          notes?: string | null
          phone?: string | null
          source_record_id?: string | null
          vat_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_contacts_import_staging_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_contacts_import_staging_matched_buyer_contact_id_fkey"
            columns: ["matched_buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_email_logs: {
        Row: {
          bcc: string | null
          campaign_id: string | null
          created_at: string
          error_message: string | null
          event_type: string
          id: string
          recipient: string
          resend_id: string | null
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          bcc?: string | null
          campaign_id?: string | null
          created_at?: string
          error_message?: string | null
          event_type: string
          id?: string
          recipient: string
          resend_id?: string | null
          status: string
          subject?: string | null
        }
        Update: {
          bcc?: string | null
          campaign_id?: string | null
          created_at?: string
          error_message?: string | null
          event_type?: string
          id?: string
          recipient?: string
          resend_id?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: []
      }
      campaign_events: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          payload: Json | null
          type: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          payload?: Json | null
          type: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          payload?: Json | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_excluded_contacts: {
        Row: {
          campaign_id: string
          contact_data: NonNullable<Json>
          excluded_at: string
          exclusion_reason: string
          id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          contact_data: NonNullable<Json>
          excluded_at?: string
          exclusion_reason: string
          id: string
        }
        Update: {
          campaign_id?: string
          contact_data?: NonNullable<Json>
          excluded_at?: string
          exclusion_reason?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_excluded_contacts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_interested_contacts: {
        Row: {
          added_to_crm_by: string[]
          bdd_enrichment_checked_at: string | null
          campaign_id: string
          company_name: string
          contact_name: string | null
          country: string | null
          created_at: string
          description: string | null
          email: string | null
          id: string
          message: string | null
          origin: string
          phone: string | null
          recommended_actions: string | null
          score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_to_crm_by?: string[]
          bdd_enrichment_checked_at?: string | null
          campaign_id: string
          company_name: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          message?: string | null
          origin?: string
          phone?: string | null
          recommended_actions?: string | null
          score?: number | null
          updated_at?: string
        }
        Update: {
          added_to_crm_by?: string[]
          bdd_enrichment_checked_at?: string | null
          campaign_id?: string
          company_name?: string
          contact_name?: string | null
          country?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          message?: string | null
          origin?: string
          phone?: string | null
          recommended_actions?: string | null
          score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_interested_contacts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_reports: {
        Row: {
          campaign_name: string
          created_at: string
          file_format: string | null
          file_name: string | null
          file_size: number | null
          file_url: string
          id: string
          notified_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_name: string
          created_at?: string
          file_format?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url: string
          id?: string
          notified_at?: string | null
          user_id: string
        }
        Update: {
          campaign_name?: string
          created_at?: string
          file_format?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string
          id?: string
          notified_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      campaign_result_jobs: {
        Row: {
          attempts: number
          campaign_id: string
          created_at: string
          hold_notification: boolean
          hops: number
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string
          notification_attempted_at: string | null
          notification_sent_at: string | null
          notification_state: string
          resend_id: string | null
          stage: string
          status: string
          sync_emails: Json | null
          sync_process_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id: string
          created_at?: string
          hold_notification?: boolean
          hops?: number
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          notification_attempted_at?: string | null
          notification_sent_at?: string | null
          notification_state?: string
          resend_id?: string | null
          stage?: string
          status?: string
          sync_emails?: Json | null
          sync_process_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          created_at?: string
          hold_notification?: boolean
          hops?: number
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          notification_attempted_at?: string | null
          notification_sent_at?: string | null
          notification_state?: string
          resend_id?: string | null
          stage?: string
          status?: string
          sync_emails?: Json | null
          sync_process_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_result_jobs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_result_operation_locks: {
        Row: {
          campaign_id: string
          created_at: string
          expires_at: string
          token: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          expires_at?: string
          token?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          expires_at?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_result_operation_locks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_send_queue: {
        Row: {
          approved_at: string
          approved_by: string | null
          attempted_at: string | null
          campaign_id: string
          created_at: string
          error: string | null
          scheduled_at: string | null
          sent_at: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          attempted_at?: string | null
          campaign_id: string
          created_at?: string
          error?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          attempted_at?: string | null
          campaign_id?: string
          created_at?: string
          error?: string | null
          scheduled_at?: string | null
          sent_at?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_send_queue_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: true
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          admin_reviewer: string | null
          audience_estimate: number | null
          blacklist_buyer_ids: string[] | null
          brevo_campaign_id: number | null
          channels: string[] | null
          client_note: string | null
          created_at: string
          credit_consumed_at: string | null
          cuvees: string[] | null
          daily_cap: number | null
          doc_presentation: string | null
          doc_pricelist: string | null
          doc_techs: string[] | null
          email_content: Json | null
          email_generated_at: string | null
          email_generation_count: number
          exclude_recent_days: number | null
          id: string
          language: string | null
          launched_at: string | null
          managed_by_bo: boolean | null
          markets: string[] | null
          message_html: string | null
          message_text: string | null
          name: string
          open_to_other_markets: boolean
          price_max: number | null
          price_min: number | null
          reply_to: string | null
          schedule_at: string | null
          segments: string[] | null
          selected_wines: string[] | null
          send_as_name: string | null
          send_error: string | null
          send_now: boolean | null
          send_started_at: string | null
          seq2_delay_days: number | null
          seq3_delay_days: number | null
          sequence_enabled: boolean | null
          stats_bounces: number | null
          stats_clicks: number | null
          stats_opens: number | null
          stats_replies: number | null
          status: string
          subject_selected: string | null
          subject_variants: string[] | null
          target_markets: string[]
          techs_link: string | null
          updated_at: string
          user_id: string
          validated_at: string | null
          validation_requested_at: string | null
          volume_band: string | null
        }
        ComputedFields: never
        Insert: {
          admin_reviewer?: string | null
          audience_estimate?: number | null
          blacklist_buyer_ids?: string[] | null
          brevo_campaign_id?: number | null
          channels?: string[] | null
          client_note?: string | null
          created_at?: string
          credit_consumed_at?: string | null
          cuvees?: string[] | null
          daily_cap?: number | null
          doc_presentation?: string | null
          doc_pricelist?: string | null
          doc_techs?: string[] | null
          email_content?: Json | null
          email_generated_at?: string | null
          email_generation_count?: number
          exclude_recent_days?: number | null
          id?: string
          language?: string | null
          launched_at?: string | null
          managed_by_bo?: boolean | null
          markets?: string[] | null
          message_html?: string | null
          message_text?: string | null
          name: string
          open_to_other_markets?: boolean
          price_max?: number | null
          price_min?: number | null
          reply_to?: string | null
          schedule_at?: string | null
          segments?: string[] | null
          selected_wines?: string[] | null
          send_as_name?: string | null
          send_error?: string | null
          send_now?: boolean | null
          send_started_at?: string | null
          seq2_delay_days?: number | null
          seq3_delay_days?: number | null
          sequence_enabled?: boolean | null
          stats_bounces?: number | null
          stats_clicks?: number | null
          stats_opens?: number | null
          stats_replies?: number | null
          status?: string
          subject_selected?: string | null
          subject_variants?: string[] | null
          target_markets: string[]
          techs_link?: string | null
          updated_at?: string
          user_id: string
          validated_at?: string | null
          validation_requested_at?: string | null
          volume_band?: string | null
        }
        Update: {
          admin_reviewer?: string | null
          audience_estimate?: number | null
          blacklist_buyer_ids?: string[] | null
          brevo_campaign_id?: number | null
          channels?: string[] | null
          client_note?: string | null
          created_at?: string
          credit_consumed_at?: string | null
          cuvees?: string[] | null
          daily_cap?: number | null
          doc_presentation?: string | null
          doc_pricelist?: string | null
          doc_techs?: string[] | null
          email_content?: Json | null
          email_generated_at?: string | null
          email_generation_count?: number
          exclude_recent_days?: number | null
          id?: string
          language?: string | null
          launched_at?: string | null
          managed_by_bo?: boolean | null
          markets?: string[] | null
          message_html?: string | null
          message_text?: string | null
          name?: string
          open_to_other_markets?: boolean
          price_max?: number | null
          price_min?: number | null
          reply_to?: string | null
          schedule_at?: string | null
          segments?: string[] | null
          selected_wines?: string[] | null
          send_as_name?: string | null
          send_error?: string | null
          send_now?: boolean | null
          send_started_at?: string | null
          seq2_delay_days?: number | null
          seq3_delay_days?: number | null
          sequence_enabled?: boolean | null
          stats_bounces?: number | null
          stats_clicks?: number | null
          stats_opens?: number | null
          stats_replies?: number | null
          status?: string
          subject_selected?: string | null
          subject_variants?: string[] | null
          target_markets?: string[]
          techs_link?: string | null
          updated_at?: string
          user_id?: string
          validated_at?: string | null
          validation_requested_at?: string | null
          volume_band?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_doc_presentation_fkey"
            columns: ["doc_presentation"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_doc_pricelist_fkey"
            columns: ["doc_pricelist"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_campaigns_user_settings"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_settings"
            referencedColumns: ["user_id"]
          },
        ]
      }
      demo_requests: {
        Row: {
          annual_volume: string | null
          consent: boolean
          created_at: string
          domain_name: string
          email: string
          first_name: string
          id: string
          last_name: string
          message: string | null
          region: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_volume?: string | null
          consent?: boolean
          created_at?: string
          domain_name: string
          email: string
          first_name: string
          id?: string
          last_name: string
          message?: string | null
          region?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          annual_volume?: string | null
          consent?: boolean
          created_at?: string
          domain_name?: string
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          message?: string | null
          region?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      directory_country_guides: {
        Row: {
          country_code: string
          created_at: string
          demand_notes: string | null
          faq: NonNullable<Json>
          h1: string
          how_to_approach: string | null
          id: string
          importer_types: string | null
          intro: string
          key_figures: NonNullable<Json>
          language: string
          market_overview: string
          meta_description: string | null
          meta_title: string | null
          published_at: string | null
          related_article_slugs: string[]
          sources: NonNullable<Json>
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          created_at?: string
          demand_notes?: string | null
          faq?: NonNullable<Json>
          h1: string
          how_to_approach?: string | null
          id?: string
          importer_types?: string | null
          intro: string
          key_figures?: NonNullable<Json>
          language?: string
          market_overview: string
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          related_article_slugs?: string[]
          sources?: NonNullable<Json>
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          country_code?: string
          created_at?: string
          demand_notes?: string | null
          faq?: NonNullable<Json>
          h1?: string
          how_to_approach?: string | null
          id?: string
          importer_types?: string | null
          intro?: string
          key_figures?: NonNullable<Json>
          language?: string
          market_overview?: string
          meta_description?: string | null
          meta_title?: string | null
          published_at?: string | null
          related_article_slugs?: string[]
          sources?: NonNullable<Json>
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      documents: {
        Row: {
          category: string
          created_at: string
          cuvee: string | null
          file_name: string
          file_size: number
          file_url: string
          format: string | null
          id: string
          language: string | null
          related_wine: string | null
          tags: string[] | null
          title: string
          updated_at: string
          user_id: string
          vintage: number | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          cuvee?: string | null
          file_name: string
          file_size: number
          file_url: string
          format?: string | null
          id?: string
          language?: string | null
          related_wine?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          user_id: string
          vintage?: number | null
        }
        Update: {
          category?: string
          created_at?: string
          cuvee?: string | null
          file_name?: string
          file_size?: number
          file_url?: string
          format?: string | null
          id?: string
          language?: string | null
          related_wine?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
          vintage?: number | null
        }
        Relationships: []
      }
      gmail_connections: {
        Row: {
          connected_at: string | null
          email: string | null
          generation: string
          google_subject: string | null
          token_cipher: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          email?: string | null
          generation?: string
          google_subject?: string | null
          token_cipher?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          connected_at?: string | null
          email?: string | null
          generation?: string
          google_subject?: string | null
          token_cipher?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      gmail_messages: {
        Row: {
          body: string
          created_at: string
          document_ids: string[]
          fingerprint: string
          id: string
          lead_id: string | null
          provider_id: string | null
          recipient: string
          reminder: boolean
          request_key: string
          sent_at: string | null
          source_id: string
          source_kind: string
          status: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          document_ids: string[]
          fingerprint: string
          id?: string
          lead_id?: string | null
          provider_id?: string | null
          recipient: string
          reminder?: boolean
          request_key: string
          sent_at?: string | null
          source_id: string
          source_kind: string
          status: string
          subject: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          document_ids?: string[]
          fingerprint?: string
          id?: string
          lead_id?: string | null
          provider_id?: string | null
          recipient?: string
          reminder?: boolean
          request_key?: string
          sent_at?: string | null
          source_id?: string
          source_kind?: string
          status?: string
          subject?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_oauth_states: {
        Row: {
          binder_hash: string
          expires_at: string
          flow_cipher: string
          generation: string
          state_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          binder_hash: string
          expires_at: string
          flow_cipher: string
          generation: string
          state_hash: string
          user_id: string
        }
        Update: {
          binder_hash?: string
          expires_at?: string
          flow_cipher?: string
          generation?: string
          state_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      import_batches: {
        Row: {
          committed_at: string | null
          country: string
          created_at: string
          filename: string | null
          id: string
          matched_rows: number
          new_rows: number
          no_email_rows: number
          review_rows: number
          source: string | null
          status: string
          total_rows: number
        }
        ComputedFields: never
        Insert: {
          committed_at?: string | null
          country: string
          created_at?: string
          filename?: string | null
          id?: string
          matched_rows?: number
          new_rows?: number
          no_email_rows?: number
          review_rows?: number
          source?: string | null
          status?: string
          total_rows?: number
        }
        Update: {
          committed_at?: string | null
          country?: string
          created_at?: string
          filename?: string | null
          id?: string
          matched_rows?: number
          new_rows?: number
          no_email_rows?: number
          review_rows?: number
          source?: string | null
          status?: string
          total_rows?: number
        }
        Relationships: []
      }
      importer_opportunity_submissions: {
        Row: {
          company_name: string
          consent_direct_contact: boolean
          consent_publish: boolean
          country: string
          created_at: string
          email: string
          full_name: string
          id: string
          locale: string
          origins: string
          phone: string | null
          price_range: string | null
          public_opportunity_id: string | null
          requirements: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sample_address: string | null
          source: string
          status: string
          volume: string | null
          wine_styles: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          consent_direct_contact?: boolean
          consent_publish: boolean
          country: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          locale?: string
          origins: string
          phone?: string | null
          price_range?: string | null
          public_opportunity_id?: string | null
          requirements?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sample_address?: string | null
          source?: string
          status?: string
          volume?: string | null
          wine_styles: string
        }
        Update: {
          company_name?: string
          consent_direct_contact?: boolean
          consent_publish?: boolean
          country?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          locale?: string
          origins?: string
          phone?: string | null
          price_range?: string | null
          public_opportunity_id?: string | null
          requirements?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sample_address?: string | null
          source?: string
          status?: string
          volume?: string | null
          wine_styles?: string
        }
        Relationships: [
          {
            foreignKeyName: "importer_opportunity_submissions_public_opportunity_id_fkey"
            columns: ["public_opportunity_id"]
            isOneToOne: false
            referencedRelation: "importer_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      importer_requests: {
        Row: {
          company_name: string
          country: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          origins: string | null
          origins_en: string | null
          origins_fr: string | null
          phone: string | null
          requirements: string | null
          requirements_en: string | null
          requirements_fr: string | null
          status: string
          submitted_at: string | null
          volume: string | null
          volume_en: string | null
          volume_fr: string | null
          wine_styles: string | null
          wine_styles_en: string | null
          wine_styles_fr: string | null
        }
        ComputedFields: never
        Insert: {
          company_name: string
          country?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          origins?: string | null
          origins_en?: string | null
          origins_fr?: string | null
          phone?: string | null
          requirements?: string | null
          requirements_en?: string | null
          requirements_fr?: string | null
          status?: string
          submitted_at?: string | null
          volume?: string | null
          volume_en?: string | null
          volume_fr?: string | null
          wine_styles?: string | null
          wine_styles_en?: string | null
          wine_styles_fr?: string | null
        }
        Update: {
          company_name?: string
          country?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          origins?: string | null
          origins_en?: string | null
          origins_fr?: string | null
          phone?: string | null
          requirements?: string | null
          requirements_en?: string | null
          requirements_fr?: string | null
          status?: string
          submitted_at?: string | null
          volume?: string | null
          volume_en?: string | null
          volume_fr?: string | null
          wine_styles?: string | null
          wine_styles_en?: string | null
          wine_styles_fr?: string | null
        }
        Relationships: []
      }
      lead_reminder_notifications: {
        Row: {
          claim_id: string
          claimed_at: string
          lead_id: string
          notified_at: string | null
          remind_at: string
          remind_note: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          claim_id?: string
          claimed_at?: string
          lead_id: string
          notified_at?: string | null
          remind_at: string
          remind_note?: string | null
          state?: string
        }
        Update: {
          claim_id?: string
          claimed_at?: string
          lead_id?: string
          notified_at?: string | null
          remind_at?: string
          remind_note?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_reminder_notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          archived_at: string | null
          buyer_contact_id: string | null
          buyer_id: string
          campaign_id: string | null
          city: string | null
          company_name: string | null
          country: string | null
          created_at: string
          created_by: string | null
          email: string | null
          estimated_amount: number | null
          first_name: string | null
          id: string
          import_key: string | null
          importer_description: string | null
          last_activity_at: string | null
          last_name: string | null
          lost_reason: string | null
          market: string
          message_snippet: string | null
          mission_name: string | null
          next_action: string | null
          next_action_at: string | null
          order_amount: number | null
          order_details: string | null
          order_won: boolean | null
          owner_notes: string | null
          phone: string | null
          postal_code: string | null
          prospect_status: Database["public"]["Enums"]["prospect_status"] | null
          relevance_reason: string | null
          remind_at: string | null
          remind_note: string | null
          requested_actions:
            | Database["public"]["Enums"]["requested_action"][]
            | null
          requested_other: string | null
          samples_sent_at: string | null
          source: string
          source_ref: string | null
          source_relevance: string | null
          source_score: number | null
          stage_id: string | null
          status: string | null
          tally_response_id: string | null
          tally_response_url: string | null
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          archived_at?: string | null
          buyer_contact_id?: string | null
          buyer_id: string
          campaign_id?: string | null
          city?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          estimated_amount?: number | null
          first_name?: string | null
          id?: string
          import_key?: string | null
          importer_description?: string | null
          last_activity_at?: string | null
          last_name?: string | null
          lost_reason?: string | null
          market: string
          message_snippet?: string | null
          mission_name?: string | null
          next_action?: string | null
          next_action_at?: string | null
          order_amount?: number | null
          order_details?: string | null
          order_won?: boolean | null
          owner_notes?: string | null
          phone?: string | null
          postal_code?: string | null
          prospect_status?:
            | Database["public"]["Enums"]["prospect_status"]
            | null
          relevance_reason?: string | null
          remind_at?: string | null
          remind_note?: string | null
          requested_actions?:
            | Database["public"]["Enums"]["requested_action"][]
            | null
          requested_other?: string | null
          samples_sent_at?: string | null
          source?: string
          source_ref?: string | null
          source_relevance?: string | null
          source_score?: number | null
          stage_id?: string | null
          status?: string | null
          tally_response_id?: string | null
          tally_response_url?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          archived_at?: string | null
          buyer_contact_id?: string | null
          buyer_id?: string
          campaign_id?: string | null
          city?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          estimated_amount?: number | null
          first_name?: string | null
          id?: string
          import_key?: string | null
          importer_description?: string | null
          last_activity_at?: string | null
          last_name?: string | null
          lost_reason?: string | null
          market?: string
          message_snippet?: string | null
          mission_name?: string | null
          next_action?: string | null
          next_action_at?: string | null
          order_amount?: number | null
          order_details?: string | null
          order_won?: boolean | null
          owner_notes?: string | null
          phone?: string | null
          postal_code?: string | null
          prospect_status?:
            | Database["public"]["Enums"]["prospect_status"]
            | null
          relevance_reason?: string | null
          remind_at?: string | null
          remind_note?: string | null
          requested_actions?:
            | Database["public"]["Enums"]["requested_action"][]
            | null
          requested_other?: string | null
          samples_sent_at?: string | null
          source?: string
          source_ref?: string | null
          source_relevance?: string | null
          source_score?: number | null
          stage_id?: string | null
          status?: string | null
          tally_response_id?: string | null
          tally_response_url?: string | null
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_smtp_limits: {
        Row: {
          attempts: number
          started: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          started?: string
          user_id: string
        }
        Update: {
          attempts?: number
          started?: string
          user_id?: string
        }
        Relationships: []
      }
      media: {
        Row: {
          created_at: string
          credit: string | null
          file_url: string
          id: string
          sort_index: number | null
          thumbnail_url: string | null
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit?: string | null
          file_url: string
          id?: string
          sort_index?: number | null
          thumbnail_url?: string | null
          title: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credit?: string | null
          file_url?: string
          id?: string
          sort_index?: number | null
          thumbnail_url?: string | null
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunity_archives: {
        Row: {
          created_at: string
          opportunity_id: string
          opportunity_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          opportunity_id: string
          opportunity_type: string
          user_id?: string
        }
        Update: {
          created_at?: string
          opportunity_id?: string
          opportunity_type?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunity_email_drafts: {
        Row: {
          claim_token: string | null
          claimed_at: string | null
          created_at: string
          email_body: string
          email_subject: string
          id: string
          locale: string | null
          opportunity_id: string
          opportunity_type: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claim_token?: string | null
          claimed_at?: string | null
          created_at?: string
          email_body?: string
          email_subject?: string
          id?: string
          locale?: string | null
          opportunity_id: string
          opportunity_type: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          claim_token?: string | null
          claimed_at?: string | null
          created_at?: string
          email_body?: string
          email_subject?: string
          id?: string
          locale?: string | null
          opportunity_id?: string
          opportunity_type?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunity_notification_batches: {
        Row: {
          accepted_at: string | null
          attempted_at: string | null
          created_at: string
          error_message: string | null
          id: string
          idempotency_key: string
          operation_id: string
          resend_id: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          attempted_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key: string
          operation_id: string
          resend_id?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          attempted_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string
          operation_id?: string
          resend_id?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_notification_batches_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "opportunity_notification_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_notification_operations: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          expected_total: number | null
          historical: boolean
          id: string
          preload_complete: boolean
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          expected_total?: number | null
          historical?: boolean
          id?: string
          preload_complete?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          expected_total?: number | null
          historical?: boolean
          id?: string
          preload_complete?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      opportunity_notification_recipients: {
        Row: {
          accepted_at: string | null
          batch_id: string | null
          created_at: string
          email: string
          id: string
          operation_id: string
          resend_id: string | null
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          batch_id?: string | null
          created_at?: string
          email: string
          id?: string
          operation_id: string
          resend_id?: string | null
          state?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          batch_id?: string | null
          created_at?: string
          email?: string
          id?: string
          operation_id?: string
          resend_id?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_notification_recipients_operation_id_batch_id_fkey"
            columns: ["operation_id", "batch_id"]
            isOneToOne: false
            referencedRelation: "opportunity_notification_batches"
            referencedColumns: ["operation_id", "id"]
          },
          {
            foreignKeyName: "opportunity_notification_recipients_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "opportunity_notification_operations"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_views: {
        Row: {
          id: string
          opportunity_id: string
          opportunity_type: string
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          opportunity_id: string
          opportunity_type: string
          user_id: string
          viewed_at?: string
        }
        Update: {
          id?: string
          opportunity_id?: string
          opportunity_type?: string
          user_id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      pipeline_stages: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          position: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          position?: number
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          position?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          aoc: string | null
          avoid_markets: string | null
          bottles_per_year: number | null
          campaigns_remaining: number | null
          certifications: string[] | null
          contact_name: string | null
          created_at: string
          current_markets: string | null
          cuvees: string[] | null
          description: string | null
          domain_name: string | null
          grape_varieties: string[] | null
          id: string
          is_published: boolean | null
          location: string | null
          onboarding_completed: boolean
          onboarding_dismissed_at: string | null
          online_video_url: string | null
          organic_body: string | null
          organic_conversion: boolean | null
          organic_year: number | null
          priority_markets: string | null
          social_media: Json | null
          sourcing_requests_remaining: number
          strengths: string[] | null
          stripe_customer_id: string | null
          subscription_plan: string | null
          surface_area: number | null
          target_buyer_description: string | null
          updated_at: string
          user_id: string
          website: string | null
          wine_colors: string[] | null
          wine_types: string[] | null
        }
        ComputedFields: never
        Insert: {
          aoc?: string | null
          avoid_markets?: string | null
          bottles_per_year?: number | null
          campaigns_remaining?: number | null
          certifications?: string[] | null
          contact_name?: string | null
          created_at?: string
          current_markets?: string | null
          cuvees?: string[] | null
          description?: string | null
          domain_name?: string | null
          grape_varieties?: string[] | null
          id?: string
          is_published?: boolean | null
          location?: string | null
          onboarding_completed?: boolean
          onboarding_dismissed_at?: string | null
          online_video_url?: string | null
          organic_body?: string | null
          organic_conversion?: boolean | null
          organic_year?: number | null
          priority_markets?: string | null
          social_media?: Json | null
          sourcing_requests_remaining?: number
          strengths?: string[] | null
          stripe_customer_id?: string | null
          subscription_plan?: string | null
          surface_area?: number | null
          target_buyer_description?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
          wine_colors?: string[] | null
          wine_types?: string[] | null
        }
        Update: {
          aoc?: string | null
          avoid_markets?: string | null
          bottles_per_year?: number | null
          campaigns_remaining?: number | null
          certifications?: string[] | null
          contact_name?: string | null
          created_at?: string
          current_markets?: string | null
          cuvees?: string[] | null
          description?: string | null
          domain_name?: string | null
          grape_varieties?: string[] | null
          id?: string
          is_published?: boolean | null
          location?: string | null
          onboarding_completed?: boolean
          onboarding_dismissed_at?: string | null
          online_video_url?: string | null
          organic_body?: string | null
          organic_conversion?: boolean | null
          organic_year?: number | null
          priority_markets?: string | null
          social_media?: Json | null
          sourcing_requests_remaining?: number
          strengths?: string[] | null
          stripe_customer_id?: string | null
          subscription_plan?: string | null
          surface_area?: number | null
          target_buyer_description?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
          wine_colors?: string[] | null
          wine_types?: string[] | null
        }
        Relationships: []
      }
      prospect_market_searches: {
        Row: {
          additional_context: string | null
          admin_notification_error: string | null
          admin_notification_sent_at: string | null
          appellations_cuvees: string | null
          campaign: string | null
          certifications: string[] | null
          contact_name: string | null
          created_at: string
          email: string | null
          exclusions: string | null
          export_price_range: string | null
          id: string
          importer_preferences: string[] | null
          phone: string | null
          processed_at: string | null
          processing_error: string | null
          referrer: string | null
          result_json: Json | null
          result_summary: string | null
          source: string | null
          status: string
          target_country: string | null
          website: string | null
          wine_types: string[] | null
          winery_location: string | null
          winery_name: string | null
        }
        ComputedFields: never
        Insert: {
          additional_context?: string | null
          admin_notification_error?: string | null
          admin_notification_sent_at?: string | null
          appellations_cuvees?: string | null
          campaign?: string | null
          certifications?: string[] | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          exclusions?: string | null
          export_price_range?: string | null
          id?: string
          importer_preferences?: string[] | null
          phone?: string | null
          processed_at?: string | null
          processing_error?: string | null
          referrer?: string | null
          result_json?: Json | null
          result_summary?: string | null
          source?: string | null
          status?: string
          target_country?: string | null
          website?: string | null
          wine_types?: string[] | null
          winery_location?: string | null
          winery_name?: string | null
        }
        Update: {
          additional_context?: string | null
          admin_notification_error?: string | null
          admin_notification_sent_at?: string | null
          appellations_cuvees?: string | null
          campaign?: string | null
          certifications?: string[] | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          exclusions?: string | null
          export_price_range?: string | null
          id?: string
          importer_preferences?: string[] | null
          phone?: string | null
          processed_at?: string | null
          processing_error?: string | null
          referrer?: string | null
          result_json?: Json | null
          result_summary?: string | null
          source?: string | null
          status?: string
          target_country?: string | null
          website?: string | null
          wine_types?: string[] | null
          winery_location?: string | null
          winery_name?: string | null
        }
        Relationships: []
      }
      prospect_notes: {
        Row: {
          body: string
          created_at: string
          id: string
          lead_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          lead_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          lead_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prospect_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      roadmap_votes: {
        Row: {
          created_at: string
          feature_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          feature_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      sample_items: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          lead_id: string
          quantity: number
          updated_at: string
          wine_id: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          lead_id: string
          quantity: number
          updated_at?: string
          wine_id?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          quantity?: number
          updated_at?: string
          wine_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sample_items_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sample_items_wine_id_fkey"
            columns: ["wine_id"]
            isOneToOne: false
            referencedRelation: "wines"
            referencedColumns: ["id"]
          },
        ]
      }
      seo_articles: {
        Row: {
          author: string | null
          canonical_url: string | null
          category: string | null
          content: string
          content_type: string
          country: string | null
          created_at: string
          cta_type: string | null
          excerpt: string | null
          faq: NonNullable<Json>
          featured_image: string | null
          focus_keyword: string | null
          id: string
          is_featured: boolean
          language: string
          meta_description: string | null
          meta_title: string | null
          og_image: string | null
          published_at: string | null
          reading_time: number | null
          related_article_ids: string[]
          seo_title: string | null
          slug: string
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          canonical_url?: string | null
          category?: string | null
          content?: string
          content_type?: string
          country?: string | null
          created_at?: string
          cta_type?: string | null
          excerpt?: string | null
          faq?: NonNullable<Json>
          featured_image?: string | null
          focus_keyword?: string | null
          id?: string
          is_featured?: boolean
          language?: string
          meta_description?: string | null
          meta_title?: string | null
          og_image?: string | null
          published_at?: string | null
          reading_time?: number | null
          related_article_ids?: string[]
          seo_title?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          author?: string | null
          canonical_url?: string | null
          category?: string | null
          content?: string
          content_type?: string
          country?: string | null
          created_at?: string
          cta_type?: string | null
          excerpt?: string | null
          faq?: NonNullable<Json>
          featured_image?: string | null
          focus_keyword?: string | null
          id?: string
          is_featured?: boolean
          language?: string
          meta_description?: string | null
          meta_title?: string | null
          og_image?: string | null
          published_at?: string | null
          reading_time?: number | null
          related_article_ids?: string[]
          seo_title?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sourcing_requests: {
        Row: {
          admin_note: string | null
          archived_at: string | null
          created_at: string
          error_message: string | null
          id: string
          processing_completed_at: string | null
          processing_started_at: string | null
          result_file_format: string | null
          result_file_name: string | null
          result_file_size: number | null
          result_file_url: string | null
          result_json: Json | null
          result_summary: string | null
          states_filter: string[] | null
          status: string
          target_market: string
          updated_at: string
          user_id: string
          validated_at: string | null
          validated_by: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          archived_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          processing_completed_at?: string | null
          processing_started_at?: string | null
          result_file_format?: string | null
          result_file_name?: string | null
          result_file_size?: number | null
          result_file_url?: string | null
          result_json?: Json | null
          result_summary?: string | null
          states_filter?: string[] | null
          status?: string
          target_market: string
          updated_at?: string
          user_id: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          admin_note?: string | null
          archived_at?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          processing_completed_at?: string | null
          processing_started_at?: string | null
          result_file_format?: string | null
          result_file_name?: string | null
          result_file_size?: number | null
          result_file_url?: string | null
          result_json?: Json | null
          result_summary?: string | null
          states_filter?: string[] | null
          status?: string
          target_market?: string
          updated_at?: string
          user_id?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: []
      }
      stripe_invitation_jobs: {
        Row: {
          attempts: number
          created_at: string
          email: string
          invite_sent: boolean
          invoice_id: string
          last_error: string | null
          status: string
          stripe_customer_id: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          email: string
          invite_sent?: boolean
          invoice_id: string
          last_error?: string | null
          status?: string
          stripe_customer_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          email?: string
          invite_sent?: boolean
          invoice_id?: string
          last_error?: string | null
          status?: string
          stripe_customer_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          category: string
          created_at: string
          id: string
          message: string
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          message: string
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          message?: string
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      system_incidents: {
        Row: {
          alert_attempts: number
          alert_error: string | null
          alert_sent_at: string | null
          alert_state: string
          category: string
          created_at: string
          dedupe_key: string
          first_seen_at: string
          human_message: string
          human_title: string
          id: string
          last_seen_at: string
          occurrences: number
          resolved_alert_attempts: number
          resolved_alert_error: string | null
          resolved_alert_sent_at: string | null
          resolved_alert_state: string
          resolved_at: string | null
          resource_id: string | null
          resource_name: string | null
          resource_type: string | null
          severity: string
          source: string
          status: string
          technical_message: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_attempts?: number
          alert_error?: string | null
          alert_sent_at?: string | null
          alert_state?: string
          category: string
          created_at?: string
          dedupe_key: string
          first_seen_at?: string
          human_message: string
          human_title: string
          id?: string
          last_seen_at?: string
          occurrences?: number
          resolved_alert_attempts?: number
          resolved_alert_error?: string | null
          resolved_alert_sent_at?: string | null
          resolved_alert_state?: string
          resolved_at?: string | null
          resource_id?: string | null
          resource_name?: string | null
          resource_type?: string | null
          severity: string
          source: string
          status?: string
          technical_message?: string | null
          updated_at?: string
        }
        Update: {
          alert_attempts?: number
          alert_error?: string | null
          alert_sent_at?: string | null
          alert_state?: string
          category?: string
          created_at?: string
          dedupe_key?: string
          first_seen_at?: string
          human_message?: string
          human_title?: string
          id?: string
          last_seen_at?: string
          occurrences?: number
          resolved_alert_attempts?: number
          resolved_alert_error?: string | null
          resolved_alert_sent_at?: string | null
          resolved_alert_state?: string
          resolved_at?: string | null
          resource_id?: string | null
          resource_name?: string | null
          resource_type?: string | null
          severity?: string
          source?: string
          status?: string
          technical_message?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tender_agents: {
        Row: {
          address: string | null
          company: string
          created_at: string
          email: string
          id: string
          name: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company: string
          created_at?: string
          email: string
          id?: string
          name: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tender_requests: {
        Row: {
          agent_id: string | null
          available_volume: string | null
          available_volume_en: string | null
          available_volume_fr: string | null
          category: string | null
          category_en: string | null
          category_fr: string | null
          created_at: string
          deadline_answer: string | null
          deadline_sample: string | null
          designation_origin: string | null
          designation_origin_en: string | null
          designation_origin_fr: string | null
          id: string
          market: string
          price: string | null
          reference: string
          requirements: string | null
          requirements_en: string | null
          requirements_fr: string | null
          status: string
          style_profile: string | null
          style_profile_en: string | null
          style_profile_fr: string | null
          vintage: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          available_volume?: string | null
          available_volume_en?: string | null
          available_volume_fr?: string | null
          category?: string | null
          category_en?: string | null
          category_fr?: string | null
          created_at?: string
          deadline_answer?: string | null
          deadline_sample?: string | null
          designation_origin?: string | null
          designation_origin_en?: string | null
          designation_origin_fr?: string | null
          id?: string
          market: string
          price?: string | null
          reference: string
          requirements?: string | null
          requirements_en?: string | null
          requirements_fr?: string | null
          status?: string
          style_profile?: string | null
          style_profile_en?: string | null
          style_profile_fr?: string | null
          vintage?: string | null
        }
        Update: {
          agent_id?: string | null
          available_volume?: string | null
          available_volume_en?: string | null
          available_volume_fr?: string | null
          category?: string | null
          category_en?: string | null
          category_fr?: string | null
          created_at?: string
          deadline_answer?: string | null
          deadline_sample?: string | null
          designation_origin?: string | null
          designation_origin_en?: string | null
          designation_origin_fr?: string | null
          id?: string
          market?: string
          price?: string | null
          reference?: string
          requirements?: string | null
          requirements_en?: string | null
          requirements_fr?: string | null
          status?: string
          style_profile?: string | null
          style_profile_en?: string | null
          style_profile_fr?: string | null
          vintage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tender_requests_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "tender_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_credits: {
        Row: {
          campaign_credits: number
          export_credits: number
          id: string
          next_reset_date: string
          search_credits: number
          subscription_start_date: string
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_credits?: number
          export_credits?: number
          id?: string
          next_reset_date?: string
          search_credits?: number
          subscription_start_date?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          campaign_credits?: number
          export_credits?: number
          id?: string
          next_reset_date?: string
          search_credits?: number
          subscription_start_date?: string
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_entitlements: {
        Row: {
          activated_at: string | null
          created_at: string
          discount_eligible: boolean
          entitlement: string
          expires_at: string | null
          grace_ends_at: string | null
          id: string
          invited_at: string
          invited_by: string | null
          mission_name: string | null
          notified_d25_at: string | null
          notified_d30_at: string | null
          notified_d37_at: string | null
          status: string
          updated_at: string
          user_id: string
          welcome_dismissed_at: string | null
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          created_at?: string
          discount_eligible?: boolean
          entitlement?: string
          expires_at?: string | null
          grace_ends_at?: string | null
          id?: string
          invited_at?: string
          invited_by?: string | null
          mission_name?: string | null
          notified_d25_at?: string | null
          notified_d30_at?: string | null
          notified_d37_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          welcome_dismissed_at?: string | null
        }
        Update: {
          activated_at?: string | null
          created_at?: string
          discount_eligible?: boolean
          entitlement?: string
          expires_at?: string | null
          grace_ends_at?: string | null
          id?: string
          invited_at?: string
          invited_by?: string | null
          mission_name?: string | null
          notified_d25_at?: string | null
          notified_d30_at?: string | null
          notified_d37_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          welcome_dismissed_at?: string | null
        }
        Relationships: []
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
      user_settings: {
        Row: {
          created_at: string
          daily_digest_enabled: boolean
          display_name: string | null
          id: string
          notify_on_approved: boolean
          notify_on_high_bounce: boolean
          notify_on_reply: boolean
          notify_on_results: boolean
          notify_on_sending: boolean
          reply_to_default: string | null
          ui_language: string
          updated_at: string
          user_id: string
          weekly_importer_emails_enabled: boolean
          weekly_opportunity_emails_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_digest_enabled?: boolean
          display_name?: string | null
          id?: string
          notify_on_approved?: boolean
          notify_on_high_bounce?: boolean
          notify_on_reply?: boolean
          notify_on_results?: boolean
          notify_on_sending?: boolean
          reply_to_default?: string | null
          ui_language?: string
          updated_at?: string
          user_id: string
          weekly_importer_emails_enabled?: boolean
          weekly_opportunity_emails_enabled?: boolean
        }
        Update: {
          created_at?: string
          daily_digest_enabled?: boolean
          display_name?: string | null
          id?: string
          notify_on_approved?: boolean
          notify_on_high_bounce?: boolean
          notify_on_reply?: boolean
          notify_on_results?: boolean
          notify_on_sending?: boolean
          reply_to_default?: string | null
          ui_language?: string
          updated_at?: string
          user_id?: string
          weekly_importer_emails_enabled?: boolean
          weekly_opportunity_emails_enabled?: boolean
        }
        Relationships: []
      }
      we_campaign_buyer_links: {
        Row: {
          buyer_contact_id: string
          campaign_contact_id: string
          linked_at: string
          match_method: string
        }
        ComputedFields: never
        Insert: {
          buyer_contact_id: string
          campaign_contact_id: string
          linked_at?: string
          match_method: string
        }
        Update: {
          buyer_contact_id?: string
          campaign_contact_id?: string
          linked_at?: string
          match_method?: string
        }
        Relationships: [
          {
            foreignKeyName: "we_campaign_buyer_links_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "we_campaign_buyer_links_campaign_contact_id_fkey"
            columns: ["campaign_contact_id"]
            isOneToOne: true
            referencedRelation: "campaign_interested_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      we_importer_lead_limits: {
        Row: {
          bucket: string
          client: string
          hits: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          client: string
          hits: number
        }
        Update: {
          bucket?: string
          client?: string
          hits?: number
        }
        Relationships: []
      }
      we_importer_leads: {
        Row: {
          country: string
          created_at: string
          email: string
          keyword: string
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          email: string
          keyword: string
        }
        Update: {
          country?: string
          created_at?: string
          email?: string
          keyword?: string
        }
        Relationships: []
      }
      we_late_form_jobs: {
        Row: {
          attempts: number
          buyer_contact_id: string | null
          contact_id: string
          created_at: string
          finished_at: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string
          outcome: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          buyer_contact_id?: string | null
          contact_id: string
          created_at?: string
          finished_at?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          outcome?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          buyer_contact_id?: string | null
          contact_id?: string
          created_at?: string
          finished_at?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          outcome?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "we_late_form_jobs_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "we_late_form_jobs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: true
            referencedRelation: "campaign_interested_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_importer_notification_logs: {
        Row: {
          attempts: number
          created_at: string
          error_message: string | null
          first_attempt_at: string | null
          id: string
          lease_token: string | null
          payload: Json | null
          resend_id: string | null
          status: string
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          first_attempt_at?: string | null
          id?: string
          lease_token?: string | null
          payload?: Json | null
          resend_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          first_attempt_at?: string | null
          id?: string
          lease_token?: string | null
          payload?: Json | null
          resend_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      weekly_importer_recommendations: {
        Row: {
          buyer_contact_id: string
          contacted_at: string | null
          created_at: string
          email_body: string | null
          email_subject: string | null
          id: string
          opportunity_id: string | null
          publish_at: string | null
          reason: string
          status: string
          updated_at: string
          user_id: string
          week_start: string
          wine_id: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_contact_id: string
          contacted_at?: string | null
          created_at?: string
          email_body?: string | null
          email_subject?: string | null
          id?: string
          opportunity_id?: string | null
          publish_at?: never
          reason: string
          status?: string
          updated_at?: string
          user_id: string
          week_start: string
          wine_id?: string | null
        }
        Update: {
          buyer_contact_id?: string
          contacted_at?: string | null
          created_at?: string
          email_body?: string | null
          email_subject?: string | null
          id?: string
          opportunity_id?: string | null
          publish_at?: never
          reason?: string
          status?: string
          updated_at?: string
          user_id?: string
          week_start?: string
          wine_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "weekly_importer_recommendations_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_importer_recommendations_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "importer_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weekly_importer_recommendations_wine_id_fkey"
            columns: ["wine_id"]
            isOneToOne: false
            referencedRelation: "wines"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_opportunity_digest_items: {
        Row: {
          opportunity_id: string
          opportunity_type: string
          sent_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          opportunity_id: string
          opportunity_type: string
          sent_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          opportunity_id?: string
          opportunity_type?: string
          sent_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      weekly_opportunity_digest_logs: {
        Row: {
          attempts: number
          created_at: string
          error_message: string | null
          first_attempt_at: string | null
          id: string
          lease_token: string | null
          payload: Json | null
          resend_id: string | null
          status: string
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          first_attempt_at?: string | null
          id?: string
          lease_token?: string | null
          payload?: Json | null
          resend_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error_message?: string | null
          first_attempt_at?: string | null
          id?: string
          lease_token?: string | null
          payload?: Json | null
          resend_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      weekly_workflow_jobs: {
        Row: {
          attempts: number
          created_at: string
          duration_ms: number | null
          id: string
          kind: string
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string
          result: Json | null
          status: string
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          duration_ms?: number | null
          id?: string
          kind: string
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          result?: Json | null
          status?: string
          updated_at?: string
          user_id: string
          week_start: string
        }
        Update: {
          attempts?: number
          created_at?: string
          duration_ms?: number | null
          id?: string
          kind?: string
          last_error?: string | null
          lease_token?: string | null
          lease_until?: string | null
          next_attempt_at?: string
          result?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
      wine_paris_2027_buyers: {
        Row: {
          about: string | null
          allow_meeting: boolean | null
          bottles: string | null
          buyer_contact_id: string | null
          company_name: string | null
          company_size: string | null
          country: string | null
          created_contact: boolean
          cultures: string | null
          department: string | null
          domain: string | null
          facebook: string | null
          first_name: string | null
          fr_regions: string | null
          ingested_at: string
          instagram: string | null
          interests: string | null
          job_function: string | null
          last_name: string | null
          linkedin: string | null
          main_activity: string | null
          match_method: string | null
          matchmaking_message: string | null
          packaging: string | null
          phone: string | null
          position: string | null
          price_ranges: string | null
          products: string | null
          profile_url: string | null
          raw: Json | null
          regions_of_interest: string | null
          twitter: string | null
          website: string | null
          wp_id: number
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          allow_meeting?: boolean | null
          bottles?: string | null
          buyer_contact_id?: string | null
          company_name?: string | null
          company_size?: string | null
          country?: string | null
          created_contact?: boolean
          cultures?: string | null
          department?: string | null
          domain?: string | null
          facebook?: string | null
          first_name?: string | null
          fr_regions?: string | null
          ingested_at?: string
          instagram?: string | null
          interests?: string | null
          job_function?: string | null
          last_name?: string | null
          linkedin?: string | null
          main_activity?: string | null
          match_method?: string | null
          matchmaking_message?: string | null
          packaging?: string | null
          phone?: string | null
          position?: string | null
          price_ranges?: string | null
          products?: string | null
          profile_url?: never
          raw?: Json | null
          regions_of_interest?: string | null
          twitter?: string | null
          website?: string | null
          wp_id: number
        }
        Update: {
          about?: string | null
          allow_meeting?: boolean | null
          bottles?: string | null
          buyer_contact_id?: string | null
          company_name?: string | null
          company_size?: string | null
          country?: string | null
          created_contact?: boolean
          cultures?: string | null
          department?: string | null
          domain?: string | null
          facebook?: string | null
          first_name?: string | null
          fr_regions?: string | null
          ingested_at?: string
          instagram?: string | null
          interests?: string | null
          job_function?: string | null
          last_name?: string | null
          linkedin?: string | null
          main_activity?: string | null
          match_method?: string | null
          matchmaking_message?: string | null
          packaging?: string | null
          phone?: string | null
          position?: string | null
          price_ranges?: string | null
          products?: string | null
          profile_url?: never
          raw?: Json | null
          regions_of_interest?: string | null
          twitter?: string | null
          website?: string | null
          wp_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "wine_paris_2027_buyers_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      wine_paris_2027_matches: {
        Row: {
          buyer_contact_id: string
          how: string
          wp_id: number
        }
        ComputedFields: never
        Insert: {
          buyer_contact_id: string
          how: string
          wp_id: number
        }
        Update: {
          buyer_contact_id?: string
          how?: string
          wp_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "wine_paris_2027_matches_buyer_contact_id_fkey"
            columns: ["buyer_contact_id"]
            isOneToOne: false
            referencedRelation: "buyer_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wine_paris_2027_matches_wp_id_fkey"
            columns: ["wp_id"]
            isOneToOne: false
            referencedRelation: "wine_paris_2027_buyers"
            referencedColumns: ["wp_id"]
          },
        ]
      }
      wines: {
        Row: {
          appellation: string | null
          awards: string | null
          color: string
          created_at: string
          description: string | null
          exw_price_eur: number
          grapes: string[] | null
          id: string
          is_active: boolean
          is_biodynamic: boolean | null
          is_natural: boolean | null
          name: string
          organic: boolean
          updated_at: string
          user_id: string
          vintages: number[] | null
        }
        ComputedFields: never
        Insert: {
          appellation?: string | null
          awards?: string | null
          color: string
          created_at?: string
          description?: string | null
          exw_price_eur: number
          grapes?: string[] | null
          id?: string
          is_active?: boolean
          is_biodynamic?: boolean | null
          is_natural?: boolean | null
          name: string
          organic?: boolean
          updated_at?: string
          user_id: string
          vintages?: number[] | null
        }
        Update: {
          appellation?: string | null
          awards?: string | null
          color?: string
          created_at?: string
          description?: string | null
          exw_price_eur?: number
          grapes?: string[] | null
          id?: string
          is_active?: boolean
          is_biodynamic?: boolean | null
          is_natural?: boolean | null
          name?: string
          organic?: boolean
          updated_at?: string
          user_id?: string
          vintages?: number[] | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_exportvins_trial: {
        Args: Record<PropertyKey, never>
        Returns: {
          activated_at: string | null
          created_at: string
          discount_eligible: boolean
          entitlement: string
          expires_at: string | null
          grace_ends_at: string | null
          id: string
          invited_at: string
          invited_by: string | null
          mission_name: string | null
          notified_d25_at: string | null
          notified_d30_at: string | null
          notified_d37_at: string | null
          status: string
          updated_at: string
          user_id: string
          welcome_dismissed_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "user_entitlements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_user_credits: {
        Args: {
          _campaign: number
          _export: number
          _search: number
          _user_id: string
        }
        Returns: {
          campaign_credits: number
          export_credits: number
          id: string
          next_reset_date: string
          search_credits: number
          subscription_start_date: string
          updated_at: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "user_credits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      approve_campaign_for_queue: { Args: { _id: string }; Returns: string }
      auto_queue_pending_campaigns: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      billing_close_access: {
        Args: { _reason: string; _user_id: string }
        Returns: boolean
      }
      billing_daily: { Args: Record<PropertyKey, never>; Returns: Json }
      billing_grant_credits: {
        Args: { _invoice_id: string; _kind: string; _user_id: string }
        Returns: boolean
      }
      billing_open_access: { Args: { _user_id: string }; Returns: undefined }
      billing_paris_today: { Args: Record<PropertyKey, never>; Returns: string }
      billing_refill_manual: { Args: { _only?: string }; Returns: number }
      billing_sync: {
        Args: { _s: Json; _user_id: string }
        Returns: {
          access_closed_at: string | null
          access_closed_reason: string | null
          access_until: string | null
          cancel_at_period_end: boolean
          closed_credits: Json | null
          created_at: string
          currency: string | null
          current_period_end: string | null
          paid_through: string | null
          price_id: string | null
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string | null
          synced_at: string | null
          unit_amount: number | null
          unpaid_amount: number | null
          unpaid_invoice_id: string | null
          unpaid_invoice_url: string | null
          unpaid_since: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "billing_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      campaign_html_is_valid: {
        Args: { _campaign_id: string; _html: string }
        Returns: boolean
      }
      campaign_next_free_slot: {
        Args: { _allow_due: boolean; _now: string }
        Returns: string
      }
      campaign_queue_eligible: { Args: { _id: string }; Returns: boolean }
      campaign_send_day_usage: {
        Args: { _day: string; _include_queued: boolean }
        Returns: number
      }
      campaign_slot_window_end: { Args: { _slot: string }; Returns: string }
      cancel_campaign_queue: { Args: { _id: string }; Returns: boolean }
      claim_campaign_result_job: {
        Args: { _id: string }
        Returns: {
          attempts: number
          campaign_id: string
          created_at: string
          hold_notification: boolean
          hops: number
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string
          notification_attempted_at: string | null
          notification_sent_at: string | null
          notification_state: string
          resend_id: string | null
          stage: string
          status: string
          sync_emails: Json | null
          sync_process_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_result_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_campaign_result_operation: {
        Args: { _id: string }
        Returns: string
      }
      claim_campaign_send: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved_at: string
          approved_by: string | null
          attempted_at: string | null
          campaign_id: string
          created_at: string
          error: string | null
          scheduled_at: string | null
          sent_at: string | null
          state: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_send_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_campaign_send_at: {
        Args: { _now: string }
        Returns: {
          approved_at: string
          approved_by: string | null
          attempted_at: string | null
          campaign_id: string
          created_at: string
          error: string | null
          scheduled_at: string | null
          sent_at: string | null
          state: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "campaign_send_queue"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_due_lead_reminders: {
        Args: Record<PropertyKey, never>
        Returns: {
          out_campaign_name: string
          out_claim_id: string
          out_company_name: string
          out_first_name: string
          out_last_name: string
          out_lead_id: string
          out_remind_at: string
          out_remind_note: string
          out_user_id: string
        }[]
      }
      claim_opportunity_email_draft: {
        Args: { _id: string; _locale: string; _type: string; _user_id: string }
        Returns: Json
      }
      claim_opportunity_notification_batch: {
        Args: { _operation: string }
        Returns: Json
      }
      claim_weekly_email: {
        Args: { _kind: string; _payload: Json; _user: string; _week: string }
        Returns: Json
      }
      claim_weekly_work: {
        Args: { _kind?: string; _user?: string; _week?: string }
        Returns: {
          attempts: number
          created_at: string
          duration_ms: number | null
          id: string
          kind: string
          last_error: string | null
          lease_token: string | null
          lease_until: string | null
          next_attempt_at: string
          result: Json | null
          status: string
          updated_at: string
          user_id: string
          week_start: string
        }[]
        SetofOptions: {
          from: "*"
          to: "weekly_workflow_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      consume_campaign_credit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      consume_export_credits: { Args: { _count: number }; Returns: number }
      consume_search_credit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      crm_access_level: { Args: { _user_id: string }; Returns: string }
      dismiss_exportvins_welcome: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_campaign_results: {
        Args: { _daily?: boolean }
        Returns: undefined
      }
      dispatch_campaign_send_queue: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_campaign_send_queue_if_due: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_system_monitor: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dispatch_weekly_importer_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ensure_export_credits_reset: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      filter_wp27_contacts: {
        Args: {
          _countries: string[]
          _filters: Json
          _limit: number
          _offset: number
          _q: string
        }
        Returns: {
          row_data: Json
          total_count: number
        }[]
      }
      finalize_campaign_contact_quality: {
        Args: { _campaign_id: string; _minimum_score?: number }
        Returns: {
          excluded_count: number
          retained_count: number
        }[]
      }
      finish_opportunity_notification_batch: {
        Args: {
          _batch: string
          _error?: string
          _resend_id?: string
          _state: string
        }
        Returns: undefined
      }
      finish_weekly_email: {
        Args: {
          _error: string
          _id: string
          _kind: string
          _resend_id: string
          _status: string
          _token: string
        }
        Returns: boolean
      }
      finish_weekly_work: {
        Args: {
          _duration: number
          _error: string
          _id: string
          _result: Json
          _status: string
          _token: string
        }
        Returns: boolean
      }
      get_campaign_market_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          country: string
          usable_email_count: number
        }[]
      }
      get_campaign_public_info: {
        Args: { _campaign_id: string }
        Returns: {
          campaign_id: string
          campaign_name: string
          producer_name: string
        }[]
      }
      get_campaign_queue_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_enriched_country_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          country: string
          enriched_count: number
        }[]
      }
      get_enrichment_activity: {
        Args: { _days: number }
        Returns: {
          country: string
          enriched_count: number
        }[]
      }
      get_importer_export_contacts: {
        Args: { _ids: string[] }
        Returns: {
          additional_emails: string[]
          buyer_contact_id: string
          decision_maker_emails: string[]
          decision_makers: string[]
        }[]
      }
      get_importer_profile: {
        Args: { _buyer_contact_id: string }
        Returns: Json
      }
      get_my_campaign_send_slots: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaign_id: string
          scheduled_at: string
          state: string
        }[]
      }
      get_subscription_tier: { Args: { _user_id: string }; Returns: string }
      get_user_role: { Args: { uid: string }; Returns: string }
      get_users_emails_for_admin: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          user_id: string
        }[]
      }
      get_weekly_importer_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      gmail_begin_flow: {
        Args: {
          _binder_hash: string
          _flow_cipher: string
          _state_hash: string
          _user_id: string
        }
        Returns: string
      }
      gmail_claim_message: {
        Args: {
          _body: string
          _documents: string[]
          _fingerprint: string
          _generation: string
          _key: string
          _recipient: string
          _reminder: boolean
          _source_id: string
          _source_kind: string
          _subject: string
          _user_id: string
        }
        Returns: Json
      }
      gmail_consume_flow: {
        Args: { _binder_hash: string; _state_hash: string }
        Returns: {
          binder_hash: string
          expires_at: string
          flow_cipher: string
          generation: string
          state_hash: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "gmail_oauth_states"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      gmail_disconnect: { Args: { _user_id: string }; Returns: string }
      gmail_finalize_message: {
        Args: { _id: string; _user_id: string }
        Returns: Json
      }
      has_campaign_editor_access: {
        Args: { _user_id: string }
        Returns: boolean
      }
      has_paid_access: { Args: { _user_id: string }; Returns: boolean }
      has_premium_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      install_campaign_queue_secret: {
        Args: { _secret: string }
        Returns: boolean
      }
      install_campaign_results_secret: {
        Args: { _secret: string }
        Returns: boolean
      }
      is_exportvins_trial_user: { Args: { _user_id: string }; Returns: boolean }
      is_test_campaign: { Args: { _id: string }; Returns: boolean }
      mail_smtp_attempt: { Args: { _uid: string }; Returns: boolean }
      mail_smtp_connect: {
        Args: { _cipher: string; _email: string; _uid: string }
        Returns: boolean
      }
      normalize_campaign_market_country: {
        Args: { _country: string }
        Returns: string
      }
      opportunity_notification_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      reallocate_campaign_send_slots: {
        Args: { _allow_due: boolean; _now: string }
        Returns: number
      }
      record_system_incident: {
        Args: {
          _category: string
          _key: string
          _message: string
          _resource_id: string
          _resource_name: string
          _resource_type: string
          _severity: string
          _source: string
          _technical: string
          _title: string
        }
        Returns: {
          id: string
          inserted: boolean
        }[]
      }
      reject_campaign: {
        Args: { _id: string; _reason: string }
        Returns: {
          admin_reviewer: string | null
          audience_estimate: number | null
          blacklist_buyer_ids: string[] | null
          brevo_campaign_id: number | null
          channels: string[] | null
          client_note: string | null
          created_at: string
          credit_consumed_at: string | null
          cuvees: string[] | null
          daily_cap: number | null
          doc_presentation: string | null
          doc_pricelist: string | null
          doc_techs: string[] | null
          email_content: Json | null
          email_generated_at: string | null
          email_generation_count: number
          exclude_recent_days: number | null
          id: string
          language: string | null
          launched_at: string | null
          managed_by_bo: boolean | null
          markets: string[] | null
          message_html: string | null
          message_text: string | null
          name: string
          open_to_other_markets: boolean
          price_max: number | null
          price_min: number | null
          reply_to: string | null
          schedule_at: string | null
          segments: string[] | null
          selected_wines: string[] | null
          send_as_name: string | null
          send_error: string | null
          send_now: boolean | null
          send_started_at: string | null
          seq2_delay_days: number | null
          seq3_delay_days: number | null
          sequence_enabled: boolean | null
          stats_bounces: number | null
          stats_clicks: number | null
          stats_opens: number | null
          stats_replies: number | null
          status: string
          subject_selected: string | null
          subject_variants: string[] | null
          target_markets: string[]
          techs_link: string | null
          updated_at: string
          user_id: string
          validated_at: string | null
          validation_requested_at: string | null
          volume_band: string | null
        }
        SetofOptions: {
          from: "*"
          to: "campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      release_campaign_result_operation: {
        Args: { _id: string; _token: string }
        Returns: undefined
      }
      save_campaign_email: {
        Args: { _content: Json; _html: string; _id: string; _subject: string }
        Returns: {
          admin_reviewer: string | null
          audience_estimate: number | null
          blacklist_buyer_ids: string[] | null
          brevo_campaign_id: number | null
          channels: string[] | null
          client_note: string | null
          created_at: string
          credit_consumed_at: string | null
          cuvees: string[] | null
          daily_cap: number | null
          doc_presentation: string | null
          doc_pricelist: string | null
          doc_techs: string[] | null
          email_content: Json | null
          email_generated_at: string | null
          email_generation_count: number
          exclude_recent_days: number | null
          id: string
          language: string | null
          launched_at: string | null
          managed_by_bo: boolean | null
          markets: string[] | null
          message_html: string | null
          message_text: string | null
          name: string
          open_to_other_markets: boolean
          price_max: number | null
          price_min: number | null
          reply_to: string | null
          schedule_at: string | null
          segments: string[] | null
          selected_wines: string[] | null
          send_as_name: string | null
          send_error: string | null
          send_now: boolean | null
          send_started_at: string | null
          seq2_delay_days: number | null
          seq3_delay_days: number | null
          sequence_enabled: boolean | null
          stats_bounces: number | null
          stats_clicks: number | null
          stats_opens: number | null
          stats_replies: number | null
          status: string
          subject_selected: string | null
          subject_variants: string[] | null
          target_markets: string[]
          techs_link: string | null
          updated_at: string
          user_id: string
          validated_at: string | null
          validation_requested_at: string | null
          volume_band: string | null
        }
        SetofOptions: {
          from: "*"
          to: "campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      search_buyer_contacts: {
        Args: {
          _countries: string[]
          _limit: number
          _offset: number
          _q: string
        }
        Returns: {
          row_data: Json
          total_count: number
        }[]
      }
      search_wine_paris_2027_contacts: {
        Args: {
          _countries: string[]
          _limit: number
          _offset: number
          _q: string
        }
        Returns: {
          row_data: Json
          total_count: number
        }[]
      }
      start_opportunity_notification: {
        Args: { _admin: string; _emails: string[] }
        Returns: string
      }
      submit_campaign: {
        Args: { _id: string }
        Returns: {
          admin_reviewer: string | null
          audience_estimate: number | null
          blacklist_buyer_ids: string[] | null
          brevo_campaign_id: number | null
          channels: string[] | null
          client_note: string | null
          created_at: string
          credit_consumed_at: string | null
          cuvees: string[] | null
          daily_cap: number | null
          doc_presentation: string | null
          doc_pricelist: string | null
          doc_techs: string[] | null
          email_content: Json | null
          email_generated_at: string | null
          email_generation_count: number
          exclude_recent_days: number | null
          id: string
          language: string | null
          launched_at: string | null
          managed_by_bo: boolean | null
          markets: string[] | null
          message_html: string | null
          message_text: string | null
          name: string
          open_to_other_markets: boolean
          price_max: number | null
          price_min: number | null
          reply_to: string | null
          schedule_at: string | null
          segments: string[] | null
          selected_wines: string[] | null
          send_as_name: string | null
          send_error: string | null
          send_now: boolean | null
          send_started_at: string | null
          seq2_delay_days: number | null
          seq3_delay_days: number | null
          sequence_enabled: boolean | null
          stats_bounces: number | null
          stats_clicks: number | null
          stats_opens: number | null
          stats_replies: number | null
          status: string
          subject_selected: string | null
          subject_variants: string[] | null
          target_markets: string[]
          techs_link: string | null
          updated_at: string
          user_id: string
          validated_at: string | null
          validation_requested_at: string | null
          volume_band: string | null
        }
        SetofOptions: {
          from: "*"
          to: "campaigns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      validate_weekly_digest_items: {
        Args: { _items: Json; _user: string }
        Returns: Json
      }
      we_campaign_buyer_context: {
        Args: { _company?: string; _country?: string; _email: string }
        Returns: Json
      }
      we_campaign_buyer_context_for_contact: {
        Args: { _contact_id: string }
        Returns: Json
      }
      we_check_service_health: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      we_claim_late_form_job: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempts: number
          contact_id: string
          lease_token: string
        }[]
      }
      we_create_campaign_buyer_from_public_facts: {
        Args: { _contact_id: string; _country: string; _facts: Json }
        Returns: string
      }
      we_importer_lead_lookup: {
        Args: { _client: string; _country: string; _email?: string; _q: string }
        Returns: Json
      }
      we_merge_campaign_buyer_facts: {
        Args: { _buyer_id: string; _contact_id: string; _facts: Json }
        Returns: Json
      }
      we_opportunity_digest_candidates: {
        Args: { p_user_id: string }
        Returns: {
          cautions: string[]
          deadline: string
          market: string
          match_category: string
          opportunity_id: string
          opportunity_title: string
          opportunity_type: string
          priority_score: number
          published_at: string
          reasons: string[]
        }[]
      }
      we_opportunity_matches_preview: {
        Args: { p_limit?: number; p_user_id: string }
        Returns: {
          announced_upcoming: boolean
          cautions: string[]
          deadline: string
          market: string
          match_category: string
          matching_wine_id: string
          opportunity_id: string
          opportunity_title: string
          opportunity_type: string
          priority_score: number
          reasons: string[]
          source_scope: string
        }[]
      }
      weekly_workflow_tick: { Args: { _mode?: string }; Returns: number }
      wineexporters_mcp_broker_capability: {
        Args: { _operation: string; _request: Json }
        Returns: Json
      }
      wineexporters_mcp_resource_capability: {
        Args: { _operation: string; _request: Json }
        Returns: Json
      }
      wp27_dom: { Args: { t: string }; Returns: string }
      wp27_nct: { Args: { t: string }; Returns: string }
      wp27_nname: { Args: { t: string }; Returns: string }
      wp27_preferences: { Args: { _contact: string }; Returns: Json }
      wx_arr_union: { Args: { a: string[]; b: string[] }; Returns: string[] }
      wx_claim_deep: {
        Args: { p_batch: string; p_limit?: number; p_top_markets?: number }
        Returns: {
          buyer_contact_id: string
          city: string
          company_name: string
          country: string
          email: string
          enrichment_status: string
          market: string
          market_rank: number
          named_emails: number
          people_count: number
          phone: string
          website_url: string
        }[]
      }
      wx_jarr: { Args: { j: Json }; Returns: string[] }
      wx_market_demand: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaigns: number
          market: string
          searches: number
          users: number
        }[]
      }
      wx_norm_country: { Args: { c: string }; Returns: string }
      wx_save_deep: { Args: { p: Json }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "user" | "free" | "paid"
      prospect_status:
        | "new"
        | "samples_requested"
        | "samples_sent"
        | "received"
        | "tasted"
        | "negotiation"
        | "won"
        | "lost"
      requested_action:
        | "price_list"
        | "samples"
        | "video_call"
        | "tech_sheets"
        | "other"
      subscription_tier: "free" | "paid"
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
      app_role: ["admin", "user", "free", "paid"],
      prospect_status: [
        "new",
        "samples_requested",
        "samples_sent",
        "received",
        "tasted",
        "negotiation",
        "won",
        "lost",
      ],
      requested_action: [
        "price_list",
        "samples",
        "video_call",
        "tech_sheets",
        "other",
      ],
      subscription_tier: ["free", "paid"],
    },
  },
} as const
