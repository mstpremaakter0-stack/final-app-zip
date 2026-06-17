import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from './customerDevice';
import { isServiceEnabled } from '@/hooks/useServiceKillSwitches';

const SENT_KEY_PREFIX = 'flavor_loc_sent_';

interface PingArgs {
  restaurantId: string;
  source?: 'menu' | 'order' | 'review';
  orderId?: string;
}

/**
 * Asks for geolocation (silent if previously denied) and records a single ping.
 * - One ping per (device, restaurant, source) per 24h to avoid spam.
 * - Fails silently if user denies permission or geolocation unsupported.
 */
export const recordCustomerLocationPing = async ({ restaurantId, source = 'menu', orderId }: PingArgs): Promise<void> => {
  if (!isServiceEnabled('location_ping', restaurantId)) return;
  if (!('geolocation' in navigator)) return;

  const sentKey = `${SENT_KEY_PREFIX}${restaurantId}_${source}`;
  try {
    const last = localStorage.getItem(sentKey);
    if (last && Date.now() - Number(last) < 24 * 3600 * 1000) return;
  } catch { /* ignore */ }

  // Wrap geolocation in promise with short timeout
  const position = await new Promise<GeolocationPosition | null>((resolve) => {
    const t = setTimeout(() => resolve(null), 8000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(t); resolve(p); },
      () => { clearTimeout(t); resolve(null); },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 5 * 60 * 1000 }
    );
  });

  if (!position) return;

  try {
    const { error } = await (supabase as any).from('customer_location_pings').insert({
      restaurant_id: restaurantId,
      device_id: getDeviceId(),
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy_m: position.coords.accuracy,
      source,
      order_id: orderId ?? null,
    });
    if (!error) {
      try { localStorage.setItem(sentKey, String(Date.now())); } catch { /* ignore */ }
    }
  } catch {
    /* ignore */
  }
};

/** Reverse-geocode lat/lng to "City, Country" using free Open-Meteo geocoding */
export const reverseGeocode = async (lat: number, lng: number): Promise<string | null> => {
  try {
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lng}&language=en&count=1`);
    if (!r.ok) return null;
    const j = await r.json();
    const place = j?.results?.[0];
    if (!place) return null;
    return [place.name, place.admin1].filter(Boolean).join(', ');
  } catch {
    return null;
  }
};
