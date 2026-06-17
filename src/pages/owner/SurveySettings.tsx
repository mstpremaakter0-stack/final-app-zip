import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Sparkles, Eye, MessageSquare, Gift, Cloud, Star, Search, CheckCircle2, XCircle, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { toast } from '@/hooks/use-toast';

interface SurveySettings {
  restaurant_id: string;
  enabled: boolean;
  q1_label: string; q2_label: string; q3_label: string; q4_label: string; q5_label: string;
  reward_high_label: string; reward_high_discount: number;
  reward_mid_label: string; reward_mid_discount: number;
  reward_low_label: string; reward_low_discount: number;
  free_drink_enabled: boolean;
}

const DEFAULTS = {
  enabled: true,
  q1_label: 'খাবারের স্বাদ কেমন ছিল?',
  q2_label: 'সার্ভিস কেমন ছিল?',
  q3_label: 'পরিবেশ (Ambience) কেমন?',
  q4_label: 'মূল্যের তুলনায় মান (Value)?',
  q5_label: 'বন্ধুদের recommend করবেন?',
  reward_high_label: '২০% ছাড় (পরের অর্ডারে)', reward_high_discount: 20,
  reward_mid_label: '১৫% ছাড় (পরের অর্ডারে)', reward_mid_discount: 15,
  reward_low_label: '১০% ছাড় (পরের অর্ডারে)', reward_low_discount: 10,
  free_drink_enabled: true,
};

