import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useRealtimeOrders, OrderRow } from '@/hooks/useRealtimeOrders';
import { useStaffDashboard, staffActions, StaffOrder } from '@/hooks/useStaffDashboard';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChefHat, Bell, Volume2, Wrench, ChevronDown, History, Sparkles, CheckCircle2, Circle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { announceNewOrder, announceWaiterCall, unlockVoice } from '@/lib/banglaVoice';
import { WaiterCallsBanner } from '@/components/WaiterCallsBanner';
import { useTranslation } from 'react-i18next';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { StaffSession } from '@/lib/staffSession';

interface AddonRow {
  id: string;
  order_item_id: string;
  name: string;
  extra_price: number;
}
interface ItemDispatchRow {
  id: string;
  dispatched_at: string | null;
}

// Common shape used by render
interface KitchenOrder {
  id: string;
  status: string;
  table_number: number;
  customer_name: string;
  created_at: string;
  order_type?: string;
  source?: string;
  pickup_code?: string | null;
  order_items: { id: string; name: string; price: number; quantity: number }[];
}

const getKitchenAction = (status: string) => {
  // Kitchen only sees orders AFTER manager/waiter confirms (status=confirmed).
  // Pending orders are intentionally hidden until confirmation.
  if (status === 'confirmed') {
    return { labelKey: 'owner.kitchenStartCooking', nextOwnerStatus: 'preparing' as const, nextStaffStatus: 'preparing' as const };
  }
  if (status === 'preparing') {
    return { labelKey: 'owner.kitchenMarkReady', nextOwnerStatus: 'ready' as const, nextStaffStatus: 'ready' as const };
  }
  return null;
};

type Mode = 'owner' | 'kitchen-standalone';

interface KitchenViewProps {
  restaurantId: string;
  mode: Mode;
  /** Required when mode === 'kitchen-standalone' for staff RPC calls */
  staffSession?: StaffSession | null;
}

