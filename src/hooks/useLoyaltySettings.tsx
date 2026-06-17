import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type LoyaltySettings = {
  id?: string;
  restaurant_id: string;
  welcome_enabled: boolean;
  welcome_discount_percent: number;
  vip_enabled: boolean;
  vip_order_threshold: number;
  vip_window_days: number;
  vip_discount_percent: number;
};

const DEFAULTS: Omit<LoyaltySettings, 'restaurant_id'> = {
  welcome_enabled: false,
  welcome_discount_percent: 10,
  vip_enabled: false,
  vip_order_threshold: 5,
  vip_window_days: 30,
  vip_discount_percent: 15,
};

export const useLoyaltySettings = (restaurantId?: string) =>
  useQuery({
    queryKey: ['loyalty-settings', restaurantId],
    enabled: !!restaurantId,
    staleTime: 15 * 60 * 1000,
    queryFn: async (): Promise<LoyaltySettings> => {
      const { data, error } = await (supabase as any)
        .from('restaurant_loyalty_settings')
        .select('id, restaurant_id, welcome_enabled, welcome_discount_percent, vip_enabled, vip_order_threshold, vip_window_days, vip_discount_percent, created_at, updated_at')
        .eq('restaurant_id', restaurantId)
        .maybeSingle();
      if (error) throw error;
      return data || { restaurant_id: restaurantId!, ...DEFAULTS };
    },
  });

export const useSaveLoyaltySettings = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Partial<LoyaltySettings> & { restaurant_id: string }) => {
      const payload = { ...DEFAULTS, ...s };
      const { error } = await (supabase as any)
        .from('restaurant_loyalty_settings')
        .upsert(payload, { onConflict: 'restaurant_id' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loyalty-settings', restaurantId] }),
  });
};

/** Customer-side: fetch a restaurant's active loyalty settings (welcome/VIP) */
export const usePublicLoyaltySettings = (restaurantId?: string) =>
  useQuery({
    queryKey: ['public-loyalty-settings', restaurantId],
    enabled: !!restaurantId,
    staleTime: 15 * 60 * 1000,
    queryFn: async (): Promise<LoyaltySettings | null> => {
      const { data, error } = await (supabase as any)
        .from('restaurant_loyalty_settings')
        .select('id, restaurant_id, welcome_enabled, welcome_discount_percent, vip_enabled, vip_order_threshold, vip_window_days, vip_discount_percent, created_at, updated_at')
        .eq('restaurant_id', restaurantId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },
  });

/** Returns customer's order count in window — used to detect VIP */
export const useCustomerOrderCount = (
  phone: string | null,
  restaurantId?: string,
  days = 30,
) =>
  useQuery({
    queryKey: ['customer-order-count', phone, restaurantId, days],
    enabled: !!phone && !!restaurantId,
    queryFn: async (): Promise<number> => {
      const { data, error } = await (supabase.rpc as any)('get_customer_order_count', {
        _phone: phone,
        _restaurant_id: restaurantId,
        _days: days,
      });
      if (error) throw error;
      return Number(data) || 0;
    },
  });
