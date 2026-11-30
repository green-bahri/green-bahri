"use strict";
/*
 * search-bar.js - search zones (name or code) and areas (buildings / places), Arabic-aware,
 * plus pasted share links (?zone=<uuid> or ?lat=&lng=)
 */

import { CONFIG } from "../config.js";
import { showToast } from "./toast.js";
import { isUuid, normalizeWithMap, normalizeQuery } from "../utils.js";

let tempMarkerFn = null;
export function setAddTemporaryMarker(fn) { tempMarkerFn = fn; }

const MAX_RESULTS = 30;
const DEBOUNCE_MS = 250;
const KEYBOARD_SETTLE_MS = 300; // let the mobile keyboard finish closing before framing the map

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}

/** Highlights the matched part in the ORIGINAL name even though matching ran on normalized text. */
function highlight(name, queryNorm) {
  const { text, map } = normalizeWithMap(name);
  const start = text.indexOf(queryNorm);
  if (start === -1) return escapeHtml(name);
  const from = map[start];
  const to = map[start + queryNorm.length - 1] + 1;
  return (
    escapeHtml(name.slice(0, from)) +
    "<mark>" + escapeHtml(name.slice(from, to)) + "</mark>" +
    escapeHtml(name.slice(to))
  );
}

/** Items whose name (or code) contains the normalized query, best matches first. */
function findMatches(items, queryNorm, getName, getCode) {
  const scored = [];
  for (const item of items) {
    const name = getName(item);
    if (!name) continue;
    const nameIdx = normalizeWithMap(name).text.indexOf(queryNorm);
    const code = getCode ? getCode(item) : "";
    const codeIdx = code ? normalizeWithMap(code).text.indexOf(queryNorm) : -1;
    if (nameIdx === -1 && codeIdx === -1) continue;
    scored.push({ item, rank: nameIdx !== -1 ? nameIdx : 1000 + codeIdx });
  }
  // Earlier matches first, then alphabetical (Arabic collation)
  scored.sort((a, b) => a.rank - b.rank || String(getName(a.item)).localeCompare(String(getName(b.item)), "ar"));
  return scored.map((s) => s.item);
}

const zoneName = (z) => (z && z.name ? String(z.name) : "");
const zoneCode = (z) => (z && z.code ? String(z.code) : "");
const areaName = (a) => (a && (a.name || a.name_ar) ? String(a.name || a.name_ar) : "");
const areaKey = (a, index) => String(a && a.id != null ? a.id : `area-${index}`);

/** Recognizes pasted share links. Returns { type: 'zone'|'coords'|'invalid-zone', ... } or null. */
function parseLocationInput(raw) {
  if (!/^https?:\/\//i.test(raw) && !/[?&](zone|lat)=/i.test(raw)) return null;

  let url;
  try { url = new URL(raw, window.location.origin); } catch (_) { return null; }

  const zoneParam = url.searchParams.get("zone");
  if (zoneParam) {
    return isUuid(zoneParam) ? { type: "zone", id: zoneParam.trim() } : { type: "invalid-zone" };
  }

  const lat = parseFloat(url.searchParams.get("lat"));
  const lng = parseFloat(url.searchParams.get("lng"));
  const zoom = parseInt(url.searchParams.get("z"), 10);
  if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
    return { type: "coords", lat, lng, zoom: !isNaN(zoom) ? zoom : null };
  }
  return null;
}

/**
 * @param treeZonesData  zones array. It is read on every search, so in-place updates
 *                       (main.js splices fresh data into it) are picked up automatically.
 * @param options.areasData  areas array (building / place names), also read on every search
 * @param options.onSelectZone(zoneId) => boolean   opens the zone (sheet + framing)
 * @returns destroy function
 */
