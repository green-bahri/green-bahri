"use strict";

import { showToast } from "./ui/toast.js";
import { SPECIES } from "./config.js";
import { getZonePhotos } from "./zone-photos.js";

const LABEL_MIN_ZOOM = 17;
const AREA_LABEL_MIN_ZOOM = 16;
const FALLBACK_SPECIES_KEY = "other";
const ALL_SPECIES_KEYS = SPECIES.map((s) => s.key);

const ZONE_STYLE = Object.freeze({
  color: "#1e8449",
  fillColor: "#2ecc71",
  fillOpacity: 0.35,
  weight: 2,
  opacity: 0.9
});
const ZONE_STYLE_HOVER = Object.freeze({ ...ZONE_STYLE, fillOpacity: 0.5 });
const ZONE_STYLE_SELECTED = Object.freeze({
  ...ZONE_STYLE,
  color: "#145a32",
  fillOpacity: 0.6,
  weight: 3
});

const TREE_SVG = `
<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
  <path d="M12 2C9.5 2 7.5 3.5 6.5 5.5C4.5 5.5 3 7 3 9C3 10.5 3.8 11.8 5 12.5C4.6 13.2 4.4 13.9 4.4 14.6C4.4 17 6.4 19 8.8 19H11V22H13V19H15.2C17.6 19 19.6 17 19.6 14.6C19.6 13.9 19.4 13.2 19 12.5C20.2 11.8 21 10.5 21 9C21 7 19.5 5.5 17.5 5.5C16.5 3.5 14.5 2 12 2Z"/>
</svg>`;

const treeZonesLayer = L.layerGroup();
const treeZoneLabelsLayer = L.layerGroup();
const areaLabelsLayer = L.layerGroup();

const zoneEntries = new Map();

let osmLayer = null;
let satelliteLayer = null;
let currentBaseLayer = null;
let baseLayerBtn = null;
let zoomHandler = null;
let zoneRenderer = null;

let selectedZoneId = null;
let lastAreasSignature = null;
let lastSignature = null;

let activeSpecies = null;
let filterActive = false;

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

function createHiDpiRenderer(options) {
  const HiDpiCanvas = L.Canvas.extend({
    _update() {
      if (this._map._animatingZoom && this._bounds) return;
      L.Renderer.prototype._update.call(this);

      const b = this._bounds;
      const container = this._container;
      const size = b.getSize();
      const ratio = Math.min(window.devicePixelRatio || 1, 3);

      L.DomUtil.setPosition(container, b.min);
      container.width = Math.round(size.x * ratio);
      container.height = Math.round(size.y * ratio);
      container.style.width = `${size.x}px`;
      container.style.height = `${size.y}px`;
      this._ctx.setTransform(ratio, 0, 0, ratio, -b.min.x * ratio, -b.min.y * ratio);

      this.fire("update");
    }
  });
  return new HiDpiCanvas(options);
}

export function enablePixelSnappedPanning() {
  if (L.Draggable.prototype.__pixelSnapped) return;
  L.Draggable.prototype._updatePosition = function () {
    const e = { originalEvent: this._lastEvent };
    this.fire("predrag", e);
    if (this._element.classList.contains("leaflet-map-pane")) {
      const dpr = window.devicePixelRatio || 1;
      this._newPos.x = Math.round(this._newPos.x * dpr) / dpr;
      this._newPos.y = Math.round(this._newPos.y * dpr) / dpr;
    }
    L.DomUtil.setPosition(this._element, this._newPos);
    this.fire("drag", e);
  };
  L.Draggable.prototype.__pixelSnapped = true;
}

export function initMap(config) {
  const mapInstance = L.map("map", {
    center: config.center,
    zoom: config.zoom,
    minZoom: config.minZoom,
    maxZoom: config.maxZoom,
    zoomControl: false,
    preferCanvas: true
  });
  mapInstance.setMaxBounds(config.bounds);
mapInstance.on("movestart", () => {
  const canvas = mapInstance.getContainer().querySelector('.leaflet-pane canvas');
  if (canvas) canvas.style.visibility = 'hidden';
});
mapInstance.on("moveend", () => {
  const canvas = mapInstance.getContainer().querySelector('.leaflet-pane canvas');
  if (canvas) canvas.style.visibility = 'visible';
});

  zoneRenderer = createHiDpiRenderer({ padding: 0.25 });

  osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: config.maxZoom,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });

  satelliteLayer = L.tileLayer(
  "https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
  {
    subdomains: "0123",
    maxZoom: 19,
    attribution: '&copy; Google'
  }
);

  currentBaseLayer = satelliteLayer;
  currentBaseLayer.addTo(mapInstance);

  treeZonesLayer.addTo(mapInstance);

  zoomHandler = () => updateLabelsVisibility(mapInstance);
  mapInstance.on("zoomend", zoomHandler);
  updateLabelsVisibility(mapInstance);

  addBaseLayerToggle(mapInstance);
  return mapInstance;
}

