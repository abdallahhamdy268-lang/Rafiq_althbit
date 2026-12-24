// ================= ONBOARDING =================
function saveObDraft() {
  try {
    const nameEl = document.getElementById('obName');
    if (nameEl) obDraft.name = nameEl.value;
    localStorage.setItem(OB_DRAFT_KEY, JSON.stringify(obDraft));
  } catch (e) { console.warn('saveObDraft error:', e); }
}

function loadObDraft() {
  try {
    const raw = localStorage.getItem(OB_DRAFT_KEY);
    if (raw) { obDraft = { ...obDraft, ...JSON.parse(raw) }; return true; }
  } catch (e) { console.warn('loadObDraft error:', e); }
  return false;
}

function openOnboarding(isEditing = false) {
  obDraft.isEditing = isEditing;
  obShowRevStartPicker = false;
  surahSearchQuery = '';
  if (isEditing && state.profile) {
    obDraft = { ...obDraft, ...JSON.parse(JSON.stringify(state.profile)), step: 1, isEditing: true, remEnabled: state.reminders.length > 0 };
    document.getElementById('obName').value = state.profile.name || '';
  } else {
    loadObDraft();
    document.getElementById('obName').value = obDraft.name || '';
  }
  document.getElementById('obDailyMin').value = obDraft.dailyMin || 45;
  document.getElementById('obTimeVal').textContent = (obDraft.dailyMin || 45) + ' دقيقة';
  document.getElementById('obPagesStepVal').textContent = `${formatNum(obDraft.pagesPerSession || 1)} وجه`;
  const closeBtn = document.getElementById('obCloseBtn');
  if (closeBtn) closeBtn.style.display = state.onboarded ? 'inline-flex' : 'none';

  const legacyKey = findLegacyStorageKey();
  const migBanner = document.getElementById('obMigrationBanner');
  migBanner.innerHTML = (!isEditing && legacyKey) ? `
    <div class="alert-banner">
      <div><strong>تم العثور على بياناتك المحفوظة من نسخة سابقة</strong> يمكنك استيراد تقدمك وسجل تسميعك مباشرة دون فقدان أي بيانات.</div>
      <button type="button" class="btn btn-gold btn-sm" onclick="importLegacyFromStorage()">استيراد والمتابعة الآن</button>
    </div>` : '';

  renderObStep2(); renderObStep3(); renderObStep4();
  obNext(obDraft.step || 1);
  document.getElementById('onboardingOverlay').classList.add('active');
}

function closeOnboardingSafely() {
  if (state.onboarded) document.getElementById('onboardingOverlay').classList.remove('active');
  else skipOnboardingQuick();
}

function skipOnboardingQuick() {
  obDraft.name = (document.getElementById('obName').value || '').trim() || 'حافظ القرآن';
  obDraft.mode = 'beginner';
  obDraft.level = 'beginner';
  obDraft.beginnerDir = 'from_nas';
  obDraft.dailyMin = 30;
  obDraft.studyStyle = 'solo';
  obDraft.pagesPerSession = 0.5;
  obDraft.remEnabled = false;
  completeOnboardingSave(true);
}

function stepObPages(delta) {
  const next = Math.max(0.25, Math.min(5, Number(((obDraft.pagesPerSession || 1) + delta).toFixed(2))));
  obDraft.pagesPerSession = next;
  document.getElementById('obPagesStepVal').textContent = `${formatNum(next)} وجه`;
  saveObDraft();
}

function renderObStep2() {
  const modes = [
    { id: 'from_nas', title: 'بدأت الحفظ من الناس إلى البقرة (تصاعدياً)', sub: 'تحدد السورة التي تحفظ فيها الآن، وتختار بداية مراجعة القديم بحرية' },
    { id: 'from_baqarah', title: 'بدأت الحفظ من البقرة إلى الناس (تنازلياً)', sub: 'تحدد السورة التي تحفظ فيها الآن، وتختار بداية مراجعة القديم بحرية' },
    { id: 'beginner', title: 'لم أحفظ شيئاً بعد (بداية من الصفر)', sub: 'نرشّح لك البداية من الناس للبقرة بوضع مبسّط وهادئ' },
    { id: 'khatim', title: 'خاتم للقرآن الكريم (٣٠ جزءاً) — مراجعة وتثبيت', sub: 'يُخفي الحفظ الجديد ويركّز على دورة الختم (٣٠ / ٦٠ / ٩٠ يوماً)' },
    { id: 'scattered', title: 'حافظ سوراً متفرقة من المصحف', sub: 'تختار السور التي حفظتها فعلاً، ثم تقرر طريقة المتابعة' }
  ];
  document.getElementById('obModeOptions').innerHTML = modes.map((m) => `
    <button type="button" class="choice-card ${obDraft.mode === m.id ? 'selected' : ''}" onclick="selectObMode('${m.id}')">
      <span class="choice-radio"></span>
      <span><strong style="display:block; font-size:0.88rem;">${m.title}</strong><small style="color:var(--text-muted); font-size:0.78rem;">${m.sub}</small></span>
    </button>
  `).join('');
}

