import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface HappyHourState {
  active: boolean;
  discount_percent: number;
  start: string | null;
  end: string | null;
  source: 'platform' | 'restaurant' | 'none';
}

export const useHappyHour = (restaurantId: string | null | undefined) => {
  return useQuery({
    queryKey: ['happy-hour', restaurantId],
    enabled: !!restaurantId,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000, // was 60s — now 5 min for scale
    refetchOnMount: false,
    queryFn: async (): Promise<HappyHourState> => {
      const { data, error } = await supabase.rpc('get_active_happy_hour', { _restaurant_id: restaurantId! });
      if (error) throw error;
      return data as unknown as HappyHourState;
    },
  });
};

export const applyHappyHour = (price: number, hh: HappyHourState | undefined): number => {
  if (!hh?.active || !hh.discount_percent) return price;
  return Number((price * (1 - hh.discount_percent / 100)).toFixed(2));
};
