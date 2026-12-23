// ================= CORE RENDER & DASHBOARD =================
function showToast(msg) {
  const el = document.getElementById('toastEl');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(window._toastT);
  window._toastT = setTimeout(() => el.classList.remove('show'), 3400);
}

function syncSolidBoxMembership(juz) {
  const isComplete = juz.donePages >= juz.totalPages - 0.01;
  const t = todayStr();
  if (isComplete && !state.solidMeta[juz.num]) {
    state.solidMeta[juz.num] = {
      reviews: 0, reps: 0, lapses: 0, ease: SR_CONFIG.defaultEase,
      lastReviewed: t, rating: '', intervalDays: SR_CONFIG.firstAutoReviewDays,
      nextReviewDate: addDaysStr(t, SR_CONFIG.firstAutoReviewDays),
      weakSurahs: [], weakPages: [], addedAt: t
    };
    syncPlanAndScheduleLive();
    const nextRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
    showToast(`مبارك! انتقل ${juz.title} لصندوق التثبيت${nextRev ? ` وحلّ ${nextRev.title} مكانه في جدولك` : ''} ✓`);
  } else if (!isComplete && state.solidMeta[juz.num]) {
    delete state.solidMeta[juz.num];
    syncPlanAndScheduleLive();
  }
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  const target = document.getElementById('tab-' + tabId);
  if (target) target.classList.add('active');
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    const act = btn.getAttribute('data-tab') === tabId;
    btn.classList.toggle('active', act);
    btn.setAttribute('aria-selected', act ? 'true' : 'false');
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

function renderAll() {
  if (!state.onboarded) return;
  syncPlanAndScheduleLive();
  renderPriorityBanners();
  renderHeader();
  renderDashboard();
  renderSchedule();
  renderSolidTab();
  renderMap();
  renderRemindersUI();
  renderThemeGrids();
  updateCalculator();
  populateManualLinkSurahSelect();
  renderProgressVisibility();
  // الوضع المبسط للمبتدئين يخفي العناصر المتقدمة وتبويب الخريطة التفصيلية
  document.querySelectorAll('.adv-only').forEach((el) => el.classList.toggle('simple-mode-hidden', !!state.simpleMode));
  document.querySelectorAll('[data-tab="map"]').forEach((el) => el.classList.toggle('simple-mode-hidden', !!state.simpleMode));
}

function renderHeader() {
  const p = state.profile;
  const name = p.name || 'رفيق التثبيت';
  document.getElementById('headerUserTitle').textContent = `أهلاً يا ${name}`;
  const activeJuzCount = state.juzList.filter((j) => j.track === 'revision').length;
  const modeNames = { from_nas: 'الناس ← البقرة', from_baqarah: 'البقرة ← الناس', beginner: 'بداية جديدة', khatim: 'خاتم ٣٠ جزءاً', scattered: 'سور متفرقة' };
  const subCount = p.mode === 'khatim' ? `دورة #${state.khatimCycleNum || 1}` : (activeJuzCount > 0 ? `${activeJuzCount} جزء مراجعة` : 'تأسيس جديد');
  document.getElementById('headerUserSub').textContent = `${modeNames[p.mode] || 'خطتك'} • ${subCount} • ${p.dailyMin} د/يوم`;

  const graceActive = state.streak.graceUsedDate === todayStr();
  const streakTxt = `🔥 ${state.streak.count} أيام${graceActive ? ' (سماح)' : ''}`;
  document.getElementById('streakBadge').textContent = streakTxt;


  const profLine = document.getElementById('profileSummaryLine');
  if (profLine) {
    profLine.innerHTML = `المستخدم: <strong style="color:var(--accent-hi);">${escapeHtml(name)}</strong> • المسار: <strong>${modeNames[p.mode] || 'مرن'}</strong> • الإصدار: <strong>v${APP_VERSION}</strong>`;
  }
  const legacyBtn = document.getElementById('settingsLegacyImportBtn');
  if (legacyBtn) legacyBtn.style.display = findLegacyStorageKey() ? 'inline-flex' : 'none';
  const snapBtn = document.getElementById('restoreSnapshotBtn');
  if (snapBtn) snapBtn.style.display = getAutoSnapshots().length > 0 ? 'inline-flex' : 'none';
}

function renderDashboard() {
  const isKhatim = state.profile.mode === 'khatim';
  const isBeginner = state.profile.mode === 'beginner';
  const revList = state.juzList.filter((j) => j.track === 'revision');
  const newList = state.juzList.filter((j) => j.track === 'new');

  const totalPages = state.juzList.reduce((s, j) => s + j.totalPages, 0) || 604;
  const donePages = state.juzList.reduce((s, j) => s + Math.min(j.donePages, j.totalPages), 0);
  const pct = Math.round((donePages / totalPages) * 100);

  const revDoneJuz = revList.filter((j) => j.donePages >= j.totalPages - 0.01).length;
  const revDonePages = revList.reduce((s, j) => s + Math.min(j.donePages, j.totalPages), 0);
  const revTotalPages = revList.reduce((s, j) => s + j.totalPages, 0);

  const newDoneJuz = newList.filter((j) => j.donePages >= j.totalPages - 0.01).length;
  const newDonePages = newList.reduce((s, j) => s + Math.min(j.donePages, j.totalPages), 0);
  const newTotalPages = newList.reduce((s, j) => s + j.totalPages, 0);

  const solidOldCount = revDoneJuz + newDoneJuz;
  const compSurahsCount = (state.completedSurahsSolid || []).length;
  const activeLinkGroups = state.newLinkingGroups.filter((g) => !g.archived);
  const solidNewPassages = activeLinkGroups.reduce((s, g) => s + g.passages.length, 0);

  const circ = 339;
  document.getElementById('khatmaRingCircle').style.strokeDashoffset = circ - (circ * pct / 100);
  document.getElementById('khatmaPct').textContent = pct + '%';
  document.getElementById('khatmaPctInline').textContent = `${pct}% • ${formatNum(donePages)} / ${totalPages} وجه`;
  document.getElementById('khatmaPagesText').textContent = `${formatNum(donePages)} / ${totalPages} وجهاً`;

  document.getElementById('heroRevBlock').style.display = revList.length > 0 ? 'block' : 'none';
  if (revList.length > 0) {
    document.getElementById('revProgressLabel').textContent = `${revDoneJuz} / ${revList.length} جزء`;
    document.getElementById('revProgressBar').style.width = `${revTotalPages ? (revDonePages / revTotalPages * 100).toFixed(1) : 0}%`;
    document.getElementById('revPagesDetail').textContent = `${formatNum(revDonePages)} من ${revTotalPages} وجهاً`;
  }

  document.getElementById('heroNewBlock').style.display = (!isKhatim && newList.length > 0) ? 'block' : 'none';
  if (!isKhatim && newList.length > 0) {
    document.getElementById('newProgressLabel').textContent = `${newDoneJuz} / ${newList.length} جزء`;
    document.getElementById('newProgressBar').style.width = `${newTotalPages ? (newDonePages / newTotalPages * 100).toFixed(1) : 0}%`;
    document.getElementById('newPagesDetail').textContent = `${formatNum(newDonePages)} من ${newTotalPages} وجهاً`;
  }

  document.getElementById('solidProgressLabel').textContent = `${solidOldCount} أجزاء • ${compSurahsCount} سور • ${solidNewPassages} مقاطع`;
  document.getElementById('solidProgressBar').style.width = `${(solidOldCount / 30 * 100).toFixed(1)}%`;

  const smBtn = document.getElementById('homeSimpleModeBtn');
  if (smBtn) smBtn.textContent = state.simpleMode ? 'عرض متقدم' : 'وضع بسيط';

  // توجيه زر «▶ ابدأ الجلسة» للمبتدئ إلى وضع الربط/الحفظ بدلاً من ترميم القديم
  const curRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
  const startTimerBtn = document.querySelector('#todayCardWrapper button[onclick*="openTimerModal"]');
  if (startTimerBtn) {
    const defaultTimerMode = (isBeginner || !curRev) ? 'link' : 'doctor';
    startTimerBtn.setAttribute('onclick', `openTimerModal('${defaultTimerMode}')`);
  }

  // Due Today (Anti-Overload daily cap)
  const allDue = getDueItems();
  const visibleDue = allDue.slice(0, SR_CONFIG.dailyDueLimit);
  const deferredCount = Math.max(0, allDue.length - visibleDue.length);
  document.getElementById('dueCountBadge').textContent = `${allDue.length} عناصر`;
  const dueListEl = document.getElementById('dueTodayList');
  if (allDue.length === 0) {
    dueListEl.innerHTML = '<div style="font-size:0.83rem; color:var(--text-muted); padding:4px 2px;">يومك صافٍ من المراجعات المتأخرة — كل ورد تسمّعه أو جزء تنجزه يُجدول هنا تلقائياً.</div>';
  } else {
    dueListEl.innerHTML = visibleDue.map((item) => `
      <div class="log-item" style="align-items:center;">
        <div style="flex:1;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <strong style="font-size:0.9rem;">${escapeHtml(item.title)}</strong>
            <span class="tag ${item.priority <= 0 ? 'tag-danger' : (item.priority === 1 ? 'tag-warn' : 'tag-gold')}">${item.badge}</span>
          </div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">${escapeHtml(item.subtitle)}</div>
        </div>
        <button type="button" class="btn btn-gold btn-sm" onclick="openSrReviewModal('${item.kind}', '${item.id}', '${escapeAttr(item.title)}', ${item.overdueDays})">راجعته ✓</button>
      </div>
    `).join('') + (deferredCount > 0
      ? `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; margin-top:4px;">تم ترحيل ${deferredCount} عناصر إضافية تلقائياً للغد لمنع التراكم المرهق.</div>` : '');
  }

  const nwCard = document.getElementById('homeNewWorkflowCard');
  if (isKhatim) nwCard.innerHTML = '';
  else renderHomeNewWorkflow();

  // Today's Flexible Tasks + Busy Day Mode (7 min)
  const isBusyToday = state.busyDayDate === todayStr();
  const todayWrap = document.getElementById('todayCardWrapper');
  todayWrap.classList.toggle('card-busy', isBusyToday);
  const busyBtn = document.getElementById('busyDayToggleBtn');
  busyBtn.textContent = isBusyToday ? 'العودة للجدول العادي' : 'وقتي مضغوط اليوم';
  busyBtn.className = isBusyToday ? 'btn btn-outline btn-sm' : 'btn btn-warn btn-sm';

  const jsToday = new Date().getDay();
  const todayObj = state.schedule.find((d) => d.jsDay === jsToday) || state.schedule[0];
  document.getElementById('todayDayTitle').textContent = todayObj ? (todayObj.name + (todayObj.maqraa ? ' • يوم التسميع' : '')) : 'اليوم';

  const activeNewSurah = resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum);

  if (isBusyToday) {
    const weakest = allDue[0] ? allDue[0].title : (curRev ? curRev.title : (activeNewSurah ? `سورة ${activeNewSurah.name}` : 'أقرب مقطع حفظته'));
    document.getElementById('todayTasksContainer').innerHTML = `
      <div style="font-size:0.83rem; color:var(--warn); font-weight:700; margin-bottom:10px;">
        🛡️ وضع الحماية السريع (٧ دقائق فقط) — يُحسب يوماً نشطاً ويحفظ سلسلتك دون ضغط:
      </div>
      <button type="button" class="task-row ${state.busyTasksDone.t1 ? 'done' : ''}" onclick="toggleBusyTask('t1')">
        <span class="check-circle">${state.busyTasksDone.t1 ? '✓' : ''}</span>
        <span class="task-text"><strong>حماية سريعة (٣ دقائق)</strong><small>مراجعة سريعة لـ: ${escapeHtml(weakest)}</small></span>
      </button>
      <button type="button" class="task-row ${state.busyTasksDone.t2 ? 'done' : ''}" style="margin-bottom:0;" onclick="toggleBusyTask('t2')">
        <span class="check-circle">${state.busyTasksDone.t2 ? '✓' : ''}</span>
        <span class="task-text"><strong>تنشيط التثبيت (٤ دقائق)</strong><small>سرد وجهين فقط من أي جزء أو سورة منجزة — والباقي مُرحّل بهدوء</small></span>
      </button>`;
  } else if (todayObj) {
    let tasksHtml = `
      <button type="button" class="task-row ${todayObj.mDone ? 'done' : ''}" onclick="toggleDayTask('${todayObj.id}', 'mDone')">
        <span class="check-circle">${todayObj.mDone ? '✓' : ''}</span>
        <span class="task-text"><strong>١. الجلسة الأساسية (في أي وقت)</strong><small>${escapeHtml(todayObj.main)}</small></span>
      </button>`;
    if (todayObj.second) {
      tasksHtml += `
        <button type="button" class="task-row ${todayObj.eDone ? 'done' : ''}" onclick="toggleDayTask('${todayObj.id}', 'eDone')">
          <span class="check-circle">${todayObj.eDone ? '✓' : ''}</span>
          <span class="task-text"><strong>٢. التسميع والربط (مرنة)</strong><small>${escapeHtml(todayObj.second)}</small></span>
        </button>`;
    }
    if (todayObj.solid) {
      tasksHtml += `
        <button type="button" class="task-row ${todayObj.sDone ? 'done' : ''}" style="margin-bottom:0;" onclick="toggleDayTask('${todayObj.id}', 'sDone')">
          <span class="check-circle">${todayObj.sDone ? '✓' : ''}</span>
          <span class="task-text"><strong>٣. صندوق التثبيت</strong><small>${escapeHtml(todayObj.solid)}</small></span>
        </button>`;
    }
    document.getElementById('todayTasksContainer').innerHTML = tasksHtml;
  }

  const quickRevBtn = document.getElementById('quickRevBtn');
  if (quickRevBtn) {
    quickRevBtn.style.display = curRev ? 'inline-flex' : 'none';
    if (curRev) quickRevBtn.textContent = `+١ وجه في ${curRev.title}`;
  }

  // Overview Stats (tailored for Khatim!)
  document.getElementById('statCurrentRev').textContent = revList.length === 0 ? 'بداية جديدة' : (curRev ? curRev.title : 'مكتمل ✓');
  document.getElementById('statCurrentRevSub').textContent = revList.length === 0 ? 'لا يوجد قديم بعد' : (curRev ? `${formatNum(curRev.donePages)} / ${curRev.totalPages} وجهاً` : 'كل القديم في التثبيت');

  const newEditHint = document.getElementById('statNewEditHint');
  if (newEditHint) newEditHint.style.display = isKhatim ? 'none' : 'inline';

  const loggedInActiveSurah = activeNewSurah ? (state.surahNewProgress[activeNewSurah.num] || 0) : 0;
  document.getElementById('statCurrentNew').textContent = isKhatim ? 'خاتم ✓' : (activeNewSurah ? `سورة ${activeNewSurah.name}` : 'مكتمل ✓');
  document.getElementById('statCurrentNewSub').textContent = isKhatim
    ? `دورة ${state.profile.khatimCycleDays || 60} يوماً`
    : (activeNewSurah ? `الجزء ${getSurahJuzForLoggedPages(activeNewSurah.num, loggedInActiveSurah)} • ${loggedInActiveSurah > 0 ? `${formatNum(loggedInActiveSurah)} / ` : ''}${formatNum(activeNewSurah.pages)} وجه` : 'ختمة مباركة');

  const solidStatBtn = document.getElementById('statSolidNewCount').closest('button');
  if (solidStatBtn) solidStatBtn.setAttribute('onclick', `switchTab('solid'); setSolidTab('${isKhatim ? 'old' : 'new'}');`);
  document.getElementById('statSolidNewCount').textContent = isKhatim ? `${solidOldCount} أجزاء` : `${solidNewPassages} مقاطع`;
  document.getElementById('statSolidNewSub').textContent = isKhatim ? 'في تثبيت القديم' : (activeLinkGroups.length > 0 ? `في ${activeLinkGroups.length} سورة للربط` : 'جاهز لأول ورد جديد');

  let doneT = 0, totalT = 0;
  state.schedule.forEach((d) => {
    totalT++; if (d.mDone) doneT++;
    if (d.second) { totalT++; if (d.eDone) doneT++; }
    if (d.solid) { totalT++; if (d.sDone) doneT++; }
  });
  document.getElementById('statWeekPct').textContent = totalT ? Math.round(doneT / totalT * 100) + '%' : '0%';
  document.getElementById('statWeekSub').textContent = doneT === 0 ? 'ابدأ أول مهمة اليوم' : `${doneT} من ${totalT} مهمة`;

  const alertBox = document.getElementById('stabilizationAlert');
  alertBox.innerHTML = (revDoneJuz > 0 && revDoneJuz % 3 === 0 && revDoneJuz < revList.length)
    ? `<div class="alert-banner"><div><strong>تذكير أسبوع التثبيت (أتممت ${revDoneJuz} أجزاء)</strong> خصّص لفة سريعة للأجزاء الـ ${solidOldCount} في صندوق التثبيت قبل فتح الجزء التالي.</div></div>`
    : '';

  const activeJuz = curRev || newList.find((j) => j.donePages < j.totalPages - 0.01);
  const ajCard = document.getElementById('activeJuzSurahsCard');
  if (activeJuz && activeJuz.surahs && activeJuz.surahs.length > 0) {
    ajCard.style.display = 'block';
    document.getElementById('activeJuzSurahsTitle').textContent = `🎯 سور ${activeJuz.title}`;
    document.getElementById('activeJuzSurahsList').innerHTML = activeJuz.surahs.map((s, idx) => `
      <button type="button" class="surah-chip ${s.done ? 'done' : ''}" onclick="toggleSurah(${activeJuz.num}, ${idx})">
        <span>${s.done ? '✓' : '○'} ${escapeHtml(s.name)}</span>
        <small>${formatNum(s.pages)}</small>
      </button>`).join('');
  } else { ajCard.style.display = 'none'; }
}

