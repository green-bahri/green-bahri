const PAGES = [
  { href: "index.html", label: "الرئيسية" },
  { href: "colleges.html", label: "بطولة الكليات" },
  { href: "gallery.html", label: "معرض المبادرة" },
  { href: "map.html", label: "خريطة الجامعة" },
  { href: "trees.html", label: "ازرع أثر" },
];

const ICONS = {
  leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem("gb-theme"); } catch (e) {}
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = saved || (prefersDark ? "dark" : "light");
})();

let themeBusy = false;
function toggleTheme() {
  if (themeBusy) return;
  const root = document.documentElement;
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  const btn = document.getElementById("theme-toggle");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const apply = () => {
    if (!reduce) {
      root.classList.add("theme-anim");
      setTimeout(() => root.classList.remove("theme-anim"), 700);
    }
    root.dataset.theme = next;
    if (btn) btn.setAttribute("aria-checked", String(next === "dark"));
    try { localStorage.setItem("gb-theme", next); } catch (e) {}
  };

  if (reduce || !btn) { apply(); return; }
  themeBusy = true;
  btn.classList.remove("is-pulling");
  void btn.offsetWidth;
  btn.classList.add("is-pulling");
  setTimeout(apply, 170);
  setTimeout(() => { btn.classList.remove("is-pulling"); themeBusy = false; }, 900);
}

function currentPage() {
  return location.pathname.split("/").pop() || "index.html";
}

function brandHTML() {
  return `
    <a class="brand" href="index.html">
      <span class="brand-mark"><img src="assets/logo.png" alt="" width="30" height="30"></span>
      <span class="brand-text">
        <strong>جرين بحري</strong>
        <small>Green Bahri</small>
      </span>
    </a>`;
}

function linksHTML() {
  const here = currentPage();
  return PAGES.map(
    (p) =>
      `<a href="${p.href}"${p.href === here ? ' aria-current="page"' : ""}>${p.label}</a>`
  );
}

function buildHeader() {
  const slot = document.getElementById("site-header");
  if (!slot) return;
  const links = linksHTML();

  slot.innerHTML = `
    <header class="nav-wrap" id="nav-wrap">
      <nav class="nav" aria-label="التنقل الرئيسي">
        ${brandHTML()}
        <ul class="nav-links">${links.map((l) => `<li>${l}</li>`).join("")}</ul>
        <div class="nav-actions">
          <button class="lamp-switch" id="theme-toggle" type="button" role="switch"
                  aria-checked="${document.documentElement.dataset.theme === "dark"}" aria-label="تبديل الوضع الليلي" title="اسحب الحبل لتبديل الوضع الليلي">
            <svg viewBox="0 0 44 52" aria-hidden="true">
              <defs>
                <linearGradient id="lamp-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop class="lamp-grad-top" offset="0"/><stop class="lamp-grad-bot" offset="1"/>
                </linearGradient>
              </defs>
              <g class="lamp-cone"><polygon points="10,27 34,27 43,51 1,51"/></g>
              <line class="lamp-cord-top" x1="22" y1="-2" x2="22" y2="13"/>
              <ellipse class="lamp-bulb" cx="22" cy="27" rx="4.2" ry="3.2"/>
              <path class="lamp-shade" d="M7 27 A15 14 0 0 1 37 27 Z"/>
              <circle class="lamp-anchor" cx="33" cy="27" r="1" fill="transparent"/>
              <g class="lamp-pull">
                <line class="lamp-pull-line" x1="33" y1="24" x2="33" y2="38"/>
                <circle class="lamp-bead" cx="33" cy="40.5" r="2.6"/>
              </g>
            </svg>
          </button>
        </div>
      </nav>
    </header>`;

  const wrap = document.getElementById("nav-wrap");
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

  const onScroll = () => wrap.classList.toggle("is-scrolled", window.scrollY > 24);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  initNavAutoHide(wrap);
  initLampSwing();
  initLampRope(slot, wrap);
}

// الموبايل: النافبار يختفي لما تنزل، ويظهر لما ترجع لفوق، وخط أخضر رفيع فوق يوريك وصلت وين في الصفحة
function initNavAutoHide(wrap) {
  const mq = window.matchMedia("(max-width: 899px)");
  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = "<span></span>";
  document.body.appendChild(bar);
  const fill = bar.firstElementChild;

  let lastY = window.scrollY, hidden = false, ticking = false;
  const update = () => {
    ticking = false;
    const y = Math.max(0, window.scrollY);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    fill.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0) + ")";

    if (!mq.matches) { hidden = false; }
    else {
      const dy = y - lastY;
      if (y < 80) hidden = false;
      else if (dy > 8) hidden = true;
      else if (dy < -8) hidden = false;
      if (wrap.contains(document.activeElement)) hidden = false;
    }
    if (Math.abs(y - lastY) > 8 || y < 80) lastY = y;
    wrap.classList.toggle("nav-hide", hidden);
    bar.classList.toggle("is-on", hidden && y >= 80);
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  update();
}

