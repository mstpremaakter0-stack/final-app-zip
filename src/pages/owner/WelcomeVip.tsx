import { useState, useEffect } from 'react';
import { Crown, Sparkles, Loader2, Save } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useLoyaltySettings, useSaveLoyaltySettings, LoyaltySettings } from '@/hooks/useLoyaltySettings';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';

const WelcomeVip = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data, isLoading } = useLoyaltySettings(restaurant?.id);
  const save = useSaveLoyaltySettings(restaurant?.id);
  const [form, setForm] = useState<LoyaltySettings | null>(null);

  useEffect(() => { if (data) setForm(data); }, [data]);

  const handleSave = async () => {
    if (!form || !restaurant) return;
    try {
      await save.mutateAsync({ ...form, restaurant_id: restaurant.id });
      toast({ title: t('ownerWelcomeVip.savedToast') });
    } catch (e: any) {
      toast({ title: t('ownerWelcomeVip.failed'), description: e.message, variant: 'destructive' });
    }
  };

  if (isLoading || !form) {
    return <div className="p-8 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h2 className="text-xl font-extrabold flex items-center gap-2"><Crown className="w-5 h-5 text-primary" /> {t('ownerWelcomeVip.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('ownerWelcomeVip.subtitle')}</p>
      </div>

      {/* WELCOME */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            <h3 className="font-bold">{t('ownerWelcomeVip.welcomeTitle')}</h3>
          </div>
          <Switch checked={form.welcome_enabled} onCheckedChange={(v) => setForm({ ...form, welcome_enabled: v })} />
        </div>
        <p className="text-xs text-muted-foreground">{t('ownerWelcomeVip.welcomeHint')}</p>
        <div>
          <Label>{t('ownerWelcomeVip.discountPct')}</Label>
          <Input type="number" min={1} max={50} value={form.welcome_discount_percent}
            onChange={(e) => setForm({ ...form, welcome_discount_percent: parseFloat(e.target.value) || 0 })}
            disabled={!form.welcome_enabled} />
        </div>
      </Card>

      {/* VIP */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500" />
            <h3 className="font-bold">{t('ownerWelcomeVip.vipTitle')}</h3>
          </div>
          <Switch checked={form.vip_enabled} onCheckedChange={(v) => setForm({ ...form, vip_enabled: v })} />
        </div>
        <p className="text-xs text-muted-foreground">{t('ownerWelcomeVip.vipHint')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label>{t('ownerWelcomeVip.thresholdOrders')}</Label>
            <Input type="number" min={2} value={form.vip_order_threshold}
              onChange={(e) => setForm({ ...form, vip_order_threshold: parseInt(e.target.value) || 5 })}
              disabled={!form.vip_enabled} />
          </div>
          <div>
            <Label>{t('ownerWelcomeVip.windowDays')}</Label>
            <Input type="number" min={7} value={form.vip_window_days}
              onChange={(e) => setForm({ ...form, vip_window_days: parseInt(e.target.value) || 30 })}
              disabled={!form.vip_enabled} />
          </div>
          <div>
            <Label>{t('ownerWelcomeVip.vipDiscountPct')}</Label>
            <Input type="number" min={1} max={50} value={form.vip_discount_percent}
              onChange={(e) => setForm({ ...form, vip_discount_percent: parseFloat(e.target.value) || 0 })}
              disabled={!form.vip_enabled} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {t('ownerWelcomeVip.vipExample', { days: form.vip_window_days, orders: form.vip_order_threshold, percent: form.vip_discount_percent })}
        </p>
      </Card>

      <Button onClick={handleSave} disabled={save.isPending} className="w-full gap-2">
        {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        {t('ownerWelcomeVip.saveBtn')}
      </Button>
    </div>
  );
};

export default WelcomeVip;
