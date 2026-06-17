// Cost + ON/OFF impact metadata for each kill switch
// "paid" = costs money per call (AI tokens, SMS, etc.)
// "free" = uses Lovable Cloud free tier or browser-side only

export type CostTier = "free" | "paid" | "low_cost";

export interface KillSwitchMeta {
  cost: CostTier;
  costDetail: string;       // Bangla: koto khoroch, ki ki bill ashe
  whenOff: string;          // Off korle ki bondho hobe
  whenOn: string;           // On korle ki abar chalu hobe
  affectedFeatures: string[]; // Kon kon page/feature dependent
}

export const KILL_SWITCH_META: Record<string, KillSwitchMeta> = {
  // ========== AI features (Pure code/algorithm — no AI call, no API key, fully free) ==========
  ai_churn_predict: {
    cost: "free",
    costDetail: "Pure rule-based logic — kono AI call na, kono token cost na. Inactive days + visit count theke risk score + win-back message template generate hoy. 100% free, fast, no rate limit.",
    whenOff: "Owner Dashboard-e 'Churn Risk' card load hobe na. Inactive customer prediction off.",
    whenOn: "Algorithm auto-detect korbe kon customer 15+ din asheni → loyal hole 15%, casual hole 10% discount template-e win-back message toiri korbe.",
    affectedFeatures: ["Owner Dashboard → Churn Insights", "Churn page"],
  },
  ai_personalized_offer: {
    cost: "free",
    costDetail: "Pure code — customer-er order history theke most-ordered item + same category pairing algorithm-e bachai hoy. Kono AI call na, kono cost na.",
    whenOff: "Customer menu-te 'Just for you' personalized banner dekhabe na.",
    whenOn: "Customer-er order history theke favorite item bujhe pairing offer (5+ visit → 15%, 2-4 → 10%, new → 5%) suggest korbe.",
    affectedFeatures: ["Customer Menu → AI Banner"],
  },
  ai_review_sentiment: {
    cost: "free",
    costDetail: "Rating + Bangla/English/Banglish keyword matching algorithm. Kono AI call na, instant classify hoy. 100% free.",
    whenOff: "Review-e sentiment tag (positive/negative/neutral) dekhabe na.",
    whenOn: "Rating + comment keyword analyze kore positive/negative/neutral classify + summary template toiri korbe.",
    affectedFeatures: ["Owner Reviews page", "Review notification"],
  },
  ai_stock_insights: {
    cost: "free",
    costDetail: "Pure formula-based — sales analytics + low stock + peak hours + expense ratio theke rule-based insight. Kono AI call na, kono cost na.",
    whenOff: "Stock + staffing insight card off. Owner manual e dekhbe.",
    whenOn: "Low stock auto-alert, reorder quantity, peak hour staffing, slow-moving items + profit margin analysis dekhabe.",
    affectedFeatures: ["Inventory page", "AI Insights card"],
  },

  // ========== API (FREE / LOW COST) ==========
  cron_birthday: {
    cost: "free",
    costDetail: "Database-er moddhe cron job. Khoroch nei. Sudhu compute time.",
    whenOff: "Birthday/anniversary greeting auto-send bondho. Owner manual e WhatsApp pathate hobe.",
    whenOn: "Protidin shokal-e birthday customer-der auto greeting + reward pathabe.",
    affectedFeatures: ["Birthday Club", "Customer Birthday Banner"],
  },
  cron_daily_reports: {
    cost: "free",
    costDetail: "Daily cash report generation. Server-side cron, free.",
    whenOff: "Daily cash report auto-generate hobe na. Owner manual e dekhte hobe.",
    whenOn: "Protidin raat 11:59 PM-e cash close report toiri kore notification dibe.",
    affectedFeatures: ["Daily Reports", "Cash Register"],
  },
  realtime_orders: {
    cost: "free",
    costDetail: "Supabase Realtime websocket. Free tier-e 200 concurrent connection.",
    whenOff: "Notun order asle owner page refresh kore dekhte hobe. 30 second-e auto-poll cholbe.",
    whenOn: "Order asha-mati instant notification + sound + screen update.",
    affectedFeatures: ["Orders page", "Kitchen page", "Waiter Calls Banner"],
  },
  weather_api: {
    cost: "low_cost",
    costDetail: "Open-Meteo free API (din-e 10,000 call). Cost nei kintu rate limit ache.",
    whenOff: "Customer menu-te 'Bristi-r din-e gorom cha' jatio suggestion off.",
    whenOn: "Weather-er upor base kore menu item highlight korbe (e.g., gorom-e cold drinks).",
    affectedFeatures: ["Customer Menu → Weather Banner"],
  },
  tracking_pixels: {
    cost: "free",
    costDetail: "Facebook Pixel + Google Analytics. Both free.",
    whenOff: "Marketing tracking off. Ad performance dekha jabe na.",
    whenOn: "Customer behavior, page view, conversion track hobe.",
    affectedFeatures: ["Customer Menu", "Order Confirm pages"],
  },
  location_ping: {
    cost: "free",
    costDetail: "Browser Geolocation API. Free.",
    whenOff: "Customer location HotZone map-e dekhabe na. Hub area analysis bondho.",
    whenOn: "Customer permission dile location save kore HotZone dekhabe.",
    affectedFeatures: ["HotZone Map", "AI Insights"],
  },

  // ========== ENGAGEMENT ==========
  spin_wheel: {
    cost: "free",
    costDetail: "Sob client-side. Database-e sudhu prize log. Free.",
    whenOff: "Customer Spin Wheel khulte parbe na. 'Bondho ekhon' message dekhabe.",
    whenOn: "Customer order korar pore spin korte parbe → discount/free item jitbe.",
    affectedFeatures: ["Customer Spin page", "Public Winners"],
  },
  whatsapp_marketing: {
    cost: "paid",
    costDetail: "WhatsApp Business API per-message charge (~$0.005/msg). Owner-er nijer WhatsApp number theke gele free.",
    whenOff: "Owner bulk WhatsApp campaign pathate parbe na.",
    whenOn: "Customer segment select kore broadcast pathano jabe.",
    affectedFeatures: ["WhatsApp Marketing page"],
  },

  // ========== PWA ==========
  pwa_install: {
    cost: "free",
    costDetail: "Browser-side prompt. Khoroch nei.",
    whenOff: "Customer-ke 'App install korun' banner dekhabe na.",
    whenOn: "Customer phone-e app icon add korar option pabe.",
    affectedFeatures: ["Customer Menu → Install Banner"],
  },
};

export const COST_BADGE: Record<CostTier, { label: string; className: string }> = {
  free: { label: "FREE", className: "bg-success/15 text-success border-success/30" },
  low_cost: { label: "LOW COST", className: "bg-warning/15 text-warning border-warning/30" },
  paid: { label: "PAID 💰", className: "bg-destructive/15 text-destructive border-destructive/30" },
};
