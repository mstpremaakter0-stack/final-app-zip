import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Activity, CheckCircle2, AlertCircle, Volume2, VolumeX, Wifi, WifiOff, Users, Clock } from 'lucide-react';
import { useVoiceMute } from '@/hooks/useVoiceMute';
import { isVoiceUnlocked, unlockVoice, announceNewOrder } from '@/lib/banglaVoice';
import { Button } from '@/components/ui/button';

interface Props {
  restaurantId: string;
}

export const WorkflowHealthCard = ({ restaurantId }: Props) => {
  const { t } = useTranslation();
  const { muted } = useVoiceMute();
  const [voiceOn, setVoiceOn] = useState(isVoiceUnlocked());
  const [rtState, setRtState] = useState<'connecting' | 'live' | 'offline'>('connecting');

  // Poll voice state cheaply (no Supabase calls)
  useEffect(() => {
    const i = setInterval(() => setVoiceOn(isVoiceUnlocked()), 3000);
    return () => clearInterval(i);
  }, []);

  // Phase 1a: derive "live" from successful poll instead of a dedicated channel
  // rtState is updated inside the query below via onSuccess/error.

  // Last order received — single query, refetch every 30s. Doubles as connectivity probe.
  const { data: lastOrder, isError, isSuccess } = useQuery({
    queryKey: ['health-last-order', restaurantId],
    enabled: !!restaurantId,
    refetchInterval: 30000,
    queryFn: async () => {
      const [{ data: pos }, { data: online }] = await Promise.all([
        supabase
          .from('orders')
          .select('created_at')
          .eq('restaurant_id', restaurantId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        (supabase as any)
          .from('online_orders')
          .select('created_at')
          .eq('restaurant_id', restaurantId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const a = pos?.created_at ? new Date(pos.created_at).getTime() : 0;
      const b = online?.created_at ? new Date(online.created_at).getTime() : 0;
      const ts = Math.max(a, b);
      return ts ? { created_at: new Date(ts).toISOString() } : null;
    },
  });

  useEffect(() => {
    if (isSuccess) setRtState('live');
    else if (isError) setRtState('offline');
  }, [isSuccess, isError]);


  // Active staff count (last 12h check-in without checkout)
  const { data: onlineStaff = 0 } = useQuery({
    queryKey: ['health-online-staff', restaurantId],
    enabled: !!restaurantId,
    refetchInterval: 60000,
    queryFn: async () => {
      const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
      const { count } = await (supabase as any)
        .from('staff_attendance')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', restaurantId)
        .is('check_out_at', null)
        .gte('check_in_at', since);
      return count || 0;
    },
  });

  const minsAgo = lastOrder?.created_at
    ? Math.floor((Date.now() - new Date(lastOrder.created_at).getTime()) / 60000)
    : null;

  const lastOrderText = minsAgo === null
    ? t('ownerComp.noOrdersYet')
    : minsAgo < 1 ? t('ownerComp.justNow')
    : minsAgo < 60 ? t('ownerComp.minsAgo', { n: minsAgo })
    : minsAgo < 1440 ? t('ownerComp.hoursAgo', { n: Math.floor(minsAgo / 60) })
    : t('ownerComp.daysAgo', { n: Math.floor(minsAgo / 1440) });

  const allGood = rtState === 'live' && (voiceOn || muted) && !!lastOrder;

  const testSound = async () => {
    if (!voiceOn) {
      const ok = await unlockVoice();
      setVoiceOn(ok);
      if (!ok) return;
    }
    announceNewOrder(0, true);
  };

  return (
    <Card className="p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold flex items-center gap-2 text-sm">
          <Activity className="w-4 h-4 text-primary" />
          {t('ownerComp.workflowHealth')}
        </h3>
        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
          allGood ? 'bg-green-500/15 text-green-700 dark:text-green-400' : 'bg-orange-500/15 text-orange-700 dark:text-orange-400'
        }`}>
          {allGood ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
          {allGood ? t('ownerComp.allSystemsLive') : t('ownerComp.actionNeeded')}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5 md:gap-2 text-[10px] md:text-xs">
        <div className="bg-muted/50 rounded p-1.5 md:p-2 min-w-0">
          <div className="flex items-center gap-1 text-muted-foreground truncate">
            {rtState === 'live' ? <Wifi className="w-3 h-3 text-green-600 shrink-0" /> : <WifiOff className="w-3 h-3 text-destructive shrink-0" />}
            <span className="truncate">{t('ownerComp.realtime')}</span>
          </div>
          <p className="font-bold mt-0.5 truncate">
            {rtState === 'live' ? t('ownerComp.connected') : rtState === 'connecting' ? t('ownerComp.connecting') : t('ownerComp.offline')}
          </p>
        </div>

        <div className="bg-muted/50 rounded p-1.5 md:p-2 min-w-0">
          <div className="flex items-center gap-1 text-muted-foreground truncate">
            {muted ? <VolumeX className="w-3 h-3 text-destructive shrink-0" /> : voiceOn ? <Volume2 className="w-3 h-3 text-green-600 shrink-0" /> : <Volume2 className="w-3 h-3 text-orange-600 shrink-0" />}
            <span className="truncate">{t('ownerComp.voiceAlert')}</span>
          </div>
          <p className="font-bold mt-0.5 truncate">
            {muted ? t('ownerComp.muted') : voiceOn ? t('ownerComp.voiceActive') : t('ownerComp.tapToEnable')}
          </p>
        </div>

        <div className="bg-muted/50 rounded p-1.5 md:p-2 min-w-0">
          <div className="flex items-center gap-1 text-muted-foreground truncate">
            <Clock className="w-3 h-3 shrink-0" />
            <span className="truncate">{t('ownerComp.lastOrder')}</span>
          </div>
          <p className="font-bold mt-0.5 truncate">{lastOrderText}</p>
        </div>

        <div className="bg-muted/50 rounded p-1.5 md:p-2 min-w-0">
          <div className="flex items-center gap-1 text-muted-foreground truncate">
            <Users className="w-3 h-3 shrink-0" />
            <span className="truncate">{t('ownerComp.staffOnline')}</span>
          </div>
          <p className="font-bold mt-0.5 truncate">{onlineStaff}</p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end">
        <Button size="sm" variant="outline" onClick={testSound} className="gap-1.5 h-8 text-xs">
          <Volume2 className="w-3.5 h-3.5" /> {t('ownerComp.testSound')}
        </Button>
      </div>
    </Card>
  );
};
