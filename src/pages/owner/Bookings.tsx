import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FeatureGate } from '@/components/FeatureGate';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ShoppingBag, Calendar, Clock, User, Hash, ChevronDown, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const Reservations = lazyWithRetry(() => import('./Reservations'));

const TabFallback = () => (
  <div className="flex items-center justify-center py-20">
    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

type TakeawayStatus = 'pending' | 'preparing' | 'ready' | 'picked_up' | 'cancelled';
interface TakeawayOrder {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  pickup_code: string | null;
  total: number;
  status: TakeawayStatus;
  created_at: string;
  picked_up_at: string | null;
}

const STATUS_COLOR: Record<TakeawayStatus, string> = {
  pending:   'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  preparing: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  ready:     'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  picked_up: 'bg-secondary text-secondary-foreground',
  cancelled: 'bg-destructive/10 text-destructive',
};
const STATUS_BORDER: Record<TakeawayStatus, string> = {
  pending:   'border-l-4 border-l-amber-500',
  preparing: 'border-l-4 border-l-blue-500',
  ready:     'border-l-4 border-l-green-500',
  picked_up: 'border-l-4 border-l-muted-foreground/30',
  cancelled: 'border-l-4 border-l-destructive',
};
const STATUS_LABEL: Record<TakeawayStatus, string> = {
  pending:   'অপেক্ষা করছে',
  preparing: 'তৈরি হচ্ছে',
  ready:     'প্রস্তুত',
  picked_up: 'নিয়ে গেছে',
  cancelled: 'বাতিল',
};

const ACTIVE: TakeawayStatus[] = ['pending', 'preparing', 'ready'];
const DONE: TakeawayStatus[] = ['picked_up', 'cancelled'];

const TakeawayTab = ({ restaurantId }: { restaurantId: string }) => {
  const qc = useQueryClient();
  const [view, setView] = useState<'active' | 'done'>('active');
  const [visible, setVisible] = useState(10);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['takeaway-orders', restaurantId, view],
    enabled: !!restaurantId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const statusList = view === 'active' ? ACTIVE : DONE;
      const { data, error } = await supabase
        .from('orders')
        .select('id,customer_name,customer_phone,pickup_code,total,status,created_at,picked_up_at')
        .eq('restaurant_id', restaurantId)
        .eq('order_type', 'pre_order_takeaway')
        .in('status', statusList)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as TakeawayOrder[];
    },
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TakeawayStatus }) => {
      const updates: { status: TakeawayStatus; picked_up_at?: string } = { status };
      if (status === 'picked_up') updates.picked_up_at = new Date().toISOString();
      const { error } = await supabase.from('orders').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['takeaway-orders', restaurantId] });
      qc.invalidateQueries({ queryKey: ['pending-takeaway-orders', restaurantId] });
      toast({ title: '✅ স্ট্যাটাস আপডেট হয়েছে' });
    },
    onError: (e: any) => toast({ title: 'আপডেট ব্যর্থ', description: e.message, variant: 'destructive' }),
  });

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div>
        <h2 className="text-xl font-extrabold flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-orange-500" /> Takeaway Pre-orders
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          QR menu থেকে আসা takeaway অর্ডারগুলো এখানে দেখুন ও manage করুন।
        </p>
      </div>

      <div className="flex gap-2">
        <Button
          size="sm"
          variant={view === 'active' ? 'default' : 'outline'}
          onClick={() => { setView('active'); setVisible(10); }}
        >
          Active
        </Button>
        <Button
          size="sm"
          variant={view === 'done' ? 'default' : 'outline'}
          onClick={() => { setView('done'); setVisible(10); }}
        >
          Completed / Cancelled
        </Button>
      </div>

      {isLoading && <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />}

      {!isLoading && orders.length === 0 && (
        <Card className="p-8 text-center">
          <ShoppingBag className="w-12 h-12 mx-auto text-muted-foreground/40" />
          <p className="font-semibold mt-3 text-muted-foreground">
            {view === 'active' ? 'কোনো active takeaway order নেই' : 'কোনো completed order নেই'}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Customer QR scan করে Takeaway select করলে এখানে আসবে।
          </p>
        </Card>
      )}

      <div className="space-y-2">
        {orders.slice(0, visible).map((o) => (
          <Card key={o.id} className={cn('p-4 transition-all hover:shadow-md', STATUS_BORDER[o.status])}>
            <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <h3 className="font-bold text-base truncate flex items-center gap-1.5">
                    <User className="w-4 h-4 shrink-0 text-muted-foreground" />
                    {o.customer_name}
                  </h3>
                  <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', STATUS_COLOR[o.status])}>
                    {STATUS_LABEL[o.status]}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {o.pickup_code && (
                    <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2">
                      <Hash className="w-4 h-4 text-primary shrink-0" />
                      <div>
                        <p className="text-[10px] text-muted-foreground leading-none">Pickup Code</p>
                        <p className="text-sm font-extrabold font-mono">{o.pickup_code}</p>
                      </div>
                    </div>
                  )}
                  <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-primary shrink-0" />
                    <div>
                      <p className="text-[10px] text-muted-foreground leading-none">Amount</p>
                      <p className="text-sm font-bold">৳{Number(o.total).toFixed(0)}</p>
                    </div>
                  </div>
                  <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary shrink-0" />
                    <div>
                      <p className="text-[10px] text-muted-foreground leading-none">Order Time</p>
                      <p className="text-xs font-semibold">
                        {new Date(o.created_at).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                  {o.customer_phone && (
                    <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2">
                      <span className="text-base shrink-0">📞</span>
                      <div>
                        <p className="text-[10px] text-muted-foreground leading-none">Phone</p>
                        <p className="text-xs font-semibold truncate">{o.customer_phone}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {ACTIVE.includes(o.status) && (
              <div className="flex flex-wrap gap-2 pt-3 border-t">
                {o.status === 'pending' && (
                  <Button
                    size="sm"
                    disabled={updateStatus.isPending}
                    onClick={() => updateStatus.mutate({ id: o.id, status: 'preparing' })}
                    className="gap-1 bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    🍳 তৈরি শুরু করুন
                  </Button>
                )}
                {o.status === 'preparing' && (
                  <Button
                    size="sm"
                    disabled={updateStatus.isPending}
                    onClick={() => updateStatus.mutate({ id: o.id, status: 'ready' })}
                    className="gap-1 bg-green-600 hover:bg-green-700 text-white"
                  >
                    ✅ Ready for Pickup
                  </Button>
                )}
                {o.status === 'ready' && (
                  <Button
                    size="sm"
                    disabled={updateStatus.isPending}
                    onClick={() => updateStatus.mutate({ id: o.id, status: 'picked_up' })}
                    className="gap-1"
                  >
                    🛍️ Picked Up
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={updateStatus.isPending}
                  onClick={() => updateStatus.mutate({ id: o.id, status: 'cancelled' })}
                  className="gap-1 text-destructive border-destructive/30"
                >
                  বাতিল
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      {orders.length > visible && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + 10)} className="gap-1">
            <ChevronDown className="w-3.5 h-3.5" /> আরো দেখুন ({orders.length - visible})
          </Button>
        </div>
      )}
    </div>
  );
};

const Bookings = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const [tab, setTab] = useState<'reservations' | 'takeaway'>('reservations');

  return (
    <div>
      <div className="border-b border-border bg-card">
        <div className="px-4 md:px-6 pt-4 pb-0 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold">{t('ownerBookings.title', 'Bookings')}</h1>
        </div>
        <div className="flex gap-0 px-4 md:px-6">
          <button
            onClick={() => setTab('reservations')}
            className={cn(
              'px-4 py-3 text-sm font-bold border-b-2 transition flex items-center gap-1.5',
              tab === 'reservations'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <Calendar className="w-4 h-4" /> Table Reservations
          </button>
          <button
            onClick={() => setTab('takeaway')}
            className={cn(
              'px-4 py-3 text-sm font-bold border-b-2 transition flex items-center gap-1.5',
              tab === 'takeaway'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            )}
          >
            <ShoppingBag className="w-4 h-4" /> Takeaway Orders
          </button>
        </div>
      </div>

      {tab === 'reservations' ? (
        <Suspense fallback={<TabFallback />}>
          <FeatureGate feature="reservations" blockEntirePage title={t('ownerBookings.gate')}>
            <Reservations />
          </FeatureGate>
        </Suspense>
      ) : (
        restaurant?.id ? (
          <TakeawayTab restaurantId={restaurant.id} />
        ) : (
          <TabFallback />
        )
      )}
    </div>
  );
};

export default Bookings;