function dismissWelcomeGuide() { state.welcomeDismissed = true; saveState(); renderPriorityBanners(); }

function toggleBusyDay() {
  const t = todayStr();
  if (state.busyDayDate === t) { state.busyDayDate = ''; showToast('عدنا إلى جدول اليوم العادي'); }
  else { state.busyDayDate = t; state.busyTasksDone = { t1: false, t2: false }; showToast('تم تفعيل وضع الحماية (٧ دقائق) 🛡️'); }
  saveState(); renderDashboard();
}

function toggleBusyTask(key) {
  state.busyTasksDone[key] = !state.busyTasksDone[key];
  if (state.busyTasksDone[key]) touchStreak();
  saveState(); renderDashboard();
}

// ================= NEW MEMORIZATION (AUTO-PAGES FROM AYAH RANGE + SURAH PROGRESS BAR) =================
function renderHomeNewWorkflow() {
  const container = document.getElementById('homeNewWorkflowCard');
  const activeSurah = resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum);
  const dir = getEffectiveDirection(state.profile);
  const orderedSurahs = dir === 'from_nas' ? [...SURAHS_DB].reverse() : [...SURAHS_DB];
  const defaultNum = activeSurah ? activeSurah.num : orderedSurahs[0].num;
  const loggedInSurah = activeSurah ? (state.surahNewProgress[activeSurah.num] || 0) : 0;
  const maxAyahReached = activeSurah ? (state.surahAyahProgress[activeSurah.num] || 0) : 0;
  const defaultJuz = activeSurah ? getSurahJuzForLoggedPages(activeSurah.num, loggedInSurah) : orderedSurahs[0].juz;
  const surahPct = activeSurah ? Math.min(100, Math.round(Math.max(loggedInSurah / activeSurah.pages, maxAyahReached / activeSurah.ayahs) * 100)) : 0;

  if (!state.activeWird) {
    if (!newWirdFormOpen) {
      container.innerHTML = `
        <div class="card">
          <div class="card-title" style="margin-bottom:8px;">
            <h2>📖 الحفظ الجديد — ${activeSurah ? `سورة ${activeSurah.name}` : 'تسجيل الورد'}</h2>
            ${activeSurah ? `<span class="tag tag-info">${surahPct}% من السورة</span>` : ''}
          </div>
          ${activeSurah ? `
            <div style="margin-bottom:11px;">
              <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:5px;">
                الجزء ${defaultJuz} • ${maxAyahReached > 0 ? `وصلت للآية ${maxAyahReached} من ${activeSurah.ayahs}` : `${activeSurah.ayahs} آية`} • ${formatNum(loggedInSurah)} / ${formatNum(activeSurah.pages)} وجهاً
              </div>
              <div class="bar-track"><div class="bar-fill-info" style="width:${surahPct}%"></div></div>
            </div>` : ''}
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-gold" style="flex:1;" onclick="toggleNewWirdForm(true)">+ تسجيل ورد جديد</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="openQuickFocusModal('new')">تغيير السورة</button>
          </div>
        </div>`;
    } else {
      const surahOptions = orderedSurahs.map((s) =>
        `<option value="${s.num}" ${s.num === defaultNum ? 'selected' : ''}>${s.num}. سورة ${s.name} (${s.ayahs} آية • ${formatNum(s.pages)} وجه)</option>`
      ).join('');
      const juzOptions = JUZ_DB.map((j) =>
        `<option value="${j.num}" ${j.num === defaultJuz ? 'selected' : ''}>${j.title} — ${j.range}</option>`
      ).join('');
      const defFrom = activeSurah ? Math.min(activeSurah.ayahs, maxAyahReached + 1) : 1;
      const defTo = activeSurah ? Math.min(activeSurah.ayahs, defFrom + Math.max(3, Math.round((state.profile.pagesPerSession || 1) / activeSurah.pages * activeSurah.ayahs)) - 1) : 10;
      const defPages = activeSurah ? estimatePagesFromAyahs(activeSurah.num, defFrom, defTo) : (state.profile.pagesPerSession || 1);

      container.innerHTML = `
        <div class="card">
          <div class="card-title">
            <h2>📖 تسجيل ورد جديد — ${activeSurah ? `سورة ${activeSurah.name}` : ''}</h2>
            <button type="button" class="btn btn-ghost btn-sm" onclick="toggleNewWirdForm(false)">إغلاق ✕</button>
          </div>
          <form onsubmit="registerNewWird(event)">
            <div class="form-grid form-grid-2">
              <div>
                <label class="field-label" for="nwSurahSelect">السورة (تظل ثابتة معك حتى تتمها)</label>
                <select id="nwSurahSelect" onchange="onHomeSurahChange(this.value)" required>${surahOptions}</select>
              </div>
              <div>
                <label class="field-label">نطاق الآيات (يحسب الأوجه تلقائياً)</label>
                <div class="ayah-range-row">
                  <input type="number" id="nwFromAyah" min="1" max="${activeSurah ? activeSurah.ayahs : 286}" value="${defFrom}" placeholder="من آية" oninput="autoCalcPagesFromAyahInputs()" required />
                  <input type="number" id="nwToAyah" min="1" max="${activeSurah ? activeSurah.ayahs : 286}" value="${defTo}" placeholder="إلى آية" oninput="autoCalcPagesFromAyahInputs()" required />
                </div>
              </div>
              <div>
                <label class="field-label">عدد الأوجه (محسوب تلقائياً — قابل للتعديل)</label>
                <div class="stepper-wrap">
                  <button type="button" class="stepper-btn" onclick="stepNwPages(-0.25)" aria-label="إنقاص ربع وجه">−</button>
                  <span class="stepper-val" id="nwPagesDisplay">${formatNum(defPages)} وجه</span>
                  <button type="button" class="stepper-btn" onclick="stepNwPages(0.25)" aria-label="زيادة ربع وجه">+</button>
                </div>
                <input type="hidden" id="nwPages" value="${defPages}" />
              </div>
              <div>
                <label class="field-label" for="nwJuz">الجزء التابع له (يتحدث تلقائياً للسور الطويلة)</label>
                <select id="nwJuz">${juzOptions}</select>
              </div>
            </div>
            <div style="margin-top:9px;">
              <input type="text" id="nwNote" placeholder="ملاحظة قبل الحفظ (اختياري)" />
            </div>
            <div style="margin-top:11px;">
              <button type="submit" class="btn btn-gold btn-block">حفظ وتسجيل الورد الجديد</button>
            </div>
          </form>
        </div>`;
    }
  } else {
    const w = state.activeWird;
    container.innerHTML = `
      <div class="card card-active-wird">
        <div class="card-title">
          <h2>📖 الورد الجديد المسجّل (بانتظار التسميع)</h2>
          <span class="tag tag-info">الجزء ${w.juzNum} • ${formatNum(w.pages)} وجه</span>
        </div>
        <div style="padding:11px 12px; border-radius:12px; background:var(--bg-surface-strong); border:1px solid var(--accent-border); margin-bottom:11px;">
          <div style="font-size:1.02rem; font-weight:800; color:var(--accent-hi);">${escapeHtml(w.surahName)} — ${escapeHtml(w.passage)}</div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">سُجّل في ${w.createdAt} ${w.note ? `• 📝 ${escapeHtml(w.note)}` : ''}</div>
        </div>
        <div style="margin-bottom:11px;">
          <button type="button" class="task-row ${w.prepRead ? 'done' : ''}" onclick="toggleWirdPrep('prepRead')"><span class="check-circle">${w.prepRead ? '✓' : ''}</span><span class="task-text"><strong>قراءة نظرية وفهم المعنى</strong></span></button>
          <button type="button" class="task-row ${w.prepMem ? 'done' : ''}" onclick="toggleWirdPrep('prepMem')"><span class="check-circle">${w.prepMem ? '✓' : ''}</span><span class="task-text"><strong>الحفظ والتسميع الذاتي غيباً</strong></span></button>
          <button type="button" class="task-row ${w.prepLink ? 'done' : ''}" style="margin-bottom:0;" onclick="toggleWirdPrep('prepLink')"><span class="check-circle">${w.prepLink ? '✓' : ''}</span><span class="task-text"><strong>ربط الورد بالمقطع السابق في السورة</strong></span></button>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-gold" style="flex:1;" onclick="openReciteModal()">✅ تم التسميع + التقييم</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="cancelActiveWird()">تعديل / إلغاء</button>
        </div>
      </div>`;
  }
}

