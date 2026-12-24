// ==========================================================================
// رفيق التثبيت v8.2.0 — app-ux.js (اليوم الذهبي، تدارك الأمس، الإجازة/العذر، الأهداف اللطيفة، الراحة البصرية)
// ==========================================================================

const ARABIC_DAY_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function isDateGolden(dateStr) {
  return Array.isArray(state.goldenDays) && state.goldenDays.includes(dateStr);
}

function isDatePaused(dateStr) {
  if (state.pauseMode && state.pauseMode.active && dateStr === todayStr()) return true;
  return Array.isArray(state.pauseDays) && state.pauseDays.includes(dateStr);
}

function recordGoldenDay(dateStr) {
  if (!Array.isArray(state.goldenDays)) state.goldenDays = [];
  if (!state.goldenDays.includes(dateStr)) {
    state.goldenDays.push(dateStr);
    state.goldenDays = state.goldenDays.slice(-90);
    return true;
  }
  return false;
}

function isTodayWorkComplete() {
  const t = todayStr();
  if (state.busyDayDate === t) {
    return !!(state.busyTasksDone && state.busyTasksDone.t1 && state.busyTasksDone.t2);
  }
  const jsToday = new Date().getDay();
  const todayObj = (state.schedule || []).find((d) => d.jsDay === jsToday);
  if (todayObj) {
    const needMain = !!todayObj.main;
    const needSec = !!todayObj.second;
    const needSol = !!todayObj.solid;
    if (needMain || needSec || needSol) {
      const mOk = !needMain || !!todayObj.mDone;
      const eOk = !needSec || !!todayObj.eDone;
      const sOk = !needSol || !!todayObj.sDone;
      if (mOk && eOk && sOk) return true;
    }
  }
  if (state.coach && state.coach.done && state.coach.done.date === t && state.coach.done.n > 0) {
    if (typeof todayPlan === 'function') {
      const tp = todayPlan();
      if (tp && tp.n > 0 && tp.done >= tp.n) return true;
    }
  }
  return false;
}

function checkAndSyncGoldenDay() {
  const t = todayStr();
  const isPaused = !!(state.pauseMode && state.pauseMode.active);
  if (!isPaused && isTodayWorkComplete()) {
    const newlyGolden = recordGoldenDay(t);
    if (newlyGolden) {
      if (typeof triggerHaptic === 'function') triggerHaptic('gold');
      saveState();
      showToast('يومك أصبح ذهبياً — بارك الله في ثباتك ووقتك ✓');
    }
  }
  const wrap = document.getElementById('todayCardWrapper');
  if (wrap) {
    const goldNow = isDateGolden(t) && !isPaused;
    wrap.classList.toggle('card-golden', goldNow);
    const badge = document.getElementById('goldenTodayBadge');
    if (badge) badge.style.display = goldNow ? 'inline-flex' : 'none';
  }
}

function catchUpYesterday() {
  const yest = addDaysStr(todayStr(), -1);
  if (isDateGolden(yest)) {
    showToast('يوم أمس مسجّل بالفعل كـ «يوم ذهبي» ✓');
    return;
  }
  recordGoldenDay(yest);
  if (!state.streak.lastDate || state.streak.lastDate < yest) {
    const diff = state.streak.lastDate ? diffDaysFromToday(yest, state.streak.lastDate) : 1;
    state.streak.count = diff <= 1 ? (state.streak.count || 0) + 1 : Math.max(1, state.streak.count || 1);
    state.streak.lastDate = yest;
  } else if (state.streak.lastDate === todayStr() && state.streak.count <= 1) {
    state.streak.count = 2;
  }
  if (typeof triggerHaptic === 'function') triggerHaptic('gold');
  saveState();
  renderAll();
  showToast('تم تدارك ورد الأمس وحفظ سلسلتك ✓');
}

function togglePauseMode() {
  const t = todayStr();
  if (!state.pauseMode) state.pauseMode = { active: false, startedAt: '', reason: '' };
  if (!Array.isArray(state.pauseDays)) state.pauseDays = [];

  if (state.pauseMode.active) {
    state.pauseMode.active = false;
    state.pauseMode.startedAt = '';
    if (typeof triggerHaptic === 'function') triggerHaptic('tap');
    saveState();
    renderAll();
    showToast('عوداً حميداً! تم استئناف وردك وسلسلتك محفوظة ✓');
  } else {
    state.pauseMode.active = true;
    state.pauseMode.startedAt = t;
    if (!state.pauseDays.includes(t)) {
      state.pauseDays.push(t);
      state.pauseDays = state.pauseDays.slice(-90);
    }
    if (typeof triggerHaptic === 'function') triggerHaptic('tap');
    saveState();
    renderAll();
    showToast('تم تفعيل «وضع الإجازة / العذر» — سلسلتك محفوظة دون ضغط 🛡️');
  }
}

