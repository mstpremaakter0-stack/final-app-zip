import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Banknote, CheckCircle2, Clock } from 'lucide-react';

export default function DayEndCashCard({ riderId }: { riderId: string }) {
  const start = new Date(); start.setHours(0, 0, 0, 0);

  const { data } = useQuery({
    queryKey: ['day-end-cash', riderId, start.toDateString()],
    queryFn: async () => {
      const { data: rows } = await supabase
        .from('rider_cod_ledger')
        .select('amount, earning, settled_at, collected_at')
        .eq('rider_id', riderId)
        .gte('collected_at', start.toISOString());
      const r = rows || [];
      const deliveries = r.length;
      const cod = r.reduce((s, x: any) => s + Number(x.amount), 0);
      const earn = r.reduce((s, x: any) => s + Number(x.earning), 0);
      const settled = r.filter((x: any) => x.settled_at).reduce((s, x: any) => s + Number(x.amount) - Number(x.earning), 0);
      const owed = Math.max(0, cod - earn - settled);
      return { deliveries, cod, earn, settled, owed };
    },
    refetchInterval: 30000,
  });

  const d = data || { deliveries: 0, cod: 0, earn: 0, settled: 0, owed: 0 };

  return (
    <div className="bg-gradient-to-br from-emerald-600 to-emerald-800 text-white rounded-3xl p-5 shadow-xl shadow-emerald-200">
      <div className="flex items-center gap-2 text-emerald-100 text-xs mb-1">
        <Banknote className="w-3.5 h-3.5" /> আজকের শেষে কোম্পানিকে দিতে হবে
      </div>
      <div className="text-5xl font-black mt-1 mb-3">৳{d.owed.toFixed(0)}</div>
      <div className="grid grid-cols-3 gap-2 text-center bg-white/10 rounded-2xl p-3 backdrop-blur">
        <div>
          <div className="text-[10px] text-emerald-100">ডেলিভারি</div>
          <div className="font-bold text-base">{d.deliveries}</div>
        </div>
        <div>
          <div className="text-[10px] text-emerald-100">COD সংগ্রহ</div>
          <div className="font-bold text-base">৳{d.cod.toFixed(0)}</div>
        </div>
        <div>
          <div className="text-[10px] text-emerald-100">আয়</div>
          <div className="font-bold text-base">৳{d.earn.toFixed(0)}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-[11px] text-emerald-50">
        <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> জমা ৳{d.settled.toFixed(0)}</span>
        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> বাকি ৳{d.owed.toFixed(0)}</span>
      </div>
    </div>
  );
}
