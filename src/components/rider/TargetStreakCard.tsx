import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useState, useEffect } from 'react';
import { Flame, Target, Trophy, Settings2, Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function TargetStreakCard({ riderId }: { riderId: string }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [d, setD] = useState(10);
  const [w, setW] = useState(50);

  const { data: target } = useQuery({
    queryKey: ['rider-target', riderId],
    queryFn: async () => {
      const { data } = await supabase.from('rider_targets').select('id, rider_id, daily_target, weekly_target, current_streak, longest_streak, last_completed_date, streak_bonus_amount, created_at, updated_at').eq('rider_id', riderId).maybeSingle();
      if (!data) {
        const { data: ins } = await supabase.from('rider_targets').insert({ rider_id: riderId } as any).select('id, rider_id, daily_target, weekly_target, current_streak, longest_streak, last_completed_date, streak_bonus_amount, created_at, updated_at').single();
        return ins;
      }
      return data;
    },
  });

  useEffect(() => {
    if (target) { setD((target as any).daily_target); setW((target as any).weekly_target); }
  }, [target]);

  const start = new Date(); start.setHours(0, 0, 0, 0);
  const weekStart = new Date(start); weekStart.setDate(weekStart.getDate() - 6);

  const { data: counts } = useQuery({
    queryKey: ['rider-target-counts', riderId, start.toDateString()],
    queryFn: async () => {
      const { count: today } = await supabase.from('online_orders').select('id', { count: 'exact', head: true })
        .eq('rider_id', riderId).in('status', ['delivered', 'picked_up'])
        .gte('delivered_at', start.toISOString());
      const { count: week } = await supabase.from('online_orders').select('id', { count: 'exact', head: true })
        .eq('rider_id', riderId).in('status', ['delivered', 'picked_up'])
        .gte('delivered_at', weekStart.toISOString());
      return { today: today || 0, week: week || 0 };
    },
    refetchInterval: 30000,
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('rider_targets').update({ daily_target: d, weekly_target: w } as any).eq('rider_id', riderId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('লক্ষ্য সংরক্ষিত'); setEditing(false); qc.invalidateQueries({ queryKey: ['rider-target', riderId] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const t = (target as any) || { daily_target: 10, weekly_target: 50, current_streak: 0, longest_streak: 0, streak_bonus_amount: 50 };
  const c = counts || { today: 0, week: 0 };
  const dayPct = Math.min(100, Math.round((c.today / Math.max(1, t.daily_target)) * 100));
  const weekPct = Math.min(100, Math.round((c.week / Math.max(1, t.weekly_target)) * 100));
  const dayDone = c.today >= t.daily_target;

  return (
    <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-sm text-zinc-800 flex items-center gap-1.5">
          <Target className="w-4 h-4 text-[#D6246E]" /> লক্ষ্য ও Streak
        </div>
        <button onClick={() => setEditing((v) => !v)} className="text-xs text-zinc-500 flex items-center gap-1">
          <Settings2 className="w-3.5 h-3.5" /> {editing ? 'বাতিল' : 'সম্পাদনা'}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-gradient-to-br from-rose-50 to-orange-50 rounded-xl p-3 text-center">
          <div className="flex items-center justify-center gap-1">
            <Flame className={`w-5 h-5 ${t.current_streak > 0 ? 'text-orange-500' : 'text-zinc-300'}`} />
            <div className="text-2xl font-black text-zinc-900">{t.current_streak}</div>
          </div>
          <div className="text-[10px] text-zinc-500 mt-0.5">বর্তমান Streak</div>
        </div>
        <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-3 text-center">
          <div className="flex items-center justify-center gap-1">
            <Trophy className="w-5 h-5 text-amber-500" />
            <div className="text-2xl font-black text-zinc-900">{t.longest_streak}</div>
          </div>
          <div className="text-[10px] text-zinc-500 mt-0.5">সর্বোচ্চ</div>
        </div>
      </div>

      <div>
        <div className="flex justify-between text-[11px] mb-1">
          <span className="text-zinc-600">আজকের লক্ষ্য</span>
          <span className="font-semibold">{c.today}/{t.daily_target} {dayDone && <Check className="inline w-3 h-3 text-emerald-600" />}</span>
        </div>
        <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
          <div className={`h-full ${dayDone ? 'bg-emerald-500' : 'bg-[#D6246E]'} transition-all`} style={{ width: `${dayPct}%` }} />
        </div>
      </div>

      <div>
        <div className="flex justify-between text-[11px] mb-1">
          <span className="text-zinc-600">সাপ্তাহিক লক্ষ্য</span>
          <span className="font-semibold">{c.week}/{t.weekly_target}</span>
        </div>
        <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 transition-all" style={{ width: `${weekPct}%` }} />
        </div>
      </div>

      {dayDone && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2 text-center text-xs text-emerald-800">
          🎉 আজকের লক্ষ্য সম্পন্ন! বোনাস: <b>৳{Number(t.streak_bonus_amount).toFixed(0)}</b>
        </div>
      )}

      {editing && (
        <div className="border-t pt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-zinc-500">দৈনিক</label>
              <Input type="number" value={d} onChange={(e) => setD(Number(e.target.value))} className="h-8" />
            </div>
            <div>
              <label className="text-[10px] text-zinc-500">সাপ্তাহিক</label>
              <Input type="number" value={w} onChange={(e) => setW(Number(e.target.value))} className="h-8" />
            </div>
          </div>
          <Button onClick={() => save.mutate()} size="sm" className="w-full bg-[#D6246E] hover:bg-[#a01854]">সংরক্ষণ</Button>
        </div>
      )}
    </div>
  );
}
