import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantSpins } from '@/hooks/useSpinResults';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { maskPhone } from '@/lib/phoneMask';
import { Trophy, Clock, CheckCircle2, Sparkles } from 'lucide-react';

const OwnerSpins = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: spins = [] } = useRestaurantSpins(restaurant?.id);
  const qc = useQueryClient();
  const [winRate, setWinRate] = useState<string>('');
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [autoVerify, setAutoVerify] = useState<boolean | null>(null);
  const [winnersVisible, setWinnersVisible] = useState(10);

  const currentRate = winRate || String(restaurant?.spin_win_rate ?? 1.5);
  const currentEnabled = enabled ?? restaurant?.spin_enabled ?? true;
  const currentAutoVerify = autoVerify ?? (restaurant as any)?.spin_auto_verify ?? true;

  const stats = {
    total: spins.length,
    winners: spins.filter((s) => ['won','pending_verify','verified','redeemed'].includes(s.status)).length,
    pending: spins.filter((s) => s.status === 'pending_verify').length,
    verified: spins.filter((s) => ['verified','redeemed'].includes(s.status)).length,
  };

  // Fetch table numbers for winner orders
  const winnerOrderIds = spins.filter((s) => s.status !== 'lost' && s.order_id).map((s) => s.order_id!);
  const { data: orderTableMap = {} } = useQuery({
    queryKey: ['spin-order-tables', winnerOrderIds.join(',')],
    enabled: winnerOrderIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from('orders').select('id, table_number').in('id', winnerOrderIds);
      return Object.fromEntries((data || []).map((o) => [o.id, o.table_number]));
    },
  });

  const saveSettings = async () => {
    if (!restaurant) return;
    const rate = parseFloat(currentRate);
    if (isNaN(rate) || rate < 0 || rate > 100) return toast({ title: t('ownerSpins.invalidRate'), variant: 'destructive' });
    const { error } = await supabase.from('restaurants')
      .update({ spin_win_rate: rate, spin_enabled: currentEnabled, spin_auto_verify: currentAutoVerify } as any)
      .eq('id', restaurant.id);
    if (error) return toast({ title: t('ownerSpins.saveFailed'), description: error.message, variant: 'destructive' });
    toast({ title: t('ownerSpins.settingsSaved') });
    setWinRate(''); setEnabled(null); setAutoVerify(null);
    await qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
  };

  const markRedeemed = async (id: string) => {
    const { error } = await supabase.from('spin_results').update({ status: 'redeemed', redeemed_at: new Date().toISOString() }).eq('id', id);
    if (error) return toast({ title: t('ownerSpins.failed'), description: error.message, variant: 'destructive' });
    toast({ title: t('ownerSpins.redeemed') });
    qc.invalidateQueries({ queryKey: ['spin-results', restaurant?.id] });
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <h2 className="text-2xl font-extrabold mb-6">{t('ownerSpins.title')}</h2>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Card className="p-4">
          <Sparkles className="w-5 h-5 text-primary mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerSpins.totalSpins')}</p>
          <p className="text-2xl font-bold">{stats.total}</p>
        </Card>
        <Card className="p-4">
          <Trophy className="w-5 h-5 text-primary mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerSpins.winners')}</p>
          <p className="text-2xl font-bold">{stats.winners}</p>
        </Card>
        <Card className="p-4">
          <Clock className="w-5 h-5 text-primary mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerSpins.pendingVerify')}</p>
          <p className="text-2xl font-bold">{stats.pending}</p>
        </Card>
        <Card className="p-4">
          <CheckCircle2 className="w-5 h-5 text-primary mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerSpins.verified')}</p>
          <p className="text-2xl font-bold">{stats.verified}</p>
        </Card>
      </div>

      <Card className="p-5 mb-6">
        <h3 className="font-bold mb-4">{t('ownerSpins.settings')}</h3>
        <div className="flex items-center gap-4 mb-4">
          <Switch checked={currentEnabled} onCheckedChange={(v) => setEnabled(v)} />
          <span className="text-sm">{t('ownerSpins.spinEnabled')}</span>
        </div>
        <div className="flex items-start gap-4 mb-4 p-3 rounded-lg bg-primary/5 border border-primary/20">
          <Switch checked={currentAutoVerify} onCheckedChange={(v) => setAutoVerify(v)} />
          <div className="flex-1">
            <p className="text-sm font-semibold">{t('ownerSpins.autoVerifyTitle')}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('ownerSpins.autoVerifyDesc')}
            </p>
          </div>
        </div>
        <label className="block text-sm">
          <span className="font-medium">{t('ownerSpins.winRate')}</span>
          <input
            type="number" min={0} max={100} step={0.1}
            value={currentRate}
            onChange={(e) => setWinRate(e.target.value)}
            className="mt-1 w-32 px-3 py-2 bg-muted rounded-lg text-sm"
          />
          <p className="text-xs text-muted-foreground mt-1">{t('ownerSpins.winRateHint')}</p>
        </label>
        <Button onClick={saveSettings} className="mt-4">{t('ownerSpins.save')}</Button>
      </Card>

      <Card className="p-5">
        <h3 className="font-bold mb-3">{t('ownerSpins.recentWinners')}</h3>
        <p className="text-xs text-muted-foreground mb-3">{t('ownerSpins.winnersHint')}</p>
        <div className="space-y-2 text-sm">
          {(() => {
            const winners = spins.filter((s) => s.status !== 'lost');
            return (<>
              {winners.slice(0, winnersVisible).map((s) => {
                const tableNum = s.order_id ? orderTableMap[s.order_id] : null;
                return (
                <div key={s.id} className="flex items-center justify-between gap-3 p-3 bg-muted rounded-lg">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">🎁 {s.prize_label}</p>
                    <p className="text-xs text-muted-foreground">
                      {tableNum ? `${t('ownerSpins.table')} ${tableNum} · ` : ''}📱 {maskPhone(s.customer_phone)} · {new Date(s.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full ${
                    s.status === 'verified' ? 'bg-green-100 text-green-700' :
                    s.status === 'pending_verify' ? 'bg-orange-100 text-orange-700' :
                    s.status === 'redeemed' ? 'bg-secondary text-secondary-foreground' :
                    s.status === 'rejected' ? 'bg-destructive/20 text-destructive' :
                    'bg-card border border-border'
                  }`}>{s.status}</span>
                  {s.status === 'verified' && (
                    <Button size="sm" variant="outline" onClick={() => markRedeemed(s.id)}>{t('ownerSpins.markRedeemed')}</Button>
                  )}
                </div>
              );
              })}
              {winners.length > winnersVisible && (
                <div className="pt-2 flex justify-center">
                  <Button variant="outline" size="sm" onClick={() => setWinnersVisible((v) => v + 10)}>
                    {t('common.seeMore')} ({winners.length - winnersVisible})
                  </Button>
                </div>
              )}
              {winnersVisible > 10 && winners.length <= winnersVisible && (
                <div className="pt-2 flex justify-center">
                  <Button variant="ghost" size="sm" onClick={() => setWinnersVisible(10)}>
                    {t('common.seeLess')}
                  </Button>
                </div>
              )}
            </>);
          })()}
          {spins.length === 0 && <p className="text-muted-foreground text-center py-6">{t('ownerSpins.noSpins')}</p>}
        </div>
      </Card>
    </div>
  );
};

import { FeatureGate } from '@/components/FeatureGate';
export { OwnerSpins as OwnerSpinsInner };
const OwnerSpinsGated = () => {
  const { t } = useTranslation();
  return (
    <FeatureGate feature="spin" blockEntirePage title={t('ownerSpins.gateTitle')}>
      <OwnerSpins />
    </FeatureGate>
  );
};

export default OwnerSpinsGated;
