window.GB = {
  supabase: {
    url: "https://upxaghqmrdpxbfdsdpri.supabase.co",
    key: "sb_publishable_s2VnDDA68dKbQCsPNXFosA__bNssB2Z",
  },

  whatsapp: "249115937058",
  whatsappLabel: "0115937058",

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
  areas: [],

  /* ===== مساهمات حملة الشتول — عند وصول تبرع جديد عدّل هنا فقط =====
     total = مجموع المبالغ المؤكدة بالجنيه · كل unit جنيه = شتلة تضاف على base
     (الرقم الناتج يظهر تلقائياً في «شتلة جاهزة للزراعة» وفي هدف شريط الحملة) */
  donations: {
    base: 150,
    unit: 10000,
    total: 195000,
    names: ["احمد الزين", "ولاء نصرالدين", "هند محمد صالح", "عمر مزمل", "محمد احمد النعمه", "نوال محمد الحسن"],
    anonymous: 9,
    accounts: [
      { bank: "بنكك", number: "3639028" },
      { bank: "فوري", number: "5187955" },
    ],
    accountName: "مرتضى عبدالمنعم",
  },

  lastPlanting: null,
  stats: null,

  compare: [],

};

window.GB.donations.trees = Math.floor(window.GB.donations.total / window.GB.donations.unit);
window.GB.seedlings = window.GB.campaignGoal = window.GB.donations.base + window.GB.donations.trees;

window.GB.rest = function (path) {
  const c = window.GB.supabase || {};
  if (!c.url || !c.key) return Promise.reject(new Error("no supabase config"));
  return fetch(c.url + "/rest/v1/" + path, { headers: { apikey: c.key, Authorization: "Bearer " + c.key } })
    .then((r) => { if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status); return r.json(); });
};

window.GB.zonesReady = window.GB.rest("tree_zones_live?select=code,name,lat,lng&order=code.asc")
  .then((list) => {
    window.GB.areas.splice(0, window.GB.areas.length, ...list.map((z) => ({ id: z.code, name: z.name, lat: z.lat, lng: z.lng })));
    return window.GB.areas;
  })
  .catch(() => window.GB.areas);

window.GB.statsReady = Promise.all([window.GB.rest("site_stats?select=*"), window.GB.rest("colleges?select=id&is_active=eq.true").catch(() => [])])
  .then(([rows, cols]) => {
    const r = rows && rows[0];
    if (!r) return null;
    if (cols.length) r.colleges = cols.length;
    window.GB.stats = r;
    window.GB.lastPlanting = r.last_planting_date ? { date: r.last_planting_date, count: r.last_planting_count } : null;
    return r;
  })
  .catch((e) => { console.warn("[site_stats]", e); return null; });
