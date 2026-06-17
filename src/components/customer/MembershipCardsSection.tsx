import { CreditCard, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMyMembershipCards } from '@/hooks/useMemberships';
import { imgThumb } from '@/lib/imageTransform';

interface Props { phone?: string; brandColor: string }

export const MembershipCardsSection = ({ phone, brandColor }: Props) => {
  const { t } = useTranslation();
  const { data: cards = [], isLoading } = useMyMembershipCards(phone);

  return (
    <div className="rounded-2xl border border-border bg-background overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center gap-2">
        <CreditCard className="w-4 h-4" style={{ color: brandColor }} />
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t('memberCards.title')}</h3>
      </div>
      <div className="p-3 space-y-2">
        {isLoading ? (
          <p className="text-xs text-muted-foreground text-center py-3">{t('memberCards.loading')}</p>
        ) : cards.length === 0 ? (
          <div className="text-center py-4">
            <Sparkles className="w-8 h-8 mx-auto mb-2 text-muted-foreground/40" />
            <p className="text-xs text-muted-foreground">{t('memberCards.noCards')}</p>
            <p className="text-[10px] text-muted-foreground mt-1">{t('memberCards.noCardsHint')}</p>
          </div>
        ) : (
          cards.map((c) => (
            <div key={c.membership_id}
              className="rounded-xl p-3 text-white relative overflow-hidden shadow"
              style={{ background: `linear-gradient(135deg, ${c.tier_color}, ${c.tier_color}cc)` }}
            >
              <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-white/10" />
              <div className="flex items-center gap-2 mb-1.5 relative">
                {c.restaurant_logo && <img src={imgThumb(c.restaurant_logo)} alt={c.restaurant_name} loading="lazy" decoding="async" className="w-6 h-6 rounded-full border border-white/40 object-cover" />}
                <span className="text-xs font-bold opacity-90 truncate">{c.restaurant_name}</span>
              </div>
              <div className="flex items-end justify-between relative">
                <div>
                  <p className="text-lg font-extrabold leading-tight">{c.tier_name}</p>
                  <p className="text-[10px] opacity-80 font-mono">{c.card_id}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-extrabold leading-none">{c.discount_percent}%</p>
                  <p className="text-[10px] opacity-80">{t('memberCards.autoDiscount')}</p>
                </div>
              </div>
              {c.perks && <p className="text-[10px] opacity-90 mt-2 relative">✨ {c.perks}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