function selectObMode(modeId) {
  obDraft.mode = modeId;
  obDraft.level = modeId === 'khatim' ? 'hafidh' : (modeId === 'beginner' ? 'beginner' : 'intermediate');
  surahSearchQuery = '';
  if (modeId === 'from_nas' && (!obDraft.stopSurahNum || obDraft.stopSurahNum < 1)) obDraft.stopSurahNum = 78;
  if (modeId === 'from_baqarah' && (!obDraft.stopSurahNum || obDraft.stopSurahNum > 114)) obDraft.stopSurahNum = 2;
  obDraft.revStartMode = 'auto';
  saveObDraft();
  renderObStep2(); renderObStep3(); renderObStep4();
}

function renderObStep3() {
  const dyn = document.getElementById('obStep3Dynamic');
  const revStartSec = document.getElementById('obRevStartSection');
  const titleEl = document.getElementById('obStep3Title');
  const stabSec = document.getElementById('obStabilitySection');
  revStartSec.innerHTML = '';

  if (obDraft.mode === 'from_nas' || obDraft.mode === 'from_baqarah') {
    titleEl.textContent = '٣. عند أي سورة تقف حالياً؟';
    stabSec.style.display = 'block';
    const ordered = obDraft.mode === 'from_nas' ? [...SURAHS_DB].reverse() : [...SURAHS_DB];
    const q = surahSearchQuery.trim();
    const filtered = q ? ordered.filter((s) => s.name.includes(q) || String(s.num) === q) : ordered;
    const summary = summarizeDiagnostic(obDraft);
    const stopSurah = getSurahByNum(obDraft.stopSurahNum) || ordered[0];

    dyn.innerHTML = `
      <label class="field-label">اختر السورة التي تقف عندها (من ١١٤ سورة):</label>
      <div class="surah-picker-box">
        <input type="text" placeholder="ابحث باسم السورة أو رقمها..." value="${escapeAttr(surahSearchQuery)}" oninput="surahSearchQuery=this.value; renderObStep3();" />
        <div class="surah-picker-grid">
          ${filtered.map((s) => `<button type="button" class="surah-pick-item ${obDraft.stopSurahNum === s.num ? 'selected' : ''}" onclick="obDraft.stopSurahNum=${s.num}; saveObDraft(); renderObStep3();"><span>${s.num}. ${s.name}</span><small>${formatNum(s.pages)} وجه</small></button>`).join('')}
        </div>
      </div>
      <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
        <button type="button" class="btn btn-sm ${!obDraft.stopSurahCompleted ? 'btn-gold' : 'btn-ghost'}" onclick="obDraft.stopSurahCompleted=false; saveObDraft(); renderObStep3();">ما زلت أحفظ في سورة ${stopSurah.name}</button>
        <button type="button" class="btn btn-sm ${obDraft.stopSurahCompleted ? 'btn-gold' : 'btn-ghost'}" onclick="obDraft.stopSurahCompleted=true; saveObDraft(); renderObStep3();">أتممت سورة ${stopSurah.name} وسأبدأ بالتي بعدها</button>
      </div>
      <div class="calc-preview-card">
        <strong>الحساب الفعلي لموضعك:</strong>
        <div style="margin-top:4px;">
          • المحفوظ السابق: <strong>${summary.memCount} سورة</strong> (${summary.completedJuzCount} جزء مكتمل • <strong>${formatNum(summary.memPages)}</strong> وجه من ٦٠٤).<br/>
          • سورة الحفظ الجديد النشطة: <strong>${summary.nextSurah ? `سورة ${summary.nextSurah.name} (الجزء ${summary.nextSurah.juz})` : 'أتممت المصحف!'}</strong>
        </div>
      </div>`;

    if (summary.memCount > 0) {
      const memSet = getDiagnosedMemorizedSet(obDraft);
      const revJuzCandidates = JUZ_DB.filter((j) => getJuzSurahs(j.num).some((s) => memSet.has(s.num)));
      if (!revJuzCandidates.some((j) => j.num === obDraft.revStartJuz) && revJuzCandidates.length > 0) {
        obDraft.revStartJuz = obDraft.mode === 'from_nas' ? revJuzCandidates[revJuzCandidates.length - 1].num : revJuzCandidates[0].num;
      }
      revStartSec.innerHTML = `
        <button type="button" class="btn btn-ghost btn-sm btn-block" style="justify-content:space-between;" onclick="obShowRevStartPicker=!obShowRevStartPicker; renderObStep3();">
          <span>⚙️ تخصيص بداية مراجعة القديم (اختياري)</span>
          <span>${obShowRevStartPicker ? 'إخفاء ▲' : 'تخصيص ▼'}</span>
        </button>
        ${obShowRevStartPicker ? `
          <div style="margin-top:9px; padding:10px; border-radius:12px; background:var(--bg-surface); border:1px solid var(--border-subtle);">
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
              <button type="button" class="btn btn-sm ${obDraft.revStartMode === 'auto' || obDraft.revStartMode === 'from_nas' ? 'btn-gold' : 'btn-ghost'}" onclick="obDraft.revStartMode='from_nas'; saveObDraft(); renderObStep3();">من الناس ← البقرة</button>
              <button type="button" class="btn btn-sm ${obDraft.revStartMode === 'from_baqarah' ? 'btn-gold' : 'btn-ghost'}" onclick="obDraft.revStartMode='from_baqarah'; saveObDraft(); renderObStep3();">من البقرة ← الناس</button>
              <button type="button" class="btn btn-sm ${obDraft.revStartMode === 'custom_juz' ? 'btn-gold' : 'btn-ghost'}" onclick="obDraft.revStartMode='custom_juz'; saveObDraft(); renderObStep3();">جزء محدد (مثلاً من المنتصف)</button>
            </div>
            ${obDraft.revStartMode === 'custom_juz' ? `<select onchange="obDraft.revStartJuz=Number(this.value); saveObDraft();">${revJuzCandidates.map((j) => `<option value="${j.num}" ${obDraft.revStartJuz === j.num ? 'selected' : ''}>${j.title} — ${j.range}</option>`).join('')}</select>` : ''}
          </div>` : ''}`;
    }
  } else if (obDraft.mode === 'beginner') {
    titleEl.textContent = '٣. من أين تفضّل بداية رحلة الحفظ؟';
    stabSec.style.display = 'none';
    const bDirs = [
      { id: 'from_nas', title: 'من الناس إلى البقرة (موصى به للمبتدئين)', sub: 'بداية مشجعة بقصار السور وتدرّج مريح' },
      { id: 'from_baqarah', title: 'من البقرة إلى الناس', sub: 'بداية من أول المصحف (الفاتحة ثم البقرة)' }
    ];
    const startSurah = obDraft.beginnerDir === 'from_baqarah' ? 'الفاتحة ثم البقرة (الجزء ١)' : 'الناس ثم الفلق والإخلاص (الجزء ٣٠)';
    dyn.innerHTML = bDirs.map((d) => `
      <button type="button" class="choice-card ${obDraft.beginnerDir === d.id ? 'selected' : ''}" onclick="obDraft.beginnerDir='${d.id}'; saveObDraft(); renderObStep3();">
        <span class="choice-radio"></span>
        <span><strong style="display:block; font-size:0.88rem;">${d.title}</strong><small style="color:var(--text-muted); font-size:0.78rem;">${d.sub}</small></span>
      </button>
    `).join('') + `<div class="calc-preview-card"><strong>نقطة الانطلاق:</strong> ستبدأ خطة الحفظ الجديد من <strong>${startSurah}</strong>.</div>`;
  } else if (obDraft.mode === 'khatim') {
    titleEl.textContent = '٣. إعداد دورة مراجعة الـ ٣٠ جزءاً';
    stabSec.style.display = 'block';
    const kOpts = [
      { id: 'from_baqarah', title: 'من البقرة إلى الناس (الجزء ١ ← ٣٠)', sub: 'دورة مراجعة متسلسلة من أول المصحف' },
      { id: 'from_nas', title: 'من الناس إلى البقرة (الجزء ٣٠ ← ١)', sub: 'دورة مراجعة متسلسلة من آخر المصحف' },
      { id: 'specific_juz', title: 'أجزاء محددة أختارها بنفسي', sub: 'تبدأ بالأجزاء التي تحددها أولاً ثم تستكمل بقية المصحف' }
    ];
    let specHtml = '';
    if (obDraft.khatimStart === 'specific_juz') {
      specHtml = `<label class="field-label" style="margin-top:10px;">اختر الأجزاء التي تريد البدء بها (${obDraft.khatimSpecificJuz.length} أجزاء):</label>
        <div class="juz-pick-grid">${JUZ_DB.map((j) => `<button type="button" class="juz-pick-chip ${obDraft.khatimSpecificJuz.includes(j.num) ? 'selected' : ''}" onclick="toggleKhatimJuz(${j.num})">ج ${j.num}</button>`).join('')}</div>`;
    }
    const cycleHtml = `
      <label class="field-label" style="margin-top:12px;">هدف إنهاء دورة المراجعة الكاملة (٦٠٤ وجهاً):</label>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${[30, 60, 90].map((days) => `<button type="button" class="btn btn-sm ${(obDraft.khatimCycleDays || 60) === days ? 'btn-gold' : 'btn-ghost'}" onclick="obDraft.khatimCycleDays=${days}; saveObDraft(); renderObStep3();">${days} يوماً (${Math.ceil(604 / days)} وجه/يوم)</button>`).join('')}
      </div>`;
    dyn.innerHTML = kOpts.map((k) => `
      <button type="button" class="choice-card ${obDraft.khatimStart === k.id ? 'selected' : ''}" onclick="obDraft.khatimStart='${k.id}'; saveObDraft(); renderObStep3();">
        <span class="choice-radio"></span>
        <span><strong style="display:block; font-size:0.88rem;">${k.title}</strong><small style="color:var(--text-muted); font-size:0.78rem;">${k.sub}</small></span>
      </button>
    `).join('') + specHtml + cycleHtml;
  } else if (obDraft.mode === 'scattered') {
    titleEl.textContent = '٣. اختر السور التي حفظتها فعلاً';
    stabSec.style.display = 'block';
    const q = surahSearchQuery.trim();
    const filtered = q ? SURAHS_DB.filter((s) => s.name.includes(q) || String(s.num) === q) : SURAHS_DB;
    const summary = summarizeDiagnostic(obDraft);
    const contOpts = [
      { id: 'keep_scattered', title: 'أواصل بشكل متفرّق بحرية', sub: 'أختار السورة الجديدة بنفسي في كل مرة' },
      { id: 'org_nas', title: 'أنتظم بترتيب من الناس إلى البقرة', sub: 'استكمال السور غير المحفوظة تصاعدياً' },
      { id: 'org_baqarah', title: 'أنتظم بترتيب من البقرة إلى الناس', sub: 'استكمال السور غير المحفوظة تنازلياً' }
    ];
    dyn.innerHTML = `
      <label class="field-label">حدّد السور التي حفظتها (من ١١٤ سورة):</label>
      <div class="surah-picker-box">
        <div style="display:flex; gap:6px;"><input type="text" placeholder="ابحث باسم السورة..." value="${escapeAttr(surahSearchQuery)}" oninput="surahSearchQuery=this.value; renderObStep3();" /><button type="button" class="btn btn-ghost btn-sm" onclick="obDraft.scatteredSurahs=[]; saveObDraft(); renderObStep3();">مسح</button></div>
        <div class="surah-picker-grid">${filtered.map((s) => { const sel = obDraft.scatteredSurahs.includes(s.num); return `<button type="button" class="surah-pick-item ${sel ? 'selected' : ''}" onclick="toggleScatteredSurah(${s.num})"><span>${sel ? '✓ ' : ''}${s.name}</span><small>${formatNum(s.pages)}</small></button>`; }).join('')}</div>
      </div>
      <div class="calc-preview-card"><strong>المحدد حالياً:</strong> ${summary.memCount} سورة بإجمالي <strong>${formatNum(summary.memPages)}</strong> وجهاً.</div>
      <label class="field-label" style="margin-top:12px;">كيف تفضّل المتابعة بعد ذلك؟</label>
      ${contOpts.map((c) => `<button type="button" class="choice-card ${obDraft.scatteredContinue === c.id ? 'selected' : ''}" onclick="obDraft.scatteredContinue='${c.id}'; saveObDraft(); renderObStep3();"><span class="choice-radio"></span><span><strong style="display:block; font-size:0.86rem;">${c.title}</strong><small style="color:var(--text-muted); font-size:0.78rem;">${c.sub}</small></span></button>`).join('')}`;
  }

  const stabs = [
    { id: 'weak', title: 'متفلت (يحتاج مراجعة وتنشيطاً)', sub: 'تبدأ الأجزاء المحفوظة بمسار المراجعة ثم تدخل صندوق التثبيت' },
    { id: 'medium', title: 'متوسط (أستحضره بالنظر السريع)', sub: 'يبدأ برصيد ٥٠٪ لتسريع إتمام المراجعة والدخول لصندوق التثبيت' },
    { id: 'solid', title: 'ثابت ومستقر (يحتاج دورة تثبيت فقط)', sub: 'تنتقل الأجزاء المكتملة مباشرةً لصندوق التثبيت بالتكرار المتباعد' }
  ];
  document.getElementById('obStabilityOptions').innerHTML = stabs.map((s) => `
    <button type="button" class="choice-card ${obDraft.stability === s.id ? 'selected' : ''}" onclick="obDraft.stability='${s.id}'; saveObDraft(); renderObStep3();">
      <span class="choice-radio"></span>
      <span><strong style="display:block; font-size:0.86rem;">${s.title}</strong><small style="color:var(--text-muted); font-size:0.78rem;">${s.sub}</small></span>
    </button>
  `).join('');
}