function toggleNewWirdForm(open) { newWirdFormOpen = !!open; renderHomeNewWorkflow(); }

function autoCalcPagesFromAyahInputs() {
  const sNum = parseInt(document.getElementById('nwSurahSelect').value, 10);
  const a1 = parseInt(document.getElementById('nwFromAyah').value, 10);
  const a2 = parseInt(document.getElementById('nwToAyah').value, 10);
  if (!sNum || isNaN(a1) || isNaN(a2) || a2 < a1) return;
  const est = estimatePagesFromAyahs(sNum, a1, a2);
  document.getElementById('nwPages').value = est;
  document.getElementById('nwPagesDisplay').textContent = `${formatNum(est)} وجه`;
}

function stepNwPages(delta) {
  const inp = document.getElementById('nwPages');
  const disp = document.getElementById('nwPagesDisplay');
  if (!inp || !disp) return;
  const next = Math.max(0.25, Math.min(15, Number((parseFloat(inp.value || 1) + delta).toFixed(2))));
  inp.value = next;
  disp.textContent = `${formatNum(next)} وجه`;
}

function onHomeSurahChange(surahNum) {
  const s = getSurahByNum(surahNum);
  if (!s) return;
  state.activeNewSurahNum = s.num;
  syncPlanAndScheduleLive();
  saveState();
  renderHomeNewWorkflow();
  renderSchedule();
}