function syncActivePauseDay() {
  if (state.pauseMode && state.pauseMode.active) {
    const t = todayStr();
    if (!Array.isArray(state.pauseDays)) state.pauseDays = [];
    if (!state.pauseDays.includes(t)) {
      state.pauseDays.push(t);
      state.pauseDays = state.pauseDays.slice(-90);
      saveState();
    }
  }
}

function countRecentGoldenDays(daysWindow) {
  const t = todayStr();
  let count = 0;
  for (let i = 0; i < daysWindow; i++) {
    const d = addDaysStr(t, -i);
    if (isDateGolden(d)) count++;
  }
  return count;
}

function shouldOfferGoalNudge(st) {
  if (!st || !st.onboarded) return false;
  if (st.pauseMode && st.pauseMode.active) return false;
  const curMin = Number((st.profile && st.profile.dailyMin) || 45);
  if (curMin >= 90) return false;
  const recentGold = countRecentGoldenDays(7);
  const streakCnt = (st.streak && st.streak.count) || 0;
  if (recentGold < 5 && streakCnt < 5) return false;
  const t = todayStr();
  const nudge = st.goalNudge || {};
  if (nudge.dismissedDate && diffDaysFromToday(t, nudge.dismissedDate) < 7) return false;
  if (nudge.lastAcceptedDate && diffDaysFromToday(t, nudge.lastAcceptedDate) < 7) return false;
  return true;
}

function acceptGoalNudge() {
  const cur = Number(state.profile.dailyMin || 45);
  const nextMin = Math.min(90, cur + 5);
  state.profile.dailyMin = nextMin;
  state.calcDailyMin = nextMin;
  state.goalNudge = { ...(state.goalNudge || {}), lastAcceptedDate: todayStr() };
  const calcEl = document.getElementById('calcDailyMin');
  if (calcEl) calcEl.value = nextMin;
  if (typeof triggerHaptic === 'function') triggerHaptic('gold');
  saveState();
  renderAll();
  showToast(`تمت زيادة وردك بلطف إلى ${nextMin} دقيقة يومياً ✓`);
}

function dismissGoalNudge() {
  state.goalNudge = { ...(state.goalNudge || {}), dismissedDate: todayStr() };
  saveState();
  renderGoalNudgeUI();
}

function renderWeeklyGoldenStrip() {
  const el = document.getElementById('weeklyGoldenStrip');
  if (!el) return;
  const t = todayStr();
  const yest = addDaysStr(t, -1);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const dStr = addDaysStr(t, -i);
    const dObj = parseLocalDate(dStr);
    const label = ARABIC_DAY_SHORT[dObj.getDay()];
    const gold = isDateGolden(dStr);
    const paused = isDatePaused(dStr);
    const isToday = i === 0;
    const cls = gold ? 'day-dot gold' : (paused ? 'day-dot paused' : (isToday ? 'day-dot today' : 'day-dot'));
    const mark = gold ? '✓' : (paused ? '⏸' : (isToday ? '•' : ''));
    days.push(`
      <div class="weekly-day-item ${isToday ? 'is-today' : ''}" title="${dStr}">
        <span class="${cls}" aria-label="${label} ${gold ? 'يوم ذهبي' : (paused ? 'إجازة' : '')}">${mark}</span>
        <span class="weekly-day-label">${isToday ? 'اليوم' : label}</span>
      </div>
    `);
  }

  const canCatchUp = !isDateGolden(yest) && !isDatePaused(yest) && !(state.pauseMode && state.pauseMode.active);
  el.innerHTML = `
    <div class="weekly-strip-inner">
      <div class="weekly-dots-row" role="list" aria-label="سجل الأيام السبعة الأخيرة">${days.join('')}</div>
      ${canCatchUp ? `<button type="button" class="btn btn-ghost btn-xs catchup-btn" onclick="catchUpYesterday()" title="نسيت تسجيل ورد الأمس؟ اضغط لتداركه مجاناً">تدارك أمس ✓</button>` : ''}
    </div>
  `;
}

