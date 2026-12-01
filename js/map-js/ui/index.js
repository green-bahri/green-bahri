"use strict";

import { createCenterButton } from "./center-button.js";
import { createGPSButton } from "./gps-button.js";
import { createSearchBar, setAddTemporaryMarker } from "./search-bar.js";
import { initShareFeature, addTemporaryMarker } from "./share-location.js";
import { createZoomButtons } from "./zoom-buttons.js";
import { createLayerToggle } from "./layer-toggle.js";
import { openZoneById } from "./tree-zone-sheet.js";

export function initUI(mapInstance, treeZonesData, areasData) {
  console.log("جاري تهيئة واجهة المستخدم ...");

  const destroyers = [];
  const mount = (result) => { if (typeof result === "function") destroyers.push(result); };

  mount(createCenterButton(mapInstance));
  mount(createGPSButton(mapInstance));
  mount(createLayerToggle(mapInstance));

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
