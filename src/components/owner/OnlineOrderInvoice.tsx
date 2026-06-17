import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Printer, X, Package, Download } from 'lucide-react';

interface Props {
  order: any;
  restaurantName?: string;
  restaurant?: any;
  onClose: () => void;
}

const FT_LABEL: Record<string, string> = {
  delivery: '🛵 ডেলিভারি',
  pickup: '🛍️ পিকআপ',
  preorder_delivery: '⏰ প্রি-অর্ডার (ডেলিভারি)',
  preorder_pickup: '⏰ প্রি-অর্ডার (পিকআপ)',
};

export function OnlineOrderInvoice({ order, restaurantName, restaurant, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const buildPrintHtml = () => {
    const esc = (s: any) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
    const items = order.items || [];
    const itemsRows = items.map((it: any) => `
      <tr>
        <td class="it-name">${esc(it.name)}</td>
        <td class="it-qty">×${esc(it.qty)}</td>
        <td class="it-amt">৳${esc(it.line_total)}</td>
      </tr>`).join('');

    const addrBlock = order.customer_address ? `
      <div class="card addr">
        <div class="card-title">📍 ডেলিভারি ঠিকানা</div>
        <div class="addr-body">${esc(order.customer_address)}</div>
        ${(order.customer_lat && order.customer_lng) ? `<div class="muted">🗺️ ${Number(order.customer_lat).toFixed(5)}, ${Number(order.customer_lng).toFixed(5)}</div>` : ''}
        ${order.distance_km > 0 ? `<div class="muted">দূরত্ব: ${Number(order.distance_km).toFixed(2)} km</div>` : ''}
      </div>` : '';

    const schedRow = order.scheduled_for ? `<div class="meta-row"><span>সময়সূচী</span><b>${esc(new Date(order.scheduled_for).toLocaleString('bn-BD'))}</b></div>` : '';

    return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(order.order_code)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  html,body{margin:0;padding:0;background:#fff;color:#0f172a}
  body{font-family:'Plus Jakarta Sans','SolaimanLipi','Noto Sans Bengali',-apple-system,Segoe UI,sans-serif;font-size:12px;line-height:1.5;padding:14px;max-width:340px;margin:0 auto}
  .hdr{position:relative;text-align:center;padding:14px 12px 12px;background:linear-gradient(135deg,#D6246E 0%,#a8195a 100%);color:#fff;border-radius:10px;margin-bottom:14px}
  .hdr h1{margin:0;font-size:20px;font-weight:800;letter-spacing:.3px}
  .hdr .tag{margin:3px 0 0;font-size:10.5px;opacity:.92}
  .hdr .meta{margin-top:4px;font-size:10px;opacity:.88}
  .hdr .badge{display:inline-block;margin-top:8px;background:rgba(255,255,255,.22);backdrop-filter:blur(4px);border:1px solid rgba(255,255,255,.35);color:#fff;padding:3px 11px;border-radius:999px;font-size:9.5px;font-weight:700;letter-spacing:1px}
  .code-strip{display:flex;justify-content:space-between;align-items:center;background:#0f172a;color:#fff;padding:9px 12px;border-radius:8px;margin-bottom:12px;font-size:11px}
  .code-strip .code{font-family:'JetBrains Mono',ui-monospace,monospace;font-weight:700;font-size:13px;letter-spacing:.5px}
  .code-strip .type{background:#fff;color:#0f172a;padding:2px 8px;border-radius:6px;font-weight:700;font-size:10px}
  .card{border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px;margin-bottom:10px;background:#fff}
  .card-title{font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:#94a3b8;margin-bottom:6px}
  .meta-row{display:flex;justify-content:space-between;padding:3px 0;font-size:11.5px}
  .meta-row span{color:#64748b}
  .meta-row b{color:#0f172a;font-weight:600}
  .addr{border-left:3px solid #D6246E;background:#fef3f7}
  .addr-body{white-space:pre-wrap;font-size:11.5px;color:#334155;font-weight:500}
  .muted{font-size:10px;color:#64748b;margin-top:3px}
  table.items{width:100%;border-collapse:collapse;margin-top:4px}
  table.items th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:1px;color:#94a3b8;font-weight:700;padding:5px 4px;border-bottom:1.5px solid #0f172a}
  table.items td{padding:6px 4px;border-bottom:1px dotted #e2e8f0;font-size:11.5px;vertical-align:top}
  table.items tr:last-child td{border-bottom:none}
  .it-name{font-weight:600;color:#0f172a}
  .it-qty{color:#64748b;text-align:center;width:36px}
  .it-amt{text-align:right;font-weight:700;width:58px;white-space:nowrap}
  .totals{background:#f8fafc;border-radius:8px;padding:10px 12px;margin-top:10px}
  .tot-row{display:flex;justify-content:space-between;padding:3px 0;font-size:11.5px}
  .tot-row span{color:#64748b}
  .tot-row b{color:#0f172a;font-weight:600}
  .grand{margin-top:8px;padding-top:9px;border-top:2px dashed #0f172a;display:flex;justify-content:space-between;align-items:baseline;font-size:16px;font-weight:800}
  .grand .gv{color:#D6246E;font-size:18px}
  .notes{margin-top:10px;background:#fffbeb;border-left:3px solid #f59e0b;border-radius:6px;padding:8px 10px;font-size:11px;color:#78350f;font-style:italic}
  .footer{text-align:center;margin-top:16px;padding-top:12px;border-top:1.5px dashed #cbd5e1}
  .footer .thx{font-size:13px;font-weight:800;color:#D6246E;margin-bottom:3px}
  .footer p{margin:1px 0;font-size:9.5px;color:#94a3b8}
  .footer .brand-line{font-size:10.5px;font-weight:700;color:#0f172a;letter-spacing:.5px;margin-top:4px}
  @media print { body{padding:0} .hdr{box-shadow:none} }
</style></head><body>
  <div class="hdr">
    <h1>${esc(restaurantName || restaurant?.name || 'Restaurant')}</h1>
    ${restaurant?.tagline ? `<p class="tag">${esc(restaurant.tagline)}</p>` : ''}
    ${restaurant?.address ? `<p class="meta">📍 ${esc(restaurant.address)}</p>` : ''}
    ${restaurant?.phone ? `<p class="meta">☎ ${esc(restaurant.phone)}</p>` : ''}
    <span class="badge">ONLINE ORDER · INVOICE</span>
  </div>

  <div class="code-strip">
    <span class="code">${esc(order.order_code)}</span>
    <span class="type">${esc(FT_LABEL[order.fulfillment_type] || order.fulfillment_type || '')}</span>
  </div>

  <div class="card">
    <div class="card-title">অর্ডার তথ্য</div>
    <div class="meta-row"><span>তারিখ</span><b>${esc(new Date(order.created_at).toLocaleString('bn-BD'))}</b></div>
    ${schedRow}
    <div class="meta-row"><span>পেমেন্ট</span><b>${esc((order.payment_method || '').toUpperCase())}</b></div>
  </div>

  ${addrBlock}

  <div class="card">
    <div class="card-title">🍽️ অর্ডার আইটেম (${items.length})</div>
    <table class="items">
      <thead><tr><th>আইটেম</th><th style="text-align:center">Qty</th><th style="text-align:right">দাম</th></tr></thead>
      <tbody>${itemsRows}</tbody>
    </table>
  </div>

  <div class="totals">
    <div class="tot-row"><span>সাবটোটাল</span><b>৳${esc(order.subtotal)}</b></div>
    ${order.delivery_fee > 0 ? `<div class="tot-row"><span>ডেলিভারি ফি</span><b>৳${esc(order.delivery_fee)}</b></div>` : ''}
    
    <div class="grand"><span>মোট</span><span class="gv">৳${esc(order.total)}</span></div>
  </div>

  ${order.notes ? `<div class="notes">📝 ${esc(order.notes)}</div>` : ''}

  <div class="footer">
    <div class="thx">ধন্যবাদ! 🙏</div>
    <p>আপনার অর্ডারের জন্য কৃতজ্ঞ</p>
    <div class="brand-line">— Powered by Flavor! —</div>
    <p>QR মেনু · অনলাইন অর্ডার · ডেলিভারি</p>
    <p style="font-size:8.5px;margin-top:4px">কাস্টমার তথ্য গোপনীয়তার জন্য প্রিন্ট হয়নি</p>
  </div>
</body></html>`;
  };

  const print = () => {
    const w = window.open('', '_blank', 'width=420,height=720');
    if (!w) return;
    w.document.write(buildPrintHtml());
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); w.close(); }, 350);
  };

  const downloadHtml = () => {
    const blob = new Blob([buildPrintHtml()], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `invoice-${order.order_code}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const items = order.items || [];

  return (
    <div className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={onClose}>
      <div className="bg-white text-slate-900 rounded-2xl max-w-md w-full max-h-[92vh] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-pink-50 to-rose-50">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-[#D6246E] text-white flex items-center justify-center shadow-sm">
              <Package className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-sm leading-tight">অনলাইন অর্ডার ইনভয়েস</h3>
              <p className="text-[11px] text-slate-500 leading-tight">{order.order_code}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/70 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-auto flex-1">
          <div ref={ref} className="p-5">
            {/* Brand block */}
            <div className="brand">
              <h1>{restaurantName || restaurant?.name || 'Restaurant'}</h1>
              {restaurant?.tagline && <p>{restaurant.tagline}</p>}
              {restaurant?.address && <p>📍 {restaurant.address}</p>}
              {restaurant?.phone && <p>☎ {restaurant.phone}</p>}
              <span className="badge">ONLINE ORDER</span>
            </div>

            {/* Meta */}
            <div className="section">
              <div className="section-title">অর্ডার তথ্য</div>
              <div className="row"><span className="lbl">অর্ডার কোড</span><span className="val">{order.order_code}</span></div>
              <div className="row"><span className="lbl">তারিখ</span><span className="val">{new Date(order.created_at).toLocaleString('bn-BD')}</span></div>
              <div className="row"><span className="lbl">টাইপ</span><span className="val">{FT_LABEL[order.fulfillment_type] || order.fulfillment_type}</span></div>
              {order.scheduled_for && (
                <div className="row"><span className="lbl">সময়সূচী</span><span className="val">{new Date(order.scheduled_for).toLocaleString('bn-BD')}</span></div>
              )}
              <div className="row"><span className="lbl">পেমেন্ট</span><span className="val">{(order.payment_method || '').toUpperCase()}</span></div>
            </div>

            {/* Delivery address */}
            {order.customer_address && (
              <div className="section">
                <div className="section-title">📍 ডেলিভারি ঠিকানা</div>
                <div className="addr">{order.customer_address}</div>
                {(order.customer_lat && order.customer_lng) && (
                  <p style={{ fontSize: '10.5px', marginTop: '4px' }}>
                    <a href={`https://maps.google.com/?q=${order.customer_lat},${order.customer_lng}`} target="_blank" rel="noreferrer">
                      🗺️ Map: {Number(order.customer_lat).toFixed(5)}, {Number(order.customer_lng).toFixed(5)}
                    </a>
                  </p>
                )}
                {order.distance_km > 0 && (
                  <p style={{ fontSize: '10.5px', color: '#64748b', marginTop: '4px' }}>দূরত্ব: {Number(order.distance_km).toFixed(2)} km</p>
                )}
              </div>
            )}

            {/* Items */}
            <div className="section">
              <div className="section-title">🍽️ অর্ডার আইটেম ({items.length})</div>
              <div className="items">
                {items.map((it: any, i: number) => (
                  <div className="item" key={i}>
                    <span className="name">{it.name}</span>
                    <span className="qty">× {it.qty}</span>
                    <span className="price">৳{it.line_total}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="totals">
              <div className="row"><span className="lbl">সাবটোটাল</span><span className="val">৳{order.subtotal}</span></div>
              {order.delivery_fee > 0 && <div className="row"><span className="lbl">ডেলিভারি ফি</span><span className="val">৳{order.delivery_fee}</span></div>}
              
              <div className="row grand"><span>মোট</span><span className="val">৳{order.total}</span></div>
            </div>

            {order.notes && <div className="notes">📝 {order.notes}</div>}

            {/* Footer */}
            <div className="footer">
              <p className="thx">ধন্যবাদ! 🙏</p>
              <p>— Powered by Flavor! —</p>
              <p>QR মেনু · অনলাইন অর্ডার · ডেলিভারি</p>
              <p style={{ fontSize: '9px', marginTop: '4px' }}>কাস্টমার তথ্য গোপনীয়তার জন্য প্রিন্ট হয়নি</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex gap-2">
          <Button onClick={print} className="flex-1 gap-1.5 bg-[#D6246E] hover:bg-[#b91e5d]">
            <Printer className="w-4 h-4" /> প্রিন্ট করুন
          </Button>
          <Button variant="outline" onClick={downloadHtml} className="gap-1.5" title="HTML হিসেবে সেভ">
            <Download className="w-4 h-4" />
          </Button>
          <Button variant="outline" onClick={onClose}>বন্ধ</Button>
        </div>
      </div>
    </div>
  );
}
