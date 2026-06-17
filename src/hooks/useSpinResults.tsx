import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const useRestaurantSpins = (restaurantId: string | undefined) =>
  useQuery({
    queryKey: ['spin-results', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('spin_results')
        .select('id,restaurant_id,customer_phone,prize_label,prize_type,prize_value,status,order_id,redeemed_at,verified_at,admin_note,social_post_url,social_screenshot_url,created_at')
        .eq('restaurant_id', restaurantId!)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
  });

export const useAllSpins = (status?: string) =>
  useQuery({
    queryKey: ['all-spins', status || 'all'],
    queryFn: async () => {
      let q = supabase.from('spin_results')
        .select('id,restaurant_id,customer_phone,prize_label,prize_type,prize_value,status,redeemed_at,verified_at,admin_note,social_post_url,social_screenshot_url,created_at,restaurants(name,slug)')
        .order('created_at', { ascending: false }).limit(150);
      if (status) q = q.eq('status', status);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });
