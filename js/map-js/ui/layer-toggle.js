"use strict";
/*
 * layer-toggle.js - species filter menu
 */

import { SPECIES } from "../config.js";
import { applyTreeZoneFilters } from "../map.js";

const GROUP_TITLE_STYLE = "font-weight:bold; margin-top:8px; font-size:12px; color:#666;";

/** Builds the filter button + menu. Returns a destroy() function that removes every listener and node. */
export function createLayerToggle(mapInstance) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;

  const filterState = { species: SPECIES.map((s) => s.key) };
  window.treeZoneFilterState = filterState;

  /* Button */
  const btn = document.createElement("button");
  btn.type = "button";
  btn.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M11.99 18.54l-7.37-5.73L3 14.07l9 7 9-7-1.63-1.27-7.38 5.74zM12 16l7.36-5.73L21 9l-9-7-9 7 1.63 1.27L12 16z"/></svg>';
  btn.className = "layer-btn";
  btn.setAttribute("aria-label", "فلترة حسب النوع");
  btn.setAttribute("aria-haspopup", "true");
  btn.setAttribute("aria-expanded", "false");
  document.body.appendChild(btn);

  /* Menu */
  const menu = document.createElement("div");
  menu.className = "menu-btn";
  document.body.appendChild(menu);

  const titleEl = document.createElement("div");
  titleEl.style.cssText = GROUP_TITLE_STYLE;
  titleEl.textContent = "النوع";
  menu.appendChild(titleEl);

  SPECIES.forEach(({ key, ar }) => {
    const row = document.createElement("label");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = true;
    cb.dataset.group = "species";
    cb.value = key;
    row.appendChild(cb);
    row.appendChild(document.createTextNode("\u00A0" + ar));
    menu.appendChild(row);
  });

  /* State helpers */
  const isMenuOpen = () => menu.style.display === "block";

  function setMenuOpen(open) {
    menu.style.display = open ? "block" : "none";
    btn.setAttribute("aria-expanded", String(open));
  }

  function readCheckedValues(groupKey) {
    return Array.from(menu.querySelectorAll(`input[data-group="${groupKey}"]:checked`)).map(
      (cb) => cb.value
    );
  }

  function isFilterActive() {
    return menu.querySelector('input[type="checkbox"]:not(:checked)') !== null;
  }

  /* One delegated listener for all checkboxes (no per-checkbox listeners to clean up) */
  menu.addEventListener(
    "change",
    (e) => {
      if (!e.target.matches('input[data-group="species"]')) return;

      filterState.species = readCheckedValues("species");
      btn.classList.toggle("active", isFilterActive());
      applyTreeZoneFilters({ species: [...filterState.species] });
    },
    { signal }
  );

  btn.addEventListener(
    "click",
    (e) => {
      e.stopPropagation();
      setMenuOpen(!isMenuOpen());
    },
    { signal }
  );

  document.addEventListener(
    "click",
    (e) => {
      if (!btn.contains(e.target) && !menu.contains(e.target)) setMenuOpen(false);
    },
    { signal }
  );

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && isMenuOpen()) setMenuOpen(false);
    },
    { signal }
  );

  const closeOnMapClick = () => setMenuOpen(false);
  mapInstance.on("click", closeOnMapClick);

  /* Cleanup */
  return function destroy() {
    lifecycle.abort();
    mapInstance.off("click", closeOnMapClick);
    btn.remove();
    menu.remove();
    if (window.treeZoneFilterState === filterState) delete window.treeZoneFilterState;
  };
}
