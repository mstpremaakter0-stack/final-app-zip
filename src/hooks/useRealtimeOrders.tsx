import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient, QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useServiceEnabled } from '@/hooks/useServiceKillSwitches';
import { attachReliability } from '@/lib/realtimeReliability';
import type { RealtimeChannel } from '@supabase/supabase-js';

export interface OrderRow {
  id: string;
  restaurant_id: string;
  table_number: number;
  customer_name: string;
  status: 'pending' | 'confirmed' | 'preparing' | 'ready' | 'served' | 'cancelled';
  total: number;
  created_at: string;
  order_type?: 'dine_in' | 'pre_order_dinein' | 'pre_order_takeaway';
  pickup_code?: string | null;
  scheduled_at?: string | null;
  payment_status?: 'not_required' | 'pending' | 'paid_pending_verify' | 'verified' | 'rejected' | null;
  payment_trx_id?: string | null;
  payment_sender_number?: string | null;
  picked_up_at?: string | null;
  order_items: { id: string; name: string; price: number; quantity: number }[];
  loyalty_discount_amount?: number;
  loyalty_offer_discount?: number;
  loyalty_points_redeemed?: number;
  tip_amount?: number;
  tip_staff_id?: string | null;
  tip_staff?: { id: string; name: string } | null;
  platform_fee?: number;
  payment_method?: string;
  customer_phone?: string | null;
  source?: 'qr' | 'pos' | 'external' | 'phone' | 'booking' | 'reservation';
  external_partner_name?: string | null;
  rider_name?: string | null;
  rider_phone?: string | null;
  delivery_status?: 'pending' | 'assigned' | 'out_for_delivery' | 'delivered' | 'cancelled' | null;
}

const ORDER_SELECT = 'id,restaurant_id,table_number,customer_name,customer_phone,status,total,created_at,order_type,pickup_code,scheduled_at,payment_status,payment_trx_id,payment_sender_number,picked_up_at,loyalty_discount_amount,loyalty_offer_discount,loyalty_points_redeemed,tip_amount,tip_staff_id,platform_fee,payment_method,source,external_partner_name,rider_name,rider_phone,delivery_status,order_items(id,name,price,quantity),tip_staff:staff_members!orders_tip_staff_id_fkey(id,name)';

/**
 * Shared per-restaurant realtime channel registry.
 *
 * Reliability features:
 *  - Auto re-subscribe on CHANNEL_ERROR / TIMED_OUT / CLOSED (2s backoff)
 *  - Window 'online' + tab 'visible' -> rejoin + catch-up refetch
 *  - 20s periodic catch-up safety net
 *  - 60s silent-socket watchdog -> force rejoin even if socket reports OK
 *
 * Multiple components calling useRealtimeOrders(sameRestaurantId) MUST share
 * one Supabase channel — Realtime forbids adding `.on(postgres_changes, ...)`
 * after `.subscribe()`, so a second mount would otherwise crash.
 */
interface SharedEntry {
  channel: RealtimeChannel;
  refCount: number;
  newOrderSubscribers: Set<(o: OrderRow) => void>;
  localSeen: Set<string>;
  lastEventAt: number;
  rejoinTimer: ReturnType<typeof setTimeout> | null;
  watchdog: ReturnType<typeof setInterval> | null;
  detachReliability: (() => void) | null;
  generation: number; // incremented on each rejoin to keep channel names unique
}
const sharedChannels = new Map<string, SharedEntry>();

function refreshOrdersQuery(qc: QueryClient, restaurantId: string) {
  const queryKey = ['orders', restaurantId];
  qc.invalidateQueries({ queryKey });
  void qc.refetchQueries({ queryKey, type: 'active' });
}

