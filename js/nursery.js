/* =========================================================
   المشتل — لوحة الأثر البيئي داخل صفحة "ازرع أثر"
   - العدد الفعلي: GB.statsReady (site_stats.trees)، وهو نفس مصدر شريط الأرقام وتقدّم الحملة.
   - أعمار الأشجار وأنواعها وتواريخ زراعتها: GB.plantings (public_plantings) التي يحمّلها trees.js.
   - معاملات الحساب كلها في js/nursery-config.js (GB.nursery).
   - لا مكتبات خارجية: الرسوم SVG مولَّدة هنا.
   ========================================================= */
(function () {
  "use strict";
  const GB = window.GB || {};
  const CFG = GB.nursery;
  const root = document.getElementById("nursery");
  if (!CFG || !root) return;

  const $ = (id) => document.getElementById(id);
  const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const DAY = 864e5;
  const YEAR = 365.25;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const fmt = (v, d) => Number(v).toLocaleString("ar-EG-u-nu-latn", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------------------------------------------------------
     1) النموذج الحسابي (دوال نقية، تُقرأ المعاملات من CFG في كل استدعاء)
     --------------------------------------------------------- */
  const siteK = () => CFG.siteFactor * CFG.survivalRate;
  const classKey = (spId) => (CFG.classes[CFG.species[spId]] ? CFG.species[spId] : CFG.defaultClass);
  /* ارتفاع خطي من 0 إلى المعدل الكامل عند سنّ النضج (تبسيط؛ النمو الحقيقي منحنى S) */
  const growth = (age, years) => clamp(age / years, 0, 1);
  /* كجم CO2 في السنة لنبتة من فئة معيّنة وعمرها بالسنوات */
  const perPlant = (key, age) => { const c = CFG.classes[key]; return c.co2Mature * growth(age, c.matureYears) * siteK(); };
  const potential = (key) => CFG.classes[key].co2Mature * siteK();
  const toO2 = (co2) => co2 * CFG.o2PerCo2;

  /* ---------------------------------------------------------
     2) الحالة
     --------------------------------------------------------- */
  const S = {
    count: null,        /* العدد الفعلي من site_stats */
    goal: 150,
    cohort: null,       /* [{key, t, age}] من سجل الأشجار، أو null إن لم يتوفر */
    mix: null,          /* {classKey: نسبة} من السجل */
    sim: 0, min: 0, max: 1000,
    horizon: CFG.sim.defaultHorizon,
    kind: "mix",
    days: 30,
    revealed: false
  };

  const todayMs = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const parseDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN; };

  function setRows(rows) {
    const T = todayMs(), list = [];
    (rows || []).forEach((r) => {
      const t = parseDay(r.planted_on);
      if (isNaN(t)) return;
      list.push({ key: classKey(r.species), t, age: Math.max(0, (T - t) / DAY / YEAR) });
    });
    list.sort((a, b) => a.t - b.t);
    S.cohort = list.length ? list : null;
    S.mix = null;
    if (S.cohort) {
      const m = {};
      S.cohort.forEach((c) => { m[c.key] = (m[c.key] || 0) + 1; });
      Object.keys(m).forEach((k) => { m[k] /= S.cohort.length; });
      S.mix = m;
    }
    renderAll();
  }

  /* متوسط CO2 (كجم/سنة) للشجرة الحالية بعد H سنة من الآن. بدون سجل: نفترض أن العمر صفر اليوم. */
  function avgCurrent(H) {
    if (!S.cohort) return perPlant(CFG.defaultClass, H);
    let s = 0;
    for (const c of S.cohort) s += perPlant(c.key, c.age + H);
    return s / S.cohort.length;
  }
  function avgPotential() {
    if (!S.cohort) return potential(CFG.defaultClass);
    let s = 0;
    for (const c of S.cohort) s += potential(c.key);
    return s / S.cohort.length;
  }
  /* متوسط CO2 لشجرة جديدة تُزرع الآن وعمرها H سنة */
  function avgNew(H, kind) {
    if (kind === "shade" || kind === "ornamental") {
      const list = (GB.species || []).filter((s) => s.kind === kind);
      if (list.length) return list.reduce((a, s) => a + perPlant(classKey(s.id), H), 0) / list.length;
    }
    const mix = S.mix || { [CFG.defaultClass]: 1 };
    return Object.keys(mix).reduce((a, k) => a + mix[k] * perPlant(k, H), 0);
  }
  const curTotal = (H) => avgCurrent(H) * (S.count || 0);
  const simTotal = (H, sim, kind) => curTotal(H) + Math.max(0, sim - (S.count || 0)) * avgNew(H, kind);

  function levelOf(ratio) {
    let l = CFG.levels[0];
    for (const x of CFG.levels) if (ratio >= x.from) l = x;
    return l;
  }

  /* ---------------------------------------------------------
     3) تنسيق الأرقام والحركة
     --------------------------------------------------------- */
  function mass(kg) {
    const a = Math.abs(kg);
    if (a >= 1000) { const v = kg / 1000, b = Math.abs(v); return { n: fmt(v, b >= 100 ? 0 : b >= 10 ? 1 : 2), u: "طن" }; }
    return { n: fmt(kg, a === 0 ? 0 : a >= 100 ? 0 : a >= 10 ? 1 : 2), u: "كجم" };
  }
  const massStr = (kg) => { const m = mass(kg); return m.n + " " + m.u; };
  const signed = (kg) => (kg > 0 ? "+" : kg < 0 ? "−" : "") + massStr(Math.abs(kg));

  const anim = {};
  function tween(key, to, render, ms) {
    const a = anim[key] || (anim[key] = { v: 0, to: 0, raf: 0, render });
    a.render = render; a.to = to;
    cancelAnimationFrame(a.raf);
    if (reduce || !isFinite(to)) { a.v = to; render(to); return; }
    const from = a.v, t0 = performance.now(), d = ms || 600;
    const step = (now) => {
      const p = clamp((now - t0) / d, 0, 1), e = 1 - Math.pow(1 - p, 3);
      a.v = from + (to - from) * e;
      render(a.v);
      if (p < 1) a.raf = requestAnimationFrame(step);
    };
    a.raf = requestAnimationFrame(step);
  }
  const text = (id) => (v) => { $(id).textContent = v; };

  /* ---------------------------------------------------------
     4) المشهد (SVG خفيف، مواضع ثابتة بمولّد أرقام عشوائية مثبَّت)
     --------------------------------------------------------- */
  const MAXG = 90, NFF = 14;
  let slots = [], fireflies = [], dawn = null;
  const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  function buildScene() {
    const svg = $("nsy-svg");
    const r = rng(20261201);
    let stars = "";
    for (let i = 0; i < 28; i++) stars += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 200).toFixed(0)}" r="${(0.5 + r() * 1.1).toFixed(1)}" class="nsy-star" style="--d:${(r() * 4).toFixed(1)}s"/>`;

    /* مواضع الأشجار: شبكة 15×6 مع اهتزاز، ثم ترتيب ظهور عشوائي */
    const cells = [];
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 15; col++) {
        const y = 296 + row * 21 + r() * 14;
        cells.push({ x: 28 + col * 49 + r() * 30, y, s: 0.5 + 0.8 * ((y - 296) / 130) + r() * 0.1, type: r() < 0.45 ? 1 : r() < 0.7 ? 3 : 2, tone: Math.floor(r() * 4) });
      }
    }
    const order = cells.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    cells.forEach((c, i) => { c.order = order[i]; });
    const paint = cells.slice().sort((a, b) => a.y - b.y);
    const trees = paint.map((c, i) =>
      `<g transform="translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${c.s.toFixed(2)})"><use href="#nsyT${c.type}" class="nsy-tree tone${c.tone}" data-i="${i}" style="--d:${(c.order % 14) * 28}ms"/></g>`).join("");
    slots = paint;

    let ff = "";
    for (let i = 0; i < NFF; i++) ff += `<circle class="nsy-ff" cx="${(40 + r() * 720).toFixed(0)}" cy="${(250 + r() * 130).toFixed(0)}" r="${(1.3 + r() * 1.2).toFixed(1)}" style="--d:${(r() * 6).toFixed(1)}s;--x:${(r() * 30 - 15).toFixed(0)}px"/>`;

    svg.innerHTML = `
      <defs>
        <linearGradient id="nsyS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030b08"/><stop offset=".55" stop-color="#0a2418"/><stop offset="1" stop-color="#17503a"/></linearGradient>
        <linearGradient id="nsyD" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#8dffbf" stop-opacity=".5"/><stop offset=".6" stop-color="#8dffbf" stop-opacity=".08"/><stop offset="1" stop-color="#8dffbf" stop-opacity="0"/></linearGradient>
        <radialGradient id="nsyM"><stop offset="0" stop-color="#d7ffe6" stop-opacity=".85"/><stop offset=".3" stop-color="#9ff0c0" stop-opacity=".22"/><stop offset="1" stop-color="#9ff0c0" stop-opacity="0"/></radialGradient>
        <linearGradient id="nsyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14442e"/><stop offset="1" stop-color="#06180f"/></linearGradient>
        <g id="nsyT1"><rect x="-2.5" y="-26" width="5" height="26" rx="1.5" fill="#4b3826"/><circle cx="0" cy="-46" r="21" fill="currentColor"/><circle cx="-14" cy="-36" r="14" fill="currentColor"/><circle cx="14" cy="-36" r="14" fill="currentColor"/></g>
        <g id="nsyT2"><rect x="-2" y="-12" width="4" height="12" fill="#4b3826"/><path d="M0-78 17-40H7l15 28h-44l15-28h-10Z" fill="currentColor"/></g>
        <g id="nsyT3"><path d="M-2 0-1.5-30-12-42M1.5-30 10-44" stroke="#4b3826" stroke-width="4" stroke-linecap="round" fill="none"/><ellipse cx="0" cy="-48" rx="32" ry="13" fill="currentColor"/><ellipse cx="-8" cy="-57" rx="20" ry="9" fill="currentColor"/></g>
      </defs>
      <rect width="800" height="440" fill="url(#nsyS)"/>
      ${stars}
      <circle cx="660" cy="104" r="120" fill="url(#nsyM)"/>
      <circle cx="660" cy="104" r="20" fill="#e8fff1" opacity=".9"/>
      <rect id="nsy-dawn" width="800" height="440" fill="url(#nsyD)" opacity="0"/>
      <path d="M0 262C90 226 170 250 260 236S420 206 520 238 700 214 800 244V440H0Z" fill="#0b281b"/>
      <path d="M0 284C120 258 220 280 340 268S560 252 680 274 760 266 800 270V440H0Z" fill="#0f3624"/>
      <path d="M0 292C160 284 330 296 480 290S720 284 800 292V440H0Z" fill="url(#nsyG)"/>
      <g class="nsy-trees">${trees}</g>
      <g class="nsy-ffs">${ff}</g>`;
    slots.forEach((s, i) => { s.el = svg.querySelector(`.nsy-tree[data-i="${i}"]`); });
    fireflies = Array.from(svg.querySelectorAll(".nsy-ff"));
    dawn = $("nsy-dawn");
  }

  /* عدد الأشجار المرسومة: دالة متزايدة لعدد الأشجار (تتشبّع قرب أقصى المحاكاة) */
  const glyphs = (n) => (n <= 0 ? 0 : clamp(Math.round(MAXG * Math.pow(n / Math.max(S.max, 1), 0.6)), 1, MAXG));
  function renderScene() {
    if (!slots.length) return;
    const vc = glyphs(S.count || 0), vs = glyphs(Math.max(S.sim, S.count || 0));
    slots.forEach((s) => {
      const on = s.order < vs;
      s.el.classList.toggle("is-on", on);
      s.el.classList.toggle("is-sim", on && s.order >= vc);
    });
    const dens = vs / MAXG;
    fireflies.forEach((f, i) => f.classList.toggle("is-on", i < Math.round(dens * NFF)));
    if (dawn) dawn.setAttribute("opacity", (dens * 0.9).toFixed(2));
  }

  /* ---------------------------------------------------------
     5) الرسوم البيانية (SVG بحجم الحاوية الفعلي ليبقى النص مقروءاً على الجوال)
     --------------------------------------------------------- */
  function niceStep(v, int) {
    if (v <= 0) return 1;
    const e = Math.pow(10, Math.floor(Math.log10(v))), f = v / e;
    let n = int ? (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) : (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10);
    n *= e;
    return int ? Math.max(1, n) : n;
  }
  const niceCeil = (v) => { const e = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))); for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= v) return m * e; return 10 * e; };

  const charts = {};
  function drawChart(id, pts, o) {
    const host = $(id);
    charts[id] = { pts, o };
    host.textContent = "";
    if (!pts || pts.length < 2) { host.innerHTML = `<p class="nsy-empty">${esc((o && o.empty) || "لا توجد بيانات كافية")}</p>`; return; }
    const W = Math.max(240, host.clientWidth || 300), H = 230, pl = 44, pr = 12, pt = 14, pb = 28;
    const iw = W - pl - pr, ih = H - pt - pb;
    const raw = Math.max.apply(null, pts.map((p) => p.y));
    const div = o.big ? 1000 : 1;
    const step = niceStep(raw / div / 4, o.int && !o.big);
    const ymax = Math.max(step * 4, 1e-9) * div;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const X = (t) => pl + ((t - t0) / (t1 - t0 || 1)) * iw;
    const Y = (v) => pt + ih - (v / ymax) * ih;
    const line = pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.y).toFixed(1)).join("");
    const area = line + `L${X(t1).toFixed(1)} ${pt + ih}L${X(t0).toFixed(1)} ${pt + ih}Z`;
    let grid = "";
    const decs = (s) => { for (let d = 0; d < 3; d++) if (Math.abs(s * Math.pow(10, d) - Math.round(s * Math.pow(10, d))) < 1e-9) return d; return 3; };
    const td = o.int ? 0 : decs(step);
    for (let i = 0; i <= 4; i++) {
      const v = (ymax / 4) * i, y = Y(v);
      const lab = fmt(o.big ? v / 1000 : v, td);
      grid += `<line x1="${pl}" x2="${W - pr}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="nsy-gl"/><text x="${pl - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="nsy-ax">${lab}</text>`;
    }
    const long = (t1 - t0) / DAY > 100;
    let xt = "";
    const nx = W < 420 ? 3 : 5;
    for (let i = 0; i < nx; i++) {
      const t = t0 + ((t1 - t0) * i) / (nx - 1);
      const lab = new Date(t).toLocaleDateString("ar-EG-u-nu-latn", long ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
      const lx = clamp(X(t), pl + 24, W - pr - 24);
      xt += `<text x="${lx.toFixed(1)}" y="${H - 8}" text-anchor="middle" class="nsy-ax">${lab}</text>`;
    }
    const last = pts[pts.length - 1];
    host.insertAdjacentHTML("beforeend", `
      <svg class="nsy-cv" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}" dir="ltr">
        <defs><linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.color}" stop-opacity=".38"/><stop offset="1" stop-color="${o.color}" stop-opacity="0"/></linearGradient></defs>
        ${grid}${xt}
        <path d="${area}" fill="url(#${id}-g)"/>
        <path d="${line}" fill="none" stroke="${o.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
        <circle cx="${X(last.t).toFixed(1)}" cy="${Y(last.y).toFixed(1)}" r="9" fill="${o.color}" opacity=".18"/>
        <circle cx="${X(last.t).toFixed(1)}" cy="${Y(last.y).toFixed(1)}" r="3.8" fill="${o.color}"/>
        <line class="nsy-guide" y1="${pt}" y2="${pt + ih}" x1="0" x2="0"/>
        <circle class="nsy-dot" r="4.5" fill="#06140d" stroke="${o.color}" stroke-width="2" cx="0" cy="0"/>
      </svg><div class="nsy-tip" hidden></div>`);

    const svg = host.querySelector("svg"), guide = svg.querySelector(".nsy-guide"), dot = svg.querySelector(".nsy-dot"), tip = host.querySelector(".nsy-tip");
    const show = (clientX) => {
      const rect = svg.getBoundingClientRect();
      const px = clamp(clientX - rect.left, pl, W - pr);
      let best = 0, bd = Infinity;
      pts.forEach((p, i) => { const d = Math.abs(X(p.t) - px); if (d < bd) { bd = d; best = i; } });
      const p = pts[best], x = X(p.t), y = Y(p.y);
      guide.setAttribute("x1", x); guide.setAttribute("x2", x); guide.style.opacity = 1;
      dot.setAttribute("cx", x); dot.setAttribute("cy", y); dot.style.opacity = 1;
      tip.hidden = false;
      tip.innerHTML = `<small>${esc(new Date(p.t).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }))}</small><b>${esc(o.tip(p.y))}</b>`;
      const tw = tip.offsetWidth;
      tip.style.left = clamp(x - tw / 2, 4, W - tw - 4) + "px";
      tip.style.top = Math.max(0, y - tip.offsetHeight - 12) + "px";
    };
    const hide = () => { guide.style.opacity = 0; dot.style.opacity = 0; tip.hidden = true; };
    svg.addEventListener("pointermove", (e) => show(e.clientX));
    svg.addEventListener("pointerdown", (e) => show(e.clientX));
    svg.addEventListener("pointerleave", hide);
  }

  /* سلسلتا الزمن من تواريخ الزراعة الفعلية فقط */
  function series(days) {
    const T = todayMs(), stepD = days <= 30 ? 1 : days <= 183 ? 7 : 14;
    const ts = [];
    for (let t = T - days * DAY; t <= T; t += stepD * DAY) ts.push(t);
    if (ts[ts.length - 1] !== T) ts.push(T);
    const g = [], e = [];
    let j = 0, n = 0;
    ts.forEach((t) => {
      while (j < S.cohort.length && S.cohort[j].t <= t) { j++; n++; }
      let sum = 0;
      for (let i = 0; i < j; i++) sum += perPlant(S.cohort[i].key, (t - S.cohort[i].t) / DAY / YEAR);
      g.push({ t, y: n }); e.push({ t, y: sum });
    });
    return { g, e };
  }

  function renderCharts() {
    if (!S.cohort) {
      const msg = "سجل تواريخ الزراعة غير متاح الآن، فلا نعرض رسماً بدل أرقام غير موثّقة.";
      drawChart("nsy-plot-g", null, { empty: msg });
      drawChart("nsy-plot-e", null, { empty: msg });
      $("nsy-g-sum").textContent = "—"; $("nsy-e-sum").textContent = "—";
      return;
    }
    const { g, e } = series(S.days);
    const gain = g[g.length - 1].y - g[0].y;
    drawChart("nsy-plot-g", g, { color: "#5df283", int: true, unit: "شجرة", label: "عدد الأشجار المزروعة عبر الفترة المحددة", tip: (v) => fmt(Math.round(v)) + " شجرة" });
    const emax = Math.max.apply(null, e.map((p) => p.y));
    drawChart("nsy-plot-e", e, { color: "#7dd3fc", big: emax >= 4000, unit: emax >= 4000 ? "طن/سنة" : "كجم/سنة", label: "الامتصاص السنوي التقديري لثاني أكسيد الكربون عبر الفترة المحددة", tip: (v) => massStr(v) + " / سنة" });
    let sum = gain > 0 ? "+" + fmt(gain) + " شجرة خلال الفترة" : "لا زراعة جديدة مسجّلة خلال الفترة";
    if (S.count != null && S.cohort.length !== S.count) sum += " · السجل يغطي " + fmt(S.cohort.length) + " من " + fmt(S.count);
    $("nsy-g-sum").textContent = sum;
    $("nsy-e-sum").textContent = "الآن ≈ " + massStr(e[e.length - 1].y) + " / سنة";
  }

  /* ---------------------------------------------------------
     6) العرض
     --------------------------------------------------------- */
  function renderKpis() {
    const n = S.count;
    if (n == null) return;
    tween("trees", n, (v) => { $("nsy-k-trees").textContent = fmt(Math.round(v)); });
    if (S.cohort) {
      const T = todayMs(), recent = S.cohort.filter((c) => c.t > T - 30 * DAY && c.t <= T).length;
      $("nsy-k-trees-sub").textContent = recent ? "آخر 30 يوماً: +" + fmt(recent) : "مزروعة وموثقة في سجل المبادرة";
      const nowCo2 = avgCurrent(0) * n, potCo2 = avgPotential() * n;
      tween("co2", nowCo2, (v) => { const m = mass(v); $("nsy-k-co2").textContent = m.n; $("nsy-k-co2-u").textContent = " " + m.u + "/سنة"; });
      tween("o2", toO2(nowCo2), (v) => { const m = mass(v); $("nsy-k-o2").textContent = m.n; $("nsy-k-o2-u").textContent = " " + m.u + "/سنة"; });
      $("nsy-k-co2-sub").textContent = "الآن حسب أعمارها · عند النضج ≈ " + massStr(potCo2) + "/سنة";
      $("nsy-k-o2-sub").textContent = "الآن حسب أعمارها · عند النضج ≈ " + massStr(toO2(potCo2)) + "/سنة";
    } else {
      ["co2", "o2"].forEach((k) => { $("nsy-k-" + k).textContent = "—"; $("nsy-k-" + k + "-u").textContent = ""; $("nsy-k-" + k + "-sub").textContent = "يتعذّر التقدير بدون أعمار الأشجار"; });
    }
    const ratio = n / S.goal, pct = clamp(ratio, 0, 1);
    $("nsy-ring").style.strokeDasharray = (pct * 100).toFixed(1) + " 100";
    tween("pct", pct * 100, (v) => { $("nsy-k-pct").textContent = fmt(Math.round(v)) + "٪"; });
    $("nsy-k-level").textContent = levelOf(ratio).label;
    $("nsy-k-goal").textContent = ratio >= 1 ? "تجاوزنا هدف الحملة (" + fmt(S.goal) + " شجرة)" : fmt(n) + " من " + fmt(S.goal) + " شجرة (هدف الحملة)";
  }

  function renderSim() {
    const n = S.count;
    if (n == null) return;
    const H = S.horizon, sim = S.sim, added = sim - n;
    const cur = curTotal(H), proj = simTotal(H, sim, S.kind), diff = proj - cur;
    const pct = cur > 0 ? (diff / cur) * 100 : null;
    const pctTxt = pct == null ? "" : "(" + (diff >= 0 ? "+" : "−") + fmt(Math.abs(pct), Math.abs(pct) >= 10 ? 0 : 1) + "٪)";
    const hd = "سنوياً · بعد " + fmt(H) + " سنة";
    $("nsy-h-a").textContent = hd; $("nsy-h-b").textContent = hd;

    tween("simout", sim, (v) => { $("nsy-simout").textContent = fmt(Math.round(v)); }, 350);
    $("nsy-cur").textContent = fmt(n);
    $("nsy-tree-pct").textContent = added > 0 ? "زيادة " + fmt(added) + " شجرة (+" + fmt(n > 0 ? (added / n) * 100 : 0, n > 0 && (added / n) * 100 < 10 ? 1 : 0) + "٪ عن العدد الحالي)" : "حرّك المؤشر لتزيد العدد";

    tween("co2cur", cur, (v) => { $("nsy-co2-cur").textContent = massStr(v); }, 450);
    tween("co2proj", proj, (v) => { $("nsy-co2-proj").textContent = massStr(v); }, 450);
    tween("co2diff", diff, (v) => { $("nsy-co2-diff").textContent = signed(v); }, 450);
    $("nsy-co2-pct").textContent = pctTxt;
    tween("o2cur", toO2(cur), (v) => { $("nsy-o2-cur").textContent = massStr(v); }, 450);
    tween("o2proj", toO2(proj), (v) => { $("nsy-o2-proj").textContent = massStr(v); }, 450);
    tween("o2diff", toO2(diff), (v) => { $("nsy-o2-diff").textContent = signed(v); }, 450);
    $("nsy-o2-pct").textContent = pctTxt;

    /* التقدم نحو الهدف */
    const g = sim / S.goal;
    $("nsy-goal-fill").style.width = clamp(g * 100, 0, 100) + "%";
    $("nsy-goal-bar").setAttribute("aria-valuenow", Math.round(clamp(g * 100, 0, 100)));
    $("nsy-goal-txt").textContent = fmt(sim) + " من " + fmt(S.goal) + " · " + fmt(g * 100, g * 100 < 10 ? 1 : 0) + "٪";
    $("nsy-goal-note").textContent = sim >= S.goal ? "تتجاوز المحاكاة هدف الحملة بـ " + fmt(sim - S.goal) + " شجرة." : "تبقى " + fmt(S.goal - sim) + " شجرة لبلوغ هدف الحملة.";

    /* مقارنة الحالي والمحاكاة والهدف */
    const goalTrees = Math.max(S.goal, n);
    const goalVal = cur + Math.max(0, S.goal - n) * avgNew(H, S.kind);
    const rows = [["cur", n, cur], ["sim", sim, proj], ["goal", goalTrees, goalVal]];
    const top = Math.max(cur, proj, goalVal, 1e-9);
    rows.forEach(([k, trees, v]) => {
      $("nsy-b-" + k).style.width = clamp((v / top) * 100, v > 0 ? 2 : 0, 100) + "%";
      $("nsy-bv-" + k).textContent = massStr(v) + " · " + fmt(trees) + " شجرة";
    });

    $("nsy-hud-kicker").textContent = added > 0 ? "الأثر المتخيَّل (محاكاة)" : "أثر المبادرة الحالي";
    $("nsy-hud-level").textContent = levelOf(Math.max(sim, n) / S.goal).label;
    tween("hud", Math.max(sim, n), (v) => { $("nsy-hud-num").textContent = fmt(Math.round(v)); }, 450);
    root.classList.toggle("is-simulating", added > 0);
    renderScene();
  }

  function renderAll() { renderKpis(); renderSim(); renderCharts(); }

  /* ---------------------------------------------------------
     7) المحاكاة: تحديد القيمة وربط عناصر التحكم
     --------------------------------------------------------- */
  const range = $("nsy-range"), numIn = $("nsy-num");
  function setSim(v, fromTyping) {
    v = Math.round(Number(v));
    if (!isFinite(v)) return;
    v = clamp(v, S.min, CFG.sim.hardMax);
    S.sim = v;
    range.value = String(Math.min(v, S.max));
    range.style.setProperty("--p", (((Math.min(v, S.max) - S.min) / Math.max(S.max - S.min, 1)) * 100).toFixed(1) + "%");
    if (!fromTyping) numIn.value = String(v);
    renderSim();
  }

  function setCount(n) {
    n = Math.max(0, Math.round(Number(n)));
    if (!isFinite(n)) return;
    const first = S.count == null;
    S.count = n;
    S.goal = Math.max(1, Number(CFG.target || GB.campaignGoal || 150));
    S.min = n;
    S.max = Math.max(CFG.sim.minMax, niceCeil(n * CFG.sim.maxFactor), n + 1);
    range.min = String(S.min); range.max = String(S.max);
    range.step = String(Math.max(1, Math.pow(10, Math.floor(Math.log10(S.max)) - 2)));
    numIn.min = String(S.min); numIn.max = String(CFG.sim.hardMax);
    range.disabled = false; numIn.disabled = false;
    $("nsy-min").textContent = fmt(S.min); $("nsy-max").textContent = fmt(S.max);
    root.dataset.state = "ready";
    $("nsy-live-text").textContent = "مرتبط بأرقام المبادرة الفعلية";
    const start = first ? Math.max(n * CFG.sim.initialMultiplier, n + 100) : Math.max(S.sim, n);
    setSim(start);
    renderKpis(); renderCharts();
  }

  function fail() {
    root.dataset.state = "error";
    $("nsy-live-text").textContent = "تعذّر تحميل أرقام المبادرة. حدّث الصفحة لاحقاً.";
    $("nsy-hud-num").textContent = "—";
    $("nsy-sim-note").textContent = "لا نعرض تقديرات بدون العدد الفعلي للأشجار.";
    renderScene();
  }

  range.addEventListener("input", () => setSim(range.value));
  numIn.addEventListener("input", () => { if (numIn.value !== "") setSim(numIn.value, true); });
  numIn.addEventListener("change", () => { if (numIn.value === "") { numIn.value = String(S.sim); } else setSim(numIn.value); });
  numIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { numIn.blur(); } });

  function chipGroup(box, onPick) {
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".nsy-chip");
      if (!b || !box.contains(b)) return;
      box.querySelectorAll(".nsy-chip").forEach((x) => { const on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-checked", on ? "true" : "false"); });
      onPick(b);
    });
  }
  chipGroup($("nsy-kinds"), (b) => { S.kind = b.dataset.kind; renderSim(); });
  chipGroup($("nsy-horizons"), (b) => { S.horizon = +b.dataset.h; renderSim(); });
  chipGroup($("nsy-ranges"), (b) => { S.days = +b.dataset.days; renderCharts(); });

  /* ---------------------------------------------------------
     8) البناء الأولي
     --------------------------------------------------------- */
  function buildStatic() {
    $("nsy-horizons").innerHTML = CFG.sim.horizons.map((h) =>
      `<button type="button" class="nsy-chip${h === S.horizon ? " is-on" : ""}" role="radio" aria-checked="${h === S.horizon}" data-h="${h}">${fmt(h)} سنة</button>`).join("");
    const quick = [{ t: "ضعف العدد", f: () => S.count * 2 }]
      .concat(CFG.sim.quickAdds.map((a) => ({ t: "+" + fmt(a), f: () => S.sim + a })))
      .concat([{ t: "العدد الحالي", f: () => S.count }]);
    const qb = $("nsy-quick");
    quick.forEach((q) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "nsy-q"; b.textContent = q.t;
      b.addEventListener("click", () => { if (S.count != null) setSim(q.f()); });
      qb.appendChild(b);
    });
    $("nsy-bars").innerHTML = [["cur", "الحالي"], ["sim", "المحاكاة"], ["goal", "الهدف"]].map(([k, l]) =>
      `<div class="nsy-brow is-${k}"><span>${l}</span><div class="nsy-btrack"><i id="nsy-b-${k}"></i></div><small id="nsy-bv-${k}">—</small></div>`).join("");

    /* قسم المنهجية يُولَّد من نفس الإعدادات المستخدمة في الحساب، فلا يختلف الشرح عن الأرقام */
    const byClass = {};
    (GB.species || []).forEach((s) => { const k = classKey(s.id); (byClass[k] = byClass[k] || []).push(s.name); });
    const rowsHtml = Object.keys(CFG.classes).map((k) => {
      const c = CFG.classes[k];
      return `<tr><td><b>${esc(c.label)}</b><br><small>${esc((byClass[k] || []).join("، ") || "—")}</small></td><td>${fmt(c.co2Mature, c.co2Mature < 1 ? 1 : 0)}</td><td>${fmt(c.matureYears)}</td><td>${esc(c.basis)}</td></tr>`;
    }).join("");
    $("nsy-method-body").innerHTML = `
      <ol class="nsy-steps">
        <li><b>الأشجار:</b> العدد الفعلي من أرقام المبادرة (المزروع والموثّق فقط)، وأنواعها وتواريخ زراعتها من سجل الأشجار المسجلة.</li>
        <li><b>ثاني أكسيد الكربون لكل نبتة سنوياً</b> = معدل النضج للفئة × min(1، العمر ÷ سنوات النضج) × معامل الموقع (${fmt(CFG.siteFactor, 2)}) × نسبة البقاء (${fmt(CFG.survivalRate, 2)}). الشتلات الصغيرة تمتص أقل بكثير من الناضجة، لذلك تبدأ الأرقام صغيرة وتكبر مع السنين.</li>
        <li><b>الأكسجين</b> = CO₂ × 32 ÷ 44 ≈ ${fmt(CFG.o2PerCo2, 3)}. هذا الأكسجين المقابل للكربون الذي تثبّته الشجرة في نموها، وليس ناتج التمثيل الضوئي الإجمالي الذي يُستهلك أغلبه في تنفس النبات والتحلل.</li>
        <li><b>المحاكاة:</b> الأشجار الجديدة تُحسب بعمر يساوي المدة المختارة، والأشجار الحالية تُحسب بعمرها الحالي + المدة نفسها. وتفترض نوعاً مثل المزروع حالياً ما لم تختر غير ذلك.</li>
      </ol>
      <div class="nsy-tablewrap"><table class="nsy-table"><thead><tr><th>الفئة (وأنواعها في الموقع)</th><th>كجم CO₂/سنة عند النضج</th><th>سنوات النضج</th><th>الأساس</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
      <p class="nsy-caveat">معدل الشجرة الكبيرة (22 كجم) تقدير متداول يتراوح عملياً بين 10 و40 كجم حسب النوع والعمر والمناخ. قيم الفئات الأخرى افتراضات متحفظة وليست قياسات لكل نوع، وتُعدَّل بسهولة من ملف <code dir="ltr">js/nursery-config.js</code>. لا تشمل التقديرات نفوق الأشجار أو شحّ المياه أو التقليم، ولا تُعدّ شهادة كربون.</p>
      <h4>المصادر</h4>
      <ul class="nsy-src">${CFG.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a></li>`).join("")}</ul>`;
  }

  /* ---------------------------------------------------------
     9) التشغيل
     --------------------------------------------------------- */
  buildScene();
  buildStatic();

  /* أنيميشن الخلفية يعمل فقط والقسم ظاهر، وعدّاد الأرقام يُعاد من الصفر أول ظهور */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => es.forEach((e) => {
      root.classList.toggle("is-live", e.isIntersecting);
      if (e.isIntersecting && !S.revealed) {
        S.revealed = true;
        if (!reduce && S.count != null) {
          ["trees", "co2", "o2", "pct"].forEach((k) => { if (anim[k]) { anim[k].v = 0; tween(k, anim[k].to, anim[k].render, 1100); } });
        }
      }
    }), { threshold: 0.12 }).observe(root);
  } else { root.classList.add("is-live"); }

  let rz = 0;
  const redraw = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { Object.keys(charts).forEach((id) => { const c = charts[id]; if (c && c.pts && $(id).clientWidth) drawChart(id, c.pts, c.o); }); }); };
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(redraw); ro.observe($("nsy-plot-g")); ro.observe($("nsy-plot-e")); } else window.addEventListener("resize", redraw);

  /* العدد الفعلي */
  (GB.statsReady || Promise.resolve(null)).then((st) => {
    const n = st ? Number(st.trees) : NaN;
    if (!isFinite(n)) return fail();
    setCount(n);
  }).catch(fail);
  /* السجل (أعمار وأنواع وتواريخ): يصل من trees.js */
  if (Array.isArray(GB.plantings)) setRows(GB.plantings);
  document.addEventListener("gb:plantings", (e) => setRows(e.detail));
  /* إن حدّث أي كود آخر الأرقام لاحقاً: document.dispatchEvent(new CustomEvent("gb:stats", {detail: {trees: N}})) */
  document.addEventListener("gb:stats", (e) => { if (e.detail && isFinite(Number(e.detail.trees))) setCount(e.detail.trees); });

  window.GBNursery = { setCount, setRows, setSim, state: S, model: { perPlant, potential, toO2, avgCurrent, avgNew, curTotal, simTotal, mass, levelOf } };
})();
