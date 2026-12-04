"use strict";

import { BottomSheet } from "./bottom-sheet.js";
import { showToast } from "./toast.js";
import { getTreeZoneViewCount } from "../api.js";
import { trackTreeZoneView } from "../analytics.js";
import { SPECIES } from "../config.js";
import { highlightZone, getZoneEntry } from "../map.js";
import { setZoneInUrl, buildZoneUrl } from "../url-state.js";
import { copyText } from "../utils.js";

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
  let total = 0;
  let breakdownHtml = "";

  if (zone.species_counts) {
    for (const [key, count] of Object.entries(zone.species_counts)) {
      const num = Number(count) || 0;
      if (num > 0) {
        total += num;
        breakdownHtml += `
          <div class="tree-zone-species-row">
            <span class="tz-species-name">${escapeHtml(getSpeciesName(key))}</span>
            <span class="tz-species-count">${num}</span>
          </div>
        `;
      }
    }
  }

  return `
    <h3 class="bs__title">${escapeHtml(zone.name)}</h3>
    ${zone.college ? `<div class="tz-college">
      <span class="tz-college-label">الكلية المسؤولة</span>
      <span class="tz-college-name">${escapeHtml(zone.college)}</span>
    </div>` : ""}

    <div class="tree-zone-total-box">
      <span class="tree-zone-total-num">${total}</span>
      <span class="tree-zone-total-lbl">إجمالي الأشجار</span>
    </div>

    <div class="tree-zone-view-counter" style="text-align:center; font-size:12px; color:#6b7280; margin-bottom:16px;">
      <span id="treeZoneViews">...</span> مشاهدة
    </div>

    ${total ? `<div class="tree-zone-breakdown">${breakdownHtml}</div>` : `<p class="tree-zone-empty">لا توجد أشجار مسجلة هنا بعد.</p>`}

    <button type="button" class="tz-share-btn" data-action="copy-zone-link">نسخ رابط المنطقة</button>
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

  const { top, bottom } = getFitPadding(map);
  const paddingTopLeft = L.point(SIDE_PADDING, top);
  const paddingBottomRight = L.point(SIDE_PADDING, bottom);

  const fitZoom = map.getBoundsZoom(bounds, false, paddingTopLeft.add(paddingBottomRight));

  const maxZoom = Math.min(fitZoom, Math.max(MAX_FIT_ZOOM, map.getZoom()));

  map.fitBounds(bounds, {
    paddingTopLeft,
    paddingBottomRight,
    maxZoom,
    animate: animate && !prefersReducedMotion(),
    duration: FIT_DURATION
  });
}

function bindSheetHandlers() {
  if (handlersBound) return;
  handlersBound = true;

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
