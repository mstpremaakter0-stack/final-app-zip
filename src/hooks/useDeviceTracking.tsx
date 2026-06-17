import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';

const FP_KEY = 'flavor_device_fp';

function getDeviceFingerprint(): string {
  let fp = localStorage.getItem(FP_KEY);
  if (!fp) {
    fp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(FP_KEY, fp);
  }
  return fp;
}

function detectPlatform(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Mac/i.test(ua)) return 'macOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Unknown';
}

function detectBrowser(): string {
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  return 'Browser';
}

/** Auto-registers/updates the current device whenever a user is logged in. */
export function useDeviceRegister() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    const register = async () => {
      try {
        const fingerprint = getDeviceFingerprint();
        const platform = detectPlatform();
        const browser = detectBrowser();
        const deviceName = `${platform} · ${browser}`;
        let ip: string | null = null;
        try {
          const r = await fetch('https://api.ipify.org?format=json');
          const j = await r.json();
          ip = j.ip || null;
        } catch {}

        if (cancelled) return;

        // Check if this device is already known for this user
        const { data: existing } = await (supabase as any)
          .from('user_devices')
          .select('id')
          .eq('user_id', user.id)
          .eq('device_fingerprint', fingerprint)
          .maybeSingle();

        const isNewDevice = !existing;

        await (supabase as any).from('user_devices').upsert(
          {
            user_id: user.id,
            device_fingerprint: fingerprint,
            device_name: deviceName,
            user_agent: navigator.userAgent.slice(0, 500),
            ip_address: ip,
            platform,
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,device_fingerprint' }
        );

        if (isNewDevice) {
          // Only alert if user already had other devices (i.e. not first-ever login)
          const { count } = await (supabase as any)
            .from('user_devices')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.id);
          if ((count ?? 0) > 1) {
            const alertKey = `flavor_new_device_alerted_${fingerprint}`;
            if (!localStorage.getItem(alertKey)) {
              localStorage.setItem(alertKey, '1');
              toast.warning('নতুন Device থেকে Login!', {
                description: `${deviceName}${ip ? ` · ${ip}` : ''} — আপনি না হলে password বদলান।`,
                duration: 10000,
              });
            }
          }
        }
      } catch {
        /* silent */
      }
    };

    register();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);
}

export function useMyDevices() {
  return useQuery({
    queryKey: ['my-devices'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('user_devices')
        .select('*')
        .order('last_seen_at', { ascending: false });
      if (error) throw error;
      return (data || []) as Array<{
        id: string;
        device_fingerprint: string;
        device_name: string | null;
        user_agent: string | null;
        ip_address: string | null;
        platform: string | null;
        first_seen_at: string;
        last_seen_at: string;
      }>;
    },
  });
}

export function useRemoveDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('user_devices').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-devices'] }),
  });
}

export function getCurrentDeviceFingerprint() {
  return getDeviceFingerprint();
}
