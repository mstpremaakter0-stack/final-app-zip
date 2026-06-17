import { getBadge, progressToNext } from '@/lib/riderBadge';

export default function BadgeCard({ deliveries }: { deliveries: number }) {
  const badge = getBadge(deliveries);
  const { pct, remaining, next } = progressToNext(deliveries);

  return (
    <div
      className="rounded-2xl p-4 border border-white shadow-md"
      style={{ background: badge.gradient }}
    >
      <div className="flex items-center gap-3">
        <div className="text-5xl drop-shadow-sm">{badge.emoji}</div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-wide font-bold opacity-70" style={{ color: badge.textColor }}>
            আপনার ব্যাজ
          </div>
          <div className="text-xl font-black" style={{ color: badge.textColor }}>
            {badge.label}
          </div>
          <div className="text-[11px] font-semibold" style={{ color: badge.textColor, opacity: 0.85 }}>
            {deliveries} টি ডেলিভারি সম্পন্ন
          </div>
        </div>
      </div>
      {next ? (
        <div className="mt-3">
          <div className="flex justify-between text-[11px] font-bold mb-1.5" style={{ color: badge.textColor }}>
            <span>পরবর্তী ব্যাজের জন্য</span>
            <span>আর {remaining} টি delivery</span>
          </div>
          <div className="h-2.5 bg-white/50 rounded-full overflow-hidden shadow-inner">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #D6246E, #f59e0b)' }}
            />
          </div>
          <div className="text-[10px] text-right mt-1 font-semibold" style={{ color: badge.textColor, opacity: 0.7 }}>
            {pct}% সম্পন্ন
          </div>
        </div>
      ) : (
        <div className="mt-3 text-center text-xs font-bold" style={{ color: badge.textColor }}>
          🎉 আপনি সর্বোচ্চ tier এ পৌঁছেছেন!
        </div>
      )}
    </div>
  );
}
