// Shared HTML email templates — Flavor brand (#D6246E)
const BRAND = "#D6246E";
// Resolve public app origin from env (set via `supabase secrets set PUBLIC_APP_ORIGIN=https://yourdomain.com`)
// Falls back gracefully if not configured.
const PUBLIC_APP_ORIGIN = (typeof Deno !== "undefined" ? Deno.env.get("PUBLIC_APP_ORIGIN") : "") || "";

const wrap = (title: string, body: string) => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;padding:0;background:#f6f6f8;font-family:-apple-system,'Plus Jakarta Sans',Segoe UI,sans-serif;color:#111;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.06);">
        <tr><td style="background:${BRAND};padding:18px 24px;color:#fff;font-size:20px;font-weight:800;letter-spacing:.2px;">Flavor!</td></tr>
        <tr><td style="padding:24px;">${body}</td></tr>
        <tr><td style="padding:14px 24px;background:#fafafa;color:#888;font-size:12px;text-align:center;">Sent via Flavor — restaurant ordering platform</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

export const renderTemplate = (key: string, data: Record<string, any> = {}): { subject: string; html: string } => {
  switch (key) {
    case "test":
      return {
        subject: data.subject || "✅ Test email from Flavor!",
        html: wrap("Email", `
          <h2 style="margin:0 0 12px;color:${BRAND};">${data.subject || "Notification"}</h2>
          <p style="white-space:pre-wrap;">${data.body || "This is a test email from your Gmail SMTP configuration."}</p>
          <p style="margin-top:18px;font-size:13px;color:#666;">Sent at: ${new Date().toUTCString()}</p>
        `),
      };
    case "owner-welcome":
      return {
        subject: "Welcome to Flavor!",
        html: wrap("Welcome", `
          <h2 style="margin:0 0 12px;color:${BRAND};">Welcome, ${data.name ?? "Owner"}!</h2>
          <p>আপনার restaurant account তৈরি হয়েছে। Dashboard এ login করে menu, tables, QR setup করুন।</p>
          <p style="margin-top:20px;"><a href="${data.dashboardUrl ?? (PUBLIC_APP_ORIGIN ? `${PUBLIC_APP_ORIGIN}/owner/dashboard` : "#")}" style="background:${BRAND};color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;">Open Dashboard</a></p>
        `),
      };
    case "order-receipt":
      return {
        subject: `Your order #${data.orderId ?? ""} receipt`,
        html: wrap("Order Receipt", `
          <h2 style="margin:0 0 12px;color:${BRAND};">Thank you, ${data.name ?? "Customer"}!</h2>
          <p>Order ID: <b>${data.orderId ?? "—"}</b></p>
          <p>Total: <b>৳${data.total ?? "—"}</b></p>
          <p style="color:#666;">আপনার order kitchen-এ গিয়েছে।</p>
        `),
      };
    case "daily-report":
      return {
        subject: "Today's sales summary",
        html: wrap("Daily Report", `
          <h2 style="margin:0 0 12px;color:${BRAND};">Daily Summary</h2>
          <p>মোট বিক্রি: <b>৳${data.totalSales ?? 0}</b></p>
          <p>Order count: <b>${data.orderCount ?? 0}</b></p>
        `),
      };
    case "credit-low-alert":
      return {
        subject: "⚠️ Low credit balance",
        html: wrap("Low Credit", `
          <h2 style="margin:0 0 12px;color:${BRAND};">Credit Alert</h2>
          <p>আপনার current balance: <b>৳${data.currentBalance ?? 0}</b></p>
          <p>Service uninterrupted রাখতে credit load করুন।</p>
        `),
      };
    default:
      return {
        subject: "Notification from Flavor",
        html: wrap("Flavor", `<p>${data.message ?? "You have a new notification."}</p>`),
      };
  }
};
