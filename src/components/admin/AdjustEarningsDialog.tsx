import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Gift, AlertTriangle, Loader2 } from 'lucide-react';

export default function AdjustEarningsDialog({
  rider,
  open,
  onOpenChange,
}: {
  rider: { id: string; name: string } | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState<string | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ['admin-rider-ledger', rider?.id],
    enabled: !!rider && open,
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_cod_ledger')
        .select('id, amount, earning, base_payout, tip_amount, bonus_amount, penalty_amount, collected_at, online_orders(order_code, customer_name)')
        .eq('rider_id', rider!.id)
        .order('collected_at', { ascending: false })
        .limit(30);
      return data || [];
    },
  });

  const updateRow = async (id: string, bonus: number, penalty: number) => {
    setSaving(id);
    const row: any = rows.find((r: any) => r.id === id);
    const base = Number(row?.base_payout) || 0;
    const tip = Number(row?.tip_amount) || 0;
    const newEarning = Math.max(0, base + tip + bonus - penalty);
    const { error } = await supabase
      .from('rider_cod_ledger')
      .update({ bonus_amount: bonus, penalty_amount: penalty, earning: newEarning } as any)
      .eq('id', id);
    setSaving(null);
    if (error) return toast.error(error.message);
    toast.success('✅ আপডেট হয়েছে');
    qc.invalidateQueries({ queryKey: ['admin-rider-ledger', rider?.id] });
    qc.invalidateQueries({ queryKey: ['earn-breakdown'] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bonus / Penalty — {rider?.name}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">শেষ ৩০টি ডেলিভারি। Bonus/Penalty সংশোধন করলে rider-এর earning auto-recalculate হবে।</p>
        <div className="space-y-2 mt-2">
          {rows.length === 0 && <div className="text-center py-8 text-sm text-muted-foreground">কোনো রেকর্ড নেই</div>}
          {(rows as any[]).map((r) => (
            <RowEditor key={r.id} row={r} saving={saving === r.id} onSave={(b, p) => updateRow(r.id, b, p)} />
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RowEditor({ row, saving, onSave }: { row: any; saving: boolean; onSave: (b: number, p: number) => void }) {
  const [bonus, setBonus] = useState(String(Number(row.bonus_amount) || 0));
  const [penalty, setPenalty] = useState(String(Number(row.penalty_amount) || 0));
  return (
    <div className="border rounded-lg p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <div>
          <div className="font-semibold">#{row.online_orders?.order_code || '—'}</div>
          <div className="text-muted-foreground">{row.online_orders?.customer_name} · {new Date(row.collected_at).toLocaleDateString('bn-BD')}</div>
        </div>
        <div className="text-right">
          <div>Base: ৳{Number(row.base_payout).toFixed(0)} · Tip: ৳{Number(row.tip_amount).toFixed(0)}</div>
          <div className="font-bold">আয়: ৳{Number(row.earning).toFixed(0)}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 items-end">
        <div>
          <Label className="text-[10px] flex items-center gap-1"><Gift className="w-3 h-3 text-amber-600" /> Bonus</Label>
          <Input type="number" value={bonus} onChange={(e) => setBonus(e.target.value)} className="h-8" />
        </div>
        <div>
          <Label className="text-[10px] flex items-center gap-1"><AlertTriangle className="w-3 h-3 text-rose-600" /> Penalty</Label>
          <Input type="number" value={penalty} onChange={(e) => setPenalty(e.target.value)} className="h-8" />
        </div>
        <Button size="sm" onClick={() => onSave(Number(bonus) || 0, Number(penalty) || 0)} disabled={saving} className="bg-[#D6246E] hover:bg-[#a01854]">
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Save'}
        </Button>
      </div>
    </div>
  );
}
