import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePublicOnlineRestaurants, haversineKm, useOrderStatuses, usePublicOnlineMenuItems } from '@/hooks/useOnlineDelivery';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Search, MapPin, Home, Ticket, ClipboardList, User, Star,
  Utensils, Coffee, ShoppingBasket, Apple, Pill, Cake, Pizza, Gift, Flower2,
  Download, Smartphone, Share2, X, Plus, Trash2, Wallet,
  Settings, MessageCircle, Heart, FileText, MessageSquare, HelpCircle, Headphones,
  UserPlus, Store, Bike, Award, Leaf, Gamepad2, LogOut, Shield,
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { SmartImage } from '@/components/SmartImage';
import { useInfiniteList } from '@/hooks/useInfiniteList';
import { useTrapBack } from '@/hooks/useTrapBack';
import { getRecentOrderCodes, removeRecentOrderCode } from '@/lib/customerOrderHistory';
import {
  getWallet, claimCoupon, setActiveCoupon, getActiveCoupon, getCheckin, performCheckIn, canCheckInToday,
} from '@/lib/customerCoupons';
import { getAddresses, saveAddress, deleteAddress, buildAddressString, type SavedAddress } from '@/lib/customerAddresses';
import { useCustomerAddresses, useSaveAddress, useDeleteAddress, useSetDefaultAddress, type CustomerAddress } from '@/hooks/useCustomerAddresses';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getCustomerAccount, clearCustomerAccount } from '@/lib/customerAccount';
import { useAuth } from '@/hooks/useAuth';
import SmartRecommendations from '@/components/online/SmartRecommendations';
import CategoryRecommendations from '@/components/online/CategoryRecommendations';
import YouMightLikeSection from '@/components/online/YouMightLikeSection';
import PersonalizedHomeFeed from '@/components/online/PersonalizedHomeFeed';
import SmartSearchBar from '@/components/online/SmartSearchBar';
import DiscoveryFeed from '@/components/online/DiscoveryFeed';
import { useCustomerAccount } from '@/hooks/useCustomerAccount';
import CustomerSignupModal from '@/components/customer/CustomerSignupModal';
import { MyDevicesDialog } from '@/components/online/MyDevicesDialog';
import CustomerSettingsSheet from '@/components/customer/CustomerSettingsSheet';
import { useEngagementSettings } from '@/hooks/useEngagement';
import { useMyOnlineOrders } from '@/hooks/useOnlineReviews';
import { useWishlist } from '@/hooks/useWishlist';
import { useCustomerCart } from '@/lib/customerCart';
import { CATEGORIES, CAT_ITEM_REGEX, STATUS_LABEL, hasCat, type Tab } from './shared';

type CouponDetail = {
  restaurant?: any;
  off: number;
  min: number;
  kind: 'restaurant' | 'pack';
  label?: string;
  count?: number;
  type?: 'flat' | 'percent';
  pct?: number;
  cap?: number | null;
  code?: string;
  restaurantId?: string | null;
};

