import { Link } from 'react-router-dom';
import { Calendar, ShoppingBag, ArrowRight, Clock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useReservations } from '@/hooks/useReservations';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  restaurantId: string | undefined;
  className?: string;
}

export const BookingsSummaryCard = ({ restaurantId, className }: Props) => {
  const { data: pendingReservations = [] } = useReservations(restaurantId, ['pending', 'confirmed']);

  const { data: pendingTakeaway = [] } = useQuery({
    queryKey: ['pending-takeaway-orders', restaurantId],
    enabled: !!restaurantId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('orders')
        .select('id, customer_name, pickup_code, total, status, created_at')
        .eq('restaurant_id', restaurantId!)
        .eq('order_type', 'pre_order_takeaway')
        .in('status', ['pending', 'preparing', 'ready'])
        .order('created_at', { ascending: false });
      return (data || []) as Array<{ id: string; customer_name: string; pickup_code: string | null; total: number; status: string; created_at: string }>;
    },
  });

  const reservationCount = pendingReservations.length;
  const takeawayCount = pendingTakeaway.length;
  const totalPending = reservationCount + takeawayCount;

  return (
    <Link to="/owner/bookings" className={className ?? 'block'}>
      <Card className="p-3 border-violet-500/30 bg-gradient-to-br from-violet-500/5 to-transparent hover:shadow-md transition h-full flex flex-col justify-between">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-muted-foreground leading-tight">📅 Reservations & Takeaway</p>
            <p className="text-sm font-extrabold truncate">
              {totalPending > 0 ? (
                <span className="text-violet-700 dark:text-violet-400">{totalPending} active</span>
              ) : (
                <span className="text-muted-foreground">কোনো pending নেই</span>
              )}
            </p>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="bg-background/70 rounded-lg p-2 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-violet-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-[9px] text-muted-foreground">Table Booking</p>
              <p className="text-sm font-extrabold leading-tight">
                {reservationCount > 0
                  ? <span className="text-violet-600 dark:text-violet-400">{reservationCount}</span>
                  : <span>0</span>}
              </p>
            </div>
          </div>
          <div className="bg-background/70 rounded-lg p-2 flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-[9px] text-muted-foreground">Takeaway</p>
              <p className="text-sm font-extrabold leading-tight">
                {takeawayCount > 0
                  ? <span className="text-orange-600 dark:text-orange-400">{takeawayCount}</span>
                  : <span>0</span>}
              </p>
            </div>
          </div>
        </div>
        {(reservationCount > 0 || takeawayCount > 0) && (
          <div className="mt-1.5 space-y-1">
            {pendingReservations.slice(0, 1).map((r) => (
              <div key={r.id} className="flex items-center gap-1.5 text-[10px] bg-violet-500/5 rounded-md px-1.5 py-0.5">
                <Calendar className="w-2.5 h-2.5 text-violet-500 shrink-0" />
                <span className="font-semibold truncate">{r.customer_name}</span>
                <span className="text-muted-foreground shrink-0 flex items-center gap-0.5 ml-auto">
                  <Clock className="w-2.5 h-2.5" />
                  {new Date(r.scheduled_at).toLocaleDateString('bn-BD', { month: 'short', day: 'numeric' })}
                </span>
              </div>
            ))}
            {pendingTakeaway.slice(0, 1).map((o) => (
              <div key={o.id} className="flex items-center gap-1.5 text-[10px] bg-orange-500/5 rounded-md px-1.5 py-0.5">
                <ShoppingBag className="w-2.5 h-2.5 text-orange-500 shrink-0" />
                <span className="font-semibold truncate">{o.customer_name}</span>
                <span className="ml-auto text-muted-foreground shrink-0">৳{Number(o.total).toFixed(0)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </Link>
  );
};
