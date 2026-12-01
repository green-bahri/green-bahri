/* ===== admin.js ===== */
/* لوحة الإدارة — النواة: الدخول، الجلسة، التبويبات حسب الدور، وتبويبي التوثيقات والصور.
   باقي التبويبات (نظرة عامة، المشاركات، النقاط، الكليات والمسابقات، المشرفون) في admin-more.js.
   الحماية الفعلية في قاعدة البيانات (RLS + has_role + is_admin)، وهذا الملف واجهة فقط. */
(function () {
  const GB = window.GB || {};
  const cfg = GB.supabase || {};
  const $ = (id) => document.getElementById(id);
  const SKEY = "gb-admin-session";
  let session = null, role = null;

  /* ---------- أدوات DOM (بدون innerHTML من بيانات القاعدة) ---------- */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2).toLowerCase(), v);
      else if (["value", "checked", "disabled", "hidden", "selected"].includes(k)) e[k] = v;
      else e.setAttribute(k, v);
    });
    (function add(list) { list.forEach((c) => { if (c == null || c === false) return; if (Array.isArray(c)) add(c); else e.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return e;
  }
  let toastT;
  function toast(text, bad) {
    let t = $("ad-toast");
    if (!t) { t = h("div", { id: "ad-toast", role: "status" }); document.body.appendChild(t); }
    t.textContent = text; t.className = "ad-toast" + (bad ? " bad" : ""); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3800);
  }

  /* ---------- الجلسة ---------- */
  const save = (s) => { session = s; try { s ? sessionStorage.setItem(SKEY, JSON.stringify(s)) : sessionStorage.removeItem(SKEY); } catch (e) {} };
  const load = () => { try { return JSON.parse(sessionStorage.getItem(SKEY) || "null"); } catch (e) { return null; } };
  const mk = (j) => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 - 30000, uid: j.user && j.user.id, email: j.user && j.user.email });
  function authCall(grant, body) {
    return fetch(cfg.url + "/auth/v1/token?grant_type=" + grant, { method: "POST", headers: { apikey: cfg.key, "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })));
  }
  async function token() {
    if (!session) throw new Error("no session");
    if (Date.now() < session.expires_at) return session.access_token;
    const { ok, j } = await authCall("refresh_token", { refresh_token: session.refresh_token });
    if (!ok) { save(null); location.reload(); throw new Error("expired"); }
    const old = session; save({ ...mk(j), uid: old.uid, email: old.email });
    return session.access_token;
  }

  /* ---------- طلبات القاعدة ---------- */
  async function raw(path, opt) {
    const t = await token(), o = opt || {};
    const r = await fetch(cfg.url + "/rest/v1/" + path, { ...o, headers: { apikey: cfg.key, Authorization: "Bearer " + t, ...(o.headers || {}) } });
    if (!r.ok) {
      let m = ""; try { m = (await r.json()).message || ""; } catch (e) {}
      const err = new Error(m || path.split("?")[0] + " " + r.status); err.status = r.status; err.code = r.status; throw err;
    }
    return r;
  }
  const api = (path) => raw(path).then((r) => r.json());
  const JSONH = { "Content-Type": "application/json", Prefer: "return=minimal" };
  const patch = (path, body) => raw(path, { method: "PATCH", headers: JSONH, body: JSON.stringify(body) });
  const post = (path, body) => raw(path, { method: "POST", headers: JSONH, body: JSON.stringify(body) });
  const del = (path) => raw(path, { method: "DELETE" });
  const rpc = (name, args) => raw("rpc/" + name, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args || {}) }).then((r) => r.text()).then((t) => (t ? JSON.parse(t) : null));
  const count = (path) => raw(path, { method: "HEAD", headers: { Prefer: "count=exact" } }).then((r) => parseInt((r.headers.get("content-range") || "").split("/")[1], 10) || 0);

  /* ---------- مساعدات عرض ---------- */
  const imgUrl = (p) => cfg.url + "/storage/v1/object/public/gallery-photos/" + p;
  const fmt = (d) => d ? new Date(d).toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" }) : "";
  const num = (v) => Number(v || 0).toLocaleString("ar-EG");
  const speciesName = (id) => ((GB.species || []).find((s) => s.id === id) || {}).name || id || "—";
  const areaName = (id) => ((GB.areas || []).find((a) => a.id === id) || {}).name || (id || "غير محددة");

  function zoom(src) {
    const z = h("div", { class: "ad-zoom", onclick: () => z.remove() }, h("img", { src, alt: "" }));
    document.body.appendChild(z);
  }
  /* ينفّذ إجراء مع تعطيل الأزرار، ويعرض رسالة الخطأ الحقيقية من القاعدة */
  async function act(scope, fn, okMsg) {
    const btns = scope.querySelectorAll ? scope.querySelectorAll("button") : [];
    btns.forEach((b) => (b.disabled = true));
    try { await fn(); if (okMsg) toast(okMsg); return true; }
    catch (e) {
      console.warn("[admin]", e);
      toast(e.status === 409 ? "موجود مسبقاً." : e.message && /[؀-ۿ]/.test(e.message) ? e.message : "ما اكتملت العملية. تأكد من صلاحياتك والاتصال وحاول مرة أخرى.", true);
      return false;
    } finally { btns.forEach((b) => (b.disabled = false)); }
  }
  const empty = (box, text) => box.appendChild(h("div", { class: "ad-empty", text: text || "لا يوجد شيء هنا." }));
  const field = (label, input) => h("label", { class: "ad-f" }, label, input);

  /* بطاقة مراجعة: صورة اختيارية + معلومات + أزرار. الرفض بسبب لو danger وما فيه noReason */
  function card(o) {
    const el = h("article", { class: "ad-item" });
    if (o.path) { const src = imgUrl(o.path); el.appendChild(h("img", { src, alt: o.alt || "", loading: "lazy", onclick: () => zoom(src) })); }
    const imgs = (o.imgs || []).filter((i) => i && i.path);
    if (imgs.length) {
      const row = h("div", { class: "ad-imgs" });
      imgs.forEach((i) => { const src = imgUrl(i.path); row.appendChild(h("figure", {}, h("img", { src, alt: i.alt || "", loading: "lazy", onclick: () => zoom(src) }), h("figcaption", { text: i.alt || "" }))); });
      el.appendChild(row);
    }
    const info = h("div", { class: "ad-info" }, h("b", { text: o.title }), (o.lines || []).map((l) => h("div", { class: "ad-mute", text: l })), (o.warn || []).map((w) => h("div", { class: "ad-warn", text: w })), o.extra || []);
    if (o.link) info.appendChild(h("a", { href: o.link, target: "_blank", rel: "noopener noreferrer", class: "ad-link", text: "🔗 فتح الرابط" }));
    if (o.status && o.status !== "pending") info.appendChild(h("span", { class: "ad-badge", text: (o.status === "approved" ? "معتمد" : "مرفوض") + (o.reason ? ": " + o.reason : "") + (o.winner ? " · 🏆 فائز" : "") }));
    el.appendChild(info);
    if (o.buttons && o.buttons.length) {
      const bar = h("div", { class: "ad-act" });
      o.buttons.forEach((b) => bar.appendChild(h("button", { type: "button", class: "ad-btn" + (b.danger ? " ad-danger" : ""), text: b.label,
        onclick: () => (b.danger && !b.noReason ? askReason(el, bar, b.run) : finish(el, b.run, undefined, b.confirm)) })));
      el.appendChild(bar);
    }
    return el;
  }
  async function finish(el, fn, reason, confirmText) {
    if (confirmText && !confirm(confirmText)) return;
    if (await act(el, () => fn(reason))) { el.remove(); refreshCounts(); }
  }
  function askReason(el, bar, fn) {
    if (el.querySelector(".ad-reason")) return;
    bar.hidden = true;
    const ta = h("textarea", { placeholder: "سبب الرفض (اختياري، يظهر للإدارة فقط)", maxlength: "200" });
    const w = h("div", { class: "ad-reason" }, ta, h("div", { class: "ad-act" },
      h("button", { type: "button", class: "ad-btn ad-danger", text: "تأكيد الرفض", onclick: () => finish(el, fn, ta.value.trim() || null) }),
      h("button", { type: "button", class: "ad-btn ad-ghost", text: "إلغاء", onclick: () => { w.remove(); bar.hidden = false; } })));
    el.appendChild(w);
  }
  /* قائمة بطاقات مع فلتر حالة وزر تحديث */
  function reviewPane(id, noteText, loader) {
    const list = h("div", { class: "ad-grid" });
    const filter = h("select", { "aria-label": "الحالة", onchange: reload }, h("option", { value: "pending", text: "قيد المراجعة" }), h("option", { value: "approved", text: "المعتمدة" }), h("option", { value: "rejected", text: "المرفوضة" }));
    async function reload() {
      list.textContent = "";
      try { const n = await loader(filter.value, list); if (!list.children.length) empty(list); return n; }
      catch (e) { console.warn("[admin]", e); empty(list, "تعذّر التحميل."); }
    }
    const pane = $("tab-" + id);
    pane.appendChild(h("div", { class: "ad-bar" }, filter, h("button", { type: "button", class: "ad-btn ad-ghost", text: "تحديث", onclick: () => { reload(); refreshCounts(); } })));
    if (noteText) pane.appendChild(h("p", { class: "ad-mute ad-note", text: noteText }));
    pane.appendChild(list);
    return reload;
  }

  /* ---------- سجل التبويبات ---------- */
  const REG = [];
  function register(t) { REG.push(t); }

  async function refreshCounts() {
    for (const t of REG) {
      if (!t.count || !t.btn) continue;
      try { const n = await t.count(); t.btn.querySelector("i").textContent = n ? "(" + num(n) + ")" : ""; } catch (e) {}
    }
  }
  function select(id) {
    REG.forEach((t) => {
      if (!t.btn) return;
      t.btn.setAttribute("aria-selected", String(t.id === id));
      $("tab-" + t.id).hidden = t.id !== id;
    });
    const t = REG.find((x) => x.id === id); if (t && t.load) t.load();
  }

  /* ---------- الدخول ---------- */
  const lerr = $("ad-login-err");
  $("ad-login-form").addEventListener("submit", async (e) => {
    e.preventDefault(); lerr.hidden = true;
    const f = e.target.elements, b = $("ad-login-btn");
    if (!f.email.value || !f.password.value) { lerr.textContent = "اكتب البريد وكلمة المرور."; lerr.hidden = false; return; }
    b.disabled = true;
    try {
      const { ok, j } = await authCall("password", { email: f.email.value.trim(), password: f.password.value });
      if (!ok) throw new Error("bad");
      save(mk(j)); await start();
    } catch (err) {
      lerr.textContent = err.message === "bad" ? "البريد أو كلمة المرور غير صحيحة." : err.message === "norole" ? "حسابك غير مفعّل كمشرف. كلّم المدير." : "تعذّر الدخول، حاول مرة أخرى.";
      lerr.hidden = false; if (err.message === "norole") save(null);
    } finally { b.disabled = false; }
  });
  $("ad-logout").addEventListener("click", () => { save(null); location.reload(); });

  async function start() {
    const rows = await api("admin_users?select=role,display_name&user_id=eq." + session.uid);
    if (!rows.length || !["admin", "planting", "photo"].includes(rows[0].role)) throw new Error("norole");
    role = rows[0].role;
    $("ad-who").textContent = (rows[0].display_name || session.email || "") + " · " + { admin: "مدير", planting: "مشرف التوثيقات", photo: "مشرف الصور" }[role];
    $("ad-login").hidden = true; $("ad-app").hidden = false;
    const nav = $("ad-tabs"); nav.textContent = "";
    REG.sort((a, b) => a.order - b.order).filter((t) => t.roles.includes(role)).forEach((t) => {
      if (!$("tab-" + t.id)) $("ad-app").appendChild(h("section", { class: "ad-pane", id: "tab-" + t.id, hidden: true }));
      if (!t.ready) { t.init($("tab-" + t.id)); t.ready = true; }
      t.btn = h("button", { type: "button", class: "ad-tab", role: "tab", onclick: () => select(t.id) }, h("span", { text: t.label }), h("i"));
      nav.appendChild(t.btn);
    });
    const first = REG.find((t) => t.btn);
    if (first) select(first.id);
    refreshCounts();
  }

  /* ---------- أدوات مشتركة للتحقق الميداني ---------- */
  const waLink = (p) => { let d = String(p || "").replace(/\D/g, ""); if (!d) return null; if (d.startsWith("0")) d = "249" + d.slice(1); return "https://wa.me/" + d; };
  /* سطر تواصل (تلفون + واتساب + رقم جامعي) يظهر للإدارة فقط */
  function contact(r) {
    const out = [];
    if (r.phone) out.push(h("div", { class: "ad-contact" }, h("a", { href: "tel:" + r.phone, text: "📞 " + r.phone }), waLink(r.phone) ? h("a", { href: waLink(r.phone), target: "_blank", rel: "noopener noreferrer", text: "واتساب" }) : null));
    if (r.student_no) out.push(h("div", { class: "ad-mute", text: "الرقم الجامعي: " + r.student_no }));
    return out;
  }
  /* صور التحقق في مخزن خاص: نجلبها بتوكن المشرف ونعرضها كـblob */
  async function privateImg(path) {
    const t = await token();
    const r = await fetch(cfg.url + "/storage/v1/object/authenticated/verification-photos/" + path, { headers: { apikey: cfg.key, Authorization: "Bearer " + t } });
    if (!r.ok) throw new Error("img " + r.status);
    return URL.createObjectURL(await r.blob());
  }

  /* ---------- تبويب التوثيقات ---------- */
  register({ id: "plantings", label: "التوثيقات", roles: ["admin", "planting"], order: 2,
    count: () => count("admin_plantings_full?select=id&status=eq.pending"),
    init(pane) {
      this.load = reviewPane("plantings", "الخطوات: زُر المكان وتأكد أن الشجرة موجودة وقابل الطالب، اكتب ملاحظة، ثم «تم التحقق» لتنزل نقاط الشجرة للكلية وللطالب.", async (st, box) => {
        const rows = await api("admin_plantings_full?select=*&status=eq." + st + "&order=created_at." + (st === "pending" ? "asc" : "desc") + "&limit=60");
        rows.forEach((r) => {
          const pending = r.status === "pending";
          const note = h("input", { type: "text", maxlength: "160", placeholder: "ملاحظة (مثال: تم التحقق في الموقع)", value: r.admin_note || "" });
          const extra = contact(r);
          if (r.student_photo_path) extra.push(h("button", { type: "button", class: "ad-btn ad-ghost ad-small", text: "📷 صورة الطالب مع الشجرة",
            onclick: async () => { try { zoom(await privateImg(r.student_photo_path)); } catch (e) { toast("تعذّر فتح صورة الطالب.", true); } } }));
          if (pending) extra.push(note); else if (r.admin_note) extra.push(h("div", { class: "ad-mute", text: "📝 " + r.admin_note }));
          box.appendChild(card({
            path: r.storage_path, alt: "صورة الزراعة", status: r.status, reason: r.reject_reason, title: r.full_name,
            lines: [r.college_name || r.college_id, speciesName(r.species) + " · " + areaName(r.area_id), "زُرعت: " + fmt(r.planted_on) + " · أُرسلت: " + fmt(r.created_at)],
            warn: r.same_photo_copies > 1 ? ["⚠ نفس الصورة مرفوعة " + num(r.same_photo_copies) + " مرات — راجعها بدقة"] : [],
            extra,
            buttons: !pending ? [] : [
              { label: "✔ تم التحقق (+نقاط)", run: () => patch("planting_submissions?id=eq." + r.id + "&status=eq.pending", { status: "approved", admin_note: note.value.trim() || null }) },
              { label: "رفض", danger: true, run: (why) => patch("planting_submissions?id=eq." + r.id + "&status=eq.pending", { status: "rejected", reject_reason: why, admin_note: note.value.trim() || null }) },
            ],
          }));
        });
      });
    } });

  /* ---------- تبويب الصور ---------- */
  register({ id: "photos", label: "الصور", roles: ["admin", "photo"], order: 3,
    count: () => count("review_photos?select=id&status=eq.pending&is_planting=eq.false"),
    init(pane) {
      this.load = reviewPane("photos", "صور توثيق الزراعة لا تظهر هنا، فهي تُراجَع مع التوثيق نفسه.", async (st, box) => {
        const rows = await api("review_photos?select=*&is_planting=eq.false&status=eq." + st + "&order=created_at." + (st === "pending" ? "asc" : "desc") + "&limit=60");
        rows.forEach((r) => box.appendChild(card({
          path: r.storage_path, alt: r.title || "", status: r.status, reason: r.reject_reason, title: r.title || "صورة بدون عنوان",
          lines: [(r.photographer_name || "مصوّر غير معروف") + (r.college_name ? " · " + r.college_name : ""), (r.category || "") + (r.taken_on ? " · " + fmt(r.taken_on) : ""), r.consent_confirmed ? "✔ أقرّ بالملكية وموافقة من يظهر" : "⚠ لم يؤكد الموافقة"],
          buttons: r.status !== "pending" ? [] : [
            { label: "موافقة", run: () => patch("gallery_photos?id=eq." + r.id + "&status=eq.pending", { status: "approved" }) },
            { label: "موافقة ⭐ مميّزة", run: () => patch("gallery_photos?id=eq." + r.id + "&status=eq.pending", { status: "approved", featured: true }) },
            { label: "رفض", danger: true, run: (why) => patch("gallery_photos?id=eq." + r.id + "&status=eq.pending", { status: "rejected", reject_reason: why }) },
          ],
        })));
      });
    } });

  /* ---------- واجهة للملفات الإضافية ---------- */
  window.GBAdmin = { GB, cfg, h, $, toast, api, patch, post, del, rpc, count, imgUrl, fmt, num, speciesName, areaName, act, empty, field, card, reviewPane, register, select, refreshCounts, contact, waLink, privateImg, zoom, me: () => session && session.uid };

  /* ---------- استئناف الجلسة (بعد تحميل كل ملفات JS) ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    if (!cfg.url || !cfg.key) { lerr.textContent = "إعدادات Supabase ناقصة في data.js"; lerr.hidden = false; return; }
    const old = load();
    if (old) { session = old; start().catch(() => save(null)); }
  });
})();

/* ===== admin-more.js ===== */
/* لوحة الإدارة — التبويبات الإضافية (للمدير): نظرة عامة، المشاركات، النقاط والأوسمة، الكليات والمسابقات، المشرفون. */
(function () {
  const A = window.GBAdmin;
  if (!A) return;
  const { h, api, patch, post, del, rpc, count, num, fmt, act, empty, field, card, reviewPane, register, toast } = A;
  const sec = (title, ...kids) => h("section", { class: "ad-sec" }, h("h2", { text: title }), kids);
  const toLocal = (iso) => { if (!iso) return ""; const d = new Date(iso), p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); };
  const opt = (v, t, sel) => h("option", { value: v, text: t, selected: sel });
  const KINDS = { planting: "زراعة", photography: "تصوير", design: "تصميم", video: "فيديو", care: "خدمة بيئية", other: "أخرى" };
  const STATUS = { draft: "مسودة", open: "مفتوحة", judging: "قيد التحكيم", closed: "مغلقة" };
  const RULE_NAMES = { competition_second: "المركز الثاني في مسابقة", competition_third: "المركز الثالث في مسابقة", water_service: "خدمة بيئية (إحياء مجرى)", weekly_best_planter: "أفضل مزارع للأسبوع", tree_planted: "زراعة شجرة", competition_win: "الفوز في مسابقة", tree_treated: "علاج / رعاية شجرة", bonus: "نقاط إضافية" };

  /* ================= نظرة عامة ================= */
  register({ id: "overview", label: "نظرة عامة", roles: ["admin"], order: 1,
    init(pane) {
      const stats = h("div", { class: "ad-stats" }), board = h("div", { class: "ad-board" });
      pane.append(stats, sec("ترتيب الكليات الحالي", board));
      this.load = async () => {
        stats.textContent = ""; board.textContent = "";
        try {
          const [pl, ph, en, part, lb] = await Promise.all([
            count("review_plantings?select=id&status=eq.pending"), count("review_photos?select=id&status=eq.pending&is_planting=eq.false"),
            count("competition_entries?select=id&status=eq.pending"), count("participants?select=id"),
            api("college_leaderboard?select=name,points,trees_planted&order=points.desc"),
          ]);
          const tile = (ico, label, v, go) => h("button", { type: "button", class: "ad-tile", onclick: go ? () => A.select(go) : null }, h("span", { text: ico }), h("small", { text: label }), h("b", { text: num(v) }));
          stats.append(tile("🌱", "توثيقات تنتظر المراجعة", pl, "plantings"), tile("📸", "صور تنتظر المراجعة", ph, "photos"), tile("🎯", "مشاركات تنتظر المراجعة", en, "entries"),
            tile("🌳", "أشجار معتمدة", lb.reduce((s, r) => s + r.trees_planted, 0)), tile("👥", "طلاب مسجّلون", part), tile("🏛️", "كليات", lb.length));
          const max = Math.max(...lb.map((r) => r.points), 1);
          lb.forEach((r, i) => board.appendChild(h("div", { class: "ad-rank" }, h("span", { text: num(i + 1) }), h("b", { text: r.name }),
            h("div", { class: "ad-bar2" }, h("i", { style: "width:" + Math.round((r.points / max) * 100) + "%" })), h("small", { text: num(r.points) + " نقطة · " + num(r.trees_planted) + " شجرة" }))));
        } catch (e) { console.warn("[admin]", e); empty(stats, "تعذّر تحميل الأرقام."); }
      };
    } });

  /* ================= النقاط والأوسمة ================= */
  register({ id: "points", label: "النقاط والأوسمة", roles: ["admin"], order: 5,
    init(pane) {
      const ledger = h("div", { class: "ad-list" }), rules = h("div", { class: "ad-list" }), awarded = h("div", { class: "ad-list" });
      const college = h("select", { required: true }), pts = h("input", { type: "number", step: "1", placeholder: "مثال: 25 أو -25" }), note = h("input", { type: "text", maxlength: "120", placeholder: "السبب (مطلوب)" });
      const who = h("select"), bwho = h("select"), lf = h("select", { onchange: () => loadLedger() });
      const bonus = h("form", { class: "ad-formrow", onsubmit: async (e) => {
        e.preventDefault();
        const v = parseInt(pts.value, 10);
        if (!college.value || !v || !note.value.trim()) return toast("اختر الكلية واكتب عدد النقاط (غير صفر) والسبب.", true);
        if (v < 0 && !confirm("هذا خصم " + num(-v) + " نقطة. متأكد؟")) return;
        if (await act(bonus, () => post("points_ledger", { college_id: college.value, ...(bwho.value ? { participant_id: bwho.value } : {}), action_type: "bonus", points: v, note: note.value.trim() }), "تمت إضافة النقاط")) { pts.value = ""; note.value = ""; loadLedger(); }
      } }, field("الكلية", college), field("الطالب (اختياري)", bwho), field("النقاط", pts), field("السبب", note), h("button", { type: "submit", class: "ad-btn", text: "إضافة" }));
      const hero = h("form", { class: "ad-formrow", onsubmit: async (e) => {
        e.preventDefault(); if (!who.value) return toast("اختر الطالب.", true);
        const s = await api("seasons?select=id&is_active=eq.true");
        if (!s.length) return toast("لا يوجد موسم فعّال.", true);
        if (await act(hero, () => post("participant_badges", { participant_id: who.value, badge_id: "season-hero", season_id: s[0].id }), "تم منح الوسام")) loadAwarded();
      } }, field("الطالب (الأكثر أشجاراً أولاً)", who), h("button", { type: "submit", class: "ad-btn", text: "👑 منح وسام بطل الموسم" }));
      pane.append(
        sec("إضافة نقاط يدوية لكلية", h("p", { class: "ad-mute ad-note", text: "لو أضفت نقاطاً بالغلط احذف الحركة من «آخر الحركات» (تُحفظ نسخة منها في سجل المحذوفات)." }), bonus),
        sec("آخر الحركات", field("تصفية بالكلية", lf), ledger),
        sec("منح وسام بطل الموسم", hero, awarded),
        sec("قواعد النقاط", rules));

      async function loadLedger() {
        ledger.textContent = "";
        try {
          const rows = await api("points_ledger?select=id,created_at,action_type,points,quantity,note,college_id,colleges(name),participants(full_name)" + (lf.value ? "&college_id=eq." + lf.value : "") + "&order=created_at.desc&limit=50");
          rows.forEach((r) => {
            const row = h("div", { class: "ad-row" }, h("b", { text: (r.points > 0 ? "+" : "") + num(r.points) }), h("span", { text: (r.colleges ? r.colleges.name : "") + (r.participants ? " · " + r.participants.full_name : "") }), h("small", { class: "ad-mute", text: (RULE_NAMES[r.action_type] || r.action_type) + (r.note ? " — " + r.note : "") + " · " + fmt(r.created_at) }));
            row.appendChild(h("button", { type: "button", class: "ad-btn ad-danger", text: "حذف", onclick: async () => {
              const auto = r.action_type !== "bonus" ? "\n\nتنبيه: هذه نقاط تلقائية (" + (RULE_NAMES[r.action_type] || r.action_type) + "). حذفها يشيل النقاط فقط، ولا يلغي التوثيق أو الفوز نفسه." : "";
              if (confirm("حذف هذه الحركة (" + num(r.points) + " نقطة)؟ تُحفظ نسخة منها في سجل المحذوفات." + auto) && await act(row, () => rpc("admin_delete_ledger", { p_id: String(r.id) }), "تم حذف الحركة")) loadLedger();
            } }));
            ledger.appendChild(row);
          });
          if (!rows.length) empty(ledger, "لا توجد حركات.");
        } catch (e) { empty(ledger, "تعذّر التحميل."); }
      }
      async function loadAwarded() {
        awarded.textContent = "";
        try {
          const rows = await api("participant_badges?select=participant_id,badge_id,season_id,awarded_at,badges(title,icon),participants(full_name)&order=awarded_at.desc&limit=30");
          rows.forEach((r) => {
            const row = h("div", { class: "ad-row" }, h("b", { text: (r.badges && r.badges.icon || "🏅") + " " + (r.badges && r.badges.title || r.badge_id) }), h("span", { text: r.participants ? r.participants.full_name : "" }), h("small", { class: "ad-mute", text: fmt(r.awarded_at) }));
            if (r.badge_id === "season-hero") row.appendChild(h("button", { type: "button", class: "ad-btn ad-ghost", text: "سحب", onclick: async () => { if (confirm("سحب الوسام؟") && await act(row, () => del("participant_badges?participant_id=eq." + r.participant_id + "&badge_id=eq.season-hero&season_id=eq." + r.season_id), "تم السحب")) loadAwarded(); } }));
            awarded.appendChild(row);
          });
          if (!rows.length) empty(awarded, "لم يُمنح أي وسام بعد.");
        } catch (e) { empty(awarded, "تعذّر التحميل."); }
      }
      async function loadRules() {
        rules.textContent = "";
        try {
          (await api("point_rules?select=*&order=action_type")).forEach((r) => {
            const p = h("input", { type: "number", min: "0", value: String(r.points) }), on = h("input", { type: "checkbox", checked: r.is_active });
            const row = h("div", { class: "ad-row" }, h("b", { text: RULE_NAMES[r.action_type] || r.label }), p, h("label", { class: "ad-chk" }, on, "مفعّلة"),
              h("button", { type: "button", class: "ad-btn", text: "حفظ", onclick: () => { const v = parseInt(p.value, 10); if (isNaN(v) || v < 0) return toast("أدخل رقماً صحيحاً.", true); act(row, () => patch("point_rules?action_type=eq." + r.action_type, { points: v, is_active: on.checked }), "تم الحفظ"); } }));
            rules.appendChild(row);
          });
        } catch (e) { empty(rules, "تعذّر التحميل."); }
      }
      this.load = async () => {
        loadLedger(); loadAwarded(); loadRules();
        try {
          const [cs, ps] = await Promise.all([api("colleges?select=id,name&is_active=eq.true&order=sort_order"), api("admin_participant_stats?select=participant_id,full_name,college_name,trees&limit=60")]);
          college.textContent = ""; college.appendChild(opt("", "اختر الكلية…")); cs.forEach((c) => college.appendChild(opt(c.id, c.name)));
          lf.textContent = ""; lf.appendChild(opt("", "كل الكليات")); cs.forEach((c) => lf.appendChild(opt(c.id, c.name)));
          who.textContent = ""; who.appendChild(opt("", "اختر الطالب…")); ps.forEach((p) => who.appendChild(opt(p.participant_id, p.full_name + " — " + (p.college_name || "") + " (" + num(p.trees) + " شجرة)")));
          bwho.textContent = ""; bwho.appendChild(opt("", "للكلية فقط")); ps.forEach((p) => bwho.appendChild(opt(p.participant_id, p.full_name + " — " + (p.college_name || ""))));
        } catch (e) { toast("تعذّر تحميل القوائم.", true); }
      };
    } });

  /* ================= الكليات والمسابقات ================= */
  register({ id: "content", label: "الكليات والمسابقات", roles: ["admin"], order: 6,
    init(pane) {
      const colBox = h("div", { class: "ad-list" }), compBox = h("div", { class: "ad-list" });
      const nid = h("input", { type: "text", placeholder: "المعرّف بالإنجليزي (مثل: med)", pattern: "[a-z0-9-]+", maxlength: "20" }), nname = h("input", { type: "text", placeholder: "اسم الكلية", maxlength: "60" });
      const addCol = h("form", { class: "ad-formrow", onsubmit: async (e) => {
        e.preventDefault();
        if (!/^[a-z0-9-]{2,20}$/.test(nid.value) || nname.value.trim().length < 2) return toast("المعرّف حروف إنجليزية صغيرة وأرقام فقط، والاسم مطلوب.", true);
        if (await act(addCol, () => post("colleges", { id: nid.value, name: nname.value.trim(), sort_order: 99 }), "أُضيفت الكلية")) { nid.value = ""; nname.value = ""; loadCols(); }
      } }, field("المعرّف", nid), field("الاسم", nname), h("button", { type: "submit", class: "ad-btn", text: "إضافة كلية" }));
      const dlg = h("dialog", { class: "ad-dlg" }); pane.appendChild(dlg);
      pane.append(sec("الكليات", h("p", { class: "ad-mute ad-note", text: "الإيقاف يخفي الكلية من الترتيب وقائمة التوثيق. لا نحذف كلية لها نقاط. صفحة الشهادة تقرأ الكليات من data.js." }), colBox, addCol),
        sec("المسابقات ومهام البطولة", h("button", { type: "button", class: "ad-btn", text: "+ مسابقة جديدة", onclick: () => openComp(null) }), compBox));

      async function loadCols() {
        colBox.textContent = "";
        try {
          (await api("colleges?select=*&order=sort_order,name")).forEach((c) => {
            const n = h("input", { type: "text", value: c.name, maxlength: "60" }), o = h("input", { type: "number", value: String(c.sort_order), class: "ad-narrow" }), on = h("input", { type: "checkbox", checked: c.is_active }), sc = h("input", { type: "number", min: "0", value: c.student_count == null ? "" : String(c.student_count), placeholder: "عدد الطلاب", class: "ad-narrow", title: "عدد طلاب الكلية (للترتيب العادل)" });
            const row = h("div", { class: "ad-row" }, h("code", { text: c.id }), n, o, sc, h("label", { class: "ad-chk" }, on, "فعّالة"),
              h("button", { type: "button", class: "ad-btn", text: "حفظ", onclick: () => { if (n.value.trim().length < 2) return toast("الاسم مطلوب.", true); act(row, () => patch("colleges?id=eq." + c.id, { name: n.value.trim(), sort_order: parseInt(o.value, 10) || 0, is_active: on.checked, student_count: sc.value === "" ? null : parseInt(sc.value, 10) }), "تم الحفظ"); } }));
            colBox.appendChild(row);
          });
        } catch (e) { empty(colBox, "تعذّر التحميل."); }
      }
      async function loadComps() {
        compBox.textContent = "";
        try {
          const rows = await api("competitions?select=*&order=sort_order,created_at");
          rows.forEach((c) => compBox.appendChild(h("div", { class: "ad-row" }, h("b", { text: (c.icon || "") + " " + c.title }),
            h("small", { class: "ad-mute", text: (KINDS[c.kind] || c.kind) + " · " + (STATUS[c.status] || c.status) + (c.is_published ? " · ظاهرة" : " · مخفية") + (c.is_featured ? " · ⭐ الكبرى" : "") }),
            h("button", { type: "button", class: "ad-btn ad-ghost", text: "تعديل", onclick: () => openComp(c) }))));
          if (!rows.length) empty(compBox, "لا توجد مسابقات.");
        } catch (e) { empty(compBox, "تعذّر التحميل."); }
      }
      function openComp(c) {
        const v = c || { kind: "other", status: "draft", is_published: false, is_featured: false, sort_order: 0 };
        const f = {
          title: h("input", { type: "text", value: v.title || "", maxlength: "80" }), subtitle: h("input", { type: "text", value: v.subtitle || "", maxlength: "40" }),
          icon: h("input", { type: "text", value: v.icon || "", maxlength: "4", class: "ad-narrow" }), desc: h("textarea", { maxlength: "300", value: v.description || "" }),
          ptext: h("input", { type: "text", value: v.points_text || "", maxlength: "60", placeholder: "اتركه فاضياً لعرض النقاط من القواعد" }),
          win: h("input", { type: "number", min: "0", value: v.win_points == null ? "" : String(v.win_points), placeholder: "فاضي = نقاط الفوز العامة" }),
          s2: h("input", { type: "number", min: "0", value: v.second_points == null ? "" : String(v.second_points), placeholder: "فاضي = 30" }),
          s3: h("input", { type: "number", min: "0", value: v.third_points == null ? "" : String(v.third_points), placeholder: "فاضي = 20" }),
          series: h("select", {}, [["", "بدون (مسابقة عامة)"], ["lens", "عدسة (صور أسبوعية)"], ["video", "فيديو (أسبوعي)"], ["water", "خدمة بيئية"], ["planting", "زراعة"]].map(([k, t]) => opt(k, t, k === (v.series || "")))),
          maxe: h("input", { type: "number", min: "1", value: String(v.max_entries || 3) }),
          starts: h("input", { type: "datetime-local", value: toLocal(v.starts_at) }), ends: h("input", { type: "datetime-local", value: toLocal(v.ends_at) }),
          kind: h("select", {}, Object.entries(KINDS).map(([k, t]) => opt(k, t, k === v.kind))), status: h("select", {}, Object.entries(STATUS).map(([k, t]) => opt(k, t, k === v.status))),
          pub: h("input", { type: "checkbox", checked: v.is_published }), feat: h("input", { type: "checkbox", checked: v.is_featured }), ord: h("input", { type: "number", value: String(v.sort_order), class: "ad-narrow" }),
        };
        const form = h("form", { class: "ad-stack", method: "dialog", onsubmit: async (e) => {
          e.preventDefault();
          if (f.title.value.trim().length < 2) return toast("العنوان مطلوب.", true);
          const body = { title: f.title.value.trim(), subtitle: f.subtitle.value.trim() || null, icon: f.icon.value.trim() || null, description: f.desc.value.trim() || null,
            points_text: f.ptext.value.trim() || null, win_points: f.win.value === "" ? null : parseInt(f.win.value, 10), second_points: f.s2.value === "" ? null : parseInt(f.s2.value, 10), third_points: f.s3.value === "" ? null : parseInt(f.s3.value, 10), series: f.series.value || null, max_entries: parseInt(f.maxe.value, 10) || 3, starts_at: f.starts.value ? new Date(f.starts.value).toISOString() : null, ends_at: f.ends.value ? new Date(f.ends.value).toISOString() : null, kind: f.kind.value, status: f.status.value,
            is_published: f.pub.checked, is_featured: f.feat.checked, sort_order: parseInt(f.ord.value, 10) || 0 };
          const ok = await act(form, async () => {
            if (c) return patch("competitions?id=eq." + c.id, body);
            const s = await api("seasons?select=id&is_active=eq.true");
            return post("competitions", { ...body, season_id: s[0] && s[0].id, entry_type: "both" });
          }, "تم الحفظ");
          if (ok) { dlg.close(); loadComps(); }
        } },
          h("h3", { text: c ? "تعديل المسابقة" : "مسابقة جديدة" }),
          field("العنوان", f.title), field("العنوان الفرعي (مثل: مسابقة إبداعية)", f.subtitle), field("الأيقونة (إيموجي)", f.icon), field("الوصف", f.desc),
          field("نص النقاط المعروض", f.ptext), field("نقاط الفوز لهذه المسابقة", f.win), field("نقاط المركز الثاني", f.s2), field("نقاط المركز الثالث", f.s3), field("نوع الجولة الأسبوعية", f.series), field("أقصى مشاركات للطالب في الجولة", f.maxe), field("تبدأ", f.starts), field("تنتهي", f.ends), field("النوع", f.kind), field("الحالة", f.status), field("الترتيب", f.ord),
          h("label", { class: "ad-chk" }, f.pub, "ظاهرة في الموقع"), h("label", { class: "ad-chk" }, f.feat, "المسابقة الكبرى ⭐"),
          h("div", { class: "ad-act" }, h("button", { type: "submit", class: "ad-btn", text: "حفظ" }), h("button", { type: "button", class: "ad-btn ad-ghost", text: "إلغاء", onclick: () => dlg.close() })));
        dlg.textContent = ""; dlg.appendChild(form); dlg.showModal();
      }
      this.load = () => { loadCols(); loadComps(); };
    } });

  /* ================= المشرفون ================= */
  register({ id: "staff", label: "المشرفون", roles: ["admin"], order: 7,
    init(pane) {
      const list = h("div", { class: "ad-list" });
      let owners = [], iAmOwner = false;
      const email = h("input", { type: "email", placeholder: "بريد الحساب", autocomplete: "off" }), name = h("input", { type: "text", maxlength: "60", placeholder: "الاسم" });
      const rl = h("select", {}, opt("planting", "مشرف التوثيقات"), opt("photo", "مشرف الصور"));
      const addF = h("form", { class: "ad-formrow", onsubmit: async (e) => {
        e.preventDefault(); if (!email.value.trim()) return toast("اكتب بريد الحساب.", true);
        if (await act(addF, () => rpc("admin_add_staff", { p_email: email.value.trim(), p_role: rl.value, p_name: name.value.trim() }), "تمت الإضافة")) { email.value = ""; name.value = ""; this.load(); }
      } }, field("البريد", email), field("الاسم", name), field("الدور", rl), h("button", { type: "submit", class: "ad-btn", text: "إضافة" }));
      pane.append(sec("المشرفون", h("p", { class: "ad-mute ad-note", text: "الحساب لازم يكون موجوداً أولاً: أنشئه من Supabase ← Authentication ← Users ثم أضفه هنا ببريده." }), list, addF));
      this.load = async () => {
        list.textContent = "";
        try {
          // قبل تشغيل supabase_admin_owner.sql هذه الدوال غير موجودة: نتجاهل الخطأ ونكمل بدون حماية المالك في الواجهة
          try { owners = (await rpc("admin_owner_ids")) || []; iAmOwner = !!(await rpc("is_owner")); } catch (e) { owners = []; iAmOwner = false; }
          if (iAmOwner && !rl.querySelector('[value="admin"]')) rl.appendChild(opt("admin", "مدير"));
          (await rpc("admin_list_staff")).forEach((s) => {
            const me = s.uid === A.me(), isOwner = owners.includes(s.uid);
            const locked = me || isOwner || (s.staff_role === "admin" && !iAmOwner);
            const n = h("input", { type: "text", value: s.staff_name || "", maxlength: "60", disabled: locked });
            const r = h("select", { disabled: locked }, opt("planting", "مشرف التوثيقات", s.staff_role === "planting"), opt("photo", "مشرف الصور", s.staff_role === "photo"), opt("admin", "مدير", s.staff_role === "admin"));
            const row = h("div", { class: "ad-row" }, h("code", { text: s.email || s.uid }), n, r);
            if (isOwner) row.appendChild(h("small", { class: "ad-mute", text: me ? "المالك · حسابك" : "المالك" }));
            else if (me) row.appendChild(h("small", { class: "ad-mute", text: "حسابك" }));
            else if (!locked) row.append(
              h("button", { type: "button", class: "ad-btn", text: "حفظ", onclick: () => act(row, () => rpc("admin_update_staff", { p_user: s.uid, p_role: r.value, p_name: n.value.trim() }), "تم الحفظ") }),
              h("button", { type: "button", class: "ad-btn ad-danger", text: "حذف", onclick: async () => { if (confirm("إزالة صلاحيات هذا المشرف؟") && await act(row, () => rpc("admin_remove_staff", { p_user: s.uid }), "تمت الإزالة")) this.load(); } }));
            else row.appendChild(h("small", { class: "ad-mute", text: "للمالك فقط" }));
            list.appendChild(row);
          });
        } catch (e) { empty(list, "تعذّر التحميل. تأكد من تشغيل supabase_admin_extras.sql."); }
      };
    } });
})();