function registerNewWird(e) {
  e.preventDefault();
  const surahNum = parseInt(document.getElementById('nwSurahSelect').value, 10);
  const sObj = getSurahByNum(surahNum);
  const surahName = sObj ? `سورة ${sObj.name}` : 'سورة مختارة';
  const a1 = Math.max(1, parseInt(document.getElementById('nwFromAyah').value, 10) || 1);
  const a2 = Math.max(a1, parseInt(document.getElementById('nwToAyah').value, 10) || (sObj ? sObj.ayahs : a1));
  const passage = (sObj && a1 === 1 && a2 >= sObj.ayahs) ? `السورة كاملة (${sObj.ayahs} آية)` : `آية ${a1} – ${a2}`;
  const pages = parseFloat(document.getElementById('nwPages').value) || 1;
  const juzNum = parseInt(document.getElementById('nwJuz').value, 10) || (sObj ? sObj.juz : 1);
  const note = document.getElementById('nwNote').value.trim();

  if (sObj) state.activeNewSurahNum = sObj.num;
  state.activeWird = {
    id: 'w_' + Date.now(), surahNum, surahName, passage, fromAyah: a1, toAyah: a2, pages, juzNum, note,
    createdAt: todayStr(), prepRead: false, prepMem: false, prepLink: false
  };
  newWirdFormOpen = false;
  syncPlanAndScheduleLive(); saveState(); renderAll();
  showToast(`تم تسجيل الورد الجديد: ${surahName} — ${passage}`);
}