export function destroyMap(mapInstance) {
  if (mapInstance && zoomHandler) mapInstance.off("zoomend", zoomHandler);
  zoomHandler = null;

  clearZones();
  treeZonesLayer.remove();
  treeZoneLabelsLayer.remove();
  areaLabelsLayer.clearLayers();
  areaLabelsLayer.remove();
  lastAreasSignature = null;

  if (baseLayerBtn) baseLayerBtn.remove();
  baseLayerBtn = null;

  if (window.applyTreeZoneFilters === applyTreeZoneFilters) {
    delete window.applyTreeZoneFilters;
  }
  if (mapInstance) mapInstance.remove();
}

function addBaseLayerToggle(mapInstance) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"/></svg>';
  btn.className = "map-btn base-layer-btn satellite-active";
  btn.title = "تبديل الخريطة";
  btn.setAttribute("aria-label", "تبديل الخريطة");
  document.body.appendChild(btn);
  baseLayerBtn = btn;

  let satelliteOn = true;
  btn.addEventListener("click", () => {
    satelliteOn = !satelliteOn;
    mapInstance.removeLayer(currentBaseLayer);
    currentBaseLayer = satelliteOn ? satelliteLayer : osmLayer;
    btn.classList.toggle("satellite-active", satelliteOn);
    showToast(satelliteOn ? "🛰️ أقمار صناعية" : "🗺️ وضع الخريطة العادية", 2000);
    currentBaseLayer.addTo(mapInstance);
  });
}

function normalizeSpeciesKey(key) {
  return ALL_SPECIES_KEYS.includes(key) ? key : FALLBACK_SPECIES_KEY;
}

function createCountIcon(total, hasPhoto) {
  const cam = hasPhoto ? '<i class="tz-cam" aria-label="فيها صور">\u{1F4F7}</i>' : "";
  return L.divIcon({
    className: "tree-zone-count-marker",
    html: `<div class="tz-count-badge">${TREE_SVG}<span>${total || ""}</span>${cam}</div>`,
    iconSize: [hasPhoto ? 64 : 40, 24],
    iconAnchor: [hasPhoto ? 32 : 20, 12]
  });
}

/* لون المنطقة حسب كثافة الأشجار: من أخضر فاتح إلى زمردي غامق */
function densityStyle(total, max) {
  const t = max > 0 ? Math.min(1, total / max) : 0;
  const mix = (a, b) => Math.round(a + (b - a) * t);
  const fill = `rgb(${mix(168, 11)},${mix(224, 143)},${mix(99, 90)})`;
  const stroke = `rgb(${mix(110, 6)},${mix(190, 88)},${mix(90, 52)})`;
  const base = { ...ZONE_STYLE, fillColor: fill, color: stroke, fillOpacity: 0.32 + t * 0.2 };
  return { base, hover: { ...base, fillOpacity: base.fillOpacity + 0.15 }, selected: { ...base, color: "#f2c94c", weight: 4, fillOpacity: 0.62 } };
}

function makePulse(polygon) {
  return L.marker(polygon.getBounds().getCenter(), {
    icon: L.divIcon({ className: "tz-pulse", html: "<span></span><span></span>", iconSize: [0, 0] }),
    interactive: false, keyboard: false, zIndexOffset: -50
  });
}

function entryStyle(entry) {
  const st = entry.styles || {};
  return entry.id === selectedZoneId ? (st.selected || ZONE_STYLE_SELECTED) : (st.base || ZONE_STYLE);
}

