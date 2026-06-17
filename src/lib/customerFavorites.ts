import { userKey } from '@/lib/userScope';

const BASE = 'online_fav_restaurants';

const getFavorites = (): string[] => {
  try { return JSON.parse(localStorage.getItem(userKey(BASE)) || '[]'); } catch { return []; }
};
export const isFavorite = (slug: string) => getFavorites().includes(slug);
export const toggleFavorite = (slug: string): boolean => {
  const cur = getFavorites();
  const next = cur.includes(slug) ? cur.filter((s) => s !== slug) : [...cur, slug];
  localStorage.setItem(userKey(BASE), JSON.stringify(next));
  return next.includes(slug);
};
