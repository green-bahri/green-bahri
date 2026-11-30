/* المرحلة 1: شريط أسماء المتبرعين الحقيقيين.
   يقرأ من view اسمه public_donor_names (الأعمدة: adopter_name, college_name, created_at).
   لو ما رجعت بيانات يبقى الشريط مخفياً (ما نعرض أسماء وهمية أبداً). */
(function () {
  const hero = document.getElementById("home");
  if (!hero || !window.GB || !GB.rest) return;
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => hero.classList.toggle("is-away", !es[0].isIntersecting)).observe(hero);
  const box = document.createElement("div");
  box.className = "hero-names"; box.setAttribute("aria-label", "من غرسوا أثراً في الجامعة");
  const track = document.createElement("div"); track.className = "hero-names-track";
  box.appendChild(track); hero.appendChild(box);
  const ar = (d) => new Date(d).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
  GB.rest("public_donor_names?select=adopter_name,college_name,created_at&order=created_at.desc&limit=14")
    .then((rows) => {
      if (!rows || rows.length < 3) return;
      const add = () => rows.forEach((r) => {
        const s = document.createElement("span"); s.className = "hn";
        const b = document.createElement("b"); b.textContent = r.adopter_name;
        const sm = document.createElement("small");
        sm.textContent = "شجرة باسمه · " + (r.college_name ? r.college_name + " · " : "") + ar(r.created_at);
        s.append(b, sm); track.appendChild(s);
      });
      add(); add(); /* نسختين عشان اللف يكون سلس */
      box.classList.add("on");
    })
    .catch(() => {});
})();
