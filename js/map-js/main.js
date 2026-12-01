"use strict";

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
  if (params.has("snap")) enablePixelSnappedPanning();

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

  window.addEventListener(
    "pagehide",
    (e) => {
      if (e.persisted) return;
      lifecycle.abort();
      stopAllSync();
      teardown.forEach((fn) => { try { fn(); } catch (_) { } });
      if (mapInstance) destroyMap(mapInstance);
    },
    { signal }
  );

  const zonesData = [];
  const areasData = [];

  let pendingZoneId = readZoneParam();
  const tryOpenPendingZone = () => {
    if (!pendingZoneId) return;
    const exists = zonesData.some((z) => String(z.id) === pendingZoneId);
    if (exists) {
      const id = pendingZoneId;
      pendingZoneId = null;
      openZoneById(id, { animate: false });
    } else if (getZonesLoadSource() === "network") {
      pendingZoneId = null;
      showToast("⚠️ المنطقة المطلوبة غير موجودة", 3000);
    }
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

    const applyAreas = (items) => {
      areasData.splice(0, areasData.length, ...items);
      renderAreasFromData(mapInstance, areasData);
    };
    loadAreasData(applyAreas).then(applyAreas).catch((err) => console.warn("[Areas]", err));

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
