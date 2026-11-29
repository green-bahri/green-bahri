"use strict";
/*
 * api.js - Supabase access: timeouts, retry with backoff, cache-first loading, auto re-sync
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  saveTreeZonesToCache,
  loadTreeZonesCacheEntry,
  saveAreasToCache,
  loadAreasCacheEntry
} from "./offline.js";

/* مشروع الدوري الموحّد (نفس مشروع data.js). المفتاح publishable علني بطبيعته، والحماية من RLS.
   المشروع القديم للخريطة (wyvoqclkymuszcxsbdmt) لم يعد مستخدماً. */
const SUPABASE_URL = "https://upxaghqmrdpxbfdsdpri.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_s2VnDDA68dKbQCsPNXFosA__bNssB2Z";

/* الخريطة تقرأ من view يحسب عدد الأشجار تلقائياً من التوثيقات المعتمدة */
const ZONES_SOURCE = "tree_zones_live";
const PLACES_SOURCE = "map_places";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const REQUEST_TIMEOUT_MS = 10000;
const RETRY_ATTEMPTS = 3;
const RETRY_BASE_MS = 800;
const REFRESH_MIN_INTERVAL_MS = 5 * 60 * 1000; // visibility-triggered refresh throttle
const PG_UNDEFINED_COLUMN = "42703";

/* ═══════════════════════════════════════════════════════════
   Error classification, timeouts and retry
   ═══════════════════════════════════════════════════════════ */
function toSyncError(error, status, aborted) {
  const err = new Error((error && error.message) || "Request failed");
  err.code = error && error.code;
  err.status = status || 0;
  // Transient = worth retrying (network drop, timeout, rate limit, server error).
  // 4xx like 401/403/400 (RLS, bad query) will not fix themselves.
  err.transient = Boolean(aborted) || !status || status === 408 || status === 429 || status >= 500;
  return err;
}

/**
 * Runs one Supabase request with a hard timeout.
 * `build(signal)` must return the query builder with `.abortSignal(signal)` applied.
 * Throws an Error with `.transient` set; resolves with `data`.
 */
export async function runQuery(build, timeoutMs = REQUEST_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const { data, error, status } = await build(ctrl.signal);
    if (error) throw toSyncError(error, status, ctrl.signal.aborted);
    return data;
  } catch (err) {
    if (err && typeof err.transient === "boolean") throw err;
    throw toSyncError(err, 0, ctrl.signal.aborted);
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Retries transient failures with exponential backoff + jitter. Fails fast when the device is offline. */
export async function withRetry(task, { attempts = RETRY_ATTEMPTS, baseMs = RETRY_BASE_MS, signal } = {}) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      return await task();
    } catch (err) {
      lastError = err;
      const isLast = i === attempts - 1;
      if (!err.transient || isLast || !navigator.onLine) throw err;
      await sleep(baseMs * 2 ** i + Math.random() * 250, signal);
    }
  }
  throw lastError;
}

/* ═══════════════════════════════════════════════════════════
   Tree zones
   ═══════════════════════════════════════════════════════════ */
async function fetchTreeZonesOnce() {
  try {
    return (
      (await runQuery((signal) =>
        supabase
          .from(ZONES_SOURCE)
          .select("*")
          .or("is_active.is.null,is_active.eq.true") // skip deactivated zones
          .abortSignal(signal)
      )) || []
    );
  } catch (err) {
    // Older schema without is_active: fall back to an unfiltered query
    if (err.code !== PG_UNDEFINED_COLUMN) throw err;
    return (
      (await runQuery((signal) => supabase.from(ZONES_SOURCE).select("*").abortSignal(signal))) || []
    );
  }
}

async function fetchAreasOnce() {
  return (await runQuery((signal) => supabase.from(PLACES_SOURCE).select("id,name,lat,lng").abortSignal(signal))) || [];
}

/**
 * Cache-first resource with automatic background sync:
 *  - Cache present -> returned immediately; a refresh runs in the background and calls onFresh(items).
 *  - No cache      -> waits for the network (with retry). If that fails, returns [] and keeps trying
 *                     when the connection returns, delivering the data via onFresh.
 * load(onFresh, { onSyncError }) - onSyncError(err) is called when a sync fails after all retries.
 */