function initLampSwing() {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return;
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (mq.matches) return;

  const MAX = 14;
  const STIFF = 38;
  const DAMP = 3.2;
  let angle = 0, vel = 0, running = false, last = 0, lastY = window.scrollY;

  function frame(t) {
    const dt = Math.min((t - last) / 1000, 0.032);
    last = t;
    vel += (-STIFF * angle - DAMP * vel) * dt;
    angle += vel * dt;
    angle = Math.max(-MAX, Math.min(MAX, angle));
    if (Math.abs(angle) < 0.02 && Math.abs(vel) < 0.05) {
      angle = 0; vel = 0; running = false;
      btn.style.removeProperty("--lamp-angle");
      return;
    }
    btn.style.setProperty("--lamp-angle", angle.toFixed(2) + "deg");
    requestAnimationFrame(frame);
  }
  function kick(impulse) {
    vel = Math.max(-90, Math.min(90, vel + impulse));
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  }

  window.addEventListener("scroll", () => {
    const y = window.scrollY, dy = y - lastY;
    lastY = y;
    if (Math.abs(dy) < 1) return;
    kick(Math.max(-40, Math.min(40, dy)) * 0.5);
  }, { passive: true });

  setTimeout(() => { if (!running) kick(26); }, 2000);

  mq.addEventListener && mq.addEventListener("change", (e) => {
    if (e.matches) { angle = 0; vel = 0; btn.style.removeProperty("--lamp-angle"); }
  });
}

