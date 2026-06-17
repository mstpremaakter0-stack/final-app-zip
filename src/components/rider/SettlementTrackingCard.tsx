import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Clock, CheckCircle2, XCircle, Send, Banknote, Smartphone, Building2 } from 'lucide-react';

interface Props {
  riderId: string;
}

const STEPS = [
  { key: 'pending', label: 'Pending', icon: Send, desc: 'Request পাঠানো হয়েছে' },
  { key: 'approved', label: 'Approved', icon: CheckCircle2, desc: 'Admin approve করেছেন' },
  { key: 'completed', label: 'Completed', icon: Banknote, desc: 'টাকা পেয়েছেন' },
];

const methodIcon = (m: string) => {
  if (m === 'bkash' || m === 'nagad') return Smartphone;
  if (m === 'bank') return Building2;
  return Banknote;
};

const methodLabel = (m: string) => {
  if (m === 'bkash') return 'bKash';
  if (m === 'nagad') return 'Nagad';
  if (m === 'bank') return 'Bank';
  return 'Cash';
};

export default function SettlementTrackingCard({ riderId }: Props) {
  const { data: active } = useQuery({
    queryKey: ['settlement-tracking', riderId],
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_settlement_requests')
        .select('id, rider_id, amount, method, account_info, status, rider_note, admin_note, requested_at, resolved_at, created_at, updated_at, accepted_terms, payout_account_id, proof_image_url, request_type')
        .eq('rider_id', riderId)
        .in('status', ['pending', 'approved'])
        .order('requested_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
    refetchInterval: 30_000,
  });

  if (!active) return null;

  const status = (active as any).status as 'pending' | 'approved' | 'rejected' | 'completed';
  const currentIdx = STEPS.findIndex((s) => s.key === status);
  const MIcon = methodIcon((active as any).method);

  return (
    <div className="bg-white rounded-2xl border-2 border-[#D6246E]/30 p-4 shadow-md">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-[#D6246E]/10 text-[#D6246E] flex items-center justify-center">
            <MIcon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">চলমান Settlement</div>
            <div className="font-bold text-base text-zinc-900">
              ৳{Number((active as any).amount).toFixed(0)} · {methodLabel((active as any).method)}
            </div>
          </div>
        </div>
        <div className={`text-[10px] font-bold px-2 py-1 rounded-full ${
          status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'
        }`}>
          {status === 'pending' ? '⏳ অপেক্ষমাণ' : '✓ অনুমোদিত'}
        </div>
      </div>

      {(active as any).account_info && (
        <div className="text-[11px] text-zinc-500 mb-3 bg-zinc-50 rounded-lg px-2.5 py-1.5">
          A/C: <span className="font-semibold text-zinc-700">{(active as any).account_info}</span>
        </div>
      )}

      {/* Timeline */}
      <div className="relative flex justify-between items-start pt-2">
        <div className="absolute top-[18px] left-[10%] right-[10%] h-0.5 bg-zinc-200">
          <div
            className="h-full bg-[#D6246E] transition-all"
            style={{ width: `${(currentIdx / (STEPS.length - 1)) * 100}%` }}
          />
        </div>
        {STEPS.map((s, i) => {
          const done = i <= currentIdx;
          const Icon = s.icon;
          return (
            <div key={s.key} className="relative flex flex-col items-center w-1/3 z-10">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center border-2 ${
                done ? 'bg-[#D6246E] border-[#D6246E] text-white' : 'bg-white border-zinc-200 text-zinc-400'
              }`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className={`text-[10px] font-bold mt-1.5 ${done ? 'text-[#D6246E]' : 'text-zinc-400'}`}>
                {s.label}
              </div>
              <div className="text-[9px] text-zinc-400 text-center leading-tight px-1">{s.desc}</div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 pt-3 border-t border-zinc-100 flex items-center justify-between text-[10px] text-zinc-500">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {new Date((active as any).requested_at).toLocaleString('bn-BD')}
        </span>
        <span className="text-zinc-400">প্রতি ১৫ সেকেন্ডে refresh</span>
      </div>

      {(active as any).admin_note && (
        <div className="mt-2 text-[11px] bg-blue-50 text-blue-700 rounded-lg px-2.5 py-1.5">
          📝 {(active as any).admin_note}
        </div>
      )}
    </div>
  );
}
