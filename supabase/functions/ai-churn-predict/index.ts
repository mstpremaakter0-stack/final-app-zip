// Pure rule-based churn prediction — no AI, no API key, no cost.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Body {
  restaurant_id: string;
  inactive_days?: number;
  limit?: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { restaurant_id, inactive_days = 15, limit = 20 } = (await req.json()) as Body;
    if (!restaurant_id) {
      return new Response(JSON.stringify({ error: "missing_restaurant_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: rest } = await admin
      .from("restaurants")
      .select("owner_id, name")
      .eq("id", restaurant_id)
      .single();
    if (!rest || rest.owner_id !== userData.user.id) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cutoff = new Date(Date.now() - inactive_days * 24 * 60 * 60 * 1000).toISOString();
    const { data: profiles } = await admin
      .from("customer_profiles")
      .select("name, phone, last_seen_at, visit_count")
      .eq("restaurant_id", restaurant_id)
      .lt("last_seen_at", cutoff)
      .not("phone", "is", null)
      .gte("visit_count", 1)
      .order("visit_count", { ascending: false })
      .limit(limit);

    const customers = profiles || [];
    if (customers.length === 0) {
      return new Response(
        JSON.stringify({ customers: [], generated_at: new Date().toISOString() }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Enrich with last orders + favorite items
    const enriched = await Promise.all(
      customers.map(async (c) => {
        const { data: orders } = await admin
          .from("orders")
          .select("id, total, created_at, order_items(name, quantity)")
          .eq("restaurant_id", restaurant_id)
          .eq("customer_phone", c.phone!)
          .order("created_at", { ascending: false })
          .limit(3);
        const items = (orders || [])
          .flatMap((o) => (o.order_items || []).map((i: any) => i.name as string))
          .slice(0, 6);
        const daysSince = Math.floor(
          (Date.now() - new Date(c.last_seen_at).getTime()) / 86400000,
        );
        return {
          name: c.name || "অতিথি",
          phone: c.phone!,
          visit_count: c.visit_count,
          days_since_visit: daysSince,
          favorite_items: [...new Set(items)].slice(0, 3),
          orders_count: orders?.length || 0,
        };
      }),
    );

    // Rule-based: loyal (5+ visits) → 15%, casual → 10%
    // Personalized message uses favorite item if known
    const result = enriched.map((c) => {
      const isLoyal = c.visit_count >= 5;
      const discount = isLoyal ? 15 : 10;
      const fav = c.favorite_items[0];
      let message: string;
      if (isLoyal && fav) {
        message = `প্রিয় ${c.name}, আপনাকে ${c.days_since_visit} দিন দেখিনি ${rest.name}-এ! 😔 আপনার পছন্দের ${fav} আবার খেতে আসুন — ${discount}% ছাড় পাবেন।`;
      } else if (fav) {
        message = `প্রিয় ${c.name}, অনেকদিন আসেননি! ${fav} আবার try করুন — ${discount}% ছাড়।`;
      } else if (isLoyal) {
        message = `প্রিয় ${c.name}, আপনি আমাদের পুরোনো অতিথি — ${c.days_since_visit} দিন মিস করছি! ${discount}% ছাড়ে আবার আসুন।`;
      } else {
        message = `প্রিয় ${c.name}, ${rest.name}-এ আবার আসুন — ${discount}% ছাড় অপেক্ষা করছে! 🎁`;
      }
      return {
        ...c,
        ai_message: message,
        discount_percent: discount,
      };
    });

    return new Response(
      JSON.stringify({ customers: result, generated_at: new Date().toISOString() }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("ai-churn-predict error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
