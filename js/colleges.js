(async () => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const fmt = value => Number(value || 0).toLocaleString('en-US');
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const source = window.GB || {};
  const cfg = source.supabase || {};
  const approved = item => String(item?.status || '').toLowerCase() === 'approved' || String(item?.status || '').toLowerCase() === 'documented';
  let missionSource = [];
  const studentsSource = [];
  // لو النت بطيء ما تفضل الأقسام مخفية لحدي ما البيانات تصل
  setTimeout(() => document.querySelectorAll('.ch-reveal').forEach(el => el.classList.add('is-visible')), 2500);

  // ===== قراءة الكليات والترتيب من قاعدة البيانات =====
  let collegesSource = [], leaderboard = [], loadFailed = false;
  try {
    const [cols, lb] = await Promise.all([
      source.rest('colleges?select=id,name,sort_order,student_count&is_active=eq.true&order=sort_order.asc'),
      source.rest('college_leaderboard?select=college_id,name,points,trees_planted,wins,students').catch(e => { console.warn('[leaderboard]', e); return []; })
    ]);
    collegesSource = cols || [];
    leaderboard = lb || [];
  } catch (error) {
    console.warn('[colleges]', error);
    loadFailed = true;
  }
  try {
    const rules = await source.rest('point_rules?select=action_type,points,is_active&is_active=eq.true');
    const pts = a => Number((rules.find(r => r.action_type === a) || {}).points);
    missionSource = [
      {key: 'plant', points: pts('tree_planted')},
      {key: 'water', points: pts('water_service')},
      {key: 'camera', points: pts('competition_win')},
      {key: 'video', points: pts('competition_win')}
    ].filter(m => m.points > 0);
  } catch (error) { console.warn('[point_rules]', error); }
  const nameById = new Map(collegesSource.map(c => [String(c.id), c.name]));
  const lbById = new Map(leaderboard.map(r => [String(r.college_id), r]));

  const rows = collegesSource.map(c => {
    const r = lbById.get(String(c.id)) || {};
    const points = Number(r.points) || 0, trees = Number(r.trees_planted) || 0, studentsCount = Number(r.students) || 0;
    return {college: c, points, trees, studentsCount, contributions: (points || trees || studentsCount) ? 1 : 0};
  });
  rows.sort((a,b) => b.points-a.points || b.trees-a.trees || b.studentsCount-a.studentsCount || String(a.college.name).localeCompare(String(b.college.name),'ar'));
  const participating = rows.filter(r => r.contributions > 0);
  const totalTrees = rows.reduce((sum,r)=>sum+r.trees,0);
  const totalStudents = rows.reduce((sum,r)=>sum+r.studentsCount,0);
  const maxMissionPoints = missionSource.reduce((max,m)=>Math.max(max,Number(m.points)||0),0);
  const maxPointTaskExists = false;

  const collegeStat = $('.stat-main .counter');
  if (collegeStat && collegesSource.length) collegeStat.dataset.chCount = String(collegesSource.length);
  const collegeMark = $('.stat-main .stat-watermark');
  if (collegeMark && collegesSource.length) collegeMark.textContent = String(collegesSource.length);
  const studentStat = $$('.stats .counter')[1];
  if (studentStat) studentStat.dataset.chCount = fmt(totalStudents);
  const maxEl = $('#max-points');
  if (maxEl) maxEl.textContent = maxMissionPoints ? fmt(maxMissionPoints) : '—';
  const caption = $('#points-caption');
  if (caption) caption.textContent = maxMissionPoints ? 'أعلى قيمة معتمدة في قواعد النقاط' : 'لا توجد قيمة مؤكدة في إعدادات المهام';
  const status = $('#data-status');
  if (status) status.textContent = loadFailed ? 'تعذّر تحميل بيانات الكليات حالياً. تحقق من الاتصال وأعد تحميل الصفحة.' : `تم تحميل ${fmt(collegesSource.length)} كلية من قاعدة البيانات؛ النقاط تعتمد على المساهمات المعتمدة فقط.`;

  const missionAliases = {plant:['plant','planting','ازرع ووثق'],water:['water','channel','stream','مجرى'],camera:['camera','photo','photography','عدسة'],video:['video','awareness','فيديو']};
  const missionKey = m => String(m.id ?? m.slug ?? m.key ?? m.title ?? m.name ?? '').toLowerCase();
  $$('[data-task-points]').forEach(el => {
    const key = el.dataset.taskPoints;
    if (!/حسب إعدادات/.test(el.textContent)) return; // النص المعتمد (طالب/كلية) يبقى كما هو، والرقم من الداتابيز فقط لو النص الافتراضي
    const match = missionSource.find(m => missionAliases[key].some(alias => missionKey(m).includes(alias)));
    if (match) el.textContent = `${fmt(match.points ?? match.maxPoints ?? match.max_points ?? 0)} نقطة`;
  });

  const podium = $('#podium');
  if (participating.some(r => r.points > 0 || r.trees > 0)) {
    const podiumRows = [participating[1], participating[0], participating[2]];
    const medals = {1:'gold',2:'silver',3:'bronze'};
    podium.innerHTML = podiumRows.map((r,i) => {
      if (!r) return '';
      const rank = [2,1,3][i];
      return `<article class="pod-place ${rank===1?'first':rank===2?'second':'third'}"><div class="medal ${medals[rank]}"><span>${rank===1?'★':rank===2?'Ⅱ':'Ⅲ'}</span></div><small>المركز ${rank===1?'الأول':rank===2?'الثاني':'الثالث'}</small><b>${safe(r.college.name)}</b><p>${fmt(r.trees)} شجرة · ${fmt(r.studentsCount)} طالب</p><strong>${fmt(r.points)} نقطة</strong><div class="ch-pod-step">0${rank}</div></article>`;
    }).join('');
  }

  const ranking = $('#ranking');
  // الترتيب يعرض كل الكليات؛ المشاركة فوق، والباقي بدون رقم مركز
  if (ranking && rows.length) {
    ranking.innerHTML = rows.map((r,index) => {
      const rank = index+1;
      const statusText = r.contributions ? 'لديها مساهمة معتمدة' : 'لم تشارك بعد';
      const competition = r.college.is_competing === false || r.college.isCompeting === false ? 'خارج المنافسة' : 'ضمن المنافسة';
      return `<article class="rank-row"><span class="rank-no">${r.contributions ? fmt(rank) : '—'}</span><div class="rank-info"><div class="rank-title"><b>${safe(r.college.name)}</b><span class="competition-state">${competition}</span></div><div class="rank-details"><span>${fmt(r.points)} نقطة</span><span>${fmt(r.trees)} شجرة</span><span>${fmt(r.studentsCount)} طالب</span><span class="participation ${r.contributions?'has-contribution':''}">${statusText}</span></div></div><span class="rank-state">${r.contributions?'●':'○'}</span></article>`;
    }).join('');
  }

  // أول 5 كليات بس، والباقي بزر «عرض المزيد»
  if (ranking && rows.length > 5) {
    const extra = Array.from(ranking.children).slice(5);
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'ranking-more';
    let open = false;
    const paint = () => {
      extra.forEach(el => { el.style.display = open ? '' : 'none'; });
      more.textContent = open ? 'عرض أقل' : `عرض المزيد (${extra.length})`;
      more.setAttribute('aria-expanded', String(open));
    };
    more.addEventListener('click', () => {
      open = !open;
      paint();
      if (!open) ranking.scrollIntoView({block: 'nearest'});
    });
    paint();
    ranking.after(more);
  }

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

  const impactCounters = $$('.impact-metrics .counter');
  [totalTrees,totalStudents,participating.length].forEach((value,i)=>{if(impactCounters[i])impactCounters[i].dataset.chCount=fmt(value)});

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animateCounter = el => {
    const target = Number(String(el.dataset.chCount || '0').replace(/,/g,'')) || 0;
    if (reduced || target === 0) { el.textContent = fmt(target); return; }
    const start = performance.now(), duration = 1250;
    const tick = now => { const p=Math.min(1,(now-start)/duration); const eased=1-Math.pow(1-p,3); el.textContent=fmt(Math.round(target*eased)); if(p<1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  const reveal = el => { el.classList.add('is-visible'); $$('.counter',el).forEach(animateCounter); };
  const revealEls = $$('.ch-reveal');
  if ('IntersectionObserver' in window && !reduced) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting){reveal(entry.target);observer.unobserve(entry.target);}}),{threshold:.12});
    revealEls.forEach(el=>observer.observe(el));
  } else revealEls.forEach(reveal);
  $$('.stats .counter').forEach(animateCounter);

  const hero = $('.ch-hero');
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

  // تتبّع المؤشر على بطاقات المهام (لمعة تتبع الماوس)
  if (!reduced) {
    $$('.mission').forEach(c => c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));
  }

  // نافذة صغيرة للنقاط داخل بطاقة المهمة (علامة ⓘ)
  const closePops = except => $$('.pt-pop').forEach(pop => { if (pop !== except && !pop.hidden) { pop.hidden = true; const b = pop.previousElementSibling; if (b) b.setAttribute('aria-expanded', 'false'); } });
  const anyPopOpen = () => $$('.pt-pop').some(p => !p.hidden);
  $$('[data-pt-toggle]').forEach(btn => {
    const pop = btn.nextElementSibling;
    const card = btn.closest('.mission');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = pop.hidden;
      closePops(pop);
      pop.hidden = !willOpen;
      btn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen) { // يظهر فوق زر النقاط مباشرة
        const bodyTop = btn.closest('.mission-body').offsetTop;
        pop.style.bottom = (card.offsetHeight - (bodyTop + btn.offsetTop) + 8) + 'px';
      }
    });
    btn.addEventListener('keydown', e => e.stopPropagation());
    pop.addEventListener('click', e => e.stopPropagation());
    // لو النافذة مفتوحة، الضغط على البطاقة يقفلها فقط ولا يفتح البطاقة
    card.addEventListener('click', e => { if (anyPopOpen() && !e.target.closest('.pt-info, .pt-pop')) { e.stopImmediatePropagation(); closePops(null); } }, true);
  });
  document.addEventListener('click', () => closePops(null));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePops(null); });

  const awardsModal = $('#awards-modal');
  const awardsTrigger = $('#open-awards');
  const setAwards = open => { if (!awardsModal) return; awardsModal.hidden = !open; document.body.classList.toggle('points-open', open); if (!open && awardsTrigger) awardsTrigger.focus(); };
  if (awardsTrigger) awardsTrigger.addEventListener('click', () => setAwards(true));
  $$('[data-close-awards]').forEach(el => el.addEventListener('click', () => setAwards(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && awardsModal && !awardsModal.hidden) setAwards(false); });

  // ===== إرسال المشاركات إلى قاعدة البيانات (كلها بحالة pending بانتظار الإدارة) =====
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random()*16|0; return (c === 'x' ? r : (r&3|8)).toString(16); });
  const authHeaders = {apikey: cfg.key || '', Authorization: 'Bearer ' + (cfg.key || '')};
  const JSON_HEADERS = {'Content-Type': 'application/json', Prefer: 'return=minimal'};
  async function call(path, options) {
    if (!cfg.url || !cfg.key) throw new Error('إعدادات قاعدة البيانات غير مكتملة.');
    const res = await fetch(cfg.url + '/rest/v1/' + path, {...options, headers: {...authHeaders, ...((options && options.headers) || {})}});
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).message || ''; } catch (_) {}
      throw new Error(detail || 'تعذّر الاتصال بقاعدة البيانات (' + res.status + ').');
    }
    const text = res.status === 204 ? '' : await res.text();
    return text ? JSON.parse(text) : null;
  }
  const insertRow = (table, row) => call(table, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(row)});

  const compressImage = file => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1800 / Math.max(img.width, img.height));
      const w = Math.round(img.width * k), h = Math.round(img.height * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      cv.toBlob(blob => { URL.revokeObjectURL(url); blob ? resolve({blob, width: w, height: h}) : reject(new Error('تعذّرت معالجة الصورة.')); }, 'image/jpeg', 0.86);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('أحد الملفات ليس صورة صالحة.')); };
    img.src = url;
  });
  async function uploadPhoto(file) {
    const image = await compressImage(file);
    const path = 'pending/' + uuid() + '.jpg';
    const res = await fetch(cfg.url + '/storage/v1/object/gallery-photos/' + path.split('/').map(encodeURIComponent).join('/'), {
      method: 'POST', headers: {...authHeaders, 'Content-Type': 'image/jpeg', 'x-upsert': 'false'}, body: image.blob
    });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).message || ''; } catch (_) {}
      throw new Error(detail || 'تعذّر رفع الصورة.');
    }
    return {path, width: image.width, height: image.height};
  }
  async function savePhotoRow(file, ctx, category) {
    const up = await uploadPhoto(file), id = uuid();
    await insertRow('gallery_photos', {
      id, storage_path: up.path, title: ctx.title, alt_text: ctx.title, category,
      photographer_name: null, college_id: ctx.collegeId, participant_id: ctx.participantId,
      source: 'submission', status: 'pending', consent_confirmed: true,
      width: up.width, height: up.height, taken_on: ctx.date || null, description: ctx.description || null
    });
    return {id, path: up.path};
  }
  // إدخال مباشر في participants (نفس طريقة صفحة المعرض) لأن دالة upsert_participant بترفض الإرسال بدون رقم هاتف
  async function ensureParticipant(name, collegeId) {
    const id = uuid();
    await insertRow('participants', {id, full_name: name, college_id: collegeId, public_name_ok: false});
    return id;
  }
  async function openCompetition(series) {
    const list = await call('competitions?select=id,title,status,starts_at,ends_at&series=eq.' + series + '&is_published=eq.true&order=sort_order.asc,created_at.desc&limit=20');
    const now = Date.now();
    const open = (list || []).filter(c => !['draft','hidden','closed','ended','finished'].includes(String(c.status).toLowerCase())
      && (!c.starts_at || new Date(c.starts_at).getTime() <= now) && (!c.ends_at || new Date(c.ends_at).getTime() >= now));
    return open.find(c => c.starts_at || c.ends_at) || open[0] || null;
  }
  const submitContribution = async payload => {
    const type = payload.get('mission_type');
    const name = String(payload.get('student_name') || '').trim();
    const collegeName = String(payload.get('college') || '').trim();
    const college = collegesSource.find(c => String(c.name).trim() === collegeName);
    if (!college) throw new Error('اختر اسم الكلية من القائمة المقترحة.');
    if (name.length < 2) throw new Error('اكتب اسمك بصورة صحيحة.');
    const date = payload.get('activity_date') || null;
    const location = String(payload.get('location') || '').trim();
    const team = String(payload.get('team_members') || '').trim();
    const baseDesc = String(payload.get('description') || '').trim();
    const files = payload.getAll('evidence').filter(f => f && f.size && /^image\//.test(f.type)).slice(0, 5);
    const needImages = type === 'video' ? 0 : (type === 'water' ? 2 : 1);
    if (files.length < needImages) throw new Error(type === 'water' ? 'أرفق صورتين: «قبل» ثم «بعد» (صور فقط).' : 'أرفق صورة واحدة على الأقل (صور فقط).');

    if (type === 'video') {
      const videoUrl = String(payload.get('video_url') || '').trim();
      if (!/^https?:\/\//i.test(videoUrl)) throw new Error('الصق رابط الفيديو (يبدأ بـ https://).');
      const contest = await openCompetition('video');
      if (!contest) throw new Error('لا توجد جولة فيديو مفتوحة حالياً.');
      const participantId = await ensureParticipant(name, college.id);
      await insertRow('competition_entries', {
        competition_id: contest.id, participant_id: participantId, college_id: college.id,
        title: String(payload.get('video_title') || '').trim() || null,
        description: [baseDesc, team && ('الفريق: ' + team)].filter(Boolean).join(' — ') || null,
        photo_id: null, status: 'pending', media_url: videoUrl
      });
      return;
    }

    if (type === 'plant') { const n = Math.floor(Number(payload.get('trees_count')) || 1); if (n < 1 || n > 30) throw new Error('عدد الأشجار يجب أن يكون بين 1 و30 في كل مشاركة.'); }
    if (type === 'camera' && !(await openCompetition('lens'))) throw new Error('مسابقة الصورة غير مفتوحة حالياً.');
    const participantId = await ensureParticipant(name, college.id);
    const ctx = {collegeId: college.id, participantId, date, description: baseDesc};

    if (type === 'plant') {
      ctx.title = 'ازرع ووثّق';
      const photos = [];
      for (const f of files) photos.push(await savePhotoRow(f, ctx, 'مساهمات الطلاب'));
      const count = Math.floor(Number(payload.get('trees_count')) || 1);
      if (count < 1 || count > 30) throw new Error('عدد الأشجار يجب أن يكون بين 1 و30 في كل مشاركة.');
      const contributionKind = String(payload.get('tree_contribution_kind') || 'planted');
      const kindLabel = contributionKind === 'provided' ? 'توفير شجرة للزراعة' : 'زراعة شجرة';
      const note = [kindLabel, location && ('الموقع: ' + location), team && ('الفريق: ' + team), baseDesc].filter(Boolean).join(' | ');
      await insertRow('planting_submissions', Array.from({length: count}, (_, i) => ({
        id: uuid(), participant_id: participantId, college_id: college.id, planted_on: date,
        photo_id: photos[0].id, status: 'pending',
        admin_note: note + ' | شجرة ' + (i + 1) + ' من ' + count
      })));
      return;
    }

    if (type === 'camera') {
      ctx.title = location ? 'عدسة — ' + location : 'عدسة Green Bahri';
      const contest = await openCompetition('lens');
      if (!contest) throw new Error('مسابقة الصورة غير مفتوحة حالياً.');
      const photo = await savePhotoRow(files[0], ctx, 'مسابقة التصوير');
      await insertRow('competition_entries', {
        competition_id: contest.id, participant_id: participantId, college_id: college.id,
        title: ctx.title, description: baseDesc || null, photo_id: photo.id, status: 'pending',
        media_url: cfg.url + '/storage/v1/object/public/gallery-photos/' + photo.path.split('/').map(encodeURIComponent).join('/')
      });
      return;
    }

    if (type === 'water') {
      ctx.title = 'إحياء مجرى المياه';
      const before = await savePhotoRow(files[0], ctx, 'إحياء المجرى');
      const after = await savePhotoRow(files[files.length - 1], ctx, 'إحياء المجرى');
      await insertRow('service_submissions', {
        id: uuid(), participant_id: participantId, college_id: college.id, service_type: 'water',
        place_text: location || null, done_on: date,
        before_photo_id: before.id, after_photo_id: after.id,
        notes: [String(payload.get('work_details') || '').trim(), team && ('الفريق: ' + team), baseDesc].filter(Boolean).join(' | ') || null,
        status: 'pending'
      });
      return;
    }
    throw new Error('نوع المهمة غير معروف.');
  };

  const missionDetails = {
    plant: {title:'ازرع ووثّق', intro:'ازرع شجرة أو ساهم بتوفير شجرة للزراعة، ثم أرفق صورة الإثبات.', fields:'<label>نوع المساهمة<select name="tree_contribution_kind" required><option value="planted">زرعت الشجرة بنفسي</option><option value="provided">وفّرت شجرة للزراعة</option></select></label><label>عدد الأشجار<input name="trees_count" type="number" min="1" max="30" step="1" required value="1"></label><label>موقع الزراعة أو التسليم<input name="location" required placeholder="الموقع داخل الجامعة"></label><label>تاريخ الزراعة أو التوفير<input name="activity_date" type="date" required></label>'},
    water: {title:'إحياء مجرى المياه القديم', intro:'حدد موقع العمل وطبيعة الأعمال المنفذة، وأرفق صورة «قبل» ثم صورة «بعد».', fields:'<label>موقع العمل<input name="location" required placeholder="حدد موقع مجرى المياه"></label><label>تاريخ التنفيذ<input name="activity_date" type="date" required></label><label>طبيعة الأعمال المنفذة<textarea name="work_details" rows="3" required placeholder="تنظيف، إزالة مخلفات، إصلاح..."></textarea></label>'},
    camera: {title:'عدسة Green Bahri', intro:'مسابقة لاختيار صورة بيئية واحدة فائزة بين كليات الجامعة. أرسل صورة واحدة فقط.', fields:'<label>مكان التصوير<input name="location" required placeholder="أين التقطت الصورة؟"></label><label>تاريخ التصوير<input name="activity_date" type="date" required></label>'},
    video: {title:'فيديو يصنع الوعي', intro:'مسابقة لاختيار فيديو توعوي واحد فائز بين كليات الجامعة. أرسل رابط الفيديو.', fields:'<label>عنوان الفيديو<input name="video_title" required placeholder="عنوان العمل"></label><label>رابط الفيديو<input name="video_url" type="url" required placeholder="https://..."></label><label>تاريخ الإنتاج<input name="activity_date" type="date" required></label>'}
  };
  const modal = $('#submission-modal');
  const form = $('#mission-submission-form');
  const extraFields = $('#mission-extra-fields');
  const notice = $('#submission-notice');
  const collegeOptions = $('#gb-college-select');
  if (collegeOptions) {
    collegesSource.forEach(c => {
      const option=document.createElement('option');
      option.value=String(c.name ?? c.id);
      option.textContent=option.value;
      collegeOptions.appendChild(option);
    });
  }
  // ===== التحقق من النموذج: رسالة عربية واضحة بجانب الحقل الناقص (بدل فقاعة المتصفح اللي ما بتظهر في بعض الأجهزة) =====
  const FIELD_MESSAGES = {
    student_name: 'اكتب اسمك الكامل.',
    college: 'اختر كليتك من القائمة.',
    trees_count: 'اكتب عدد الأشجار التي زرعتها.',
    location: 'اكتب الموقع.',
    activity_date: 'اختر التاريخ.',
    work_details: 'اكتب طبيعة الأعمال المنفذة.',
    photo_count: 'اكتب عدد الصور المرفقة.',
    video_title: 'اكتب عنوان الفيديو.',
    video_url: 'الصق رابط الفيديو (يبدأ بـ https://).',
    description: 'اكتب وصف الإنجاز.',
    evidence: 'أرفق صور الإثبات (صور فقط).',
    accuracy_confirmed: 'لازم تؤكد صحة المعلومات قبل الإرسال.'
  };
  const clearFieldErrors = () => {
    $$('.field-msg', form).forEach(el => el.remove());
    $$('.field-error', form).forEach(el => el.classList.remove('field-error'));
  };
  const showFieldError = (el, text) => {
    clearFieldErrors();
    el.classList.add('field-error');
    const holder = el.closest('label') || el.parentElement;
    const msg = document.createElement('em');
    msg.className = 'field-msg';
    msg.setAttribute('role', 'alert');
    msg.textContent = text;
    holder.appendChild(msg);
    notice.textContent = text;
    notice.classList.remove('is-connected');
    notice.classList.add('is-warning');
    try { el.scrollIntoView({block: 'center', behavior: reduced ? 'auto' : 'smooth'}); } catch (_) {}
    try { el.focus({preventScroll: true}); } catch (_) {}
  };
  // يرجع true لو كل شيء تمام، وإلا يظهر أول خطأ ويرجع false
  const validateForm = () => {
    const fields = $$('input[name], textarea[name], select[name]', form).filter(el => {
      if (el.type === 'hidden' || el.disabled) return false;
      const label = el.closest('label');
      return !(label && label.hidden);
    });
    for (const el of fields) {
      const value = (el.type === 'file' || el.type === 'checkbox') ? '' : String(el.value || '').trim();
      const base = FIELD_MESSAGES[el.name] || 'عبّي هذا الحقل.';
      if (el.required) {
        if (el.type === 'checkbox' && !el.checked) return showFieldError(el, base), false;
        if (el.type === 'file' && !(el.files && el.files.length)) return showFieldError(el, base), false;
        if (el.type !== 'checkbox' && el.type !== 'file' && !value) return showFieldError(el, base), false;
      }
      if (el.type === 'number' && value) {
        const n = Number(value);
        if (!Number.isFinite(n) || (el.min !== '' && n < Number(el.min))) return showFieldError(el, 'اكتب رقماً صحيحاً (' + el.min + ' أو أكثر).'), false;
      }
      if (el.type === 'url' && value && !/^https?:\/\/\S+$/i.test(value)) return showFieldError(el, 'الرابط غير صحيح، لازم يبدأ بـ https://'), false;
    }
    return true;
  };
  // يحوّل أخطاء الشبكة/الخادم لرسالة عربية مفهومة (والتفاصيل التقنية تبقى في الـconsole)
  const friendlyError = error => {
    const m = String((error && error.message) || '');
    if (error instanceof TypeError || /failed to fetch|networkerror|load failed|network request/i.test(m)) return 'تعذّر الاتصال بالإنترنت أو بالخادم. تأكد من الشبكة وحاول مرة أخرى.';
    if (/\((401|403)\)|row-level security|permission denied|not authorized|jwt/i.test(m)) return 'ما عندك صلاحية لإرسال هذه المشاركة حالياً. تواصل مع إدارة المبادرة.';
    if (/\(413\)|too large|payload|entity/i.test(m)) return 'حجم الصور كبير. قلّل عدد الصور أو حجمها وحاول مرة أخرى.';
    if (/\(5\d\d\)/.test(m)) return 'في مشكلة مؤقتة في الخادم. حاول مرة أخرى بعد قليل.';
    if (/[؀-ۿ]/.test(m)) return m;
    return 'حصل خطأ غير متوقع أثناء الإرسال. حاول مرة أخرى، ولو تكرر أبلغ إدارة المبادرة.';
  };

  let activeMission = '';
  const openMission = key => {
    if (!modal || !form || !missionDetails[key]) return;
    activeMission=key;
    const detail=missionDetails[key];
    $('#submission-title').textContent=detail.title;
    $('#submission-intro').textContent=detail.intro;
    $('#form-mission-type').value=key;
    extraFields.innerHTML=detail.fields;
    const evidenceInput=form.querySelector('input[name="evidence"]');
    if(evidenceInput){
      evidenceInput.required = key !== 'video';
      evidenceInput.closest('label').hidden = key === 'video';
      evidenceInput.multiple = key === 'water' || key === 'plant';
      evidenceInput.accept = 'image/*';
      evidenceInput.closest('label').querySelector('small').textContent = key === 'water'
        ? 'صورتان فقط: «قبل» ثم «بعد».'
        : key === 'plant' ? 'أرفق صورة إثبات للشجرة أو الشتلة.' : 'أرفق صورة واحدة فقط للمسابقة.';
    }
    const dateField = extraFields.querySelector('input[name="activity_date"]');
    if(dateField){
      const today = new Date();
      dateField.value = [today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
    }
    notice.textContent = typeof submitContribution === 'function'
      ? 'بعد الإرسال ستصل المشاركة إلى الإدارة للمراجعة والاعتماد.'
      : 'النموذج جاهز لاستقبال البيانات، لكن إرسالها للإدارة يحتاج ربط قاعدة بيانات المشروع أولاً.';
    notice.classList.remove('is-warning');
    notice.classList.toggle('is-connected',typeof submitContribution === 'function');
    clearFieldErrors();
    modal.hidden=false;
    document.body.classList.add('modal-open');
    const first=form.querySelector('input[name="student_name"]');
    if(first) first.focus();
  };
  const closeMission = () => {
    if(!modal) return;
    modal.hidden=true;
    document.body.classList.remove('modal-open');
  };
  $$('[data-mission]').forEach(card => {
    card.addEventListener('click',()=>openMission(card.dataset.mission));
    card.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();openMission(card.dataset.mission);}
    });
  });
  $$('[data-close-modal]').forEach(el=>el.addEventListener('click',closeMission));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){if(pointsModal&&!pointsModal.hidden)closePoints();else if(modal&&!modal.hidden)closeMission();}});
  if(form){
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(!validateForm()) return;
      if(typeof submitContribution !== 'function'){
        notice.textContent='لم تُرسل المشاركة بعد: هذه النسخة لا تحتوي على إعداد اتصال بقاعدة البيانات أو نقطة استقبال الإدارة. أضيفي إعداد الإرسال في المشروع لتمكين الاستلام الفعلي.';
        notice.classList.remove('is-connected');
        notice.classList.add('is-warning');
        return;
      }
      const submitButton=$('.submit-mission',form);
      submitButton.disabled=true;
      submitButton.textContent='جارٍ إرسال المشاركة...';
      try{
        const payload=new FormData(form);
        payload.set('mission_type',activeMission);
        payload.set('status','pending');
        await submitContribution(payload);
        clearFieldErrors();
        notice.textContent='تم إرسال المشاركة بنجاح إلى الإدارة، وهي الآن بانتظار المراجعة والاعتماد. شكراً لك!';
        notice.classList.remove('is-warning');
        notice.classList.add('is-connected');
        form.reset();
        extraFields.innerHTML='';
        setTimeout(closeMission, 2800);
      }catch(error){
        console.error('[Green Bahri Submission Error]', error);
        const friendly = friendlyError(error), raw = String((error && error.message) || '');
        notice.textContent = 'ما تم الإرسال: ' + friendly + (raw && raw !== friendly ? ' [' + raw + ']' : '');
        notice.classList.remove('is-connected');
        notice.classList.add('is-warning');
        try { notice.scrollIntoView({block: 'center', behavior: reduced ? 'auto' : 'smooth'}); } catch (_) {}
      }finally{
        submitButton.disabled=false;
        submitButton.textContent='إرسال المشاركة للإدارة';
      }
    });
  }

  if (reduced) document.documentElement.classList.add('reduce-motion');
})();
