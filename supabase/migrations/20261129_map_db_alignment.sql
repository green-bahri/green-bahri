-- يوافق قاعدة الموقع مع تحسينات داتابيس الخريطة (آمن: يمكن تشغيله أكثر من مرة، ولا يمسّ البيانات)

-- فهرس يسرّع عدّاد المشاهدات get_tree_zone_views (نفس فهرس الخريطة الأصلية)
create index if not exists idx_tree_zone_analytics_zone
  on public.tree_zone_analytics (zone_id, event_type);

-- للمرجع فقط (لا تشغّله الآن): حتى تكتشف الخريطة التعديلات بسرعة يلزم عمود updated_at
-- يتحرك مع كل تعديل. لا نعرف بعد من أي جدول يُبنى view اسمه tree_zones_live،
-- فأضف العمود والـ trigger على الجدول الأصلي بعد مراجعة تعريف الـ view:
--   alter table public.<الجدول_الأصلي> add column if not exists updated_at timestamptz not null default now();
--   create or replace function public.set_updated_at() returns trigger language plpgsql as $$
--   begin new.updated_at = now(); return new; end; $$;
--   create trigger trg_zones_updated_at before update on public.<الجدول_الأصلي>
--     for each row execute function public.set_updated_at();
-- ثم أعد إنشاء الـ view وأضف إليه عمود updated_at.
