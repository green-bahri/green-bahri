"use strict";

import { BottomSheet } from "./bottom-sheet.js";
import { showToast } from "./toast.js";
import { getTreeZoneViewCount } from "../api.js";
import { trackTreeZoneView } from "../analytics.js";
import { SPECIES } from "../config.js";
import { highlightZone, getZoneEntry } from "../map.js";
import { setZoneInUrl, buildZoneUrl } from "../url-state.js";
import { copyText } from "../utils.js";
import { getZonePhotos } from "../zone-photos.js";

const MAX_FIT_ZOOM = 18;
const SIDE_PADDING = 16;
const TOP_GAP = 12;
const SHEET_GAP = 16;
const MAX_SHEET_RATIO = 0.6;
const MAX_TOP_RATIO = 0.25;
const MIN_VISIBLE_PX = 120;
const FIT_DURATION = 0.5;

let currentZone = null;
let mapInstance = null;
let handlersBound = false;

// كل فتحة منطقة تُحسب مشاهدة، لكن نفس الزول لو فتح نفس المنطقة تاني خلال 10 دقايق ما تتكرر (عشان ما يتلاعب بالعدد)
const VIEWED_KEY = "tz-viewed-at";
const VIEW_COOLDOWN_MS = 10 * 60 * 1000;
let viewedAt = {};
try { viewedAt = JSON.parse(localStorage.getItem(VIEWED_KEY) || "{}") || {}; } catch (_) { viewedAt = {}; }

function markViewedOnce(zoneId) {
  const id = String(zoneId);
  const now = Date.now();
  if (viewedAt[id] && now - viewedAt[id] < VIEW_COOLDOWN_MS) return false;
  viewedAt[id] = now;
  for (const k of Object.keys(viewedAt)) if (now - viewedAt[k] > VIEW_COOLDOWN_MS) delete viewedAt[k];
  try { localStorage.setItem(VIEWED_KEY, JSON.stringify(viewedAt)); } catch (_) {}
  return true;
}

const sheet = new BottomSheet({
  name: "tree-zone",
  size: "fit",
  onClose: () => {
    currentZone = null;
    highlightZone(null);
    setZoneInUrl(null);
  }
});

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

function getSpeciesName(key) {
  const sp = SPECIES.find((s) => s.key === key);
  return sp ? sp.ar : key;
}