export const KitchenView = ({ restaurantId, mode, staffSession }: KitchenViewProps) => {
  const { t } = useTranslation();
  const qc = useQueryClient();

  // === Data sources (only one runs based on mode) ===
  // Owner mode: realtime orders via owner-authenticated client
  const ownerQuery = useRealtimeOrders(mode === 'owner' ? restaurantId : undefined);
  // Standalone mode: PIN-based RPC + realtime via staff dashboard hook
  const staffQuery = useStaffDashboard(mode === 'kitchen-standalone' ? staffSession ?? null : null);

  const orders: KitchenOrder[] = useMemo(() => {
    if (mode === 'owner') return (ownerQuery.data ?? []) as KitchenOrder[];
    return (staffQuery.data?.orders ?? []) as KitchenOrder[];
  }, [mode, ownerQuery.data, staffQuery.data]);

  // Track which orders are "fresh" (just arrived) for highlight pulse
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    const newest = orders[0];
    if (!newest) return;
    const ageMs = Date.now() - new Date(newest.created_at).getTime();
    if (ageMs < 60_000 && !freshIds.has(newest.id)) {
      setFreshIds((prev) => new Set(prev).add(newest.id));
      setTimeout(() => {
        setFreshIds((prev) => {
          const next = new Set(prev);
          next.delete(newest.id);
          return next;
        });
      }, 30_000);
    }
  }, [orders, freshIds]);

  const active = orders.filter((o) => !!getKitchenAction(o.status));
  const activeItemIds = active.flatMap((o) => o.order_items.map((it) => it.id));

  // Addons
  const { data: addonsByItem = {} } = useQuery({
    queryKey: ['kitchen-addons', restaurantId, mode, activeItemIds.join(',')],
    enabled: activeItemIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_item_addons')
        .select('id, order_item_id, name, extra_price')
        .in('order_item_id', activeItemIds);
      if (error) throw error;
      const map: Record<string, AddonRow[]> = {};
      (data ?? []).forEach((a) => {
        const key = (a as AddonRow).order_item_id;
        if (!map[key]) map[key] = [];
        map[key].push(a as AddonRow);
      });
      return map;
    },
    staleTime: 10_000,
  });

  // Per-item dispatch status
  const { data: dispatchMap = {}, refetch: refetchDispatch } = useQuery({
    queryKey: ['kitchen-dispatch', restaurantId, mode, activeItemIds.join(',')],
    enabled: activeItemIds.length > 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_items')
        .select('id, dispatched_at')
        .in('id', activeItemIds);
      if (error) throw error;
      const map: Record<string, string | null> = {};
      (data ?? []).forEach((r) => { map[(r as ItemDispatchRow).id] = (r as ItemDispatchRow).dispatched_at; });
      return map;
    },
  });

  const toggleItemDispatch = async (itemId: string, currentlyDispatched: boolean) => {
    const { error } = await supabase
      .from('order_items')
      .update({ dispatched_at: currentlyDispatched ? null : new Date().toISOString() })
      .eq('id', itemId);
    if (error) {
      toast({ title: t('common.error'), description: error.message, variant: 'destructive' });
      return;
    }
    refetchDispatch();
  };

  const advance = async (o: KitchenOrder) => {
    const action = getKitchenAction(o.status);
    if (!action) return;

    if (mode === 'owner') {
      const next: OrderRow['status'] = action.nextOwnerStatus;
      const { error } = await supabase.from('orders').update({ status: next }).eq('id', o.id);
      if (error) toast({ title: t('common.error'), description: error.message, variant: 'destructive' });
    } else if (staffSession) {
      try {
        await staffActions.updateStatus(staffSession, o.id, action.nextStaffStatus);
        qc.invalidateQueries({ queryKey: ['staff-dashboard', staffSession.staff_id] });
      } catch (e: any) {
        toast({ title: t('common.error'), description: e.message, variant: 'destructive' });
      }
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      <div className="flex items-center gap-2 mb-5 flex-wrap">
        <ChefHat className="w-6 h-6 text-primary" />
        <div className="flex-1 min-w-0">
          <h2 className="text-2xl font-extrabold">{t('owner.kitchenTitle')}</h2>
          <p className="text-sm text-muted-foreground flex items-center gap-1">
            {active.length} {t('owner.kitchenActiveOrders')} <Volume2 className="w-3 h-3 ml-1" /> {t('owner.kitchenVoiceOn')}
          </p>
        </div>
        {mode === 'owner' && (
          <Link to="/owner/table-history">
            <Button size="sm" variant="outline" className="gap-1.5">
              <History className="w-3.5 h-3.5" /> Table History
            </Button>
          </Link>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" className="gap-1.5">
              <Wrench className="w-3.5 h-3.5" /> Tools <ChevronDown className="w-3 h-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => { unlockVoice(); announceNewOrder(5, true); }}>
              🔔 {t('owner.kitchenTestOrder')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { unlockVoice(); announceWaiterCall(3, true); }}>
              🛎️ {t('owner.kitchenTestWaiter')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <WaiterCallsBanner restaurantId={restaurantId} />

      {active.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
          {t('owner.kitchenStandby')}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {active.map((o) => {
            const isTakeaway = o.order_type === 'pre_order_takeaway';
            const isPOS = o.source === 'pos';
            const isBooking = o.source === 'booking' || o.source === 'reservation';
            const isFresh = freshIds.has(o.id);
            const action = getKitchenAction(o.status);
            if (!action) return null;
            return (
              <Card
                key={o.id}
                className={`p-4 border-2 transition-all ${
                  isFresh ? 'ring-4 ring-primary/40 ring-offset-2 ring-offset-background animate-pulse-soft shadow-xl' : ''
                } ${
                  isTakeaway ? 'border-orange-500' : o.status === 'pending' ? 'border-yellow-500' : 'border-blue-500'
                }`}
              >
                <div className="flex items-center justify-between mb-2 gap-2">
                  {isPOS ? (
                    <p className="font-extrabold text-lg flex items-center gap-1">🧾 POS Counter</p>
                  ) : isBooking ? (
                    <p className="font-extrabold text-lg flex items-center gap-1">📅 Booking · {t('owner.table')} {o.table_number}</p>
                  ) : isTakeaway ? (
                    <p className="font-extrabold text-lg flex items-center gap-1">🥡 {t('owner.takeaway')}{o.pickup_code ? ` #${o.pickup_code}` : ''}</p>
                  ) : (
                    <p className="font-extrabold text-lg">🍽️ {t('owner.table')} {o.table_number}</p>
                  )}
                  <div className="flex items-center gap-1">
                    {isFresh && (
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground flex items-center gap-0.5 animate-pulse">
                        <Sparkles className="w-2.5 h-2.5" /> NEW
                      </span>
                    )}
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${o.status === 'pending' || o.status === 'confirmed' ? 'bg-yellow-500/20 text-yellow-700' : 'bg-blue-500/20 text-blue-700'}`}>
                      {o.status === 'pending' || o.status === 'confirmed' ? t('owner.kitchenNew') : t('owner.kitchenCooking')}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mb-3">{o.customer_name} · {new Date(o.created_at).toLocaleTimeString()}</p>
                <ul className="space-y-1.5 text-sm mb-3">
                  {o.order_items.map((it) => {
                    const itemAddons = (addonsByItem as Record<string, AddonRow[]>)[it.id] ?? [];
                    const dispatched = !!(dispatchMap as Record<string, string | null>)[it.id];
                    return (
                      <li key={it.id} className={dispatched ? 'opacity-60' : ''}>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleItemDispatch(it.id, dispatched)}
                            className="shrink-0 rounded-full p-0.5 hover:bg-accent transition"
                            title={dispatched ? 'Undo dispatch' : 'Mark this item dispatched'}
                            aria-label={dispatched ? 'Undo dispatch' : 'Mark dispatched'}
                          >
                            {dispatched
                              ? <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              : <Circle className="w-4 h-4 text-muted-foreground" />}
                          </button>
                          <span className={`font-semibold flex-1 ${dispatched ? 'line-through text-muted-foreground' : ''}`}>{it.name}</span>
                          <span className="font-bold tabular-nums">×{it.quantity}</span>
                        </div>
                        {itemAddons.length > 0 && (
                          <ul className="mt-0.5 ml-6 space-y-0.5">
                            {itemAddons.map((a) => (
                              <li key={a.id} className="text-[10.5px] text-muted-foreground flex justify-between">
                                <span>+ {a.name}</span>
                                {Number(a.extra_price) > 0 && <span className="tabular-nums">+৳{Number(a.extra_price).toFixed(0)}</span>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <Button size="sm" className="w-full" onClick={() => advance(o)}>
                  {t(action.labelKey)}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default KitchenView;
