import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Navigation, ExternalLink } from 'lucide-react';

interface Props {
  restaurantId: string;
  customerLat?: number | null;
  customerLng?: number | null;
  riderLat?: number | null;
  riderLng?: number | null;
  riderUpdatedAt?: string | null;
  etaMinutes?: number | null;
  height?: number;
}

const emojiIcon = (emoji: string, bg: string) =>
  L.divIcon({
    className: 'rider-emoji-icon',
    html: `<div style="background:${bg};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;line-height:1;">${emoji}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

const restaurantIcon = emojiIcon('🏪', '#D6246E');
const customerIcon = emojiIcon('🏠', '#10b981');
const riderIcon = emojiIcon('🛵', '#f59e0b');

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

const fmtKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} মি` : `${km.toFixed(1)} কিমি`);

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length < 1) return;
    if (points.length === 1) {
      map.setView(points[0], 15);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    }
    setTimeout(() => map.invalidateSize(), 100);
  }, [JSON.stringify(points)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function RiderTrackingMap({
  restaurantId,
  customerLat,
  customerLng,
  riderLat,
  riderLng,
  riderUpdatedAt,
  etaMinutes,
  height = 260,
}: Props) {
  const { data: restaurant } = useQuery({
    queryKey: ['restaurant-location', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('id, name, latitude, longitude')
        .eq('id', restaurantId)
        .maybeSingle();
      return data;
    },
  });

  const restLat = restaurant?.latitude ? Number(restaurant.latitude) : null;
  const restLng = restaurant?.longitude ? Number(restaurant.longitude) : null;

  const points: [number, number][] = useMemo(() => {
    const arr: [number, number][] = [];
    if (restLat && restLng) arr.push([restLat, restLng]);
    if (riderLat && riderLng) arr.push([riderLat, riderLng]);
    if (customerLat && customerLng) arr.push([customerLat, customerLng]);
    return arr;
  }, [restLat, restLng, riderLat, riderLng, customerLat, customerLng]);

  // Fetch OSRM route restaurant → customer for the road line (with straight-line fallback)
  const [routeLine, setRouteLine] = useState<[number, number][]>([]);
  const [routeKm, setRouteKm] = useState<number | null>(null);
  useEffect(() => {
    if (!restLat || !restLng || !customerLat || !customerLng) return;
    const url = `https://router.project-osrm.org/route/v1/driving/${restLng},${restLat};${customerLng},${customerLat}?overview=full&geometries=geojson`;
    let aborted = false;
    // straight-line fallback immediately so user always sees direction
    setRouteLine([[restLat, restLng], [customerLat, customerLng]]);
    setRouteKm(haversineKm([restLat, restLng], [customerLat, customerLng]));
    fetch(url)
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        const coords = j?.routes?.[0]?.geometry?.coordinates;
        const dist = j?.routes?.[0]?.distance;
        if (Array.isArray(coords) && coords.length > 1) {
          setRouteLine(coords.map((c: number[]) => [c[1], c[0]] as [number, number]));
          if (typeof dist === 'number') setRouteKm(dist / 1000);
        }
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, [restLat, restLng, customerLat, customerLng]);

  const riderToCustomerKm = useMemo(() => {
    if (riderLat && riderLng && customerLat && customerLng) {
      return haversineKm([riderLat, riderLng], [customerLat, customerLng]);
    }
    return null;
  }, [riderLat, riderLng, customerLat, customerLng]);

  // Rider → Customer ETA (live)
  const riderEtaText = useMemo(() => {
    if (etaMinutes != null && etaMinutes > 0) return `~${etaMinutes} মিনিট`;
    if (riderToCustomerKm != null) {
      const mins = Math.max(1, Math.round((riderToCustomerKm / 25) * 60));
      return `~${mins} মিনিট`;
    }
    return null;
  }, [etaMinutes, riderToCustomerKm]);

  // Restaurant → Customer ETA (baseline route)
  const restEtaText = useMemo(() => {
    if (routeKm == null) return null;
    const mins = Math.max(1, Math.round((routeKm / 25) * 60));
    return `~${mins} মিনিট`;
  }, [routeKm]);

  const updatedAgo = useMemo(() => {
    if (!riderUpdatedAt) return null;
    const sec = Math.max(0, Math.round((Date.now() - new Date(riderUpdatedAt).getTime()) / 1000));
    if (sec < 60) return `${sec}s আগে`;
    return `${Math.round(sec / 60)}m আগে`;
  }, [riderUpdatedAt]);

  const openInGoogleMaps = () => {
    if (restLat && restLng && customerLat && customerLng) {
      window.open(
        `https://www.google.com/maps/dir/?api=1&origin=${restLat},${restLng}&destination=${customerLat},${customerLng}&travelmode=driving`,
        '_blank'
      );
    } else if (customerLat && customerLng) {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${customerLat},${customerLng}`, '_blank');
    } else if (restLat && restLng) {
      window.open(`https://www.google.com/maps/dir/?api=1&destination=${restLat},${restLng}`, '_blank');
    }
  };

  if (points.length === 0) {
    return (
      <div className="rounded-lg border bg-muted/30 p-4 text-center text-xs text-muted-foreground" style={{ height }}>
        📍 ম্যাপের জন্য লোকেশন তথ্য পাওয়া যায়নি
      </div>
    );
  }

  const center: [number, number] = riderLat && riderLng
    ? [riderLat, riderLng]
    : restLat && restLng
      ? [restLat, restLng]
      : (customerLat && customerLng ? [customerLat, customerLng] : [23.81, 90.41]);

  return (
    <div
      className="relative rounded-lg overflow-hidden border-2 border-primary/20 isolate"
      style={{ height, zIndex: 0 }}
    >
      <MapContainer
        center={center}
        zoom={14}
        style={{ height: '100%', width: '100%', zIndex: 0 }}
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; OSM'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <FitBounds points={points} />

        {routeLine.length > 1 && (
          <>
            <Polyline positions={routeLine} pathOptions={{ color: '#ffffff', weight: 7, opacity: 0.9 }} />
            <Polyline positions={routeLine} pathOptions={{ color: '#D6246E', weight: 4, opacity: 1 }} />
          </>
        )}

        {restLat && restLng && (
          <Marker position={[restLat, restLng]} icon={restaurantIcon}>
            <Popup>🏪 {restaurant?.name || 'রেস্তোরাঁ'}</Popup>
          </Marker>
        )}
        {riderLat && riderLng && (
          <Marker position={[riderLat, riderLng]} icon={riderIcon}>
            <Popup>🛵 রাইডার {riderEtaText && `— ${riderEtaText}`}</Popup>
          </Marker>
        )}
        {customerLat && customerLng && (
          <Marker position={[customerLat, customerLng]} icon={customerIcon}>
            <Popup>🏠 ঠিকানা</Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Top info bar */}
      <div className="absolute top-2 left-2 right-2 flex justify-between items-start gap-2 pointer-events-none" style={{ zIndex: 500 }}>
        <div className="bg-background/95 backdrop-blur rounded-md px-2 py-1 text-[11px] shadow border space-y-0.5">
          {riderLat && riderLng ? (
            <>
              <p className="font-bold text-primary">🛵 রাইডার লাইভ</p>
              {riderEtaText && <p className="text-muted-foreground">🛵 → 🏠 {riderEtaText}{riderToCustomerKm != null && ` · ${fmtKm(riderToCustomerKm)}`}</p>}
              {restEtaText && routeKm != null && (
                <p className="text-muted-foreground/80">🏪 → 🏠 {restEtaText} · {fmtKm(routeKm)}</p>
              )}
              {updatedAgo && <p className="text-muted-foreground">আপডেট: {updatedAgo}</p>}
            </>
          ) : (
            <>
              <p className="text-muted-foreground font-semibold">রাইডার এখনো রওনা দেয়নি</p>
              {restEtaText && routeKm != null && (
                <p className="text-muted-foreground">🏪 → 🏠 {restEtaText} · {fmtKm(routeKm)}</p>
              )}
            </>
          )}
        </div>

        <button
          onClick={openInGoogleMaps}
          className="pointer-events-auto bg-primary text-primary-foreground rounded-md px-2.5 py-1.5 text-[11px] font-semibold shadow border border-primary/40 hover:bg-primary/90 flex items-center gap-1"
        >
          <Navigation className="w-3 h-3" />
          Google Maps
          <ExternalLink className="w-3 h-3 opacity-70" />
        </button>
      </div>

      {/* Bottom legend with distances */}
      {(routeKm != null || riderToCustomerKm != null) && (
        <div
          className="absolute bottom-2 left-2 right-2 flex flex-wrap gap-1.5 pointer-events-none"
          style={{ zIndex: 500 }}
        >
          {routeKm != null && (
            <span className="bg-background/95 backdrop-blur rounded px-2 py-0.5 text-[10px] shadow border">
              🏪 → 🏠 {fmtKm(routeKm)}
            </span>
          )}
          {riderToCustomerKm != null && (
            <span className="bg-background/95 backdrop-blur rounded px-2 py-0.5 text-[10px] shadow border">
              🛵 → 🏠 {fmtKm(riderToCustomerKm)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
