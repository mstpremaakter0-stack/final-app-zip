import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface PhonebookEntry {
  customer_name: string;
  customer_address: string;
  last_order_at: string;
  order_count: number;
}

/**
 * Lookup a phone number against past online_orders to auto-fill name + address.
 * Scoped to a single entry user when entryUserId is provided so each entry account
 * only sees its own customers.
 */
export function useCustomerPhonebook(entryUserId?: string) {
  const [loading, setLoading] = useState(false);

  const lookup = useCallback(
    async (rawPhone: string): Promise<PhonebookEntry | null> => {
      const phone = String(rawPhone || '').replace(/\D/g, '');
      if (phone.length < 10) return null;
      setLoading(true);
      try {
        let q = supabase
          .from('online_orders')
          .select('customer_name, customer_address, created_at')
          .ilike('customer_phone', `%${phone}%`)
          .order('created_at', { ascending: false })
          .limit(20);
        if (entryUserId) q = q.eq('entry_user_id', entryUserId);
        const { data } = await q;
        const rows = (data || []).filter((r: any) => r.customer_name && r.customer_address);
        if (rows.length === 0) return null;
        const top: any = rows[0];
        return {
          customer_name: top.customer_name,
          customer_address: top.customer_address,
          last_order_at: top.created_at,
          order_count: rows.length,
        };
      } finally {
        setLoading(false);
      }
    },
    [entryUserId],
  );

  return { lookup, loading };
}
