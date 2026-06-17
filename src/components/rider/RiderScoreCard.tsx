import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Award, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';

const TIER_STYLE: Record<string, { bg: string; text: string; icon: string }> = {
  Diamond: { bg: 'from-sky-400 to-indigo-500', text: 'text-white', icon: '💎' },
  Gold: { bg: 'from-yellow-400 to-amber-500', text: 'text-white', icon: '🥇' },
  Silver: { bg: 'from-zinc-300 to-zinc-500', text: 'text-white', icon: '🥈' },
  Bronze: { bg: 'from-orange-400 to-orange-600', text: 'text-white', icon: '🥉' },
};

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700' },
  warning: { label: '⚠️ Warning', color: 'bg-yellow-100 text-yellow-800' },
  suspended: { label: '🚫 Suspended', color: 'bg-red-100 text-red-700' },
  banned: { label: '⛔ Banned', color: 'bg-red-200 text-red-900' },
};

export default function RiderScoreCard({ rider }: { rider: any }) {
  const tier = TIER_STYLE[rider.tier] || TIER_STYLE.Bronze;
  const status = STATUS_LABEL[rider.auto_status] || STATUS_LABEL.active;
  const score = Number(rider.score ?? 100);

  const { data: events = [] } = useQuery({
    queryKey: ['rider-score-events', rider.id],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('rider_score_events')
        .select('id, rider_id, order_id, event_type, points, reason, resulting_score, created_at')
        .eq('rider_id', rider.id)
        .order('created_at', { ascending: false })
        .limit(5);
      return data || [];
    },
    refetchInterval: 30_000,
  });

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-zinc-100 overflow-hidden">
      <div className={`bg-gradient-to-r ${tier.bg} ${tier.text} p-4 flex items-center gap-3`}>
        <div className="text-3xl">{tier.icon}</div>
        <div className="flex-1">
          <div className="text-[11px] opacity-90">আপনার Tier</div>
          <div className="font-bold text-lg">{rider.tier || 'Bronze'}</div>
        </div>
        <div className="text-right">
          <div className="text-[11px] opacity-90">Score</div>
          <div className="font-extrabold text-2xl tabular-nums">{score}</div>
        </div>
      </div>

      <div className="p-3 space-y-3">
        <div className="flex items-center justify-between">
          <span className={`text-[11px] font-bold px-2 py-1 rounded-full ${status.color}`}>{status.label}</span>
          <span className="text-[11px] text-zinc-500">
            On-time: {rider.on_time_count || 0} · Late: {rider.late_count || 0}
          </span>
        </div>

        <div>
          <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                score >= 80 ? 'bg-emerald-500' : score >= 60 ? 'bg-yellow-500' : score >= 40 ? 'bg-orange-500' : 'bg-red-500'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-zinc-400 mt-1">
            <span>0</span><span>40</span><span>60</span><span>80</span><span>100</span>
          </div>
        </div>

        {events.length > 0 && (
          <div className="border-t border-zinc-100 pt-2">
            <div className="text-[11px] font-semibold text-zinc-600 mb-1.5 flex items-center gap-1">
              <Award className="w-3 h-3" /> সাম্প্রতিক
            </div>
            <div className="space-y-1">
              {events.map((e: any) => (
                <div key={e.id} className="flex items-center gap-2 text-[11px]">
                  {e.points >= 0 ? (
                    <TrendingUp className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <TrendingDown className="w-3 h-3 text-red-600" />
                  )}
                  <span className="flex-1 truncate text-zinc-700">{e.reason || e.event_type}</span>
                  <span className={`font-bold tabular-nums ${e.points >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {e.points >= 0 ? `+${e.points}` : e.points}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {score < 60 && (
          <div className="flex items-start gap-2 bg-yellow-50 border border-yellow-200 rounded-xl p-2.5">
            <AlertTriangle className="w-4 h-4 text-yellow-700 flex-shrink-0 mt-0.5" />
            <div className="text-[11px] text-yellow-900">
              Score কম! On-time delivery বাড়ান, complaint এড়ান। Score 80+ হলে Gold/Diamond tier।
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
