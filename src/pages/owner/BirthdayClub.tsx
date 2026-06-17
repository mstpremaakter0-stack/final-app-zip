import { useState, useEffect } from 'react';
import { Cake, PartyPopper, Save, MessageCircle, Loader2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';

const BirthdayClub = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const qc = useQueryClient();

  const [enabled, setEnabled] = useState(true);
  const [bdayReward, setBdayReward] = useState('');
  const [annivReward, setAnnivReward] = useState('');
  const [bdayMsg, setBdayMsg] = useState('');
  const [annivMsg, setAnnivMsg] = useState('');

  useEffect(() => {
    if (restaurant) {
      setEnabled((restaurant as any).birthday_enabled ?? true);
      setBdayReward((restaurant as any).birthday_reward_text || '');
      setAnnivReward((restaurant as any).anniversary_reward_text || '');
      setBdayMsg((restaurant as any).birthday_message_template || '');
      setAnnivMsg((restaurant as any).anniversary_message_template || '');
    }
  }, [restaurant]);

  const save = useMutation({
    mutationFn: async () => {
      if (!restaurant) return;
      const { error } = await supabase
        .from('restaurants')
        .update({
          birthday_enabled: enabled,
          birthday_reward_text: bdayReward,
          anniversary_reward_text: annivReward,
          birthday_message_template: bdayMsg,
          anniversary_message_template: annivMsg,
        } as any)
        .eq('id', restaurant.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-restaurant'] });
      toast({ title: t('ownerBirthday.saved') });
    },
    onError: (e: any) => toast({ title: t('ownerBirthday.saveFailed'), description: e.message, variant: 'destructive' }),
  });

  // Today + upcoming
  const { data: todayGreetings, isLoading: loadingToday } = useQuery({
    queryKey: ['birthday-greetings-today', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from('birthday_greetings_sent' as any)
        .select('id, restaurant_id, customer_phone, customer_name, occasion, message_text, reward_text, channel, sent_date, in_app_seen, whatsapp_sent, created_at')
        .eq('restaurant_id', restaurant!.id)
        .eq('sent_date', new Date().toISOString().slice(0, 10))
        .order('created_at', { ascending: false });
      return (data || []) as any[];
    },
  });

  const { data: upcoming } = useQuery({
    queryKey: ['birthday-upcoming', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      // Find customers who ordered from this restaurant and have DOB/anniversary set in next 14 days
      const { data: orders } = await supabase
        .from('orders')
        .select('loyalty_phone, customer_name')
        .eq('restaurant_id', restaurant!.id)
        .not('loyalty_phone', 'is', null);
      const phones = Array.from(new Set((orders || []).map((o: any) => o.loyalty_phone).filter(Boolean)));
      if (phones.length === 0) return [];
      const { data: wallets } = await supabase
        .from('customer_wallets' as any)
        .select('phone, dob, anniversary')
        .in('phone', phones as string[]);
      const today = new Date();
      const within14 = (d: string | null) => {
        if (!d) return null;
        const dt = new Date(d);
        const next = new Date(today.getFullYear(), dt.getMonth(), dt.getDate());
        if (next < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
          next.setFullYear(today.getFullYear() + 1);
        }
        const days = Math.floor((next.getTime() - today.setHours(0, 0, 0, 0)) / 86400000);
        return days <= 14 ? days : null;
      };
      const items: Array<{ phone: string; name: string; occasion: string; days: number }> = [];
      for (const w of (wallets as any[]) || []) {
        const name = (orders || []).find((o: any) => o.loyalty_phone === w.phone)?.customer_name || w.phone;
        const bd = within14(w.dob);
        if (bd !== null) items.push({ phone: w.phone, name, occasion: 'birthday', days: bd });
        const an = within14(w.anniversary);
        if (an !== null) items.push({ phone: w.phone, name, occasion: 'anniversary', days: an });
      }
      return items.sort((a, b) => a.days - b.days);
    },
  });

  const sendWA = (phone: string, message: string) => {
    const digits = phone.replace(/\D/g, '');
    const num = digits.startsWith('0') ? '88' + digits : digits;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(message)}`, '_blank');
  };

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-4xl mx-auto">
      <div>
        <h2 className="text-xl font-extrabold flex items-center gap-2">
          <Cake className="w-5 h-5 text-pink-500" /> {t('ownerBirthday.title')}
        </h2>
        <p className="text-sm text-muted-foreground mt-0.5">
          {t('ownerBirthday.subtitle')}
        </p>
      </div>

      <Card className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-base font-bold">{t('ownerBirthday.autoEnableLabel')}</Label>
            <p className="text-xs text-muted-foreground">{t('ownerBirthday.autoEnableHint')}</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <Label className="text-sm flex items-center gap-1.5"><Cake className="w-4 h-4" /> {t('ownerBirthday.bdayRewardLabel')}</Label>
            <Input
              value={bdayReward}
              onChange={(e) => setBdayReward(e.target.value)}
              placeholder={t('ownerBirthday.bdayRewardPlaceholder')}
              maxLength={120}
            />
            <p className="text-[10px] text-muted-foreground mt-1">{t('ownerBirthday.bdayRewardHint')}</p>
          </div>
          <div>
            <Label className="text-sm flex items-center gap-1.5"><PartyPopper className="w-4 h-4" /> {t('ownerBirthday.annivRewardLabel')}</Label>
            <Input
              value={annivReward}
              onChange={(e) => setAnnivReward(e.target.value)}
              placeholder={t('ownerBirthday.annivRewardPlaceholder')}
              maxLength={120}
            />
          </div>
        </div>

        <div>
          <Label className="text-sm">{t('ownerBirthday.bdayTemplateLabel')}</Label>
          <Textarea
            value={bdayMsg}
            onChange={(e) => setBdayMsg(e.target.value)}
            rows={3}
            placeholder={t('ownerBirthday.bdayTemplatePlaceholder')}
          />
          <p className="text-[10px] text-muted-foreground mt-1">
            {t('ownerBirthday.templateVars')} <code>{'{name}'}</code>, <code>{'{restaurant}'}</code>, <code>{'{reward}'}</code>
          </p>
        </div>
        <div>
          <Label className="text-sm">{t('ownerBirthday.annivTemplateLabel')}</Label>
          <Textarea
            value={annivMsg}
            onChange={(e) => setAnnivMsg(e.target.value)}
            rows={3}
            placeholder={t('ownerBirthday.annivTemplatePlaceholder')}
          />
        </div>

        <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full md:w-auto">
          {save.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
          {t('ownerBirthday.saveBtn')}
        </Button>
      </Card>

      <Card className="p-4">
        <h3 className="font-bold mb-3 flex items-center gap-2">{t('ownerBirthday.todayHeading', { count: todayGreetings?.length || 0 })}</h3>
        {loadingToday ? (
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        ) : (todayGreetings || []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('ownerBirthday.todayEmpty')}</p>
        ) : (
          <div className="space-y-2">
            {todayGreetings!.map((g: any) => (
              <div key={g.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/40">
                <div className="text-2xl">{g.occasion === 'birthday' ? '🎂' : '💐'}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm">{g.customer_name || g.customer_phone}</p>
                  <p className="text-xs text-muted-foreground truncate">{g.message_text}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => sendWA(g.customer_phone, g.message_text)}>
                  <MessageCircle className="w-4 h-4 mr-1" /> {t('ownerBirthday.whatsappBtn')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h3 className="font-bold mb-3">{t('ownerBirthday.upcomingHeading')}</h3>
        {!upcoming ? (
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        ) : upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('ownerBirthday.upcomingEmpty')}</p>
        ) : (
          <div className="space-y-2">
            {upcoming.map((u, i) => (
              <div key={i} className="flex items-center gap-3 p-2 rounded-lg border border-border">
                <div className="text-xl">{u.occasion === 'birthday' ? '🎂' : '💐'}</div>
                <div className="flex-1">
                  <p className="text-sm font-semibold">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.phone}</p>
                </div>
                <div className="text-xs font-bold" style={{ color: u.days === 0 ? '#dc2626' : 'inherit' }}>
                  {u.days === 0 ? t('ownerBirthday.today') : t('ownerBirthday.daysAway', { count: u.days })}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default BirthdayClub;
