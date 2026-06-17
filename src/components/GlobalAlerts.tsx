import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { announceNewOrder, announceWaiterCall, announceSpinWin, announceReservation, unlockVoice } from '@/lib/banglaVoice';
import { toast } from '@/hooks/use-toast';
import { attachReliability } from '@/lib/realtimeReliability';

/**
 * Owner-wide alert listener. Mounts once inside OwnerLayout so notifications
 * (Bangla voice + toast) trigger from ANY page — Dashboard, Menu, Orders, Kitchen, etc.
 *
 * Resilience:
 *  - Auto rejoins channel on `online` / visibility return
 *  - Catch-up fetch (last 90s) for any missed orders / waiter calls / spin wins
 *  - 45s heartbeat catch-up while visible
 */
export const GlobalAlerts = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const qc = useQueryClient();
  const seenOrderIds = useRef<Set<string>>(new Set());
  const seenCallIds = useRef<Set<string>>(new Set());
  const seenSpinIds = useRef<Set<string>>(new Set());
  const seenReservationIds = useRef<Set<string>>(new Set());
  const initialized = useRef(false);
  // Buffer events that arrive between subscribe and preload completion — replay after init.
  const pendingOrders = useRef<Array<{ id: string; table_number: number; customer_name: string; status?: string; source?: string }>>([]);
  const pendingCalls = useRef<Array<{ id: string; table_number: number }>>([]);
  const pendingSpins = useRef<Array<{ id: string; status: string; prize_label: string; order_id: string | null }>>([]);
  const pendingReservations = useRef<Array<{ id: string; customer_name: string; party_size: number; scheduled_at: string }>>([]);
  const lastCatchUpAt = useRef<number>(Date.now());
  const restaurantId = restaurant?.id;

  // Reset state when restaurant changes (multi-outlet switch)
  useEffect(() => {
    initialized.current = false;
    seenOrderIds.current = new Set();
    seenCallIds.current = new Set();
    seenSpinIds.current = new Set();
    seenReservationIds.current = new Set();
    pendingOrders.current = [];
    pendingCalls.current = [];
    pendingSpins.current = [];
    pendingReservations.current = [];
    lastCatchUpAt.current = Date.now();
  }, [restaurantId]);

  // Unlock browser voice on first user interaction (autoplay policy)
  useEffect(() => {
    const unlock = () => {
      unlockVoice().catch(() => {});
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock);
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  // Pre-load existing IDs + subscribe in sequence (race condition fix)
  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const subscribe = () => {
      if (cancelled) return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      const myChannel = supabase
        .channel(`global-alerts-${restaurantId}-${Date.now()}`);
      // Tear down previous channel AFTER creating new ref so callbacks ignore stale.
      const prev = channel;
      channel = myChannel;
      if (prev) { try { supabase.removeChannel(prev); } catch {} }
      myChannel
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
          (payload) => {
            const o = payload.new as { id: string; table_number: number; customer_name: string; status?: string; source?: string };
            if (!initialized.current) { pendingOrders.current.push(o); return; }
            handleOrder(o);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'waiter_calls', filter: `restaurant_id=eq.${restaurantId}` },
          (payload) => {
            const c = payload.new as { id: string; table_number: number };
            if (!initialized.current) { pendingCalls.current.push(c); return; }
            handleCall(c);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'spin_results', filter: `restaurant_id=eq.${restaurantId}` },
          async (payload) => {
            const s = payload.new as { id: string; status: string; prize_label: string; order_id: string | null };
            if (!initialized.current) { pendingSpins.current.push(s); return; }
            await handleSpin(s);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'reservations', filter: `restaurant_id=eq.${restaurantId}` },
          (payload) => {
            const r = payload.new as { id: string; customer_name: string; party_size: number; scheduled_at: string };
            if (!initialized.current) { pendingReservations.current.push(r); return; }
            handleReservation(r);
          }
        )
        .subscribe((status) => {
          if (myChannel !== channel) return;
          console.log('[GlobalAlerts] channel status:', status);
          if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !cancelled) {
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = setTimeout(() => { if (myChannel === channel && !cancelled) subscribe(); }, 3000);
          }
        });
    };

    const handleOrder = (o: { id: string; table_number: number; customer_name: string; status?: string; source?: string }) => {
      if (!initialized.current || seenOrderIds.current.has(o.id)) return;
      // Skip cancelled orders — never bell-ring for orders that came in already cancelled
      if (o.status === 'cancelled') { seenOrderIds.current.add(o.id); return; }
      // Skip POS counter sales — owner just made them, no need to bell-ring themselves.
      // Kitchen / staff page realtime subscriptions still receive the row normally.
      if (o.source === 'pos') { seenOrderIds.current.add(o.id); qc.invalidateQueries({ queryKey: ['orders', restaurantId] }); return; }
      seenOrderIds.current.add(o.id);
      announceNewOrder(o.table_number, false, `order:${o.id}`);
      toast({ title: '🔔 নতুন অর্ডার!', description: `টেবিল ${o.table_number} — ${o.customer_name}` });
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      // Fire web-push in parallel (works even if tab loses focus later). Fire-and-forget.
      supabase.functions.invoke('send-push-notification', {
        body: {
          restaurant_id: restaurantId,
          title: '🔔 নতুন অর্ডার!',
          body: `টেবিল ${o.table_number} — ${o.customer_name}`,
          url: '/owner/orders',
        },
      }).catch(() => {});
    };
    const handleCall = (c: { id: string; table_number: number }) => {
      if (!initialized.current || seenCallIds.current.has(c.id)) return;
      seenCallIds.current.add(c.id);
      announceWaiterCall(c.table_number);
      toast({ title: '🛎️ ওয়েটার ডাকছে!', description: `টেবিল ${c.table_number}` });
      qc.invalidateQueries({ queryKey: ['waiter-calls', restaurantId] });
    };
    const handleSpin = async (s: { id: string; status: string; prize_label: string; order_id: string | null }) => {
      if (!initialized.current || seenSpinIds.current.has(s.id)) return;
      seenSpinIds.current.add(s.id);
      if (s.status !== 'won') return;
      let tableNum = 0;
      if (s.order_id) {
        const { data: ord } = await supabase.from('orders').select('table_number').eq('id', s.order_id).maybeSingle();
        tableNum = ord?.table_number ?? 0;
      }
      announceSpinWin(tableNum, s.prize_label);
      toast({ title: '🎉 কাস্টমার Spin জিতেছেন!', description: `টেবিল ${tableNum} — ${s.prize_label}` });
      qc.invalidateQueries({ queryKey: ['spin-results', restaurantId] });
    };
    const handleReservation = (r: { id: string; customer_name: string; party_size: number; scheduled_at: string }) => {
      if (!initialized.current || seenReservationIds.current.has(r.id)) return;
      seenReservationIds.current.add(r.id);
      announceReservation(r.customer_name, r.party_size);
      const when = new Date(r.scheduled_at).toLocaleString();
      toast({ title: '📅 নতুন টেবিল বুকিং!', description: `${r.customer_name} · ${r.party_size} জন · ${when}` });
      qc.invalidateQueries({ queryKey: ['reservations', restaurantId] });
    };

    // Catch-up fetch — pull anything inserted since last check that we have not seen.
    const catchUp = async () => {
      if (!initialized.current) return;
      const sinceIso = new Date(lastCatchUpAt.current - 5000).toISOString(); // 5s overlap
      lastCatchUpAt.current = Date.now();
      try {
        const [{ data: orders }, { data: calls }, { data: spins }, { data: reservations }] = await Promise.all([
          supabase.from('orders')
            .select('id, table_number, customer_name, status, source')
            .eq('restaurant_id', restaurantId)
            .gte('created_at', sinceIso),
          supabase.from('waiter_calls')
            .select('id, table_number, status, created_at')
            .eq('restaurant_id', restaurantId)
            .gte('created_at', sinceIso),
          supabase.from('spin_results')
            .select('id, status, prize_label, order_id, created_at')
            .eq('restaurant_id', restaurantId)
            .gte('created_at', sinceIso),
          supabase.from('reservations')
            .select('id, customer_name, party_size, scheduled_at, created_at')
            .eq('restaurant_id', restaurantId)
            .gte('created_at', sinceIso),
        ]);
        orders?.forEach((o: any) => handleOrder(o));
        calls?.forEach((c: any) => handleCall(c));
        for (const s of spins ?? []) await handleSpin(s as any);
        reservations?.forEach((r: any) => handleReservation(r));
      } catch (e) {
        console.warn('[GlobalAlerts] catch-up failed:', e);
      }
    };

    const flushBuffers = async () => {
      const o = pendingOrders.current; pendingOrders.current = [];
      const c = pendingCalls.current; pendingCalls.current = [];
      const s = pendingSpins.current; pendingSpins.current = [];
      const r = pendingReservations.current; pendingReservations.current = [];
      o.forEach(handleOrder);
      c.forEach(handleCall);
      for (const sp of s) await handleSpin(sp);
      r.forEach(handleReservation);
    };

    // Subscribe FIRST so any inserts during preload land in the pending buffer
    subscribe();

    (async () => {
      // Limit preload to last 24 h — old events can't fire on realtime anyway.
      // Critical for scale: without this, each restaurant scans ALL historical rows.
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      try {
        const [{ data: orders }, { data: calls }, { data: spins }, { data: reservations }] = await Promise.all([
          supabase.from('orders').select('id').eq('restaurant_id', restaurantId).gte('created_at', since24h),
          supabase.from('waiter_calls').select('id').eq('restaurant_id', restaurantId).eq('status', 'pending').gte('created_at', since24h),
          supabase.from('spin_results').select('id').eq('restaurant_id', restaurantId).gte('created_at', since24h),
          supabase.from('reservations').select('id').eq('restaurant_id', restaurantId).gte('created_at', since24h),
        ]);
        if (cancelled) return;
        orders?.forEach((o) => seenOrderIds.current.add(o.id));
        calls?.forEach((c) => seenCallIds.current.add(c.id));
        spins?.forEach((s) => seenSpinIds.current.add(s.id));
        reservations?.forEach((r) => seenReservationIds.current.add(r.id));
        initialized.current = true;
        lastCatchUpAt.current = Date.now();
        console.log('[GlobalAlerts] preload done, flushing', pendingOrders.current.length, 'buffered orders');
        await flushBuffers();
      } catch (e) {
        console.warn('[GlobalAlerts] preload failed, will alert all incoming events:', e);
        initialized.current = true;
        lastCatchUpAt.current = Date.now();
        await flushBuffers();
      }
    })();

    const detachReliability = attachReliability(
      () => {
        // Only resubscribe if current channel is not in a joined state.
        const state = (channel as any)?.state;
        if (state !== 'joined') subscribe();
      },
      () => catchUp(),
    );

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channel) { try { supabase.removeChannel(channel); } catch {} }
      detachReliability();
    };
  }, [restaurantId, qc]);

  return null;
};