function buildContent(zone) {
  const rows = [];
  let total = 0;

  if (zone.species_counts) {
    for (const [key, count] of Object.entries(zone.species_counts)) {
      const num = Number(count) || 0;
      if (num > 0) {
        total += num;
        rows.push({ key, num });
      }
    }
  }
  rows.sort((a, b) => b.num - a.num);

  const speciesHtml = rows.map(({ key, num }, i) => {
    const pct = (num / total) * 100;
    const name = escapeHtml(getSpeciesName(key));
    return `
      <div class="tzp-species" role="listitem" style="--i:${i}">
        <div class="tzp-species__top">
          <span class="tzp-species__name">${name}</span>
          <span class="tzp-species__meta">
            <b class="tzp-species__count">${num}</b>
            <span class="tzp-species__pct">${Math.round(pct)}%</span>
          </span>
        </div>
        <div class="tzp-bar" role="progressbar" aria-label="${name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}">
          <span class="tzp-bar__fill" style="width: ${pct.toFixed(1)}%"></span>
        </div>
      </div>`;
  }).join("");

  // Destination for the Navigate button: zone centre, else average of polygon vertices.
  const toNum = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));
  let lat = toNum(zone.lat);
  let lng = toNum(zone.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const pts = Array.isArray(zone.polygon)
      ? zone.polygon.filter((p) => Array.isArray(p) && Number.isFinite(toNum(p[0])) && Number.isFinite(toNum(p[1])))
      : [];
    if (pts.length) {
      lat = pts.reduce((s, p) => s + Number(p[0]), 0) / pts.length;
      lng = pts.reduce((s, p) => s + Number(p[1]), 0) / pts.length;
    }
  }
  const navUrl = Number.isFinite(lat) && Number.isFinite(lng)
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`
    : "";

  const navBtn = navUrl ? `
      <a class="tzp-btn tzp-btn--primary" href="${navUrl}" target="_blank" rel="noopener noreferrer">
        <svg class="tzp-btn__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2 4.5 20.3c-.2.6.4 1.1 1 .8L12 18l6.5 3.1c.6.3 1.2-.2 1-.8z"/></svg>
        <span>تنقّل إلى المنطقة</span>
      </a>` : "";

  const photos = getZonePhotos(zone);
  const galleryHtml = photos.length ? `
      <section class="tzp-gallery" aria-label="صور المنطقة">
        <div class="tzp-gal-track" data-gal-track>
          ${photos.map((p, i) => `<button type="button" class="tzp-gal-item" data-photo="${i}" aria-label="تكبير الصورة ${i + 1}">
            <img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.caption)}" loading="lazy" decoding="async">
            ${p.tag ? `<span class="tzp-gal-tag">${escapeHtml(p.tag)}</span>` : ""}
            <span class="tzp-gal-cap">${escapeHtml(p.caption)}</span>
          </button>`).join("")}
        </div>
        ${photos.length > 1 ? `<div class="tzp-gal-dots" aria-hidden="true">${photos.map((_, i) => `<i${i === 0 ? ' class="on"' : ""}></i>`).join("")}</div>` : ""}
      </section>` : "";

  return `
    <div class="tzp">
      <header class="tzp-header">
        <span class="tzp-eyebrow">منطقة تشجير</span>
        <h3 class="bs__title tzp-title">${escapeHtml(zone.name)}</h3>
        ${zone.college ? `<div class="tzp-college">
          <span class="tzp-college__label">الكلية المسؤولة</span>
          <span class="tzp-college__name">${escapeHtml(zone.college)}</span>
        </div>` : ""}
      </header>

      ${galleryHtml}

      <section class="tzp-hero" aria-label="إجمالي الأشجار">
        <span class="tzp-hero__num">${total}</span>
        <span class="tzp-hero__lbl">إجمالي الأشجار</span>
        <span class="tzp-views">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg>
          <span><span id="treeZoneViews">...</span> مشاهدة</span>
        </span>
      </section>

      ${total ? `<section class="tzp-species-wrap" aria-label="توزيع الأنواع">
        <h4 class="tzp-section-title">توزيع الأنواع</h4>
        <div class="tzp-species-list" role="list">${speciesHtml}</div>
      </section>` : `<p class="tzp-empty">لا توجد أشجار مسجلة هنا بعد.</p>`}

      <div class="tzp-actions${navUrl ? "" : " tzp-actions--single"}">
        ${navBtn}
        <button type="button" class="tzp-btn tzp-btn--glass" data-action="copy-zone-link">
          <svg class="tzp-btn__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10zm3 4H10a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16h-9V7h9z"/></svg>
          <span>نسخ الرابط</span>
        </button>
      </div>
    </div>
  `;
}

function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function getFitPadding(map) {
  const size = map.getSize();
  const mapTop = map.getContainer().getBoundingClientRect().top;

  let top = 0;
  const searchEl = document.querySelector(".search-container");
  if (searchEl) {
    const rect = searchEl.getBoundingClientRect();
    const inUpperHalf = rect.top - mapTop < size.y / 2;
    if (inUpperHalf && rect.height > 0) top = Math.max(rect.bottom - mapTop, 0);
  }
  top = Math.min(top + TOP_GAP, size.y * MAX_TOP_RATIO);

  const sheetHeight = sheet.el ? sheet.el.offsetHeight : 0;
  let bottom = Math.min(sheetHeight + SHEET_GAP, size.y * MAX_SHEET_RATIO);
  bottom = Math.max(Math.min(bottom, size.y - top - MIN_VISIBLE_PX), 0);

  return { top, bottom };
}

function fitZoneInView(map, polygon, zone, { animate = true } = {}) {
  let bounds = null;
  if (polygon && typeof polygon.getBounds === "function") bounds = polygon.getBounds();
  else if (Array.isArray(zone.polygon) && zone.polygon.length) bounds = L.latLngBounds(zone.polygon);
  if (!bounds || !bounds.isValid()) return;

  // 1. حساب المساحة التي سيغطيها الشيت في أسفل الشاشة
  const sheetHeight = sheet.el ? sheet.el.offsetHeight : 0;
  const mapHeight = map.getSize().y;
  const visibleMapBottom = mapHeight - sheetHeight; // النقطة التي يبدأ منها الشيت

  // 2. التحقق: هل المنطقة (المضلع) مرئية بالكامل في المساحة الفوقية؟
  const sw = map.latLngToContainerPoint(bounds.getSouthWest());
  const ne = map.latLngToContainerPoint(bounds.getNorthEast());
  
  const topY = Math.min(sw.y, ne.y);
  const bottomY = Math.max(sw.y, ne.y);

  // إذا كانت المنطقة ظاهرة بالكامل فوق الشيت، لا نفعل شيء (نترك المستخدم في مكانه)
  if (topY > 50 && bottomY < visibleMapBottom - 20) {
    return; 
  }

  // 3. إذا كانت المنطقة مخفية، نقوم بتوسيطها فقط (panTo) دون تغيير مستوى التكبير/التصغير
  const center = bounds.getCenter();
  const currentZoom = map.getZoom();
  
  // حساب الإزاحة المطلوبة لرفع المنطقة قليلاً للأعلى لكي لا يغطيها الشيت
  const point = map.project(center, currentZoom);
  const offsetY = sheetHeight / 2; // نحرك الخريطة للأعلى بمقدار نصف ارتفاع الشيت
  
  const newPoint = point.subtract([0, offsetY]);
  const newCenter = map.unproject(newPoint, currentZoom);

  map.panTo(newCenter, {
    animate: animate && !prefersReducedMotion(),
    duration: FIT_DURATION
  });
}

/* عارض الصور بملء الشاشة */
let lightbox = null;
function openLightbox(photos, start) {
  if (!lightbox) {
    lightbox = document.createElement("div");
    lightbox.className = "tz-lightbox";
    lightbox.hidden = true;
    lightbox.innerHTML = `<button type="button" class="tz-lb-close" aria-label="إغلاق">×</button>
      <button type="button" class="tz-lb-nav tz-lb-prev" aria-label="السابقة">›</button>
      <figure><img alt=""><figcaption></figcaption></figure>
      <button type="button" class="tz-lb-nav tz-lb-next" aria-label="التالية">‹</button>`;
    document.body.appendChild(lightbox);
    lightbox.addEventListener("click", (e) => { if (e.target === lightbox || e.target.closest(".tz-lb-close")) closeLightbox(); });
    document.addEventListener("keydown", (e) => {
      if (lightbox.hidden) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") lightbox._go(1);
      if (e.key === "ArrowRight") lightbox._go(-1);
    });
    lightbox.querySelector(".tz-lb-next").addEventListener("click", () => lightbox._go(1));
    lightbox.querySelector(".tz-lb-prev").addEventListener("click", () => lightbox._go(-1));
  }
  let i = start;
  const show = () => {
    const p = photos[i];
    lightbox.querySelector("img").src = p.src;
    lightbox.querySelector("img").alt = p.caption;
    lightbox.querySelector("figcaption").textContent = p.caption;
    lightbox.classList.toggle("single", photos.length < 2);
  };
  lightbox._go = (d) => { i = (i + d + photos.length) % photos.length; show(); };
  show();
  lightbox.hidden = false;
  requestAnimationFrame(() => lightbox.classList.add("on"));
}
function closeLightbox() {
  if (!lightbox) return;
  lightbox.classList.remove("on");
  setTimeout(() => { lightbox.hidden = true; }, 200);
}

function bindSheetHandlers() {
  if (handlersBound) return;
  handlersBound = true;

  sheet.on("click", "[data-photo]", (e, el) => {
    const target = el || (e && e.target && e.target.closest && e.target.closest("[data-photo]"));
    if (!target || !currentZone) return;
    openLightbox(getZonePhotos(currentZone), Number(target.dataset.photo) || 0);
  });

  sheet.on("click", '[data-action="copy-zone-link"]', async () => {
    if (!currentZone) return;
    const ok = await copyText(buildZoneUrl(currentZone.id));
    showToast(ok ? "📋 تم نسخ رابط المنطقة" : "❌ فشل نسخ الرابط، حاول يدوياً", 2500);
  });
}

document.addEventListener("treezone:selected-hidden", (e) => {
  if (sheet.isOpen && currentZone && String(currentZone.id) === String(e.detail && e.detail.id)) {
    sheet.close();
  }
});

export function initTreeZoneSheet(map) {
  mapInstance = map;
}

export function openTreeZoneSheet(zone, polygon, map, options = {}) {
  if (!zone) return;
  if (map) mapInstance = map;

  currentZone = zone;
  highlightZone(zone.id);

  sheet.setContent(buildContent(zone));
  bindSheetHandlers();
  const track = sheet.body && sheet.body.querySelector("[data-gal-track]");
  if (track) {
    const dots = sheet.body.querySelectorAll(".tzp-gal-dots i");
    track.addEventListener("scroll", () => {
      const w = track.firstElementChild ? track.firstElementChild.offsetWidth : 1;
      const idx = Math.min(dots.length - 1, Math.max(0, Math.round(Math.abs(track.scrollLeft) / (w + 10))));
      dots.forEach((d, k) => d.classList.toggle("on", k === idx));
    }, { passive: true });
  }
  sheet.open();
  setZoneInUrl(zone.id);

  if (mapInstance) fitZoneInView(mapInstance, polygon, zone, { animate: options.animate !== false });

  const requestedId = zone.id;
  const showCount = (count) => {
    const el = sheet.body && sheet.body.querySelector("#treeZoneViews");
    if (el && currentZone && currentZone.id === requestedId) el.textContent = count.toLocaleString("ar-SA-u-nu-latn");
  };

  // نسجّل المشاهدة أولاً، وبعدها نجيب العدد (قبل كده كان العدد يتجاب قبل ما المشاهدة تتسجل فيبان قديم)
  const tracked = markViewedOnce(requestedId) ? trackTreeZoneView(requestedId) : Promise.resolve(false);
  getTreeZoneViewCount(requestedId).then(showCount).catch(() => {});
  tracked
    .then((ok) => (ok ? getTreeZoneViewCount(requestedId).then(showCount) : null))
    .catch(() => {});
}

export function openZoneById(zoneId, options = {}) {
  const entry = getZoneEntry(zoneId);
  if (!entry || !mapInstance) return false;
  openTreeZoneSheet(entry.zone, entry.polygon, mapInstance, options);
  return true;
}
