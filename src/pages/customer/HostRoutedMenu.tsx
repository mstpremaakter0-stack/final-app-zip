import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useRestaurantByHost, detectHostContext } from '@/hooks/useRestaurantByHost';

/**
 * Entry point for custom domains and slug subdomains.
 * - `mybiriyani.com/t/3` → loads bhbhb restaurant via custom_domain match
 * - `mybiriyani.flavor.app/t/3` → loads via slug subdomain
 * - When matched, redirects to canonical `/r/:slug/t/:tableNum`.
 *
 * Lightweight loading + retry — no spinner library, no extra Supabase calls.
 */
const HostRoutedMenu = () => {
  const { tableNum } = useParams<{ tableNum: string }>();
  const navigate = useNavigate();
  const { data: restaurant, isLoading, isError, refetch } = useRestaurantByHost();
  const ctx = detectHostContext(typeof window !== 'undefined' ? window.location.hostname : '');

  useEffect(() => {
    // If host is Lovable/localhost root with no slug context, redirect to landing
    if (!isLoading && ctx.type === 'none' && !restaurant) {
      navigate('/', { replace: true });
    }
  }, [ctx.type, restaurant, navigate, isLoading]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Loading menu…
      </div>
    );
  }

  if (isError || !restaurant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-center p-6 gap-3">
        <h1 className="text-xl font-bold">Restaurant not found</h1>
        <p className="text-sm text-muted-foreground">
          This domain isn't connected to any restaurant yet.
        </p>
        <button
          onClick={() => refetch()}
          className="mt-2 px-4 py-2 rounded-full bg-primary text-primary-foreground text-sm font-bold"
        >
          Retry
        </button>
      </div>
    );
  }

  // Redirect to canonical /r/:slug/t/:tableNum so CustomerMenu params resolve correctly
  return <Navigate to={`/r/${restaurant.slug}/t/${tableNum || '1'}`} replace />;
};

export default HostRoutedMenu;
