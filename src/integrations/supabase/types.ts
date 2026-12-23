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
      ai_gateway_settings: {
        Row: {
          default_model: string
          enabled: boolean
          id: boolean
          max_input_characters: number
          max_output_tokens: number
          max_requests_global_day: number
          max_requests_per_user_day: number
          max_requests_per_user_month: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          default_model?: string
          enabled?: boolean
          id?: boolean
          max_input_characters?: number
          max_output_tokens?: number
          max_requests_global_day?: number
          max_requests_per_user_day?: number
          max_requests_per_user_month?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          default_model?: string
          enabled?: boolean
          id?: boolean
          max_input_characters?: number
          max_output_tokens?: number
          max_requests_global_day?: number
          max_requests_per_user_day?: number
          max_requests_per_user_month?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      ai_prompt_templates: {
        Row: {
          display_name: string
          enabled: boolean
          feature_key: string
          prompt_key: string
          system_prompt: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          display_name: string
          enabled?: boolean
          feature_key: string
          prompt_key: string
          system_prompt: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          display_name?: string
          enabled?: boolean
          feature_key?: string
          prompt_key?: string
          system_prompt?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_prompt_templates_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "feature_access_policies"
            referencedColumns: ["feature_key"]
          },
        ]
      }
      ai_usage_ledger: {
        Row: {
          completed_at: string | null
          created_at: string
          error_code: string | null
          feature_key: string
          id: string
          input_tokens: number | null
          latency_ms: number | null
          model: string
          output_tokens: number | null
          prompt_key: string
          prompt_version: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          feature_key: string
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model: string
          output_tokens?: number | null
          prompt_key: string
          prompt_version: number
          status?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          feature_key?: string
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string
          output_tokens?: number | null
          prompt_key?: string
          prompt_version?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_ledger_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "feature_access_policies"
            referencedColumns: ["feature_key"]
          },
          {
            foreignKeyName: "ai_usage_ledger_prompt_key_fkey"
            columns: ["prompt_key"]
            isOneToOne: false
            referencedRelation: "ai_prompt_templates"
            referencedColumns: ["prompt_key"]
          },
        ]
      }
      app_branding_settings: {
        Row: {
          accent_color: string
          app_name: string
          background_color: string
          favicon_url: string | null
          footer_copyright: string
          id: boolean
          logo_url: string | null
          primary_color: string
          surface_color: string
          tagline: string
          text_color: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          app_name?: string
          background_color?: string
          favicon_url?: string | null
          footer_copyright?: string
          id?: boolean
          logo_url?: string | null
          primary_color?: string
          surface_color?: string
          tagline?: string
          text_color?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accent_color?: string
          app_name?: string
          background_color?: string
          favicon_url?: string | null
          footer_copyright?: string
          id?: boolean
          logo_url?: string | null
          primary_color?: string
          surface_color?: string
          tagline?: string
          text_color?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          default_channel: string
          guest_daily_reminder_limit: number
          guest_sms_daily_limit: number
          id: number
          max_recipients_per_reminder: number
          sms_enabled: boolean
          sms_sender_id: string
          updated_at: string
          updated_by: string | null
          user_sms_daily_limit: number
        }
        ComputedFields: never
        Insert: {
          default_channel?: string
          guest_daily_reminder_limit?: number
          guest_sms_daily_limit?: number
          id?: number
          max_recipients_per_reminder?: number
          sms_enabled?: boolean
          sms_sender_id?: string
          updated_at?: string
          updated_by?: string | null
          user_sms_daily_limit?: number
        }
        Update: {
          default_channel?: string
          guest_daily_reminder_limit?: number
          guest_sms_daily_limit?: number
          id?: number
          max_recipients_per_reminder?: number
          sms_enabled?: boolean
          sms_sender_id?: string
          updated_at?: string
          updated_by?: string | null
          user_sms_daily_limit?: number
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: string
          metadata: Json | null
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          target?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          target?: string | null
        }
        Relationships: []
      }
      delivery_logs: {
        Row: {
          channel: string
          created_at: string
          error_message: string | null
          id: string
          provider_response: string | null
          recipient: string
          reminder_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          created_at?: string
          error_message?: string | null
          id?: string
          provider_response?: string | null
          recipient: string
          reminder_id?: string | null
          status: string
        }
        Update: {
          channel?: string
          created_at?: string
          error_message?: string | null
          id?: string
          provider_response?: string | null
          recipient?: string
          reminder_id?: string | null
          status?: string
        }
        Relationships: []
      }
      feature_access_audit: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          feature_key: string
          id: string
          new_policy: Json | null
          old_policy: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          feature_key: string
          id?: string
          new_policy?: Json | null
          old_policy?: Json | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          feature_key?: string
          id?: string
          new_policy?: Json | null
          old_policy?: Json | null
        }
        Relationships: []
      }
      feature_access_policies: {
        Row: {
          created_at: string
          description: string
          display_name: string
          duration_start_mode: string
          expiry_behavior: string
          feature_enabled: boolean
          feature_key: string
          free_duration_days: number | null
          free_enabled: boolean
          free_max_goal_duration_days: number | null
          free_usage_limit: number | null
          locked_screen_behavior: string
          premium_duration_days: number | null
          premium_enabled: boolean
          premium_max_goal_duration_days: number | null
          premium_usage_limit: number | null
          updated_at: string
          updated_by: string | null
          upgrade_message: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          display_name: string
          duration_start_mode?: string
          expiry_behavior?: string
          feature_enabled?: boolean
          feature_key: string
          free_duration_days?: number | null
          free_enabled?: boolean
          free_max_goal_duration_days?: number | null
          free_usage_limit?: number | null
          locked_screen_behavior?: string
          premium_duration_days?: number | null
          premium_enabled?: boolean
          premium_max_goal_duration_days?: number | null
          premium_usage_limit?: number | null
          updated_at?: string
          updated_by?: string | null
          upgrade_message?: string
        }
        Update: {
          created_at?: string
          description?: string
          display_name?: string
          duration_start_mode?: string
          expiry_behavior?: string
          feature_enabled?: boolean
          feature_key?: string
          free_duration_days?: number | null
          free_enabled?: boolean
          free_max_goal_duration_days?: number | null
          free_usage_limit?: number | null
          locked_screen_behavior?: string
          premium_duration_days?: number | null
          premium_enabled?: boolean
          premium_max_goal_duration_days?: number | null
          premium_usage_limit?: number | null
          updated_at?: string
          updated_by?: string | null
          upgrade_message?: string
        }
        Relationships: []
      }
      goal_activities: {
        Row: {
          activity_date: string | null
          batch_number: number
          completed_at: string | null
          created_at: string
          description: string
          duration_minutes: number | null
          id: string
          milestone_id: string | null
          plan_id: string
          reminder_id: string | null
          sequence: number
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_date?: string | null
          batch_number?: number
          completed_at?: string | null
          created_at?: string
          description?: string
          duration_minutes?: number | null
          id?: string
          milestone_id?: string | null
          plan_id: string
          reminder_id?: string | null
          sequence?: number
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          activity_date?: string | null
          batch_number?: number
          completed_at?: string | null
          created_at?: string
          description?: string
          duration_minutes?: number | null
          id?: string
          milestone_id?: string | null
          plan_id?: string
          reminder_id?: string | null
          sequence?: number
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_activities_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "goal_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_activities_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "goal_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_activities_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_activity_adjustments: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          original_date: string | null
          plan_id: string
          proposed_date: string
          rationale: string
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          original_date?: string | null
          plan_id: string
          proposed_date: string
          rationale?: string
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          original_date?: string | null
          plan_id?: string
          proposed_date?: string
          rationale?: string
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_activity_adjustments_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "goal_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_activity_adjustments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "goal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_activity_batches: {
        Row: {
          approved_at: string | null
          batch_number: number
          created_at: string
          end_date: string
          id: string
          plan_id: string
          start_date: string
          status: string
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          batch_number: number
          created_at?: string
          end_date: string
          id?: string
          plan_id: string
          start_date: string
          status?: string
          summary?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          batch_number?: number
          created_at?: string
          end_date?: string
          id?: string
          plan_id?: string
          start_date?: string
          status?: string
          summary?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_activity_batches_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "goal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_milestones: {
        Row: {
          created_at: string
          description: string
          id: string
          plan_id: string
          sequence: number
          status: string
          target_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          plan_id: string
          sequence?: number
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          plan_id?: string
          sequence?: number
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_milestones_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "goal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_plan_regeneration_proposals: {
        Row: {
          created_at: string
          id: string
          plan_id: string
          proposed_assessment: NonNullable<Json>
          proposed_roadmap: NonNullable<Json>
          proposed_title: string
          rationale: string
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan_id: string
          proposed_assessment?: NonNullable<Json>
          proposed_roadmap?: NonNullable<Json>
          proposed_title: string
          rationale?: string
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          plan_id?: string
          proposed_assessment?: NonNullable<Json>
          proposed_roadmap?: NonNullable<Json>
          proposed_title?: string
          rationale?: string
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_plan_regeneration_proposals_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "goal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_plan_versions: {
        Row: {
          change_reason: string
          created_at: string
          id: string
          plan_id: string
          snapshot: NonNullable<Json>
          user_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          change_reason?: string
          created_at?: string
          id?: string
          plan_id: string
          snapshot: NonNullable<Json>
          user_id: string
          version_number: number
        }
        Update: {
          change_reason?: string
          created_at?: string
          id?: string
          plan_id?: string
          snapshot?: NonNullable<Json>
          user_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "goal_plan_versions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "goal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_planning_profiles: {
        Row: {
          constraints: string
          created_at: string
          experience: string
          interests: string[]
          location: string
          preferred_hours_per_week: number | null
          profile_completed_at: string | null
          skills: string[]
          strengths: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          constraints?: string
          created_at?: string
          experience?: string
          interests?: string[]
          location?: string
          preferred_hours_per_week?: number | null
          profile_completed_at?: string | null
          skills?: string[]
          strengths?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          constraints?: string
          created_at?: string
          experience?: string
          interests?: string[]
          location?: string
          preferred_hours_per_week?: number | null
          profile_completed_at?: string | null
          skills?: string[]
          strengths?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      goal_plans: {
        Row: {
          approved_at: string | null
          assessment: NonNullable<Json>
          category: string
          created_at: string
          duration_days: number
          goal_statement: string
          id: string
          plan_version: number
          roadmap: NonNullable<Json>
          status: string
          target_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          assessment?: NonNullable<Json>
          category?: string
          created_at?: string
          duration_days: number
          goal_statement: string
          id?: string
          plan_version?: number
          roadmap?: NonNullable<Json>
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          assessment?: NonNullable<Json>
          category?: string
          created_at?: string
          duration_days?: number
          goal_statement?: string
          id?: string
          plan_version?: number
          roadmap?: NonNullable<Json>
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      integration_secrets: {
        Row: {
          id: string
          name: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          id?: string
          name?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      payment_logs: {
        Row: {
          amount: number
          created_at: string
          currency: string
          email: string
          id: string
          provider_response: Json | null
          reference: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          email: string
          id?: string
          provider_response?: Json | null
          reference: string
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          email?: string
          id?: string
          provider_response?: Json | null
          reference?: string
          status?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_personalization_enabled: boolean
          bio: string
          constraints: string
          created_at: string
          education: string
          email: string | null
          experience: string
          full_name: string | null
          id: string
          industry: string
          interests: string[]
          location: string
          occupation: string
          onboarding_completed_at: string | null
          onboarding_path: string | null
          personal_goals: string[]
          phone_number: string
          preferred_hours_per_week: number | null
          profile_completed_at: string | null
          skills: string[]
          strengths: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_personalization_enabled?: boolean
          bio?: string
          constraints?: string
          created_at?: string
          education?: string
          email?: string | null
          experience?: string
          full_name?: string | null
          id: string
          industry?: string
          interests?: string[]
          location?: string
          occupation?: string
          onboarding_completed_at?: string | null
          onboarding_path?: string | null
          personal_goals?: string[]
          phone_number: string
          preferred_hours_per_week?: number | null
          profile_completed_at?: string | null
          skills?: string[]
          strengths?: string[]
          updated_at?: string
        }
        Update: {
          ai_personalization_enabled?: boolean
          bio?: string
          constraints?: string
          created_at?: string
          education?: string
          email?: string | null
          experience?: string
          full_name?: string | null
          id?: string
          industry?: string
          interests?: string[]
          location?: string
          occupation?: string
          onboarding_completed_at?: string | null
          onboarding_path?: string | null
          personal_goals?: string[]
          phone_number?: string
          preferred_hours_per_week?: number | null
          profile_completed_at?: string | null
          skills?: string[]
          strengths?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      recipient_actions: {
        Row: {
          action: string
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reminder_recipient_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reminder_recipient_id: string
        }
        Update: {
          action?: string
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reminder_recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipient_actions_reminder_recipient_id_fkey"
            columns: ["reminder_recipient_id"]
            isOneToOne: false
            referencedRelation: "reminder_recipients"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_recipients: {
        Row: {
          acknowledged_at: string | null
          action_token: string | null
          attempt_count: number
          completed_at: string | null
          created_at: string
          email: string
          error_message: string | null
          followup_count: number
          id: string
          last_email_sent_at: string | null
          provider_message_id: string | null
          reminder_id: string
          sent_at: string | null
          status: string
          stop_alerts: boolean
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          action_token?: string | null
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          email: string
          error_message?: string | null
          followup_count?: number
          id?: string
          last_email_sent_at?: string | null
          provider_message_id?: string | null
          reminder_id: string
          sent_at?: string | null
          status?: string
          stop_alerts?: boolean
        }
        Update: {
          acknowledged_at?: string | null
          action_token?: string | null
          attempt_count?: number
          completed_at?: string | null
          created_at?: string
          email?: string
          error_message?: string | null
          followup_count?: number
          id?: string
          last_email_sent_at?: string | null
          provider_message_id?: string | null
          reminder_id?: string
          sent_at?: string | null
          status?: string
          stop_alerts?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "reminder_recipients_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          channel: string
          created_at: string
          delivery_channels: string[]
          email: string
          email_recipients: string[] | null
          goal_activity_id: string | null
          guest_id: string | null
          id: string
          is_guest: boolean
          message: string
          overall_status: string
          phone_number: string | null
          priority: string
          rejection_reason: string | null
          repeat_type: string
          reviewed_at: string | null
          reviewed_by: string | null
          scheduled_datetime: string
          sms_char_count: number | null
          sms_credits_deducted: number
          sms_estimated_credits: number | null
          sms_recipients: string[] | null
          sms_schedule_response: Json | null
          sms_schedule_status: string
          sms_scheduled_at: string | null
          sms_segments: number | null
          status: string
          timezone: string
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          delivery_channels?: string[]
          email: string
          email_recipients?: string[] | null
          goal_activity_id?: string | null
          guest_id?: string | null
          id?: string
          is_guest?: boolean
          message?: string
          overall_status?: string
          phone_number?: string | null
          priority?: string
          rejection_reason?: string | null
          repeat_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          scheduled_datetime: string
          sms_char_count?: number | null
          sms_credits_deducted?: number
          sms_estimated_credits?: number | null
          sms_recipients?: string[] | null
          sms_schedule_response?: Json | null
          sms_schedule_status?: string
          sms_scheduled_at?: string | null
          sms_segments?: number | null
          status?: string
          timezone?: string
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          channel?: string
          created_at?: string
          delivery_channels?: string[]
          email?: string
          email_recipients?: string[] | null
          goal_activity_id?: string | null
          guest_id?: string | null
          id?: string
          is_guest?: boolean
          message?: string
          overall_status?: string
          phone_number?: string | null
          priority?: string
          rejection_reason?: string | null
          repeat_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          scheduled_datetime?: string
          sms_char_count?: number | null
          sms_credits_deducted?: number
          sms_estimated_credits?: number | null
          sms_recipients?: string[] | null
          sms_schedule_response?: Json | null
          sms_schedule_status?: string
          sms_scheduled_at?: string | null
          sms_segments?: number | null
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          last_reference: string | null
          paystack_customer_code: string | null
          plan: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_reference?: string | null
          paystack_customer_code?: string | null
          plan?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_reference?: string | null
          paystack_customer_code?: string | null
          plan?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_feature_access: {
        Row: {
          created_at: string
          expires_at: string | null
          feature_key: string
          first_used_at: string | null
          id: string
          starts_at: string | null
          tier: string
          updated_at: string
          usage_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string | null
          feature_key: string
          first_used_at?: string | null
          id?: string
          starts_at?: string | null
          tier: string
          updated_at?: string
          usage_count?: number
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          feature_key?: string
          first_used_at?: string | null
          id?: string
          starts_at?: string | null
          tier?: string
          updated_at?: string
          usage_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_feature_access_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "feature_access_policies"
            referencedColumns: ["feature_key"]
          },
        ]
      }
      user_plans: {
        Row: {
          plan: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          plan?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          plan?: string
          updated_at?: string
          user_id?: string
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
          role: Database["public"]["Enums"]["app_role"]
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
      user_status: {
        Row: {
          disabled_at: string | null
          disabled_by: string | null
          is_disabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          disabled_at?: string | null
          disabled_by?: string | null
          is_disabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          disabled_at?: string | null
          disabled_by?: string | null
          is_disabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          metadata: Json | null
          reference: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          metadata?: Json | null
          reference?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          metadata?: Json | null
          reference?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      approve_goal_activity_adjustment: {
        Args: { p_adjustment_id: string }
        Returns: Json
      }
      approve_goal_plan_regeneration: {
        Args: { p_proposal_id: string }
        Returns: Json
      }
      consume_feature_usage: {
        Args: {
          p_feature_key: string
          p_tier: string
          p_usage_limit: number
          p_user_id: string
        }
        Returns: {
          allowed: boolean
          usage_count: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      reserve_ai_request: {
        Args: {
          p_feature_key: string
          p_global_day_limit: number
          p_model: string
          p_prompt_key: string
          p_prompt_version: number
          p_user_day_limit: number
          p_user_id: string
          p_user_month_limit: number
        }
        Returns: {
          allowed: boolean
          ledger_id: string
          reason: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "editor" | "viewer"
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
      app_role: ["admin", "editor", "viewer"],
    },
  },
} as const
