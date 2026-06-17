ALTER TABLE public.combo_deal_items
  ADD CONSTRAINT combo_deal_items_menu_item_id_fkey
  FOREIGN KEY (menu_item_id) REFERENCES public.menu_items(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_combo_deal_items_menu_item_id ON public.combo_deal_items(menu_item_id);
CREATE INDEX IF NOT EXISTS idx_combo_deal_items_combo_id ON public.combo_deal_items(combo_id);