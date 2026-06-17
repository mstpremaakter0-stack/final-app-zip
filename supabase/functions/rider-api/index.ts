// Public REST API for external rider app
// GET  /rider-api?restaurant_id=...&status=ready  → list orders
// POST /rider-api  { action:'pickup'|'deliver'|'assign', order_id, rider_id?, rider_name? }
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-rider-key',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};



Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Load key from platform_settings (managed by super admin)
  const { data: settings } = await supabase
    .from('platform_settings')
    .select('rider_api_key')
    .eq('id', 1)
    .maybeSingle();
  const RIDER_KEY = (settings?.rider_api_key ?? '').trim();

  const key = req.headers.get('x-rider-key');
  if (!RIDER_KEY || key !== RIDER_KEY) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const action = url.searchParams.get('action');

      // List chat messages: GET /rider-api?action=messages&order_id=...
      if (action === 'messages') {
        const orderId = url.searchParams.get('order_id');
        if (!orderId) return new Response(JSON.stringify({ error: 'order_id required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        const { data, error } = await supabase
          .from('order_messages')
          .select('*')
          .eq('online_order_id', orderId)
          .order('created_at', { ascending: true });
        if (error) throw error;
        // mark as read by rider
        await supabase.from('order_messages').update({ read_by_rider: true }).eq('online_order_id', orderId).neq('sender_role', 'rider');
        return new Response(JSON.stringify({ messages: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const restaurantId = url.searchParams.get('restaurant_id');
      const status = url.searchParams.get('status') ?? 'ready';
      let q = supabase.from('online_orders').select('*').eq('status', status).order('created_at', { ascending: false }).limit(100);
      if (restaurantId) q = q.eq('restaurant_id', restaurantId);
      const { data, error } = await q;
      if (error) throw error;
      return new Response(JSON.stringify({ orders: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (req.method === 'POST') {
      const body = await req.json();
      const { action, order_id, rider_id, rider_name } = body;
      if (!order_id || !action) return new Response(JSON.stringify({ error: 'Missing fields' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

      const updates: Record<string, unknown> = {};
      if (action === 'assign') {
        updates.rider_id = rider_id;
        updates.rider_assigned_at = new Date().toISOString();
        if (rider_name) updates.notes = `Rider: ${rider_name}`;
      } else if (action === 'pickup') {
        updates.status = 'picked_up';
      } else if (action === 'deliver') {
        updates.status = 'delivered';
        updates.payment_received = true;
      } else if (action === 'update_location') {
        const { lat, lng, eta_minutes } = body;
        if (typeof lat !== 'number' || typeof lng !== 'number') {
          return new Response(JSON.stringify({ error: 'lat and lng must be numbers' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        updates.rider_lat = lat;
        updates.rider_lng = lng;
        updates.rider_location_updated_at = new Date().toISOString();
        if (typeof eta_minutes === 'number') updates.rider_eta_minutes = eta_minutes;

        // ETA milestone push to customer (one per stage: 1=started, 2=near<=5min, 3=arrived<=1min)
        if (typeof eta_minutes === 'number') {
          try {
            const { data: ord } = await supabase
              .from('online_orders')
              .select('id, order_code, user_id, customer_eta_notified_stage')
              .eq('id', order_id)
              .maybeSingle();
            const targetStage = eta_minutes <= 1 ? 3 : eta_minutes <= 5 ? 2 : 1;
            const currentStage = (ord as any)?.customer_eta_notified_stage ?? 0;
            if (ord?.user_id && targetStage > currentStage) {
              const titles = ['', '🛵 রাইডার রওনা দিয়েছে', '📍 রাইডার কাছাকাছি', '🔔 রাইডার দরজায়!'];
              const bodies = [
                '',
                `অর্ডার ${ord.order_code} · ETA ${eta_minutes} মিনিট`,
                `অর্ডার ${ord.order_code} · ৫ মিনিটে পৌঁছাবে`,
                `অর্ডার ${ord.order_code} · এখনই বের হন`,
              ];
              await supabase.functions.invoke('send-push-notification', {
                body: {
                  user_ids: [ord.user_id],
                  title: titles[targetStage],
                  body: bodies[targetStage],
                  url: `/online/track/${ord.id}`,
                },
              }).catch(() => null);
              updates.customer_eta_notified_stage = targetStage;
            }
          } catch { /* non-blocking */ }
        }
      } else if (action === 'send_message') {
        const { message, sender_name, restaurant_id } = body;
        if (!message || typeof message !== 'string') {
          return new Response(JSON.stringify({ error: 'message required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        let restId = restaurant_id as string | undefined;
        if (!restId) {
          const { data: ord } = await supabase.from('online_orders').select('restaurant_id').eq('id', order_id).maybeSingle();
          restId = ord?.restaurant_id;
        }
        if (!restId) return new Response(JSON.stringify({ error: 'restaurant_id not found for order' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        const { data, error } = await supabase.from('order_messages').insert({
          online_order_id: order_id,
          restaurant_id: restId,
          sender_role: 'rider',
          sender_name: sender_name ?? null,
          message,
        }).select().single();
        if (error) throw error;
        return new Response(JSON.stringify({ message: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      } else {
        return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      const { data, error } = await supabase.from('online_orders').update(updates).eq('id', order_id).select().single();
      if (error) throw error;
      return new Response(JSON.stringify({ order: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response('Method not allowed', { status: 405, headers: corsHeaders });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
