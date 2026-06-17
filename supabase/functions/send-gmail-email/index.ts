// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";
import { renderTemplate } from "../_shared/email-html-templates.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Auth: caller must be admin/super_admin
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return json({ ok: false, message: "Unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .in("role", ["admin", "super_admin"])
      .maybeSingle();
    if (!roleRow) return json({ ok: false, message: "Forbidden — admin only" }, 403);

    const body = await req.json().catch(() => ({}));
    const { mode = "test", to, templateKey = "test", templateData = {} } = body ?? {};
    if (!to || typeof to !== "string") return json({ ok: false, message: "Recipient email required" }, 400);

    // Fetch Gmail SMTP creds
    const { data: creds, error: credErr } = await admin
      .from("notification_provider_settings")
      .select("api_key, api_secret, sender_id, enabled")
      .eq("provider_key", "gmail_smtp")
      .maybeSingle();
    if (credErr || !creds) return json({ ok: false, message: "Gmail SMTP not configured. Save settings first." }, 400);
    if (!creds.api_key || !creds.api_secret) return json({ ok: false, message: "Gmail credentials incomplete." }, 400);

    const gmailUser = creds.api_key.trim();
    const appPassword = creds.api_secret.replace(/\s+/g, "");
    const fromName = (creds.sender_id || "Flavor").trim();

    const { subject, html } = renderTemplate(templateKey, templateData);

    const client = new SMTPClient({
      connection: {
        hostname: "smtp.gmail.com",
        port: 465,
        tls: true,
        auth: { username: gmailUser, password: appPassword },
      },
    });

    let sendErr: string | null = null;
    try {
      await client.send({
        from: `${fromName} <${gmailUser}>`,
        to,
        subject,
        html,
        content: "Please view this email in HTML.",
      });
    } catch (e) {
      sendErr = e?.message ?? String(e);
    } finally {
      try { await client.close(); } catch {}
    }

    const result = sendErr
      ? { ok: false, message: sendErr }
      : { ok: true, message: `Email sent to ${to}` };

    await admin.from("notification_provider_settings")
      .update({ last_tested_at: new Date().toISOString(), last_test_result: result })
      .eq("provider_key", "gmail_smtp");

    return json(result, sendErr ? 502 : 200);
  } catch (e) {
    return json({ ok: false, message: e?.message ?? "Unknown error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
