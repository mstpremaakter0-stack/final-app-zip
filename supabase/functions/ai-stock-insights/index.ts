// Pure rule-based stock insights — no AI, no API key, no cost.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type IconType = 'stock' | 'staff' | 'menu' | 'trend' | 'warning';

interface Insight {
  icon: IconType;
  title: string;
  detail: string;
}

const DAY_NAMES_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
    const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { restaurant_id, days = 30 } = await req.json();
    if (!restaurant_id) {
      return new Response(JSON.stringify({ error: 'restaurant_id required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: rest } = await admin.from('restaurants')
      .select('id, name, owner_id').eq('id', restaurant_id).single();
    if (!rest || rest.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Not authorized' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: hasFeature } = await admin.rpc('tier_has_feature', {
      _restaurant_id: restaurant_id, _feature: 'ai_stock_predictor',
    });
    if (!hasFeature) {
      return new Response(JSON.stringify({ error: 'Feature not available on your plan. Upgrade to Platinum.' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Fetch sales analytics
    const { data: items } = await admin.rpc('get_item_analytics', {
      _restaurant_id: restaurant_id, _days: days,
    });
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const { data: expenses } = await admin.from('restaurant_expenses')
      .select('category, amount')
      .eq('restaurant_id', restaurant_id)
      .gte('expense_date', startDate.toISOString().split('T')[0]);
    const { data: peaks } = await admin.rpc('get_peak_hours', {
      _restaurant_id: restaurant_id, _days: days,
    });
    const { data: lowStock } = await admin.from('inventory_items')
      .select('name, name_bn, current_stock, low_stock_alert, unit')
      .eq('restaurant_id', restaurant_id)
      .eq('is_active', true);

    const insights: Insight[] = [];

    // 1. Top selling item — projected next-week demand
    const topItems = (items || []).slice(0, 5);
    if (topItems.length > 0) {
      const top = topItems[0];
      const dailyAvg = Number(top.total_qty) / days;
      const weekProjection = Math.ceil(dailyAvg * 7);
      insights.push({
        icon: 'trend',
        title: `সবচেয়ে বেশি বিক্রি: ${top.name}`,
        detail: `গত ${days} দিনে ${Number(top.total_qty).toFixed(0)} টি বিক্রি হয়েছে (দৈনিক গড় ${dailyAvg.toFixed(1)} টি)। আগামী ৭ দিনে আনুমানিক ${weekProjection} টি প্রস্তুত রাখুন।`,
      });
    }

    // 2. Low/critical stock
    const critical = (lowStock || []).filter(
      (s: any) => Number(s.current_stock) <= Number(s.low_stock_alert),
    );
    if (critical.length > 0) {
      const top3 = critical.slice(0, 3);
      const lines = top3.map((s: any) => {
        const reorder = Math.max(
          Math.ceil(Number(s.low_stock_alert) * 3 - Number(s.current_stock)),
          Math.ceil(Number(s.low_stock_alert)),
        );
        return `${s.name_bn || s.name} (${Number(s.current_stock).toFixed(1)}/${Number(s.low_stock_alert)} ${s.unit}) → ${reorder} ${s.unit} reorder`;
      }).join('; ');
      insights.push({
        icon: critical.some((s: any) => Number(s.current_stock) === 0) ? 'warning' : 'stock',
        title: `${critical.length} টি item-এর stock কম`,
        detail: `এই week-এ reorder করুন: ${lines}।`,
      });
    }

    // 3. Peak hour staffing
    const sortedPeaks = (peaks || []).sort(
      (a: any, b: any) => Number(b.order_count) - Number(a.order_count),
    );
    if (sortedPeaks.length > 0) {
      const top = sortedPeaks[0];
      const dayName = DAY_NAMES_BN[Number(top.day_of_week)] || '';
      const hour = Number(top.hour_of_day);
      const hourLabel = hour < 12 ? `সকাল ${hour}টা` : hour === 12 ? 'দুপুর ১২টা' : hour < 18 ? `দুপুর ${hour - 12}টা` : `সন্ধ্যা ${hour - 12}টা`;
      const orderCount = Number(top.order_count);
      const extraStaff = orderCount > 30 ? 2 : orderCount > 15 ? 1 : 0;
      insights.push({
        icon: 'staff',
        title: `Peak time: ${dayName}বার ${hourLabel}`,
        detail: `এই সময়ে গড়ে ${orderCount} order হয়। ${extraStaff > 0 ? `${extraStaff} জন extra waiter রাখুন।` : 'বর্তমান staff যথেষ্ট।'}`,
      });
    }

    // 4. Slow-moving menu items
    const slowItems = (items || []).filter((i: any) => Number(i.total_qty) < 5);
    if (slowItems.length >= 3) {
      const names = slowItems.slice(0, 3).map((i: any) => i.name).join(', ');
      insights.push({
        icon: 'menu',
        title: `${slowItems.length} টি item কম বিক্রি হচ্ছে`,
        detail: `${names} — গত ${days} দিনে ৫ টিরও কম বিক্রি। Discount দিন বা menu থেকে সরান।`,
      });
    }

    // 5. Expense vs revenue ratio
    const totalExpense = (expenses || []).reduce((s: number, e: any) => s + Number(e.amount), 0);
    const totalRevenue = (items || []).reduce((s: number, i: any) => s + Number(i.total_revenue), 0);
    if (totalRevenue > 0) {
      const ratio = (totalExpense / totalRevenue) * 100;
      if (ratio > 60) {
        insights.push({
          icon: 'warning',
          title: `Expense অনেক বেশি (${ratio.toFixed(0)}%)`,
          detail: `গত ${days} দিনে revenue ৳${totalRevenue.toFixed(0)}, expense ৳${totalExpense.toFixed(0)}। Profit margin কমে যাচ্ছে — supplier cost review করুন।`,
        });
      } else if (ratio < 30) {
        insights.push({
          icon: 'trend',
          title: `Healthy profit margin (${(100 - ratio).toFixed(0)}%)`,
          detail: `গত ${days} দিনে revenue ৳${totalRevenue.toFixed(0)}, expense ৳${totalExpense.toFixed(0)}। ভাল চলছে — marketing বাড়ান।`,
        });
      }
    }

    // Fallback if nothing
    if (insights.length === 0) {
      insights.push({
        icon: 'menu',
        title: 'পর্যাপ্ত data নেই',
        detail: `গত ${days} দিনে যথেষ্ট order নেই। কয়েকদিন পর আবার check করুন।`,
      });
    }

    const summary = `গত ${days} দিনের data analyze করে ${insights.length} টি practical insight পাওয়া গেছে।`;

    return new Response(JSON.stringify({
      summary,
      insights,
      generated_at: new Date().toISOString(),
      data_points: {
        items: (items || []).length,
        expenses: (expenses || []).length,
        low_stock: critical.length,
        days,
      },
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('ai-stock-insights error:', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'Unknown error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
