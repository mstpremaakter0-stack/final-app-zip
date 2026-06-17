import { ReactNode, useEffect } from "react";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useIsSuperAdmin } from "@/hooks/useIsSuperAdmin";
import { useAuth } from "@/hooks/useAuth";
import { Wrench } from "lucide-react";

const FORCE_LOGOUT_KEY = "lov_last_force_logout_at";

/**
 * Wraps the entire app.
 * - If maintenance mode is ON and the user is NOT a super_admin → show maintenance screen.
 * - If platform_settings.force_logout_at advances past the locally remembered value → sign out once.
 *
 * Customer routes (/r/:slug/...) and the admin portal (/admin-portal-x7k9/...) bypass maintenance:
 *   - admin always bypasses (super_admin role check)
 *   - customer-facing menu is gated separately so we keep the admin escape hatch usable
 */
export const MaintenanceGate = ({ children }: { children: ReactNode }) => {
  const { data: settings } = usePlatformSettings();
  const { data: isSuperAdmin } = useIsSuperAdmin();
  const { signOut } = useAuth();

  // Force-logout watcher
  useEffect(() => {
    const t = settings?.force_logout_at;
    if (!t) return;
    const last = localStorage.getItem(FORCE_LOGOUT_KEY);
    if (last !== t) {
      localStorage.setItem(FORCE_LOGOUT_KEY, t);
      // Only sign out if this isn't the very first time we've ever seen any value
      if (last !== null) {
        signOut();
      }
    }
  }, [settings?.force_logout_at, signOut]);

  const path = typeof window !== "undefined" ? window.location.pathname : "";
  const isAdminRoute = path.startsWith("/admin-portal-x7k9");
  const isStaffLogin = path.startsWith("/staff/login");

  if (
    settings?.maintenance_mode &&
    !isSuperAdmin &&
    !isAdminRoute &&
    !isStaffLogin
  ) {
    return (
      <div className="min-h-screen grid place-items-center bg-background p-6">
        <div className="max-w-md w-full text-center space-y-4">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/15">
            <Wrench className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-2xl font-extrabold">Under Maintenance</h1>
          <p className="text-sm text-muted-foreground whitespace-pre-line">
            {settings.maintenance_message || "We'll be back shortly."}
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