function buildChannel(restaurantId: string, qc: QueryClient, entry: SharedEntry): RealtimeChannel {
  const queryKey = ['orders', restaurantId];
  const channelName = `orders-rt-${restaurantId}-${entry.generation}`;

  const handleInsert = async (payload: any) => {
    entry.lastEventAt = Date.now();
    const newOrder = payload.new as OrderRow;
    if (entry.localSeen.has(newOrder.id)) return;
    entry.localSeen.add(newOrder.id);
    const { data } = await supabase
      .from('orders')
      .select(ORDER_SELECT)
      .eq('id', newOrder.id)
      .maybeSingle();
    if (!data) return;
    const fullOrder = data as OrderRow;
    const prev = qc.getQueryData<OrderRow[]>(queryKey);
    if (!prev) {
      refreshOrdersQuery(qc, restaurantId);
    } else if (!prev.some((o) => o.id === fullOrder.id)) {
      qc.setQueryData<OrderRow[]>(queryKey, [fullOrder, ...prev]);
      // One safety-net refetch 800ms later to confirm consistency
      setTimeout(() => {
        const cur = qc.getQueryData<OrderRow[]>(queryKey);
        if (!cur || !cur.some((o) => o.id === fullOrder.id)) {
          refreshOrdersQuery(qc, restaurantId);
        }
      }, 800);
    }
    entry.newOrderSubscribers.forEach((cb) => {
      try { cb(fullOrder); } catch { /* ignore */ }
    });
  };

  return supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
      handleInsert
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
      (payload) => {
        entry.lastEventAt = Date.now();
        const updated = payload.new as OrderRow;
        const old = payload.old as Partial<OrderRow>;
        const tipStaffChanged = old?.tip_staff_id !== updated.tip_staff_id;
        if (tipStaffChanged) {
          refreshOrdersQuery(qc, restaurantId);
          return;
        }
        qc.setQueryData<OrderRow[]>(queryKey, (prev) => {
          if (!prev) return prev;
          return prev.map((o) => (o.id === updated.id ? { ...o, ...updated, order_items: o.order_items, tip_staff: o.tip_staff } : o));
        });
        refreshOrdersQuery(qc, restaurantId);
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
      (payload) => {
        entry.lastEventAt = Date.now();
        const removed = payload.old as Partial<OrderRow>;
        if (!removed?.id) return;
        entry.localSeen.delete(removed.id);
        qc.setQueryData<OrderRow[]>(queryKey, (prev) => prev?.filter((o) => o.id !== removed.id) ?? prev);
      refreshOrdersQuery(qc, restaurantId);
      }
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, (payload) => {
      entry.lastEventAt = Date.now();
      const row = (payload.new ?? payload.old) as { order_id?: string } | null;
      const orderId = row?.order_id;
      if (!orderId) return;
      const cached = qc.getQueryData<OrderRow[]>(queryKey);
      if (cached?.some((o) => o.id === orderId)) {
        refreshOrdersQuery(qc, restaurantId);
      }
    });
}

function subscribeWithRetry(restaurantId: string, qc: QueryClient, entry: SharedEntry) {
  if (entry.rejoinTimer) {
    clearTimeout(entry.rejoinTimer);
    entry.rejoinTimer = null;
  }
  entry.channel.subscribe((status) => {
    console.log(`[realtime-orders ${restaurantId.slice(0, 8)}] status:`, status);
    if (status === 'SUBSCRIBED') {
      entry.lastEventAt = Date.now();
    }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      scheduleRejoin(restaurantId, qc, entry, 2000);
    }
  });
}

function scheduleRejoin(restaurantId: string, qc: QueryClient, entry: SharedEntry, delayMs = 0) {
  if (entry.rejoinTimer) return; // already scheduled
  entry.rejoinTimer = setTimeout(() => {
    entry.rejoinTimer = null;
    rejoinNow(restaurantId, qc, entry);
  }, delayMs);
}

function rejoinNow(restaurantId: string, qc: QueryClient, entry: SharedEntry) {
  console.log(`[realtime-orders ${restaurantId.slice(0, 8)}] rejoining...`);
  try { supabase.removeChannel(entry.channel); } catch { /* ignore */ }
  entry.generation += 1; // unique name per rejoin → avoids "callbacks after subscribe" error
  entry.channel = buildChannel(restaurantId, qc, entry);
  entry.lastEventAt = Date.now();
  subscribeWithRetry(restaurantId, qc, entry);
  // After rejoin, run a catch-up to bridge any missed window
  void catchUp(restaurantId, qc, entry);
}

