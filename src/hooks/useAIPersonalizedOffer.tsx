import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useServiceEnabled } from '@/hooks/useServiceKillSwitches';

export interface AIPersonalizedOffer {
  favorite_item: string;
  pair_item: string;
  discount_percent: number;
  message_bn: string;
  emoji: string;
}

interface OfferResponse {
  offer: AIPersonalizedOffer | null;
  source?: 'loyalty' | 'device' | 'popular';
  order_count?: number;
  reason?: string;
  error?: string;
}

export const useAIPersonalizedOffer = (
  restaurantId: string | undefined,
  loyaltyPhone: string | undefined,
  deviceId: string | undefined,
) => {
  const aiEnabled = useServiceEnabled('ai_personalized_offer', restaurantId);
  return useQuery({
    queryKey: ['ai-personalized-offer', restaurantId, loyaltyPhone || deviceId, aiEnabled],
    enabled: aiEnabled && !!restaurantId && !!(loyaltyPhone || deviceId),
    staleTime: 30 * 60 * 1000, // 30 min — avoid hammering AI
    gcTime: 60 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<OfferResponse> => {
      const { data, error } = await supabase.functions.invoke('ai-personalized-offer', {
        body: {
          restaurant_id: restaurantId,
          loyalty_phone: loyaltyPhone,
          device_id: deviceId,
        },
      });
      if (error) {
        console.warn('AI offer fetch failed', error);
        return { offer: null, error: error.message };
      }
      return data as OfferResponse;
    },
  });
};
