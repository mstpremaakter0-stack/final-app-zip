import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

const urlBase64ToUint8Array = (base64String: string) => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i);
  return out;
};

type Status = 'unsupported' | 'denied' | 'default' | 'subscribed' | 'loading' | 'error';

export const usePushNotifications = (restaurantId?: string) => {
  const [status, setStatus] = useState<Status>('loading');

  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const refresh = useCallback(async () => {
    if (!supported) { setStatus('unsupported'); return; }
    if (Notification.permission === 'denied') { setStatus('denied'); return; }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setStatus(sub ? 'subscribed' : (Notification.permission as Status));
    } catch {
      setStatus('default');
    }
  }, [supported]);

  useEffect(() => { refresh(); }, [refresh]);

  const subscribe = useCallback(async () => {
    if (!supported) {
      toast({ title: 'এই ব্রাউজার সাপোর্ট করে না', variant: 'destructive' });
      return false;
    }
    setStatus('loading');
    try {
      // Fetch VAPID public key
      const { data: provider } = await supabase
        .from('notification_provider_settings')
        .select('vapid_public_key, enabled')
        .eq('provider_key', 'web_push')
        .maybeSingle();
      if (!provider?.vapid_public_key) {
        toast({ title: 'Push সেটআপ অসম্পূর্ণ', description: 'Admin VAPID key set করেননি।', variant: 'destructive' });
        setStatus('error');
        return false;
      }

      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setStatus(perm as Status);
        return false;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(provider.vapid_public_key),
        });
      }

      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Invalid subscription');
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in');

      const { error } = await supabase
        .from('push_subscriptions')
        .upsert(
          {
            user_id: user.id,
            restaurant_id: restaurantId ?? null,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
            user_agent: navigator.userAgent.slice(0, 200),
            last_used_at: new Date().toISOString(),
          },
          { onConflict: 'endpoint' },
        );
      if (error) throw error;

      setStatus('subscribed');
      toast({ title: '🔔 Push notification চালু হয়েছে' });
      return true;
    } catch (e: any) {
      console.error('[push] subscribe failed', e);
      toast({ title: 'চালু করা যায়নি', description: e?.message ?? '', variant: 'destructive' });
      setStatus('error');
      return false;
    }
  }, [supported, restaurantId]);

  const unsubscribe = useCallback(async () => {
    if (!supported) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        await sub.unsubscribe();
      }
      setStatus('default');
    } catch (e) {
      console.error('[push] unsubscribe failed', e);
    }
  }, [supported]);

  return { status, supported, subscribe, unsubscribe, refresh };
};
