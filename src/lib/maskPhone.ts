/** Mask a phone number for display: 01712345678 → 017****5678 */
export function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return phone;
  const start = digits.slice(0, 3);
  const end = digits.slice(-4);
  const mid = '*'.repeat(Math.max(3, digits.length - 7));
  return `${start}${mid}${end}`;
}

/** Mask a card / payment number: keep first 4 and last 4 */
function maskCard(num?: string | null): string {
  if (!num) return '';
  const d = num.replace(/\s|-/g, '');
  if (d.length < 8) return num;
  return `${d.slice(0, 4)} **** **** ${d.slice(-4)}`;
}
