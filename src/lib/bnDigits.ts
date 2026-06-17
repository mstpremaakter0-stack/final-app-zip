import i18n from '@/i18n';

const BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

/** Convert any string/number's ASCII digits to Bangla digits when current lang is bn. */
export function bn(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (i18n.language !== 'bn') return s;
  return s.replace(/\d/g, (d) => BN[Number(d)]);
}

/** Format a money amount with the ৳/Tk prefix and locale-correct digits. */
export function money(amount: number | string | null | undefined, digits = 2): string {
  const n = Number(amount ?? 0);
  const formatted = n.toFixed(digits);
  if (i18n.language === 'bn') return '৳' + bn(formatted);
  return 'Tk ' + formatted;
}