function setEntryVisible(entry, visible) {
  if (entry.visible === visible) return;
  entry.visible = visible;
  if (visible) {
    if (entry.glow) treeZonesLayer.addLayer(entry.glow);
    treeZonesLayer.addLayer(entry.polygon);
    if (entry.label) treeZoneLabelsLayer.addLayer(entry.label);
  } else {
    treeZonesLayer.removeLayer(entry.polygon);
    if (entry.glow) treeZonesLayer.removeLayer(entry.glow);
    if (entry.label) treeZoneLabelsLayer.removeLayer(entry.label);
  }
}

function matchesFilter(entry) {
  if (!filterActive || !activeSpecies) return true;
  for (const key of entry.keys) {
    if (activeSpecies.has(key)) return true;
  }
  return false;
}

function clearZones() {
  zoneEntries.forEach((entry) => entry.polygon.off());
  treeZonesLayer.clearLayers();
  treeZoneLabelsLayer.clearLayers();
  zoneEntries.clear();
  lastSignature = null;
}

export function renderTreeZonesFromData(mapInstance, zonesArray, onZoneClick) {
  const zones = Array.isArray(zonesArray) ? zonesArray : [];

  const signature = zones
    .map((z) => (z && z.updated_at ? `${z.id}@${z.updated_at}` : JSON.stringify(z)))
    .join("|");
  if (signature === lastSignature) return;

  clearZones();
  lastSignature = signature;

  const canHover = !!(window.matchMedia && window.matchMedia("(hover: hover)").matches);

  const boxArea = (z) => {
    const pts = z && Array.isArray(z.polygon) ? z.polygon : [];
    if (pts.length < 3) return 0;
    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    for (const [lat, lng] of pts) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
    return (maxLat - minLat) * (maxLng - minLng);
  };
  const ordered = zones
    .map((zone, index) => ({ zone, index, area: boxArea(zone) }))
    .sort((a, b) => b.area - a.area);

  // حجم المنطقة النسبي بين المناطق المتشابهة الاسم (لربط الصور)
  const norm = (n) => String(n || "").trim();
  const groups = new Map();
  ordered.forEach(({ zone, area }) => { const k = norm(zone && zone.name); if (!k) return; (groups.get(k) || groups.set(k, []).get(k)).push({ zone, area }); });
  groups.forEach((arr) => {
    if (arr.length !== 2 || arr[0].area === arr[1].area) return;
    const [big, small] = arr[0].area > arr[1].area ? arr : [arr[1], arr[0]];
    big.zone._size = "large"; small.zone._size = "small";
  });
  const totalOf = (z) => Object.values((z && z.species_counts) || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  const maxTotal = Math.max(0, ...zones.map(totalOf));

  ordered.forEach(({ zone, index }) => {
    const latlngs = zone && zone.polygon;
    if (!Array.isArray(latlngs) || latlngs.length < 3) return;

    const id = String(zone.id ?? `zone-${index}`);

    const counts =
      zone.species_counts && typeof zone.species_counts === "object" ? zone.species_counts : {};
    let total = 0;
    const keys = new Set();
    for (const [key, raw] of Object.entries(counts)) {
      const n = Number(raw) || 0;
      if (n > 0) {
        total += n;
        keys.add(normalizeSpeciesKey(key));
      }
    }

    const polygon = L.polygon(latlngs, {
      ...ZONE_STYLE,
      renderer: zoneRenderer || undefined,
      noClip: true,
      smoothFactor: 0
    });
    polygon._zone = zone;

    const styles = densityStyle(total, maxTotal);
    polygon.setStyle(styles.base);
    const glow = L.polygon(latlngs, {
      color: styles.base.color, weight: 12, opacity: 0.2, fill: false,
      renderer: zoneRenderer || undefined, interactive: false, noClip: true, smoothFactor: 0, className: "tz-glow"
    });
    const hasPhoto = getZonePhotos(zone).length > 0;

    let label = null;
if (total > 0 || hasPhoto) {
  // إجبار الأيقونة على التواجد في منتصف المضلع الهندسي دائماً
  const center = polygon.getBounds().getCenter();
  
  label = L.marker(center, {
    icon: createCountIcon(total, hasPhoto),
    interactive: false,
    keyboard: false,
    zIndexOffset: 500
  });
}

    const entry = { id, zone, polygon, glow, label, keys, styles, visible: false };
    zoneEntries.set(id, entry);

    if (canHover) {
      polygon.on("mouseover", () => {
        if (entry.id !== selectedZoneId) polygon.setStyle(entry.styles.hover);
      });
      polygon.on("mouseout", () => polygon.setStyle(entryStyle(entry)));
    }

    if (typeof onZoneClick === "function") {
      polygon.on("click", () => onZoneClick(zone, polygon, mapInstance));
    }

    if (entry.id === selectedZoneId) polygon.setStyle(entry.styles.selected);
    setEntryVisible(entry, matchesFilter(entry));
  });

  updateLabelsVisibility(mapInstance);
}

export function highlightZone(zoneId) {
  const previous = zoneEntries.get(selectedZoneId);
  selectedZoneId = zoneId == null ? null : String(zoneId);

  if (previous) previous.polygon.setStyle(entryStyle(previous));

  if (previous && previous.pulse) { previous.pulse.remove(); previous.pulse = null; }

  const next = zoneEntries.get(selectedZoneId);
  if (next) {
    next.polygon.setStyle(next.styles ? next.styles.selected : ZONE_STYLE_SELECTED);
    if (next.visible) next.polygon.bringToFront();
    if (next.visible && treeZonesLayer._map) { next.pulse = makePulse(next.polygon); next.pulse.addTo(treeZonesLayer._map); }
  }
}

export function getZoneEntry(zoneId) {
  const entry = zoneEntries.get(String(zoneId));
  return entry ? { zone: entry.zone, polygon: entry.polygon, visible: entry.visible } : null;
}

function pointInRing(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    if (xi > lng !== xj > lng && lat < ((yj - yi) * (lng - xi)) / (xj - xi) + yi) inside = !inside;
  }
  return inside;
}

