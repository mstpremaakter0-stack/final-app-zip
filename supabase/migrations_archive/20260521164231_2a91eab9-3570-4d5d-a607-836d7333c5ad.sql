
CREATE TABLE IF NOT EXISTS public.entry_trusted_riders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_user_id uuid NOT NULL REFERENCES public.entry_users(id) ON DELETE CASCADE,
  rider_id uuid NOT NULL REFERENCES public.riders(id) ON DELETE CASCADE,
  note text,
  pinned_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entry_user_id, rider_id)
);

CREATE INDEX IF NOT EXISTS idx_entry_trusted_riders_user
  ON public.entry_trusted_riders (entry_user_id, pinned_at DESC);

ALTER TABLE public.entry_trusted_riders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Entry user reads own trusted riders"
  ON public.entry_trusted_riders FOR SELECT
  TO authenticated
  USING (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
    OR has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "Entry user inserts own trusted riders"
  ON public.entry_trusted_riders FOR INSERT
  TO authenticated
  WITH CHECK (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  );

CREATE POLICY "Entry user updates own trusted riders"
  ON public.entry_trusted_riders FOR UPDATE
  TO authenticated
  USING (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  )
  WITH CHECK (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  );

CREATE POLICY "Entry user deletes own trusted riders"
  ON public.entry_trusted_riders FOR DELETE
  TO authenticated
  USING (
    entry_user_id IN (SELECT id FROM public.entry_users WHERE user_id = auth.uid())
  );

CREATE POLICY "Admin manages all trusted riders"
  ON public.entry_trusted_riders
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));
