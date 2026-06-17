/**
 * Multi-Entry PWA — dynamically swap the <link rel="manifest"> based on the
 * current URL path so installing the app from a given section yields a
 * standalone PWA scoped to that role (e.g. installing from /rider gives a
 * "Flavor Rider" app that always opens at /rider).
 *
 * Also updates <meta name="theme-color"> and apple-touch-icon for parity.
 *
 * Service-worker scope: a single root-scoped SW handles push + background-sync
 * for ALL installs (per-scope SWs would duplicate sync state). Each PWA's
 * start_url + id + scope still pin the installed app to its section.
 */

type Role = 'rider' | 'kitchen' | 'online' | 'scan' | 'admin' | 'entry' | 'staff' | 'default';

interface RoleMeta {
  role: Role;
  manifest: string;
  themeColor: string;
  icon192: string;
  icon512: string;
  appleTitle: string;
}

const ROLES: Record<Role, RoleMeta> = {
  rider:   { role: 'rider',   manifest: '/manifests/rider.webmanifest',   themeColor: '#D6246E', icon192: '/icons/rider-192.png',   icon512: '/icons/rider-512.png',   appleTitle: 'Flavor Rider' },
  kitchen: { role: 'kitchen', manifest: '/manifests/kitchen.webmanifest', themeColor: '#E11D48', icon192: '/icons/kitchen-192.png', icon512: '/icons/kitchen-512.png', appleTitle: 'Flavor Kitchen' },
  online:  { role: 'online',  manifest: '/manifests/online.webmanifest',  themeColor: '#D6246E', icon192: '/icons/online-192.png',  icon512: '/icons/online-512.png',  appleTitle: 'Flavor Order' },
  scan:    { role: 'scan',    manifest: '/manifests/scan.webmanifest',    themeColor: '#D6246E', icon192: '/icons/scan-192.png',    icon512: '/icons/scan-512.png',    appleTitle: 'Flavor Scan' },
  admin:   { role: 'admin',   manifest: '/manifests/admin.webmanifest',   themeColor: '#0F172A', icon192: '/icons/admin-192.png',   icon512: '/icons/admin-512.png',   appleTitle: 'Flavor Admin' },
  entry:   { role: 'entry',   manifest: '/manifests/entry.webmanifest',   themeColor: '#D6246E', icon192: '/icons/entry-192.png',   icon512: '/icons/entry-512.png',   appleTitle: 'Flavor Entry' },
  staff:   { role: 'staff',   manifest: '/manifests/staff.webmanifest',   themeColor: '#D6246E', icon192: '/icons/staff-192.png',   icon512: '/icons/staff-512.png',   appleTitle: 'Flavor Staff' },
  default: { role: 'default', manifest: '/manifests/default.webmanifest', themeColor: '#D6246E', icon192: '/icon-192.png',          icon512: '/icon-512.png',          appleTitle: 'Flavor' },
};

function detectRole(pathname: string = window.location.pathname): Role | null {
  const p = pathname.toLowerCase();
  if (p.startsWith('/rider') || p.startsWith('/rider-app')) return 'rider';
  if (p.startsWith('/kitchen')) return 'kitchen';
  if (p.startsWith('/entry') || p.startsWith('/entry-master')) return 'entry';
  if (p.startsWith('/staff')) return 'staff';
  if (p.startsWith('/owner') || p.startsWith('/admin') || p.startsWith('/super-admin') || p.startsWith('/owner-dashboard')) return 'admin';
  if (p.startsWith('/online') || p.startsWith('/online-hub') || p.startsWith('/order') || p.startsWith('/checkout') || p.startsWith('/track')) return 'online';
  // Scan menu pages (/menu, /scan, /r/, /t/, /qr) — NO PWA install allowed.
  // Customers must scan QR each visit to order; do not expose a manifest.
  if (p.startsWith('/menu') || p.startsWith('/scan') || p.startsWith('/r/') || p.startsWith('/t/') || p.startsWith('/qr')) return null;
  return 'default';
}

function upsert<T extends HTMLElement>(selector: string, create: () => T): T {
  let el = document.head.querySelector(selector) as T | null;
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  return el;
}

let currentRole: Role | 'none' | null = null;

function applyManifestForPath(pathname?: string) {
  const role = detectRole(pathname);
  if (role === null) {
    if (currentRole === 'none') return;
    currentRole = 'none';
    document.head.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove());
    return;
  }
  if (role === currentRole) return;
  currentRole = role;

  const meta = ROLES[role];

  // <link rel="manifest">
  const link = upsert<HTMLLinkElement>('link[rel="manifest"]', () => {
    const l = document.createElement('link');
    l.rel = 'manifest';
    return l;
  });
  link.href = meta.manifest;

  // <meta name="theme-color">
  const themeMeta = upsert<HTMLMetaElement>('meta[name="theme-color"]', () => {
    const m = document.createElement('meta');
    m.name = 'theme-color';
    return m;
  });
  themeMeta.content = meta.themeColor;

  // apple-touch-icon
  const appleIcon = upsert<HTMLLinkElement>('link[rel="apple-touch-icon"]', () => {
    const l = document.createElement('link');
    l.rel = 'apple-touch-icon';
    return l;
  });
  appleIcon.href = meta.icon192;

  // apple mobile web app title
  const appleTitle = upsert<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]', () => {
    const m = document.createElement('meta');
    m.name = 'apple-mobile-web-app-title';
    return m;
  });
  appleTitle.content = meta.appleTitle;
}

/**
 * Initialize: apply once on load + re-apply whenever the SPA route changes.
 * (Installed manifest metadata is pinned at install time — but updating live
 * keeps the running tab's theme-color/icon coherent with the section.)
 */
export function initDynamicManifest() {
  if (typeof window === 'undefined') return;
  applyManifestForPath();

  // Patch history APIs to fire a popstate-like event on push/replace.
  const fire = () => window.dispatchEvent(new Event('locationchange'));
  const origPush = history.pushState;
  const origReplace = history.replaceState;
  history.pushState = function (...args) { const r = origPush.apply(this, args as any); fire(); return r; };
  history.replaceState = function (...args) { const r = origReplace.apply(this, args as any); fire(); return r; };
  window.addEventListener('popstate', fire);
  window.addEventListener('locationchange', () => applyManifestForPath());
}

function getCurrentRole(): Role | null {
  if (currentRole === 'none') return null;
  return currentRole ?? detectRole();
}
