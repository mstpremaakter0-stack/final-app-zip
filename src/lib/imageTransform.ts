/**
 * Supabase Storage image transformer.
 *
 * IMPORTANT: Supabase Storage image transformations (/storage/v1/render/image/)
 * require the **Pro plan**. On free plan the endpoint returns 400 and images
 * fail to load (visible on Vercel fresh loads even when Lovable preview works
 * from cached state).
 *
 * Safe default: transforms are DISABLED. Original `/storage/v1/object/` URLs
 * are returned unchanged so images load everywhere — Vercel, Lovable, mobile.
 *
 * To turn ON transforms (after upgrading Supabase to Pro):
 *   add VITE_IMAGE_TRANSFORMS_ENABLED=true to .env (and Vercel env vars).
 *
 * Browser sends `Accept: image/webp` → Supabase auto-serves WebP when enabled.
 * Pass-through for non-Supabase URLs (external CDN, blobs, data URIs).
 */
export interface ImgOpts {
  width?: number;
  quality?: number;
  /** "cover" | "contain" — default "cover" matches CSS object-fit */
  resize?: 'cover' | 'contain' | 'fill';
}

const DEFAULTS: Required<Pick<ImgOpts, 'width' | 'quality' | 'resize'>> = {
  width: 400,
  quality: 70,
  resize: 'cover',
};

/** Feature flag — Supabase Pro plan required. Default OFF for safety. */
const TRANSFORMS_ENABLED =
  typeof import.meta !== 'undefined' &&
  import.meta.env?.VITE_IMAGE_TRANSFORMS_ENABLED === 'true';

export function transformImage(url: string | null | undefined, opts: ImgOpts = {}): string {
  if (!url) return '';
  // Skip non-http or non-Supabase URLs (data:, blob:, external CDN, etc.)
  if (!/^https?:\/\//i.test(url)) return url;
  // Only Supabase Storage URLs support transforms
  if (!url.includes('/storage/v1/')) return url;
  // Feature flag OFF (default) → return original URL, no transform applied.
  if (!TRANSFORMS_ENABLED) return url;

  const { width, quality, resize } = { ...DEFAULTS, ...opts };
  const transformed = url.replace('/storage/v1/object/', '/storage/v1/render/image/');
  const sep = transformed.includes('?') ? '&' : '?';
  return `${transformed}${sep}width=${width}&quality=${quality}&resize=${resize}`;
}

/** Common presets */
export const imgThumb = (url: string | null | undefined) => transformImage(url, { width: 200, quality: 65 });
export const imgCard = (url: string | null | undefined) => transformImage(url, { width: 400, quality: 70 });
export const imgBanner = (url: string | null | undefined) => transformImage(url, { width: 1200, quality: 75 });
/** Tiny blurred placeholder (~1-2 kB) — use as background while real image loads.
 *  When transforms are disabled this returns the full image which would defeat the
 *  blur purpose, so we return empty string and SmartImage skips the LQIP bg. */
export const imgBlur = (url: string | null | undefined) => {
  if (!TRANSFORMS_ENABLED) return '';
  return transformImage(url, { width: 20, quality: 20 });
};