// الحبل الطويل: يتأرجح كأن الهوا بيحركه، واسحبه بالماوس أو الإصبع لتبديل الوضع الليلي/النهاري
function initLampRope(slot, wrap) {
  const btn = document.getElementById("theme-toggle");
  const anchorEl = btn && btn.querySelector(".lamp-anchor");
  if (!btn || !anchorEl || document.body.classList.contains("map-page")) return;
  btn.classList.add("has-rope");

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "lamp-rope");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  svg.appendChild(path);
  const bead = document.createElement("div");
  bead.className = "lamp-rope-bead";
  bead.title = "اسحب الحبل لتبديل الوضع الليلي";
  slot.append(svg, bead);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const N = 8;                  // عدد حلقات الحبل
  const PULL_AT = 1.3;          // لو انسحب لأكتر من 130% من طوله يبدل الوضع
  const MAX_PULL = 1.55;        // أقصى شدّ
  let L = 110, ax = 0, ay = 0, pts = [];
  let dragging = false, tx = 0, ty = 0, offX = 0, offY = 0, moved = 0, toggled = false;
  let gust = 0, last = performance.now();

  const setLen = () => { L = window.innerWidth < 900 ? 30 : 34; };   // طول الحبل بالبكسل (قصّره/طوّله من هنا)
  const readAnchor = () => {
    const r = anchorEl.getBoundingClientRect();
    ax = r.left + r.width / 2; ay = r.top + r.height / 2;
  };
  const reset = () => {
    setLen(); readAnchor(); pts = [];
    for (let i = 0; i <= N; i++) {
      const y = ay + (i * L) / N;
      pts.push({ x: ax, y, px: ax, py: y });
    }
  };
  reset();

  function step(dt, t) {
    readAnchor();
    let seg = L / N;
    if (dragging) {
      let dx = tx - ax, dy = ty - ay;
      let d = Math.hypot(dx, dy) || 1;
      if (d > L * MAX_PULL) { tx = ax + (dx / d) * L * MAX_PULL; ty = ay + (dy / d) * L * MAX_PULL; d = L * MAX_PULL; }
      seg = (Math.max(1, d / L) * L) / N;
      if (!toggled && d >= L * PULL_AT) {
        toggled = true;
        toggleTheme();
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
      }
    }
    const a0 = pts[0];
    a0.x = a0.px = ax; a0.y = a0.py = ay;

    const wind = reduce.matches ? 0 : 1;
    for (let i = 1; i <= N; i++) {
      const p = pts[i], k = i / N;
      const vx = (p.x - p.px) * 0.985, vy = (p.y - p.py) * 0.985;
      const w = wind * (Math.sin(t * 1.1 + i * 0.22) * 0.6 + Math.sin(t * 2.3 + 1) * 0.4) * 34 * k;
      p.px = p.x; p.py = p.y;
      p.x += vx + (w + gust * k) * dt * dt;
      p.y += vy + 1500 * dt * dt;
    }
    gust *= 0.88;

    const end = pts[N];
    for (let it = 0; it < 10; it++) {
      if (dragging) { end.x = tx; end.y = ty; end.px = tx; end.py = ty; }
      for (let i = 0; i < N; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-4;
        const diff = (d - seg) / d;
        const wa = i === 0 ? 0 : 1;
        const wb = dragging && i + 1 === N ? 0 : 1;
        const sum = wa + wb;
        if (!sum) continue;
        a.x += (dx * diff * wa) / sum; a.y += (dy * diff * wa) / sum;
        b.x -= (dx * diff * wb) / sum; b.y -= (dy * diff * wb) / sum;
      }
    }
  }

  function draw() {
    let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < N; i++) {
      const p = pts[i], q = pts[i + 1];
      d += ` Q${p.x.toFixed(1)} ${p.y.toFixed(1)} ${((p.x + q.x) / 2).toFixed(1)} ${((p.y + q.y) / 2).toFixed(1)}`;
    }
    d += ` L${pts[N].x.toFixed(1)} ${pts[N].y.toFixed(1)}`;
    path.setAttribute("d", d);
    bead.style.transform = `translate(${(pts[N].x - 22).toFixed(1)}px, ${(pts[N].y - 22).toFixed(1)}px)`;
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    if (!wrap.classList.contains("nav-hide") && dt > 0) { step(dt, now / 1000); draw(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  bead.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    dragging = true; toggled = false; moved = 0;
    offX = pts[N].x - e.clientX; offY = pts[N].y - e.clientY;
    tx = pts[N].x; ty = pts[N].y;
    bead.classList.add("is-grab");
    try { bead.setPointerCapture(e.pointerId); } catch (err) {}
  });
  bead.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const nx = e.clientX + offX, ny = e.clientY + offY;
    moved += Math.abs(nx - tx) + Math.abs(ny - ty);
    tx = nx; ty = ny;
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    bead.classList.remove("is-grab");
    if (!toggled && moved < 10) toggleTheme();   // لمسة خفيفة على الحبل برضو تبدّل
  };
  bead.addEventListener("pointerup", release);
  bead.addEventListener("pointercancel", () => { dragging = false; bead.classList.remove("is-grab"); });

  window.addEventListener("scroll", (() => {
    let ly = window.scrollY;
    return () => {
      const dy = window.scrollY - ly; ly = window.scrollY;
      if (!reduce.matches) gust = Math.max(-500, Math.min(500, gust + dy * 4));
    };
  })(), { passive: true });
  window.addEventListener("resize", reset, { passive: true });
  if (!reduce.matches) setTimeout(() => { gust += 500; }, 1200);
}

