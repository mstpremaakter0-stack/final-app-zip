import { useRestaurantWeather, type WeatherData } from '@/hooks/useRestaurantWeather';
import { CloudRain, Snowflake, Sun, Cloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface Props {
  restaurant?: {
    id: string;
    latitude?: number | null;
    longitude?: number | null;
    weather_suggestions_enabled?: boolean | null;
    weather_cache?: any;
    weather_cached_at?: string | null;
    weather_tagline_cold_bn?: string | null;
    weather_tagline_cold_en?: string | null;
    weather_tagline_hot_bn?: string | null;
    weather_tagline_hot_en?: string | null;
    weather_tagline_rainy_bn?: string | null;
    weather_tagline_rainy_en?: string | null;
  };
  onSuggestClick?: (condition: 'rainy' | 'hot' | 'cold') => void;
  brandColor?: string;
}

const iconFor = (w: WeatherData) => {
  if (w.is_raining) return <CloudRain className="w-3.5 h-3.5" />;
  if (w.condition === 'hot') return <Sun className="w-3.5 h-3.5" />;
  if (w.condition === 'cold') return <Snowflake className="w-3.5 h-3.5" />;
  return <Cloud className="w-3.5 h-3.5" />;
};

export const WeatherSuggestionBanner = ({ restaurant, onSuggestClick, brandColor = '#D6246E' }: Props) => {
  const { t, i18n } = useTranslation();
  const { data: weather } = useRestaurantWeather(restaurant);

  if (!weather || weather.condition === 'normal') return null;

  const isBn = i18n.language?.startsWith('bn');

  // Owner-customized tagline overrides default
  const ownerText = (() => {
    if (!restaurant) return null;
    if (weather.condition === 'cold') return isBn ? restaurant.weather_tagline_cold_bn : restaurant.weather_tagline_cold_en;
    if (weather.condition === 'hot') return isBn ? restaurant.weather_tagline_hot_bn : restaurant.weather_tagline_hot_en;
    if (weather.condition === 'rainy') return isBn ? restaurant.weather_tagline_rainy_bn : restaurant.weather_tagline_rainy_en;
    return null;
  })();
  const text = ownerText?.trim() || (isBn ? weather.description_bn : weather.description_en);

  return (
    <button
      type="button"
      onClick={() => onSuggestClick?.(weather.condition as 'rainy' | 'hot' | 'cold')}
      className="w-full mb-2.5 rounded-xl px-2.5 py-2 flex items-center gap-2 text-white shadow-md transition-transform hover:scale-[1.005] active:scale-[0.99] text-left"
      style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
    >
      <div className="text-xl shrink-0 leading-none" aria-hidden>{weather.emoji}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[9px] font-bold uppercase tracking-wider opacity-90 flex items-center gap-1 leading-tight">
          {iconFor(weather)} {weather.temp_c}°C
        </p>
        <p className="font-extrabold text-[12px] leading-tight truncate">{text}</p>
      </div>
      <span className="text-[10px] font-bold opacity-90 shrink-0 underline decoration-dotted">
        {t('weather.view')}
      </span>
    </button>
  );
};
