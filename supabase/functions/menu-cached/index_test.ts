// Automated test: verifies menu-cached FRESH/STALE/MISS + ETag 304 behavior.
// Tests the shared edge-cache module in isolation so we don't depend on a live
// Supabase project — origin is faked via an injected function.
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  createCacheStore,
  handleCached,
  makeEtag,
  DEFAULT_TIERS,
} from "../_shared/edge-cache.ts";

function makeOrigin(seed = 1) {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    fn: async () => {
      calls++;
      const payload = { items: [{ id: "x" }], v: seed, n: calls };
      const body = JSON.stringify(payload);
      return { payload, body, etag: makeEtag(body) };
    },
  };
}

Deno.test("MISS → HIT → HIT-304 with ETag", async () => {
  const store = createCacheStore();
  const o = makeOrigin();

  // 1. cold MISS
  const r1 = await handleCached({
    req: new Request("http://x/?restaurant_id=r1"),
    cacheKey: "r1",
    store,
    origin: o.fn,
  });
  assertEquals(r1.status, 200);
  assertEquals(r1.headers.get("X-Cache"), "MISS");
  const etag = r1.headers.get("ETag")!;
  assert(etag.startsWith('W/"'));
  await r1.text();
  assertEquals(o.calls, 1);

  // 2. warm HIT
  const r2 = await handleCached({
    req: new Request("http://x/?restaurant_id=r1"),
    cacheKey: "r1",
    store,
    origin: o.fn,
  });
  assertEquals(r2.status, 200);
  assertEquals(r2.headers.get("X-Cache"), "HIT");
  assertEquals(r2.headers.get("ETag"), etag);
  await r2.text();
  assertEquals(o.calls, 1, "no extra origin call on HIT");

  // 3. HIT-304 with If-None-Match
  const r3 = await handleCached({
    req: new Request("http://x/?restaurant_id=r1", {
      headers: { "if-none-match": etag },
    }),
    cacheKey: "r1",
    store,
    origin: o.fn,
  });
  assertEquals(r3.status, 304);
  assertEquals(r3.headers.get("X-Cache"), "HIT-304");
  assertEquals(r3.headers.get("ETag"), etag);
  await r3.text();
  assertEquals(o.calls, 1);
});

Deno.test("STALE-REVALIDATING serves stale + refreshes in background", async () => {
  const store = createCacheStore();
  const o = makeOrigin();
  // Seed cache then artificially age it past FRESH but within STALE
  await (await handleCached({
    req: new Request("http://x/"),
    cacheKey: "k",
    store,
    origin: o.fn,
  })).text();
  const entry = store.cache.get("k")!;
  entry.storedAt = Date.now() - (DEFAULT_TIERS.FRESH_TTL_MS + 5_000);

  const r = await handleCached({
    req: new Request("http://x/"),
    cacheKey: "k",
    store,
    origin: o.fn,
  });
  assertEquals(r.status, 200);
  assertEquals(r.headers.get("X-Cache"), "STALE-REVALIDATING");
  const ageHeader = parseInt(r.headers.get("Age") ?? "0", 10);
  assert(ageHeader >= 120, `Age should be ≥ FRESH window, got ${ageHeader}`);
  await r.text();
});

Deno.test("STALE-ON-ERROR falls back when origin throws", async () => {
  const store = createCacheStore();
  const o = makeOrigin();
  await (await handleCached({
    req: new Request("http://x/"),
    cacheKey: "k",
    store,
    origin: o.fn,
  })).text();
  // Age past STALE so it must hit origin synchronously
  const entry = store.cache.get("k")!;
  entry.storedAt = Date.now() - (DEFAULT_TIERS.STALE_TTL_MS + 5_000);

  const failing = async () => {
    throw new Error("origin down");
  };
  const r = await handleCached({
    req: new Request("http://x/"),
    cacheKey: "k",
    store,
    origin: failing,
  });
  assertEquals(r.status, 200);
  assertEquals(r.headers.get("X-Cache"), "STALE-ON-ERROR");
  await r.text();
});

Deno.test("MISS-304 short-circuits when client already has the freshly-computed ETag", async () => {
  const store = createCacheStore();
  const o = makeOrigin();
  // pre-compute etag of what origin will return
  const preview = await o.fn();
  const store2 = createCacheStore(); // empty so it MISSes
  const o2 = {
    fn: async () => preview,
  };
  const r = await handleCached({
    req: new Request("http://x/", { headers: { "if-none-match": preview.etag } }),
    cacheKey: "k",
    store: store2,
    origin: o2.fn,
  });
  assertEquals(r.status, 304);
  assertEquals(r.headers.get("X-Cache"), "MISS-304");
  await r.text();
});
