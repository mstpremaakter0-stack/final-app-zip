// Phase 7-8: jspdf + jspdf-autotable lazy-loaded; main thread yields between
// heavy steps so the UI doesn't freeze while large reports render.

import { yieldToMain, pdfToastStart, pdfToastDone, pdfToastError } from './pdfProgress';

interface OrderRow {
  order_code: string;
  customer_name?: string | null;
  total: number;
  payment_method?: string | null;
  status: string;
  distance_km?: number | null;
  delivered_at?: string | null;
  cancelled_at?: string | null;
  created_at: string;
}

interface LedgerRow {
  online_order_id: string;
  amount: number;
  earning: number;
}

export interface DailySettlementInput {
  riderName: string;
  riderPhone?: string;
  date: Date;
  orders: (OrderRow & { id: string })[];
  ledger: LedgerRow[];
}

export async function downloadDailySettlementPdf(input: DailySettlementInput) {
  const { riderName, riderPhone, date, orders, ledger } = input;
  const dateStr = date.toLocaleDateString('en-CA');
  const filename = `settlement-${riderName.replace(/\s+/g, '_')}-${dateStr}.pdf`;

  const progress = pdfToastStart(filename);
  try {
    await yieldToMain();
    const [{ jsPDF }, autoTableMod] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    const autoTable = autoTableMod.default;
    await yieldToMain();

    const doc = new jsPDF();

    const ledgerMap = new Map(ledger.map((l) => [l.online_order_id, l]));
    const delivered = orders.filter((o) => o.status === 'delivered');
    const refunded = orders.filter((o) => o.status === 'cancelled');

    const codTotal = delivered.reduce((s, o) => s + ((o.payment_method === 'cod') ? Number(o.total) : 0), 0);
    const earnTotal = delivered.reduce((s, o) => s + Number(ledgerMap.get(o.id)?.earning || 0), 0);
    const refundTotal = refunded.reduce((s, o) => s + Number(o.total), 0);
    const owedToCompany = Math.max(0, codTotal - earnTotal);
    const netEarnings = earnTotal;

    // Header
    doc.setFontSize(16); doc.setFont('helvetica', 'bold');
    doc.text('Daily Settlement Report', 14, 16);
    doc.setFontSize(10); doc.setFont('helvetica', 'normal');
    doc.text(`Rider: ${riderName}${riderPhone ? '  (' + riderPhone + ')' : ''}`, 14, 23);
    doc.text(`Date: ${dateStr}`, 14, 29);
    doc.text(`Generated: ${new Date().toLocaleString('en-GB')}`, 14, 35);

    // Summary box
    doc.setFillColor(245, 246, 250);
    doc.rect(14, 40, 182, 32, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text('Summary', 18, 47);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    const sumX1 = 18, sumX2 = 110;
    doc.text(`Delivered orders: ${delivered.length}`, sumX1, 54);
    doc.text(`Cancelled / Refund: ${refunded.length}`, sumX1, 60);
    doc.text(`Total COD collected: Tk ${codTotal.toFixed(2)}`, sumX1, 66);
    doc.text(`Refund amount: Tk ${refundTotal.toFixed(2)}`, sumX2, 54);
    doc.text(`Net earnings (commission): Tk ${netEarnings.toFixed(2)}`, sumX2, 60);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(180, 40, 60);
    doc.text(`Owed to company: Tk ${owedToCompany.toFixed(2)}`, sumX2, 66);
    doc.setTextColor(0, 0, 0); doc.setFont('helvetica', 'normal');

    await yieldToMain();

    // Delivered table
    autoTable(doc, {
      startY: 80,
      head: [['#', 'Order', 'Customer', 'Pay', 'KM', 'Total', 'Commission', 'Owed']],
      body: delivered.map((o, i) => {
        const l = ledgerMap.get(o.id);
        const owed = Math.max(0, Number(l?.amount || 0) - Number(l?.earning || 0));
        return [
          String(i + 1),
          o.order_code,
          (o.customer_name || '').slice(0, 22),
          (o.payment_method || '').toUpperCase(),
          o.distance_km != null ? Number(o.distance_km).toFixed(1) : '-',
          Number(o.total).toFixed(0),
          Number(l?.earning || 0).toFixed(0),
          owed.toFixed(0),
        ];
      }),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [214, 36, 110] },
      didDrawPage: (d) => {
        doc.setFontSize(9); doc.setTextColor(120);
        doc.text('Delivered Orders', 14, d.cursor!.y - (delivered.length ? 0 : 4));
      },
    });

    // Refund/cancel table
    if (refunded.length) {
      await yieldToMain();
      const lastY = (doc as any).lastAutoTable?.finalY || 90;
      autoTable(doc, {
        startY: lastY + 8,
        head: [['#', 'Order', 'Customer', 'Total', 'Cancelled at']],
        body: refunded.map((o, i) => [
          String(i + 1),
          o.order_code,
          (o.customer_name || '').slice(0, 24),
          Number(o.total).toFixed(0),
          o.cancelled_at ? new Date(o.cancelled_at).toLocaleString('en-GB') : '-',
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [120, 120, 120] },
      });
    }

    // Footer
    const pageHeight = doc.internal.pageSize.height;
    doc.setFontSize(8); doc.setTextColor(140);
    doc.text('Signature (Rider): ___________________      Signature (Admin): ___________________', 14, pageHeight - 12);

    await yieldToMain();
    doc.save(filename);
    progress.dismiss();
    pdfToastDone(filename);
  } catch (e) {
    progress.dismiss();
    pdfToastError((e as Error).message || 'unknown error');
    throw e;
  }
}
