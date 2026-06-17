import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Package, TrendingUp, Sparkles, Clock } from 'lucide-react';
import { usePublicOnlineMenu } from '@/hooks/useOnlineDelivery';
import { useActiveCombos } from '@/hooks/useCombos';
import { usePeopleAlsoOrdered, useBestSellers } from '@/hooks/useRecommendations';
import type { CartItem } from '@/pages/online/OnlineRestaurant';

/** সময়ভিত্তিক keyword (no AI — pure rules) */
function getTimeKeys() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return { label: '☕ সকালের সাজেশন', keys: ['coffee','tea','breakfast','paratha','ডিম','নাস্তা','চা','কফি','রুটি'] };
  if (h >= 11 && h < 16) return { label: '🍛 দুপুরের সাজেশন', keys: ['rice','biryani','ভাত','বিরিয়ানি','মাংস','মাছ','lunch','কারি'] };
  if (h >= 16 && h < 19) return { label: '🍿 বিকেলের snacks', keys: ['snack','fuchka','চা','singara','নাস্তা','কফি','samosa'] };
  return { label: '🍔 রাতের সাজেশন', keys: ['burger','pizza','বার্গার','পিজা','fried','kebab','dinner','রোল'] };
}

interface Props {
  restaurantId: string;
  cart: CartItem[];
  onAdd: (item: { id: string; name: string; name_bn?: string; price: number; online_price?: number; image?: string | null; online_image?: string | null }) => void;
}

/**
 * Smart cart suggestions:
 * 1. Combo Recommendation — যদি কার্টে combo-এর অংশ থাকে, বাকিটা suggest
 * 2. Smart Upsell — সস্তা item-এর বদলে একই category-র বড় item
 * 3. Cross Sell — যারা এই item কিনেছে তারা আরও কী কিনেছে
 */