async function catchUp(restaurantId: string, qc: QueryClient, entry: SharedEntry) {
  const queryKey = ['orders', restaurantId];
  try {
    const cached = qc.getQueryData<OrderRow[]>(queryKey);
    const lastSeenIso = cached?.[0]?.created_at
      ? new Date(new Date(cached[0].created_at).getTime() - 1000).toISOString()
      : new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from('orders')
      .select(ORDER_SELECT)
      .eq('restaurant_id', restaurantId)
      .gt('created_at', lastSeenIso)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error || !data?.length) return;
    const rows = data as OrderRow[];
    const prev = qc.getQueryData<OrderRow[]>(queryKey) ?? [];
    const newOnes = rows.filter((o) => !prev.some((p) => p.id === o.id));
    if (!newOnes.length) return;
    console.log(`[realtime-orders ${restaurantId.slice(0, 8)}] catch-up found`, newOnes.length, 'new order(s)');
    qc.setQueryData<OrderRow[]>(queryKey, [...newOnes, ...prev]);
    refreshOrdersQuery(qc, restaurantId);
    newOnes.forEach((o) => {
      if (entry.localSeen.has(o.id)) return;
      entry.localSeen.add(o.id);
      entry.newOrderSubscribers.forEach((cb) => {
        try { cb(o); } catch { /* ignore */ }
      });
    });
  } catch (e) {
    console.warn('[realtime-orders] catch-up failed:', e);
  }
}

function acquireChannel(restaurantId: string, qc: QueryClient): SharedEntry {
  const existing = sharedChannels.get(restaurantId);
  if (existing) {
    existing.refCount += 1;
    return existing;
  }

  const entry: SharedEntry = {
    channel: null as unknown as RealtimeChannel,
    refCount: 1,
    newOrderSubscribers: new Set(),
    localSeen: new Set(),
    lastEventAt: Date.now(),
    rejoinTimer: null,
    watchdog: null,
    detachReliability: null,
    generation: 0,
  };

  entry.channel = buildChannel(restaurantId, qc, entry);
  subscribeWithRetry(restaurantId, qc, entry);

  // Reliability: rejoin on online, catch-up on visible + every 20s
  entry.detachReliability = attachReliability(
    () => rejoinNow(restaurantId, qc, entry),
    () => catchUp(restaurantId, qc, entry),
  );

  // Watchdog: if no realtime event for 60s while tab visible, force rejoin
  entry.watchdog = setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    const silentMs = Date.now() - entry.lastEventAt;
    if (silentMs > 60000) {
      console.log(`[realtime-orders ${restaurantId.slice(0, 8)}] watchdog: silent ${Math.round(silentMs / 1000)}s, forcing rejoin`);
      entry.lastEventAt = Date.now(); // avoid back-to-back rejoin
      rejoinNow(restaurantId, qc, entry);
    }
  }, 30000);

  sharedChannels.set(restaurantId, entry);
  return entry;
}

function releaseChannel(restaurantId: string) {
  const entry = sharedChannels.get(restaurantId);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    if (entry.rejoinTimer) clearTimeout(entry.rejoinTimer);
    if (entry.watchdog) clearInterval(entry.watchdog);
    entry.detachReliability?.();
    try { supabase.removeChannel(entry.channel); } catch { /* ignore */ }
    sharedChannels.delete(restaurantId);
  }
}

export const useRealtimeOrders = (
  restaurantId: string | undefined,
  options?: { onNewOrder?: (order: OrderRow) => void }
) => {
  const qc = useQueryClient();
  const initializedSeen = useRef(false);
  const onNewOrderRef = useRef(options?.onNewOrder);
  onNewOrderRef.current = options?.onNewOrder;
  const realtimeEnabled = useServiceEnabled('realtime_orders', restaurantId);

  const query = useQuery({
    queryKey: ['orders', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('orders')
        .select(ORDER_SELECT)
        .eq('restaurant_id', restaurantId!)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      return data as OrderRow[];
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: 'always',
  });

  // Track which orders are "already known" so the per-component onNewOrder
  // callback doesn't re-fire for historical rows on first load.
  const componentSeen = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!initializedSeen.current && query.data) {
      query.data.forEach((o) => componentSeen.current.add(o.id));
      initializedSeen.current = true;
    }
  }, [query.data]);

  useEffect(() => {
    if (!restaurantId || !realtimeEnabled) return;

    const entry = acquireChannel(restaurantId, qc);

    // Per-component wrapper so each caller's onNewOrder is honoured,
    // and historical orders aren't replayed.
    const wrapper = (order: OrderRow) => {
      if (componentSeen.current.has(order.id)) return;
      componentSeen.current.add(order.id);
      onNewOrderRef.current?.(order);
    };
    entry.newOrderSubscribers.add(wrapper);

    return () => {
      entry.newOrderSubscribers.delete(wrapper);
      releaseChannel(restaurantId);
    };
  }, [restaurantId, qc, realtimeEnabled]);

  return query;
};
