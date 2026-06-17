import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MapPin, ChevronDown, ChevronUp } from 'lucide-react';
import { useOwnerRiderVisibility } from '@/hooks/useOwnerRiderVisibility';

interface Props {
  restaurantId?: string;
  entryUserId?: string;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  radiusKm?: number;
}

const riderIcon = (busy: boolean, stale: boolean) =>
  L.divIcon({
    className: '',
    html: `<div style="background:${stale ? '#dc2626' : busy ? '#f59e0b' : '#10b981'};color:#fff;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);font-size:14px">🛵</div>`,
    iconSize: [30, 30], iconAnchor: [15, 15],
  });

const restIcon = L.divIcon({
  className: '',
  html: `<div style="background:#D6246E;color:#fff;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);font-size:16px">🏪</div>`,
  iconSize: [34, 34], iconAnchor: [17, 17],
});

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function OwnerRiderMap({ restaurantId, entryUserId, restaurantLat, restaurantLng, radiusKm = 10 }: Props) {
  const { data } = useOwnerRiderVisibility(restaurantId, entryUserId);
  const [open, setOpen] = useState(false);
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const center = useMemo<[number, number]>(() => {
    if (restaurantLat && restaurantLng) return [Number(restaurantLat), Number(restaurantLng)];
    return [23.8103, 90.4125];
  }, [restaurantLat, restaurantLng]);

  const ridersInRange = useMemo(() => {
    const list = data?.onlineRiders || [];
    if (!restaurantLat || !restaurantLng) return list;
    return list.filter((r) => {
      if (r.current_lat == null || r.current_lng == null) return false;
      return haversineKm([Number(restaurantLat), Number(restaurantLng)], [r.current_lat, r.current_lng]) <= radiusKm;
    });
  }, [data, restaurantLat, restaurantLng, radiusKm]);

  useEffect(() => {
    if (!open || !mapEl.current || mapRef.current) return;
    mapRef.current = L.map(mapEl.current).setView(center, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OSM' }).addTo(mapRef.current);
    layerRef.current = L.layerGroup().addTo(mapRef.current);
    setTimeout(() => mapRef.current?.invalidateSize(), 100);
    return () => { mapRef.current?.remove(); mapRef.current = null; layerRef.current = null; };
  }, [open, center]);

  useEffect(() => {
    if (!open || !layerRef.current || !mapRef.current) return;
    layerRef.current.clearLayers();

    if (restaurantLat && restaurantLng) {
      L.marker([Number(restaurantLat), Number(restaurantLng)], { icon: restIcon })
        .bindPopup('🏪 আপনার রেস্তোরাঁ')
        .addTo(layerRef.current);
      L.circle([Number(restaurantLat), Number(restaurantLng)], {
        radius: radiusKm * 1000, color: '#D6246E', weight: 1, opacity: 0.4, fillOpacity: 0.05,
      }).addTo(layerRef.current);
    }

    for (const r of ridersInRange) {
      if (r.current_lat == null || r.current_lng == null) continue;
      const m = L.marker([r.current_lat, r.current_lng], {
        icon: riderIcon(r.busy, r.staleness === 'stale'),
      }).bindPopup(
        `<b>🛵 ${r.name}</b><br/>${r.phone}<br/>${r.active_order ? `📦 #${r.active_order.order_code} · ${r.active_order.status}` : '<i>Free</i>'}`
      );
      m.addTo(layerRef.current);

      // Line rider → customer if active delivery
      if (r.active_order && r.active_order.customer_lat != null && r.active_order.customer_lng != null) {
        L.polyline([
          [r.current_lat, r.current_lng],
          [r.active_order.customer_lat, r.active_order.customer_lng],
        ], { color: '#f59e0b', weight: 2, opacity: 0.7, dashArray: '5,5' }).addTo(layerRef.current);
        L.marker([r.active_order.customer_lat, r.active_order.customer_lng], {
          icon: L.divIcon({
            className: '',
            html: `<div style="background:#10b981;color:#fff;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;font-size:11px">🏠</div>`,
            iconSize: [22, 22], iconAnchor: [11, 11],
          }),
        }).bindPopup(`🏠 ${r.active_order.customer_name}`).addTo(layerRef.current);
      }
    }
  }, [open, ridersInRange, restaurantLat, restaurantLng, radiusKm]);

  return (
    <Card className="mb-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between p-3 text-sm font-bold hover:bg-muted/50 transition"
      >
        <span className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-primary" />
          Live Rider Map
          <span className="text-[11px] font-normal text-muted-foreground">
            ({ridersInRange.length} rider {radiusKm} km এর মধ্যে)
          </span>
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {open && (
        <div ref={mapEl} className="w-full h-[50vh] min-h-[300px] rounded-b-lg" />
      )}
      {open && !restaurantLat && (
        <p className="text-xs text-muted-foreground p-3">
          ⚠️ রেস্তোরাঁর location set করুন (Branding → Address) যাতে আশেপাশের riders ফিল্টার করা যায়।
        </p>
      )}
    </Card>
  );
}
