"use strict";
/*
 * config.js - الثوابت والإعدادات الأساسية للخريطة
 */

export const CONFIG = {
  center: [15.7515, 32.5950],  // منتصف جامعة بحري
  zoom: 17,
  minZoom: 15,
  maxZoom: 19,
  bounds: [[15.7350, 32.5750], [15.7680, 32.6150]]
};

/* أنواع النباتات (18 نوعاً): المفاتيح = نفس معرّفات الأنواع المعتمدة في js/data.js (وفي planting_submissions.species).
   أي مفتاح غير موجود هنا يُحسب ضمن «أخرى». acacia قديم (من بيانات منطقة المشتل). */
export const SPECIES = [
  { key: 'poinciana', ar: 'البونسيانا' },
  { key: 'neem', ar: 'النيم السعودي' },
  { key: 'khuf', ar: 'خف الجمل' },
  { key: 'ficus', ar: 'فاينسيس بينجامين' },
  { key: 'fol', ar: 'الفل' },
  { key: 'yasmin', ar: 'الياسمين' },
  { key: 'hibiscus', ar: 'الهيبسكوس' },
  { key: 'rose', ar: 'الورد البلدي' },
  { key: 'bougainvillea', ar: 'الجهنمية' },
  { key: 'oleander', ar: 'الدفلة' },
  { key: 'araucaria', ar: 'الأوركاري' },
  { key: 'cordyline', ar: 'الكوردلين' },
  { key: 'narcissus', ar: 'النرجس' },
  { key: 'pothos', ar: 'البوتس' },
  { key: 'coleus', ar: 'الكوليوس' },
  { key: 'snapdragon', ar: 'حنك السبع' },
  { key: 'portulaca', ar: 'صباح الخير' },
  { key: 'lantana', ar: 'الألانتانا كامارا' },
  { key: 'other', ar: 'أخرى' }
];
