"use strict";
/*
 * url-state.js - ?zone=<uuid> deep links (read, build, keep the address bar in sync)
 */

import { isUuid } from "./utils.js";

const ZONE_PARAM = "zone";
const POSITION_PARAMS = ["lat", "lng", "z"];

/** Zone id from the current URL, or null if missing / not a valid UUID. */
export function readZoneParam() {
  try {
    const value = new URLSearchParams(window.location.search).get(ZONE_PARAM);
    return isUuid(value) ? value.trim() : null;
  } catch (_) {
    return null;
  }
}

export function hasZoneParam() {
  return readZoneParam() !== null;
}

/** Shareable link for a zone. A zone link replaces any lat/lng/z position link. */
export function buildZoneUrl(zoneId) {
  const url = new URL(window.location.href);
  POSITION_PARAMS.forEach((key) => url.searchParams.delete(key));
  url.searchParams.set(ZONE_PARAM, String(zoneId));
  return url.toString();
}

/** Mirrors the open zone into the address bar without adding history entries. Pass null to clear. */
export function setZoneInUrl(zoneId) {
  try {
    const url = new URL(window.location.href);
    if (zoneId) {
      POSITION_PARAMS.forEach((key) => url.searchParams.delete(key));
      url.searchParams.set(ZONE_PARAM, String(zoneId));
    } else if (url.searchParams.has(ZONE_PARAM)) {
      url.searchParams.delete(ZONE_PARAM);
    }
    if (url.href !== window.location.href) {
      window.history.replaceState(window.history.state, "", url);
    }
  } catch (_) { /* history can be restricted (sandboxed iframes); the feature is optional */ }
}
