import { useState, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTranslation } from 'react-i18next';
import { Trans } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { MapPin, Users, Activity, Loader2, AlertTriangle } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useCustomerLocationPings, clusterPings } from '@/hooks/useCustomerLocationPings';
import { reverseGeocode } from '@/lib/locationPing';
import { cn } from '@/lib/utils';

// Fix default marker icon (Vite/Leaflet quirk)
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const RANGES = [
  { label: '7d', value: 7 },
  { label: '30d', value: 30 },
  { label: '90d', value: 90 },
];

export default function HotZoneMap() {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const [days, setDays] = useState(30);
  const { data: clusters = [], isLoading } = useCustomerLocationPings(restaurant?.id, days);
  const [topAreaNames, setTopAreaNames] = useState<Record<string, string>>({});
  const mapElementRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterLayerRef = useRef<L.LayerGroup | null>(null);
  const restaurantLayerRef = useRef<L.LayerGroup | null>(null);

  // clusters now arrive pre-aggregated from the server
  const totalPings = useMemo(() => clusters.reduce((s, c) => s + c.count, 0), [clusters]);
  const topClusters = clusters.slice(0, 10);

  const center: [number, number] = useMemo(() => {
    if (restaurant?.latitude && restaurant?.longitude) {
      return [Number(restaurant.latitude), Number(restaurant.longitude)];
    }
    if (clusters[0]) return [clusters[0].lat, clusters[0].lng];
    return [23.8103, 90.4125];
  }, [restaurant, clusters]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const top5 = clusters.slice(0, 5);
      const result: Record<string, string> = {};
      for (const c of top5) {
        const key = `${c.lat.toFixed(3)},${c.lng.toFixed(3)}`;
        if (topAreaNames[key]) continue;
        const name = await reverseGeocode(c.lat, c.lng);
        if (name) result[key] = name;
        await new Promise((r) => setTimeout(r, 350));
      }
      if (!cancelled && Object.keys(result).length > 0) {
        setTopAreaNames((p) => ({ ...p, ...result }));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clusters.length]);

  const maxCount = clusters[0]?.count ?? 1;
  const radiusFor = (count: number) => 6 + (count / maxCount) * 22;
  const colorFor = (count: number) => {
    const ratio = count / maxCount;
    if (ratio > 0.66) return 'hsl(var(--destructive))';
    if (ratio > 0.33) return 'hsl(var(--accent))';
    return 'hsl(var(--primary))';
  };

  useEffect(() => {
    if (!mapElementRef.current || mapRef.current || isLoading || totalPings === 0) return;

    const map = L.map(mapElementRef.current, {
      center,
      zoom: 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    clusterLayerRef.current = L.layerGroup().addTo(map);
    restaurantLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    requestAnimationFrame(() => {
      map.invalidateSize();
    });

    return () => {
      clusterLayerRef.current?.clearLayers();
      restaurantLayerRef.current?.clearLayers();
      clusterLayerRef.current = null;
      restaurantLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [center, isLoading, totalPings]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, mapRef.current.getZoom(), { animate: false });
    requestAnimationFrame(() => {
      mapRef.current?.invalidateSize();
    });
  }, [center]);

  useEffect(() => {
    if (!mapRef.current || !clusterLayerRef.current || !restaurantLayerRef.current) return;

    clusterLayerRef.current.clearLayers();
    restaurantLayerRef.current.clearLayers();

    if (restaurant?.latitude && restaurant?.longitude) {
      const marker = L.marker([Number(restaurant.latitude), Number(restaurant.longitude)]);
      marker.bindPopup(`<strong>${restaurant.name}</strong><br />${t('ownerHotZone.yourRestaurant')}`);
      marker.addTo(restaurantLayerRef.current);
    }

    clusters.forEach((c) => {
      const circle = L.circleMarker([c.lat, c.lng], {
        radius: radiusFor(c.count),
        color: colorFor(c.count),
        fillColor: colorFor(c.count),
        fillOpacity: 0.55,
        weight: 1,
      });
      circle.bindTooltip(`<strong>${c.count} visits</strong>`, { direction: 'top' });
      circle.addTo(clusterLayerRef.current!);
    });
  }, [clusters, restaurant, maxCount]);

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-7xl">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <MapPin className="w-6 h-6 text-primary" /> {t('ownerHotZone.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('ownerHotZone.subtitle')}
          </p>
        </div>
        <div className="flex gap-1 bg-secondary rounded-lg p-1">
          {RANGES.map((r) => (
            <button
              key={r.value}
              onClick={() => setDays(r.value)}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-md transition-colors',
                days === r.value ? 'bg-background shadow' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {!restaurant?.latitude && (
        <Card className="p-4 border-amber-500/40 bg-amber-500/5 text-sm flex gap-2 items-start">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>{t('ownerHotZone.noGpsTitle')}</strong>{' '}
            <Trans
              i18nKey="ownerHotZone.noGpsBody"
              components={{ 1: <a href="/owner/branding" className="text-primary underline" /> }}
            />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Users className="w-3.5 h-3.5" />{t('ownerHotZone.totalVisits')}</div>
          <p className="text-2xl font-extrabold mt-1">{totalPings}</p>
          <p className="text-[10px] text-muted-foreground">{t('ownerHotZone.lastDays', { days })}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Activity className="w-3.5 h-3.5" />{t('ownerHotZone.uniqueZones')}</div>
          <p className="text-2xl font-extrabold mt-1">{clusters.length}</p>
          <p className="text-[10px] text-muted-foreground">{t('ownerHotZone.gridHint')}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><MapPin className="w-3.5 h-3.5" />{t('ownerHotZone.topZone')}</div>
          <p className="text-2xl font-extrabold mt-1">{topClusters[0]?.count ?? 0}</p>
          <p className="text-[10px] text-muted-foreground truncate">
            {topClusters[0] ? (topAreaNames[`${topClusters[0].lat.toFixed(3)},${topClusters[0].lng.toFixed(3)}`] ?? t('ownerHotZone.loading')) : '—'}
          </p>
        </Card>
      </div>

      <Card className="p-0 overflow-hidden h-[480px]">
        {isLoading ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : totalPings === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2">
            <MapPin className="w-12 h-12 text-muted-foreground" />
            <p className="font-bold">{t('ownerHotZone.noPingsTitle')}</p>
            <p className="text-sm text-muted-foreground max-w-md">
              {t('ownerHotZone.noPingsBody')}
            </p>
          </div>
        ) : (
          <div ref={mapElementRef} className="h-full w-full" />
        )}
      </Card>

      {topClusters.length > 0 && (
        <Card className="p-4">
          <h3 className="font-bold mb-3">{t('ownerHotZone.topZonesHeading')}</h3>
          <div className="space-y-2">
            {topClusters.map((c, i) => {
              const key = `${c.lat.toFixed(3)},${c.lng.toFixed(3)}`;
              const name = topAreaNames[key];
              const pct = ((c.count / totalPings) * 100).toFixed(1);
              return (
                <div key={key} className="flex items-center gap-3 p-2 rounded-lg bg-secondary/40">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-primary-foreground font-bold text-xs shrink-0"
                    style={{ background: colorFor(c.count) }}
                  >
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{name ?? `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`}</p>
                    <p className="text-xs text-muted-foreground">{t('ownerHotZone.visitsCount', { count: c.count, pct })}</p>
                  </div>
                  <div className="w-24 h-2 bg-background rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(c.count / maxCount) * 100}%`, background: colorFor(c.count) }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