function toggleKhatimJuz(juzNum) {
  if (obDraft.khatimSpecificJuz.includes(juzNum)) {
    if (obDraft.khatimSpecificJuz.length > 1) obDraft.khatimSpecificJuz = obDraft.khatimSpecificJuz.filter((n) => n !== juzNum);
  } else {
    obDraft.khatimSpecificJuz.push(juzNum);
    obDraft.khatimSpecificJuz.sort((a, b) => a - b);
  }
  saveObDraft(); renderObStep3();
}

function toggleScatteredSurah(surahNum) {
  if (obDraft.scatteredSurahs.includes(surahNum)) obDraft.scatteredSurahs = obDraft.scatteredSurahs.filter((n) => n !== surahNum);
  else obDraft.scatteredSurahs.push(surahNum);
  saveObDraft(); renderObStep3();
}

function renderObStep4() {
  const styles = [
    { id: 'solo', title: 'حفظ ومراجعة ذاتية مرنة (دون أيام مقرأة ثابتة)', sub: 'توزّع جلساتك بحرية في أي وقت يناسبك خلال اليوم' },
    { id: 'maqraa', title: 'أتابع مع شيخ أو مقرأة بأيام محددة (اختياري)', sub: 'يُضبط التحضير والتسميع في جدولك حسب الأيام التي تختارها' }
  ];
  document.getElementById('obStudyStyleOptions').innerHTML = styles.map((st) => `
    <button type="button" class="choice-card ${obDraft.studyStyle === st.id ? 'selected' : ''}" onclick="obDraft.studyStyle='${st.id}'; saveObDraft(); renderObStep4();">
      <span class="choice-radio"></span>
      <span><strong style="display:block; font-size:0.87rem;">${st.title}</strong><small style="color:var(--text-muted); font-size:0.78rem;">${st.sub}</small></span>
    </button>
  `).join('');
  document.getElementById('obMaqraaDaysWrap').style.display = obDraft.studyStyle === 'maqraa' ? 'block' : 'none';
  document.getElementById('obPagesPerSessionWrap').style.display = obDraft.mode === 'khatim' ? 'none' : 'block';
  document.getElementById('obMaqraaDayChips').innerHTML = DAYS_META.map((d) => `<button type="button" class="day-chip ${obDraft.maqraaDays.includes(d.id) ? 'active' : ''}" onclick="toggleObMaqraaDay('${d.id}')">${d.name}</button>`).join('');
  document.getElementById('obRemToggleRow').classList.toggle('done', obDraft.remEnabled);
  document.getElementById('obRemCheck').textContent = obDraft.remEnabled ? '✓' : '';
  document.getElementById('obRemTimesWrap').style.display = obDraft.remEnabled ? 'block' : 'none';
}

