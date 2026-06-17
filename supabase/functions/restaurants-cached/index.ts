// Edge-cached restaurants endpoint. Same TTL/SWR/ETag pattern as menu-cached.
// Owner write hook: ?purge=1 invalidates the entry for a given restaurant_id or slug.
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

async function fetchById(rid: string) {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await sb
    .from("restaurants")
    .select("*")
    .eq("id", rid)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("restaurant not found");
  const payload = { restaurant: data, cached_at: Date.now() };
  const body = JSON.stringify(payload);
  return { payload, body, etag: makeEtag(body) };
}

async function fetchBySlug(slug: string) {
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await sb
    .from("restaurants")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("restaurant not found");
  const payload = { restaurant: data, cached_at: Date.now() };
  const body = JSON.stringify(payload);
  return { payload, body, etag: makeEtag(body) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const rid = url.searchParams.get("restaurant_id");
    const slug = url.searchParams.get("slug");
    if (!rid && !slug) {
      return new Response(JSON.stringify({ error: "restaurant_id or slug required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const cacheKey = rid ? `id:${rid}` : `slug:${slug}`;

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
      origin: () => (rid ? fetchById(rid) : fetchBySlug(slug!)),
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
