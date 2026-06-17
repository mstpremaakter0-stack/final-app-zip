import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type AdSlide = { type: 'image' | 'video'; url: string };

export interface PlatformAd {
  id: string;
  title: string;
  image_url: string;
  link_url: string | null;
  position: number;
  is_active: boolean;
  slides?: AdSlide[] | null;
}

/** Returns the slides for an ad, falling back to the legacy single image_url. */
export const getAdSlides = (ad: PlatformAd): AdSlide[] => {
  if (Array.isArray(ad.slides) && ad.slides.length > 0) {
    return ad.slides.filter((s) => s && s.url) as AdSlide[];
  }
  if (ad.image_url) return [{ type: 'image', url: ad.image_url }];
  return [];
};

export const useActivePlatformAds = () => {
  return useQuery({
    queryKey: ['platform-ads-active'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('platform_ads')
        .select('id, title, image_url, link_url, position, is_active, created_by, created_at, slides')
        .eq('is_active', true)
        .order('position', { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as PlatformAd[];
    },
  });
};

export const useAllPlatformAds = () => {
  return useQuery({
    queryKey: ['platform-ads-all'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('platform_ads')
        .select('id, title, image_url, link_url, position, is_active, created_by, created_at, slides')
        .order('position', { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as PlatformAd[];
    },
  });
};
