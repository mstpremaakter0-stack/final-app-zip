import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ success: false, error: "Not authenticated" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    // Decode JWT locally (avoids stale-session 401 from /auth/v1/user)
    const token = authHeader.replace("Bearer ", "");
    let userId = "";
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (!payload?.sub || (payload.exp && payload.exp * 1000 < Date.now())) {
        return json({ success: false, error: "Invalid session" }, 401);
      }
      userId = String(payload.sub);
    } catch {
      return json({ success: false, error: "Invalid session" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const code = String(body?.code ?? "");

    const expected = Deno.env.get("SUPER_ADMIN_ACCESS_CODE");
    if (!expected) return json({ success: false, error: "Server misconfigured" }, 500);

    // Constant-time-ish compare
    if (code.length !== expected.length) {
      await delay();
      return json({ success: false, error: "Invalid code" }, 403);
    }
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ code.charCodeAt(i);
    }
    if (diff !== 0) {
      await delay();
      return json({ success: false, error: "Invalid code" }, 403);
    }

    // Check user is super_admin (uses caller's JWT → respects RLS)
    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "super_admin")
      .maybeSingle();

    if (!roles) {
      return json({ success: false, error: "Not a super admin" }, 403);
    }

    return json({ success: true });
  } catch (e) {
    return json({ success: false, error: String(e) }, 500);
  }
});

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function delay() {
  return new Promise((r) => setTimeout(r, 300 + Math.random() * 200));
}
