import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useLiveCityFleet } from '@/hooks/usePhase4Admin';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MapPin, Bike, Package, RefreshCw, Flame } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const riderIcon = L.divIcon({
  className: '',
  html: `<div style="background:hsl(217 91% 60%);color:#fff;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);font-size:14px">🏍</div>`,
  iconSize: [28, 28], iconAnchor: [14, 14],
});
const orderIcon = L.divIcon({
  className: '',
  html: `<div style="background:hsl(346 77% 49%);color:#fff;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);font-size:12px">📦</div>`,
  iconSize: [24, 24], iconAnchor: [12, 12],
});

export default function AdminLiveCity() {
  const { data, isLoading, dataUpdatedAt, isFetching } = useLiveCityFleet();
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<L.LayerGroup | null>(null);
  const [heatOn, setHeatOn] = useState(false);

  const riders = data?.riders ?? [];
  const orders = data?.orders ?? [];

  const center = useMemo<[number, number]>(() => {
    const r = riders.find((x: any) => x.current_lat && x.current_lng);
    if (r) return [Number(r.current_lat), Number(r.current_lng)];
    const o = orders.find((x: any) => x.customer_lat && x.customer_lng);
    if (o) return [Number(o.customer_lat), Number(o.customer_lng)];
    return [23.8103, 90.4125];
  }, [riders, orders]);

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return;
    mapRef.current = L.map(mapEl.current).setView(center, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
    }).addTo(mapRef.current);
    layerRef.current = L.layerGroup().addTo(mapRef.current);
    return () => { mapRef.current?.remove(); mapRef.current = null; };
  }, [center]);

  useEffect(() => {
    if (!layerRef.current || !mapRef.current) return;
    layerRef.current.clearLayers();
    for (const r of riders) {
      if (!r.current_lat || !r.current_lng) continue;
      L.marker([Number(r.current_lat), Number(r.current_lng)], { icon: riderIcon })
        .bindPopup(`<b>🏍 ${r.name || 'Rider'}</b><br/>${r.phone || ''}<br/><small>Online</small>`)
        .addTo(layerRef.current);
    }
    for (const o of orders) {
      const lat = o.rider_lat || o.customer_lat;
      const lng = o.rider_lng || o.customer_lng;
      if (!lat || !lng) continue;
      L.marker([Number(lat), Number(lng)], { icon: orderIcon })
        .bindPopup(`<b>📦 ${o.order_code}</b><br/>${o.customer_name || ''}<br/>৳${o.total} · <i>${o.status}</i>`)
        .addTo(layerRef.current);
    }
  }, [riders, orders]);

  // Demand heatmap: bucket order locations into ~500m cells, render circles by density
  useEffect(() => {
    if (!mapRef.current) return;
    if (heatLayerRef.current) { heatLayerRef.current.remove(); heatLayerRef.current = null; }
    if (!heatOn) return;
    const buckets = new Map<string, { lat: number; lng: number; n: number }>();
    for (const o of orders) {
      const lat = Number(o.customer_lat ?? o.rider_lat);
      const lng = Number(o.customer_lng ?? o.rider_lng);
      if (!isFinite(lat) || !isFinite(lng)) continue;
      const bLat = Math.round(lat * 200) / 200; // ~500m
      const bLng = Math.round(lng * 200) / 200;
      const key = `${bLat},${bLng}`;
      const prev = buckets.get(key);
      if (prev) prev.n += 1;
      else buckets.set(key, { lat: bLat, lng: bLng, n: 1 });
    }
    const layer = L.layerGroup().addTo(mapRef.current);
    const maxN = Math.max(1, ...Array.from(buckets.values()).map((b) => b.n));
    for (const b of buckets.values()) {
      const intensity = b.n / maxN; // 0..1
      const color = intensity > 0.66 ? '#dc2626' : intensity > 0.33 ? '#f59e0b' : '#facc15';
      L.circle([b.lat, b.lng], {
        radius: 350 + intensity * 400,
        color, fillColor: color, fillOpacity: 0.25 + intensity * 0.35, weight: 1,
      }).bindPopup(`<b>🔥 Demand</b><br/>${b.n}টি order এই এলাকায়`).addTo(layer);
    }
    heatLayerRef.current = layer;
  }, [orders, heatOn]);


  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2"><MapPin className="h-6 w-6" /> Live City Map</h1>
          <p className="text-sm text-muted-foreground mt-1">Online riders + active orders। 15s auto-refresh।</p>
        </div>
        <div className="flex items-center gap-3">
          <Button size="sm" variant={heatOn ? 'default' : 'outline'} onClick={() => setHeatOn((v) => !v)} className="h-8">
            <Flame className="h-3.5 w-3.5 mr-1" /> {heatOn ? 'Heatmap ON' : 'Demand Heatmap'}
          </Button>
          <div className="text-xs text-muted-foreground flex items-center gap-1">
            <RefreshCw className={`h-3 w-3 ${isFetching ? 'animate-spin' : ''}`} />
            {dataUpdatedAt ? `Updated ${formatDistanceToNow(dataUpdatedAt, { addSuffix: true })}` : '—'}
          </div>
        </div>

      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Card><CardContent className="p-3">
          <div className="text-xs text-muted-foreground flex items-center gap-1"><Bike className="h-3 w-3" /> Online Riders</div>
          <div className="text-2xl font-extrabold">{riders.length}</div>
        </CardContent></Card>
        <Card><CardContent className="p-3">
          <div className="text-xs text-muted-foreground flex items-center gap-1"><Package className="h-3 w-3" /> Active Orders</div>
          <div className="text-2xl font-extrabold">{orders.length}</div>
        </CardContent></Card>
        <Card><CardContent className="p-3">
          <div className="text-xs text-muted-foreground">On the way</div>
          <div className="text-2xl font-extrabold">{orders.filter((o: any) => ['picked_up', 'on_the_way'].includes(o.status)).length}</div>
        </CardContent></Card>
        <Card><CardContent className="p-3">
          <div className="text-xs text-muted-foreground">Pending pickup</div>
          <div className="text-2xl font-extrabold">{orders.filter((o: any) => ['pending', 'preparing', 'ready'].includes(o.status)).length}</div>
        </CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div ref={mapEl} className="w-full h-[60vh] rounded-lg" />
        </CardContent>
      </Card>

      {isLoading && <p className="text-sm text-muted-foreground">Loading fleet...</p>}

      <div className="grid md:grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-3">
            <h3 className="font-semibold mb-2 text-sm">Active Orders</h3>
            <div className="space-y-1 max-h-72 overflow-y-auto">
              {orders.map((o: any) => (
                <div key={o.id} className="text-xs flex items-center justify-between border-b border-border/50 py-1">
                  <span className="font-mono">{o.order_code}</span>
                  <Badge variant="outline" className="text-[10px]">{o.status}</Badge>
                  <span>৳{o.total}</span>
                </div>
              ))}
              {orders.length === 0 && <p className="text-xs text-muted-foreground">No active orders.</p>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <h3 className="font-semibold mb-2 text-sm">Online Riders</h3>
            <div className="space-y-1 max-h-72 overflow-y-auto">
              {riders.map((r: any) => (
                <div key={r.id} className="text-xs flex items-center justify-between border-b border-border/50 py-1">
                  <span>🏍 {r.name}</span>
                  <span className="text-muted-foreground">{r.phone}</span>
                </div>
              ))}
              {riders.length === 0 && <p className="text-xs text-muted-foreground">No riders online.</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
