// Configurable via VITE_PUBLIC_ORIGIN env var. Falls back to current Lovable published URL
// for backwards compatibility — VS Code/self-hosted users should set VITE_PUBLIC_ORIGIN in .env.
const FALLBACK_PUBLISHED_ORIGIN =
  (import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined)?.trim().replace(/\/$/, '') ||
  'https://table-tray-joy.lovable.app';

const normalizeHost = (value?: string | null) =>
  value?.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '') || null;

const isInvalidConfiguredHost = (host: string) => {
  const cleanHost = host.toLowerCase();
  return (
    cleanHost === 'localhost' ||
    cleanHost === 'lovable.dev' ||
    cleanHost.endsWith('.lovable.dev') ||
    cleanHost.endsWith('.lovableproject.com') ||
    /^id-preview--[a-z0-9-]+\.lovable\.app$/i.test(cleanHost)
  );
};

export type PublicOriginSource = 'custom_domain' | 'published_fallback' | 'current_origin';

export const getPublicOriginDetails = (preferredHost?: string | null): { origin: string; source: PublicOriginSource } => {
  const customHost = normalizeHost(preferredHost);
  if (customHost) return { origin: `https://${customHost}`, source: 'custom_domain' };
  if (typeof window === 'undefined') return { origin: FALLBACK_PUBLISHED_ORIGIN, source: 'published_fallback' };

  const { origin, hostname } = window.location;
  const cleanHost = hostname.toLowerCase();
  const isPreviewHost =
    cleanHost === 'localhost' ||
    cleanHost.endsWith('.lovableproject.com') ||
    /^id-preview--[a-z0-9-]+\.lovable\.app$/i.test(cleanHost);

  if (isPreviewHost) return { origin: FALLBACK_PUBLISHED_ORIGIN, source: 'published_fallback' };
  return { origin, source: 'current_origin' };
};

/**
 * Returns a customer-shareable origin (used for QR codes, booking links, share URLs).
 *
 * - If a restaurant custom domain exists, prefer that.
 * - On preview/sandbox hosts, always rewrite to the published public site.
 * - On the already-public site, keep the current origin unchanged.
 */
const getPublicOrigin = (preferredHost?: string | null): string => {
  return getPublicOriginDetails(preferredHost).origin;
};

/* ---------------------------------------------------------------------------
 * Auto-resolve the platform's canonical public URL from `platform_settings.app_link`.
 * - Cached in localStorage + memory so QR generation is instant.
 * - Refreshed in background once per page load.
 * - Owners never need to "re-publish" / "re-download QR" again — if the published
 *   domain ever changes, admin updates `app_link` once and every QR auto-syncs.
 * ------------------------------------------------------------------------- */
const LS_KEY = 'flavor_public_app_url';
let memoryCache: string | null = null;
let inflight: Promise<string | null> | null = null;

const sanitizeOrigin = (raw: string | null | undefined): string | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (isInvalidConfiguredHost(u.hostname)) return null;
    if (u.hostname === 'lovable.app' && u.pathname.startsWith('/projects')) return null;
    if (u.hostname === 'lovable.dev' && u.pathname.startsWith('/projects')) return null;
    return `${u.protocol}//${u.host}`;
  } catch {
    return null;
  }
};

const readCached = (): string | null => {
  if (memoryCache) return memoryCache;
  if (typeof window === 'undefined') return null;
  try {
    const v = sanitizeOrigin(localStorage.getItem(LS_KEY));
    if (v) memoryCache = v;
    return v;
  } catch {
    return null;
  }
};

const writeCached = (v: string) => {
  memoryCache = v;
  try { localStorage.setItem(LS_KEY, v); } catch { /* ignore */ }
};

/** Background fetch of canonical public URL from platform_settings. Never throws. */
const refreshPublicAppUrl = async (): Promise<string | null> => {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data } = await supabase.from('platform_settings').select('app_link').eq('id', 1).maybeSingle();
      const cleaned = sanitizeOrigin((data as any)?.app_link);
      if (cleaned) writeCached(cleaned);
      return cleaned;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
};

/**
 * Best public origin — fully automatic but cost-free on customer routes:
 *   1. Restaurant custom domain (highest priority)
 *   2. Admin-set `platform_settings.app_link` (cached in localStorage)
 *   3. Hard-coded published fallback (no Supabase call ever made implicitly)
 *
 * Background refresh of the cached origin only fires when explicitly invoked
 * (e.g. from owner-side QR/share generation via `refreshPublicAppUrl()`).
 * Customer page loads do NOT trigger any read against `platform_settings`.
 */
export const getBestPublicOrigin = (preferredHost?: string | null): string => {
  const customHost = normalizeHost(preferredHost);
  if (customHost) return `https://${customHost}`;
  const cached = readCached();
  if (cached) return cached;
  return getPublicOriginDetails(preferredHost).origin;
};
