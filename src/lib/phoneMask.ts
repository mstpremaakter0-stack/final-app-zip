/** Mask all but last 3 digits: 01711-12-3-456 → •••••••••456 */
export const maskPhone = (phone: string | null | undefined): string => {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  return '•'.repeat(Math.min(digits.length - 3, 8)) + last3;
};

export const normalizePhone = (phone: string): string =>
  phone.replace(/\D/g, '');

export const isValidBdPhone = (phone: string): boolean => {
  const d = normalizePhone(phone);
  return d.length >= 10 && d.length <= 14;
};