/* ===== admin-league.js ===== */
/* لوحة الإدارة — الدوري (المرحلة 2): المشاركات بمراكز 1/2/3 وإضافة يدوية (فيديو واتساب)،
   الخدمات البيئية، وتبويب «أسبوع الدوري» (الجولات، أفضل مزارع، بطل الموسم).
   يعتمد على supabase_league_v2.sql. الحماية الفعلية في القاعدة (RLS + is_admin)، وهذا الملف واجهة فقط. */
(function () {
  const A = window.GBAdmin;
  if (!A) return;
  const { h, api, patch, post, rpc, count, num, fmt, act, empty, field, card, reviewPane, register, toast, contact } = A;
  const sec = (title, ...kids) => h("section", { class: "ad-sec" }, h("h2", { text: title }), kids);
  const opt = (v, t, sel) => h("option", { value: v, text: t, selected: sel });
  const MEDAL = { 1: "🥇", 2: "🥈", 3: "🥉" };
  const PLACE_NAME = { 1: "الأول", 2: "الثاني", 3: "الثالث" };

  /* ---------- أسبوع الدوري: السبت → الجمعة بتوقيت الخرطوم (UTC+2 ثابت) ---------- */
  const KH = 2 * 3600e3, DAY = 86400e3;
  function weekBounds(offsetWeeks) {
    const k = new Date(Date.now() + KH);                      // «ساعة الحائط» في الخرطوم
    const sinceSat = (k.getUTCDay() + 1) % 7;                  // السبت=0 … الجمعة=6
    const startMs = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() - sinceSat) - KH + (offsetWeeks || 0) * 7 * DAY;
    const s = new Date(startMs), e = new Date(startMs + 7 * DAY - 1000);
    const ymd = new Date(startMs + KH).toISOString().slice(0, 10);
    return { start: s, end: e, ymd };
  }
  function left(end) {
    const ms = new Date(end).getTime() - Date.now();
    if (ms <= 0) return "انتهت";
    const d = Math.floor(ms / DAY), hr = Math.floor((ms % DAY) / 3600e3), mn = Math.floor((ms % 3600e3) / 60e3);
    return "باقي " + (d ? num(d) + " يوم و" : "") + num(hr) + " ساعة" + (d ? "" : " و" + num(mn) + " دقيقة");
  }
  const day = (d) => new Date(d).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "short" });

  /* ================= المشاركات (مسابقات الصور والفيديو) ================= */
  register({ id: "entries", label: "المشاركات", roles: ["admin"], order: 4,
    count: () => count("competition_entries?select=id&status=eq.pending"),
    init(pane) {
      const load = reviewPane("entries", "اعتمد المشاركة ثم حدّد المراكز: الأول والثاني والثالث. كل مركز يضيف نقاطه للكلية وللطالب تلقائياً، وتغيير المركز يعدّل النقاط. صورة الفائز في «عدسة» تظهر في المعرض.", async (st, box) => {
        const rows = await api("competition_entries?select=id,competition_id,title,description,media_url,status,place,created_at,competitions(title,series,starts_at,ends_at),participants(full_name,phone),colleges(name),gallery_photos(storage_path)&status=eq." + st + "&order=created_at.desc&limit=60");
        rows.forEach((r) => {
          const b = [];
          if (r.status === "pending") b.push({ label: "اعتماد", run: () => patch("competition_entries?id=eq." + r.id + "&status=eq.pending", { status: "approved" }) });
          if (r.status !== "rejected") {
            [1, 2, 3].filter((n) => n !== r.place).forEach((n) => b.push({
              label: MEDAL[n] + " " + PLACE_NAME[n], confirm: "اعتماد هذه المشاركة في المركز " + PLACE_NAME[n] + " وإضافة نقاطه؟" + (r.status === "pending" ? "" : ""),
              run: async () => {
                /* مركز واحد لكل جولة: لو في مشاركة تانية بنفس المركز نشيله منها أولاً (وتنسحب نقاطها) */
                const others = await api("competition_entries?select=id&competition_id=eq." + r.competition_id + "&place=eq." + n + "&id=neq." + r.id);
                for (const o of others) await patch("competition_entries?id=eq." + o.id, { place: null });
                await patch("competition_entries?id=eq." + r.id, { status: "approved", place: n });
                setTimeout(load, 0);
              } }));
            if (r.place) b.push({ label: "إلغاء المركز", confirm: "إلغاء المركز وسحب نقاطه؟", run: async () => { await patch("competition_entries?id=eq." + r.id, { place: null }); setTimeout(load, 0); } });
          }
          if (r.status === "pending") b.push({ label: "رفض", danger: true, noReason: true, confirm: "رفض هذه المشاركة؟", run: () => patch("competition_entries?id=eq." + r.id + "&status=eq.pending", { status: "rejected" }) });
          const comp = r.competitions || {};
          const extra = contact(r.participants || {});
          box.appendChild(card({
            path: r.gallery_photos && r.gallery_photos.storage_path, status: r.status, winner: !!r.place,
            title: (r.place ? MEDAL[r.place] + " " : "") + (comp.title ? comp.title + " — " : "") + (r.title || "مشاركة"),
            lines: [(r.participants && r.participants.full_name || "كلية") + (r.colleges ? " · " + r.colleges.name : ""), comp.starts_at ? "الجولة: " + day(comp.starts_at) + " ← " + day(comp.ends_at) : "", r.description || "", fmt(r.created_at)].filter(Boolean),
            link: /^https?:\/\//.test(r.media_url || "") ? r.media_url : null, extra, buttons: b,
          }));
        });
      });
      this.load = () => { load(); loadRounds(); };

      /* إضافة مشاركة يدوية: فيديوهات واتساب (أو أي مشاركة وصلت خارج الموقع) */
      const round = h("select", { required: true }), name = h("input", { type: "text", maxlength: "80", placeholder: "اسم الطالب" }),
        college = h("select", { required: true }), phone = h("input", { type: "tel", placeholder: "رقم التلفون (واتساب)", dir: "ltr" }),
        title = h("input", { type: "text", maxlength: "100", placeholder: "عنوان/وصف المشاركة" }), link = h("input", { type: "url", placeholder: "رابط الفيديو (اختياري)", dir: "ltr" });
      const form = h("form", { class: "ad-formrow", onsubmit: async (e) => {
        e.preventDefault();
        if (!round.value || !college.value || name.value.trim().length < 2 || !phone.value.trim()) return toast("اختر الجولة والكلية واكتب الاسم والتلفون.", true);
        if (link.value && !/^https?:\/\//.test(link.value.trim())) return toast("الرابط لازم يبدأ بـ https://", true);
        const ok = await act(form, async () => {
          const pid = await rpc("upsert_participant", { p_name: name.value.trim(), p_college: college.value, p_phone: phone.value.trim(), p_student_no: null, p_public_ok: true });
          await post("competition_entries", { competition_id: round.value, participant_id: pid, college_id: college.value, title: title.value.trim() || null, media_url: link.value.trim() || null, status: "approved" });
        }, "أُضيفت المشاركة (معتمدة)");
        if (ok) { name.value = ""; phone.value = ""; title.value = ""; link.value = ""; load(); }
      } }, field("الجولة", round), field("الاسم", name), field("الكلية", college), field("التلفون", phone), field("العنوان", title), field("الرابط", link),
        h("button", { type: "submit", class: "ad-btn", text: "+ إضافة" }));
      pane.insertBefore(h("details", { class: "ad-sec" }, h("summary", { text: "➕ إضافة مشاركة يدوية (مثلاً فيديو وصل واتساب)" }), form), pane.firstChild);

      async function loadRounds() {
        try {
          const [rs, cs] = await Promise.all([
            api("competitions?select=id,title,series,starts_at,ends_at&series=in.(lens,video)&order=starts_at.desc.nullslast&limit=12"),
            api("colleges?select=id,name&is_active=eq.true&order=sort_order"),
          ]);
          round.textContent = ""; round.appendChild(opt("", "اختر الجولة…"));
          rs.forEach((c) => round.appendChild(opt(c.id, c.title + (c.starts_at ? " (" + day(c.starts_at) + ")" : ""))));
          college.textContent = ""; college.appendChild(opt("", "اختر الكلية…")); cs.forEach((c) => college.appendChild(opt(c.id, c.name)));
        } catch (e) { toast("تعذّر تحميل الجولات.", true); }
      }
    } });

  /* ================= الخدمات البيئية ================= */
  register({ id: "services", label: "الخدمات البيئية", roles: ["admin", "planting"], order: 2.5,
    count: () => count("admin_services_full?select=id&status=eq.pending"),
    init() {
      this.load = reviewPane("services", "تنظيف أو إصلاح مجرى مياه: قارن صورتي «قبل» و«بعد» (ويُفضّل زيارة الموقع). الاعتماد يضيف نقاط الخدمة للكلية وللطالب.", async (st, box) => {
        const rows = await api("admin_services_full?select=*&status=eq." + st + "&order=created_at." + (st === "pending" ? "asc" : "desc") + "&limit=60");
        rows.forEach((r) => {
          const pending = r.status === "pending";
          const note = h("input", { type: "text", maxlength: "160", placeholder: "ملاحظة (مثال: تم التحقق في الموقع)", value: r.admin_note || "" });
          const extra = contact(r);
          if (pending) extra.push(note); else if (r.admin_note) extra.push(h("div", { class: "ad-mute", text: "📝 " + r.admin_note }));
          box.appendChild(card({
            imgs: [{ path: r.before_path, alt: "قبل" }, { path: r.after_path, alt: "بعد" }], status: r.status, reason: r.reject_reason, title: r.full_name,
            lines: [r.college_name || r.college_id, "💧 " + (r.place_text || "مجرى مياه"), "نُفّذت: " + fmt(r.done_on) + " · أُرسلت: " + fmt(r.created_at), r.notes || ""].filter(Boolean),
            warn: r.too_many ? ["⚠ هذا الطالب أرسل " + num(r.week_count) + " خدمات هذا الأسبوع — راجعها بدقة"] : [],
            extra,
            buttons: !pending ? [] : [
              { label: "✔ اعتماد (+نقاط)", run: () => patch("service_submissions?id=eq." + r.id + "&status=eq.pending", { status: "approved", admin_note: note.value.trim() || null }) },
              { label: "رفض", danger: true, run: (why) => patch("service_submissions?id=eq." + r.id + "&status=eq.pending", { status: "rejected", reject_reason: why, admin_note: note.value.trim() || null }) },
            ],
          }));
        });
      });
    } });

  /* ================= أسبوع الدوري ================= */
  register({ id: "week", label: "أسبوع الدوري", roles: ["admin"], order: 4.5,
    init(pane) {
      const head = h("div", { class: "ad-weekhead" }), rounds = h("div", { class: "ad-list" }), cur = h("div", { class: "ad-list" }), prev = h("div", { class: "ad-list" }),
        prevBtn = h("button", { type: "button", class: "ad-btn", text: "✅ اعتماد أفضل مزارع للأسبوع الماضي" }), awards = h("div", { class: "ad-list" });
      const roll = h("button", { type: "button", class: "ad-btn", text: "🔄 فتح جولات هذا الأسبوع", onclick: async () => {
        let n = 0;
        if (await act(roll, async () => { n = await rpc("league_roll_weeks"); }, "تم")) { toast(n ? "فُتحت " + num(n) + " جولة جديدة" : "الجولات مفتوحة أصلاً لهذا الأسبوع"); this.load(); }
      } });
      const champ = h("button", { type: "button", class: "ad-btn", text: "👑 منح وسام بطل الموسم", onclick: async () => {
        if (!confirm("منح وسام بطل الموسم لأكثر طالب أشجاراً معتمدة في الموسم الفعّال؟")) return;
        if (await act(champ, () => rpc("award_season_champion"), "تم منح الوسام")) this.load();
      } });
      prevBtn.addEventListener("click", async () => {
        const w = weekBounds(-1);
        if (!confirm("اعتماد أفضل مزارع للأسبوع الماضي (" + day(w.start) + " ← " + day(w.end) + ") ومنحه نقاطه؟")) return;
        if (await act(prevBtn, () => rpc("finalize_planter_week", { p_week: w.ymd }), "تم اعتماد أفضل مزارع الأسبوع")) this.load();
      });
      pane.append(
        sec("الأسبوع الحالي", head),
        sec("جولات المسابقات", h("p", { class: "ad-mute ad-note", text: "كل جولة أسبوع كامل (السبت → الجمعة). بعد انتهائها لا تقبل مشاركات. اضغط الزر في بداية كل أسبوع لفتح جولات الأسبوع الجديد." }), rounds, roll),
        sec("أكثر الطلاب زراعةً هذا الأسبوع", cur),
        sec("أفضل مزارع للأسبوع الماضي", prev, prevBtn, h("h3", { class: "ad-h3", text: "المعتمدون سابقاً" }), awards),
        sec("نهاية الموسم", h("p", { class: "ad-mute ad-note", text: "يُمنح لأكثر طالب أشجاراً معتمدة في الموسم الفعّال (ويمكنك أيضاً منحه يدوياً من «النقاط والأوسمة»)." }), champ));

      async function board(box, w) {
        box.textContent = "";
        const rows = await api("admin_plantings_full?select=participant_id,full_name,college_name&status=eq.approved&created_at=gte." + w.start.toISOString() + "&created_at=lte." + w.end.toISOString() + "&limit=2000");
        const m = new Map();
        rows.forEach((r) => { const x = m.get(r.participant_id) || { name: r.full_name, college: r.college_name, n: 0 }; x.n++; m.set(r.participant_id, x); });
        const top = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 5);
        top.forEach((t, i) => box.appendChild(h("div", { class: "ad-row" }, h("b", { text: (MEDAL[i + 1] || num(i + 1)) + " " + t.name }), h("span", { text: t.college || "" }), h("small", { class: "ad-mute", text: num(t.n) + " شجرة معتمدة" }))));
        if (!top.length) empty(box, "لا توجد زراعات معتمدة في هذا الأسبوع.");
        return top.length;
      }
      const tick = () => { const w = weekBounds(0); head.textContent = ""; head.append(h("b", { text: day(w.start) + " ← " + day(w.end) }), h("span", { class: "ad-count", text: left(w.end) })); };
      setInterval(() => { if (pane.isConnected && !pane.hidden) tick(); }, 60000);

      this.load = async () => {
        tick();
        try {
          const w = weekBounds(0), rs = await api("competitions?select=id,title,series,starts_at,ends_at&series=in.(lens,video)&ends_at=gte." + w.start.toISOString() + "&order=starts_at.desc&limit=10");
          rounds.textContent = "";
          rs.forEach((c) => { const live = new Date(c.starts_at) <= new Date() && new Date(c.ends_at) > new Date();
            rounds.appendChild(h("div", { class: "ad-row" }, h("b", { text: (c.series === "lens" ? "📸 " : "🎬 ") + c.title }), h("small", { class: "ad-mute", text: day(c.starts_at) + " ← " + day(c.ends_at) }), h("span", { class: "ad-count" + (live ? "" : " off"), text: live ? left(c.ends_at) : "غير فعّالة" }))); });
          if (!rs.length) empty(rounds, "لا توجد جولات لهذا الأسبوع بعد. اضغط «فتح جولات هذا الأسبوع».");
        } catch (e) { empty(rounds, "تعذّر التحميل. تأكد من تشغيل supabase_league_v2.sql."); }
        try { await board(cur, weekBounds(0)); } catch (e) { empty(cur, "تعذّر التحميل."); }
        try { const n = await board(prev, weekBounds(-1)); prevBtn.hidden = !n; } catch (e) { empty(prev, "تعذّر التحميل."); }
        try {
          const rows = await api("weekly_awards?select=week_start,value,college_id,participants(full_name)&kind=eq.planter&order=week_start.desc&limit=10");
          awards.textContent = "";
          rows.forEach((r) => awards.appendChild(h("div", { class: "ad-row" }, h("b", { text: "🏅 " + (r.participants && r.participants.full_name || "") }), h("small", { class: "ad-mute", text: "أسبوع " + fmt(r.week_start) + " · " + num(r.value) + " شجرة" }))));
          if (!rows.length) empty(awards, "لم يُعتمد أحد بعد.");
        } catch (e) { empty(awards, "تعذّر التحميل."); }
      };
    } });
})();