function setObMin(m) {
  obDraft.dailyMin = m;
  document.getElementById('obDailyMin').value = m;
  document.getElementById('obTimeVal').textContent = m + ' دقيقة';
  saveObDraft();
}

function toggleObMaqraaDay(dayId) {
  if (obDraft.maqraaDays.includes(dayId)) {
    if (obDraft.maqraaDays.length > 1) obDraft.maqraaDays = obDraft.maqraaDays.filter((x) => x !== dayId);
  } else { obDraft.maqraaDays.push(dayId); }
  saveObDraft(); renderObStep4();
}

function toggleObReminders() { obDraft.remEnabled = !obDraft.remEnabled; saveObDraft(); renderObStep4(); }

function renderObStep5Preview() {
  const tempProfile = { ...obDraft, dailyMin: parseInt(document.getElementById('obDailyMin').value, 10) || 45 };
  const summary = summarizeDiagnostic(tempProfile);
  const built = buildPersonalizedPlan(tempProfile);
  const sched = buildLiveSchedule(tempProfile, built.juzList, built.activeRevJuzNum, built.activeNewSurahNum, null, { hasLinkingItems: false });
  const actRevObj = built.juzList.find((j) => j.num === built.activeRevJuzNum);
  const actNewObj = built.activeNewSurahNum ? getSurahByNum(built.activeNewSurahNum) : null;

  let khatimWarn = '';
  if (tempProfile.mode === 'khatim') {
    const reqPages = Math.ceil(604 / (tempProfile.khatimCycleDays || 60));
    const reqMin = reqPages * SR_CONFIG.minutesPerRevPageByLevel.hafidh;
    if (tempProfile.dailyMin < reqMin) {
      khatimWarn = `<div style="color:var(--warn); margin-top:6px;">تنبيه: إنهاء الختمة في ${tempProfile.khatimCycleDays} يوماً يتطلب ~${reqMin} دقيقة يومياً (${reqPages} أوجه)؛ يمكنك زيادة وقتك أو اختيار دورة ٩٠ يوماً.</div>`;
    }
  }

  document.getElementById('obPlanPreviewBox').innerHTML = `
    <div style="font-weight:800; color:var(--accent-hi); margin-bottom:6px;">ملخص خطتك الفعلية المحسوبة:</div>
    <div style="line-height:1.8;">
      ${tempProfile.mode === 'khatim'
        ? `• المسار: <strong>مراجعة وتثبيت ٣٠ جزءاً</strong> (هدف الدورة: ${tempProfile.khatimCycleDays || 60} يوماً).<br/>• بداية الدورة: <strong>${actRevObj ? actRevObj.title : 'الجزء ١'}</strong>.${khatimWarn}`
        : `• المحفوظ السابق: <strong>${summary.memCount} سورة</strong> (${formatNum(summary.memPages)} وجهاً من ٦٠٤).<br/>
           • سورة الحفظ الجديد النشطة: <strong>${actNewObj ? `سورة ${actNewObj.name} (الجزء ${actNewObj.juz})` : 'مكتمل'}</strong>.<br/>
           ${actRevObj ? `• الجزء النشط لبداية المراجعة: <strong>${actRevObj.title}</strong>.` : '• بداية تأسيسية صافية من الصفر.'}`
      }
      <br/>• مثال ليوم ${sched[0].name} في جدولك الحي: <strong>${escapeHtml(sched[0].main)}</strong>
    </div>`;
}

