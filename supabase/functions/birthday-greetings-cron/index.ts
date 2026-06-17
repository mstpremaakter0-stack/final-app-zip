// Daily cron — generate today's birthday & anniversary greetings + send WhatsApp via existing flow
// Runs from pg_cron. Idempotent (UNIQUE constraint blocks duplicates).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Generate today's greeting rows (idempotent via unique constraint)
    const { data, error } = await supabase.rpc('generate_daily_greetings');
    if (error) throw error;

    return new Response(
      JSON.stringify({ ok: true, ...(data as object) }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
    );
  } catch (e) {
    console.error('birthday-greetings-cron error', e);
    return new Response(
      JSON.stringify({ ok: false, error: (e as Error).message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 },
    );
  }
});
