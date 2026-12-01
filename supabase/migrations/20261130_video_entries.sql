-- يسمح للزائر بإرسال مشاركة فيديو (رابط فقط) بحالة pending لجولات series='video' المنشورة.
-- لا يُشغَّل إلا إذا أردت تفعيل مهمة «فيديو يصنع الوعي» في صفحة الكليات. آمن للتكرار.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='competition_entries' AND policyname='Public can submit pending video entries') THEN
    CREATE POLICY "Public can submit pending video entries" ON public.competition_entries FOR INSERT TO anon, authenticated
      WITH CHECK (
        status = 'pending' AND place IS NULL AND photo_id IS NULL
        AND media_url ~* '^https?://'
        AND EXISTS (SELECT 1 FROM public.competitions c WHERE c.id = competition_id AND c.is_published = true AND c.series = 'video')
        AND EXISTS (SELECT 1 FROM public.participants p WHERE p.id = participant_id)
      );
  END IF;
END $$;
