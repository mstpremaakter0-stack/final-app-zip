import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { DollarSign, TrendingUp, Building2 } from 'lucide-react';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SkeletonStatGrid, SkeletonTableRows, SkeletonPageHeader } from '@/components/admin/AdminSkeleton';

const AdminFinance = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-finance'],
    queryFn: async () => {
      const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
      const [restRes, ordersRes, onlineRes, creditsRes] = await Promise.all([
        supabase.from('restaurants').select('id, name, slug').limit(5000),
        supabase.from('orders').select('restaurant_id, total, platform_fee, status').gte('created_at', since).neq('status', 'cancelled').limit(100_000),
        supabase.from('online_orders').select('restaurant_id, total, platform_fee, status').gte('created_at', since).neq('status', 'cancelled').limit(100_000),
        supabase.from('restaurant_credits').select('restaurant_id, balance').limit(5000),
      ]);
      const restaurants = restRes.data || [];
      const orders = ordersRes.data || [];
      const onlineOrders = onlineRes.data || [];
      const credits = creditsRes.data || [];
      const allOrders = [...orders, ...onlineOrders];
      const totalFee = allOrders.reduce((s, o) => s + Number(o.platform_fee || 0), 0);
      const totalRev = allOrders.reduce((s, o) => s + Number(o.total || 0), 0);
      const byRest = restaurants.map((r) => {
        const rOrders = orders.filter((o) => o.restaurant_id === r.id);
        const rOnline = onlineOrders.filter((o) => o.restaurant_id === r.id);
        const cr = credits.find((c) => c.restaurant_id === r.id);
        return {
          ...r,
          orderCount: rOrders.length + rOnline.length,
          revenue: [...rOrders, ...rOnline].reduce((s, o) => s + Number(o.total), 0),
          fee: [...rOrders, ...rOnline].reduce((s, o) => s + Number(o.platform_fee || 0), 0),
          balance: Number(cr?.balance ?? 0),
        };
      }).sort((a, b) => b.fee - a.fee);
      return { totalFee, totalRev, restaurantCount: restaurants.length, byRest };
    },
  });

  if (isLoading) return (
    <div className="p-4 md:p-6 max-w-6xl">
      <SkeletonPageHeader />
      <SkeletonStatGrid count={3} cols="lg:grid-cols-3" />
      <div className="mt-6 rounded-xl border bg-card overflow-hidden">
        <div className="p-4 border-b"><div className="h-5 w-48 rounded animate-admin-shimmer" /></div>
        <table className="w-full"><tbody><SkeletonTableRows rows={5} cols={5} /></tbody></table>
      </div>
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-6xl">
      <h2 className="text-2xl font-extrabold mb-4 animate-admin-fade-in-up">Finance Overview</h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        {[
          { icon: DollarSign, label: "Total Platform Revenue (Fees, last 12m)", value: `৳${(data?.totalFee ?? 0).toFixed(2)}` },
          { icon: TrendingUp, label: "Total Order Volume (last 12m)", value: `৳${(data?.totalRev ?? 0).toFixed(2)}` },
          { icon: Building2, label: "Restaurants", value: String(data?.restaurantCount ?? 0) },
        ].map((s, i) => (
          <Card key={s.label} className="p-4 animate-admin-fade-in-up" style={{ animationDelay: `${i * 0.07}s` }}>
            <s.icon className="w-5 h-5 text-primary mb-2" />
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-2xl font-bold">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="p-4 border-b border-border"><h3 className="font-bold">Per-Restaurant Breakdown</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary">
              <tr className="text-left">
                <th className="p-3">Restaurant</th>
                <th className="p-3">Orders</th>
                <th className="p-3">Revenue</th>
                <th className="p-3">Fee Earned</th>
                <th className="p-3">Credit Balance</th>
              </tr>
            </thead>
            <tbody>
              {data?.byRest.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="p-3 font-medium">{r.name}</td>
                  <td className="p-3">{r.orderCount}</td>
                  <td className="p-3">৳{r.revenue.toFixed(2)}</td>
                  <td className="p-3 text-primary font-bold">৳{r.fee.toFixed(2)}</td>
                  <td className={`p-3 font-bold ${r.balance < 0 ? 'text-destructive' : ''}`}>৳{r.balance.toFixed(2)}</td>
                </tr>
              ))}
              {!data?.byRest.length && (
                <tr>
                  <td colSpan={5}>
                    <AdminEmptyState
                      icon={DollarSign}
                      title="কোনো Finance Data নেই"
                      description="Restaurant গুলোতে order হলে এখানে revenue ও fee breakdown দেখা যাবে।"
                      colorClass="text-primary"
                      bgClass="bg-primary/10"
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export default AdminFinance;
