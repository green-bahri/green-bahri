/* المرحلة 3: خريطة زمنية (كل نقطة = شجرة حقيقية بترتيب تاريخ الزراعة) + سباق الكليات.
   المصادر: public_plantings (area_id, planted_on) + GB.areas (lat,lng من tree_zones_live) + college_leaderboard.
   لو ما رجعت بيانات يبقى القسمان مخفيين، ولا نعرض أرقاماً وهمية أبداً. */
(function () {
  const GB = window.GB; if (!GB || !GB.rest) return;
  const tl = document.querySelector(".tl"), race = document.querySelector(".race"); if (!tl && !race) return;
  const ar = (v) => Number(v).toLocaleString("ar-EG");
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t) => 1 - Math.pow(1 - t, 3);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- سباق الكليات ---------- */
  if (race) GB.rest("college_leaderboard?select=college_id,name,points,trees_planted").then((rows) => {
    rows = (rows || []).filter((r) => r.trees_planted > 0 || r.points > 0).sort((a, b) => (b.trees_planted - a.trees_planted) || (b.points - a.points)).slice(0, 8);
    if (rows.length < 2) return;
    const max = Math.max(...rows.map((r) => r.trees_planted), 1), list = race.querySelector(".rc-list"); list.textContent = "";
    rows.forEach((r, i) => {
      const li = document.createElement("div"); li.className = "rc"; li.style.setProperty("--i", i); li.style.setProperty("--w", Math.max(4, (r.trees_planted / max) * 100) + "%");
      const n = document.createElement("div"); n.className = "rc-n"; n.textContent = ar(i + 1);
      const b = document.createElement("div"), top = document.createElement("div"), nm = document.createElement("span"), v = document.createElement("span"), tr = document.createElement("div"), f = document.createElement("i");
      top.className = "rc-top"; nm.textContent = r.name; v.textContent = ar(r.trees_planted) + " شجرة · " + ar(r.points) + " نقطة"; top.append(nm, v);
      tr.className = "rc-track"; f.className = "rc-fill"; tr.appendChild(f); b.append(top, tr); li.append(n, b); list.appendChild(li);
    });
    race.hidden = false;
    if (reduce || !("IntersectionObserver" in window)) { race.classList.add("in"); return; }
    new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { race.classList.add("in"); io.disconnect(); } }, { threshold: 0.25 }).observe(race);
  }).catch(() => {});

  /* ---------- الخريطة الزمنية ---------- */
  if (!tl) return;
  Promise.all([GB.zonesReady || Promise.resolve(), GB.rest("public_plantings?select=area_id,planted_on&order=planted_on.asc,id.asc&limit=1000")]).then(([, rows]) => {
    const zones = (GB.areas || []).filter((z) => typeof z.lat === "number" && typeof z.lng === "number");
    rows = (rows || []).filter((r) => r.planted_on);
    if (zones.length < 2 || rows.length < 3) return;
    start(zones, rows);
  }).catch(() => {});

  function start(zones, rows) {
    const cv = tl.querySelector("canvas"), ctx = cv.getContext("2d"), map = tl.querySelector(".tl-map");
    const dateEl = tl.querySelector(".tl-date"), cntEl = tl.querySelector(".tl-count"), lblEl = tl.querySelector(".tl-lbl"), endEl = tl.querySelector(".tl-end"), endTxt = endEl.querySelector("p");
    const W = 640, H = 480, font = getComputedStyle(document.body).fontFamily;
    /* إسقاط المناطق على لوحة 640×480 */
    const la = zones.map((z) => z.lat), lo = zones.map((z) => z.lng), k = Math.cos((la.reduce((a, b) => a + b) / la.length) * Math.PI / 180);
    const x0 = Math.min(...lo), x1 = Math.max(...lo), y0 = Math.min(...la), y1 = Math.max(...la), dx = Math.max((x1 - x0) * k, 1e-9), dy = Math.max(y1 - y0, 1e-9);
    const s = Math.min((W - 130) / dx, (H - 100) / dy);
    zones.forEach((z) => { z.px = W / 2 + ((z.lng - x0) * k - dx / 2) * s; z.py = H / 2 - ((z.lat - y0) - dy / 2) * s; z.n = 0; });
    let dmin = 1e9; zones.forEach((a, i) => zones.slice(i + 1).forEach((b) => { dmin = Math.min(dmin, Math.hypot(a.px - b.px, a.py - b.py)); }));
    const byId = new Map(zones.map((z) => [z.id, z])), trees = [];
    rows.forEach((r) => { const z = byId.get(r.area_id); if (!z) return; trees.push({ z, d: r.planted_on, k: z.n++ }); });
    if (trees.length < 3) return;
    const maxN = Math.max(...zones.map((z) => z.n)), gap = Math.min(7, (dmin * 0.46) / Math.sqrt(maxN)), rad = Math.max(1.8, gap * 0.4);
    trees.forEach((t) => { const rr = gap * Math.sqrt(t.k + 0.5), a = t.k * 2.399963; t.x = t.z.px + Math.cos(a) * rr; t.y = t.z.py + Math.sin(a) * rr; });
    const total = trees.length, empty = zones.filter((z) => !z.n).length;
    const fmt = (d) => new Date(d + "T00:00:00").toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
    tl.hidden = false;

    let sc = 1, ox = 0, oy = 0, dpr = 1, cw = 0, ch = 0;
    function size() { dpr = Math.min(devicePixelRatio || 1, 1.5); cw = map.clientWidth; ch = map.clientHeight; cv.width = cw * dpr; cv.height = ch * dpr; sc = Math.min(cw / W, ch / H); ox = (cw - W * sc) / 2; oy = (ch - H * sc) / 2; }
    function draw(N, time) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, ch); ctx.save(); ctx.translate(ox, oy); ctx.scale(sc, sc);
      ctx.textAlign = "center"; ctx.font = "600 13px " + font;
      zones.forEach((z) => { /* حلقة المنطقة + اسمها (الفاضية بتومض وتنتظر أول شجرة) */
        const R = Math.max(14, gap * Math.sqrt(z.n + 0.5) + 8);
        ctx.beginPath(); ctx.arc(z.px, z.py, R, 0, 6.283); ctx.setLineDash(z.n ? [] : [4, 5]);
        const pulse = z.n ? 0.22 : 0.3 + 0.2 * Math.sin(time * 2 + z.px); ctx.strokeStyle = `rgba(200,230,184,${pulse})`; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = z.n ? "rgba(232,241,233,.8)" : "rgba(232,241,233,.5)"; ctx.fillText(z.name, z.px, z.py + R + 15);
      });
      ctx.fillStyle = "#a4c3a2"; ctx.beginPath(); let any = false; const pops = [];
      for (let i = 0; i < total; i++) { const age = N - i; if (age <= 0) break; const t = trees[i]; if (age >= 1.6) { ctx.moveTo(t.x + rad, t.y); ctx.arc(t.x, t.y, rad, 0, 6.283); any = true; } else pops.push([t, age]); }
      if (any) ctx.fill();
      pops.forEach(([t, age]) => { const u = ease(age / 1.6), r = rad * (u + 0.9 * (1 - u) * Math.sin(u * 3.14)); ctx.fillStyle = "#e9f7d6"; ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, 6.283); ctx.fill(); ctx.strokeStyle = `rgba(233,247,214,${0.6 * (1 - u)})`; ctx.beginPath(); ctx.arc(t.x, t.y, rad + 14 * u, 0, 6.283); ctx.stroke(); });
      ctx.restore();
    }
    function progress() { const r = tl.getBoundingClientRect(); return clamp(-r.top / (r.height - innerHeight)); }
    let lastIdx = -2;
    function ui(p, N) {
      const idx = Math.min(total, Math.floor(N)), shown = idx; tl.style.setProperty("--tp", clamp(N / total).toFixed(3));
      if (idx !== lastIdx) { lastIdx = idx; cntEl.textContent = ar(shown); dateEl.textContent = shown ? fmt(trees[Math.max(0, shown - 1)].d) : "قبل أول شجرة"; lblEl.textContent = shown === 1 ? "شجرة واحدة" : shown === 2 ? "شجرتان" : shown <= 10 ? "أشجار" : "شجرة"; }
      endEl.classList.toggle("on", N >= total - 0.5);
    }
    const waiting = empty === 1 ? "منطقة واحدة تنتظر" : empty === 2 ? "منطقتان تنتظران" : empty <= 10 ? ar(empty) + " مناطق تنتظر" : ar(empty) + " منطقة تنتظر";
    endTxt.textContent = empty ? waiting + " أول شجرة. أي واحدة منها يمكن أن تحمل اسمك." : "كل منطقة فيها شجرة، وفي الجامعة متسع لأكثر. هل تضيف اسمك؟";
    size();
    if (reduce) { tl.style.height = "auto"; draw(total + 5, 0); ui(1, total); return void addEventListener("resize", () => { size(); draw(total + 5, 0); }); }
    const PAD = 0.12; /* أول 12% من السكرول لأجل الدخول */
    const toN = (p) => clamp((p - PAD * 0.4) / (1 - PAD)) * (total + 2);
    let target = toN(progress()), cur = target, last = performance.now(), lastDraw = 0, raf = 0, visible = false;
    function render(now) { draw(cur, now / 1000); ui(0, cur); lastDraw = now; }
    function tick(now) {
      raf = 0; if (!visible) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; target = toN(progress());
      const d = target - cur; cur = Math.abs(d) < 0.01 ? target : cur + d * (1 - Math.exp(-dt * 6));
      const moving = cur !== target; if (moving || now - lastDraw > 66) render(now);
      raf = requestAnimationFrame(tick); /* النبض على الحلقات الفاضية يحتاج رسم هادئ (15 فريم/ث) */
    }
    function kick() { if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
    addEventListener("scroll", kick, { passive: true }); addEventListener("resize", () => { size(); render(performance.now()); });
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; document.body.classList.toggle("in-tl", visible); if (visible) { target = toN(progress()); cur = target; render(performance.now()); kick(); } }).observe(tl);
    render(performance.now());
  }
})();
