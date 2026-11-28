(function () {
  const { areas, colleges, trees } = window.GB;
  /* ========== قسم مشاركة الكليات (تخطيط جانبي) ========== */
  (function buildCollegeCards() {
    const rows = colleges
      .map((c) => ({
        ...c,
        total: trees.filter((t) => t.college === c.id).length,
        doc: trees.filter((t) => t.college === c.id && t.status === "documented").length,
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "ar"));

    const max = Math.max(...rows.map((r) => r.total), 1);
    const n = (v) => v.toLocaleString("ar-EG");

    rows.forEach((r) => (r.rank = 1 + rows.filter((x) => x.total > r.total).length));

    const leftContainer = document.getElementById("cp-left");
    const rightContainer = document.getElementById("cp-right");
    if (!leftContainer || !rightContainer) return;

    const PERSON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';

    rows.forEach((r, i) => {
      const el = document.createElement("article");
      el.className = "cp-card";
      const pct = Math.round((r.total / max) * 100);
      const studentsCount = r.students || 0;
      el.innerHTML = `
        <div class="cp-card-top">
          <span class="cp-rank">${n(r.rank)}</span>
        </div>
        <h3></h3>
        <div class="cp-card-stats">
          <span class="cp-num">${n(r.total)}</span>
          <span class="cp-lbl">شجرة</span>
        </div>
        ${studentsCount ? `<div class="cp-students">${PERSON_ICON} ${n(studentsCount)} طالب مشارك</div>` : ""}
        <div class="cp-bar"><i data-w="${pct}"></i></div>
        <small>${n(r.doc)} موثّقة</small>`;
      el.querySelector("h3").textContent = r.name;

      /* نصف البطاقات يمين ونصفها يسار */
      if (i % 2 === 0) {
        rightContainer.appendChild(el);
      } else {
        leftContainer.appendChild(el);
      }
    });

    /* حركة الأشرطة عند الظهور */
    const section = document.getElementById("college-participation");
    if (!section) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function playBars() {
      section.querySelectorAll("[data-w]").forEach((b) => {
        b.style.width = b.dataset.w + "%";
      });
    }
    if ("IntersectionObserver" in window && !reduceMotion) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { playBars(); io.unobserve(e.target); }
        });
      }, { threshold: 0.2 });
      io.observe(section);
    } else {
      playBars();
    }
  })();
  const byId = (list, id) => (list.find((x) => x.id === id) || {}).name || "";
  const STATUS = { planted: "مزروعة", documented: "موثقة" };
  const $ = (id) => document.getElementById(id);

  function fill(sel, list) {
    list.forEach((x) => sel.add(new Option(x.name, x.id)));
  }
  fill($("f-area"), areas);
  fill($("f-college"), colleges);

  const LEAF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';

  function card(t) {
    const el = document.createElement("article");
    el.className = "card tree";
    const date = new Date(t.date).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
    el.innerHTML = `
      <div class="tree-top">
        <div class="card-icon">${LEAF}</div>
        <span class="badge badge-${t.status}">${STATUS[t.status]}</span>
      </div>
      <h3></h3>
      <ul class="tree-meta"><li></li><li></li><li></li></ul>
      <small class="tree-id"></small>`;
    el.querySelector("h3").textContent = t.name;
    const li = el.querySelectorAll("li");
    li[0].textContent = "📍 " + byId(areas, t.area);
    li[1].textContent = "🎓 " + byId(colleges, t.college);
    li[2].textContent = "🗓 " + date;
    el.querySelector(".tree-id").textContent = t.id;
    return el;
  }

  function render() {
    const q = $("f-q").value.trim();
    const a = $("f-area").value, c = $("f-college").value, s = $("f-status").value;
    const list = trees.filter((t) =>
      (!q || t.name.includes(q) || t.id.toLowerCase().includes(q.toLowerCase())) &&
      (!a || t.area === a) && (!c || t.college === c) && (!s || t.status === s));
    const grid = $("tree-grid");
    grid.replaceChildren(...list.map(card));
    $("tree-count").textContent = list.length.toLocaleString("ar-EG") + " شجرة";
    $("tree-empty").hidden = list.length > 0;
  }
  ["f-q", "f-area", "f-college", "f-status"].forEach((id) => $(id).addEventListener("input", render));
  render();

  /* ---------- ساهم بشجرة ---------- */
  const { species, whatsapp } = window.GB;
  let kind = "shade", picked = null;
  const spGrid = $("sp-grid"), pickText = $("pick-text"), pickGo = $("pick-go"), pickName = $("pick-name");
  function msg() {
    const who = pickName.value.trim();
    return "السلام عليكم، " + (who ? "أنا " + who + "، " : "") + "أرغب في المساهمة بشجرة (" + picked.name + ") في مبادرة نهضة جامعة بحري – حملة التشجير الكبرى. كيف أرتب الزراعة؟";
  }
  function updatePick() {
    document.querySelectorAll(".sp").forEach((b) => b.classList.toggle("is-on", picked && b.dataset.id === picked.id));
    if (!picked) { pickText.textContent = "لم تختر شجرة بعد"; pickGo.classList.add("is-disabled"); pickGo.setAttribute("aria-disabled", "true"); pickGo.removeAttribute("href"); return; }
    pickText.innerHTML = "اخترت: <b></b>"; pickText.querySelector("b").textContent = picked.name;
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
  drawSpecies();
})();
