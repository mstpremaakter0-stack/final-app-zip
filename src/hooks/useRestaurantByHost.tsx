import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Resolves a restaurant from the current hostname.
 * - Custom domain: `mybiriyani.com` → matches restaurants.custom_domain
 * - Slug subdomain: `mybiriyani.flavor.app` → matches restaurants.slug (when host has 3+ parts and is not a Lovable preview)
 * - Lovable preview / localhost / main domain → returns null (caller should fall back to URL slug)
 */
// Hosts where slug-from-subdomain detection should NOT apply (preview/dev environments)
const PREVIEW_HOSTS = ['lovable.app', 'lovable.dev', 'lovableproject.com', 'localhost', '127.0.0.1'];

const isLovableOrLocal = (host: string) =>
  PREVIEW_HOSTS.some((h) => host === h || host.endsWith('.' + h));

export const detectHostContext = (host: string): { type: 'custom' | 'subdomain' | 'none'; value: string | null } => {
  const clean = host.toLowerCase().replace(/^www\./, '').split(':')[0];
  if (!clean || isLovableOrLocal(clean)) return { type: 'none', value: null };
  const parts = clean.split('.');
  // 3+ parts → likely subdomain (sub.example.com)
  if (parts.length >= 3) {
    return { type: 'subdomain', value: parts[0] };
  }
  // 2 parts → root custom domain (example.com)
  return { type: 'custom', value: clean };
};

export const useRestaurantByHost = () => {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const ctx = detectHostContext(host);

  return useQuery({
    queryKey: ['restaurant-by-host', ctx.type, ctx.value],
    enabled: ctx.type !== 'none' && !!ctx.value,
    staleTime: 15 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    queryFn: async () => {
      if (ctx.type === 'custom') {
        const { data } = await (supabase as any).from('restaurants_public')
          .select('id, name, slug, primary_color, logo_url, banner_url, tagline, custom_domain')
          .eq('custom_domain', ctx.value!).maybeSingle();
        return data as any;
      }
      if (ctx.type === 'subdomain') {
        const { data } = await (supabase as any).from('restaurants_public')
          .select('id, name, slug, primary_color, logo_url, banner_url, tagline, custom_domain')
          .eq('slug', ctx.value!).maybeSingle();
        return data as any;
      }
      return null;
    },
  });
};
