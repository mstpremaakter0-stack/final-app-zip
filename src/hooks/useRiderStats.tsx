import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';

export interface RiderStat {
  acceptance_pct: number | null; // null when no requests in window
  today_deliveries: number;
  current_load: number;
}

const dhakaTodayStartIso = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day'), -6)).toISOString();
};

const ACTIVE_LOAD = ['ready', 'picked_up', 'on_the_way'] as const;

export const useRiderStats = () => {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['rider-stats'],
    refetchInterval: 30_000,
    queryFn: async (): Promise<Record<string, RiderStat>> => {
      // Server-side aggregation — only returns one row per rider, not raw events
      const { data, error } = await (supabase as any).rpc('admin_rider_stats_summary');
      if (error) throw error;
      const out: Record<string, RiderStat> = {};
      (data || []).forEach((r: any) => {
        if (!r.rider_id) return;
        out[r.rider_id] = {
          acceptance_pct: r.acceptance_pct ?? null,
          today_deliveries: r.today_deliveries ?? 0,
          current_load: r.current_load ?? 0,
        };
      });
      return out;
    },
  });

  // Realtime invalidate
  useEffect(() => {
    const ch = supabase.channel(`rider-stats-watch-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_order_requests' },
        () => qc.invalidateQueries({ queryKey: ['rider-stats'] }))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'online_orders' },
        () => qc.invalidateQueries({ queryKey: ['rider-stats'] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  return query;
};
