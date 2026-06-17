// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-api-key, content-type, authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const start = Date.now();
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/partner-api/, "").replace(/\/$/, "") || "/";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ua = req.headers.get("user-agent") ?? "";

  const apiKey = req.headers.get("x-api-key") ?? "";
  if (!apiKey) {
    await admin.rpc("log_partner_api_request", { _api_key_id: null, _endpoint: path, _method: req.method, _status: 401, _ip: ip, _ua: ua, _ms: Date.now() - start, _err: "missing X-API-Key" });
    return json({ error: "Missing X-API-Key header" }, 401);
  }
  const keyHash = await sha256(apiKey);
  const { data: keyRows } = await admin.rpc("verify_partner_api_key", { _key_hash: keyHash });
  const key = Array.isArray(keyRows) ? keyRows[0] : keyRows;
  if (!key) {
    await admin.rpc("log_partner_api_request", { _api_key_id: null, _endpoint: path, _method: req.method, _status: 401, _ip: ip, _ua: ua, _ms: Date.now() - start, _err: "invalid key" });
    return json({ error: "Invalid or revoked API key" }, 401);
  }
  // Track last_used_ip + last_used_at (fire & forget)
  admin.from("partner_api_keys").update({ last_used_ip: ip || null, last_used_at: new Date().toISOString() }).eq("id", key.id).then(() => {});
  const scopes: string[] = key.scopes ?? [];
  const requireScope = async (s: string): Promise<boolean> => {
    if (scopes.includes(s)) return true;
    await admin.rpc("log_partner_api_request", { _api_key_id: key.id, _endpoint: path, _method: req.method, _status: 403, _ip: ip, _ua: ua, _ms: Date.now() - start, _err: `missing scope ${s}` });
    return false;
  };

  const finish = async (status: number, body: unknown, err?: string) => {
    await admin.rpc("log_partner_api_request", { _api_key_id: key.id, _endpoint: path, _method: req.method, _status: status, _ip: ip, _ua: ua, _ms: Date.now() - start, _err: err ?? null });
    return json(body, status);
  };

  try {
    // ============= READ ENDPOINTS =============

    // GET /restaurants
    if (req.method === "GET" && path === "/restaurants") {
      if (!(await requireScope("read:menu"))) return json({ error: "Scope read:menu required" }, 403);
      const { data, error } = await admin.from("restaurants").select("id, name, slug, custom_domain, address, phone, tier, is_approved, is_suspended").limit(200);
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /menu
    if (req.method === "GET" && path === "/menu") {
      if (!(await requireScope("read:menu"))) return json({ error: "Scope read:menu required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("menu_items").select("id, restaurant_id, name, name_bn, description, category, price, image, is_available, is_hot_deal").eq("is_available", true).limit(500);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /tables
    if (req.method === "GET" && path === "/tables") {
      if (!(await requireScope("read:menu"))) return json({ error: "Scope read:menu required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("restaurant_tables").select("id, restaurant_id, table_number, qr_token, is_active").limit(500);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /staff
    if (req.method === "GET" && path === "/staff") {
      if (!(await requireScope("read:staff"))) return json({ error: "Scope read:staff required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("staff_members").select("id, restaurant_id, name, role, phone, is_active").limit(500);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /customers
    if (req.method === "GET" && path === "/customers") {
      if (!(await requireScope("read:customers"))) return json({ error: "Scope read:customers required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("customer_profiles").select("id, restaurant_id, name, phone, visit_count, first_seen_at, last_seen_at").order("last_seen_at", { ascending: false }).limit(500);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /loyalty/wallet/:phone
    const walletMatch = path.match(/^\/loyalty\/wallet\/([0-9+]{6,20})$/);
    if (req.method === "GET" && walletMatch) {
      if (!(await requireScope("read:customers"))) return json({ error: "Scope read:customers required" }, 403);
      const { data, error } = await admin.from("customer_wallets").select("phone, points_balance, total_earned, total_redeemed, dob, anniversary").eq("phone", walletMatch[1]).maybeSingle();
      if (error) return finish(500, { error: error.message }, error.message);
      if (!data) return finish(404, { error: "Wallet not found" }, "404");
      return finish(200, { data });
    }

    // GET /reviews
    if (req.method === "GET" && path === "/reviews") {
      if (!(await requireScope("read:reviews"))) return json({ error: "Scope read:reviews required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("customer_reviews").select("id, restaurant_id, rating, comment, sentiment, created_at").order("created_at", { ascending: false }).limit(200);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /inventory
    if (req.method === "GET" && path === "/inventory") {
      if (!(await requireScope("read:inventory"))) return json({ error: "Scope read:inventory required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("inventory_items").select("id, restaurant_id, name, name_bn, unit, current_stock, low_stock_alert, cost_per_unit, supplier").eq("is_active", true).limit(500);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /reservations
    if (req.method === "GET" && path === "/reservations") {
      if (!(await requireScope("read:reservations"))) return json({ error: "Scope read:reservations required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      let q = admin.from("reservations").select("*").order("scheduled_at", { ascending: true }).limit(200);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /orders
    if (req.method === "GET" && path === "/orders") {
      if (!(await requireScope("read:orders"))) return json({ error: "Scope read:orders required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      const status = url.searchParams.get("status");
      const source = url.searchParams.get("source");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 200);
      let q = admin.from("orders").select("id, restaurant_id, table_number, customer_name, customer_phone, status, total, order_type, source, external_partner_name, rider_name, rider_phone, delivery_status, created_at").order("created_at", { ascending: false }).limit(limit);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      if (status) q = q.eq("status", status as any);
      if (source) q = q.eq("source", source);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // GET /orders/:id
    const orderMatch = path.match(/^\/orders\/([0-9a-f-]{36})$/);
    if (req.method === "GET" && orderMatch) {
      if (!(await requireScope("read:orders"))) return json({ error: "Scope read:orders required" }, 403);
      const { data, error } = await admin.from("orders").select("*, order_items(*)").eq("id", orderMatch[1]).maybeSingle();
      if (error) return finish(500, { error: error.message }, error.message);
      if (!data) return finish(404, { error: "Order not found" }, "404");
      return finish(200, { data });
    }

    // GET /analytics
    if (req.method === "GET" && path === "/analytics") {
      if (!(await requireScope("read:analytics"))) return json({ error: "Scope read:analytics required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
      let q = admin.from("orders").select("total, status, created_at").gte("created_at", since);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      const totalRevenue = (data ?? []).reduce((s, o) => s + Number(o.total || 0), 0);
      return finish(200, { data: { order_count: data?.length ?? 0, total_revenue: totalRevenue, period: "last_7_days" } });
    }

    // GET /analytics/today
    if (req.method === "GET" && path === "/analytics/today") {
      if (!(await requireScope("read:analytics"))) return json({ error: "Scope read:analytics required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      let q = admin.from("orders").select("total, status, source").gte("created_at", startOfDay.toISOString());
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      const totalRevenue = (data ?? []).reduce((s, o) => s + Number(o.total || 0), 0);
      const bySource: Record<string, number> = {};
      (data ?? []).forEach((o: any) => { bySource[o.source || "qr"] = (bySource[o.source || "qr"] || 0) + 1; });
      return finish(200, { data: { order_count: data?.length ?? 0, total_revenue: totalRevenue, by_source: bySource, period: "today" } });
    }

    // GET /pos/sales
    if (req.method === "GET" && path === "/pos/sales") {
      if (!(await requireScope("read:analytics"))) return json({ error: "Scope read:analytics required" }, 403);
      const restaurantId = url.searchParams.get("restaurant_id");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 200);
      let q = admin.from("pos_sales").select("*").order("created_at", { ascending: false }).limit(limit);
      if (restaurantId) q = q.eq("restaurant_id", restaurantId);
      const { data, error } = await q;
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // ============= WRITE ENDPOINTS =============

    // POST /orders/external — order from external app (online food, delivery, etc.)
    if (req.method === "POST" && path === "/orders/external") {
      if (!(await requireScope("write:orders"))) return json({ error: "Scope write:orders required" }, 403);
      const body = await req.json();
      const { restaurant_id, table_number, customer_name, customer_phone, items, total, order_type = "pre_order_takeaway", partner_name } = body ?? {};
      if (!restaurant_id || !customer_name || !Array.isArray(items) || items.length === 0) {
        return finish(400, { error: "restaurant_id, customer_name, items[] required" }, "validation");
      }
      const computedTotal = total ?? items.reduce((s: number, it: any) => s + (Number(it.price) * Number(it.quantity)), 0);
      const { data: order, error: oErr } = await admin.from("orders").insert({
        restaurant_id,
        table_number: table_number ?? 0,
        customer_name,
        customer_phone: customer_phone ?? null,
        total: computedTotal,
        order_type,
        status: "pending",
        source: "external",
        external_partner_name: partner_name ?? key.name,
      }).select().single();
      if (oErr) return finish(500, { error: oErr.message }, oErr.message);
      const itemRows = items.map((it: any) => ({
        order_id: order.id,
        menu_item_id: it.menu_item_id ?? null,
        name: it.name,
        price: it.price,
        quantity: it.quantity,
      }));
      const { error: iErr } = await admin.from("order_items").insert(itemRows);
      if (iErr) return finish(500, { error: iErr.message }, iErr.message);
      return finish(201, { data: order });
    }

    // POST /orders — generic create
    if (req.method === "POST" && path === "/orders") {
      if (!(await requireScope("write:orders"))) return json({ error: "Scope write:orders required" }, 403);
      const body = await req.json();
      const { restaurant_id, table_number, customer_name, customer_phone, items, total, order_type = "dine_in", source = "external" } = body ?? {};
      if (!restaurant_id || !customer_name || !Array.isArray(items) || items.length === 0) {
        return finish(400, { error: "restaurant_id, customer_name, items[] required" }, "validation");
      }
      const { data: order, error: oErr } = await admin.from("orders").insert({
        restaurant_id, table_number: table_number ?? 0, customer_name, customer_phone: customer_phone ?? null,
        total: total ?? items.reduce((s: number, it: any) => s + (it.price * it.quantity), 0),
        order_type, status: "pending", source,
        external_partner_name: source === "external" ? key.name : null,
      }).select().single();
      if (oErr) return finish(500, { error: oErr.message }, oErr.message);
      const itemRows = items.map((it: any) => ({
        order_id: order.id, menu_item_id: it.menu_item_id ?? null, name: it.name, price: it.price, quantity: it.quantity,
      }));
      const { error: iErr } = await admin.from("order_items").insert(itemRows);
      if (iErr) return finish(500, { error: iErr.message }, iErr.message);
      return finish(201, { data: order });
    }

    // POST /orders/:id/assign-rider
    const assignRiderMatch = path.match(/^\/orders\/([0-9a-f-]{36})\/assign-rider$/);
    if (req.method === "POST" && assignRiderMatch) {
      if (!(await requireScope("write:orders"))) return json({ error: "Scope write:orders required" }, 403);
      const body = await req.json();
      const { rider_name, rider_phone } = body ?? {};
      if (!rider_name) return finish(400, { error: "rider_name required" }, "validation");
      const { data, error } = await admin.from("orders").update({
        rider_name, rider_phone: rider_phone ?? null, delivery_status: "assigned",
      }).eq("id", assignRiderMatch[1]).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // PATCH /orders/:id/delivery-status
    const deliveryStatusMatch = path.match(/^\/orders\/([0-9a-f-]{36})\/delivery-status$/);
    if (req.method === "PATCH" && deliveryStatusMatch) {
      if (!(await requireScope("write:orders"))) return json({ error: "Scope write:orders required" }, 403);
      const body = await req.json();
      const { delivery_status } = body ?? {};
      if (!["pending", "assigned", "out_for_delivery", "delivered", "cancelled"].includes(delivery_status)) {
        return finish(400, { error: "Invalid delivery_status" }, "validation");
      }
      const { data, error } = await admin.from("orders").update({ delivery_status }).eq("id", deliveryStatusMatch[1]).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // PATCH /orders/:id
    const patchOrder = path.match(/^\/orders\/([0-9a-f-]{36})$/);
    if (req.method === "PATCH" && patchOrder) {
      if (!(await requireScope("write:orders"))) return json({ error: "Scope write:orders required" }, 403);
      const body = await req.json();
      const allowed = ["status", "served_at", "picked_up_at", "rider_name", "rider_phone", "delivery_status"];
      const patch: any = {};
      for (const k of allowed) if (body[k] !== undefined) patch[k] = body[k];
      if (Object.keys(patch).length === 0) return finish(400, { error: "No allowed fields" }, "validation");
      const { data, error } = await admin.from("orders").update(patch).eq("id", patchOrder[1]).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // PUT /menu/:id
    const putMenu = path.match(/^\/menu\/([0-9a-f-]{36})$/);
    if (req.method === "PUT" && putMenu) {
      if (!(await requireScope("write:menu"))) return json({ error: "Scope write:menu required" }, 403);
      const body = await req.json();
      const allowed = ["price", "is_available", "is_hot_deal", "description", "name", "name_bn"];
      const patch: any = {};
      for (const k of allowed) if (body[k] !== undefined) patch[k] = body[k];
      if (Object.keys(patch).length === 0) return finish(400, { error: "No allowed fields" }, "validation");
      const { data, error } = await admin.from("menu_items").update(patch).eq("id", putMenu[1]).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(200, { data });
    }

    // POST /customers
    if (req.method === "POST" && path === "/customers") {
      if (!(await requireScope("write:customers"))) return json({ error: "Scope write:customers required" }, 403);
      const body = await req.json();
      const { restaurant_id, device_id, name, phone } = body ?? {};
      if (!restaurant_id || !device_id) return finish(400, { error: "restaurant_id, device_id required" }, "validation");
      const { data, error } = await admin.from("customer_profiles").insert({
        restaurant_id, device_id, name: name ?? null, phone: phone ?? null,
      }).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(201, { data });
    }

    // POST /reservations
    if (req.method === "POST" && path === "/reservations") {
      if (!(await requireScope("write:reservations"))) return json({ error: "Scope write:reservations required" }, 403);
      const body = await req.json();
      const { restaurant_id, customer_name, customer_phone, party_size, scheduled_at, notes } = body ?? {};
      if (!restaurant_id || !customer_name || !scheduled_at) return finish(400, { error: "restaurant_id, customer_name, scheduled_at required" }, "validation");
      const { data, error } = await admin.from("reservations").insert({
        restaurant_id, customer_name, customer_phone: customer_phone ?? null,
        party_size: party_size ?? 2, scheduled_at, notes: notes ?? null, status: "pending",
      }).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(201, { data });
    }

    // POST /reviews
    if (req.method === "POST" && path === "/reviews") {
      if (!(await requireScope("write:reviews"))) return json({ error: "Scope write:reviews required" }, 403);
      const body = await req.json();
      const { restaurant_id, order_id, device_id, rating, comment } = body ?? {};
      if (!restaurant_id || !order_id || !device_id || !rating) return finish(400, { error: "restaurant_id, order_id, device_id, rating required" }, "validation");
      const { data, error } = await admin.from("customer_reviews").insert({
        restaurant_id, order_id, device_id, rating, comment: comment ?? null,
      }).select().single();
      if (error) return finish(500, { error: error.message }, error.message);
      return finish(201, { data });
    }

    // Root — info
    if (path === "/" || path === "") {
      return finish(200, {
        name: "Flavor Partner API",
        version: "2.0",
        scopes_granted: scopes,
        endpoints: {
          read: ["GET /restaurants", "GET /menu", "GET /tables", "GET /staff", "GET /customers", "GET /loyalty/wallet/:phone", "GET /reviews", "GET /inventory", "GET /reservations", "GET /orders", "GET /orders/:id", "GET /analytics", "GET /analytics/today", "GET /pos/sales"],
          write: ["POST /orders", "POST /orders/external", "POST /orders/:id/assign-rider", "PATCH /orders/:id/delivery-status", "PATCH /orders/:id", "PUT /menu/:id", "POST /customers", "POST /reservations", "POST /reviews"],
        },
      });
    }

    return finish(404, { error: `No route for ${req.method} ${path}` }, "404");
  } catch (e) {
    return finish(500, { error: e?.message ?? "Server error" }, e?.message ?? "exception");
  }
});
