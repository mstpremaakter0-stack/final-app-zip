import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useServiceEnabled } from '@/hooks/useServiceKillSwitches';

export type WeatherCondition = 'rainy' | 'hot' | 'cold' | 'normal';

export interface WeatherData {
  temp_c: number;
  condition: WeatherCondition;
  description_bn: string;
  description_en: string;
  emoji: string;
  is_raining: boolean;
  fetched_at: string;
}

const CACHE_HOURS = 1;

const interpretWeather = (tempC: number, weatherCode: number, precip: number): WeatherData => {
  // Open-Meteo WMO codes: 51-67 drizzle/rain, 80-99 showers/thunderstorm
  const isRaining = precip > 0.1 || (weatherCode >= 51 && weatherCode <= 99);

  let condition: WeatherCondition = 'normal';
  let emoji = '☀️';
  let bn = 'আবহাওয়া ঠিক আছে';
  let en = 'Weather is pleasant';

  if (isRaining) {
    condition = 'rainy';
    emoji = '🌧️';
    bn = 'বৃষ্টি হচ্ছে — গরম খিচুড়ি বা কফি?';
    en = 'It is raining — try khichuri or hot coffee!';
  } else if (tempC >= 32) {
    condition = 'hot';
    emoji = '🥵';
    bn = 'বাইরে অনেক গরম — ঠান্ডা পানীয় বা আইসক্রিম?';
    en = 'It is hot outside — try cold drinks or ice cream!';
  } else if (tempC <= 18) {
    condition = 'cold';
    emoji = '🥶';
    bn = 'ঠান্ডা আবহাওয়া — গরম স্যুপ বা চা?';
    en = 'Chilly weather — try hot soup or tea!';
  }

  return {
    temp_c: Math.round(tempC),
    condition,
    description_bn: bn,
    description_en: en,
    emoji,
    is_raining: isRaining,
    fetched_at: new Date().toISOString(),
  };
};

/**
 * Fetches weather using restaurant lat/lng.
 * - Uses cache from `weather_cache` if fresh (<1hr)
 * - Otherwise calls Open-Meteo (no API key) and updates cache
 */
export const useRestaurantWeather = (restaurant?: {
  id: string;
  latitude?: number | null;
  longitude?: number | null;
  weather_suggestions_enabled?: boolean | null;
  weather_cache?: any;
  weather_cached_at?: string | null;
}) => {
  const weatherEnabled = useServiceEnabled('weather_api', restaurant?.id);
  return useQuery({
    queryKey: ['restaurant-weather', restaurant?.id, restaurant?.latitude, restaurant?.longitude, weatherEnabled],
    enabled: weatherEnabled && !!restaurant?.latitude && !!restaurant?.longitude && restaurant?.weather_suggestions_enabled !== false,
    staleTime: 30 * 60 * 1000,
    queryFn: async (): Promise<WeatherData | null> => {
      if (!restaurant?.latitude || !restaurant?.longitude) return null;

      // Check cache
      if (restaurant.weather_cache && restaurant.weather_cached_at) {
        const ageHrs = (Date.now() - new Date(restaurant.weather_cached_at).getTime()) / 3600000;
        if (ageHrs < CACHE_HOURS) {
          return restaurant.weather_cache as WeatherData;
        }
      }

      // Fetch fresh from Open-Meteo (no API key)
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${restaurant.latitude}&longitude=${restaurant.longitude}&current=temperature_2m,precipitation,weather_code&timezone=auto`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Weather fetch failed');
      const json = await res.json();
      const cur = json?.current;
      if (!cur) return null;

      const data = interpretWeather(cur.temperature_2m, cur.weather_code ?? 0, cur.precipitation ?? 0);

      // Cache server-side (best effort, ignore RLS errors for non-owner viewers)
      await (supabase as any).from('restaurants')
        .update({ weather_cache: data, weather_cached_at: new Date().toISOString() })
        .eq('id', restaurant.id);

      return data;
    },
  });
};

/** Helpers to suggest items based on weather */
export const matchesWeather = (item: { weather_tags?: string[] | null }, condition: WeatherCondition): boolean => {
  if (condition === 'normal') return false;
  return (item.weather_tags ?? []).includes(condition);
};
