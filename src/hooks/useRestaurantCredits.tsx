import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const useRestaurantCredits = (restaurantId: string | undefined) => {
  return useQuery({
    queryKey: ['restaurant-credits', restaurantId],
    enabled: !!restaurantId,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurant_credits')
        .select('id,restaurant_id,balance,negative_limit,updated_at')
        .eq('restaurant_id', restaurantId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
};

export const useCreditTransactions = (restaurantId: string | undefined) => {
  return useQuery({
    queryKey: ['credit-transactions', restaurantId],
    enabled: !!restaurantId,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('credit_transactions')
        .select('id,restaurant_id,type,amount,status,bkash_number,bkash_trx_id,admin_note,order_id,approved_at,created_at')
        .eq('restaurant_id', restaurantId!)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
};

export const usePlatformSettings = () => {
  return useQuery({
    queryKey: ['platform-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('platform_settings')
        .select('id,fee_percent,bkash_number,app_name,app_tagline,app_link,gift_card_tagline,happy_hour_enabled,happy_hour_start,happy_hour_end,happy_hour_discount_percent,loyalty_enabled,loyalty_earn_percent,loyalty_max_redeem_percent,loyalty_min_redeem_points,updated_at')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
};