function obNext(step) {
  if (step === 4 && obDraft.mode === 'scattered' && obDraft.scatteredSurahs.length === 0) {
    showToast('اختر سورة واحدة على الأقل من قائمة السور التي حفظتها');
    return;
  }
  obDraft.step = step;
  saveObDraft();
  for (let i = 1; i <= 5; i++) document.getElementById('obStep' + i).classList.toggle('active', i === step);
  document.querySelectorAll('#obProgressDots .ob-dot').forEach((dot, idx) => dot.classList.toggle('done', idx < step));
  if (step === 3) renderObStep3();
  if (step === 4) renderObStep4();
  if (step === 5) { renderObStep4(); renderObStep5Preview(); }
  document.getElementById('onboardingOverlay').scrollTo({ top: 0, behavior: 'smooth' });
}

function handleFinishOnboardingClick() {
  if (obDraft.isEditing && state.onboarded) openModal('rebuildChoiceModal');
  else completeOnboardingSave(true);
}

function completeOnboardingSave(shouldRebuildJuz) {
  closeModal('rebuildChoiceModal');
  if (state.onboarded) saveAutoSnapshot(state, 'قبل تعديل الملف');

  const name = (document.getElementById('obName').value || '').trim() || obDraft.name || 'حافظ القرآن';
  const dailyMin = parseInt(document.getElementById('obDailyMin').value, 10) || obDraft.dailyMin || 45;
  const pagesPerSession = obDraft.pagesPerSession || 1;
  const level = obDraft.mode === 'khatim' ? 'hafidh' : (obDraft.mode === 'beginner' ? 'beginner' : 'intermediate');

  const newProfile = {
    name, theme: obDraft.theme,
    customColors: { ...(obDraft.customColors || { bg: '#00112B', accent: '#D0A151' }) },
    level, mode: obDraft.mode,
    stopSurahNum: obDraft.stopSurahNum, stopSurahCompleted: obDraft.stopSurahCompleted,
    beginnerDir: obDraft.beginnerDir, khatimStart: obDraft.khatimStart,
    khatimSpecificJuz: [...(obDraft.khatimSpecificJuz || [1, 2, 3])],
    khatimCycleDays: obDraft.khatimCycleDays || 60,
    scatteredSurahs: [...(obDraft.scatteredSurahs || [])],
    scatteredContinue: obDraft.scatteredContinue,
    revStartMode: obDraft.revStartMode || 'auto', revStartJuz: obDraft.revStartJuz || 30,
    stability: obDraft.mode === 'beginner' ? 'weak' : obDraft.stability,
    dailyMin, studyStyle: obDraft.studyStyle,
    maqraaDays: [...(obDraft.maqraaDays || ['mon', 'thu'])],
    pagesPerSession
  };

  state.profile = newProfile;
  state.onboarded = true;
  state.simpleMode = (newProfile.mode === 'beginner');
  state.solidSubTab = newProfile.mode === 'khatim' ? 'old' : 'new';
  state.calcDailyMin = dailyMin;
  state.calcNewPages = newProfile.mode === 'khatim' ? 0 : pagesPerSession;
  if (!state.lastBackupAt) state.lastBackupAt = todayStr();
  if (!state.weekStartedAt) state.weekStartedAt = todayStr();

  if (shouldRebuildJuz || state.juzList.length !== 30) {
    const built = buildPersonalizedPlan(newProfile, state.solidMeta);
    state.juzList = built.juzList;
    state.solidMeta = built.solidMeta;
    state.activeRevJuzNum = built.activeRevJuzNum;
    state.activeNewSurahNum = built.activeNewSurahNum;
    state.surahNewProgress = {};
    state.surahAyahProgress = {};
    state.mapFilter = newProfile.mode === 'beginner' ? 'new' : 'revision';
    state.schedule = buildLiveSchedule(newProfile, state.juzList, state.activeRevJuzNum, state.activeNewSurahNum, null, { hasLinkingItems: false });
  } else {
    syncPlanAndScheduleLive();
  }

  if (obDraft.remEnabled) {
    const tRev = document.getElementById('obRemRevTime').value || '09:00';
    const tSol = document.getElementById('obRemSolidTime').value || '20:00';
    state.reminders = [
      { id: 'r1', time: tRev, type: newProfile.mode === 'beginner' ? 'new' : 'revision', enabled: true, lastTriggeredDate: '', lastNotifiedDate: '' },
      { id: 'r2', time: tSol, type: 'solid', enabled: true, lastTriggeredDate: '', lastNotifiedDate: '' }
    ];
    requestNotifPermission(true);
  } else if (!obDraft.isEditing) {
    state.reminders = [];
  }

  try { localStorage.removeItem(OB_DRAFT_KEY); } catch (e) {}
  requestPersistentStorage();
  applyTheme(state.profile.theme, state.profile.customColors);
  saveState();
  document.getElementById('onboardingOverlay').classList.remove('active');
  document.getElementById('calcDailyMin').value = state.calcDailyMin;
  document.getElementById('calcNewPages').value = state.calcNewPages;
  renderAll();
  showToast(`أهلاً يا ${name}! خطتك وجدولك الحي جاهزان الآن ✓`);
}

