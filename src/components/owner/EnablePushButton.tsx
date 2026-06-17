import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePushNotifications } from '@/hooks/usePushNotifications';

const DISMISS_KEY = 'push-prompt-dismissed';

interface Props { restaurantId?: string }

export const EnablePushButton = ({ restaurantId }: Props) => {
  const { t } = useTranslation();
  const { status, supported, subscribe, unsubscribe } = usePushNotifications(restaurantId);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });

  if (!supported) return null;
  if (status === 'subscribed') {
    return (
      <button
        type="button"
        onClick={unsubscribe}
        className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-3"
        title={t('ownerComp.pushOnLabel')}
      >
        <Bell className="w-3 h-3 text-primary" /> {t('ownerComp.pushOnLabel')}
      </button>
    );
  }
  if (status === 'denied') {
    return (
      <p className="text-xs text-muted-foreground mb-3 inline-flex items-center gap-1">
        <BellOff className="w-3 h-3" /> {t('ownerComp.pushBlocked')}
      </p>
    );
  }
  if (dismissed) return null;

  return (
    <Card className="p-3 mb-4 border-primary/30 bg-primary/5 flex items-center gap-3">
      <Bell className="w-5 h-5 text-primary shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold">{t('ownerComp.pushPromptTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('ownerComp.pushPromptBody')}</p>
      </div>
      <Button
        size="sm"
        onClick={subscribe}
        disabled={status === 'loading'}
      >
        {t('ownerComp.pushEnable')}
      </Button>
      <button
        type="button"
        className="text-xs text-muted-foreground px-1"
        onClick={() => { try { localStorage.setItem(DISMISS_KEY, '1'); } catch {} setDismissed(true); }}
      >
        ✕
      </button>
    </Card>
  );
};
