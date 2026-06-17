import { useMemo } from 'react';

export type MealPeriod = 'all_day' | 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'late_night';

export const MEAL_PERIOD_LABEL: Record<MealPeriod, { en: string; bn: string; emoji: string }> = {
  all_day: { en: 'All day', bn: 'সারাদিন', emoji: '🍽️' },
  breakfast: { en: 'Breakfast', bn: 'নাস্তা', emoji: '🌅' },
  lunch: { en: 'Lunch', bn: 'দুপুরের খাবার', emoji: '☀️' },
  snack: { en: 'Snack', bn: 'নাশতা', emoji: '🍿' },
  dinner: { en: 'Dinner', bn: 'রাতের খাবার', emoji: '🌙' },
  late_night: { en: 'Late night', bn: 'গভীর রাত', emoji: '🌃' },
};

export const ALL_PERIODS: MealPeriod[] = ['breakfast', 'lunch', 'snack', 'dinner', 'late_night'];

/** Maps current local hour to a meal period */
export const getCurrentMealPeriod = (date = new Date()): MealPeriod => {
  const h = date.getHours();
  if (h >= 6 && h < 11) return 'breakfast';
  if (h >= 11 && h < 15) return 'lunch';
  if (h >= 15 && h < 18) return 'snack';
  if (h >= 18 && h < 23) return 'dinner';
  return 'late_night';
};

const useCurrentMealPeriod = () =>
  useMemo(() => getCurrentMealPeriod(), [
    // re-evaluate every 15 min via Math.floor of timestamp
    Math.floor(Date.now() / (15 * 60 * 1000)),
  ]);

/** Returns true if menu item should be shown now (or always-day items) */
export const itemMatchesPeriod = (
  item: { meal_periods?: MealPeriod[] | null },
  period: MealPeriod
): boolean => {
  const periods = item.meal_periods ?? ['all_day'];
  if (periods.includes('all_day')) return true;
  return periods.includes(period);
};
