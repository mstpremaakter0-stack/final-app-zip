import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { usePushNotifications } from '@/hooks/usePushNotifications';

const DISMISS_KEY = 'customer-push-prompt-dismissed';

export const EnableCustomerPush = () => {
  const { status, supported, subscribe, unsubscribe } = usePushNotifications();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });

  if (!supported) return null;
  if (status === 'subscribed') {
    return (
      <button
        type="button"
        onClick={unsubscribe}
        className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
      >
        <Bell className="w-3 h-3 text-primary" /> অর্ডার আপডেট notification চালু
      </button>
    );
  }
  if (status === 'denied') {
    return (
      <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
        <BellOff className="w-3 h-3" /> Notification blocked — ব্রাউজার সেটিংস থেকে চালু করুন
      </p>
    );
  }
  if (dismissed) return null;

  return (
    <Card className="p-3 border-primary/30 bg-primary/5 flex items-center gap-3">
      <Bell className="w-5 h-5 text-primary shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold">অর্ডার আপডেট পান</p>
        <p className="text-xs text-muted-foreground">প্রতিটি স্টেপে notification পেতে চালু করুন</p>
      </div>
      <Button size="sm" onClick={subscribe} disabled={status === 'loading'}>
        চালু করুন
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
