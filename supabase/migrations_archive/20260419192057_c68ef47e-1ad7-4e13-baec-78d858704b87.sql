-- RPC: cast a music vote with eligibility check
CREATE OR REPLACE FUNCTION public.cast_music_vote(
  _restaurant_id uuid,
  _song_id uuid,
  _device_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _has_order boolean;
  _already_voted boolean;
BEGIN
  IF _device_id IS NULL OR length(_device_id) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_device');
  END IF;

  -- Check confirmed order from same device in last 1 hour
  SELECT EXISTS (
    SELECT 1 FROM public.orders
    WHERE device_id = _device_id
      AND restaurant_id = _restaurant_id
      AND status <> 'cancelled'
      AND created_at > now() - interval '1 hour'
  ) INTO _has_order;

  IF NOT _has_order THEN
    RETURN jsonb_build_object('success', false, 'error', 'no_recent_order');
  END IF;

  -- Check duplicate vote today
  SELECT EXISTS (
    SELECT 1 FROM public.music_votes
    WHERE device_id = _device_id
      AND restaurant_id = _restaurant_id
      AND vote_date = CURRENT_DATE
      AND song_id = _song_id
  ) INTO _already_voted;

  IF _already_voted THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_voted');
  END IF;

  INSERT INTO public.music_votes (restaurant_id, song_id, device_id)
  VALUES (_restaurant_id, _song_id, _device_id);

  RETURN jsonb_build_object('success', true);
END;
$$;

-- RPC: recent votes aggregated for owner ticker
CREATE OR REPLACE FUNCTION public.get_recent_music_votes(
  _restaurant_id uuid,
  _minutes integer DEFAULT 10
)
RETURNS TABLE (
  song_id uuid,
  title text,
  artist text,
  vote_count bigint,
  last_vote_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id AS song_id,
    s.title,
    s.artist,
    COUNT(v.id) AS vote_count,
    MAX(v.created_at) AS last_vote_at
  FROM public.music_votes v
  JOIN public.music_songs s ON s.id = v.song_id
  WHERE v.restaurant_id = _restaurant_id
    AND v.created_at > now() - make_interval(mins => _minutes)
  GROUP BY s.id, s.title, s.artist
  ORDER BY vote_count DESC, last_vote_at DESC
  LIMIT 20;
$$;

GRANT EXECUTE ON FUNCTION public.cast_music_vote(uuid, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_recent_music_votes(uuid, integer) TO anon, authenticated;