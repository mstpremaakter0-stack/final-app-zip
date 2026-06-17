import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { CloudRain, Moon, Save, DollarSign, PartyPopper, Activity } from 'lucide-react';
import { SkeletonPageHeader, SkeletonCard } from '@/components/admin/AdminSkeleton';

type Settings = {
  night_surcharge_enabled: boolean;
  night_start_hour: number;
  night_end_hour: number;
  night_surcharge_multiplier: number;
  night_rider_bonus: number;
  rain_surcharge_enabled: boolean;
  rain_surcharge_multiplier: number;
  rain_rider_bonus: number;
  is_raining_now: boolean;
  rider_commission_per_order: number;
  festival_surge_enabled: boolean;
  festival_surge_multiplier: number;
  demand_surge_enabled: boolean;
  rider_broadcast_count: number;
};

const COLS = 'night_surcharge_enabled,night_start_hour,night_end_hour,night_surcharge_multiplier,night_rider_bonus,rain_surcharge_enabled,rain_surcharge_multiplier,rain_rider_bonus,is_raining_now,rider_commission_per_order,festival_surge_enabled,festival_surge_multiplier,demand_surge_enabled,rider_broadcast_count';

export default function AdminSurchargeSettings() {
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [demand, setDemand] = useState<any>(null);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase as any)
        .from('platform_settings').select(COLS).eq('id', 1).maybeSingle();
      setS(data);
    })();
  }, []);

  useEffect(() => {
    const load = async () => {
      const { data } = await (supabase as any).rpc('compute_surge_multiplier', { p_restaurant_id: null });
      setDemand(data);
    };
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  const update = (patch: Partial<Settings>) => setS((p) => p ? { ...p, ...patch } : p);

  const save = async () => {
    if (!s) return;
    setSaving(true);
    const { error } = await (supabase as any).from('platform_settings').update(s).eq('id', 1);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success('সেটিং সেভ হয়েছে');
  };

  if (!s) return (
    <div className="p-4 md:p-6 max-w-3xl">
      <SkeletonPageHeader />
      <div className="space-y-3 mt-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold">⚡ Pricing & Surcharge</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Night, Rain surcharge ও global rider commission নিয়ন্ত্রণ করুন।
        </p>
      </div>

      {/* Global commission */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 space-y-0">
          <DollarSign className="w-5 h-5 text-primary" />
          <CardTitle className="text-base">Global Rider Commission</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label className="text-xs">প্রতি অর্ডারে rider কমিশন (৳)</Label>
          <Input type="number" value={s.rider_commission_per_order}
            onChange={(e) => update({ rider_commission_per_order: Number(e.target.value) })} />
          <p className="text-[11px] text-muted-foreground">
            Tier-এ payout সেট না থাকলে এটাই rider পাবে। Night/Rain bonus এর উপর যোগ হয়।
          </p>
        </CardContent>
      </Card>

      {/* Night */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <Moon className="w-5 h-5 text-indigo-500" />
            <CardTitle className="text-base">Night Surcharge</CardTitle>
          </div>
          <Switch checked={s.night_surcharge_enabled}
            onCheckedChange={(v) => update({ night_surcharge_enabled: v })} />
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">শুরু (24h)</Label>
            <Input type="number" min={0} max={23} value={s.night_start_hour}
              onChange={(e) => update({ night_start_hour: Number(e.target.value) })} />
          </div>
          <div>
            <Label className="text-xs">শেষ (24h)</Label>
            <Input type="number" min={0} max={23} value={s.night_end_hour}
              onChange={(e) => update({ night_end_hour: Number(e.target.value) })} />
          </div>
          <div>
            <Label className="text-xs">Customer multiplier (x)</Label>
            <Input type="number" step="0.05" value={s.night_surcharge_multiplier}
              onChange={(e) => update({ night_surcharge_multiplier: Number(e.target.value) })} />
          </div>
          <div>
            <Label className="text-xs">Rider bonus (৳)</Label>
            <Input type="number" value={s.night_rider_bonus}
              onChange={(e) => update({ night_rider_bonus: Number(e.target.value) })} />
          </div>
        </CardContent>
      </Card>

      {/* Rain */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <CloudRain className="w-5 h-5 text-sky-500" />
            <CardTitle className="text-base">Rain Surcharge</CardTitle>
          </div>
          <Switch checked={s.rain_surcharge_enabled}
            onCheckedChange={(v) => update({ rain_surcharge_enabled: v })} />
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Customer multiplier (x)</Label>
              <Input type="number" step="0.05" value={s.rain_surcharge_multiplier}
                onChange={(e) => update({ rain_surcharge_multiplier: Number(e.target.value) })} />
            </div>
            <div>
              <Label className="text-xs">Rider bonus (৳)</Label>
              <Input type="number" value={s.rain_rider_bonus}
                onChange={(e) => update({ rain_rider_bonus: Number(e.target.value) })} />
            </div>
          </div>
          <div className={`flex items-center justify-between p-3 rounded-xl border ${s.is_raining_now ? 'bg-sky-50 border-sky-200' : 'bg-muted/30'}`}>
            <div>
              <p className="text-sm font-bold">এখন বৃষ্টি হচ্ছে?</p>
              <p className="text-[11px] text-muted-foreground">এই toggle অন করলেই সব নতুন assignment এ rain surcharge apply হবে</p>
            </div>
            <Switch checked={s.is_raining_now}
              onCheckedChange={(v) => update({ is_raining_now: v })} />
          </div>
        </CardContent>
      </Card>

      {/* Festival */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <PartyPopper className="w-5 h-5 text-pink-500" />
            <CardTitle className="text-base">Festival / Eid Surge</CardTitle>
          </div>
          <Switch checked={s.festival_surge_enabled}
            onCheckedChange={(v) => update({ festival_surge_enabled: v })} />
        </CardHeader>
        <CardContent>
          <Label className="text-xs">Multiplier (x)</Label>
          <Input type="number" step="0.05" value={s.festival_surge_multiplier}
            onChange={(e) => update({ festival_surge_multiplier: Number(e.target.value) })} />
          <p className="text-[11px] text-muted-foreground mt-1">Eid/বড় উৎসবের সময় on করুন — সব order এর delivery fee বাড়বে।</p>
        </CardContent>
      </Card>

      {/* Demand-based dynamic surge + live monitor */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-orange-500" />
            <CardTitle className="text-base">Demand-Based Dynamic Surge</CardTitle>
          </div>
          <Switch checked={s.demand_surge_enabled}
            onCheckedChange={(v) => update({ demand_surge_enabled: v })} />
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-[11px] text-muted-foreground">
            Active orders ÷ available riders ratio দেখে auto surge: &lt;1.2 = 1x, &lt;1.5 = 1.2x, &lt;2.0 = 1.5x, ≥2.0 = 2x
          </p>
          {demand && (
            <div className="rounded-xl border bg-gradient-to-br from-orange-50 to-pink-50 p-3 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">এখনকার Surge</span>
                <span className="text-2xl font-black text-orange-600">×{demand.multiplier}</span>
              </div>
              <div className="text-[11px] text-zinc-600">
                Active orders: <b>{demand.demand?.active ?? 0}</b> · Available riders: <b>{demand.demand?.available ?? 0}</b>
                {demand.demand?.ratio != null && <> · Ratio: <b>{demand.demand.ratio}</b></>}
              </div>
              {demand.reasons?.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {demand.reasons.map((r: string) => (
                    <span key={r} className="text-[10px] px-2 py-0.5 rounded-full bg-orange-200 text-orange-800 font-bold">{r}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Smart dispatch */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-2 space-y-0">
          <Activity className="w-5 h-5 text-emerald-500" />
          <CardTitle className="text-base">Smart Rider Dispatch</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label className="text-xs">একসাথে কতজন rider কে notification পাঠাবে (1–5)</Label>
          <Input type="number" min={1} max={5} value={s.rider_broadcast_count}
            onChange={(e) => update({ rider_broadcast_count: Math.max(1, Math.min(5, Number(e.target.value))) })} />
          <p className="text-[11px] text-muted-foreground">
            Score = Distance×0.4 + Rating×0.3 + Completion×0.2 + Online×0.1. Top scorers একসাথে notification পায় — যে আগে accept করে সে order পায়।
          </p>
        </CardContent>
      </Card>



      <div className="sticky bottom-4 flex justify-end">
        <Button onClick={save} disabled={saving} className="shadow-lg">
          <Save className="w-4 h-4 mr-2" /> {saving ? 'সেভ হচ্ছে...' : 'সব সেভ করুন'}
        </Button>
      </div>
    </div>
  );
}
