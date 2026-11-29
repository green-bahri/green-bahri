"use strict";
/*
 * map.js - map setup, tree-zone polygons, count labels and species filtering
 */

import { showToast } from "./ui/toast.js";
import { SPECIES } from "./config.js";

/* ═══════════════════════════════════════════════════════════
   Constants
   ═══════════════════════════════════════════════════════════ */
const LABEL_MIN_ZOOM = 17;       // zone tree-count labels
const AREA_LABEL_MIN_ZOOM = 16;  // building / place name labels (from the `areas` table)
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

const TREE_SVG =
  '<svg viewBox="0 0 24 24" width="12" height="12" fill="#145a32" aria-hidden="true"><path d="M12 2L4 14h5v5h6v-5h5L12 2z"/></svg>';

/* ═══════════════════════════════════════════════════════════
   Module state
   ═══════════════════════════════════════════════════════════ */
const treeZonesLayer = L.layerGroup();
const treeZoneLabelsLayer = L.layerGroup(); // separate group so labels can be toggled by zoom
const areaLabelsLayer = L.layerGroup();     // building / place names, toggled by zoom

/** zoneId -> { id, zone, polygon, label, keys:Set<string>, visible:boolean } */
const zoneEntries = new Map();

let osmLayer = null;
let satelliteLayer = null;
let currentBaseLayer = null;
let baseLayerBtn = null;
let zoomHandler = null;
let zoneRenderer = null; // shared canvas renderer with extra padding (fewer edge repaints while panning)

let selectedZoneId = null;
let lastAreasSignature = null;
let lastSignature = null; // skips re-rendering identical data (cache -> fresh refresh)

let activeSpecies = null; // Set<string> | null
let filterActive = false;

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

/**
 * Leaflet's canvas renderer scales the bitmap by 2 on ANY retina screen. On phones with a
 * devicePixelRatio of 2.625 / 3 the browser then resamples the canvas, which makes thin polygon
 * edges blur and shimmer against the crisp tiles. This renderer uses the real device ratio.
 * Written against Leaflet 1.9.x internals (L.Canvas._update).
 */
function createHiDpiRenderer(options) {
  const HiDpiCanvas = L.Canvas.extend({
    _update() {
      if (this._map._animatingZoom && this._bounds) return;
      L.Renderer.prototype._update.call(this);

      const b = this._bounds;
      const container = this._container;
      const size = b.getSize();
      const ratio = Math.min(window.devicePixelRatio || 1, 3); // cap: keeps the bitmap under iOS limits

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

/**
 * EXPERIMENT (enabled with ?snap=1 in main.js): while dragging, Leaflet translates the map pane by
 * fractional CSS pixels, so thin canvas lines get resampled differently from tiles. This rounds the
 * drag offset to whole DEVICE pixels. Overrides L.Draggable#_updatePosition (Leaflet 1.9.x).
 */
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

/* ═══════════════════════════════════════════════════════════
   Map initialisation
   ═══════════════════════════════════════════════════════════ */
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

  // Default padding is 0.1, which forces a re-center/repaint almost immediately during a pan.
  // 0.25 keeps the canvas well under iOS's canvas size limit while removing the visible "jump".
  zoneRenderer = createHiDpiRenderer({ padding: 0.25 });

  osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: config.maxZoom,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });

  satelliteLayer = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.esri.com">Esri</a>'
    }
  );

  currentBaseLayer = satelliteLayer;
  currentBaseLayer.addTo(mapInstance);

  treeZonesLayer.addTo(mapInstance);
  // The labels group is added/removed by updateLabelsVisibility, not here.

  zoomHandler = () => updateLabelsVisibility(mapInstance);
  mapInstance.on("zoomend", zoomHandler);
  updateLabelsVisibility(mapInstance);

  addBaseLayerToggle(mapInstance);
  return mapInstance;
}

/** Tears everything down (listeners, layers, DOM we created). Safe to call once per page lifetime. */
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

/* ═══════════════════════════════════════════════════════════
   Helpers
   ═══════════════════════════════════════════════════════════ */
function normalizeSpeciesKey(key) {
  return ALL_SPECIES_KEYS.includes(key) ? key : FALLBACK_SPECIES_KEY;
}

function createCountIcon(total) {
  return L.divIcon({
    className: "tree-zone-count-marker",
    html: `<div class="tz-count-badge">${TREE_SVG}<span>${total}</span></div>`,
    iconSize: [40, 24],
    iconAnchor: [20, 12]
  });
}

function entryStyle(entry) {
  return entry.id === selectedZoneId ? ZONE_STYLE_SELECTED : ZONE_STYLE;
}

