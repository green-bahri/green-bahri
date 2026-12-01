"use strict";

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
        if (error && error.transient) break;
        await removePendingEvents(keys);
      }
    }
  } finally {
    flushing = false;
  }
}

export function initAnalytics() {
  const lifecycle = new AbortController();
  window.addEventListener("online", () => flushPendingAnalytics(), { signal: lifecycle.signal });
  flushPendingAnalytics();
  return function destroyAnalytics() { lifecycle.abort(); };
}