export default function CouponsTab({ setTab, restaurants }: { setTab: (t: Tab) => void; restaurants: any[] }) {
  const { user } = useAuth();
  const navAuth = useNavigate();
  const [wallet, setWallet] = useState(getWallet());
  const [checkin, setCheckin] = useState(getCheckin());
  const [serverBalance, setServerBalance] = useState<number | null>(null);
  const [serverStreak, setServerStreak] = useState<number | null>(null);
  const [todayDone, setTodayDone] = useState(false);
  const [feedTab, setFeedTab] = useState<'popular' | 'offers'>('popular');
  const [detail, setDetail] = useState<CouponDetail | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkinCfg, setCheckinCfg] = useState<{ enabled: boolean; days_count: number; rewards: number[] }>({
    enabled: true,
    days_count: 7,
    rewards: [10, 18, 18, 18, 18, 18, 30],
  });
  const active = getActiveCoupon();

  const requireLogin = (msg = 'Coupon নিতে আগে Account খুলুন / Login করুন') => {
    if (user) return false;
    toast.error(msg);
    navAuth('/order/account?redirect=' + encodeURIComponent('/order/hub'));
    return true;
  };

  // Today in Asia/Dhaka (matches server RPC)
  const dhakaToday = () => {
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' });
    return fmt.format(new Date()); // YYYY-MM-DD
  };

  // Load server-side check-in state on mount
  useEffect(() => {
    (async () => {
      const deviceId = (await import('@/lib/customerDevice')).getDeviceId();
      const [{ data }, cfgRes] = await Promise.all([
        supabase.from('customer_checkins' as any).select('balance,streak,last_date').eq('device_id', deviceId).maybeSingle(),
        supabase.from('checkin_settings' as any).select('enabled, days_count, rewards').eq('id', 1).maybeSingle(),
      ]);
      if (cfgRes.data) {
        const c = cfgRes.data as any;
        setCheckinCfg({
          enabled: c.enabled !== false,
          days_count: Number(c.days_count) || 7,
          rewards: Array.isArray(c.rewards) ? c.rewards.map(Number) : [10,18,18,18,18,18,30],
        });
      }
      if (data) {
        setServerBalance(Number((data as any).balance) || 0);
        setServerStreak(Number((data as any).streak) || 0);
        setTodayDone((data as any).last_date === dhakaToday());
      } else {
        setServerBalance(0);
        setServerStreak(0);
      }
    })();
  }, []);


  // Fetch real coupons (owner-created + admin coupons that owners opted into)
  const restoIds = useMemo(() => restaurants.slice(0, 30).map((r) => r.id), [restaurants]);
  const { data: realCoupons = [] } = useQuery({
    queryKey: ['hub-real-coupons', restoIds.join(',')],
    enabled: restoIds.length > 0,
    staleTime: 5 * 60_000, gcTime: 10 * 60_000,
    queryFn: async () => {
      const COUPON_COLS = 'id,restaurant_id,code,title,discount_type,discount_value,min_order_amount,is_active';
      const [own, links] = await Promise.all([
        supabase.from('online_coupons').select(COUPON_COLS).in('restaurant_id', restoIds).eq('is_active', true),
        supabase.from('restaurant_admin_coupons').select(`restaurant_id,coupon_id,enabled,online_coupons(${COUPON_COLS})`).in('restaurant_id', restoIds).eq('enabled', true),
      ]);
      const linked = (links.data || [])
        .filter((l: any) => l.online_coupons && l.online_coupons.is_active)
        .map((l: any) => ({ ...l.online_coupons, restaurant_id: l.restaurant_id, _from_admin: true }));
      return [...(own.data || []), ...linked];
    },
  });

  const restoCoupons = useMemo(() => {
    // group coupons by restaurant; if no coupons, fall back to a generic tier
    const byRest = new Map<string, any[]>();
    realCoupons.forEach((c: any) => {
      const arr = byRest.get(c.restaurant_id) || [];
      arr.push(c);
      byRest.set(c.restaurant_id, arr);
    });
    const out: any[] = [];
    restaurants.slice(0, 12).forEach((r) => {
      const list = byRest.get(r.id) || [];
      if (list.length > 0) {
        list.slice(0, 3).forEach((c) => {
          const isPct = c.discount_type === 'percent';
          // Display label number: for percent we estimate on min*1.5 sample
          const displayOff = isPct
            ? Math.max(5, Math.round(((Number(c.min_order_amount) || 200) * 1.5) * (Number(c.discount_value) / 100)))
            : Number(c.discount_value);
          out.push({
            restaurant: r,
            off: displayOff,
            min: Number(c.min_order_amount || 0),
            title: c.title,
            code: c.code,
            fromAdmin: !!c._from_admin,
            type: isPct ? 'percent' : 'flat',
            pct: isPct ? Number(c.discount_value) : undefined,
            cap: c.max_discount_amount != null ? Number(c.max_discount_amount) : null,
          });
        });
      }
    });
    return out;
  }, [restaurants, realCoupons]);

  // Fetch best-deal items across listed restaurants (one query)
  const ids = useMemo(() => restaurants.slice(0, 20).map((r) => r.id), [restaurants]);
  const { data: allItems = [] } = useQuery({
    queryKey: ['coupons-feed-items', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000, gcTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('menu_items')
        .select('id,restaurant_id,name,name_bn,price,online_price,image,online_image')
        .in('restaurant_id', ids)
        .eq('is_online_enabled', true)
        .eq('is_available', true)
        .limit(300);
      if (error) throw error;
      return data || [];
    },
  });

  const itemsByResto = useMemo(() => {
    const map: Record<string, any[]> = {};
    (allItems as any[]).forEach((it) => {
      (map[it.restaurant_id] ||= []).push(it);
    });
    Object.keys(map).forEach((k) => {
      map[k].sort((a, b) => {
        const da = Number(a.price || 0) - Number(a.online_price ?? a.price ?? 0);
        const db = Number(b.price || 0) - Number(b.online_price ?? b.price ?? 0);
        return db - da;
      });
    });
    return map;
  }, [allItems]);

  // Sort + quick-filter state for feed
  const [sortBy, setSortBy] = useState<'default' | 'distance' | 'discount' | 'price'>('default');
  const [quickFilters, setQuickFilters] = useState<Set<string>>(new Set());
  const toggleFilter = (k: string) => setQuickFilters((s) => {
    const next = new Set(s); next.has(k) ? next.delete(k) : next.add(k); return next;
  });

  const feed = useMemo(() => {
    const withItems = restaurants.map((r) => {
      const items = (itemsByResto[r.id] || []).slice(0, 3);
      const allRestItems = itemsByResto[r.id] || [];
      const maxSave = allRestItems.reduce((m, it) => {
        const s = Number(it.price || 0) - Number(it.online_price ?? it.price ?? 0);
        return s > m ? s : m;
      }, 0);
      const hasDiscount = maxSave > 0;
      const itemsCount = allRestItems.length;
      const minOrder = Number(r.online_min_order_amount || 0);
      const deliveryFee = Number(r.online_delivery_fee_per_km || 0);
      return { r, items, maxSave, hasDiscount, itemsCount, minOrder, deliveryFee };
    });

    let list = withItems;
    if (feedTab === 'offers') list = list.filter((x) => x.hasDiscount);

    // Quick filters
    if (quickFilters.has('free_delivery')) list = list.filter((x) => x.deliveryFee === 0);
    if (quickFilters.has('fast_30')) list = list.filter((x) => (x.r._dist ?? 99) <= 3);
    if (quickFilters.has('low_min')) list = list.filter((x) => x.minOrder > 0 && x.minOrder <= 100);
    if (quickFilters.has('big_discount')) list = list.filter((x) => x.maxSave >= 20);

    // Sort
    switch (sortBy) {
      case 'distance':
        list = [...list].sort((a, b) => (a.r._dist ?? 999) - (b.r._dist ?? 999));
        break;
      case 'discount':
        list = [...list].sort((a, b) => b.maxSave - a.maxSave);
        break;
      case 'price':
        list = [...list].sort((a, b) => a.minOrder - b.minOrder);
        break;
      default:
        // popular: items count + closeness
        list = [...list].sort((a, b) => (b.itemsCount - a.itemsCount) || ((a.r._dist ?? 99) - (b.r._dist ?? 99)));
    }
    return list;
  }, [restaurants, itemsByResto, feedTab, sortBy, quickFilters]);

  const onClaim = (off: number, min: number, label?: string, extras?: { type?: 'flat' | 'percent'; pct?: number; cap?: number | null; code?: string; restaurantId?: string | null }) => {
    if (requireLogin()) return;
    try {
      const c = claimCoupon(off, min, {
        title: label,
        type: extras?.type,
        pct: extras?.pct,
        cap: extras?.cap ?? null,
        code: extras?.code,
        restaurantId: extras?.restaurantId ?? null,
      });
      setActiveCoupon(c);
      setWallet(getWallet());
      setDetail(null);
      toast.success(`${label || 'Coupon'} ${c.code} Active! Auto-applied at checkout`);
    } catch (e: any) {
      toast.error(e?.message || 'Coupon claim failed');
    }
  };

  const onCheckIn = async () => {
    if (requireLogin('Check-in করতে আগে Account খুলুন / Login করুন')) return;
    if (todayDone || checkingIn) { toast.info('Checked in today'); return; }
    setCheckingIn(true);
    try {
      const deviceId = (await import('@/lib/customerDevice')).getDeviceId();
      const { data, error } = await supabase.rpc('perform_customer_checkin' as any, { p_device_id: deviceId });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if ((row as any)?.already_done) { toast.info('Checked in today'); setTodayDone(true); return; }
      const r = Number((row as any).reward);
      const s = Number((row as any).streak);
      const b = Number((row as any).balance);
      setServerBalance(b);
      setServerStreak(s);
      setTodayDone(true);
      // Keep local mirror so navbar/wallet UI elsewhere stays in sync
      const today = dhakaToday();
      setCheckin({ lastDate: today, streak: s, balance: b });
      try { const { userKey } = await import('@/lib/userScope'); localStorage.setItem(userKey('flavor_checkin'), JSON.stringify({ lastDate: today, streak: s, balance: b })); } catch { /* ignore */ }
      toast.success(`+৳${r} Added! Streak: ${s} Day · Balance ৳${b}`);
    } catch (e: any) {
      toast.error(e.message || 'Check-in Failed');
    } finally {
      setCheckingIn(false);
    }
  };

  const balance = serverBalance ?? checkin.balance;
  const streak = serverStreak ?? checkin.streak;


  return (
    <div className="pb-6 bg-gradient-to-b from-red-500 via-pink-500 to-gray-50 min-h-screen">
      {/* Header */}
      <div className="px-4 pt-4 pb-2 text-white">
        <h1 className="text-center text-xl font-bold">News Coupon</h1>
        <p className="text-center text-xs opacity-90 mt-0.5">Save more on every order</p>
      </div>

      {/* My Coupons card */}
      <div className="mx-3 mt-3 rounded-2xl bg-white shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-3">
          <h3 className="font-bold text-base">My Coupons</h3>
          <span className="text-xs text-muted-foreground">Available {restoCoupons.length} Tee ›</span>
        </div>
        <div className="overflow-x-auto no-scrollbar px-3 pb-3 pt-2">
          <div className="flex gap-2 min-w-min">
            {restoCoupons.length === 0 && (
              <p className="text-xs text-muted-foreground px-2 py-6">No restaurants found</p>
            )}
            {restoCoupons.map((rc, idx) => {
              const { restaurant, off, min, title, code, fromAdmin, type, pct, cap } = rc as any;
              return (
              <button
                key={`${restaurant.id}-${idx}`}
                onClick={() => setDetail({ kind: 'restaurant', restaurant, off, min, label: title || `${restaurant.name} Coupon`, type, pct, cap, code, restaurantId: restaurant.id })}
                className="shrink-0 w-[110px] rounded-xl border border-red-100 bg-red-50/60 p-2 flex flex-col items-center active:scale-95 transition text-left"
              >
                <p className="text-[10px] text-gray-700 truncate w-full text-center">{restaurant.name}</p>
                <p className="text-2xl font-extrabold text-red-600 mt-0.5">{type === 'percent' ? `${pct}%` : `৳${off}`}</p>
                <p className="text-[10px] text-gray-600">Min ৳{min}</p>
                {fromAdmin && <span className="text-[8px] text-amber-700 font-bold">⭐ Admin</span>}
                <span className="mt-1.5 bg-yellow-400 text-gray-900 text-[11px] font-bold rounded-full px-3 py-1">{code || 'Details'}</span>
                <p className="text-[9px] text-red-500 mt-1">24 Hour</p>
              </button>
              );
            })}
          </div>
        </div>
        <div className="mx-3 mb-3 -mt-1 rounded-full bg-yellow-100 text-amber-800 text-[11px] px-3 py-1.5 flex items-center gap-2">
          <span className="bg-yellow-400 text-gray-900 text-[10px] font-bold px-1.5 py-0.5 rounded">৳18</span>
          Scratch daily for rewards‍Get ৳18 random coupon
        </div>
      </div>

      {/* Active coupon */}
      {active && (
        <div className="mx-3 mt-3">
          <Card className="border-0 shadow-md bg-green-50">
            <CardContent className="p-3 flex items-center justify-between">
              <div>
                <p className="text-xs text-green-700">Active Coupons</p>
                <p className="font-bold">{active.code} · ৳{active.off} Discount</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => { setActiveCoupon(null); toast('Removed'); window.location.reload(); }}>Remove</Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Coupon packs */}
      <div className="mx-3 mt-3 rounded-2xl bg-white shadow-md p-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-base">Coupon Pack <span className="text-[10px] text-muted-foreground font-normal">Valid 31 days</span></h3>
          <span className="text-xs text-muted-foreground">More ›</span>
        </div>
        <div className="overflow-x-auto no-scrollbar -mx-1">
          <div className="flex gap-2 px-1">
            {[
              { off: 5, count: 3, price: 0.01, was: 15 },
              { off: 5, count: 6, price: 0.99, was: 30 },
              { off: 5, count: 12, price: 29.9, was: 100 },
            ].map((p, i) => (
              <button key={i} onClick={() => setDetail({ kind: 'pack', off: p.off, min: 0, count: p.count, label: `৳${p.off} × ${p.count}T Pack` })} className="shrink-0 w-[140px] rounded-xl bg-gradient-to-b from-red-100 to-red-200 p-2.5 text-left active:scale-95 transition">
                <p className="text-[9px] text-red-600 text-center">Restaurant Exclusive</p>
                <p className="text-center text-red-600 font-extrabold text-lg leading-tight">৳{p.off} × {p.count}Tee</p>
                <p className="text-center text-[10px] text-gray-700">No Conditions</p>
                <div className="mt-1.5 bg-red-500 text-white text-[10px] font-bold rounded-full py-1 text-center">Free Boost</div>
                <div className="flex items-baseline justify-center gap-1 mt-1.5">
                  <span className="text-red-600 font-extrabold text-sm">৳{p.price}</span>
                  <span className="text-[10px] text-gray-400 line-through">৳{p.was}</span>
                </div>
                <span className="mt-1 block w-full bg-yellow-400 text-gray-900 text-xs font-bold rounded-full py-1 text-center">Buy</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Daily check-in */}
      {checkinCfg.enabled && (
      <div className="mx-3 mt-3 rounded-2xl bg-white shadow-md p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-bold text-base">Check-in for coupon</h3>
          <span className="text-xs flex items-center gap-1 text-amber-700"><Wallet className="h-3.5 w-3.5" /> ৳{balance}</span>
        </div>
        <div className="overflow-x-auto no-scrollbar -mx-1 mb-2">
          <div className="flex gap-1.5 px-1 min-w-min">
            {checkinCfg.rewards.slice(0, checkinCfg.days_count).map((reward, i) => {
              const day = i + 1;
              const completed = day <= streak;
              const nextDay = todayDone ? streak : ((streak % checkinCfg.days_count) + 1);
              const isToday = day === nextDay;
              return (
                <div key={i} className={`shrink-0 w-12 rounded-lg text-center p-1.5 ${completed ? 'bg-green-500 text-white' : isToday ? 'bg-red-500 text-white ring-2 ring-yellow-400' : 'bg-red-50 text-red-700'}`}>
                  <p className="text-[9px] opacity-80">Day {day}</p>
                  <p className="text-xs font-bold">৳{reward}</p>
                </div>
              );
            })}
          </div>
        </div>
        <Button onClick={onCheckIn} disabled={todayDone || checkingIn} className="w-full bg-red-500 hover:bg-red-600 h-9">
          {checkingIn ? 'Processing...' : todayDone ? "✅ Today's tasks complete" : "Today's Check-in"}
        </Button>
      </div>
      )}

      {/* Feed tabs */}
      <div className="mt-4 px-4 flex items-center gap-5 border-b border-gray-200">
        {([
          { id: 'popular', label: 'Popular restaurants' },
          { id: 'offers', label: 'Offer restaurants' },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setFeedTab(t.id)}
            className={`pb-2 text-sm ${feedTab === t.id ? 'font-bold text-gray-900 border-b-2 border-red-500' : 'text-gray-500'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sort chips */}
      <div className="px-4 mt-3 flex gap-2 overflow-x-auto no-scrollbar text-[11px]">
        {([
          { id: 'default', label: 'Popular' },
          { id: 'distance', label: 'First Come' },
          { id: 'discount', label: 'More Discount' },
          { id: 'price', label: 'Lower minimum' },
        ] as const).map((s) => {
          const active = sortBy === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setSortBy(s.id)}
              className={`shrink-0 px-2.5 py-1 rounded-full border transition ${active ? 'bg-red-500 border-red-500 text-white font-bold' : 'bg-white border-gray-200 text-gray-700'}`}
            >
              {s.label}
            </button>
          );
        })}
      </div>
      {/* Quick filter chips */}
      <div className="px-4 mt-2 flex gap-2 overflow-x-auto no-scrollbar text-[11px]">
        {([
          { id: 'free_delivery', label: 'Free Delivery' },
          { id: 'fast_30', label: 'In 30 Mins' },
          { id: 'low_min', label: 'Low Minimum ৳' },
          { id: 'big_discount', label: '৳20+ Discount' },
        ] as const).map((f) => {
          const active = quickFilters.has(f.id);
          return (
            <button
              key={f.id}
              onClick={() => toggleFilter(f.id)}
              className={`shrink-0 px-2.5 py-1 rounded-full border transition ${active ? 'bg-yellow-400 border-yellow-500 text-gray-900 font-bold' : 'bg-white border-gray-200 text-gray-700'}`}
            >
              {f.label}
            </button>
          );
        })}
        {(quickFilters.size > 0 || sortBy !== 'default') && (
          <button onClick={() => { setQuickFilters(new Set()); setSortBy('default'); }} className="shrink-0 px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">
            ✕ Reset
          </button>
        )}
      </div>
      <div className="px-4 mt-1 text-[10px] text-muted-foreground">{feed.length} restaurant(s)</div>

      {/* Restaurant feed with menu thumbnails */}
      <div className="px-3 mt-3 space-y-3">
        {feed.length === 0 && (
          <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
            No restaurants found
          </CardContent></Card>
        )}
        {feed.map(({ r, items, maxSave, hasDiscount, itemsCount, minOrder, deliveryFee }) => (
          <Link key={r.id} to={`/order/r/${r.slug}`} className="block">
            <Card className="border-0 shadow-sm overflow-hidden">
              <CardContent className="p-3">
                <div className="flex gap-3">
                  <div className="w-16 h-16 rounded-xl bg-muted overflow-hidden shrink-0 relative">
                    {(r.logo_url || r.online_cover_image || r.banner_url) ? (
                      <SmartImage src={r.logo_url || r.online_cover_image || r.banner_url} alt={r.name} preset="card" className="w-full h-full object-cover" />
                    ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍴</div>}
                    {itemsCount > 0 && (
                      <span className="absolute bottom-0 left-0 right-0 bg-red-500/90 text-white text-[9px] text-center py-0.5">{itemsCount}Item(s)</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-sm truncate flex-1">{r.name}</h3>
                      <span className="text-[10px] bg-orange-100 text-orange-700 px-1.5 py-0.5 rounded shrink-0">
                        {deliveryFee === 0 ? 'Free Delivery' : `৳${deliveryFee}/km`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5 flex-wrap">
                      {hasDiscount && (
                        <>
                          <span className="text-red-600 font-semibold">৳{Math.round(maxSave)} Up to Discount</span>
                          <span>·</span>
                        </>
                      )}
                      {minOrder > 0 && <span>Minimum ৳{minOrder}</span>}
                      {r._dist != null && (<><span>·</span><span>{r._dist.toFixed(1)}km</span></>)}
                    </div>
                    {r.tagline && (
                      <p className="text-[11px] mt-1 text-red-500 truncate">"{r.tagline}"</p>
                    )}
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {hasDiscount && <span className="text-[10px] text-red-600 border border-red-200 bg-red-50 rounded px-1.5 py-0.5">৳{Math.round(maxSave)} Discount</span>}
                      {deliveryFee === 0 && <span className="text-[10px] text-green-600 border border-green-200 bg-green-50 rounded px-1.5 py-0.5">Free Delivery</span>}
                      {(r._dist ?? 99) <= 3 && <span className="text-[10px] text-blue-600 border border-blue-200 bg-blue-50 rounded px-1.5 py-0.5">Nearby</span>}
                    </div>
                    <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded">
                      <span className="font-bold">Coupon</span>
                      <span>৳{Math.max(5, Math.round((minOrder||200)*0.08))} OFF · Min ৳{minOrder || 200}</span>
                    </div>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {items.map((it) => {
                      const cur = Number(it.online_price ?? it.price);
                      const orig = Number(it.price);
                      const save = orig - cur;
                      return (
                        <div key={it.id} className="relative">
                          <div className="aspect-square rounded-lg bg-muted overflow-hidden">
                            {(it.online_image || it.image) ? (
                              <SmartImage src={it.online_image || it.image} alt={it.name} preset="card" className="w-full h-full object-cover" />
                            ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍽️</div>}
                          </div>
                          {save > 0 && (
                            <span className="absolute top-1 left-1 bg-red-500 text-white text-[9px] px-1 py-0.5 rounded">Approx ৳{Math.round(save)} Discount</span>
                          )}
                          <p className="text-[11px] mt-1 truncate">{it.name_bn || it.name}</p>
                          <p className="text-red-600 font-bold text-xs">৳{cur.toFixed(2)} <span className="text-[9px] text-gray-500 font-normal">Cash Price</span></p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Coupon details modal */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-sm">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">{detail.label || 'Coupon Details'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="rounded-xl bg-gradient-to-br from-red-500 to-pink-500 text-white p-4 text-center">
                  <p className="text-[11px] opacity-90">Discount</p>
                  <p className="text-4xl font-extrabold">
                    {detail.type === 'percent' ? `${detail.pct}%` : `৳${detail.off}`}
                    {detail.count ? ` × ${detail.count}` : ''}
                  </p>
                  {detail.type === 'percent' && detail.cap && (
                    <p className="text-[11px] opacity-90 mt-1">Max ৳{detail.cap} Until</p>
                  )}
                  {detail.min > 0 && <p className="text-[11px] opacity-90 mt-1">Min. order ৳{detail.min}</p>}
                  {detail.min === 0 && <p className="text-[11px] opacity-90 mt-1">No minimum condition</p>}
                </div>
                <div className="text-sm space-y-2">
                  <p className="font-bold">📋 Terms</p>
                  <ul className="text-xs text-gray-700 space-y-1 list-disc list-inside">
                    {detail.kind === 'restaurant' && detail.restaurant && (
                      <li>Only <b>{detail.restaurant.name}</b> Applies to</li>
                    )}
                    {detail.kind === 'pack' && <li>Valid at partner restaurants</li>}
                    {detail.min > 0 ? (
                      <li>Minimum order ৳{detail.min}</li>
                    ) : (
                      <li>No minimum order</li>
                    )}
                    <li>Per user <b>1 time</b> Usable</li>
                    <li>Auto-applied at checkout</li>
                    <li>Cannot be combined with any other offer</li>
                    <li>Coupon not refunded on cancellation</li>
                  </ul>

                  <p className="font-bold pt-2">⏰ Expiry</p>
                  <p className="text-xs text-gray-700">
                    {detail.kind === 'restaurant' ? 'ক্লেইম করার পর ২৪ Hour বৈধ' : 'Valid 31 days'}
                  </p>

                  <p className="font-bold pt-2">🎯 Usage Limit</p>
                  <p className="text-xs text-gray-700">1 coupon per order · 1 redemption per number</p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDetail(null)}>Closed</Button>
                <Button
                  onClick={() => onClaim(detail.off * (detail.count || 1), detail.min, detail.label, { type: detail.type, pct: detail.pct, cap: detail.cap, code: detail.code, restaurantId: detail.restaurantId })}
                  className="bg-red-500 hover:bg-red-600 text-white"
                >
                  Claim now
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------- ORDERS TAB (realtime) -------------------- */
