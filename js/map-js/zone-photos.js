"use strict";

/* ربط المناطق بصورها.
   الطريقة الأدق: ضع رقم المنطقة (id) في ZONE_ID_PHOTOS (تجده في رابط المنطقة بعد ?zone=).
   وإلا تُطابَق المنطقة بالاسم (القواعد تحت). لإضافة صور جديدة: ضع الصورة في assets/zones/ وأضف سطراً هنا. */

const P = (file, caption, tag) => ({ src: `assets/zones/${file}.webp`, caption, tag });

const PHOTOS = {
  street: [
    P("street-old-1", "صورة قديمة للموقع: أرض فاضية قبل التشجير", "قبل"),
    P("street-old-2", "الموقع في وقت سابق، والمباني تظهر في الخلفية", "قبل")
  ],
  grassLarge: [P("grass-large-students", "الطلاب على النجيلة المزروعة حديثاً أمام عمادة الشؤون العلمية", "الآن")],
  grassSmall: [P("grass-small-start", "بدء زراعة نجيلة في هذه المنطقة", "البداية")]
};

/* ثبّت صور منطقة برقمها: { "ID_HERE": PHOTOS.street } */
const ZONE_ID_PHOTOS = {};

const norm = (s) => String(s || "").replace(/[ً-ٟـ]/g, "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

/* zone._size يحدده map.js: "large" أو "small" بين المناطق التي تحمل نفس الاسم */
export function getZonePhotos(zone) {
  if (!zone) return [];
  const byId = ZONE_ID_PHOTOS[String(zone.id)];
  if (byId) return byId;
  const name = norm(zone.name);
  if (name.includes("نجيله")) {
    if (zone._size === "large") return PHOTOS.grassLarge;
    if (zone._size === "small") return PHOTOS.grassSmall;
    return [];
  }
  if (/(شارع|طريق|المين|الرئيسي)/.test(name) && /شرق/.test(name)) return PHOTOS.street;
  return [];
}
