import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { ChefHat, AlertCircle, Clock } from 'lucide-react';

export default function KitchenCapacityCard({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const [capacity, setCapacity] = useState(8);
  const [openTime, setOpenTime] = useState('08:00');
  const [closeTime, setCloseTime] = useState('23:00');
  const [busyManual, setBusyManual] = useState(false);

  const { data: r } = useQuery({
    queryKey: ['kitchen-cap', restaurantId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('restaurants')
        .select('kitchen_capacity, is_busy_auto, is_busy_manual, open_time, close_time')
        .eq('id', restaurantId).maybeSingle();
      return data;
    },
    refetchInterval: 60_000,
  });

  useEffect(() => {
    if (r) {
      setCapacity(r.kitchen_capacity ?? 8);
      setOpenTime((r.open_time ?? '08:00').slice(0, 5));
      setCloseTime((r.close_time ?? '23:00').slice(0, 5));
      setBusyManual(!!r.is_busy_manual);
    }
  }, [r]);

  const { data: activeCount = 0 } = useQuery({
    queryKey: ['active-orders', restaurantId],
    queryFn: async () => {
      const { count } = await (supabase as any)
        .from('online_orders')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', restaurantId)
        .in('status', ['pending', 'confirmed', 'preparing']);
      return count || 0;
    },
    refetchInterval: 60_000,
  });

  const save = async () => {
    const { error } = await (supabase as any).from('restaurants').update({
      kitchen_capacity: capacity,
      open_time: openTime,
      close_time: closeTime,
      is_busy_manual: busyManual,
    }).eq('id', restaurantId);
    if (error) return toast.error(error.message);
    toast.success('Settings saved');
    qc.invalidateQueries({ queryKey: ['kitchen-cap', restaurantId] });
  };

  const toggleBusy = async (v: boolean) => {
    setBusyManual(v);
    const { error } = await (supabase as any).from('restaurants').update({ is_busy_manual: v }).eq('id', restaurantId);
    if (error) toast.error(error.message);
    else toast.success(v ? 'এখন BUSY mode ON' : 'BUSY mode OFF');
    qc.invalidateQueries({ queryKey: ['kitchen-cap', restaurantId] });
  };

  const pct = capacity > 0 ? Math.min(100, (activeCount / capacity) * 100) : 0;
  const isBusy = r?.is_busy_auto || busyManual;

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center gap-2">
          <ChefHat className="w-5 h-5 text-[#D6246E]" />
          <h3 className="font-semibold">Kitchen Capacity & Hours</h3>
        </div>

        <div>
          <div className="flex items-center justify-between text-sm mb-1">
            <span className="font-medium">Active orders</span>
            <span className="tabular-nums font-bold">{activeCount} / {capacity}</span>
          </div>
          <div className="h-3 bg-zinc-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                pct >= 100 ? 'bg-red-500' : pct >= 75 ? 'bg-orange-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {isBusy && (
            <div className="mt-2 flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 text-xs text-red-700">
              <AlertCircle className="w-3.5 h-3.5" />
              {r?.is_busy_auto ? 'Kitchen full — auto BUSY mode' : 'Manual BUSY mode active'} (নতুন order বন্ধ)
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-3 bg-zinc-50 rounded-xl">
          <div>
            <div className="font-medium text-sm">Manual Busy Mode</div>
            <div className="text-[11px] text-zinc-500">নতুন order automatically reject হবে</div>
          </div>
          <Switch checked={busyManual} onCheckedChange={toggleBusy} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs">Capacity</Label>
            <Input type="number" min={1} max={50} value={capacity} onChange={(e) => setCapacity(parseInt(e.target.value) || 1)} />
          </div>
          <div>
            <Label className="text-xs flex items-center gap-1"><Clock className="w-3 h-3" /> Open</Label>
            <Input type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} />
          </div>
          <div className="col-span-2 grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Close time</Label>
              <Input type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button className="w-full" onClick={save}>Save</Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
