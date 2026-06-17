import { Cake, PartyPopper, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTodayGreetings, useMarkGreetingSeen } from '@/hooks/useBirthdayGreetings';

interface Props {
  phone: string | undefined;
  restaurantId: string;
  brandColor: string;
}

export const BirthdayGreetingBanner = ({ phone, restaurantId, brandColor }: Props) => {
  const { t } = useTranslation();
  const { data } = useTodayGreetings(phone);
  const mark = useMarkGreetingSeen(phone);

  if (!phone || !data) return null;
  const greetings = data.filter((g) => g.restaurant_id === restaurantId && !g.in_app_seen);
  if (greetings.length === 0) return null;

  return (
    <>
      {greetings.map((g) => {
        const isBday = g.occasion === 'birthday';
        const Icon = isBday ? Cake : PartyPopper;
        const color = g.restaurant_color || brandColor;
        return (
          <div
            key={g.id}
            className="mb-3 rounded-2xl p-4 text-white shadow-lg relative overflow-hidden animate-in fade-in slide-in-from-top-2"
            style={{ background: `linear-gradient(135deg, ${color}, ${color}dd)` }}
          >
            <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10" />
            <div className="absolute -left-6 -bottom-6 w-20 h-20 rounded-full bg-white/10" />
            <button
              onClick={() => mark.mutate(g.id)}
              className="absolute top-2 right-2 opacity-80 hover:opacity-100 z-10"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="relative flex items-start gap-3 pr-6">
              <div className="w-12 h-12 rounded-full bg-white/25 backdrop-blur flex items-center justify-center shrink-0">
                <Icon className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] uppercase tracking-wider font-bold opacity-90 mb-0.5">
                  {isBday ? '🎂' : '💐'} {t('birthday.specialDay')}
                </p>
                <p className="font-extrabold text-base leading-tight mb-1">
                  {g.message_text || (isBday ? t('birthday.birthdayDefault') : t('birthday.anniversaryDefault'))}
                </p>
                {g.reward_text && (
                  <div className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur rounded-full px-3 py-1 text-xs font-bold mt-1">
                    🎁 {g.reward_text}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
};
