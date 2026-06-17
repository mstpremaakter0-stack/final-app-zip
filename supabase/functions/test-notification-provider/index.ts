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
      return json({ ok: false, error: "Unauthorized" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await supabase.auth.getClaims(token);
    if (claimsErr || !claims?.claims) return json({ ok: false, error: "Unauthorized" }, 401);

    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", claims.claims.sub)
      .in("role", ["super_admin", "admin"])
      .maybeSingle();
    if (!roleRow) return json({ ok: false, error: "Forbidden — admin only" }, 403);

    const { provider_key } = await req.json();
    if (!provider_key || typeof provider_key !== "string") {
      return json({ ok: false, error: "provider_key required" }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const { data: p, error: pErr } = await admin
      .from("notification_provider_settings")
      .select("*")
      .eq("provider_key", provider_key)
      .maybeSingle();
    if (pErr || !p) return json({ ok: false, error: "Provider not found" }, 404);

    let result: { ok: boolean; message: string };
    switch (provider_key) {
      case "twilio":
        result = await testTwilio(p);
        break;
      case "bulksms_bd":
        result = await testBulkSmsBd(p);
        break;
      case "web_push":
        result = testWebPush(p);
        break;
      case "fcm":
        result = testFcm(p);
        break;
      default:
        result = { ok: false, message: "Unknown provider" };
    }

    // Persist last test result
    await admin
      .from("notification_provider_settings")
      .update({
        last_tested_at: new Date().toISOString(),
        last_test_result: result,
      })
      .eq("provider_key", provider_key);

    return json(result, result.ok ? 200 : 400);
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function testTwilio(p: any) {
  if (!p.account_sid || !p.api_key) return { ok: false, message: "Account SID + Auth Token required" };
  try {
    const auth = btoa(`${p.account_sid}:${p.api_key}`);
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${p.account_sid}.json`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (r.ok) {
      const d = await r.json();
      return { ok: true, message: `✓ Twilio account connected (${d.friendly_name || d.status})` };
    }
    const err = await r.text();
    return { ok: false, message: `Twilio rejected: ${r.status} — ${err.slice(0, 120)}` };
  } catch (e) {
    return { ok: false, message: `Network error: ${(e as Error).message}` };
  }
}

async function testBulkSmsBd(p: any) {
  if (!p.api_key) return { ok: false, message: "API Key required" };
  try {
    const r = await fetch(`http://bulksmsbd.net/api/getBalanceApi?api_key=${encodeURIComponent(p.api_key)}`);
    const text = await r.text();
    if (r.ok && !text.toLowerCase().includes("error") && !text.toLowerCase().includes("invalid")) {
      return { ok: true, message: `✓ BulkSMS BD connected — ${text.slice(0, 80)}` };
    }
    return { ok: false, message: `BulkSMS BD rejected: ${text.slice(0, 120)}` };
  } catch (e) {
    return { ok: false, message: `Network error: ${(e as Error).message}` };
  }
}

function testWebPush(p: any) {
  if (!p.vapid_public_key || !p.vapid_private_key) {
    return { ok: false, message: "Both VAPID public and private keys required" };
  }
  if (p.vapid_public_key.length < 80 || p.vapid_public_key.length > 100) {
    return { ok: false, message: "VAPID public key length looks wrong (expected ~87 chars base64url)" };
  }
  if (p.vapid_private_key.length < 40 || p.vapid_private_key.length > 50) {
    return { ok: false, message: "VAPID private key length looks wrong (expected ~43 chars base64url)" };
  }
  return { ok: true, message: "✓ VAPID keys format valid (offline check)" };
}

function testFcm(p: any) {
  if (!p.fcm_project_id) return { ok: false, message: "Firebase Project ID required" };
  if (!p.fcm_server_key) return { ok: false, message: "Server Key or Service Account JSON required" };
  try {
    const parsed = JSON.parse(p.fcm_server_key);
    if (parsed.type === "service_account" && parsed.project_id) {
      if (parsed.project_id !== p.fcm_project_id) {
        return { ok: false, message: `Project ID mismatch: JSON says "${parsed.project_id}"` };
      }
      return { ok: true, message: `✓ FCM service account JSON valid for project ${parsed.project_id}` };
    }
    return { ok: false, message: "JSON found but not a valid service_account" };
  } catch {
    if (p.fcm_server_key.length < 30) {
      return { ok: false, message: "Legacy server key looks too short" };
    }
    return { ok: true, message: "✓ Legacy FCM server key format accepted (offline check)" };
  }
}
