"use strict";
/*
 * tree-zone-sheet.js - tree zone statistics sheet + map framing + deep link sync
 */

import { BottomSheet } from "./bottom-sheet.js";
import { showToast } from "./toast.js";
import { getTreeZoneViewCount } from "../api.js";
import { trackTreeZoneView } from "../analytics.js";
import { SPECIES } from "../config.js";
import { highlightZone, getZoneEntry } from "../map.js";
import { setZoneInUrl, buildZoneUrl } from "../url-state.js";
import { copyText } from "../utils.js";

/* Framing constants */
const MAX_FIT_ZOOM = 18;      // never zoom IN past this when framing a zone
const SIDE_PADDING = 16;      // px left/right
const TOP_GAP = 12;           // px below the search bar
const SHEET_GAP = 16;         // px above the bottom sheet
const MAX_SHEET_RATIO = 0.6;  // sheet never reserves more than 60% of the map height
const MAX_TOP_RATIO = 0.25;
const MIN_VISIBLE_PX = 120;   // minimum map height left for the polygon
const FIT_DURATION = 0.5;     // seconds

let currentZone = null;
let mapInstance = null;
let handlersBound = false;

/* Count a zone view once per browser session, not on every tap */
const VIEWED_KEY = "tz-viewed";
const viewedZones = new Set();
try {
  JSON.parse(sessionStorage.getItem(VIEWED_KEY) || "[]").forEach((id) => viewedZones.add(String(id)));
} catch (_) { /* storage unavailable: in-memory only */ }

function markViewedOnce(zoneId) {
  const id = String(zoneId);
  if (viewedZones.has(id)) return false;
  viewedZones.add(id);
  try { sessionStorage.setItem(VIEWED_KEY, JSON.stringify([...viewedZones])); } catch (_) {}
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

/* ═══════════════════════════════════════════════════════════
   Map framing
   ═══════════════════════════════════════════════════════════ */
function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Padding that keeps the polygon in the part of the map NOT covered by the search bar (top)
 * or the bottom sheet (bottom). Clamped so a tall sheet can never leave zero/negative room.
 */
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

  // Cap at 18 so tiny polygons don't over-zoom; if the user is already zoomed deeper,
  // don't zoom them back OUT just to satisfy the cap.
  const maxZoom = Math.min(fitZoom, Math.max(MAX_FIT_ZOOM, map.getZoom()));

  map.fitBounds(bounds, {
    paddingTopLeft,
    paddingBottomRight,
    maxZoom,
    animate: animate && !prefersReducedMotion(),
    duration: FIT_DURATION
  });
}

/* ═══════════════════════════════════════════════════════════
   Sheet actions
   ═══════════════════════════════════════════════════════════ */
function bindSheetHandlers() {
  if (handlersBound) return;
  handlersBound = true;

  sheet.on("click", '[data-action="copy-zone-link"]', async () => {
    if (!currentZone) return;
    const ok = await copyText(buildZoneUrl(currentZone.id));
    showToast(ok ? "📋 تم نسخ رابط المنطقة" : "❌ فشل نسخ الرابط، حاول يدوياً", 2500);
  });
}

// If the species filter hides the zone whose sheet is open, close the sheet
document.addEventListener("treezone:selected-hidden", (e) => {
  if (sheet.isOpen && currentZone && String(currentZone.id) === String(e.detail && e.detail.id)) {
    sheet.close();
  }
});

/* ═══════════════════════════════════════════════════════════
   Public API
   ═══════════════════════════════════════════════════════════ */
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

  // Must run after open(): the padding depends on the sheet's real height
  if (mapInstance) fitZoneInView(mapInstance, polygon, zone, { animate: options.animate !== false });

  const requestedId = zone.id;
  getTreeZoneViewCount(requestedId)
    .then((count) => {
      const el = sheet.body && sheet.body.querySelector("#treeZoneViews");
      if (el && currentZone && currentZone.id === requestedId) {
        el.textContent = count.toLocaleString("ar-SA");
      }
    })
    .catch(() => {});

  if (markViewedOnce(requestedId)) trackTreeZoneView(requestedId);
}

/** Opens a zone by id (search results, ?zone= deep links). Returns false if the zone isn't on the map. */
export function openZoneById(zoneId, options = {}) {
  const entry = getZoneEntry(zoneId);
  if (!entry || !mapInstance) return false;
  openTreeZoneSheet(entry.zone, entry.polygon, mapInstance, options);
  return true;
}
