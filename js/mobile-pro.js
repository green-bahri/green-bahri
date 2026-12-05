(function () {
  /* الشريط السفلي (تجريبي): ملف مستقل. لو حذفت js/bottom-nav.js يرجع كل شيء كما كان من غير أي تعديل آخر. */
  const s = document.createElement("script"); s.src = "js/bottom-nav.js?v=2"; s.defer = true; s.onerror = () => document.documentElement.classList.add("no-bn"); document.head.appendChild(s);
})();
/* تحسين الموبايل: الشريط العلوي ينسحب عند النزول ويرجع عند الصعود (على الجوال فقط) */
(function () {
  const mq = matchMedia("(max-width: 899px)"), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  let nav = null, last = scrollY, ticking = false, ready = false;
  const find = () => (nav = document.querySelector(".nav-wrap"));
  function setup() {
    if (!find() || ready) return; ready = true;
    const t = getComputedStyle(nav).transition;
    nav.style.transition = (t && t !== "all 0s ease 0s" ? t + ", " : "") + "translate .35s cubic-bezier(.2,.7,.2,1)";
  }
  function step() {
    ticking = false; if (!mq.matches) { nav && nav.classList.remove("is-away"); return; }
    setup(); if (!nav) return;
    const y = scrollY, d = y - last;
    if (y < 80 || d < -6) nav.classList.remove("is-away");
    else if (d > 8 && !document.querySelector(".nav-wrap.is-open, [aria-expanded='true']")) nav.classList.add("is-away");
    if (Math.abs(d) > 6) last = y;
  }
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(step); } }, { passive: true });
  addEventListener("focusin", () => nav && nav.classList.remove("is-away"));
})();