export function findZoneAt(latlng) {
  if (!latlng) return null;
  const { lat, lng } = L.latLng(latlng);
  let best = null;
  let bestArea = Infinity;

  zoneEntries.forEach((entry) => {
    const bounds = entry.polygon.getBounds();
    if (!bounds.contains([lat, lng])) return;
    if (!pointInRing(lat, lng, entry.zone.polygon)) return;
    const size = bounds.getNorthEast();
    const sw = bounds.getSouthWest();
    const area = Math.abs((size.lat - sw.lat) * (size.lng - sw.lng));
    if (area < bestArea) { best = entry.zone; bestArea = area; }
  });
  return best;
}

export function updateLabelsVisibility(mapInstance) {
  if (!mapInstance) return;
  const zoom = mapInstance.getZoom();
  toggleLayer(mapInstance, treeZoneLabelsLayer, zoom >= LABEL_MIN_ZOOM);
  toggleLayer(mapInstance, areaLabelsLayer, zoom >= AREA_LABEL_MIN_ZOOM);
}

function toggleLayer(mapInstance, layer, shouldShow) {
  const isShown = mapInstance.hasLayer(layer);
  if (shouldShow && !isShown) mapInstance.addLayer(layer);
  else if (!shouldShow && isShown) mapInstance.removeLayer(layer);
}

export function renderAreasFromData(mapInstance, areasArray) {
  const areas = Array.isArray(areasArray) ? areasArray : [];
  const signature = JSON.stringify(areas);
  if (signature === lastAreasSignature) return;
  lastAreasSignature = signature;

  areaLabelsLayer.clearLayers();

  areas.forEach((area) => {
    const name = area && (area.name || area.name_ar);
    const lat = parseFloat(area && area.lat);
    const lng = parseFloat(area && area.lng);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

    L.marker([lat, lng], {
      icon: L.divIcon({
        className: "map-area-label",
        html: `<span class="map-area-label__text">${escapeHtml(name)}</span>`,
        iconSize: [0, 0]
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: -100
    }).addTo(areaLabelsLayer);
  });

  updateLabelsVisibility(mapInstance);
}

export function applyTreeZoneFilters(filters) {
  const species = filters && filters.species;
  const selected = new Set(Array.isArray(species) ? species : ALL_SPECIES_KEYS);

  activeSpecies = selected;
  filterActive = ALL_SPECIES_KEYS.some((key) => !selected.has(key));

  zoneEntries.forEach((entry) => setEntryVisible(entry, matchesFilter(entry)));

  const openEntry = zoneEntries.get(selectedZoneId);
  if (openEntry && !openEntry.visible) {
    document.dispatchEvent(new CustomEvent("treezone:selected-hidden", { detail: { id: selectedZoneId } }));
  }
}

window.applyTreeZoneFilters = applyTreeZoneFilters;
