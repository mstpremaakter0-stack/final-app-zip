// Push campaign scheduler — runs every minute via pg_cron.
// 1. Picks up due 'scheduled' once-campaigns and recurring campaigns whose cron matches now.
// 2. Calls send-push-notification for each.
// 3. Logs runs and updates campaign status.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/** Minimal cron matcher: supports `m h dom mon dow` with * , - / values. */
function cronMatches(expr: string, d: Date): boolean {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  const fields = [d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCDay()];
  const ranges = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]];
  for (let i = 0; i < 5; i++) {
    if (!matchField(parts[i], fields[i], ranges[i][0], ranges[i][1])) return false;
  }
  return true;
}
function matchField(f: string, v: number, lo: number, hi: number): boolean {
  return f.split(",").some((p) => {
    let step = 1;
    let body = p;
    if (p.includes("/")) {
      const [b, s] = p.split("/");
      body = b || "*";
      step = parseInt(s, 10) || 1;
    }
    let a = lo, b = hi;
    if (body === "*") { /* full */ }
    else if (body.includes("-")) {
      const [x, y] = body.split("-").map((n) => parseInt(n, 10));
      a = x; b = y;
    } else {
      const n = parseInt(body, 10);
      a = n; b = n;
    }
    if (v < a || v > b) return false;
    return (v - a) % step === 0;
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const now = new Date();

    const { data: campaigns } = await admin
      .from("push_campaigns")
      .select("*")
      .in("status", ["scheduled"]);

    const due = (campaigns || []).filter((c: any) => {
      if (c.schedule_type === "once") {
        return c.scheduled_at && new Date(c.scheduled_at) <= now;
      }
      if (c.schedule_type === "recurring" && c.cron_expr) {
        // Avoid double-firing in same minute
        if (c.last_run_at && now.getTime() - new Date(c.last_run_at).getTime() < 55_000) return false;
        return cronMatches(c.cron_expr, now);
      }
      return false;
    });

    const results: any[] = [];
    for (const c of due) {
      await admin.from("push_campaigns").update({ status: "sending" }).eq("id", c.id);

      const payload: Record<string, unknown> = {
        title: c.title,
        body: c.body,
        url: c.target_url ?? "/online",
        icon: c.icon_url ?? undefined,
      };
      if (c.audience === "restaurant" && c.restaurant_id) payload.restaurant_id = c.restaurant_id;

      let sent = 0, fail = 0, note = "";
      try {
        const r = await fetch(`${SUPABASE_URL}/functions/v1/send-push-notification`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${SERVICE_KEY}`,
          },
          body: JSON.stringify(payload),
        });
        const j = await r.json();
        sent = Number(j?.sent || 0);
        fail = Number(j?.cleaned || 0);
        if (!r.ok) note = `HTTP ${r.status}`;
      } catch (e: any) {
        note = e?.message || "send failed";
      }

      await admin.from("push_campaign_runs").insert({
        campaign_id: c.id, sent_count: sent, fail_count: fail, notes: note || null,
      });

      const update: Record<string, unknown> = {
        last_run_at: now.toISOString(),
        sent_count: (c.sent_count || 0) + sent,
        fail_count: (c.fail_count || 0) + fail,
        status: c.schedule_type === "once" ? "sent" : "scheduled",
      };
      await admin.from("push_campaigns").update(update).eq("id", c.id);
      results.push({ id: c.id, sent, fail, note });
    }

    return new Response(JSON.stringify({ ok: true, ran: results.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message ?? "unknown" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