// ================= STREAK WITH GRACE DAY =================
function touchStreak() {
  const t = todayStr();
  if (typeof triggerHaptic === 'function') triggerHaptic('tap');
  if (state.streak.lastDate === t) return;
  if (!state.streak.lastDate) { state.streak.count = 1; state.streak.lastDate = t; return; }
  const diff = diffDaysFromToday(t, state.streak.lastDate);
  if (diff <= 0) return;
  // حساب الأيام الفائتة غير المشمولة بوضع الإجازة / العذر
  const pausedSet = new Set(Array.isArray(state.pauseDays) ? state.pauseDays : []);
  let missedUnpaused = 0;
  for (let i = 1; i < diff; i++) {
    const dCheck = addDaysStr(state.streak.lastDate, i);
    if (!pausedSet.has(dCheck)) missedUnpaused++;
  }
  if (missedUnpaused === 0) {
    state.streak.count += 1;
  } else if (missedUnpaused === 1) {
    const lastGrace = state.streak.graceUsedDate;
    const graceDiff = lastGrace ? diffDaysFromToday(t, lastGrace) : 99;
    if (graceDiff >= SR_CONFIG.streakGraceWindowDays) {
      state.streak.count += 1;
      state.streak.graceUsedDate = t;
      showToast('تم تفعيل «يوم سماح» تلقائياً للحفاظ على سلسلة التزامك 🛡️');
    } else { state.streak.count = 1; }
  } else { state.streak.count = 1; }
  state.streak.lastDate = t;
}

