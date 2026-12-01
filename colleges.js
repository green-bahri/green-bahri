/* Green Bahri Championship
   Data-first renderer: consumes the existing window.GB object when supplied.
   No fictional colleges, student names, scores, trees or mission points are created here.
*/
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const fmt = value => Number(value || 0).toLocaleString('en-US');
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const source = window.GB || {};
  const approved = item => String(item?.status || '').toLowerCase() === 'approved' || String(item?.status || '').toLowerCase() === 'documented';
  const collegeId = item => item.collegeId ?? item.college_id ?? item.college;
  const contributionRows = Array.isArray(source.contributions) ? source.contributions.filter(approved) : [];
  const treesSource = Array.isArray(source.trees) ? source.trees.filter(approved) : [];
  const collegesSource = Array.isArray(source.colleges) ? source.colleges : [];
  const missionSource = Array.isArray(source.missions) ? source.missions : (Array.isArray(source.tasks) ? source.tasks : []);
  const studentsSource = Array.isArray(source.students) ? source.students : [];

  const isContributionMode = contributionRows.length > 0 || Array.isArray(source.contributions);
  const getId = c => String(c.id ?? c.college_id ?? c.name);
  const nameById = new Map(collegesSource.map(c => [String(c.id), c.name]));
  const metrics = new Map();
  collegesSource.forEach(c => metrics.set(getId(c), {college:c, points:0, trees:0, students:new Set(), contributions:0}));

  // Approved records only. Deduplicate by stable record id to prevent double counting.
  const records = isContributionMode ? contributionRows : treesSource;
  const seen = new Set();
  records.forEach(record => {
    const key = record.id != null ? String(record.id) : null;
    if (key && seen.has(key)) return;
    if (key) seen.add(key);
    const id = String(collegeId(record) ?? '');
    if (!metrics.has(id)) return;
    const row = metrics.get(id);
    const treeCount = Number(record.treesPlanted ?? record.trees_planted ?? (isContributionMode ? 0 : 1)) || 0;
    row.trees += treeCount;
    row.contributions += 1;
    const people = Number(record.studentsParticipated ?? record.students_participated ?? 0) || 0;
    row.studentsCount = (row.studentsCount || 0) + people;
    if (record.studentId || record.student_id) row.students.add(String(record.studentId ?? record.student_id));
    row.points += Number(record.points ?? record.score ?? 0) || 0;
  });

  const rows = [...metrics.values()].map(row => ({...row, studentsCount: Math.max(row.studentsCount || 0, row.students.size)}));
  rows.sort((a,b) => b.points-a.points || b.trees-a.trees || b.studentsCount-a.studentsCount || String(a.college.name).localeCompare(String(b.college.name),'ar'));
  const participating = rows.filter(r => r.contributions > 0);
  const totalTrees = rows.reduce((sum,r)=>sum+r.trees,0);
  const totalStudents = rows.reduce((sum,r)=>sum+r.studentsCount,0);
  const maxMissionPoints = missionSource.reduce((max,m)=>Math.max(max,Number(m.points ?? m.maxPoints ?? m.max_points ?? 0)||0),0);
  const maxPointTaskExists = missionSource.some(m => Number(m.points ?? m.maxPoints ?? m.max_points) === 50);

  // Stats
  const collegeStat = $('.stat-main .counter');
  if (collegeStat) collegeStat.dataset.chCount = '16'; // fixed competition configuration supplied by the project brief
  const studentStat = $$('.stats .counter')[1];
  if (studentStat) studentStat.dataset.chCount = fmt(totalStudents);
  const maxEl = $('#max-points');
  if (maxEl) maxEl.textContent = maxPointTaskExists ? fmt(50) : (maxMissionPoints ? fmt(maxMissionPoints) : '—');
  const caption = $('#points-caption');
  if (caption) caption.textContent = maxPointTaskExists ? 'أعلى قيمة معتمدة في إعدادات المهام' : 'لا توجد قيمة مؤكدة في إعدادات المهام';
  const status = $('#data-status');
  if (status) status.textContent = collegesSource.length ? `تم تحميل ${fmt(collegesSource.length)} كلية من بيانات المشروع؛ الإحصائيات تعتمد على السجلات المعتمدة.` : 'لم يتم العثور على بيانات الكليات في هذه النسخة؛ لن نعرض أسماء أو نتائج افتراضية.';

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
      return `<article class="pod-place ${rank===1?'first':rank===2?'second':'third'}"><div class="medal ${medals[rank]}"><span>${rank===1?'★':rank===2?'Ⅱ':'Ⅲ'}</span></div><small>المركز ${rank===1?'الأول':rank===2?'الثاني':'الثالث'}</small><b>${safe(r.college.name)}</b><p>${fmt(r.trees)} شجرة · ${fmt(r.studentsCount)} طالب</p><strong>${fmt(r.points)} نقطة</strong><div class="ch-pod-step">0${rank}</div></article>`;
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
  [totalTrees,totalStudents,participating.length].forEach((value,i)=>{if(impactCounters[i])impactCounters[i].dataset.chCount=fmt(value)});

  // Motion system: scroll reveal + counters + stagger; respect reduced motion.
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
  // Hero counters are visible without waiting for scroll.
  $$('.stats .counter').forEach(animateCounter);

  // Very subtle hero-tree parallax; disabled for reduced-motion preferences.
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

  // Mission submission flow. A real admin handoff is enabled only when the project
  // provides window.GB.submitContribution (for example, a Supabase-backed handler).
  const missionDetails = {
    plant: {title:'ازرع ووثّق', intro:'سجّل عدد الأشجار التي زرعتها وأرفق صور التوثيق.', fields:'<label>عدد الأشجار المزروعة<input name="trees_count" type="number" min="1" step="1" required placeholder="مثلاً: 3"></label><label>موقع الزراعة<input name="location" required placeholder="الموقع داخل الجامعة"></label><label>تاريخ الزراعة<input name="activity_date" type="date" required></label>'},
    water: {title:'إحياء مجرى المياه القديم', intro:'قدّم تفاصيل مشروع الإحياء وحدد أعضاء الفريق المشاركين.', fields:'<label>موقع العمل<input name="location" required placeholder="حدد موقع مجرى المياه"></label><label>تاريخ التنفيذ<input name="activity_date" type="date" required></label><label>طبيعة الأعمال المنفذة<textarea name="work_details" rows="3" required placeholder="تنظيف، إزالة مخلفات، إصلاح..."></textarea></label>'},
    camera: {title:'عدسة Green Bahri', intro:'أرسل صورك البيئية الأصلية مع وصف مكان وتاريخ التصوير.', fields:'<label>عدد الصور المرفقة<input name="photo_count" type="number" min="1" required placeholder="عدد الصور"></label><label>مكان التصوير<input name="location" required placeholder="أين التقطت الصور؟"></label><label>تاريخ التصوير<input name="activity_date" type="date" required></label>'},
    video: {title:'فيديو يصنع الوعي', intro:'قدّم الفيديو التوعوي وبياناته، وأرفق ملف الفيديو أو رابط المشاهدة.', fields:'<label>عنوان الفيديو<input name="video_title" required placeholder="عنوان العمل"></label><label>رابط الفيديو (إن وجد)<input name="video_url" type="url" placeholder="https://..."></label><label>تاريخ الإنتاج<input name="activity_date" type="date" required></label>'}
  };
  const modal = $('#submission-modal');
  const form = $('#mission-submission-form');
  const extraFields = $('#mission-extra-fields');
  const notice = $('#submission-notice');
  const collegeOptions = $('#gb-college-options');
  if (collegeOptions) {
    collegesSource.forEach(c => {
      const option=document.createElement('option');
      option.value=String(c.name ?? c.id);
      collegeOptions.appendChild(option);
    });
  }
  let activeMission = '';
  const openMission = key => {
    if (!modal || !form || !missionDetails[key]) return;
    activeMission=key;
    const detail=missionDetails[key];
    $('#submission-title').textContent=detail.title;
    $('#submission-intro').textContent=detail.intro;
    $('#form-mission-type').value=key;
    extraFields.innerHTML=detail.fields;
    notice.textContent = typeof source.submitContribution === 'function'
      ? 'بعد الإرسال ستصل المشاركة إلى الإدارة للمراجعة والاعتماد.'
      : 'النموذج جاهز لاستقبال البيانات، لكن إرسالها للإدارة يحتاج ربط قاعدة بيانات المشروع أولاً.';
    notice.classList.toggle('is-connected',typeof source.submitContribution === 'function');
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
      if(!form.reportValidity()) return;
      if(typeof source.submitContribution !== 'function'){
        notice.textContent='لم تُرسل المشاركة بعد: هذه النسخة لا تحتوي على إعداد اتصال بقاعدة البيانات أو نقطة استقبال الإدارة. أضيفي إعداد الإرسال في المشروع لتمكين الاستلام الفعلي.';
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
        await source.submitContribution(payload);
        notice.textContent='تم إرسال المشاركة بنجاح إلى الإدارة، وهي الآن بانتظار المراجعة والاعتماد.';
        notice.classList.add('is-connected');
        form.reset();
        extraFields.innerHTML='';
      }catch(error){
        notice.textContent='تعذّر إرسال المشاركة حالياً. راجع الاتصال وحاول مرة أخرى.';
        notice.classList.add('is-warning');
      }finally{
        submitButton.disabled=false;
        submitButton.textContent='إرسال المشاركة للإدارة';
      }
    });
  }

  if (reduced) document.documentElement.classList.add('reduce-motion');
})();
