import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { getBadge } from '@/lib/riderBadge';

export default function Leaderboard({ currentRiderId, range = 'week' }: { currentRiderId: string; range?: 'week' | 'month' | 'all' }) {
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['leaderboard', range],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_rider_leaderboard', {
        p_range: range,
        p_limit: 10,
      });
      if (error) throw error;
      return (data || []).map((r: any) => ({
        rider_id: r.rider_id,
        name: r.name,
        deliveries: Number(r.deliveries),
        earnings: Number(r.earnings),
        rank: Number(r.rank),
      }));
    },
    staleTime: 60_000,
  });

  const myRank = rows.findIndex((r: any) => r.rider_id === currentRiderId);

  if (isLoading) {
    return <div className="bg-white rounded-2xl p-6 text-center text-xs text-zinc-400">লিডারবোর্ড লোড হচ্ছে...</div>;
  }

  return (
    <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-100 flex items-center justify-between bg-gradient-to-r from-amber-50 to-yellow-50">
        <div className="font-semibold text-sm text-zinc-800 flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-600" /> লিডারবোর্ড ({range === 'week' ? '৭ দিন' : range === 'month' ? '৩০ দিন' : 'সর্বকাল'})
        </div>
        {myRank >= 0 && (
          <span className="text-[10px] font-bold bg-[#D6246E] text-white px-2 py-0.5 rounded-full">
            আপনি #{myRank + 1}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-zinc-400">এখনো কোনো record নেই</div>
      ) : (
        <div className="divide-y divide-zinc-50">
          {rows.map((r: any, i: number) => {
            const badge = getBadge(r.deliveries);
            const isMe = r.rider_id === currentRiderId;
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
            return (
              <div key={r.rider_id} className={`flex items-center gap-3 px-4 py-2.5 ${isMe ? 'bg-rose-50' : ''}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${i < 3 ? 'bg-amber-100 text-amber-700' : 'bg-zinc-100 text-zinc-600'}`}>
                  {medal || `#${i + 1}`}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-sm font-semibold truncate ${isMe ? 'text-[#D6246E]' : 'text-zinc-900'}`}>
                    {r.name} {isMe && <span className="text-[10px]">(আপনি)</span>}
                  </div>
                  <div className="text-[11px] text-zinc-500">{badge.emoji} {badge.label}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-sm text-zinc-900">{r.deliveries}</div>
                  <div className="text-[10px] text-zinc-500">deliveries</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