function toggleWirdPrep(field) {
  if (!state.activeWird) return;
  state.activeWird[field] = !state.activeWird[field];
  if (state.activeWird[field]) touchStreak();
  saveState(); renderHomeNewWorkflow();
}

function cancelActiveWird() {
  if (!confirm('هل تريد إلغاء الورد المسجّل حالياً لتسجيل ورد آخر؟')) return;
  state.activeWird = null; saveState(); renderAll();
}

function openReciteModal() {
  if (!state.activeWird) return;
  const w = state.activeWird;
  const sObj = getSurahByNum(w.surahNum);
  const prevLogged = sObj ? (state.surahNewProgress[sObj.num] || 0) : 0;
  const willReachEnd = sObj ? ((w.toAyah && w.toAyah >= sObj.ayahs) || (prevLogged + w.pages >= sObj.pages - 0.01)) : false;

  selectedRating = '';
  document.getElementById('reciteModalSummary').innerHTML = `
    <strong style="color:var(--accent-hi);">${escapeHtml(w.surahName)} — ${escapeHtml(w.passage)}</strong>
    <div style="color:var(--text-muted); font-size:0.8rem; margin-top:2px;">المقدار: ${formatNum(w.pages)} وجه • الجزء ${w.juzNum}</div>`;
  renderRatingButtons('ratingGrid', '', 'selectRating');
  document.getElementById('reciteRepeatReason').style.display = 'none';
  document.getElementById('reciteSheikhNote').value = w.note || '';
  document.getElementById('reciteAutoMap').checked = true;
  document.getElementById('reciteAddToLink').checked = true;
  document.getElementById('reciteTagMut').checked = false;
  document.getElementById('reciteFinishSurah').checked = willReachEnd;

  const btn = document.getElementById('confirmReciteBtn');
  btn.disabled = true; btn.textContent = 'اختر التقييم أولاً لتأكيد التسميع';
  openModal('reciteModal');
}

