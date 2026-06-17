// Auto daily cash close — aggregates POS + QR sales, writes to daily_cash_reports
// Triggered by pg_cron at 17:59 UTC (11:59 PM Bangladesh time)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SaleRow {
  total: number | string;
  payment_method: string;
}

const VARIANCE_THRESHOLD = 100; // ৳100 = "big" variance

function bdDateString(d = new Date()): string {
  // Bangladesh = UTC+6
  const bd = new Date(d.getTime() + 6 * 60 * 60 * 1000);
  return bd.toISOString().slice(0, 10);
}

function bucketByMethod(rows: SaleRow[]) {
  const totals = { cash: 0, bkash: 0, nagad: 0, card: 0, other: 0, grand: 0 };
  for (const r of rows) {
    const amt = Number(r.total) || 0;
    totals.grand += amt;
    const m = (r.payment_method || "").toLowerCase();
    if (m === "cash") totals.cash += amt;
    else if (m === "bkash") totals.bkash += amt;
    else if (m === "nagad") totals.nagad += amt;
    else if (m === "card") totals.card += amt;
    else totals.other += amt;
  }
  return totals;
}

async function processRestaurant(supabase: ReturnType<typeof createClient>, restaurantId: string, reportDate: string) {
  // BD day window in UTC
  const dayStartBD = new Date(`${reportDate}T00:00:00+06:00`);
  const dayEndBD = new Date(dayStartBD.getTime() + 24 * 60 * 60 * 1000);
  const startISO = dayStartBD.toISOString();
  const endISO = dayEndBD.toISOString();

  // POS sales
  const { data: posSales = [] } = await supabase
    .from("pos_sales")
    .select("total, payment_method")
    .eq("restaurant_id", restaurantId)
    .gte("created_at", startISO)
    .lt("created_at", endISO);

  // QR orders (paid only)
  const { data: qrOrders = [] } = await supabase
    .from("orders")
    .select("total, payment_method")
    .eq("restaurant_id", restaurantId)
    .eq("payment_status", "paid")
    .gte("created_at", startISO)
    .lt("created_at", endISO);

  const pos = bucketByMethod(posSales as SaleRow[]);
  const qr = bucketByMethod(qrOrders as SaleRow[]);

  const cash_total = pos.cash + qr.cash;
  const bkash_total = pos.bkash + qr.bkash;
  const nagad_total = pos.nagad + qr.nagad;
  const card_total = pos.card + qr.card;
  const other_total = pos.other + qr.other;
  const grand_total = pos.grand + qr.grand;

  // Shifts closed during this BD day
  const { data: shifts = [] } = await supabase
    .from("cash_shifts")
    .select("expected_cash, actual_cash, variance, status")
    .eq("restaurant_id", restaurantId)
    .gte("opened_at", startISO)
    .lt("opened_at", endISO);

  const closedShifts = (shifts as Array<{ expected_cash: number; actual_cash: number | null; variance: number | null; status: string }>).filter(s => s.status === "closed");
  const expected_cash = closedShifts.reduce((s, x) => s + Number(x.expected_cash || 0), 0);
  const actual_cash = closedShifts.reduce((s, x) => s + Number(x.actual_cash || 0), 0);
  const variance = closedShifts.reduce((s, x) => s + Number(x.variance || 0), 0);

  const payload = {
    restaurant_id: restaurantId,
    report_date: reportDate,
    cash_total,
    bkash_total,
    nagad_total,
    card_total,
    other_total,
    grand_total,
    pos_sales_total: pos.grand,
    qr_orders_total: qr.grand,
    pos_count: (posSales as SaleRow[]).length,
    qr_count: (qrOrders as SaleRow[]).length,
    order_count: (posSales as SaleRow[]).length + (qrOrders as SaleRow[]).length,
    shift_count: closedShifts.length,
    expected_cash,
    actual_cash: closedShifts.length ? actual_cash : null,
    variance: closedShifts.length ? variance : null,
    notification_channels: ["dashboard"],
    notification_sent: true,
    generated_at: new Date().toISOString(),
  };

  // Upsert by (restaurant_id, report_date)
  const { error } = await supabase
    .from("daily_cash_reports")
    .upsert(payload, { onConflict: "restaurant_id,report_date" });

  if (error) {
    console.error(`[daily-cash-close] restaurant ${restaurantId}:`, error.message);
    return { restaurantId, ok: false, error: error.message };
  }

  const isBigVariance = Math.abs(variance) > VARIANCE_THRESHOLD;
  return { restaurantId, ok: true, grand_total, variance, big_variance: isBigVariance };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let body: { restaurant_id?: string; report_date?: string } = {};
    try { body = await req.json(); } catch { /* empty body ok */ }

    const reportDate = body.report_date || bdDateString();

    let restaurantIds: string[] = [];
    if (body.restaurant_id) {
      restaurantIds = [body.restaurant_id];
    } else {
      const { data: rs = [] } = await supabase.from("restaurants").select("id");
      restaurantIds = (rs as Array<{ id: string }>).map(r => r.id);
    }

    const results = [];
    for (const rid of restaurantIds) {
      results.push(await processRestaurant(supabase, rid, reportDate));
    }

    return new Response(
      JSON.stringify({ success: true, report_date: reportDate, processed: results.length, results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[daily-cash-close] fatal:", err);
    return new Response(
      JSON.stringify({ success: false, error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
