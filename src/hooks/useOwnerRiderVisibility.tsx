import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface OnlineRider {
  id: string;
  name: string;
  phone: string;
  current_lat: number | null;
  current_lng: number | null;
  location_updated_at: string | null;
  last_ping_at: string | null;
  // derived
  active_order?: {
    id: string;
    order_code: string;
    status: string;
    customer_name: string;
    customer_lat: number | null;
    customer_lng: number | null;
  } | null;
  staleness: 'fresh' | 'stale' | 'unknown'; // fresh <2min, stale >2min, unknown null
  busy: boolean;
}

export interface PendingDispatchOrder {
  id: string;
  order_code: string;
  status: string;
  created_at: string;
  customer_name: string;
  reason: 'unassigned' | 'all_rejected';
  age_seconds: number;
  total_attempts: number;
}

export interface RequestTickerRow {
  id: string;
  online_order_id: string;
  order_code: string;
  rider_id: string;
  rider_name: string;
  status: string;
  sent_at: string;
  expires_at: string;
  responded_at: string | null;
}

const ACTIVE_STATUSES = ['ready', 'picked_up', 'on_the_way'] as const;
const NEEDS_RIDER = ['confirmed', 'preparing', 'ready'] as const;

export function useOwnerRiderVisibility(restaurantId?: string, entryUserId?: string) {
  const qc = useQueryClient();
  const scope = restaurantId ? `restaurant:${restaurantId}` : entryUserId ? `entry:${entryUserId}` : '__all__';

  const query = useQuery({
    queryKey: ['owner-rider-vis', scope],
    refetchInterval: 30_000,
    queryFn: async () => {
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const riderLiveAfter = Date.now() - 3 * 60 * 1000;

      let ordersQ = supabase
        .from('online_orders')
        .select('id,order_code,status,created_at,customer_name,customer_lat,customer_lng,rider_id,assignment_attempts,fulfillment_type,restaurant_id,entry_user_id')
        .in('status', ['confirmed', 'preparing', 'ready', 'picked_up', 'on_the_way'])
        .order('created_at', { ascending: false })
        .limit(100);
      if (restaurantId) ordersQ = ordersQ.eq('restaurant_id', restaurantId);
      if (entryUserId) ordersQ = ordersQ.eq('entry_user_id', entryUserId);

      let requestsQ: any = (supabase as any)
        .from('rider_order_requests')
        .select('id,online_order_id,rider_id,status,sent_at,expires_at,responded_at, online_orders!inner(order_code,restaurant_id,entry_user_id), riders(name)')
        .gte('sent_at', fiveMinAgo)
        .order('sent_at', { ascending: false })
        .limit(80);
      if (restaurantId) requestsQ = requestsQ.eq('online_orders.restaurant_id', restaurantId);
      if (entryUserId) requestsQ = requestsQ.eq('online_orders.entry_user_id', entryUserId);

      const [ridersRes, ordersRes, requestsRes] = await Promise.all([
        supabase
          .from('riders')
          .select('id,name,phone,current_lat,current_lng,location_updated_at,last_ping_at,is_online,is_active,verification_status')
          .eq('is_online', true)
          .eq('is_active', true)
          .eq('verification_status', 'approved')
          .limit(200),
        ordersQ,
        requestsQ,
      ]);

      const riders = (ridersRes.data || []).filter((r: any) => {
        const ping = r.location_updated_at || r.last_ping_at;
        return !!ping && new Date(ping).getTime() > riderLiveAfter;
      });
      const orders = ordersRes.data || [];
      const requests = (requestsRes.data || []) as any[];

      // Map rider -> active order (delivery only)
      const riderToOrder: Record<string, any> = {};
      for (const o of orders) {
        if (o.rider_id && ['picked_up', 'on_the_way', 'ready'].includes(o.status)) {
          riderToOrder[o.rider_id] = o;
        }
      }

      const now = Date.now();
      const onlineRiders: OnlineRider[] = riders.map((r: any) => {
        const ord = riderToOrder[r.id] || null;
        const upd = (r.location_updated_at || r.last_ping_at) ? new Date(r.location_updated_at || r.last_ping_at).getTime() : null;
        const ageSec = upd ? (now - upd) / 1000 : null;
        let staleness: OnlineRider['staleness'] = 'unknown';
        if (ageSec != null) staleness = ageSec < 120 ? 'fresh' : 'stale';
        return {
          id: r.id,
          name: r.name,
          phone: r.phone,
          current_lat: r.current_lat != null ? Number(r.current_lat) : null,
          current_lng: r.current_lng != null ? Number(r.current_lng) : null,
          location_updated_at: r.location_updated_at,
          last_ping_at: r.last_ping_at,
          active_order: ord ? {
            id: ord.id, order_code: ord.order_code, status: ord.status,
            customer_name: ord.customer_name,
            customer_lat: ord.customer_lat != null ? Number(ord.customer_lat) : null,
            customer_lng: ord.customer_lng != null ? Number(ord.customer_lng) : null,
          } : null,
          staleness,
          busy: !!ord,
        };
      });

      // Pending dispatch: NEEDS_RIDER status, no rider_id, age > 60s
      // OR: any request set where all are rejected/expired and no accepted
      const reqByOrder: Record<string, any[]> = {};
      for (const rr of requests) {
        (reqByOrder[rr.online_order_id] ||= []).push(rr);
      }

      const pendingDispatch: PendingDispatchOrder[] = [];
      for (const o of orders) {
        if (!(NEEDS_RIDER as readonly string[]).includes(o.status)) continue;
        if (o.fulfillment_type && o.fulfillment_type !== 'delivery') continue;
        const ageSec = Math.round((now - new Date(o.created_at).getTime()) / 1000);
        const rs = reqByOrder[o.id] || [];
        const hasAccepted = rs.some((r) => r.status === 'accepted') || !!o.rider_id;
        if (hasAccepted) continue;
        const allRejected = rs.length > 0 && rs.every((r) => ['rejected', 'expired'].includes(r.status));
        if (!o.rider_id && (ageSec > 60 || allRejected)) {
          pendingDispatch.push({
            id: o.id,
            order_code: o.order_code,
            status: o.status,
            created_at: o.created_at,
            customer_name: o.customer_name,
            reason: allRejected ? 'all_rejected' : 'unassigned',
            age_seconds: ageSec,
            total_attempts: o.assignment_attempts || 0,
          });
        }
      }

      const ticker: RequestTickerRow[] = requests.map((r: any) => ({
        id: r.id,
        online_order_id: r.online_order_id,
        order_code: r.online_orders?.order_code || '',
        rider_id: r.rider_id,
        rider_name: r.riders?.name || '—',
        status: r.status,
        sent_at: r.sent_at,
        expires_at: r.expires_at,
        responded_at: r.responded_at,
      }));

      return { onlineRiders, pendingDispatch, ticker };
    },
  });

  // Realtime invalidation
  useEffect(() => {
    const ch = supabase
      .channel(`owner-rider-vis-${restaurantId ?? entryUserId ?? 'global'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'riders' },
        () => qc.invalidateQueries({ queryKey: ['owner-rider-vis', scope] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_order_requests' },
        () => qc.invalidateQueries({ queryKey: ['owner-rider-vis', scope] }))
      .on('postgres_changes',
        restaurantId
          ? { event: 'UPDATE', schema: 'public', table: 'online_orders', filter: `restaurant_id=eq.${restaurantId}` }
          : entryUserId
          ? { event: 'UPDATE', schema: 'public', table: 'online_orders', filter: `entry_user_id=eq.${entryUserId}` }
          : { event: 'UPDATE', schema: 'public', table: 'online_orders' },
        () => qc.invalidateQueries({ queryKey: ['owner-rider-vis', scope] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurantId, entryUserId, scope, qc]);

  return query;
}

export async function retryDispatch(orderId: string) {
  const { data, error } = await supabase.functions.invoke('rider-smart-dispatch', {
    body: { order_id: orderId },
  });
  if (error) throw error;
  return data;
}
