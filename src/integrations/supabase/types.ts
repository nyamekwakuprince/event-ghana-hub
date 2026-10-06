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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      events: {
        Row: {
          created_at: string
          deleted_at: string | null
          description: string | null
          ends_at: string
          id: string
          image_crop_url: string | null
          image_url: string | null
          organization_id: string
          original_scheduled_date: string
          sale_cutoff_at: string | null
          slug: string
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          title: string
          updated_at: string
          venue: string | null
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          ends_at: string
          id?: string
          image_crop_url?: string | null
          image_url?: string | null
          organization_id: string
          original_scheduled_date: string
          sale_cutoff_at?: string | null
          slug: string
          starts_at: string
          status?: Database["public"]["Enums"]["event_status"]
          title: string
          updated_at?: string
          venue?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          ends_at?: string
          id?: string
          image_crop_url?: string | null
          image_url?: string | null
          organization_id?: string
          original_scheduled_date?: string
          sale_cutoff_at?: string | null
          slug?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["event_status"]
          title?: string
          updated_at?: string
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_photos: {
        Row: {
          caption: string | null
          created_at: string
          deleted_at: string | null
          event_id: string | null
          id: string
          image_url: string
          organization_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          event_id?: string | null
          id?: string
          image_url: string
          organization_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          event_id?: string | null
          id?: string
          image_url?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_photos_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_photos_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          quantity: number
          tier_id: string
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          quantity: number
          tier_id: string
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          quantity?: number
          tier_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "ticket_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          customer_email: string
          event_id: string
          expires_at: string
          id: string
          organization_id: string
          paystack_reference: string | null
          status: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_email: string
          event_id: string
          expires_at?: string
          id?: string
          organization_id: string
          paystack_reference?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_email?: string
          event_id?: string
          expires_at?: string
          id?: string
          organization_id?: string
          paystack_reference?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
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
      organizations: {
        Row: {
          bio: string | null
          brand_palette: Json
          created_at: string
          id: string
          logo_url: string | null
          name: string
          paystack_subaccount_code: string | null
          platform_fee_percent: number
          site_template: string
          slug: string
          status: Database["public"]["Enums"]["org_status"]
          updated_at: string
          use_photo_hero: boolean
        }
        Insert: {
          bio?: string | null
          brand_palette?: Json
          created_at?: string
          id?: string
          logo_url?: string | null
          name: string
          paystack_subaccount_code?: string | null
          platform_fee_percent?: number
          site_template?: string
          slug: string
          status?: Database["public"]["Enums"]["org_status"]
          updated_at?: string
          use_photo_hero?: boolean
        }
        Update: {
          bio?: string | null
          brand_palette?: Json
          created_at?: string
          id?: string
          logo_url?: string | null
          name?: string
          paystack_subaccount_code?: string | null
          platform_fee_percent?: number
          site_template?: string
          slug?: string
          status?: Database["public"]["Enums"]["org_status"]
          updated_at?: string
          use_photo_hero?: boolean
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      ticket_tiers: {
        Row: {
          admits_per_ticket: number
          capacity: number | null
          created_at: string
          event_id: string
          id: string
          name: string
          price: number
          quantity: number
          quantity_sold: number
          sales_end: string | null
          sales_start: string | null
          updated_at: string
        }
        Insert: {
          admits_per_ticket?: number
          capacity?: number | null
          created_at?: string
          event_id: string
          id?: string
          name: string
          price?: number
          quantity: number
          quantity_sold?: number
          sales_end?: string | null
          sales_start?: string | null
          updated_at?: string
        }
        Update: {
          admits_per_ticket?: number
          capacity?: number | null
          created_at?: string
          event_id?: string
          id?: string
          name?: string
          price?: number
          quantity?: number
          quantity_sold?: number
          sales_end?: string | null
          sales_start?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_tiers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          buyer_email: string
          buyer_name: string
          buyer_phone: string | null
          check_in_count: number
          code: string | null
          created_at: string
          event_id: string
          id: string
          legacy_status: Database["public"]["Enums"]["ticket_status"] | null
          order_id: string | null
          payment_status: Database["public"]["Enums"]["ticket_payment_status"]
          quantity: number
          status: Database["public"]["Enums"]["registration_status"]
          ticket_code: string
          ticket_tier_id: string
          tier_id: string | null
        }
        Insert: {
          buyer_email: string
          buyer_name: string
          buyer_phone?: string | null
          check_in_count?: number
          code?: string | null
          created_at?: string
          event_id: string
          id?: string
          legacy_status?: Database["public"]["Enums"]["ticket_status"] | null
          order_id?: string | null
          payment_status?: Database["public"]["Enums"]["ticket_payment_status"]
          quantity?: number
          status?: Database["public"]["Enums"]["registration_status"]
          ticket_code: string
          ticket_tier_id: string
          tier_id?: string | null
        }
        Update: {
          buyer_email?: string
          buyer_name?: string
          buyer_phone?: string | null
          check_in_count?: number
          code?: string | null
          created_at?: string
          event_id?: string
          id?: string
          legacy_status?: Database["public"]["Enums"]["ticket_status"] | null
          order_id?: string | null
          payment_status?: Database["public"]["Enums"]["ticket_payment_status"]
          quantity?: number
          status?: Database["public"]["Enums"]["registration_status"]
          ticket_code?: string
          ticket_tier_id?: string
          tier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_ticket_tier_id_fkey"
            columns: ["ticket_tier_id"]
            isOneToOne: false
            referencedRelation: "ticket_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "ticket_tiers"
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invite: { Args: { _token: string }; Returns: string }
      check_in_ticket: {
        Args: { p_event_id: string; p_ticket_code: string }
        Returns: Json
      }
      complete_paystack_order: {
        Args: { p_amount_subunits: number; p_reference: string }
        Returns: boolean
      }
      create_paystack_order: {
        Args: { p_ticket_code: string }
        Returns: {
          amount_subunits: number
          buyer_email: string
          fee_subunits: number
          order_id: string
          reference: string
          subaccount_code: string
        }[]
      }
      decline_invite: { Args: { _token: string }; Returns: boolean }
      delete_org_test_data: { Args: { org_id: string }; Returns: Json }
      event_sales_cutoff: { Args: { p_starts_at: string }; Returns: string }
      event_schedule_change_deadline: {
        Args: { p_original_date: string }
        Returns: string
      }
      expire_pending_orders: { Args: never; Returns: number }
      get_invite_preview: {
        Args: { _token: string }
        Returns: {
          email: string
          expires_at: string
          organization_name: string
          role: Database["public"]["Enums"]["app_role"]
          valid: boolean
        }[]
      }
      get_public_organization: {
        Args: { _slug: string }
        Returns: {
          bio: string
          brand_palette: Json
          id: string
          logo_url: string
          name: string
          site_template: string
          slug: string
          use_photo_hero: boolean
        }[]
      }
      get_ticket_confirmation: {
        Args: { _ticket_code: string }
        Returns: {
          buyer_email: string
          buyer_name: string
          buyer_phone: string
          event_ends_at: string
          event_starts_at: string
          event_title: string
          event_venue: string
          payment_status: Database["public"]["Enums"]["ticket_payment_status"]
          quantity: number
          status: Database["public"]["Enums"]["registration_status"]
          ticket_code: string
          ticket_tier_name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_member: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      is_org_owner: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      is_org_public: { Args: { _org_id: string }; Returns: boolean }
      lookup_ticket: {
        Args: { _buyer_email?: string; _ticket_code: string }
        Returns: {
          buyer_email: string
          buyer_name: string
          created_at: string
          event_id: string
          event_slug: string
          event_title: string
          event_venue: string
          payment_status: Database["public"]["Enums"]["ticket_payment_status"]
          quantity: number
          status: Database["public"]["Enums"]["registration_status"]
          ticket_code: string
          ticket_tier_id: string
          ticket_tier_name: string
        }[]
      }
      purge_expired_deleted_events: { Args: never; Returns: number }
      purge_expired_deleted_gallery_photos: { Args: never; Returns: number }
      register_for_event: {
        Args: {
          p_buyer_email: string
          p_buyer_name: string
          p_buyer_phone?: string
          p_event_id: string
          p_payment_status?: Database["public"]["Enums"]["ticket_payment_status"]
          p_quantity?: number
          p_ticket_tier_id: string
        }
        Returns: {
          buyer_email: string
          buyer_name: string
          buyer_phone: string | null
          check_in_count: number
          code: string | null
          created_at: string
          event_id: string
          id: string
          legacy_status: Database["public"]["Enums"]["ticket_status"] | null
          order_id: string | null
          payment_status: Database["public"]["Enums"]["ticket_payment_status"]
          quantity: number
          status: Database["public"]["Enums"]["registration_status"]
          ticket_code: string
          ticket_tier_id: string
          tier_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "tickets"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      app_role: "platform_admin" | "org_owner" | "org_member"
      event_status: "draft" | "published"
      fee_mode: "included" | "added"
      order_status: "pending" | "paid" | "failed" | "cancelled" | "expired"
      org_status: "active" | "suspended" | "pending"
      registration_status: "valid" | "used" | "cancelled"
      ticket_payment_status: "free" | "pending" | "paid"
      ticket_status: "issued" | "void"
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
      app_role: ["platform_admin", "org_owner", "org_member"],
      event_status: ["draft", "published"],
      fee_mode: ["included", "added"],
      order_status: ["pending", "paid", "failed", "cancelled", "expired"],
      org_status: ["active", "suspended", "pending"],
      registration_status: ["valid", "used", "cancelled"],
      ticket_payment_status: ["free", "pending", "paid"],
      ticket_status: ["issued", "void"],
    },
  },
} as const
