import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller is super_admin
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await admin
      .from("user_roles").select("id").eq("user_id", userData.user.id).eq("role", "super_admin").maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden: super admin only" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const email = String(body.email ?? "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(JSON.stringify({ error: "Valid email required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let foundUser: { id: string; email?: string } | null = null;

    const adminUrl = `${SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}`;
    const resp = await fetch(adminUrl, {
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
      },
    });

    if (resp.ok) {
      const payload = await resp.json();
      if (Array.isArray(payload?.users)) {
        const match = payload.users.find((u: any) => (u.email ?? "").toLowerCase() === email);
        if (match) foundUser = { id: match.id, email: match.email };
      } else if (payload?.user && (payload.user.email ?? "").toLowerCase() === email) {
        foundUser = { id: payload.user.id, email: payload.user.email };
      }
    }

    if (!foundUser) {
      const { data, error } = await admin.auth.admin.listUsers();
      if (!error) {
        const match = data.users.find((u) => (u.email ?? "").toLowerCase() === email);
        if (match) foundUser = { id: match.id, email: match.email ?? undefined };
      }
    }

    if (!foundUser) {
      return new Response(JSON.stringify({ error: "No user found with that email. Ask them to sign up first." }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "lookup") {
      return new Response(JSON.stringify({ user_id: foundUser.id, email: foundUser.email }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "promote") {
      const { data: existing } = await admin
        .from("user_roles").select("id").eq("user_id", foundUser.id).eq("role", "super_admin").maybeSingle();
      if (existing) {
        return new Response(JSON.stringify({ error: "User is already a super admin" }), {
          status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: insErr } = await admin.from("user_roles").insert({ user_id: foundUser.id, role: "super_admin" });
      if (insErr) {
        return new Response(JSON.stringify({ error: insErr.message }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await admin.from("admin_actions").insert({
        admin_user_id: userData.user.id,
        action: "promote_super_admin_by_email",
        target_type: "user",
        target_id: foundUser.id,
        metadata: { email: foundUser.email },
      });
      return new Response(JSON.stringify({ success: true, user_id: foundUser.id, email: foundUser.email }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
