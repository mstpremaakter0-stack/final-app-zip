export type BadgeTier = {
  key: 'rookie' | 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
  label: string;
  emoji: string;
  min: number;
  next?: number;
  textColor: string;
  gradient: string;
};

const TIERS: BadgeTier[] = [
  { key: 'rookie',   label: 'নতুন রাইডার', emoji: '🌱', min: 0,    next: 10,   textColor: '#3f3f46', gradient: 'linear-gradient(135deg, #f4f4f5, #d4d4d8)' },
  { key: 'bronze',   label: 'ব্রোঞ্জ',       emoji: '🥉', min: 10,   next: 50,   textColor: '#92400e', gradient: 'linear-gradient(135deg, #fde68a, #fb923c)' },
  { key: 'silver',   label: 'সিলভার',       emoji: '🥈', min: 50,   next: 200,  textColor: '#334155', gradient: 'linear-gradient(135deg, #e2e8f0, #94a3b8)' },
  { key: 'gold',     label: 'গোল্ড',         emoji: '🥇', min: 200,  next: 500,  textColor: '#854d0e', gradient: 'linear-gradient(135deg, #fef08a, #facc15)' },
  { key: 'platinum', label: 'প্ল্যাটিনাম',   emoji: '💠', min: 500,  next: 1000, textColor: '#155e75', gradient: 'linear-gradient(135deg, #cffafe, #60a5fa)' },
  { key: 'diamond',  label: 'ডায়মন্ড',      emoji: '💎', min: 1000,             textColor: '#86198f', gradient: 'linear-gradient(135deg, #fae8ff, #f472b6)' },
];

export function getBadge(deliveries: number): BadgeTier {
  let tier = TIERS[0];
  for (const t of TIERS) if (deliveries >= t.min) tier = t;
  return tier;
}

export function progressToNext(deliveries: number) {
  const cur = getBadge(deliveries);
  if (!cur.next) return { pct: 100, remaining: 0, next: null };
  const span = cur.next - cur.min;
  const done = deliveries - cur.min;
  return { pct: Math.min(100, Math.round((done / span) * 100)), remaining: cur.next - deliveries, next: cur.next };
}
