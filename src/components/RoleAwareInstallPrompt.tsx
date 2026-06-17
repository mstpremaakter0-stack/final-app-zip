import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Bike,
  ChefHat,
  ShoppingBag,
  Utensils,
  LayoutDashboard,
  LogIn,
  Users,
  Download,
  X,
  Share,
  Plus,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

interface RoleConfig {
  match: (path: string) => boolean;
  key: string;
  title: string;
  message: string;
  icon: LucideIcon;
  scope: string;
}

const ROLES: RoleConfig[] = [
  { key: "rider",   match: (p) => p.startsWith("/rider") || p.startsWith("/rider-app"),   title: "Flavor Rider",   message: "Get instant delivery alerts and work offline.", icon: Bike,            scope: "/rider" },
  { key: "kitchen", match: (p) => p.startsWith("/kitchen"), title: "Flavor Kitchen", message: "Manage orders in real-time with zero lag.",     icon: ChefHat,         scope: "/kitchen" },
  { key: "online",  match: (p) => p.startsWith("/online") || p.startsWith("/order") || p.startsWith("/checkout") || p.startsWith("/track") || p.startsWith("/online-hub"), title: "Flavor Order",   message: "Order faster and track your food easily.",      icon: ShoppingBag,     scope: "/order" },
  // Scan menu (/menu, /r/, /t/, /qr, /scan) intentionally excluded —
  // customers must scan QR each time to order, no PWA install allowed.
  { key: "owner",   match: (p) => p.startsWith("/owner") || p.startsWith("/admin") || p.startsWith("/super-admin") || p.startsWith("/owner-dashboard"), title: "Flavor Admin",   message: "Full control over your restaurant in your pocket.", icon: LayoutDashboard, scope: "/owner" },
  { key: "entry",   match: (p) => p.startsWith("/entry") || p.startsWith("/entry-master"),   title: "Flavor Entry",   message: "Quick check-ins and entry management.",         icon: LogIn,           scope: "/entry" },
  { key: "staff",   match: (p) => p.startsWith("/staff"),   title: "Flavor Staff",   message: "Stay synced with kitchen and floor orders.",    icon: Users,           scope: "/staff" },
];

const TWELVE_HOURS = 12 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 3000;

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    // @ts-ignore — iOS Safari
    window.navigator.standalone === true
  );
}

function isInIframe() {
  try { return window.self !== window.top; } catch { return true; }
}

function isPreviewHost() {
  // Block ONLY the in-editor sandbox preview — NOT the published *.lovable.app
  // production sites, otherwise the install prompt never reaches real users.
  const h = window.location.hostname;
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h.includes("id-preview--") ||
    h.includes("lovableproject.com")
  );
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
}

export function RoleAwareInstallPrompt() {
  const location = useLocation();
  const role = useMemo(() => ROLES.find((r) => r.match(location.pathname.toLowerCase())), [location.pathname]);
  const [open, setOpen] = useState(false);
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);

  // Capture install event (must be top-level so we don't miss it).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", onBIP);
    return () => window.removeEventListener("beforeinstallprompt", onBIP);
  }, []);

  useEffect(() => {
    if (!role) { setOpen(false); return; }
    if (typeof window === "undefined") return;

    // Standalone lock — never show inside an installed PWA.
    if (isStandalone()) return;
    if (isInIframe() || isPreviewHost()) return;

    const ios = isIOS();
    setIos(ios);

    const storageKey = `pwa_install_dismissed_at_${role.key}`;
    try {
      const last = parseInt(localStorage.getItem(storageKey) || "0", 10);
      if (last && Date.now() - last < TWELVE_HOURS) return;
    } catch { /* ignore */ }

    const t = window.setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [role]);

  if (!role || !open) return null;

  const Icon = role.icon;

  const handleInstall = async () => {
    if (deferred) {
      try {
        await deferred.prompt();
        const choice = await deferred.userChoice;
        if (choice.outcome === "accepted") {
          setOpen(false);
        } else {
          dismissNow();
        }
      } catch {
        dismissNow();
      }
      setDeferred(null);
    }
    // iOS: keep sheet open so user can read the guide; no native API.
  };

  const dismissNow = () => {
    try { localStorage.setItem(`pwa_install_dismissed_at_${role.key}`, String(Date.now())); } catch { }
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={dismissNow}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md bg-background rounded-t-3xl shadow-2xl border-t border-border p-5 pb-7 animate-in slide-in-from-bottom-8 duration-300"
        style={{ paddingBottom: "max(1.75rem, env(safe-area-inset-bottom))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-muted" />

        <div className="flex items-start gap-4">
          <div
            className="shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center text-primary-foreground shadow-lg"
            style={{ background: "linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.8))" }}
          >
            <Icon className="h-7 w-7" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-lg leading-tight">{role.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">{role.message}</p>
          </div>
          <button
            onClick={dismissNow}
            className="shrink-0 p-1.5 -mt-1 -mr-1 rounded-full hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {ios ? (
          <div className="mt-5 rounded-2xl bg-muted/50 border border-border p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Install on iPhone</p>
            <div className="flex items-center gap-3 text-sm">
              <span className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0">1</span>
              <span className="flex-1">Tap the <Share className="inline h-4 w-4 mx-1 -mt-0.5" /> <b>Share</b> icon in Safari</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0">2</span>
              <span className="flex-1">Choose <Plus className="inline h-4 w-4 mx-1 -mt-0.5" /> <b>Add to Home Screen</b></span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0">3</span>
              <span className="flex-1">Tap <b>Add</b> — done!</span>
            </div>
          </div>
        ) : (
          <Button
            onClick={handleInstall}
            disabled={!deferred}
            className="mt-5 w-full h-12 text-base font-semibold rounded-xl shadow-md"
            size="lg"
          >
            <Download className="h-5 w-5 mr-2" />
            {deferred ? "Install Now" : "Preparing install…"}
          </Button>
        )}

        <button
          onClick={dismissNow}
          className="mt-3 w-full text-center text-sm text-muted-foreground hover:text-foreground transition-colors py-1"
        >
          Maybe Later
        </button>
      </div>
    </div>
  );
}
