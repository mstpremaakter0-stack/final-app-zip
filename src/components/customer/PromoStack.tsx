import { useTranslation } from 'react-i18next';
import { Crown } from 'lucide-react';
import { useHappyHour } from '@/hooks/useHappyHour';
import { useBestLoyaltyDiscount } from '@/hooks/useMemberships';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { WeatherSuggestionBanner } from './WeatherSuggestionBanner';
import { BirthdayGreetingBanner } from './BirthdayGreetingBanner';
import { AIPersonalizedOfferBanner } from './AIPersonalizedOfferBanner';

interface Props {
  restaurantId: string;
  restaurant: any;
  phone?: string;
  brandColor: string;
  onWeatherClick?: (c: 'rainy' | 'hot' | 'cold') => void;
}

/**
 * Shows the SINGLE most relevant promo banner only.
 * Priority: HappyHour > Birthday > Membership > AIOffer > Weather.
 * Eliminates banner-fatigue on customer menu.
 */
export const PromoStack = ({ restaurantId, restaurant, phone, brandColor, onWeatherClick }: Props) => {
  const { t } = useTranslation();
  const { hasFeature, isLoading: tierLoading } = useRestaurantTier(restaurantId);
  const happyHourEnabled = tierLoading || hasFeature('happy_hour');
  const membershipsEnabled = tierLoading || hasFeature('memberships');
  const birthdayEnabled = tierLoading || hasFeature('birthday_club');
  const personalizedEnabled = tierLoading || hasFeature('personalized_offers');
  const weatherEnabled = tierLoading || hasFeature('weather_suggestions');

  const { data: happyHour } = useHappyHour(happyHourEnabled ? restaurantId : undefined);
  const { data: member } = useBestLoyaltyDiscount(membershipsEnabled ? restaurantId : undefined, phone);

  // 1. Happy Hour wins
  if (happyHourEnabled && happyHour?.active) {
    return (
      <div
        className="mb-3 rounded-2xl p-3 flex items-center gap-3 text-white shadow-lg"
        style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
      >
        <span className="text-2xl">🔥</span>
        <div className="flex-1">
          <p className="font-extrabold text-sm">{t('customer.happyHourRunning', { percent: happyHour.discount_percent })}</p>
          <p className="text-xs opacity-90">{t('customer.happyHourTime', { start: happyHour.start?.slice(0, 5), end: happyHour.end?.slice(0, 5) })}</p>
        </div>
      </div>
    );
  }

  // 2. Birthday banner self-renders if today is the day
  // 3. Membership card
  if (membershipsEnabled && member?.source === 'membership' && member.discount_percent) {
    return (
      <div
        className="mb-3 rounded-2xl p-3 flex items-center gap-3 text-white shadow-lg"
        style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
      >
        <Crown className="w-5 h-5 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider opacity-90">{member.tier_name || 'Member'}</p>
          <p className="font-extrabold text-sm leading-tight">
            {t('customer.memberAutoOff', { tier: member.tier_name || 'Member', percent: member.discount_percent })}
          </p>
        </div>
      </div>
    );
  }

  // Birthday + AI + Weather are all self-conditional; render only one
  return (
    <>
      {birthdayEnabled && <BirthdayGreetingBanner phone={phone} restaurantId={restaurantId} brandColor={brandColor} />}
      {personalizedEnabled && <AIPersonalizedOfferBanner restaurantId={restaurantId} loyaltyPhone={phone} brandColor={brandColor} />}
      {weatherEnabled && <WeatherSuggestionBanner restaurant={restaurant} brandColor={brandColor} onSuggestClick={onWeatherClick} />}
    </>
  );
};
