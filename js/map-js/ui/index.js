"use strict";
/*
 * index.js - floating UI bootstrap
 */

import { createCenterButton } from "./center-button.js";
import { createGPSButton } from "./gps-button.js";
import { createSearchBar, setAddTemporaryMarker } from "./search-bar.js";
import { initShareFeature, addTemporaryMarker } from "./share-location.js";
import { createZoomButtons } from "./zoom-buttons.js";
import { createLayerToggle } from "./layer-toggle.js";
import { openZoneById } from "./tree-zone-sheet.js";

/** Builds the floating UI. Returns a destroy function that tears down every module that supports it. */
export function initUI(mapInstance, treeZonesData, areasData) {
  console.log("جاري تهيئة واجهة المستخدم ...");

  const destroyers = [];
  const mount = (result) => { if (typeof result === "function") destroyers.push(result); };

  mount(createCenterButton(mapInstance));
  mount(createGPSButton(mapInstance));
  mount(createLayerToggle(mapInstance));

  // Wire the temporary-marker helper into the search bar
  setAddTemporaryMarker(addTemporaryMarker);
  mount(createSearchBar(mapInstance, treeZonesData || [], { onSelectZone: openZoneById, areasData }));

  mount(initShareFeature(mapInstance));
  mount(createZoomButtons(mapInstance));

  return function destroyUI() {
    destroyers.splice(0).forEach((destroy) => {
      try { destroy(); } catch (err) { console.warn("[UI] cleanup failed:", err); }
    });
  };
}
