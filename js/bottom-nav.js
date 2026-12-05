/* شريط تنقل سفلي للجوال (تجريبي، ملف مستقل بالكامل: يحقن تنسيقه بنفسه).
   للتراجع: احذف هذا الملف فقط، وترجع القائمة العلوية كما كانت. */
(function () {
  const mq = matchMedia("(max-width: 899px)");
  const ic = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
  const ITEMS = [
    { href: "index.html", label: "الرئيسية", icon: ic('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>') },
    { href: "colleges.html", label: "البطولة", icon: ic('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>') },
    { href: "gallery.html", label: "المعرض", icon: ic('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>') },
    { href: "map.html", label: "الخريطة", icon: ic('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.4"/>') },
    { href: "trees.html", label: "ازرع أثر", icon: ic('<path d="M12 22v-9"/><path d="M12 13c0-4 2.5-6.5 7-6.5 0 4-2.5 6.5-7 6.5Z"/><path d="M12 15c0-3-2-5-6-5 0 3 2 5 6 5Z"/>'), main: true },
  ];
  const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const page = here === "" ? "index.html" : here;

  const css = document.createElement("style");
  css.textContent = `
  .bn{display:none}
  @media (max-width:899px){
    .bn{display:flex;position:fixed;z-index:120;inset-inline:.7rem;bottom:calc(.6rem + env(safe-area-inset-bottom,0px));padding:.35rem;gap:.2rem;border-radius:1.7rem;
      background:rgba(248,246,240,.82);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);
      border:1px solid rgba(36,92,69,.16);box-shadow:0 12px 32px -10px rgba(23,63,48,.45);transition:translate .3s cubic-bezier(.2,.7,.2,1),opacity .3s}
    [data-theme="dark"] .bn{background:rgba(15,42,32,.82);border-color:rgba(164,195,162,.22);box-shadow:0 12px 32px -10px rgba(0,0,0,.6)}
    .bn a{flex:1;min-height:52px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.18rem;border-radius:1.3rem;text-decoration:none;color:#3d5247;font-size:11.5px;font-weight:700;touch-action:manipulation;transition:background .25s,color .25s}
    [data-theme="dark"] .bn a{color:#c3d4c8}
    .bn a svg{width:22px;height:22px}
    .bn a[aria-current="page"]{background:rgba(36,92,69,.14);color:#173f30}
    [data-theme="dark"] .bn a[aria-current="page"]{background:rgba(200,230,184,.16);color:#e8f1e9}
    .bn a.bn-main{background:#245c45;color:#fff}
    .bn a.bn-main[aria-current="page"]{background:#173f30}
    .bn a:active{transform:scale(.95)}
    .bn.bn-hide{translate:0 140%;opacity:0;pointer-events:none}
    .has-bn .nav-links{display:none!important}
    .has-bn .sticky-cta{display:none!important}
    .has-bn{scroll-padding-top:5.4rem}
    .has-bn #site-footer{padding-bottom:calc(6.6rem + env(safe-area-inset-bottom,0px))}
    .has-bn .gx-fab{bottom:calc(5.8rem + env(safe-area-inset-bottom,0px))}
    .has-bn .leaflet-bottom{margin-bottom:calc(5.4rem + env(safe-area-inset-bottom,0px))}
    .has-bn .toast,.has-bn .gx-toast{bottom:calc(6.4rem + env(safe-area-inset-bottom,0px))}
  }
  @media (prefers-reduced-motion:reduce){.bn,.bn a{transition:none}}`;
  document.head.appendChild(css);

  const bar = document.createElement("nav");
  bar.className = "bn"; bar.setAttribute("aria-label", "التنقل السفلي");
  bar.innerHTML = ITEMS.map((i) => '<a href="' + i.href + '"' + (i.href === page ? ' aria-current="page"' : "") + (i.main ? ' class="bn-main"' : "") + ">" + i.icon + "<span>" + i.label + "</span></a>").join("");
  document.body.appendChild(bar);
  const sync = () => document.documentElement.classList.toggle("has-bn", mq.matches);
  sync(); mq.addEventListener("change", sync);

  /* يختفي عند فتح لوحة المفاتيح (كتابة في حقل) كي لا يطفو فوقها */
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !/^(checkbox|radio|button|submit)$/.test(e.target.type || "");
  addEventListener("focusin", (e) => { if (typing(e)) bar.classList.add("bn-hide"); });
  addEventListener("focusout", (e) => { if (typing(e)) bar.classList.remove("bn-hide"); });
})();
