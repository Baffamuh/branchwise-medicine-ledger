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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      branches: {
        Row: {
          address: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string
        }
        Update: {
          address?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string
          phone?: string
        }
        Update: {
          address?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string
          phone?: string
        }
        Relationships: []
      }
      daily_closings: {
        Row: {
          branch_id: string
          closed_by: string
          closed_by_name: string
          closing_date: string
          counted_card: number
          counted_cash: number
          counted_transfer: number
          created_at: string
          expected_card: number
          expected_cash: number
          expected_transfer: number
          id: string
          notes: string
          sale_count: number
        }
        ComputedFields: never
        Insert: {
          branch_id: string
          closed_by: string
          closed_by_name?: string
          closing_date: string
          counted_card: number
          counted_cash: number
          counted_transfer: number
          created_at?: string
          expected_card?: number
          expected_cash?: number
          expected_transfer?: number
          id?: string
          notes?: string
          sale_count?: number
        }
        Update: {
          branch_id?: string
          closed_by?: string
          closed_by_name?: string
          closing_date?: string
          counted_card?: number
          counted_cash?: number
          counted_transfer?: number
          created_at?: string
          expected_card?: number
          expected_cash?: number
          expected_transfer?: number
          id?: string
          notes?: string
          sale_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_closings_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          branch_id: string
          category: string
          created_at: string
          description: string
          expense_date: string
          id: string
          recorded_by: string
          recorded_by_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          branch_id: string
          category: string
          created_at?: string
          description?: string
          expense_date: string
          id?: string
          recorded_by: string
          recorded_by_name?: string
        }
        Update: {
          amount?: number
          branch_id?: string
          category?: string
          created_at?: string
          description?: string
          expense_date?: string
          id?: string
          recorded_by?: string
          recorded_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          created_at: string
          email: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          barcode: string | null
          brand_name: string
          category: string
          created_at: string
          generic_name: string
          id: string
          is_active: boolean
          pack_size: string
          reorder_threshold: number
          selling_price: number
          sku: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand_name: string
          category: string
          created_at?: string
          generic_name: string
          id?: string
          is_active?: boolean
          pack_size: string
          reorder_threshold?: number
          selling_price: number
          sku: string
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          brand_name?: string
          category?: string
          created_at?: string
          generic_name?: string
          id?: string
          is_active?: boolean
          pack_size?: string
          reorder_threshold?: number
          selling_price?: number
          sku?: string
          updated_at?: string
        }
        Relationships: []
      }
      sale_item_batches: {
        Row: {
          batch_id: string
          batch_number: string
          expiry_date: string
          id: string
          quantity: number
          sale_item_id: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          batch_number: string
          expiry_date: string
          id?: string
          quantity: number
          sale_item_id: string
        }
        Update: {
          batch_id?: string
          batch_number?: string
          expiry_date?: string
          id?: string
          quantity?: number
          sale_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_item_batches_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "stock_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_item_batches_sale_item_id_fkey"
            columns: ["sale_item_id"]
            isOneToOne: false
            referencedRelation: "sale_items"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          brand_name: string
          generic_name: string
          id: string
          line_total: number
          pack_size: string
          product_id: string
          quantity: number
          sale_id: string
          sku: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          brand_name: string
          generic_name: string
          id?: string
          line_total: number
          pack_size: string
          product_id: string
          quantity: number
          sale_id: string
          sku: string
          unit_price: number
        }
        Update: {
          brand_name?: string
          generic_name?: string
          id?: string
          line_total?: number
          pack_size?: string
          product_id?: string
          quantity?: number
          sale_id?: string
          sku?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          amount_tendered: number | null
          branch_id: string
          cashier_id: string
          cashier_name: string
          created_at: string
          customer_id: string | null
          customer_name: string | null
          id: string
          item_count: number
          payment_method: Database["public"]["Enums"]["payment_method"]
          reference: string
          total: number
        }
        ComputedFields: never
        Insert: {
          amount_tendered?: number | null
          branch_id: string
          cashier_id: string
          cashier_name?: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          item_count?: number
          payment_method: Database["public"]["Enums"]["payment_method"]
          reference: string
          total?: number
        }
        Update: {
          amount_tendered?: number | null
          branch_id?: string
          cashier_id?: string
          cashier_name?: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          item_count?: number
          payment_method?: Database["public"]["Enums"]["payment_method"]
          reference?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customer_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          last_sign_in_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          last_sign_in_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          last_sign_in_at?: string
          user_id?: string
        }
        Relationships: []
      }
      stock_batches: {
        Row: {
          batch_number: string
          branch_id: string
          expiry_date: string
          id: string
          product_id: string
          purchase_cost: number
          quantity_received: number
          quantity_remaining: number
          received_at: string
          received_by: string
          received_by_name: string
          supplier_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_number: string
          branch_id: string
          expiry_date: string
          id?: string
          product_id: string
          purchase_cost: number
          quantity_received: number
          quantity_remaining: number
          received_at?: string
          received_by: string
          received_by_name?: string
          supplier_id?: string | null
        }
        Update: {
          batch_number?: string
          branch_id?: string
          expiry_date?: string
          id?: string
          product_id?: string
          purchase_cost?: number
          quantity_received?: number
          quantity_remaining?: number
          received_at?: string
          received_by?: string
          received_by_name?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_batches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "supplier_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string
          contact_person: string
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          contact_person?: string
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name: string
          phone?: string
        }
        Update: {
          address?: string
          contact_person?: string
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string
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
    }
    Views: {
      customer_overview: {
        Row: {
          address: string | null
          created_at: string | null
          id: string | null
          last_sale_at: string | null
          name: string | null
          notes: string | null
          phone: string | null
          sale_count: number | null
          total_spent: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      product_overview: {
        Row: {
          brand_name: string | null
          category: string | null
          created_at: string | null
          generic_name: string | null
          id: string | null
          is_active: boolean | null
          pack_size: string | null
          reorder_threshold: number | null
          selling_price: number | null
          sku: string | null
          total_available: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          brand_name?: string | null
          category?: string | null
          created_at?: string | null
          generic_name?: string | null
          id?: string | null
          is_active?: boolean | null
          pack_size?: string | null
          reorder_threshold?: number | null
          selling_price?: number | null
          sku?: string | null
          total_available?: never
          updated_at?: string | null
        }
        Update: {
          brand_name?: string | null
          category?: string | null
          created_at?: string | null
          generic_name?: string | null
          id?: string | null
          is_active?: boolean | null
          pack_size?: string | null
          reorder_threshold?: number | null
          selling_price?: number | null
          sku?: string | null
          total_available?: never
          updated_at?: string | null
        }
        Relationships: []
      }
      stock_levels: {
        Row: {
          available: number | null
          branch_id: string | null
          expired: number | null
          next_expiry: string | null
          product_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_batches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_overview: {
        Row: {
          available: number | null
          branch_id: string | null
          branch_name: string | null
          brand_name: string | null
          category: string | null
          expired: number | null
          expiring_soon: boolean | null
          generic_name: string | null
          is_active: boolean | null
          is_low: boolean | null
          next_expiry: string | null
          pack_size: string | null
          product_id: string | null
          reorder_threshold: number | null
          selling_price: number | null
          sku: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_batches_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "product_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_overview: {
        Row: {
          address: string | null
          batch_count: number | null
          contact_person: string | null
          created_at: string | null
          email: string | null
          id: string | null
          is_active: boolean | null
          last_received_at: string | null
          name: string | null
          phone: string | null
          total_packs: number | null
          total_value: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      can_manage_stock: { Args: { _user_id: string }; Returns: boolean }
      checkout_sale: {
        Args: {
          _amount_tendered?: number
          _branch_id: string
          _customer_id?: string
          _customer_name?: string
          _items: Json
          _payment_method: Database["public"]["Enums"]["payment_method"]
        }
        Returns: string
      }
      day_takings: { Args: { _branch_id: string; _day: string }; Returns: Json }
      expense_summary: {
        Args: { _branch_id?: string; _from: string; _to: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      owner_report: {
        Args: { _branch_id?: string; _from: string; _to: string }
        Returns: Json
      }
      sales_summary: {
        Args: { _branch_id?: string; _from: string; _to: string }
        Returns: {
          items_sold: number
          sale_count: number
          total: number
        }[]
      }
      today_lagos: { Args: Record<PropertyKey, never>; Returns: string }
    }
    Enums: {
      app_role: "admin" | "manager" | "cashier"
      payment_method: "cash" | "card" | "bank_transfer"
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
      app_role: ["admin", "manager", "cashier"],
      payment_method: ["cash", "card", "bank_transfer"],
    },
  },
} as const
