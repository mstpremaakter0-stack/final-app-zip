// Extra cart context for online ordering: fulfillment mode, pre-order time, group code.
// Kept separate from the main cart so existing OnlineRestaurant cart shape stays intact.
export type OnlineMode = 'delivery' | 'pickup';
const KEY = 'online_cart_extras';

export interface OnlineCartExtras {
  mode: OnlineMode;
  scheduledFor?: string | null; // ISO datetime — set when pre-ordering
  groupCode?: string | null;
}

export const loadExtras = (): OnlineCartExtras => {
  try {
    return { mode: 'delivery', ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch { return { mode: 'delivery' }; }
};

export const saveExtras = (e: Partial<OnlineCartExtras>) => {
  const cur = loadExtras();
  const next = { ...cur, ...e };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
};

export const clearExtras = () => localStorage.removeItem(KEY);

export const newGroupCode = () =>
  Math.random().toString(36).slice(2, 8).toUpperCase();
