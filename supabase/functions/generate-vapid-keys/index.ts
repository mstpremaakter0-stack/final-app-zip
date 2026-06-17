// One-time VAPID keypair generator for Web Push.
// Admin-only. Generates keys, stores them in notification_provider_settings (provider_key='web_push'),
// and returns the public key. Safe to call repeatedly — will refuse to overwrite existing keys
// unless ?force=1 is passed.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import webpush from "https://esm.sh/web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller is admin
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .in("role", ["admin", "super_admin"])
      .maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Admin only" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const url = new URL(req.url);
    const force = url.searchParams.get("force") === "1";

    const { data: existing } = await admin
      .from("notification_provider_settings")
      .select("vapid_public_key, vapid_private_key")
      .eq("provider_key", "web_push")
      .maybeSingle();

    if (existing?.vapid_public_key && existing?.vapid_private_key && !force) {
      return new Response(
        JSON.stringify({
          ok: true,
          already_configured: true,
          public_key: existing.vapid_public_key,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const keys = webpush.generateVAPIDKeys();

    const { error } = await admin
      .from("notification_provider_settings")
      .upsert(
        {
          provider_key: "web_push",
          category: "push",
          enabled: true,
          vapid_public_key: keys.publicKey,
          vapid_private_key: keys.privateKey,
          updated_by: userData.user.id,
        },
        { onConflict: "provider_key" },
      );
    if (error) throw error;

    return new Response(
      JSON.stringify({ ok: true, generated: true, public_key: keys.publicKey }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[generate-vapid-keys] error:", e);
    return new Response(JSON.stringify({ error: e?.message ?? "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
