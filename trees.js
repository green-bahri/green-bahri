(function () {
  const GB0 = window.GB;
  const areas = GB0.areas;      /* تُملأ في مكانها بعد تحميل المناطق (GB.zonesReady) */
  let colleges = [];            /* من جدول colleges */
  let trees = [];               /* من public_plantings (التوثيقات المعتمدة) */
  /* ========== لوحة أثر المبادرة + حاسبة الأثر ========== */
  (function buildImpactDashboard() {
    const section = document.getElementById("college-participation");
    const range = document.getElementById("cc-range");
    const out = document.getElementById("cc-count");
    if (!section || !range || !out) return;

    const PER_TREE = { shade: 50, co2: 22, o2: 16 };
    const n = (v) => Math.round(v).toLocaleString("ar-EG");
    const els = {
      shade: document.getElementById("cc-shade"),
      co2: document.getElementById("cc-co2"),
      o2: document.getElementById("cc-o2")
    };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cur = { shade: 0, co2: 0, o2: 0 };
    let raf = 0;

    function paint() {
      for (const key in els) els[key].textContent = n(cur[key]);
    }
    function tween(count) {
      const to = {
        shade: count * PER_TREE.shade,
        co2: count * PER_TREE.co2,
        o2: count * PER_TREE.o2
      };
      cancelAnimationFrame(raf);
      if (reduce) {
        Object.assign(cur, to);
        paint();
        return;
      }
      const from = { ...cur };
      const started = performance.now();
      const duration = 650;
      (function step(now) {
        const progress = Math.min((now - started) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        for (const key in cur) cur[key] = from[key] + (to[key] - from[key]) * eased;
        paint();
        if (progress < 1) raf = requestAnimationFrame(step);
      })(started);
    }

    function setCount(count, colleges) {
      const planted = Math.max(0, Number(count) || 0);
      const participating = Math.max(0, Number(colleges) || 0);
      document.getElementById("impact-planted").textContent = n(planted);
      document.getElementById("impact-colleges").textContent = n(participating);

      /* يبدأ المؤشر من الرقم الفعلي، ولا يسمح بالنزول تحته؛ يمكن للزائر زيادة العدد فقط. */
      const max = Math.max(500, planted + 100);
      range.min = String(planted);
      range.max = String(max);
      range.value = String(planted);
      out.textContent = n(planted);
      document.getElementById("impact-current").textContent =
        "العدد الحالي " + n(planted) + " شجرة. يمكنك زيادة العدد لمعرفة الأثر المتوقع.";
      tween(planted);
    }

    range.addEventListener("input", () => {
      const value = Math.max(Number(range.min), Number(range.value));
      range.value = String(value);
      out.textContent = n(value);
      tween(value);
    });

    /* لا نعرض أرقاماً تخمينية عند تعذّر الاتصال بقاعدة البيانات. */
    (GB0.statsReady || Promise.resolve(null)).then((stats) => {
      if (!stats) {
        document.getElementById("impact-planted").textContent = "—";
        document.getElementById("impact-colleges").textContent = "—";
        document.getElementById("impact-current").textContent =
          "تعذّر تحميل الأرقام حالياً. حاول تحديث الصفحة.";
        range.disabled = true;
        return;
      }
      setCount(stats.trees, stats.colleges);
    }).catch(() => {
      range.disabled = true;
    });
  })();

  /* آخر زراعة في الهيرو + تقدم الحملة: من site_stats (GB.statsReady) */
  (function () {
    const goal = GB0.campaignGoal || 150;
    document.getElementById("camp-goal").textContent = goal.toLocaleString("ar-EG");
    const bar = document.querySelector(".camp-bar"), fill = document.getElementById("camp-fill");
    bar.setAttribute("aria-valuemax", goal);
    (GB0.statsReady || Promise.resolve(null)).then((st) => {
      const cnt = st ? st.trees : 0;
      document.getElementById("camp-n").textContent = cnt.toLocaleString("ar-EG");
      bar.setAttribute("aria-valuenow", cnt);
      requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = Math.max(2, Math.min(100, (cnt / goal) * 100)) + "%")));
      const lp = GB0.lastPlanting, box = document.getElementById("th-last");
      if (!lp || !lp.date || !box) return;
      const d = new Date(lp.date);
      if (isNaN(d)) return;
      document.getElementById("th-last-date").textContent = d.toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
      document.getElementById("th-last-count").textContent = lp.count ? lp.count.toLocaleString("ar-EG") + (lp.count === 1 ? " شجرة" : lp.count === 2 ? " شجرتان" : lp.count <= 10 ? " أشجار" : " شجرة") : "";
      box.hidden = false;
    });
    const wa = document.getElementById("cta-wa");
    if (wa && GB0.whatsapp) wa.href = "https://wa.me/" + GB0.whatsapp + "?text=" + encodeURIComponent("السلام عليكم، أرغب في المساهمة بشجرة في مبادرة نهضة جامعة بحري – حملة التشجير الكبرى. كيف أرتب الزراعة؟");
  })();
  const byId = (list, id) => (list.find((x) => x.id === id) || {}).name || "";
  const STATUS = { planted: "مزروعة", documented: "موثقة" };
  const $ = (id) => document.getElementById(id);

  function fill(sel, list) {
    list.forEach((x) => sel.add(new Option(x.name, x.id)));
  }

  const ICON = {
    leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    cap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 10-10-5-10 5 10 5 10-5Z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  };
  let status = "";

  /* ربط الشجرة المسجلة بنوعها المعتمد لعرض صورته: بالمعرّف species إن وُجد، وإلا بتطابق الاسم (بدون "ال") */
  const norm = (s) => String(s || "").trim().replace(/^ال/, "");
  function speciesOf(t) {
    const list = window.GB.species || [];
    if (t.species) return list.find((s) => s.id === t.species) || null;
    const n = norm(t.name);
    if (n.length < 2) return null;
    return list.find((s) => norm(s.name) === n) || list.find((s) => norm(s.name).includes(n)) || null;
  }

  function card(t, i) {
    const el = document.createElement("article");
    const sp = speciesOf(t);
    el.className = "card tree is-" + t.status + (sp ? " has-photo" : "");
    const date = new Date(t.date).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
    el.innerHTML = `
      <div class="tree-photo" aria-hidden="true">${sp ? "" : ICON.leaf}</div>
      <span class="badge badge-${t.status}"></span>
      <h3></h3>
      <ul class="tree-meta">
        <li>${ICON.pin}<span></span></li>
        <li>${ICON.cap}<span></span></li>
        <li>${ICON.cal}<span></span></li>
      </ul>
      <small class="tree-id"></small>`;
    if (sp) el.querySelector(".tree-photo").style.backgroundImage = 'url("assets/species/' + sp.img + '-real.jpg")';
    el.querySelector(".badge").textContent = STATUS[t.status];
    el.querySelector("h3").textContent = t.name;
    const s = el.querySelectorAll(".tree-meta span");
    s[0].textContent = byId(areas, t.area) || "منطقة أخرى";
    s[1].textContent = byId(colleges, t.college);
    s[2].textContent = date;
    el.querySelector(".tree-id").textContent = t.id;
    return el;
  }

  function render() {
    const q = $("f-q").value.trim();
    const a = $("f-area").value, c = $("f-college").value;
    const list = trees.filter((t) =>
      (!q || t.name.includes(q) || t.id.toLowerCase().includes(q.toLowerCase())) &&
      (!a || t.area === a) && (!c || t.college === c) && (!status || t.status === status));
    $("tree-grid").replaceChildren(...list.map(card));
    $("tree-count").textContent = list.length === trees.length
      ? "كل الأشجار: " + list.length.toLocaleString("ar-EG")
      : list.length.toLocaleString("ar-EG") + " من " + trees.length.toLocaleString("ar-EG") + " شجرة";
    $("tree-empty").hidden = list.length > 0;
    $("tree-grid").hidden = list.length === 0;
    $("f-reset").hidden = !(q || a || c || status);
  }
  function resetFilters() {
    $("f-q").value = ""; $("f-area").value = ""; $("f-college").value = ""; status = "";
    document.querySelectorAll(".rf-chip").forEach((x) => x.classList.toggle("is-on", x.dataset.status === ""));
    render();
  }
  ["f-q", "f-area", "f-college"].forEach((id) => $(id).addEventListener("input", render));
  document.querySelectorAll(".rf-chip").forEach((b) => b.addEventListener("click", () => {
    status = b.dataset.status;
    document.querySelectorAll(".rf-chip").forEach((x) => x.classList.toggle("is-on", x === b));
    render();
  }));
  $("f-reset").addEventListener("click", resetFilters);
  $("empty-reset").addEventListener("click", resetFilters);

  /* تحميل السجل من الداتابيز: المناطق + الكليات + التوثيقات المعتمدة (بدون أسماء الطلاب) */
  $("tree-count").textContent = "جاري تحميل الأشجار…";
  Promise.all([
    GB0.zonesReady || Promise.resolve(),
    GB0.rest("colleges?select=id,name&is_active=eq.true&order=sort_order.asc"),
    GB0.rest("public_plantings?select=id,species,area_id,college_id,planted_on&order=planted_on.asc,id.asc&limit=1000"),
  ]).then(([, cols, rows]) => {
    colleges = cols;
    const spName = (id) => ((GB0.species || []).find((x) => x.id === id) || {}).name || "شجرة";
    trees = rows.map((r, i) => ({ id: "T-" + String(i + 1).padStart(3, "0"), name: spName(r.species), species: r.species, area: r.area_id, college: r.college_id, date: r.planted_on, status: "documented" })).reverse();
    fill($("f-area"), areas);
    fill($("f-college"), colleges);
    render();
  }).catch((e) => {
    console.warn("[trees registry]", e);
    $("tree-count").textContent = "تعذّر تحميل الأشجار الآن. جرّب لاحقاً.";
    $("tree-grid").hidden = true;
  });

  /* ---------- ساهم بشجرة ---------- */
  const { species, whatsapp } = window.GB;
  let kind = "shade", picked = null;
  const pickImg = $("pick-img"), pickBar = $("pick-bar"), spGrid = $("sp-grid"), pickText = $("pick-text"), pickGo = $("pick-go"), pickName = $("pick-name");
  function msg() {
    const who = pickName.value.trim();
    return "السلام عليكم، " + (who ? "أنا " + who + "، " : "") + "أرغب في المساهمة بشجرة (" + picked.name + ") في مبادرة نهضة جامعة بحري – حملة التشجير الكبرى. كيف أرتب الزراعة؟";
  }
  function updatePick() {
    document.querySelectorAll(".sp").forEach((b) => b.classList.toggle("is-on", picked && b.dataset.id === picked.id));
    if (!picked) { pickText.textContent = "لم تختر شجرة بعد"; pickImg.hidden = true; pickBar.classList.remove("is-picked"); pickGo.classList.add("is-disabled"); pickGo.setAttribute("aria-disabled", "true"); pickGo.removeAttribute("href"); return; }
    pickText.innerHTML = "اخترت: <b></b>"; pickText.querySelector("b").textContent = picked.name;
    pickImg.src = "assets/species/" + picked.img + ".webp"; pickImg.hidden = false; pickBar.classList.add("is-picked");
    pickGo.classList.remove("is-disabled"); pickGo.removeAttribute("aria-disabled");
    pickGo.href = "https://wa.me/" + whatsapp + "?text=" + encodeURIComponent(msg());
  }
  function drawSpecies() {
    spGrid.className = "sp-grid sp-" + kind;
    spGrid.replaceChildren(...species.filter((s) => s.kind === kind).map((s) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "sp"; b.dataset.id = s.id;
      b.innerHTML = '<img alt=""><span></span>';
      b.querySelector("img").src = "assets/species/" + s.img + "-real.jpg";
      b.querySelector("span").textContent = s.name;
      b.addEventListener("click", () => { picked = s; updatePick(); });
      return b;
    }));
    updatePick();
  }
  document.querySelectorAll(".sp-tabs .chip").forEach((c) => c.addEventListener("click", () => {
    kind = c.dataset.kind;
    document.querySelectorAll(".sp-tabs .chip").forEach((x) => x.classList.toggle("is-on", x === c));
    drawSpecies();
  }));
  pickName.addEventListener("input", () => { if (picked) updatePick(); });
  pickGo.addEventListener("click", (e) => { if (!picked) e.preventDefault(); });
  document.querySelectorAll(".sp-tabs .chip").forEach((c) => {
    const n = species.filter((s) => s.kind === c.dataset.kind).length;
    c.insertAdjacentHTML("beforeend", ' <small class="chip-n">' + n + "</small>");
  });
  drawSpecies();
})();
