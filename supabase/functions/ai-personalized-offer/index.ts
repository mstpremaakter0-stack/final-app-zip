// Pure rule-based personalized offer — no AI, no API key, no cost.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface Body {
  restaurant_id: string;
  loyalty_phone?: string;
  device_id?: string;
}

const FOOD_EMOJIS = ["🍔", "🍕", "🍜", "🍛", "🥘", "🍗", "🥗", "🍝", "🍱", "🥙"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { restaurant_id, loyalty_phone, device_id } = (await req.json()) as Body;
    if (!restaurant_id || (!loyalty_phone && !device_id)) {
      return new Response(JSON.stringify({ error: "missing_fields" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // Pull customer's recent orders
    let orders: any[] | null = null;
    let source: "loyalty" | "device" | "popular" = "popular";
    let visitCount = 0;

    if (loyalty_phone) {
      const { data } = await supabase
        .from("orders")
        .select("id, total, created_at, order_items(name, quantity, menu_item_id)")
        .eq("restaurant_id", restaurant_id)
        .eq("customer_phone", loyalty_phone)
        .order("created_at", { ascending: false })
        .limit(10);
      if (data && data.length > 0) {
        orders = data;
        source = "loyalty";
        visitCount = data.length;
      }
    }

    if (!orders && device_id) {
      const { data } = await supabase
        .from("orders")
        .select("id, total, created_at, order_items(name, quantity, menu_item_id)")
        .eq("restaurant_id", restaurant_id)
        .eq("device_id", device_id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (data && data.length > 0) {
        orders = data;
        source = "device";
        visitCount = data.length;
      }
    }

    // Active menu
    const { data: menu, error: menuErr } = await supabase
      .from("menu_items")
      .select("id, name, category, price")
      .eq("restaurant_id", restaurant_id)
      .eq("is_available", true);
    if (menuErr) throw menuErr;
    if (!menu || menu.length < 2) {
      return new Response(JSON.stringify({ offer: null, reason: "not_enough_menu" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Discount based on visit count
    const discount = visitCount >= 5 ? 15 : visitCount >= 2 ? 10 : 5;

    let favoriteItem: string;
    let pairItem: string;

    if (orders && orders.length > 0) {
      // Most-ordered item from history
      const itemCounts: Record<string, { qty: number; category?: string; menu_item_id?: string }> = {};
      orders.forEach((o) =>
        (o.order_items || []).forEach((it: any) => {
          const k = it.name;
          if (!itemCounts[k]) itemCounts[k] = { qty: 0, menu_item_id: it.menu_item_id };
          itemCounts[k].qty += Number(it.quantity || 1);
        }),
      );
      const sorted = Object.entries(itemCounts).sort((a, b) => b[1].qty - a[1].qty);
      favoriteItem = sorted[0]?.[0] || menu[0].name;

      // Find favorite's category, then suggest a different item from same category
      const favMenu = menu.find((m: any) => m.name === favoriteItem);
      const favCategory = favMenu?.category;
      const sameCategoryAlt = menu.find(
        (m: any) => m.category === favCategory && m.name !== favoriteItem,
      );
      // Pair: same category alt OR a different category item
      const otherCategory = menu.find(
        (m: any) => m.category !== favCategory && m.name !== favoriteItem,
      );
      pairItem = (sameCategoryAlt || otherCategory || menu[1])?.name || menu[1].name;
    } else {
      // No history → most popular items globally for this restaurant
      const { data: topItems } = await supabase
        .from("order_items")
        .select("name, quantity, orders!inner(restaurant_id)")
        .eq("orders.restaurant_id", restaurant_id)
        .limit(200);
      const counts: Record<string, number> = {};
      (topItems || []).forEach((i: any) => {
        counts[i.name] = (counts[i.name] || 0) + Number(i.quantity || 1);
      });
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      favoriteItem = sorted[0]?.[0] || menu[0].name;
      pairItem = sorted[1]?.[0] || menu[1]?.name || menu[0].name;
      if (favoriteItem === pairItem) {
        pairItem = menu.find((m: any) => m.name !== favoriteItem)?.name || menu[1].name;
      }
    }

    // Build message
    const emoji = FOOD_EMOJIS[Math.floor(Math.random() * FOOD_EMOJIS.length)];
    let message_bn: string;
    if (source === "loyalty") {
      message_bn = `${favoriteItem}-এর সাথে ${pairItem} নিন — ${discount}% ছাড়! ${emoji}`;
    } else if (source === "device") {
      message_bn = `আবার এসেছেন! ${favoriteItem} + ${pairItem} combo-তে ${discount}% off ${emoji}`;
    } else {
      message_bn = `আমাদের জনপ্রিয় ${favoriteItem} ও ${pairItem} try করুন — ${discount}% ছাড় ${emoji}`;
    }

    return new Response(
      JSON.stringify({
        offer: {
          favorite_item: favoriteItem,
          pair_item: pairItem,
          discount_percent: discount,
          message_bn,
          emoji,
        },
        source,
        order_count: orders?.length || 0,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("ai-personalized-offer error", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
