import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Zap, Cloud, Clock, Heart } from 'lucide-react';
import { toast } from 'sonner';

const RULE_TYPES = [
  { key: 'dead_hours', label: 'Dead Hours (slow time auto-discount)', icon: Clock },
  { key: 'expiring_items', label: 'Expiring Items (50% off)', icon: Zap },
  { key: 'rainy_day', label: 'Rainy Day Special', icon: Cloud },
  { key: 'winback', label: 'Win-back Inactive Users', icon: Heart },
  { key: 'custom', label: 'Custom', icon: Zap },
];

type Rule = {
  id?: string;
  rule_type: string;
  title: string;
  description?: string | null;
  discount_percent: number;
  free_delivery: boolean;
  start_hour?: number | null;
  end_hour?: number | null;
  weather_condition?: string | null;
  inactive_days?: number | null;
  is_active: boolean;
};

const EMPTY: Rule = {
  rule_type: 'dead_hours',
  title: '',
  description: '',
  discount_percent: 20,
  free_delivery: false,
  start_hour: 15,
  end_hour: 18,
  weather_condition: 'rain',
  inactive_days: 30,
  is_active: true,
};

export default function AdminAutoDiscountRules() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Rule | null>(null);

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['auto-discount-rules'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('auto_discount_rules')
        .select('id, restaurant_id, rule_type, title, description, discount_percent, free_delivery, start_hour, end_hour, weekdays, weather_condition, inactive_days, is_active, created_at, updated_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const save = useMutation({
    mutationFn: async (r: Rule) => {
      const payload: any = { ...r };
      if (payload.id) {
        const { error } = await supabase.from('auto_discount_rules').update(payload).eq('id', payload.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('auto_discount_rules').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auto-discount-rules'] });
      setEditing(null);
      toast.success('রুল সংরক্ষিত');
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('auto_discount_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auto-discount-rules'] });
      toast.success('রুল মুছে ফেলা হয়েছে');
    },
  });

  const runWinback = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('generate_winback_coupons', {
        _inactive_days: 30, _discount_percent: 30,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (n) => toast.success(`${n} win-back কুপন তৈরি হয়েছে`),
    onError: (e: any) => toast.error(e.message),
  });

  const runEnqueue = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('enqueue_smart_notifications');
      if (error) throw error;
      return data;
    },
    onSuccess: (n) => toast.success(`${n} notification queue-এ গেল`),
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Auto Discount & Smart Push</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => runEnqueue.mutate()}>
            Trigger Meal Push
          </Button>
          <Button variant="outline" size="sm" onClick={() => runWinback.mutate()}>
            Run Win-back
          </Button>
          <Button size="sm" onClick={() => setEditing(EMPTY)}>
            <Plus className="w-4 h-4 mr-1" /> নতুন রুল
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : rules.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          কোনো auto-discount rule নেই। উপরে "নতুন রুল" দিয়ে শুরু করুন।
        </Card>
      ) : (
        <div className="grid gap-3">
          {rules.map((r: any) => {
            const meta = RULE_TYPES.find((t) => t.key === r.rule_type);
            const Icon = meta?.icon || Zap;
            return (
              <Card key={r.id} className="p-4 flex items-start gap-3">
                <div className="p-2 rounded bg-primary/10 text-primary">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold">{r.title}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-muted">{meta?.label || r.rule_type}</span>
                    {r.is_active ? (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-green-100 text-green-700">Active</span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-gray-100 text-gray-600">Paused</span>
                    )}
                  </div>
                  {r.description && <p className="text-xs text-muted-foreground mt-1">{r.description}</p>}
                  <div className="text-xs mt-1">
                    {r.discount_percent}% off
                    {r.free_delivery && ' + Free Delivery'}
                    {r.rule_type === 'dead_hours' && r.start_hour != null && ` · ${r.start_hour}:00 – ${r.end_hour}:00`}
                    {r.rule_type === 'rainy_day' && ` · ${r.weather_condition}`}
                    {r.rule_type === 'winback' && ` · ${r.inactive_days} দিন inactive`}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => setEditing(r)}>Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => remove.mutate(r.id)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'রুল Edit' : 'নতুন রুল'}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Rule Type</Label>
                <Select value={editing.rule_type} onValueChange={(v) => setEditing({ ...editing, rule_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RULE_TYPES.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Title</Label>
                <Input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
              </div>
              <div>
                <Label>Description</Label>
                <Input value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Discount %</Label>
                  <Input type="number" value={editing.discount_percent} onChange={(e) => setEditing({ ...editing, discount_percent: Number(e.target.value) })} />
                </div>
                <div className="flex items-end gap-2 pb-2">
                  <Switch checked={editing.free_delivery} onCheckedChange={(v) => setEditing({ ...editing, free_delivery: v })} />
                  <Label>Free Delivery</Label>
                </div>
              </div>
              {editing.rule_type === 'dead_hours' && (
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Start hour (0-23)</Label><Input type="number" value={editing.start_hour ?? 15} onChange={(e) => setEditing({ ...editing, start_hour: Number(e.target.value) })} /></div>
                  <div><Label>End hour</Label><Input type="number" value={editing.end_hour ?? 18} onChange={(e) => setEditing({ ...editing, end_hour: Number(e.target.value) })} /></div>
                </div>
              )}
              {editing.rule_type === 'rainy_day' && (
                <div><Label>Weather condition</Label><Input value={editing.weather_condition || 'rain'} onChange={(e) => setEditing({ ...editing, weather_condition: e.target.value })} /></div>
              )}
              {editing.rule_type === 'winback' && (
                <div><Label>Inactive days</Label><Input type="number" value={editing.inactive_days ?? 30} onChange={(e) => setEditing({ ...editing, inactive_days: Number(e.target.value) })} /></div>
              )}
              <div className="flex items-center gap-2">
                <Switch checked={editing.is_active} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                <Label>Active</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={() => editing && save.mutate(editing)} disabled={save.isPending}>
              {save.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
