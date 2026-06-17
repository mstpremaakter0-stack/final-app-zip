import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Activity, AlertTriangle, Battery, Building2, Loader2, ShoppingBag, Users } from "lucide-react";

const AdminHealth = () => {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-health"],
    queryFn: async () => {
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
      const oneDayAgo = new Date(Date.now() - 86400_000).toISOString();

      const [restCount, userCount, orderCount, activeOrders, rejectedPayments, stuckPending, creditExhausted] =
        await Promise.all([
          supabase.from("restaurants").select("id", { count: "exact", head: true }),
          supabase.from("profiles").select("id", { count: "exact", head: true }),
          supabase.from("orders").select("id", { count: "exact", head: true }),
          supabase
            .from("orders")
            .select("restaurant_id")
            .gte("created_at", sevenDaysAgo),
          supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("payment_status", "rejected"),
          supabase
            .from("orders")
            .select("id", { count: "exact", head: true })
            .eq("payment_status", "paid_pending_verify")
            .lt("created_at", oneDayAgo),
          supabase
            .from("restaurant_credits" as any)
            .select("restaurant_id, balance")
            .lte("balance", 0),
        ]);

      const activeRestaurantIds = new Set((activeOrders.data ?? []).map((o: any) => o.restaurant_id));

      return {
        totalRestaurants: restCount.count ?? 0,
        totalUsers: userCount.count ?? 0,
        totalOrders: orderCount.count ?? 0,
        activeRestaurants: activeRestaurantIds.size,
        rejectedPayments: rejectedPayments.count ?? 0,
        stuckPending: stuckPending.count ?? 0,
        creditExhaustedCount: (creditExhausted.data ?? []).length,
      };
    },
    staleTime: 60_000,
  });

  if (isLoading) {
    return <div className="p-8 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  const cards = [
    { label: "Total Restaurants", value: data?.totalRestaurants ?? 0, icon: Building2, tone: "default" },
    { label: "Active (7-day)", value: data?.activeRestaurants ?? 0, icon: Activity, tone: "good" },
    { label: "Total Users", value: data?.totalUsers ?? 0, icon: Users, tone: "default" },
    { label: "Total Orders", value: data?.totalOrders ?? 0, icon: ShoppingBag, tone: "default" },
    { label: "Credit Exhausted", value: data?.creditExhaustedCount ?? 0, icon: Battery, tone: (data?.creditExhaustedCount ?? 0) > 0 ? "warn" : "good" },
    { label: "Rejected Payments", value: data?.rejectedPayments ?? 0, icon: AlertTriangle, tone: (data?.rejectedPayments ?? 0) > 0 ? "bad" : "good" },
    { label: "Stuck Verifying (>24h)", value: data?.stuckPending ?? 0, icon: AlertTriangle, tone: (data?.stuckPending ?? 0) > 0 ? "bad" : "good" },
  ];

  const toneClass = (t: string) =>
    t === "bad" ? "border-destructive/40 bg-destructive/5"
      : t === "warn" ? "border-orange-500/40 bg-orange-500/5"
      : t === "good" ? "border-green-500/30 bg-green-500/5"
      : "";

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-5xl">
      <div className="flex items-center gap-2">
        <Activity className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-bold">System Health</h1>
      </div>
      <p className="text-sm text-muted-foreground">Real-time scale & failure snapshot.</p>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <Card key={c.label} className={`p-4 ${toneClass(c.tone)}`}>
            <c.icon className="w-5 h-5 text-primary mb-2" />
            <p className="text-xs text-muted-foreground">{c.label}</p>
            <p className="text-2xl font-bold">{c.value}</p>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default AdminHealth;
