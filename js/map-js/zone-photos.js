"use strict";

/* ربط المناطق بصورها.
   الطريقة الأدق: ضع رقم المنطقة (id) في ZONE_ID_PHOTOS (تجده في رابط المنطقة بعد ?zone=).
   وإلا تُطابَق المنطقة بالاسم (القواعد تحت). لإضافة صور جديدة: ضع الصورة في assets/zones/ وأضف سطراً هنا. */

const P = (file, caption, tag) => ({ src: `assets/zones/${file}.webp`, caption, tag });

const PHOTOS = {
  street: [
    P("street-old-1", "صورة حالية للموقع"),
    P("street-old-2", "صورة حالية للموقع")
  ],
  grassLarge: [P("grass-large-students", "الطلاب على النجيلة المزروعة حديثاً أمام عمادة الشؤون العلمية")],
  grassSmall: [P("grass-small-start", "بدء زراعة نجيلة في هذه المنطقة")]
};

/* ثبّت صور منطقة برقمها: { "ID_HERE": PHOTOS.street } */
const ZONE_ID_PHOTOS = {
  "19ec4ee7-5fb2-4233-b5cd-af5519577e86": PHOTOS.street,
  "8f72da0b-4268-4ee2-a210-4748b4fa750f": PHOTOS.grassSmall,
  "8eaa9656-89b5-48a6-8144-923c34bfab2e": PHOTOS.grassLarge
};

const norm = (s) => String(s || "").replace(/[ً-ٟـ]/g, "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

/* zone._size يحدده map.js: "large" أو "small" بين المناطق التي تحمل نفس الاسم */
export function getZonePhotos(zone) {
  if (!zone) return [];
  const byId = ZONE_ID_PHOTOS[String(zone.id)];
  if (byId) return byId;
  const name = norm(zone.name);
  if (/(شارع|طريق|المين|الرئيسي)/.test(name) && /شرق/.test(name)) return PHOTOS.street;
  return [];
}
