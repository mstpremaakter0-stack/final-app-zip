import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { ShieldCheck, LogOut, ArrowLeft } from "lucide-react";
import { useAdminNavBadges } from "@/hooks/useAdminNavBadges";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { CreditExhaustedTicker } from "@/components/admin/CreditExhaustedTicker";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import WithdrawNotifier from "@/components/admin/WithdrawNotifier";
import { adminGroups, ADMIN_HUB_BASE } from "./adminNav";

export const AdminLayout = () => {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { supportUnread, pendingApps, pendingPayments, pendingSettlements } = useAdminNavBadges();

  // Detect which top-level group the current route belongs to
  const activeGroupId = (() => {
    // Match /hub/:groupId pattern
    const hubMatch = pathname.match(/\/admin-portal-x7k9\/hub\/([^/]+)/);
    if (hubMatch) return hubMatch[1];
    // Find group whose item matches current path
    for (const g of adminGroups) {
      for (const s of g.subgroups) {
        if (s.items.some((it) => pathname.startsWith(it.to))) return g.id;
      }
    }
    return "overview";
  })();

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      <aside className="md:w-56 md:min-h-screen border-b md:border-b-0 md:border-r border-border bg-card md:flex md:flex-col">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <button
            onClick={() => navigate("/")}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <ShieldCheck className="w-5 h-5 text-primary" />
          <h1 className="text-base font-extrabold">Admin Portal</h1>
        </div>

        {/* Mobile horizontal categories */}
        <nav className="md:hidden flex overflow-x-auto p-2 gap-1.5">
          {adminGroups.map((g) => {
            const G = g.icon;
            const isActive = activeGroupId === g.id;
            return (
              <NavLink
                key={g.id}
                to={`${ADMIN_HUB_BASE}/${g.id}`}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors",
                  isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground bg-secondary/40 hover:bg-secondary hover:text-foreground",
                )}
              >
                <G className="w-4 h-4" />
                {g.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Desktop vertical categories */}
        <nav className="hidden md:flex md:flex-col p-2 gap-1 overflow-y-auto">
          {adminGroups.map((g) => {
            const G = g.icon;
            const isActive = activeGroupId === g.id;
            const totalItems = g.subgroups.reduce((n, s) => n + s.items.length, 0);

            // Compute pending badge count per group
            const urgentCount = (() => {
              if (g.id === "operations") return supportUnread + pendingApps;
              if (g.id === "finance")    return pendingPayments + pendingSettlements;
              return 0;
            })();

            return (
              <NavLink
                key={g.id}
                to={`${ADMIN_HUB_BASE}/${g.id}`}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground/80 hover:bg-secondary hover:text-foreground",
                )}
              >
                <G className="w-4 h-4 shrink-0" />
                <span className="flex-1 truncate">{g.label}</span>
                <span className={cn(
                  "text-[10px] rounded-full px-1.5 py-0.5 font-bold",
                  isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                )}>
                  {totalItems}
                </span>
                {urgentCount > 0 && (
                  <span className="bg-destructive text-destructive-foreground rounded-full min-w-[18px] px-1.5 py-0.5 text-[10px] font-bold text-center animate-pulse">
                    {urgentCount > 99 ? "99+" : urgentCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="hidden md:block mt-auto p-2 border-t border-border">
          <button
            onClick={async () => { await signOut(); navigate("/"); }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:bg-secondary"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-x-hidden">
        <CreditExhaustedTicker />
        <div className="sticky top-0 z-10 bg-background/80 backdrop-blur border-b border-border px-4 py-2 flex items-center gap-2">
          <button
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/admin-portal-x7k9/overview"))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
          <button
            onClick={() => navigate(`${ADMIN_HUB_BASE}/${activeGroupId}`)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-primary hover:bg-primary/10"
          >
            📂 All {adminGroups.find((g) => g.id === activeGroupId)?.label} tools
          </button>
          <button
            onClick={() => navigate("/owner")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-primary hover:bg-primary/10"
          >
            🏠 Owner
          </button>
          <div className="ml-auto"><LanguageSwitcher variant="outline" /></div>
        </div>
        <Outlet />
        <WithdrawNotifier />
      </main>
    </div>
  );
};
