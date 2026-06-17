// Edge-cached menu endpoint — uses shared edge-cache primitives.
// See supabase/functions/_shared/edge-cache.ts for the FRESH/STALE/MISS/ERROR
// + ETag/304 + background SWR logic.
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
// slug → resolved restaurant id (process-lifetime)
const slugIdCache = new Map<string, string>();

async function fetchMenu(rid: string) {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data: items, error } = await sb
    .from("menu_items")
    .select(
      "id,name,name_bn,description,price,image,category,is_available,is_hot_deal,meal_periods,weather_tags,restaurant_id",
    )
    .eq("restaurant_id", rid)
    .eq("is_available", true);
  if (error) throw error;
  const payload = { restaurant_id: rid, items: items ?? [], cached_at: Date.now() };
  const body = JSON.stringify(payload);
  return { payload, body, etag: makeEtag(body) };
}

async function resolveSlug(slug: string): Promise<string | null> {
  const cached = slugIdCache.get(slug);
  if (cached) return cached;
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data } = await sb
    .from("restaurants").select("id").eq("slug", slug).maybeSingle();
  if (!data) return null;
  slugIdCache.set(slug, data.id);
  return data.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const restaurantId = url.searchParams.get("restaurant_id");
    const slug = url.searchParams.get("slug");
    if (!restaurantId && !slug) {
      return new Response(JSON.stringify({ error: "restaurant_id or slug required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let rid = restaurantId;
    if (!rid && slug) {
      rid = await resolveSlug(slug);
      if (!rid) {
        return new Response(JSON.stringify({ error: "restaurant not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
    const cacheKey = rid!;

    if (url.searchParams.get("purge") === "1") {
      store.cache.delete(cacheKey);
      if (slug) slugIdCache.delete(slug);
      return new Response(JSON.stringify({ purged: true, key: cacheKey }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return await handleCached({
      req,
      cacheKey,
      store,
      origin: () => fetchMenu(rid!),
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
