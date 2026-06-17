import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Clock, MapPin, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { menuThumb } from '@/lib/imageUrl';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** সময়ভিত্তিক keyword + label */
function getTimeContext() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return { label: '☕ সকালের জন্য', keys: ['coffee', 'tea', 'breakfast', 'paratha', 'ডিম', 'নাস্তা', 'চা', 'কফি'] };
  if (h >= 11 && h < 16) return { label: '🍛 দুপুরের খাবার', keys: ['rice', 'biryani', 'ভাত', 'বিরিয়ানি', 'মাংস', 'মাছ', 'lunch'] };
  if (h >= 16 && h < 19) return { label: '🍿 বিকেলের snacks', keys: ['snack', 'fuchka', 'চা', 'singara', 'নাস্তা', 'কফি'] };
  return { label: '🍔 রাতের খাবার', keys: ['burger', 'pizza', 'বার্গার', 'পিজা', 'fried', 'kebab', 'dinner'] };
}

type Restaurant = {
  id: string; slug: string; name: string;
  online_cover_image?: string | null; banner_url?: string | null; logo_url?: string | null;
  online_min_order_amount?: number | null;
  latitude?: number | null; longitude?: number | null;
  cuisine?: string | null;
};

type PastItem = { name: string; restaurant_id: string; image_url?: string | null; price?: number };

interface Props {
  restaurants: Restaurant[];
  pastItems: PastItem[];
  loc?: { lat: number; lng: number } | null;
}

export default function SmartRecommendations({ restaurants, pastItems, loc }: Props) {
  const time = useMemo(() => getTimeContext(), []);
  const [autoLoc, setAutoLoc] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (loc || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setAutoLoc({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { timeout: 5000, maximumAge: 600000 },
    );
  }, [loc]);
  const effectiveLoc = loc || autoLoc;

  // 1. Repeat Order — past items with their restaurant
  const repeatOrders = useMemo(() => {
    return pastItems
      .map((it) => ({ item: it, r: restaurants.find((x) => x.id === it.restaurant_id) }))
      .filter((x) => !!x.r)
      .slice(0, 6);
  }, [pastItems, restaurants]);

  // 2. Time-based — restaurants whose name/cuisine matches time keywords
  const timeBased = useMemo(() => {
    const k = time.keys.map((s) => s.toLowerCase());
    const match = restaurants.filter((r) => {
      const hay = `${r.name || ''} ${r.cuisine || ''}`.toLowerCase();
      return k.some((kw) => hay.includes(kw));
    });
    return (match.length ? match : restaurants).slice(0, 6);
  }, [restaurants, time]);

  // 3. Location-based — nearest restaurants
  const nearby = useMemo(() => {
    if (!effectiveLoc) return [];
    return restaurants
      .filter((r) => r.latitude && r.longitude)
      .map((r) => ({ r, d: haversineKm(effectiveLoc.lat, effectiveLoc.lng, Number(r.latitude), Number(r.longitude)) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 6);
  }, [restaurants, effectiveLoc]);

  if (!repeatOrders.length && !timeBased.length && !nearby.length) return null;

  const SectionHeader = ({ icon: Icon, title, hint }: any) => (
    <div className="flex items-center gap-2 mb-2 px-1">
      <Icon className="h-4 w-4 text-primary" />
      <h3 className="text-sm font-bold">{title}</h3>
      {hint && <span className="text-[10px] text-muted-foreground">· {hint}</span>}
    </div>
  );

  const RestoCard = ({ r, badge }: { r: Restaurant; badge?: string }) => (
    <Link to={`/order/r/${r.slug}`} className="shrink-0 w-36">
      <Card className="border-0 shadow-sm rounded-2xl overflow-hidden active:scale-[0.98] transition">
        <div className="aspect-[4/3] bg-muted relative">
          {(r.online_cover_image || r.banner_url || r.logo_url) ? (
            <img src={r.online_cover_image || r.banner_url || r.logo_url || ''} alt={r.name} className="w-full h-full object-cover" loading="lazy" />
          ) : <div className="w-full h-full flex items-center justify-center text-3xl">🍴</div>}
          {badge && (
            <span className="absolute top-1.5 left-1.5 text-[9px] font-bold text-white bg-primary rounded px-1.5 py-0.5">
              {badge}
            </span>
          )}
        </div>
        <div className="p-2">
          <p className="text-xs font-bold truncate">{r.name}</p>
          <p className="text-[10px] text-muted-foreground">৳{r.online_min_order_amount || 0}+</p>
        </div>
      </Card>
    </Link>
  );

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-primary" />
        <span>আপনার জন্য সাজেশন</span>
      </div>

      {repeatOrders.length > 0 && (
        <div>
          <SectionHeader icon={RotateCcw} title="আবার অর্ডার করুন" hint="আপনার সাম্প্রতিক পছন্দ" />
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
            {repeatOrders.map(({ item, r }) => (
              <Link key={`${r!.id}-${item.name}`} to={`/order/r/${r!.slug}`} className="shrink-0 w-32 text-center">
                <Card className="border-0 shadow-sm rounded-2xl overflow-hidden active:scale-[0.98] transition">
                  <div className="aspect-square bg-muted">
                    {item.image_url ? (
                      <img src={menuThumb(item.image_url)} alt={item.name} className="w-full h-full object-cover" loading="lazy" />
                    ) : <div className="w-full h-full flex items-center justify-center text-3xl">🍽️</div>}
                  </div>
                  <div className="p-2">
                    <p className="text-[11px] font-bold truncate">{item.name}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{r!.name}</p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}

      {timeBased.length > 0 && (
        <div>
          <SectionHeader icon={Clock} title={time.label} hint="এখনকার সময়ের জন্য" />
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
            {timeBased.map((r) => <RestoCard key={r.id} r={r} />)}
          </div>
        </div>
      )}

      {nearby.length > 0 && (
        <div>
          <SectionHeader icon={MapPin} title="কাছের রেস্টুরেন্ট" hint="দ্রুত ডেলিভারি" />
          <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
            {nearby.map(({ r, d }) => (
              <RestoCard key={r.id} r={r} badge={`${d.toFixed(1)} km`} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
