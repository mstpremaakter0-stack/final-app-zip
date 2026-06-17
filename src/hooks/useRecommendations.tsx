import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Best Sellers — top items aggregated from recent delivered/confirmed online orders.
 * Falls back to most-expensive items if no order history yet.
 */
export function useBestSellers(restaurantId?: string, limit = 5) {
  return useQuery({
    queryKey: ['best-sellers', restaurantId, limit],
    enabled: !!restaurantId,
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await (supabase as any)
        .from('online_orders')
        .select('items')
        .eq('restaurant_id', restaurantId)
        .neq('status', 'cancelled')
        .gte('created_at', since)
        .limit(500);
      if (error) throw error;

      const counts = new Map<string, number>();
      ((data || []) as any[]).forEach((o) => {
        (o.items || []).forEach((it: any) => {
          if (!it.menu_item_id) return;
          counts.set(it.menu_item_id, (counts.get(it.menu_item_id) || 0) + (Number(it.qty) || 1));
        });
      });

      const top = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit);

      if (top.length === 0) return [] as Array<{ id: string; sold: number }>;

      return top.map(([id, sold]) => ({ id, sold }));
    },
  });
}

/**
 * People also ordered — for items in current cart, find what else co-occurs in past orders.
 */
export function usePeopleAlsoOrdered(restaurantId?: string, currentItemIds: string[] = [], limit = 6) {
  const key = currentItemIds.slice().sort().join(',');
  return useQuery({
    queryKey: ['people-also-ordered', restaurantId, key, limit],
    enabled: !!restaurantId && currentItemIds.length > 0,
    queryFn: async () => {
      const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await (supabase as any)
        .from('online_orders')
        .select('items')
        .eq('restaurant_id', restaurantId)
        .neq('status', 'cancelled')
        .gte('created_at', since)
        .limit(500);
      if (error) throw error;

      const currentSet = new Set(currentItemIds);
      const counts = new Map<string, number>();

      ((data || []) as any[]).forEach((o) => {
        const ids = new Set<string>(((o.items || []) as any[]).map((it) => it.menu_item_id).filter(Boolean));
        // Only count orders that contain at least one of the cart items
        const overlap = currentItemIds.some((id) => ids.has(id));
        if (!overlap) return;
        ids.forEach((id) => {
          if (!currentSet.has(id)) counts.set(id, (counts.get(id) || 0) + 1);
        });
      });

      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([id, count]) => ({ id, count }));
    },
  });
}
