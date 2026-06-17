import { useMemo, useState } from 'react';
import { useOnlineOrders, useUpdateOnlineOrder } from '@/hooks/useOnlineDelivery';
import { OnlineOrderInvoice } from './OnlineOrderInvoice';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Phone, MapPin, Check, ChefHat, Package, Bike, Bell, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { RiderRequestBadge, RiderInfoBadge } from './RiderRequestBadge';
import { AssignRiderDialog } from './AssignRiderDialog';
import { OrderEtaBadge } from './OrderEtaBadge';

const STATUS_FLOW = ['pending', 'confirmed', 'preparing', 'ready', 'picked_up', 'delivered'] as const;
const STATUS_LABEL: Record<string, string> = {
  pending: '⏳ অপেক্ষমাণ',
  confirmed: '✅ কনফার্ম',
  preparing: '👨‍🍳 তৈরি হচ্ছে',
  ready: '📦 প্রস্তুত',
  picked_up: '🛵 রাইডারের কাছে',
  delivered: '✅ ডেলিভার',
  cancelled: '❌ বাতিল',
};

const FULFILL_LABEL: Record<string, { label: string; icon: string; cls: string }> = {
  delivery:           { label: 'ডেলিভারি',        icon: '🛵', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
  pickup:             { label: 'পিকআপ',           icon: '🛍️', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300' },
  preorder_delivery:  { label: 'প্রি-অর্ডার (ডেলিভারি)', icon: '⏰', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  preorder_pickup:    { label: 'প্রি-অর্ডার (পিকআপ)',   icon: '⏰', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
};

interface Props {
  restaurantId?: string;
  /** dashboard = all active (pending + cooking); kitchen = only confirmed/preparing/ready */
  mode: 'dashboard' | 'kitchen';
}

export function OnlineOrdersPanel({ restaurantId, mode }: Props) {
  const { data: orders = [] } = useOnlineOrders(restaurantId);
  const update = useUpdateOnlineOrder();
  const { data: restaurant } = useOwnerRestaurant();
  const [invoiceOrder, setInvoiceOrder] = useState<any>(null);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [assignDialogOrder, setAssignDialogOrder] = useState<any>(null);
  const qc = useQueryClient();

  const filtered = useMemo(() => {
    return (orders as any[]).filter((o) => {
      if (o.status === 'cancelled' || o.status === 'delivered') return false;
      if (mode === 'kitchen') {
        return o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready';
      }
      return true;
    });
  }, [orders, mode]);

  if (!restaurantId || filtered.length === 0) return null;

  const advance = (o: any) => {
    const idx = STATUS_FLOW.indexOf(o.status);
    const next = STATUS_FLOW[idx + 1];
    if (!next) return;
    const wasPending = o.status === 'pending';
    update.mutate({ id: o.id, patch: { status: next } }, {
      onSuccess: () => {
        toast.success(`স্ট্যাটাস: ${STATUS_LABEL[next]}`);
        // Auto-open invoice when an owner confirms a pending order
        if (wasPending) setInvoiceOrder({ ...o, status: next });
      },
    });
  };

  const cancel = (o: any) => {
    if (!confirm('অর্ডার বাতিল করবেন?')) return;
    update.mutate({ id: o.id, patch: { status: 'cancelled' } });
  };

  const callRider = async (o: any) => {
    // Preview real tier-based charge first
    let preview: any = null;
    try {
      const { data } = await (supabase as any).rpc('preview_rider_call_charge', { p_order_id: o.id });
      preview = data;
    } catch { /* preview optional */ }

    const charge = preview?.delivery_charge ?? o.delivery_fee ?? 0;
    const dist = preview?.distance_km ?? o.distance_km ?? 0;
    const bal = preview?.wallet_balance ?? 0;
    if (preview && !preview.sufficient) {
      toast.error(`ওয়ালেট কম: ৳${charge} প্রয়োজন, আছে ৳${bal}। রিচার্জ করুন।`);
      return;
    }
    if (!confirm(`রাইডার কল করবেন?\nদূরত্ব: ~${dist} কিমি\nডেলিভারি চার্জ: ৳${charge} (ওয়ালেট থেকে কাটা হবে)\nরাইডার পেমেন্ট: ৳${preview?.rider_payout ?? '?'}`)) return;
    setAssigning(o.id);
    try {
      const { data, error } = await (supabase as any).rpc('assign_online_order_to_rider', { p_order_id: o.id });
      if (error) throw error;
      if (data?.ok === false) {
        if (data.reason === 'insufficient_wallet') {
          toast.error(data.message || 'ওয়ালেট ব্যালেন্স কম');
        } else if (data.reason === 'no_rider_available' || data.no_rider) {
          toast.warning(data.message || 'কাছাকাছি রাইডার নেই — নিজে assign করুন');
          setAssignDialogOrder(o);
        } else {
          toast.error(data.message || data.reason || 'রাইডার কল ব্যর্থ');
        }
        return;
      }
      if (data?.no_rider) {
        toast.warning(data?.dispatch?.message || 'কাছাকাছি রাইডার নেই — নিজে assign করুন');
        setAssignDialogOrder(o);
      } else {
        toast.success(`🛵 রাইডার ${data?.rider_name || ''}-কে পাঠানো হয়েছে · চার্জ ৳${data?.delivery_charge || 0} · পেআউট ৳${data?.rider_payout || 0}`);
      }
      qc.invalidateQueries({ queryKey: ['online-orders'] });
      qc.invalidateQueries({ queryKey: ['entry-profile'] });
      qc.invalidateQueries({ queryKey: ['entry-wallet-transactions'] });

      const assignedRiderId = data?.rider_id;
      if (assignedRiderId) {
        try {
          const { data: rider } = await (supabase as any)
            .from('riders').select('user_id, name').eq('id', assignedRiderId).maybeSingle();
          if (rider?.user_id) {
            await supabase.functions.invoke('send-push-notification', {
              body: {
                user_ids: [rider.user_id],
                title: '🛵 নতুন ডেলিভারি অর্ডার',
                body: `অর্ডার ${o.order_code} · ${o.customer_name || ''} · এখনই দেখুন`,
                url: '/rider/dashboard',
              },
            });
          }
        } catch { /* push optional */ }
      }
    } catch (e: any) {
      toast.error(e.message || 'রাইডার কল ব্যর্থ');
    } finally {
      setAssigning(null);
    }
  };

  return (
    <Card className="mb-4 border-primary/30 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" />
          🛵 অনলাইন অর্ডার ({filtered.length})
          <span className="text-xs font-normal text-muted-foreground">
            {mode === 'kitchen' ? '· কিচেন ভিউ' : '· রিয়েলটাইম'}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {filtered.map((o: any) => {
          const ft = o.fulfillment_type || 'delivery';
          const meta = FULFILL_LABEL[ft] || FULFILL_LABEL.delivery;
          const isPickup = ft === 'pickup' || ft === 'preorder_pickup';
          const isDelivery = !isPickup;
          const isPreorder = String(ft).startsWith('preorder');
          return (
            <div
              key={o.id}
              className={`rounded-lg border bg-card p-3 ${o.status === 'pending' ? 'border-primary animate-pulse' : 'border-border'}`}
            >
              <div className="flex items-start justify-between gap-2 flex-wrap mb-1">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    🌐 অনলাইন
                  </span>
                  <span className="font-bold">{o.order_code}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${meta.cls}`}>{meta.icon} {meta.label}</span>
                  <Badge variant="secondary" className="text-[10px]">{STATUS_LABEL[o.status]}</Badge>
                  {o.status === 'cancelled' && (o as any).cancelled_by === 'customer' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30">
                      🚫 কাস্টমার বাতিল
                    </span>
                  )}
                  {(o as any).refund_status === 'pending' && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30">
                      💸 রিফান্ড পেন্ডিং
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground">{new Date(o.created_at).toLocaleTimeString('bn-BD')}</span>
              </div>

              {/* Rider connection badges + ETA */}
              {isDelivery && (
                <div className="flex flex-wrap gap-1 mb-1 items-center">
                  {o.rider_id ? <RiderInfoBadge riderId={o.rider_id} /> : <RiderRequestBadge orderId={o.id} />}
                  <OrderEtaBadge order={o} />
                </div>
              )}


              <p className="text-sm font-semibold truncate">{o.customer_name} · {o.customer_phone}</p>
              {isPreorder && o.scheduled_for && (
                <p className="text-xs text-amber-700 dark:text-amber-300 font-bold">⏰ {new Date(o.scheduled_for).toLocaleString('bn-BD')}</p>
              )}
              {isDelivery && o.customer_address && (
                <p className="text-xs text-muted-foreground flex items-start gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 mt-0.5 shrink-0" /><span className="line-clamp-2">{o.customer_address}</span>
                </p>
              )}

              <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                {(o.items || []).slice(0, 4).map((it: any, i: number) => (
                  <div key={i} className="flex justify-between">
                    <span className="truncate">{it.name} × {it.qty}</span>
                    <span>৳{it.line_total}</span>
                  </div>
                ))}
                {(o.items || []).length > 4 && (
                  <div className="text-[10px] italic">+{(o.items || []).length - 4} আরও আইটেম</div>
                )}
              </div>
              <div className="flex justify-between text-sm font-bold pt-1 border-t border-border mt-1">
                <span>মোট</span><span>৳{o.total}</span>
              </div>

              <div className="flex gap-2 mt-2 flex-wrap">
                <Button size="sm" onClick={() => advance(o)} className="flex-1 min-w-[120px] gap-1" disabled={update.isPending}>
                  {o.status === 'pending' && <><Check className="w-3 h-3" /> কনফার্ম</>}
                  {o.status === 'confirmed' && <><ChefHat className="w-3 h-3" /> তৈরি শুরু</>}
                  {o.status === 'preparing' && <><Package className="w-3 h-3" /> প্রস্তুত</>}
                  {o.status === 'ready' && (isPickup
                    ? <><Check className="w-3 h-3" /> পিকআপ সম্পন্ন</>
                    : <><Bike className="w-3 h-3" /> রাইডার পিকআপ</>)}
                  {o.status === 'picked_up' && <><Check className="w-3 h-3" /> ডেলিভার্ড</>}
                </Button>

                {isDelivery && o.customer_phone && (
                  <Button asChild size="sm" variant="outline" className="gap-1" title="রাইডার/কাস্টমারকে কল করুন">
                    <a href={`tel:${o.customer_phone}`}>
                      <Phone className="w-3 h-3" /> কল
                    </a>
                  </Button>
                )}

                {isDelivery && !o.rider_id && o.status !== 'cancelled' && o.status !== 'delivered' && (
                  <>
                    <Button
                      size="sm"
                      variant="default"
                      className="gap-1 bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => callRider(o)}
                      disabled={assigning === o.id}
                      title="অটো এন্ট্রি + ওয়ালেট থেকে চার্জ + রাইডার পিকআপ"
                    >
                      <Bike className="w-3 h-3" /> {assigning === o.id ? '...' : (o.entry_user_id ? 'আবার ডাকুন' : 'রাইডার কল')}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1"
                      onClick={() => setAssignDialogOrder(o)}
                      title="নির্দিষ্ট রাইডার বেছে নিন / আবার dispatch করুন"
                    >
                      <UserPlus className="w-3 h-3" /> বেছে নিন
                    </Button>
                  </>
                )}

                <Button size="sm" variant="outline" onClick={() => setInvoiceOrder(o)} title="ইনভয়েস দেখুন/প্রিন্ট">
                  🧾
                </Button>

                {mode === 'dashboard' && o.status === 'pending' && (
                  <Button size="sm" variant="outline" onClick={() => cancel(o)}>বাতিল</Button>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
      {invoiceOrder && (
        <OnlineOrderInvoice
          order={invoiceOrder}
          restaurantName={restaurant?.name}
          restaurant={restaurant}
          onClose={() => setInvoiceOrder(null)}
        />
      )}
      {assignDialogOrder && (
        <AssignRiderDialog open onClose={() => setAssignDialogOrder(null)} order={assignDialogOrder} />
      )}
    </Card>
  );
}
