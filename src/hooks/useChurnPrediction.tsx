import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { isServiceEnabled } from '@/hooks/useServiceKillSwitches';

export interface ChurnCustomer {
  name: string;
  phone: string;
  visit_count: number;
  days_since_visit: number;
  favorite_items: string[];
  orders_count: number;
  ai_message: string;
  discount_percent: number;
}

export interface ChurnResponse {
  customers: ChurnCustomer[];
  generated_at: string;
}

export const useChurnPrediction = () => {
  return useMutation({
    mutationFn: async ({ restaurantId, inactiveDays = 15, limit = 20 }: { restaurantId: string; inactiveDays?: number; limit?: number }) => {
      if (!isServiceEnabled('ai_churn_predict', restaurantId)) {
        throw new Error('AI Churn Prediction সাময়িকভাবে বন্ধ আছে');
      }
      const { data, error } = await supabase.functions.invoke('ai-churn-predict', {
        body: { restaurant_id: restaurantId, inactive_days: inactiveDays, limit },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as ChurnResponse;
    },
    onError: (e: any) => {
      toast({ title: 'Churn analysis ব্যর্থ', description: e.message || 'আবার চেষ্টা করুন', variant: 'destructive' });
    },
  });
};
