-- Customer feedback table for "সাহায্য ও ফিডব্যাক" / "কাস্টমার সাপোর্ট"
CREATE TABLE IF NOT EXISTS public.customer_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  name TEXT,
  email TEXT,
  phone TEXT,
  category TEXT NOT NULL DEFAULT 'feedback',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_feedback ENABLE ROW LEVEL SECURITY;

-- Anyone (even guest) can submit feedback
CREATE POLICY "Anyone can submit feedback"
ON public.customer_feedback FOR INSERT
WITH CHECK (true);

-- Logged-in users can see their own feedback
CREATE POLICY "Users can view their own feedback"
ON public.customer_feedback FOR SELECT
USING (auth.uid() IS NOT NULL AND user_id = auth.uid());

-- Admins can view all
CREATE POLICY "Admins can view all feedback"
ON public.customer_feedback FOR SELECT
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update feedback"
ON public.customer_feedback FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_customer_feedback_user ON public.customer_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_created ON public.customer_feedback(created_at DESC);