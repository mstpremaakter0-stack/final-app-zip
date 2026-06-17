import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { usePublicRestaurantBySlug, usePublicOnlineMenu, useRestaurantStats, haversineKm } from '@/hooks/useOnlineDelivery';
import { useInfiniteList } from '@/hooks/useInfiniteList';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ArrowLeft, Plus, Minus, ShoppingCart, Search, Star, MoreHorizontal, Phone, Share2, Info, Flag, X, Calendar, Users } from 'lucide-react';
import { toast } from 'sonner';
import { isFavorite, toggleFavorite } from '@/lib/customerFavorites';
import { loadExtras, saveExtras, newGroupCode, type OnlineMode } from '@/lib/customerCartExtras';
import WishlistButton from '@/components/online/WishlistButton';
import OnlineRestaurantPromos from '@/components/online/OnlineRestaurantPromos';
import { SmartImage } from '@/components/SmartImage';
import { useBestSellers, usePeopleAlsoOrdered } from '@/hooks/useRecommendations';
import { useRestaurantOnlineReviews, useRestaurantRatingSummary } from '@/hooks/useOnlineReviews';
import { RestaurantTrackingLoader } from '@/components/RestaurantTrackingLoader';
import { trackAddToCart, trackViewContent } from '@/lib/trackingEvents';

export interface CartItem {
  menu_item_id: string;
  name: string;
  unit_price: number;
  qty: number;
}

const CART_KEY = 'online_cart';
export const loadCart = (): { restaurantId?: string; items: CartItem[] } => {
  try { return JSON.parse(localStorage.getItem(CART_KEY) || '{"items":[]}'); } catch { return { items: [] }; }
};
export const saveCart = (c: { restaurantId?: string; items: CartItem[] }) => {
  localStorage.setItem(CART_KEY, JSON.stringify(c));
};

type Mode = OnlineMode;
type SubTab = 'menu' | 'reviews' | 'info';

