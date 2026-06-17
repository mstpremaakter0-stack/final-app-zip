-- Phase A: music_votes lockdown + RPC for own vote
DROP POLICY IF EXISTS "Public view votes" ON public.music_votes;

CREATE OR REPLACE FUNCTION public.get_my_music_votes(
  _restaurant_id uuid, _device_id text, _date date DEFAULT CURRENT_DATE
)
RETURNS TABLE(song_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT mv.song_id FROM public.music_votes mv
  WHERE mv.restaurant_id = _restaurant_id
    AND mv.device_id = _device_id
    AND mv.vote_date = _date;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_music_votes(uuid, text, date) TO anon, authenticated;

-- Phase B: privatize spin-screenshots bucket
UPDATE storage.buckets SET public = false WHERE id = 'spin-screenshots';

DROP POLICY IF EXISTS "Owner read spin screenshots" ON storage.objects;
CREATE POLICY "Owner read spin screenshots"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'spin-screenshots'
  AND EXISTS (
    SELECT 1 FROM public.spin_results sr
    WHERE sr.social_screenshot_url LIKE '%' || name || '%'
      AND owns_restaurant(sr.restaurant_id)
  )
);

DROP POLICY IF EXISTS "Anyone upload spin screenshot" ON storage.objects;
CREATE POLICY "Anyone upload spin screenshot"
ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'spin-screenshots');