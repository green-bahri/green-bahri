"use strict";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

const DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/;
const TATWEEL = "\u0640";
const CHAR_MAP = {
  "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا",
  "ى": "ي", "ی": "ي",
  "ة": "ه",
  "ک": "ك"
};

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

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) { }

  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0;";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);

  let ok = false;
  try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  ta.remove();
  return ok;
}
