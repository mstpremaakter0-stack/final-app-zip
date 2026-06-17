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
      admin_actions: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          id: string
          metadata: Json | null
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      admin_rider_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          read_by_admin: boolean
          read_by_rider: boolean
          rider_id: string
          sender_role: string
          sender_user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          read_by_admin?: boolean
          read_by_rider?: boolean
          rider_id: string
          sender_role: string
          sender_user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          read_by_admin?: boolean
          read_by_rider?: boolean
          rider_id?: string
          sender_role?: string
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_rider_messages_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "admin_rider_messages_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      auto_discount_rules: {
        Row: {
          created_at: string
          description: string | null
          discount_percent: number
          end_hour: number | null
          free_delivery: boolean
          id: string
          inactive_days: number | null
          is_active: boolean
          restaurant_id: string | null
          rule_type: string
          start_hour: number | null
          title: string
          updated_at: string
          weather_condition: string | null
          weekdays: number[] | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          discount_percent?: number
          end_hour?: number | null
          free_delivery?: boolean
          id?: string
          inactive_days?: number | null
          is_active?: boolean
          restaurant_id?: string | null
          rule_type: string
          start_hour?: number | null
          title: string
          updated_at?: string
          weather_condition?: string | null
          weekdays?: number[] | null
        }
        Update: {
          created_at?: string
          description?: string | null
          discount_percent?: number
          end_hour?: number | null
          free_delivery?: boolean
          id?: string
          inactive_days?: number | null
          is_active?: boolean
          restaurant_id?: string | null
          rule_type?: string
          start_hour?: number | null
          title?: string
          updated_at?: string
          weather_condition?: string | null
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "auto_discount_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "auto_discount_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "auto_discount_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_discount_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      backup_snapshots: {
        Row: {
          created_at: string
          created_by: string | null
          file_size_bytes: number | null
          id: string
          notes: string | null
          row_count: number
          table_name: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          file_size_bytes?: number | null
          id?: string
          notes?: string | null
          row_count?: number
          table_name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_size_bytes?: number | null
          id?: string
          notes?: string | null
          row_count?: number
          table_name?: string
        }
        Relationships: []
      }
      birthday_greetings_sent: {
        Row: {
          channel: string
          created_at: string
          customer_name: string | null
          customer_phone: string
          id: string
          in_app_seen: boolean
          message_text: string | null
          occasion: string
          restaurant_id: string
          reward_text: string | null
          sent_date: string
          whatsapp_sent: boolean
        }
        Insert: {
          channel?: string
          created_at?: string
          customer_name?: string | null
          customer_phone: string
          id?: string
          in_app_seen?: boolean
          message_text?: string | null
          occasion: string
          restaurant_id: string
          reward_text?: string | null
          sent_date?: string
          whatsapp_sent?: boolean
        }
        Update: {
          channel?: string
          created_at?: string
          customer_name?: string | null
          customer_phone?: string
          id?: string
          in_app_seen?: boolean
          message_text?: string | null
          occasion?: string
          restaurant_id?: string
          reward_text?: string | null
          sent_date?: string
          whatsapp_sent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "birthday_greetings_sent_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "birthday_greetings_sent_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "birthday_greetings_sent_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "birthday_greetings_sent_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      bogo_rules: {
        Row: {
          created_at: string
          discount_percent: number
          free_item_id: string
          id: string
          is_active: boolean
          restaurant_id: string
          trigger_item_id: string
          trigger_quantity: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_percent?: number
          free_item_id: string
          id?: string
          is_active?: boolean
          restaurant_id: string
          trigger_item_id: string
          trigger_quantity?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_percent?: number
          free_item_id?: string
          id?: string
          is_active?: boolean
          restaurant_id?: string
          trigger_item_id?: string
          trigger_quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bogo_rules_free_item_id_fkey"
            columns: ["free_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bogo_rules_free_item_id_fkey"
            columns: ["free_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bogo_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "bogo_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "bogo_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bogo_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bogo_rules_trigger_item_id_fkey"
            columns: ["trigger_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bogo_rules_trigger_item_id_fkey"
            columns: ["trigger_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      capi_events_log: {
        Row: {
          customer_email: string | null
          customer_phone: string | null
          error: string | null
          event_id: string
          event_name: string
          fb_trace_id: string | null
          fired_at: string
          http_status: number | null
          id: number
          pixel_id: string | null
          request_payload: Json | null
          response_payload: Json | null
          restaurant_id: string | null
          status: string
          value_bdt: number | null
        }
        Insert: {
          customer_email?: string | null
          customer_phone?: string | null
          error?: string | null
          event_id: string
          event_name: string
          fb_trace_id?: string | null
          fired_at?: string
          http_status?: number | null
          id?: number
          pixel_id?: string | null
          request_payload?: Json | null
          response_payload?: Json | null
          restaurant_id?: string | null
          status?: string
          value_bdt?: number | null
        }
        Update: {
          customer_email?: string | null
          customer_phone?: string | null
          error?: string | null
          event_id?: string
          event_name?: string
          fb_trace_id?: string | null
          fired_at?: string
          http_status?: number | null
          id?: number
          pixel_id?: string | null
          request_payload?: Json | null
          response_payload?: Json | null
          restaurant_id?: string | null
          status?: string
          value_bdt?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "capi_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "capi_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "capi_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capi_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_shift_movements: {
        Row: {
          amount: number
          created_at: string
          id: string
          reason: string | null
          recorded_by_staff_id: string | null
          recorded_by_user_id: string | null
          restaurant_id: string
          shift_id: string
          type: Database["public"]["Enums"]["cash_movement_type"]
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          reason?: string | null
          recorded_by_staff_id?: string | null
          recorded_by_user_id?: string | null
          restaurant_id: string
          shift_id: string
          type: Database["public"]["Enums"]["cash_movement_type"]
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          reason?: string | null
          recorded_by_staff_id?: string | null
          recorded_by_user_id?: string | null
          restaurant_id?: string
          shift_id?: string
          type?: Database["public"]["Enums"]["cash_movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "cash_shift_movements_recorded_by_staff_id_fkey"
            columns: ["recorded_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_shift_movements_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "cash_shift_movements_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "cash_shift_movements_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_shift_movements_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_shift_movements_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "cash_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_shifts: {
        Row: {
          actual_cash: number | null
          bkash_sales: number
          card_sales: number
          cash_sales: number
          closed_at: string | null
          closed_by_staff_id: string | null
          closed_by_user_id: string | null
          created_at: string
          expected_cash: number
          id: string
          nagad_sales: number
          notes: string | null
          opened_at: string
          opened_by_staff_id: string | null
          opened_by_user_id: string | null
          opening_cash: number
          order_count: number
          other_sales: number
          restaurant_id: string
          status: Database["public"]["Enums"]["cash_shift_status"]
          total_sales: number
          updated_at: string
          variance: number | null
        }
        Insert: {
          actual_cash?: number | null
          bkash_sales?: number
          card_sales?: number
          cash_sales?: number
          closed_at?: string | null
          closed_by_staff_id?: string | null
          closed_by_user_id?: string | null
          created_at?: string
          expected_cash?: number
          id?: string
          nagad_sales?: number
          notes?: string | null
          opened_at?: string
          opened_by_staff_id?: string | null
          opened_by_user_id?: string | null
          opening_cash?: number
          order_count?: number
          other_sales?: number
          restaurant_id: string
          status?: Database["public"]["Enums"]["cash_shift_status"]
          total_sales?: number
          updated_at?: string
          variance?: number | null
        }
        Update: {
          actual_cash?: number | null
          bkash_sales?: number
          card_sales?: number
          cash_sales?: number
          closed_at?: string | null
          closed_by_staff_id?: string | null
          closed_by_user_id?: string | null
          created_at?: string
          expected_cash?: number
          id?: string
          nagad_sales?: number
          notes?: string | null
          opened_at?: string
          opened_by_staff_id?: string | null
          opened_by_user_id?: string | null
          opening_cash?: number
          order_count?: number
          other_sales?: number
          restaurant_id?: string
          status?: Database["public"]["Enums"]["cash_shift_status"]
          total_sales?: number
          updated_at?: string
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_shifts_closed_by_staff_id_fkey"
            columns: ["closed_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_shifts_opened_by_staff_id_fkey"
            columns: ["opened_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_shifts_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "cash_shifts_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "cash_shifts_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_shifts_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_settings: {
        Row: {
          cycle_after_complete: boolean
          days_count: number
          enabled: boolean
          id: number
          rewards: number[]
          updated_at: string
        }
        Insert: {
          cycle_after_complete?: boolean
          days_count?: number
          enabled?: boolean
          id?: number
          rewards?: number[]
          updated_at?: string
        }
        Update: {
          cycle_after_complete?: boolean
          days_count?: number
          enabled?: boolean
          id?: number
          rewards?: number[]
          updated_at?: string
        }
        Relationships: []
      }
      combo_deal_items: {
        Row: {
          combo_id: string
          created_at: string
          id: string
          menu_item_id: string
          quantity: number
        }
        Insert: {
          combo_id: string
          created_at?: string
          id?: string
          menu_item_id: string
          quantity?: number
        }
        Update: {
          combo_id?: string
          created_at?: string
          id?: string
          menu_item_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "combo_deal_items_combo_id_fkey"
            columns: ["combo_id"]
            isOneToOne: false
            referencedRelation: "combo_deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combo_deal_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combo_deal_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      combo_deals: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image: string | null
          is_active: boolean
          name: string
          restaurant_id: string
          special_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image?: string | null
          is_active?: boolean
          name: string
          restaurant_id: string
          special_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image?: string | null
          is_active?: boolean
          name?: string
          restaurant_id?: string
          special_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string
          customer_phone: string
          discount_amount: number
          id: string
          online_order_id: string | null
        }
        Insert: {
          coupon_id: string
          created_at?: string
          customer_phone: string
          discount_amount?: number
          id?: string
          online_order_id?: string | null
        }
        Update: {
          coupon_id?: string
          created_at?: string
          customer_phone?: string
          discount_amount?: number
          id?: string
          online_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "online_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_transactions: {
        Row: {
          admin_note: string | null
          admin_user_id: string | null
          amount: number
          approved_at: string | null
          bkash_number: string | null
          bkash_trx_id: string | null
          created_at: string
          email_sent_at: string | null
          id: string
          order_id: string | null
          payout_account_id: string | null
          proof_image_url: string | null
          recipient_email: string | null
          restaurant_id: string
          status: string
          type: string
        }
        Insert: {
          admin_note?: string | null
          admin_user_id?: string | null
          amount: number
          approved_at?: string | null
          bkash_number?: string | null
          bkash_trx_id?: string | null
          created_at?: string
          email_sent_at?: string | null
          id?: string
          order_id?: string | null
          payout_account_id?: string | null
          proof_image_url?: string | null
          recipient_email?: string | null
          restaurant_id: string
          status?: string
          type: string
        }
        Update: {
          admin_note?: string | null
          admin_user_id?: string | null
          amount?: number
          approved_at?: string | null
          bkash_number?: string | null
          bkash_trx_id?: string | null
          created_at?: string
          email_sent_at?: string | null
          id?: string
          order_id?: string | null
          payout_account_id?: string | null
          proof_image_url?: string | null
          recipient_email?: string | null
          restaurant_id?: string
          status?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "platform_payout_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "credit_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "credit_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_accounts: {
        Row: {
          avatar_url: string | null
          created_at: string
          device_id: string | null
          email: string
          id: string
          last_login_at: string | null
          marketing_consent: boolean
          name: string | null
          phone: string
          security_answer_hash: string | null
          security_question: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          device_id?: string | null
          email: string
          id?: string
          last_login_at?: string | null
          marketing_consent?: boolean
          name?: string | null
          phone: string
          security_answer_hash?: string | null
          security_question?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          device_id?: string | null
          email?: string
          id?: string
          last_login_at?: string | null
          marketing_consent?: boolean
          name?: string | null
          phone?: string
          security_answer_hash?: string | null
          security_question?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          area: string | null
          created_at: string
          customer_name: string | null
          district: string | null
          house: string | null
          id: string
          is_default: boolean
          label: string
          landmark: string | null
          latitude: number | null
          longitude: number | null
          phone: string | null
          postcode: string | null
          road: string | null
          thana: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          area?: string | null
          created_at?: string
          customer_name?: string | null
          district?: string | null
          house?: string | null
          id?: string
          is_default?: boolean
          label?: string
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          phone?: string | null
          postcode?: string | null
          road?: string | null
          thana?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: string | null
          created_at?: string
          customer_name?: string | null
          district?: string | null
          house?: string | null
          id?: string
          is_default?: boolean
          label?: string
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          phone?: string | null
          postcode?: string | null
          road?: string | null
          thana?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_app_settings: {
        Row: {
          about_enabled: boolean
          about_label: string
          about_text: string
          app_version: string
          cache_clear_enabled: boolean
          cache_clear_label: string
          data_collection_enabled: boolean
          data_collection_icon: string
          data_collection_label: string
          data_collection_text: string
          general_enabled: boolean
          general_label: string
          general_sub: string
          general_text: string
          hotline_enabled: boolean
          hotline_label: string
          hotline_phone: string
          id: number
          network_diag_enabled: boolean
          network_diag_label: string
          privacy_enabled: boolean
          privacy_icon: string
          privacy_label: string
          privacy_text: string
          senior_mode_enabled: boolean
          senior_mode_label: string
          senior_mode_sub: string
          show_images_enabled: boolean
          show_images_label: string
          third_party_enabled: boolean
          third_party_icon: string
          third_party_label: string
          third_party_text: string
          updated_at: string
          wifi_autoupdate_enabled: boolean
          wifi_autoupdate_label: string
        }
        Insert: {
          about_enabled?: boolean
          about_label?: string
          about_text?: string
          app_version?: string
          cache_clear_enabled?: boolean
          cache_clear_label?: string
          data_collection_enabled?: boolean
          data_collection_icon?: string
          data_collection_label?: string
          data_collection_text?: string
          general_enabled?: boolean
          general_label?: string
          general_sub?: string
          general_text?: string
          hotline_enabled?: boolean
          hotline_label?: string
          hotline_phone?: string
          id?: number
          network_diag_enabled?: boolean
          network_diag_label?: string
          privacy_enabled?: boolean
          privacy_icon?: string
          privacy_label?: string
          privacy_text?: string
          senior_mode_enabled?: boolean
          senior_mode_label?: string
          senior_mode_sub?: string
          show_images_enabled?: boolean
          show_images_label?: string
          third_party_enabled?: boolean
          third_party_icon?: string
          third_party_label?: string
          third_party_text?: string
          updated_at?: string
          wifi_autoupdate_enabled?: boolean
          wifi_autoupdate_label?: string
        }
        Update: {
          about_enabled?: boolean
          about_label?: string
          about_text?: string
          app_version?: string
          cache_clear_enabled?: boolean
          cache_clear_label?: string
          data_collection_enabled?: boolean
          data_collection_icon?: string
          data_collection_label?: string
          data_collection_text?: string
          general_enabled?: boolean
          general_label?: string
          general_sub?: string
          general_text?: string
          hotline_enabled?: boolean
          hotline_label?: string
          hotline_phone?: string
          id?: number
          network_diag_enabled?: boolean
          network_diag_label?: string
          privacy_enabled?: boolean
          privacy_icon?: string
          privacy_label?: string
          privacy_text?: string
          senior_mode_enabled?: boolean
          senior_mode_label?: string
          senior_mode_sub?: string
          show_images_enabled?: boolean
          show_images_label?: string
          third_party_enabled?: boolean
          third_party_icon?: string
          third_party_label?: string
          third_party_text?: string
          updated_at?: string
          wifi_autoupdate_enabled?: boolean
          wifi_autoupdate_label?: string
        }
        Relationships: []
      }
      customer_behavior_events: {
        Row: {
          category: string | null
          created_at: string
          cuisine: string | null
          customer_phone: string
          event_type: string
          hour_of_day: number | null
          id: string
          menu_item_id: string | null
          metadata: Json
          restaurant_id: string | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          cuisine?: string | null
          customer_phone: string
          event_type: string
          hour_of_day?: number | null
          id?: string
          menu_item_id?: string | null
          metadata?: Json
          restaurant_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          cuisine?: string | null
          customer_phone?: string
          event_type?: string
          hour_of_day?: number | null
          id?: string
          menu_item_id?: string | null
          metadata?: Json
          restaurant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_behavior_events_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_behavior_events_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_behavior_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_behavior_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_behavior_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_behavior_events_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_blacklist: {
        Row: {
          blocked_by: string | null
          created_at: string
          expires_at: string | null
          id: string
          phone: string
          reason: string | null
        }
        Insert: {
          blocked_by?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          phone: string
          reason?: string | null
        }
        Update: {
          blocked_by?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          phone?: string
          reason?: string | null
        }
        Relationships: []
      }
      customer_checkins: {
        Row: {
          balance: number
          created_at: string
          device_id: string
          id: string
          last_date: string | null
          streak: number
          updated_at: string
        }
        Insert: {
          balance?: number
          created_at?: string
          device_id: string
          id?: string
          last_date?: string | null
          streak?: number
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          device_id?: string
          id?: string
          last_date?: string | null
          streak?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_complaints: {
        Row: {
          created_at: string
          entry_user_id: string
          id: string
          logged_by: string | null
          order_id: string | null
          reason: string
          resolved: boolean
          severity: string
        }
        Insert: {
          created_at?: string
          entry_user_id: string
          id?: string
          logged_by?: string | null
          order_id?: string | null
          reason: string
          resolved?: boolean
          severity?: string
        }
        Update: {
          created_at?: string
          entry_user_id?: string
          id?: string
          logged_by?: string | null
          order_id?: string | null
          reason?: string
          resolved?: boolean
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_complaints_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_complaints_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_complaints_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_feedback: {
        Row: {
          category: string
          created_at: string
          email: string | null
          id: string
          message: string
          name: string | null
          phone: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          category?: string
          created_at?: string
          email?: string | null
          id?: string
          message: string
          name?: string | null
          phone?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          email?: string | null
          id?: string
          message?: string
          name?: string | null
          phone?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      customer_location_pings: {
        Row: {
          accuracy_m: number | null
          created_at: string
          device_id: string
          id: string
          latitude: number
          longitude: number
          order_id: string | null
          restaurant_id: string
          source: string
        }
        Insert: {
          accuracy_m?: number | null
          created_at?: string
          device_id: string
          id?: string
          latitude: number
          longitude: number
          order_id?: string | null
          restaurant_id: string
          source?: string
        }
        Update: {
          accuracy_m?: number | null
          created_at?: string
          device_id?: string
          id?: string
          latitude?: number
          longitude?: number
          order_id?: string | null
          restaurant_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_location_pings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_location_pings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_location_pings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_location_pings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_location_pings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_memberships: {
        Row: {
          created_at: string
          customer_phone: string
          expires_at: string | null
          id: string
          is_active: boolean
          issued_at: string
          issued_by: string | null
          member_card_id: string
          notes: string | null
          restaurant_id: string
          tier_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_phone: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          issued_at?: string
          issued_by?: string | null
          member_card_id: string
          notes?: string | null
          restaurant_id: string
          tier_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_phone?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          issued_at?: string
          issued_by?: string | null
          member_card_id?: string
          notes?: string | null
          restaurant_id?: string
          tier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_memberships_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_memberships_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_memberships_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_memberships_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "membership_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_preferences: {
        Row: {
          avg_spend: number
          customer_phone: string
          dwell_seconds: number
          favorite_categories: string[]
          favorite_cuisines: string[]
          last_ordered_at: string | null
          peak_hour: number | null
          skipped_items: string[]
          total_orders: number
          updated_at: string
        }
        Insert: {
          avg_spend?: number
          customer_phone: string
          dwell_seconds?: number
          favorite_categories?: string[]
          favorite_cuisines?: string[]
          last_ordered_at?: string | null
          peak_hour?: number | null
          skipped_items?: string[]
          total_orders?: number
          updated_at?: string
        }
        Update: {
          avg_spend?: number
          customer_phone?: string
          dwell_seconds?: number
          favorite_categories?: string[]
          favorite_cuisines?: string[]
          last_ordered_at?: string | null
          peak_hour?: number | null
          skipped_items?: string[]
          total_orders?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_profiles: {
        Row: {
          device_id: string
          first_seen_at: string
          id: string
          last_seen_at: string
          name: string | null
          phone: string | null
          restaurant_id: string
          visit_count: number
        }
        Insert: {
          device_id: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          name?: string | null
          phone?: string | null
          restaurant_id: string
          visit_count?: number
        }
        Update: {
          device_id?: string
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          name?: string | null
          phone?: string | null
          restaurant_id?: string
          visit_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_profiles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_profiles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_profiles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_profiles_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_reviews: {
        Row: {
          ai_summary: string | null
          comment: string | null
          created_at: string
          device_id: string
          id: string
          order_id: string
          owner_notified: boolean
          owner_seen: boolean
          rating: number
          restaurant_id: string
          sentiment: string | null
        }
        Insert: {
          ai_summary?: string | null
          comment?: string | null
          created_at?: string
          device_id: string
          id?: string
          order_id: string
          owner_notified?: boolean
          owner_seen?: boolean
          rating: number
          restaurant_id: string
          sentiment?: string | null
        }
        Update: {
          ai_summary?: string | null
          comment?: string | null
          created_at?: string
          device_id?: string
          id?: string
          order_id?: string
          owner_notified?: boolean
          owner_seen?: boolean
          rating?: number
          restaurant_id?: string
          sentiment?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_spin_blacklist: {
        Row: {
          blacklisted_by: string | null
          created_at: string
          expires_at: string | null
          phone: string
          reason: string | null
        }
        Insert: {
          blacklisted_by?: string | null
          created_at?: string
          expires_at?: string | null
          phone: string
          reason?: string | null
        }
        Update: {
          blacklisted_by?: string | null
          created_at?: string
          expires_at?: string | null
          phone?: string
          reason?: string | null
        }
        Relationships: []
      }
      customer_surveys: {
        Row: {
          comment: string | null
          created_at: string
          customer_phone: string | null
          device_id: string
          id: string
          order_id: string | null
          q1_food_rating: number
          q2_service_rating: number
          q3_ambience_rating: number
          q4_value_rating: number
          q5_recommend: number
          restaurant_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          customer_phone?: string | null
          device_id: string
          id?: string
          order_id?: string | null
          q1_food_rating: number
          q2_service_rating: number
          q3_ambience_rating: number
          q4_value_rating: number
          q5_recommend: number
          restaurant_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          customer_phone?: string | null
          device_id?: string
          id?: string
          order_id?: string | null
          q1_food_rating?: number
          q2_service_rating?: number
          q3_ambience_rating?: number
          q4_value_rating?: number
          q5_recommend?: number
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_surveys_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_surveys_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_surveys_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_surveys_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_surveys_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_user_profiles: {
        Row: {
          area: string | null
          avatar_url: string | null
          created_at: string
          district: string | null
          email: string | null
          house: string | null
          id: string
          landmark: string | null
          latitude: number | null
          longitude: number | null
          marketing_consent: boolean
          name: string | null
          phone: string | null
          postcode: string | null
          road: string | null
          security_answer_hash: string | null
          security_question: string | null
          thana: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          area?: string | null
          avatar_url?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          house?: string | null
          id?: string
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          marketing_consent?: boolean
          name?: string | null
          phone?: string | null
          postcode?: string | null
          road?: string | null
          security_answer_hash?: string | null
          security_question?: string | null
          thana?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: string | null
          avatar_url?: string | null
          created_at?: string
          district?: string | null
          email?: string | null
          house?: string | null
          id?: string
          landmark?: string | null
          latitude?: number | null
          longitude?: number | null
          marketing_consent?: boolean
          name?: string | null
          phone?: string | null
          postcode?: string | null
          road?: string | null
          security_answer_hash?: string | null
          security_question?: string | null
          thana?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_wallets: {
        Row: {
          anniversary: string | null
          created_at: string
          dob: string | null
          phone: string
          pin_hash: string
          points_balance: number
          total_earned: number
          total_redeemed: number
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          anniversary?: string | null
          created_at?: string
          dob?: string | null
          phone: string
          pin_hash: string
          points_balance?: number
          total_earned?: number
          total_redeemed?: number
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          anniversary?: string | null
          created_at?: string
          dob?: string | null
          phone?: string
          pin_hash?: string
          points_balance?: number
          total_earned?: number
          total_redeemed?: number
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      customer_wishlists: {
        Row: {
          created_at: string
          id: string
          menu_item_id: string
          restaurant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          menu_item_id: string
          restaurant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          menu_item_id?: string
          restaurant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_wishlists_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_wishlists_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_wishlists_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_wishlists_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "customer_wishlists_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_wishlists_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_cash_reports: {
        Row: {
          actual_cash: number | null
          bkash_total: number
          card_total: number
          cash_total: number
          created_at: string
          expected_cash: number
          generated_at: string
          grand_total: number
          id: string
          nagad_total: number
          notification_channels: string[]
          notification_sent: boolean
          order_count: number
          other_total: number
          pos_count: number
          pos_sales_total: number
          qr_count: number
          qr_orders_total: number
          report_date: string
          restaurant_id: string
          shift_count: number
          variance: number | null
        }
        Insert: {
          actual_cash?: number | null
          bkash_total?: number
          card_total?: number
          cash_total?: number
          created_at?: string
          expected_cash?: number
          generated_at?: string
          grand_total?: number
          id?: string
          nagad_total?: number
          notification_channels?: string[]
          notification_sent?: boolean
          order_count?: number
          other_total?: number
          pos_count?: number
          pos_sales_total?: number
          qr_count?: number
          qr_orders_total?: number
          report_date: string
          restaurant_id: string
          shift_count?: number
          variance?: number | null
        }
        Update: {
          actual_cash?: number | null
          bkash_total?: number
          card_total?: number
          cash_total?: number
          created_at?: string
          expected_cash?: number
          generated_at?: string
          grand_total?: number
          id?: string
          nagad_total?: number
          notification_channels?: string[]
          notification_sent?: boolean
          order_count?: number
          other_total?: number
          pos_count?: number
          pos_sales_total?: number
          qr_count?: number
          qr_orders_total?: number
          report_date?: string
          restaurant_id?: string
          shift_count?: number
          variance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_cash_reports_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "daily_cash_reports_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "daily_cash_reports_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_cash_reports_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_pricing_tiers: {
        Row: {
          active: boolean
          created_at: string
          id: string
          max_km: number
          min_km: number
          restaurant_charge: number
          rider_payout: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          max_km: number
          min_km: number
          restaurant_charge: number
          rider_payout: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          max_km?: number
          min_km?: number
          restaurant_charge?: number
          rider_payout?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      donations: {
        Row: {
          amount: number
          created_at: string
          donor_name: string | null
          id: string
          message: string | null
          payment_method: string
          phone: string | null
          status: string
          trx_id: string | null
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          donor_name?: string | null
          id?: string
          message?: string | null
          payment_method?: string
          phone?: string | null
          status?: string
          trx_id?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          donor_name?: string | null
          id?: string
          message?: string | null
          payment_method?: string
          phone?: string | null
          status?: string
          trx_id?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      email_template_settings: {
        Row: {
          created_at: string
          description: string | null
          display_name: string
          enabled: boolean
          id: string
          subject_override: string | null
          template_key: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          display_name: string
          enabled?: boolean
          id?: string
          subject_override?: string | null
          template_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          display_name?: string
          enabled?: boolean
          id?: string
          subject_override?: string | null
          template_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      entry_loyalty_ledger: {
        Row: {
          created_at: string
          delta: number
          entry_user_id: string
          id: string
          kind: string
          note: string | null
          related_order_id: string | null
        }
        Insert: {
          created_at?: string
          delta: number
          entry_user_id: string
          id?: string
          kind: string
          note?: string | null
          related_order_id?: string | null
        }
        Update: {
          created_at?: string
          delta?: number
          entry_user_id?: string
          id?: string
          kind?: string
          note?: string | null
          related_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entry_loyalty_ledger_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_onboarding_applications: {
        Row: {
          applicant_user_id: string | null
          business_address: string | null
          business_document_url: string | null
          business_name: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          nid_document_url: string | null
          nid_number: string | null
          note: string | null
          phone: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          applicant_user_id?: string | null
          business_address?: string | null
          business_document_url?: string | null
          business_name?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          nid_document_url?: string | null
          nid_number?: string | null
          note?: string | null
          phone: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          applicant_user_id?: string | null
          business_address?: string | null
          business_document_url?: string | null
          business_name?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          nid_document_url?: string | null
          nid_number?: string | null
          note?: string | null
          phone?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: []
      }
      entry_outside_shops: {
        Row: {
          category: string
          created_at: string
          entry_user_id: string
          id: string
          is_active: boolean
          notes: string | null
          pickup_address: string
          shop_name: string
          shop_phone: string | null
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          entry_user_id: string
          id?: string
          is_active?: boolean
          notes?: string | null
          pickup_address: string
          shop_name: string
          shop_phone?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          entry_user_id?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          pickup_address?: string
          shop_name?: string
          shop_phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_outside_shops_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_promo_codes: {
        Row: {
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          id: string
          is_active: boolean
          max_uses: number | null
          min_order_total: number | null
          note: string | null
          per_user_limit: number
          used_count: number
          valid_from: string
          valid_until: string | null
        }
        Insert: {
          code: string
          created_at?: string
          discount_type?: string
          discount_value: number
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_order_total?: number | null
          note?: string | null
          per_user_limit?: number
          used_count?: number
          valid_from?: string
          valid_until?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_order_total?: number | null
          note?: string | null
          per_user_limit?: number
          used_count?: number
          valid_from?: string
          valid_until?: string | null
        }
        Relationships: []
      }
      entry_promo_redemptions: {
        Row: {
          created_at: string
          discount_applied: number
          entry_user_id: string
          id: string
          order_id: string | null
          promo_code_id: string
        }
        Insert: {
          created_at?: string
          discount_applied: number
          entry_user_id: string
          id?: string
          order_id?: string | null
          promo_code_id: string
        }
        Update: {
          created_at?: string
          discount_applied?: number
          entry_user_id?: string
          id?: string
          order_id?: string | null
          promo_code_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_promo_redemptions_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_promo_redemptions_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "entry_promo_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_referrals: {
        Row: {
          code: string
          converted_at: string | null
          created_at: string
          id: string
          referee_entry_user_id: string | null
          referrer_entry_user_id: string
          reward_paid: boolean
          status: string
        }
        Insert: {
          code: string
          converted_at?: string | null
          created_at?: string
          id?: string
          referee_entry_user_id?: string | null
          referrer_entry_user_id: string
          reward_paid?: boolean
          status?: string
        }
        Update: {
          code?: string
          converted_at?: string | null
          created_at?: string
          id?: string
          referee_entry_user_id?: string | null
          referrer_entry_user_id?: string
          reward_paid?: boolean
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_referrals_referee_entry_user_id_fkey"
            columns: ["referee_entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_referrals_referrer_entry_user_id_fkey"
            columns: ["referrer_entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_tier_settings: {
        Row: {
          gold_fee_discount_pct: number
          gold_min_orders: number
          id: number
          points_per_taka: number
          points_redeem_rate: number
          referee_bonus_points: number
          referrer_bonus_points: number
          silver_fee_discount_pct: number
          silver_min_orders: number
          updated_at: string
        }
        Insert: {
          gold_fee_discount_pct?: number
          gold_min_orders?: number
          id?: number
          points_per_taka?: number
          points_redeem_rate?: number
          referee_bonus_points?: number
          referrer_bonus_points?: number
          silver_fee_discount_pct?: number
          silver_min_orders?: number
          updated_at?: string
        }
        Update: {
          gold_fee_discount_pct?: number
          gold_min_orders?: number
          id?: number
          points_per_taka?: number
          points_redeem_rate?: number
          referee_bonus_points?: number
          referrer_bonus_points?: number
          silver_fee_discount_pct?: number
          silver_min_orders?: number
          updated_at?: string
        }
        Relationships: []
      }
      entry_trusted_riders: {
        Row: {
          created_at: string
          entry_user_id: string
          id: string
          note: string | null
          pinned_at: string
          rider_id: string
        }
        Insert: {
          created_at?: string
          entry_user_id: string
          id?: string
          note?: string | null
          pinned_at?: string
          rider_id: string
        }
        Update: {
          created_at?: string
          entry_user_id?: string
          id?: string
          note?: string | null
          pinned_at?: string
          rider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_trusted_riders_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_trusted_riders_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "entry_trusted_riders_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_users: {
        Row: {
          available_points: number
          business_document_url: string | null
          business_name: string | null
          created_at: string
          current_tier: Database["public"]["Enums"]["entry_tier"]
          id: string
          is_active: boolean
          is_suspended: boolean
          lifetime_points: number
          low_balance_notified_at: string | null
          low_balance_threshold: number
          monthly_order_count: number
          name: string
          nid_document_url: string | null
          nid_number: string | null
          phone: string | null
          referred_by_code: string | null
          role: Database["public"]["Enums"]["entry_user_role"]
          source: Database["public"]["Enums"]["entry_user_source"]
          suspended_at: string | null
          suspension_reason: string | null
          trust_score: number
          updated_at: string
          user_id: string
          verification_note: string | null
          verification_status: Database["public"]["Enums"]["entry_verification_status"]
          verified_at: string | null
          verified_by: string | null
          wallet_balance: number
          wallet_hold: number
        }
        Insert: {
          available_points?: number
          business_document_url?: string | null
          business_name?: string | null
          created_at?: string
          current_tier?: Database["public"]["Enums"]["entry_tier"]
          id?: string
          is_active?: boolean
          is_suspended?: boolean
          lifetime_points?: number
          low_balance_notified_at?: string | null
          low_balance_threshold?: number
          monthly_order_count?: number
          name: string
          nid_document_url?: string | null
          nid_number?: string | null
          phone?: string | null
          referred_by_code?: string | null
          role?: Database["public"]["Enums"]["entry_user_role"]
          source?: Database["public"]["Enums"]["entry_user_source"]
          suspended_at?: string | null
          suspension_reason?: string | null
          trust_score?: number
          updated_at?: string
          user_id: string
          verification_note?: string | null
          verification_status?: Database["public"]["Enums"]["entry_verification_status"]
          verified_at?: string | null
          verified_by?: string | null
          wallet_balance?: number
          wallet_hold?: number
        }
        Update: {
          available_points?: number
          business_document_url?: string | null
          business_name?: string | null
          created_at?: string
          current_tier?: Database["public"]["Enums"]["entry_tier"]
          id?: string
          is_active?: boolean
          is_suspended?: boolean
          lifetime_points?: number
          low_balance_notified_at?: string | null
          low_balance_threshold?: number
          monthly_order_count?: number
          name?: string
          nid_document_url?: string | null
          nid_number?: string | null
          phone?: string | null
          referred_by_code?: string | null
          role?: Database["public"]["Enums"]["entry_user_role"]
          source?: Database["public"]["Enums"]["entry_user_source"]
          suspended_at?: string | null
          suspension_reason?: string | null
          trust_score?: number
          updated_at?: string
          user_id?: string
          verification_note?: string | null
          verification_status?: Database["public"]["Enums"]["entry_verification_status"]
          verified_at?: string | null
          verified_by?: string | null
          wallet_balance?: number
          wallet_hold?: number
        }
        Relationships: []
      }
      entry_wallet_transactions: {
        Row: {
          amount: number
          created_at: string
          entry_user_id: string
          id: string
          note: string | null
          payment_method: string | null
          payout_account_id: string | null
          proof_image_url: string | null
          related_order_id: string | null
          status: Database["public"]["Enums"]["entry_txn_status"]
          trx_id: string | null
          type: Database["public"]["Enums"]["entry_txn_type"]
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          entry_user_id: string
          id?: string
          note?: string | null
          payment_method?: string | null
          payout_account_id?: string | null
          proof_image_url?: string | null
          related_order_id?: string | null
          status?: Database["public"]["Enums"]["entry_txn_status"]
          trx_id?: string | null
          type: Database["public"]["Enums"]["entry_txn_type"]
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          entry_user_id?: string
          id?: string
          note?: string | null
          payment_method?: string | null
          payout_account_id?: string | null
          proof_image_url?: string | null
          related_order_id?: string | null
          status?: Database["public"]["Enums"]["entry_txn_status"]
          trx_id?: string | null
          type?: Database["public"]["Enums"]["entry_txn_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_wallet_transactions_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_wallet_transactions_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "platform_payout_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      flash_sales: {
        Row: {
          created_at: string
          discount_percent: number
          end_at: string
          id: string
          is_active: boolean
          restaurant_id: string
          scope: string
          selected_item_ids: string[]
          start_at: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_percent?: number
          end_at: string
          id?: string
          is_active?: boolean
          restaurant_id: string
          scope?: string
          selected_item_ids?: string[]
          start_at?: string
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_percent?: number
          end_at?: string
          id?: string
          is_active?: boolean
          restaurant_id?: string
          scope?: string
          selected_item_ids?: string[]
          start_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      fraud_alerts: {
        Row: {
          alert_type: string
          created_at: string
          details: Json
          id: string
          notes: string | null
          order_id: string | null
          resolved: boolean
          resolved_at: string | null
          rider_id: string | null
          severity: string
        }
        Insert: {
          alert_type: string
          created_at?: string
          details?: Json
          id?: string
          notes?: string | null
          order_id?: string | null
          resolved?: boolean
          resolved_at?: string | null
          rider_id?: string | null
          severity?: string
        }
        Update: {
          alert_type?: string
          created_at?: string
          details?: Json
          id?: string
          notes?: string | null
          order_id?: string | null
          resolved?: boolean
          resolved_at?: string | null
          rider_id?: string | null
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_alerts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_alerts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fraud_alerts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "fraud_alerts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      green_actions: {
        Row: {
          action_type: string
          created_at: string
          id: string
          order_id: string | null
          phone: string
          points_awarded: number
          redeemed_amount: number
          redeemed_at: string | null
          redeemed_order: string | null
        }
        Insert: {
          action_type: string
          created_at?: string
          id?: string
          order_id?: string | null
          phone: string
          points_awarded?: number
          redeemed_amount?: number
          redeemed_at?: string | null
          redeemed_order?: string | null
        }
        Update: {
          action_type?: string
          created_at?: string
          id?: string
          order_id?: string | null
          phone?: string
          points_awarded?: number
          redeemed_amount?: number
          redeemed_at?: string | null
          redeemed_order?: string | null
        }
        Relationships: []
      }
      inventory_items: {
        Row: {
          cost_per_unit: number
          created_at: string
          current_stock: number
          id: string
          is_active: boolean
          low_stock_alert: number
          name: string
          name_bn: string | null
          notes: string | null
          restaurant_id: string
          supplier: string | null
          unit: Database["public"]["Enums"]["inventory_unit"]
          updated_at: string
        }
        Insert: {
          cost_per_unit?: number
          created_at?: string
          current_stock?: number
          id?: string
          is_active?: boolean
          low_stock_alert?: number
          name: string
          name_bn?: string | null
          notes?: string | null
          restaurant_id: string
          supplier?: string | null
          unit?: Database["public"]["Enums"]["inventory_unit"]
          updated_at?: string
        }
        Update: {
          cost_per_unit?: number
          created_at?: string
          current_stock?: number
          id?: string
          is_active?: boolean
          low_stock_alert?: number
          name?: string
          name_bn?: string | null
          notes?: string | null
          restaurant_id?: string
          supplier?: string | null
          unit?: Database["public"]["Enums"]["inventory_unit"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "inventory_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "inventory_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transactions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          inventory_item_id: string
          menu_item_id: string | null
          note: string | null
          order_id: string | null
          quantity: number
          restaurant_id: string
          total_cost: number | null
          type: Database["public"]["Enums"]["inventory_tx_type"]
          unit_cost: number | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          inventory_item_id: string
          menu_item_id?: string | null
          note?: string | null
          order_id?: string | null
          quantity: number
          restaurant_id: string
          total_cost?: number | null
          type: Database["public"]["Enums"]["inventory_tx_type"]
          unit_cost?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          inventory_item_id?: string
          menu_item_id?: string | null
          note?: string | null
          order_id?: string | null
          quantity?: number
          restaurant_id?: string
          total_cost?: number | null
          type?: Database["public"]["Enums"]["inventory_tx_type"]
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "inventory_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "inventory_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_offers: {
        Row: {
          created_at: string
          description: string | null
          discount_percent: number
          end_at: string | null
          id: string
          is_active: boolean
          max_discount_amount: number | null
          min_order_amount: number
          restaurant_id: string
          start_at: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          discount_percent: number
          end_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          restaurant_id: string
          start_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          discount_percent?: number
          end_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          restaurant_id?: string
          start_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_offers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "loyalty_offers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "loyalty_offers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_offers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_transactions: {
        Row: {
          balance_after: number
          created_at: string
          id: string
          note: string | null
          order_id: string | null
          phone: string
          points: number
          restaurant_id: string | null
          type: string
        }
        Insert: {
          balance_after: number
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string | null
          phone: string
          points: number
          restaurant_id?: string | null
          type: string
        }
        Update: {
          balance_after?: number
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string | null
          phone?: string
          points?: number
          restaurant_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "loyalty_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "loyalty_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      member_offers: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          discount_percent: number
          id: string
          image_url: string | null
          min_order: number
          title: string
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          discount_percent?: number
          id?: string
          image_url?: string | null
          min_order?: number
          title: string
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          discount_percent?: number
          id?: string
          image_url?: string | null
          min_order?: number
          title?: string
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: []
      }
      membership_tiers: {
        Row: {
          color: string
          created_at: string
          discount_percent: number
          id: string
          is_active: boolean
          name: string
          perks: string | null
          restaurant_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          discount_percent?: number
          id?: string
          is_active?: boolean
          name: string
          perks?: string | null
          restaurant_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          discount_percent?: number
          id?: string
          is_active?: boolean
          name?: string
          perks?: string | null
          restaurant_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_tiers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "membership_tiers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "membership_tiers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_tiers_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_item_addon_groups: {
        Row: {
          created_at: string
          id: string
          menu_item_id: string
          multi_select: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          menu_item_id: string
          multi_select?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          menu_item_id?: string
          multi_select?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_addon_groups_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_item_addon_groups_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_item_addon_options: {
        Row: {
          created_at: string
          extra_price: number
          group_id: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          extra_price?: number
          group_id: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          extra_price?: number
          group_id?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "menu_item_addon_options_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "menu_item_addon_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          auto_hidden: boolean
          category: string
          complexity: string
          created_at: string
          description: string | null
          dietary_tags: string[]
          id: string
          image: string | null
          ingredients: string[]
          is_available: boolean
          is_hot_deal: boolean
          is_online_enabled: boolean
          meal_periods: Database["public"]["Enums"]["meal_period"][]
          name: string
          name_bn: string | null
          online_description: string | null
          online_image: string | null
          online_price: number | null
          order_count_30d: number
          order_count_total: number
          prep_time_minutes: number
          price: number
          restaurant_id: string
          updated_at: string
          weather_tags: string[]
        }
        Insert: {
          auto_hidden?: boolean
          category?: string
          complexity?: string
          created_at?: string
          description?: string | null
          dietary_tags?: string[]
          id?: string
          image?: string | null
          ingredients?: string[]
          is_available?: boolean
          is_hot_deal?: boolean
          is_online_enabled?: boolean
          meal_periods?: Database["public"]["Enums"]["meal_period"][]
          name: string
          name_bn?: string | null
          online_description?: string | null
          online_image?: string | null
          online_price?: number | null
          order_count_30d?: number
          order_count_total?: number
          prep_time_minutes?: number
          price: number
          restaurant_id: string
          updated_at?: string
          weather_tags?: string[]
        }
        Update: {
          auto_hidden?: boolean
          category?: string
          complexity?: string
          created_at?: string
          description?: string | null
          dietary_tags?: string[]
          id?: string
          image?: string | null
          ingredients?: string[]
          is_available?: boolean
          is_hot_deal?: boolean
          is_online_enabled?: boolean
          meal_periods?: Database["public"]["Enums"]["meal_period"][]
          name?: string
          name_bn?: string | null
          online_description?: string | null
          online_image?: string | null
          online_price?: number | null
          order_count_30d?: number
          order_count_total?: number
          prep_time_minutes?: number
          price?: number
          restaurant_id?: string
          updated_at?: string
          weather_tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_recipes: {
        Row: {
          created_at: string
          id: string
          inventory_item_id: string
          menu_item_id: string
          quantity_used: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          inventory_item_id: string
          menu_item_id: string
          quantity_used: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          inventory_item_id?: string
          menu_item_id?: string
          quantity_used?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_recipes_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_recipes_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_recipes_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      music_songs: {
        Row: {
          artist: string | null
          created_at: string
          id: string
          is_active: boolean
          restaurant_id: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          artist?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          restaurant_id: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          artist?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          restaurant_id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "music_songs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "music_songs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "music_songs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "music_songs_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      music_votes: {
        Row: {
          created_at: string
          device_id: string
          id: string
          restaurant_id: string
          song_id: string
          vote_date: string
        }
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          restaurant_id: string
          song_id: string
          vote_date?: string
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          restaurant_id?: string
          song_id?: string
          vote_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "music_votes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "music_votes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "music_votes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "music_votes_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "music_votes_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "music_songs"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_provider_settings: {
        Row: {
          account_sid: string | null
          api_key: string | null
          api_secret: string | null
          category: string
          created_at: string
          enabled: boolean
          extra_config: Json | null
          fcm_project_id: string | null
          fcm_server_key: string | null
          from_number: string | null
          id: string
          last_test_result: Json | null
          last_tested_at: string | null
          notes: string | null
          provider_key: string
          sender_id: string | null
          updated_at: string
          updated_by: string | null
          vapid_private_key: string | null
          vapid_public_key: string | null
        }
        Insert: {
          account_sid?: string | null
          api_key?: string | null
          api_secret?: string | null
          category: string
          created_at?: string
          enabled?: boolean
          extra_config?: Json | null
          fcm_project_id?: string | null
          fcm_server_key?: string | null
          from_number?: string | null
          id?: string
          last_test_result?: Json | null
          last_tested_at?: string | null
          notes?: string | null
          provider_key: string
          sender_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vapid_private_key?: string | null
          vapid_public_key?: string | null
        }
        Update: {
          account_sid?: string | null
          api_key?: string | null
          api_secret?: string | null
          category?: string
          created_at?: string
          enabled?: boolean
          extra_config?: Json | null
          fcm_project_id?: string | null
          fcm_server_key?: string | null
          from_number?: string | null
          id?: string
          last_test_result?: Json | null
          last_tested_at?: string | null
          notes?: string | null
          provider_key?: string
          sender_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vapid_private_key?: string | null
          vapid_public_key?: string | null
        }
        Relationships: []
      }
      online_coupons: {
        Row: {
          applicable_categories: string[]
          applicable_menu_item_ids: string[]
          code: string | null
          created_at: string
          created_by_admin: boolean
          description: string | null
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: string
          is_active: boolean
          max_discount_amount: number | null
          min_order_amount: number
          new_users_only: boolean
          per_user_limit: number | null
          restaurant_id: string | null
          stackable_with_cashback: boolean
          starts_at: string | null
          title: string
          updated_at: string
          usage_limit: number | null
          used_count: number
        }
        Insert: {
          applicable_categories?: string[]
          applicable_menu_item_ids?: string[]
          code?: string | null
          created_at?: string
          created_by_admin?: boolean
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          new_users_only?: boolean
          per_user_limit?: number | null
          restaurant_id?: string | null
          stackable_with_cashback?: boolean
          starts_at?: string | null
          title: string
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Update: {
          applicable_categories?: string[]
          applicable_menu_item_ids?: string[]
          code?: string | null
          created_at?: string
          created_by_admin?: boolean
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          new_users_only?: boolean
          per_user_limit?: number | null
          restaurant_id?: string | null
          stackable_with_cashback?: boolean
          starts_at?: string | null
          title?: string
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "online_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      online_order_reviews: {
        Row: {
          comment: string | null
          created_at: string
          food_names: string[]
          food_quality: number | null
          fraud_flagged: boolean
          fraud_reason: string | null
          hidden: boolean
          id: string
          online_order_id: string
          packaging: number | null
          photo_urls: string[]
          portion: number | null
          rating: number
          restaurant_id: string
          reviewer_ip: unknown
          rider_comment: string | null
          rider_rating: number | null
          updated_at: string
          user_id: string | null
          value: number | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          food_names?: string[]
          food_quality?: number | null
          fraud_flagged?: boolean
          fraud_reason?: string | null
          hidden?: boolean
          id?: string
          online_order_id: string
          packaging?: number | null
          photo_urls?: string[]
          portion?: number | null
          rating: number
          restaurant_id: string
          reviewer_ip?: unknown
          rider_comment?: string | null
          rider_rating?: number | null
          updated_at?: string
          user_id?: string | null
          value?: number | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          food_names?: string[]
          food_quality?: number | null
          fraud_flagged?: boolean
          fraud_reason?: string | null
          hidden?: boolean
          id?: string
          online_order_id?: string
          packaging?: number | null
          photo_urls?: string[]
          portion?: number | null
          rating?: number
          restaurant_id?: string
          reviewer_ip?: unknown
          rider_comment?: string | null
          rider_rating?: number | null
          updated_at?: string
          user_id?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "online_order_reviews_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: true
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_order_reviews_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: true
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_order_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_order_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_order_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_order_reviews_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      online_orders: {
        Row: {
          actual_delivery_minutes: number | null
          assignment_attempts: number
          batch_id: string | null
          batch_sequence: number | null
          cancelled_at: string | null
          cancelled_by: string | null
          client_uuid: string | null
          created_at: string
          customer_address: string
          customer_eta_notified_stage: number
          customer_lat: number | null
          customer_lng: number | null
          customer_name: string
          customer_phone: string
          delivered_at: string | null
          delivered_lat: number | null
          delivered_lng: number | null
          delivery_charge: number
          delivery_fee: number
          delivery_otp: string | null
          delivery_otp_expires_at: string | null
          delivery_proof_url: string | null
          distance_km: number | null
          entry_user_id: string | null
          expected_eta_minutes: number | null
          fraud_flags: Json
          fulfillment_type: string
          group_code: string | null
          id: string
          items: Json
          notes: string | null
          on_the_way_at: string | null
          order_code: string
          payment_method: Database["public"]["Enums"]["online_payment_method"]
          payment_received: boolean
          payment_trx_id: string | null
          picked_up_at: string | null
          pickup_code: string | null
          pickup_verified_at: string | null
          platform_fee: number
          refund_status: string
          restaurant_id: string | null
          rider_assigned_at: string | null
          rider_eta_minutes: number | null
          rider_id: string | null
          rider_lat: number | null
          rider_lng: number | null
          rider_location_updated_at: string | null
          rider_payout: number
          rider_phone: string | null
          scheduled_for: string | null
          service_details: Json
          service_type: Database["public"]["Enums"]["online_service_type"]
          source: Database["public"]["Enums"]["online_order_source"]
          status: Database["public"]["Enums"]["online_order_status"]
          subtotal: number
          surge_multiplier_applied: number | null
          total: number
          updated_at: string
          user_id: string | null
          was_late: boolean
        }
        Insert: {
          actual_delivery_minutes?: number | null
          assignment_attempts?: number
          batch_id?: string | null
          batch_sequence?: number | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_uuid?: string | null
          created_at?: string
          customer_address: string
          customer_eta_notified_stage?: number
          customer_lat?: number | null
          customer_lng?: number | null
          customer_name: string
          customer_phone: string
          delivered_at?: string | null
          delivered_lat?: number | null
          delivered_lng?: number | null
          delivery_charge?: number
          delivery_fee?: number
          delivery_otp?: string | null
          delivery_otp_expires_at?: string | null
          delivery_proof_url?: string | null
          distance_km?: number | null
          entry_user_id?: string | null
          expected_eta_minutes?: number | null
          fraud_flags?: Json
          fulfillment_type?: string
          group_code?: string | null
          id?: string
          items?: Json
          notes?: string | null
          on_the_way_at?: string | null
          order_code?: string
          payment_method?: Database["public"]["Enums"]["online_payment_method"]
          payment_received?: boolean
          payment_trx_id?: string | null
          picked_up_at?: string | null
          pickup_code?: string | null
          pickup_verified_at?: string | null
          platform_fee?: number
          refund_status?: string
          restaurant_id?: string | null
          rider_assigned_at?: string | null
          rider_eta_minutes?: number | null
          rider_id?: string | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_location_updated_at?: string | null
          rider_payout?: number
          rider_phone?: string | null
          scheduled_for?: string | null
          service_details?: Json
          service_type?: Database["public"]["Enums"]["online_service_type"]
          source?: Database["public"]["Enums"]["online_order_source"]
          status?: Database["public"]["Enums"]["online_order_status"]
          subtotal?: number
          surge_multiplier_applied?: number | null
          total?: number
          updated_at?: string
          user_id?: string | null
          was_late?: boolean
        }
        Update: {
          actual_delivery_minutes?: number | null
          assignment_attempts?: number
          batch_id?: string | null
          batch_sequence?: number | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_uuid?: string | null
          created_at?: string
          customer_address?: string
          customer_eta_notified_stage?: number
          customer_lat?: number | null
          customer_lng?: number | null
          customer_name?: string
          customer_phone?: string
          delivered_at?: string | null
          delivered_lat?: number | null
          delivered_lng?: number | null
          delivery_charge?: number
          delivery_fee?: number
          delivery_otp?: string | null
          delivery_otp_expires_at?: string | null
          delivery_proof_url?: string | null
          distance_km?: number | null
          entry_user_id?: string | null
          expected_eta_minutes?: number | null
          fraud_flags?: Json
          fulfillment_type?: string
          group_code?: string | null
          id?: string
          items?: Json
          notes?: string | null
          on_the_way_at?: string | null
          order_code?: string
          payment_method?: Database["public"]["Enums"]["online_payment_method"]
          payment_received?: boolean
          payment_trx_id?: string | null
          picked_up_at?: string | null
          pickup_code?: string | null
          pickup_verified_at?: string | null
          platform_fee?: number
          refund_status?: string
          restaurant_id?: string | null
          rider_assigned_at?: string | null
          rider_eta_minutes?: number | null
          rider_id?: string | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_location_updated_at?: string | null
          rider_payout?: number
          rider_phone?: string | null
          scheduled_for?: string | null
          service_details?: Json
          service_type?: Database["public"]["Enums"]["online_service_type"]
          source?: Database["public"]["Enums"]["online_order_source"]
          status?: Database["public"]["Enums"]["online_order_status"]
          subtotal?: number
          surge_multiplier_applied?: number | null
          total?: number
          updated_at?: string
          user_id?: string | null
          was_late?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "online_orders_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      order_item_addons: {
        Row: {
          addon_option_id: string | null
          created_at: string
          extra_price: number
          id: string
          name: string
          note: string | null
          order_item_id: string
        }
        Insert: {
          addon_option_id?: string | null
          created_at?: string
          extra_price?: number
          id?: string
          name: string
          note?: string | null
          order_item_id: string
        }
        Update: {
          addon_option_id?: string | null
          created_at?: string
          extra_price?: number
          id?: string
          name?: string
          note?: string | null
          order_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_item_addons_addon_option_id_fkey"
            columns: ["addon_option_id"]
            isOneToOne: false
            referencedRelation: "menu_item_addon_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_item_addons_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          dispatched_at: string | null
          id: string
          image: string | null
          menu_item_id: string | null
          name: string
          order_id: string
          price: number
          quantity: number
        }
        Insert: {
          created_at?: string
          dispatched_at?: string | null
          id?: string
          image?: string | null
          menu_item_id?: string | null
          name: string
          order_id: string
          price: number
          quantity: number
        }
        Update: {
          created_at?: string
          dispatched_at?: string | null
          id?: string
          image?: string | null
          menu_item_id?: string | null
          name?: string
          order_id?: string
          price?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          online_order_id: string
          read_by_customer: boolean
          read_by_owner: boolean
          read_by_rider: boolean
          restaurant_id: string
          sender_name: string | null
          sender_role: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          online_order_id: string
          read_by_customer?: boolean
          read_by_owner?: boolean
          read_by_rider?: boolean
          restaurant_id: string
          sender_name?: string | null
          sender_role: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          online_order_id?: string
          read_by_customer?: boolean
          read_by_owner?: boolean
          read_by_rider?: boolean
          restaurant_id?: string
          sender_name?: string | null
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_messages_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_messages_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          assigned_staff_id: string | null
          client_uuid: string | null
          created_at: string
          customer_name: string
          customer_phone: string | null
          delivery_status: string | null
          device_id: string | null
          external_partner_name: string | null
          id: string
          loyalty_discount_amount: number
          loyalty_offer_discount: number
          loyalty_offer_id: string | null
          loyalty_phone: string | null
          loyalty_points_redeemed: number
          order_type: Database["public"]["Enums"]["order_type"]
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_sender_number: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          payment_trx_id: string | null
          picked_up_at: string | null
          pickup_code: string | null
          platform_fee: number
          restaurant_id: string
          rider_name: string | null
          rider_phone: string | null
          scheduled_at: string | null
          served_at: string | null
          source: string
          status: Database["public"]["Enums"]["order_status"]
          table_id: string | null
          table_number: number
          tip_amount: number
          tip_staff_id: string | null
          total: number
        }
        Insert: {
          assigned_staff_id?: string | null
          client_uuid?: string | null
          created_at?: string
          customer_name: string
          customer_phone?: string | null
          delivery_status?: string | null
          device_id?: string | null
          external_partner_name?: string | null
          id?: string
          loyalty_discount_amount?: number
          loyalty_offer_discount?: number
          loyalty_offer_id?: string | null
          loyalty_phone?: string | null
          loyalty_points_redeemed?: number
          order_type?: Database["public"]["Enums"]["order_type"]
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_sender_number?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          payment_trx_id?: string | null
          picked_up_at?: string | null
          pickup_code?: string | null
          platform_fee?: number
          restaurant_id: string
          rider_name?: string | null
          rider_phone?: string | null
          scheduled_at?: string | null
          served_at?: string | null
          source?: string
          status?: Database["public"]["Enums"]["order_status"]
          table_id?: string | null
          table_number: number
          tip_amount?: number
          tip_staff_id?: string | null
          total: number
        }
        Update: {
          assigned_staff_id?: string | null
          client_uuid?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string | null
          delivery_status?: string | null
          device_id?: string | null
          external_partner_name?: string | null
          id?: string
          loyalty_discount_amount?: number
          loyalty_offer_discount?: number
          loyalty_offer_id?: string | null
          loyalty_phone?: string | null
          loyalty_points_redeemed?: number
          order_type?: Database["public"]["Enums"]["order_type"]
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_sender_number?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          payment_trx_id?: string | null
          picked_up_at?: string | null
          pickup_code?: string | null
          platform_fee?: number
          restaurant_id?: string
          rider_name?: string | null
          rider_phone?: string | null
          scheduled_at?: string | null
          served_at?: string | null
          source?: string
          status?: Database["public"]["Enums"]["order_status"]
          table_id?: string | null
          table_number?: number
          tip_amount?: number
          tip_staff_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_assigned_staff_id_fkey"
            columns: ["assigned_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_loyalty_offer_id_fkey"
            columns: ["loyalty_offer_id"]
            isOneToOne: false
            referencedRelation: "loyalty_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_tip_staff_id_fkey"
            columns: ["tip_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_payout_accounts: {
        Row: {
          account_name: string
          account_number: string
          branch: string | null
          created_at: string
          id: string
          is_default: boolean
          method: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          account_name: string
          account_number: string
          branch?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          method: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          branch?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          method?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      owner_profiles: {
        Row: {
          area: string | null
          city: string | null
          created_at: string
          full_address: string | null
          id: string
          owner_name: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          area?: string | null
          city?: string | null
          created_at?: string
          full_address?: string | null
          id?: string
          owner_name?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: string | null
          city?: string | null
          created_at?: string
          full_address?: string | null
          id?: string
          owner_name?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      owner_security_questions: {
        Row: {
          answer_hash: string
          created_at: string
          email: string
          id: string
          question: string
          updated_at: string
          user_id: string
        }
        Insert: {
          answer_hash: string
          created_at?: string
          email: string
          id?: string
          question: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answer_hash?: string
          created_at?: string
          email?: string
          id?: string
          question?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      owner_settlement_requests: {
        Row: {
          accepted_terms: boolean
          account_info: string | null
          admin_note: string | null
          amount: number
          created_at: string
          id: string
          method: string
          owner_id: string
          owner_note: string | null
          payout_account_id: string | null
          proof_image_url: string | null
          requested_at: string
          resolved_at: string | null
          restaurant_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          accepted_terms?: boolean
          account_info?: string | null
          admin_note?: string | null
          amount: number
          created_at?: string
          id?: string
          method: string
          owner_id: string
          owner_note?: string | null
          payout_account_id?: string | null
          proof_image_url?: string | null
          requested_at?: string
          resolved_at?: string | null
          restaurant_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_terms?: boolean
          account_info?: string | null
          admin_note?: string | null
          amount?: number
          created_at?: string
          id?: string
          method?: string
          owner_id?: string
          owner_note?: string | null
          payout_account_id?: string | null
          proof_image_url?: string | null
          requested_at?: string
          resolved_at?: string | null
          restaurant_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_settlement_requests_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "owner_payout_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_settlement_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "owner_settlement_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "owner_settlement_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_settlement_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          enabled: boolean
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          last_used_ip: string | null
          name: string
          notes: string | null
          request_count: number
          revoked_at: string | null
          scopes: string[]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          last_used_ip?: string | null
          name: string
          notes?: string | null
          request_count?: number
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          last_used_ip?: string | null
          name?: string
          notes?: string | null
          request_count?: number
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: []
      }
      partner_api_logs: {
        Row: {
          api_key_id: string | null
          created_at: string
          endpoint: string
          error_message: string | null
          id: string
          ip: string | null
          method: string
          response_time_ms: number | null
          status_code: number
          user_agent: string | null
        }
        Insert: {
          api_key_id?: string | null
          created_at?: string
          endpoint: string
          error_message?: string | null
          id?: string
          ip?: string | null
          method: string
          response_time_ms?: number | null
          status_code: number
          user_agent?: string | null
        }
        Update: {
          api_key_id?: string | null
          created_at?: string
          endpoint?: string
          error_message?: string | null
          id?: string
          ip?: string | null
          method?: string
          response_time_ms?: number | null
          status_code?: number
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_api_logs_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "partner_api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_applications: {
        Row: {
          admin_note: string | null
          company: string | null
          created_at: string
          email: string | null
          id: string
          message: string | null
          name: string
          partnership_type: string
          phone: string
          status: string
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name: string
          partnership_type?: string
          phone: string
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name?: string
          partnership_type?: string
          phone?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      partner_webhooks: {
        Row: {
          api_key_id: string
          created_at: string
          delivery_count: number
          enabled: boolean
          event_type: string
          id: string
          last_delivered_at: string | null
          last_error: string | null
          last_status: number | null
          secret: string
          target_url: string
          updated_at: string
        }
        Insert: {
          api_key_id: string
          created_at?: string
          delivery_count?: number
          enabled?: boolean
          event_type: string
          id?: string
          last_delivered_at?: string | null
          last_error?: string | null
          last_status?: number | null
          secret: string
          target_url: string
          updated_at?: string
        }
        Update: {
          api_key_id?: string
          created_at?: string
          delivery_count?: number
          enabled?: boolean
          event_type?: string
          id?: string
          last_delivered_at?: string | null
          last_error?: string | null
          last_status?: number | null
          secret?: string
          target_url?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_webhooks_api_key_id_fkey"
            columns: ["api_key_id"]
            isOneToOne: false
            referencedRelation: "partner_api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_verifications: {
        Row: {
          amount: number
          created_at: string
          entry_user_id: string | null
          id: string
          is_duplicate: boolean
          order_id: string | null
          owner_restaurant_id: string | null
          payer_name: string | null
          payer_phone: string | null
          payment_method: string
          payout_account_id: string | null
          proof_image_url: string | null
          reject_reason: string | null
          rider_id: string | null
          source: string
          status: string
          submitted_by: string | null
          trx_id: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          entry_user_id?: string | null
          id?: string
          is_duplicate?: boolean
          order_id?: string | null
          owner_restaurant_id?: string | null
          payer_name?: string | null
          payer_phone?: string | null
          payment_method: string
          payout_account_id?: string | null
          proof_image_url?: string | null
          reject_reason?: string | null
          rider_id?: string | null
          source?: string
          status?: string
          submitted_by?: string | null
          trx_id: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          entry_user_id?: string | null
          id?: string
          is_duplicate?: boolean
          order_id?: string | null
          owner_restaurant_id?: string | null
          payer_name?: string | null
          payer_phone?: string | null
          payment_method?: string
          payout_account_id?: string | null
          proof_image_url?: string | null
          reject_reason?: string | null
          rider_id?: string | null
          source?: string
          status?: string
          submitted_by?: string | null
          trx_id?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_verifications_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_verifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_verifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_verifications_owner_restaurant_id_fkey"
            columns: ["owner_restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "payment_verifications_owner_restaurant_id_fkey"
            columns: ["owner_restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "payment_verifications_owner_restaurant_id_fkey"
            columns: ["owner_restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_verifications_owner_restaurant_id_fkey"
            columns: ["owner_restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_verifications_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "platform_payout_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_verifications_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "payment_verifications_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      pixel_events_log: {
        Row: {
          customer_phone: string | null
          event_data: Json | null
          event_name: string
          fired_at: string
          id: number
          page_url: string | null
          restaurant_id: string | null
          source: string
          status: string
          value_bdt: number | null
        }
        Insert: {
          customer_phone?: string | null
          event_data?: Json | null
          event_name: string
          fired_at?: string
          id?: number
          page_url?: string | null
          restaurant_id?: string | null
          source?: string
          status?: string
          value_bdt?: number | null
        }
        Update: {
          customer_phone?: string | null
          event_data?: Json | null
          event_name?: string
          fired_at?: string
          id?: number
          page_url?: string | null
          restaurant_id?: string | null
          source?: string
          status?: string
          value_bdt?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pixel_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "pixel_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "pixel_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pixel_events_log_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_ads: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          image_url: string
          is_active: boolean
          link_url: string | null
          position: number
          slides: Json
          title: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_url: string
          is_active?: boolean
          link_url?: string | null
          position?: number
          slides?: Json
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          image_url?: string
          is_active?: boolean
          link_url?: string | null
          position?: number
          slides?: Json
          title?: string
        }
        Relationships: []
      }
      platform_engagement_settings: {
        Row: {
          donation_bkash_number: string
          donation_description: string
          donation_enabled: boolean
          donation_label: string
          donation_quick_amounts: Json
          green_description: string
          green_enabled: boolean
          green_label: string
          green_points_per_skip: number
          green_points_to_bdt: number
          id: number
          member_offers_description: string
          member_offers_enabled: boolean
          member_offers_label: string
          partner_description: string
          partner_enabled: boolean
          partner_label: string
          referral_description: string
          referral_enabled: boolean
          referral_label: string
          referral_min_order: number
          referral_referee_bonus: number
          referral_referrer_bonus: number
          registration_description: string
          registration_enabled: boolean
          registration_label: string
          rider_description: string
          rider_enabled: boolean
          rider_label: string
          updated_at: string
        }
        Insert: {
          donation_bkash_number?: string
          donation_description?: string
          donation_enabled?: boolean
          donation_label?: string
          donation_quick_amounts?: Json
          green_description?: string
          green_enabled?: boolean
          green_label?: string
          green_points_per_skip?: number
          green_points_to_bdt?: number
          id?: number
          member_offers_description?: string
          member_offers_enabled?: boolean
          member_offers_label?: string
          partner_description?: string
          partner_enabled?: boolean
          partner_label?: string
          referral_description?: string
          referral_enabled?: boolean
          referral_label?: string
          referral_min_order?: number
          referral_referee_bonus?: number
          referral_referrer_bonus?: number
          registration_description?: string
          registration_enabled?: boolean
          registration_label?: string
          rider_description?: string
          rider_enabled?: boolean
          rider_label?: string
          updated_at?: string
        }
        Update: {
          donation_bkash_number?: string
          donation_description?: string
          donation_enabled?: boolean
          donation_label?: string
          donation_quick_amounts?: Json
          green_description?: string
          green_enabled?: boolean
          green_label?: string
          green_points_per_skip?: number
          green_points_to_bdt?: number
          id?: number
          member_offers_description?: string
          member_offers_enabled?: boolean
          member_offers_label?: string
          partner_description?: string
          partner_enabled?: boolean
          partner_label?: string
          referral_description?: string
          referral_enabled?: boolean
          referral_label?: string
          referral_min_order?: number
          referral_referee_bonus?: number
          referral_referrer_bonus?: number
          registration_description?: string
          registration_enabled?: boolean
          registration_label?: string
          rider_description?: string
          rider_enabled?: boolean
          rider_label?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_payout_accounts: {
        Row: {
          account_name: string
          account_number: string
          branch: string | null
          created_at: string
          id: string
          instructions: string | null
          is_active: boolean
          method: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          account_name: string
          account_number: string
          branch?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          method: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          branch?: string | null
          created_at?: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          method?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          app_link: string | null
          app_name: string | null
          app_tagline: string | null
          bkash_number: string | null
          currency_code: string
          currency_symbol: string
          demand_surge_enabled: boolean
          fb_capi_access_token: string | null
          fb_pixel_id: string | null
          fee_percent: number
          festival_surge_enabled: boolean
          festival_surge_multiplier: number
          force_logout_at: string | null
          ga_measurement_id: string | null
          gift_card_tagline: string | null
          gtm_container_id: string | null
          happy_hour_discount_percent: number
          happy_hour_enabled: boolean
          happy_hour_end: string
          happy_hour_start: string
          id: number
          is_raining_now: boolean
          loyalty_earn_percent: number
          loyalty_enabled: boolean
          loyalty_max_redeem_percent: number
          loyalty_min_redeem_points: number
          maintenance_message: string | null
          maintenance_mode: boolean
          max_delivery_radius_km: number
          min_order_amount: number
          night_end_hour: number
          night_rider_bonus: number
          night_start_hour: number
          night_surcharge_enabled: boolean
          night_surcharge_multiplier: number
          online_max_radius_km: number
          online_min_delivery_fee: number
          order_cancel_window_minutes: number
          peak_dinner_end: string
          peak_dinner_start: string
          peak_hour_enabled: boolean
          peak_lunch_end: string
          peak_lunch_start: string
          peak_rider_bonus: number
          peak_surge_multiplier: number
          pricing_first_km: number
          pricing_first_km_flat_fee: number
          pricing_per_km_after: number
          rain_rider_bonus: number
          rain_surcharge_enabled: boolean
          rain_surcharge_multiplier: number
          refund_policy_text: string | null
          rider_api_key: string | null
          rider_broadcast_count: number
          rider_commission_per_order: number
          rider_max_concurrent: number
          rider_request_timeout_sec: number
          rider_smart_radius_m: number
          service_multiplier_bazar: number
          service_multiplier_food: number
          service_multiplier_medicine: number
          service_multiplier_parcel: number
          service_multiplier_pickup_drop: number
          support_auto_reply_enabled: boolean
          support_auto_reply_message: string
          support_email: string | null
          support_phone: string | null
          tax_percent: number
          terms_text: string | null
          tracking_enabled: boolean
          updated_at: string
        }
        Insert: {
          app_link?: string | null
          app_name?: string | null
          app_tagline?: string | null
          bkash_number?: string | null
          currency_code?: string
          currency_symbol?: string
          demand_surge_enabled?: boolean
          fb_capi_access_token?: string | null
          fb_pixel_id?: string | null
          fee_percent?: number
          festival_surge_enabled?: boolean
          festival_surge_multiplier?: number
          force_logout_at?: string | null
          ga_measurement_id?: string | null
          gift_card_tagline?: string | null
          gtm_container_id?: string | null
          happy_hour_discount_percent?: number
          happy_hour_enabled?: boolean
          happy_hour_end?: string
          happy_hour_start?: string
          id?: number
          is_raining_now?: boolean
          loyalty_earn_percent?: number
          loyalty_enabled?: boolean
          loyalty_max_redeem_percent?: number
          loyalty_min_redeem_points?: number
          maintenance_message?: string | null
          maintenance_mode?: boolean
          max_delivery_radius_km?: number
          min_order_amount?: number
          night_end_hour?: number
          night_rider_bonus?: number
          night_start_hour?: number
          night_surcharge_enabled?: boolean
          night_surcharge_multiplier?: number
          online_max_radius_km?: number
          online_min_delivery_fee?: number
          order_cancel_window_minutes?: number
          peak_dinner_end?: string
          peak_dinner_start?: string
          peak_hour_enabled?: boolean
          peak_lunch_end?: string
          peak_lunch_start?: string
          peak_rider_bonus?: number
          peak_surge_multiplier?: number
          pricing_first_km?: number
          pricing_first_km_flat_fee?: number
          pricing_per_km_after?: number
          rain_rider_bonus?: number
          rain_surcharge_enabled?: boolean
          rain_surcharge_multiplier?: number
          refund_policy_text?: string | null
          rider_api_key?: string | null
          rider_broadcast_count?: number
          rider_commission_per_order?: number
          rider_max_concurrent?: number
          rider_request_timeout_sec?: number
          rider_smart_radius_m?: number
          service_multiplier_bazar?: number
          service_multiplier_food?: number
          service_multiplier_medicine?: number
          service_multiplier_parcel?: number
          service_multiplier_pickup_drop?: number
          support_auto_reply_enabled?: boolean
          support_auto_reply_message?: string
          support_email?: string | null
          support_phone?: string | null
          tax_percent?: number
          terms_text?: string | null
          tracking_enabled?: boolean
          updated_at?: string
        }
        Update: {
          app_link?: string | null
          app_name?: string | null
          app_tagline?: string | null
          bkash_number?: string | null
          currency_code?: string
          currency_symbol?: string
          demand_surge_enabled?: boolean
          fb_capi_access_token?: string | null
          fb_pixel_id?: string | null
          fee_percent?: number
          festival_surge_enabled?: boolean
          festival_surge_multiplier?: number
          force_logout_at?: string | null
          ga_measurement_id?: string | null
          gift_card_tagline?: string | null
          gtm_container_id?: string | null
          happy_hour_discount_percent?: number
          happy_hour_enabled?: boolean
          happy_hour_end?: string
          happy_hour_start?: string
          id?: number
          is_raining_now?: boolean
          loyalty_earn_percent?: number
          loyalty_enabled?: boolean
          loyalty_max_redeem_percent?: number
          loyalty_min_redeem_points?: number
          maintenance_message?: string | null
          maintenance_mode?: boolean
          max_delivery_radius_km?: number
          min_order_amount?: number
          night_end_hour?: number
          night_rider_bonus?: number
          night_start_hour?: number
          night_surcharge_enabled?: boolean
          night_surcharge_multiplier?: number
          online_max_radius_km?: number
          online_min_delivery_fee?: number
          order_cancel_window_minutes?: number
          peak_dinner_end?: string
          peak_dinner_start?: string
          peak_hour_enabled?: boolean
          peak_lunch_end?: string
          peak_lunch_start?: string
          peak_rider_bonus?: number
          peak_surge_multiplier?: number
          pricing_first_km?: number
          pricing_first_km_flat_fee?: number
          pricing_per_km_after?: number
          rain_rider_bonus?: number
          rain_surcharge_enabled?: boolean
          rain_surcharge_multiplier?: number
          refund_policy_text?: string | null
          rider_api_key?: string | null
          rider_broadcast_count?: number
          rider_commission_per_order?: number
          rider_max_concurrent?: number
          rider_request_timeout_sec?: number
          rider_smart_radius_m?: number
          service_multiplier_bazar?: number
          service_multiplier_food?: number
          service_multiplier_medicine?: number
          service_multiplier_parcel?: number
          service_multiplier_pickup_drop?: number
          support_auto_reply_enabled?: boolean
          support_auto_reply_message?: string
          support_email?: string | null
          support_phone?: string | null
          tax_percent?: number
          terms_text?: string | null
          tracking_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      platform_settings_kv: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: string
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string
        }
        Relationships: []
      }
      pos_sale_items: {
        Row: {
          created_at: string
          id: string
          menu_item_id: string | null
          name: string
          price: number
          quantity: number
          sale_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          menu_item_id?: string | null
          name: string
          price: number
          quantity?: number
          sale_id: string
        }
        Update: {
          created_at?: string
          id?: string
          menu_item_id?: string | null
          name?: string
          price?: number
          quantity?: number
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_sale_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sale_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_sales: {
        Row: {
          client_uuid: string | null
          created_at: string
          customer_name: string | null
          customer_phone: string | null
          discount: number
          id: string
          note: string | null
          order_id: string | null
          payment_method: string
          recorded_by_staff_id: string | null
          recorded_by_user_id: string | null
          restaurant_id: string
          subtotal: number
          synced_at: string
          tip_amount: number
          tip_staff_id: string | null
          total: number
        }
        Insert: {
          client_uuid?: string | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          discount?: number
          id?: string
          note?: string | null
          order_id?: string | null
          payment_method?: string
          recorded_by_staff_id?: string | null
          recorded_by_user_id?: string | null
          restaurant_id: string
          subtotal?: number
          synced_at?: string
          tip_amount?: number
          tip_staff_id?: string | null
          total?: number
        }
        Update: {
          client_uuid?: string | null
          created_at?: string
          customer_name?: string | null
          customer_phone?: string | null
          discount?: number
          id?: string
          note?: string | null
          order_id?: string | null
          payment_method?: string
          recorded_by_staff_id?: string | null
          recorded_by_user_id?: string | null
          restaurant_id?: string
          subtotal?: number
          synced_at?: string
          tip_amount?: number
          tip_staff_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "pos_sales_recorded_by_staff_id_fkey"
            columns: ["recorded_by_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "pos_sales_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "pos_sales_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pos_sales_tip_staff_id_fkey"
            columns: ["tip_staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      prize_templates: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string
          restaurant_id: string | null
          type: string
          value: number
          weight: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label: string
          restaurant_id?: string | null
          type: string
          value?: number
          weight?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          restaurant_id?: string | null
          type?: string
          value?: number
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "prize_templates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "prize_templates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "prize_templates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prize_templates_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
        }
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      push_campaign_runs: {
        Row: {
          campaign_id: string | null
          fail_count: number
          id: string
          notes: string | null
          ran_at: string
          sent_count: number
        }
        Insert: {
          campaign_id?: string | null
          fail_count?: number
          id?: string
          notes?: string | null
          ran_at?: string
          sent_count?: number
        }
        Update: {
          campaign_id?: string | null
          fail_count?: number
          id?: string
          notes?: string | null
          ran_at?: string
          sent_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "push_campaign_runs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "push_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      push_campaigns: {
        Row: {
          audience: Database["public"]["Enums"]["push_audience"]
          body: string
          category: string | null
          created_at: string
          created_by: string | null
          cron_expr: string | null
          fail_count: number
          icon_url: string | null
          id: string
          last_run_at: string | null
          next_run_at: string | null
          restaurant_id: string | null
          schedule_type: Database["public"]["Enums"]["push_schedule_type"]
          scheduled_at: string | null
          sent_count: number
          status: Database["public"]["Enums"]["push_campaign_status"]
          target_url: string | null
          title: string
          updated_at: string
        }
        Insert: {
          audience?: Database["public"]["Enums"]["push_audience"]
          body: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          cron_expr?: string | null
          fail_count?: number
          icon_url?: string | null
          id?: string
          last_run_at?: string | null
          next_run_at?: string | null
          restaurant_id?: string | null
          schedule_type?: Database["public"]["Enums"]["push_schedule_type"]
          scheduled_at?: string | null
          sent_count?: number
          status?: Database["public"]["Enums"]["push_campaign_status"]
          target_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          audience?: Database["public"]["Enums"]["push_audience"]
          body?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          cron_expr?: string | null
          fail_count?: number
          icon_url?: string | null
          id?: string
          last_run_at?: string | null
          next_run_at?: string | null
          restaurant_id?: string | null
          schedule_type?: Database["public"]["Enums"]["push_schedule_type"]
          scheduled_at?: string | null
          sent_count?: number
          status?: Database["public"]["Enums"]["push_campaign_status"]
          target_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "push_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "push_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string
          p256dh: string
          restaurant_id: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string
          p256dh: string
          restaurant_id?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string
          p256dh?: string
          restaurant_id?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "push_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "push_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_buckets: {
        Row: {
          bucket_key: string
          count: number
          window_start: string
        }
        Insert: {
          bucket_key: string
          count?: number
          window_start: string
        }
        Update: {
          bucket_key?: string
          count?: number
          window_start?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          phone: string
          uses_count: number
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          phone: string
          uses_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          phone?: string
          uses_count?: number
        }
        Relationships: []
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          id: string
          referee_phone: string
          referrer_phone: string
          reward_issued_at: string | null
          status: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          referee_phone: string
          referrer_phone: string
          reward_issued_at?: string | null
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          referee_phone?: string
          referrer_phone?: string
          reward_issued_at?: string | null
          status?: string
        }
        Relationships: []
      }
      refund_complaint_history: {
        Row: {
          complaint_type: string
          coupon_bdt: number | null
          created_at: string
          customer_phone: string | null
          gps_distance_m: number | null
          gps_verified: boolean | null
          id: string
          notes: string | null
          online_order_id: string | null
          proof_photo_url: string | null
          refund_percent: number
          restaurant_id: string | null
          verified_by_admin: string | null
        }
        Insert: {
          complaint_type: string
          coupon_bdt?: number | null
          created_at?: string
          customer_phone?: string | null
          gps_distance_m?: number | null
          gps_verified?: boolean | null
          id?: string
          notes?: string | null
          online_order_id?: string | null
          proof_photo_url?: string | null
          refund_percent?: number
          restaurant_id?: string | null
          verified_by_admin?: string | null
        }
        Update: {
          complaint_type?: string
          coupon_bdt?: number | null
          created_at?: string
          customer_phone?: string | null
          gps_distance_m?: number | null
          gps_verified?: boolean | null
          id?: string
          notes?: string | null
          online_order_id?: string | null
          proof_photo_url?: string | null
          refund_percent?: number
          restaurant_id?: string | null
          verified_by_admin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "refund_complaint_history_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "refund_complaint_history_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "refund_complaint_history_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_complaint_history_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          advance_amount: number
          advance_paid: boolean
          cancelled_at: string | null
          confirmed_at: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          device_id: string | null
          duration_minutes: number
          id: string
          notes: string | null
          party_size: number
          payment_method: string | null
          payment_sender_number: string | null
          payment_trx_id: string | null
          restaurant_id: string
          scheduled_at: string
          seated_at: string | null
          status: Database["public"]["Enums"]["reservation_status"]
          table_id: string | null
          updated_at: string
        }
        Insert: {
          advance_amount?: number
          advance_paid?: boolean
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_name: string
          customer_phone: string
          device_id?: string | null
          duration_minutes?: number
          id?: string
          notes?: string | null
          party_size?: number
          payment_method?: string | null
          payment_sender_number?: string | null
          payment_trx_id?: string | null
          restaurant_id: string
          scheduled_at: string
          seated_at?: string | null
          status?: Database["public"]["Enums"]["reservation_status"]
          table_id?: string | null
          updated_at?: string
        }
        Update: {
          advance_amount?: number
          advance_paid?: boolean
          cancelled_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          device_id?: string | null
          duration_minutes?: number
          id?: string
          notes?: string | null
          party_size?: number
          payment_method?: string | null
          payment_sender_number?: string | null
          payment_trx_id?: string | null
          restaurant_id?: string
          scheduled_at?: string
          seated_at?: string | null
          status?: Database["public"]["Enums"]["reservation_status"]
          table_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "reservations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "reservations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_table_id_fkey"
            columns: ["table_id"]
            isOneToOne: false
            referencedRelation: "restaurant_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_admin_coupons: {
        Row: {
          coupon_id: string
          created_at: string
          enabled: boolean
          id: string
          restaurant_id: string
        }
        Insert: {
          coupon_id: string
          created_at?: string
          enabled?: boolean
          id?: string
          restaurant_id: string
        }
        Update: {
          coupon_id?: string
          created_at?: string
          enabled?: boolean
          id?: string
          restaurant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_admin_coupons_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "online_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_admin_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_admin_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_admin_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_admin_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_applications: {
        Row: {
          address: string
          admin_note: string | null
          created_at: string
          cuisine_type: string | null
          doc_urls: Json | null
          email: string | null
          id: string
          owner_name: string
          phone: string
          restaurant_name: string
          status: string
          updated_at: string
        }
        Insert: {
          address: string
          admin_note?: string | null
          created_at?: string
          cuisine_type?: string | null
          doc_urls?: Json | null
          email?: string | null
          id?: string
          owner_name: string
          phone: string
          restaurant_name: string
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string
          admin_note?: string | null
          created_at?: string
          cuisine_type?: string | null
          doc_urls?: Json | null
          email?: string | null
          id?: string
          owner_name?: string
          phone?: string
          restaurant_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      restaurant_credits: {
        Row: {
          balance: number
          created_at: string
          id: string
          negative_limit: number
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          negative_limit?: number
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          negative_limit?: number
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_expenses: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          created_by: string | null
          description: string | null
          expense_date: string
          id: string
          receipt_url: string | null
          restaurant_id: string
          updated_at: string
          vendor: string | null
        }
        Insert: {
          amount: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          receipt_url?: string | null
          restaurant_id: string
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          receipt_url?: string | null
          restaurant_id?: string
          updated_at?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_expenses_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_expenses_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_expenses_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_expenses_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_feature_overrides: {
        Row: {
          created_at: string
          enabled: boolean
          feature_key: string
          id: string
          restaurant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled: boolean
          feature_key: string
          id?: string
          restaurant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          feature_key?: string
          id?: string
          restaurant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_feature_overrides_feature_key_fkey"
            columns: ["feature_key"]
            isOneToOne: false
            referencedRelation: "tier_feature_matrix"
            referencedColumns: ["feature_key"]
          },
          {
            foreignKeyName: "restaurant_feature_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_feature_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_feature_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_feature_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_loyalty_settings: {
        Row: {
          created_at: string
          id: string
          restaurant_id: string
          updated_at: string
          vip_discount_percent: number
          vip_enabled: boolean
          vip_order_threshold: number
          vip_window_days: number
          welcome_discount_percent: number
          welcome_enabled: boolean
        }
        Insert: {
          created_at?: string
          id?: string
          restaurant_id: string
          updated_at?: string
          vip_discount_percent?: number
          vip_enabled?: boolean
          vip_order_threshold?: number
          vip_window_days?: number
          welcome_discount_percent?: number
          welcome_enabled?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          restaurant_id?: string
          updated_at?: string
          vip_discount_percent?: number
          vip_enabled?: boolean
          vip_order_threshold?: number
          vip_window_days?: number
          welcome_discount_percent?: number
          welcome_enabled?: boolean
        }
        Relationships: []
      }
      restaurant_service_overrides: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          reason: string | null
          restaurant_id: string
          service_key: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          enabled: boolean
          id?: string
          reason?: string | null
          restaurant_id: string
          service_key: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          reason?: string | null
          restaurant_id?: string
          service_key?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_service_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_service_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_service_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_service_overrides_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_service_overrides_service_key_fkey"
            columns: ["service_key"]
            isOneToOne: false
            referencedRelation: "service_kill_switches"
            referencedColumns: ["key"]
          },
        ]
      }
      restaurant_survey_settings: {
        Row: {
          enabled: boolean
          free_drink_enabled: boolean
          q1_label: string
          q2_label: string
          q3_label: string
          q4_label: string
          q5_label: string
          restaurant_id: string
          reward_high_discount: number
          reward_high_label: string
          reward_low_discount: number
          reward_low_label: string
          reward_mid_discount: number
          reward_mid_label: string
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          free_drink_enabled?: boolean
          q1_label?: string
          q2_label?: string
          q3_label?: string
          q4_label?: string
          q5_label?: string
          restaurant_id: string
          reward_high_discount?: number
          reward_high_label?: string
          reward_low_discount?: number
          reward_low_label?: string
          reward_mid_discount?: number
          reward_mid_label?: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          free_drink_enabled?: boolean
          q1_label?: string
          q2_label?: string
          q3_label?: string
          q4_label?: string
          q5_label?: string
          restaurant_id?: string
          reward_high_discount?: number
          reward_high_label?: string
          reward_low_discount?: number
          reward_low_label?: string
          reward_mid_discount?: number
          reward_mid_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_survey_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_survey_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_survey_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_survey_settings_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurant_tables: {
        Row: {
          created_at: string
          id: string
          label: string | null
          restaurant_id: string
          table_number: number
        }
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          restaurant_id: string
          table_number: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          restaurant_id?: string
          table_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restaurant_tables_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      restaurants: {
        Row: {
          address: string | null
          alert_email: string | null
          alert_whatsapp: string | null
          anniversary_message_template: string | null
          anniversary_reward_text: string | null
          approved_at: string | null
          approved_by: string | null
          banner_url: string | null
          billing_mode: string
          birthday_enabled: boolean
          birthday_message_template: string | null
          birthday_reward_text: string | null
          bkash_number: string | null
          close_time: string
          created_at: string
          custom_domain: string | null
          fb_capi_access_token: string | null
          fb_pixel_id: string | null
          ga_measurement_id: string | null
          google_place_id: string | null
          google_review_required_for_gift: boolean
          google_review_threshold: number
          gtm_container_id: string | null
          happy_hour_discount_percent: number
          happy_hour_enabled: boolean
          happy_hour_end: string
          happy_hour_override: boolean
          happy_hour_start: string
          id: string
          is_approved: boolean
          is_busy_auto: boolean
          is_busy_manual: boolean
          is_suspended: boolean
          kitchen_capacity: number
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          max_orders_per_hour: number
          nagad_number: string | null
          name: string
          online_accept_bkash: boolean
          online_accept_cod: boolean
          online_accept_nagad: boolean
          online_categories: string[]
          online_cover_image: string | null
          online_delivery_fee_per_km: number
          online_delivery_time_text: string | null
          online_enabled: boolean
          online_min_order_amount: number
          online_min_order_enforced: boolean
          online_platform_fee_percent: number
          online_promo_sections: Json
          online_service_radius_km: number
          open_time: string
          owner_id: string
          phone: string | null
          platform_fee_percent: number | null
          preorder_enabled: boolean
          preorder_lead_minutes: number
          primary_color: string | null
          reservation_advance_amount: number
          reservation_enabled: boolean
          reservation_min_lead_hours: number
          slug: string
          spin_auto_verify: boolean
          spin_enabled: boolean
          spin_win_rate: number
          suspended_at: string | null
          suspended_by: string | null
          suspension_reason: string | null
          tagline: string | null
          tier: Database["public"]["Enums"]["subscription_tier"]
          tier_expires_at: string | null
          tier_features_enabled: boolean
          tier_updated_at: string
          tracking_active: boolean
          updated_at: string
          vat_number: string | null
          weather_cache: Json | null
          weather_cached_at: string | null
          weather_suggestions_enabled: boolean
          weather_tagline_cold_bn: string | null
          weather_tagline_cold_en: string | null
          weather_tagline_hot_bn: string | null
          weather_tagline_hot_en: string | null
          weather_tagline_rainy_bn: string | null
          weather_tagline_rainy_en: string | null
        }
        Insert: {
          address?: string | null
          alert_email?: string | null
          alert_whatsapp?: string | null
          anniversary_message_template?: string | null
          anniversary_reward_text?: string | null
          approved_at?: string | null
          approved_by?: string | null
          banner_url?: string | null
          billing_mode?: string
          birthday_enabled?: boolean
          birthday_message_template?: string | null
          birthday_reward_text?: string | null
          bkash_number?: string | null
          close_time?: string
          created_at?: string
          custom_domain?: string | null
          fb_capi_access_token?: string | null
          fb_pixel_id?: string | null
          ga_measurement_id?: string | null
          google_place_id?: string | null
          google_review_required_for_gift?: boolean
          google_review_threshold?: number
          gtm_container_id?: string | null
          happy_hour_discount_percent?: number
          happy_hour_enabled?: boolean
          happy_hour_end?: string
          happy_hour_override?: boolean
          happy_hour_start?: string
          id?: string
          is_approved?: boolean
          is_busy_auto?: boolean
          is_busy_manual?: boolean
          is_suspended?: boolean
          kitchen_capacity?: number
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          max_orders_per_hour?: number
          nagad_number?: string | null
          name: string
          online_accept_bkash?: boolean
          online_accept_cod?: boolean
          online_accept_nagad?: boolean
          online_categories?: string[]
          online_cover_image?: string | null
          online_delivery_fee_per_km?: number
          online_delivery_time_text?: string | null
          online_enabled?: boolean
          online_min_order_amount?: number
          online_min_order_enforced?: boolean
          online_platform_fee_percent?: number
          online_promo_sections?: Json
          online_service_radius_km?: number
          open_time?: string
          owner_id: string
          phone?: string | null
          platform_fee_percent?: number | null
          preorder_enabled?: boolean
          preorder_lead_minutes?: number
          primary_color?: string | null
          reservation_advance_amount?: number
          reservation_enabled?: boolean
          reservation_min_lead_hours?: number
          slug: string
          spin_auto_verify?: boolean
          spin_enabled?: boolean
          spin_win_rate?: number
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          tagline?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"]
          tier_expires_at?: string | null
          tier_features_enabled?: boolean
          tier_updated_at?: string
          tracking_active?: boolean
          updated_at?: string
          vat_number?: string | null
          weather_cache?: Json | null
          weather_cached_at?: string | null
          weather_suggestions_enabled?: boolean
          weather_tagline_cold_bn?: string | null
          weather_tagline_cold_en?: string | null
          weather_tagline_hot_bn?: string | null
          weather_tagline_hot_en?: string | null
          weather_tagline_rainy_bn?: string | null
          weather_tagline_rainy_en?: string | null
        }
        Update: {
          address?: string | null
          alert_email?: string | null
          alert_whatsapp?: string | null
          anniversary_message_template?: string | null
          anniversary_reward_text?: string | null
          approved_at?: string | null
          approved_by?: string | null
          banner_url?: string | null
          billing_mode?: string
          birthday_enabled?: boolean
          birthday_message_template?: string | null
          birthday_reward_text?: string | null
          bkash_number?: string | null
          close_time?: string
          created_at?: string
          custom_domain?: string | null
          fb_capi_access_token?: string | null
          fb_pixel_id?: string | null
          ga_measurement_id?: string | null
          google_place_id?: string | null
          google_review_required_for_gift?: boolean
          google_review_threshold?: number
          gtm_container_id?: string | null
          happy_hour_discount_percent?: number
          happy_hour_enabled?: boolean
          happy_hour_end?: string
          happy_hour_override?: boolean
          happy_hour_start?: string
          id?: string
          is_approved?: boolean
          is_busy_auto?: boolean
          is_busy_manual?: boolean
          is_suspended?: boolean
          kitchen_capacity?: number
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          max_orders_per_hour?: number
          nagad_number?: string | null
          name?: string
          online_accept_bkash?: boolean
          online_accept_cod?: boolean
          online_accept_nagad?: boolean
          online_categories?: string[]
          online_cover_image?: string | null
          online_delivery_fee_per_km?: number
          online_delivery_time_text?: string | null
          online_enabled?: boolean
          online_min_order_amount?: number
          online_min_order_enforced?: boolean
          online_platform_fee_percent?: number
          online_promo_sections?: Json
          online_service_radius_km?: number
          open_time?: string
          owner_id?: string
          phone?: string | null
          platform_fee_percent?: number | null
          preorder_enabled?: boolean
          preorder_lead_minutes?: number
          primary_color?: string | null
          reservation_advance_amount?: number
          reservation_enabled?: boolean
          reservation_min_lead_hours?: number
          slug?: string
          spin_auto_verify?: boolean
          spin_enabled?: boolean
          spin_win_rate?: number
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          tagline?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"]
          tier_expires_at?: string | null
          tier_features_enabled?: boolean
          tier_updated_at?: string
          tracking_active?: boolean
          updated_at?: string
          vat_number?: string | null
          weather_cache?: Json | null
          weather_cached_at?: string | null
          weather_suggestions_enabled?: boolean
          weather_tagline_cold_bn?: string | null
          weather_tagline_cold_en?: string | null
          weather_tagline_hot_bn?: string | null
          weather_tagline_hot_en?: string | null
          weather_tagline_rainy_bn?: string | null
          weather_tagline_rainy_en?: string | null
        }
        Relationships: []
      }
      review_rewards: {
        Row: {
          code: string
          created_at: string
          device_id: string
          discount_percent: number
          expires_at: string
          id: string
          redeemed: boolean
          redeemed_at: string | null
          restaurant_id: string
          review_id: string | null
        }
        Insert: {
          code: string
          created_at?: string
          device_id: string
          discount_percent?: number
          expires_at?: string
          id?: string
          redeemed?: boolean
          redeemed_at?: string | null
          restaurant_id: string
          review_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          device_id?: string
          discount_percent?: number
          expires_at?: string
          id?: string
          redeemed?: boolean
          redeemed_at?: string | null
          restaurant_id?: string
          review_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "review_rewards_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "review_rewards_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "review_rewards_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_rewards_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_rewards_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "customer_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_applications: {
        Row: {
          admin_note: string | null
          agreement_accepted: boolean | null
          area: string | null
          area_knowledge: string | null
          bluebook_url: string | null
          created_at: string
          email: string | null
          father_name: string | null
          guarantor_name: string | null
          guarantor_nid: string | null
          guarantor_phone: string | null
          guarantor_relation: string | null
          guarantor_signature_url: string | null
          has_helmet: boolean | null
          has_phone_mount: boolean | null
          has_power_bank: boolean | null
          has_thermal_bag: boolean | null
          id: string
          id_card_url: string | null
          insurance_url: string | null
          license_number: string | null
          license_url: string | null
          mobile_banking_number: string | null
          mobile_banking_type: string | null
          mother_name: string | null
          name: string
          nid_number: string | null
          occupation: string | null
          permanent_address: string | null
          phone: string
          photo_url: string | null
          police_clearance_url: string | null
          present_address: string | null
          proposed_password: string | null
          security_deposit_amount: number | null
          smartphone_model: string | null
          status: string
          tax_token_url: string | null
          updated_at: string
          utility_bill_url: string | null
          vehicle_type: string | null
        }
        Insert: {
          admin_note?: string | null
          agreement_accepted?: boolean | null
          area?: string | null
          area_knowledge?: string | null
          bluebook_url?: string | null
          created_at?: string
          email?: string | null
          father_name?: string | null
          guarantor_name?: string | null
          guarantor_nid?: string | null
          guarantor_phone?: string | null
          guarantor_relation?: string | null
          guarantor_signature_url?: string | null
          has_helmet?: boolean | null
          has_phone_mount?: boolean | null
          has_power_bank?: boolean | null
          has_thermal_bag?: boolean | null
          id?: string
          id_card_url?: string | null
          insurance_url?: string | null
          license_number?: string | null
          license_url?: string | null
          mobile_banking_number?: string | null
          mobile_banking_type?: string | null
          mother_name?: string | null
          name: string
          nid_number?: string | null
          occupation?: string | null
          permanent_address?: string | null
          phone: string
          photo_url?: string | null
          police_clearance_url?: string | null
          present_address?: string | null
          proposed_password?: string | null
          security_deposit_amount?: number | null
          smartphone_model?: string | null
          status?: string
          tax_token_url?: string | null
          updated_at?: string
          utility_bill_url?: string | null
          vehicle_type?: string | null
        }
        Update: {
          admin_note?: string | null
          agreement_accepted?: boolean | null
          area?: string | null
          area_knowledge?: string | null
          bluebook_url?: string | null
          created_at?: string
          email?: string | null
          father_name?: string | null
          guarantor_name?: string | null
          guarantor_nid?: string | null
          guarantor_phone?: string | null
          guarantor_relation?: string | null
          guarantor_signature_url?: string | null
          has_helmet?: boolean | null
          has_phone_mount?: boolean | null
          has_power_bank?: boolean | null
          has_thermal_bag?: boolean | null
          id?: string
          id_card_url?: string | null
          insurance_url?: string | null
          license_number?: string | null
          license_url?: string | null
          mobile_banking_number?: string | null
          mobile_banking_type?: string | null
          mother_name?: string | null
          name?: string
          nid_number?: string | null
          occupation?: string | null
          permanent_address?: string | null
          phone?: string
          photo_url?: string | null
          police_clearance_url?: string | null
          present_address?: string | null
          proposed_password?: string | null
          security_deposit_amount?: number | null
          smartphone_model?: string | null
          status?: string
          tax_token_url?: string | null
          updated_at?: string
          utility_bill_url?: string | null
          vehicle_type?: string | null
        }
        Relationships: []
      }
      rider_cod_ledger: {
        Row: {
          amount: number
          base_payout: number
          bonus_amount: number
          collected_at: string
          earning: number
          id: string
          notes: string | null
          online_order_id: string
          penalty_amount: number
          rider_id: string
          settled_at: string | null
          tip_amount: number
        }
        Insert: {
          amount: number
          base_payout?: number
          bonus_amount?: number
          collected_at?: string
          earning?: number
          id?: string
          notes?: string | null
          online_order_id: string
          penalty_amount?: number
          rider_id: string
          settled_at?: string | null
          tip_amount?: number
        }
        Update: {
          amount?: number
          base_payout?: number
          bonus_amount?: number
          collected_at?: string
          earning?: number
          id?: string
          notes?: string | null
          online_order_id?: string
          penalty_amount?: number
          rider_id?: string
          settled_at?: string | null
          tip_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "rider_cod_ledger_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_cod_ledger_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_cod_ledger_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_cod_ledger_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_gps_anomalies: {
        Row: {
          anomaly_type: string
          created_at: string
          distance_m: number
          id: string
          new_lat: number
          new_lng: number
          notes: string | null
          prev_lat: number | null
          prev_lng: number | null
          reviewed: boolean
          reviewed_at: string | null
          rider_id: string
          seconds_gap: number
          speed_kmh: number
        }
        Insert: {
          anomaly_type?: string
          created_at?: string
          distance_m: number
          id?: string
          new_lat: number
          new_lng: number
          notes?: string | null
          prev_lat?: number | null
          prev_lng?: number | null
          reviewed?: boolean
          reviewed_at?: string | null
          rider_id: string
          seconds_gap: number
          speed_kmh: number
        }
        Update: {
          anomaly_type?: string
          created_at?: string
          distance_m?: number
          id?: string
          new_lat?: number
          new_lng?: number
          notes?: string | null
          prev_lat?: number | null
          prev_lng?: number | null
          reviewed?: boolean
          reviewed_at?: string | null
          rider_id?: string
          seconds_gap?: number
          speed_kmh?: number
        }
        Relationships: [
          {
            foreignKeyName: "rider_gps_anomalies_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_gps_anomalies_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_issue_reports: {
        Row: {
          admin_note: string | null
          category: string
          created_at: string
          description: string
          id: string
          online_order_id: string | null
          resolved_at: string | null
          rider_id: string
          status: string
        }
        Insert: {
          admin_note?: string | null
          category: string
          created_at?: string
          description: string
          id?: string
          online_order_id?: string | null
          resolved_at?: string | null
          rider_id: string
          status?: string
        }
        Update: {
          admin_note?: string | null
          category?: string
          created_at?: string
          description?: string
          id?: string
          online_order_id?: string | null
          resolved_at?: string | null
          rider_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_issue_reports_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_issue_reports_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_issue_reports_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_issue_reports_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_order_requests: {
        Row: {
          distance_km: number | null
          expires_at: string
          id: string
          online_order_id: string
          priority: number
          responded_at: string | null
          rider_id: string
          sent_at: string
          status: string
        }
        Insert: {
          distance_km?: number | null
          expires_at?: string
          id?: string
          online_order_id: string
          priority?: number
          responded_at?: string | null
          rider_id: string
          sent_at?: string
          status?: string
        }
        Update: {
          distance_km?: number | null
          expires_at?: string
          id?: string
          online_order_id?: string
          priority?: number
          responded_at?: string | null
          rider_id?: string
          sent_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_order_requests_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_order_requests_online_order_id_fkey"
            columns: ["online_order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_order_requests_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_order_requests_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_payout_accounts: {
        Row: {
          account_name: string
          account_number: string
          branch: string | null
          created_at: string
          id: string
          is_default: boolean
          method: string
          rider_id: string
          updated_at: string
        }
        Insert: {
          account_name: string
          account_number: string
          branch?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          method: string
          rider_id: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          branch?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          method?: string
          rider_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_payout_accounts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_payout_accounts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_peak_bonus_log: {
        Row: {
          amount: number
          created_at: string
          id: string
          order_id: string
          peak_window: string
          rider_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          order_id: string
          peak_window: string
          rider_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          order_id?: string
          peak_window?: string
          rider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_peak_bonus_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_peak_bonus_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_peak_bonus_log_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_peak_bonus_log_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_quest_progress: {
        Row: {
          amount: number
          created_at: string
          deliveries: number
          id: string
          quest_day: string
          rider_id: string
          tier: number
        }
        Insert: {
          amount: number
          created_at?: string
          deliveries: number
          id?: string
          quest_day: string
          rider_id: string
          tier: number
        }
        Update: {
          amount?: number
          created_at?: string
          deliveries?: number
          id?: string
          quest_day?: string
          rider_id?: string
          tier?: number
        }
        Relationships: [
          {
            foreignKeyName: "rider_quest_progress_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_quest_progress_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_score_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          order_id: string | null
          points: number
          reason: string | null
          resulting_score: number | null
          rider_id: string
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          order_id?: string | null
          points: number
          reason?: string | null
          resulting_score?: number | null
          rider_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          order_id?: string | null
          points?: number
          reason?: string | null
          resulting_score?: number | null
          rider_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_score_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_score_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_score_events_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_score_events_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_settlement_requests: {
        Row: {
          accepted_terms: boolean
          account_info: string | null
          admin_note: string | null
          amount: number
          created_at: string
          id: string
          method: string
          payout_account_id: string | null
          proof_image_url: string | null
          request_type: string
          requested_at: string
          resolved_at: string | null
          rider_id: string
          rider_note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          accepted_terms?: boolean
          account_info?: string | null
          admin_note?: string | null
          amount: number
          created_at?: string
          id?: string
          method?: string
          payout_account_id?: string | null
          proof_image_url?: string | null
          request_type?: string
          requested_at?: string
          resolved_at?: string | null
          rider_id: string
          rider_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_terms?: boolean
          account_info?: string | null
          admin_note?: string | null
          amount?: number
          created_at?: string
          id?: string
          method?: string
          payout_account_id?: string | null
          proof_image_url?: string | null
          request_type?: string
          requested_at?: string
          resolved_at?: string | null
          rider_id?: string
          rider_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_settlement_requests_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "rider_payout_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_settlement_requests_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_settlement_requests_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_sos_alerts: {
        Row: {
          admin_note: string | null
          created_at: string
          id: string
          lat: number | null
          lng: number | null
          note: string | null
          order_id: string | null
          resolved_at: string | null
          rider_id: string
          status: string
        }
        Insert: {
          admin_note?: string | null
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          note?: string | null
          order_id?: string | null
          resolved_at?: string | null
          rider_id: string
          status?: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          note?: string | null
          order_id?: string | null
          resolved_at?: string | null
          rider_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rider_sos_alerts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_sos_alerts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "online_orders_full"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rider_sos_alerts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_sos_alerts_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: false
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      rider_targets: {
        Row: {
          created_at: string
          current_streak: number
          daily_target: number
          id: string
          last_completed_date: string | null
          longest_streak: number
          rider_id: string
          streak_bonus_amount: number
          updated_at: string
          weekly_target: number
        }
        Insert: {
          created_at?: string
          current_streak?: number
          daily_target?: number
          id?: string
          last_completed_date?: string | null
          longest_streak?: number
          rider_id: string
          streak_bonus_amount?: number
          updated_at?: string
          weekly_target?: number
        }
        Update: {
          created_at?: string
          current_streak?: number
          daily_target?: number
          id?: string
          last_completed_date?: string | null
          longest_streak?: number
          rider_id?: string
          streak_bonus_amount?: number
          updated_at?: string
          weekly_target?: number
        }
        Relationships: [
          {
            foreignKeyName: "rider_targets_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: true
            referencedRelation: "rider_performance_summary"
            referencedColumns: ["rider_id"]
          },
          {
            foreignKeyName: "rider_targets_rider_id_fkey"
            columns: ["rider_id"]
            isOneToOne: true
            referencedRelation: "riders"
            referencedColumns: ["id"]
          },
        ]
      }
      riders: {
        Row: {
          accepted_count: number
          auto_status: string
          cancelled_count: number
          commission_per_order: number
          complaints_count: number
          created_at: string
          current_lat: number | null
          current_lng: number | null
          dark_mode: boolean
          expired_count: number
          id: string
          is_active: boolean
          is_online: boolean
          last_delivered_at: string | null
          last_inactive_reminder_at: string | null
          last_ping_at: string | null
          late_count: number
          license_expiry: string | null
          location_updated_at: string | null
          max_concurrent: number
          name: string
          nid_expiry: string | null
          nid_number: string | null
          no_show_count: number
          on_time_count: number
          peak_bonus_earned: number
          phone: string
          quest_bonus_earned: number
          rating: number
          rejected_count: number
          score: number
          tier: string
          total_cod_collected: number
          total_deliveries: number
          total_earnings: number
          total_ratings: number
          updated_at: string
          user_id: string
          vehicle_no: string | null
          vehicle_type: string
          verification_status: string
          wallet_balance: number
        }
        Insert: {
          accepted_count?: number
          auto_status?: string
          cancelled_count?: number
          commission_per_order?: number
          complaints_count?: number
          created_at?: string
          current_lat?: number | null
          current_lng?: number | null
          dark_mode?: boolean
          expired_count?: number
          id?: string
          is_active?: boolean
          is_online?: boolean
          last_delivered_at?: string | null
          last_inactive_reminder_at?: string | null
          last_ping_at?: string | null
          late_count?: number
          license_expiry?: string | null
          location_updated_at?: string | null
          max_concurrent?: number
          name: string
          nid_expiry?: string | null
          nid_number?: string | null
          no_show_count?: number
          on_time_count?: number
          peak_bonus_earned?: number
          phone: string
          quest_bonus_earned?: number
          rating?: number
          rejected_count?: number
          score?: number
          tier?: string
          total_cod_collected?: number
          total_deliveries?: number
          total_earnings?: number
          total_ratings?: number
          updated_at?: string
          user_id: string
          vehicle_no?: string | null
          vehicle_type?: string
          verification_status?: string
          wallet_balance?: number
        }
        Update: {
          accepted_count?: number
          auto_status?: string
          cancelled_count?: number
          commission_per_order?: number
          complaints_count?: number
          created_at?: string
          current_lat?: number | null
          current_lng?: number | null
          dark_mode?: boolean
          expired_count?: number
          id?: string
          is_active?: boolean
          is_online?: boolean
          last_delivered_at?: string | null
          last_inactive_reminder_at?: string | null
          last_ping_at?: string | null
          late_count?: number
          license_expiry?: string | null
          location_updated_at?: string | null
          max_concurrent?: number
          name?: string
          nid_expiry?: string | null
          nid_number?: string | null
          no_show_count?: number
          on_time_count?: number
          peak_bonus_earned?: number
          phone?: string
          quest_bonus_earned?: number
          rating?: number
          rejected_count?: number
          score?: number
          tier?: string
          total_cod_collected?: number
          total_deliveries?: number
          total_earnings?: number
          total_ratings?: number
          updated_at?: string
          user_id?: string
          vehicle_no?: string | null
          vehicle_type?: string
          verification_status?: string
          wallet_balance?: number
        }
        Relationships: []
      }
      scheduled_notifications: {
        Row: {
          body: string
          created_at: string
          customer_phone: string | null
          id: string
          kind: string
          payload: Json
          scheduled_for: string
          sent_at: string | null
          status: string
          title: string
          user_id: string | null
        }
        Insert: {
          body: string
          created_at?: string
          customer_phone?: string | null
          id?: string
          kind: string
          payload?: Json
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          title: string
          user_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          customer_phone?: string | null
          id?: string
          kind?: string
          payload?: Json
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      service_kill_switches: {
        Row: {
          category: string
          description: string | null
          enabled: boolean
          key: string
          label: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category: string
          description?: string | null
          enabled?: boolean
          key: string
          label: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          description?: string | null
          enabled?: boolean
          key?: string
          label?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      spin_results: {
        Row: {
          admin_note: string | null
          created_at: string
          customer_phone: string
          id: string
          order_id: string | null
          prize_label: string
          prize_template_id: string | null
          prize_type: string
          prize_value: number
          redeemed_at: string | null
          restaurant_id: string
          social_post_url: string | null
          social_screenshot_url: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          admin_note?: string | null
          created_at?: string
          customer_phone: string
          id?: string
          order_id?: string | null
          prize_label: string
          prize_template_id?: string | null
          prize_type: string
          prize_value?: number
          redeemed_at?: string | null
          restaurant_id: string
          social_post_url?: string | null
          social_screenshot_url?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          customer_phone?: string
          id?: string
          order_id?: string | null
          prize_label?: string
          prize_template_id?: string | null
          prize_type?: string
          prize_value?: number
          redeemed_at?: string | null
          restaurant_id?: string
          social_post_url?: string | null
          social_screenshot_url?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spin_results_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spin_results_prize_template_id_fkey"
            columns: ["prize_template_id"]
            isOneToOne: false
            referencedRelation: "prize_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spin_results_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "spin_results_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "spin_results_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spin_results_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_attendance: {
        Row: {
          check_in_at: string
          check_out_at: string | null
          created_at: string
          id: string
          notes: string | null
          restaurant_id: string
          staff_id: string
          total_minutes: number | null
        }
        Insert: {
          check_in_at?: string
          check_out_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          restaurant_id: string
          staff_id: string
          total_minutes?: number | null
        }
        Update: {
          check_in_at?: string
          check_out_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          restaurant_id?: string
          staff_id?: string
          total_minutes?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_attendance_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "staff_attendance_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "staff_attendance_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_attendance_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_attendance_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_members: {
        Row: {
          created_at: string
          hourly_rate: number
          id: string
          is_active: boolean
          is_locked: boolean
          locked_at: string | null
          locked_reason: string | null
          name: string
          phone: string | null
          pin_code: string | null
          restaurant_id: string
          staff_role: Database["public"]["Enums"]["staff_role"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          hourly_rate?: number
          id?: string
          is_active?: boolean
          is_locked?: boolean
          locked_at?: string | null
          locked_reason?: string | null
          name: string
          phone?: string | null
          pin_code?: string | null
          restaurant_id: string
          staff_role?: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          hourly_rate?: number
          id?: string
          is_active?: boolean
          is_locked?: boolean
          locked_at?: string | null
          locked_reason?: string | null
          name?: string
          phone?: string | null
          pin_code?: string | null
          restaurant_id?: string
          staff_role?: Database["public"]["Enums"]["staff_role"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "staff_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "staff_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_members_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_tips: {
        Row: {
          balance: number
          restaurant_id: string
          staff_id: string
          total_earned: number
          total_paid_out: number
          updated_at: string
        }
        Insert: {
          balance?: number
          restaurant_id: string
          staff_id: string
          total_earned?: number
          total_paid_out?: number
          updated_at?: string
        }
        Update: {
          balance?: number
          restaurant_id?: string
          staff_id?: string
          total_earned?: number
          total_paid_out?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_tips_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "staff_tips_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "staff_tips_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_tips_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_tips_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: true
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      support_conversations: {
        Row: {
          admin_unread_count: number
          created_at: string
          id: string
          last_message_at: string
          owner_email: string
          owner_name: string
          owner_unread_count: number
          owner_user_id: string
          restaurant_id: string
          status: string
          subject: string
          updated_at: string
        }
        Insert: {
          admin_unread_count?: number
          created_at?: string
          id?: string
          last_message_at?: string
          owner_email: string
          owner_name: string
          owner_unread_count?: number
          owner_user_id: string
          restaurant_id: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          admin_unread_count?: number
          created_at?: string
          id?: string
          last_message_at?: string
          owner_email?: string
          owner_name?: string
          owner_unread_count?: number
          owner_user_id?: string
          restaurant_id?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_name: string
          sender_role: string
          sender_user_id: string
        }
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_name: string
          sender_role: string
          sender_user_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_name?: string
          sender_role?: string
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      surprise_coupons: {
        Row: {
          code: string
          created_at: string
          customer_phone: string | null
          device_id: string
          discount_percent: number
          expires_at: string
          free_item_text: string | null
          id: string
          is_redeemed: boolean
          redeemed_at: string | null
          redeemed_order_id: string | null
          restaurant_id: string
          reward_label: string
          source: string
          survey_id: string | null
        }
        Insert: {
          code: string
          created_at?: string
          customer_phone?: string | null
          device_id: string
          discount_percent?: number
          expires_at?: string
          free_item_text?: string | null
          id?: string
          is_redeemed?: boolean
          redeemed_at?: string | null
          redeemed_order_id?: string | null
          restaurant_id: string
          reward_label: string
          source?: string
          survey_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          customer_phone?: string | null
          device_id?: string
          discount_percent?: number
          expires_at?: string
          free_item_text?: string | null
          id?: string
          is_redeemed?: boolean
          redeemed_at?: string | null
          redeemed_order_id?: string | null
          restaurant_id?: string
          reward_label?: string
          source?: string
          survey_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "surprise_coupons_redeemed_order_id_fkey"
            columns: ["redeemed_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprise_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "surprise_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "surprise_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprise_coupons_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "surprise_coupons_survey_id_fkey"
            columns: ["survey_id"]
            isOneToOne: false
            referencedRelation: "customer_surveys"
            referencedColumns: ["id"]
          },
        ]
      }
      tier_feature_matrix: {
        Row: {
          credit_enabled: boolean
          description: string | null
          feature_key: string
          free_enabled: boolean
          label: string
          platinum_enabled: boolean
          pro_enabled: boolean
          sort_order: number
          updated_at: string
        }
        Insert: {
          credit_enabled?: boolean
          description?: string | null
          feature_key: string
          free_enabled?: boolean
          label: string
          platinum_enabled?: boolean
          pro_enabled?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          credit_enabled?: boolean
          description?: string | null
          feature_key?: string
          free_enabled?: boolean
          label?: string
          platinum_enabled?: boolean
          pro_enabled?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      tip_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          note: string | null
          order_id: string | null
          pos_sale_id: string | null
          recorded_by: string | null
          restaurant_id: string
          source: string | null
          staff_id: string
          type: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string | null
          pos_sale_id?: string | null
          recorded_by?: string | null
          restaurant_id: string
          source?: string | null
          staff_id: string
          type?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
          order_id?: string | null
          pos_sale_id?: string | null
          recorded_by?: string | null
          restaurant_id?: string
          source?: string | null
          staff_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "tip_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tip_transactions_pos_sale_id_fkey"
            columns: ["pos_sale_id"]
            isOneToOne: false
            referencedRelation: "pos_sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tip_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "tip_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "tip_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tip_transactions_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tip_transactions_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      upsell_rules: {
        Row: {
          created_at: string
          discount_percent: number
          id: string
          is_active: boolean
          restaurant_id: string
          special_price: number | null
          suggested_item_id: string
          trigger_item_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_percent?: number
          id?: string
          is_active?: boolean
          restaurant_id: string
          special_price?: number | null
          suggested_item_id: string
          trigger_item_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_percent?: number
          id?: string
          is_active?: boolean
          restaurant_id?: string
          special_price?: number | null
          suggested_item_id?: string
          trigger_item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "upsell_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "upsell_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "upsell_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsell_rules_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsell_rules_suggested_item_id_fkey"
            columns: ["suggested_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsell_rules_suggested_item_id_fkey"
            columns: ["suggested_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsell_rules_trigger_item_id_fkey"
            columns: ["trigger_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsell_rules_trigger_item_id_fkey"
            columns: ["trigger_item_id"]
            isOneToOne: false
            referencedRelation: "popular_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_devices: {
        Row: {
          device_fingerprint: string
          device_name: string | null
          first_seen_at: string
          id: string
          ip_address: string | null
          last_seen_at: string
          platform: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          device_fingerprint: string
          device_name?: string | null
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          last_seen_at?: string
          platform?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          device_fingerprint?: string
          device_name?: string | null
          first_seen_at?: string
          id?: string
          ip_address?: string | null
          last_seen_at?: string
          platform?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          restaurant_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          restaurant_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          restaurant_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      waiter_calls: {
        Row: {
          created_at: string
          id: string
          restaurant_id: string
          status: string
          table_number: number
        }
        Insert: {
          created_at?: string
          id?: string
          restaurant_id: string
          status?: string
          table_number: number
        }
        Update: {
          created_at?: string
          id?: string
          restaurant_id?: string
          status?: string
          table_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "waiter_calls_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "waiter_calls_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "waiter_calls_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiter_calls_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_campaign_recipients: {
        Row: {
          campaign_id: string
          created_at: string
          customer_name: string | null
          customer_phone: string
          id: string
          personalized_message: string
          sent: boolean
          sent_at: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          customer_name?: string | null
          customer_phone: string
          id?: string
          personalized_message: string
          sent?: boolean
          sent_at?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          customer_name?: string | null
          customer_phone?: string
          id?: string
          personalized_message?: string
          sent?: boolean
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_campaigns: {
        Row: {
          actual_cost: number | null
          actual_sent_count: number | null
          admin_note: string | null
          admin_user_id: string | null
          audience: Database["public"]["Enums"]["wa_audience"]
          audience_filter: Json | null
          completed_at: string | null
          created_at: string
          estimated_cost: number
          id: string
          message_template: string
          name: string
          per_message_rate: number
          recipients_count: number
          requested_count: number
          restaurant_id: string
          sent_count: number
          status: Database["public"]["Enums"]["wa_campaign_status"]
          submitted_at: string | null
          updated_at: string
        }
        Insert: {
          actual_cost?: number | null
          actual_sent_count?: number | null
          admin_note?: string | null
          admin_user_id?: string | null
          audience?: Database["public"]["Enums"]["wa_audience"]
          audience_filter?: Json | null
          completed_at?: string | null
          created_at?: string
          estimated_cost?: number
          id?: string
          message_template: string
          name: string
          per_message_rate?: number
          recipients_count?: number
          requested_count?: number
          restaurant_id: string
          sent_count?: number
          status?: Database["public"]["Enums"]["wa_campaign_status"]
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          actual_cost?: number | null
          actual_sent_count?: number | null
          admin_note?: string | null
          admin_user_id?: string | null
          audience?: Database["public"]["Enums"]["wa_audience"]
          audience_filter?: Json | null
          completed_at?: string | null
          created_at?: string
          estimated_cost?: number
          id?: string
          message_template?: string
          name?: string
          per_message_rate?: number
          recipients_count?: number
          requested_count?: number
          restaurant_id?: string
          sent_count?: number
          status?: Database["public"]["Enums"]["wa_campaign_status"]
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "whatsapp_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "whatsapp_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_campaigns_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_credit_requests: {
        Row: {
          admin_note: string | null
          bdt_amount: number
          bkash_number: string | null
          bkash_trx_id: string | null
          created_at: string
          credits_amount: number
          id: string
          restaurant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          admin_note?: string | null
          bdt_amount?: number
          bkash_number?: string | null
          bkash_trx_id?: string | null
          created_at?: string
          credits_amount: number
          id?: string
          restaurant_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          admin_note?: string | null
          bdt_amount?: number
          bkash_number?: string | null
          bkash_trx_id?: string | null
          created_at?: string
          credits_amount?: number
          id?: string
          restaurant_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_credit_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "whatsapp_credit_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "whatsapp_credit_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_credit_requests_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_credits: {
        Row: {
          balance: number
          created_at: string
          id: string
          restaurant_id: string
          total_purchased: number
          total_sent: number
          updated_at: string
        }
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          restaurant_id: string
          total_purchased?: number
          total_sent?: number
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          restaurant_id?: string
          total_purchased?: number
          total_sent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "whatsapp_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "whatsapp_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_credits_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: true
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      admin_restaurant_stats: {
        Row: {
          menu_count: number | null
          orders_count: number | null
          restaurant_id: string | null
          revenue: number | null
        }
        Relationships: []
      }
      business_kpi_summary: {
        Row: {
          aov: number | null
          avg_delivery_minutes: number | null
          cancellation_rate: number | null
          cancelled_30d: number | null
          churn_rate: number | null
          clv_estimate: number | null
          dau: number | null
          delivered_count_30d: number | null
          delivery_success_rate: number | null
          gmv_30d: number | null
          mau: number | null
          repeat_order_rate: number | null
          rider_utilization_rate: number | null
          total_orders_30d: number | null
        }
        Relationships: []
      }
      online_orders_full: {
        Row: {
          actual_delivery_minutes: number | null
          assignment_attempts: number | null
          batch_id: string | null
          batch_sequence: number | null
          cancelled_at: string | null
          cancelled_by: string | null
          client_uuid: string | null
          created_at: string | null
          customer_address: string | null
          customer_eta_notified_stage: number | null
          customer_lat: number | null
          customer_lng: number | null
          customer_name: string | null
          customer_phone: string | null
          delivered_at: string | null
          delivered_lat: number | null
          delivered_lng: number | null
          delivery_charge: number | null
          delivery_fee: number | null
          delivery_otp: string | null
          delivery_otp_expires_at: string | null
          delivery_proof_url: string | null
          distance_km: number | null
          entry_user_id: string | null
          expected_eta_minutes: number | null
          fraud_flags: Json | null
          fulfillment_type: string | null
          group_code: string | null
          id: string | null
          items: Json | null
          notes: string | null
          on_the_way_at: string | null
          order_code: string | null
          payment_method:
            | Database["public"]["Enums"]["online_payment_method"]
            | null
          payment_received: boolean | null
          payment_trx_id: string | null
          picked_up_at: string | null
          pickup_code: string | null
          pickup_verified_at: string | null
          platform_fee: number | null
          refund_status: string | null
          restaurant_id: string | null
          rider_assigned_at: string | null
          rider_eta_minutes: number | null
          rider_id: string | null
          rider_lat: number | null
          rider_lng: number | null
          rider_location_updated_at: string | null
          rider_payout: number | null
          rider_phone: string | null
          scheduled_for: string | null
          service_details: Json | null
          service_type:
            | Database["public"]["Enums"]["online_service_type"]
            | null
          source: Database["public"]["Enums"]["online_order_source"] | null
          status: Database["public"]["Enums"]["online_order_status"] | null
          subtotal: number | null
          surge_multiplier_applied: number | null
          total: number | null
          updated_at: string | null
          user_id: string | null
          was_late: boolean | null
        }
        Insert: {
          actual_delivery_minutes?: number | null
          assignment_attempts?: number | null
          batch_id?: string | null
          batch_sequence?: number | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_uuid?: string | null
          created_at?: string | null
          customer_address?: string | null
          customer_eta_notified_stage?: number | null
          customer_lat?: number | null
          customer_lng?: number | null
          customer_name?: string | null
          customer_phone?: string | null
          delivered_at?: string | null
          delivered_lat?: number | null
          delivered_lng?: number | null
          delivery_charge?: number | null
          delivery_fee?: number | null
          delivery_otp?: string | null
          delivery_otp_expires_at?: string | null
          delivery_proof_url?: string | null
          distance_km?: number | null
          entry_user_id?: string | null
          expected_eta_minutes?: number | null
          fraud_flags?: Json | null
          fulfillment_type?: string | null
          group_code?: string | null
          id?: string | null
          items?: Json | null
          notes?: string | null
          on_the_way_at?: string | null
          order_code?: string | null
          payment_method?:
            | Database["public"]["Enums"]["online_payment_method"]
            | null
          payment_received?: boolean | null
          payment_trx_id?: string | null
          picked_up_at?: string | null
          pickup_code?: string | null
          pickup_verified_at?: string | null
          platform_fee?: number | null
          refund_status?: string | null
          restaurant_id?: string | null
          rider_assigned_at?: string | null
          rider_eta_minutes?: number | null
          rider_id?: string | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_location_updated_at?: string | null
          rider_payout?: number | null
          rider_phone?: string | null
          scheduled_for?: string | null
          service_details?: Json | null
          service_type?:
            | Database["public"]["Enums"]["online_service_type"]
            | null
          source?: Database["public"]["Enums"]["online_order_source"] | null
          status?: Database["public"]["Enums"]["online_order_status"] | null
          subtotal?: number | null
          surge_multiplier_applied?: number | null
          total?: number | null
          updated_at?: string | null
          user_id?: string | null
          was_late?: boolean | null
        }
        Update: {
          actual_delivery_minutes?: number | null
          assignment_attempts?: number | null
          batch_id?: string | null
          batch_sequence?: number | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_uuid?: string | null
          created_at?: string | null
          customer_address?: string | null
          customer_eta_notified_stage?: number | null
          customer_lat?: number | null
          customer_lng?: number | null
          customer_name?: string | null
          customer_phone?: string | null
          delivered_at?: string | null
          delivered_lat?: number | null
          delivered_lng?: number | null
          delivery_charge?: number | null
          delivery_fee?: number | null
          delivery_otp?: string | null
          delivery_otp_expires_at?: string | null
          delivery_proof_url?: string | null
          distance_km?: number | null
          entry_user_id?: string | null
          expected_eta_minutes?: number | null
          fraud_flags?: Json | null
          fulfillment_type?: string | null
          group_code?: string | null
          id?: string | null
          items?: Json | null
          notes?: string | null
          on_the_way_at?: string | null
          order_code?: string | null
          payment_method?:
            | Database["public"]["Enums"]["online_payment_method"]
            | null
          payment_received?: boolean | null
          payment_trx_id?: string | null
          picked_up_at?: string | null
          pickup_code?: string | null
          pickup_verified_at?: string | null
          platform_fee?: number | null
          refund_status?: string | null
          restaurant_id?: string | null
          rider_assigned_at?: string | null
          rider_eta_minutes?: number | null
          rider_id?: string | null
          rider_lat?: number | null
          rider_lng?: number | null
          rider_location_updated_at?: string | null
          rider_payout?: number | null
          rider_phone?: string | null
          scheduled_for?: string | null
          service_details?: Json | null
          service_type?:
            | Database["public"]["Enums"]["online_service_type"]
            | null
          source?: Database["public"]["Enums"]["online_order_source"] | null
          status?: Database["public"]["Enums"]["online_order_status"] | null
          subtotal?: number | null
          surge_multiplier_applied?: number | null
          total?: number | null
          updated_at?: string | null
          user_id?: string | null
          was_late?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "online_orders_entry_user_id_fkey"
            columns: ["entry_user_id"]
            isOneToOne: false
            referencedRelation: "entry_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings_public: {
        Row: {
          app_link: string | null
          app_name: string | null
          app_tagline: string | null
          fee_percent: number | null
          gift_card_tagline: string | null
          happy_hour_discount_percent: number | null
          happy_hour_enabled: boolean | null
          happy_hour_end: string | null
          happy_hour_start: string | null
          id: number | null
          loyalty_earn_percent: number | null
          loyalty_enabled: boolean | null
          loyalty_max_redeem_percent: number | null
          loyalty_min_redeem_points: number | null
          updated_at: string | null
        }
        Insert: {
          app_link?: string | null
          app_name?: string | null
          app_tagline?: string | null
          fee_percent?: number | null
          gift_card_tagline?: string | null
          happy_hour_discount_percent?: number | null
          happy_hour_enabled?: boolean | null
          happy_hour_end?: string | null
          happy_hour_start?: string | null
          id?: number | null
          loyalty_earn_percent?: number | null
          loyalty_enabled?: boolean | null
          loyalty_max_redeem_percent?: number | null
          loyalty_min_redeem_points?: number | null
          updated_at?: string | null
        }
        Update: {
          app_link?: string | null
          app_name?: string | null
          app_tagline?: string | null
          fee_percent?: number | null
          gift_card_tagline?: string | null
          happy_hour_discount_percent?: number | null
          happy_hour_enabled?: boolean | null
          happy_hour_end?: string | null
          happy_hour_start?: string | null
          id?: number | null
          loyalty_earn_percent?: number | null
          loyalty_enabled?: boolean | null
          loyalty_max_redeem_percent?: number | null
          loyalty_min_redeem_points?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      popular_menu_items: {
        Row: {
          id: string | null
          image: string | null
          name: string | null
          name_bn: string | null
          order_count_30d: number | null
          order_count_total: number | null
          popularity_badge: string | null
          price: number | null
          restaurant_id: string | null
        }
        Insert: {
          id?: string | null
          image?: string | null
          name?: string | null
          name_bn?: string | null
          order_count_30d?: number | null
          order_count_total?: number | null
          popularity_badge?: never
          price?: number | null
          restaurant_id?: string | null
        }
        Update: {
          id?: string | null
          image?: string | null
          name?: string | null
          name_bn?: string | null
          order_count_30d?: number | null
          order_count_total?: number | null
          popularity_badge?: never
          price?: number | null
          restaurant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
      public_winners_feed: {
        Row: {
          created_at: string | null
          id: string | null
          prize_label: string | null
          prize_type: string | null
          restaurant_name: string | null
          restaurant_slug: string | null
          table_number: number | null
        }
        Relationships: []
      }
      restaurant_ranking_score: {
        Row: {
          acceptance_pct: number | null
          avg_delivery_minutes: number | null
          is_fast: boolean | null
          is_new: boolean | null
          is_trending: boolean | null
          logo_url: string | null
          name: string | null
          online_categories: string[] | null
          orders_30d: number | null
          orders_today: number | null
          ranking_score: number | null
          rating_avg: number | null
          restaurant_id: string | null
        }
        Relationships: []
      }
      restaurants_public: {
        Row: {
          address: string | null
          banner_url: string | null
          billing_mode: string | null
          custom_domain: string | null
          fb_pixel_id: string | null
          ga_measurement_id: string | null
          google_place_id: string | null
          google_review_required_for_gift: boolean | null
          google_review_threshold: number | null
          gtm_container_id: string | null
          id: string | null
          is_approved: boolean | null
          is_suspended: boolean | null
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          name: string | null
          phone: string | null
          preorder_enabled: boolean | null
          preorder_lead_minutes: number | null
          primary_color: string | null
          reservation_advance_amount: number | null
          reservation_enabled: boolean | null
          reservation_min_lead_hours: number | null
          slug: string | null
          spin_auto_verify: boolean | null
          spin_enabled: boolean | null
          spin_win_rate: number | null
          tagline: string | null
          tier: Database["public"]["Enums"]["subscription_tier"] | null
          tier_expires_at: string | null
          tier_features_enabled: boolean | null
          tracking_active: boolean | null
          weather_cache: Json | null
          weather_cached_at: string | null
          weather_suggestions_enabled: boolean | null
          weather_tagline_cold_bn: string | null
          weather_tagline_cold_en: string | null
          weather_tagline_hot_bn: string | null
          weather_tagline_hot_en: string | null
          weather_tagline_rainy_bn: string | null
          weather_tagline_rainy_en: string | null
        }
        Insert: {
          address?: string | null
          banner_url?: string | null
          billing_mode?: string | null
          custom_domain?: string | null
          fb_pixel_id?: string | null
          ga_measurement_id?: string | null
          google_place_id?: string | null
          google_review_required_for_gift?: boolean | null
          google_review_threshold?: number | null
          gtm_container_id?: string | null
          id?: string | null
          is_approved?: boolean | null
          is_suspended?: boolean | null
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          name?: string | null
          phone?: string | null
          preorder_enabled?: boolean | null
          preorder_lead_minutes?: number | null
          primary_color?: string | null
          reservation_advance_amount?: number | null
          reservation_enabled?: boolean | null
          reservation_min_lead_hours?: number | null
          slug?: string | null
          spin_auto_verify?: boolean | null
          spin_enabled?: boolean | null
          spin_win_rate?: number | null
          tagline?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"] | null
          tier_expires_at?: string | null
          tier_features_enabled?: boolean | null
          tracking_active?: boolean | null
          weather_cache?: Json | null
          weather_cached_at?: string | null
          weather_suggestions_enabled?: boolean | null
          weather_tagline_cold_bn?: string | null
          weather_tagline_cold_en?: string | null
          weather_tagline_hot_bn?: string | null
          weather_tagline_hot_en?: string | null
          weather_tagline_rainy_bn?: string | null
          weather_tagline_rainy_en?: string | null
        }
        Update: {
          address?: string | null
          banner_url?: string | null
          billing_mode?: string | null
          custom_domain?: string | null
          fb_pixel_id?: string | null
          ga_measurement_id?: string | null
          google_place_id?: string | null
          google_review_required_for_gift?: boolean | null
          google_review_threshold?: number | null
          gtm_container_id?: string | null
          id?: string | null
          is_approved?: boolean | null
          is_suspended?: boolean | null
          latitude?: number | null
          logo_url?: string | null
          longitude?: number | null
          name?: string | null
          phone?: string | null
          preorder_enabled?: boolean | null
          preorder_lead_minutes?: number | null
          primary_color?: string | null
          reservation_advance_amount?: number | null
          reservation_enabled?: boolean | null
          reservation_min_lead_hours?: number | null
          slug?: string | null
          spin_auto_verify?: boolean | null
          spin_enabled?: boolean | null
          spin_win_rate?: number | null
          tagline?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"] | null
          tier_expires_at?: string | null
          tier_features_enabled?: boolean | null
          tracking_active?: boolean | null
          weather_cache?: Json | null
          weather_cached_at?: string | null
          weather_suggestions_enabled?: boolean | null
          weather_tagline_cold_bn?: string | null
          weather_tagline_cold_en?: string | null
          weather_tagline_hot_bn?: string | null
          weather_tagline_hot_en?: string | null
          weather_tagline_rainy_bn?: string | null
          weather_tagline_rainy_en?: string | null
        }
        Relationships: []
      }
      rider_performance_summary: {
        Row: {
          acceptance_rate_pct: number | null
          accepted_count: number | null
          cancellation_rate_pct: number | null
          cancelled_count: number | null
          expired_count: number | null
          late_count: number | null
          late_rate_pct: number | null
          name: string | null
          rating: number | null
          rejected_count: number | null
          rider_id: string | null
          total_deliveries: number | null
          total_ratings: number | null
        }
        Insert: {
          acceptance_rate_pct?: never
          accepted_count?: number | null
          cancellation_rate_pct?: never
          cancelled_count?: number | null
          expired_count?: number | null
          late_count?: number | null
          late_rate_pct?: never
          name?: string | null
          rating?: number | null
          rejected_count?: number | null
          rider_id?: string | null
          total_deliveries?: number | null
          total_ratings?: number | null
        }
        Update: {
          acceptance_rate_pct?: never
          accepted_count?: number | null
          cancellation_rate_pct?: never
          cancelled_count?: number | null
          expired_count?: number | null
          late_count?: number | null
          late_rate_pct?: never
          name?: string | null
          rating?: number | null
          rejected_count?: number | null
          rider_id?: string | null
          total_deliveries?: number | null
          total_ratings?: number | null
        }
        Relationships: []
      }
      suspicious_online_orders: {
        Row: {
          cancelled_count: number | null
          customer_phone: string | null
          last_order_at: string | null
          pending_24h: number | null
          reason: string | null
          restaurant_id: string | null
          risk_level: string | null
          total_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "admin_restaurant_stats"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurant_ranking_score"
            referencedColumns: ["restaurant_id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "online_orders_restaurant_id_fkey"
            columns: ["restaurant_id"]
            isOneToOne: false
            referencedRelation: "restaurants_public"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _assert_admin: { Args: never; Returns: undefined }
      _haversine_km: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      _strip_email_alias: { Args: { p_email: string }; Returns: string }
      adjust_inventory_stock: {
        Args: { _inventory_item_id: string; _new_stock: number; _note?: string }
        Returns: Json
      }
      admin_cancel_wa_campaign: {
        Args: { _campaign_id: string; _reason?: string }
        Returns: Json
      }
      admin_complete_wa_campaign: {
        Args: {
          _actual_sent: number
          _admin_note?: string
          _campaign_id: string
          _final_rate?: number
        }
        Returns: Json
      }
      admin_customer_pings_clustered: {
        Args: {
          days_back?: number
          p_restaurant_id: string
          precision_digits?: number
        }
        Returns: {
          lat: number
          lng: number
          ping_count: number
        }[]
      }
      admin_daily_orders_trend: {
        Args: { days_back?: number }
        Returns: {
          cancelled: number
          day: string
          delivered: number
          gmv: number
          orders: number
        }[]
      }
      admin_finance_summary: {
        Args: { from_ts: string; to_ts: string }
        Returns: {
          delivery_fees: number
          gross_total: number
          order_count: number
          payment_method: string
          platform_fees: number
          status: string
        }[]
      }
      admin_get_restaurant_details: {
        Args: { _restaurant_id: string }
        Returns: Json
      }
      admin_list_restaurant_customers: {
        Args: { _restaurant_id: string }
        Returns: {
          customer_name: string
          first_seen: string
          last_seen: string
          phone: string
          sources: string[]
          total_orders: number
          total_spent: number
        }[]
      }
      admin_loyalty_offers_log: { Args: never; Returns: Json }
      admin_pixel_event_summary: {
        Args: { days_back?: number }
        Returns: {
          failed: number
          last_at: string
          last_success_at: string
          purchases: number
          restaurant_id: string
          revenue: number
          total: number
        }[]
      }
      admin_platform_totals: { Args: never; Returns: Json }
      admin_rider_online_stats: { Args: never; Returns: Json }
      admin_rider_report: {
        Args: { from_ts: string; to_ts: string }
        Returns: {
          cancelled: number
          delivered: number
          payout: number
          rider_id: string
          total_assignments: number
        }[]
      }
      admin_rider_stats_summary: {
        Args: never
        Returns: {
          acceptance_pct: number
          current_load: number
          rider_id: string
          today_deliveries: number
        }[]
      }
      admin_top_customers: {
        Args: { days_back?: number; limit_n?: number }
        Returns: {
          name: string
          orders: number
          phone: string
          spend: number
        }[]
      }
      apply_rider_score_event: {
        Args: {
          p_event_type: string
          p_order_id?: string
          p_points: number
          p_reason?: string
          p_rider_id: string
        }
        Returns: Json
      }
      approve_credit_load: {
        Args: { _approve: boolean; _note?: string; _tx_id: string }
        Returns: Json
      }
      approve_wa_credit_request: {
        Args: { _approve: boolean; _note: string; _request_id: string }
        Returns: Json
      }
      assign_online_order_to_rider: {
        Args: { p_order_id: string }
        Returns: Json
      }
      assign_order_to_staff: {
        Args: { _order_id: string; _staff_id: string }
        Returns: Json
      }
      auto_claim_spin: {
        Args: { _phone: string; _result_id: string }
        Returns: Json
      }
      auto_offline_stale_riders: { Args: never; Returns: number }
      batch_assign_orders: {
        Args: { p_order_ids: string[]; p_rider_id: string }
        Returns: Json
      }
      bootstrap_super_admin: { Args: never; Returns: Json }
      bump_rider_streak: { Args: { _rider_id: string }; Returns: undefined }
      calculate_order_prep_time: { Args: { _items: Json }; Returns: number }
      can_accept_order: { Args: { _restaurant_id: string }; Returns: Json }
      cast_music_vote: {
        Args: { _device_id: string; _restaurant_id: string; _song_id: string }
        Returns: Json
      }
      check_rate_limit: {
        Args: { _key: string; _max_requests?: number; _window_seconds?: number }
        Returns: boolean
      }
      claim_peak_bonus: {
        Args: { p_order_id: string; p_rider_id: string }
        Returns: Json
      }
      claim_quest_bonus: { Args: { p_rider_id: string }; Returns: Json }
      cleanup_old_data: { Args: never; Returns: Json }
      clear_feature_override: {
        Args: { _feature: string; _restaurant_id: string }
        Returns: Json
      }
      compute_delivery_surcharges: {
        Args: { p_base_charge: number; p_base_payout: number }
        Returns: {
          final_charge: number
          final_payout: number
          surcharge_label: string
        }[]
      }
      compute_demand_surge: {
        Args: { p_restaurant_id?: string }
        Returns: Json
      }
      compute_rider_score: {
        Args: { p_dist_km: number; p_max_radius?: number; p_rider_id: string }
        Returns: number
      }
      compute_surge_multiplier: {
        Args: { p_restaurant_id?: string }
        Returns: Json
      }
      credit_staff_tip: {
        Args: {
          _amount: number
          _note?: string
          _order_id?: string
          _pos_sale_id?: string
          _restaurant_id: string
          _source: string
          _staff_id: string
        }
        Returns: Json
      }
      current_customer_phone: { Args: never; Returns: string }
      customer_account_lookup_by_email: {
        Args: { _email: string }
        Returns: {
          email: string
          id: string
          marketing_consent: boolean
          name: string
          phone: string
        }[]
      }
      customer_cancel_online_order: {
        Args: { p_order_id: string }
        Returns: Json
      }
      decide_smart_refund: {
        Args: { _complaint_type: string; _order_id: string }
        Returns: Json
      }
      deduct_inventory_for_order: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      detect_fake_delivery_pattern: {
        Args: { p_rider_id: string }
        Returns: Json
      }
      dispatch_order_to_specific_rider: {
        Args: { p_order_id: string; p_rider_id: string }
        Returns: Json
      }
      enqueue_cart_abandoned: {
        Args: { _customer_phone: string; _restaurant_name: string }
        Returns: undefined
      }
      enqueue_smart_notifications: { Args: never; Returns: number }
      ensure_wa_credits: { Args: { _restaurant_id: string }; Returns: string }
      find_batch_candidate_rider: {
        Args: { p_restaurant_id: string }
        Returns: {
          active_count: number
          rider_id: string
        }[]
      }
      find_best_rider_for_order: {
        Args: { p_restaurant_id: string }
        Returns: {
          dist: number
          reason: string
          rider_id: string
        }[]
      }
      find_nearest_available_rider: {
        Args: { p_restaurant_id: string }
        Returns: {
          dist: number
          rider_id: string
        }[]
      }
      generate_daily_greetings: { Args: never; Returns: Json }
      generate_pickup_code: { Args: never; Returns: string }
      generate_winback_coupons: {
        Args: { _discount_percent?: number; _inactive_days?: number }
        Returns: number
      }
      get_active_auto_discounts: {
        Args: { _restaurant_id?: string; _weather?: string }
        Returns: {
          created_at: string
          description: string | null
          discount_percent: number
          end_hour: number | null
          free_delivery: boolean
          id: string
          inactive_days: number | null
          is_active: boolean
          restaurant_id: string | null
          rule_type: string
          start_hour: number | null
          title: string
          updated_at: string
          weather_condition: string | null
          weekdays: number[] | null
        }[]
        SetofOptions: {
          from: "*"
          to: "auto_discount_rules"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_active_happy_hour: { Args: { _restaurant_id: string }; Returns: Json }
      get_active_loyalty_offer: {
        Args: { _restaurant_id: string }
        Returns: Json
      }
      get_active_review_rewards: {
        Args: { _device_id: string; _restaurant_id: string }
        Returns: {
          code: string
          discount_percent: number
          expires_at: string
          id: string
        }[]
      }
      get_best_loyalty_discount: {
        Args: { _phone: string; _restaurant_id: string }
        Returns: Json
      }
      get_customer_history: {
        Args: { _device_id: string; _phone?: string; _restaurant_id: string }
        Returns: Json
      }
      get_customer_memberships: { Args: { _phone: string }; Returns: Json }
      get_customer_order_count: {
        Args: { _days?: number; _phone: string; _restaurant_id: string }
        Returns: number
      }
      get_customer_order_status: {
        Args: { _device_id: string; _order_id: string }
        Returns: Json
      }
      get_delivery_pricing_full: {
        Args: never
        Returns: {
          active: boolean
          created_at: string
          id: string
          max_km: number
          min_km: number
          restaurant_charge: number
          rider_payout: number
          sort_order: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "delivery_pricing_tiers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_demand_zones: {
        Args: { p_days?: number; p_restaurant_id?: string }
        Returns: {
          lat_bucket: number
          lng_bucket: number
          order_count: number
          total_value: number
        }[]
      }
      get_homepage_for_customer: {
        Args: { _customer_phone: string; _limit?: number }
        Returns: {
          badge: string
          image: string
          item_name: string
          menu_item_id: string
          price: number
          reason: string
          restaurant_id: string
          restaurant_name: string
        }[]
      }
      get_inventory_report: {
        Args: { _days?: number; _restaurant_id: string }
        Returns: Json
      }
      get_item_analytics: {
        Args: { _days?: number; _restaurant_id: string }
        Returns: {
          category: string
          is_available: boolean
          last_ordered_at: string
          menu_item_id: string
          name: string
          order_count: number
          total_qty: number
          total_revenue: number
        }[]
      }
      get_low_stock_items: {
        Args: { _restaurant_id: string }
        Returns: {
          cost_per_unit: number
          current_stock: number
          id: string
          low_stock_alert: number
          name: string
          unit: Database["public"]["Enums"]["inventory_unit"]
        }[]
      }
      get_membership_leaderboard: {
        Args: { _viewer_phone?: string }
        Returns: Json
      }
      get_my_music_votes: {
        Args: { _date?: string; _device_id: string; _restaurant_id: string }
        Returns: {
          song_id: string
        }[]
      }
      get_my_restaurant_alerts: {
        Args: { _restaurant_id: string }
        Returns: {
          alert_email: string
          alert_whatsapp: string
        }[]
      }
      get_my_staff_record: { Args: never; Returns: Json }
      get_online_order_tracking: {
        Args: { _order_code: string }
        Returns: {
          created_at: string
          delivered_at: string
          fulfillment_type: string
          items: Json
          on_the_way_at: string
          order_code: string
          picked_up_at: string
          restaurant_id: string
          rider_assigned_at: string
          rider_eta_minutes: number
          rider_lat: number
          rider_lng: number
          status: Database["public"]["Enums"]["online_order_status"]
          total: number
          updated_at: string
        }[]
      }
      get_order_rider_public_info: {
        Args: { p_order_code: string }
        Returns: {
          current_lat: number
          current_lng: number
          location_updated_at: string
          name: string
          phone: string
          rating: number
          rider_id: string
          total_deliveries: number
          vehicle_no: string
          vehicle_type: string
        }[]
      }
      get_owner_cod_balance: {
        Args: { _owner_id: string }
        Returns: {
          available: number
          paid_settlement: number
          pending_settlement: number
          total_cod_collected: number
        }[]
      }
      get_owner_membership_stats: {
        Args: { _restaurant_id: string }
        Returns: Json
      }
      get_owner_pixel_events: {
        Args: { _limit?: number; _restaurant_id: string }
        Returns: {
          event_name: string
          fired_at: string
          id: number
          status: string
          value_bdt: number
        }[]
      }
      get_peak_hours: {
        Args: { _days?: number; _restaurant_id: string }
        Returns: {
          day_of_week: number
          hour_of_day: number
          order_count: number
          revenue: number
        }[]
      }
      get_personalized_recommendations: {
        Args: { _customer_phone: string; _limit?: number }
        Returns: {
          image: string
          item_name: string
          menu_item_id: string
          price: number
          reason: string
          restaurant_id: string
          restaurant_name: string
          score: number
          slug: string
        }[]
      }
      get_platform_kv_public: { Args: { _key: string }; Returns: string }
      get_platform_settings_public: { Args: never; Returns: Json }
      get_profit_loss: {
        Args: { _end_date: string; _restaurant_id: string; _start_date: string }
        Returns: Json
      }
      get_public_trending_items: {
        Args: { _days: number; _restaurant_ids: string[] }
        Returns: {
          menu_item_id: string
          score: number
        }[]
      }
      get_recent_music_votes: {
        Args: { _minutes?: number; _restaurant_id: string }
        Returns: {
          artist: string
          last_vote_at: string
          song_id: string
          title: string
          vote_count: number
        }[]
      }
      get_recipe_cost: { Args: { _menu_item_id: string }; Returns: number }
      get_restaurant_capi_token: {
        Args: { _restaurant_id: string }
        Returns: string
      }
      get_restaurant_payment_info: {
        Args: { _slug: string }
        Returns: {
          bkash_number: string
          id: string
          nagad_number: string
        }[]
      }
      get_restaurant_public_stats: {
        Args: { p_restaurant_id: string }
        Returns: {
          avg_delivery_min: number
          monthly_sales: number
          rating: number
          review_count: number
        }[]
      }
      get_restaurant_rating_status: {
        Args: { _restaurant_id: string }
        Returns: Json
      }
      get_restaurant_tier: {
        Args: { _restaurant_id: string }
        Returns: Database["public"]["Enums"]["subscription_tier"]
      }
      get_restaurant_top_spenders: {
        Args: { _restaurant_id: string; _viewer_phone?: string }
        Returns: Json
      }
      get_rider_demand_areas: {
        Args: { p_minutes?: number }
        Returns: {
          address: string
          area_name: string
          gap: number
          latitude: number
          longitude: number
          nearby_riders: number
          order_count: number
          restaurant_id: string
          restaurant_name: string
        }[]
      }
      get_rider_demand_zones: {
        Args: { p_minutes?: number }
        Returns: {
          lat: number
          lng: number
          n: number
        }[]
      }
      get_rider_leaderboard: {
        Args: { p_limit?: number; p_range?: string }
        Returns: {
          deliveries: number
          earnings: number
          name: string
          rank: number
          rider_id: string
        }[]
      }
      get_rider_public_for_order: {
        Args: { _order_code: string }
        Returns: {
          id: string
          is_online: boolean
          name: string
          rating: number
          total_deliveries: number
          vehicle_type: string
        }[]
      }
      get_rider_route_order: {
        Args: { p_rider_user_id: string }
        Returns: {
          dist_km: number
          order_code: string
          order_id: string
          status: string
          stop_label: string
          stop_lat: number
          stop_lng: number
          stop_type: string
        }[]
      }
      get_security_question_by_email: {
        Args: { _email: string }
        Returns: string
      }
      get_staff_performance: {
        Args: { _days?: number; _restaurant_id: string }
        Returns: {
          attendance_count: number
          avg_serve_minutes: number
          name: string
          served_orders: number
          staff_id: string
          staff_role: Database["public"]["Enums"]["staff_role"]
          total_hours: number
          total_orders: number
          total_revenue: number
        }[]
      }
      get_survey_config: { Args: { _restaurant_id: string }; Returns: Json }
      get_today_greetings: {
        Args: { _phone: string }
        Returns: {
          id: string
          in_app_seen: boolean
          message_text: string
          occasion: string
          restaurant_color: string
          restaurant_id: string
          restaurant_name: string
          reward_text: string
        }[]
      }
      get_upsell_suggestions: {
        Args: { _cart_item_ids: string[]; _restaurant_id: string }
        Returns: {
          category: string
          description: string
          discount_percent: number
          final_price: number
          image: string
          name: string
          original_price: number
          rule_id: string
          suggested_item_id: string
          trigger_item_id: string
          trigger_name: string
        }[]
      }
      grant_wa_credits: {
        Args: { _amount: number; _restaurant_id: string }
        Returns: Json
      }
      green_actions_for_phone: {
        Args: { _phone: string }
        Returns: {
          action_type: string
          created_at: string
          id: string
          order_id: string | null
          phone: string
          points_awarded: number
          redeemed_amount: number
          redeemed_at: string | null
          redeemed_order: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "green_actions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      green_points_balance_for_phone: {
        Args: { _phone: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_super_admin: { Args: { _user_id: string }; Returns: boolean }
      is_maintenance_mode: { Args: never; Returns: boolean }
      is_phone_blacklisted: { Args: { _phone: string }; Returns: boolean }
      is_service_enabled: {
        Args: { _key: string; _restaurant_id?: string }
        Returns: boolean
      }
      is_staff_user: { Args: { _user_id: string }; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      issue_membership_card: {
        Args: {
          _expires_at?: string
          _notes?: string
          _phone: string
          _restaurant_id: string
          _tier_id: string
        }
        Returns: Json
      }
      link_online_history_to_current_user: { Args: never; Returns: Json }
      list_public_riders: {
        Args: { _limit?: number }
        Returns: {
          id: string
          is_online: boolean
          name: string
          rating: number
          tier: string
          total_deliveries: number
          total_ratings: number
          vehicle_type: string
        }[]
      }
      list_tippable_staff: {
        Args: { _restaurant_id: string }
        Returns: {
          id: string
          name: string
          staff_role: string
        }[]
      }
      log_partner_api_request: {
        Args: {
          _api_key_id: string
          _endpoint: string
          _err?: string
          _ip: string
          _method: string
          _ms: number
          _status: number
          _ua: string
        }
        Returns: undefined
      }
      log_pixel_event: {
        Args: {
          _customer_phone?: string
          _event_data?: Json
          _event_name: string
          _page_url?: string
          _restaurant_id: string
          _source?: string
          _value_bdt?: number
        }
        Returns: number
      }
      lookup_pickup_order: {
        Args: { _pickup_code: string; _slug: string }
        Returns: Json
      }
      loyalty_apply_redeem: {
        Args: {
          _order_id: string
          _phone: string
          _pin: string
          _points: number
        }
        Returns: Json
      }
      loyalty_check_redeem: {
        Args: { _order_total: number; _phone: string; _pin: string }
        Returns: Json
      }
      loyalty_register_or_login: {
        Args: { _phone: string; _pin: string }
        Returns: Json
      }
      loyalty_reset_pin: {
        Args: { _new_pin: string; _phone: string }
        Returns: Json
      }
      mark_all_low_reviews_seen: {
        Args: { _restaurant_id: string }
        Returns: Json
      }
      mark_greeting_seen: { Args: { _greeting_id: string }; Returns: undefined }
      mark_order_picked_up: { Args: { _order_id: string }; Returns: Json }
      mark_referral_converted: {
        Args: { _referee_phone: string }
        Returns: undefined
      }
      mark_review_seen: { Args: { _review_id: string }; Returns: Json }
      mark_stale_riders_offline: { Args: never; Returns: Json }
      mark_wa_recipient_sent: { Args: { _recipient_id: string }; Returns: Json }
      mask_phone_text: { Args: { _phone: string }; Returns: string }
      online_order_reviews_for_restaurant: {
        Args: { _limit?: number; _restaurant_id: string }
        Returns: {
          comment: string
          created_at: string
          food_names: string[]
          food_quality: number
          id: string
          online_order_id: string
          packaging: number
          photo_urls: string[]
          portion: number
          rating: number
          restaurant_id: string
          rider_comment: string
          rider_rating: number
          value: number
        }[]
      }
      optimize_rider_route: {
        Args: { p_rider_id: string }
        Returns: {
          lat: number
          leg_km: number
          lng: number
          order_code: string
          order_id: string
          seq: number
        }[]
      }
      order_belongs_to_restaurant: {
        Args: { _order_id: string; _restaurant_id: string }
        Returns: boolean
      }
      owner_has_rider_assigned: {
        Args: { _owner: string; _rider_id: string }
        Returns: boolean
      }
      owns_restaurant: { Args: { _restaurant_id: string }; Returns: boolean }
      payout_staff_tip: {
        Args: { _amount: number; _note?: string; _staff_id: string }
        Returns: Json
      }
      perform_customer_checkin: {
        Args: { p_device_id: string }
        Returns: {
          already_done: boolean
          balance: number
          reward: number
          streak: number
        }[]
      }
      pick_delivery_tier: {
        Args: { p_distance_km: number }
        Returns: {
          restaurant_charge: number
          rider_payout: number
        }[]
      }
      pin_check_in_out: {
        Args: { _pin: string; _restaurant_id: string }
        Returns: Json
      }
      place_customer_order: {
        Args: { _addons?: Json; _items: Json; _payload: Json }
        Returns: Json
      }
      place_preorder: { Args: { _items: Json; _payload: Json }; Returns: Json }
      popular_searches: {
        Args: { _limit?: number }
        Returns: {
          hits: number
          query: string
        }[]
      }
      prepare_order_for_rider_dispatch: {
        Args: { p_order_id: string }
        Returns: Json
      }
      preview_rider_call_charge: { Args: { p_order_id: string }; Returns: Json }
      process_order_refund: {
        Args: { _order_id: string; _reason?: string }
        Returns: Json
      }
      process_spin: {
        Args: { _order_id: string; _phone: string }
        Returns: Json
      }
      purge_old_audit_logs: { Args: never; Returns: number }
      recalc_entry_tier: {
        Args: { _entry_user_id: string }
        Returns: undefined
      }
      recalc_entry_trust_score: {
        Args: { p_entry_user_id: string }
        Returns: number
      }
      recompute_menu_popularity_30d: { Args: never; Returns: undefined }
      record_inventory_purchase: {
        Args: {
          _inventory_item_id: string
          _note?: string
          _quantity: number
          _unit_cost: number
        }
        Returns: Json
      }
      record_inventory_wastage: {
        Args: { _inventory_item_id: string; _note?: string; _quantity: number }
        Returns: Json
      }
      record_referral_signup: {
        Args: { _code: string; _referee_phone: string }
        Returns: undefined
      }
      redeem_checkin_balance: {
        Args: { p_amount: number; p_device_id: string }
        Returns: number
      }
      redeem_entry_points: { Args: { _points: number }; Returns: Json }
      redeem_green_points: {
        Args: { p_max_bdt: number; p_order: string; p_phone: string }
        Returns: number
      }
      redeem_online_coupon: {
        Args: {
          _coupon_id: string
          _customer_phone: string
          _discount_amount: number
          _online_order_id: string
        }
        Returns: undefined
      }
      redeem_reward_coupon: {
        Args: { _code: string; _restaurant_id: string }
        Returns: Json
      }
      redeem_surprise_coupon: {
        Args: { _code: string; _order_id?: string; _restaurant_id: string }
        Returns: Json
      }
      referral_code_for_phone: {
        Args: { _phone: string }
        Returns: {
          code: string
          created_at: string
          id: string
          phone: string
          uses_count: number
        }
        SetofOptions: {
          from: "*"
          to: "referral_codes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      referrals_for_phone: {
        Args: { _phone: string }
        Returns: {
          code: string
          created_at: string
          id: string
          referee_phone: string
          referrer_phone: string
          reward_issued_at: string | null
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "referrals"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      regenerate_delivery_otp: {
        Args: { p_order_code: string }
        Returns: {
          delivery_otp: string
          delivery_otp_expires_at: string
        }[]
      }
      release_stuck_entry_holds: { Args: never; Returns: Json }
      request_wa_credits: {
        Args: {
          _bdt: number
          _bkash_number: string
          _bkash_trx_id: string
          _credits: number
          _restaurant_id: string
        }
        Returns: Json
      }
      resolve_my_customer_phone: { Args: never; Returns: string }
      restore_inventory_for_order: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      review_entry_verification: {
        Args: { _approve: boolean; _entry_user_id: string; _note?: string }
        Returns: Json
      }
      review_entry_wallet_transaction: {
        Args: { _approve: boolean; _tx_id: string }
        Returns: Json
      }
      rider_accept_request: { Args: { p_request_id: string }; Returns: Json }
      rider_auto_reassign_stale: { Args: never; Returns: number }
      rider_dispatch_background_tick: { Args: never; Returns: Json }
      rider_dispatch_next: { Args: { p_order_id: string }; Returns: Json }
      rider_dispatch_tick: { Args: never; Returns: Json }
      rider_dispatch_try_batch: { Args: { p_order_id: string }; Returns: Json }
      rider_recompute_tier: { Args: { p_rider_id: string }; Returns: string }
      rider_reject_request: { Args: { p_request_id: string }; Returns: Json }
      rider_secure_deliver: {
        Args: {
          p_cod_collected?: number
          p_lat: number
          p_lng: number
          p_order_id: string
          p_otp: string
          p_proof_url?: string
          p_tip?: number
        }
        Returns: Json
      }
      safe_update_menu_item: {
        Args: { p_expected_updated_at: string; p_id: string; p_patch: Json }
        Returns: {
          auto_hidden: boolean
          category: string
          complexity: string
          created_at: string
          description: string | null
          dietary_tags: string[]
          id: string
          image: string | null
          ingredients: string[]
          is_available: boolean
          is_hot_deal: boolean
          is_online_enabled: boolean
          meal_periods: Database["public"]["Enums"]["meal_period"][]
          name: string
          name_bn: string | null
          online_description: string | null
          online_image: string | null
          online_price: number | null
          order_count_30d: number
          order_count_total: number
          prep_time_minutes: number
          price: number
          restaurant_id: string
          updated_at: string
          weather_tags: string[]
        }
        SetofOptions: {
          from: "*"
          to: "menu_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      safe_update_restaurant: {
        Args: { p_expected_updated_at: string; p_id: string; p_patch: Json }
        Returns: {
          address: string | null
          alert_email: string | null
          alert_whatsapp: string | null
          anniversary_message_template: string | null
          anniversary_reward_text: string | null
          approved_at: string | null
          approved_by: string | null
          banner_url: string | null
          billing_mode: string
          birthday_enabled: boolean
          birthday_message_template: string | null
          birthday_reward_text: string | null
          bkash_number: string | null
          close_time: string
          created_at: string
          custom_domain: string | null
          fb_capi_access_token: string | null
          fb_pixel_id: string | null
          ga_measurement_id: string | null
          google_place_id: string | null
          google_review_required_for_gift: boolean
          google_review_threshold: number
          gtm_container_id: string | null
          happy_hour_discount_percent: number
          happy_hour_enabled: boolean
          happy_hour_end: string
          happy_hour_override: boolean
          happy_hour_start: string
          id: string
          is_approved: boolean
          is_busy_auto: boolean
          is_busy_manual: boolean
          is_suspended: boolean
          kitchen_capacity: number
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          max_orders_per_hour: number
          nagad_number: string | null
          name: string
          online_accept_bkash: boolean
          online_accept_cod: boolean
          online_accept_nagad: boolean
          online_categories: string[]
          online_cover_image: string | null
          online_delivery_fee_per_km: number
          online_delivery_time_text: string | null
          online_enabled: boolean
          online_min_order_amount: number
          online_min_order_enforced: boolean
          online_platform_fee_percent: number
          online_promo_sections: Json
          online_service_radius_km: number
          open_time: string
          owner_id: string
          phone: string | null
          platform_fee_percent: number | null
          preorder_enabled: boolean
          preorder_lead_minutes: number
          primary_color: string | null
          reservation_advance_amount: number
          reservation_enabled: boolean
          reservation_min_lead_hours: number
          slug: string
          spin_auto_verify: boolean
          spin_enabled: boolean
          spin_win_rate: number
          suspended_at: string | null
          suspended_by: string | null
          suspension_reason: string | null
          tagline: string | null
          tier: Database["public"]["Enums"]["subscription_tier"]
          tier_expires_at: string | null
          tier_features_enabled: boolean
          tier_updated_at: string
          tracking_active: boolean
          updated_at: string
          vat_number: string | null
          weather_cache: Json | null
          weather_cached_at: string | null
          weather_suggestions_enabled: boolean
          weather_tagline_cold_bn: string | null
          weather_tagline_cold_en: string | null
          weather_tagline_hot_bn: string | null
          weather_tagline_hot_en: string | null
          weather_tagline_rainy_bn: string | null
          weather_tagline_rainy_en: string | null
        }
        SetofOptions: {
          from: "*"
          to: "restaurants"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_owner_security_question: {
        Args: { _answer: string; _email: string; _question: string }
        Returns: boolean
      }
      send_rider_inactive_reminders: { Args: never; Returns: Json }
      set_billing_mode: {
        Args: { _mode: string; _restaurant_id: string }
        Returns: Json
      }
      set_feature_override: {
        Args: { _enabled: boolean; _feature: string; _restaurant_id: string }
        Returns: Json
      }
      set_matrix_feature: {
        Args: { _column: string; _enabled: boolean; _feature: string }
        Returns: Json
      }
      set_restaurant_tier:
        | {
            Args: {
              _expires_at?: string
              _restaurant_id: string
              _tier: Database["public"]["Enums"]["subscription_tier"]
            }
            Returns: Json
          }
        | {
            Args: {
              _enabled?: boolean
              _expires_at?: string
              _restaurant_id: string
              _tier: Database["public"]["Enums"]["subscription_tier"]
            }
            Returns: Json
          }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      smart_search_menu: {
        Args: {
          _cuisines?: string[]
          _customer_lat?: number
          _customer_lng?: number
          _dietary?: string[]
          _ingredient?: string
          _limit?: number
          _max_delivery_minutes?: number
          _max_distance_km?: number
          _max_price?: number
          _min_price?: number
          _min_rating?: number
          _q: string
          _sort?: string
        }
        Returns: {
          avg_delivery_minutes: number
          category: string
          dietary_tags: string[]
          distance_km: number
          image: string
          is_open: boolean
          item_name: string
          match_priority: number
          match_reason: string
          menu_item_id: string
          price: number
          rating: number
          restaurant_id: string
          restaurant_name: string
          similarity_score: number
          slug: string
        }[]
      }
      staff_check_in: { Args: { _staff_id: string }; Returns: Json }
      staff_check_out: {
        Args: { _notes?: string; _staff_id: string }
        Returns: Json
      }
      staff_claim_order: {
        Args: { _order_id: string; _pin: string; _staff_id: string }
        Returns: Json
      }
      staff_dismiss_waiter_call: {
        Args: { _call_id: string; _pin: string; _staff_id: string }
        Returns: Json
      }
      staff_get_dashboard: {
        Args: { _pin: string; _staff_id: string }
        Returns: Json
      }
      staff_list_colleagues:
        | {
            Args: never
            Returns: {
              id: string
              is_active: boolean
              name: string
              staff_role: Database["public"]["Enums"]["staff_role"]
            }[]
          }
        | {
            Args: { _pin: string; _staff_id: string }
            Returns: {
              id: string
              is_active: boolean
              name: string
              staff_role: Database["public"]["Enums"]["staff_role"]
            }[]
          }
      staff_update_order_status: {
        Args: {
          _order_id: string
          _pin: string
          _staff_id: string
          _status: string
        }
        Returns: Json
      }
      staff_verify_my_pin: { Args: { _pin: string }; Returns: Json }
      staff_verify_pin: { Args: { _pin: string; _slug: string }; Returns: Json }
      submit_entry_verification: {
        Args: {
          _business_document_url: string
          _business_name: string
          _nid_document_url: string
          _nid_number: string
        }
        Returns: Json
      }
      submit_spin_claim: {
        Args: {
          _phone: string
          _post_url: string
          _result_id: string
          _screenshot_url: string
        }
        Returns: Json
      }
      submit_survey_and_issue_coupon: {
        Args: {
          _comment: string
          _customer_phone: string
          _device_id: string
          _order_id: string
          _q1: number
          _q2: number
          _q3: number
          _q4: number
          _q5: number
          _restaurant_id: string
        }
        Returns: Json
      }
      submit_wa_campaign_for_admin: {
        Args: { _campaign_id: string; _requested_count: number }
        Returns: Json
      }
      tier_has_feature: {
        Args: { _feature: string; _restaurant_id: string }
        Returns: boolean
      }
      track_customer_event: {
        Args: {
          _category?: string
          _cuisine?: string
          _customer_phone: string
          _dwell_seconds?: number
          _event_type: string
          _menu_item_id?: string
          _metadata?: Json
          _restaurant_id?: string
        }
        Returns: undefined
      }
      trending_items: {
        Args: { _limit?: number }
        Returns: {
          image: string
          item_name: string
          menu_item_id: string
          order_count: number
          price: number
          restaurant_id: string
          restaurant_name: string
          slug: string
        }[]
      }
      update_wallet_dates: {
        Args: { _anniversary: string; _dob: string; _phone: string }
        Returns: undefined
      }
      upsert_customer_profile: {
        Args: {
          _device_id: string
          _name?: string
          _phone?: string
          _restaurant_id: string
        }
        Returns: Json
      }
      validate_coupon_code: {
        Args: { _code: string; _restaurant_id: string; _subtotal: number }
        Returns: Json
      }
      validate_entry_promo: {
        Args: { _code: string; _order_total: number }
        Returns: Json
      }
      validate_online_coupon: {
        Args: {
          _code: string
          _customer_phone: string
          _menu_item_ids?: string[]
          _restaurant_id: string
          _subtotal: number
        }
        Returns: Json
      }
      verify_partner_api_key: {
        Args: { _key_hash: string }
        Returns: {
          id: string
          name: string
          scopes: string[]
        }[]
      }
      verify_preorder_payment: {
        Args: { _approve: boolean; _note?: string; _order_id: string }
        Returns: Json
      }
      verify_security_answer: {
        Args: { _answer: string; _email: string }
        Returns: boolean
      }
      verify_spin_claim: {
        Args: {
          _approve: boolean
          _blacklist_days?: number
          _note?: string
          _result_id: string
        }
        Returns: Json
      }
      verify_surprise_coupon: {
        Args: { _code: string; _restaurant_id: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "owner" | "kitchen" | "admin" | "super_admin" | "staff"
      cash_movement_type:
        | "paid_out"
        | "cash_drop"
        | "refund"
        | "expense"
        | "other"
      cash_shift_status: "open" | "closed" | "reconciled"
      entry_tier: "bronze" | "silver" | "gold"
      entry_txn_status: "pending" | "approved" | "rejected"
      entry_txn_type:
        | "recharge"
        | "deduction"
        | "refund"
        | "adjustment"
        | "hold"
        | "hold_release"
      entry_user_role: "customer" | "shop" | "agent"
      entry_user_source: "master_link" | "flavor_owner"
      entry_verification_status:
        | "unsubmitted"
        | "pending"
        | "approved"
        | "rejected"
      expense_category:
        | "ingredients"
        | "utilities"
        | "rent"
        | "salary"
        | "equipment"
        | "marketing"
        | "maintenance"
        | "other"
      inventory_tx_type:
        | "purchase"
        | "sale"
        | "wastage"
        | "adjustment"
        | "initial"
        | "restore"
      inventory_unit: "kg" | "g" | "l" | "ml" | "pcs" | "pack" | "box"
      meal_period:
        | "all_day"
        | "breakfast"
        | "lunch"
        | "snack"
        | "dinner"
        | "late_night"
      online_order_source: "public" | "entry"
      online_order_status:
        | "pending"
        | "confirmed"
        | "preparing"
        | "ready"
        | "picked_up"
        | "on_the_way"
        | "delivered"
        | "cancelled"
      online_payment_method: "bkash" | "nagad" | "cod"
      online_service_type:
        | "food"
        | "parcel"
        | "bazar"
        | "medicine"
        | "pickup_drop"
      order_status:
        | "pending"
        | "confirmed"
        | "preparing"
        | "ready"
        | "served"
        | "cancelled"
      order_type: "dine_in" | "pre_order_dinein" | "pre_order_takeaway"
      payment_method: "cash_at_restaurant" | "bkash" | "nagad"
      payment_status:
        | "not_required"
        | "pending"
        | "paid_pending_verify"
        | "verified"
        | "rejected"
      push_audience: "all" | "restaurant" | "category"
      push_campaign_status:
        | "draft"
        | "scheduled"
        | "sending"
        | "sent"
        | "cancelled"
        | "paused"
      push_schedule_type: "once" | "recurring"
      reservation_status:
        | "pending"
        | "confirmed"
        | "seated"
        | "no_show"
        | "cancelled"
      staff_role:
        | "waiter"
        | "chef"
        | "manager"
        | "cashier"
        | "cleaner"
        | "other"
      subscription_tier: "free" | "pro" | "platinum"
      wa_audience:
        | "all_customers"
        | "loyalty_members"
        | "inactive_customers"
        | "membership_holders"
        | "custom"
      wa_campaign_status: "draft" | "sending" | "completed" | "cancelled"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["owner", "kitchen", "admin", "super_admin", "staff"],
      cash_movement_type: [
        "paid_out",
        "cash_drop",
        "refund",
        "expense",
        "other",
      ],
      cash_shift_status: ["open", "closed", "reconciled"],
      entry_tier: ["bronze", "silver", "gold"],
      entry_txn_status: ["pending", "approved", "rejected"],
      entry_txn_type: [
        "recharge",
        "deduction",
        "refund",
        "adjustment",
        "hold",
        "hold_release",
      ],
      entry_user_role: ["customer", "shop", "agent"],
      entry_user_source: ["master_link", "flavor_owner"],
      entry_verification_status: [
        "unsubmitted",
        "pending",
        "approved",
        "rejected",
      ],
      expense_category: [
        "ingredients",
        "utilities",
        "rent",
        "salary",
        "equipment",
        "marketing",
        "maintenance",
        "other",
      ],
      inventory_tx_type: [
        "purchase",
        "sale",
        "wastage",
        "adjustment",
        "initial",
        "restore",
      ],
      inventory_unit: ["kg", "g", "l", "ml", "pcs", "pack", "box"],
      meal_period: [
        "all_day",
        "breakfast",
        "lunch",
        "snack",
        "dinner",
        "late_night",
      ],
      online_order_source: ["public", "entry"],
      online_order_status: [
        "pending",
        "confirmed",
        "preparing",
        "ready",
        "picked_up",
        "on_the_way",
        "delivered",
        "cancelled",
      ],
      online_payment_method: ["bkash", "nagad", "cod"],
      online_service_type: [
        "food",
        "parcel",
        "bazar",
        "medicine",
        "pickup_drop",
      ],
      order_status: [
        "pending",
        "confirmed",
        "preparing",
        "ready",
        "served",
        "cancelled",
      ],
      order_type: ["dine_in", "pre_order_dinein", "pre_order_takeaway"],
      payment_method: ["cash_at_restaurant", "bkash", "nagad"],
      payment_status: [
        "not_required",
        "pending",
        "paid_pending_verify",
        "verified",
        "rejected",
      ],
      push_audience: ["all", "restaurant", "category"],
      push_campaign_status: [
        "draft",
        "scheduled",
        "sending",
        "sent",
        "cancelled",
        "paused",
      ],
      push_schedule_type: ["once", "recurring"],
      reservation_status: [
        "pending",
        "confirmed",
        "seated",
        "no_show",
        "cancelled",
      ],
      staff_role: ["waiter", "chef", "manager", "cashier", "cleaner", "other"],
      subscription_tier: ["free", "pro", "platinum"],
      wa_audience: [
        "all_customers",
        "loyalty_members",
        "inactive_customers",
        "membership_holders",
        "custom",
      ],
      wa_campaign_status: ["draft", "sending", "completed", "cancelled"],
    },
  },
} as const