function selectRating(rate) {
  selectedRating = rate;
  renderRatingButtons('ratingGrid', rate, 'selectRating');
  const isReset = rate === 'يحتاج إعادة' || rate === 'نسيت تماماً';
  document.getElementById('reciteAutoMap').checked = !isReset;
  document.getElementById('reciteRepeatReason').style.display = isReset ? 'block' : 'none';
  if (rate === 'نسيت تماماً') document.getElementById('reciteTagMut').checked = true;
  const btn = document.getElementById('confirmReciteBtn');
  btn.disabled = false; btn.textContent = 'تأكيد التسميع وإتاحة تسجيل الورد التالي';
}

function confirmRecitation() {
  if (!state.activeWird || !selectedRating) return;
  const w = state.activeWird;
  const note = document.getElementById('reciteSheikhNote').value.trim();
  const autoMap = document.getElementById('reciteAutoMap').checked;
  const addToLink = document.getElementById('reciteAddToLink').checked;
  const tagMut = document.getElementById('reciteTagMut').checked || selectedRating === 'نسيت تماماً';
  const finishSurah = document.getElementById('reciteFinishSurah').checked;
  const today = todayStr();

  state.maqraaLogs.unshift({
    id: 'mq_' + Date.now(), surahName: w.surahName, passage: w.passage,
    pages: w.pages, juzNum: w.juzNum, date: today, rating: selectedRating, note,
    tags: tagMut ? ['متشابهات'] : [], mutDismissed: false
  });

  if (autoMap) {
    const prevSurahLogged = w.surahNum ? (state.surahNewProgress[w.surahNum] || 0) : 0;
    if (w.surahNum) {
      // توزيع الأوجه بدقة عبر الأجزاء إذا امتد الورد لأكثر من جزء
      const affected = applyPagesAcrossJuzs(state.juzList, w.surahNum, w.pages, prevSurahLogged);
      affected.forEach((j) => {
        if (tagMut && !j.tags.includes('متشابهات')) j.tags.push('متشابهات');
        syncSolidBoxMembership(j);
      });
      const sObj = getSurahByNum(w.surahNum);
      const nextLogged = Number((prevSurahLogged + w.pages).toFixed(2));
      state.surahNewProgress[w.surahNum] = sObj ? Math.min(sObj.pages, nextLogged) : nextLogged;
      if (w.toAyah) {
        state.surahAyahProgress[w.surahNum] = Math.max(state.surahAyahProgress[w.surahNum] || 0, w.toAyah);
      }
      if (finishSurah || (sObj && nextLogged >= sObj.pages - 0.01)) {
        state.juzList.forEach((j) => {
          (j.surahs || []).forEach((s) => { if (s.num === w.surahNum) s.done = true; });
          recomputeJuzProgress(j);
          syncSolidBoxMembership(j);
        });
        // ترقية السورة المكتملة تلقائياً إلى «تثبيت القديم»
        const grp = state.newLinkingGroups.find((g) => !g.archived && g.surahNum === w.surahNum);
        if (grp) {
          grp.archived = true;
          state.completedSurahsSolid = state.completedSurahsSolid || [];
          if (!state.completedSurahsSolid.some((c) => c.surahNum === w.surahNum)) {
            state.completedSurahsSolid.unshift({
              id: 'cs_' + Date.now(), surahNum: w.surahNum, surahName: w.surahName,
              reviews: 0, reps: 0, lapses: 0, ease: SR_CONFIG.defaultEase,
              intervalDays: 2, lastReviewed: today, rating: selectedRating,
              nextReviewDate: addDaysStr(today, 2), critical: false
            });
          }
        }
        state.activeNewSurahNum = null;
        const nextS = resolveActiveNewSurah(state.profile, state.juzList, null);
        state.activeNewSurahNum = nextS ? nextS.num : null;
      } else {
        state.activeNewSurahNum = w.surahNum;
      }
    }
  } else if (w.surahNum) {
    state.activeNewSurahNum = w.surahNum;
  }

  if (addToLink) {
    addPassageToLinkingGroup(w.surahName, w.passage, w.pages, selectedRating, today, tagMut);
  }

  state.activeWird = null;
  touchStreak(); syncPlanAndScheduleLive(); saveState(); closeModal('reciteModal'); renderAll();

  const curNew = state.activeNewSurahNum ? getSurahByNum(state.activeNewSurahNum) : null;
  showToast(
    finishSurah && curNew
      ? `مبارك إتمام ${w.surahName}! انتقلت خطتك تلقائياً إلى سورة ${curNew.name} ✓`
      : `تم التسميع (${selectedRating}) ونُقل المقطع لصندوق التثبيت ✓`
  );
}

