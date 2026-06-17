import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import {
  TrendingUp, Users, ShoppingBag, DollarSign, Truck, Clock,
  RotateCcw, UserMinus, XCircle, Heart, Bike, BarChart3,
} from 'lucide-react';

const KPI_CARDS = [
  { key: 'dau', label: 'DAU (আজ)', icon: Users, color: 'from-blue-500 to-indigo-500', suffix: '' },
  { key: 'mau', label: 'MAU (30 দিন)', icon: Users, color: 'from-indigo-500 to-purple-500', suffix: '' },
  { key: 'aov', label: 'Avg Order Value', icon: DollarSign, color: 'from-emerald-500 to-teal-500', prefix: '৳', toFixed: 0 },
  { key: 'gmv_30d', label: 'GMV (30 দিন)', icon: TrendingUp, color: 'from-rose-500 to-pink-500', prefix: '৳', toFixed: 0 },
  { key: 'delivered_count_30d', label: 'Delivered', icon: ShoppingBag, color: 'from-amber-500 to-orange-500' },
  { key: 'delivery_success_rate', label: 'Success Rate', icon: Truck, color: 'from-emerald-500 to-green-600', suffix: '%', target: 98 },
  { key: 'avg_delivery_minutes', label: 'Avg Delivery', icon: Clock, color: 'from-orange-500 to-red-500', suffix: ' min', toFixed: 1, target: 35, lowerBetter: true },
  { key: 'repeat_order_rate', label: 'Repeat Rate', icon: RotateCcw, color: 'from-fuchsia-500 to-purple-600', suffix: '%' },
  { key: 'churn_rate', label: 'Churn Rate', icon: UserMinus, color: 'from-red-500 to-rose-600', suffix: '%', lowerBetter: true },
  { key: 'cancellation_rate', label: 'Cancel Rate', icon: XCircle, color: 'from-zinc-500 to-zinc-700', suffix: '%', lowerBetter: true },
  { key: 'clv_estimate', label: 'CLV (proxy)', icon: Heart, color: 'from-pink-500 to-rose-500', prefix: '৳', toFixed: 0 },
  { key: 'rider_utilization_rate', label: 'Rider Util.', icon: Bike, color: 'from-teal-500 to-cyan-600', suffix: '%', target: 70 },
];

