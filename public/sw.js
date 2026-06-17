/**
 * Flavor service worker — push-only.
 *
 * This SW is intentionally minimal. It does NOT cache the app shell or
 * intercept fetch requests, so it cannot serve a stale bundle. It exists
 * purely so:
 *   1. Web Push notifications can be delivered when the tab is closed.
 *   2. The browser sees a registered SW + manifest, which unlocks the
 *      `beforeinstallprompt` event needed for the "Install app" UI on
 *      Android / desktop Chrome.
 *
 * Activating immediately + claiming clients ensures any old caching SW
 * left over from previous versions is replaced cleanly.
 */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Wipe any caches a previous SW may have left behind.
    try {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    } catch { /* ignore */ }
    await self.clients.claim();
  })());
});

// Web Push -> Notification
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Flavor', body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Flavor';
  const options = {
    body: data.body || '',
    icon: data.icon || '/icon-192.png',
    badge: data.badge || '/icon-192.png',
    tag: data.tag,
    data: { url: data.url || '/' },
    vibrate: [120, 60, 120],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      try {
        const u = new URL(c.url);
        if (u.pathname === target || c.url.endsWith(target)) {
          await c.focus();
          return;
        }
      } catch { /* ignore */ }
    }
    await self.clients.openWindow(target);
  })());
});
