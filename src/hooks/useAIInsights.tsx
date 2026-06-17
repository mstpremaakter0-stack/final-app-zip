import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { isServiceEnabled } from '@/hooks/useServiceKillSwitches';

export interface AIInsight {
  icon: 'stock' | 'staff' | 'menu' | 'trend' | 'warning';
  title: string;
  detail: string;
}

export interface AIInsightsResponse {
  summary: string;
  insights: AIInsight[];
  generated_at: string;
  data_points: { items: number; expenses: number; days: number };
}

export const useGenerateAIInsights = () => {
  return useMutation({
    mutationFn: async ({ restaurantId, days = 30 }: { restaurantId: string; days?: number }) => {
      if (!isServiceEnabled('ai_stock_insights', restaurantId)) {
        throw new Error('AI Stock Insights সাময়িকভাবে বন্ধ আছে');
      }
      const { data, error } = await supabase.functions.invoke('ai-stock-insights', {
        body: { restaurant_id: restaurantId, days },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as AIInsightsResponse;
    },
    onError: (e: any) => {
      toast({ title: 'AI Insight ব্যর্থ', description: e.message || 'আবার চেষ্টা করুন', variant: 'destructive' });
    },
  });
};
