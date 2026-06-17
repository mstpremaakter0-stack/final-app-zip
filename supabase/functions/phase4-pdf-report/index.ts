// Server-rendered PDF reports for entry portal (orders / finance / riders).
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { jsPDF } from 'npm:jspdf@2.5.1';
import autoTable from 'npm:jspdf-autotable@3.8.2';
import { z } from 'npm:zod@3.23.8';

const Schema = z.object({
  report: z.enum(['orders', 'finance', 'riders']),
  from: z.string(),
  to: z.string(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const parsed = Schema.safeParse(await req.json());
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: parsed.error.flatten() }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { report, from, to } = parsed.data;

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`Flavor! — ${report.toUpperCase()} Report`, 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(120);
    doc.text(`Range: ${from.slice(0, 10)} → ${to.slice(0, 10)}`, 14, 25);
    doc.text(`Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`, 14, 30);
    doc.setTextColor(0);

    if (report === 'orders') {
      const { data } = await supabase
        .from('online_orders')
        .select('order_code,status,customer_name,customer_phone,total,delivery_fee,payment_method,payment_received,created_at')
        .gte('created_at', from).lte('created_at', to)
        .order('created_at', { ascending: false }).limit(5000);
      const rows = (data ?? []).map(o => [
        o.order_code, o.status, o.customer_name ?? '', o.customer_phone ?? '',
        `৳${o.total}`, `৳${o.delivery_fee ?? 0}`,
        `${o.payment_method ?? ''}${o.payment_received ? ' ✓' : ''}`,
        new Date(o.created_at).toLocaleString(),
      ]);
      autoTable(doc, {
        startY: 36,
        head: [['Code', 'Status', 'Customer', 'Phone', 'Total', 'Delivery', 'Pay', 'Created']],
        body: rows,
        styles: { fontSize: 7 },
        headStyles: { fillColor: [214, 36, 110] },
      });
    } else if (report === 'finance') {
      const { data } = await supabase
        .from('online_orders')
        .select('total,delivery_fee,platform_fee,payment_method,status,created_at')
        .gte('created_at', from).lte('created_at', to).limit(5000);
      const rows = data ?? [];
      const totals = rows.reduce((a, r: any) => {
        a.gross += Number(r.total || 0);
        a.delivery += Number(r.delivery_fee || 0);
        a.platform += Number(r.platform_fee || 0);
        if (r.status === 'delivered') a.delivered++;
        if (r.status === 'cancelled') a.cancelled++;
        a.count++;
        return a;
      }, { gross: 0, delivery: 0, platform: 0, delivered: 0, cancelled: 0, count: 0 });

      autoTable(doc, {
        startY: 36,
        head: [['Metric', 'Value']],
        body: [
          ['Total orders', String(totals.count)],
          ['Delivered', String(totals.delivered)],
          ['Cancelled', String(totals.cancelled)],
          ['Gross revenue', `৳${totals.gross.toFixed(2)}`],
          ['Delivery fees', `৳${totals.delivery.toFixed(2)}`],
          ['Platform fees', `৳${totals.platform.toFixed(2)}`],
        ],
        headStyles: { fillColor: [214, 36, 110] },
      });

      // Per-payment-method breakdown
      const byPay = new Map<string, { count: number; total: number }>();
      for (const r of rows as any[]) {
        const k = r.payment_method ?? 'unknown';
        const cur = byPay.get(k) ?? { count: 0, total: 0 };
        cur.count++; cur.total += Number(r.total || 0);
        byPay.set(k, cur);
      }
      autoTable(doc, {
        head: [['Payment method', 'Count', 'Total']],
        body: Array.from(byPay.entries()).map(([k, v]) => [k, String(v.count), `৳${v.total.toFixed(2)}`]),
        headStyles: { fillColor: [214, 36, 110] },
      });
    } else {
      const { data } = await supabase
        .from('online_orders')
        .select('rider_id,status,delivery_fee,created_at')
        .not('rider_id', 'is', null)
        .gte('created_at', from).lte('created_at', to).limit(5000);
      const grouped = new Map<string, { total: number; delivered: number; cancelled: number; payout: number }>();
      for (const o of (data ?? []) as any[]) {
        const k = o.rider_id;
        const c = grouped.get(k) ?? { total: 0, delivered: 0, cancelled: 0, payout: 0 };
        c.total++;
        if (o.status === 'delivered') { c.delivered++; c.payout += Number(o.delivery_fee || 0); }
        if (o.status === 'cancelled') c.cancelled++;
        grouped.set(k, c);
      }
      // join rider names
      const riderIds = Array.from(grouped.keys());
      const { data: riders } = await supabase.from('riders').select('id,name,phone').in('id', riderIds);
      const nameMap = new Map((riders ?? []).map(r => [r.id, r] as const));
      const rows = Array.from(grouped.entries())
        .sort((a, b) => b[1].delivered - a[1].delivered)
        .map(([id, c]) => {
          const r = nameMap.get(id);
          return [r?.name ?? id.slice(0, 8), r?.phone ?? '', String(c.total), String(c.delivered), String(c.cancelled), `৳${c.payout.toFixed(2)}`];
        });
      autoTable(doc, {
        startY: 36,
        head: [['Rider', 'Phone', 'Total', 'Delivered', 'Cancelled', 'Payout']],
        body: rows,
        headStyles: { fillColor: [214, 36, 110] },
      });
    }

    const pdfBytes = doc.output('arraybuffer');
    const b64 = btoa(String.fromCharCode(...new Uint8Array(pdfBytes)));

    return new Response(JSON.stringify({ pdf_base64: b64 }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message ?? e) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
