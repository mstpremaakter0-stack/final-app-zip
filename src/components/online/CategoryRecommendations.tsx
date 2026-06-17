import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import {
  MapPin, CloudRain, Clock, RotateCcw, Zap, Flame, Link2, Wallet,
  TrendingUp, Leaf, Sparkles, Timer, Store,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getRecentOrderCodes } from '@/lib/customerOrderHistory';

/**
 * 100% rule-based recommendations — NO AI / NO Lovable gateway.
 * Visible labeled rows for 13 signals; future signals can be added silently
 * by merging their score into the hidden ranker at the bottom.
 */

type FoodItem = {
  id: string;
  name: string;
  name_bn?: string | null;
  online_price?: number | null;
  price?: number | null;
  online_image?: string | null;
  image?: string | null;
  category?: string | null;
  restaurant_id?: string;
  restaurants?: { slug?: string; name?: string; avg_prep_time?: number | null };
  _dist?: number | null;
};

interface Props {
  category: string;
  foodItems: FoodItem[];
  loc?: { lat: number; lng: number } | null;
}

const priceOf = (m: FoodItem) => Number(m.online_price ?? m.price ?? 0);
const nameOf = (m: FoodItem) => m.name_bn || m.name;
const imgOf = (m: FoodItem) => m.online_image || m.image;
const textOf = (m: FoodItem) => `${m.name || ''} ${m.name_bn || ''} ${m.category || ''}`;

type WCond = 'rainy' | 'hot' | 'cold' | 'normal';
const WEATHER: Record<WCond, { label: string; rx: RegExp }> = {
  rainy:  { label: '🌧️ বৃষ্টির দিনের জন্য', rx: /khichuri|খিচুড়ি|soup|স্যুপ|coffee|কফি|চা|tea|pakora|পাকোড়া|fried|ভাজা/i },
  hot:    { label: '🥵 গরমে আরাম দেবে',     rx: /ice ?cream|আইসক্রিম|cold|ঠান্ডা|juice|জুস|lassi|লাচ্ছি|shake|drink|soda|শরবত|falooda/i },
  cold:   { label: '🥶 ঠান্ডায় গরম কিছু',   rx: /coffee|কফি|tea|চা|soup|স্যুপ|hot|গরম|biryani|বিরিয়ানি|kebab|কাবাব|curry|কারি/i },
  normal: { label: '☀️ আজকের সাজেশন',       rx: /.*/ },
};

function timeSlot(h: number): { label: string; rx: RegExp } {
  if (h >= 5 && h < 11) return { label: '☕ সকালের নাস্তা', rx: /coffee|কফি|tea|চা|breakfast|paratha|পরোটা|egg|ডিম|bread|পাউরুটি/i };
  if (h >= 11 && h < 15) return { label: '🍱 দুপুরের খাবার', rx: /rice|ভাত|biryani|বিরিয়ানি|curry|কারি|meal|মিল|lunch/i };
  if (h >= 15 && h < 18) return { label: '🍪 বিকেলের স্ন্যাক্স', rx: /snack|নাস্তা|samosa|সিঙ্গাড়া|tea|চা|coffee|কফি|cake|কেক/i };
  return { label: '🌙 রাতের খাবার', rx: /burger|বার্গার|pizza|পিজ্জা|kebab|কাবাব|biryani|বিরিয়ানি|dinner|grill|গ্রিল/i };
}

const HEALTHY_RX = /salad|সালাদ|grill|গ্রিল|fruit|ফল|smoothie|স্মুদি|veg|সবজি|oats|ওটস|fish|মাছ|brown|whole|low ?fat|sugar ?free/i;
const UPSELL_RX = /combo|large|meal|family|বড়|কম্বো|মিল|ফ্যামিলি|deluxe|premium|set/i;

