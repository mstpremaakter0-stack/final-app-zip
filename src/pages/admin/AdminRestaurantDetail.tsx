import { useMemo, useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { SkeletonPageHeader, SkeletonStatGrid, SkeletonCard, SkeletonList } from "@/components/admin/AdminSkeleton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft, Phone, MessageCircle, Copy, Download, TrendingUp,
  ShoppingBag, Users, DollarSign, Crown, Sparkles, Wallet, Trophy, Percent, Save, RotateCcw,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, CartesianGrid,
} from "recharts";
import { TIER_LABEL, TIER_COLOR, type Tier } from "@/hooks/useRestaurantTier";
import { cn } from "@/lib/utils";
import { RestaurantTrackingPixelsCard } from "@/components/admin/RestaurantTrackingPixelsCard";
import { safeUpdate, ConflictError } from "@/lib/conflictUpdate";
import { ConflictResolutionModal } from "@/components/ConflictResolutionModal";

type Customer = {
  phone: string;
  name: string | null;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
  spin_winner: boolean;
  pre_ordered: boolean;
};
type RecentOrder = {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  table_number: number;
  total: number;
  status: string;
  order_type: string;
  payment_method: string;
  payment_status: string;
  created_at: string;
  items_count: number;
};

const STATUS_COLOR: Record<string, string> = {
  pending: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400",
  preparing: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  ready: "bg-purple-500/15 text-purple-700 dark:text-purple-400",
  served: "bg-green-500/15 text-green-700 dark:text-green-400",
  cancelled: "bg-destructive/15 text-destructive",
};

const AdminRestaurantDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [customerSearch, setCustomerSearch] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-restaurant-detail", id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_get_restaurant_details", {
        _restaurant_id: id!,
      });
      if (error) throw error;
      const result = data as any;
      if (!result?.success) throw new Error(result?.error || "Failed");
      return result;
    },
    enabled: !!id,
  });

  // Per-restaurant platform fee override (NULL = use platform default)
  const { data: feeRow } = useQuery({
    queryKey: ["admin-restaurant-fee", id],
    enabled: !!id,
    queryFn: async () => {
      const [restRes, settingsRes] = await Promise.all([
        supabase.from("restaurants").select("platform_fee_percent,updated_at").eq("id", id!).maybeSingle(),
        supabase.from("platform_settings").select("fee_percent").eq("id", 1).maybeSingle(),
      ]);
      const r = restRes.data as { platform_fee_percent: number | null; updated_at: string | null } | null;
      return {
        override: r?.platform_fee_percent ?? null,
        updated_at: r?.updated_at ?? new Date(0).toISOString(),
        platformDefault: Number(settingsRes.data?.fee_percent ?? 3),
      };
    },
  });

  const [feeInput, setFeeInput] = useState<string>("");
  useEffect(() => {
    setFeeInput(feeRow?.override == null ? "" : String(feeRow.override));
  }, [feeRow?.override]);

  const saveFeeMutation = useMutation({
    mutationFn: async (val: number | null) => {
      try {
        await safeUpdate({
          table: "restaurants",
          id: id!,
          expected_updated_at: feeRow?.updated_at ?? new Date(0).toISOString(),
          patch: { platform_fee_percent: val } as any,
        });
      } catch (e) {
        if (e instanceof ConflictError) {
          throw new Error("অন্য কেউ এই restaurant edit করেছে — page refresh করে আবার চেষ্টা করুন।");
        }
        throw e;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-restaurant-fee", id] });
      toast({ title: "✅ Fee updated", description: "নতুন order থেকে এই rate apply হবে" });
    },
    onError: (e: Error) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });

  const filteredCustomers = useMemo<Customer[]>(() => {
    const list: Customer[] = data?.customers ?? [];
    if (!customerSearch.trim()) return list;
    const q = customerSearch.trim().toLowerCase();
    return list.filter(
      (c) =>
        c.phone.includes(q) ||
        (c.name?.toLowerCase().includes(q) ?? false)
    );
  }, [data, customerSearch]);

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 max-w-6xl">
        <SkeletonPageHeader />
        <SkeletonStatGrid count={4} cols="lg:grid-cols-4" />
        <div className="mt-6 space-y-3"><SkeletonCard /><SkeletonList rows={5} /></div>
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="p-6">
        <Button variant="ghost" onClick={() => navigate("/admin-portal-x7k9/restaurants")}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <p className="text-destructive mt-4">Failed to load: {(error as Error)?.message}</p>
      </div>
    );
  }

  const r = data.restaurant;
  const o = data.overview;
  const tier: Tier = r.tier;

  const exportCustomersCSV = () => {
    const rows = [
      ["Phone", "Name", "Orders", "Total Spent", "Last Order", "Spin Winner", "Pre-Ordered"],
      ...filteredCustomers.map((c) => [
        c.phone,
        c.name ?? "",
        c.order_count,
        c.total_spent,
        c.last_order_at ? format(new Date(c.last_order_at), "yyyy-MM-dd HH:mm") : "",
        c.spin_winner ? "Yes" : "No",
        c.pre_ordered ? "Yes" : "No",
      ]),
    ];
    const csv = rows.map((row) => row.map((f) => `"${String(f).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${r.slug}-customers.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl">
      <Button
        variant="ghost"
        size="sm"
        className="mb-3"
        onClick={() => navigate("/admin-portal-x7k9/restaurants")}
      >
        <ArrowLeft className="w-4 h-4 mr-1" /> Back to Restaurants
      </Button>

      {/* Header */}
      <Card className="p-4 md:p-5 mb-4">
        <div className="flex items-start gap-3 flex-wrap">
          {r.logo_url ? (
            <img src={r.logo_url} alt={r.name} className="w-14 h-14 rounded-lg object-cover" loading="lazy" decoding="async"/>
          ) : (
            <div className="w-14 h-14 rounded-lg bg-primary/10 grid place-items-center font-bold text-primary text-xl">
              {r.name?.[0]}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl md:text-2xl font-extrabold">{r.name}</h1>
              <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold", TIER_COLOR[tier])}>
                <Crown className="w-3 h-3" />
                {TIER_LABEL[tier]}
              </span>
              <span className={cn(
                "text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1",
                r.billing_mode === 'subscription' ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground"
              )}>
                {r.billing_mode === 'subscription' ? <><Sparkles className="w-2.5 h-2.5" /> SUBSCRIPTION</> : <><Wallet className="w-2.5 h-2.5" /> CREDIT</>}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-mono">/{r.slug}</p>
            <div className="text-xs text-muted-foreground mt-1.5 space-y-0.5">
              {r.owner_email && <div>Owner: <span className="font-medium text-foreground">{r.owner_name || r.owner_email}</span> · {r.owner_email}</div>}
              {r.phone && <div>Phone: {r.phone}</div>}
              {r.address && <div>{r.address}</div>}
              <div>Joined: {format(new Date(r.created_at), "MMM d, yyyy")}</div>
            </div>
          </div>
        </div>
      </Card>

      <Tabs defaultValue="overview">
        <TabsList className="grid grid-cols-4 w-full mb-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        {/* OVERVIEW */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard icon={<DollarSign />} label="Total Revenue" value={`৳${num(o.total_revenue)}`} accent="primary" />
            <StatCard icon={<ShoppingBag />} label="Total Orders" value={num(o.total_orders)} />
            <StatCard icon={<TrendingUp />} label="Avg Order Value" value={`৳${num(o.avg_order_value)}`} />
            <StatCard icon={<Wallet />} label="Platform Fees" value={`৳${num(o.platform_fees)}`} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <PeriodCard label="Today" revenue={o.today_revenue} orders={o.today_orders} />
            <PeriodCard label="Last 7 days" revenue={o.week_revenue} orders={o.week_orders} />
            <PeriodCard label="Last 30 days" revenue={o.month_revenue} orders={o.month_orders} />
          </div>

          {/* Per-restaurant Platform Fee Override */}
          <Card className={cn("p-4", r.billing_mode === 'subscription' ? "border-muted opacity-90" : "border-primary/30")}>
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 grid place-items-center shrink-0">
                <Percent className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold">Platform Fee Override</h3>
                <p className="text-xs text-muted-foreground">
                  এই restaurant-এর নতুন order-এ কত % platform fee কাটা হবে। খালি রাখলে platform default ({feeRow?.platformDefault ?? 3}%) apply হবে। 0–100 যেকোনো মান দিতে পারেন।
                </p>
              </div>
              <Badge variant="outline" className="shrink-0">
                Currently: {r.billing_mode === 'subscription' ? '0% (subscription)' : feeRow?.override == null ? `${feeRow?.platformDefault ?? 3}% (default)` : `${feeRow.override}%`}
              </Badge>
            </div>
            {r.billing_mode === 'subscription' && (
              <div className="mb-3 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/30 text-xs text-yellow-800 dark:text-yellow-300">
                ⚠️ এই restaurant <b>Subscription mode</b>-এ আছে — কোনো platform fee কাটা হবে না। Override এখানে কাজ করবে না। Fee কাটতে হলে আগে restaurant-কে <b>Credit mode</b>-এ switch করুন।
              </div>
            )}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[140px] max-w-[200px]">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  inputMode="decimal"
                  placeholder={`Default ${feeRow?.platformDefault ?? 3}`}
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  className="pr-8"
                  disabled={r.billing_mode === 'subscription'}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  const trimmed = feeInput.trim();
                  if (trimmed === "") { saveFeeMutation.mutate(null); return; }
                  const v = Number(trimmed);
                  if (!Number.isFinite(v) || v < 0 || v > 100) {
                    toast({ title: "Invalid", description: "0 থেকে 100 এর মধ্যে দিন", variant: "destructive" });
                    return;
                  }
                  saveFeeMutation.mutate(v);
                }}
                disabled={saveFeeMutation.isPending || r.billing_mode === 'subscription'}
              >
                <Save className="w-4 h-4 mr-1" /> Save
              </Button>
              {feeRow?.override != null && (
                <Button size="sm" variant="outline" onClick={() => saveFeeMutation.mutate(null)} disabled={saveFeeMutation.isPending}>
                  <RotateCcw className="w-4 h-4 mr-1" /> {r.billing_mode === 'subscription' ? 'Clear stored override' : 'Use Default'}
                </Button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              ⚠️ শুধু নতুন order-এ apply হবে। পুরনো order-এর fee unchanged থাকবে।
            </p>
          </Card>

          {/* Per-restaurant marketing tracking pixels */}
          <RestaurantTrackingPixelsCard restaurantId={id!} restaurantName={r.name} />

          <Card className="p-4">
            <h3 className="font-bold mb-3">Daily Revenue (last 30 days)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.daily_revenue}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tickFormatter={(d) => format(new Date(d), "d/M")} className="text-xs" />
                  <YAxis className="text-xs" />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}
                    labelFormatter={(d) => format(new Date(d), "MMM d, yyyy")}
                    formatter={(v: any) => `৳${v}`}
                  />
                  <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </TabsContent>

        {/* ORDERS */}
        <TabsContent value="orders">
          <Card className="overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-bold">Recent Orders ({data.recent_orders.length})</h3>
            </div>
            <div className="divide-y max-h-[600px] overflow-y-auto">
              {data.recent_orders.length === 0 && (
                <p className="p-4 text-sm text-muted-foreground">No orders yet.</p>
              )}
              {(data.recent_orders as RecentOrder[]).map((ord) => (
                <div key={ord.id} className="p-3 flex items-center justify-between gap-3 flex-wrap hover:bg-muted/30">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold">{ord.customer_name}</span>
                      <Badge variant="outline" className="text-xs">Table {ord.table_number}</Badge>
                      <Badge className={cn("text-xs capitalize", STATUS_COLOR[ord.status])}>{ord.status}</Badge>
                      {ord.order_type !== "dine_in" && (
                        <Badge variant="outline" className="text-xs">{ord.order_type.replace(/_/g, " ")}</Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {ord.customer_phone && <span className="font-mono mr-2">{ord.customer_phone}</span>}
                      {ord.items_count} items · {format(new Date(ord.created_at), "MMM d, h:mm a")}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">৳{Number(ord.total).toFixed(0)}</div>
                    <div className="text-[10px] text-muted-foreground capitalize">{ord.payment_method.replace(/_/g, " ")}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* CUSTOMERS */}
        <TabsContent value="customers">
          <Card>
            <div className="p-4 border-b flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-bold flex items-center gap-2">
                  <Users className="w-4 h-4" /> Customers ({filteredCustomers.length})
                </h3>
                <p className="text-xs text-muted-foreground">Phone numbers from orders, spin winners & pre-orders</p>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Search phone or name..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-48 h-9"
                />
                <Button size="sm" variant="outline" onClick={exportCustomersCSV} disabled={!filteredCustomers.length}>
                  <Download className="w-4 h-4 mr-1" /> CSV
                </Button>
              </div>
            </div>
            <div className="divide-y max-h-[600px] overflow-y-auto">
              {filteredCustomers.length === 0 && (
                <p className="p-4 text-sm text-muted-foreground">No customers found.</p>
              )}
              {filteredCustomers.map((c) => (
                <div key={c.phone} className="p-3 flex items-center justify-between gap-3 flex-wrap hover:bg-muted/30">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold">{c.phone}</span>
                      {c.name && <span className="text-sm text-muted-foreground">· {c.name}</span>}
                      {c.spin_winner && (
                        <Badge className="bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 text-[10px]">
                          <Trophy className="w-2.5 h-2.5 mr-0.5" /> Spin Winner
                        </Badge>
                      )}
                      {c.pre_ordered && (
                        <Badge variant="outline" className="text-[10px]">Pre-order</Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {c.order_count} orders · ৳{Number(c.total_spent).toFixed(0)} spent
                      {c.last_order_at && ` · last ${format(new Date(c.last_order_at), "MMM d, yyyy")}`}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="icon" variant="ghost"
                      onClick={() => {
                        navigator.clipboard.writeText(c.phone);
                        toast({ title: "Copied", description: c.phone });
                      }}
                      title="Copy"
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" asChild title="Call">
                      <a href={`tel:${c.phone}`}><Phone className="w-4 h-4" /></a>
                    </Button>
                    <Button size="icon" variant="ghost" asChild title="WhatsApp">
                      <a
                        href={`https://wa.me/${waNumber(c.phone)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-green-600"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* ANALYTICS */}
        <TabsContent value="analytics" className="space-y-4">
          <Card className="p-4">
            <h3 className="font-bold mb-3">Top Selling Items (last 30 days)</h3>
            {data.top_items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data yet.</p>
            ) : (
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.top_items} layout="vertical" margin={{ left: 80 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" className="text-xs" />
                    <YAxis dataKey="name" type="category" className="text-xs" width={80} />
                    <Tooltip
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}
                      formatter={(v: any, name: string) => name === "revenue" ? `৳${v}` : v}
                    />
                    <Bar dataKey="qty" fill="hsl(var(--primary))" name="Quantity" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="font-bold mb-3">Peak Hours (last 30 days)</h3>
            {data.peak_hours.length === 0 ? (
              <p className="text-sm text-muted-foreground">No data yet.</p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.peak_hours}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} className="text-xs" />
                    <YAxis className="text-xs" />
                    <Tooltip
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))" }}
                      labelFormatter={(h) => `${h}:00 - ${h}:59`}
                    />
                    <Bar dataKey="orders" fill="hsl(var(--primary))" name="Orders" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

const StatCard = ({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string | number; accent?: "primary" }) => (
  <Card className="p-3">
    <div className={cn("flex items-center gap-1.5 text-xs text-muted-foreground mb-1", accent === "primary" && "text-primary")}>
      <span className="[&>svg]:w-3.5 [&>svg]:h-3.5">{icon}</span>
      {label}
    </div>
    <div className="text-xl font-extrabold">{value}</div>
  </Card>
);

const PeriodCard = ({ label, revenue, orders }: { label: string; revenue: number; orders: number }) => (
  <Card className="p-3">
    <div className="text-xs text-muted-foreground mb-1">{label}</div>
    <div className="flex items-baseline justify-between gap-2">
      <div className="text-lg font-extrabold">৳{num(revenue)}</div>
      <div className="text-xs text-muted-foreground">{num(orders)} orders</div>
    </div>
  </Card>
);

const num = (v: number | string) => Number(v ?? 0).toLocaleString();

// Convert local BD number (01XXXXXXXXX) to international (8801XXXXXXXXX) for WhatsApp
const waNumber = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("880")) return digits;
  if (digits.startsWith("0")) return "880" + digits.slice(1);
  return digits;
};

export default AdminRestaurantDetail;
