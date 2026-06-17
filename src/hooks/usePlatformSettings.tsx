import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

export interface PlatformSettings {
  id: number;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  currency_symbol: string;
  currency_code: string;
  tax_percent: number;
  force_logout_at: string | null;
  app_name: string | null;
  app_tagline: string | null;
  min_order_amount: number;
  order_cancel_window_minutes: number;
  refund_policy_text: string | null;
  terms_text: string | null;
  support_phone: string | null;
  support_email: string | null;
  gift_card_tagline: string | null;
  online_min_delivery_fee: number;
}

export const usePlatformSettings = () =>
  useQuery({
    queryKey: ["platform-settings"],
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    queryFn: async (): Promise<PlatformSettings | null> => {
      // Reads via SECURITY DEFINER RPC that strips secret fields
      // (rider_api_key, fb_capi_access_token, bkash_* credentials).
      const { data, error } = await (supabase as any).rpc("get_platform_settings_public");
      if (error) throw error;
      return data as any;
    },
  });

export const useUpdatePlatformSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<PlatformSettings>) => {
      const { error } = await supabase
        .from("platform_settings")
        .update({ ...patch, updated_at: new Date().toISOString() } as any)
        .eq("id", 1);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      toast({ title: "Saved" });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });
};
