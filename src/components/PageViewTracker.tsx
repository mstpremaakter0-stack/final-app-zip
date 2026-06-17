import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { trackPageView } from '@/lib/trackingEvents';

/**
 * Mounted inside <BrowserRouter>. Fires a global PageView (Facebook Pixel + GA4
 * + server-side log) on every SPA route change so the admin's tracking IDs
 * configured in /admin-portal-x7k9/branding capture customer navigation.
 *
 * Per-restaurant pixels are fired separately by RestaurantTrackingLoader.
 */
export const PageViewTracker = () => {
  const location = useLocation();
  useEffect(() => {
    // Wait a tick so scripts injected by TrackingPixelsLoader are attached.
    const t = setTimeout(() => trackPageView(), 400);
    return () => clearTimeout(t);
  }, [location.pathname]);
  return null;
};

export default PageViewTracker;