function renderPauseModeUI() {
  const isPaused = !!(state.pauseMode && state.pauseMode.active);
  const banner = document.getElementById('pauseModeBanner');
  const tasksEl = document.getElementById('todayTasksContainer');
  const dueEl = document.getElementById('dueTodayMergedWrap');
  const btn = document.getElementById('pauseModeToggleBtn');

  if (btn) {
    btn.textContent = isPaused ? 'العودة للورد ✓' : 'إجازة / عذر';
    btn.className = isPaused ? 'btn btn-success btn-sm' : 'btn btn-ghost btn-sm';
  }
  if (banner) {
    if (isPaused) {
      banner.style.display = 'block';
      banner.innerHTML = `
        <div class="pause-banner-box">
          <div>
            <strong>🛡️ وضع الإجازة / العذر مفعّل</strong>
            <div style="font-size:0.82rem; color:var(--text-muted); margin-top:3px;">سلسلتك محفوظة ومراجعاتك مؤجلة بهدوء دون تراكم أو تأنيب حتى تعود متى شئت.</div>
          </div>
          <button type="button" class="btn btn-gold btn-sm" onclick="togglePauseMode()">العودة للورد الآن ✓</button>
        </div>
      `;
    } else {
      banner.style.display = 'none';
      banner.innerHTML = '';
    }
  }
  if (tasksEl) tasksEl.style.display = isPaused ? 'none' : '';
  if (dueEl) dueEl.style.display = isPaused ? 'none' : '';
}

function renderGoalNudgeUI() {
  const el = document.getElementById('goalNudgeWrap');
  if (!el) return;
  if (!shouldOfferGoalNudge(state)) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  const cur = Number(state.profile.dailyMin || 45);
  const nextMin = Math.min(90, cur + 5);
  el.style.display = 'block';
  el.innerHTML = `
    <div class="goal-nudge-card">
      <div style="flex:1; min-width:200px;">
        <strong style="color:var(--accent-hi); font-size:0.88rem;">📈 اقتراح أسبوعي لطيف</strong>
        <div style="font-size:0.82rem; color:var(--text-muted); margin-top:3px;">
          ما شاء الله! انتظامك رائع هذا الأسبوع. هل تحب رفع وردك اليومي ٥ دقائق (من <strong>${cur}</strong> إلى <strong>${nextMin}</strong> دقيقة)؟
        </div>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-gold btn-sm" onclick="acceptGoalNudge()">نعم، زِد ٥ د</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="dismissGoalNudge()">لاحقاً</button>
      </div>
    </div>
  `;
}

function renderBackupReminderUI() {
  const el = document.getElementById('backupHealthNote');
  if (!el) return;
  const t = todayStr();
  const last = state.lastBackupAt;
  const daysSince = last ? diffDaysFromToday(t, last) : (state.weekStartedAt ? diffDaysFromToday(t, state.weekStartedAt) : 0);
  if (!last && daysSince >= 7) {
    el.innerHTML = `<div class="backup-nudge-inline">🛡️ لم تأخذ نسخة احتياطية بعد — احفظ تعبك بضغطة واحدة عبر «تصدير» أو «مشاركة».</div>`;
  } else if (last && daysSince >= (SR_CONFIG.backupReminderDays || 14)) {
    el.innerHTML = `<div class="backup-nudge-inline">🛡️ مرّ ${daysSince} يوماً على آخر نسخة احتياطية (${last}) — يُنصح بتحديث نسختك الآن.</div>`;
  } else if (last) {
    el.innerHTML = `<div style="font-size:0.78rem; color:var(--success); margin-bottom:8px;">✓ آخر نسخة احتياطية: ${last}</div>`;
  } else {
    el.innerHTML = '';
  }
}

function renderUxAll() {
  syncActivePauseDay();
  checkAndSyncGoldenDay();
  renderWeeklyGoldenStrip();
  renderPauseModeUI();
  renderGoalNudgeUI();
  renderBackupReminderUI();
  if (typeof renderUxSettingsUI === 'function') renderUxSettingsUI();
}

// ربط سلس مع دورة الرسم الرئيسية دون كسر coach.js
if (typeof renderAll === 'function') {
  const _prevRenderAllForUx = renderAll;
  renderAll = function () {
    _prevRenderAllForUx();
    renderUxAll();
  };
  renderUxAll();
}
