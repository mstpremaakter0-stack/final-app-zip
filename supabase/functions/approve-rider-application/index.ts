import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { application_id, reset_password } = await req.json();
    if (!application_id) throw new Error("application_id লাগবে");

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";

    // Decode JWT locally (avoids stale-session 401 from /auth/v1/user)
    const token = authHeader.replace("Bearer ", "");
    let userId = "";
    try {
      const part = token.split(".")[1];
      if (!part) throw new Error("bad token");
      const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
      const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
      const payload = JSON.parse(atob(b64 + pad));
      if (!payload?.sub || (payload.exp && payload.exp * 1000 < Date.now())) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      userId = String(payload.sub);
    } catch {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", userId).eq("role", "super_admin").maybeSingle();
    if (!roleRow) return new Response(JSON.stringify({ error: "শুধু super admin" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    // Fetch application
    const { data: app, error: appErr } = await admin.from("rider_applications").select("*").eq("id", application_id).single();
    if (appErr || !app) throw new Error("Application পাওয়া যায়নি");
    if (!app.email) throw new Error("Email নেই — applicant কে email দিতে বলুন");

    // Per-app email aliasing: rider accounts live under foo+rider@bar.com so
    // the same real email can also be used independently on Online Hub / Owner.
    const rawEmail = String(app.email).trim().toLowerCase();
    const at = rawEmail.lastIndexOf("@");
    const aliasedEmail = at > 0
      ? `${rawEmail.slice(0, at).replace(/\+(online|rider|entry)$/i, "")}+rider@${rawEmail.slice(at + 1)}`
      : rawEmail;

    // Check if a rider auth user exists by aliased email — paginate through all users
    // (default listUsers returns only 50; with many users, existing accounts get missed and createUser fails with 422)
    let authUser: any = null;
    for (let page = 1; page <= 50 && !authUser; page++) {
      const { data: pageData, error: listErr } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (listErr) throw listErr;
      authUser = pageData.users.find((u) => {
        const e = (u.email || "").toLowerCase();
        return e === aliasedEmail || e === rawEmail; // accept legacy unaliased match
      }) ?? null;
      if (pageData.users.length < 1000) break;
    }
    let tempPassword: string | null = null;
    const applicantPassword = app.proposed_password && app.proposed_password.length >= 6 ? app.proposed_password : null;

    if (!authUser) {
      // New user — create with aliased email so it cannot collide with the
      // same person's customer / owner account on another panel.
      tempPassword = applicantPassword || "Rider@" + Math.random().toString(36).slice(2, 8) + Math.floor(Math.random() * 99);
      const { data: created, error: cErr } = await admin.auth.admin.createUser({
        email: aliasedEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { name: app.name, phone: app.phone, role: "rider", display_email: rawEmail, app_namespace: "rider" },
      });
      if (cErr) throw cErr;
      authUser = created.user;

    } else if (reset_password) {
      // Existing user — only reset password when explicitly requested
      tempPassword = applicantPassword || "Rider@" + Math.random().toString(36).slice(2, 8) + Math.floor(Math.random() * 99);
      const { error: uErr } = await admin.auth.admin.updateUserById(authUser.id, { email_confirm: true, password: tempPassword });
      if (uErr) throw uErr;
    } else {
      // Existing user, no reset — keep existing password, just ensure email confirmed
      tempPassword = null;
      await admin.auth.admin.updateUserById(authUser.id, { email_confirm: true });
    }

    // Create rider row if missing
    const { data: existRider } = await admin.from("riders").select("id").eq("user_id", authUser!.id).maybeSingle();
    if (!existRider) {
      const { error: rErr } = await admin.from("riders").insert({
        user_id: authUser!.id,
        name: app.name,
        phone: app.phone,
        nid_number: app.nid_number,
        vehicle_type: app.vehicle_type || "bike",
        verification_status: "approved",
      });
      if (rErr) throw rErr;
    } else {
      await admin.from("riders").update({ verification_status: "approved", is_active: true }).eq("user_id", authUser!.id);
    }

    await admin.from("rider_applications").update({ status: "approved", proposed_password: null, updated_at: new Date().toISOString() }).eq("id", application_id);

    return new Response(
      JSON.stringify({ ok: true, email: app.email, temp_password: tempPassword, already_existed: !!authUser }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