export function createSearchBar(mapInstance, treeZonesData, { onSelectZone, areasData } = {}) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  const searchContainer = document.createElement("div");
  searchContainer.className = "search-container";
  searchContainer.innerHTML = `
    <span class="search-icon"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg></span>
    <input type="text" class="search-input" placeholder="ابحث باسم المنطقة..." autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false">
    <span class="search-clear" role="button" aria-label="مسح البحث">✕</span>
  `;
  document.body.appendChild(searchContainer);

  const searchInput = searchContainer.querySelector(".search-input");
  const searchClear = searchContainer.querySelector(".search-clear");
  const dropdown = document.createElement("div");
  dropdown.className = "search-dropdown";
  dropdown.setAttribute("role", "listbox");
  searchContainer.appendChild(dropdown);

  let debounceTimer = null;
  let activeIndex = -1;

  const getAreas = () => (Array.isArray(areasData) ? areasData : []);
  const getItems = () => Array.from(dropdown.querySelectorAll(".search-item[data-kind]"));

  function hideDropdown() {
    dropdown.style.display = "none";
    searchInput.setAttribute("aria-expanded", "false");
    activeIndex = -1;
  }

  function showDropdown() {
    dropdown.style.display = "block";
    searchInput.setAttribute("aria-expanded", "true");
  }

  function setActive(index) {
    const items = getItems();
    if (!items.length) { activeIndex = -1; return; }
    activeIndex = (index + items.length) % items.length;
    items.forEach((el, i) => {
      const on = i === activeIndex;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-selected", String(on));
    });
    items[activeIndex].scrollIntoView({ block: "nearest" });
  }

  function clearInput() {
    searchInput.value = "";
    searchClear.style.display = "none";
    hideDropdown();
  }

  function focusZone(zone) {
    const opened = typeof onSelectZone === "function" ? onSelectZone(zone.id) : false;
    if (!opened && zone.lat && zone.lng) mapInstance.flyTo([zone.lat, zone.lng], 17, { duration: 0.8 });
  }

  function selectZone(zone) {
    searchInput.value = zone.name;
    searchClear.style.display = "block";
    hideDropdown();

    // If the keyboard is open, wait for it to close so the map size (and fit padding) is final
    const vv = window.visualViewport;
    const keyboardLikelyOpen = !!vv && vv.height < window.innerHeight - 100;
    searchInput.blur();
    if (keyboardLikelyOpen) later(() => focusZone(zone), KEYBOARD_SETTLE_MS);
    else focusZone(zone);
  }

  function selectArea(area) {
    const lat = parseFloat(area.lat);
    const lng = parseFloat(area.lng);
    searchInput.value = areaName(area);
    searchClear.style.display = "block";
    hideDropdown();

    const vv = window.visualViewport;
    const keyboardLikelyOpen = !!vv && vv.height < window.innerHeight - 100;
    searchInput.blur();
    const go = () => mapInstance.flyTo([lat, lng], 18, { duration: 0.8 });
    if (keyboardLikelyOpen) later(go, KEYBOARD_SETTLE_MS);
    else go();
  }

  function runSearch(rawQuery) {
    dropdown.innerHTML = "";
    activeIndex = -1;
    searchClear.style.display = rawQuery ? "block" : "none";

    const queryNorm = normalizeQuery(rawQuery);
    if (!queryNorm) { hideDropdown(); return; }

    const zoneMatches = findMatches(treeZonesData, queryNorm, zoneName, zoneCode);
    const areaMatches = findMatches(
      getAreas().map((a, i) => ({ a, i })),
      queryNorm,
      (x) => areaName(x.a)
    );

    if (zoneMatches.length === 0 && areaMatches.length === 0) {
      dropdown.innerHTML = `<div class="search-item search-item--empty" style="color:#999; text-align:center; cursor:default;">لا توجد نتائج</div>`;
      showDropdown();
      return;
    }

    const frag = document.createDocumentFragment();

    zoneMatches.slice(0, MAX_RESULTS).forEach((zone) => {
      const div = document.createElement("div");
      div.className = "search-item search-item--zone";
      div.dataset.kind = "zone";
      div.dataset.id = String(zone.id);
      div.setAttribute("role", "option");
      div.setAttribute("aria-selected", "false");
      const code = zoneCode(zone);
      div.innerHTML =
        `<span class="search-item__name">${highlight(zoneName(zone), queryNorm)}</span>` +
        (code ? ` <small class="search-item__code">${highlight(code, queryNorm)}</small>` : "");
      frag.appendChild(div);
    });

    areaMatches.slice(0, Math.max(MAX_RESULTS - zoneMatches.length, 5)).forEach(({ a, i }) => {
      const div = document.createElement("div");
      div.className = "search-item search-item--area";
      div.dataset.kind = "area";
      div.dataset.id = areaKey(a, i);
      div.setAttribute("role", "option");
      div.setAttribute("aria-selected", "false");
      div.innerHTML = `<span class="search-item__name">${highlight(areaName(a), queryNorm)}</span>`;
      frag.appendChild(div);
    });

    dropdown.appendChild(frag);
    showDropdown();
  }

  function handleLocationInput(parsed) {
    if (parsed.type === "zone") {
      const zone = treeZonesData.find((z) => String(z.id) === parsed.id);
      if (zone) {
        clearInput();
        searchInput.blur();
        focusZone(zone);
      } else {
        showToast("⚠️ لم يتم العثور على هذه المنطقة", 2500);
      }
      return;
    }

    if (parsed.type === "invalid-zone") {
      showToast("⚠️ رابط المنطقة غير صالح", 2500);
      return;
    }

    const { lat, lng, zoom } = parsed;
    const targetZoom = zoom && zoom >= CONFIG.minZoom && zoom <= CONFIG.maxZoom ? zoom : 16;
    mapInstance.flyTo([lat, lng], targetZoom, { duration: 1 });
    later(() => {
      if (tempMarkerFn) tempMarkerFn(mapInstance, { lat, lng });
      showToast("📍 تم الانتقال للموقع من الرابط", 2500);
    }, 400);
    clearInput();
  }

  /* ─── Events (all removed by destroy via the abort signal) ─── */
  searchInput.addEventListener(
    "input",
    (e) => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const rawValue = e.target.value.trim();
        const parsed = parseLocationInput(rawValue);
        if (parsed) handleLocationInput(parsed);
        else runSearch(rawValue);
      }, DEBOUNCE_MS);
    },
    { signal }
  );

  searchInput.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(activeIndex + 1); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive(activeIndex - 1); return; }
      if (e.key === "Escape") { hideDropdown(); searchInput.blur(); return; }

      if (e.key === "Enter") {
        e.preventDefault();
        const items = getItems();
        const target = items[activeIndex] || items[0];
        if (target) target.click();
        else searchInput.blur();
      }
    },
    { signal }
  );

  dropdown.addEventListener(
    "click",
    (e) => {
      const item = e.target.closest(".search-item[data-kind]");
      if (!item) return;

      if (item.dataset.kind === "zone") {
        const zone = treeZonesData.find((z) => String(z.id) === item.dataset.id);
        if (zone) selectZone(zone);
      } else {
        const area = getAreas().find((a, i) => areaKey(a, i) === item.dataset.id);
        if (area) selectArea(area);
      }
    },
    { signal }
  );

  searchClear.addEventListener(
    "click",
    () => {
      clearInput();
      searchInput.focus();
    },
    { signal }
  );

  document.addEventListener(
    "click",
    (e) => { if (!searchContainer.contains(e.target)) hideDropdown(); },
    { signal }
  );

  return function destroySearchBar() {
    lifecycle.abort();
    clearTimeout(debounceTimer);
    timers.forEach(clearTimeout);
    timers.clear();
    searchContainer.remove();
  };
}
