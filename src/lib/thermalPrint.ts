/**
 * ESC/POS thermal printer command builder.
 * Outputs a single Uint8Array of raw bytes ready to send over Bluetooth/USB.
 *
 * Most 58mm printers print 32 chars per line, 80mm printers print 48.
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export type PaperWidth = 58 | 80;

export interface ReceiptData {
  restaurantName: string;
  tagline?: string | null;
  address?: string | null;
  phone?: string | null;
  vatNumber?: string | null;
  orderId: string; // short id displayed
  tableNumber?: number | null;
  orderType: string; // DINE-IN / TAKEAWAY
  pickupCode?: string | null;
  customerName?: string | null;
  staffName?: string | null;
  createdAt: Date;
  items: { name: string; quantity: number; price: number }[];
  subtotal: number;
  discount?: number;
  tip?: number;
  tipStaffName?: string | null;
  total: number;
  currency?: string; // default "BDT" sym
  footerNote?: string;
  width?: PaperWidth;
}

const charsForWidth = (w: PaperWidth) => (w === 58 ? 32 : 48);

const enc = (s: string) => new TextEncoder().encode(s);

const concat = (chunks: (Uint8Array | number[])[]) => {
  const arrs = chunks.map((c) => (c instanceof Uint8Array ? c : new Uint8Array(c)));
  const total = arrs.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.length;
  }
  return out;
};

const center = (text: string, width: number) => {
  const t = text.length > width ? text.slice(0, width) : text;
  const pad = Math.max(0, Math.floor((width - t.length) / 2));
  return ' '.repeat(pad) + t;
};

const twoCol = (left: string, right: string, width: number) => {
  const space = Math.max(1, width - left.length - right.length);
  return left + ' '.repeat(space) + right;
};

const wrap = (text: string, width: number): string[] => {
  if (text.length <= width) return [text];
  const out: string[] = [];
  let rest = text;
  while (rest.length > width) {
    out.push(rest.slice(0, width));
    rest = rest.slice(width);
  }
  if (rest) out.push(rest);
  return out;
};

const money = (n: number) => `${n.toFixed(2)}`;

export function buildReceiptBytes(data: ReceiptData): Uint8Array {
  const width = data.width ?? 80;
  const W = charsForWidth(width);
  const divider = '-'.repeat(W);
  const dDivider = '='.repeat(W);

  const chunks: (Uint8Array | number[])[] = [];

  // Init
  chunks.push([ESC, 0x40]); // ESC @ initialize
  chunks.push([ESC, 0x74, 0x00]); // codepage CP437
  chunks.push([ESC, 0x61, 0x01]); // center align

  // Header — large bold name
  chunks.push([GS, 0x21, 0x11]); // double width + height
  chunks.push([ESC, 0x45, 0x01]); // bold on
  chunks.push(enc(center(data.restaurantName.toUpperCase().slice(0, Math.floor(W / 2)), Math.floor(W / 2))));
  chunks.push([LF]);
  chunks.push([ESC, 0x45, 0x00]); // bold off
  chunks.push([GS, 0x21, 0x00]); // normal size

  if (data.tagline) {
    chunks.push(enc(center(data.tagline.slice(0, W), W)));
    chunks.push([LF]);
  }
  if (data.address) {
    for (const line of wrap(data.address, W)) {
      chunks.push(enc(center(line, W)));
      chunks.push([LF]);
    }
  }
  if (data.phone) {
    chunks.push(enc(center(`Tel: ${data.phone}`, W)));
    chunks.push([LF]);
  }
  if (data.vatNumber) {
    chunks.push(enc(center(`VAT: ${data.vatNumber}`, W)));
    chunks.push([LF]);
  }

  chunks.push([ESC, 0x61, 0x00]); // left align
  chunks.push(enc(divider));
  chunks.push([LF]);

  // Order meta
  chunks.push([ESC, 0x45, 0x01]);
  chunks.push(enc(`ORDER #${data.orderId.toUpperCase()}`));
  chunks.push([LF]);
  chunks.push([ESC, 0x45, 0x00]);

  const tableLine =
    data.tableNumber != null
      ? `Table: ${data.tableNumber}`
      : data.pickupCode
      ? `Pickup: #${data.pickupCode}`
      : data.orderType;
  chunks.push(enc(twoCol(tableLine, data.orderType, W)));
  chunks.push([LF]);

  const dt = data.createdAt;
  const dateStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(
    dt.getFullYear()
  ).slice(2)} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  chunks.push(enc(`Date: ${dateStr}`));
  chunks.push([LF]);

  if (data.customerName) {
    chunks.push(enc(`Customer: ${data.customerName.slice(0, W - 10)}`));
    chunks.push([LF]);
  }
  if (data.staffName) {
    chunks.push(enc(`Staff: ${data.staffName.slice(0, W - 7)}`));
    chunks.push([LF]);
  }

  chunks.push(enc(divider));
  chunks.push([LF]);

  // Items
  for (const it of data.items) {
    const lineTotal = it.price * it.quantity;
    const left = `${it.quantity}x ${it.name}`;
    const right = money(lineTotal);

    if (left.length + right.length + 1 <= W) {
      chunks.push(enc(twoCol(left, right, W)));
      chunks.push([LF]);
    } else {
      // wrap name
      const nameLines = wrap(left, W);
      for (let i = 0; i < nameLines.length - 1; i++) {
        chunks.push(enc(nameLines[i]));
        chunks.push([LF]);
      }
      chunks.push(enc(twoCol(nameLines[nameLines.length - 1], right, W)));
      chunks.push([LF]);
    }
  }

  chunks.push(enc(divider));
  chunks.push([LF]);

  chunks.push(enc(twoCol('Subtotal:', money(data.subtotal), W)));
  chunks.push([LF]);
  if (data.discount && data.discount > 0) {
    chunks.push(enc(twoCol('Discount:', `-${money(data.discount)}`, W)));
    chunks.push([LF]);
  }
  if (data.tip && data.tip > 0) {
    const label = data.tipStaffName ? `Tip (${data.tipStaffName}):` : 'Tip:';
    chunks.push(enc(twoCol(label, money(data.tip), W)));
    chunks.push([LF]);
  }
  chunks.push(enc(divider));
  chunks.push([LF]);

  chunks.push([ESC, 0x45, 0x01]);
  chunks.push([GS, 0x21, 0x01]); // double height for total
  chunks.push(enc(twoCol('TOTAL', money(data.total), Math.floor(W))));
  chunks.push([LF]);
  chunks.push([GS, 0x21, 0x00]);
  chunks.push([ESC, 0x45, 0x00]);

  chunks.push(enc(divider));
  chunks.push([LF, LF]);

  // Footer
  chunks.push([ESC, 0x61, 0x01]); // center
  chunks.push(enc(center(data.footerNote ?? 'Thank you! Please come again', W)));
  chunks.push([LF, LF]);
  chunks.push(enc(center('Powered by Pixerts Agency', W)));
  chunks.push([LF]);
  chunks.push(enc(dDivider));
  chunks.push([LF, LF, LF, LF]);

  // Cut paper (partial)
  chunks.push([GS, 0x56, 0x42, 0x00]);

  return concat(chunks);
}

/** Build an HTML version of the same receipt for browser-print fallback. */
export function buildReceiptHtml(data: ReceiptData): string {
  const width = data.width ?? 80;
  const mm = `${width}mm`;
  const items = data.items
    .map(
      (it) => `
      <tr>
        <td style="padding:1px 0;">${it.quantity}× ${escapeHtml(it.name)}</td>
        <td style="text-align:right;padding:1px 0;">${money(it.price * it.quantity)}</td>
      </tr>`
    )
    .join('');

  const dt = data.createdAt;
  const dateStr = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(
    dt.getFullYear()
  ).slice(2)} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;

  const tableLine =
    data.tableNumber != null
      ? `Table: ${data.tableNumber}`
      : data.pickupCode
      ? `Pickup: #${data.pickupCode}`
      : data.orderType;

  return `<!doctype html><html><head><meta charset="utf-8"/>
  <title>Receipt</title>
  <style>
    @page { size: ${mm} auto; margin: 2mm; }
    * { box-sizing: border-box; }
    html,body { margin:0; padding:0; }
    body { font-family: 'Courier New', ui-monospace, monospace; font-size: 12px; color:#000; width:${mm}; }
    .center { text-align:center; }
    .bold { font-weight: 700; }
    .big { font-size: 16px; }
    .xl { font-size: 20px; }
    hr { border:0; border-top:1px dashed #000; margin:4px 0; }
    table { width:100%; border-collapse: collapse; }
    .row { display:flex; justify-content:space-between; gap:8px; }
    .footer { margin-top:8px; }
    @media print { body { width:${mm}; } }
  </style></head>
  <body>
    <div class="center bold xl">${escapeHtml(data.restaurantName)}</div>
    ${data.tagline ? `<div class="center">${escapeHtml(data.tagline)}</div>` : ''}
    ${data.address ? `<div class="center">${escapeHtml(data.address)}</div>` : ''}
    ${data.phone ? `<div class="center">Tel: ${escapeHtml(data.phone)}</div>` : ''}
    ${data.vatNumber ? `<div class="center">VAT: ${escapeHtml(data.vatNumber)}</div>` : ''}
    <hr/>
    <div class="bold">ORDER #${escapeHtml(data.orderId.toUpperCase())}</div>
    <div class="row"><span>${escapeHtml(tableLine)}</span><span>${escapeHtml(data.orderType)}</span></div>
    <div>Date: ${dateStr}</div>
    ${data.customerName ? `<div>Customer: ${escapeHtml(data.customerName)}</div>` : ''}
    ${data.staffName ? `<div>Staff: ${escapeHtml(data.staffName)}</div>` : ''}
    <hr/>
    <table>${items}</table>
    <hr/>
    <div class="row"><span>Subtotal</span><span>${money(data.subtotal)}</span></div>
    ${data.discount && data.discount > 0 ? `<div class="row"><span>Discount</span><span>-${money(data.discount)}</span></div>` : ''}
    ${data.tip && data.tip > 0 ? `<div class="row"><span>Tip${data.tipStaffName ? ` (${escapeHtml(data.tipStaffName)})` : ''}</span><span>${money(data.tip)}</span></div>` : ''}
    <hr/>
    <div class="row bold big"><span>TOTAL</span><span>${money(data.total)}</span></div>
    <hr/>
    <div class="center footer">${escapeHtml(data.footerNote ?? 'Thank you! Please come again')}</div>
    <div class="center" style="margin-top:6px;">Powered by Pixerts Agency</div>
  </body></html>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
