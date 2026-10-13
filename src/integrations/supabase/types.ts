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
      advertisements: {
        Row: {
          banner_url: string
          created_at: string
          destination_link: string | null
          id: number
          status: string | null
          target_app: string | null
        }
        Insert: {
          banner_url: string
          created_at?: string
          destination_link?: string | null
          id?: number
          status?: string | null
          target_app?: string | null
        }
        Update: {
          banner_url?: string
          created_at?: string
          destination_link?: string | null
          id?: number
          status?: string | null
          target_app?: string | null
        }
        Relationships: []
      }
      drivers: {
        Row: {
          aadhar_url: string | null
          created_at: string
          dl_url: string | null
          dob: string
          driver_photo_url: string | null
          email: string
          emergency_phone: string | null
          first_name: string
          fuel_type: string
          gender: string
          id: string
          insurance_url: string
          is_verified: boolean | null
          last_name: string
          latitude: number | null
          longitude: number | null
          phone: string
          rc_url: string
          status: string | null
          terms_accepted: boolean | null
          vehicle_category: string
          vehicle_make: string
          vehicle_model: string
          vehicle_number: string
          vehicle_photo_url: string | null
        }
        Insert: {
          aadhar_url?: string | null
          created_at?: string
          dl_url?: string | null
          dob: string
          driver_photo_url?: string | null
          email: string
          emergency_phone?: string | null
          first_name: string
          fuel_type: string
          gender: string
          id?: string
          insurance_url: string
          is_verified?: boolean | null
          last_name: string
          latitude?: number | null
          longitude?: number | null
          phone: string
          rc_url: string
          status?: string | null
          terms_accepted?: boolean | null
          vehicle_category: string
          vehicle_make: string
          vehicle_model: string
          vehicle_number: string
          vehicle_photo_url?: string | null
        }
        Update: {
          aadhar_url?: string | null
          created_at?: string
          dl_url?: string | null
          dob?: string
          driver_photo_url?: string | null
          email?: string
          emergency_phone?: string | null
          first_name?: string
          fuel_type?: string
          gender?: string
          id?: string
          insurance_url?: string
          is_verified?: boolean | null
          last_name?: string
          latitude?: number | null
          longitude?: number | null
          phone?: string
          rc_url?: string
          status?: string | null
          terms_accepted?: boolean | null
          vehicle_category?: string
          vehicle_make?: string
          vehicle_model?: string
          vehicle_number?: string
          vehicle_photo_url?: string | null
        }
        Relationships: []
      }
      rides: {
        Row: {
          created_at: string
          customer_id: string | null
          driver_id: string | null
          drop_location: string
          fare: number
          id: string
          otp: string | null
          payment_mode: string | null
          payment_status: string | null
          pickup_location: string
          sos_triggered: boolean | null
          status: string | null
        }
        Insert: {
          created_at?: string
          customer_id?: string | null
          driver_id?: string | null
          drop_location: string
          fare: number
          id?: string
          otp?: string | null
          payment_mode?: string | null
          payment_status?: string | null
          pickup_location: string
          sos_triggered?: boolean | null
          status?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          driver_id?: string | null
          drop_location?: string
          fare?: number
          id?: string
          otp?: string | null
          payment_mode?: string | null
          payment_status?: string | null
          pickup_location?: string
          sos_triggered?: boolean | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rides_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rides_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string
          dob: string | null
          email: string
          emergency_phone: string | null
          first_name: string
          gender: string | null
          id: string
          last_name: string
          phone: string
        }
        Insert: {
          created_at?: string
          dob?: string | null
          email: string
          emergency_phone?: string | null
          first_name: string
          gender?: string | null
          id?: string
          last_name: string
          phone: string
        }
        Update: {
          created_at?: string
          dob?: string | null
          email?: string
          emergency_phone?: string | null
          first_name?: string
          gender?: string | null
          id?: string
          last_name?: string
          phone?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          company_commission_earned: number | null
          current_balance: number | null
          driver_id: string | null
          id: string
          today_earnings: number | null
          total_earnings: number | null
          updated_at: string
        }
        Insert: {
          company_commission_earned?: number | null
          current_balance?: number | null
          driver_id?: string | null
          id?: string
          today_earnings?: number | null
          total_earnings?: number | null
          updated_at?: string
        }
        Update: {
          company_commission_earned?: number | null
          current_balance?: number | null
          driver_id?: string | null
          id?: string
          today_earnings?: number | null
          total_earnings?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: true
            referencedRelation: "drivers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
