import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Store, Home, Bike } from 'lucide-react';

interface Props {
  order: {
    id: string;
    restaurant_id: string;
    customer_lat?: number | null;
    customer_lng?: number | null;
    rider_id?: string | null;
    rider_lat?: number | null;
    rider_lng?: number | null;
    rider_location_updated_at?: string | null;
    status?: string;
  };
}

const AVG_SPEED_KMH = 25;
const MIN_DELTA_KM = 0.05; // 50m — ignore noise to prevent flicker

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

const fmtKm = (km: number | null) => (km == null ? '—' : km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`);
const fmtEta = (km: number | null) => {
  if (km == null) return '—';
  const mins = Math.max(1, Math.round((km / AVG_SPEED_KMH) * 60));
  return `${mins}মি`;
};

export function OrderEtaBadge({ order }: Props) {
  const custLat = order.customer_lat != null ? Number(order.customer_lat) : null;
  const custLng = order.customer_lng != null ? Number(order.customer_lng) : null;

  // restaurant location — cached
  const { data: rest } = useQuery({
    queryKey: ['rest-loc', order.restaurant_id],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('latitude, longitude')
        .eq('id', order.restaurant_id)
        .maybeSingle();
      return data;
    },
  });

  // Smart rider location — only re-render when distance shifts meaningfully
  const isLive = order.rider_id && ['picked_up', 'on_the_way', 'ready'].includes(order.status || '');
  const lastRiderKmRef = useRef<number | null>(null);
  const [riderKm, setRiderKm] = useState<number | null>(null);

  // poll rider location every 20s only when live, instead of subscribing per-order
  useQuery({
    queryKey: ['order-rider-loc', order.id],
    enabled: !!isLive && custLat != null && custLng != null,
    refetchInterval: 30_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data } = await supabase
        .from('online_orders')
        .select('rider_lat, rider_lng')
        .eq('id', order.id)
        .maybeSingle();
      const rLat = data?.rider_lat != null ? Number(data.rider_lat) : null;
      const rLng = data?.rider_lng != null ? Number(data.rider_lng) : null;
      if (rLat != null && rLng != null && custLat != null && custLng != null) {
        const km = haversineKm([rLat, rLng], [custLat, custLng]);
        const prev = lastRiderKmRef.current;
        if (prev == null || Math.abs(prev - km) >= MIN_DELTA_KM) {
          lastRiderKmRef.current = km;
          setRiderKm(km);
        }
      }
      return data;
    },
  });

  // seed initial from prop
  useEffect(() => {
    if (riderKm == null && order.rider_lat != null && order.rider_lng != null && custLat != null && custLng != null) {
      const km = haversineKm([Number(order.rider_lat), Number(order.rider_lng)], [custLat, custLng]);
      lastRiderKmRef.current = km;
      setRiderKm(km);
    }
  }, [order.rider_lat, order.rider_lng, custLat, custLng, riderKm]);

  const restKm = useMemo(() => {
    if (rest?.latitude == null || rest?.longitude == null || custLat == null || custLng == null) return null;
    return haversineKm([Number(rest.latitude), Number(rest.longitude)], [custLat, custLng]);
  }, [rest, custLat, custLng]);

  if (custLat == null || custLng == null) return null;

  return (
    <div className="flex flex-wrap gap-1.5 mt-1">
      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/30">
        <Store className="w-3 h-3" />
        <Home className="w-3 h-3" />
        {fmtKm(restKm)} · {fmtEta(restKm)}
      </span>
      {isLive && (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/30">
          <Bike className="w-3 h-3" />
          <Home className="w-3 h-3" />
          {fmtKm(riderKm)} · {fmtEta(riderKm)}
        </span>
      )}
    </div>
  );
}
