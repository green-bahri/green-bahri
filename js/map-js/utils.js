"use strict";
/*
 * utils.js - small shared helpers (UUID check, Arabic-aware text normalization, clipboard)
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

/* ─── Arabic-aware normalization ─────────────────────────────────────────── */
const DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/;
const TATWEEL = "\u0640";
const CHAR_MAP = {
  "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", // alef variants -> bare alef
  "ى": "ي", "ی": "ي",                      // alef maqsura / Persian yeh -> yeh
  "ة": "ه",                                // teh marbuta -> heh
  "ک": "ك"                                 // Persian kaf -> kaf
};

/**
 * Normalizes text for matching: strips diacritics and tatweel, unifies common Arabic
 * letter variants, converts Arabic-Indic digits to ASCII, lower-cases.
 * Returns { text, map } where map[i] is the index in the ORIGINAL string of text[i],
 * so a match in the normalized text can be highlighted in the original text.
 */
export function normalizeWithMap(input) {
  const src = String(input ?? "");
  let text = "";
  const map = [];

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === TATWEEL || DIACRITICS_RE.test(ch)) continue;

    let out = CHAR_MAP[ch];
    if (out === undefined) {
      const code = ch.charCodeAt(0);
      if (code >= 0x0660 && code <= 0x0669) out = String(code - 0x0660);
      else if (code >= 0x06f0 && code <= 0x06f9) out = String(code - 0x06f0);
      else out = ch.toLowerCase();
    }
    text += out;
    for (let k = 0; k < out.length; k++) map.push(i);
  }
  return { text, map };
}

export function normalizeQuery(input) {
  return normalizeWithMap(input).text.replace(/\s+/g, " ").trim();
}

/* ─── Clipboard (works on insecure origins / older iOS too) ──────────────── */
export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) { /* fall through to the legacy path */ }

  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0;"; // functional, not visual
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);

  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  ta.remove();
  return ok;
}
