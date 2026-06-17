/**
 * Edge cache invalidation + instrumented fetch.
 *
 * Three cached endpoints share the same TTL/SWR/ETag pattern:
 *   - menu-cached       (menu_items per restaurant)
 *   - restaurants-cached (single restaurant row)
 *   - loyalty-cached    (active loyalty offer)
 *
 * Owner writes call purgeEdge*() helpers below (fire-and-forget).
 * Reads can go through fetchCached() to log X-Cache/Age into a local
 * ring buffer that the admin Cache Metrics page consumes.
 */
type EdgeFn = "menu-cached" | "restaurants-cached" | "loyalty-cached";

function env() {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  return { url, key };
}

function purge(fn: EdgeFn, params: Record<string, string>) {
  const { url, key } = env();
  if (!url || !key) return;
  const qs = new URLSearchParams({ ...params, purge: "1" }).toString();
  fetch(`${url}/functions/v1/${fn}?${qs}`, {
    method: "GET",
    headers: { apikey: key },
    keepalive: true,
  }).catch(() => { /* ignore */ });
}

export function purgeEdgeMenuCache(restaurantId: string | null | undefined) {
  if (!restaurantId) return;
  purge("menu-cached", { restaurant_id: restaurantId });
}
function purgeEdgeRestaurantCache(restaurantId: string | null | undefined) {
  if (!restaurantId) return;
  purge("restaurants-cached", { restaurant_id: restaurantId });
}
export function purgeEdgeLoyaltyCache(restaurantId: string | null | undefined) {
  if (!restaurantId) return;
  purge("loyalty-cached", { restaurant_id: restaurantId });
}

// ─────────────────────── Cache metrics ring buffer ────────────────────────
// Lives in localStorage so the admin dashboard can read it without a backend.
// Bounded so it never grows unbounded on long sessions.

export type CacheStatus =
  | "HIT" | "HIT-304" | "STALE-REVALIDATING" | "MISS" | "MISS-304" | "STALE-ON-ERROR" | "UNKNOWN";

export type CacheSample = {
  endpoint: EdgeFn;
  status: CacheStatus;
  age: number | null;          // seconds, from Age header
  durationMs: number;          // wall-clock fetch duration
  ts: number;                  // epoch ms
};

const LS_KEY = "flavor.cacheMetrics.v1";
const MAX_SAMPLES = 500;

function readBuffer(): CacheSample[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function writeBuffer(arr: CacheSample[]) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(arr.slice(-MAX_SAMPLES))); }
  catch { /* quota */ }
}

function recordCacheSample(s: CacheSample) {
  const buf = readBuffer();
  buf.push(s);
  writeBuffer(buf);
  window.dispatchEvent(new CustomEvent("flavor:cache-sample", { detail: s }));
}

export function readCacheSamples(): CacheSample[] {
  return readBuffer();
}

export function clearCacheSamples() {
  writeBuffer([]);
  window.dispatchEvent(new CustomEvent("flavor:cache-sample", { detail: null }));
}

/**
 * Instrumented fetch — calls one of the cached edge functions and records
 * X-Cache / Age / duration into the local ring buffer.
 */
export async function fetchCached(
  fn: EdgeFn,
  params: Record<string, string>,
  init?: RequestInit,
): Promise<Response> {
  const { url, key } = env();
  if (!url || !key) throw new Error("Supabase env not configured");
  const qs = new URLSearchParams(params).toString();
  const start = performance.now();
  const res = await fetch(`${url}/functions/v1/${fn}?${qs}`, {
    ...init,
    headers: { apikey: key, ...(init?.headers || {}) },
  });
  const status = (res.headers.get("x-cache") ?? "UNKNOWN").toUpperCase() as CacheStatus;
  const ageHeader = res.headers.get("age");
  recordCacheSample({
    endpoint: fn,
    status,
    age: ageHeader ? Number(ageHeader) : null,
    durationMs: Math.round(performance.now() - start),
    ts: Date.now(),
  });
  return res;
}
