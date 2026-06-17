import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

export type FeatureRow = {
  feature_key: string;
  label: string;
  description: string | null;
  free_enabled: boolean;
  pro_enabled: boolean;
  platinum_enabled: boolean;
  credit_enabled: boolean;
  sort_order: number;
};

export type ColumnKey = "free" | "pro" | "platinum" | "credit";

export const useFeatureMatrix = () => {
  return useQuery({
    queryKey: ["feature_matrix"],
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    queryFn: async (): Promise<FeatureRow[]> => {
      const { data, error } = await (supabase as any)
        .from("tier_feature_matrix")
        .select("feature_key,label,description,free_enabled,pro_enabled,platinum_enabled,credit_enabled,sort_order")
        .order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });
};

export const useSetMatrixCell = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { feature: string; column: ColumnKey; enabled: boolean }) => {
      const { data, error } = await (supabase as any).rpc("set_matrix_feature", {
        _feature: args.feature,
        _column: args.column,
        _enabled: args.enabled,
      });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error ?? "Failed");
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["feature_matrix"] });
      qc.invalidateQueries({ queryKey: ["restaurant-tier"] });
      void qc.refetchQueries({ queryKey: ["restaurant-tier"], type: "active" });
      toast({ title: "Updated" });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });
};

export const useRestaurantOverrides = (restaurantId?: string) => {
  return useQuery({
    queryKey: ["feature_overrides", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("restaurant_feature_overrides")
        .select("feature_key, enabled")
        .eq("restaurant_id", restaurantId);
      if (error) throw error;
      const map: Record<string, boolean> = {};
      (data ?? []).forEach((r: any) => { map[r.feature_key] = r.enabled; });
      return map;
    },
  });
};

export const useSetOverride = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { restaurantId: string; feature: string; enabled: boolean | null }) => {
      const fn = args.enabled === null ? "clear_feature_override" : "set_feature_override";
      const body: any = { _restaurant_id: args.restaurantId, _feature: args.feature };
      if (args.enabled !== null) body._enabled = args.enabled;
      const { data, error } = await (supabase as any).rpc(fn, body);
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error ?? "Failed");
      return data;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["feature_overrides", vars.restaurantId] });
      qc.invalidateQueries({ queryKey: ["restaurant-tier", vars.restaurantId] });
      void qc.refetchQueries({ queryKey: ["restaurant-tier", vars.restaurantId], type: "active" });
      toast({ title: "Updated" });
    },
    onError: (e: any) => toast({ title: "Failed", description: e.message, variant: "destructive" }),
  });
};
