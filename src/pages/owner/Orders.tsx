import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRealtimeOrders, OrderRow } from '@/hooks/useRealtimeOrders';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { WaiterCallsBanner } from '@/components/WaiterCallsBanner';
import { useTranslation } from 'react-i18next';
import { OrdersSkeleton } from '@/components/ui/skeletons';
import { PrinterSettings } from '@/components/owner/PrinterSettings';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { usePrinter } from '@/hooks/usePrinter';
import { Printer, CheckCircle2, Settings, Clock, Hash, XCircle, AlertTriangle, Search, Package } from 'lucide-react';
import type { ReceiptData } from '@/lib/thermalPrint';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import { LastUpdatedBadge } from '@/components/owner/LastUpdatedBadge';
import { NewReservationNotifier } from '@/components/owner/NewReservationNotifier';
import { useOnlineOrders } from '@/hooks/useOnlineDelivery';
import { OnlineOrdersPanel } from '@/components/owner/OnlineOrdersPanel';

const next: Record<OrderRow['status'], OrderRow['status'] | null> = {
  pending: 'confirmed',
  confirmed: 'preparing',
  preparing: 'ready',
  ready: 'served',
  served: null,
  cancelled: null,
};

const statusColor: Record<OrderRow['status'], string> = {
  pending: 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-400',
  confirmed: 'bg-purple-500/20 text-purple-700 dark:text-purple-400',
  preparing: 'bg-blue-500/20 text-blue-700 dark:text-blue-400',
  ready: 'bg-green-500/20 text-green-700 dark:text-green-400',
  served: 'bg-muted text-muted-foreground',
  cancelled: 'bg-destructive/20 text-destructive',
};

const sourceBadge = (source: string | undefined, partnerName: string | null | undefined, t: (k: string) => string) => {
  switch (source) {
    case 'external':
      return <Badge className="bg-blue-500/20 text-blue-700 dark:text-blue-400 font-bold">{t('ownerOrders.online')}{partnerName ? ` · ${partnerName}` : ''}</Badge>;
    case 'pos':
      return <Badge className="bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 font-bold">{t('ownerOrders.pos')}</Badge>;
    case 'phone':
      return <Badge className="bg-pink-500/20 text-pink-700 dark:text-pink-400 font-bold">{t('ownerOrders.phone')}</Badge>;
    default:
      return <Badge variant="outline" className="font-bold">{t('ownerOrders.qr')}</Badge>;
  }
};

type DateRange = 'today' | '7d' | 'all';

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };

