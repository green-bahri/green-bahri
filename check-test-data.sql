-- ============================================================
-- فحص للقراءة فقط: لا يغيّر ولا يحذف أي شيء.
-- شغّله في Supabase ← SQL Editor، واحداً واحداً، وأرسل لي النتائج.
-- ============================================================

-- (1) كل الجداول في قاعدة البيانات وعدد الصفوف في كل جدول
select table_name,
       (xpath('/row/c/text()',
              query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name),
                           false, true, '')))[1]::text::int as row_count
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by row_count desc, table_name;


-- (2) أقدم وأحدث سجل في كل جدول فيه عمود created_at
--     (يساعدنا نعرف أي سجلات كانت وقت التجربة)
select c.table_name,
       (xpath('/row/mn/text()',
              query_to_xml(format('select min(created_at) as mn from public.%I', c.table_name),
                           false, true, '')))[1]::text as first_row,
       (xpath('/row/mx/text()',
              query_to_xml(format('select max(created_at) as mx from public.%I', c.table_name),
                           false, true, '')))[1]::text as last_row
from information_schema.columns c
join information_schema.tables t
  on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
where c.table_schema = 'public' and c.column_name = 'created_at'
order by c.table_name;


-- (3) الصور والملفات المرفوعة (ملفات التخزين لا تُحذف بأوامر SQL العادية)
select bucket_id, count(*) as files
from storage.objects
group by bucket_id
order by files desc;
