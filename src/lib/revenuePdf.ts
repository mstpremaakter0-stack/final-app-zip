// Phase 7-8: lazy-load jspdf + yield-to-main between heavy steps.

import { yieldToMain, pdfToastStart, pdfToastDone, pdfToastError } from './pdfProgress';

type Row = (string | number)[];

function fmt(n: any) {
  return `Tk ${Number(n || 0).toFixed(2)}`;
}

async function loadPdfDeps() {
  const [{ jsPDF }, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  return { jsPDF, autoTable: autoTableMod.default };
}

export async function downloadMonthRevenuePDF(stats: any, restaurantName?: string) {
  if (!stats) return;
  const monthLabel = stats.monthLabel || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const filename = `revenue-${monthLabel.replace(/\s+/g, '-')}.pdf`;

  const progress = pdfToastStart(filename);
  try {
    await yieldToMain();
    const { jsPDF, autoTable } = await loadPdfDeps();
    await yieldToMain();
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Monthly Revenue Report', 14, 18);
    doc.setFontSize(11);
    doc.text(`Restaurant: ${restaurantName || '-'}`, 14, 26);
    doc.text(`Month: ${monthLabel}`, 14, 32);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 38);

    const body: Row[] = [
      ['POS Counter', stats.monthPosCount ?? 0, fmt(stats.monthPosRevenue)],
      ['QR / Menu', stats.monthQrCount ?? 0, fmt(stats.monthQrRevenue)],
      ['Online / Delivery', stats.monthOnlineCount ?? 0, fmt(stats.monthOnlineRevenue)],
    ];
    autoTable(doc, {
      startY: 46,
      head: [['Channel', 'Orders', 'Revenue']],
      body,
      foot: [['TOTAL', stats.monthCount ?? 0, fmt(stats.monthRevenue)]],
      headStyles: { fillColor: [214, 36, 110] },
      footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold' },
    });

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

export async function downloadDailyReportsPDF(
  rows: Array<{
    report_date: string;
    cash_total?: number; bkash_total?: number; nagad_total?: number;
    card_total?: number; other_total?: number; online_total?: number;
    grand_total?: number; order_count?: number;
  }>,
  range: { from: string; to: string },
  restaurantName?: string,
) {
  const filename = `daily-reports-${range.from}_to_${range.to}.pdf`;
  const progress = pdfToastStart(filename);
  try {
    await yieldToMain();
    const { jsPDF, autoTable } = await loadPdfDeps();
    await yieldToMain();
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(16);
    doc.text('Daily Sales Report', 14, 18);
    doc.setFontSize(11);
    doc.text(`Restaurant: ${restaurantName || '-'}`, 14, 26);
    doc.text(`Range: ${range.from}  to  ${range.to}`, 14, 32);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 38);

    const body: Row[] = rows.map((r) => [
      r.report_date,
      r.order_count ?? 0,
      fmt(r.cash_total),
      fmt(r.bkash_total),
      fmt(r.nagad_total),
      fmt(r.card_total),
      fmt(r.other_total),
      fmt(r.online_total),
      fmt(r.grand_total),
    ]);

    const tot = rows.reduce(
      (s, r) => ({
        orders: s.orders + Number(r.order_count || 0),
        cash: s.cash + Number(r.cash_total || 0),
        bkash: s.bkash + Number(r.bkash_total || 0),
        nagad: s.nagad + Number(r.nagad_total || 0),
        card: s.card + Number(r.card_total || 0),
        other: s.other + Number(r.other_total || 0),
        online: s.online + Number(r.online_total || 0),
        grand: s.grand + Number(r.grand_total || 0),
      }),
      { orders: 0, cash: 0, bkash: 0, nagad: 0, card: 0, other: 0, online: 0, grand: 0 },
    );

    await yieldToMain();
    autoTable(doc, {
      startY: 46,
      head: [['Date', 'Orders', 'Cash', 'bKash', 'Nagad', 'Card', 'Other', 'Online', 'Total']],
      body,
      foot: [['TOTAL', tot.orders, fmt(tot.cash), fmt(tot.bkash), fmt(tot.nagad), fmt(tot.card), fmt(tot.other), fmt(tot.online), fmt(tot.grand)]],
      headStyles: { fillColor: [214, 36, 110] },
      footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold' },
      styles: { fontSize: 9 },
    });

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
