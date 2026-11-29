"use strict";
/*
 * main.js - map entry point
 *
 * Debug flags (URL query):
 *   ?debug=1  exposes the Leaflet map as window.__map for console experiments
 *   ?snap=1   rounds map-pane dragging to whole device pixels (pan-jitter experiment)
 */

import { CONFIG } from "./config.js";
import {
  initMap,
  destroyMap,
  renderTreeZonesFromData,
  renderAreasFromData,
  enablePixelSnappedPanning
} from "./map.js";
import { loadTreeZonesData, loadAreasData, getZonesLoadSource, stopAllSync } from "./api.js";
import { initAnalytics } from "./analytics.js";
import { readZoneParam } from "./url-state.js";
import { initUI } from "./ui/index.js";
import { initTreeZoneSheet, openTreeZoneSheet, openZoneById } from "./ui/tree-zone-sheet.js";
import { showToast } from "./ui/toast.js";
import { initOffline } from "./offline.js";

const RESIZE_DEBOUNCE_MS = 150;

function relocateMapControls() {
  const host = document.getElementById("map-page");
  if (!host) return;
  const selectors = [".gps-btn", ".center-btn", ".zoom-container", ".menu-btn", ".base-layer-btn", ".search-container"];
  selectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      if (el.parentElement !== host) host.appendChild(el);
    });
  });
}

function measureNav() {
  const navWrap = document.querySelector(".nav-wrap");
  if (!navWrap) return;
  const h = Math.ceil(navWrap.getBoundingClientRect().height);
  document.documentElement.style.setProperty("--nav-h", `${h}px`);
}

function hideSkeleton() {
  const skeleton = document.getElementById("skeleton-loader");
  if (!skeleton) return;
  skeleton.classList.add("hidden");
  setTimeout(() => skeleton.remove(), 600);
}

/**
 * Keeps Leaflet's cached container size in sync (mobile keyboard, rotation, resize).
 * One debounced handler; never resizes mid-pan/zoom (that causes visible shaking).
 * invalidateSize() is a cheap no-op when the container size did not actually change.
 */
function bindMapResize(mapInstance, signal) {
  let timer = null;
  let moving = false;
  let pending = false;

  const apply = () => {
    if (moving) { pending = true; return; }
    mapInstance.invalidateSize({ pan: false });
  };
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(apply, RESIZE_DEBOUNCE_MS);
  };
  const onMoveStart = () => { moving = true; };
  const onMoveEnd = () => {
    moving = false;
    if (pending) { pending = false; mapInstance.invalidateSize({ pan: false }); }
  };

  mapInstance.on("movestart zoomstart", onMoveStart);
  mapInstance.on("moveend zoomend", onMoveEnd);
  window.addEventListener("resize", refresh, { signal });
  window.addEventListener("orientationchange", refresh, { signal });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", refresh, { signal });

  signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      mapInstance.off("movestart zoomstart", onMoveStart);
      mapInstance.off("moveend zoomend", onMoveEnd);
    },
    { once: true }
  );
}

async function start() {
  console.log("🌳 أشجار بحري — بدء التهيئة");
  document.body.classList.add("on-map-page");

  const params = new URLSearchParams(window.location.search);
  if (params.has("snap")) enablePixelSnappedPanning(); // must run before the map is created

  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const teardown = [initOffline(), initAnalytics()];

  measureNav();
  window.addEventListener("load", measureNav, { signal });
  window.addEventListener("resize", measureNav, { signal });
  if ("ResizeObserver" in window) {
    const navWrap = document.querySelector(".nav-wrap");
    if (navWrap) {
      const observer = new ResizeObserver(measureNav);
      observer.observe(navWrap);
      teardown.push(() => observer.disconnect());
    }
  }

  let mapInstance = null;

  // Full teardown only when the page is really going away (not when it enters the bfcache)
  window.addEventListener(
    "pagehide",
    (e) => {
      if (e.persisted) return;
      lifecycle.abort();
      stopAllSync();
      teardown.forEach((fn) => { try { fn(); } catch (_) { /* best effort */ } });
      if (mapInstance) destroyMap(mapInstance);
    },
    { signal }
  );

  // Arrays are mutated in place on refresh, so the search bar (which holds the references) stays current
  const zonesData = [];
  const areasData = [];

  // ?zone=<uuid> deep link: open once the zone exists in the loaded data
  let pendingZoneId = readZoneParam();
  const tryOpenPendingZone = () => {
    if (!pendingZoneId) return;
    const exists = zonesData.some((z) => String(z.id) === pendingZoneId);
    if (exists) {
      const id = pendingZoneId;
      pendingZoneId = null;
      openZoneById(id, { animate: false });
    } else if (getZonesLoadSource() === "network") {
      // Server data is authoritative: the zone really isn't there (deleted / deactivated)
      pendingZoneId = null;
      showToast("⚠️ المنطقة المطلوبة غير موجودة", 3000);
    }
    // else: cache only -> wait for the fresh data
  };

  let syncErrorShown = false;
  const onSyncError = () => {
    if (syncErrorShown) return;
    syncErrorShown = true;
    showToast("تعذّر تحديث البيانات، يتم عرض آخر نسخة محفوظة", 3500);
  };

  try {
    mapInstance = initMap(CONFIG);
    if (params.has("debug")) window.__map = mapInstance;
    bindMapResize(mapInstance, signal);
    initTreeZoneSheet(mapInstance);

    // Building / place names load independently; they are non-critical
    const applyAreas = (items) => {
      areasData.splice(0, areasData.length, ...items);
      renderAreasFromData(mapInstance, areasData);
    };
    loadAreasData(applyAreas).then(applyAreas).catch((err) => console.warn("[Areas]", err));

    // Cache-first, then a background refresh (the renderer skips identical data)
    const applyZones = (items) => {
      zonesData.splice(0, zonesData.length, ...items);
      window._currentTreeZones = zonesData;
      renderTreeZonesFromData(mapInstance, zonesData, openTreeZoneSheet);
      relocateMapControls();
      tryOpenPendingZone();
    };

    const initial = await loadTreeZonesData(applyZones, { onSyncError });
    zonesData.splice(0, zonesData.length, ...initial);
    window._currentTreeZones = zonesData;
    renderTreeZonesFromData(mapInstance, zonesData, openTreeZoneSheet);

    teardown.push(initUI(mapInstance, zonesData, areasData));
    relocateMapControls();
    tryOpenPendingZone();
  } catch (error) {
    console.error("❌ خطأ حرج:", error);
  } finally {
    hideSkeleton();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", start);
} else {
  start();
}
