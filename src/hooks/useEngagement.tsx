import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

const sb = supabase as any;

const normalizeEngagementPhone = (phone: string) => phone.replace(/[^0-9+]/g, '').trim();

export const recordReferralSignup = async (code: string | null, refereePhone: string | null) => {
  const cleanCode = (code || '').trim().toUpperCase();
  const cleanPhone = normalizeEngagementPhone(refereePhone || '');
  if (!cleanCode || !cleanPhone) return;
  const { error } = await sb.rpc('record_referral_signup', { _code: cleanCode, _referee_phone: cleanPhone });
  if (error) throw error;
};

export const markReferralConverted = async (refereePhone: string | null) => {
  const cleanPhone = normalizeEngagementPhone(refereePhone || '');
  if (!cleanPhone) return;
  const { error } = await sb.rpc('mark_referral_converted', { _referee_phone: cleanPhone });
  if (error) throw error;
};

export interface EngagementSettings {
  id: number;
  referral_enabled: boolean;
  referral_referrer_bonus: number;
  referral_referee_bonus: number;
  referral_min_order: number;
  referral_label: string;
  referral_description: string;
  donation_enabled: boolean;
  donation_quick_amounts: number[];
  donation_label: string;
  donation_description: string;
  donation_bkash_number: string;
  green_enabled: boolean;
  green_points_per_skip: number;
  green_points_to_bdt: number;
  green_label: string;
  green_description: string;
  member_offers_enabled: boolean;
  member_offers_label: string;
  member_offers_description: string;
  registration_enabled: boolean;
  registration_label: string;
  registration_description: string;
  rider_enabled: boolean;
  rider_label: string;
  rider_description: string;
  partner_enabled: boolean;
  partner_label: string;
  partner_description: string;
}

export const useEngagementSettings = () => {
  const q = useQuery({
    queryKey: ['engagement-settings'],
    // Phase 1b: 5 min polling — settings change rarely
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000 + Math.floor(Math.random() * 5_000),
    refetchIntervalInBackground: false,
    queryFn: async (): Promise<EngagementSettings | null> => {
      const { data, error } = await sb.from('platform_engagement_settings').select('id, referral_enabled, referral_referrer_bonus, referral_referee_bonus, referral_min_order, referral_label, referral_description, donation_enabled, donation_quick_amounts, donation_label, donation_description, donation_bkash_number, green_enabled, green_points_per_skip, green_label, green_description, member_offers_enabled, member_offers_label, member_offers_description, registration_enabled, registration_label, registration_description, rider_enabled, rider_label, rider_description, partner_enabled, partner_label, partner_description, updated_at, green_points_to_bdt').eq('id', 1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  return q;
};

export const useUpdateEngagementSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<EngagementSettings>) => {
      const { error } = await sb.from('platform_engagement_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['engagement-settings'] }); toast({ title: 'সংরক্ষিত' }); },
    onError: (e: any) => toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }),
  });
};

// Generic application list hooks (admin) — always fetch fresh on mount so new
// submissions appear immediately without waiting for the global 15-min staleTime.
const adminListHook = (table: string, key: string) => () => {
  const q = useQuery({
    queryKey: [key],
    staleTime: 0,           // always refetch — admin needs live data
    refetchOnMount: 'always',
    refetchInterval: 30_000, // background poll every 30 s
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await sb.from(table).select('*').order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return data || [];
    },
  });
  return q;
};

export const useRestaurantApplications = adminListHook('restaurant_applications', 'restaurant-applications');
export const useRiderApplications = adminListHook('rider_applications', 'rider-applications');
export const usePartnerApplications = adminListHook('partner_applications', 'partner-applications');
export const useDonations = adminListHook('donations', 'donations');
export const useGreenActionsAdmin = adminListHook('green_actions', 'green-actions-admin');

const adminUpdateHook = (table: string, key: string) => () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: any }) => {
      const { error } = await sb.from(table).update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: [key] }); toast({ title: 'আপডেট হয়েছে' }); },
    onError: (e: any) => toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }),
  });
};

export const useUpdateRestaurantApp = adminUpdateHook('restaurant_applications', 'restaurant-applications');
export const useUpdateRiderApp = adminUpdateHook('rider_applications', 'rider-applications');
export const useUpdatePartnerApp = adminUpdateHook('partner_applications', 'partner-applications');
export const useUpdateDonation = adminUpdateHook('donations', 'donations');

// Member offers — Phase 1b: 60s polling
export const useMemberOffersAdmin = () => {
  const q = useQuery({
    queryKey: ['member-offers-admin'],
    refetchInterval: 60_000 + Math.floor(Math.random() * 5_000),
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await sb.from('member_offers').select('id, title, description, discount_percent, min_order, valid_from, valid_until, active, image_url, created_at, updated_at').order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return data || [];
    },
  });
  return q;
};

export const useMemberOffersPublic = () =>
  useQuery({
    queryKey: ['member-offers-public'],
    queryFn: async () => {
      const { data, error } = await sb.from('member_offers').select('id, title, description, discount_percent, min_order, valid_from, valid_until, active, image_url, created_at, updated_at').eq('active', true).order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

export const useUpsertMemberOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (offer: any) => {
      if (offer.id) {
        const { error } = await sb.from('member_offers').update({ ...offer, updated_at: new Date().toISOString() }).eq('id', offer.id);
        if (error) throw error;
      } else {
        const { error } = await sb.from('member_offers').insert(offer);
        if (error) throw error;
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['member-offers-admin'] }); toast({ title: 'সংরক্ষিত' }); },
    onError: (e: any) => toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }),
  });
};

