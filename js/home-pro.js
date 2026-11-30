/* تطوير الرئيسية (ملف مضاف): كل شيء هنا اختياري؛ لو فشل شيء تبقى الصفحة كما كانت. */
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;

  /* شريط تقدّم القراءة */
  const bar = document.createElement("div"); bar.className = "pro-progress"; bar.setAttribute("aria-hidden", "true"); document.body.appendChild(bar);
  let ticking = false;
  const upd = () => { const h = document.documentElement.scrollHeight - innerHeight; bar.style.setProperty("--sp", h > 0 ? Math.min(1, scrollY / h).toFixed(4) : 0); ticking = false; };
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true }); upd();

  /* كلمات عنوان الهيرو تدخل واحدة واحدة (النصوص فقط، ويبقى <em> كما هو) */
  const h1 = document.querySelector(".hero-card h1");
  if (h1 && !reduce) {
    let i = 0;
    const walk = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((t) => {
          if (!t) return;
          if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(" ")); return; }
          const s = document.createElement("span"); s.className = "w"; s.style.setProperty("--wi", i++); s.textContent = t; frag.appendChild(s);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
    walk(h1);
  }

  /* ضوء ناعم يتبع المؤشر في الهيرو + حركة خفيفة للكلمة الضخمة */
  const hero = document.getElementById("home");
  if (hero && fine && !reduce) {
    const g = document.createElement("div"); g.className = "hero-glow"; g.setAttribute("aria-hidden", "true"); hero.appendChild(g);
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      hero.style.setProperty("--gx", (x * 100).toFixed(1) + "%"); hero.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
      hero.style.setProperty("--px", (x - .5).toFixed(3)); hero.style.setProperty("--py", (y - .5).toFixed(3)); hero.classList.add("has-glow");
    });
    hero.addEventListener("pointerleave", () => hero.classList.remove("has-glow"));
  }

  /* أزرار مغناطيسية خفيفة */
  if (fine && !reduce) document.querySelectorAll(".hero-actions .btn, #join .btn").forEach((b) => {
    b.classList.add("is-mag");
    b.addEventListener("pointermove", (e) => { const r = b.getBoundingClientRect(); b.style.translate = ((e.clientX - r.left - r.width / 2) * .14).toFixed(1) + "px " + ((e.clientY - r.top - r.height / 2) * .22).toFixed(1) + "px"; });
    b.addEventListener("pointerleave", () => { b.style.translate = ""; });
  });

  /* ظهور متتابع للبطاقات داخل كل مجموعة */
  document.querySelectorAll(".cards-2, .steps, .how .container, #explore .cards-2").forEach((grp) => [...grp.querySelectorAll(":scope > .reveal, :scope > * > .reveal")].forEach((el, k) => el.style.setProperty("--i", k)));

  /* الأسئلة الشائعة: سؤال واحد مفتوح في كل مرة */
  const items = [...document.querySelectorAll(".faq-item")];
  items.forEach((d) => d.addEventListener("toggle", () => { if (d.open) items.forEach((o) => { if (o !== d) o.open = false; }); }));
})();
