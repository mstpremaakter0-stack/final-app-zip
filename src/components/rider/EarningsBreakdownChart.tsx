import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from 'recharts';

export default function EarningsBreakdownChart({ riderId, range }: { riderId: string; range: 'today' | 'week' | 'month' }) {
  const { data = [] } = useQuery({
    queryKey: ['earn-breakdown', riderId, range],
    queryFn: async () => {
      const days = range === 'today' ? 1 : range === 'week' ? 7 : 30;
      const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (days - 1));
      const { data: rows } = await supabase
        .from('rider_cod_ledger')
        .select('base_payout, tip_amount, bonus_amount, penalty_amount, earning, collected_at')
        .eq('rider_id', riderId)
        .gte('collected_at', from.toISOString())
        .order('collected_at', { ascending: true });
      const buckets: Record<string, any> = {};
      for (let i = 0; i < days; i++) {
        const d = new Date(from); d.setDate(from.getDate() + i);
        const k = d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });
        buckets[k] = { day: k, Base: 0, Tip: 0, Bonus: 0, Penalty: 0 };
      }
      (rows || []).forEach((r: any) => {
        const d = new Date(r.collected_at);
        const k = d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });
        if (!buckets[k]) buckets[k] = { day: k, Base: 0, Tip: 0, Bonus: 0, Penalty: 0 };
        const base = Number(r.base_payout) || (Number(r.earning) - Number(r.tip_amount || 0) - Number(r.bonus_amount || 0));
        buckets[k].Base += Math.max(0, base);
        buckets[k].Tip += Number(r.tip_amount || 0);
        buckets[k].Bonus += Number(r.bonus_amount || 0);
        buckets[k].Penalty += Number(r.penalty_amount || 0);
      });
      return Object.values(buckets);
    },
  });

  const totals = (data as any[]).reduce(
    (s, d) => ({ Base: s.Base + d.Base, Tip: s.Tip + d.Tip, Bonus: s.Bonus + d.Bonus, Penalty: s.Penalty + d.Penalty }),
    { Base: 0, Tip: 0, Bonus: 0, Penalty: 0 }
  );

  return (
    <div className="bg-white rounded-2xl border border-zinc-100 shadow-sm p-4">
      <div className="flex items-center justify-between mb-1">
        <div className="font-semibold text-sm text-zinc-800">আয়ের বিভাজন</div>
        <div className="text-[10px] text-zinc-400">{range === 'today' ? 'আজ' : range === 'week' ? '৭ দিন' : '৩০ দিন'}</div>
      </div>
      <div className="grid grid-cols-4 gap-2 text-center text-[11px] mb-2">
        <Pill label="Base" v={totals.Base} c="bg-blue-50 text-blue-700" />
        <Pill label="Tip" v={totals.Tip} c="bg-emerald-50 text-emerald-700" />
        <Pill label="Bonus" v={totals.Bonus} c="bg-amber-50 text-amber-700" />
        <Pill label="Penalty" v={totals.Penalty} c="bg-rose-50 text-rose-700" />
      </div>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data as any[]} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
            <XAxis dataKey="day" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            <Bar dataKey="Base" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} />
            <Bar dataKey="Tip" stackId="a" fill="#10b981" />
            <Bar dataKey="Bonus" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            <Bar dataKey="Penalty" fill="#ef4444" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Pill({ label, v, c }: { label: string; v: number; c: string }) {
  return (
    <div className={`rounded-lg px-2 py-1.5 ${c}`}>
      <div className="text-[9px] opacity-70">{label}</div>
      <div className="font-bold text-xs">৳{v.toFixed(0)}</div>
    </div>
  );
}
