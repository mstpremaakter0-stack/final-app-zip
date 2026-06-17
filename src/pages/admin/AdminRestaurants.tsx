import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { SkeletonList, SkeletonPageHeader } from "@/components/admin/AdminSkeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Trash2, Crown, CalendarIcon, Power, Wallet, Sparkles, Settings2, Eye } from "lucide-react";
import { format } from "date-fns";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Tier, TIER_LABEL, TIER_COLOR } from "@/hooks/useRestaurantTier";
import { FeatureRow, useFeatureMatrix, useRestaurantOverrides, useSetOverride } from "@/hooks/useFeatureMatrix";
import { cn } from "@/lib/utils";

type BillingMode = 'subscription' | 'credit';

type RestaurantRow = {
  id: string;
  name: string;
  slug: string;
  tier: Tier;
  tier_expires_at: string | null;
  tier_features_enabled: boolean;
  billing_mode: BillingMode;
  orderCount: number;
  revenue: number;
  menuCount: number;
};

const PAGE_SIZE = 50;

export const AdminRestaurants = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [tierEdit, setTierEdit] = useState<RestaurantRow | null>(null);
  const [billingEdit, setBillingEdit] = useState<RestaurantRow | null>(null);
  const [featuresEdit, setFeaturesEdit] = useState<RestaurantRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RestaurantRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-restaurants"],
    queryFn: async () => {
      const [{ data: restaurants }, { data: riders }] = await Promise.all([
        supabase.from("restaurants").select("id, name, slug, tier, tier_expires_at, tier_features_enabled, billing_mode, owner_id, created_at").order("created_at", { ascending: false }).limit(2000),
        supabase.from("riders").select("user_id"),
      ]);
      const riderUserIds = new Set((riders ?? []).map((r) => r.user_id).filter(Boolean));
      const r = (restaurants ?? []).filter((rest) => !riderUserIds.has(rest.owner_id));
      if (!r?.length) return [] as RestaurantRow[];
      const { data: stats } = await supabase
        .from("admin_restaurant_stats")
        .select("restaurant_id, orders_count, revenue, menu_count");
      const statsMap = new Map<string, { orders_count: number; revenue: number; menu_count: number }>(
        ((stats ?? []) as Array<{ restaurant_id: string; orders_count: number; revenue: number; menu_count: number }>)
          .map((s) => [s.restaurant_id, s])
      );
      return r.map((rest): RestaurantRow => {
        const s = statsMap.get(rest.id);
        return {
          id: rest.id,
          name: rest.name,
          slug: rest.slug,
          tier: (rest.tier ?? 'free') as Tier,
          tier_expires_at: rest.tier_expires_at,
          tier_features_enabled: (rest as { tier_features_enabled?: boolean }).tier_features_enabled ?? true,
          billing_mode: ((rest as { billing_mode?: BillingMode }).billing_mode ?? 'subscription'),
          orderCount: Number(s?.orders_count ?? 0),
          revenue: Number(s?.revenue ?? 0),
          menuCount: Number(s?.menu_count ?? 0),
        };
      });
    },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("restaurants").delete().eq("id", id);
      if (error) throw error;
      await supabase.from("admin_actions").insert({
        admin_user_id: user!.id, action: "delete_restaurant", target_type: "restaurant", target_id: id,
      });
    },
    onSuccess: () => {
      toast({ title: "Restaurant deleted" });
      qc.invalidateQueries({ queryKey: ["admin-restaurants"] });
    },
    onError: (e: Error) => toast({ title: "Delete failed", description: e.message, variant: "destructive" }),
  });

  if (isLoading) return (
    <div className="p-4 md:p-6 max-w-5xl">
      <SkeletonPageHeader />
      <SkeletonList rows={5} />
    </div>
  );

  const allRestaurants = data ?? [];
  const visibleRestaurants = allRestaurants.slice(0, visibleCount);
  const hasMore = visibleCount < allRestaurants.length;

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <h2 className="text-2xl font-extrabold mb-1 animate-admin-fade-in-up">Restaurants</h2>
      <p className="text-sm text-muted-foreground mb-6 animate-admin-fade-in-up" style={{ animationDelay: "0.05s" }}>
        {allRestaurants.length} on platform
        {hasMore && <span className="ml-2 text-xs text-primary font-bold">· Showing {visibleCount}</span>}
      </p>
      <div className="space-y-3">
        {visibleRestaurants.map((r, i) => {
          const expired = r.tier_expires_at && new Date(r.tier_expires_at) < new Date();
          const disabled = !r.tier_features_enabled;
          const effectiveTier: Tier = (expired || disabled) ? 'free' : r.tier;
          return (
            <Card
              key={r.id}
              className="p-4 flex items-center justify-between gap-3 flex-wrap animate-admin-fade-in-up"
              style={{ animationDelay: `${i * 0.07}s` }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold truncate">{r.name}</p>
                  <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold", TIER_COLOR[effectiveTier])}>
                    {TIER_LABEL[effectiveTier]}
                  </span>
                  {expired && <span className="text-[10px] text-destructive font-bold px-1.5 py-0.5 rounded bg-destructive/10">EXPIRED</span>}
                  {disabled && r.tier !== 'free' && <span className="text-[10px] text-destructive font-bold px-1.5 py-0.5 rounded bg-destructive/10">PAUSED</span>}
                  <span className={cn(
                    "text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1",
                    r.billing_mode === 'subscription' ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground"
                  )}>
                    {r.billing_mode === 'subscription' ? <><Sparkles className="w-2.5 h-2.5" /> SUBSCRIPTION</> : <><Wallet className="w-2.5 h-2.5" /> CREDIT</>}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground font-mono truncate">/{r.slug}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {r.menuCount} items · {r.orderCount} orders · ৳{r.revenue.toFixed(0)}
                  {r.tier_expires_at && ` · ends ${format(new Date(r.tier_expires_at), 'MMM d, yyyy')}`}
                </p>
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button size="sm" onClick={() => navigate(`/admin-portal-x7k9/restaurants/${r.id}`)}>
                  <Eye className="w-4 h-4 mr-1" /> Details
                </Button>
                <Button size="sm" variant="outline" onClick={() => setBillingEdit(r)}>
                  <Wallet className="w-4 h-4 mr-1" /> Billing
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTierEdit(r)}>
                  <Crown className="w-4 h-4 mr-1" /> Tier
                </Button>
                <Button size="sm" variant="outline" onClick={() => setFeaturesEdit(r)}>
                  <Settings2 className="w-4 h-4 mr-1" /> Features
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(r)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </Card>
          );
        })}
        {!allRestaurants.length && (
          <AdminEmptyState
            icon={Building2}
            title="কোনো Restaurant নেই"
            description="নতুন restaurant signup করলে এখানে list হবে। প্রথম restaurant যুক্ত হলে এখানে দেখা যাবে।"
            colorClass="text-blue-600"
            bgClass="bg-blue-500/10"
          />
        )}
      </div>

      {hasMore && (
        <div className="flex justify-center mt-4">
          <Button
            variant="outline"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            className="gap-2"
          >
            আরো দেখুন ({allRestaurants.length - visibleCount} remaining)
          </Button>
        </div>
      )}

      <TierDialog row={tierEdit} onClose={() => setTierEdit(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["admin-restaurants"] })} />
      <BillingDialog row={billingEdit} onClose={() => setBillingEdit(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["admin-restaurants"] })} />
      <FeaturesDialog row={featuresEdit} onClose={() => setFeaturesEdit(null)} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete restaurant?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>"{deleteTarget?.name}"</strong> ebong tar shob data (orders, menu, staff, settings) permanently delete hoye jabe. Eta undo kora jabe na.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={del.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!deleteTarget) return;
                const id = deleteTarget.id;
                setDeleteTarget(null);
                del.mutate(id);
              }}
            >
              {del.isPending ? 'Deleting...' : 'Delete forever'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const FeaturesDialog = ({ row, onClose }: { row: RestaurantRow | null; onClose: () => void }) => {
  const { data: matrix } = useFeatureMatrix();
  const { data: overrides } = useRestaurantOverrides(row?.id);
  const setOverride = useSetOverride();

  const modeKey: 'free' | 'pro' | 'platinum' | 'credit' = row
    ? (row.billing_mode === 'credit' ? 'credit' : row.tier)
    : 'free';

  return (
    <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Features — {row?.name}</DialogTitle>
        </DialogHeader>
        {row && (
          <>
            <p className="text-xs text-muted-foreground mb-2">
              Mode: <b className="text-foreground">{row.billing_mode === 'credit' ? 'Credit' : `Subscription · ${TIER_LABEL[row.tier]}`}</b>.
              Override set korle global default ignore hobe. "Reset" diye default e ferot jaben.
            </p>
            <div className="space-y-2">
              {matrix?.map(f => {
                const featureFlag = `${modeKey}_enabled` as keyof Pick<FeatureRow, 'free_enabled' | 'pro_enabled' | 'platinum_enabled' | 'credit_enabled'>;
                const globalOn = f[featureFlag];
                const override = overrides?.[f.feature_key];
                const effective = override ?? globalOn;
                const hasOverride = override !== undefined;
                return (
                  <div key={f.feature_key} className="p-3 rounded-lg border border-border">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{f.label}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Default: <b>{globalOn ? 'ON' : 'OFF'}</b>
                          {hasOverride && <span className="ml-1 text-primary">· Override: {override ? 'ON' : 'OFF'}</span>}
                        </p>
                      </div>
                      <Switch
                        checked={effective}
                        disabled={setOverride.isPending}
                        onCheckedChange={(v) => setOverride.mutate({ restaurantId: row.id, feature: f.feature_key, enabled: v })}
                      />
                    </div>
                    {hasOverride && (
                      <Button
                        variant="ghost" size="sm" className="mt-1 h-7 text-xs"
                        onClick={() => setOverride.mutate({ restaurantId: row.id, feature: f.feature_key, enabled: null })}
                      >
                        Reset to default
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

const TierDialog = ({ row, onClose, onSaved }: { row: RestaurantRow | null; onClose: () => void; onSaved: () => void }) => {
  const [tier, setTier] = useState<Tier>('free');
  const [expiresAt, setExpiresAt] = useState<Date | undefined>(undefined);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (row) {
      setTier(row.tier);
      setExpiresAt(row.tier_expires_at ? new Date(row.tier_expires_at) : undefined);
      setEnabled(row.tier_features_enabled);
    }
  }, [row]);

  const open = !!row;

  const save = async () => {
    if (!row) return;
    setSaving(true);
    const { data, error } = await supabase.rpc('set_restaurant_tier', {
      _restaurant_id: row.id,
      _tier: tier,
      _expires_at: expiresAt ? expiresAt.toISOString() : null,
      _enabled: enabled,
    });
    setSaving(false);
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    const res = data as { success?: boolean; error?: string };
    if (!res?.success) return toast({ title: 'Failed', description: res?.error || 'Unknown', variant: 'destructive' });
    toast({ title: '✅ Tier updated' });
    onSaved();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set Tier — {row?.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div>
            <label className="text-sm font-medium mb-2 block">Tier</label>
            <div className="grid grid-cols-3 gap-2">
              {(['free', 'pro', 'platinum'] as Tier[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTier(t)}
                  className={cn(
                    "p-3 rounded-xl border-2 text-sm font-bold transition-all",
                    tier === t ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                  )}
                >
                  {TIER_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          {tier !== 'free' && (
            <div>
              <label className="text-sm font-medium mb-2 block">Expires at (optional)</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start", !expiresAt && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {expiresAt ? format(expiresAt, 'PPP') : 'Never expires'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={expiresAt}
                    onSelect={setExpiresAt}
                    disabled={(d) => d < new Date()}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              {expiresAt && (
                <Button variant="ghost" size="sm" onClick={() => setExpiresAt(undefined)} className="mt-1 text-xs">
                  Clear (never expires)
                </Button>
              )}
            </div>
          )}

          {tier !== 'free' && (
            <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <Power className={cn("w-4 h-4", enabled ? "text-primary" : "text-muted-foreground")} />
                <div>
                  <p className="text-sm font-bold">Features {enabled ? 'ON' : 'OFF'}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {enabled ? 'Restaurant ekhon paid features use korte parche' : 'Pause kora ache — Free er moto chalbe (tier ar expiry save thakbe)'}
                  </p>
                </div>
              </div>
              <Switch checked={enabled} onCheckedChange={setEnabled} />
            </div>
          )}

          <div className="text-xs text-muted-foreground bg-muted p-3 rounded-lg space-y-1">
            <p><strong>Free:</strong> Menu max 10, no spin/upsell/reviews</p>
            <p><strong>Pro ⭐:</strong> + spin, upsell, reviews, unlimited menu</p>
            <p><strong>Platinum 💎:</strong> + custom domain, analytics, 3% fee</p>
          </div>

          <Button onClick={save} disabled={saving} className="w-full">
            {saving ? 'Saving...' : 'Save Tier'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const BillingDialog = ({ row, onClose, onSaved }: { row: RestaurantRow | null; onClose: () => void; onSaved: () => void }) => {
  const [mode, setMode] = useState<BillingMode>('subscription');
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (row) setMode(row.billing_mode); }, [row]);

  const save = async () => {
    if (!row) return;
    if (mode !== row.billing_mode) {
      const ok = window.confirm(
        `⚠️ Billing mode change হচ্ছে: ${row.billing_mode.toUpperCase()} → ${mode.toUpperCase()}\n\n` +
        `• শুধু এর পরের নতুন order থেকে নতুন rule apply হবে।\n` +
        `• Existing/pending orders-এর fee unchanged থাকবে।\n` +
        `• Credit → Subscription হলে credit balance freeze থাকবে (delete হবে না)।\n\n` +
        `Continue?`
      );
      if (!ok) return;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc('set_billing_mode' as never, { _restaurant_id: row.id, _mode: mode } as never);
    setSaving(false);
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    const res = data as { success?: boolean; error?: string };
    if (!res?.success) return toast({ title: 'Failed', description: res?.error || 'Unknown', variant: 'destructive' });
    toast({ title: '✅ Billing mode updated' });
    onSaved();
    onClose();
  };

  return (
    <Dialog open={!!row} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Billing Mode — {row?.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <p className="text-xs text-muted-foreground">
            Restaurant ekta time e ekta-i mode e thakbe. Switch korle, switch er por theke notun rule apply hobe.
          </p>
          <button
            onClick={() => setMode('subscription')}
            className={cn(
              "w-full text-left p-4 rounded-xl border-2 transition-all",
              mode === 'subscription' ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
            )}
          >
            <div className="flex items-center gap-2 mb-1">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="font-bold">Subscription</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Tier-based plan (Free / Pro / Platinum). Per-order fee nai. Credit balance freeze thakbe.
            </p>
          </button>

          <button
            onClick={() => setMode('credit')}
            className={cn(
              "w-full text-left p-4 rounded-xl border-2 transition-all",
              mode === 'credit' ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
            )}
          >
            <div className="flex items-center gap-2 mb-1">
              <Wallet className="w-4 h-4" />
              <span className="font-bold">Credit Balance</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Per-order 3% platform fee credit theke katbe. Owner bKash diye load korbe. Tier features off thakbe (Free hisebe chalbe).
            </p>
          </button>

          <Button onClick={save} disabled={saving} className="w-full">
            {saving ? 'Saving...' : 'Save Billing Mode'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AdminRestaurants;
