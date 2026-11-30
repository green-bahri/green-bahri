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
