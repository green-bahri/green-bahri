-- يسمح لزوار الموقع (anon) بإرسال طلبات "إحياء المجرى" (بحالة pending فقط).
-- سياسة RLS "service_submit" موجودة أصلاً، الناقص هو صلاحية INSERT على الجدول.
-- آمن: لا يغيّر سياسات القراءة، والإدراج يظل مقيّداً بالسياسة (pending فقط).
grant insert on public.service_submissions to anon;

-- فحص للقراءة فقط (شغّله بعد الـ grant وأرسل لي النتيجة لو فشل أول إرسال تجريبي):
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.service_submissions'::regclass and contype = 'c';
