import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Zap, Trophy, Clock } from 'lucide-react';

const PEAK_WINDOWS = [
  { key: 'morning', label: 'সকাল 8-10', bonus: 20, startHour: 8, endHour: 10 },
  { key: 'lunch', label: 'দুপুর 12-2', bonus: 30, startHour: 12, endHour: 14 },
  { key: 'dinner', label: 'রাত 8-10', bonus: 25, startHour: 20, endHour: 22 },
];

const QUEST_TIERS = [
  { tier: 1, deliveries: 5, bonus: 100 },
  { tier: 2, deliveries: 10, bonus: 250 },
  { tier: 3, deliveries: 20, bonus: 600 },
];

function getDhakaHour(): number {
  // Asia/Dhaka is UTC+6
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60_000;
  return new Date(utc + 6 * 3600_000).getHours();
}

function todayStr(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60_000;
  const dhaka = new Date(utc + 6 * 3600_000);
  return dhaka.toISOString().split('T')[0];
}

export default function RiderBoostCard({ riderId }: { riderId: string }) {
  const hour = getDhakaHour();
  const today = todayStr();

  const { data: todayDeliveries = 0 } = useQuery({
    queryKey: ['rider-today-deliveries', riderId, today],
    queryFn: async () => {
      const start = `${today}T00:00:00+06:00`;
      const end = `${today}T23:59:59+06:00`;
      const { count } = await (supabase as any)
        .from('online_orders')
        .select('id', { count: 'exact', head: true })
        .eq('rider_id', riderId)
        .eq('status', 'delivered')
        .gte('delivered_at', start)
        .lte('delivered_at', end);
      return count || 0;
    },
    refetchInterval: 60_000,
  });

  const { data: peakLogs = [] } = useQuery({
    queryKey: ['rider-peak-today', riderId, today],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('rider_peak_bonus_log')
        .select('peak_window, amount')
        .eq('rider_id', riderId)
        .gte('created_at', `${today}T00:00:00+06:00`);
      return data || [];
    },
    refetchInterval: 60_000,
  });

  const { data: questsClaimed = [] } = useQuery({
    queryKey: ['rider-quests-today', riderId, today],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('rider_quest_progress')
        .select('tier, amount')
        .eq('rider_id', riderId)
        .eq('quest_day', today);
      return data || [];
    },
    refetchInterval: 60_000,
  });

  const peakEarned = peakLogs.reduce((s: number, l: any) => s + Number(l.amount), 0);
  const questEarned = questsClaimed.reduce((s: number, q: any) => s + Number(q.amount), 0);
  const claimedTiers = new Set(questsClaimed.map((q: any) => q.tier));

  return (
    <div className="bg-gradient-to-br from-fuchsia-50 via-rose-50 to-orange-50 rounded-2xl border border-rose-100 p-3.5 space-y-3 shadow-sm">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#D6246E] to-orange-500 flex items-center justify-center">
          <Zap className="w-4 h-4 text-white" />
        </div>
        <div className="flex-1">
          <div className="font-bold text-sm text-zinc-800">⚡ Boost — আজকের বোনাস</div>
          <div className="text-[11px] text-zinc-500">আজ আয় বোনাস: ৳{peakEarned + questEarned}</div>
        </div>
      </div>

      {/* Peak windows */}
      <div>
        <div className="text-[11px] font-semibold text-zinc-600 mb-1.5 flex items-center gap-1">
          <Clock className="w-3 h-3" /> Peak Hours
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PEAK_WINDOWS.map((w) => {
            const isActive = hour >= w.startHour && hour < w.endHour;
            const claimed = peakLogs.some((l: any) => l.peak_window === w.key);
            return (
              <div
                key={w.key}
                className={`rounded-xl p-2 text-center border ${
                  isActive
                    ? 'bg-[#D6246E] text-white border-[#D6246E] animate-pulse'
                    : claimed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-white border-zinc-200 text-zinc-600'
                }`}
              >
                <div className="text-[10px] font-medium opacity-90">{w.label}</div>
                <div className="font-extrabold text-sm">+৳{w.bonus}</div>
                {isActive && <div className="text-[9px] mt-0.5">🔥 এখন LIVE</div>}
                {claimed && !isActive && <div className="text-[9px] mt-0.5">✓ Got it</div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Daily quest */}
      <div>
        <div className="text-[11px] font-semibold text-zinc-600 mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1"><Trophy className="w-3 h-3" /> Daily Quest</span>
          <span className="tabular-nums text-zinc-500">{todayDeliveries} deliveries</span>
        </div>
        <div className="space-y-1.5">
          {QUEST_TIERS.map((q) => {
            const done = todayDeliveries >= q.deliveries;
            const claimed = claimedTiers.has(q.tier);
            const pct = Math.min(100, (todayDeliveries / q.deliveries) * 100);
            return (
              <div key={q.tier} className="bg-white rounded-xl p-2 border border-zinc-100">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="font-semibold text-zinc-700">{q.deliveries} delivery</span>
                  <span
                    className={`font-bold ${
                      claimed ? 'text-emerald-600' : done ? 'text-[#D6246E]' : 'text-zinc-400'
                    }`}
                  >
                    {claimed ? '✓ +৳' + q.bonus + ' Got' : '+৳' + q.bonus}
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      claimed ? 'bg-emerald-500' : done ? 'bg-[#D6246E]' : 'bg-orange-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