function setEntryVisible(entry, visible) {
  if (entry.visible === visible) return;
  entry.visible = visible;
  if (visible) {
    treeZonesLayer.addLayer(entry.polygon);
    if (entry.label) treeZoneLabelsLayer.addLayer(entry.label);
  } else {
    treeZonesLayer.removeLayer(entry.polygon);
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

/* ═══════════════════════════════════════════════════════════
   Rendering: polygons + count labels
   ═══════════════════════════════════════════════════════════ */
export function renderTreeZonesFromData(mapInstance, zonesArray, onZoneClick) {
  const zones = Array.isArray(zonesArray) ? zonesArray : [];

  // Cache-first loading renders twice (cache, then fresh). Skip if nothing changed.
  const signature = zones
    .map((z) => (z && z.updated_at ? `${z.id}@${z.updated_at}` : JSON.stringify(z)))
    .join("|");
  if (signature === lastSignature) return;

  clearZones();
  lastSignature = signature;

  const canHover = !!(window.matchMedia && window.matchMedia("(hover: hover)").matches);

  // Draw large zones first so small zones nested inside/over them end up on top (and stay tappable)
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

  ordered.forEach(({ zone, index }) => {
    const latlngs = zone && zone.polygon;
    if (!Array.isArray(latlngs) || latlngs.length < 3) return;

    const id = String(zone.id ?? `zone-${index}`);

    // Total + set of species present (count > 0)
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
      // Leaflet re-clips and re-simplifies polygons after every pan; for campus-sized zones that
      // can nudge vertices by ~1px. Zones are small, so draw the exact geometry every time.
      noClip: true,
      smoothFactor: 0
    });
    polygon._zone = zone;

    // Non-interactive count label at the centroid (falls back to polygon centre)
    let label = null;
    if (total > 0) {
      const lat = parseFloat(zone.lat);
      const lng = parseFloat(zone.lng);
      const center =
        Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : polygon.getBounds().getCenter();
      label = L.marker(center, {
        icon: createCountIcon(total),
        interactive: false,
        keyboard: false,
        zIndexOffset: 500
      });
    }

    const entry = { id, zone, polygon, label, keys, visible: false };
    zoneEntries.set(id, entry);

    // Hover is mouse-only: touch devices would leave the polygon "stuck" highlighted after a tap
    if (canHover) {
      polygon.on("mouseover", () => {
        if (entry.id !== selectedZoneId) polygon.setStyle(ZONE_STYLE_HOVER);
      });
      polygon.on("mouseout", () => polygon.setStyle(entryStyle(entry)));
    }

    if (typeof onZoneClick === "function") {
      polygon.on("click", () => onZoneClick(zone, polygon, mapInstance));
    }

    if (entry.id === selectedZoneId) polygon.setStyle(ZONE_STYLE_SELECTED);
    setEntryVisible(entry, matchesFilter(entry));
  });

  updateLabelsVisibility(mapInstance);
}

/** Highlights one zone (by id) and clears the previous highlight. Pass null to clear. */
export function highlightZone(zoneId) {
  const previous = zoneEntries.get(selectedZoneId);
  selectedZoneId = zoneId == null ? null : String(zoneId);

  if (previous) previous.polygon.setStyle(entryStyle(previous));

  const next = zoneEntries.get(selectedZoneId);
  if (next) {
    next.polygon.setStyle(ZONE_STYLE_SELECTED);
    if (next.visible) next.polygon.bringToFront();
  }
}

/* ═══════════════════════════════════════════════════════════
   Zone lookups (deep links, search, GPS "which zone am I in")
   ═══════════════════════════════════════════════════════════ */
export function getZoneEntry(zoneId) {
  const entry = zoneEntries.get(String(zoneId));
  return entry ? { zone: entry.zone, polygon: entry.polygon, visible: entry.visible } : null;
}

// Ray casting; ring items are [lat, lng]
function pointInRing(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    if (xi > lng !== xj > lng && lat < ((yj - yi) * (lng - xi)) / (xj - xi) + yi) inside = !inside;
  }
  return inside;
}

/** Returns the zone containing the point (the smallest one if zones overlap), or null. */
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

/* ═══════════════════════════════════════════════════════════
   Labels: hidden below zoom 17, shown at zoom >= 17
   Adding/removing the whole group only happens when the threshold
   is crossed, so panning and in-range zooming cost nothing extra.
   ═══════════════════════════════════════════════════════════ */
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

/* ═══════════════════════════════════════════════════════════
   Areas: building / place name labels from the `areas` table (name, lat, lng).
   Non-interactive text markers shown from zoom 16.
   ═══════════════════════════════════════════════════════════ */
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
        iconSize: [0, 0] // text is centered/styled in CSS around the point
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: -100
    }).addTo(areaLabelsLayer);
  });

  updateLabelsVisibility(mapInstance);
}

/* ═══════════════════════════════════════════════════════════
   Filtering by species
   - All species selected  -> everything is visible (including zones with no counts)
   - Otherwise             -> only zones with count > 0 for at least one selected species
   - Nothing selected      -> everything is hidden
   The filter is remembered, so background data refreshes keep it applied.
   ═══════════════════════════════════════════════════════════ */
export function applyTreeZoneFilters(filters) {
  const species = filters && filters.species;
  const selected = new Set(Array.isArray(species) ? species : ALL_SPECIES_KEYS);

  activeSpecies = selected;
  filterActive = ALL_SPECIES_KEYS.some((key) => !selected.has(key));

  zoneEntries.forEach((entry) => setEntryVisible(entry, matchesFilter(entry)));

  // Let the sheet close itself if the open zone was just filtered out
  const openEntry = zoneEntries.get(selectedZoneId);
  if (openEntry && !openEntry.visible) {
    document.dispatchEvent(new CustomEvent("treezone:selected-hidden", { detail: { id: selectedZoneId } }));
  }
}

// Backwards-compatible global used by older code paths
window.applyTreeZoneFilters = applyTreeZoneFilters;
