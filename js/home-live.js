/* =========================================================
   الرئيسية — الأقسام الحية:
   1) آخر زراعة في شريط أرقام الهيرو        (site_stats عبر GB.statsReady)
   2) سباق الكليات: أول ٥ كليات بالنقاط      (college_leaderboard)
   3) مسابقات الأسبوع + عدّاد حتى نهاية الجمعة (competitions)
   4) روابط واتساب برسالة جاهزة             (GB.whatsapp في data.js)
   لو فشل أي طلب، القسم يعرض رسالة لطيفة بدل أرقام وهمية.
   ========================================================= */
(function () {
  const GB = window.GB || {};
  const ar = (v) => Number(v || 0).toLocaleString("ar-EG");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* ---------- 4) واتساب ---------- */
  const WA = GB.whatsapp || "249115937058";
  const DEFAULT_MSG = "السلام عليكم، أرغب في التبرع بشتلة لحملة التشجير الكبرى – جامعة بحري. كيف أرتب ذلك؟";
  document.querySelectorAll("[data-wa], [data-wa-text]").forEach((a) => {
    a.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(a.dataset.waText || DEFAULT_MSG);
  });

  /* ---------- 1) آخر زراعة في الهيرو ---------- */
  (GB.statsReady || Promise.resolve(null)).then(() => {
    const lp = GB.lastPlanting, box = document.getElementById("hero-last");
    if (!lp || !lp.count || !box) return;
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const days = Math.round((d0 - new Date(lp.date + "T00:00:00")) / 864e5);
    const when = days <= 0 ? "اليوم" : days === 1 ? "أمس" : "قبل " + ar(days) + " يوم";
    box.append(el("b", null, when), el("span", null, "آخر زراعة"));
    box.hidden = false;
  });

  /* ---------- 2) سباق الكليات ---------- */
  (function race() {
    const list = document.getElementById("race-list");
    if (!list) return;
    const empty = (msg) => {
      list.innerHTML = "";
      const li = el("li", "race-empty");
      li.append(el("b", null, "السباق في انتظار أول شجرة"), el("span", null, msg));
      const a = el("a", "btn btn-primary", "تبرّع بشتلة لكليتك"); a.href = "trees.html"; li.append(a);
      list.append(li);
    };
    if (!GB.rest) { empty("كليتك ممكن تكون الأولى."); return; }
    GB.rest("college_leaderboard?select=college_id,name,points,trees_planted&order=points.desc&limit=5")
      .then((rows) => {
        rows = (rows || []).filter((r) => r && r.name);
        const top = Math.max(0, ...rows.map((r) => Number(r.points) || 0));
        if (!rows.length || top <= 0) { empty("أول كلية تزرع تتصدّر الترتيب. كليتك ممكن تكون الأولى."); return; }
        list.innerHTML = "";
        rows.forEach((r, i) => {
          const pts = Number(r.points) || 0, trees = Number(r.trees_planted) || 0;
          const li = el("li", "race-row" + (i === 0 ? " is-lead" : ""));
          li.style.setProperty("--w", Math.max(4, Math.round((pts / top) * 100)) + "%");
          li.style.setProperty("--i", i);
          const rank = el("span", "race-rank", ar(i + 1));
          const body = el("div", "race-body");
          const top1 = el("div", "race-top");
          top1.append(el("b", "race-name", r.name));
          const meta = el("span", "race-meta");
          meta.append(el("b", null, ar(pts)), document.createTextNode(" نقطة"));
          top1.append(meta);
          const bar = el("div", "race-bar"); bar.append(el("i"));
          const sub = el("small", "race-sub", ar(trees) + (trees >= 3 && trees <= 10 ? " أشجار" : " شجرة"));
          body.append(top1, bar, sub);
          li.append(rank, body);
          list.append(li);
        });
        /* الأشرطة تتملأ لما القسم يظهر */
        if ("IntersectionObserver" in window) {
          const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { list.classList.add("go"); io.disconnect(); } }, { threshold: 0.25 });
          io.observe(list);
        } else list.classList.add("go");
      })
      .catch((e) => { console.warn("[race]", e); empty("تعذّر تحميل الترتيب الآن. جرّب لاحقاً أو افتح صفحة الكليات."); });
  })();

  /* ---------- 3) مسابقات الأسبوع + العدّاد ---------- */
  (function week() {
    const cd = document.getElementById("countdown");
    if (!cd) return;
    const out = { d: cd.querySelector('[data-cd="d"]'), h: cd.querySelector('[data-cd="h"]'), m: cd.querySelector('[data-cd="m"]') };

    /* نهاية أسبوع الدوري: منتصف ليل الجمعة/السبت بتوقيت الخرطوم (UTC+2) */
    const weekEnd = () => {
      const K = 2 * 3600e3, now = Date.now(), k = new Date(now + K);
      let days = (6 - k.getUTCDay() + 7) % 7; if (days === 0) days = 7;
      return Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + days) - K;
    };
    let end = weekEnd();

    const paint = () => {
      let ms = end - Date.now();
      if (ms <= 0) { end = weekEnd(); ms = end - Date.now(); }
      const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
      out.d.textContent = ar(d); out.h.textContent = ar(h); out.m.textContent = ar(m);
      cd.setAttribute("aria-label", "متبقٍ " + ar(d) + " يوم و" + ar(h) + " ساعة و" + ar(m) + " دقيقة");
    };
    paint();
    setInterval(paint, 30e3);

    /* لو في مسابقة تصوير منشورة وشغالة الآن، نعرض اسمها ونعدّ حتى نهايتها */
    if (!GB.rest) return;
    GB.rest("competitions?select=title,series,status,starts_at,ends_at&is_published=eq.true&order=ends_at.asc&limit=20")
      .then((rows) => {
        const now = Date.now();
        const live = (rows || []).find((c) => c.series === "lens" && c.status !== "draft" && c.status !== "hidden" &&
          (!c.starts_at || Date.parse(c.starts_at) <= now) && c.ends_at && Date.parse(c.ends_at) > now);
        if (!live) return;
        const t = document.querySelector('[data-wk-title="lens"]');
        if (t && live.title) t.textContent = live.title;
        const e = Date.parse(live.ends_at);
        if (e - now < 8 * 864e5) { end = e; paint(); }
      })
      .catch(() => {});
  })();
})();
