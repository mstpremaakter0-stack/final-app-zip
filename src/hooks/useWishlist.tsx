import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';

export function useWishlist() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['wishlist', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('customer_wishlists')
        .select('id, menu_item_id, restaurant_id, created_at, menu_items(id, name, name_bn, price, online_price, image, online_image, is_available), restaurants(id, name, slug)')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data || []) as Array<any>;
    },
  });
}

export function useWishlistIds() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['wishlist-ids', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('customer_wishlists')
        .select('menu_item_id')
        .eq('user_id', user!.id)
        .limit(500);
      if (error) throw error;
      return new Set<string>((data || []).map((r: any) => r.menu_item_id));
    },
  });
}

export function useToggleWishlist() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ menuItemId, restaurantId, currentlyOn }: { menuItemId: string; restaurantId: string; currentlyOn: boolean }) => {
      if (!user) throw new Error('Login required');
      if (currentlyOn) {
        const { error } = await (supabase as any)
          .from('customer_wishlists')
          .delete()
          .eq('user_id', user.id)
          .eq('menu_item_id', menuItemId);
        if (error) throw error;
        return { added: false };
      } else {
        const { error } = await (supabase as any)
          .from('customer_wishlists')
          .insert({ user_id: user.id, menu_item_id: menuItemId, restaurant_id: restaurantId });
        if (error) throw error;
        return { added: true };
      }
    },
    onSuccess: ({ added }) => {
      qc.invalidateQueries({ queryKey: ['wishlist'] });
      qc.invalidateQueries({ queryKey: ['wishlist-ids'] });
      toast.success(added ? '❤️ Wishlist এ যোগ হলো' : 'Wishlist থেকে সরানো হলো');
    },
    onError: (e: any) => toast.error(e.message || 'কাজ করেনি — login করুন'),
  });
}