const Orders = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: allOrders = [], isLoading } = useRealtimeOrders(restaurant?.id);
  const { data: onlineOrders = [] } = useOnlineOrders(restaurant?.id);
  const { print, settings } = usePrinter();
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  // Auto-refresh every 3 minutes while tab is visible
  const { lastRefreshedAt, refreshNow } = useAutoRefresh({
    intervalMs: 3 * 60 * 1000,
    enabled: !!restaurant?.id,
    onRefresh: () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurant?.id] });
    },
  });

  const [pickupCode, setPickupCode] = useState('');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'qr' | 'online' | 'pos'>('all');
  const [dateRange, setDateRange] = useState<DateRange>('today'); // Phase 3: default Today
  const [visibleCount, setVisibleCount] = useState(50); // Phase 3: paginated render
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [searchParams, setSearchParams] = useSearchParams();

  // Phase 3: date scope first, then source filter, then paginate
  const dateFilteredOrders = (() => {
    if (dateRange === 'all') return allOrders;
    const now = Date.now();
    const cutoff = dateRange === 'today' ? startOfDay(new Date(now)) : now - 7 * 86400000;
    return allOrders.filter((o) => new Date(o.created_at).getTime() >= cutoff);
  })();
  const sourceFilteredOrders = sourceFilter === 'all'
    ? dateFilteredOrders
    : dateFilteredOrders.filter(o => (o.source ?? 'qr') === sourceFilter);
  // Active orders (pending/confirmed/preparing/ready) always shown — owner cannot miss
  const activeOrders = sourceFilteredOrders.filter(o => o.status === 'pending' || o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready');
  const completedOrders = sourceFilteredOrders.filter(o => o.status === 'served' || o.status === 'cancelled');
  const orders = [...activeOrders, ...completedOrders.slice(0, visibleCount)];
  const hasMoreCompleted = completedOrders.length > visibleCount;

  // Auto-lookup when arriving from a scanned pickup QR (/r/:slug/pickup/:code)
  useEffect(() => {
    const incoming = searchParams.get('pickup');
    if (!incoming || orders.length === 0) return;
    const code = incoming.trim();
    setPickupCode(code);
    const found = orders.find((o) => o.pickup_code === code);
    if (found) {
      requestAnimationFrame(() => {
        cardRefs.current[found.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightId(found.id);
        setTimeout(() => setHighlightId(null), 3000);
      });
    } else {
      toast({ title: t('ownerOrders.codeNotFound'), description: `Pickup code: ${code}`, variant: 'destructive' });
    }
    // clear the param so it doesn't re-fire
    const next = new URLSearchParams(searchParams);
    next.delete('pickup');
    setSearchParams(next, { replace: true });
  }, [orders, searchParams, setSearchParams]);

  const setBusy = (id: string, busy: boolean) => {
    setBusyIds((prev) => {
      const n = new Set(prev);
      if (busy) n.add(id); else n.delete(id);
      return n;
    });
  };

  const buildReceipt = (o: OrderRow): ReceiptData => {
    const subtotal = o.order_items.reduce((s, it) => s + Number(it.price) * it.quantity, 0);
    const discount = Number(o.loyalty_discount_amount || 0) + Number(o.loyalty_offer_discount || 0);
    return {
      restaurantName: restaurant?.name ?? 'Restaurant',
      tagline: (restaurant as any)?.tagline ?? null,
      address: (restaurant as any)?.address ?? null,
      phone: (restaurant as any)?.phone ?? null,
      vatNumber: (restaurant as any)?.vat_number ?? null,
      orderId: o.id.slice(0, 6),
      tableNumber: o.order_type === 'pre_order_takeaway' ? null : o.table_number,
      pickupCode: o.pickup_code ?? null,
      orderType: o.order_type === 'pre_order_takeaway' ? 'TAKEAWAY' : 'DINE-IN',
      customerName: o.customer_name,
      createdAt: new Date(o.created_at),
      items: o.order_items.map((it) => ({ name: it.name, quantity: it.quantity, price: Number(it.price) })),
      subtotal,
      discount,
      tip: Number(o.tip_amount || 0),
      tipStaffName: o.tip_staff?.name ?? null,
      total: Number(o.total),
    };
  };

  const updateStatus = async (o: OrderRow, status: OrderRow['status']) => {
    if (busyIds.has(o.id)) return;
    setBusy(o.id, true);
    const { error } = await supabase.from('orders').update({ status }).eq('id', o.id);
    if (error) {
      toast({ title: t('common.error'), description: error.message, variant: 'destructive' });
      setBusy(o.id, false);
      return;
    }
    if (status === 'confirmed' && settings.autoOnConfirm) await print(buildReceipt(o));
    if (status === 'ready' && settings.autoOnReady) await print(buildReceipt(o));
    qc.invalidateQueries({ queryKey: ['orders', restaurant?.id] });
    setBusy(o.id, false);
  };

  const verifyPayment = async (orderId: string, approve: boolean) => {
    if (busyIds.has(orderId)) return;
    setBusy(orderId, true);
    const { data, error } = await supabase.rpc('verify_preorder_payment', {
      _order_id: orderId, _approve: approve, _note: null,
    });
    if (error) {
      toast({ title: t('common.error'), description: error.message, variant: 'destructive' });
      setBusy(orderId, false);
      return;
    }
    const result = data as { success: boolean; error?: string };
    if (!result?.success) {
      toast({ title: t('common.error'), description: result?.error || t('ownerOrders.failed'), variant: 'destructive' });
      setBusy(orderId, false);
      return;
    }
    toast({ title: approve ? t('ownerOrders.paymentConfirmed') : t('ownerOrders.paymentRejectedToast') });
    qc.invalidateQueries({ queryKey: ['orders', restaurant?.id] });
    setBusy(orderId, false);
  };

  const markPickedUp = async (orderId: string) => {
    if (busyIds.has(orderId)) return;
    setBusy(orderId, true);
    const { error } = await supabase.rpc('mark_order_picked_up', { _order_id: orderId });
    if (error) {
      toast({ title: t('common.error'), description: error.message, variant: 'destructive' });
      setBusy(orderId, false);
      return;
    }
    toast({ title: t('ownerOrders.handedOverToast') });
    qc.invalidateQueries({ queryKey: ['orders', restaurant?.id] });
    setBusy(orderId, false);
  };

  const lookupByCode = () => {
    const code = pickupCode.trim();
    if (!code) return;
    const found = orders.find((o) => o.pickup_code === code);
    if (!found) {
      toast({ title: t('ownerOrders.codeNotFound'), variant: 'destructive' });
      return;
    }
    cardRefs.current[found.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(found.id);
    setTimeout(() => setHighlightId(null), 2500);
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <NewReservationNotifier restaurantId={restaurant?.id} />
      <div className="mb-5 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-2xl font-extrabold">{t('owner.ordersTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('ownerOrders.subtitle')} · {t('ownerOrders.totalOrders', { count: orders.length })}</p>
          <div className="mt-1">
            <LastUpdatedBadge lastUpdatedAt={lastRefreshedAt} onRefresh={refreshNow} i18nPrefix="ownerOrders" />
          </div>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="icon" title={t('ownerOrders.printerSettingsTip')}>
              <Settings className="w-4 h-4" />
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Printer className="w-4 h-4" /> {t('ownerOrders.printerSettings')}</DialogTitle>
            </DialogHeader>
            <PrinterSettings restaurantName={restaurant?.name} />
          </DialogContent>
        </Dialog>
      </div>

      <Card className="p-3 mb-4 flex gap-2 items-center">
        <Search className="w-5 h-5 text-muted-foreground shrink-0" />
        <Input
          placeholder={t('ownerOrders.pickupSearchPlaceholder')}
          value={pickupCode}
          onChange={(e) => setPickupCode(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') lookupByCode(); }}
          maxLength={6}
          className="font-mono"
        />
        <Button onClick={lookupByCode} size="sm">{t('ownerOrders.search')}</Button>
      </Card>

      <WaiterCallsBanner restaurantId={restaurant?.id} />

      {/* Phase 3: Date range chips — default Today, scales for 50k orders */}
      <div className="flex gap-2 mb-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
        {([
          { v: 'today', label: t('ownerOrders.today') },
          { v: '7d', label: t('ownerOrders.last7d') },
          { v: 'all', label: t('ownerOrders.all') },
        ] as const).map(opt => (
          <Button
            key={opt.v}
            size="sm"
            variant={dateRange === opt.v ? 'default' : 'outline'}
            onClick={() => { setDateRange(opt.v); setVisibleCount(50); }}
            className="shrink-0 whitespace-nowrap"
          >
            {opt.label}
          </Button>
        ))}
        <span className="self-center text-xs text-muted-foreground ml-1 whitespace-nowrap">
          · {t('ownerOrders.ordersCount', { count: dateFilteredOrders.length })}
        </span>
      </div>

      {/* Source filter chips — horizontal scroll on mobile */}
      <div className="flex gap-2 mb-3 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
        {([
          { v: 'all', label: t('ownerOrders.filterAll'), count: allOrders.length + onlineOrders.length },
          { v: 'qr', label: t('ownerOrders.filterQR'), count: allOrders.filter(o => (o.source ?? 'qr') === 'qr').length },
          { v: 'online', label: `🌐 ${t('ownerOrders.filterOnline')}`, count: onlineOrders.length },
          { v: 'pos', label: t('ownerOrders.filterPOS'), count: allOrders.filter(o => o.source === 'pos').length },
        ] as const).map(opt => (
          <Button
            key={opt.v}
            size="sm"
            variant={sourceFilter === opt.v ? 'default' : 'outline'}
            onClick={() => setSourceFilter(opt.v)}
            className="shrink-0 whitespace-nowrap"
          >
            {opt.label} <span className="ml-1.5 text-xs opacity-70">({opt.count})</span>
          </Button>
        ))}
      </div>

      {sourceFilter === 'online' ? (
        <OnlineOrdersPanel restaurantId={restaurant?.id ?? ''} mode="dashboard" />
      ) : isLoading ? (
        <OrdersSkeleton />
      ) : orders.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">{t('owner.noOrdersYet')}</Card>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const isPreOrder = o.order_type === 'pre_order_takeaway' || o.order_type === 'pre_order_dinein';
            const paymentPending = isPreOrder && o.payment_status === 'paid_pending_verify';
            const paymentRejected = isPreOrder && o.payment_status === 'rejected';
            const paymentVerified = !isPreOrder || o.payment_status === 'verified';
            const nx = next[o.status];
            const isPending = o.status === 'pending';
            const busy = busyIds.has(o.id);
            const isTakeawayReady = o.order_type === 'pre_order_takeaway' && o.status === 'ready' && !o.picked_up_at;
            const borderClass = paymentPending
              ? 'border-l-4 border-l-yellow-500'
              : paymentRejected
              ? 'border-l-4 border-l-destructive'
              : o.order_type === 'pre_order_takeaway'
              ? 'border-l-4 border-l-orange-500'
              : o.order_type === 'pre_order_dinein'
              ? 'border-l-4 border-l-purple-500'
              : '';
            const highlightClass = highlightId === o.id ? 'ring-2 ring-primary shadow-lg' : '';
            return (
              <Card
                key={o.id}
                ref={(el) => { cardRefs.current[o.id] = el; }}
                className={`p-4 transition-all ${borderClass} ${highlightClass}`}
              >
                <div className="flex items-start justify-between mb-2 gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {o.order_type === 'pre_order_takeaway' && (
                        <Badge className="bg-orange-500/20 text-orange-700 dark:text-orange-400 font-bold">{t('ownerOrders.preOrderTakeaway')}{o.pickup_code ? ` · #${o.pickup_code}` : ''}</Badge>
                      )}
                      {o.order_type === 'pre_order_dinein' && (
                        <Badge className="bg-purple-500/20 text-purple-700 dark:text-purple-400 font-bold">{t('ownerOrders.preOrderDinein')} {o.table_number}</Badge>
                      )}
                      {(!o.order_type || o.order_type === 'dine_in') && (
                        o.source === 'pos' ? (
                          <Badge variant="outline" className="font-bold">কাউন্টার (POS)</Badge>
                        ) : (
                          <Badge variant="outline" className="font-bold">{t('ownerOrders.dineInTable')} {o.table_number}</Badge>
                        )
                      )}
                      {paymentPending && (
                        <Badge className="bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 font-bold">{t('ownerOrders.paymentVerifyPending')}</Badge>
                      )}
                      {paymentVerified && isPreOrder && (
                        <Badge className="bg-green-500/20 text-green-700 dark:text-green-400 font-bold">{t('ownerOrders.paymentVerified')}</Badge>
                      )}
                      {paymentRejected && (
                        <Badge className="bg-destructive/20 text-destructive font-bold">{t('ownerOrders.paymentRejected')}</Badge>
                      )}
                      {sourceBadge(o.source, o.external_partner_name, t)}
                      {o.picked_up_at && (
                        <Badge className="bg-muted text-muted-foreground font-bold">{t('ownerOrders.handedOver')}</Badge>
                      )}
                      {o.delivery_status === 'out_for_delivery' && (
                        <Badge className="bg-blue-500/20 text-blue-700 dark:text-blue-400 font-bold">{t('ownerOrders.outForDelivery')}</Badge>
                      )}
                      {o.delivery_status === 'delivered' && (
                        <Badge className="bg-green-500/20 text-green-700 dark:text-green-400 font-bold">{t('ownerOrders.delivered')}</Badge>
                      )}
                    </div>
                    <p className="font-bold mt-1">{o.customer_name}{o.customer_phone ? ` · ${o.customer_phone}` : ''}</p>
                    <p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()}</p>
                    {isPreOrder && o.scheduled_at && (
                      <p className="text-xs font-bold text-primary flex items-center gap-1 mt-1">
                        <Clock className="w-3 h-3" /> {t('ownerOrders.scheduled')}: {new Date(o.scheduled_at).toLocaleString('bn-BD')}
                      </p>
                    )}
                  </div>
                  <Badge className={statusColor[o.status]}>{t(`owner.${o.status}`)}</Badge>
                </div>

                {o.rider_name && (
                  <div className="flex items-center gap-2 p-2 bg-blue-500/5 border border-blue-500/20 rounded mb-3 text-xs">
                    <span>🛵</span>
                    <span className="font-bold">{t('ownerOrders.rider')}:</span>
                    <span>{o.rider_name}</span>
                    {o.rider_phone && <a href={`tel:${o.rider_phone}`} className="font-mono text-primary hover:underline">{o.rider_phone}</a>}
                  </div>
                )}

                {isPreOrder && o.pickup_code && (
                  <div className="flex items-center gap-2 p-2 bg-primary/5 rounded mb-3">
                    <Hash className="w-4 h-4 text-primary" />
                    <span className="text-xs font-bold">{t('ownerOrders.pickupCode')}:</span>
                    <span className="font-mono font-extrabold tracking-widest">{o.pickup_code}</span>
                  </div>
                )}

                {isPreOrder && (o.payment_method === 'bkash' || o.payment_method === 'nagad') && o.payment_trx_id && (
                  <div className="text-xs bg-muted/50 p-2 rounded space-y-0.5 mb-3">
                    <p><span className="font-bold">{o.payment_method.toUpperCase()}:</span></p>
                    <p>{t('ownerOrders.from')}: <span className="font-mono">{o.payment_sender_number}</span></p>
                    <p>{t('ownerOrders.trx')}: <span className="font-mono">{o.payment_trx_id}</span></p>
                  </div>
                )}

                <div className="text-sm space-y-0.5 mb-3">
                  {o.order_items.map((it) => (
                    <div key={it.id} className="flex justify-between text-muted-foreground">
                      <span>{it.name} × {it.quantity}</span>
                      <span>৳{(Number(it.price) * it.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                  {Number(o.tip_amount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold pt-1">
                      <span>{t('ownerOrders.tip')}{o.tip_staff?.name ? ` → ${o.tip_staff.name}` : ''}</span>
                      <span>৳{Number(o.tip_amount).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-foreground pt-1 border-t border-border">
                    <span>{t('common.total')}</span><span>৳{Number(o.total).toFixed(2)}</span>
                  </div>
                </div>

                {paymentPending && (
                  <div className="mb-3 p-2 bg-yellow-500/10 border border-yellow-500/30 rounded flex items-start gap-2 text-xs">
                    <AlertTriangle className="w-4 h-4 text-yellow-700 dark:text-yellow-400 shrink-0 mt-0.5" />
                    <span className="text-yellow-800 dark:text-yellow-300">{t('ownerOrders.verifyFirst')}</span>
                  </div>
                )}

                <div className="flex gap-2 flex-wrap">
                  {paymentPending ? (
                    <>
                      <Button size="sm" disabled={busy} className="flex-1 min-w-[140px] gap-1" onClick={() => verifyPayment(o.id, true)}>
                        <CheckCircle2 className="w-4 h-4" /> {busy ? '...' : t('ownerOrders.confirmPayment')}
                      </Button>
                      <Button size="sm" disabled={busy} variant="destructive" className="flex-1 min-w-[100px] gap-1" onClick={() => verifyPayment(o.id, false)}>
                        <XCircle className="w-4 h-4" /> {t('ownerOrders.reject')}
                      </Button>
                    </>
                  ) : isTakeawayReady ? (
                    <Button size="sm" disabled={busy} className="flex-1 min-w-[140px] gap-1" onClick={() => markPickedUp(o.id)}>
                      <Package className="w-4 h-4" /> {busy ? '...' : t('ownerOrders.handedOverBtn')}
                    </Button>
                  ) : nx && !paymentRejected ? (
                    <Button size="sm" disabled={busy} className="flex-1 min-w-[140px]" onClick={() => updateStatus(o, nx)}>
                      {isPending ? (
                        <><CheckCircle2 className="w-4 h-4" /> {t('owner.confirmAndPrint')}</>
                      ) : (
                        <>{t('common.update')} → {t(`owner.${nx}`)}</>
                      )}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => print(buildReceipt(o))}
                    title={t('owner.printReceipt')}
                  >
                    <Printer className="w-4 h-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
          {hasMoreCompleted && (
            <div className="pt-2 text-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setVisibleCount((n) => n + 50)}
                className="gap-1"
              >
                {t('ownerOrders.loadMore', { count: completedOrders.length - visibleCount })}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Orders;
