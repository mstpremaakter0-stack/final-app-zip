import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { announceWaiterCall } from '@/lib/banglaVoice';

export interface WaiterCall {
  id: string;
  restaurant_id: string;
  table_number: number;
  status: 'pending' | 'acknowledged';
  created_at: string;
}

export const useWaiterCalls = (restaurantId: string | undefined, options?: { announce?: boolean }) => {
  const qc = useQueryClient();
  const seenIds = useRef<Set<string>>(new Set());
  const initialized = useRef(false);

  const query = useQuery({
    queryKey: ['waiter-calls', restaurantId],
    enabled: !!restaurantId,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('waiter_calls')
        .select('id, restaurant_id, table_number, status, created_at')
        .eq('restaurant_id', restaurantId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as WaiterCall[];
    },
  });

  // Mark existing calls as seen on first load (don't announce historical)
  useEffect(() => {
    if (!initialized.current && query.data) {
      query.data.forEach((c) => seenIds.current.add(c.id));
      initialized.current = true;
    }
  }, [query.data]);

  useEffect(() => {
    if (!restaurantId) return;
    const channel = supabase
      .channel(`waiter-calls-${restaurantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'waiter_calls', filter: `restaurant_id=eq.${restaurantId}` },
        (payload) => {
          if (payload.eventType === 'INSERT' && options?.announce) {
            const newCall = payload.new as WaiterCall;
            if (!seenIds.current.has(newCall.id)) {
              seenIds.current.add(newCall.id);
              announceWaiterCall(newCall.table_number);
            }
          }
          qc.invalidateQueries({ queryKey: ['waiter-calls', restaurantId] });
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [restaurantId, qc, options?.announce]);

  const acknowledge = async (id: string) => {
    await supabase.from('waiter_calls').update({ status: 'acknowledged' }).eq('id', id);
  };

  return { ...query, acknowledge };
};
