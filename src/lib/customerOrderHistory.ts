// Tracks recent online order codes in localStorage (per-user scoped).
import { userKey } from '@/lib/userScope';

const BASE = 'flavor_recent_orders';
const MAX = 20;

export function getRecentOrderCodes(): string[] {
  try {
    const raw = localStorage.getItem(userKey(BASE));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function addRecentOrderCode(code: string): void {
  if (!code) return;
  const cur = getRecentOrderCodes().filter((c) => c !== code);
  cur.unshift(code);
  localStorage.setItem(userKey(BASE), JSON.stringify(cur.slice(0, MAX)));
}

export function removeRecentOrderCode(code: string): void {
  localStorage.setItem(
    userKey(BASE),
    JSON.stringify(getRecentOrderCodes().filter((c) => c !== code)),
  );
}
