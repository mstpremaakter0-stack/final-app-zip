import { useMemo } from 'react';
import { useOnlineOrders } from '@/hooks/useOnlineDelivery';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MapPin, Bell } from 'lucide-react';

/**
 * Read-only online orders view for kitchen-standalone chef.
 * Chef sees what needs cooking (confirmed / preparing / ready) but does NOT
 * advance status, cancel, or call rider — those require owner auth.
 * Owner Kitchen page uses OnlineOrdersPanel (with actions) instead.
 */

const STATUS_LABEL: Record<string, string> = {
  confirmed: '✅ কনফার্ম — রান্না শুরু করুন',
  preparing: '👨‍🍳 তৈরি হচ্ছে',
  ready: '📦 প্রস্তুত',
};

const FULFILL_LABEL: Record<string, { label: string; icon: string; cls: string }> = {
  delivery:           { label: 'ডেলিভারি',           icon: '🛵', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
  pickup:             { label: 'পিকআপ',              icon: '🛍️', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300' },
  preorder_delivery:  { label: 'প্রি-অর্ডার (ডেলিভারি)', icon: '⏰', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  preorder_pickup:    { label: 'প্রি-অর্ডার (পিকআপ)',   icon: '⏰', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
};

interface Props { restaurantId?: string; }

export function KitchenOnlineOrdersPanel({ restaurantId }: Props) {
  const { data: orders = [] } = useOnlineOrders(restaurantId);

  const filtered = useMemo(() => {
    return (orders as any[]).filter((o) =>
      o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready'
    );
  }, [orders]);

  if (!restaurantId || filtered.length === 0) return null;

  return (
    <Card className="mb-4 border-primary/30 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" />
          🛵 অনলাইন অর্ডার ({filtered.length})
          <span className="text-xs font-normal text-muted-foreground">· কিচেন ভিউ</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {filtered.map((o: any) => {
          const ft = o.fulfillment_type || 'delivery';
          const meta = FULFILL_LABEL[ft] || FULFILL_LABEL.delivery;
          const isPreorder = String(ft).startsWith('preorder');
          const isDelivery = ft === 'delivery' || ft === 'preorder_delivery';
          return (
            <div
              key={o.id}
              className="rounded-lg border border-border bg-card p-3"
            >
              <div className="flex items-start justify-between gap-2 flex-wrap mb-1">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    🌐 অনলাইন
                  </span>
                  <span className="font-bold">{o.order_code}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${meta.cls}`}>{meta.icon} {meta.label}</span>
                  <Badge variant="secondary" className="text-[10px]">{STATUS_LABEL[o.status] || o.status}</Badge>
                </div>
                <span className="text-[10px] text-muted-foreground">{new Date(o.created_at).toLocaleTimeString('bn-BD')}</span>
              </div>

              <p className="text-sm font-semibold truncate">{o.customer_name}</p>
              {isPreorder && o.scheduled_for && (
                <p className="text-xs text-amber-700 dark:text-amber-300 font-bold">⏰ {new Date(o.scheduled_for).toLocaleString('bn-BD')}</p>
              )}
              {isDelivery && o.customer_address && (
                <p className="text-xs text-muted-foreground flex items-start gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 mt-0.5 shrink-0" /><span className="line-clamp-2">{o.customer_address}</span>
                </p>
              )}

              <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                {(o.items || []).slice(0, 6).map((it: any, i: number) => (
                  <div key={i} className="flex justify-between">
                    <span className="truncate">🍽️ {it.name} × {it.qty}</span>
                  </div>
                ))}
                {(o.items || []).length > 6 && (
                  <div className="text-[10px] italic">+{(o.items || []).length - 6} আরও আইটেম</div>
                )}
              </div>

              <p className="text-[10px] text-muted-foreground mt-2 italic">
                ℹ️ স্ট্যাটাস আপডেট ম্যানেজার/মালিক করবেন
              </p>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
