-- Green Bahri: Community Gallery
-- Uses existing tables; adds only the missing photo description and before/after records.

ALTER TABLE public.gallery_photos
  ADD COLUMN IF NOT EXISTS description text;

CREATE TABLE IF NOT EXISTS public.gallery_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text,
  location_name text NOT NULL,
  description text,
  before_path text NOT NULL,
  after_path text NOT NULL,
  before_date date,
  after_date date,
  college_name text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  sort_order integer NOT NULL DEFAULT 0,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gallery_comparisons_distinct_images CHECK (before_path <> after_path)
);

ALTER TABLE public.gallery_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.colleges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_comparisons ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='colleges' AND policyname='Public can read active colleges') THEN
    CREATE POLICY "Public can read active colleges" ON public.colleges FOR SELECT TO anon, authenticated USING (is_active = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='competitions' AND policyname='Public can read published competitions') THEN
    CREATE POLICY "Public can read published competitions" ON public.competitions FOR SELECT TO anon, authenticated USING (is_published = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='gallery_photos' AND policyname='Public can read approved gallery photos') THEN
    CREATE POLICY "Public can read approved gallery photos" ON public.gallery_photos FOR SELECT TO anon, authenticated USING (status = 'approved');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='gallery_photos' AND policyname='Public can submit pending gallery photos') THEN
    CREATE POLICY "Public can submit pending gallery photos" ON public.gallery_photos FOR INSERT TO anon, authenticated
      WITH CHECK (status = 'pending' AND source = 'submission' AND consent_confirmed = true AND storage_path LIKE 'pending/%' AND participant_id IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='participants' AND policyname='Public can register gallery participants') THEN
    CREATE POLICY "Public can register gallery participants" ON public.participants FOR INSERT TO anon, authenticated
      WITH CHECK (length(trim(full_name)) BETWEEN 2 AND 80 AND EXISTS (SELECT 1 FROM public.colleges c WHERE c.id = college_id AND c.is_active = true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='competition_entries' AND policyname='Public can read approved competition entries') THEN
    CREATE POLICY "Public can read approved competition entries" ON public.competition_entries FOR SELECT TO anon, authenticated USING (status = 'approved');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='gallery_comparisons' AND policyname='Public can read approved gallery comparisons') THEN
    CREATE POLICY "Public can read approved gallery comparisons" ON public.gallery_comparisons FOR SELECT TO anon, authenticated USING (status = 'approved');
  END IF;
END $$;

-- Security-definer helper lets the INSERT policy verify a pending photo without
-- exposing pending photo rows through the public SELECT policy.
CREATE OR REPLACE FUNCTION public.gb_can_submit_photo_entry(p_competition_id uuid, p_photo_id uuid, p_participant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.competitions c
    JOIN public.gallery_photos p ON p.id = p_photo_id
    WHERE c.id = p_competition_id
      AND c.is_published = true
      AND c.series = 'lens'
      AND p.status = 'pending'
      AND p.source = 'submission'
      AND p.participant_id = p_participant_id
  );
$$;
REVOKE ALL ON FUNCTION public.gb_can_submit_photo_entry(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gb_can_submit_photo_entry(uuid, uuid, uuid) TO anon, authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='competition_entries' AND policyname='Public can submit pending photo entries') THEN
    CREATE POLICY "Public can submit pending photo entries" ON public.competition_entries FOR INSERT TO anon, authenticated
      WITH CHECK (status = 'pending' AND place IS NULL AND photo_id IS NOT NULL AND public.gb_can_submit_photo_entry(competition_id, photo_id, participant_id));
  END IF;
END $$;

-- Existing bucket is used by the current Green Bahri planting-photo workflow.
-- New community submissions are placed under pending/ with unguessable UUID filenames.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Public can upload pending gallery submissions') THEN
    CREATE POLICY "Public can upload pending gallery submissions" ON storage.objects FOR INSERT TO anon, authenticated
      WITH CHECK (bucket_id = 'gallery-photos' AND name LIKE 'pending/%');
  END IF;
END $$;

-- Important: gallery-photos is already used by the existing public gallery and
-- may be a public bucket. A public bucket cannot guarantee private access to
-- pending objects. UUID paths make URLs difficult to guess, but not secret.
-- For strict pre-approval privacy, move submissions to a private bucket and use
-- an authenticated review flow / server-side promotion to the public bucket.
