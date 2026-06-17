import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type FlashSale = {
  id: string;
  restaurant_id: string;
  title: string;
  discount_percent: number;
  scope: 'all' | 'selected';
  selected_item_ids: string[];
  start_at: string;
  end_at: string;
  is_active: boolean;
  created_at: string;
};

export const useFlashSales = (restaurantId?: string) =>
  useQuery({
    queryKey: ['flash-sales', restaurantId],
    enabled: !!restaurantId,
    queryFn: async (): Promise<FlashSale[]> => {
      const { data, error } = await (supabase as any)
        .from('flash_sales')
        .select('id, restaurant_id, title, discount_percent, scope, selected_item_ids, start_at, end_at, is_active, created_at')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as FlashSale[]) || [];
    },
  });

/** Customer-side: only currently active (within time window) */
export const useActiveFlashSale = (restaurantId?: string) =>
  useQuery({
    queryKey: ['flash-sale-active', restaurantId],
    enabled: !!restaurantId,
    staleTime: 5 * 60 * 1000, // 5 min cache — was polling every 60s for every user
    refetchInterval: 5 * 60 * 1000,
    refetchOnMount: false,
    queryFn: async (): Promise<FlashSale | null> => {
      const now = new Date().toISOString();
      const { data, error } = await (supabase as any)
        .from('flash_sales')
        .select('id, restaurant_id, title, discount_percent, scope, selected_item_ids, start_at, end_at, is_active, created_at')
        .eq('restaurant_id', restaurantId)
        .eq('is_active', true)
        .lte('start_at', now)
        .gte('end_at', now)
        .order('discount_percent', { ascending: false })
        .limit(1);
      if (error) throw error;
      return ((data as FlashSale[]) || [])[0] || null;
    },
  });

export const useSaveFlashSale = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (s: Partial<FlashSale> & { restaurant_id: string }) => {
      const payload: any = {
        restaurant_id: s.restaurant_id,
        title: s.title || 'Flash Sale',
        discount_percent: s.discount_percent ?? 50,
        scope: s.scope || 'all',
        selected_item_ids: s.selected_item_ids || [],
        start_at: s.start_at || new Date().toISOString(),
        end_at: s.end_at,
        is_active: s.is_active ?? true,
      };
      if (s.id) {
        const { error } = await (supabase as any).from('flash_sales').update(payload).eq('id', s.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('flash_sales').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['flash-sales', restaurantId] }),
  });
};

export const useDeleteFlashSale = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('flash_sales').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['flash-sales', restaurantId] }),
  });
};
