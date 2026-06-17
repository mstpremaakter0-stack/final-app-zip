import {
  Building2, Users, BarChart3, DollarSign, Wallet, Megaphone,
  Sparkles, Settings2, Clock, Coins, Phone, Wrench, CheckCircle2,
  Activity, FileText, ShieldAlert, Palette, Ban, Database, Power, MessageSquare,
  Mail, HardDrive, KeyRound, Bell, Headphones, Rocket, Link2, Leaf, Bike, Gauge, MapPin, AlertTriangle,
} from "lucide-react";

export type AdminNavItem = { to: string; icon: any; label: string; desc?: string };
export type AdminSubGroup = { id: string; label: string; icon: any; items: AdminNavItem[] };
export type AdminNavGroup = { id: string; label: string; icon: any; description: string; subgroups: AdminSubGroup[] };

const P = "/admin-portal-x7k9";

export const adminGroups: AdminNavGroup[] = [
  {
    id: "overview", label: "Overview", icon: BarChart3,
    description: "Dashboard, analytics, health, logs.",
    subgroups: [
      {
        id: "overview-main", label: "Dashboard", icon: BarChart3,
        items: [
          { to: `${P}/overview`, icon: BarChart3, label: "Overview", desc: "Main snapshot" },
          { to: `${P}/business-analytics`, icon: BarChart3, label: "Business Analytics", desc: "Revenue & growth" },
          { to: `${P}/health`, icon: Activity, label: "Health", desc: "System status" },
          { to: `${P}/cache-metrics`, icon: Gauge, label: "Cache Metrics", desc: "Cache performance" },
          { to: `${P}/audit-log`, icon: FileText, label: "Audit Log", desc: "Admin actions" },
          ...(import.meta.env.PROD ? [] : [{ to: `${P}/notification-debug`, icon: Bell, label: "Notification Debug", desc: "Dev only" }]),
        ],
      },
    ],
  },
  {
    id: "operations", label: "Operations", icon: Headphones,
    description: "Support, approvals, rider operations.",
    subgroups: [
      {
        id: "support", label: "Support", icon: Headphones,
        items: [
          { to: `${P}/support`, icon: Headphones, label: "Support Inbox", desc: "User tickets" },
        ],
      },
      {
        id: "apps", label: "App Applications", icon: Building2,
        items: [
          { to: `${P}/restaurant-applications`, icon: Building2, label: "Restaurant Apps", desc: "New restaurant signups" },
          { to: `${P}/rider-applications`, icon: Users, label: "Rider Apps", desc: "New rider signups" },
          { to: `${P}/partner-applications`, icon: Users, label: "Partner Apps", desc: "Partner signups" },
        ],
      },
      {
        id: "riders", label: "Riders", icon: Bike,
        items: [
          { to: `${P}/rider-management`, icon: Users, label: "Rider Management", desc: "Manage riders" },
          { to: `${P}/rider-chat`, icon: Headphones, label: "Rider Chat", desc: "Chat with riders" },
          { to: `${P}/delivery-hub`, icon: Bike, label: "Delivery & Pricing", desc: "সব delivery fee এক জায়গায়" },
          { to: `${P}/live-city`, icon: MapPin, label: "Live City Map", desc: "Live tracking" },
          { to: `${P}/late-orders`, icon: AlertTriangle, label: "Late Orders", desc: "৫ মিনিটে receive হয়নি" },
        ],
      },
    ],
  },
  {
    id: "business", label: "Business", icon: Building2,
    description: "Directory, finance, payouts.",
    subgroups: [
      {
        id: "directory", label: "Directory", icon: Users,
        items: [
          { to: `${P}/restaurants`, icon: Building2, label: "Restaurants", desc: "All restaurants" },
          { to: `${P}/customers`, icon: Phone, label: "Customers", desc: "Customer accounts" },
          { to: `${P}/admins`, icon: Users, label: "Admins", desc: "Admin users" },

          { to: `${P}/master-link`, icon: Link2, label: "Master Link", desc: "Outlet linking" },
        ],
      },
      {
        id: "finance", label: "Finance", icon: DollarSign,
        items: [
          { to: `${P}/finance`, icon: DollarSign, label: "Finance", desc: "Overview" },
          { to: `${P}/credits`, icon: Wallet, label: "Credits", desc: "Restaurant credits" },
          { to: `${P}/donations`, icon: Coins, label: "Donations", desc: "Donation records" },
          { to: `${P}/payment-verifications`, icon: KeyRound, label: "Payment Verifications", desc: "Verify payments" },
          { to: `${P}/payout-accounts`, icon: Wallet, label: "Master Payout Accounts", desc: "Payout setup" },
          { to: `${P}/owner-settlements`, icon: Wallet, label: "Owner Settlements", desc: "Restaurant owner payouts" },
        ],
      },
    ],
  },
  {
    id: "marketing", label: "Marketing", icon: Megaphone,
    description: "Promotions, loyalty, engagement.",
    subgroups: [
      {
        id: "promos", label: "Promotions", icon: Megaphone,
        items: [
          { to: `${P}/ads`, icon: Megaphone, label: "Ads", desc: "Ad campaigns" },
          { to: `${P}/coupons`, icon: Coins, label: "Coupons", desc: "Discount codes" },
          { to: `${P}/spins`, icon: Sparkles, label: "Spins", desc: "Spin wheel" },
          { to: `${P}/happy-hour`, icon: Clock, label: "Happy Hour", desc: "Time-based offers" },
        ],
      },
      {
        id: "loyalty", label: "Loyalty & Rewards", icon: Sparkles,
        items: [
          { to: `${P}/loyalty`, icon: Coins, label: "Loyalty", desc: "Loyalty programs" },
          { to: `${P}/loyalty-offers`, icon: Coins, label: "Loyalty Offers", desc: "Reward offers" },
          { to: `${P}/checkin-rewards`, icon: Coins, label: "Check-in Rewards", desc: "Daily check-in" },
          { to: `${P}/member-offers`, icon: Sparkles, label: "Member Offers", desc: "Member-only" },
          { to: `${P}/referrals`, icon: Sparkles, label: "Referrals", desc: "Referral program" },
          { to: `${P}/green-actions`, icon: Leaf, label: "Green Account", desc: "Eco rewards" },
        ],
      },
      {
        id: "engagement", label: "Engagement", icon: Bell,
        items: [
          { to: `${P}/whatsapp-campaigns`, icon: MessageSquare, label: "WhatsApp", desc: "WhatsApp blast" },
          { to: `${P}/push-notifications`, icon: Bell, label: "Push Notifications", desc: "App push" },
          { to: `${P}/engagement-settings`, icon: Settings2, label: "Engagement Settings", desc: "Config" },
        ],
      },
    ],
  },
  {
    id: "security", label: "Security", icon: ShieldAlert,
    description: "Fraud, suspensions, kill-switches.",
    subgroups: [
      {
        id: "security-main", label: "Security & Safety", icon: ShieldAlert,
        items: [
          { to: `${P}/blacklist`, icon: Ban, label: "Blacklist", desc: "Blocked users" },
          { to: `${P}/fraud-detection`, icon: ShieldAlert, label: "Fraud Detection", desc: "Suspicious activity" },
          { to: `${P}/gps-anomalies`, icon: ShieldAlert, label: "GPS Anomalies", desc: "GPS issues" },
          { to: `${P}/suspensions`, icon: ShieldAlert, label: "Suspensions", desc: "Suspended accounts" },
          { to: `${P}/kill-switches`, icon: Power, label: "Kill Switches", desc: "Service toggles" },
          { to: `${P}/trust-monitor`, icon: ShieldAlert, label: "Trust Monitor", desc: "Trust scores" },
          { to: `${P}/rider-score-fraud`, icon: ShieldAlert, label: "Rider Score & Fraud", desc: "Rider safety" },
          { to: `${P}/auto-discount-rules`, icon: ShieldAlert, label: "Auto Discounts & Push", desc: "Auto rules" },
          { to: `${P}/pixel-analytics`, icon: ShieldAlert, label: "Pixel & Ads Analytics", desc: "Tracking data" },
        ],
      },
    ],
  },
  {
    id: "config", label: "Configuration", icon: Settings2,
    description: "App settings, branding, messaging.",
    subgroups: [
      {
        id: "app-config", label: "App Settings", icon: Settings2,
        items: [
          { to: `${P}/features`, icon: Settings2, label: "Features", desc: "Feature flags" },
          { to: `${P}/customer-app-settings`, icon: Settings2, label: "Customer App Settings", desc: "Customer config" },
          { to: `${P}/branding`, icon: Palette, label: "Branding", desc: "Logo & colors" },
          { to: `${P}/policies`, icon: FileText, label: "Policies", desc: "Terms & policy" },
        ],
      },
      {
        id: "messaging", label: "Messaging", icon: Mail,
        items: [
          { to: `${P}/email-templates`, icon: Mail, label: "Email Templates", desc: "Email design" },
          { to: `${P}/notifications`, icon: MessageSquare, label: "SMS / Push", desc: "Notification setup" },
        ],
      },
    ],
  },
  {
    id: "system", label: "System & Tools", icon: Wrench,
    description: "Platform tools.",
    subgroups: [
      {
        id: "platform", label: "Platform", icon: Wrench,
        items: [
          { to: `${P}/controls`, icon: Wrench, label: "Controls", desc: "Global controls" },
          { to: `${P}/partner-api`, icon: KeyRound, label: "Partner API", desc: "API keys" },
          { to: `${P}/backups`, icon: HardDrive, label: "Backups", desc: "Data backups" },
          { to: `${P}/export`, icon: Database, label: "Export", desc: "Data export" },
          { to: `${P}/backend-migration`, icon: Rocket, label: "Backend Migration", desc: "Migration tools" },
        ],
      },
    ],
  },
];

export const ADMIN_HUB_BASE = `${P}/hub`;