// ================= SCHEDULE & WEEKLY ARCHIVE (NO DUPLICATE SAME-DAY ARCHIVE) =================
function renderSchedule() {
  const jsToday = new Date().getDay();
  document.getElementById('scheduleList').innerHTML = state.schedule.map((d) => {
    const isToday = d.jsDay === jsToday;
    const totalDayTasks = 1 + (d.second ? 1 : 0) + (d.solid ? 1 : 0);
    const doneCount = (d.mDone ? 1 : 0) + (d.second && d.eDone ? 1 : 0) + (d.solid && d.sDone ? 1 : 0);
    return `
      <div class="week-day-row ${isToday ? 'today' : ''}">
        <div class="week-day-head">
          <div class="day-name">
            <span>${d.name}</span>
            ${isToday ? '<span class="tag tag-gold">اليوم</span>' : ''}
            ${d.maqraa ? '<span class="tag tag-info">يوم التسميع</span>' : '<span class="tag tag-gold">وقت مرن</span>'}
            ${d.customEdited ? '<span class="tag tag-warn">معدّل يدوياً</span>' : ''}
            ${doneCount === totalDayTasks ? '<span class="tag tag-success">✓ مكتمل</span>' : `<span style="font-size:0.78rem; color:var(--text-muted);">${doneCount}/${totalDayTasks}</span>`}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" onclick="openEditDay('${d.id}')">تعديل</button>
        </div>
        <div class="week-sessions-grid">
          <div class="session-col">
            <div class="session-col-title"><span>الجلسة الأساسية</span><span style="color:var(--text-dim); font-weight:600;">في أي وقت</span></div>
            <button type="button" class="task-row ${d.mDone ? 'done' : ''}" style="margin-bottom:0;" onclick="toggleDayTask('${d.id}', 'mDone')">
              <span class="check-circle">${d.mDone ? '✓' : ''}</span>
              <span class="task-text"><strong>${escapeHtml(d.main)}</strong></span>
            </button>
          </div>
          ${(d.second || d.solid) ? `
            <div class="session-col">
              <div class="session-col-title"><span>جلسة التسميع والتثبيت</span><span style="color:var(--text-dim); font-weight:600;">في أي وقت</span></div>
              ${d.second ? `<button type="button" class="task-row ${d.eDone ? 'done' : ''}" onclick="toggleDayTask('${d.id}', 'eDone')"><span class="check-circle">${d.eDone ? '✓' : ''}</span><span class="task-text"><strong style="font-size:0.83rem;">${escapeHtml(d.second)}</strong></span></button>` : ''}
              ${d.solid ? `<button type="button" class="task-row ${d.sDone ? 'done' : ''}" style="margin-bottom:0;" onclick="toggleDayTask('${d.id}', 'sDone')"><span class="check-circle">${d.sDone ? '✓' : ''}</span><span class="task-text"><strong style="font-size:0.83rem;">${escapeHtml(d.solid)}</strong></span></button>` : ''}
            </div>` : ''}
        </div>
      </div>`;
  }).join('');

  document.getElementById('archiveCountTag').textContent = `${state.weekArchives.length} أسابيع`;
  const archEl = document.getElementById('weekArchiveList');
  archEl.innerHTML = state.weekArchives.length === 0
    ? '<div class="empty-state">اضغط «إغلاق الأسبوع وعرض الملخص» في نهاية أسبوعك لتوثيق التزامك هنا.</div>'
    : state.weekArchives.map((a) => `
      <div class="log-item">
        <div>
          <strong style="font-size:0.88rem;">أسبوع منتهٍ في ${a.date}</strong>
          <div style="font-size:0.78rem; color:var(--text-muted);">أنجزت ${a.doneTasks} من ${a.totalTasks || 21} مهمة • الختمة: ${a.khatmaPct}%</div>
        </div>
        <span class="tag tag-success">${Math.round(a.doneTasks / (a.totalTasks || 21) * 100)}%</span>
      </div>`).join('');
}

