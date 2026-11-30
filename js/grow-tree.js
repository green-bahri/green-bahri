/* المرحلة 2 (v2): شجرة تُولَّد برمجياً (تفرّعات عضوية + أوراق) وتنمو مع السكرول على canvas.
   الأرقام ما زالت تُملأ من home.js عبر data-stat / data-stat-label / #today-pill.
   لتغيير شكل الشجرة: غيّر SEED (يعطي شجرة مختلفة) أو القيم في CFG. */
(function () {
  const sec = document.querySelector(".grow");
  if (!sec) return;
  const wrap = sec.querySelector(".grow-tree"), cv = wrap && wrap.querySelector("canvas"), tag = wrap && wrap.querySelector(".gr-tag");
  const beats = [...sec.querySelectorAll(".gb")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const CFG = { SEED: 7, maxD: 7, grow0: 0.04, grow1: 0.62, leaf0: 0.46, leaf1: 0.9, tagAt: 0.86 };

  function rng(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const R = rng(CFG.SEED), rr = (a, b) => a + (b - a) * R();

  /* ---- توليد الأغصان ---- */
  const B = [], L = [], W = 400, H = 600, GY = 574;
  const span = CFG.grow1 - CFG.grow0, lv = span / (CFG.maxD + 1);
  function branch(x, y, ang, len, w, d, tStart, parent) {
    const x1 = x + Math.sin(ang) * len, y1 = y - Math.cos(ang) * len;
    const bend = (R() - 0.5) * len * (d === 0 ? 0.16 : 0.34);
    const nx = Math.cos(ang), ny = Math.sin(ang);
    const t0 = Math.max(tStart, CFG.grow0 + lv * d), t1 = t0 + lv * (d === 0 ? 1.7 : 1.35);
    const b = { x0: x, y0: y, x1, y1, cx: (x + x1) / 2 + nx * bend, cy: (y + y1) / 2 + ny * bend, w0: w, w1: w * (d === 0 ? 0.62 : 0.7), d, t0, t1, ang };
    B.push(b);
    const pt = (t) => { const u = 1 - t; return [u * u * x + 2 * u * t * b.cx + t * t * x1, u * u * y + 2 * u * t * b.cy + t * t * y1]; };
    if (d >= CFG.maxD - 2) { /* أوراق على أطراف الأغصان الدقيقة، وبعض الأوراق على جوانبها */
      const n = d === CFG.maxD ? 4 : d === CFG.maxD - 1 ? 2 : 1;
      for (let i = 0; i < n; i++) { const t = d === CFG.maxD ? 1 : rr(0.5, 1), p = pt(t); leaf(p[0], p[1], b); }
    }
    if (d === CFG.maxD) return b;
    const kids = d === 0 ? 0 : 2 + (R() < 0.5 ? 1 : 0);
    const base = len * rr(0.74, 0.84), spread = d < 2 ? rr(0.45, 0.6) : rr(0.38, 0.62);
    if (d === 0) { /* الجذع: يستمر لأعلى وتخرج منه أغصان جانبية كبيرة */
      branch(x1, y1, ang + rr(-0.08, 0.08), base * 0.95, w * 0.6, 1, t1 - lv * 0.2, b);
      [[0.52, -1], [0.66, 1], [0.8, -1], [0.9, 1]].forEach(([t, s]) => { const p = pt(t); branch(p[0], p[1], ang + s * rr(0.7, 1.0), len * rr(0.42, 0.56), w * 0.42, 1, t0 + (t1 - t0) * t, b); });
      return b;
    }
    for (let i = 0; i < kids; i++) {
      const s = kids === 2 ? (i === 0 ? -1 : 1) : (i - 1);
      let a = ang * 0.8 + s * spread + rr(-0.12, 0.12);
      branch(x1, y1, a, base * (s === 0 ? 0.92 : 1) * rr(0.9, 1.05), w * 0.66, d + 1, t1 - lv * 0.25, b);
    }
    if (d >= 1 && d <= 3 && R() < 0.7) { const t = rr(0.45, 0.8), p = pt(t), s = R() < 0.5 ? -1 : 1; branch(p[0], p[1], ang + s * rr(0.8, 1.1), len * rr(0.45, 0.6), w * 0.4, Math.min(d + 2, CFG.maxD), t0 + (t1 - t0) * t, b); }
    return b;
  }
  function leaf(x, y, b) {
    const k = R(), c = k < 0.5 ? 0 : k < 0.78 ? 1 : k < 0.92 ? 2 : 3;
    const th = CFG.leaf0 + (CFG.leaf1 - CFG.leaf0) * clamp(R() * 0.75 + (1 - y / GY) * 0.25);
    L.push({ x: x + rr(-9, 9), y: y + rr(-9, 9), a: rr(0, 6.283), s: rr(10, 19), c, th, ph: rr(0, 6.283) });
  }
  branch(W / 2, GY, rr(-0.03, 0.03), 118, 17, 0, CFG.grow0, null);
  B.sort((a, b) => a.d - b.d);
  /* جذور صغيرة وعشب ثابت */
  const roots = [[-1, 26, 10], [1, 30, 12], [-1, 14, 5], [1, 16, 6]].map(([s, l, d]) => ({ s, l, d }));
  const grass = Array.from({ length: 22 }, () => ({ x: rr(50, 350), h: rr(5, 15), l: rr(-4, 4) }));
  const COL = { light: ["#245c45", "#a4c3a2", "#173f30", "#3f8a60"], dark: ["#6fae88", "#c8e6b8", "#3f8a60", "#a4c3a2"] };

  /* ---- الرسم (محسَّن: أوراق مجمّعة بالمسار، أخشاب مخزّنة بعد اكتمال النمو، رسم عند الحاجة فقط) ---- */
  const ctx = cv.getContext("2d"), Lc = [0, 1, 2, 3].map((c) => L.filter((l) => l.c === c));
  const R2 = rng(99), rr2 = (a, b) => a + (b - a) * R2();
  const fall = Array.from({ length: 7 }, () => ({ x: rr2(110, 290), y: rr2(120, 230), sp: rr2(0.025, 0.045), off: R2(), ph: rr2(0, 6.28), s: rr2(8, 12), c: R2() < 0.5 ? 0 : 1 }));
  const flies = Array.from({ length: 16 }, () => ({ rx: rr2(90, 195), ry: rr2(70, 170), sp: rr2(0.15, 0.4), ph: rr2(0, 6.28), ph2: rr2(0, 6.28) }));
  let sc = 1, ox = 0, dpr = 1, cw = 0, ch = 0, hanger = null, wood = null, woodDark = null;
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5); cw = wrap.clientWidth; ch = wrap.clientHeight;
    cv.width = cw * dpr; cv.height = ch * dpr; sc = Math.min(cw / W, ch / H); ox = (cw - W * sc) / 2; wood = null; place();
  }
  const T = (x, y) => [ox + x * sc, ch - (H - y) * sc];
  function place() { if (!tag || !hanger) return; const p = T(hanger.x, hanger.y); tag.style.left = p[0] + "px"; tag.style.top = p[1] + "px"; }
  (function () {
    const c = B.filter((b) => b.d === 1 && b.x1 < W / 2 - 20).sort((a, b) => b.y0 - a.y0)[0] || B.find((b) => b.d === 1);
    if (!c) return; const t = 0.8, u = 1 - t;
    hanger = { x: u * u * c.x0 + 2 * u * t * c.cx + t * t * c.x1, y: u * u * c.y0 + 2 * u * t * c.cy + t * t * c.y1 };
  })();

  function drawWood(c, p, dark) {
    const w1 = dark ? "#b08968" : "#6b4a33", w2 = dark ? "#c9a27c" : "#8b6347"; c.lineCap = "round";
    B.forEach((b) => {
      const f = ease(clamp((p - b.t0) / (b.t1 - b.t0))); if (f <= 0) return;
      const N = b.d <= 2 ? 9 : b.d <= 4 ? 4 : 2, n = Math.max(1, Math.ceil(N * f)); let px = b.x0, py = b.y0;
      c.strokeStyle = b.d < 2 ? w1 : w2;
      for (let i = 1; i <= n; i++) {
        const t = Math.min(i / N, f), u = 1 - t, x = u * u * b.x0 + 2 * u * t * b.cx + t * t * b.x1, y = u * u * b.y0 + 2 * u * t * b.cy + t * t * b.y1;
        c.lineWidth = b.w0 + (b.w1 - b.w0) * t; c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); px = x; py = y;
      }
    });
    const rp = clamp((p - 0.06) / 0.2); if (rp > 0) { c.strokeStyle = w1; roots.forEach((r) => { c.lineWidth = r.d * 0.5 + 2; c.beginPath(); c.moveTo(W / 2 + r.s * 3, GY - 4); c.quadraticCurveTo(W / 2 + r.s * r.l * 0.5, GY + 2, W / 2 + r.s * r.l * rp, GY + 5); c.stroke(); }); }
  }
  function leafPath(x, y, a, s) {
    const cs = Math.cos(a), sn = Math.sin(a), q = (px, py) => [x + px * cs - py * sn, y + px * sn + py * cs];
    const a1 = q(s * 0.35, -s * 0.55), a2 = q(s * 0.95, -s * 0.5), e = q(s, 0), b1 = q(s * 0.95, s * 0.5), b2 = q(s * 0.35, s * 0.55);
    ctx.moveTo(x, y); ctx.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], e[0], e[1]); ctx.bezierCurveTo(b1[0], b1[1], b2[0], b2[1], x, y);
  }
  function draw(p, time) {
    const dark = document.documentElement.getAttribute("data-theme") === "dark", pal = dark ? COL.dark : COL.light;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch);
    ctx.save(); ctx.translate(ox, ch - H * sc); ctx.scale(sc, sc);
    if (p > 0.3) { const g = ctx.createRadialGradient(W / 2, 230, 10, W / 2, 230, 230), ga = clamp((p - 0.3) / 0.5) * (dark ? 0.16 : 0.5); g.addColorStop(0, `rgba(255,236,170,${ga})`); g.addColorStop(1, "rgba(255,236,170,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = dark ? "rgba(0,0,0,.35)" : "rgba(23,63,48,.16)"; ctx.beginPath(); ctx.ellipse(W / 2, GY + 6, 120 * clamp(0.3 + p * 1.2, 0, 1), 9, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = dark ? "#6fae88" : "#3f8a60"; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.beginPath();
    grass.forEach((q, i) => { const gp = clamp((p - 0.02 - i * 0.004) / 0.12); if (gp <= 0) return; ctx.moveTo(q.x, GY + 6); ctx.quadraticCurveTo(q.x + q.l * 0.5, GY + 6 - q.h * gp * 0.6, q.x + q.l, GY + 6 - q.h * gp); }); ctx.stroke();
    if (p < 0.09) { ctx.globalAlpha = 1 - p / 0.09; ctx.fillStyle = "#8b6347"; ctx.beginPath(); ctx.ellipse(W / 2, GY - 2, 7, 9, 0, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
    /* الأخشاب: بعد اكتمال النمو نرسمها مرة واحدة في canvas جانبي ونكرّر نسخها */
    if (p >= CFG.grow1 + 0.02) {
      if (!wood || woodDark !== dark) {
        wood = wood || document.createElement("canvas"); wood.width = cv.width; wood.height = cv.height; woodDark = dark;
        const c = wood.getContext("2d"); c.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * ox, dpr * (ch - H * sc)); drawWood(c, 1, dark);
      }
      ctx.restore(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(wood, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.save(); ctx.translate(ox, ch - H * sc); ctx.scale(sc, sc);
    } else drawWood(ctx, p, dark);
    /* الأوراق: مسار واحد لكل لون */
    for (let c = 0; c < 4; c++) {
      ctx.beginPath(); let any = false;
      Lc[c].forEach((l) => { const f = ease(clamp((p - l.th) / 0.08)); if (f <= 0) return; any = true; leafPath(l.x, l.y, l.a + Math.sin(time * 1.3 + l.ph) * 0.14, l.s * f); });
      if (any) { ctx.fillStyle = pal[c]; ctx.fill(); }
    }
    /* أوراق تتساقط ببطء، ويراعات في الوضع الليلي */
    if (p > 0.9) { ctx.globalAlpha = 0.85; fall.forEach((q) => { const u = (time * q.sp + q.off) % 1; ctx.beginPath(); leafPath(q.x + Math.sin(time * 0.8 + q.ph) * 22, q.y + u * (GY - q.y), time * 0.9 + q.ph, q.s); ctx.fillStyle = pal[q.c]; ctx.globalAlpha = 0.85 * Math.sin(u * 3.14159); ctx.fill(); }); ctx.globalAlpha = 1; }
    if (dark && p > 0.5) {
      const k = clamp((p - 0.5) / 0.3); ctx.fillStyle = `rgba(255,236,150,${0.22 * k})`; ctx.beginPath();
      flies.forEach((f) => { const x = W / 2 + Math.cos(time * f.sp + f.ph) * f.rx, y = 290 + Math.sin(time * f.sp * 1.3 + f.ph2) * f.ry; ctx.moveTo(x + 11, y); ctx.arc(x, y, 11, 0, 6.283); }); ctx.fill();
      ctx.fillStyle = `rgba(255,246,190,${0.95 * k})`; ctx.beginPath();
      flies.forEach((f) => { const x = W / 2 + Math.cos(time * f.sp + f.ph) * f.rx, y = 290 + Math.sin(time * f.sp * 1.3 + f.ph2) * f.ry; ctx.moveTo(x + 2.6, y); ctx.arc(x, y, 2.6, 0, 6.283); }); ctx.fill();
    }
    ctx.restore();
    if (tag) tag.classList.toggle("on", p >= CFG.tagAt);
  }

  /* ---- السكرول: تقدّم مُنعَّم (lerp) + رسم عند الحاجة فقط ---- */
  function progress() { const r = sec.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); }
  function beat(p) { const i = p < 0.33 ? 0 : p < 0.7 ? 1 : 2; beats.forEach((b, k) => b.classList.toggle("on", k === i)); }
  size();
  if (reduce) { sec.style.height = "auto"; draw(1, 0); beats.forEach((b) => { b.style.cssText = "position:static;opacity:1;transform:none;translate:none;margin-bottom:2rem"; }); if (tag) tag.classList.add("on"); addEventListener("resize", () => { size(); draw(1, 0); }); return; }
  let target = progress(), cur = target, last = performance.now(), lastDraw = 0, raf = 0, visible = false;
  function render(now) { sec.style.setProperty("--p", cur.toFixed(3)); beat(cur); draw(cur, now / 1000); lastDraw = now; }
  function tick(now) {
    raf = 0; if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; target = progress();
    const d = target - cur; cur = Math.abs(d) < 0.0004 ? target : cur + d * (1 - Math.exp(-dt * 7));
    const moving = cur !== target, alive = cur >= 0.45 || document.documentElement.getAttribute("data-theme") === "dark" && cur > 0.5;
    if (moving || (alive && now - lastDraw > 33)) render(now);
    if (moving || alive) raf = requestAnimationFrame(tick);
  }
  function kick() { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", () => { size(); target = progress(); cur = target; render(performance.now()); });
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; document.body.classList.toggle("in-grow", visible); if (visible) { target = progress(); cur = target; render(performance.now()); kick(); } }).observe(sec);
  render(performance.now());
})();