export default function SmartCartSuggestions({ restaurantId, cart, onAdd }: Props) {
  const { data: menu = [] } = usePublicOnlineMenu(restaurantId);
  const { data: combos = [] } = useActiveCombos(restaurantId);
  const cartIds = useMemo(() => cart.map((c) => c.menu_item_id), [cart]);
  const { data: alsoIds = [] } = usePeopleAlsoOrdered(restaurantId, cartIds, 6);
  const { data: bestIds = [] } = useBestSellers(restaurantId, 8);
  const timeCtx = useMemo(() => getTimeKeys(), []);

  const menuById = useMemo(() => new Map((menu as any[]).map((m) => [m.id, m])), [menu]);
  const priceOf = (m: any) => Number(m.online_price ?? m.price);
  const nameOf = (m: any) => m.name_bn || m.name;
  const imgOf = (m: any) => m.online_image || m.image;

  // 1. Combo recommendation — find combos where user has ≥1 item already
  const comboSuggestions = useMemo(() => {
    return (combos as any[])
      .map((c) => {
        const required = (c.combo_items || []).map((i: any) => i.menu_item_id);
        const have = required.filter((id: string) => cartIds.includes(id));
        const missing = required.filter((id: string) => !cartIds.includes(id));
        return { combo: c, have: have.length, total: required.length, missing };
      })
      .filter((x) => x.have >= 1 && x.missing.length > 0 && x.have < x.total)
      .sort((a, b) => b.have - a.have)
      .slice(0, 2);
  }, [combos, cartIds]);

  // 2. Upsell — for each cart item, find same-category item with price > 1.3×
  const upsells = useMemo(() => {
    const seen = new Set<string>();
    const out: { from: any; to: any }[] = [];
    for (const ci of cart) {
      const base = menuById.get(ci.menu_item_id);
      if (!base) continue;
      const bigger = (menu as any[])
        .filter((m) => m.id !== base.id && m.category === base.category && m.is_available && priceOf(m) >= ci.unit_price * 1.3)
        .sort((a, b) => priceOf(a) - priceOf(b))[0];
      if (bigger && !seen.has(bigger.id)) {
        seen.add(bigger.id);
        out.push({ from: base, to: bigger });
      }
      if (out.length >= 2) break;
    }
    return out;
  }, [cart, menu, menuById]);

  // 3. Cross sell — "people also ordered" (fallback: best sellers if no co-occurrence data)
  const crossSell = useMemo(() => {
    const fromAlso = alsoIds
      .map((a) => menuById.get(a.id))
      .filter((m: any) => m && !cartIds.includes(m.id));
    if (fromAlso.length > 0) return fromAlso.slice(0, 6);
    return bestIds
      .map((b) => menuById.get(b.id))
      .filter((m: any) => m && !cartIds.includes(m.id))
      .slice(0, 6);
  }, [alsoIds, bestIds, menuById, cartIds]);

  // 4. Time-based — menu items whose name/category matches current time-of-day keywords
  const timeBased = useMemo(() => {
    const k = timeCtx.keys.map((s) => s.toLowerCase());
    return (menu as any[])
      .filter((m: any) => m.is_available !== false && !cartIds.includes(m.id))
      .filter((m: any) => {
        const hay = `${m.name || ''} ${m.name_bn || ''} ${m.category || ''}`.toLowerCase();
        return k.some((kw) => hay.includes(kw));
      })
      .slice(0, 6);
  }, [menu, cartIds, timeCtx]);

  if (!comboSuggestions.length && !upsells.length && !crossSell.length && !timeBased.length) return null;

  return (
    <Card className="border-2 border-dashed border-primary/30 bg-primary/5">
      <div className="p-3 sm:p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold">স্মার্ট সাজেশন</h3>
          <span className="text-[10px] text-muted-foreground">· আপনার কার্টের জন্য</span>
        </div>

        {/* Combo nudge */}
        {comboSuggestions.length > 0 && (
          <div className="space-y-2">
            {comboSuggestions.map(({ combo, have, total, missing }) => (
              <div key={combo.id} className="rounded-xl bg-purple-50 border border-purple-200 p-2.5 flex items-center gap-2">
                <Package className="h-5 w-5 text-purple-600 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-[12px] font-bold truncate">🍱 {combo.name} কম্বো</p>
                  <p className="text-[10px] text-muted-foreground">
                    {have}/{total} আইটেম আছে · ৳{combo.special_price} মূল্যে পেতে আরও যোগ করুন
                  </p>
                </div>
                <Button
                  size="sm"
                  className="h-7 px-2 text-[11px] bg-purple-600 hover:bg-purple-700"
                  onClick={() => {
                    missing.forEach((id: string) => {
                      const m = menuById.get(id);
                      if (m) onAdd(m as any);
                    });
                  }}
                >
                  <Plus className="h-3 w-3 mr-0.5" /> বাকিটা
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Upsell */}
        {upsells.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold mb-1.5 text-muted-foreground">⬆️ আপগ্রেড করুন</p>
            <div className="space-y-1.5">
              {upsells.map(({ from, to }) => (
                <div key={to.id} className="rounded-xl bg-orange-50 border border-orange-200 p-2 flex items-center gap-2">
                  {imgOf(to) && <img src={imgOf(to)} alt={nameOf(to)} className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-bold truncate">{nameOf(to)}</p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {nameOf(from)} → বড় · মাত্র ৳{Math.max(0, priceOf(to) - priceOf(from))} অতিরিক্ত
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => onAdd(to)}>
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cross sell */}
        {crossSell.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold mb-1.5 text-muted-foreground flex items-center gap-1">
              <TrendingUp className="h-3 w-3" /> এগুলিও সবাই নেয়
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {crossSell.map((m: any) => (
                <button
                  key={m.id}
                  onClick={() => onAdd(m)}
                  className="shrink-0 w-24 text-left active:scale-95"
                >
                  <div className="aspect-square rounded-lg bg-muted overflow-hidden mb-1">
                    {imgOf(m) ? (
                      <img src={imgOf(m)} alt={nameOf(m)} className="w-full h-full object-cover" loading="lazy" />
                    ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍽️</div>}
                  </div>
                  <p className="text-[10px] font-bold truncate">{nameOf(m)}</p>
                  <p className="text-[10px] text-primary font-semibold">৳{priceOf(m)}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Time-based */}
        {timeBased.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold mb-1.5 text-muted-foreground flex items-center gap-1">
              <Clock className="h-3 w-3" /> {timeCtx.label}
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {timeBased.map((m: any) => (
                <button
                  key={m.id}
                  onClick={() => onAdd(m)}
                  className="shrink-0 w-24 text-left active:scale-95"
                >
                  <div className="aspect-square rounded-lg bg-muted overflow-hidden mb-1">
                    {imgOf(m) ? (
                      <img src={imgOf(m)} alt={nameOf(m)} className="w-full h-full object-cover" loading="lazy" />
                    ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍽️</div>}
                  </div>
                  <p className="text-[10px] font-bold truncate">{nameOf(m)}</p>
                  <p className="text-[10px] text-primary font-semibold">৳{priceOf(m)}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
