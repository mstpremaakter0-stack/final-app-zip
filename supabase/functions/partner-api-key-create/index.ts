// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VALID_SCOPES = [
  "read:menu", "read:orders", "read:analytics", "read:customers",
  "read:staff", "read:reviews", "read:inventory", "read:reservations",
  "write:orders", "write:menu", "write:customers",
  "write:reservations", "write:reviews",
  "webhook:events", "admin:full",
];

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function genKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
  return `flv_live_${rand}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Unauthorized: missing bearer" }, 401);
    const token = authHeader.replace("Bearer ", "");

    // Decode JWT payload (Supabase gateway already verified the signature)
    let userId: string;
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      userId = payload.sub;
      if (!userId) throw new Error("no sub");
    } catch {
      return json({ error: "Unauthorized", detail: "invalid token" }, 401);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: role } = await admin
      .from("user_roles").select("role")
      .eq("user_id", userId).eq("role", "super_admin").maybeSingle();
    if (!role) return json({ error: "Super admin only" }, 403);

    const { name, scopes, expires_at, notes } = await req.json();
    if (!name || typeof name !== "string") return json({ error: "Name required" }, 400);
    if (!Array.isArray(scopes) || scopes.length === 0) return json({ error: "At least one scope required" }, 400);
    const invalid = scopes.filter((s: string) => !VALID_SCOPES.includes(s));
    if (invalid.length) return json({ error: `Invalid scopes: ${invalid.join(", ")}` }, 400);

    // Expand admin:full to all scopes
    let finalScopes = scopes;
    if (scopes.includes("admin:full")) {
      finalScopes = VALID_SCOPES.filter(s => s !== "admin:full");
    }

    const fullKey = genKey();
    const keyHash = await sha256(fullKey);
    const keyPrefix = fullKey.slice(0, 16);

    const { data: inserted, error } = await admin.from("partner_api_keys").insert({
      name: name.trim(),
      key_prefix: keyPrefix,
      key_hash: keyHash,
      scopes: Array.from(finalScopes),
      created_by: userId,
      expires_at: expires_at || null,
      notes: notes || null,
    }).select("id, name, key_prefix, scopes, created_at, expires_at").single();
    if (error) return json({ error: error.message, detail: error.details ?? null, hint: error.hint ?? null }, 500);

    await admin.from("admin_actions").insert({
      admin_user_id: userId,
      action: "create_partner_api_key",
      target_type: "partner_api_key",
      target_id: inserted.id,
      metadata: { name, scopes: finalScopes },
    });

    return json({ ok: true, key: fullKey, record: inserted });
  } catch (e) {
    return json({ error: e?.message ?? "Unknown error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