function initGlassNav() {
  const ul = document.querySelector(".nav-links");
  if (!ul) return;
  const links = Array.from(ul.querySelectorAll("a"));
  if (!links.length) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const active = links.find((a) => a.getAttribute("aria-current") === "page") || null;
  const pill = document.createElement("span");
  pill.className = "glass-pill";
  pill.setAttribute("aria-hidden", "true");
  ul.prepend(pill);
  ul.classList.add("has-glass");
  let cur = null;

  function place(a, opts) {
    const o = opts || {};
    if (!a) { pill.style.opacity = "0"; cur = null; return; }
    const u = ul.getBoundingClientRect(), r = a.getBoundingClientRect();
    const x = r.left - u.left - ul.clientLeft, y = r.top - u.top - ul.clientTop;
    if (o.instant) pill.style.transition = "none";
    pill.style.width = r.width + "px";
    pill.style.height = r.height + "px";
    pill.style.transform = "translate(" + x + "px," + y + "px)";
    pill.style.opacity = "1";
    if (lgSupported()) lgApply(pill, r.width, r.height);
    if (o.instant) { void pill.offsetWidth; pill.style.transition = ""; }
    else if (!reduce && cur && cur !== a) {
      pill.classList.remove("is-moving"); void pill.offsetWidth; pill.classList.add("is-moving");
    }
    cur = a;
  }

  let prev = null;
  try { prev = sessionStorage.getItem("gb-nav-prev"); } catch (e) {}
  const prevLink = prev && prev !== currentPage() ? links.find((a) => a.getAttribute("href") === prev) : null;
  if (prevLink && active && !reduce) {
    place(prevLink, { instant: true });
    requestAnimationFrame(() => requestAnimationFrame(() => place(active)));
  } else {
    place(active, { instant: true });
  }

  links.forEach((a) => {
    a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") place(a); });
    a.addEventListener("focus", () => place(a));
    a.addEventListener("blur", () => place(active));
  });
  ul.addEventListener("pointerleave", () => place(active));
  const refit = () => place(cur || active, { instant: true });
  window.addEventListener("resize", refit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
  window.addEventListener("pagehide", () => { try { sessionStorage.setItem("gb-nav-prev", currentPage()); } catch (e) {} });
}

function buildFooter() {
  const slot = document.getElementById("site-footer");
  if (!slot) return;
  const year = new Date().getFullYear();

  slot.innerHTML = `
    <footer class="footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            ${brandHTML()}
            <p class="footer-about">
              مبادرة طلابية لزراعة الأشجار والعناية بها في جامعة بحري.
            </p>
          </div>
          <div class="footer-college">
            <img src="assets/college-logo.webp" alt="شعار علوم الحاسوب — جامعة بحري" width="96" height="98" loading="lazy">
            <p>تصميم وتنفيذ الموقع<br><strong>طلاب علوم حاسوب 23/24</strong><br>جامعة بحري</p>
          </div>
        </div>
        <p class="footer-bottom">© ${year} جرين بحري — جامعة بحري</p>
      </div>
    </footer>`;
}

const LG = { ok: null, defs: null, n: 0, strength: 1.6 };

function lgSupported() {
  if (LG.ok === null) {
    const ua = navigator.userAgent;
    LG.ok = /Chrome\/|Edg\//.test(ua) && !/CriOS|FxiOS|OPR\/|Firefox/.test(ua) &&
      !!(window.CSS && CSS.supports && CSS.supports("backdrop-filter", "url(#a)"));
  }
  return LG.ok;
}

function lgMap(w, h, r, bezel) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h), d = img.data;
  const hx = w / 2, hy = h / 2, ix = hx - r, iy = hy - r;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hx, py = y + 0.5 - hy;
      const qx = Math.abs(px) - ix, qy = Math.abs(py) - iy;
      let nx, ny, sd;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); nx = (qx / l) * Math.sign(px); ny = (qy / l) * Math.sign(py); sd = l - r; }
      else if (qx > qy) { nx = Math.sign(px); ny = 0; sd = qx - r; }
      else { nx = 0; ny = Math.sign(py); sd = qy - r; }
      const dist = -sd;
      const m = dist < bezel ? Math.pow(1 - Math.max(dist, 0) / bezel, 2.2) : 0;
      const i = (y * w + x) * 4;
      d[i] = Math.round(128 - nx * m * 127);
      d[i + 1] = Math.round(128 - ny * m * 127);
      d[i + 2] = 128; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function lgApply(el, fw, fh) {
  const w = Math.round(fw || el.offsetWidth), h = Math.round(fh || el.offsetHeight);
  if (w < 8 || h < 8) return;
  if (el._lgW === w && el._lgH === h) return;
  el._lgW = w; el._lgH = h;
  if (!LG.defs) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    LG.defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    svg.appendChild(LG.defs); document.body.appendChild(svg);
  }
  const rad = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || h / 2, h / 2, w / 2);
  const bezel = Math.min(h * 0.34, 16);
  const S = 2 * Math.min(16, h * 0.34) * LG.strength;
  const url = lgMap(w, h, rad, bezel);
  const id = "lg-" + ++LG.n;
  const tmp = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const disp = (k, res) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="${(S * k).toFixed(2)}" xChannelSelector="R" yChannelSelector="G" result="${res}"/>`;
  tmp.innerHTML = `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${url}" x="0" y="0" width="${w}" height="${h}" result="m"/>
    ${disp(1, "dr")}<feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
    ${disp(0.93, "dg")}<feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
    ${disp(0.86, "db")}<feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
    <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>
  </filter>`;
  const f = tmp.firstElementChild;
  if (el._lgId) { const old = LG.defs.querySelector("#" + el._lgId); if (old) old.remove(); }
  LG.defs.appendChild(f);
  el._lgId = id;
  const v = `url(#${id}) blur(1.5px) saturate(1.8) brightness(1.1)`;
  el.style.backdropFilter = v;
  el.style.webkitBackdropFilter = v;
}

function initLiquidGlass() {
  if (!lgSupported()) return;
  document.querySelectorAll("[data-liquid]").forEach((el) => {
    let raf = 0, lw = 0, lh = 0;
    const run = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (w === lw && h === lh) return;
      lw = w; lh = h; lgApply(el);
    };
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); };
    schedule();
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(el);
  });
}

