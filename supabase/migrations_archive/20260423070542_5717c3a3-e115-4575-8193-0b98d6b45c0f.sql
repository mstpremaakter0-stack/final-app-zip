ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS support_auto_reply_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS support_auto_reply_message text NOT NULL DEFAULT 'ধন্যবাদ! আপনার message আমরা পেয়েছি। আমাদের team ২৪ ঘণ্টার মধ্যে reply করবে।';

CREATE OR REPLACE FUNCTION public.support_auto_reply_after_owner_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enabled boolean;
  v_message text;
  v_count integer;
BEGIN
  IF NEW.sender_role <> 'owner' THEN
    RETURN NEW;
  END IF;

  -- Only auto-reply on the FIRST owner message of a conversation (avoid spamming on every reply)
  SELECT COUNT(*) INTO v_count
  FROM public.support_messages
  WHERE conversation_id = NEW.conversation_id
    AND sender_role = 'owner';

  IF v_count <> 1 THEN
    RETURN NEW;
  END IF;

  SELECT support_auto_reply_enabled, support_auto_reply_message
    INTO v_enabled, v_message
  FROM public.platform_settings
  WHERE id = 1;

  IF COALESCE(v_enabled, false) = false OR COALESCE(btrim(v_message), '') = '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.support_messages (conversation_id, sender_role, sender_user_id, sender_name, body)
  VALUES (NEW.conversation_id, 'admin', '00000000-0000-0000-0000-000000000000'::uuid, 'Support Bot', v_message);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_support_auto_reply ON public.support_messages;
CREATE TRIGGER trg_support_auto_reply
AFTER INSERT ON public.support_messages
FOR EACH ROW EXECUTE FUNCTION public.support_auto_reply_after_owner_message();