const SurveySettingsPage = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const qc = useQueryClient();
  const restaurantId = restaurant?.id;
  const [form, setForm] = useState<typeof DEFAULTS>(DEFAULTS);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['survey-settings', restaurantId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('restaurant_survey_settings')
        .select('restaurant_id, enabled, q1_label, q2_label, q3_label, q4_label, q5_label, reward_high_label, reward_high_discount, reward_mid_label, reward_mid_discount, reward_low_label, reward_low_discount, free_drink_enabled, updated_at').eq('restaurant_id', restaurantId).maybeSingle();
      return (data as SurveySettings | null) || null;
    },
    enabled: !!restaurantId,
  });

  const { data: recentSurveys = [] } = useQuery({
    queryKey: ['survey-responses', restaurantId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('customer_surveys').select('id, restaurant_id, order_id, device_id, customer_phone, q1_food_rating, q2_service_rating, q3_ambience_rating, q4_value_rating, q5_recommend, comment, created_at')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false }).limit(20);
      return data || [];
    },
    enabled: !!restaurantId,
  });

  useEffect(() => {
    if (settings) setForm({ ...DEFAULTS, ...settings });
  }, [settings]);

  const save = useMutation({
    mutationFn: async (override?: Partial<typeof DEFAULTS>) => {
      if (!restaurantId) return;
      const payload = { restaurant_id: restaurantId, ...form, ...(override ?? {}), updated_at: new Date().toISOString() };
      const { error } = await (supabase as any)
        .from('restaurant_survey_settings')
        .upsert(payload, { onConflict: 'restaurant_id' });
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: '✅ Survey settings saved' });
      qc.invalidateQueries({ queryKey: ['survey-settings', restaurantId] });
      qc.invalidateQueries({ queryKey: ['survey-config', restaurantId] });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  if (isLoading) return <div className="p-6"><div className="h-32 bg-muted animate-pulse rounded-xl" /></div>;

  const update = <K extends keyof typeof DEFAULTS>(k: K, v: typeof DEFAULTS[K]) =>
    setForm((p) => ({ ...p, [k]: v }));

  const avg = (s: any) => ((s.q1_food_rating + s.q2_service_rating + s.q3_ambience_rating + s.q4_value_rating + s.q5_recommend) / 5).toFixed(1);

  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <MessageSquare className="w-6 h-6 text-primary" /> Customer Survey
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          5-question post-meal survey + automatic surprise coupon. Customer তার History page থেকে যেকোন সময় survey দিতে পারবে।
        </p>
      </div>

      {/* ───── Collapsible Settings ───── */}
      <Card>
        <button
          type="button"
          onClick={() => setSettingsOpen((o) => !o)}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-muted/40 transition-colors rounded-xl"
        >
          <span className="flex items-center gap-2 font-semibold text-base">
            <Settings2 className="w-5 h-5 text-primary" />
            ⚙️ Settings
            <span className="text-xs font-normal text-muted-foreground ml-1">(প্রশ্ন, reward, weather, Google review)</span>
          </span>
          {settingsOpen ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
        </button>

        {settingsOpen && (
          <div className="px-4 pb-5 space-y-5 border-t border-border/60 pt-4">

            {/* Questions */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">৫টি প্রশ্ন (Customer যা দেখবে)</CardTitle>
                <CardDescription>আপনার restaurant অনুযায়ী customize করুন</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {([1, 2, 3, 4, 5] as const).map((n) => (
                  <div key={n}>
                    <Label className="text-xs">প্রশ্ন {n}</Label>
                    <Input
                      value={(form as any)[`q${n}_label`]}
                      onChange={(e) => update(`q${n}_label` as any, e.target.value)}
                      maxLength={120}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Reward Settings */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><Gift className="w-4 h-4" /> Reward Settings</CardTitle>
                <CardDescription>Customer rating অনুযায়ী কোন discount পাবে</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                  <div className="md:col-span-2">
                    <Label className="text-xs">High rating reward (avg ≥ 4.5) — খুশি customer</Label>
                    <Input value={form.reward_high_label} onChange={(e) => update('reward_high_label', e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Discount %</Label>
                    <Input type="number" min={0} max={100} value={form.reward_high_discount}
                      onChange={(e) => update('reward_high_discount', parseInt(e.target.value) || 0)} />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-xl bg-amber-500/5 border border-amber-500/20">
                  <div className="md:col-span-2">
                    <Label className="text-xs">Mid rating reward (avg 3.5–4.4)</Label>
                    <Input value={form.reward_mid_label} onChange={(e) => update('reward_mid_label', e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Discount %</Label>
                    <Input type="number" min={0} max={100} value={form.reward_mid_discount}
                      onChange={(e) => update('reward_mid_discount', parseInt(e.target.value) || 0)} />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 rounded-xl bg-rose-500/5 border border-rose-500/20">
                  <div className="md:col-span-2">
                    <Label className="text-xs">Low rating reward (avg &lt; 3.5) — অসন্তুষ্ট customer</Label>
                    <Input value={form.reward_low_label} onChange={(e) => update('reward_low_label', e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Discount %</Label>
                    <Input type="number" min={0} max={100} value={form.reward_low_discount}
                      onChange={(e) => update('reward_low_discount', parseInt(e.target.value) || 0)} />
                  </div>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40">
                  <div>
                    <p className="text-sm font-semibold">🥤 Free Drink bonus (high rating এ ৫০% chance)</p>
                    <p className="text-xs text-muted-foreground">Off করলে high rating এ শুধু discount পাবে</p>
                  </div>
                  <Switch checked={form.free_drink_enabled} onCheckedChange={(v) => update('free_drink_enabled', v)} />
                </div>
              </CardContent>
            </Card>

            {/* Save button inside settings */}
            <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full md:w-auto" size="lg">
              <Save className="w-4 h-4 mr-2" />
              {save.isPending ? 'Saving...' : 'Save Settings'}
            </Button>

            {/* Weather banner taglines */}
            <WeatherTaglineCard restaurantId={restaurantId} />

            {/* Google Review */}
            <GoogleReviewCard restaurantId={restaurantId} />

          </div>
        )}
      </Card>

      {/* Coupon verification tool */}
      <CouponVerifierCard restaurantId={restaurantId} />

      {/* Survey on/off toggle — placed here so it's visible near the bottom after coupon tools */}
      <Card className={`border-2 ${form.enabled ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-rose-400/30 bg-rose-500/5'}`}>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              {form.enabled
                ? <span className="inline-flex items-center gap-1.5 text-emerald-700">✅ Survey চালু আছে</span>
                : <span className="inline-flex items-center gap-1.5 text-rose-600">⚠️ Survey বন্ধ আছে</span>}
            </CardTitle>
            <CardDescription className="mt-0.5">
              {form.enabled
                ? 'Customer এখন survey দিতে পারবে এবং coupon পাবে'
                : 'Off আছে — customer survey দিতে পারবে না'}
            </CardDescription>
          </div>
          <Switch
            checked={form.enabled}
            onCheckedChange={(v) => {
              update('enabled', v);
              save.mutate({ enabled: v });
            }}
          />
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Eye className="w-4 h-4" /> Recent Responses ({recentSurveys.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {recentSurveys.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">এখনো কোনো survey response নেই</p>
          ) : (
            <div className="space-y-2">
              {recentSurveys.map((s: any) => (
                <div key={s.id} className="p-3 rounded-lg border border-border">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold">⭐ Avg {avg(s)}/5</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(s.created_at).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="flex gap-2 text-[11px] text-muted-foreground">
                    <span>🍽️ {s.q1_food_rating}</span>
                    <span>🤵 {s.q2_service_rating}</span>
                    <span>✨ {s.q3_ambience_rating}</span>
                    <span>💰 {s.q4_value_rating}</span>
                    <span>🙌 {s.q5_recommend}</span>
                  </div>
                  {s.comment && <p className="text-xs mt-1.5 italic">"{s.comment}"</p>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// ─────────────────────────── Weather taglines ───────────────────────────
const WeatherTaglineCard = ({ restaurantId }: { restaurantId?: string }) => {
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});
  const { data } = useQuery({
    queryKey: ['weather-taglines', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data } = await (supabase as any).from('restaurants')
        .select('weather_tagline_cold_bn,weather_tagline_cold_en,weather_tagline_hot_bn,weather_tagline_hot_en,weather_tagline_rainy_bn,weather_tagline_rainy_en')
        .eq('id', restaurantId).maybeSingle();
      return data || {};
    },
  });
  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).from('restaurants').update(form).eq('id', restaurantId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: '✅ Weather taglines saved' });
      qc.invalidateQueries({ queryKey: ['weather-taglines', restaurantId] });
      qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const fields: { key: string; label: string; emoji: string }[] = [
    { key: 'cold', label: 'Cold weather (≤18°C)', emoji: '🥶' },
    { key: 'hot', label: 'Hot weather (≥32°C)', emoji: '🥵' },
    { key: 'rainy', label: 'Rainy weather', emoji: '🌧️' },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Cloud className="w-4 h-4" /> Weather Banner Taglines</CardTitle>
        <CardDescription>আবহাওয়া অনুযায়ী customer menu-তে কোন তথ্য দেখাবে — Bangla / English</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {fields.map((f) => (
          <div key={f.key} className="space-y-2 p-3 rounded-xl bg-muted/40">
            <p className="text-sm font-bold">{f.emoji} {f.label}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <Label className="text-[11px]">বাংলা</Label>
                <Input value={form[`weather_tagline_${f.key}_bn`] || ''}
                  onChange={(e) => setForm({ ...form, [`weather_tagline_${f.key}_bn`]: e.target.value })}
                  maxLength={120} placeholder="যেমন: ঠান্ডা দিনে গরম স্যুপ ট্রাই করুন" />
              </div>
              <div>
                <Label className="text-[11px]">English</Label>
                <Input value={form[`weather_tagline_${f.key}_en`] || ''}
                  onChange={(e) => setForm({ ...form, [`weather_tagline_${f.key}_en`]: e.target.value })}
                  maxLength={120} placeholder="e.g. Try our hot soup on chilly days" />
              </div>
            </div>
          </div>
        ))}
        <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full md:w-auto">
          <Save className="w-4 h-4 mr-2" /> {save.isPending ? 'Saving...' : 'Save Taglines'}
        </Button>
        <p className="text-[11px] text-muted-foreground">
          💡 Banner-এ click করলে যে item-এ সেই weather tag (cold/hot/rainy) দেওয়া আছে সেগুলো filter হয়ে দেখাবে। Tag set করুন <strong>Menu Manager</strong> থেকে।
        </p>
      </CardContent>
    </Card>
  );
};

// ─────────────────────────── Google review settings ───────────────────────────
const GoogleReviewCard = ({ restaurantId }: { restaurantId?: string }) => {
  const qc = useQueryClient();
  const [form, setForm] = useState<{ google_place_id: string; google_review_required_for_gift: boolean }>({ google_place_id: '', google_review_required_for_gift: false });
  const { data } = useQuery({
    queryKey: ['google-review-settings', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data } = await (supabase as any).from('restaurants')
        .select('google_place_id,google_review_required_for_gift').eq('id', restaurantId).maybeSingle();
      return data || {};
    },
  });
  useEffect(() => { if (data) setForm({ google_place_id: data.google_place_id || '', google_review_required_for_gift: !!data.google_review_required_for_gift }); }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).from('restaurants').update(form).eq('id', restaurantId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: '✅ Google review settings saved' });
      qc.invalidateQueries({ queryKey: ['google-review-settings', restaurantId] });
      qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Star className="w-4 h-4" /> Google Review (Survey শেষে)</CardTitle>
        <CardDescription>Survey শেষে customer কে Google Maps-এ review দিতে invite করুন</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs">Google Place ID (Maps থেকে আপনার restaurant এর Place ID)</Label>
          <Input value={form.google_place_id} onChange={(e) => setForm({ ...form, google_place_id: e.target.value })}
            placeholder="ChIJxxxxxxxxxxxxxxxxxxxxxxx" />
          <p className="text-[11px] text-muted-foreground mt-1">
            না জানলে: <a href="https://developers.google.com/maps/documentation/places/web-service/place-id" target="_blank" rel="noreferrer" className="underline">Google Place ID Finder</a> থেকে নিন। খালি রাখলে customer Google Maps search এ যাবে।
          </p>
        </div>
        <div className="flex items-center justify-between p-3 rounded-xl bg-muted/40">
          <div className="pr-3">
            <p className="text-sm font-semibold">🔒 Gift Card unlock-এর জন্য Google Review বাধ্যতামূলক</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              On করলে: Customer "Google Review দিন" button চাপলেই Gift Card visible হবে।
              Review verify করা হয় না — শুধু trust based।
            </p>
          </div>
          <Switch checked={form.google_review_required_for_gift}
            onCheckedChange={(v) => setForm({ ...form, google_review_required_for_gift: v })} />
        </div>
        <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full md:w-auto">
          <Save className="w-4 h-4 mr-2" /> {save.isPending ? 'Saving...' : 'Save'}
        </Button>
      </CardContent>
    </Card>
  );
};

// ─────────────────────────── Coupon verifier ───────────────────────────
const CouponVerifierCard = ({ restaurantId }: { restaurantId?: string }) => {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const verify = async () => {
    if (!code.trim() || !restaurantId) return;
    setLoading(true);
    const { data, error } = await (supabase as any).rpc('verify_surprise_coupon', {
      _restaurant_id: restaurantId, _code: code.trim(),
    });
    setLoading(false);
    if (error) return toast({ title: 'Error', description: error.message, variant: 'destructive' });
    setResult(data);
  };

  const redeem = async () => {
    if (!code.trim() || !restaurantId) return;
    setLoading(true);
    const { data, error } = await (supabase as any).rpc('redeem_surprise_coupon', {
      _restaurant_id: restaurantId, _code: code.trim(), _order_id: null,
    });
    setLoading(false);
    if (error || !data?.success) {
      return toast({ title: data?.error || error?.message || 'Failed', variant: 'destructive' });
    }
    toast({ title: '✅ Coupon redeemed', description: data.reward_label });
    setResult(null); setCode('');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Search className="w-4 h-4" /> Coupon Verify / Redeem</CardTitle>
        <CardDescription>Customer যে coupon code দেখাবে সেটা type করে check করুন</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="যেমন: SRVB34AA4" className="font-mono uppercase tracking-wider" />
          <Button onClick={verify} disabled={loading || !code.trim()}>
            <Search className="w-4 h-4 mr-1" /> Check
          </Button>
        </div>

        {result && result.success && (
          <div className="rounded-xl border-2 border-emerald-500/40 bg-emerald-500/5 p-3 space-y-1.5">
            <div className="flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <p className="font-extrabold text-emerald-700">Valid Coupon ✓</p>
            </div>
            <p className="text-sm"><strong>Reward:</strong> {result.reward_label}</p>
            {result.discount_percent > 0 && <p className="text-sm"><strong>Discount:</strong> {result.discount_percent}%</p>}
            {result.free_item_text && <p className="text-sm"><strong>Free item:</strong> {result.free_item_text}</p>}
            {result.customer_phone && <p className="text-xs text-muted-foreground">Customer: {result.customer_phone}</p>}
            {result.expires_at && <p className="text-xs text-muted-foreground">Expires: {new Date(result.expires_at).toLocaleString('bn-BD')}</p>}
            <Button onClick={redeem} disabled={loading} className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700">
              ✓ Mark as Redeemed
            </Button>
          </div>
        )}

        {result && !result.success && (
          <div className="rounded-xl border-2 border-rose-500/40 bg-rose-500/5 p-3">
            <div className="flex items-center gap-2"><XCircle className="w-5 h-5 text-rose-600" />
              <p className="font-extrabold text-rose-700">
                {result.error === 'not_found' && 'Coupon পাওয়া যায়নি'}
                {result.error === 'already_redeemed' && 'এই coupon আগেই used হয়েছে'}
                {result.error === 'expired' && 'এই coupon expired'}
                {result.error === 'not_authorized' && 'Permission নেই'}
                {!['not_found','already_redeemed','expired','not_authorized'].includes(result.error) && (result.error || 'Invalid')}
              </p>
            </div>
            {result.reward_label && <p className="text-xs mt-1 text-muted-foreground">Reward ছিল: {result.reward_label}</p>}
            {result.redeemed_at && <p className="text-xs text-muted-foreground">Used: {new Date(result.redeemed_at).toLocaleString('bn-BD')}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default SurveySettingsPage;
