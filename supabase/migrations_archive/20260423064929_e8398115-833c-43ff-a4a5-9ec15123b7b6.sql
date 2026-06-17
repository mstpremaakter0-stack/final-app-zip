CREATE OR REPLACE FUNCTION public.set_updated_at_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TABLE public.support_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  owner_user_id uuid NOT NULL,
  owner_name text NOT NULL,
  owner_email text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','pending','closed')),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  owner_unread_count integer NOT NULL DEFAULT 0,
  admin_unread_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_conv_restaurant ON public.support_conversations(restaurant_id);
CREATE INDEX idx_support_conv_last_msg ON public.support_conversations(last_message_at DESC);
CREATE INDEX idx_support_conv_status ON public.support_conversations(status);

ALTER TABLE public.support_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view own conversations"
ON public.support_conversations FOR SELECT TO authenticated
USING (owns_restaurant(restaurant_id));

CREATE POLICY "Owner create own conversation"
ON public.support_conversations FOR INSERT TO authenticated
WITH CHECK (owns_restaurant(restaurant_id) AND owner_user_id = auth.uid());

CREATE POLICY "Owner update own conversation"
ON public.support_conversations FOR UPDATE TO authenticated
USING (owns_restaurant(restaurant_id))
WITH CHECK (owns_restaurant(restaurant_id));

CREATE POLICY "Admins manage all conversations"
ON public.support_conversations FOR ALL TO authenticated
USING (is_admin_or_super_admin(auth.uid()))
WITH CHECK (is_admin_or_super_admin(auth.uid()));

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.support_conversations(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('owner','admin')),
  sender_user_id uuid NOT NULL,
  sender_name text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_msg_conv ON public.support_messages(conversation_id, created_at);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner view own messages"
ON public.support_messages FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.support_conversations c
  WHERE c.id = support_messages.conversation_id AND owns_restaurant(c.restaurant_id)
));

CREATE POLICY "Owner send own messages"
ON public.support_messages FOR INSERT TO authenticated
WITH CHECK (
  sender_role = 'owner'
  AND sender_user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.support_conversations c
    WHERE c.id = conversation_id AND owns_restaurant(c.restaurant_id)
  )
);

CREATE POLICY "Admins view all messages"
ON public.support_messages FOR SELECT TO authenticated
USING (is_admin_or_super_admin(auth.uid()));

CREATE POLICY "Admins send messages"
ON public.support_messages FOR INSERT TO authenticated
WITH CHECK (
  sender_role = 'admin'
  AND sender_user_id = auth.uid()
  AND is_admin_or_super_admin(auth.uid())
);

CREATE OR REPLACE FUNCTION public.support_message_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.support_conversations
  SET
    last_message_at = NEW.created_at,
    updated_at = now(),
    status = CASE WHEN status = 'closed' THEN 'open' ELSE status END,
    owner_unread_count = CASE WHEN NEW.sender_role = 'admin' THEN owner_unread_count + 1 ELSE owner_unread_count END,
    admin_unread_count = CASE WHEN NEW.sender_role = 'owner' THEN admin_unread_count + 1 ELSE admin_unread_count END
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_support_message_after_insert
AFTER INSERT ON public.support_messages
FOR EACH ROW EXECUTE FUNCTION public.support_message_after_insert();

CREATE TRIGGER trg_support_conv_updated_at
BEFORE UPDATE ON public.support_conversations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_timestamp();

ALTER PUBLICATION supabase_realtime ADD TABLE public.support_conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
ALTER TABLE public.support_conversations REPLICA IDENTITY FULL;
ALTER TABLE public.support_messages REPLICA IDENTITY FULL;