export default function AdminBusinessAnalytics() {
  const { data, isLoading } = useQuery({
    queryKey: ['business-kpi'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from('business_kpi_summary').select('*').maybeSingle();
      if (error) throw error;
      return data || {};
    },
  });

  const { data: trend = [] } = useQuery({
    queryKey: ['daily-orders-trend'],
    refetchInterval: 120_000,
    queryFn: async () => {
      // Server-side aggregation — returns 14 rows instead of up to 5000
      const { data, error } = await (supabase as any).rpc('admin_daily_orders_trend', { days_back: 14 });
      if (error) throw error;
      const byDay: Record<string, { orders: number; gmv: number; delivered: number; cancelled: number }> = {};
      for (let i = 0; i < 14; i++) {
        const d = new Date(); d.setDate(d.getDate() - i);
        byDay[d.toISOString().slice(0, 10)] = { orders: 0, gmv: 0, delivered: 0, cancelled: 0 };
      }
      (data || []).forEach((r: any) => {
        const k = String(r.day).slice(0, 10);
        byDay[k] = {
          orders: Number(r.orders),
          gmv: Number(r.gmv),
          delivered: Number(r.delivered),
          cancelled: Number(r.cancelled),
        };
      });
      return Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b))
        .map(([day, v]) => ({ day, ...v }));
    },
  });

  const maxOrders = Math.max(...trend.map((t) => t.orders), 1);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex items-center gap-2">
        <BarChart3 className="w-6 h-6 text-[#D6246E]" />
        <div>
          <h1 className="text-xl font-bold">Business Analytics</h1>
          <p className="text-xs text-muted-foreground">Real-time KPI dashboard — DAU, MAU, AOV, CLV, Churn, Delivery KPIs</p>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {KPI_CARDS.map((c) => {
          const Icon = c.icon;
          const raw = isLoading ? 0 : Number(data?.[c.key] ?? 0);
          const display = `${c.prefix || ''}${c.toFixed !== undefined ? raw.toFixed(c.toFixed) : raw.toLocaleString()}${c.suffix || ''}`;
          let onTarget: boolean | null = null;
          if (c.target !== undefined) {
            onTarget = c.lowerBetter ? raw <= c.target : raw >= c.target;
          }
          return (
            <Card key={c.key} className="rounded-2xl overflow-hidden border-zinc-100">
              <CardContent className="p-0">
                <div className={`bg-gradient-to-br ${c.color} text-white p-3.5`}>
                  <div className="flex items-center justify-between">
                    <Icon className="w-4 h-4 opacity-90" />
                    {onTarget !== null && (
                      <span className={`text-[10px] font-bold rounded-full px-1.5 py-0.5 ${onTarget ? 'bg-white/25' : 'bg-red-900/40'}`}>
                        {onTarget ? '✓ on target' : '⚠ below target'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] opacity-90 mt-2">{c.label}</div>
                  <div className="text-xl font-extrabold tabular-nums mt-0.5">{display}</div>
                  {c.target !== undefined && (
                    <div className="text-[10px] opacity-75 mt-0.5">
                      target: {c.lowerBetter ? '≤' : '≥'}{c.target}{c.suffix || ''}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 14-day trend */}
      <Card className="rounded-2xl">
        <CardContent className="p-4">
          <h3 className="font-semibold text-sm mb-3">14-Day Orders Trend</h3>
          <div className="flex items-end gap-1.5 h-44">
            {trend.map((t) => {
              const h = (t.orders / maxOrders) * 100;
              return (
                <div key={t.day} className="flex-1 flex flex-col items-center justify-end group relative">
                  <div className="w-full bg-gradient-to-t from-[#D6246E] to-rose-400 rounded-t-md transition-all"
                       style={{ height: `${h}%`, minHeight: t.orders > 0 ? '4px' : '0' }} />
                  <div className="text-[9px] text-zinc-500 mt-1 truncate w-full text-center">{t.day.slice(5)}</div>
                  <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-zinc-900 text-white text-[10px] rounded px-2 py-1 opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-10">
                    {t.orders} orders · ৳{t.gmv.toFixed(0)} · ✓{t.delivered} · ✗{t.cancelled}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Top customers */}
      <TopCustomersCard />
      <PopularItemsCard />
    </div>
  );
}

function TopCustomersCard() {
  const { data: rows = [] } = useQuery({
    queryKey: ['top-customers'],
    refetchInterval: 300_000,
    queryFn: async () => {
      // Server-side aggregation — returns top 10 directly
      const { data, error } = await (supabase as any).rpc('admin_top_customers', {
        days_back: 30, limit_n: 10,
      });
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({
        phone: r.phone as string,
        name: (r.name as string) || '',
        orders: Number(r.orders),
        spend: Number(r.spend),
      }));
    },
  });

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <h3 className="font-semibold text-sm mb-3">Top 10 Customers (30 দিন)</h3>
        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">কোনো data নেই</p>
        ) : (
          <div className="space-y-1.5">
            {rows.map((r, i) => (
              <div key={r.phone} className="flex items-center gap-3 p-2.5 bg-zinc-50 rounded-xl">
                <div className="w-8 h-8 rounded-full bg-[#D6246E] text-white font-bold text-xs flex items-center justify-center">
                  #{i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{r.name}</p>
                  <p className="text-[11px] text-zinc-500">{r.phone} · {r.orders} orders</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold tabular-nums">৳{r.spend.toFixed(0)}</p>
                  <p className="text-[10px] text-zinc-500">AOV ৳{(r.spend / r.orders).toFixed(0)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PopularItemsCard() {
  const { data: items = [] } = useQuery({
    queryKey: ['popular-items-admin'],
    refetchInterval: 300_000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('popular_menu_items')
        .select('id, name, name_bn, price, order_count_30d, order_count_total, popularity_badge, restaurant_id')
        .order('order_count_30d', { ascending: false })
        .limit(15);
      return data || [];
    },
  });

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4">
        <h3 className="font-semibold text-sm mb-3">🔥 Top Popular Items</h3>
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-6">এখনো কোনো item delivered হয়নি</p>
        ) : (
          <div className="space-y-1.5">
            {items.map((i: any) => (
              <div key={i.id} className="flex items-center gap-3 p-2.5 bg-zinc-50 rounded-xl">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold truncate">{i.name_bn || i.name}</p>
                    {i.popularity_badge === 'popular' && <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-bold">🔥 Popular</span>}
                    {i.popularity_badge === 'trending' && <span className="text-[10px] bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded-full font-bold">📈 Trending</span>}
                  </div>
                  <p className="text-[11px] text-zinc-500">৳{i.price} · lifetime: {i.order_count_total}</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-extrabold tabular-nums text-[#D6246E]">{i.order_count_30d}</p>
                  <p className="text-[10px] text-zinc-500">last 30d</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
