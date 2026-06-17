import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { announceNewOnlineOrder, clearAlertLock } from '@/lib/banglaVoice';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { attachReliability } from '@/lib/realtimeReliability';

/**
 * Mount inside owner dashboard. Subscribes to online_orders INSERTs
 * for the current restaurant and plays a Bangla voice notification
 * + toast. Also acts as a backup poll in case realtime drops.
 */
export const OnlineOrderNotifier = ({ restaurantId }: { restaurantId?: string }) => {
  const qc = useQueryClient();
  const seen = useRef<Set<string>>(new Set());
  const seeded = useRef(false);
  const lastEventAt = useRef(Date.now());

  useEffect(() => {
    if (!restaurantId) return;
    seen.current.clear();
    seeded.current = false;
    lastEventAt.current = Date.now();
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const mountedAtIso = new Date().toISOString();

    const refreshOnlineData = () => {
      qc.invalidateQueries({ queryKey: ['online-orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['online-orders'] });
      qc.invalidateQueries({ queryKey: ['owner-stats', restaurantId] });
      qc.invalidateQueries({ queryKey: ['dashboard-low-reviews', restaurantId] });
      void qc.refetchQueries({ queryKey: ['online-orders', restaurantId], type: 'active' });
      void qc.refetchQueries({ queryKey: ['owner-stats', restaurantId], type: 'active' });
    };

    const upsertCachedOrder = (row: any) => {
      if (!row?.id) return;
      qc.setQueryData<any[]>(['online-orders', restaurantId], (prev) => {
        if (!prev) return prev;
        const exists = prev.some((o) => o.id === row.id);
        if (exists) return prev.map((o) => (o.id === row.id ? { ...o, ...row } : o));
        return [row, ...prev].slice(0, 200);
      });
    };

    const notifyNew = (row: any) => {
      if (!row?.id || seen.current.has(row.id)) return;
      seen.current.add(row.id);
      if (row.status === 'cancelled') return;
      toast.success(`🛵 নতুন অনলাইন অর্ডার · ${row.order_code}`);
      try { announceNewOnlineOrder((row.fulfillment_type || 'delivery') as any, false, `online:${row.id}`); } catch { /* ignore */ }
    };

    const handlePayload = (payload: any) => {
      lastEventAt.current = Date.now();
      const row: any = payload.new ?? payload.old;
      if (payload.eventType === 'UPDATE' && payload.new) upsertCachedOrder(payload.new);
      if (payload.eventType === 'INSERT' && payload.new) {
        upsertCachedOrder(payload.new);
        notifyNew(payload.new);
      }
      if (payload.eventType === 'UPDATE') {
        const next = payload.new as any;
        const prev = payload.old as any;
        if (next?.status === 'cancelled' && prev?.status !== 'cancelled') {
          clearAlertLock(`online:${next.id}`);
          toast.warning(`❌ অনলাইন অর্ডার বাতিল হয়েছে · ${next.order_code || ''}`);
        }
        // Owner moved the order forward (accepted/confirmed/preparing/...) → silence the ringing chime
        if (next?.status && prev?.status === 'pending' && next.status !== 'pending') {
          clearAlertLock(`online:${next.id}`);
        }
      }
      refreshOnlineData();
    };

    const catchUp = async () => {
      if (!seeded.current) return;
      const { data } = await (supabase as any)
        .from('online_orders_full')
        .select('id, restaurant_id, order_code, customer_name, customer_phone, customer_address, customer_lat, customer_lng, items, subtotal, distance_km, delivery_fee, platform_fee, total, payment_method, payment_trx_id, payment_received, status, notes, rider_id, rider_assigned_at, picked_up_at, delivered_at, created_at, updated_at, source, entry_user_id, delivery_charge, fulfillment_type, scheduled_for, group_code, pickup_code, pickup_verified_at, rider_lat, rider_lng, rider_location_updated_at, rider_eta_minutes, rider_payout, assignment_attempts, rider_phone, cancelled_by, cancelled_at, refund_status, delivery_otp, delivery_otp_expires_at, on_the_way_at, delivery_proof_url, service_type, service_details, was_late, user_id, customer_eta_notified_stage, batch_id, batch_sequence, surge_multiplier_applied, fraud_flags, expected_eta_minutes, actual_delivery_minutes, delivered_lat, delivered_lng, client_uuid')
        .eq('restaurant_id', restaurantId)
        .gte('created_at', mountedAtIso)
        .order('created_at', { ascending: false })
        .limit(20);
      if (cancelled || !data) return;
      const fresh = (data as any[]).filter((o) => !seen.current.has(o.id));
      if (!fresh.length) return;
      fresh.reverse().forEach((o) => {
        upsertCachedOrder(o);
        notifyNew(o);
      });
      refreshOnlineData();
    };

    const subscribe = () => {
      if (cancelled) return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      const next = supabase
        .channel(`owner-online-${restaurantId}-${Date.now()}-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'online_orders', filter: `restaurant_id=eq.${restaurantId}` },
          handlePayload,
        );
      const prev = channel;
      channel = next;
      if (prev) { try { supabase.removeChannel(prev); } catch { /* ignore */ } }
      next.subscribe((status) => {
        if (next !== channel) return;
        if (status === 'SUBSCRIBED') {
          lastEventAt.current = Date.now();
          void catchUp();
        }
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !cancelled) {
          retryTimer = setTimeout(subscribe, 2500);
        }
      });
    };

    // Seed: ignore everything already in the DB at mount time
    (async () => {
      const { data } = await supabase
        .from('online_orders')
        .select('id, created_at')
        .eq('restaurant_id', restaurantId)
        .lt('created_at', mountedAtIso)
        .order('created_at', { ascending: false })
        .limit(100);
      if (cancelled) return;
      data?.forEach((o: any) => seen.current.add(o.id));
      seeded.current = true;
      subscribe();
      void catchUp();
    })();

    const detachReliability = attachReliability(subscribe, catchUp);
    const poll = setInterval(() => { void catchUp(); }, 10_000);
    const watchdog = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (Date.now() - lastEventAt.current > 90_000) {
        lastEventAt.current = Date.now();
        subscribe();
      }
    }, 30_000);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(poll);
      clearInterval(watchdog);
      detachReliability();
      if (channel) supabase.removeChannel(channel);
    };
  }, [restaurantId, qc]);

  return null;
};

export default OnlineOrderNotifier;
