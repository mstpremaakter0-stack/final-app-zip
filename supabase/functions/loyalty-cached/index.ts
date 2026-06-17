// Edge-cached active loyalty offer for a restaurant.
// Mirrors menu-cached's FRESH/STALE-SWR/MISS/ERROR pattern with ETag + 304.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  corsHeaders,
  createCacheStore,
  handleCached,
  makeEtag,
} from "../_shared/edge-cache.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const store = createCacheStore(500);

async function fetchOffer(rid: string) {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await sb.rpc("get_active_loyalty_offer", {
    _restaurant_id: rid,
  });
  if (error) throw error;
  const payload = { restaurant_id: rid, offer: data ?? null, cached_at: Date.now() };
  const body = JSON.stringify(payload);
  return { payload, body, etag: makeEtag(body) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const rid = url.searchParams.get("restaurant_id");
    if (!rid) {
      return new Response(JSON.stringify({ error: "restaurant_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const cacheKey = `loy:${rid}`;
    if (url.searchParams.get("purge") === "1") {
      store.cache.delete(cacheKey);
      return new Response(JSON.stringify({ purged: true, key: cacheKey }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return await handleCached({
      req,
      cacheKey,
      store,
      origin: () => fetchOffer(rid),
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
