/* بيانات الموقع — عدّل هنا فقط. القيم الحالية أمثلة تجريبية. */
window.GB = {
  /* قاعدة بيانات دوري الكليات (مشروع Supabase منفصل عن مشروع الخريطة).
     المفتاح العام (publishable) مصمم يظهر في الكود، والحماية من سياسات RLS في القاعدة. */
  supabase: {
    url: "https://upxaghqmrdpxbfdsdpri.supabase.co",
    key: "sb_publishable_s2VnDDA68dKbQCsPNXFosA__bNssB2Z",
  },

  /* رقم واتساب المبادرة بالصيغة الدولية بدون + أو أصفار (0115937058 ← 249115937058) */
  whatsapp: "249115937058",
  whatsappLabel: "0115937058",

  /* النباتات المعتمدة (19 نبات). img = صورة من assets/species/ */
  species: [
    { id: "poinciana", kind: "shade", name: "البونسيانا", img: "poinciana" },
    { id: "neem", kind: "shade", name: "النيم السعودي", img: "neem" },
    { id: "khuf", kind: "shade", name: "خف الجمل", img: "khuf" },
    { id: "ficus", kind: "shade", name: "فاينسيس بينجامين", img: "ficus" },
    { id: "fol", kind: "ornamental", name: "الفل", img: "fol" },
    { id: "yasmin", kind: "ornamental", name: "الياسمين", img: "yasmin" },
    { id: "hibiscus", kind: "ornamental", name: "الهيبسكوس", img: "hibiscus" },
    { id: "rose", kind: "ornamental", name: "الورد البلدي", img: "rose" },
    { id: "bougainvillea", kind: "ornamental", name: "الجهنمية", img: "bougainvillea" },
    { id: "oleander", kind: "ornamental", name: "الدفلة", img: "oleander" },
    { id: "araucaria", kind: "ornamental", name: "الأوركاري", img: "araucaria" },
    { id: "cordyline", kind: "ornamental", name: "الكوردلين", img: "cordyline" },
    { id: "narcissus", kind: "ornamental", name: "النرجس", img: "narcissus" },
    { id: "pothos", kind: "ornamental", name: "البوتس", img: "pothos" },
    { id: "coleus", kind: "ornamental", name: "الكوليوس", img: "coleus" },
    { id: "snapdragon", kind: "ornamental", name: "حنك السبع", img: "snapdragon" },
    { id: "portulaca", kind: "ornamental", name: "صباح الخير", img: "portulaca" },
    { id: "lantana", kind: "ornamental", name: "الألانتانا كامارا", img: "lantana" },
  ],
  /* مناطق الزراعة: تُحمَّل من الداتابيز (view اسمه tree_zones_live) وتُحفظ هنا في GB.areas بعد التحميل.
     id = كود المنطقة (مثل Z-02)، وهو نفس القيمة المخزّنة في planting_submissions.area_id.
     لإضافة منطقة: استخدم zone-editor.html ثم شغّل الـ SQL. GB.zonesReady وعد ينتهي بعد التحميل. */
  areas: [],

  /* آخر زراعة وأرقام الموقع: تُحمَّل من الداتابيز (view اسمه site_stats) في GB.stats و GB.lastPlanting.
     GB.statsReady وعد ينتهي بعد التحميل. */
  lastPlanting: null,
  stats: null,

  /* صور قبل/بعد للمعرض. أضف عنصراً لكل مكان (تظهر في صفحة المعرض تلقائياً):
     { title: "حديقة الزقوم", before: "assets/before1.jpg", after: "assets/after1.jpg" } */
  compare: [],

  /* colleges و trees أدناه بيانات تجريبية للاحتياط فقط (صفحة مساهمة الكليات لو انقطعت القاعدة). الموقع كله يقرأ من الداتابيز. */
  colleges: [
    { id: "eng", name: "كلية الهندسة" },
    { id: "agri", name: "كلية الزراعة" },
    { id: "edu", name: "كلية التربية" },
    { id: "sci", name: "كلية العلوم" },
    { id: "eco", name: "كلية الاقتصاد" },
    { id: "arts", name: "كلية الآداب" },
  ],
  /* status: "planted" مزروعة | "documented" موثقة */
  trees: [
    { id: "T-001", name: "النيم السعودي", area: "library", college: "agri", date: "2026-10-12", status: "documented" },
    { id: "T-002", name: "البونسيانا", area: "zaqqum", college: "agri", date: "2026-10-12", status: "documented" },
    { id: "T-003", name: "خف الجمل", area: "eng-labs", college: "eng", date: "2026-10-19", status: "documented" },
    { id: "T-004", name: "الجهنمية", area: "g10", college: "sci", date: "2026-10-26", status: "planted" },
    { id: "T-005", name: "الياسمين", area: "hurriya", college: "edu", date: "2026-11-02", status: "planted" },
    { id: "T-006", name: "فاينسيس بينجامين", area: "central-lib", college: "arts", date: "2026-11-02", status: "planted" },
    { id: "T-007", name: "الهيبسكوس", area: "library", college: "eco", date: "2026-11-09", status: "documented" },
    { id: "T-008", name: "الورد البلدي", area: "zaqqum", college: "eng", date: "2026-11-16", status: "planted" },
  ],
};

/* قراءة REST عامة (anon) من مشروع الدوري. ترجع مصفوفة أو ترمي خطأ. */
window.GB.rest = function (path) {
  const c = window.GB.supabase || {};
  if (!c.url || !c.key) return Promise.reject(new Error("no supabase config"));
  return fetch(c.url + "/rest/v1/" + path, { headers: { apikey: c.key, Authorization: "Bearer " + c.key } })
    .then((r) => { if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status); return r.json(); });
};

/* مناطق الزراعة (تعديل المصفوفة في مكانها حتى ترى كل الملفات القيم الجديدة) */
window.GB.zonesReady = window.GB.rest("tree_zones_live?select=code,name,lat,lng&order=code.asc")
  .then((list) => {
    window.GB.areas.splice(0, window.GB.areas.length, ...list.map((z) => ({ id: z.code, name: z.name, lat: z.lat, lng: z.lng })));
    return window.GB.areas;
  })
  .catch(() => window.GB.areas);

/* أرقام الموقع: ترجع null لو فشل التحميل (والصفحات تخفي أرقامها بدل ما تعرض أرقاماً وهمية) */
window.GB.statsReady = window.GB.rest("site_stats?select=*")
  .then((rows) => {
    const r = rows && rows[0];
    if (!r) return null;
    window.GB.stats = r;
    window.GB.lastPlanting = r.last_planting_date ? { date: r.last_planting_date, count: r.last_planting_count } : null;
    return r;
  })
  .catch((e) => { console.warn("[site_stats]", e); return null; });
