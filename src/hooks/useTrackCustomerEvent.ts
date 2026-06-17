import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getCustomerAccount } from '@/lib/customerAccount';

export type TrackEventInput = {
  event_type: 'view' | 'click' | 'add_to_cart' | 'purchase' | 'skip' | 'search' | 'abandon';
  menu_item_id?: string;
  restaurant_id?: string;
  category?: string;
  cuisine?: string;
  dwell_seconds?: number;
  metadata?: Record<string, any>;
};

export function useTrackCustomerEvent() {
  return useCallback(async (input: TrackEventInput) => {
    const acc = getCustomerAccount();
    if (!acc?.phone) return;
    try {
      await supabase.rpc('track_customer_event', {
        _customer_phone: acc.phone,
        _event_type: input.event_type,
        _menu_item_id: input.menu_item_id,
        _restaurant_id: input.restaurant_id,
        _category: input.category,
        _cuisine: input.cuisine,
        _dwell_seconds: input.dwell_seconds,
        _metadata: input.metadata as any,
      });
    } catch (e) {
      // silent — tracking must never break UX
    }
  }, []);
}
