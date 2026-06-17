import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useServiceEnabled } from '@/hooks/useServiceKillSwitches';

export interface TodayGreeting {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_color: string | null;
  occasion: 'birthday' | 'anniversary';
  reward_text: string | null;
  message_text: string | null;
  in_app_seen: boolean;
}

export const useTodayGreetings = (phone: string | undefined) => {
  const enabled = useServiceEnabled('cron_birthday');
  return useQuery({
    queryKey: ['today-greetings', phone, enabled],
    enabled: enabled && !!phone,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_today_greetings', { _phone: phone! } as any);
      if (error) throw error;
      return (data || []) as TodayGreeting[];
    },
  });
};

export const useMarkGreetingSeen = (phone: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (greetingId: string) => {
      await supabase.rpc('mark_greeting_seen', { _greeting_id: greetingId } as any);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['today-greetings', phone] }),
  });
};

export const useUpdateWalletDates = () =>
  useMutation({
    mutationFn: async (input: { phone: string; dob?: string | null; anniversary?: string | null }) => {
      const { error } = await supabase.rpc('update_wallet_dates', {
        _phone: input.phone,
        _dob: input.dob || null,
        _anniversary: input.anniversary || null,
      } as any);
      if (error) throw error;
    },
  });
