import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePublicOnlineRestaurants, haversineKm, usePublicOnlineMenuItems } from '@/hooks/useOnlineDelivery';
import { Home, Ticket, ClipboardList, User } from 'lucide-react';
import { useTrapBack } from '@/hooks/useTrapBack';
import { getRecentOrderCodes } from '@/lib/customerOrderHistory';
import { getWallet } from '@/lib/customerCoupons';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getCustomerAccount } from '@/lib/customerAccount';
import { useAuth } from '@/hooks/useAuth';
import { useMyOnlineOrders } from '@/hooks/useOnlineReviews';
import { CATEGORIES, CAT_ITEM_REGEX, type Tab } from './_hub/shared';
import HomeTab from './_hub/HomeTab';
import CouponsTab from './_hub/CouponsTab';
import OrdersTab from './_hub/OrdersTab';
import MeTab from './_hub/MeTab';

export default function OnlineHub() {
  useTrapBack();
  const { data: restaurants = [], isLoading } = usePublicOnlineRestaurants();
  const { data: allMenuItems = [] } = usePublicOnlineMenuItems();
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locLabel, setLocLabel] = useState<string>('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<Tab>('home');
  const [category, setCategory] = useState<string>('all');
  const [maxRadius, setMaxRadius] = useState<number>(5);
  const nav = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (!ref) return;
    localStorage.setItem('flavor_referral_code', ref.trim().toUpperCase());
    toast.success('Referral code Saved', { description: 'Reward added after sign-up & first order' });
  }, []);

  useEffect(() => {
    supabase.from('platform_settings').select('online_max_radius_km').eq('id', 1).maybeSingle()
      .then(({ data }) => { if (data?.online_max_radius_km != null) setMaxRadius(Number(data.online_max_radius_km)); });
  }, []);

  // Reverse-geocode lat/lng → human readable address (Bangla locality preferred).
  // Never show raw coordinates — fall back to a friendly text label instead.
  useEffect(() => {
    if (!loc) return;
    let cancelled = false;
    (async () => {
      const tryBigData = async (): Promise<string | null> => {
        try {
          const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${loc.lat}&longitude=${loc.lng}&localityLanguage=bn`);
          const d = await r.json();
          const parts = [d.locality, d.city, d.principalSubdivision, d.countryName].filter(Boolean);
          return parts.length ? parts.join(', ') : null;
        } catch { return null; }
      };
      const tryNominatim = async (): Promise<string | null> => {
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${loc.lat}&lon=${loc.lng}&accept-language=bn`);
          const d = await r.json();
          const a = d.address || {};
          const parts = [a.suburb || a.neighbourhood || a.village || a.town, a.city || a.county, a.state, a.country].filter(Boolean);
          return parts.length ? parts.join(', ') : (d.display_name || null);
        } catch { return null; }
      };
      const label = (await tryBigData()) || (await tryNominatim()) || 'Your current location';
      if (!cancelled) setLocLabel(label);
    })();
    return () => { cancelled = true; };
  }, [loc]);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => setLoc({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, timeout: 6000 },
    );
  }, []);

  const requestLocation = () => {
    if (!navigator.geolocation) { toast.error('Location not supported'); return; }
    toast.loading('Getting Location...', { id: 'loc' });
    navigator.geolocation.getCurrentPosition(
      (p) => { setLoc({ lat: p.coords.latitude, lng: p.coords.longitude }); toast.success('Location set', { id: 'loc' }); },
      () => toast.error('Location unavailable', { id: 'loc' }),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const list = useMemo(() => {
    let l = restaurants.map((r: any) => {
      const dist = loc && r.latitude && r.longitude
        ? haversineKm(loc.lat, loc.lng, Number(r.latitude), Number(r.longitude))
        : null;
      return { ...r, _dist: dist };
    });
    if (loc) {
      l = l.filter((r) => {
        if (r._dist === null) return true;
        const ownerCap = Number(r.online_service_radius_km || 999);
        return r._dist <= Math.min(maxRadius, ownerCap);
      });
      l.sort((a, b) => (a._dist ?? 999) - (b._dist ?? 999));
    }
    if (search.trim()) {
      const s = search.toLowerCase();
      l = l.filter((r) => r.name.toLowerCase().includes(s) || (r.tagline || '').toLowerCase().includes(s));
    }
    const catDef = CATEGORIES.find((c) => c.key === category);
    if (catDef && catDef.key !== 'all') {
      l = l.filter((r) => catDef.match(r));
    }
    return l;
  }, [restaurants, loc, search, category, maxRadius]);

  // Allowed restaurant ids per current filters (location radius)
  const allowedRestIds = useMemo(() => new Set(list.map((r: any) => r.id)), [list]);

  const foodItems = useMemo(() => {
    const rx = CAT_ITEM_REGEX[category];
    const s = search.trim().toLowerCase();
    let items = (allMenuItems as any[]).filter((it) => allowedRestIds.has(it.restaurant_id));
    if (category && category !== 'all') {
      items = items.filter((it) => {
        const hay = `${it.category || ''} ${it.name || ''} ${it.name_bn || ''}`;
        const restCats: string[] = it.restaurants?.online_categories || [];
        return (rx && rx.test(hay)) || restCats.includes(category);
      });
    }
    if (s) {
      items = items.filter((it) =>
        (it.name || '').toLowerCase().includes(s) ||
        (it.name_bn || '').toLowerCase().includes(s) ||
        (it.category || '').toLowerCase().includes(s) ||
        (it.restaurants?.name || '').toLowerCase().includes(s)
      );
    }
    if (loc) {
      items = items.map((it) => {
        const r = it.restaurants;
        const dist = r?.latitude && r?.longitude
          ? haversineKm(loc.lat, loc.lng, Number(r.latitude), Number(r.longitude))
          : null;
        return { ...it, _dist: dist };
      }).sort((a: any, b: any) => (a._dist ?? 999) - (b._dist ?? 999));
    }
    return items.slice(0, 100);
  }, [allMenuItems, allowedRestIds, category, search, loc]);

  const { user: hubUser } = useAuth();
  const { data: hubServerOrders = [] } = useMyOnlineOrders();
  const ordersCount = hubUser ? hubServerOrders.length : getRecentOrderCodes().length;
  const couponsCount = getWallet().length;

  const TABS: { id: Tab; icon: any; label: string; badge?: number }[] = [
    { id: 'home', icon: Home, label: 'Home' },
    { id: 'coupons', icon: Ticket, label: 'Coupons', badge: couponsCount },
    { id: 'orders', icon: ClipboardList, label: 'Orders', badge: ordersCount },
    { id: 'me', icon: User, label: 'Me' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 max-w-md mx-auto pb-20 relative">
      {tab === 'home' && (
        <HomeTab
          loc={loc} locLabel={locLabel} search={search} setSearch={setSearch} list={list} isLoading={isLoading}
          category={category} setCategory={setCategory} onLocationClick={requestLocation}
          foodItems={foodItems} customerPhone={getCustomerAccount()?.phone}
          customerLat={loc?.lat} customerLng={loc?.lng}
        />
      )}
      {tab === 'coupons' && <CouponsTab setTab={setTab} restaurants={list} />}
      {tab === 'orders' && <OrdersTab />}
      {tab === 'me' && <MeTab setTab={setTab} restaurants={list} />}

      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white border-t shadow-lg z-40">
        <div className="grid grid-cols-4">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`relative flex flex-col items-center py-2.5 gap-0.5 ${active ? 'text-yellow-600' : 'text-gray-500'}`}
              >
                <div className={`p-1.5 rounded-full ${active ? 'bg-yellow-100' : ''}`}>
                  <t.icon className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-medium">{t.label}</span>
                {t.badge && t.badge > 0 ? (
                  <span className="absolute top-1 right-1/2 translate-x-4 bg-red-500 text-white text-[9px] font-bold rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                    {t.badge > 9 ? '9+' : t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
