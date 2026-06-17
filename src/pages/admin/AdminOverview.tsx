import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import {
  Building2, ListOrdered, DollarSign, Users, TrendingUp,
  Wallet, Clock, Calendar, UserCheck,
  Bike, Radio, Banknote, PackageCheck, Truck, Store, AlertCircle, Activity,
} from "lucide-react";
import { SkeletonStatGrid, SkeletonPageHeader } from "@/components/admin/AdminSkeleton";

const fmtTk = (n: number, d = 0) => `৳${Number(n || 0).toFixed(d)}`;

export const AdminOverview = () => {
  // Platform totals — uses head:true count + a small aggregate RPC to stay fast at scale
  const { data, isLoading } = useQuery({
    queryKey: ["admin-overview"],
    staleTime: 60_000,
    queryFn: async () => {
      const [r, p, agg] = await Promise.all([
        supabase.from("restaurants").select("id", { count: "exact", head: true }),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        (supabase as any).rpc("admin_platform_totals").maybeSingle?.() ??
          Promise.resolve({ data: null, error: null }),
      ]);
      // Fallback if RPC doesn't exist: aggregate via head counts only
      let orderCount = 0, revenue = 0, platformFee = 0;
      if (agg?.data) {
        orderCount = Number(agg.data.orders ?? 0);
        revenue = Number(agg.data.revenue ?? 0);
        platformFee = Number(agg.data.platform_fee ?? 0);
      } else {
        const oc = await supabase.from("orders").select("id", { count: "exact", head: true });
        orderCount = oc.count ?? 0;
      }
      return {
        restaurants: r.count ?? 0,
        users: p.count ?? 0,
        orders: orderCount,
        revenue,
        platformFee,
      };
    },
  });


  // Rider + Online Hub — single fast aggregate RPC (scales to millions of rows)
  const { data: ro, isLoading: roLoading } = useQuery({
    queryKey: ["admin-rider-online-stats"],
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("admin_rider_online_stats");
      if (error) throw error;
      return data as Record<string, number>;
    },
  });

  if (isLoading) return (
    <div className="p-4 md:p-6 max-w-6xl space-y-8">
      <SkeletonPageHeader />
      <SkeletonStatGrid count={5} cols="lg:grid-cols-5" />
      <SkeletonStatGrid count={11} cols="lg:grid-cols-4" />
      <SkeletonStatGrid count={9} cols="lg:grid-cols-4" />
    </div>
  );

  const stats = [
    { label: "Restaurants", value: data?.restaurants ?? 0, icon: Building2 },
    { label: "Total Users", value: data?.users ?? 0, icon: Users },
    { label: "Total Orders", value: data?.orders ?? 0, icon: ListOrdered },
    { label: "Order Volume", value: fmtTk(data?.revenue ?? 0), icon: DollarSign },
    { label: "Platform Revenue (Fees)", value: fmtTk(data?.platformFee ?? 0, 2), icon: TrendingUp },
  ];


  const riderStats = [
    { label: "Total Riders", value: `${ro?.riders_total ?? 0}`, icon: Bike, color: "text-slate-700" },
    { label: "Active Riders", value: `${ro?.riders_active ?? 0}`, icon: UserCheck, color: "text-emerald-600" },
    { label: "Online এখন", value: `${ro?.riders_online ?? 0}`, icon: Radio, color: "text-green-600" },
    { label: "Verification Pending", value: `${ro?.riders_pending ?? 0}`, icon: AlertCircle, color: "text-amber-600" },
    { label: "Rider পাবে (Wallet)", value: fmtTk(ro?.rider_wallet_owed ?? 0), icon: Wallet, color: "text-[#D6246E]" },
    { label: "Total Rider Earnings", value: fmtTk(ro?.rider_total_earnings ?? 0), icon: TrendingUp, color: "text-indigo-600" },
    { label: "COD এখনো জমা হয়নি", value: fmtTk(ro?.cod_unsettled ?? 0), icon: Banknote, color: "text-rose-600" },
    { label: "COD এই মাসে", value: fmtTk(ro?.cod_collected_month ?? 0), icon: Banknote, color: "text-orange-600" },
    { label: "Rider Payout Pending", value: `${ro?.rider_payout_pending_count ?? 0} · ${fmtTk(ro?.rider_payout_pending_amount ?? 0)}`, icon: Clock, color: "text-amber-600" },
    { label: "Rider Payout (এই মাস)", value: fmtTk(ro?.rider_payout_paid_month ?? 0), icon: PackageCheck, color: "text-emerald-600" },
    { label: "Total Deliveries", value: `${ro?.rider_total_deliveries ?? 0}`, icon: Truck, color: "text-blue-600" },
  ];

  const ownerStats = [
    { label: "Owner Payout Pending", value: `${ro?.owner_payout_pending_count ?? 0} · ${fmtTk(ro?.owner_payout_pending_amount ?? 0)}`, icon: Clock, color: "text-amber-600" },
    { label: "Owner Payout (এই মাস)", value: fmtTk(ro?.owner_payout_paid_month ?? 0), icon: Store, color: "text-emerald-600" },
  ];

  const onlineStats = [
    { label: "Active Orders", value: `${ro?.online_orders_active ?? 0}`, icon: Activity, color: "text-green-600" },
    { label: "Pending Assign (Rider নেই)", value: `${ro?.online_orders_pending_assign ?? 0}`, icon: AlertCircle, color: "text-rose-600" },
    { label: "Today Orders", value: `${ro?.online_orders_today ?? 0}`, icon: Calendar, color: "text-blue-600" },
    { label: "This Month Orders", value: `${ro?.online_orders_month ?? 0}`, icon: Calendar, color: "text-indigo-600" },
    { label: "Delivered (Total)", value: `${ro?.online_orders_delivered ?? 0}`, icon: PackageCheck, color: "text-emerald-600" },
    { label: "GMV (এই মাস)", value: fmtTk(ro?.online_gmv_month ?? 0), icon: DollarSign, color: "text-[#D6246E]" },
    { label: "Platform Fee (এই মাস)", value: fmtTk(ro?.online_platform_fee_month ?? 0), icon: TrendingUp, color: "text-rose-600" },
    { label: "Delivery Fee (এই মাস)", value: fmtTk(ro?.online_delivery_fee_month ?? 0), icon: Truck, color: "text-orange-600" },
    { label: "COD Outstanding", value: fmtTk(ro?.online_cod_outstanding ?? 0), icon: Banknote, color: "text-amber-600" },
  ];

  const Section = ({ title, subtitle, items, loading, cols = "lg:grid-cols-4" }: any) => (
    <div>
      <h2 className="text-xl font-extrabold mb-1">{title}</h2>
      {subtitle && <p className="text-sm text-muted-foreground mb-4">{subtitle}</p>}
      {loading ? (
        <SkeletonStatGrid count={items.length || 4} cols={cols} />
      ) : (
        <div className={`grid grid-cols-2 md:grid-cols-3 ${cols} gap-3`}>
          {items.map((s: any, i: number) => (
            <Card
              key={s.label}
              className="p-4 animate-admin-fade-in-up"
              style={{ animationDelay: `${i * 0.05}s` }}
            >
              <s.icon className={`w-5 h-5 mb-2 ${s.color || "text-primary"}`} />
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-xl font-bold tabular-nums">{s.value}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-6xl space-y-8">
      <div>
        <h2 className="text-2xl font-extrabold mb-1">Platform Overview</h2>
        <p className="text-sm text-muted-foreground mb-6">All restaurants and users on the platform.</p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {stats.map((s, i) => (
            <Card
              key={s.label}
              className="p-4 animate-admin-fade-in-up"
              style={{ animationDelay: `${i * 0.06}s` }}
            >
              <s.icon className="w-5 h-5 text-primary mb-2" />
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="text-2xl font-bold">{s.value}</p>
            </Card>
          ))}
        </div>
      </div>

      <Section
        title="Rider হিসাব"
        subtitle="Rider কত টাকা পাবে, কত COD জমা হয়নি, কত active — সব এক জায়গায়।"
        items={riderStats}
        loading={roLoading}
      />

      <Section
        title="Restaurant Owner Payout"
        subtitle="Owner কে কত টাকা দিতে হবে এবং এই মাসে কত দেওয়া হয়েছে।"
        items={ownerStats}
        loading={roLoading}
        cols="lg:grid-cols-2"
      />

      <Section
        title="Online Hub Orders"
        subtitle="Live online order, delivery, GMV, এবং COD outstanding।"
        items={onlineStats}
        loading={roLoading}
      />
    </div>
  );
};

export default AdminOverview;
