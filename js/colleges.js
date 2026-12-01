/* Green Bahri Championship — صفحة بطولة الكليات
   مربوطة بالداتابيز (Supabase) عبر window.GB.rest من js/data.js:
   - الكليات: جدول colleges  |  الترتيب: view اسمه college_leaderboard
   لا توجد أي بيانات وهمية: لو فشل الاتصال تظهر رسالة بدل أرقام مختلقة.
*/
(async () => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const fmt = value => Number(value || 0).toLocaleString('en-US');
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const source = window.GB || {};
  const approved = item => ['approved','documented'].includes(String(item?.status || '').toLowerCase());

  // ---------- تحميل البيانات الحقيقية من الداتابيز ----------
  let collegesSource = [], boardRows = [], loadFailed = false;
  if (typeof source.rest === 'function') {
    try {
      [collegesSource, boardRows] = await Promise.all([
        source.rest('colleges?select=id,name&is_active=eq.true&order=sort_order.asc'),
        source.rest('college_leaderboard?select=*').catch(() => [])
      ]);
    } catch (e) { loadFailed = true; console.warn('[colleges]', e); }
  } else loadFailed = true;
  collegesSource = Array.isArray(collegesSource) ? collegesSource : [];
  boardRows = Array.isArray(boardRows) ? boardRows : [];

  const missionSource = [];   // لا يوجد مصدر مهام في الداتابيز حالياً (النقاط معروضة كنص ثابت في الصفحة)
  const studentsSource = [];  // لا يوجد view عام لأبرز الطلاب حالياً (انظر الملاحظات)
  const nameById = new Map(collegesSource.map(c => [String(c.id), c.name]));
  const boardById = new Map(boardRows.map(r => [String(r.college_id ?? r.id), r]));
  const num = (...v) => { for (const x of v) if (x != null && x !== '') return Number(x) || 0; return 0; };

  const rows = collegesSource.map(c => {
    const b = boardById.get(String(c.id)) || {};
    const points = num(b.points, b.total_points);
    const trees = num(b.trees_planted, b.trees);
    const studentsCount = num(b.students_count, b.participants_count, b.participants, b.students);
    return {college:c, points, trees, studentsCount, students:new Set(), contributions:(points > 0 || trees > 0) ? 1 : 0};
  });
  rows.sort((a,b) => b.points-a.points || b.trees-a.trees || b.studentsCount-a.studentsCount || String(a.college.name).localeCompare(String(b.college.name),'ar'));
  const participating = rows.filter(r => r.contributions > 0);
  const totalTrees = rows.reduce((sum,r)=>sum+r.trees,0);
  const totalStudents = rows.reduce((sum,r)=>sum+r.studentsCount,0);
  const maxMissionPoints = 0;
  const maxPointTaskExists = false;

  // Stats
  const collegeStat = $('.stat-main .counter');
  if (collegeStat) collegeStat.dataset.count = String(collegesSource.length);
  const watermark = $('.stat-watermark');
  if (watermark) watermark.textContent = String(collegesSource.length || '');
  const studentStat = $$('.stats .counter')[1];
  if (studentStat) studentStat.dataset.count = fmt(totalStudents);
  const maxEl = $('#max-points');
  if (maxEl) maxEl.textContent = '—';
  const caption = $('#points-caption');
  if (caption) caption.textContent = 'تفاصيل النقاط في «كشف النقاط»';
  const status = $('#data-status');
  if (status) status.textContent = loadFailed
    ? 'تعذّر تحميل بيانات الكليات الآن. تأكد من الاتصال وحدّث الصفحة؛ لن نعرض أرقاماً افتراضية.'
    : (collegesSource.length ? `تم تحميل ${fmt(collegesSource.length)} كلية من قاعدة بيانات المبادرة؛ الترتيب يعتمد على السجلات المعتمدة فقط.` : 'لا توجد كليات مفعّلة في قاعدة البيانات بعد.');

  // Mission points are rendered only when a matching real mission record exists.
  const missionAliases = {plant:['plant','planting','ازرع ووثق'],water:['water','channel','stream','مجرى'],camera:['camera','photo','photography','عدسة'],video:['video','awareness','فيديو']};
  const missionKey = m => String(m.id ?? m.slug ?? m.key ?? m.title ?? m.name ?? '').toLowerCase();
  $$('[data-task-points]').forEach(el => {
    const key = el.dataset.taskPoints;
    const match = missionSource.find(m => missionAliases[key].some(alias => missionKey(m).includes(alias)));
    if (match) el.textContent = `${fmt(match.points ?? match.maxPoints ?? match.max_points ?? 0)} نقطة`;
  });

  // Empty podium until actual scored participation exists.
  const podium = $('#podium');
  if (participating.some(r => r.points > 0 || r.trees > 0)) {
    const podiumRows = [participating[1], participating[0], participating[2]];
    const medals = {1:'gold',2:'silver',3:'bronze'};
    podium.innerHTML = podiumRows.map((r,i) => {
      if (!r) return '';
      const rank = [2,1,3][i];
      return `<article class="pod-place ${rank===1?'first':rank===2?'second':'third'}"><div class="medal ${medals[rank]}"><span>${rank===1?'★':rank===2?'Ⅱ':'Ⅲ'}</span></div><small>المركز ${rank===1?'الأول':rank===2?'الثاني':'الثالث'}</small><b>${safe(r.college.name)}</b><p>${fmt(r.trees)} شجرة · ${fmt(r.studentsCount)} طالب</p><strong>${fmt(r.points)} نقطة</strong><div class="pod-step">0${rank}</div></article>`;
    }).join('');
  }

  // Ranking shows only the college records actually supplied by administration.
  const ranking = $('#ranking');
  if (ranking && collegesSource.length) {
    ranking.innerHTML = rows.map((r,index) => {
      const rank = index+1;
      const statusText = r.contributions ? 'لديها مساهمة معتمدة' : 'لم تشارك بعد';
      const competition = r.college.is_competing === false || r.college.isCompeting === false ? 'خارج المنافسة' : 'ضمن المنافسة';
      return `<article class="rank-row"><span class="rank-no">${fmt(rank)}</span><div class="rank-info"><div class="rank-title"><b>${safe(r.college.name)}</b><span class="competition-state">${competition}</span></div><div class="rank-details"><span>${fmt(r.points)} نقطة</span><span>${fmt(r.trees)} شجرة</span><span>${fmt(r.studentsCount)} طالب</span><span class="participation ${r.contributions?'has-contribution':''}">${statusText}</span></div></div><span class="rank-state">${r.contributions?'●':'○'}</span></article>`;
    }).join('');
  }

  // Top creators are derived only from supplied, approved student records.
  const approvedStudents = studentsSource.filter(approved);
  const creators = $('#creators');
  if (creators && approvedStudents.length) {
    const unique = new Map();
    approvedStudents.forEach(s => {
      const id = String(s.id ?? s.studentId ?? s.student_id ?? s.name ?? '');
      const entry = unique.get(id) || {name:s.name ?? s.studentName ?? 'طالب', college:s.collegeName ?? nameById.get(String(s.collegeId ?? s.college_id)) ?? '—', points:0, count:0};
      entry.points += Number(s.points ?? s.score ?? 0)||0; entry.count += Number(s.contributionsCount ?? s.contributions_count ?? 1)||1; unique.set(id,entry);
    });
    const top = [...unique.values()].sort((a,b)=>b.points-a.points || b.count-a.count).slice(0,6);
    if (top.length) creators.innerHTML = top.map((s,i)=>`<article class="creator-card ${i===0?'creator-first':''}"><span class="creator-rank">${fmt(i+1)}</span><b>${safe(s.name)}</b><small>${safe(s.college)}</small><strong>${fmt(s.points)} <small>نقطة</small></strong></article>`).join('');
  }

  // Collective impact counters
  const impactCounters = $$('.impact-metrics .counter');
  [totalTrees,totalStudents,participating.length].forEach((value,i)=>{if(impactCounters[i])impactCounters[i].dataset.count=fmt(value)});

  // Motion system: scroll reveal + counters + stagger; respect reduced motion.
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animateCounter = el => {
    const target = Number(String(el.dataset.count || '0').replace(/,/g,'')) || 0;
    if (reduced || target === 0) { el.textContent = fmt(target); return; }
    const start = performance.now(), duration = 1250;
    const tick = now => { const p=Math.min(1,(now-start)/duration); const eased=1-Math.pow(1-p,3); el.textContent=fmt(Math.round(target*eased)); if(p<1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  const reveal = el => { el.classList.add('is-visible'); $$('.counter',el).forEach(animateCounter); };
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduced) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting){reveal(entry.target);observer.unobserve(entry.target);}}),{threshold:.12});
    revealEls.forEach(el=>observer.observe(el));
  } else revealEls.forEach(reveal);
  // Hero counters are visible without waiting for scroll.
  $$('.stats .counter').forEach(animateCounter);

  // Very subtle hero-tree parallax; disabled for reduced-motion preferences.
  const hero = $('.hero');
  const treeStage = $('.tree-stage');
  if (hero && treeStage && !reduced) {
    let parallaxQueued = false;
    const updateHeroParallax = () => {
      const rect = hero.getBoundingClientRect();
      const offset = Math.max(-12, Math.min(12, -rect.top * 0.035));
      treeStage.style.setProperty('--hero-parallax', `${offset.toFixed(1)}px`);
      parallaxQueued = false;
    };
    window.addEventListener('scroll', () => {
      if (!parallaxQueued) {
        parallaxQueued = true;
        requestAnimationFrame(updateHeroParallax);
      }
    }, {passive:true});
    updateHeroParallax();
  }


  // Compact points disclosure dialog (keeps the page short).
  const pointsModal = $('#points-modal');
  const openPoints = () => {
    if (!pointsModal) return;
    pointsModal.hidden = false;
    document.body.classList.add('points-open');
    const closeButton = $('[data-close-points]', pointsModal);
    if (closeButton) closeButton.focus();
  };
  const closePoints = () => {
    if (!pointsModal) return;
    pointsModal.hidden = true;
    document.body.classList.remove('points-open');
    const trigger = $('#open-points');
    if (trigger) trigger.focus();
  };
  const pointsTrigger = $('#open-points');
  if (pointsTrigger) pointsTrigger.addEventListener('click', openPoints);
  const heroPointsTrigger = $('#hero-open-points');
  if (heroPointsTrigger) heroPointsTrigger.addEventListener('click', openPoints);
  $$('[data-close-points]').forEach(el => el.addEventListener('click', closePoints));

  // ---------- نموذج المشاركة (مربوط بالداتابيز) ----------
  const cfg = source.supabase || {};
  const H = { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c==='x' ? r : (r&3|8)).toString(16); }));
  const todayStr = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,10); };
  const jsonPost = async (path, body) => {
    const r = await fetch(cfg.url + '/rest/v1/' + path, { method:'POST', headers:{ ...H, 'Content-Type':'application/json', Prefer:'return=minimal' }, body: JSON.stringify(body) });
    if (!r.ok) { let m=''; try { m = (await r.json()).message || ''; } catch(_){} const e = new Error(m || ('HTTP ' + r.status)); e.status = r.status; throw e; }
  };
  const shrink = file => new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12*1024*1024) return reject(new Error('الصور فقط (JPG/PNG/WebP) وبحد أقصى 12MB للصورة.'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.width, img.height)), w = Math.round(img.width*s), h = Math.round(img.height*s);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      cv.toBlob(b => b && b.size <= 5*1024*1024 ? resolve({blob:b, w, h, ext:'jpg'}) : reject(new Error('تعذّر ضغط الصورة، جرّب صورة أصغر.')), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذّر قراءة الصورة.')); };
    img.src = url;
  });
  const uploadPhoto = async blob => {
    const path = 'pending/' + uuid() + '.jpg';
    const r = await fetch(cfg.url + '/storage/v1/object/gallery-photos/' + path, { method:'POST', headers:{ ...H, 'Content-Type':blob.type, 'x-upsert':'false' }, body: blob });
    if (!r.ok) throw new Error('تعذّر رفع الصورة.');
    return path;
  };
  const liveRound = async series => {
    const list = await source.rest('competitions?select=id,title,series,status,starts_at,ends_at&is_published=eq.true&series=eq.' + series + '&order=ends_at.asc&limit=20');
    const now = Date.now();
    return (list || []).find(c => c.status !== 'draft' && c.status !== 'hidden' && (!c.starts_at || Date.parse(c.starts_at) <= now) && (!c.ends_at || Date.parse(c.ends_at) > now));
  };
  const optionsHtml = list => list.map(o => `<option value="${safe(o.id)}">${safe(o.name)}</option>`).join('');
  const speciesHtml = () => [['shade','أشجار ظل'],['ornamental','نباتات زينة']].map(([k,l]) => {
    const items = (source.species || []).filter(s => s.kind === k);
    return items.length ? `<optgroup label="${l}">${optionsHtml(items)}</optgroup>` : '';
  }).join('');

  const missionDetails = {
    plant: {title:'ازرع ووثّق', intro:'كل توثيق = شجرة واحدة. اختر نوعها وأرفق صورة الزراعة.', evidence:'image',
      fields:() => `<label>نوع الشجرة<select name="species" required><option value="">اختر النوع…</option>${speciesHtml()}</select></label><label>منطقة الزراعة<select name="area"><option value="">غير محددة</option>${optionsHtml(source.areas || [])}</select></label><label>تاريخ الزراعة<input name="activity_date" type="date" required max="${todayStr()}" value="${todayStr()}"></label>`},
    water: {title:'إحياء مجرى المياه القديم', intro:'هذه المهمة لم تُربط بقاعدة البيانات بعد.', evidence:'none',
      fields:() => `<label>موقع العمل<input name="location" required placeholder="حدد موقع مجرى المياه"></label><label>تاريخ التنفيذ<input name="activity_date" type="date" required></label><label>طبيعة الأعمال المنفذة<textarea name="work_details" rows="3" required placeholder="تنظيف، إزالة مخلفات، إصلاح..."></textarea></label>`},
    camera: {title:'عدسة Green Bahri', intro:'أرسل صورك البيئية الأصلية (حتى 5 صور) مع وصف المكان.', evidence:'image',
      fields:() => `<label>مكان التصوير<input name="location" required placeholder="أين التقطت الصور؟"></label><label>تاريخ التصوير<input name="activity_date" type="date" required max="${todayStr()}"></label>`},
    video: {title:'فيديو يصنع الوعي', intro:'ارفع الفيديو على يوتيوب/درايف/تيك توك وضع الرابط هنا.', evidence:'optional',
      fields:() => `<label>عنوان الفيديو<input name="video_title" required placeholder="عنوان العمل"></label><label>رابط الفيديو<input name="video_url" type="url" required placeholder="https://..."></label><label>تاريخ الإنتاج<input name="activity_date" type="date" required max="${todayStr()}"></label>`}
  };

  const modal = $('#submission-modal');
  const form = $('#mission-submission-form');
  const extraFields = $('#mission-extra-fields');
  const notice = $('#submission-notice');
  const collegeOptions = $('#gb-college-options');
  const evidenceInput = form ? form.elements.evidence : null;
  if (collegeOptions) collegesSource.forEach(c => { const o = document.createElement('option'); o.value = String(c.name); collegeOptions.appendChild(o); });
  const connected = !loadFailed && !!cfg.url && !!cfg.key;
  let activeMission = '', lastSent = 0;
  const setNotice = (text, kind) => { notice.textContent = text; notice.classList.toggle('is-connected', kind === 'ok'); notice.classList.toggle('is-warning', kind === 'warn'); };

  const openMission = async key => {
    if (!modal || !form || !missionDetails[key]) return;
    activeMission = key;
    const d = missionDetails[key];
    $('#submission-title').textContent = d.title;
    $('#submission-intro').textContent = d.intro;
    $('#form-mission-type').value = key;
    if (key === 'plant' && source.zonesReady) { try { await source.zonesReady; } catch(_){} }
    extraFields.innerHTML = d.fields();
    if (evidenceInput) {
      evidenceInput.required = d.evidence === 'image';
      evidenceInput.accept = d.evidence === 'image' ? 'image/jpeg,image/png,image/webp' : 'image/*,video/*,.pdf';
      evidenceInput.closest('label').hidden = d.evidence === 'none';
    }
    const send = $('.submit-mission', form);
    if (key === 'water') { send.disabled = true; setNotice('مهمة إحياء المجرى غير مربوطة بقاعدة البيانات بعد، تواصل مع الإدارة عبر واتساب لتسجيل مشاركتك مؤقتاً.', 'warn'); }
    else { send.disabled = !connected; setNotice(connected ? 'بعد الإرسال تصل المشاركة إلى الإدارة للمراجعة، ولا تُحتسب النقاط إلا بعد الاعتماد.' : 'تعذّر الاتصال بقاعدة البيانات الآن، حاول لاحقاً.', connected ? 'ok' : 'warn'); }
    modal.hidden = false;
    document.body.classList.add('modal-open');
    const first = form.querySelector('input[name="student_name"]');
    if (first) first.focus();
  };
  const closeMission = () => { if (!modal) return; modal.hidden = true; document.body.classList.remove('modal-open'); };
  $$('[data-mission]').forEach(card => {
    card.addEventListener('click', () => openMission(card.dataset.mission));
    card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openMission(card.dataset.mission); } });
  });
  $$('[data-close-modal]').forEach(el => el.addEventListener('click', closeMission));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { if (pointsModal && !pointsModal.hidden) closePoints(); else if (modal && !modal.hidden) closeMission(); } });

  async function registerParticipant(fd, collegeId) {
    const id = uuid(), name = String(fd.get('student_name')).trim();
    const base = { id, full_name: name, college_id: collegeId, public_name_ok: false };
    try { await jsonPost('participants', { ...base, phone: String(fd.get('phone')).trim(), student_no: String(fd.get('student_number')).trim() }); }
    catch (e) { if (e.status === 400) await jsonPost('participants', base); else throw e; }  // لو الأعمدة الإضافية غير مسموحة نسجّل الأساسيات
    return id;
  }
  async function submitContribution(fd) {
    const mission = activeMission;
    const name = String(fd.get('student_name')).trim();
    if (name.length < 2 || name.length > 80) throw new Error('اكتب اسمك الكامل (حرفان على الأقل).');
    const college = collegesSource.find(c => String(c.name).trim() === String(fd.get('college')).trim());
    if (!college) throw new Error('اختر الكلية من القائمة المقترحة.');
    const files = fd.getAll('evidence').filter(f => f && f.size);
    const desc = [String(fd.get('description') || '').trim(), fd.get('team_members') ? 'الفريق: ' + String(fd.get('team_members')).trim() : ''].filter(Boolean).join('\n');
    const date = String(fd.get('activity_date') || '') || null;

    if (mission === 'plant') {
      if (!files.length) throw new Error('أرفق صورة الزراعة.');
      const img = await shrink(files[0]);
      const pid = await registerParticipant(fd, college.id), photoId = uuid(), path = await uploadPhoto(img.blob);
      const sp = (source.species || []).find(s => s.id === fd.get('species'));
      await jsonPost('gallery_photos', { id: photoId, storage_path: path, title: 'زراعة ' + (sp ? sp.name : 'شجرة'), alt_text: 'توثيق زراعة ' + (sp ? sp.name : 'شجرة'), category: 'الزراعة', photographer_name: null, college_id: college.id, participant_id: pid, area_id: fd.get('area') || null, taken_on: date, width: img.w, height: img.h, source: 'submission', status: 'pending', consent_confirmed: true });
      await jsonPost('planting_submissions', { id: uuid(), participant_id: pid, college_id: college.id, species: fd.get('species'), area_id: fd.get('area') || null, planted_on: date, photo_id: photoId });
    } else if (mission === 'camera') {
      if (!files.length) throw new Error('أرفق صورة واحدة على الأقل.');
      const round = await liveRound('lens');
      if (!round) throw new Error('لا توجد جولة تصوير مفتوحة حالياً. تابع الإعلان عن الجولة القادمة.');
      const pid = await registerParticipant(fd, college.id);
      for (const f of files.slice(0, 5)) {
        const img = await shrink(f), photoId = uuid(), path = await uploadPhoto(img.blob);
        const title = String(fd.get('location') || 'عدسة Green Bahri').trim();
        await jsonPost('gallery_photos', { id: photoId, storage_path: path, title, alt_text: title, category: 'مسابقة التصوير', photographer_name: null, college_id: college.id, participant_id: pid, source: 'submission', status: 'pending', consent_confirmed: true, width: img.w, height: img.h, taken_on: date, description: desc || null });
        await jsonPost('competition_entries', { competition_id: round.id, participant_id: pid, college_id: college.id, title, description: desc || null, photo_id: photoId, status: 'pending', media_url: cfg.url + '/storage/v1/object/public/gallery-photos/' + path });
      }
    } else if (mission === 'video') {
      const round = await liveRound('video');
      if (!round) throw new Error('لا توجد جولة فيديو مفتوحة حالياً. تابع الإعلان عن الجولة القادمة.');
      const pid = await registerParticipant(fd, college.id);
      try {
        await jsonPost('competition_entries', { competition_id: round.id, participant_id: pid, college_id: college.id, title: String(fd.get('video_title')).trim(), description: desc || null, media_url: String(fd.get('video_url')).trim(), status: 'pending' });
      } catch (e) { if (e.status === 401 || e.status === 403) throw new Error('استقبال الفيديو يحتاج تفعيلاً من الإدارة (ملف SQL المرفق). تواصل معهم.'); throw e; }
    } else throw new Error('هذه المهمة غير مربوطة بقاعدة البيانات بعد.');
  }
  source.submitContribution = submitContribution;

  if (form) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      if (!connected || activeMission === 'water') return;
      if (Date.now() - lastSent < 20000) { setNotice('انتظر لحظات قبل إرسال مشاركة أخرى.', 'warn'); return; }
      const submitButton = $('.submit-mission', form);
      submitButton.disabled = true;
      submitButton.textContent = 'جارٍ إرسال المشاركة...';
      try {
        await submitContribution(new FormData(form));
        lastSent = Date.now();
        setNotice('وصلت مشاركتك بنجاح وهي بانتظار مراجعة الإدارة واعتمادها. شكراً لك!', 'ok');
        form.reset();
        extraFields.innerHTML = '';
      } catch (error) {
        console.warn('[submit]', error);
        setNotice(error && error.message && /[\u0600-\u06FF]/.test(error.message) ? error.message : 'تعذّر إرسال المشاركة حالياً. راجع الاتصال وحاول مرة أخرى.', 'warn');
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'إرسال المشاركة للإدارة';
      }
    });
  }

  if (reduced) document.documentElement.classList.add('reduce-motion');
})();
