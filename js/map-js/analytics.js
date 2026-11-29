"use strict";
/*
 * analytics.js - tree zone view tracking with an offline queue
 *
 * Views that fail for transient reasons (offline, timeout, 5xx) are stored in IndexedDB and
 * sent when the connection returns. Permanent failures (e.g. RLS rejection) are dropped.
 * Note: queued events get the timestamp of when they are finally inserted (server default).
 */

import { supabase, runQuery } from "./api.js";
import { enqueuePendingEvent, peekPendingEvents, removePendingEvents } from "./offline.js";

const TABLE = "tree_zone_analytics";
const SEND_TIMEOUT_MS = 8000;
const FLUSH_BATCH = 50;

let flushing = false;

function sendRows(rows) {
  return runQuery((signal) => supabase.from(TABLE).insert(rows).abortSignal(signal), SEND_TIMEOUT_MS);
}

export async function trackTreeZoneView(zoneId) {
  if (!zoneId) return;
  const row = { zone_id: zoneId, event_type: "view" };

  if (!navigator.onLine) {
    await enqueuePendingEvent(row);
    return;
  }

  try {
    await sendRows([row]);
  } catch (error) {
    if (error && error.transient) await enqueuePendingEvent(row);
    else console.debug("[Analytics] تعذّر تسجيل المشاهدة:", error);
  }
}

/** Sends queued events in batches. Stops at the first transient failure and retries later. */
export async function flushPendingAnalytics() {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    for (;;) {
      const batch = await peekPendingEvents(FLUSH_BATCH);
      if (!batch.length) break;

      const keys = batch.map((item) => item.key);
      try {
        await sendRows(batch.map((item) => item.value));
        await removePendingEvents(keys);
      } catch (error) {
        if (error && error.transient) break; // try again on the next "online" event
        await removePendingEvents(keys); // permanent rejection: drop so it can't block the queue
      }
    }
  } finally {
    flushing = false;
  }
}

/** Flushes any backlog now and again whenever the connection returns. Returns a destroy function. */
export function initAnalytics() {
  const lifecycle = new AbortController();
  window.addEventListener("online", () => flushPendingAnalytics(), { signal: lifecycle.signal });
  flushPendingAnalytics();
  return function destroyAnalytics() { lifecycle.abort(); };
}