function toggleDayTask(dayId, field) {
  const d = state.schedule.find((x) => x.id === dayId);
  if (!d) return;
  d[field] = !d[field];
  if (d[field]) {
    touchStreak();
    // أتمتة تسجيل التقدم عند إتمام مهمة المراجعة الرئيسية دون الحاجة لضغط مزدوج
    if (field === 'mDone' && d.main && d.main.includes('مراجعة') && !d._revAutoCredited) {
      const revJuz = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
      if (revJuz && revJuz.donePages < revJuz.totalPages) {
        revJuz.loggedPages = Number(((revJuz.loggedPages || 0) + ((typeof todayPlan === 'function' && todayPlan().n) || 1)).toFixed(2));
        recomputeJuzProgress(revJuz);
        syncSolidBoxMembership(revJuz);
        d._revAutoCredited = true;
        showToast(`تم إنجاز المهمة وتسجيل ورد المراجعة في ${revJuz.title} تلقائياً ✓`);
      }
    }
  }
  saveState(); renderAll();
}

function openEditDay(dayId) {
  const d = state.schedule.find((x) => x.id === dayId);
  if (!d) return;
  editingDayId = dayId;
  document.getElementById('editDayName').textContent = d.name;
  document.getElementById('editMainText').value = d.main;
  document.getElementById('editSecondText').value = d.second;
  document.getElementById('editSolidText').value = d.solid;
  openModal('editDayModal');
}

function saveDayEdit() {
  const d = state.schedule.find((x) => x.id === editingDayId);
  if (d) {
    d.main = document.getElementById('editMainText').value.trim() || d.main;
    d.second = document.getElementById('editSecondText').value.trim();
    d.solid = document.getElementById('editSolidText').value.trim();
    d.customEdited = true;
    saveState(); renderAll(); showToast('تم حفظ تعديلك اليدوي على هذا اليوم ✓');
  }
  closeModal('editDayModal');
}

function resetDayToAuto() {
  const d = state.schedule.find((x) => x.id === editingDayId);
  if (d) { d.customEdited = false; syncPlanAndScheduleLive(); saveState(); renderAll(); showToast('عاد اليوم للتحديث التلقائي ✓'); }
  closeModal('editDayModal');
}

function archiveWeek() {
  const today = todayStr();
  // منع تكرار أرشفة نفس الأسبوع في نفس اليوم
  if (state.lastArchivedDate === today) {
    showToast('تمت أرشفة هذا الأسبوع اليوم بالفعل ✓');
    return;
  }
  let doneT = 0, totalT = 0;
  state.schedule.forEach((d) => {
    totalT++; if (d.mDone) doneT++;
    if (d.second) { totalT++; if (d.eDone) doneT++; }
    if (d.solid) { totalT++; if (d.sDone) doneT++; }
  });
  totalT = totalT || 7;
  const totalPages = state.juzList.reduce((s, j) => s + j.totalPages, 0) || 604;
  const donePages = state.juzList.reduce((s, j) => s + Math.min(j.donePages, j.totalPages), 0);
  const khatmaPct = Math.round(donePages / totalPages * 100);
  const weakItems = getDueItems().filter((x) => x.priority <= 1).slice(0, 3);
  const nextRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
  const nextNew = resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum);

  state.weekArchives.unshift({ date: today, doneTasks: doneT, totalTasks: totalT, khatmaPct });
  state.lastArchivedDate = today;
  state.weekStartedAt = today;
  const hasLinkingItems = state.newLinkingGroups.some((g) => !g.archived && g.passages.length > 0);
  state.schedule = buildLiveSchedule(state.profile, state.juzList, state.activeRevJuzNum, state.activeNewSurahNum, null, { hasLinkingItems });
  saveState(); renderAll();

  document.getElementById('weekSummaryBody').innerHTML = `
    <div class="calc-preview-card" style="margin-top:0;">
      <strong>إنجازك هذا الأسبوع:</strong> ${doneT} من ${totalT} مهمة (${Math.round(doneT / totalT * 100)}%) • إجمالي الختمة: <strong>${khatmaPct}%</strong>.
    </div>
    <div style="margin-top:11px; font-size:0.84rem; line-height:1.8;">
      • <strong>العناصر التي تحتاج تركيزاً:</strong> ${weakItems.length ? weakItems.map((w) => escapeHtml(w.title)).join('، ') : 'لا توجد عناصر متعثرة — أداء ممتاز!'}<br/>
      • <strong>تركيز الأسبوع القادم:</strong> ${nextRev ? nextRev.title : 'صندوق التثبيت'}${nextNew ? ` + سورة ${nextNew.name}` : ''}.
    </div>
    <div style="margin-top:12px;">
      <button type="button" class="btn btn-gold btn-block" onclick="shareSheikhReport()">📋 مشاركة التقرير مع الشيخ / المعلّم</button>
    </div>`;
  openModal('weekSummaryModal');
}