function addRipple(e) {
  const btn = e.target.closest && e.target.closest(".btn");
  if (!btn || btn.disabled) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = btn.getBoundingClientRect();
  const keyboard = e.type === "click" && e.detail === 0;
  const x = keyboard ? r.width / 2 : e.clientX - r.left;
  const y = keyboard ? r.height / 2 : e.clientY - r.top;
  const d = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
  const dot = document.createElement("span");
  dot.className = "btn-ripple";
  dot.style.cssText = `width:${d}px;height:${d}px;left:${x - d / 2}px;top:${y - d / 2}px`;
  btn.appendChild(dot);
  dot.addEventListener("animationend", () => dot.remove());
}
document.addEventListener("pointerdown", addRipple);
document.addEventListener("click", (e) => { if (e.detail === 0) addRipple(e); });

function initPrefetch() {
  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) return;
  const done = new Set([location.href]);
  function warm(e) {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !/\.html?$|\/$/.test(url.pathname)) return;
    url.hash = "";
    if (done.has(url.href)) return;
    done.add(url.href);
    const l = document.createElement("link");
    l.rel = "prefetch"; l.href = url.href; l.as = "document";
    document.head.appendChild(l);
  }
  document.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") warm(e); }, { passive: true });
  document.addEventListener("touchstart", warm, { passive: true });
  document.addEventListener("focusin", warm);
}


// بعد ما الصفحة الحالية تكمل: نحمّل في الخلفية باقي الصفحات (HTML + ملفات CSS/JS حقتها) فلما تضغط تفتح فوراً
function initIdlePrefetch() {
  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ""))) return;
  const seen = new Set();
  const addLink = (href, as) => {
    if (seen.has(href)) return;
    seen.add(href);
    const l = document.createElement("link");
    l.rel = "prefetch"; l.href = href;
    if (as) l.as = as;
    document.head.appendChild(l);
  };
  document.querySelectorAll('link[rel="stylesheet"], script[src]').forEach((el) => seen.add(el.href || el.src));

  const run = async () => {
    const here = currentPage();
    for (const p of PAGES) {
      if (p.href === here || !/\.html?$/.test(p.href)) continue;
      try {
        const url = new URL(p.href, location.href).href;
        const res = await fetch(url, { credentials: "same-origin" });   // الصفحة نفسها تتخزن في كاش المتصفح
        if (!res.ok) continue;
        const doc = new DOMParser().parseFromString(await res.text(), "text/html");
        doc.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
          const u = new URL(l.getAttribute("href"), url);
          if (u.origin === location.origin || u.hostname === "unpkg.com") addLink(u.href, "style");
        });
        doc.querySelectorAll("script[src]").forEach((sc) => {
          const u = new URL(sc.getAttribute("src"), url);
          if (u.origin === location.origin || u.hostname === "unpkg.com") addLink(u.href, "script");
        });
      } catch (e) { /* مش مشكلة: الصفحة بتتحمل عادي لما تضغط عليها */ }
    }
  };
  const start = () => (window.requestIdleCallback ? requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 2000));
  if (document.readyState === "complete") setTimeout(start, 1500);
  else window.addEventListener("load", () => setTimeout(start, 1500), { once: true });
}

document.addEventListener("DOMContentLoaded", () => {
  initPrefetch();
  initIdlePrefetch();
  buildHeader();
  initGlassNav();
  buildFooter();
  initLiquidGlass();

  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    if (e.target.dataset.count) {
      const to = +e.target.dataset.count, dec = +(e.target.dataset.decimals || 0), t0 = performance.now();
      const step = (t) => { const p = Math.min((t - t0) / 1200, 1);
        e.target.textContent = (to * (1 - Math.pow(1 - p, 3))).toLocaleString("ar-EG-u-nu-latn", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (e.target.dataset.suffix || "");
        if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
    io.unobserve(e.target);
  }), { threshold: 0.2 });
  document.querySelectorAll(".reveal, [data-count]").forEach((el) => io.observe(el));

  const video = document.querySelector(".hero-video");
  if (video) {
    video.addEventListener("error", () => video.remove(), true);
    const source = video.querySelector("source");
    if (source) source.addEventListener("error", () => video.remove());
  }
});

// عدّاد الزيارات (GoatCounter): اكتب الكود الاخترته وقت التسجيل بين علامتي التنصيص
// مثال: لو رابط لوحتك https://abc.goatcounter.com اكتب "abc"
const GOATCOUNTER_CODE = "greenbahri";

(function initVisitCounter() {
  if (!GOATCOUNTER_CODE) return;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://gc.zgo.at/count.js";
  s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
  document.head.appendChild(s);
})();
