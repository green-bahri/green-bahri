"use strict";
/*
 * offline.js - IndexedDB cache (tree zones + queued analytics events) and connectivity indicator
 */

const DB_NAME = "bahri_map_cache";
const DB_VERSION = 4; // v4 adds the pending_events store
const TREE_ZONES_STORE = "tree_zones";
const TREE_ZONES_KEY = "tree_zones_list";
const PENDING_EVENTS_STORE = "pending_events";
const AREAS_STORE = "areas";
const AREAS_KEY = "areas_list";
const MAX_PENDING_EVENTS = 200;

let dbPromise = null;
let offlineIndicator = null;

/* ═══════════════════════════════════════════════════════════
   Connectivity indicator
   ═══════════════════════════════════════════════════════════ */
export function initOffline() {
  createOfflineIndicator();

  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  window.addEventListener("online", () => updateOnlineStatus(true), { signal });
  window.addEventListener("offline", () => updateOnlineStatus(false), { signal });

  return function destroyOffline() {
    lifecycle.abort();
    if (offlineIndicator) offlineIndicator.remove();
    offlineIndicator = null;
  };
}

function createOfflineIndicator() {
  offlineIndicator = document.getElementById("offline-indicator");
  if (!offlineIndicator) {
    offlineIndicator = document.createElement("div");
    offlineIndicator.id = "offline-indicator";
    offlineIndicator.textContent = "غير متصل";
    document.body.appendChild(offlineIndicator);
  }
  updateOnlineStatus(navigator.onLine);
}

function updateOnlineStatus(isOnline) {
  if (!offlineIndicator) return;
  offlineIndicator.classList.toggle("visible", !isOnline);
}

/* ═══════════════════════════════════════════════════════════
   IndexedDB: ONE shared connection (previously a new one per call, never closed)
   ═══════════════════════════════════════════════════════════ */
function getDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (db.objectStoreNames.contains("trees")) db.deleteObjectStore("trees");
      if (!db.objectStoreNames.contains(AREAS_STORE)) db.createObjectStore(AREAS_STORE);
      if (!db.objectStoreNames.contains(TREE_ZONES_STORE)) db.createObjectStore(TREE_ZONES_STORE);
      if (!db.objectStoreNames.contains(PENDING_EVENTS_STORE)) {
        db.createObjectStore(PENDING_EVENTS_STORE, { autoIncrement: true });
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgrades the schema: release our connection so it is not blocked
      db.onversionchange = () => { db.close(); dbPromise = null; };
      db.onclose = () => { dbPromise = null; };
      resolve(db);
    };

    req.onerror = () => { dbPromise = null; reject(req.error); };
    req.onblocked = () => console.warn("[Cache] الترقية معلّقة: أغلق التبويبات الأخرى لهذا الموقع");
  });

  return dbPromise;
}

const requestToPromise = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const transactionDone = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
  });

/* ═══════════════════════════════════════════════════════════
   Tree zones cache  (stored as { savedAt, zones }; legacy plain arrays still load)
   ═══════════════════════════════════════════════════════════ */
export async function saveTreeZonesToCache(zones) {
  try {
    const db = await getDB();
    const tx = db.transaction(TREE_ZONES_STORE, "readwrite");
    tx.objectStore(TREE_ZONES_STORE).put({ savedAt: Date.now(), zones }, TREE_ZONES_KEY);
    await transactionDone(tx);
    return true;
  } catch (err) {
    console.error("[Cache] ❌ فشل حفظ المناطق:", err);
    return false;
  }
}

/** @returns {Promise<{zones: Array, savedAt: number|null} | null>} */
export async function loadTreeZonesCacheEntry() {
  try {
    const db = await getDB();
    const tx = db.transaction(TREE_ZONES_STORE, "readonly");
    const value = await requestToPromise(tx.objectStore(TREE_ZONES_STORE).get(TREE_ZONES_KEY));

    if (Array.isArray(value)) return { zones: value, savedAt: null };
    if (value && Array.isArray(value.zones)) return { zones: value.zones, savedAt: value.savedAt ?? null };
    return null;
  } catch (_) {
    return null;
  }
}

/** Kept for backwards compatibility: just the zones array (or null). */
export async function loadTreeZonesFromCache() {
  const entry = await loadTreeZonesCacheEntry();
  return entry ? entry.zones : null;
}

/* ═══════════════════════════════════════════════════════════
   Areas cache (building / place name labels), stored as { savedAt, areas }
   ═══════════════════════════════════════════════════════════ */
export async function saveAreasToCache(areas) {
  try {
    const db = await getDB();
    const tx = db.transaction(AREAS_STORE, "readwrite");
    tx.objectStore(AREAS_STORE).put({ savedAt: Date.now(), areas }, AREAS_KEY);
    await transactionDone(tx);
    return true;
  } catch (err) {
    console.error("[Cache] ❌ فشل حفظ الأماكن:", err);
    return false;
  }
}

/** Same shape as loadTreeZonesCacheEntry: { zones, savedAt } (zones = the areas array) */
export async function loadAreasCacheEntry() {
  try {
    const db = await getDB();
    const tx = db.transaction(AREAS_STORE, "readonly");
    const value = await requestToPromise(tx.objectStore(AREAS_STORE).get(AREAS_KEY));
    if (value && Array.isArray(value.areas)) return { zones: value.areas, savedAt: value.savedAt ?? null };
    return null;
  } catch (_) {
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════
   Pending analytics events (queued while offline / on transient failures)
   ═══════════════════════════════════════════════════════════ */
export async function enqueuePendingEvent(row) {
  try {
    const db = await getDB();
    const tx = db.transaction(PENDING_EVENTS_STORE, "readwrite");
    const store = tx.objectStore(PENDING_EVENTS_STORE);

    const count = await requestToPromise(store.count());
    if (count >= MAX_PENDING_EVENTS) {
      const oldest = await requestToPromise(store.getAllKeys(undefined, count - MAX_PENDING_EVENTS + 1));
      oldest.forEach((key) => store.delete(key));
    }
    store.add(row);

    await transactionDone(tx);
    return true;
  } catch (err) {
    console.debug("[Cache] تعذّر حفظ الحدث المؤجل:", err);
    return false;
  }
}

/** @returns {Promise<Array<{key: IDBValidKey, value: object}>>} */
export async function peekPendingEvents(limit = 50) {
  try {
    const db = await getDB();
    const tx = db.transaction(PENDING_EVENTS_STORE, "readonly");
    const store = tx.objectStore(PENDING_EVENTS_STORE);
    const [keys, values] = await Promise.all([
      requestToPromise(store.getAllKeys(undefined, limit)),
      requestToPromise(store.getAll(undefined, limit))
    ]);
    return keys.map((key, i) => ({ key, value: values[i] }));
  } catch (_) {
    return [];
  }
}

export async function removePendingEvents(keys) {
  if (!keys || !keys.length) return;
  try {
    const db = await getDB();
    const tx = db.transaction(PENDING_EVENTS_STORE, "readwrite");
    const store = tx.objectStore(PENDING_EVENTS_STORE);
    keys.forEach((key) => store.delete(key));
    await transactionDone(tx);
  } catch (err) {
    console.debug("[Cache] تعذّر حذف الأحداث المؤجلة:", err);
  }
}