export default function OnlineRestaurant() {
  const { slug } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: restaurant, isLoading } = usePublicRestaurantBySlug(slug);
  const { data: menu = [] } = usePublicOnlineMenu(restaurant?.id);
  const { data: stats } = useRestaurantStats(restaurant?.id);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mode, setMode] = useState<Mode>(() => loadExtras().mode);
  const [subTab, setSubTab] = useState<SubTab>('menu');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [fav, setFav] = useState(false);
  const [preorderOpen, setPreorderOpen] = useState(false);
  const [preorderDate, setPreorderDate] = useState('');
  const [preorderTime, setPreorderTime] = useState('');
  const [preorderMode, setPreorderMode] = useState<Mode>('delivery');
  const [groupCode, setGroupCodeState] = useState<string | null>(() => loadExtras().groupCode || null);
  const [pickupKm, setPickupKm] = useState<number | null>(null);

  // Geolocation for pickup distance
  useEffect(() => {
    const lat = Number(restaurant?.latitude);
    const lng = Number(restaurant?.longitude);
    if (!lat || !lng || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const km = haversineKm(pos.coords.latitude, pos.coords.longitude, lat, lng);
        setPickupKm(Math.round(km * 10) / 10);
      },
      () => {},
      { timeout: 8000, maximumAge: 5 * 60_000 },
    );
  }, [restaurant?.latitude, restaurant?.longitude]);

  // Sync mode → extras
  useEffect(() => { saveExtras({ mode, scheduledFor: null }); }, [mode]);

  // Read favorite + handle ?group= invite link
  useEffect(() => {
    if (!slug) return;
    setFav(isFavorite(slug));
    const incomingGroup = params.get('group');
    if (incomingGroup) {
      saveExtras({ groupCode: incomingGroup });
      setGroupCodeState(incomingGroup);
      toast.success(`গ্রুপ অর্ডারে যোগ দিলেন · ${incomingGroup}`);
      params.delete('group');
      setParams(params, { replace: true });
    }
  }, [slug]);

  useEffect(() => {
    if (!restaurant?.id) return;
    const c = loadCart();
    setCart(c.restaurantId === restaurant.id ? c.items : []);
  }, [restaurant?.id]);

  // Polling replaces realtime: refresh menu + restaurant snapshot every 60s while visible
  useEffect(() => {
    if (!restaurant?.id) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      qc.invalidateQueries({ queryKey: ['public-online-menu', restaurant.id] });
      qc.invalidateQueries({ queryKey: ['public-online-restaurant', slug] });
    };
    const id = setInterval(tick, 60_000 + Math.random() * 5_000);
    const onVis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [restaurant?.id, slug, qc]);

  // Fire ViewContent once when the restaurant page is viewed
  const viewFiredRef = useRef<string>('');
  useEffect(() => {
    if (!restaurant?.id) return;
    if (viewFiredRef.current === restaurant.id) return;
    viewFiredRef.current = restaurant.id;
    // small delay so per-restaurant pixel scripts attach first
    const t = setTimeout(() => {
      try {
        trackViewContent(
          (restaurant as any)?.fb_pixel_id ?? null,
          (restaurant as any)?.ga_measurement_id ?? null,
          { name: restaurant.name, itemId: restaurant.id, restaurantId: restaurant.id },
        );
      } catch { /* swallow */ }
    }, 900);
    return () => clearTimeout(t);
  }, [restaurant?.id]);


  const updateQty = (item: any, delta: number) => {
    setCart((prev) => {
      const idx = prev.findIndex((p) => p.menu_item_id === item.id);
      const price = Number(item.online_price ?? item.price);
      const next = [...prev];
      if (idx === -1 && delta > 0) {
        next.push({ menu_item_id: item.id, name: item.name_bn || item.name, unit_price: price, qty: 1 });
      } else if (idx >= 0) {
        const q = next[idx].qty + delta;
        if (q <= 0) next.splice(idx, 1);
        else next[idx] = { ...next[idx], qty: q };
      }
      saveCart({ restaurantId: restaurant?.id, items: next });
      if (delta > 0) {
        try {
          trackAddToCart(
            (restaurant as any)?.fb_pixel_id ?? null,
            (restaurant as any)?.ga_measurement_id ?? null,
            { name: item.name_bn || item.name, price, quantity: 1, itemId: item.id, restaurantId: restaurant?.id },
          );
        } catch { /* swallow */ }
      }
      return next;
    });
  };

  const qtyOf = (id: string) => cart.find((c) => c.menu_item_id === id)?.qty || 0;

  const filteredMenu = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return menu;
    return (menu as any[]).filter((m) =>
      `${m.name || ''} ${m.name_bn || ''} ${m.category || ''}`.toLowerCase().includes(q)
    );
  }, [menu, searchQ]);

  const categories = useMemo(() => {
    const groups: Record<string, any[]> = {};
    (filteredMenu as any[]).forEach((m: any) => { (groups[m.category || 'মেন্যু'] ??= []).push(m); });
    return groups;
  }, [filteredMenu]);

  // Best sellers (data-driven, falls back to top-priced if no orders yet)
  const { data: bestIds = [] } = useBestSellers(restaurant?.id, 5);
  const cartItemIds = useMemo(() => cart.map((c) => c.menu_item_id), [cart]);
  const { data: alsoOrderedIds = [] } = usePeopleAlsoOrdered(restaurant?.id, cartItemIds, 6);
  const { data: ratingSummary } = useRestaurantRatingSummary(restaurant?.id);

  const topPicks = useMemo(() => {
    if (bestIds.length > 0) {
      const byId = new Map((menu as any[]).map((m: any) => [m.id, m]));
      const real = bestIds.map((b) => byId.get(b.id)).filter(Boolean);
      if (real.length > 0) return real;
    }
    return [...menu]
      .sort((a: any, b: any) => Number(b.online_price ?? b.price) - Number(a.online_price ?? a.price))
      .slice(0, 3);
  }, [menu, bestIds]);
  const bestSellerIds = useMemo(() => new Set(bestIds.map((b) => b.id)), [bestIds]);

  const alsoOrderedItems = useMemo(() => {
    const byId = new Map((menu as any[]).map((m: any) => [m.id, m]));
    return alsoOrderedIds.map((a) => byId.get(a.id)).filter(Boolean);
  }, [menu, alsoOrderedIds]);

  const subtotal = cart.reduce((s, c) => s + c.unit_price * c.qty, 0);
  const minOrder = Number(restaurant?.online_min_order_amount || 0);

  if (isLoading) return <p className="p-8 text-center">লোড হচ্ছে...</p>;
  if (!restaurant) return (
    <div className="p-8 text-center space-y-3">
      <p>রেস্তোরাঁ পাওয়া যায়নি বা অনলাইন অর্ডার বন্ধ।</p>
      <Button asChild><Link to="/order">← সব রেস্তোরাঁ</Link></Button>
    </div>
  );

  const banner = restaurant.online_cover_image || restaurant.banner_url || restaurant.logo_url;

  return (
    <div className="min-h-screen bg-gray-50 max-w-md mx-auto pb-28 relative">
      <RestaurantTrackingLoader restaurantId={restaurant?.id} />
      {/* Orange banner with floating top bar */}
      <div className="relative bg-gradient-to-br from-orange-400 via-orange-500 to-red-500 h-44">
        {banner && (
          <SmartImage src={banner} alt="" preset="banner" priority noPlaceholder className="absolute inset-0 w-full h-full object-cover opacity-50" />
        )}
        <div className="absolute inset-x-0 top-0 px-3 pt-3 flex items-center gap-2 z-10">
          <button onClick={() => nav(-1)} aria-label="back" className="w-9 h-9 rounded-full bg-black/30 backdrop-blur flex items-center justify-center text-white">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <button
            onClick={() => setShowSearch((v) => !v)}
            aria-label="search"
            className="w-9 h-9 rounded-full bg-black/30 backdrop-blur flex items-center justify-center text-white"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            onClick={() => { if (!slug) return; const next = toggleFavorite(slug); setFav(next); toast.success(next ? '★ ফেভারিটে যোগ হলো' : 'ফেভারিট সরানো হলো'); }}
            aria-label="favorite"
            className="w-9 h-9 rounded-full bg-black/30 backdrop-blur flex items-center justify-center text-white"
          >
            <Star className={`h-4 w-4 ${fav ? 'fill-yellow-400 text-yellow-400' : ''}`} />
          </button>
          <button
            onClick={() => { setPreorderMode(mode); setPreorderOpen(true); }}
            className="px-3 h-9 rounded-full bg-white/90 text-gray-900 text-xs font-bold"
          >
            প্রি-অর্ডার
          </button>
          <button
            onClick={async () => {
              let code = groupCode;
              if (!code) { code = newGroupCode(); saveExtras({ groupCode: code }); setGroupCodeState(code); }
              const url = `${window.location.origin}/order/r/${slug}?group=${code}`;
              try {
                if (navigator.share) await navigator.share({ title: `${restaurant.name} · গ্রুপ অর্ডার`, text: `গ্রুপ কোড: ${code}`, url });
                else { await navigator.clipboard.writeText(url); toast.success(`গ্রুপ লিংক কপি · ${code}`); }
              } catch { /* user cancelled */ }
            }}
            className={`px-3 h-9 rounded-full text-xs font-bold ${groupCode ? 'bg-yellow-400 text-gray-900' : 'bg-white/90 text-gray-900'}`}
          >
            <Users className="inline h-3 w-3 mr-1" />{groupCode ? `গ্রুপ ${groupCode}` : 'গ্রুপ'}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="more" className="w-9 h-9 rounded-full bg-black/30 backdrop-blur flex items-center justify-center text-white">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 bg-popover z-50">
              {restaurant.phone && (
                <DropdownMenuItem asChild>
                  <a href={`tel:${restaurant.phone}`}><Phone className="h-4 w-4 mr-2" />কল করুন</a>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={async () => { const url = window.location.href; try { if (navigator.share) await navigator.share({ title: restaurant.name, url }); else { await navigator.clipboard.writeText(url); toast.success('লিংক কপি হয়েছে'); } } catch {} }}>
                <Share2 className="h-4 w-4 mr-2" />শেয়ার
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSubTab('info')}>
                <Info className="h-4 w-4 mr-2" />রেস্তোরাঁ বিস্তারিত
              </DropdownMenuItem>
              {groupCode && (
                <DropdownMenuItem onClick={() => { saveExtras({ groupCode: null }); setGroupCodeState(null); toast.success('গ্রুপ অর্ডার বাতিল'); }}>
                  <X className="h-4 w-4 mr-2" />গ্রুপ ছেড়ে দিন
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href={`mailto:support@flavor.app?subject=Report · ${encodeURIComponent(restaurant.name)}`}>
                  <Flag className="h-4 w-4 mr-2" />সমস্যা রিপোর্ট
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {showSearch && (
          <div className="absolute inset-x-0 top-14 px-3 z-20">
            <div className="bg-white rounded-full shadow-md flex items-center gap-2 px-3 h-10">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input
                autoFocus
                placeholder="খাবার খুঁজুন..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                className="border-0 focus-visible:ring-0 h-8 px-0 text-sm"
              />
              {searchQ && (
                <button onClick={() => setSearchQ('')} aria-label="clear"><X className="h-4 w-4 text-muted-foreground" /></button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Restaurant info card overlapping banner */}
      <div className="px-3 -mt-16 relative z-10">
        <Card className="border-0 shadow-md rounded-2xl overflow-hidden">
          <CardContent className="p-3">
            <div className="flex gap-3">
              <div className="w-16 h-16 rounded-xl bg-muted overflow-hidden shrink-0">
                {restaurant.logo_url ? (
                  <SmartImage src={restaurant.logo_url} alt={restaurant.name} preset="thumb" className="w-full h-full object-cover" />
                ) : <div className="w-full h-full flex items-center justify-center text-3xl">🍴</div>}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded">ডাইন-ইন</span>
                  <h1 className="font-extrabold truncate text-base">{restaurant.name}</h1>
                </div>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                  <div>
                    <p>রেটিং</p>
                    <p className="text-orange-600 font-bold flex items-center gap-0.5">
                      <Star className="h-3 w-3 fill-orange-500" />
                      {stats && stats.review_count > 0 ? `${stats.rating} (${stats.review_count})` : 'নতুন'} ›
                    </p>
                  </div>
                  <div>
                    <p>মাসিক বিক্রয়</p>
                    <p className="text-foreground font-bold">
                      {stats && stats.monthly_sales > 0
                        ? (stats.monthly_sales >= 100 ? '100+' : `${stats.monthly_sales}`)
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p>ডেলিভারি</p>
                    <p className="text-foreground font-bold">
                      {stats && stats.avg_delivery_min > 0 ? `~${stats.avg_delivery_min} মিনিট` : '—'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Mode toggle */}
            <div className="mt-3 relative bg-orange-50 rounded-full p-1 flex">
              <button
                onClick={() => setMode('delivery')}
                className={`relative z-10 flex-1 h-9 rounded-full text-sm font-bold transition ${mode === 'delivery' ? 'bg-yellow-400 text-gray-900 shadow' : 'text-gray-600'}`}
              >
                বাহিরে পাঠাও
              </button>
              <button
                onClick={() => setMode('pickup')}
                className={`relative z-10 flex-1 h-9 rounded-full text-sm font-bold transition ${mode === 'pickup' ? 'bg-yellow-400 text-gray-900 shadow' : 'text-gray-600'}`}
              >
                পিকআপ <span className="text-[10px] font-normal">
                  {pickupKm != null ? `দূরত্ব ${pickupKm}km` : 'দূরত্ব —'}
                </span>
              </button>
            </div>


            {/* Coupon strip */}
            <div className="mt-3 flex items-center gap-2 overflow-x-auto scrollbar-hide">
              <div className="shrink-0 border border-red-300 rounded px-2 py-1 text-[10px] text-red-600 bg-red-50 font-bold">
                কুপন | ৳13 (৳38+ অর্ডারে)
              </div>
              <div className="shrink-0 bg-red-500 text-white rounded px-2 py-1 text-[10px] font-bold flex items-center gap-1">
                <span>৳1</span><span>নাও</span>
              </div>
              <div className="shrink-0 text-[10px] text-muted-foreground">28-1 · 38-2 · 80-6 · 100-8</div>
            </div>

            {restaurant.tagline && (
              <p className="mt-2 text-[11px] text-muted-foreground">{restaurant.tagline}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sub-tabs */}
      <div className="px-4 mt-4 flex items-end gap-6 border-b border-border bg-gray-50 sticky top-0 z-20">
        {[
          { id: 'menu' as SubTab, label: 'মেন্যু' },
          { id: 'reviews' as SubTab, label: `রিভিউ ${ratingSummary?.count ?? 0}` },
          { id: 'info' as SubTab, label: 'বিস্তারিত' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={`pb-2 text-sm font-bold relative ${subTab === t.id ? 'text-gray-900' : 'text-gray-500'}`}
          >
            {t.label}
            {subTab === t.id && <span className="absolute -bottom-px left-1/2 -translate-x-1/2 w-6 h-1 bg-yellow-400 rounded-full" />}
          </button>
        ))}
      </div>

      {subTab === 'menu' && (
        <div className="px-3">
          <OnlineRestaurantPromos
            restaurantId={restaurant.id}
            menu={menu as any[]}
            bestSellerIds={bestSellerIds}
            sections={(restaurant as any)?.online_promo_sections}
            onAddItem={(m) => updateQty(m, +1)}
            onAddCombo={(c) => {
              const fakeItem = {
                id: `combo-${c.id}`,
                name: `🍱 ${c.name}`,
                name_bn: `🍱 ${c.name}`,
                online_price: c.special_price,
                price: c.special_price,
              };
              updateQty(fakeItem, +1);
              toast.success(`কম্বো যোগ হয়েছে · ${c.name}`);
            }}
          />
          <MenuWithSidebar
            categories={categories}
            topPicks={topPicks}
            qtyOf={qtyOf}
            updateQty={updateQty}
            restaurantId={restaurant.id}
            bestSellerIds={bestSellerIds}
            alsoOrderedItems={alsoOrderedItems}
          />
        </div>
      )}

      {subTab === 'reviews' && <ReviewsTab restaurantId={restaurant.id} summary={ratingSummary} />}

      {subTab === 'info' && (
        <div className="px-4 py-4 space-y-3 text-sm">
          <div><p className="text-muted-foreground text-xs">ঠিকানা</p><p className="font-medium">{restaurant.address || '—'}</p></div>
          <div><p className="text-muted-foreground text-xs">ফোন</p><p className="font-medium">{restaurant.phone || '—'}</p></div>
          <div><p className="text-muted-foreground text-xs">সর্বনিম্ন অর্ডার</p><p className="font-medium">৳{minOrder}</p></div>
          <div><p className="text-muted-foreground text-xs">ডেলিভারি ফি</p><p className="font-medium">৳{restaurant.online_delivery_fee_per_km || 0}/km</p></div>
        </div>
      )}

      {/* Sticky cart bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white border-t shadow-2xl p-3 z-30">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-12 h-12 rounded-full bg-yellow-400 flex items-center justify-center shadow-lg">
                  <ShoppingCart className="h-5 w-5 text-gray-900" />
                </div>
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center">
                  {cart.reduce((s, c) => s + c.qty, 0)}
                </span>
              </div>
              <div>
                <p className="text-red-500 font-extrabold text-lg leading-none">৳{subtotal}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">ডেলিভারি ৳{restaurant.online_delivery_fee_per_km || 0}/km</p>
              </div>
            </div>
            {subtotal < minOrder ? (
              <Button disabled className="bg-gray-300 text-gray-600 rounded-full">
                আরও ৳{minOrder - subtotal} দরকার
              </Button>
            ) : (
              <Button onClick={() => nav('/order/checkout')} className="bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-extrabold rounded-full px-6">
                চেকআউট
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Pre-order dialog */}
      <Dialog open={preorderOpen} onOpenChange={setPreorderOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Calendar className="h-4 w-4" /> প্রি-অর্ডার সময় নির্ধারণ</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                onClick={() => setPreorderMode('delivery')}
                className={`flex-1 h-10 rounded-full text-sm font-bold ${preorderMode === 'delivery' ? 'bg-yellow-400 text-gray-900' : 'bg-muted text-muted-foreground'}`}
              >
                ডেলিভারি
              </button>
              <button
                onClick={() => setPreorderMode('pickup')}
                className={`flex-1 h-10 rounded-full text-sm font-bold ${preorderMode === 'pickup' ? 'bg-yellow-400 text-gray-900' : 'bg-muted text-muted-foreground'}`}
              >
                পিকআপ
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground">তারিখ</label>
                <Input type="date" value={preorderDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setPreorderDate(e.target.value)} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">সময়</label>
                <Input type="time" value={preorderTime} onChange={(e) => setPreorderTime(e.target.value)} />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              নির্ধারিত সময়ে রেস্টুরেন্ট আপনার জন্য খাবার প্রস্তুত করে রাখবে।
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreorderOpen(false)}>বাতিল</Button>
            <Button
              className="bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-bold"
              onClick={() => {
                if (!preorderDate || !preorderTime) { toast.error('তারিখ ও সময় নির্বাচন করুন'); return; }
                const iso = new Date(`${preorderDate}T${preorderTime}`).toISOString();
                if (new Date(iso).getTime() < Date.now() + 15 * 60 * 1000) {
                  toast.error('কমপক্ষে ১৫ মিনিট পরের সময় দিন');
                  return;
                }
                setMode(preorderMode);
                saveExtras({ mode: preorderMode, scheduledFor: iso });
                setPreorderOpen(false);
                toast.success('প্রি-অর্ডার সময় সংরক্ষিত — কার্ট পূরণ করে চেকআউট করুন');
              }}
            >
              কনফার্ম
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MenuWithSidebar({
  categories,
  topPicks,
  qtyOf,
  updateQty,
  restaurantId,
  bestSellerIds,
  alsoOrderedItems,
}: {
  categories: Record<string, any[]>;
  topPicks: any[];
  qtyOf: (id: string) => number;
  updateQty: (item: any, delta: number) => void;
  restaurantId: string;
  bestSellerIds: Set<string>;
  alsoOrderedItems: any[];
}) {
  const catNames = Object.keys(categories);
  const [active, setActive] = useState<string>(catNames[0] || '');
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const sideRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const isProgrammaticScroll = useRef(false);

  // Progressive category rendering (infinite scroll): keep DOM light on big menus
  const cats = useInfiniteList<string>(catNames, { pageSize: 3, initialPages: 1 });
  const visibleCatNames = cats.visible;
  const visibleCatSet = useMemo(() => new Set(visibleCatNames), [visibleCatNames]);

  useEffect(() => {
    if (!active && catNames[0]) setActive(catNames[0]);
  }, [catNames, active]);


  // Right pane scroll -> update active category
  useEffect(() => {
    const el = rightRef.current;
    if (!el) return;
    const onScroll = () => {
      if (isProgrammaticScroll.current) return;
      const top = el.scrollTop + 8;
      let current = catNames[0];
      for (const name of catNames) {
        const sec = sectionRefs.current[name];
        if (sec && sec.offsetTop - el.offsetTop <= top) current = name;
      }
      if (current && current !== active) setActive(current);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [catNames, active]);

  const jumpTo = (name: string) => {
    setActive(name);
    // If target category isn't yet rendered (progressive list), expand fully then scroll on next paint
    if (!visibleCatSet.has(name) && cats.hasMore) {
      // Force-expand by triggering enough page bumps via observer fallback: simplest is rAF retry
      const idx = catNames.indexOf(name);
      // Reveal up to the target category
      // useInfiniteList exposes only sentinel-based growth; here we directly scroll after timeout to allow render
      // (sentinel will keep loading more on scroll anyway)
      requestAnimationFrame(() => {
        // best-effort: try scrolling once items mount
        setTimeout(() => {
          const sec = sectionRefs.current[name];
          const el = rightRef.current;
          if (sec && el) {
            isProgrammaticScroll.current = true;
            el.scrollTo({ top: sec.offsetTop - el.offsetTop, behavior: 'smooth' });
            setTimeout(() => { isProgrammaticScroll.current = false; }, 600);
          }
        }, idx * 50);
      });
      return;
    }
    const sec = sectionRefs.current[name];
    const el = rightRef.current;
    if (sec && el) {
      isProgrammaticScroll.current = true;
      el.scrollTo({ top: sec.offsetTop - el.offsetTop, behavior: 'smooth' });
      setTimeout(() => { isProgrammaticScroll.current = false; }, 600);
    }
  };


  if (catNames.length === 0) {
    return (
      <Card className="m-3"><CardContent className="p-8 text-center text-muted-foreground">এখনো কোনো আইটেম অনলাইনে উপলব্ধ নেই</CardContent></Card>
    );
  }

  return (
    <div className="flex mt-2 h-[calc(100vh-260px)] min-h-[420px]">
      {/* Left sidebar */}
      <div ref={sideRef} className="w-20 shrink-0 bg-gray-100 overflow-y-auto scrollbar-hide">
        {catNames.map((name) => {
          const isActive = name === active;
          return (
            <button
              key={name}
              onClick={() => jumpTo(name)}
              className={`w-full px-1.5 py-3 text-[11px] font-bold leading-tight relative text-center ${
                isActive ? 'bg-white text-gray-900' : 'text-gray-600'
              }`}
            >
              {isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-yellow-400 rounded-r" />}
              <span className="block break-words">{name}</span>
            </button>
          );
        })}
      </div>

      {/* Right scrollable list */}
      <div ref={rightRef} className="flex-1 overflow-y-auto bg-white px-2.5 py-2 space-y-4">
        {/* Top picks at top */}
        {topPicks.length > 0 && (
          <div className="rounded-2xl bg-gradient-to-br from-red-500 to-orange-500 p-3 text-white">
            <p className="font-extrabold text-base italic mb-2">🔥 Best Sellers</p>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
              {topPicks.map((it: any, i) => {
                const price = Number(it.online_price ?? it.price);
                const old = Number(it.price);
                const hasDiscount = it.online_price && Number(it.online_price) < Number(it.price);
                const q = qtyOf(it.id);
                return (
                  <div key={it.id} className="shrink-0 w-28 bg-white text-gray-900 rounded-xl overflow-hidden relative">
                    <div className="absolute top-1 left-1 bg-yellow-400 text-gray-900 text-[9px] font-extrabold px-1.5 py-0.5 rounded z-10">TOP {i + 1}</div>
                    <div className="w-full h-20 bg-muted">
                      {(it.online_image || it.image) && <SmartImage src={it.online_image || it.image} alt="" preset="thumb" className="w-full h-full object-cover" />}
                    </div>
                    <div className="p-1.5">
                      <p className="text-[11px] font-bold line-clamp-2 leading-tight h-8">{it.name_bn || it.name}</p>
                      <div className="flex items-end justify-between mt-1">
                        <div>
                          <p className="text-red-500 font-extrabold text-xs leading-none">৳{price}</p>
                          {hasDiscount && <p className="text-[9px] text-muted-foreground line-through">৳{old}</p>}
                        </div>
                        <button onClick={() => updateQty(it, 1)} className="w-6 h-6 rounded-full bg-yellow-400 text-gray-900 flex items-center justify-center shadow active:scale-95">
                          {q > 0 ? <span className="text-[10px] font-bold">{q}</span> : <Plus className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {alsoOrderedItems.length > 0 && (
          <div className="rounded-2xl border border-yellow-300 bg-yellow-50 p-3">
            <p className="font-extrabold text-sm mb-2 text-gray-900">👥 People also ordered</p>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
              {alsoOrderedItems.map((it: any) => {
                const price = Number(it.online_price ?? it.price);
                const q = qtyOf(it.id);
                return (
                  <div key={it.id} className="shrink-0 w-24 bg-white rounded-xl overflow-hidden relative">
                    <div className="w-full h-16 bg-muted">
                      {(it.online_image || it.image) && <SmartImage src={it.online_image || it.image} alt="" preset="thumb" className="w-full h-full object-cover" />}
                    </div>
                    <div className="p-1.5">
                      <p className="text-[10px] font-bold line-clamp-2 leading-tight h-7">{it.name_bn || it.name}</p>
                      <div className="flex items-end justify-between mt-1">
                        <p className="text-red-500 font-extrabold text-[11px] leading-none">৳{price}</p>
                        <button onClick={() => updateQty(it, 1)} className="w-5 h-5 rounded-full bg-yellow-400 text-gray-900 flex items-center justify-center shadow active:scale-95">
                          {q > 0 ? <span className="text-[9px] font-bold">{q}</span> : <Plus className="h-3 w-3" />}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {visibleCatNames.map((name) => {
          const items = categories[name];
          return (
            <section
              key={name}
              ref={(el) => { sectionRefs.current[name] = el; }}
              className="scroll-mt-2"
            >
              <h2 className="font-bold text-sm py-1.5 sticky top-0 bg-white z-10 flex items-center gap-2">
                <span className="w-1 h-4 bg-yellow-400 rounded" /> {name}
                <span className="text-[10px] text-muted-foreground font-normal">({items.length})</span>
              </h2>
              <div className="space-y-2">
                {items.map((it: any) => {
                  const price = Number(it.online_price ?? it.price);
                  const old = Number(it.price);
                  const hasDiscount = it.online_price && Number(it.online_price) < Number(it.price);
                  const q = qtyOf(it.id);
                  const isBest = bestSellerIds.has(it.id);
                  return (
                    <div key={it.id} className="flex gap-2.5 py-2 border-b border-gray-100 last:border-0">
                      <div className="w-20 h-20 rounded-lg bg-muted overflow-hidden shrink-0 relative">
                        {(it.online_image || it.image) ? (
                          <SmartImage src={it.online_image || it.image} alt="" preset="card" className="w-full h-full object-cover" />
                        ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍽️</div>}
                        <div className="absolute top-0.5 right-0.5">
                          <WishlistButton menuItemId={it.id} restaurantId={restaurantId} />
                        </div>
                        {isBest && (
                          <div className="absolute bottom-0 left-0 right-0 bg-red-500 text-white text-[9px] font-extrabold text-center py-0.5">
                            🔥 Best Seller
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col">
                        <p className="font-bold text-sm leading-tight line-clamp-2">{it.name_bn || it.name}</p>
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{it.online_description || it.description}</p>
                        <div className="mt-auto flex items-end justify-between">
                          <div>
                            <p className="text-red-500 font-extrabold">৳{price}</p>
                            {hasDiscount && <p className="text-[10px] text-muted-foreground line-through">৳{old}</p>}
                          </div>
                          {q === 0 ? (
                            <button onClick={() => updateQty(it, 1)} className="w-7 h-7 rounded-full bg-yellow-400 text-gray-900 flex items-center justify-center shadow active:scale-95">
                              <Plus className="h-4 w-4" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button onClick={() => updateQty(it, -1)} className="w-7 h-7 rounded-full border border-yellow-400 text-gray-900 flex items-center justify-center">
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-5 text-center font-bold">{q}</span>
                              <button onClick={() => updateQty(it, 1)} className="w-7 h-7 rounded-full bg-yellow-400 text-gray-900 flex items-center justify-center shadow">
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        {cats.hasMore && (
          <div ref={cats.sentinelRef} className="py-6 text-center text-xs text-muted-foreground">
            আরও ক্যাটাগরি লোড হচ্ছে…
          </div>
        )}
        <div className="h-20" />
      </div>
    </div>
  );
}

function ReviewsTab({ restaurantId, summary }: { restaurantId: string; summary?: { count: number; avg: number } }) {
  const { data: reviews = [], isLoading } = useRestaurantOnlineReviews(restaurantId);
  if (isLoading) return <p className="p-6 text-center text-sm text-muted-foreground">লোড হচ্ছে...</p>;
  return (
    <div className="p-3 space-y-3">
      <div className="rounded-xl bg-yellow-50 border border-yellow-200 p-3 text-center">
        <p className="text-3xl font-black text-orange-600">{summary?.avg || 0}</p>
        <div className="flex justify-center gap-0.5 mt-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className={`h-4 w-4 ${i < Math.round(summary?.avg || 0) ? 'fill-orange-500 text-orange-500' : 'text-muted-foreground'}`} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground mt-1">{summary?.count || 0} টি রিভিউ</p>
      </div>
      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-6">এখনো কোনো রিভিউ নেই</p>
      ) : (
        reviews.map((r: any) => (
          <div key={r.id} className="border-b border-gray-100 pb-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold">{r.online_orders?.customer_name || 'Customer'}</p>
              <div className="flex gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`h-3 w-3 ${i < r.rating ? 'fill-orange-500 text-orange-500' : 'text-muted-foreground'}`} />
                ))}
              </div>
            </div>
            {r.comment && <p className="text-xs text-muted-foreground mt-1">"{r.comment}"</p>}
            <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(r.created_at).toLocaleDateString('bn-BD')}</p>
          </div>
        ))
      )}
    </div>
  );
}
