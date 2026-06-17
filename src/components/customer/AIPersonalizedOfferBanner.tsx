import { Sparkles, X } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAIPersonalizedOffer } from '@/hooks/useAIPersonalizedOffer';
import { getDeviceId } from '@/lib/customerDevice';

interface Props {
  restaurantId: string | undefined;
  loyaltyPhone: string | undefined;
  brandColor: string;
}

export const AIPersonalizedOfferBanner = ({ restaurantId, loyaltyPhone, brandColor }: Props) => {
  const { t } = useTranslation();
  const deviceId = typeof window !== 'undefined' ? getDeviceId() : undefined;
  const identityKey = loyaltyPhone || deviceId || 'guest';
  const dismissKey = `flavor_ai_offer_dismissed_${restaurantId}_${identityKey}`;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !!localStorage.getItem(dismissKey);
  });
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setDismissed(!!localStorage.getItem(dismissKey));
    }
  }, [dismissKey]);

  const { data, isLoading } = useAIPersonalizedOffer(restaurantId, loyaltyPhone, deviceId);

  if (dismissed || isLoading || !data?.offer) return null;
  const offer = data.offer;
  const sourceLabel =
    data.source === 'loyalty'
      ? t('aiOffer.personalized')
      : data.source === 'device'
      ? t('aiOffer.welcomeBack')
      : t('aiOffer.todayPick');

  return (
    <div
      className="mb-2.5 rounded-xl px-2.5 py-2 flex items-start gap-2 text-white shadow-md relative animate-in fade-in slide-in-from-top-2"
      style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
    >
      <div className="text-xl shrink-0 leading-none mt-0.5">{offer.emoji || '✨'}</div>
      <div className="flex-1 min-w-0 pr-5">
        <div className="flex items-center gap-1 mb-0.5">
          <Sparkles className="w-2.5 h-2.5" />
          <p className="text-[9px] font-bold uppercase tracking-wider opacity-90 leading-tight">
            {sourceLabel} · {t('aiOffer.percentOff', { percent: offer.discount_percent })}
          </p>
        </div>
        <p className="font-extrabold text-[12px] leading-tight">{offer.message_bn}</p>
        <p className="text-[10px] opacity-90 mt-0.5 leading-tight truncate">
          {t('aiOffer.pairLine', { fav: offer.favorite_item, pair: offer.pair_item })}
        </p>
      </div>
      <button
        onClick={() => {
          try { localStorage.setItem(dismissKey, '1'); } catch { /* ignore */ }
          setDismissed(true);
        }}
        className="absolute top-1.5 right-1.5 opacity-80 hover:opacity-100"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
