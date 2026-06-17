// Sequential rider dispatch — thin wrapper over DB function rider_dispatch_next.
// Picks ONE next-best rider (excludes already-tried), creates a rider_order_requests
// row with 15s expiry, then pushes a notification to that rider's device.
// Background pg_cron job `rider-dispatch-tick` advances to next rider on expire/reject.
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { order_id, rider_id: manualRiderId } = await req.json();
    if (!order_id) return json({ error: 'order_id required' }, 400);

    // Manual override: use dispatch_order_to_specific_rider DB function
    if (manualRiderId) {
      const { data, error } = await supabase.rpc('dispatch_order_to_specific_rider', {
        p_order_id: order_id, p_rider_id: manualRiderId,
      } as any);
      if (error) throw error;
      await pushToRider(supabase, manualRiderId, order_id);
      return json({ ok: true, manual: true, result: data });
    }

    // Auto-mark stale riders (>3min no GPS) offline before dispatching
    await supabase.rpc('auto_offline_stale_riders' as any).catch(() => null);

    // Automatic next-best dispatch (one rider at a time)
    const { data, error } = await supabase.rpc('rider_dispatch_next', { p_order_id: order_id } as any);
    if (error) throw error;
    const res = data as any;
    if (res?.ok && res?.rider_id) {
      await pushToRiderById(supabase, res.rider_user_id, res.rider_id, order_id);
    }
    return json(res);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

async function pushToRider(supabase: any, riderId: string, orderId: string) {
  const { data: r } = await supabase.from('riders').select('user_id').eq('id', riderId).maybeSingle();
  if (r?.user_id) await pushToRiderById(supabase, r.user_id, riderId, orderId);
}

async function pushToRiderById(supabase: any, userId: string | null | undefined, _riderId: string, orderId: string) {
  if (!userId) return;
  try {
    const { data: o } = await supabase.from('online_orders').select('order_code,customer_name').eq('id', orderId).maybeSingle();
    await supabase.functions.invoke('send-push-notification', {
      body: {
        user_ids: [userId],
        title: '🛵 নতুন ডেলিভারি অর্ডার',
        body: `অর্ডার ${o?.order_code || ''} · ${o?.customer_name || ''} · দ্রুত accept করুন`,
        url: '/rider/dashboard',
      },
    });
  } catch { /* ignore */ }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
