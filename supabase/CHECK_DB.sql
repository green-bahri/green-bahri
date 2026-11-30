-- Green Bahri: فحص قاعدة بيانات الموقع (قراءة فقط، لا يغيّر شيئاً)
-- شغّله في Supabase > SQL Editor وأرسل لي النتيجة. أي صف حالته MISSING أو PROBLEM يحتاج معالجة.

with need(kind, name) as (values
  ('table','colleges'),('table','competitions'),('table','competition_entries'),('table','participants'),
  ('table','gallery_photos'),('table','gallery_comparisons'),('table','seasons'),('table','points_ledger'),
  ('table','participant_badges'),('table','badges'),('table','point_rules'),('table','weekly_awards'),
  ('table','review_photos'),('table','admin_users'),('table','tree_zone_analytics'),
  ('view','tree_zones_live'),('view','map_places'),('view','site_stats'),('view','college_leaderboard'),
  ('view','public_plantings'),('view','admin_plantings_full'),('view','admin_services_full'),
  ('view','admin_participant_stats')
)
select kind as check_kind, name as object,
       case when to_regclass('public.'||name) is null then 'MISSING' else 'ok' end as status,
       '' as note
from need
union all
-- أعمدة الخريطة المطلوبة في tree_zones_live (api.js و map.js)
select 'column', 'tree_zones_live.'||c,
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='tree_zones_live' and column_name=c)
            then 'ok' else 'MISSING' end,
       case c when 'polygon' then 'مصفوفة [lat,lng] JSONB' when 'species_counts' then 'JSONB مفاتيحه = مفاتيح الأنواع الـ18' else '' end
from unnest(array['id','code','name','lat','lng','polygon','species_counts']) c
union all
select 'column', 'map_places.'||c,
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='map_places' and column_name=c)
            then 'ok' else 'MISSING' end, ''
from unnest(array['id','name','lat','lng']) c
union all
select 'column', 'tree_zone_analytics.'||c,
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='tree_zone_analytics' and column_name=c)
            then 'ok' else 'MISSING' end, ''
from unnest(array['zone_id','event_type']) c
union all
-- دالة عدّاد المشاهدات
select 'function', 'get_tree_zone_views(zone_id_param)',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                         where n.nspname='public' and p.proname='get_tree_zone_views') then 'ok' else 'MISSING' end, ''
union all
-- حاويات الصور
select 'bucket', b,
       case when exists (select 1 from storage.buckets where id=b) then 'ok' else 'MISSING' end,
       coalesce((select case when public then 'public' else 'private' end from storage.buckets where id=b),'')
from unnest(array['gallery-photos','verification-photos']) b
union all
-- RLS على الجداول (يجب أن يكون مفعّلاً)
select 'rls', c.relname,
       case when c.relrowsecurity then 'ok' else 'PROBLEM: RLS off' end, ''
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
  and c.relname in ('colleges','competitions','competition_entries','participants','gallery_photos',
                    'gallery_comparisons','tree_zone_analytics','admin_users','review_photos','points_ledger')
union all
-- هل الزائر (anon) يقدر يقرأ ما تحتاجه الخريطة؟
select 'anon_select', o,
       case when to_regclass('public.'||o) is null then 'MISSING'
            when has_table_privilege('anon','public.'||o,'select') then 'ok' else 'PROBLEM: anon cannot read' end, ''
from unnest(array['tree_zones_live','map_places','site_stats','college_leaderboard','public_plantings']) o
union all
-- الخريطة تكتب المشاهدات: insert فقط
select 'anon_insert', 'tree_zone_analytics',
       case when to_regclass('public.tree_zone_analytics') is null then 'MISSING'
            when has_table_privilege('anon','public.tree_zone_analytics','insert') then 'ok' else 'PROBLEM: anon cannot insert' end, ''
union all
-- عدد الصفوف: لو صفر فالخريطة تطلع فاضية
select 'rows', 'tree_zones_live', (select count(*)::text from public.tree_zones_live), 'عدد المناطق' where to_regclass('public.tree_zones_live') is not null
union all
select 'rows', 'map_places', (select count(*)::text from public.map_places), 'عدد الأماكن' where to_regclass('public.map_places') is not null
order by 1, 2;
