import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface CustomerAppSettings {
  id: number;
  senior_mode_enabled: boolean;
  show_images_enabled: boolean;
  cache_clear_enabled: boolean;
  wifi_autoupdate_enabled: boolean;
  network_diag_enabled: boolean;
  privacy_enabled: boolean;
  data_collection_enabled: boolean;
  third_party_enabled: boolean;
  general_enabled: boolean;
  about_enabled: boolean;
  hotline_enabled: boolean;
  app_version: string;
  hotline_phone: string;
  about_text: string;
  privacy_text: string;
  data_collection_text: string;
  third_party_text: string;
  general_text: string;
  senior_mode_label: string;
  senior_mode_sub: string;
  show_images_label: string;
  cache_clear_label: string;
  wifi_autoupdate_label: string;
  network_diag_label: string;
  privacy_label: string;
  data_collection_label: string;
  third_party_label: string;
  general_label: string;
  general_sub: string;
  about_label: string;
  hotline_label: string;
  privacy_icon: string;
  data_collection_icon: string;
  third_party_icon: string;
}

export const useCustomerAppSettings = () => {
  const q = useQuery({
    queryKey: ['customer-app-settings'],
    staleTime: 300_000,
    refetchInterval: () => (document.visibilityState === 'visible' ? 300_000 + Math.random() * 10_000 : false),
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<CustomerAppSettings | null> => {
      const { data, error } = await (supabase as any)
        .from('customer_app_settings')
        .select('id, senior_mode_enabled, show_images_enabled, cache_clear_enabled, wifi_autoupdate_enabled, network_diag_enabled, privacy_enabled, data_collection_enabled, third_party_enabled, general_enabled, about_enabled, hotline_enabled, app_version, hotline_phone, about_text, privacy_text, data_collection_text, third_party_text, general_text, senior_mode_label, senior_mode_sub, show_images_label, cache_clear_label, wifi_autoupdate_label, network_diag_label, privacy_label, data_collection_label, third_party_label, general_label, general_sub, about_label, hotline_label, updated_at, privacy_icon, data_collection_icon, third_party_icon')
        .eq('id', 1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  return q;
};

export const useUpdateCustomerAppSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<CustomerAppSettings>) => {
      const { error } = await (supabase as any)
        .from('customer_app_settings')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['customer-app-settings'] });
      toast({ title: 'সংরক্ষিত' });
    },
    onError: (e: any) => toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }),
  });
};
