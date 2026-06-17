// Send Web Push notifications via VAPID/web-push protocol.
// Input: { user_ids?: string[], restaurant_id?: string, title, body, url?, icon? }
// Auth: requires service role key OR a verified JWT (any authenticated user can trigger;
// the realtime hook calls it from the browser when a new order appears).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import webpush from "https://esm.sh/web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface Payload {
  user_ids?: string[];
  restaurant_id?: string;
  title: string;
  body: string;
  url?: string;
  icon?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const body = (await req.json()) as Payload;
    if (!body?.title || !body?.body) {
      return new Response(JSON.stringify({ error: "title and body required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Load VAPID keys
    const { data: provider } = await admin
      .from("notification_provider_settings")
      .select("vapid_public_key, vapid_private_key, enabled")
      .eq("provider_key", "web_push")
      .maybeSingle();

    if (!provider?.vapid_public_key || !provider?.vapid_private_key) {
      return new Response(
        JSON.stringify({ error: "VAPID keys not configured", sent: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (provider.enabled === false) {
      return new Response(JSON.stringify({ sent: 0, disabled: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    webpush.setVapidDetails(
      "mailto:support@flavor.app",
      provider.vapid_public_key,
      provider.vapid_private_key,
    );

    // Find subscriptions
    let q = admin.from("push_subscriptions").select("id, endpoint, p256dh, auth, user_id");
    if (body.user_ids?.length) q = q.in("user_id", body.user_ids);
    if (body.restaurant_id) q = q.eq("restaurant_id", body.restaurant_id);
    const { data: subs, error: subsErr } = await q;
    if (subsErr) throw subsErr;
    if (!subs?.length) {
      return new Response(JSON.stringify({ sent: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = JSON.stringify({
      title: body.title,
      body: body.body,
      url: body.url ?? "/owner/dashboard",
      icon: body.icon ?? "/placeholder.svg",
    });

    let sent = 0;
    const stale: string[] = [];
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            payload,
          );
          sent++;
        } catch (e: any) {
          const status = e?.statusCode;
          if (status === 404 || status === 410) stale.push(s.id);
          else console.error("[push] send failed", status, e?.body ?? e?.message);
        }
      }),
    );

    if (stale.length) {
      await admin.from("push_subscriptions").delete().in("id", stale);
    }

    return new Response(JSON.stringify({ sent, cleaned: stale.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("[send-push-notification] error:", e);
    return new Response(JSON.stringify({ error: e?.message ?? "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
