import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurants } from './useOwnerRestaurant';

export interface OutletStats {
  restaurant_id: string;
  name: string;
  orders_count: number;
  orders_revenue: number;
  pos_count: number;
  pos_revenue: number;
  expenses_total: number;
  total_revenue: number;
  net_profit: number;
}

export const useMultiOutletAnalytics = (days: number = 30) => {
  const { data: outlets = [] } = useOwnerRestaurants();
  const ids = outlets.map((o) => o.id).sort().join(',');

  return useQuery({
    queryKey: ['multi-outlet-analytics', ids, days],
    enabled: outlets.length > 0,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const outletIds = outlets.map((o) => o.id);

      const [ordersRes, posRes, expRes] = await Promise.all([
        supabase
          .from('orders')
          .select('restaurant_id, total, status, created_at')
          .in('restaurant_id', outletIds)
          .gte('created_at', since)
          .neq('status', 'cancelled'),
        supabase
          .from('pos_sales')
          .select('restaurant_id, total, created_at')
          .in('restaurant_id', outletIds)
          .gte('created_at', since),
        supabase
          .from('restaurant_expenses')
          .select('restaurant_id, amount, expense_date')
          .in('restaurant_id', outletIds)
          .gte('expense_date', since.split('T')[0]),
      ]);

      if (ordersRes.error) throw ordersRes.error;
      if (posRes.error) throw posRes.error;
      if (expRes.error) throw expRes.error;

      const stats: Record<string, OutletStats> = {};
      outlets.forEach((o) => {
        stats[o.id] = {
          restaurant_id: o.id,
          name: o.name,
          orders_count: 0,
          orders_revenue: 0,
          pos_count: 0,
          pos_revenue: 0,
          expenses_total: 0,
          total_revenue: 0,
          net_profit: 0,
        };
      });

      (ordersRes.data ?? []).forEach((o: any) => {
        const s = stats[o.restaurant_id];
        if (!s) return;
        s.orders_count += 1;
        s.orders_revenue += Number(o.total ?? 0);
      });
      (posRes.data ?? []).forEach((p: any) => {
        const s = stats[p.restaurant_id];
        if (!s) return;
        s.pos_count += 1;
        s.pos_revenue += Number(p.total ?? 0);
      });
      (expRes.data ?? []).forEach((e: any) => {
        const s = stats[e.restaurant_id];
        if (!s) return;
        s.expenses_total += Number(e.amount ?? 0);
      });

      const list = Object.values(stats).map((s) => {
        s.total_revenue = s.orders_revenue + s.pos_revenue;
        s.net_profit = s.total_revenue - s.expenses_total;
        return s;
      });

      // Daily timeseries (combined across outlets)
      const dailyMap: Record<string, { date: string; revenue: number; orders: number }> = {};
      const addDay = (iso: string, rev: number, ordCount: number) => {
        const d = iso.split('T')[0];
        if (!dailyMap[d]) dailyMap[d] = { date: d, revenue: 0, orders: 0 };
        dailyMap[d].revenue += rev;
        dailyMap[d].orders += ordCount;
      };
      (ordersRes.data ?? []).forEach((o: any) => addDay(o.created_at, Number(o.total ?? 0), 1));
      (posRes.data ?? []).forEach((p: any) => addDay(p.created_at, Number(p.total ?? 0), 1));

      const daily = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

      const totals = list.reduce(
        (acc, s) => {
          acc.orders_count += s.orders_count;
          acc.pos_count += s.pos_count;
          acc.total_revenue += s.total_revenue;
          acc.expenses_total += s.expenses_total;
          acc.net_profit += s.net_profit;
          return acc;
        },
        { orders_count: 0, pos_count: 0, total_revenue: 0, expenses_total: 0, net_profit: 0 }
      );

      return { outlets: list.sort((a, b) => b.total_revenue - a.total_revenue), daily, totals };
    },
  });
};
