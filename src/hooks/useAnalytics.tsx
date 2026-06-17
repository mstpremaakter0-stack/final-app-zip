import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ItemAnalytics {
  menu_item_id: string;
  name: string;
  category: string;
  is_available: boolean;
  total_qty: number;
  total_revenue: number;
  order_count: number;
  last_ordered_at: string | null;
}

export const useItemAnalytics = (restaurantId: string | undefined, days = 30) => {
  return useQuery({
    queryKey: ['item-analytics', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_item_analytics' as any, {
        _restaurant_id: restaurantId, _days: days,
      });
      if (error) throw error;
      return (data || []) as unknown as ItemAnalytics[];
    },
  });
};

export interface PeakHour {
  day_of_week: number;
  hour_of_day: number;
  order_count: number;
  revenue: number;
}

export const usePeakHours = (restaurantId: string | undefined, days = 30) => {
  return useQuery({
    queryKey: ['peak-hours', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_peak_hours' as any, {
        _restaurant_id: restaurantId, _days: days,
      });
      if (error) throw error;
      return (data || []) as unknown as PeakHour[];
    },
  });
};
