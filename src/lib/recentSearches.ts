const KEY = 'flavor:recent-searches';
const MAX = 10;

export interface RecentSearch { q: string; at: number; }

export function getRecentSearches(): RecentSearch[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((r) => r && typeof r.q === 'string') : [];
  } catch { return []; }
}

export function addRecentSearch(q: string) {
  const v = q.trim();
  if (!v || v.length < 1) return;
  const cur = getRecentSearches().filter((r) => r.q.toLowerCase() !== v.toLowerCase());
  const next = [{ q: v, at: Date.now() }, ...cur].slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export function removeRecentSearch(q: string) {
  const next = getRecentSearches().filter((r) => r.q.toLowerCase() !== q.toLowerCase());
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export function clearRecentSearches() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
