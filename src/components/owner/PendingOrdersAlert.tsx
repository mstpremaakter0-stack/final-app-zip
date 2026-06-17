import { Link } from 'react-router-dom';
import { Bell, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders';

interface Props {
  restaurantId: string | undefined;
}

/**
 * Reads from the same shared `orders` query that `useRealtimeOrders` populates,
 * so realtime updates flow in automatically. Uses the hook (not a bare useQuery)
 * to avoid the "No queryFn was passed" error when the dashboard mounts before
 * the orders hook elsewhere.
 */
export const PendingOrdersAlert = ({ restaurantId }: Props) => {
  const { t } = useTranslation();
  const { data: orders = [] } = useRealtimeOrders(restaurantId);

  const pending = orders.filter((o) => o.status === 'pending');

  if (pending.length === 0) return null;

  return (
    <Card className="p-4 mb-4 border-2 border-destructive bg-destructive/5 animate-in fade-in">
      <div className="flex items-center gap-2 mb-3">
        <Bell className="w-5 h-5 text-destructive" />
        <h3 className="font-extrabold text-destructive">
          {t('ownerComp.pendingOrdersTitle', { count: pending.length })}
        </h3>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 mb-3">
        {pending.slice(0, 8).map((o) => {
          const isDineIn = !o.order_type || o.order_type === 'dine_in';
          return (
            <div
              key={o.id}
              className="bg-background rounded-lg p-3 border border-destructive/30"
            >
              <p className="font-bold text-base truncate">
                {isDineIn
                  ? t('ownerComp.tableLabel', { n: o.table_number })
                  : o.order_type === 'pre_order_takeaway'
                    ? t('ownerComp.takeaway')
                    : t('ownerComp.preorder')}
              </p>
              <p className="text-xs text-muted-foreground truncate">{o.customer_name}</p>
              <p className="text-sm font-bold mt-1">৳{Number(o.total).toFixed(0)}</p>
            </div>
          );
        })}
      </div>

      {pending.length > 8 && (
        <p className="text-[11px] text-muted-foreground pl-1 mb-3">
          {t('ownerComp.moreOrders', { count: pending.length - 8 })}
        </p>
      )}

      <Link to="/owner/orders" className="inline-block">
        <Button size="sm" className="gap-1.5 font-bold">
          {t('ownerComp.goToOrders')} <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </Link>
    </Card>
  );
};
