/* Green Bahri — Community Gallery
   يعتمد على الجداول الموجودة: gallery_photos, competition_entries, competitions, colleges, participants.
   لا ينشر إلا الصور التي status=approved، ولا يقرأ بيانات الاتصال الخاصة. */
(function () {
  "use strict";
  const GB = window.GB || {}, cfg = GB.supabase || {};
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  const headers = { apikey: cfg.key || "", Authorization: "Bearer " + (cfg.key || "") };
  const endpoint = (path) => cfg.url + "/rest/v1/" + path;
  const storageUrl = (path) => cfg.url + "/storage/v1/object/public/gallery-photos/" + String(path || "").split("/").map(encodeURIComponent).join("/");
  const state = { photos: [], winners: [], colleges: [], contests: [], shown: 12, previewUrl: null };

  async function rest(path, options) {
    if (!cfg.url || !cfg.key) throw new Error("إعدادات قاعدة البيانات غير مكتملة.");
    const r = await fetch(endpoint(path), { ...options, headers: { ...headers, ...(options && options.headers || {}) } });
    if (!r.ok) { let detail = ""; try { detail = (await r.json()).message || ""; } catch (_) {} throw new Error(detail || "تعذّر الاتصال بقاعدة البيانات (" + r.status + ")."); }
    if (r.status === 204) return null;
    const text = await r.text(); return text ? JSON.parse(text) : null;
  }
  async function upload(path, blob) {
    const r = await fetch(cfg.url + "/storage/v1/object/gallery-photos/" + path.split("/").map(encodeURIComponent).join("/"), {
      method: "POST", headers: { ...headers, "Content-Type": blob.type, "x-upsert": "false" }, body: blob
    });
    if (!r.ok) { let detail = ""; try { detail = (await r.json()).message || ""; } catch (_) {} throw new Error(detail || "تعذّر رفع الصورة إلى التخزين."); }
  }
  const dateLabel = (v) => v ? new Date(v).toLocaleDateString("ar", { year:"numeric", month:"short", day:"numeric" }) : "";
  function stateMessage(box, text, bad) { if (!box) return; box.innerHTML = '<p class="gxc-state' + (bad ? ' is-error' : '') + '">' + esc(text) + '</p>'; }

  async function loadBaseData() {
    const [colleges, contests] = await Promise.all([
      rest("colleges?select=id,name&is_active=eq.true&order=sort_order.asc"),
      rest("competitions?select=id,title,series,kind,is_published,status,starts_at,ends_at&series=eq.lens&is_published=eq.true&order=sort_order.asc,created_at.desc&limit=50")
    ]);
    state.colleges = colleges || [];
    state.contests = (contests || []).filter(c => c.status !== "draft" && c.status !== "hidden");
    fillOptions();
  }
  function fillOptions() {
    const collegeFilter = $("#gxc-college-filter"), formCollege = $("#gxc-submission-form [name=college]");
    state.colleges.forEach(c => {
      if (collegeFilter) collegeFilter.add(new Option(c.name, c.id));
      if (formCollege) formCollege.add(new Option(c.name, c.id));
    });
    const contestFilter = $("#gxc-contest-filter"), formContest = $("#gxc-submission-form [name=contest]");
    state.contests.forEach(c => {
      const label = c.title || "مسابقة تصوير";
      if (contestFilter) contestFilter.add(new Option(label, c.id));
      if (formContest) formContest.add(new Option(label, c.id));
    });
    if (contestFilter) contestFilter.disabled = !state.contests.length;
  }

  async function loadComparisons() {
    const box = $("#compare"); if (!box) return;
    try {
      const rows = await rest("gallery_comparisons?select=id,title,description,location_name,before_path,after_path,before_date,after_date,college_name,status&status=eq.approved&order=sort_order.asc,created_at.desc&limit=12");
      const valid = (rows || []).filter(r => r.before_path && r.after_path);
      if (!valid.length) return; // يظل Empty State الأصلي واضحاً بدلاً من اختراع صور.
      box.innerHTML = "";
      valid.forEach(c => {
        const card = document.createElement("figure"); card.className = "gx-ba-card gx-reveal";
        card.innerHTML = '<div class="gx-ba"><img class="gx-ba-after" alt="" loading="lazy"><img class="gx-ba-before" alt="" loading="lazy"><span class="gx-ba-tag b">قبل</span><span class="gx-ba-tag a">بعد</span><div class="gx-ba-handle"></div><input type="range" min="0" max="100" value="50" aria-label="قارن صورة المكان قبل وبعد"></div><figcaption><strong>' + esc(c.location_name || c.title || "موقع في الجامعة") + '</strong><small>' + esc(c.description || "") + '</small><span>' + (c.before_date ? 'قبل: ' + dateLabel(c.before_date) : '') + (c.after_date ? ' · بعد: ' + dateLabel(c.after_date) : '') + (c.college_name ? ' · ' + esc(c.college_name) : '') + '</span></figcaption>';
        const wrap = $(".gx-ba", card), input = $("input", card), after = $(".gx-ba-after", card), before = $(".gx-ba-before", card);
        after.src = storageUrl(c.after_path); after.alt = (c.location_name || c.title || "المكان") + " بعد التشجير";
        before.src = storageUrl(c.before_path); before.alt = (c.location_name || c.title || "المكان") + " قبل التشجير";
        const set = () => { wrap.style.setProperty("--pos", input.value + "%"); input.setAttribute("aria-valuetext", input.value + "%"); };
        input.addEventListener("input", set); set(); box.appendChild(card);
      });
    } catch (e) {
      // الجدول يُضاف في ملف SQL المرفق؛ لا نكسر بقية الصفحة إذا لم يُطبّق بعد.
      console.info("[gallery comparisons]", e.message);
    }
  }

  async function loadWinners() {
    const box = $("#gxc-winners-grid"); if (!box) return;
    try {
      const rows = await rest("competition_entries?select=id,competition_id,title,description,place,created_at,competitions!inner(id,title,series,is_published),gallery_photos!inner(id,storage_path,title,alt_text,photographer_name,college_id,status),colleges(name)&status=eq.approved&place=not.is.null&competitions.series=eq.lens&competitions.is_published=eq.true&gallery_photos.status=eq.approved&order=place.asc,created_at.desc&limit=60");
      state.winners = (rows || []).filter(r => [1,2,3].includes(Number(r.place)) && r.gallery_photos && r.gallery_photos.storage_path);
      const select = $("#gxc-contest-filter");
      if (select) {
        const ids = [...new Set(state.winners.map(r => r.competition_id))];
        Array.from(select.options).forEach(o => { if (o.value !== "all" && !ids.includes(o.value)) o.remove(); });
      }
      renderWinners();
    } catch (e) { stateMessage(box, "تعذّر تحميل الفائزين حالياً. تأكد من صلاحيات قراءة النتائج المعتمدة.", true); console.warn("[gallery winners]", e); }
  }
  function renderWinners() {
    const box = $("#gxc-winners-grid"), count = $("#gxc-winners-count"), filter = $("#gxc-contest-filter"); if (!box) return;
    const chosen = filter ? filter.value : "all";
    const rows = state.winners.filter(r => chosen === "all" || r.competition_id === chosen).sort((a,b) => Number(a.place)-Number(b.place));
    box.innerHTML = "";
    if (!rows.length) { stateMessage(box, "الفائزون سيظهرون هنا بعد اعتماد نتائج مسابقات التصوير."); if (count) count.textContent = ""; return; }
    const contestName = rows[0].competitions && rows[0].competitions.title || "مسابقة التصوير";
    rows.forEach(r => {
      const p = r.gallery_photos, medal = Number(r.place) === 1 ? "🥇" : Number(r.place) === 2 ? "🥈" : "🥉";
      const name = p.photographer_name || "مشارك من الجامعة";
      const card = document.createElement("button"); card.type = "button"; card.className = "gxc-winner-card rank-" + r.place;
      card.innerHTML = '<div class="gxc-winner-photo"><img loading="lazy" src="' + esc(storageUrl(p.storage_path)) + '" alt="' + esc(p.alt_text || p.title || r.title || "عمل فائز") + '"><span class="gxc-rank">' + medal + ' المركز ' + (Number(r.place) === 1 ? 'الأول' : Number(r.place) === 2 ? 'الثاني' : 'الثالث') + '</span></div><div class="gxc-winner-info"><small>' + esc(contestName) + '</small><h3>' + esc(p.title || r.title || "عمل بلا عنوان") + '</h3><p>' + esc(name) + (r.colleges && r.colleges.name ? ' · ' + esc(r.colleges.name) : '') + '</p><span>' + esc(r.description || "") + '</span></div>';
      card.addEventListener("click", () => openDetails({ src: storageUrl(p.storage_path), title: p.title || r.title, photographer: name, college: r.colleges && r.colleges.name, description: r.description, contest: contestName }));
      box.appendChild(card);
    });
    if (count) count.textContent = rows.length + " فائزين معتمدين";
  }

  async function loadWorks() {
    const box = $("#gxc-works-grid"); if (!box) return;
    try {
      const rows = await rest("gallery_photos?select=id,storage_path,title,alt_text,category,photographer_name,college_id,taken_on,created_at,description,colleges(name)&status=eq.approved&source=eq.submission&order=created_at.desc&limit=100");
      state.photos = rows || [];
      // نسترجع بيانات المسابقات المرتبطة بالصور مرة واحدة، لتمييز المشاركة العامة من عمل المسابقة.
      try {
        const entries = await rest("competition_entries?select=photo_id,competition_id,place,status,competitions(title,series)&status=eq.approved&limit=200");
        const byPhoto = new Map((entries || []).filter(e => e.photo_id).map(e => [e.photo_id, e]));
        state.photos.forEach(p => { p.entry = byPhoto.get(p.id) || null; });
      } catch (_) { state.photos.forEach(p => { p.entry = null; }); }
      renderWorks();
    } catch (e) { stateMessage(box, "تعذّر تحميل أعمال الطلاب. قد تحتاج صلاحيات قراءة الصور المعتمدة.", true); console.warn("[gallery works]", e); }
  }
  function renderWorks() {
    const box = $("#gxc-works-grid"), search = ($("#gxc-search")?.value || "").trim().toLocaleLowerCase();
    const college = $("#gxc-college-filter")?.value || "all", type = $("#gxc-type-filter")?.value || "all", sort = $("#gxc-sort")?.value || "newest";
    if (!box) return;
    let rows = state.photos.filter(p => {
      const hay = [p.title, p.photographer_name, p.description, p.colleges && p.colleges.name].join(" ").toLocaleLowerCase();
      return (!search || hay.includes(search)) && (college === "all" || p.college_id === college) && (type === "all" || (type === "competition" ? !!p.entry : !p.entry));
    });
    rows.sort((a,b) => sort === "oldest" ? new Date(a.created_at)-new Date(b.created_at) : new Date(b.created_at)-new Date(a.created_at));
    const total = rows.length; rows = rows.slice(0, state.shown);
    box.innerHTML = "";
    if (!rows.length) { stateMessage(box, state.photos.length ? "ما لقينا أعمال مطابقة للفلاتر دي." : "لسه ما وصلتنا صور طلاب معتمدة. كن أول من يشارك!"); }
    rows.forEach((p, i) => {
      const card = document.createElement("button"); card.type = "button"; card.className = "gxc-work-card"; card.setAttribute("aria-label", "عرض " + (p.title || "الصورة"));
      const name = p.photographer_name || "مشارك من الجامعة";
      card.innerHTML = '<div class="gxc-work-image"><img loading="lazy" decoding="async" src="' + esc(storageUrl(p.storage_path)) + '" alt="' + esc(p.alt_text || p.title || "صورة من مساهمات الطلاب") + '">' + (p.entry && p.entry.place ? '<span class="gxc-work-award">' + (p.entry.place === 1 ? '🥇' : p.entry.place === 2 ? '🥈' : '🥉') + ' فائز</span>' : '') + '</div><div class="gxc-work-caption"><span>' + esc(p.category || "مساهمة طلابية") + '</span><strong>' + esc(p.title || "لقطة من جرين بحري") + '</strong><small>' + esc(name) + (p.colleges && p.colleges.name ? ' · ' + esc(p.colleges.name) : '') + '</small></div>';
      card.addEventListener("click", () => openDetails({ src: storageUrl(p.storage_path), title: p.title, photographer: name, college: p.colleges && p.colleges.name, description: p.description, contest: p.entry && p.entry.competitions && p.entry.competitions.title }));
      box.appendChild(card);
    });
    const more = $("#gxc-load-more"); if (more) more.hidden = total <= state.shown;
  }
  function openDetails(p) {
    const dlg = $("#gxc-lightbox"); if (!dlg) return;
    $("#gxc-lb-image").src = p.src; $("#gxc-lb-image").alt = p.title || "";
    $("#gxc-lb-title").textContent = p.title || "عمل من معرض جرين بحري";
    $("#gxc-lb-meta").textContent = [p.photographer, p.college, p.contest].filter(Boolean).join(" · ");
    $("#gxc-lb-desc").textContent = p.description || "";
    if (dlg.showModal) dlg.showModal();
  }

  async function compress(file) {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("اختر صورة JPG أو PNG أو WebP.");
    if (file.size > 8 * 1024 * 1024) throw new Error("حجم الصورة أكبر من 8MB.");
    const bmp = await createImageBitmap(file), max = 1800, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale), canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h; canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
    let blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .84)), ext = "webp";
    if (!blob) { blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", .86)); ext = "jpg"; }
    if (!blob || blob.size > 5 * 1024 * 1024) throw new Error("تعذّر ضغط الصورة إلى الحجم المطلوب. جرّب صورة أصغر.");
    return { blob, width:w, height:h, ext };
  }
  function initForm() {
    const form = $("#gxc-submission-form"); if (!form) return;
    const msg = $("#gxc-form-msg"), send = $("#gxc-submit-btn"), file = form.elements.photo, previewWrap = $("#gxc-preview-wrap"), preview = $("#gxc-preview");
    const say = (text, bad) => { msg.textContent = text; msg.classList.toggle("is-error", !!bad); };
    form.elements.entryType.addEventListener("change", () => { const on = form.elements.entryType.value === "competition"; $("#gxc-contest-wrap").hidden = !on; form.elements.contest.required = on; });
    file.addEventListener("change", () => {
      if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
      const f = file.files && file.files[0]; if (!f) { previewWrap.hidden = true; return; }
      if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 8*1024*1024) { say("الملف غير مناسب. استخدم JPG أو PNG أو WebP حتى 8MB.", true); file.value = ""; previewWrap.hidden = true; return; }
      state.previewUrl = URL.createObjectURL(f); preview.src = state.previewUrl; previewWrap.hidden = false; say("");
    });
    form.addEventListener("submit", async e => {
      e.preventDefault(); say("");
      if (form.elements.name.value.trim().length < 2) return say("اكتب اسم المصور بصورة صحيحة.", true);
      if (!form.elements.college.value) return say("اختر الكلية.", true);
      if (form.elements.entryType.value === "competition" && !form.elements.contest.value) return say("اختر المسابقة التي تشارك فيها.", true);
      if (!file.files || !file.files[0]) return say("أرفق الصورة أولاً.", true);
      if (!form.elements.consent.checked) return say("لازم توافق على شروط المشاركة والنشر.", true);
      if (form.elements.website && form.elements.website.value) return;
      send.disabled = true; send.textContent = "جارٍ إرسال الصورة…";
      try {
        const name = form.elements.name.value.trim(), college = form.elements.college.value, title = form.elements.title.value.trim();
        const desc = form.elements.description.value.trim(), showName = form.elements.publicName.checked, image = await compress(file.files[0]);
        const participantId = uuid(), photoId = uuid(), path = "pending/" + uuid() + "." + image.ext;
        // الاسم العام اختياري. لا نجمع رقم هاتف أو رقم جامعي لهذا النموذج.
        await rest("participants", { method:"POST", headers:{ "Content-Type":"application/json", Prefer:"return=minimal" }, body:JSON.stringify({ id:participantId, full_name:name, college_id:college, public_name_ok:showName }) });
        await upload(path, image.blob);
        await rest("gallery_photos", { method:"POST", headers:{ "Content-Type":"application/json", Prefer:"return=minimal" }, body:JSON.stringify({
          id:photoId, storage_path:path, title, alt_text:title, category:form.elements.entryType.value === "competition" ? "مسابقة التصوير" : "مساهمات الطلاب",
          photographer_name:showName ? name : null, college_id:college, participant_id:participantId,
          source:"submission", status:"pending", consent_confirmed:true, width:image.width, height:image.height, taken_on:null,
          description:desc || null
        }) });
        if (form.elements.entryType.value === "competition") {
          await rest("competition_entries", { method:"POST", headers:{ "Content-Type":"application/json", Prefer:"return=minimal" }, body:JSON.stringify({
            competition_id:form.elements.contest.value, participant_id:participantId, college_id:college, title, description:desc || null,
            photo_id:photoId, status:"pending", media_url:storageUrl(path)
          }) });
        }
        form.reset(); previewWrap.hidden = true; $("#gxc-contest-wrap").hidden = true;
        say("وصلتنا مشاركتك بنجاح! حتظهر في المعرض بعد مراجعتها واعتمادها من فريق جرين بحري.");
      } catch (err) { console.warn("[gallery submit]", err); say(err.message || "ما قدرنا نرسل الصورة. راجع الاتصال وحاول تاني.", true); }
      finally { send.disabled = false; send.innerHTML = 'إرسال الصورة للمراجعة <span>←</span>'; }
    });
  }

  function initFilters() {
    ["#gxc-search", "#gxc-college-filter", "#gxc-type-filter", "#gxc-sort"].forEach(sel => $(sel)?.addEventListener(sel === "#gxc-search" ? "input" : "change", () => { state.shown = 12; renderWorks(); }));
    $("#gxc-load-more")?.addEventListener("click", () => { state.shown += 12; renderWorks(); });
    $("#gxc-contest-filter")?.addEventListener("change", renderWinners);
    const dlg = $("#gxc-lightbox"); $(".gxc-lb-close")?.addEventListener("click", () => dlg.close());
    dlg?.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    initFilters(); initForm();
    if (!cfg.url || !cfg.key) { stateMessage($("#gxc-works-grid"), "إعدادات المعرض غير مكتملة.", true); return; }
    try { await loadBaseData(); } catch (e) { console.warn("[gallery options]", e); }
    await Promise.all([loadComparisons(), loadWinners(), loadWorks()]);
  });
})();
