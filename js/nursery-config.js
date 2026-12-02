/* =========================================================
   المشتل — معاملات الحساب البيئي (عدّل هنا فقط، لا حاجة لتعديل nursery.js)
   كل الأرقام تقديرية. القيم التي ليس لها مصدر قياس مباشر مكتوب بجانبها "افتراض".
   تُحمَّل بعد data.js وقبل nursery.js في trees.html.
   ========================================================= */
window.GB = window.GB || {};
window.GB.nursery = {
  /* ---- معاملات عامة ---- */

  /* نسبة الأكسجين إلى ثاني أكسيد الكربون (بالكتلة). التفاعل الكلي للبناء الضوئي يطلق مولاً واحداً
     من O2 مقابل كل مول CO2 يُثبَّت، أي 32/44 ≈ 0.727 كجم O2 لكل 1 كجم CO2.
     القياسات الجوية في غابة معتدلة أعطت نسبة مولية ≈ 1.08 (Atmos. Chem. Phys. 19, 2019). */
  o2PerCo2: 32 / 44,

  /* معامل المناخ/الموقع: 1 = بلا تعديل. يُضبط لاحقاً عند توفر قياسات محلية (حرارة، ري، تربة). */
  siteFactor: 1,

  /* نسبة بقاء الأشجار: 1 = لا نفوق. لا توجد بيانات متابعة للنفوق حالياً، فالقيمة 1 قد تبالغ قليلاً.
     عند توفر نسبة بقاء حقيقية من المشتل (مثلاً 0.8) ضعها هنا فتنعكس على كل الحسابات. */
  survivalRate: 1,

  /* ---- فئات النباتات ----
     co2Mature   : كجم CO2 تمتصه النبتة سنوياً عند اكتمال نموها.
     matureYears : سنوات حتى بلوغ ذلك المعدل (نموذج مبسّط: ارتفاع خطي من 0 إلى المعدل الكامل).
     المرجع الوحيد المنشور هنا هو 22 كجم/سنة لشجرة ظل ناضجة (تقدير وكالة البيئة الأوروبية EEA المتداول،
     والمدى الشائع 10–40 كجم). قيم الفئات الأخرى افتراضات متحفظة مقيسة على حجم النبات، وليست قياسات
     لكل نوع. استبدلها بقيم محلية لكل نوع عند توفرها. */
  classes: {
    largeShade: { label: "شجرة ظل كبيرة",   co2Mature: 22,  matureYears: 15, basis: "مرجع EEA (22 كجم/سنة لشجرة ناضجة)" },
    mediumTree: { label: "شجرة متوسطة",     co2Mature: 12,  matureYears: 12, basis: "افتراض ≈ نصف الشجرة الكبيرة" },
    shrub:      { label: "شجيرة / متسلقة",  co2Mature: 3,   matureYears: 6,  basis: "افتراض (كتلة حيوية أصغر بكثير)" },
    herb:       { label: "عشبية / أرضية",   co2Mature: 0.5, matureYears: 2,  basis: "افتراض: أثر طويل المدى شبه معدوم" }
  },

  /* أي نوع من أنواع الموقع (GB.species في data.js) ينتمي لأي فئة. */
  species: {
    poinciana: "largeShade", neem: "largeShade",
    khuf: "mediumTree", ficus: "mediumTree", araucaria: "mediumTree",
    oleander: "shrub", bougainvillea: "shrub", hibiscus: "shrub", rose: "shrub",
    fol: "shrub", yasmin: "shrub", cordyline: "shrub", lantana: "shrub",
    narcissus: "herb", pothos: "herb", coleus: "herb", snapdragon: "herb", portulaca: "herb"
  },
  /* فئة النوع غير المعروف (مثلاً نوع جديد لم يُضف أعلاه) */
  defaultClass: "mediumTree",

  /* ---- الهدف ----
     null = نفس هدف الحملة المستخدم في شريط "تقدّم الحملة" (GB.campaignGoal أو 150). */
  target: null,

  /* ---- المحاكاة ---- */
  sim: {
    horizons: [5, 10, 20],      /* بعد كم سنة يُقاس الأثر */
    defaultHorizon: 10,
    maxFactor: 5,               /* أقصى المؤشر = العدد الحالي × هذا (يُقرَّب لرقم مريح) */
    minMax: 1000,               /* لا يقل أقصى المؤشر عن هذا */
    hardMax: 100000,            /* أقصى رقم يُقبل في خانة الإدخال اليدوي */
    initialMultiplier: 2,       /* القيمة الابتدائية للمحاكاة = العدد الحالي × هذا (أو +100 على الأقل) */
    quickAdds: [500, 1000]      /* أزرار الإضافة السريعة */
  },

  /* ---- مستويات الأثر (نسبة الأشجار إلى الهدف) — مؤشر وصفي وليس قياساً علمياً ---- */
  levels: [
    { from: 0,   label: "أرض تنتظر البذور" },
    { from: 0.0001, label: "بذرة أمل" },
    { from: 0.1, label: "نبتة صاعدة" },
    { from: 0.35, label: "غرسة نامية" },
    { from: 0.7, label: "بستان واعد" },
    { from: 1,   label: "غابة صغيرة" },
    { from: 3,   label: "غابة مزدهرة" }
  ],

  /* ---- المصادر المعروضة في قسم المنهجية ---- */
  sources: [
    { title: "تقدير ≈ 22 كجم CO₂/سنة لشجرة ناضجة (EEA) ومراجعة نقدية له", url: "https://onetreeplanted.org/blogs/stories/how-much-co2-does-tree-absorb" },
    { title: "McPherson (1998), USDA Forest Service: الامتصاص يزداد مع قطر الجذع", url: "https://www.fs.usda.gov/psw/publications/mcpherson/psw_1998_mcpherson003.pdf" },
    { title: "Nowak et al. (2013), Environmental Pollution 178: تخزين الكربون وامتصاصه في أشجار المدن", url: "https://www.itreetools.org/documents/559/i-Tree_Canopy_Carbon_Storage_and_Sequestration.pdf" },
    { title: "نسبة O₂:CO₂ في غابة (Atmos. Chem. Phys. 19, 2019)", url: "https://acp.copernicus.org/articles/19/8687/2019/" }
  ]
};
