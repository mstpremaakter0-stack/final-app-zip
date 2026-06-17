import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { isServiceEnabled } from '@/hooks/useServiceKillSwitches';

export type WAAudience = 'all_customers' | 'loyalty_members' | 'inactive_customers' | 'membership_holders';
export type WACampaignStatus = 'draft' | 'sending' | 'completed' | 'cancelled';

export interface WACampaign {
  id: string;
  restaurant_id: string;
  name: string;
  message_template: string;
  audience: WAAudience;
  recipients_count: number;
  sent_count: number;
  status: WACampaignStatus;
  created_at: string;
  completed_at: string | null;
  requested_count?: number;
  estimated_cost?: number;
  actual_sent_count?: number | null;
  actual_cost?: number | null;
  per_message_rate?: number;
  admin_note?: string | null;
  submitted_at?: string | null;
}

export interface WARecipient {
  id: string;
  campaign_id: string;
  customer_name: string | null;
  customer_phone: string;
  personalized_message: string;
  sent: boolean;
  sent_at: string | null;
}

export const useWACredits = (restaurantId: string | undefined) => {
  return useQuery({
    queryKey: ['wa-credits', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data } = await supabase
        .from('whatsapp_credits')
        .select('balance, total_purchased, total_sent')
        .eq('restaurant_id', restaurantId!)
        .maybeSingle();
      return data || { balance: 0, total_purchased: 0, total_sent: 0 };
    },
  });
};

export const useWAPerMessageRate = () => {
  return useQuery({
    queryKey: ['wa-per-message-rate'],
    queryFn: async () => {
      const { data } = await (supabase as any).rpc('get_platform_kv_public', { _key: 'wa_per_message_rate' });
      return Number(data ?? 1);
    },
  });
};

export const useWACampaigns = (restaurantId: string | undefined) => {
  return useQuery({
    queryKey: ['wa-campaigns', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_campaigns')
        .select('id,restaurant_id,name,message_template,audience,recipients_count,sent_count,status,created_at,completed_at,requested_count,estimated_cost,actual_sent_count,actual_cost,per_message_rate,admin_note,submitted_at')
        .eq('restaurant_id', restaurantId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as WACampaign[];
    },
  });
};

export const useWARecipients = (campaignId: string | undefined) => {
  return useQuery({
    queryKey: ['wa-recipients', campaignId],
    enabled: !!campaignId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_campaign_recipients')
        .select('id,campaign_id,customer_name,customer_phone,personalized_message,sent,sent_at')
        .eq('campaign_id', campaignId!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []) as WARecipient[];
    },
  });
};

export const useCreateWACampaign = (restaurantId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; message_template: string; audience: WAAudience }) => {
      if (!restaurantId) throw new Error('No restaurant');
      const { data, error } = await supabase
        .from('whatsapp_campaigns')
        .insert({ ...input, restaurant_id: restaurantId })
        .select()
        .single();
      if (error) throw error;
      return data as WACampaign;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-campaigns', restaurantId] });
    },
    onError: (e: any) => toast({ title: 'তৈরি করা গেলো না', description: e.message, variant: 'destructive' }),
  });
};

// Owner submits campaign for admin processing — holds estimated credits
export const useSubmitWACampaign = (restaurantId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { campaignId: string; requestedCount: number }) => {
      if (!isServiceEnabled('whatsapp_marketing', restaurantId)) {
        throw new Error('WhatsApp Marketing সাময়িকভাবে বন্ধ আছে');
      }
      const { data, error } = await (supabase.rpc as any)('submit_wa_campaign_for_admin', {
        _campaign_id: input.campaignId,
        _requested_count: input.requestedCount,
      });
      if (error) throw error;
      const result = data as any;
      if (result?.error) throw new Error(result.error);
      return result;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-campaigns', restaurantId] });
      qc.invalidateQueries({ queryKey: ['wa-credits', restaurantId] });
    },
    onError: (e: any) => {
      const msg = e.message === 'insufficient_credits' ? 'Credit কম! আগে কিনুন।'
        : e.message === 'no_recipients' ? 'এই audience-এ কোনো customer পাওয়া যায়নি।'
        : e.message === 'invalid_count' ? 'কতজনকে পাঠাবেন সঠিকভাবে দিন'
        : e.message === 'already_submitted' ? 'এটি ইতিমধ্যে submit হয়েছে'
        : e.message;
      toast({ title: 'Submit করা গেলো না', description: msg, variant: 'destructive' });
    },
  });
};

const useMarkWASent = (restaurantId: string | undefined, campaignId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (recipientId: string) => {
      const { data, error } = await supabase.rpc('mark_wa_recipient_sent', { _recipient_id: recipientId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-recipients', campaignId] });
      qc.invalidateQueries({ queryKey: ['wa-campaigns', restaurantId] });
    },
  });
};

// Admin hooks
export const useAdminWACampaigns = () => {
  return useQuery({
    queryKey: ['admin-wa-campaigns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_campaigns')
        .select('id,restaurant_id,name,message_template,audience,recipients_count,sent_count,status,created_at,completed_at,requested_count,estimated_cost,actual_sent_count,actual_cost,per_message_rate,admin_note,submitted_at,restaurants(name)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data || []) as (WACampaign & { restaurants: { name: string } | null })[];
    },
  });
};

export const useAdminCompleteWACampaign = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { campaignId: string; actualSent: number; finalRate?: number; note?: string }) => {
      const { data, error } = await (supabase.rpc as any)('admin_complete_wa_campaign', {
        _campaign_id: input.campaignId,
        _actual_sent: input.actualSent,
        _final_rate: input.finalRate ?? null,
        _admin_note: input.note ?? null,
      });
      if (error) throw error;
      const result = data as any;
      if (result?.error) throw new Error(result.error);
      return result;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-wa-campaigns'] });
      qc.invalidateQueries({ queryKey: ['wa-campaigns'] });
    },
    onError: (e: any) => toast({ title: 'Complete করা গেলো না', description: e.message, variant: 'destructive' }),
  });
};

export const useAdminCancelWACampaign = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { campaignId: string; reason?: string }) => {
      const { data, error } = await (supabase.rpc as any)('admin_cancel_wa_campaign', {
        _campaign_id: input.campaignId,
        _reason: input.reason ?? null,
      });
      if (error) throw error;
      const result = data as any;
      if (result?.error) throw new Error(result.error);
      return result;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-wa-campaigns'] });
      qc.invalidateQueries({ queryKey: ['wa-campaigns'] });
    },
    onError: (e: any) => toast({ title: 'Cancel করা গেলো না', description: e.message, variant: 'destructive' }),
  });
};

export const useUpdateWARate = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (newRate: number) => {
      const { error } = await (supabase as any)
        .from('platform_settings_kv')
        .upsert({ key: 'wa_per_message_rate', value: String(newRate), updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-per-message-rate'] });
      toast({ title: '✅ Rate update হয়েছে' });
    },
    onError: (e: any) => toast({ title: 'Rate update fail', description: e.message, variant: 'destructive' }),
  });
};
