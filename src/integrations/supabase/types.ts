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
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone_number: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone_number: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone_number?: string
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
      goal_planning_profiles: {
        Row: { user_id: string; strengths: string[]; skills: string[]; experience: string; interests: string[]; constraints: string; preferred_hours_per_week: number | null; location: string; profile_completed_at: string | null; created_at: string; updated_at: string }
        Insert: { user_id: string; strengths?: string[]; skills?: string[]; experience?: string; interests?: string[]; constraints?: string; preferred_hours_per_week?: number | null; location?: string; profile_completed_at?: string | null; created_at?: string; updated_at?: string }
        Update: { user_id?: string; strengths?: string[]; skills?: string[]; experience?: string; interests?: string[]; constraints?: string; preferred_hours_per_week?: number | null; location?: string; profile_completed_at?: string | null; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      goal_plans: {
        Row: { id: string; user_id: string; title: string; category: string; goal_statement: string; target_date: string | null; duration_days: number; status: string; assessment: Json; roadmap: Json; plan_version: number; approved_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; title: string; category?: string; goal_statement: string; target_date?: string | null; duration_days: number; status?: string; assessment?: Json; roadmap?: Json; plan_version?: number; approved_at?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; user_id?: string; title?: string; category?: string; goal_statement?: string; target_date?: string | null; duration_days?: number; status?: string; assessment?: Json; roadmap?: Json; plan_version?: number; approved_at?: string | null; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      goal_milestones: {
        Row: { id: string; plan_id: string; user_id: string; title: string; description: string; sequence: number; target_date: string | null; status: string; created_at: string; updated_at: string }
        Insert: { id?: string; plan_id: string; user_id: string; title: string; description?: string; sequence?: number; target_date?: string | null; status?: string; created_at?: string; updated_at?: string }
        Update: { id?: string; plan_id?: string; user_id?: string; title?: string; description?: string; sequence?: number; target_date?: string | null; status?: string; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      goal_activities: {
        Row: { id: string; plan_id: string; milestone_id: string | null; user_id: string; title: string; description: string; activity_date: string | null; duration_minutes: number | null; batch_number: number; sequence: number; status: string; reminder_id: string | null; completed_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; plan_id: string; milestone_id?: string | null; user_id: string; title: string; description?: string; activity_date?: string | null; duration_minutes?: number | null; batch_number?: number; sequence?: number; status?: string; reminder_id?: string | null; completed_at?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; plan_id?: string; milestone_id?: string | null; user_id?: string; title?: string; description?: string; activity_date?: string | null; duration_minutes?: number | null; batch_number?: number; sequence?: number; status?: string; reminder_id?: string | null; completed_at?: string | null; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      goal_activity_batches: {
        Row: { id: string; plan_id: string; user_id: string; batch_number: number; start_date: string; end_date: string; summary: string; status: string; created_at: string; approved_at: string | null }
        Insert: { id?: string; plan_id: string; user_id: string; batch_number: number; start_date: string; end_date: string; summary?: string; status?: string; created_at?: string; approved_at?: string | null }
        Update: { id?: string; plan_id?: string; user_id?: string; batch_number?: number; start_date?: string; end_date?: string; summary?: string; status?: string; created_at?: string; approved_at?: string | null }
        ComputedFields: never
        Relationships: []
      }
      goal_plan_versions: {
        Row: { id: string; plan_id: string; user_id: string; version_number: number; change_reason: string; snapshot: Json; created_at: string }
        Insert: { id?: string; plan_id: string; user_id: string; version_number: number; change_reason?: string; snapshot: Json; created_at?: string }
        Update: { id?: string; plan_id?: string; user_id?: string; version_number?: number; change_reason?: string; snapshot?: Json; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      goal_plan_regeneration_proposals: {
        Row: { id: string; plan_id: string; user_id: string; proposed_title: string; proposed_assessment: Json; proposed_roadmap: Json; rationale: string; status: string; created_at: string; reviewed_at: string | null }
        Insert: { id?: string; plan_id: string; user_id: string; proposed_title: string; proposed_assessment?: Json; proposed_roadmap?: Json; rationale?: string; status?: string; created_at?: string; reviewed_at?: string | null }
        Update: { id?: string; plan_id?: string; user_id?: string; proposed_title?: string; proposed_assessment?: Json; proposed_roadmap?: Json; rationale?: string; status?: string; created_at?: string; reviewed_at?: string | null }
        ComputedFields: never
        Relationships: []
      }
      goal_plan_versions: {
        Row: { id: string; plan_id: string; user_id: string; version_number: number; change_reason: string; snapshot: Json; created_at: string }
        Insert: { id?: string; plan_id: string; user_id: string; version_number: number; change_reason?: string; snapshot: Json; created_at?: string }
        Update: { id?: string; plan_id?: string; user_id?: string; version_number?: number; change_reason?: string; snapshot?: Json; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      goal_plan_regeneration_proposals: {
        Row: { id: string; plan_id: string; user_id: string; proposed_title: string; proposed_assessment: Json; proposed_roadmap: Json; rationale: string; status: string; created_at: string; reviewed_at: string | null }
        Insert: { id?: string; plan_id: string; user_id: string; proposed_title: string; proposed_assessment?: Json; proposed_roadmap?: Json; rationale?: string; status?: string; created_at?: string; reviewed_at?: string | null }
        Update: { id?: string; plan_id?: string; user_id?: string; proposed_title?: string; proposed_assessment?: Json; proposed_roadmap?: Json; rationale?: string; status?: string; created_at?: string; reviewed_at?: string | null }
        ComputedFields: never
        Relationships: []
      }
      goal_activity_adjustments: {
        Row: { id: string; user_id: string; plan_id: string; activity_id: string; original_date: string | null; proposed_date: string; rationale: string; status: string; created_at: string; reviewed_at: string | null }
        Insert: { id?: string; user_id: string; plan_id: string; activity_id: string; original_date?: string | null; proposed_date: string; rationale?: string; status?: string; created_at?: string; reviewed_at?: string | null }
        Update: { id?: string; user_id?: string; plan_id?: string; activity_id?: string; original_date?: string | null; proposed_date?: string; rationale?: string; status?: string; created_at?: string; reviewed_at?: string }
        ComputedFields: never
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      approve_goal_plan_regeneration: {
        Args: { p_proposal_id: string }
        Returns: Json
      }
      approve_goal_plan_regeneration: {
        Args: { p_proposal_id: string }
        Returns: Json
      }
      approve_goal_activity_adjustment: {
        Args: { p_adjustment_id: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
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