// ================= ACCESSIBLE MODALS =================
function openModal(id) {
  lastFocusBeforeModal = document.activeElement;
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
  const firstFocus = el.querySelector('button, input, select, textarea');
  if (firstFocus) setTimeout(() => firstFocus.focus(), 30);
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
  if (lastFocusBeforeModal && typeof lastFocusBeforeModal.focus === 'function') {
    try { lastFocusBeforeModal.focus(); } catch (e) {}
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const openModals = document.querySelectorAll('.modal-backdrop.open');
  if (openModals.length > 0) { closeModal(openModals[openModals.length - 1].id); return; }
  const ob = document.getElementById('onboardingOverlay');
  if (ob && ob.classList.contains('active') && state.onboarded) closeOnboardingSafely();
});

// ================= GLOSSARY, SIMPLE MODE & QUICK FOCUS =================
function openGlossaryModal() {
  document.getElementById('glossaryList').innerHTML = GLOSSARY.map((g) => `
    <div class="log-item" style="flex-direction:column; gap:4px;">
      <strong style="color:var(--accent-hi); font-size:0.92rem;">${escapeHtml(g.term)}</strong>
      <div style="font-size:0.83rem; color:var(--text-main);">${escapeHtml(g.desc)}</div>
    </div>`).join('');
  openModal('glossaryModal');
}

