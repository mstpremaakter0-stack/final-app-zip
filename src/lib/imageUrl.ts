/**
 * Supabase Storage CDN image transform utility.
 *
 * Converts a raw Supabase Storage public URL into a CDN-optimised URL using
 * the built-in image transform endpoint.  Falls back to the original URL for
 * any non-Supabase URL (e.g. external CDN, placeholder images).
 *
 * Transform docs: https://supabase.com/docs/guides/storage/serving/image-transformations
 *
 * Usage:
 *   import { cdnUrl } from '@/lib/imageUrl';
 *   <img src={cdnUrl(item.image, { width: 400, quality: 80 })} />
 */

export interface ImageTransformOptions {
  width?: number;
  height?: number;
  quality?: number;
  resize?: 'cover' | 'contain' | 'fill';
  format?: 'origin' | 'avif' | 'webp';
}

const DEFAULT_OPTS: ImageTransformOptions = {
  quality: 80,
  format: 'webp',
};

/**
 * Returns an optimised CDN URL for a Supabase Storage image.
 * If the URL is not from Supabase Storage, it is returned unchanged.
 */
export function cdnUrl(
  url: string | null | undefined,
  opts: ImageTransformOptions = {},
): string {
  if (!url) return '';
  if (!url.includes('/storage/v1/object/public/')) return url;

  const options = { ...DEFAULT_OPTS, ...opts };
  const renderUrl = url.replace(
    '/storage/v1/object/public/',
    '/storage/v1/render/image/public/',
  );

  const params = new URLSearchParams();
  if (options.width) params.set('width', String(options.width));
  if (options.height) params.set('height', String(options.height));
  if (options.quality) params.set('quality', String(options.quality));
  if (options.resize) params.set('resize', options.resize);
  if (options.format) params.set('format', options.format);

  const qs = params.toString();
  return qs ? `${renderUrl}?${qs}` : renderUrl;
}

export const menuThumb = (url?: string | null) =>
  cdnUrl(url, { width: 400, height: 400, resize: 'cover', quality: 80 });

export const menuFull = (url?: string | null) =>
  cdnUrl(url, { width: 800, height: 800, resize: 'cover', quality: 85 });

export const adThumb = (url?: string | null) =>
  cdnUrl(url, { width: 600, quality: 80 });
