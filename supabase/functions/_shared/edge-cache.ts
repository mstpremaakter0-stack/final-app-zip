// Shared edge-cache primitives used by menu-cached, restaurants-cached, loyalty-cached.
// Implements: in-memory map + FRESH/STALE-SWR/ERROR tiers, ETag/304, LRU eviction,
// background refresh via EdgeRuntime.waitUntil.

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, if-none-match",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Expose-Headers": "x-cache, etag, age",
};

export const CACHE_CONTROL_DEFAULT =
  "public, max-age=60, s-maxage=120, stale-while-revalidate=600, stale-if-error=86400";
export const CACHE_CONTROL_ERROR =
  "public, max-age=10, stale-if-error=86400";

export type Entry = {
  data: unknown;
  etag: string;
  storedAt: number;
  lastAccess: number;
  refreshing: boolean;
};

export function djb2(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(36);
}

export function makeEtag(body: string): string {
  return `W/"${djb2(body)}"`;
}

export function createCacheStore(maxEntries = 500) {
  const cache = new Map<string, Entry>();
  function evict() {
    if (cache.size <= maxEntries) return;
    const oldest = [...cache.entries()].sort((a, b) => a[1].lastAccess - b[1].lastAccess)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  function store(key: string, etag: string, data: unknown) {
    const now = Date.now();
    cache.set(key, { data, etag, storedAt: now, lastAccess: now, refreshing: false });
    evict();
  }
  return { cache, store, evict };
}

export function scheduleBackground(task: Promise<void>) {
  // @ts-ignore — Deno Deploy may expose EdgeRuntime.waitUntil
  if (typeof (globalThis as any).EdgeRuntime?.waitUntil === "function") {
    (globalThis as any).EdgeRuntime.waitUntil(task);
  }
}

export type CacheTiers = {
  FRESH_TTL_MS: number;
  STALE_TTL_MS: number;
  ERROR_TTL_MS: number;
};

export const DEFAULT_TIERS: CacheTiers = {
  FRESH_TTL_MS: 120_000,
  STALE_TTL_MS: 10 * 60_000,
  ERROR_TTL_MS: 24 * 60 * 60_000,
};

/**
 * Handle a cacheable GET request with the standard FRESH/STALE/MISS/ERROR flow.
 * `origin` must return { payload, body, etag } and may throw.
 */
export async function handleCached(opts: {
  req: Request;
  cacheKey: string;
  store: ReturnType<typeof createCacheStore>;
  origin: () => Promise<{ payload: unknown; body: string; etag: string }>;
  tiers?: CacheTiers;
}): Promise<Response> {
  const { req, cacheKey, store, origin } = opts;
  const tiers = opts.tiers ?? DEFAULT_TIERS;
  const now = Date.now();
  const entry = store.cache.get(cacheKey);
  const age = entry ? now - entry.storedAt : Infinity;
  const ifNoneMatch = req.headers.get("if-none-match");

  // 1. FRESH
  if (entry && age < tiers.FRESH_TTL_MS) {
    entry.lastAccess = now;
    if (ifNoneMatch === entry.etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ...corsHeaders,
          ETag: entry.etag,
          "Cache-Control": CACHE_CONTROL_DEFAULT,
          "X-Cache": "HIT-304",
          Age: Math.floor(age / 1000).toString(),
        },
      });
    }
    return new Response(JSON.stringify(entry.data), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": CACHE_CONTROL_DEFAULT,
        ETag: entry.etag,
        "X-Cache": "HIT",
        Age: Math.floor(age / 1000).toString(),
      },
    });
  }

  // 2. STALE-SWR
  if (entry && age < tiers.STALE_TTL_MS) {
    entry.lastAccess = now;
    if (!entry.refreshing) {
      entry.refreshing = true;
      const task = (async () => {
        try {
          const { payload, etag } = await origin();
          store.store(cacheKey, etag, payload);
        } catch {
          const e = store.cache.get(cacheKey);
          if (e) e.refreshing = false;
        }
      })();
      scheduleBackground(task);
    }
    return new Response(JSON.stringify(entry.data), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": CACHE_CONTROL_DEFAULT,
        ETag: entry.etag,
        "X-Cache": "STALE-REVALIDATING",
        Age: Math.floor(age / 1000).toString(),
      },
    });
  }

  // 3. MISS / EXPIRED — sync fetch, fall back to stale-on-error
  try {
    const { payload, body, etag } = await origin();
    store.store(cacheKey, etag, payload);
    if (ifNoneMatch === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ...corsHeaders,
          ETag: etag,
          "Cache-Control": CACHE_CONTROL_DEFAULT,
          "X-Cache": "MISS-304",
        },
      });
    }
    return new Response(body, {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": CACHE_CONTROL_DEFAULT,
        ETag: etag,
        "X-Cache": "MISS",
      },
    });
  } catch (err) {
    if (entry && age < tiers.ERROR_TTL_MS) {
      return new Response(JSON.stringify(entry.data), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Cache-Control": CACHE_CONTROL_ERROR,
          ETag: entry.etag,
          "X-Cache": "STALE-ON-ERROR",
          Age: Math.floor(age / 1000).toString(),
        },
      });
    }
    throw err;
  }
}
