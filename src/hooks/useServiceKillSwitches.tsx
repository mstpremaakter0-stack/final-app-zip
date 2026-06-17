import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

interface Switch {
  key: string;
  enabled: boolean;
}

interface Override {
  restaurant_id: string;
  service_key: string;
  enabled: boolean;
}

let cache: { switches: Switch[]; overrides: Override[] } | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

const load = async (): Promise<void> => {
  if (inflight) return inflight;
  inflight = (async () => {
    const [s, o] = await Promise.all([
      supabase.from("service_kill_switches").select("key,enabled").limit(200),
      supabase.from("restaurant_service_overrides").select("restaurant_id,service_key,enabled").limit(5000),
    ]);
    cache = {
      switches: (s.data ?? []) as Switch[],
      overrides: (o.data ?? []) as Override[],
    };
    listeners.forEach((fn) => fn());
  })();
  await inflight;
  inflight = null;
};

// Phase 1a: polling (60s) instead of realtime — admin-edited rarely
let pollTimer: ReturnType<typeof setInterval> | null = null;
const subscribe = () => {
  if (pollTimer) return;
  const tick = () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    cache = null;
    load();
  };
  pollTimer = setInterval(tick, 60_000 + Math.floor(Math.random() * 5_000));
};

export const isServiceEnabled = (key: string, restaurantId?: string | null): boolean => {
  if (!cache) return true; // optimistic until loaded
  if (restaurantId) {
    const o = cache.overrides.find((x) => x.restaurant_id === restaurantId && x.service_key === key);
    if (o) return o.enabled;
  }
  const s = cache.switches.find((x) => x.key === key);
  return s ? s.enabled : true;
};

export const useServiceEnabled = (key: string, restaurantId?: string | null) => {
  const [, force] = useState(0);

  useEffect(() => {
    subscribe();
    if (!cache) load();
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => { listeners.delete(fn); };
  }, []);

  return isServiceEnabled(key, restaurantId);
};

export const refreshServiceSwitches = async () => {
  cache = null;
  await load();
};