function createSyncedResource({ name, fetchOnce, loadCache, saveCache }) {
  let controller = null;
  let inFlight = null;
  let lastRefreshAt = 0;
  let source = "none"; // "cache" | "network" | "none"

  async function refresh({ force = false } = {}) {
    if (inFlight) return inFlight;
    if (!navigator.onLine) return null;
    if (!force && Date.now() - lastRefreshAt < REFRESH_MIN_INTERVAL_MS) return null;

    const signal = controller ? controller.signal : undefined;
    inFlight = (async () => {
      try {
        const fresh = await withRetry(fetchOnce, { signal });
        lastRefreshAt = Date.now();
        await saveCache(fresh);
        return fresh;
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  }

  function stop() {
    if (controller) controller.abort();
    controller = null;
    inFlight = null;
  }

  async function load(onFresh, { onSyncError } = {}) {
    stop();
    controller = new AbortController();
    const { signal } = controller;

    const deliver = (items) => {
      if (!signal.aborted && typeof onFresh === "function") onFresh(items);
    };

    const syncInBackground = async (force) => {
      try {
        const fresh = await refresh({ force });
        if (fresh) {
          source = "network";
          deliver(fresh);
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
        console.warn(`[Sync:${name}] فشل التحديث:`, err);
        if (!signal.aborted && typeof onSyncError === "function") onSyncError(err);
      }
    };

    window.addEventListener("online", () => syncInBackground(true), { signal });
    document.addEventListener(
      "visibilitychange",
      () => { if (document.visibilityState === "visible") syncInBackground(false); },
      { signal }
    );

    const cached = await loadCache();
    if (cached && cached.zones.length) {
      console.log(`[Cache:${name}] 📦 عرض ${cached.zones.length} عنصر من IndexedDB`);
      source = "cache";
      syncInBackground(true);
      return cached.zones;
    }

    if (!navigator.onLine) {
      source = "none";
      return []; // the "online" listener above fetches and delivers when the connection returns
    }

    try {
      const fresh = await refresh({ force: true });
      source = "network";
      return fresh || [];
    } catch (err) {
      if (!(err && err.name === "AbortError")) {
        console.error(`[Sync:${name}] ❌ فشل الجلب:`, err);
        if (typeof onSyncError === "function") onSyncError(err);
      }
      source = "none";
      return [];
    }
  }

  return { load, stop, getSource: () => source };
}

const zonesResource = createSyncedResource({
  name: "tree_zones",
  fetchOnce: fetchTreeZonesOnce,
  loadCache: loadTreeZonesCacheEntry,
  saveCache: saveTreeZonesToCache
});

const areasResource = createSyncedResource({
  name: "areas",
  fetchOnce: fetchAreasOnce,
  loadCache: loadAreasCacheEntry,
  saveCache: saveAreasToCache
});

/** Tree zones: cache-first + background sync (see createSyncedResource). */
export const loadTreeZonesData = zonesResource.load;
/** Building / place name labels from the `areas` table: same cache-first behavior. */
export const loadAreasData = areasResource.load;
/** Where the zones returned by the last loadTreeZonesData() call came from: "cache" | "network" | "none". */
export const getZonesLoadSource = zonesResource.getSource;

/** Stops all background syncing (reconnect / visibility listeners and in-flight retries). */
export function stopAllSync() {
  zonesResource.stop();
  areasResource.stop();
}
export const stopZonesSync = stopAllSync; // backwards-compatible name

/* ═══════════════════════════════════════════════════════════
   Views counter
   ═══════════════════════════════════════════════════════════ */
export async function getTreeZoneViewCount(zoneId) {
  if (!zoneId) return 0;
  try {
    const data = await withRetry(
      () => runQuery((signal) => supabase.rpc("get_tree_zone_views", { zone_id_param: zoneId }).abortSignal(signal)),
      { attempts: 2 }
    );
    return Number(data) || 0;
  } catch (error) {
    console.error("فشل جلب عدد مشاهدات المنطقة:", error);
    return 0;
  }
}
