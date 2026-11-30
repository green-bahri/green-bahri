/* كتاب الصور — تقليب صفحات ثلاثي الأبعاد لقاعة العرض (يعتمد على window.GXBook من gallery.js) */
(function () {
  "use strict";
  var API = function () { return window.GXBook; };
  var sec = document.getElementById("gx-gallery");
  var grid = document.getElementById("gallery-grid");
  if (!sec || !grid) return;
  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var mq = window.matchMedia("(max-width: 680px)");
  var DUR = reduced ? 0 : 950;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var chev = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };

  /* ---------- الهيكل ---------- */
  var root = document.createElement("div");
  root.className = "gxb";
  root.innerHTML =
    '<div class="gxb-stage" id="gxb-stage" tabindex="0" role="group" aria-roledescription="كتاب صور" aria-label="كتاب الصور. استخدم الأسهم لتقليب الصفحات">' +
    '<div class="gxb-book" id="gxb-book"></div></div>' +
    '<div class="gxb-ctrl"><button type="button" class="gxb-btn" data-d="-1" aria-label="الصفحة السابقة">' + chev("m9 6 6 6-6 6") + '</button>' +
    '<span class="gxb-count" id="gxb-count" aria-live="polite"></span>' +
    '<button type="button" class="gxb-btn" data-d="1" aria-label="الصفحة التالية">' + chev("m15 6-6 6 6 6") + '</button></div>' +
    '<p class="gxb-hint" id="gxb-hint"></p>';
  grid.parentNode.insertBefore(root, grid);

  var toggle = document.createElement("div");
  toggle.className = "gxb-toggle";
  toggle.setAttribute("role", "group");
  toggle.setAttribute("aria-label", "طريقة العرض");
  toggle.innerHTML = '<button type="button" data-m="book" aria-pressed="true">كتاب</button><button type="button" data-m="grid" aria-pressed="false">شبكة</button>';
  var bar = sec.querySelector(".gx-bar");
  if (bar) bar.appendChild(toggle);

  var stage = root.querySelector("#gxb-stage"), book = root.querySelector("#gxb-book"), countEl = root.querySelector("#gxb-count"), hint = root.querySelector("#gxb-hint");
  var photos = [], leaves = [], cur = 0, single = mq.matches, busy = false;

  function setMode(m) {
    sec.classList.toggle("gxb-grid-mode", m === "grid");
    toggle.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.m === m)); });
    if (m === "grid") window.dispatchEvent(new Event("resize"));
  }
  toggle.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) setMode(b.dataset.m); });

  /* ---------- بناء الصفحات ---------- */
  function face(p, cls, num) {
    if (!p) return '<div class="gxb-face ' + cls + ' is-blank"><i class="gxb-mark" aria-hidden="true"></i></div>';
    var who = API().photographerOf(p);
    return '<div class="gxb-face ' + cls + '"><button type="button" class="gxb-photo" data-id="' + esc(p.id) + '" aria-label="عرض الصورة: ' + esc(p.title) + '">' +
      '<img src="' + esc(p.sm) + '" alt="' + esc(p.alt) + '" draggable="false" decoding="async" style="object-position:' + esc(p.focus || "50% 50%") + '"></button>' +
      '<div class="gxb-cap"><span>' + esc(p.cat) + "</span><strong>" + esc(p.title) + "</strong>" + (who ? "<small>عدسة: " + esc(who) + "</small>" : "") + '</div><em class="gxb-num">' + num + "</em></div>";
  }
  function build() {
    photos = API().visible();
    single = mq.matches;
    root.classList.toggle("is-single", single);
    book.innerHTML = "";
    leaves = [];
    cur = 0;
    var n = photos.length;
    root.hidden = !n;
    if (!n) return;
    var count = single ? n : Math.ceil(n / 2);
    for (var i = 0; i < count; i++) {
      var leaf = document.createElement("div");
      leaf.className = "gxb-leaf";
      var f = single ? photos[i] : photos[2 * i], b = single ? null : photos[2 * i + 1];
      leaf.innerHTML = face(f, "gxb-front", single ? i + 1 : 2 * i + 1) + (single ? '<div class="gxb-face gxb-back is-blank"><i class="gxb-mark"></i></div>' : face(b, "gxb-back", 2 * i + 2));
      book.appendChild(leaf);
      leaves.push(leaf);
    }
    var first = book.querySelector("img"); if (first) first.loading = "eager";
    paint(false);
  }
  function maxCur() { return single ? leaves.length - 1 : leaves.length; }

  function paint(animate) {
    leaves.forEach(function (leaf, i) {
      var flipped = i < cur;
      var z = (flipped ? i : leaves.length - i) * 0.6;
      leaf.style.transform = "translateZ(" + z + "px) rotateY(" + (flipped ? -180 : 0) + "deg)";
      leaf.classList.toggle("is-flipped", flipped);
      leaf.setAttribute("aria-hidden", "true");
      leaf.querySelectorAll("button").forEach(function (bt) { bt.tabIndex = -1; });
    });
    var vis = [];
    if (!single && leaves[cur - 1]) vis.push(leaves[cur - 1]);
    if (leaves[cur] && (!single || cur < leaves.length)) vis.push(leaves[cur]);
    vis.forEach(function (l) { l.removeAttribute("aria-hidden"); l.querySelectorAll("button").forEach(function (bt) { bt.tabIndex = 0; }); });
    var n = photos.length;
    if (single) countEl.textContent = (cur + 1) + " / " + n;
    else {
      var lo = cur === 0 ? 1 : 2 * cur, hi = Math.min(n, 2 * cur + 1);
      countEl.textContent = (lo >= hi ? hi : lo + " – " + hi) + " من " + n;
    }
    root.querySelector('[data-d="-1"]').disabled = cur <= 0;
    root.querySelector('[data-d="1"]').disabled = cur >= maxCur();
    book.classList.toggle("is-closed-start", !single && cur === 0);
    book.classList.toggle("is-closed-end", !single && cur >= leaves.length);
    if (animate) {
      book.classList.add("is-turning");
      setTimeout(function () { book.classList.remove("is-turning"); busy = false; }, DUR);
    }
  }
  function turn(d) {
    if (busy) return;
    var nx = Math.max(0, Math.min(maxCur(), cur + d));
    if (nx === cur) return;
    var moving = leaves[d > 0 ? cur : cur - 1];
    busy = DUR > 0;
    if (moving) { moving.classList.remove("turn"); void moving.offsetWidth; moving.classList.add("turn"); }
    cur = nx;
    paint(true);
  }

  /* ---------- التفاعل ---------- */
  root.querySelector(".gxb-ctrl").addEventListener("click", function (e) { var b = e.target.closest("[data-d]"); if (b) turn(+b.dataset.d); });
  stage.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") { e.preventDefault(); turn(1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); turn(-1); }
  });
  var sx = 0, sy = 0, moved = false;
  stage.addEventListener("pointerdown", function (e) { sx = e.clientX; sy = e.clientY; moved = false; });
  stage.addEventListener("pointerup", function (e) {
    var dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { moved = true; turn(dx < 0 ? 1 : -1); }
  });
  stage.addEventListener("click", function (e) {
    if (moved) { moved = false; return; }
    var face = e.target.closest(".gxb-face"); if (!face) return;
    var r = face.getBoundingClientRect();
    var ratio = (e.clientX - r.left) / r.width;
    var photo = e.target.closest(".gxb-photo");
    var keyboard = e.detail === 0;
    if (photo && (keyboard || (ratio > 0.2 && ratio < 0.8))) { API().open(photo.dataset.id, photo); return; }
    /* طرف الصفحة: اليمين للأمام، واليسار للخلف (اتجاه القراءة العربي) */
    var bookR = book.getBoundingClientRect();
    var onRight = single ? true : (e.clientX > bookR.left + bookR.width / 2);
    if (single) turn(ratio < 0.5 ? 1 : -1); else turn(onRight ? 1 : -1);
  });
  mq.addEventListener ? mq.addEventListener("change", build) : mq.addListener(build);
  document.addEventListener("gx:filter", build);
  hint.textContent = mq.matches ? "اسحب أو اضغط على طرف الصورة لتقليب الصفحة" : "اضغط على طرف الصفحة أو اسحب لتقليبها، واضغط على الصورة لتراها كاملة";
  mq.addEventListener && mq.addEventListener("change", function () { hint.textContent = mq.matches ? "اسحب أو اضغط على طرف الصورة لتقليب الصفحة" : "اضغط على طرف الصفحة أو اسحب لتقليبها، واضغط على الصورة لتراها كاملة"; });

  function init() { if (API()) build(); else setTimeout(init, 60); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
