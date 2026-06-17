import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface LocationPing {
  id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  source: string;
  created_at: string;
}

export interface ZoneCluster {
  lat: number;
  lng: number;
  count: number;
  pings: LocationPing[];
}

/**
 * Fetches pre-clustered location pings from server-side aggregation.
 * Replaces raw row fetch + client-side bucketing.
 */
export const useCustomerLocationPings = (restaurantId?: string, days: number = 30) =>
  useQuery({
    queryKey: ['customer-pings-clustered', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async (): Promise<ZoneCluster[]> => {
      const { data, error } = await (supabase as any).rpc('admin_customer_pings_clustered', {
        p_restaurant_id: restaurantId,
        days_back: days,
        precision_digits: 3,
      });
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({
        lat: Number(r.lat),
        lng: Number(r.lng),
        count: Number(r.ping_count),
        pings: [],
      }));
    },
  });

/** Backward-compat client-side clustering for callers that still pass raw pings */
export const clusterPings = (pings: LocationPing[], precision: number = 3): ZoneCluster[] => {
  const buckets = new Map<string, ZoneCluster>();
  pings.forEach((p) => {
    const lat = Number(p.latitude);
    const lng = Number(p.longitude);
    const key = `${lat.toFixed(precision)},${lng.toFixed(precision)}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.pings.push(p);
    } else {
      buckets.set(key, { lat, lng, count: 1, pings: [p] });
    }
  });
  return Array.from(buckets.values()).sort((a, b) => b.count - a.count);
};
