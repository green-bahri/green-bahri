/* أخبار النفرة + المساهمات + عارض الصور. الأرقام والأسماء كلها في js/data.js (GB.donations) */
(function () {
  const GB = window.GB || {}, d = GB.donations;
  const $ = (s, r) => (r || document).querySelector(s);
  const make = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };

  if (d) {
    document.querySelectorAll('[data-nf="trees"]').forEach((el) => { el.textContent = d.trees; });
    document.querySelectorAll('[data-nf="total"]').forEach((el) => { el.textContent = GB.seedlings; });

    const names = $("#nf-names");
    if (names) {
      d.names.forEach((n) => names.append(make("li", "", n)));
      if (d.anonymous) names.append(make("li", "nf-anon", "و " + d.anonymous + " من فاعلي الخير"));
    }

    const box = $("#nf-accounts");
    if (box) {
      d.accounts.forEach((a) => {
        const row = make("div", "nf-acc"), info = make("div"), num = make("b", "", a.number);
        const btn = make("button", "nf-copy", "نسخ");
        num.dir = "ltr";
        info.append(make("span", "", a.bank), num);
        btn.type = "button";
        btn.setAttribute("aria-label", "نسخ رقم حساب " + a.bank);
        btn.addEventListener("click", () => {
          const done = () => { btn.textContent = "تم النسخ ✓"; setTimeout(() => (btn.textContent = "نسخ"), 2000); };
          const select = () => { const r = document.createRange(); r.selectNodeContents(num); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
          if (navigator.clipboard) navigator.clipboard.writeText(a.number).then(done, select); else select();
        });
        row.append(info, btn);
        box.append(row);
      });
      const holder = $("#nf-holder");
      if (holder) holder.textContent = d.accountName;
    }
  }

  const shots = Array.from(document.querySelectorAll(".nf-shot"));
  if (!shots.length) return;
  const dlg = make("dialog", "nf-lb");
  dlg.setAttribute("aria-label", "عرض الصورة");
  dlg.innerHTML = '<button type="button" class="nf-x" aria-label="إغلاق">✕</button><figure><img alt=""><figcaption></figcaption></figure>' +
    '<button type="button" dir="ltr" class="nf-prev" aria-label="الصورة السابقة">›</button><button type="button" dir="ltr" class="nf-next" aria-label="الصورة التالية">‹</button>';
  document.body.append(dlg);
  const img = $("img", dlg), cap = $("figcaption", dlg);
  let at = 0, x0 = null;
  const show = (i) => {
    at = (i + shots.length) % shots.length;
    img.src = shots[at].dataset.full;
    img.alt = cap.textContent = shots[at].dataset.cap;
  };
  shots.forEach((b, i) => b.addEventListener("click", () => { show(i); dlg.showModal(); }));
  $(".nf-x", dlg).addEventListener("click", () => dlg.close());
  $(".nf-prev", dlg).addEventListener("click", () => show(at - 1));
  $(".nf-next", dlg).addEventListener("click", () => show(at + 1));
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") show(at + 1); if (e.key === "ArrowRight") show(at - 1); });
  dlg.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) show(at + (dx > 0 ? 1 : -1));
  }, { passive: true });
})();
