-- Wishlist
CREATE TABLE public.customer_wishlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, menu_item_id)
);
CREATE INDEX idx_wishlist_user ON public.customer_wishlists(user_id, created_at DESC);
ALTER TABLE public.customer_wishlists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "wishlist_select_own" ON public.customer_wishlists FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "wishlist_insert_own" ON public.customer_wishlists FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "wishlist_delete_own" ON public.customer_wishlists FOR DELETE USING (auth.uid() = user_id);

-- Online order reviews
CREATE TABLE public.online_order_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  online_order_id uuid NOT NULL UNIQUE REFERENCES public.online_orders(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_oor_restaurant ON public.online_order_reviews(restaurant_id, created_at DESC);
CREATE INDEX idx_oor_user ON public.online_order_reviews(user_id);
ALTER TABLE public.online_order_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "oor_select_all" ON public.online_order_reviews FOR SELECT USING (true);
CREATE POLICY "oor_insert_own_delivered" ON public.online_order_reviews FOR INSERT WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.online_orders o
    WHERE o.id = online_order_id
      AND o.entry_user_id = auth.uid()
      AND o.status = 'delivered'
  )
);
CREATE POLICY "oor_update_own" ON public.online_order_reviews FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "oor_delete_own" ON public.online_order_reviews FOR DELETE USING (auth.uid() = user_id);