# ملاحظات النسخة (آخر تنظيف)

- قاعدة البيانات: مشروع Supabase واحد (إعداداته في js/data.js). الصفحات تقرأ بالمفتاح العام والحماية من RLS.
- صفحة الكليات (colleges.html + js/colleges.js): مربوطة بالداتابيز. الكليات من جدول colleges، والترتيب من view اسمه college_leaderboard.
  - ازرع ووثّق ← participants + gallery-photos + gallery_photos + planting_submissions (pending)
  - عدسة ← جولة lens مفتوحة + gallery_photos + competition_entries (pending)
  - فيديو ← جولة video مفتوحة + competition_entries (يحتاج supabase/migrations/20261130_video_entries.sql)
  - إحياء المجرى ← غير مربوطة بعد (تحتاج أعمدة جدول service_submissions)
  - أبرز صُنّاع الأثر ← فارغ حتى يتوفر view عام للطلاب.
- لا توجد بيانات تجريبية للكليات أو الأشجار في data.js بعد الآن.
- الخط: Tajawal. لكل صفحة ملف CSS واحد: home / trees / gallery / colleges / admin / certificate (الخريطة استثناء: ملفاتها الأصلية في css/map-css/ بدون دمج)، فوقها style.css المشترك وtheme-colors.css. كل ملف مقسّم بتعليقات `/* ===== اسم الجزء ===== */` بنفس ترتيب التحميل القديم. وكذلك gallery.js وadmin.js ملف واحد لكل صفحة.
- مجلد assets/ (صور وفيديوهات) غير مضمّن هنا؛ انسخ assets-to-merge/ داخله (بوابة بحري + شجرة البطولة).
- supabase/CHECK_DB.sql: فحص للقراءة فقط، شغّله في SQL Editor.
