/**
 * Service worker registration.
 *
 * The SW (`public/sw.js`) is push-only — it does NOT cache the app shell or
 * intercept fetches, so the historical stale-bundle issue cannot return.
 * It exists solely so the browser can deliver Web Push notifications when
 * the tab is closed.
 *
 * Safe to call repeatedly; deferred to idle so it never blocks first paint.
 */
export function registerServiceWorker() {
  if (typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;

  const run = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => { /* ignore */ });
  };

  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 0);
  }
}
