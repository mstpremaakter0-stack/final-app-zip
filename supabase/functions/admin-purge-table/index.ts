import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Whitelist of tables that can be purged. NEVER allow arbitrary table names.
const ALLOWED_TABLES = new Set([
  "orders",
  "customer_profiles",
  "credit_transactions",
  "admin_actions",
  "customer_reviews",
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // 1. Verify caller is super admin via their JWT
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Invalid session" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!roleRow) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Re-verify password
    const { table, password } = await req.json();
    if (!table || !password) {
      return new Response(JSON.stringify({ error: "Missing table or password" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!ALLOWED_TABLES.has(table)) {
      return new Response(JSON.stringify({ error: "Table not allowed" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate password by attempting a fresh sign-in
    const verifyClient = createClient(supabaseUrl, anonKey);
    const { error: signInErr } = await verifyClient.auth.signInWithPassword({
      email: user.email!,
      password,
    });
    if (signInErr) {
      return new Response(JSON.stringify({ error: "Wrong password" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Delete all rows from the whitelisted table
    const { count: beforeCount } = await admin
      .from(table)
      .select("*", { count: "exact", head: true });

    const { error: delErr } = await admin
      .from(table)
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000"); // delete all

    if (delErr) {
      return new Response(JSON.stringify({ error: delErr.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. Audit log
    await admin.from("admin_actions").insert({
      admin_user_id: user.id,
      action: "purge_table",
      target_type: "table",
      target_id: null,
      metadata: { table, deleted_count: beforeCount },
    });

    return new Response(
      JSON.stringify({ success: true, table, deleted_count: beforeCount }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
