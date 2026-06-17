import { useEffect, useRef, useState } from 'react';
import { useRealtimeOrders, OrderRow } from '@/hooks/useRealtimeOrders';
import { toast } from '@/hooks/use-toast';
import { Bell, X, Utensils, ShoppingBag, Receipt, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { announceNewOrder } from '@/lib/banglaVoice';
import { supabase } from '@/integrations/supabase/client';
import { attachReliability } from '@/lib/realtimeReliability';

type Notice = {
  id: string;
  table_number: number;
  customer_name: string;
  total: number;
  order_type?: string;
  source?: string;
  created_at: string;
};

interface Props {
  restaurantId: string | undefined;
  viewHref?: string;
  speak?: boolean;
  /**
   * 'insert'    → fire when a new order is placed (default; for manager/waiter on Orders/Dashboard)
   * 'confirmed' → fire when an order is confirmed by manager/waiter (used by Kitchen)
   */
  triggerOn?: 'insert' | 'confirmed';
}

export const NewOrderNotifier = ({ restaurantId, viewHref = '/owner/orders', speak = true, triggerOn = 'insert' }: Props) => {
  const { t } = useTranslation();
  const [notices, setNotices] = useState<Notice[]>([]);

  const pushNotice = (order: Pick<OrderRow, 'id' | 'table_number' | 'customer_name' | 'total' | 'order_type' | 'created_at' | 'source'>) => {
    const notice: Notice = {
      id: order.id,
      table_number: order.table_number,
      customer_name: order.customer_name,
      total: Number(order.total || 0),
      order_type: order.order_type,
      source: (order as any).source,
      created_at: order.created_at,
    };
    setNotices((prev) => {
      if (prev.some((n) => n.id === notice.id)) return prev;
      return [notice, ...prev].slice(0, 4);
    });

    const isPOS = notice.source === 'pos';
    const isBooking = notice.source === 'booking' || notice.source === 'reservation';
    const isDineIn = !order.order_type || order.order_type === 'dine_in';
    const tableLabel = isPOS
      ? '🧾 POS Counter'
      : isBooking
        ? '📅 Booking'
        : isDineIn
          ? t('ownerComp.tableLabel', { n: order.table_number })
          : order.order_type === 'pre_order_takeaway'
            ? t('ownerComp.takeaway')
            : t('ownerComp.preorder');

    toast({
      title: t('ownerComp.newOrderToastTitle'),
      description: `${tableLabel} · ${order.customer_name} · ৳${notice.total}`,
    });

    if (speak && !isPOS && (!order.order_type || order.order_type === 'dine_in')) {
      try { announceNewOrder(order.table_number, false, `order:${order.id}`); } catch { /* ignore */ }
    }

    window.setTimeout(() => {
      setNotices((prev) => prev.filter((n) => n.id !== notice.id));
    }, 12000);
  };

  // INSERT mode — listen for brand new orders (manager/waiter screens)
  useRealtimeOrders(restaurantId, {
    onNewOrder: triggerOn === 'insert'
      ? (order: OrderRow) => pushNotice(order)
      : undefined,
  });

  // CONFIRMED mode — kitchen only alerts after manager/waiter clicks confirm
  const seenConfirmed = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (triggerOn !== 'confirmed' || !restaurantId) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    // Seed with already-progressed orders so we don't replay historical confirms on mount
    (async () => {
      const { data } = await supabase
        .from('orders')
        .select('id')
        .eq('restaurant_id', restaurantId)
        .in('status', ['confirmed', 'preparing', 'ready', 'served', 'cancelled']);
      if (cancelled) return;
      data?.forEach((o: { id: string }) => seenConfirmed.current.add(o.id));
    })();

    const handleConfirmed = async (orderId: string) => {
      if (seenConfirmed.current.has(orderId)) return;
      seenConfirmed.current.add(orderId);
      const { data } = await supabase
        .from('orders')
        .select('id, table_number, customer_name, total, order_type, created_at, source')
        .eq('id', orderId)
        .maybeSingle();
      if (!data || cancelled) return;
      pushNotice(data as any);
    };

    const subscribe = () => {
      if (cancelled) return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      const nextChannel = supabase
        .channel(`kitchen-confirmed-${restaurantId}-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
          async (payload) => {
            const updated = payload.new as { id: string; status: string };
            if (updated.status !== 'confirmed') return;
            await handleConfirmed(updated.id);
          }
        )
        .on(
          // POS counter sales bypass the confirm step (owner already accepted at counter)
          // and are inserted directly as 'preparing'. Kitchen still needs an alert + card.
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
          async (payload) => {
            const inserted = payload.new as { id: string; status: string; source?: string };
            if (inserted.source !== 'pos') return;
            if (inserted.status !== 'preparing' && inserted.status !== 'confirmed') return;
            await handleConfirmed(inserted.id);
          }
        );
      const prev = channel;
      channel = nextChannel;
      if (prev) { try { supabase.removeChannel(prev); } catch { /* ignore */ } }
      nextChannel.subscribe((status) => {
        if (nextChannel !== channel) return;
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !cancelled) {
          retryTimer = setTimeout(() => { if (nextChannel === channel && !cancelled) subscribe(); }, 3000);
        }
      });
    };

    const catchUp = async () => {
      try {
        const { data } = await supabase
          .from('orders')
          .select('id')
          .eq('restaurant_id', restaurantId)
          .eq('status', 'confirmed')
          .gte('created_at', new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString())
          .order('created_at', { ascending: false })
          .limit(50);
        for (const row of data ?? []) await handleConfirmed(row.id);
      } catch { /* ignore */ }
    };

    subscribe();
    const detachReliability = attachReliability(
      () => {
        const state = (channel as any)?.state;
        if (state !== 'joined') subscribe();
      },
      () => catchUp(),
    );

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channel) { try { supabase.removeChannel(channel); } catch { /* ignore */ } }
      detachReliability();
    };
  }, [restaurantId, triggerOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const dismiss = (id: string) => setNotices((prev) => prev.filter((n) => n.id !== id));

  if (notices.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none">
      {notices.map((n) => {
        const isPOS = n.source === 'pos';
        const isBooking = n.source === 'booking' || n.source === 'reservation';
        const isDineIn = !n.order_type || n.order_type === 'dine_in';
        const Icon = isPOS ? Receipt : isBooking ? Calendar : isDineIn ? Utensils : ShoppingBag;
        const label = isPOS
          ? '🧾 POS Counter'
          : isBooking
            ? '📅 Booking'
            : isDineIn
              ? t('ownerComp.tableLabel', { n: n.table_number })
              : n.order_type === 'pre_order_takeaway'
                ? t('ownerComp.takeaway')
                : t('ownerComp.preorder');
        return (
          <div
            key={n.id}
            className="pointer-events-auto rounded-2xl border-2 border-primary/40 bg-card shadow-2xl p-3 flex items-start gap-3 animate-in slide-in-from-right-4 fade-in"
            role="alert"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 animate-pulse">
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-primary" />
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-primary">{t('ownerComp.newOrderTitle')}</p>
              </div>
              <p className="font-bold text-sm leading-tight mt-0.5 truncate">
                {label}
                <span className="text-muted-foreground font-normal"> · {n.customer_name}</span>
              </p>
              <p className="text-xs text-muted-foreground tabular-nums mt-0.5">৳{n.total}</p>
              <Link
                to={viewHref}
                onClick={() => dismiss(n.id)}
                className="inline-block mt-2 text-[11px] font-bold text-primary underline underline-offset-2"
              >
                {t('ownerComp.viewOrder')}
              </Link>
            </div>
            <button
              onClick={() => dismiss(n.id)}
              className="text-muted-foreground hover:text-foreground shrink-0 p-1 -m-1"
              aria-label={t('ownerComp.dismiss')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
