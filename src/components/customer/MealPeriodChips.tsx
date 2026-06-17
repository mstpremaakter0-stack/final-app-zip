import { ALL_PERIODS, MEAL_PERIOD_LABEL, type MealPeriod, getCurrentMealPeriod } from '@/hooks/useMealPeriod';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

interface Props {
  value: MealPeriod | 'auto' | 'all';
  onChange: (v: MealPeriod | 'auto' | 'all') => void;
  brandColor?: string;
}

export const MealPeriodChips = ({ value, onChange, brandColor = '#D6246E' }: Props) => {
  const { t, i18n } = useTranslation();
  const isBn = i18n.language?.startsWith('bn');
  const current = getCurrentMealPeriod();
  const currentLabel = MEAL_PERIOD_LABEL[current];

  const chips: Array<{ key: MealPeriod | 'auto' | 'all'; label: string; emoji?: string }> = [
    {
      key: 'auto',
      emoji: '⏰',
      label: `${t('mealChips.now')} (${isBn ? currentLabel.bn : currentLabel.en})`,
    },
    { key: 'all', emoji: '🍽️', label: t('mealChips.all') },
    ...ALL_PERIODS.map((p) => ({
      key: p,
      emoji: MEAL_PERIOD_LABEL[p].emoji,
      label: isBn ? MEAL_PERIOD_LABEL[p].bn : MEAL_PERIOD_LABEL[p].en,
    })),
  ];

  return (
    <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-thin">
      {chips.map((c) => {
        const active = value === c.key;
        return (
          <button
            key={c.key}
            onClick={() => onChange(c.key)}
            className={cn(
              'shrink-0 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border',
              active
                ? 'text-white border-transparent shadow'
                : 'bg-background text-muted-foreground border-border hover:bg-secondary'
            )}
            style={active ? { background: brandColor } : undefined}
          >
            {c.emoji && <span className="mr-1">{c.emoji}</span>}
            {c.label}
          </button>
        );
      })}
    </div>
  );
};
