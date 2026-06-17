import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export type ExpenseCategory =
  | 'ingredients' | 'utilities' | 'rent' | 'salary'
  | 'equipment' | 'marketing' | 'maintenance' | 'other';

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  ingredients: 'বাজার / কাঁচামাল',
  utilities: 'বিদ্যুৎ / গ্যাস / পানি',
  rent: 'ভাড়া',
  salary: 'বেতন',
  equipment: 'সরঞ্জাম',
  marketing: 'মার্কেটিং',
  maintenance: 'মেরামত',
  other: 'অন্যান্য',
};

export interface Expense {
  id: string;
  restaurant_id: string;
  category: ExpenseCategory;
  amount: number;
  description: string | null;
  vendor: string | null;
  receipt_url: string | null;
  expense_date: string;
  created_at: string;
}

export const useExpenses = (restaurantId: string | undefined, startDate?: string, endDate?: string) => {
  return useQuery({
    queryKey: ['expenses', restaurantId, startDate, endDate],
    enabled: !!restaurantId,
    queryFn: async () => {
      let q = supabase.from('restaurant_expenses' as any).select('id, restaurant_id, category, amount, description, vendor, receipt_url, expense_date, created_by, created_at, updated_at').eq('restaurant_id', restaurantId!).order('expense_date', { ascending: false }).limit(1000);
      if (startDate) q = q.gte('expense_date', startDate);
      if (endDate) q = q.lte('expense_date', endDate);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as unknown as Expense[];
    },
  });
};

export const useAddExpense = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<Expense, 'id' | 'created_at'>) => {
      const { data, error } = await (supabase.from('restaurant_expenses' as any) as any)
        .insert(input).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['profit-loss'] });
      toast({ title: 'খরচ যোগ হয়েছে' });
    },
    onError: (e: any) => toast({ title: 'এরর', description: e.message, variant: 'destructive' }),
  });
};

export const useDeleteExpense = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('restaurant_expenses' as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['expenses'] });
      qc.invalidateQueries({ queryKey: ['profit-loss'] });
      toast({ title: 'খরচ মুছে ফেলা হয়েছে' });
    },
  });
};

export const useProfitLoss = (restaurantId: string | undefined, startDate: string, endDate: string) => {
  return useQuery({
    queryKey: ['profit-loss', restaurantId, startDate, endDate],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_profit_loss' as any, {
        _restaurant_id: restaurantId, _start_date: startDate, _end_date: endDate,
      });
      if (error) throw error;
      return data as any;
    },
  });
};