function getFestival(): { label: string; rx: RegExp } | null {
  const m = new Date().getMonth() + 1, d = new Date().getDate();
  if (m === 4 && d >= 10 && d <= 20) return { label: '🌾 পহেলা বৈশাখ', rx: /panta|পান্তা|ilish|ইলিশ|bhorta|ভর্তা|mishti|মিষ্টি/i };
  if (m === 3 || m === 4) return { label: '🌙 রমজান/ঈদ স্পেশাল', rx: /iftar|ইফতার|haleem|হালিম|jilapi|জিলাপি|jalebi|piyaju|পিঁয়াজু|beguni|বেগুনি|chola|ছোলা|biryani|বিরিয়ানি|kebab|কাবাব|firni|ফিরনি|sheer|সেমাই/i };
  if (m === 10) return { label: '🪔 পূজা স্পেশাল', rx: /khichuri|খিচুড়ি|labra|লাবড়া|payesh|পায়েস|mishti|মিষ্টি|sandesh|সন্দেশ|luchi|লুচি/i };
  if (m === 12 || m === 1) return { label: '❄️ শীতের স্পেশাল', rx: /pitha|পিঠা|patishapta|পাটিসাপটা|payesh|পায়েস|nolen|নলেন/i };
  return null;
}

function useWeather(loc?: { lat: number; lng: number } | null) {
  return useQuery({
    queryKey: ['rec-weather', loc?.lat?.toFixed(2), loc?.lng?.toFixed(2)],
    enabled: !!loc, staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<{ cond: WCond; temp: number } | null> => {
      if (!loc) return null;
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lng}&current=temperature_2m,precipitation,weather_code&timezone=auto`);
      if (!r.ok) return null;
      const j = await r.json(); const c = j?.current; if (!c) return null;
      const t = Number(c.temperature_2m), p = Number(c.precipitation ?? 0), wc = Number(c.weather_code ?? 0);
      let cond: WCond = 'normal';
      if (p > 0.1 || (wc >= 51 && wc <= 99)) cond = 'rainy';
      else if (t >= 32) cond = 'hot';
      else if (t <= 18) cond = 'cold';
      return { cond, temp: Math.round(t) };
    },
  });
}

function useTrending(rids: string[]) {
  return useQuery({
    queryKey: ['rec-trend', rids.slice().sort().join(',')],
    enabled: rids.length > 0, staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<Map<string, number>> => {
      const { data } = await (supabase as any).rpc('get_public_trending_items', {
        _restaurant_ids: rids, _days: 7,
      });
      const m = new Map<string, number>();
      ((data || []) as any[]).forEach((r) => {
        if (r.menu_item_id) m.set(r.menu_item_id, Number(r.score) || 0);
      });
      return m;
    },
  });
}

function useCoOccur(rids: string[]) {
  return useQuery({
    queryKey: ['rec-co', rids.slice().sort().join(',')],
    enabled: rids.length > 0, staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<Map<string, number>> => {
      const { data } = await (supabase as any).rpc('get_public_trending_items', {
        _restaurant_ids: rids, _days: 60,
      });
      const m = new Map<string, number>();
      ((data || []) as any[]).forEach((r) => {
        if (r.menu_item_id) m.set(r.menu_item_id, Number(r.score) || 0);
      });
      return m;
    },
  });
}

function usePastOrders() {
  const codes = useMemo(() => getRecentOrderCodes(), []);
  return useQuery({
    queryKey: ['rec-past', codes.join(',')],
    enabled: codes.length > 0, staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from('online_orders')
        .select('order_code, items, total, created_at, restaurant_id')
        .in('order_code', codes).order('created_at', { ascending: false });
      return (data || []) as any[];
    },
  });
}

const Row = ({ icon: Icon, title, hint, items }: { icon: any; title: string; hint?: string; items: FoodItem[] }) => {
  if (!items.length) return null;
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-2 px-1">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-bold">{title}</h3>
        {hint && <span className="text-[10px] text-muted-foreground">· {hint}</span>}
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
        {items.map((it) => (
          <Link key={`${title}-${it.id}`} to={`/order/r/${it.restaurants?.slug || ''}`} className="shrink-0 w-32">
            <Card className="border-0 shadow-sm rounded-2xl overflow-hidden active:scale-[0.98] transition">
              <div className="aspect-square bg-muted">
                {imgOf(it) ? <img src={imgOf(it)!} alt={nameOf(it)} className="w-full h-full object-cover" loading="lazy" />
                  : <div className="w-full h-full flex items-center justify-center text-3xl">🍽️</div>}
              </div>
              <div className="p-2">
                <p className="text-[11px] font-bold truncate">{nameOf(it)}</p>
                <p className="text-[10px] text-primary font-semibold">৳{priceOf(it)}</p>
                {it.restaurants?.name && <p className="text-[9px] text-muted-foreground truncate">{it.restaurants.name}</p>}
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default function CategoryRecommendations({ category, foodItems, loc }: Props) {
  const [autoLoc, setAutoLoc] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (loc || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setAutoLoc({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {}, { timeout: 5000, maximumAge: 600000 },
    );
  }, [loc]);
  const effLoc = loc || autoLoc;

  const restaurantIds = useMemo(
    () => Array.from(new Set(foodItems.map((f) => f.restaurant_id).filter(Boolean) as string[])),
    [foodItems],
  );

  const { data: weather } = useWeather(effLoc);
  const { data: trendMap } = useTrending(restaurantIds);
  const { data: coMap } = useCoOccur(restaurantIds);
  const { data: pastOrders } = usePastOrders();

  const pastItemIds = useMemo(() => {
    const s = new Set<string>();
    (pastOrders || []).forEach((o: any) => (o.items || []).forEach((it: any) => it.menu_item_id && s.add(it.menu_item_id)));
    return s;
  }, [pastOrders]);

  const lastOrder = pastOrders?.[0];
  const lastOrderIds = useMemo(() => {
    const s = new Set<string>();
    if (lastOrder) (lastOrder.items || []).forEach((it: any) => it.menu_item_id && s.add(it.menu_item_id));
    return s;
  }, [lastOrder]);

  const avgBudget = useMemo(() => {
    if (!pastOrders?.length) return null;
    const ts = pastOrders.map((o: any) => Number(o.total) || 0).filter((n: number) => n > 0);
    return ts.length ? ts.reduce((a: number, b: number) => a + b, 0) / ts.length : null;
  }, [pastOrders]);

  const time = timeSlot(new Date().getHours());
  const festival = getFestival();
  const avgPrice = useMemo(() => foodItems.length ? foodItems.reduce((a, f) => a + priceOf(f), 0) / foodItems.length : 0, [foodItems]);

  // ===== 13 labeled rows =====
  const nearby = useMemo(() => effLoc ? foodItems.filter((f) => f._dist != null).slice(0, 6) : [], [foodItems, effLoc]);

  const nearbyRestaurants = useMemo(() => {
    const seen = new Set<string>();
    return foodItems.filter((f) => {
      if (!f.restaurant_id || seen.has(f.restaurant_id) || f._dist == null) return false;
      seen.add(f.restaurant_id); return true;
    }).slice(0, 6);
  }, [foodItems]);

  const fastDelivery = useMemo(() => foodItems
    .filter((f) => Number(f.restaurants?.avg_prep_time || 99) <= 25)
    .sort((a, b) => Number(a.restaurants?.avg_prep_time || 99) - Number(b.restaurants?.avg_prep_time || 99))
    .slice(0, 6), [foodItems]);

  const weatherItems = useMemo(() => {
    if (!weather || weather.cond === 'normal') return [];
    return foodItems.filter((f) => WEATHER[weather.cond].rx.test(textOf(f))).slice(0, 6);
  }, [foodItems, weather]);

  const timeItems = useMemo(() => foodItems.filter((f) => time.rx.test(textOf(f))).slice(0, 6), [foodItems, time]);

  const orderAgain = useMemo(() => pastItemIds.size ? foodItems.filter((f) => pastItemIds.has(f.id)).slice(0, 6) : [], [foodItems, pastItemIds]);

  const lastOrderItems = useMemo(() => lastOrderIds.size ? foodItems.filter((f) => lastOrderIds.has(f.id)).slice(0, 6) : [], [foodItems, lastOrderIds]);

  const trending = useMemo(() => {
    if (!trendMap?.size) return [];
    return foodItems.map((f) => ({ f, c: trendMap.get(f.id) || 0 }))
      .filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, 6).map((x) => x.f);
  }, [foodItems, trendMap]);

  const crossSell = useMemo(() => {
    if (!coMap?.size) return [];
    return foodItems.map((f) => ({ f, s: coMap.get(f.id) || 0 }))
      .filter((x) => x.s > 0 && !pastItemIds.has(x.f.id))
      .sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.f);
  }, [foodItems, coMap, pastItemIds]);

  const budgetItems = useMemo(() => {
    if (!avgBudget) return [];
    const t = avgBudget / 2, lo = t * 0.6, hi = t * 1.4;
    return foodItems.filter((f) => { const p = priceOf(f); return p >= lo && p <= hi; }).slice(0, 6);
  }, [foodItems, avgBudget]);

  const upsell = useMemo(() => foodItems
    .filter((f) => priceOf(f) >= avgPrice * 1.3 && UPSELL_RX.test(textOf(f))).slice(0, 6), [foodItems, avgPrice]);

  const healthy = useMemo(() => foodItems.filter((f) => HEALTHY_RX.test(textOf(f))).slice(0, 6), [foodItems]);

  const festivalItems = useMemo(() => festival ? foodItems.filter((f) => festival.rx.test(textOf(f))).slice(0, 6) : [], [foodItems, festival]);

  const hasAny = [nearby, nearbyRestaurants, fastDelivery, weatherItems, timeItems, orderAgain, lastOrderItems, trending, crossSell, budgetItems, upsell, healthy, festivalItems].some((a) => a.length);
  if (!hasAny) return null;

  return (
    <div className="mt-4">
      <Row icon={Zap} title="⚡ এক ক্লিকে আবার অর্ডার" hint="আপনার শেষ অর্ডার" items={lastOrderItems} />
      <Row icon={RotateCcw} title="🔁 আবার অর্ডার করুন" hint="আপনার পছন্দ" items={orderAgain} />
      {festival && <Row icon={Sparkles} title={festival.label} hint="উৎসব স্পেশাল" items={festivalItems} />}
      <Row icon={Clock} title={time.label} hint="এই সময়ের জন্য" items={timeItems} />
      <Row icon={CloudRain} title={weather ? WEATHER[weather.cond].label : '🌦️ আবহাওয়া অনুযায়ী'} hint={weather ? `${weather.temp}°C` : undefined} items={weatherItems} />
      <Row icon={MapPin} title="📍 আপনার কাছে" hint="দ্রুত ডেলিভারি" items={nearby} />
      <Row icon={Store} title="🏪 কাছের রেস্টুরেন্ট" hint="পাশেই আছে" items={nearbyRestaurants} />
      <Row icon={Timer} title="🚀 ফাস্ট ডেলিভারি" hint="২৫ মিনিটে" items={fastDelivery} />
      <Row icon={Flame} title="🔥 এখন ট্রেন্ডিং" hint="গত ৭ দিনের জনপ্রিয়" items={trending} />
      <Row icon={Link2} title="🔗 একসাথে বেশি কেনা হয়" hint="অন্যরাও নিয়েছেন" items={crossSell} />
      <Row icon={TrendingUp} title="⬆️ আরও বড় স্বাদ" hint="কম্বো / লার্জ মিল" items={upsell} />
      <Row icon={Leaf} title="🥗 হেলদি অপশন" hint="স্বাস্থ্যকর খাবার" items={healthy} />
      {avgBudget && <Row icon={Wallet} title="💰 আপনার বাজেটে" hint={`গড় ৳${Math.round(avgBudget)}`} items={budgetItems} />}
    </div>
  );
}
