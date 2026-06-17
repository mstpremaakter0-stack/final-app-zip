import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Coins, Loader2, Users, Wallet, Copy } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SkeletonCard, SkeletonPageHeader, SkeletonStatGrid } from '@/components/admin/AdminSkeleton';

const AdminLoyalty = () => {
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(true);
  const [earnPct, setEarnPct] = useState(2);
  const [minRedeem, setMinRedeem] = useState(50);
  const [maxRedeemPct, setMaxRedeemPct] = useState(50);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['platform-settings-loyalty'],
    queryFn: async () => {
      const { data, error } = await supabase.from('platform_settings').select('*').eq('id', 1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: stats } = useQuery({
    queryKey: ['loyalty-stats'],
    queryFn: async () => {
      const { data: wallets } = await supabase.from('customer_wallets').select('phone, points_balance, total_earned, total_redeemed').order('points_balance', { ascending: false }).limit(20);
      const { count: totalWallets } = await supabase.from('customer_wallets').select('*', { count: 'exact', head: true });
      const totalPoints = (wallets || []).reduce((sum, w) => sum + (w.points_balance || 0), 0);
      return { wallets: wallets || [], totalWallets: totalWallets || 0, totalPoints };
    },
  });

  useEffect(() => {
    if (settings) {
      setEnabled(settings.loyalty_enabled);
      setEarnPct(Number(settings.loyalty_earn_percent));
      setMinRedeem(settings.loyalty_min_redeem_points);
      setMaxRedeemPct(Number(settings.loyalty_max_redeem_percent));
    }
  }, [settings]);

  const save = useMutation({
    mutationFn: async () => {
      if (earnPct < 0 || earnPct > 20) throw new Error('Earn percent 0-20 er moddhe');
      if (minRedeem < 1) throw new Error('Min redeem 1+');
      if (maxRedeemPct < 1 || maxRedeemPct > 100) throw new Error('Max redeem 1-100%');
      const { error } = await supabase.from('platform_settings').update({
        loyalty_enabled: enabled,
        loyalty_earn_percent: earnPct,
        loyalty_min_redeem_points: minRedeem,
        loyalty_max_redeem_percent: maxRedeemPct,
      }).eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: 'Saved ✅' });
      qc.invalidateQueries({ queryKey: ['platform-settings-loyalty'] });
    },
    onError: (e: Error) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  if (isLoading) return (
    <div className="p-4 md:p-6 max-w-3xl">
      <SkeletonPageHeader />
      <SkeletonStatGrid count={3} cols="lg:grid-cols-3" />
      <div className="mt-6 space-y-3">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-3xl">
      <div className="flex items-center gap-2 mb-1">
        <Coins className="w-6 h-6 text-primary" />
        <h2 className="text-2xl font-extrabold">Loyalty Points (Global Wallet)</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        Customer-er phone-er songe global wallet. J kono restaurant theke earn → j kono restaurant-e redeem. Sob niom admin niontron kore.
      </p>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1"><Users className="w-4 h-4 text-primary" /><p className="text-xs text-muted-foreground">Total wallets</p></div>
          <p className="text-2xl font-extrabold">{stats?.totalWallets ?? '—'}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1"><Wallet className="w-4 h-4 text-primary" /><p className="text-xs text-muted-foreground">Outstanding points</p></div>
          <p className="text-2xl font-extrabold">{stats?.totalPoints ?? '—'}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1"><Coins className="w-4 h-4 text-primary" /><p className="text-xs text-muted-foreground">Status</p></div>
          <p className="text-2xl font-extrabold">{enabled ? 'On' : 'Off'}</p>
        </Card>
      </div>

      <Card className="p-5 space-y-5 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <Label className="font-bold">Loyalty enable</Label>
            <p className="text-xs text-muted-foreground">Bondo thakle earn/redeem kichui hobe na.</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <Label htmlFor="earn" className="text-xs">Earn % per order</Label>
            <Input id="earn" type="number" min={0} max={20} step="0.5" value={earnPct} onChange={(e) => setEarnPct(Number(e.target.value) || 0)} />
            <p className="text-[10px] text-muted-foreground mt-1">৳100 order = {earnPct} points (= ৳{earnPct})</p>
          </div>
          <div>
            <Label htmlFor="min" className="text-xs">Min redeem points</Label>
            <Input id="min" type="number" min={1} value={minRedeem} onChange={(e) => setMinRedeem(Number(e.target.value) || 0)} />
            <p className="text-[10px] text-muted-foreground mt-1">{minRedeem} point-er kom hole redeem hobe na.</p>
          </div>
          <div>
            <Label htmlFor="max" className="text-xs">Max redeem % of order</Label>
            <Input id="max" type="number" min={1} max={100} value={maxRedeemPct} onChange={(e) => setMaxRedeemPct(Number(e.target.value) || 0)} />
            <p className="text-[10px] text-muted-foreground mt-1">Order-er sorbocho {maxRedeemPct}% point diye discount.</p>
          </div>
        </div>

        <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full">
          {save.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : 'Save'}
        </Button>
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h3 className="font-bold text-sm">Top wallets</h3>
          {(stats?.wallets ?? []).length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const all = (stats?.wallets ?? []).map((w) => w.phone).join('\n');
                try {
                  await navigator.clipboard.writeText(all);
                  toast({ title: '✅ Copied', description: `${(stats?.wallets ?? []).length} টা নাম্বার copy হয়েছে` });
                } catch {
                  toast({ title: 'Copy failed', variant: 'destructive' });
                }
              }}
              className="h-7 text-xs"
            >
              <Copy className="w-3 h-3 mr-1" /> Copy all
            </Button>
          )}
        </div>
        <div className="space-y-2 text-sm">
          {(stats?.wallets ?? []).length === 0 && <p className="text-muted-foreground text-xs">Now wallet active.</p>}
          {(stats?.wallets ?? []).map((w) => (
            <div key={w.phone} className="flex items-center justify-between bg-muted/50 rounded-lg px-3 py-2 gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(w.phone);
                    toast({ title: '✅ Copied', description: w.phone });
                  } catch {
                    toast({ title: 'Copy failed', variant: 'destructive' });
                  }
                }}
                className="font-mono text-xs inline-flex items-center gap-1.5 hover:text-primary transition-colors"
                title="Click to copy"
              >
                <Copy className="w-3 h-3" />
                {w.phone}
              </button>
              <div className="flex gap-3 text-xs">
                <span><strong>{w.points_balance}</strong> pts</span>
                <span className="text-muted-foreground">earned {w.total_earned}</span>
                <span className="text-muted-foreground">redeemed {w.total_redeemed}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default AdminLoyalty;
