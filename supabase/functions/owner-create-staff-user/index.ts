// Owner-only edge function: creates a Supabase auth user for a staff member,
// links it to staff_members.user_id, and assigns 'staff' role.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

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

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Validate JWT via claims (doesn't require live session like getUser does)
    const { data: claimsData, error: claimsErr } = await userClient.auth.getClaims(token);
    const userId = claimsData?.claims?.sub as string | undefined;
    if (claimsErr || !userId) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const user = { id: userId };

    const body = await req.json();
    const { staff_id, email, password } = body as { staff_id: string; email: string; password: string };

    if (!staff_id || !email || !password || password.length < 6) {
      return new Response(JSON.stringify({ error: "invalid_input" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify caller owns the restaurant of this staff member
    const { data: staff, error: staffErr } = await admin
      .from("staff_members")
      .select("id, restaurant_id, user_id, name, restaurants!inner(owner_id)")
      .eq("id", staff_id)
      .maybeSingle();

    if (staffErr || !staff) {
      return new Response(JSON.stringify({ error: "staff_not_found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // @ts-ignore — joined relation
    if (staff.restaurants.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: "not_owner" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let authUserId = staff.user_id as string | null;

    if (authUserId) {
      // Update password for existing auth user
      const { error: updErr } = await admin.auth.admin.updateUserById(authUserId, { password, email });
      if (updErr) {
        return new Response(JSON.stringify({ error: updErr.message }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    } else {
      // Try to create — if email exists, look it up and update password
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { staff_name: staff.name, restaurant_id: staff.restaurant_id },
      });

      if (createErr || !created?.user) {
        const msg = (createErr?.message || "").toLowerCase();
        const isDuplicate = msg.includes("already") || msg.includes("registered") || msg.includes("exists");

        if (!isDuplicate) {
          return new Response(JSON.stringify({ error: createErr?.message || "create_failed" }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Find existing user by paginating (listUsers doesn't support filter on all versions)
        let foundId: string | null = null;
        for (let page = 1; page <= 20 && !foundId; page++) {
          const { data: list, error: listErr } = await admin.auth.admin.listUsers({ page, perPage: 200 });
          if (listErr) break;
          const match = list.users.find((u) => (u.email || "").toLowerCase() === email.toLowerCase());
          if (match) foundId = match.id;
          if (list.users.length < 200) break;
        }

        if (!foundId) {
          return new Response(JSON.stringify({ error: "email_exists_but_user_not_found" }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Make sure this auth user isn't already linked to another staff member
        const { data: otherStaff } = await admin
          .from("staff_members")
          .select("id, restaurant_id")
          .eq("user_id", foundId)
          .maybeSingle();

        if (otherStaff && otherStaff.id !== staff_id) {
          return new Response(JSON.stringify({ error: "email_used_by_another_staff" }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }

        // Update password for existing auth user and link
        const { error: updErr } = await admin.auth.admin.updateUserById(foundId, { password });
        if (updErr) {
          return new Response(JSON.stringify({ error: updErr.message }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        authUserId = foundId;
      } else {
        authUserId = created.user.id;
      }

      // Link to staff record
      await admin.from("staff_members").update({ user_id: authUserId }).eq("id", staff_id);
    }

    // Ensure 'staff' role row exists
    const { data: existingRole } = await admin
      .from("user_roles")
      .select("id")
      .eq("user_id", authUserId)
      .eq("role", "staff")
      .maybeSingle();

    if (!existingRole) {
      await admin.from("user_roles").insert({
        user_id: authUserId,
        role: "staff",
        restaurant_id: staff.restaurant_id,
      });
    }

    return new Response(JSON.stringify({ success: true, user_id: authUserId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
