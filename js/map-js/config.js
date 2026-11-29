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

// أنواع الأشجار المتاحة
export const SPECIES = [
  { key: 'neem', ar: 'نيم' },
  { key: 'acacia', ar: 'أكاسيا' },
  { key: 'sabbagh', ar: 'صبّاغ' },
  { key: 'other', ar: 'أخرى' }
];