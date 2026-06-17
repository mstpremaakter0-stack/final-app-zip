import { ReactNode, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { getPanelAccess, panelDeniedMessage } from '@/lib/panelAccess';
import { toast } from 'sonner';

/**
 * Wraps online order routes to force the customer to sign in / register first.
 * Also enforces that the logged-in user actually belongs to the customer panel —
 * rider / owner / entry accounts are signed out and bounced to the login page.
 */
export default function OnlineAuthGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  const [checking, setChecking] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (!user) { setBlocked(false); return; }
    let cancelled = false;
    setChecking(true);
    getPanelAccess(user.id).then(async (access) => {
      if (cancelled) return;
      const denied = panelDeniedMessage('customer', access, user.email);
      if (denied) {
        // Do NOT sign out — the user may be logged into another panel (rider/owner)
        // in this same browser. We just block access to the online hub.
        toast.error(denied, { duration: 5000 });
        setBlocked(true);
      }
      setChecking(false);
    });
    return () => { cancelled = true; };
  }, [user?.id]);

  if (loading || checking) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">লোড হচ্ছে...</div>;
  }
  if (!user || blocked) {
    const redirect = encodeURIComponent(loc.pathname + loc.search);
    return <Navigate to={`/order/account?redirect=${redirect}`} replace />;
  }
  return <>{children}</>;
}
