CREATE TABLE public.music_songs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  title text NOT NULL,
  artist text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_music_songs_restaurant ON public.music_songs(restaurant_id, is_active);

ALTER TABLE public.music_songs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public view active songs" ON public.music_songs
  FOR SELECT USING (is_active = true);

CREATE POLICY "Owner manage songs" ON public.music_songs
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));

CREATE TABLE public.music_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  song_id uuid NOT NULL REFERENCES public.music_songs(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  vote_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (song_id, device_id, vote_date)
);

CREATE INDEX idx_music_votes_restaurant_date ON public.music_votes(restaurant_id, vote_date);

ALTER TABLE public.music_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone insert vote" ON public.music_votes
  FOR INSERT WITH CHECK (length(device_id) >= 8 AND restaurant_id IS NOT NULL);

CREATE POLICY "Public view votes" ON public.music_votes
  FOR SELECT USING (true);

CREATE POLICY "Owner manage votes" ON public.music_votes
  FOR ALL USING (owns_restaurant(restaurant_id))
  WITH CHECK (owns_restaurant(restaurant_id));