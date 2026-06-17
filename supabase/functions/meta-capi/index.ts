// Meta Conversions API (CAPI) — server-side event firing with event_id dedup.
// Body: { restaurant_id, event_name, event_id, value?, currency?, email?, phone?, order_id?, fbp?, fbc?, test? }
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

async function sha256Hex(s: string): Promise<string> {
  const enc = new TextEncoder().encode(s.trim().toLowerCase());
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const {
      restaurant_id, event_name, event_id, value, currency = 'BDT',
      email, phone, order_id, fbp, fbc, test, page_url,
    } = body || {};

    if (!event_name || !event_id) {
      return new Response(JSON.stringify({ error: 'event_name + event_id required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Resolve pixel + token: per-restaurant first, then platform_settings, then env.
    let pixelId: string | null = null;
    let accessToken: string | null = null;

    if (restaurant_id) {
      const { data: r } = await admin.from('restaurants')
        .select('fb_pixel_id, fb_capi_access_token').eq('id', restaurant_id).maybeSingle();
      pixelId = (r as any)?.fb_pixel_id || null;
      accessToken = (r as any)?.fb_capi_access_token || null;
    }
    const { data: p } = await admin.from('platform_settings')
      .select('fb_pixel_id, fb_capi_access_token, tracking_enabled').eq('id', 1).maybeSingle();
    if (!pixelId) pixelId = (p as any)?.fb_pixel_id || null;
    if (!accessToken) accessToken = (p as any)?.fb_capi_access_token || null;
    if (!accessToken) accessToken = Deno.env.get('META_CAPI_ACCESS_TOKEN') || null;

    // Master kill-switch — admin can pause ALL tracking from one place
    if ((p as any)?.tracking_enabled === false) {
      return new Response(JSON.stringify({ skipped: true, reason: 'tracking_disabled' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (!pixelId || !accessToken) {
      await admin.from('capi_events_log').insert({
        restaurant_id: restaurant_id || null,
        event_id, event_name, pixel_id: pixelId,
        value_bdt: value ?? null, customer_phone: phone || null, customer_email: email || null,
        status: 'skipped', error: !pixelId ? 'no pixel_id' : 'no META_CAPI_ACCESS_TOKEN',
      });
      return new Response(JSON.stringify({ skipped: true, reason: !pixelId ? 'no_pixel' : 'no_token' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Dedup: skip if event_id already sent successfully
    const { data: existing } = await admin.from('capi_events_log')
      .select('id,status').eq('event_id', event_id).maybeSingle();
    if (existing && existing.status === 'success') {
      return new Response(JSON.stringify({ deduped: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const user_data: Record<string, unknown> = {};
    if (email) user_data.em = [await sha256Hex(email)];
    if (phone) user_data.ph = [await sha256Hex(phone.replace(/\D/g, ''))];
    if (fbp) user_data.fbp = fbp;
    if (fbc) user_data.fbc = fbc;
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const ua = req.headers.get('user-agent');
    if (ip) user_data.client_ip_address = ip;
    if (ua) user_data.client_user_agent = ua;

    const eventPayload: Record<string, unknown> = {
      event_name,
      event_id, // dedup key matched with browser pixel
      event_time: Math.floor(Date.now() / 1000),
      action_source: 'website',
      event_source_url: page_url || undefined,
      user_data,
    };
    if (value != null) {
      eventPayload.custom_data = {
        value: Number(value), currency,
        ...(order_id ? { order_id } : {}),
      };
    }

    const reqBody: Record<string, unknown> = { data: [eventPayload] };
    if (test) reqBody.test_event_code = String(test);

    const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(pixelId)}/events?access_token=${encodeURIComponent(accessToken)}`;
    const fbRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
    });
    const fbJson = await fbRes.json().catch(() => ({}));

    const ok = fbRes.ok && !(fbJson as any)?.error;
    const upsert = {
      restaurant_id: restaurant_id || null,
      event_id, event_name, pixel_id: pixelId,
      value_bdt: value ?? null, customer_phone: phone || null, customer_email: email || null,
      status: ok ? 'success' : 'failed',
      http_status: fbRes.status,
      fb_trace_id: (fbJson as any)?.fbtrace_id || null,
      error: ok ? null : JSON.stringify((fbJson as any)?.error || fbJson).slice(0, 500),
      request_payload: reqBody,
      response_payload: fbJson,
    };
    // upsert on event_id
    await admin.from('capi_events_log').upsert(upsert, { onConflict: 'event_id' });

    return new Response(JSON.stringify({ ok, fb: fbJson }), {
      status: ok ? 200 : 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error)?.message || e) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