function toggleSimpleMode() {
  state.simpleMode = !state.simpleMode;
  saveState();
  renderAll();
  showToast(state.simpleMode ? 'تم تفعيل الوضع المبسط (مهام اليوم والجدول والتثبيت فقط)' : 'تم تفعيل الوضع المتقدم (عرض كامل التبويبات والأدوات)');
}

function toggleProgressCard() {
  state.progressExpanded = !state.progressExpanded;
  saveState();
  renderProgressVisibility();
}

function renderProgressVisibility() {
  const body = document.getElementById('progressDetailsBody');
  const btn = document.getElementById('toggleProgressBtn');
  if (!body || !btn) return;
  body.style.display = state.progressExpanded ? 'block' : 'none';
  btn.textContent = state.progressExpanded ? 'إخفاء التفاصيل ▲' : 'عرض التفاصيل ▼';
}

function openQuickFocusModal(kind) {
  if (kind === 'new' && state.profile.mode === 'khatim') { showToast('أنت في وضع الخاتم — يمكنك تعديل ذلك من الإعدادات'); return; }
  quickFocusSearch = '';
  renderQuickFocusModal(kind);
  openModal('quickFocusModal');
}

function renderQuickFocusModal(kind) {
  const titleEl = document.getElementById('quickFocusTitle');
  const bodyEl = document.getElementById('quickFocusBody');
  if (kind === 'rev') {
    titleEl.textContent = 'اختر الجزء الذي تريد مراجعته الآن';
    const pendingRev = state.juzList.filter((j) => j.donePages < j.totalPages - 0.01);
    if (!pendingRev.length) { bodyEl.innerHTML = '<div class="empty-state">ما شاء الله! جميع الأجزاء مكتملة في صندوق التثبيت.</div>'; return; }
    bodyEl.innerHTML = `<p class="muted-note">اختر أي جزء تبدأ به الآن — سيتحدّث جدولك الأسبوعي وصفحتك الرئيسية فوراً.</p>
      <div style="display:flex; flex-direction:column; gap:7px; max-height:55vh; overflow-y:auto;">
        ${pendingRev.map((j) => `<button type="button" class="choice-card ${state.activeRevJuzNum === j.num ? 'selected' : ''}" style="margin-bottom:0;" onclick="setActiveRevJuz(${j.num})"><span class="choice-radio"></span><span style="flex:1;"><strong style="display:block; font-size:0.88rem;">${j.title} <span class="tag ${j.track === 'new' ? 'tag-info' : 'tag-gold'}">${j.track === 'new' ? 'جديد' : 'مراجعة'}</span></strong><small style="color:var(--text-muted); font-size:0.78rem;">${j.range} • المنجز: ${formatNum(j.donePages)} / ${j.totalPages} وجهاً</small></span></button>`).join('')}
      </div>`;
  } else {
    titleEl.textContent = 'اختر السورة التي تحفظ فيها الآن';
    const q = quickFocusSearch.trim();
    const dir = getEffectiveDirection(state.profile);
    const ordered = dir === 'from_nas' ? [...SURAHS_DB].reverse() : [...SURAHS_DB];
    const filtered = q ? ordered.filter((s) => s.name.includes(q) || String(s.num) === q) : ordered;
    bodyEl.innerHTML = `<p class="muted-note">اختر أي سورة من الـ ١١٤ سورة لتصبح سورة الحفظ الجديد النشطة وتظل ثابتة معك حتى تتمها.</p>
      <input type="text" placeholder="ابحث باسم السورة أو رقمها..." value="${escapeAttr(quickFocusSearch)}" oninput="quickFocusSearch=this.value; renderQuickFocusModal('new');" style="margin-bottom:8px;" />
      <div class="surah-picker-grid" style="max-height:50vh;">
        ${filtered.map((s) => `<button type="button" class="surah-pick-item ${state.activeNewSurahNum === s.num ? 'selected' : ''}" onclick="setActiveNewSurah(${s.num})"><span>${s.num}. ${s.name}</span><small>ج ${s.juz}</small></button>`).join('')}
      </div>`;
  }
}

function setActiveRevJuz(juzNum) {
  const j = state.juzList.find((x) => x.num === Number(juzNum));
  if (!j) return;
  if (j.track !== 'revision') j.track = 'revision';
  state.activeRevJuzNum = j.num;
  syncPlanAndScheduleLive(); saveState(); closeModal('quickFocusModal'); renderAll();
  showToast(`أصبح ${j.title} هو الجزء النشط وتحدّث جدولك تلقائياً ✓`);
}

function setActiveNewSurah(surahNum) {
  const s = getSurahByNum(surahNum);
  if (!s) return;
  state.activeNewSurahNum = s.num;
  syncPlanAndScheduleLive(); saveState(); closeModal('quickFocusModal'); renderAll();
  showToast(`أصبحت سورة ${s.name} هي سورة الحفظ النشطة وتحدّث جدولك تلقائياً ✓`);
}

