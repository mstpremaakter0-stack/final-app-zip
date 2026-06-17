// Scheduled cleanup: archive/delete orders older than retention window in safe chunks.
// Run on a cron (weekly recommended). Default retention: 365 days. Configure via env ORDER_RETENTION_DAYS.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const retentionDays = Number(Deno.env.get('ORDER_RETENTION_DAYS') ?? '365');
  const cutoff = new Date(Date.now() - retentionDays * 86400_000).toISOString();
  const CHUNK = 5000;

  let totalOrders = 0;
  let totalItems = 0;
  const startedAt = Date.now();
  // Hard time budget so the function never exceeds platform limits
  const MAX_MS = 25_000;

  try {
    while (Date.now() - startedAt < MAX_MS) {
      // Pick a chunk of stale order ids (only terminal statuses — never touch live orders)
      const { data: stale, error: selErr } = await supabase
        .from('orders')
        .select('id')
        .lt('created_at', cutoff)
        .in('status', ['served', 'cancelled'])
        .limit(CHUNK);
      if (selErr) throw selErr;
      if (!stale || stale.length === 0) break;

      const ids = stale.map((r) => r.id);

      const { error: itemErr, count: itemCount } = await supabase
        .from('order_items')
        .delete({ count: 'estimated' })
        .in('order_id', ids);
      if (itemErr) throw itemErr;
      totalItems += itemCount ?? 0;

      const { error: ordErr } = await supabase.from('orders').delete().in('id', ids);
      if (ordErr) throw ordErr;
      totalOrders += ids.length;

      if (ids.length < CHUNK) break;
    }

    return new Response(
      JSON.stringify({
        ok: true,
        retention_days: retentionDays,
        cutoff,
        deleted_orders: totalOrders,
        deleted_items: totalItems,
        elapsed_ms: Date.now() - startedAt,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, error: String(e), deleted_orders: totalOrders, deleted_items: totalItems }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