export const useDeleteMemberOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb.from('member_offers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['member-offers-admin'] }); toast({ title: 'মুছে ফেলা হয়েছে' }); },
  });
};

// Referrals (public)
const genCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();

export const useMyReferralCode = (phone: string | null) =>
  useQuery({
    queryKey: ['referral-code', normalizeEngagementPhone(phone || '')],
    enabled: !!phone,
    queryFn: async () => {
      if (!phone) return null;
      const cleanPhone = normalizeEngagementPhone(phone);
      // Tables are private now — lookups go through SECURITY DEFINER RPCs.
      const { data: existing } = await (sb as any).rpc('referral_code_for_phone', { _phone: cleanPhone });
      if (existing) return existing;
      let code = genCode();
      for (let i = 0; i < 5; i++) {
        const { error } = await sb.from('referral_codes').insert({ phone: cleanPhone, code });
        if (!error) break;
        code = genCode();
      }
      const { data } = await (sb as any).rpc('referral_code_for_phone', { _phone: cleanPhone });
      return data;
    },
  });

export const useMyReferrals = (phone: string | null) => {
  const cleanPhone = normalizeEngagementPhone(phone || '');
  const q = useQuery({
    queryKey: ['my-referrals', cleanPhone],
    enabled: !!cleanPhone,
    refetchInterval: cleanPhone ? 60_000 + Math.floor(Math.random() * 5_000) : false,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await (sb as any).rpc('referrals_for_phone', { _phone: cleanPhone });
      if (error) throw error;
      return data || [];
    },
  });
  return q;
};

export const useAllReferrals = () =>
  useQuery({
    queryKey: ['all-referrals'],
    queryFn: async () => {
      const { data, error } = await sb.from('referrals').select('id, referrer_phone, referee_phone, code, status, reward_issued_at, created_at').order('created_at', { ascending: false }).limit(1000);
      if (error) throw error;
      return data || [];
    },
  });

export const useCreateGreenAction = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { phone: string; order_id?: string | null; action_type: string; points_awarded: number }) => {
      const cleanPhone = normalizeEngagementPhone(payload.phone);
      const { error } = await sb.from('green_actions').insert({ ...payload, phone: cleanPhone });
      if (error) throw error;
      return cleanPhone;
    },
    onSuccess: (phone) => qc.invalidateQueries({ queryKey: ['green-actions', phone] }),
  });
};

// Submit hooks (public)
export const useSubmitApplication = (table: string) =>
  useMutation({
    mutationFn: async (payload: any) => {
      const { error } = await sb.from(table).insert(payload);
      if (error) throw error;
    },
    onSuccess: () => toast({ title: 'আবেদন গ্রহণ করা হয়েছে', description: '৪৮ ঘণ্টার মধ্যে যোগাযোগ করা হবে' }),
    onError: (e: any) => toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }),
  });

// Green actions — Phase 1b: 60s polling
export const useMyGreenActions = (phone: string | null) => {
  const cleanPhone = normalizeEngagementPhone(phone || '');
  const q = useQuery({
    queryKey: ['green-actions', cleanPhone],
    enabled: !!cleanPhone,
    refetchInterval: cleanPhone ? 60_000 + Math.floor(Math.random() * 5_000) : false,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await (sb as any).rpc('green_actions_for_phone', { _phone: cleanPhone });
      if (error) throw error;
      return data || [];
    },
  });
  return q;
};

// Available (un-redeemed) green points + BDT equivalent for a customer phone
export const useMyGreenBalance = (phone: string | null) => {
  const cleanPhone = normalizeEngagementPhone(phone || '');
  return useQuery({
    queryKey: ['green-balance', cleanPhone],
    enabled: !!cleanPhone,
    staleTime: 30_000,
    queryFn: async () => {
      if (!cleanPhone) return { points: 0, bdt: 0, rate: 1 };
      const [{ data: pts }, { data: cfg }] = await Promise.all([
        (sb as any).rpc('green_points_balance_for_phone', { _phone: cleanPhone }),
        sb.from('platform_engagement_settings').select('green_points_to_bdt').eq('id', 1).maybeSingle(),
      ]);
      const points = Number(pts || 0);
      const rate = Number(cfg?.green_points_to_bdt ?? 1);
      return { points, bdt: Math.floor(points * rate), rate };
    },
  });
};

export const redeemGreenPoints = async (phone: string, maxBdt: number, orderCode: string) => {
  const cleanPhone = normalizeEngagementPhone(phone);
  if (!cleanPhone || maxBdt <= 0) return 0;
  const { data, error } = await sb.rpc('redeem_green_points', { p_phone: cleanPhone, p_max_bdt: maxBdt, p_order: orderCode });
  if (error) throw error;
  return Number(data || 0);
};

export const redeemCheckinBalance = async (deviceId: string, amount: number) => {
  if (!deviceId || amount <= 0) return 0;
  const { data, error } = await sb.rpc('redeem_checkin_balance', { p_device_id: deviceId, p_amount: amount });
  if (error) throw error;
  return Number(data || 0);
};

