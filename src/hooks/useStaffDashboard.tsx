import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { StaffSession } from '@/lib/staffSession';
import { announceNewOrder, announceWaiterCall } from '@/lib/banglaVoice';
import { attachReliability } from '@/lib/realtimeReliability';

export interface StaffOrder {
  id: string;
  table_number: number;
  customer_name: string;
  status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'served' | 'cancelled';
  total: number;
  created_at: string;
  assigned_staff_id: string | null;
  assigned_staff_name: string | null;
  order_type?: 'dine_in' | 'pre_order_dinein' | 'pre_order_takeaway';
  pickup_code?: string | null;
  source?: 'qr' | 'pos' | 'external' | 'phone' | 'booking' | 'reservation';
  order_items: { id: string; name: string; price: number; quantity: number }[];
}
export interface StaffWaiterCall {
  id: string;
  table_number: number;
  created_at: string;
}
export interface StaffDashboardData {
  staff: { id: string; name: string; role: string; restaurant_id: string };
  orders: StaffOrder[];
  calls: StaffWaiterCall[];
  open_attendance: { id: string; check_in_at: string; check_out_at: string | null } | null;
  today_minutes: number;
}

export const useStaffDashboard = (session: StaffSession | null) => {
  const qc = useQueryClient();
  const seenOrders = useRef<Set<string>>(new Set());
  const seenCalls = useRef<Set<string>>(new Set());
  const initialized = useRef(false);
  const lastCatchUpAt = useRef<number>(Date.now());
  const lastEventAt = useRef<number>(Date.now());

  const query = useQuery({
    queryKey: ['staff-dashboard', session?.staff_id],
    enabled: !!session,
    refetchInterval: 30_000, // 8s → 20s → 30s (realtime is primary)
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: 'always',
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('staff_get_dashboard', {
        _staff_id: session!.staff_id,
        _pin: session!.pin,
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'failed');
      return data as StaffDashboardData;
    },
  });

  // Seed seen IDs from initial load (no historical alerts)
  useEffect(() => {
    if (!initialized.current && query.data) {
      query.data.orders.forEach(o => seenOrders.current.add(o.id));
      query.data.calls.forEach(c => seenCalls.current.add(c.id));
      initialized.current = true;
      lastCatchUpAt.current = Date.now();
      console.log('[StaffDashboard] seeded', query.data.orders.length, 'orders,', query.data.calls.length, 'calls');
    }
  }, [query.data]);

  // Reset on staff/restaurant change
  useEffect(() => {
    initialized.current = false;
    seenOrders.current = new Set();
    seenCalls.current = new Set();
    lastCatchUpAt.current = Date.now();
    lastEventAt.current = Date.now();
  }, [session?.staff_id, session?.restaurant_id]);

  // Realtime listeners — subscribe as soon as session is available; catch-up will
  // ignore historical IDs once seeded.
  useEffect(() => {
    if (!session) return;
    const rid = session.restaurant_id;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdog: ReturnType<typeof setInterval> | null = null;

    const refreshDashboard = () => {
      qc.invalidateQueries({ queryKey: ['staff-dashboard', session.staff_id] });
      void qc.refetchQueries({ queryKey: ['staff-dashboard', session.staff_id], type: 'active' });
    };

    const handleOrderInsert = (row: any) => {
      lastEventAt.current = Date.now();
      const id = row?.id;
      if (!id) return;
      if (!initialized.current) {
        // Seed silently — first-load snapshot will mark these too
        seenOrders.current.add(id);
        return;
      }
      if (seenOrders.current.has(id)) return;
      seenOrders.current.add(id);
      announceNewOrder(row.table_number || 0, false, `order:${id}`);
      refreshDashboard();
      setTimeout(refreshDashboard, 1000);
    };
    const handleCallInsert = (row: any) => {
      lastEventAt.current = Date.now();
      const id = row?.id;
      if (!id) return;
      if (!initialized.current) {
        seenCalls.current.add(id);
        return;
      }
      if (seenCalls.current.has(id)) return;
      seenCalls.current.add(id);
      announceWaiterCall(row.table_number || 0);
      refreshDashboard();
    };

    const subscribe = () => {
      if (cancelled) return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      const myChannel = supabase
        .channel(`staff-${session.staff_id}-${Date.now()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${rid}` },
          (payload: any) => handleOrderInsert(payload.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${rid}` },
          () => { lastEventAt.current = Date.now(); refreshDashboard(); })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'waiter_calls', filter: `restaurant_id=eq.${rid}` },
          (payload: any) => handleCallInsert(payload.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'waiter_calls', filter: `restaurant_id=eq.${rid}` },
          () => { lastEventAt.current = Date.now(); refreshDashboard(); });
      const prev = channel;
      channel = myChannel;
      if (prev) { try { supabase.removeChannel(prev); } catch {} }
      myChannel.subscribe((status) => {
        if (myChannel !== channel) return;
        console.log('[StaffDashboard] channel status:', status);
        if (status === 'SUBSCRIBED') lastEventAt.current = Date.now();
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !cancelled) {
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => { if (myChannel === channel && !cancelled) { subscribe(); refreshDashboard(); } }, 3000);
        }
      });
    };

    const catchUp = async () => {
      if (!initialized.current) return;
      const sinceIso = new Date(lastCatchUpAt.current - 5000).toISOString();
      lastCatchUpAt.current = Date.now();
      try {
        const [{ data: orders }, { data: calls }] = await Promise.all([
          supabase.from('orders')
            .select('id, table_number')
            .eq('restaurant_id', rid)
            .gte('created_at', sinceIso),
          supabase.from('waiter_calls')
            .select('id, table_number, created_at')
            .eq('restaurant_id', rid)
            .gte('created_at', sinceIso),
        ]);
        orders?.forEach((o: any) => handleOrderInsert(o));
        calls?.forEach((c: any) => handleCallInsert(c));
        refreshDashboard();
      } catch (e) {
        console.warn('[StaffDashboard] catch-up failed:', e);
      }
    };

    subscribe();
    const detachReliability = attachReliability(
      () => {
        const state = (channel as any)?.state;
        if (state !== 'joined') subscribe();
        refreshDashboard();
      },
      () => catchUp(),
    );

    watchdog = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const silentMs = Date.now() - lastEventAt.current;
      if (silentMs > 60000) {
        console.log('[StaffDashboard] watchdog: silent socket, rejoining');
        lastEventAt.current = Date.now();
        subscribe();
        refreshDashboard();
      }
    }, 30000);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (watchdog) clearInterval(watchdog);
      if (channel) { try { supabase.removeChannel(channel); } catch {} }
      detachReliability();
    };
  }, [session, qc]);

  return query;
};

export const staffActions = {
  claim: async (s: StaffSession, orderId: string) => {
    const { data, error } = await (supabase as any).rpc('staff_claim_order', {
      _staff_id: s.staff_id, _pin: s.pin, _order_id: orderId,
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'failed');
  },
  updateStatus: async (s: StaffSession, orderId: string, status: string) => {
    const { data, error } = await (supabase as any).rpc('staff_update_order_status', {
      _staff_id: s.staff_id, _pin: s.pin, _order_id: orderId, _status: status,
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'failed');
  },
  dismissCall: async (s: StaffSession, callId: string) => {
    const { data, error } = await (supabase as any).rpc('staff_dismiss_waiter_call', {
      _staff_id: s.staff_id, _pin: s.pin, _call_id: callId,
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'failed');
  },
  toggleAttendance: async (s: StaffSession) => {
    const { data, error } = await (supabase as any).rpc('pin_check_in_out', {
      _restaurant_id: s.restaurant_id, _pin: s.pin,
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || 'failed');
    return data;
  },
};
