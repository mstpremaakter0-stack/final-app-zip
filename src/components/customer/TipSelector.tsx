import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Heart } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  restaurantId: string;
  brandColor?: string;
  onChange: (tip: { amount: number; staffId: string | null }) => void;
}

const PRESETS = [0, 5, 10, 20, 50];

export const TipSelector = ({ restaurantId, brandColor = 'hsl(var(--primary))', onChange }: Props) => {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(0);
  const [custom, setCustom] = useState('');
  const [staffId, setStaffId] = useState<string | null>(null);

  const { data: waiters = [] } = useQuery({
    queryKey: ['public-waiters', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('list_tippable_staff', {
        _restaurant_id: restaurantId,
      });
      return (data ?? []) as Array<{ id: string; name: string; staff_role: string }>;
    },
  });

  useEffect(() => {
    onChange({ amount, staffId: amount > 0 ? staffId : null });
  }, [amount, staffId, onChange]);

  const handlePreset = (n: number) => {
    setAmount(n);
    setCustom('');
  };
  const handleCustom = (v: string) => {
    setCustom(v);
    const n = parseFloat(v) || 0;
    setAmount(n);
  };

  return (
    <Card className="p-4 border-2" style={{ borderColor: amount > 0 ? brandColor : undefined }}>
      <div className="flex items-center gap-2 mb-3">
        <Heart className="w-4 h-4" style={{ color: brandColor }} />
        <p className="font-bold text-sm">{t('tip.title')}</p>
      </div>
      <div className="grid grid-cols-5 gap-2 mb-3">
        {PRESETS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => handlePreset(n)}
            className={cn(
              'h-10 rounded-lg text-sm font-bold border-2 transition-all',
              amount === n && custom === '' ? 'text-white border-transparent' : 'bg-secondary text-foreground border-border'
            )}
            style={amount === n && custom === '' ? { backgroundColor: brandColor } : {}}
          >
            {n === 0 ? t('tip.no') : `৳${n}`}
          </button>
        ))}
      </div>
      <Input
        type="number"
        inputMode="decimal"
        placeholder={t('tip.customAmount')}
        value={custom}
        onChange={(e) => handleCustom(e.target.value)}
        className="mb-3"
      />
      {amount > 0 && waiters.length > 0 && (
        <div>
          <p className="text-xs text-muted-foreground mb-2">{t('tip.whichWaiter')}</p>
          <div className="grid grid-cols-2 gap-2">
            {waiters.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => setStaffId(w.id)}
                className={cn(
                  'p-2 rounded-lg border-2 text-left text-sm transition-all',
                  staffId === w.id ? 'text-white border-transparent' : 'bg-secondary border-border'
                )}
                style={staffId === w.id ? { backgroundColor: brandColor } : {}}
              >
                <p className="font-bold truncate">{w.name}</p>
                <p className="text-[10px] opacity-80 capitalize">{w.staff_role}</p>
              </button>
            ))}
          </div>
          {!staffId && <p className="text-[10px] text-destructive mt-2">{t('tip.pickWaiter')}</p>}
        </div>
      )}
      {amount > 0 && waiters.length === 0 && (
        <p className="text-xs text-muted-foreground">{t('tip.noStaffNote')}</p>
      )}
    </Card>
  );
};
