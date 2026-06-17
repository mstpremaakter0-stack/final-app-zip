// Customer-side coupon wallet stored in localStorage (per-user scoped).
import { userKey } from '@/lib/userScope';

export interface Coupon {
  code: string;
  off: number;
  min: number;
  type?: 'flat' | 'percent';
  pct?: number;
  cap?: number | null;
  title?: string;
  restaurantId?: string | null;
  used?: boolean;
  claimedAt?: number;
  expiresAt?: number;
}

const WALLET_BASE = 'flavor_coupon_wallet';
const ACTIVE_BASE = 'flavor_active_coupon';
const CHECKIN_BASE = 'flavor_checkin';
const USED_CODES_BASE = 'flavor_used_coupon_codes';

export function getWallet(): Coupon[] {
  try { return JSON.parse(localStorage.getItem(userKey(WALLET_BASE)) || '[]'); } catch { return []; }
}
function saveWallet(c: Coupon[]) {
  localStorage.setItem(userKey(WALLET_BASE), JSON.stringify(c));
}

function getUsedCodes(): string[] {
  try { return JSON.parse(localStorage.getItem(userKey(USED_CODES_BASE)) || '[]'); } catch { return []; }
}
function addUsedCode(code: string) {
  const arr = getUsedCodes();
  if (!arr.includes(code)) {
    arr.push(code);
    localStorage.setItem(userKey(USED_CODES_BASE), JSON.stringify(arr));
  }
}
export function isCouponUsed(code: string): boolean {
  return getUsedCodes().includes(code);
}

export class CouponError extends Error {
  constructor(message: string) { super(message); this.name = 'CouponError'; }
}

const DAY_MS = 86400000;

export function claimCoupon(off: number, min: number, extras?: Partial<Coupon>): Coupon {
  const wallet = getWallet();
  const code = extras?.code || ('FLV' + Math.random().toString(36).slice(2, 7).toUpperCase());
  if (isCouponUsed(code)) {
    throw new CouponError(`এই কুপন (${code}) আগেই ব্যবহার হয়েছে। নতুন কুপন এলে আবার চেষ্টা করুন।`);
  }
  const validDays = extras?.restaurantId ? 1 : 31;
  const now = Date.now();
  const coupon: Coupon = {
    code, off, min, used: false,
    claimedAt: now,
    expiresAt: now + validDays * DAY_MS,
    ...extras,
  };
  const filtered = wallet.filter((c) => c.code !== code);
  filtered.unshift(coupon);
  saveWallet(filtered);
  return coupon;
}

export function computeCouponDiscount(coupon: Coupon | null, subtotal: number, restaurantId?: string): number {
  if (!coupon) return 0;
  if (coupon.expiresAt && Date.now() > coupon.expiresAt) return 0;
  if (isCouponUsed(coupon.code)) return 0;
  if (coupon.restaurantId && restaurantId && coupon.restaurantId !== restaurantId) return 0;
  if (subtotal < (coupon.min || 0)) return 0;
  if (coupon.type === 'percent' && coupon.pct) {
    const raw = Math.round((subtotal * coupon.pct) / 100);
    return coupon.cap ? Math.min(raw, coupon.cap) : raw;
  }
  return Math.max(0, Math.round(coupon.off || 0));
}

export function setActiveCoupon(c: Coupon | null) {
  if (c) localStorage.setItem(userKey(ACTIVE_BASE), JSON.stringify(c));
  else localStorage.removeItem(userKey(ACTIVE_BASE));
}
export function getActiveCoupon(): Coupon | null {
  try {
    const v = localStorage.getItem(userKey(ACTIVE_BASE));
    if (!v) return null;
    const c = JSON.parse(v) as Coupon;
    if (c.expiresAt && Date.now() > c.expiresAt) { localStorage.removeItem(userKey(ACTIVE_BASE)); return null; }
    if (isCouponUsed(c.code)) { localStorage.removeItem(userKey(ACTIVE_BASE)); return null; }
    return c;
  } catch { return null; }
}
export function consumeActiveCoupon() {
  const active = getActiveCoupon();
  if (!active) return;
  addUsedCode(active.code);
  const wallet = getWallet().map((c) => c.code === active.code ? { ...c, used: true } : c);
  saveWallet(wallet);
  setActiveCoupon(null);
}

/* ---- Daily check-in ---- */
export interface CheckinState { lastDate: string; streak: number; balance: number; }
const REWARDS = [10, 18, 18, 18, 18, 18, 30];

export function getCheckin(): CheckinState {
  try {
    const raw = localStorage.getItem(userKey(CHECKIN_BASE));
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { lastDate: '', streak: 0, balance: 0 };
}

function todayISO() { return new Date().toISOString().slice(0, 10); }

export function canCheckInToday(): boolean {
  return getCheckin().lastDate !== todayISO();
}

export function performCheckIn(): { reward: number; state: CheckinState } | null {
  const state = getCheckin();
  const today = todayISO();
  if (state.lastDate === today) return null;
  const y = new Date(); y.setDate(y.getDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);
  const newStreak = state.lastDate === yesterday ? Math.min(state.streak + 1, 7) : 1;
  const reward = REWARDS[newStreak - 1] || 10;
  const next: CheckinState = { lastDate: today, streak: newStreak, balance: state.balance + reward };
  localStorage.setItem(userKey(CHECKIN_BASE), JSON.stringify(next));
  return { reward, state: next };
}
