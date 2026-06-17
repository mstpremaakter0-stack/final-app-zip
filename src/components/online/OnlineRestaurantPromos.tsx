import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Flame, Package, TrendingUp, Sparkles, Clock } from 'lucide-react';
import { useActiveCombos } from '@/hooks/useCombos';
import { useActiveFlashSale } from '@/hooks/useFlashSales';

interface Props {
  restaurantId: string;
  menu: any[];
  bestSellerIds?: Set<string>;
  onAddItem?: (item: any) => void;
  onAddCombo?: (combo: any) => void;
  sections?: { flash?: boolean; combo?: boolean; hot?: boolean; trending?: boolean } | null;
}

export default function OnlineRestaurantPromos({ restaurantId, menu, bestSellerIds, onAddItem, onAddCombo, sections }: Props) {
  const showFlash = sections?.flash !== false;
  const showCombo = sections?.combo !== false;
  const showHot = sections?.hot !== false;
  const showTrending = sections?.trending !== false;

  const { data: combos = [] } = useActiveCombos(showCombo ? restaurantId : undefined);
  const { data: flash } = useActiveFlashSale(showFlash ? restaurantId : undefined);

  const hotItems = useMemo(() => (showHot ? (menu || []).filter((m: any) => m.is_hot_deal && m.is_available).slice(0, 8) : []), [menu, showHot]);
  const trendingItems = useMemo(() => {
    if (!showTrending || !bestSellerIds || bestSellerIds.size === 0) return [];
    return (menu || []).filter((m: any) => bestSellerIds.has(m.id)).slice(0, 8);
  }, [menu, bestSellerIds, showTrending]);

  if (!flash && !combos.length && !hotItems.length && !trendingItems.length) return null;

  const priceOf = (m: any) => Number(m.online_price ?? m.price);
  const imgOf = (m: any) => m.online_image || m.image;
  const nameOf = (m: any) => m.name_bn || m.name;

  const ItemTile = ({ m, badge, badgeColor = 'bg-primary' }: any) => (
    <button onClick={() => onAddItem?.(m)} className="shrink-0 w-32 text-left active:scale-95 transition">
      <Card className="border-0 shadow-sm rounded-2xl overflow-hidden">
        <div className="aspect-square bg-muted relative">
          {imgOf(m) ? (
            <img src={imgOf(m)} alt={nameOf(m)} className="w-full h-full object-cover" loading="lazy" />
          ) : <div className="w-full h-full flex items-center justify-center text-3xl">🍽️</div>}
          {badge && (
            <span className={`absolute top-1.5 left-1.5 text-[9px] font-bold text-white ${badgeColor} rounded px-1.5 py-0.5`}>
              {badge}
            </span>
          )}
        </div>
        <div className="p-2">
          <p className="text-[11px] font-bold truncate">{nameOf(m)}</p>
          <p className="text-[10px] text-primary font-semibold">৳{priceOf(m)}</p>
        </div>
      </Card>
    </button>
  );

  const Section = ({ icon: Icon, title, hint, children, color = 'text-primary' }: any) => (
    <div>
      <div className="flex items-center gap-2 mb-2 px-1">
        <Icon className={`h-4 w-4 ${color}`} />
        <h3 className="text-sm font-bold">{title}</h3>
        {hint && <span className="text-[10px] text-muted-foreground">· {hint}</span>}
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-2 -mx-1 px-1">{children}</div>
    </div>
  );

  return (
    <div className="space-y-4 my-4">
      {/* Flash Sale banner */}
      {flash && (
        <Card className="border-0 rounded-2xl bg-gradient-to-r from-red-500 to-orange-500 text-white shadow-md">
          <div className="p-3 flex items-center gap-3">
            <Flame className="h-7 w-7 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm truncate">⚡ {flash.title}</p>
              <p className="text-[11px] opacity-90 flex items-center gap-1">
                <Clock className="h-3 w-3" /> {flash.discount_percent}% ছাড় · সীমিত সময়
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Combo Deals */}
      {combos.length > 0 && (
        <Section icon={Package} title="🍱 কম্বো অফার" hint="একসাথে সাশ্রয়" color="text-purple-600">
          {combos.map((c: any) => (
            <button key={c.id} onClick={() => onAddCombo?.(c)} className="shrink-0 w-40 text-left active:scale-95 transition">
              <Card className="border-0 shadow-sm rounded-2xl overflow-hidden">
                <div className="aspect-[4/3] bg-muted relative">
                  {c.image ? (
                    <img src={c.image} alt={c.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : <div className="w-full h-full flex items-center justify-center text-3xl">🍱</div>}
                  <span className="absolute top-1.5 left-1.5 text-[9px] font-bold text-white bg-purple-600 rounded px-1.5 py-0.5">COMBO</span>
                </div>
                <div className="p-2">
                  <p className="text-[11px] font-bold truncate">{c.name}</p>
                  <p className="text-[10px] text-primary font-semibold">৳{c.special_price}</p>
                  {c.combo_items?.length > 0 && (
                    <p className="text-[9px] text-muted-foreground truncate">
                      {c.combo_items.map((i: any) => i.menu_item?.name).filter(Boolean).join(' + ')}
                    </p>
                  )}
                </div>
              </Card>
            </button>
          ))}
        </Section>
      )}

      {/* Hot Deals */}
      {hotItems.length > 0 && (
        <Section icon={Flame} title="🔥 হট ডিল" hint="চলতি জনপ্রিয়" color="text-red-500">
          {hotItems.map((m) => <ItemTile key={m.id} m={m} badge="HOT" badgeColor="bg-red-500" />)}
        </Section>
      )}

      {/* Trending */}
      {trendingItems.length > 0 && (
        <Section icon={TrendingUp} title="📈 ট্রেন্ডিং" hint="সবাই কিনছে" color="text-green-600">
          {trendingItems.map((m) => <ItemTile key={m.id} m={m} badge="TRENDING" badgeColor="bg-green-600" />)}
        </Section>
      )}

      {(flash || combos.length > 0) && (
        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <Sparkles className="h-3 w-3" /> অফার শেষ হওয়ার আগেই অর্ডার করুন
        </div>
      )}
    </div>
  );
}
