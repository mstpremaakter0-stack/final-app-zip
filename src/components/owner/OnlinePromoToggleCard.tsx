import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Flame, Package, TrendingUp, Zap } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { toast } from 'sonner';

type Sections = { flash: boolean; combo: boolean; hot: boolean; trending: boolean };
const DEFAULT: Sections = { flash: true, combo: true, hot: true, trending: true };

export default function OnlinePromoToggleCard() {
  const { data: restaurant } = useOwnerRestaurant();
  const [val, setVal] = useState<Sections>(DEFAULT);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const v = (restaurant as any)?.online_promo_sections;
    if (v) setVal({ ...DEFAULT, ...v });
  }, [restaurant]);

  const update = async (key: keyof Sections, next: boolean) => {
    if (!restaurant?.id) return;
    const newVal = { ...val, [key]: next };
    setVal(newVal);
    setSaving(true);
    const { error } = await (supabase as any)
      .from('restaurants')
      .update({ online_promo_sections: newVal })
      .eq('id', restaurant.id);
    setSaving(false);
    if (error) {
      toast.error('সেভ হয়নি');
      setVal(val);
    } else {
      toast.success(next ? 'অন হয়েছে' : 'অফ হয়েছে');
    }
  };

  const rows: { key: keyof Sections; label: string; hint: string; icon: any; color: string }[] = [
    { key: 'flash', label: '⚡ ফ্ল্যাশ সেল ব্যানার', hint: 'চালু থাকা flash sale দেখাবে', icon: Zap, color: 'text-orange-500' },
    { key: 'combo', label: '🍱 কম্বো অফার', hint: 'চালু কম্বো দেখাবে', icon: Package, color: 'text-purple-600' },
    { key: 'hot', label: '🔥 হট ডিল', hint: 'হট ডিল মার্ক করা আইটেম', icon: Flame, color: 'text-red-500' },
    { key: 'trending', label: '📈 ট্রেন্ডিং', hint: 'বেস্ট সেলার আইটেম', icon: TrendingUp, color: 'text-green-600' },
  ];

  return (
    <Card className="p-4 mb-4 border-dashed">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-sm">অনলাইন অর্ডার পেজের প্রমো সেকশন</h3>
        {saving && <span className="text-[10px] text-muted-foreground">সেভ হচ্ছে...</span>}
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        {rows.map((r) => {
          const Icon = r.icon;
          return (
            <div key={r.key} className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-border bg-muted/30">
              <div className="flex items-center gap-2 min-w-0">
                <Icon className={`h-4 w-4 shrink-0 ${r.color}`} />
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold truncate">{r.label}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{r.hint}</p>
                </div>
              </div>
              <Switch checked={val[r.key]} onCheckedChange={(v) => update(r.key, v)} />
            </div>
          );
        })}
      </div>
    </Card>
  );
}
