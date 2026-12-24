// ================= REMINDERS, HEALTH CHECK & 2-HOUR WINDOW (B5) =================
function buildSmartMessage(type) {
  const name = state.profile.name || 'حافظ القرآن';
  const curRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
  const activeS = resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum);
  const due = getDueItems();
  if (type === 'revision') return curRev ? `يا ${name}، متبقّي ${formatNum(curRev.totalPages - curRev.donePages)} وجه وتتمّ ${curRev.title}.` : `يا ${name}، خصّص ١٠ دقائق لتثبيت محفوظك اليوم.`;
  if (type === 'new') return state.activeWird ? `يا ${name}، وردك الجديد: ${state.activeWird.surahName} (${state.activeWird.passage}).` : `يا ${name}، موعد وردك القادم في ${activeS ? `سورة ${activeS.name}` : 'الحفظ الجديد'}.`;
  return due.length > 0 ? `يا ${name}، لديك ${due.length} عناصر مستحقة في صندوق التثبيت — أهمها: ${due[0].title}.` : `يا ${name}، ١٠ دقائق سرد سريع من صندوق التثبيت تحفظ لك تعب شهور.`;
}

function sendSafeSystemNotification(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return Promise.resolve(false);
  if ('serviceWorker' in navigator) {
    return navigator.serviceWorker.ready
      .then((reg) => (reg && typeof reg.showNotification === 'function')
        ? reg.showNotification(title, { body, icon: 'icon-192.png', dir: 'rtl', lang: 'ar' }).then(() => true)
        : false)
      .catch((err) => {
        console.warn('SW showNotification failed:', err);
        try { new Notification(title, { body, icon: 'icon-192.png' }); return true; } catch (e2) { console.warn(e2); return false; }
      });
  }
  try { new Notification(title, { body, icon: 'icon-192.png' }); return Promise.resolve(true); }
  catch (e) { console.warn(e); return Promise.resolve(false); }
}

function checkNotificationHealth() {
  if (!('Notification' in window)) {
    showToast('متصفحك لا يدعم إشعارات النظام — ننصح بتصدير التقويم (.ics) لضمان التنبيه 📅');
    return;
  }
  if (Notification.permission === 'granted' && 'serviceWorker' in navigator) {
    showToast('إشعاراتك مفعّلة وتعمل داخل التطبيق، وللتنبيه المؤكد عند الإغلاق استخدم تصدير (.ics) ✓');
  } else if (Notification.permission === 'denied') {
    showToast('متصفحك يمنع الإشعارات حالياً — ننصحك بزر «إضافة للتقويم (.ics)» لضمان التنبيه 📅');
  } else {
    showToast('لم يتم تفعيل إذن الإشعارات بعد — اضغط «تفعيل إشعارات الجهاز» أو صدّر للتقويم (.ics)');
  }
}

function addReminder(e) {
  e.preventDefault();
  const time = document.getElementById('remTimeInput').value;
  const type = document.getElementById('remTypeInput').value;
  if (!time) return;
  state.reminders.push({ id: 'rem_' + Date.now(), time, type, enabled: true, lastTriggeredDate: '', lastNotifiedDate: '' });
  saveState(); renderRemindersUI(); showToast('تم حفظ موعد التذكير الذكي ✓');
}

function toggleReminder(id) { const r = state.reminders.find((x) => x.id === id); if (r) { r.enabled = !r.enabled; saveState(); renderRemindersUI(); } }
function deleteReminder(id) { state.reminders = state.reminders.filter((x) => x.id !== id); saveState(); renderRemindersUI(); }

function renderRemindersUI() {
  const el = document.getElementById('remindersList');
  if (!el) return;
  const typeLabels = { revision: 'مراجعة المحفوظ', new: 'حفظ جديد / تسميع', solid: 'صندوق التثبيت' };
  el.innerHTML = state.reminders.length === 0
    ? '<div class="empty-state">لا توجد مواعيد تذكير مفعّلة حالياً.</div>'
    : state.reminders.map((r) => `
      <div class="log-item">
        <div style="flex:1;">
          <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
            <strong style="font-size:0.95rem; color:var(--accent-hi);">🔔 ${r.time}</strong>
            <span class="tag tag-gold">${typeLabels[r.type] || r.type}</span>
            ${r.enabled ? '<span class="tag tag-success">مفعّل</span>' : '<span class="tag tag-danger">متوقف</span>'}
          </div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">معاينة: «${escapeHtml(buildSmartMessage(r.type))}»</div>
        </div>
        <div style="display:flex; gap:5px;">
          <button type="button" class="btn btn-ghost btn-sm" onclick="toggleReminder('${r.id}')">${r.enabled ? 'إيقاف' : 'تفعيل'}</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="deleteReminder('${r.id}')">حذف</button>
        </div>
      </div>`).join('');
}

function requestNotifPermission(silent = false) {
  if (!('Notification' in window)) { if (!silent) showToast('استخدم زر «إضافة للتقويم (.ics)» للتنبيه الموثوق'); return; }
  Notification.requestPermission().then((res) => {
    if (!silent) showToast(res === 'granted' ? 'تم تفعيل إشعارات الجهاز بنجاح ✓' : 'ستظهر التذكيرات داخل التطبيق، ويمكنك تصدير (.ics)');
  }).catch((e) => console.warn(e));
}

function testSmartNotification() {
  const msg = buildSmartMessage(state.reminders[0] ? state.reminders[0].type : 'solid');
  sendSafeSystemNotification('رفيق التثبيت', msg).then((sent) => showToast(sent ? 'تم إرسال إشعار تجريبي على جهازك 🔔' : msg));
}

function exportRemindersIcs() {
  const active = state.reminders.filter((r) => r.enabled);
  const list = active.length > 0 ? active : [{ time: document.getElementById('remTimeInput').value || '09:00', type: document.getElementById('remTypeInput').value || 'revision' }];
  const todayCompact = todayStr().replace(/-/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rafiq Al-Tathbit//v7.2//AR', 'CALSCALE:GREGORIAN'];
  list.forEach((r, idx) => {
    const [hh, mm] = (r.time || '09:00').split(':');
    const startDT = `${todayCompact}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
    const endH = String(Math.min(23, Number(hh) + (Number(mm) + 15 >= 60 ? 1 : 0))).padStart(2, '0');
    const endM = String((Number(mm) + 15) % 60).padStart(2, '0');
    const summary = r.type === 'solid' ? 'رفيق التثبيت — صندوق التثبيت' : (r.type === 'new' ? 'رفيق التثبيت — الحفظ الجديد' : 'رفيق التثبيت — مراجعة المحفوظ');
    lines.push('BEGIN:VEVENT', `UID:rafiq-${todayCompact}-${idx}@rafiq.local`, `DTSTAMP:${todayCompact}T000000Z`, `DTSTART:${startDT}`, `DTEND:${todayCompact}T${endH}${endM}00`, 'RRULE:FREQ=DAILY', `SUMMARY:${summary}`, `DESCRIPTION:${buildSmartMessage(r.type).replace(/\n/g, ' ')}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${summary}`, 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `rafiq_reminders_${todayStr()}.ics`; a.click();
  URL.revokeObjectURL(url);
  showToast('تم تحميل ملف التقويم (.ics) — افتحه لإضافة التذكير اليومي لتقويم جهازك 📅');
}

function dismissReminderToday(id) {
  const r = state.reminders.find((x) => x.id === id);
  if (r) { r.lastTriggeredDate = todayStr(); saveState(); renderPriorityBanners(); }
}

function checkDueRemindersNow() {
  if (!state.onboarded || !state.reminders.length) return;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = todayStr();
  let notifiedAny = false;
  state.reminders.forEach((r) => {
    if (!r.enabled || r.lastTriggeredDate === today) return;
    const [rh, rm] = (r.time || '09:00').split(':').map(Number);
    const remMin = rh * 60 + rm;
    const elapsedMin = nowMin - remMin;
    if (elapsedMin >= 0) {
      // B5: إشعار النظام يُرسل فقط خلال ساعتين من الموعد، وما بعدها بانر داخلي فقط
      if (elapsedMin <= 120 && r.lastNotifiedDate !== today) {
        r.lastNotifiedDate = today;
        notifiedAny = true;
        sendSafeSystemNotification('رفيق التثبيت', buildSmartMessage(r.type));
      }
      renderPriorityBanners();
    }
  });
  if (notifiedAny) saveState();
}
setInterval(checkDueRemindersNow, 45000);

// ================= REAL-TIME TIMER (Date.now + WAKE LOCK + DYNAMIC TOAST) =================
const TIMER_MODES = {
  doctor: {
    total: 12 * 60,
    phases: [
      { start: 0, end: 120, name: 'المرحلة ١: الكشف بالقلم الرصاص', hint: 'اقرأ الوجه نظراً بصوت مسموع وعلّم على الآيات المتفلتة فقط (دقيقتان)' },
      { start: 120, end: 420, name: 'المرحلة ٢: تقوية الآيات المتفلتة فقط', hint: 'كرّر كل آية معلّم عليها ٥ مرات واربطها بما قبلها وما بعدها (٥ دقائق)' },
      { start: 420, end: 600, name: 'المرحلة ٣: الاختبار الغيبي والتصحيح السريع', hint: 'سمّع الوجه غيباً ولا ترجع للبداية لو وقفت — صحّح وأكمل (٣ دقائق)' },
      { start: 600, end: 720, name: 'المرحلة ٤: القفلة النظيفة', hint: 'تسميعة أخيرة متصلة من أول الوجه لآخره ثم انتقل للوجه التالي (دقيقتان)' }
    ]
  },
  link: { total: 6 * 60, phases: [{ start: 0, end: 360, name: 'تثبيت الجديد — ربط المقاطع', hint: 'اسرد مقاطعك الجديدة متصلة مع التركيز على نهايات وبدايات الأوجه (٦ دقائق)' }] },
  solid: { total: 10 * 60, phases: [{ start: 0, end: 600, name: 'تثبيت القديم — سرد سريع', hint: 'اقرأ ٤ إلى ٥ أوجه غيباً بسرعة متوازنة لتنشيط الذاكرة طويلة المدى (١٠ دقائق)' }] }
};

let timerMode = 'doctor', timerDurationMin = 12, timerStopwatch = false, timerStopwatchElapsed = 0, timerStartedAt = null, timerManualPhaseIdx = 0;
let timerRemaining = TIMER_MODES.doctor.total, timerEndAt = null, timerInterval = null, lastPhaseIdx = 0;
let sharedAudioCtx = null, wakeLockSentinel = null;

function buildDynamicDoctorPhases(totalMin) {
  const mins = Math.max(4, Math.min(90, Math.round(Number(totalMin) || 12)));
  const totalSec = mins * 60;
  const p1 = Math.max(60, Math.round((totalSec * 0.15) / 30) * 30);
  const p2 = Math.max(120, Math.round((totalSec * 0.45) / 30) * 30);
  const p3 = Math.max(60, Math.round((totalSec * 0.25) / 30) * 30);
  const p4 = Math.max(60, totalSec - (p1 + p2 + p3));
  const fmtM = (s) => {
    const m = s / 60;
    return Number.isInteger(m) ? `${m} د` : `${m.toFixed(1)} د`;
  };
  return {
    total: p1 + p2 + p3 + p4,
    phases: [
      { start: 0, end: p1, short: `١. كشف (${fmtM(p1)})`, name: 'المرحلة ١: الكشف بالقلم الرصاص', hint: `اقرأ الوجه نظراً بصوت مسموع وعلّم على الآيات المتفلتة فقط (${fmtM(p1)})` },
      { start: p1, end: p1 + p2, short: `٢. تقوية (${fmtM(p2)})`, name: 'المرحلة ٢: تقوية الآيات المتفلتة فقط', hint: `كرّر كل آية معلّم عليها ٥ مرات واربطها بما قبلها وما بعدها (${fmtM(p2)})` },
      { start: p1 + p2, end: p1 + p2 + p3, short: `٣. اختبار (${fmtM(p3)})`, name: 'المرحلة ٣: الاختبار الغيبي والتصحيح السريع', hint: `سمّع الوجه غيباً ولا ترجع للبداية لو وقفت — صحّح وأكمل (${fmtM(p3)})` },
      { start: p1 + p2 + p3, end: p1 + p2 + p3 + p4, short: `٤. قفلة (${fmtM(p4)})`, name: 'المرحلة ٤: القفلة النظيفة', hint: `تسميعة أخيرة متصلة من أول الوجه لآخره ثم انتقل للوجه التالي (${fmtM(p4)})` }
    ]
  };
}

function getActiveTimerConfig() {
  if (timerMode === 'doctor') return buildDynamicDoctorPhases(timerDurationMin);
  return TIMER_MODES[timerMode] || TIMER_MODES.doctor;
}

function ensureAudioContext() {
  try {
    if (!sharedAudioCtx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) sharedAudioCtx = new AC(); }
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
  } catch (e) { console.warn(e); }
}

function playChime() {
  const toggle = document.getElementById('timerSoundToggle');
  if (toggle && !toggle.checked) return;
  try { if (navigator.vibrate) navigator.vibrate([120, 60, 120]); } catch (e) {}
  try {
    ensureAudioContext(); if (!sharedAudioCtx) return;
    const osc = sharedAudioCtx.createOscillator(), gain = sharedAudioCtx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(528, sharedAudioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(792, sharedAudioCtx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.18, sharedAudioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, sharedAudioCtx.currentTime + 0.65);
    osc.connect(gain); gain.connect(sharedAudioCtx.destination);
    osc.start(); osc.stop(sharedAudioCtx.currentTime + 0.65);
  } catch (e) { console.warn(e); }
}

async function acquireWakeLock() {
  try {
    if ('wakeLock' in navigator && !wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      const lbl = document.getElementById('wakeLockStatus');
      if (lbl) lbl.textContent = 'الشاشة مضاءة ✓ (نغمة النهاية تتطلب بقاء الشاشة مفتوحة)';
      wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
    }
  } catch (e) { console.warn(e); }
}

function releaseWakeLock() {
  if (wakeLockSentinel) {
    wakeLockSentinel.release().catch(() => {}); wakeLockSentinel = null;
    const lbl = document.getElementById('wakeLockStatus'); if (lbl) lbl.textContent = '';
  }
}

function openTimerModal(mode = 'doctor') {
  if (!timerInterval) {
    if (state.doctorPrefs) {
      timerDurationMin = Number(state.doctorPrefs.durationMin) || 12;
      timerStopwatch = !!state.doctorPrefs.stopwatch;
    }
    setTimerMode(mode);
  }
  openModal('timerModal');
}

function syncDoctorPresetsUI() {
  const row = document.getElementById('doctorPresetsRow');
  if (row) row.style.display = timerMode === 'doctor' ? 'flex' : 'none';
  document.querySelectorAll('#doctorPresetsRow [data-dmin]').forEach((b) => {
    b.classList.toggle('active', !timerStopwatch && Number(b.dataset.dmin) === timerDurationMin);
  });
  const swBtn = document.getElementById('doctorStopwatchBtn');
  if (swBtn) swBtn.classList.toggle('active', !!timerStopwatch);
  const custIn = document.getElementById('doctorCustomMinInput');
  if (custIn && document.activeElement !== custIn) custIn.value = timerDurationMin;
  const extBtn = document.getElementById('timerExtendBtn');
  if (extBtn) extBtn.style.display = timerStopwatch ? 'none' : 'inline-flex';
  const nextBtn = document.getElementById('timerNextPhaseBtn');
  if (nextBtn) nextBtn.style.display = timerMode === 'doctor' ? 'inline-flex' : 'none';
}

function setDoctorDuration(mins) {
  const val = Math.max(4, Math.min(90, parseInt(mins, 10) || 12));
  timerDurationMin = val;
  timerStopwatch = false;
  if (state.doctorPrefs) { state.doctorPrefs.durationMin = val; state.doctorPrefs.stopwatch = false; saveState(); }
  setTimerMode('doctor');
}

function toggleStopwatchMode(forceOn) {
  timerStopwatch = typeof forceOn === 'boolean' ? forceOn : !timerStopwatch;
  if (state.doctorPrefs) { state.doctorPrefs.stopwatch = timerStopwatch; saveState(); }
  setTimerMode(timerMode);
}

function extendTimerByMinutes(addMin = 5) {
  if (timerStopwatch) return;
  const addSec = addMin * 60;
  timerRemaining += addSec;
  if (timerEndAt) timerEndAt += addSec * 1000;
  if (timerMode === 'doctor') timerDurationMin = Math.min(90, timerDurationMin + addMin);
  if (typeof triggerHaptic === 'function') triggerHaptic('tap');
  renderTimer();
  showToast(`تمت إضافة ${addMin} دقائق بهدوء ✓`);
}

function nextTimerPhase() {
  if (timerMode !== 'doctor') return;
  const cfg = getActiveTimerConfig();
  if (timerStopwatch) {
    timerManualPhaseIdx = (timerManualPhaseIdx + 1) % cfg.phases.length;
    playChime();
    if (typeof triggerHaptic === 'function') triggerHaptic('tap');
    renderTimer();
    return;
  }
  const elapsed = Math.max(0, cfg.total - timerRemaining);
  let curIdx = cfg.phases.findIndex((p) => elapsed >= p.start && elapsed < p.end);
  if (curIdx === -1) curIdx = cfg.phases.length - 1;
  if (curIdx < cfg.phases.length - 1) {
    const nextPhase = cfg.phases[curIdx + 1];
    timerRemaining = Math.max(1, cfg.total - nextPhase.start);
    if (timerEndAt) timerEndAt = Date.now() + timerRemaining * 1000;
    lastPhaseIdx = curIdx + 1;
    playChime();
    if (typeof triggerHaptic === 'function') triggerHaptic('tap');
    renderTimer();
  } else {
    timerRemaining = 0;
    if (timerInterval) tickTimer();
    else { updateTimerDoneActionUI(); renderTimer(); }
  }
}

function setTimerMode(mode) {
  clearInterval(timerInterval); timerInterval = null; timerEndAt = null; timerStartedAt = null; releaseWakeLock();
  timerMode = mode;
  const cfg = getActiveTimerConfig();
  timerRemaining = cfg.total;
  timerStopwatchElapsed = 0;
  timerManualPhaseIdx = 0;
  lastPhaseIdx = 0;
  document.getElementById('modeDoctor').classList.toggle('active', mode === 'doctor');
  document.getElementById('modeLink').classList.toggle('active', mode === 'link');
  document.getElementById('modeSolid').classList.toggle('active', mode === 'solid');
  document.getElementById('doctorPhasePills').style.display = mode === 'doctor' ? 'grid' : 'none';
  document.getElementById('timerDoneActionWrap').style.display = timerStopwatch ? 'block' : 'none';
  if (timerStopwatch) updateTimerDoneActionUI();
  document.getElementById('timerStartBtn').textContent = 'ابدأ الجلسة';
  syncDoctorPresetsUI();
  renderTimer();
}

function updateTimerDoneActionUI() {
  const wrap = document.getElementById('timerDoneActionWrap');
  const btn = document.getElementById('timerDoneActionBtn');
  if (!wrap || !btn) return;
  if (timerMode === 'doctor') {
    const curRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
    if (curRev) { btn.textContent = `اعتماد الوجه (+١ وجه في ${curRev.title}) ✓`; wrap.style.display = 'block'; }
    else { wrap.style.display = 'none'; }
  } else if (timerMode === 'link') {
    btn.textContent = 'تقييم ربط السورة في صندوق التثبيت ✓'; wrap.style.display = 'block';
  } else {
    btn.textContent = 'تقييم مراجعة جزء من صندوق التثبيت ✓'; wrap.style.display = 'block';
  }
}

function tickTimer() {
  if (timerStopwatch) {
    if (!timerStartedAt) return;
    timerStopwatchElapsed = Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000));
    renderTimer();
    return;
  }
  if (!timerEndAt) return;
  const secsLeft = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
  timerRemaining = secsLeft;
  if (secsLeft <= 0) {
    clearInterval(timerInterval); timerInterval = null; timerEndAt = null; releaseWakeLock();
    document.getElementById('timerStartBtn').textContent = 'ابدأ من جديد';
    updateTimerDoneActionUI();
    playChime();
    if (typeof triggerHaptic === 'function') triggerHaptic('gold');
    const doneMsg = timerMode === 'doctor' ? 'انتهت جلسة مراجعة الوجه! يمكنك اعتماده الآن ✓'
      : (timerMode === 'link' ? 'انتهت جلسة ربط الجديد! يمكنك تقييمها في صندوق التثبيت ✓' : 'انتهت جلسة تثبيت القديم! بارك الله في وقتك ✓');
    sendSafeSystemNotification('رفيق التثبيت', doneMsg);
    showToast(doneMsg);
  }
  renderTimer();
}

function toggleTimer() {
  ensureAudioContext();
  if (timerInterval) {
    tickTimer(); clearInterval(timerInterval); timerInterval = null; timerEndAt = null; timerStartedAt = null; releaseWakeLock();
    document.getElementById('timerStartBtn').textContent = 'استكمال';
  } else {
    const cfg = getActiveTimerConfig();
    if (timerStopwatch) {
      timerStartedAt = Date.now() - timerStopwatchElapsed * 1000;
      updateTimerDoneActionUI();
    } else {
      if (timerRemaining <= 0) timerRemaining = cfg.total;
      document.getElementById('timerDoneActionWrap').style.display = 'none';
      timerEndAt = Date.now() + timerRemaining * 1000;
    }
    document.getElementById('timerStartBtn').textContent = 'إيقاف مؤقت';
    acquireWakeLock();
    timerInterval = setInterval(tickTimer, 500);
    tickTimer();
  }
}

function resetTimer() {
  clearInterval(timerInterval); timerInterval = null; timerEndAt = null; timerStartedAt = null; releaseWakeLock();
  const cfg = getActiveTimerConfig();
  timerRemaining = cfg.total; timerStopwatchElapsed = 0; timerManualPhaseIdx = 0; lastPhaseIdx = 0;
  document.getElementById('timerDoneActionWrap').style.display = timerStopwatch ? 'block' : 'none';
  document.getElementById('timerStartBtn').textContent = 'ابدأ الجلسة';
  renderTimer();
}

function approveTimerPage() {
  document.getElementById('timerDoneActionWrap').style.display = 'none';
  closeModal('timerModal');
  if (timerMode === 'doctor') { quickAddRevPage(); }
  else if (timerMode === 'link') {
    const dueLink = getDueItems().find((i) => i.kind === 'new');
    const firstGroup = state.newLinkingGroups.find((g) => !g.archived);
    if (dueLink) openSrReviewModal('new', dueLink.id, dueLink.title, dueLink.overdueDays);
    else if (firstGroup) openSrReviewModal('new', firstGroup.id, firstGroup.surahName, 0);
    else { switchTab('solid'); setSolidTab('new'); }
  } else {
    const dueOld = getDueItems().find((i) => i.kind === 'old');
    const firstComp = state.juzList.find((j) => j.donePages >= j.totalPages - 0.01);
    if (dueOld) openSrReviewModal('old', dueOld.id, dueOld.title, dueOld.overdueDays);
    else if (firstComp) openSrReviewModal('old', firstComp.num, firstComp.title, 0);
    else { switchTab('solid'); setSolidTab('old'); }
  }
}

function renderTimer() {
  const displaySecs = timerStopwatch ? timerStopwatchElapsed : timerRemaining;
  const mins = String(Math.floor(displaySecs / 60)).padStart(2, '0');
  const secs = String(displaySecs % 60).padStart(2, '0');
  const clockEl = document.getElementById('timerClock');
  if (clockEl) clockEl.textContent = `${mins}:${secs}`;
  const cfg = getActiveTimerConfig();
  let pIdx = 0;
  if (timerStopwatch) {
    pIdx = Math.min(timerManualPhaseIdx, cfg.phases.length - 1);
  } else {
    const elapsed = Math.max(0, cfg.total - timerRemaining);
    pIdx = cfg.phases.findIndex((p) => elapsed >= p.start && elapsed < p.end);
    if (pIdx === -1) pIdx = cfg.phases.length - 1;
    if (timerInterval && pIdx !== lastPhaseIdx) { lastPhaseIdx = pIdx; playChime(); }
  }
  const phase = cfg.phases[pIdx];
  document.getElementById('timerPhaseName').textContent = timerStopwatch ? `${phase.name} (وقت مفتوح)` : phase.name;
  document.getElementById('timerPhaseHint').textContent = timerStopwatch ? 'خذ وقتك كاملاً وانتقل للمرحلة التالية متى شئت بدون ضغط.' : phase.hint;
  if (timerMode === 'doctor') {
    document.querySelectorAll('#doctorPhasePills .phase-pill').forEach((el, i) => {
      if (cfg.phases[i] && cfg.phases[i].short) el.textContent = timerStopwatch ? cfg.phases[i].short.replace(/\s*\([^)]*\)/, '') : cfg.phases[i].short;
      el.classList.remove('current', 'passed');
      if (i < pIdx) el.classList.add('passed');
      else if (i === pIdx) el.classList.add('current');
    });
  }
  syncDoctorPresetsUI();
}

// ================= v8.2 ACCESSIBILITY & COMFORT SETTINGS =================
function setFontScale(scale) {
  if (!['normal', 'large', 'xlarge'].includes(scale)) return;
  state.profile.fontScale = scale;
  applyUxPreferences();
  saveState();
  renderUxSettingsUI();
  showToast('تم تحديث حجم الخط ✓');
}

function toggleHapticsSetting(checked) {
  state.profile.haptics = !!checked;
  saveState();
  if (checked && typeof triggerHaptic === 'function') triggerHaptic('tap');
}

function toggleAmbientTimeSetting(checked) {
  state.profile.ambientTime = !!checked;
  applyUxPreferences();
  saveState();
}

function toggleCalmHintsSetting(checked) {
  state.profile.calmHints = !!checked;
  applyUxPreferences();
  saveState();
}

function renderUxSettingsUI() {
  const p = state.profile || {};
  const scale = p.fontScale || 'normal';
  document.querySelectorAll('[data-fscale]').forEach((b) => b.classList.toggle('active', b.dataset.fscale === scale));
  const hEl = document.getElementById('settingHapticsToggle');
  if (hEl) hEl.checked = p.haptics !== false;
  const aEl = document.getElementById('settingAmbientToggle');
  if (aEl) aEl.checked = !!p.ambientTime;
  const cEl = document.getElementById('settingCalmHintsToggle');
  if (cEl) cEl.checked = !!p.calmHints;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (timerInterval && timerEndAt) { tickTimer(); acquireWakeLock(); }
    checkDueRemindersNow();
  }
});
window.addEventListener('focus', checkDueRemindersNow);

// ================= CALCULATOR, SHEIKH REPORT, BACKUP & PWA =================
function updateCalculator() {
  const isKhatim = state.profile.mode === 'khatim';
  const newBlock = document.getElementById('calcNewPagesBlock');
  if (newBlock) newBlock.style.display = isKhatim ? 'none' : 'block';
  const sessionsPerWeek = state.profile.studyStyle === 'maqraa' ? Math.max(1, (state.profile.maqraaDays || []).length) : 2;
  const sessLbl = document.getElementById('calcSessionsLabel');
  if (sessLbl) sessLbl.textContent = `مقدار الجديد في الجلسة (${sessionsPerWeek} جلسات/أسبوع)`;

  const daily = parseInt(document.getElementById('calcDailyMin').value, 10) || 45;
  const nps = isKhatim ? 0 : (isNaN(parseFloat(document.getElementById('calcNewPages').value)) ? 1 : parseFloat(document.getElementById('calcNewPages').value));
  state.calcDailyMin = daily; state.calcNewPages = nps;

  document.getElementById('calcMinVal').textContent = `${daily} دقيقة (${daily * 7} د/أسبوع)`;
  document.getElementById('calcNewPagesVal').textContent = `${nps} وجه/جلسة (${formatNum(nps * sessionsPerWeek)} وجه/أسبوع)`;

  const weeklyTotal = daily * 7;
  const newMin = nps * sessionsPerWeek * 45;
  const revPool = Math.max(0, weeklyTotal - newMin);
  const restoreMin = revPool * 0.75, solidMin = revPool * 0.25;
  const netRevPages = restoreMin / 15;
  const remRevPages = state.juzList.filter((j) => j.track === 'revision').reduce((s, j) => s + Math.max(0, j.totalPages - j.donePages), 0);
  const remNewPages = state.juzList.filter((j) => j.track === 'new').reduce((s, j) => s + Math.max(0, j.totalPages - j.donePages), 0);

  document.getElementById('calcRevWeek').textContent = netRevPages > 0 ? `${netRevPages.toFixed(1)} وجه` : '0 وجه';
  document.getElementById('calcWeeksJuz').textContent = netRevPages >= 0.5 ? `${(20 / netRevPages).toFixed(1)} أسبوع` : 'متوقف';
  document.getElementById('calcOldMonths').textContent = remRevPages <= 0 ? 'مكتمل ✓' : (netRevPages >= 0.5 ? `${(remRevPages / (netRevPages * 4.33)).toFixed(1)} شهر` : '—');
  document.getElementById('calcNewMonths').textContent = (isKhatim || remNewPages <= 0) ? 'مكتمل ✓' : (nps > 0 ? `${(remNewPages / (nps * sessionsPerWeek * 4.33)).toFixed(1)} شهر` : 'متوقف');

  const denom = Math.max(weeklyTotal, newMin) || 1;
  document.getElementById('calcDistBar').innerHTML = `<div style="width:${(Math.min(newMin, weeklyTotal) / denom) * 100}%; background:var(--info);"></div><div style="width:${(restoreMin / denom) * 100}%; background:var(--accent-grad);"></div><div style="width:${(solidMin / denom) * 100}%; background:var(--success);"></div>`;
  document.getElementById('calcDistLegend').innerHTML = `<span><i class="dot" style="background:var(--info)"></i>الجديد: ${Math.round(newMin)} د</span><span><i class="dot" style="background:var(--accent-mid)"></i>المراجعة: ${Math.round(restoreMin)} د</span><span><i class="dot" style="background:var(--success)"></i>التثبيت: ${Math.round(solidMin)} د</span>`;
  document.getElementById('calcModeBadge').textContent = weeklyTotal < newMin ? 'عجز وقت' : (netRevPages < 3 ? 'حماية فقط' : (netRevPages < 8 ? 'متوازن' : 'إنجاز سريع'));
  document.getElementById('calcAdviceBox').innerHTML = weeklyTotal < newMin ? '⚠️ وقتك اليومي أقل من المطلوب للجديد — قلّل مقدار الجديد أو زوّد الوقت اليومي.' : (netRevPages < 3 ? '🛡️ وضع الحماية: ركّز على تثبيت ما في صندوق التثبيت.' : '⚖️ إيقاع متوازن ومستقر يجمع بين التقدم في الجديد ومراجعة القديم.');
}

// تقرير أسبوعي جاهز للمشاركة مع الشيخ أو المعلّم (C5)
function shareSheikhReport() {
  const name = state.profile.name || 'طالب القرآن';
  const totalPages = state.juzList.reduce((s, j) => s + j.totalPages, 0) || 604;
  const donePages = state.juzList.reduce((s, j) => s + Math.min(j.donePages, j.totalPages), 0);
  const recentLogs = state.maqraaLogs.slice(0, 5).map((l) => `- ${l.surahName} (${l.passage}): ${l.rating}${l.note ? ` [${l.note}]` : ''}`).join('\n');
  const weakList = [];
  Object.keys(state.solidMeta).forEach((k) => {
    const m = state.solidMeta[k];
    if (m && ((m.weakSurahs && m.weakSurahs.length) || (m.weakPages && m.weakPages.length))) {
      weakList.push(`الجزء ${k}: ${(m.weakSurahs || []).join('، ')} ${(m.weakPages || []).map((p) => 'ص ' + p).join('، ')}`.trim());
    }
  });
  const text = [
    `📋 تقرير أسبوعي — رفيق التثبيت`,
    `الاسم: ${name} | التاريخ: ${todayStr()}`,
    `إجمالي الإنجاز: ${formatNum(donePages)} / ${totalPages} وجهاً (${Math.round(donePages / totalPages * 100)}%)`,
    `سلسلة الالتزام: ${state.streak.count} أيام`,
    recentLogs ? `\nآخر حصص التسميع:\n${recentLogs}` : '',
    weakList.length ? `\nمواضع تحتاج تقوية:\n- ${weakList.join('\n- ')}` : ''
  ].filter(Boolean).join('\n');

  if (navigator.share) {
    navigator.share({ title: 'تقرير رفيق التثبيت الأسبوعي', text }).catch(() => {});
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('تم نسخ تقرير الأسبوع — يمكنك لصقه للشيخ الآن ✓')).catch(() => showToast(text));
  } else {
    showToast('التقرير جاهز في السجل');
  }
}

function exportBackup() {
  state.lastBackupAt = todayStr(); saveState(); renderPriorityBanners();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `rafiq_altathbit_v7_${todayStr()}.json`; a.click();
  URL.revokeObjectURL(url);
  showToast('تم تحميل النسخة الاحتياطية (JSON) بنجاح ✓');
}

function shareBackup() {
  state.lastBackupAt = todayStr(); saveState();
  const file = new File([JSON.stringify(state, null, 2)], `rafiq_altathbit_v7_${todayStr()}.json`, { type: 'application/json' });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ title: 'نسخة احتياطية — رفيق التثبيت', files: [file] }).catch(() => exportBackup());
  } else {
    exportBackup();
  }
}

function importBackup(e) {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data !== 'object' || (!Array.isArray(data.juzList) && !data.profile)) throw new Error('بنية الملف غير صالحة');
      if (!confirm('سيتم استبدال البيانات الحالية بمحتوى النسخة الاحتياطية (مع حفظ لقطة احتياطية تلقائية قبل ذلك). هل تريد المتابعة؟')) return;
      saveAutoSnapshot(state, 'قبل الاستيراد');
      corruptBackupKey = null;
      state = migrateState(data);
      syncPlanAndScheduleLive();
      applyTheme(state.profile.theme || 'royal', state.profile.customColors);
      saveState(); document.getElementById('onboardingOverlay').classList.remove('active');
      renderAll(); showToast('تمت استعادة بياناتك بالكامل بنجاح ✓');
    } catch (err) { console.warn('importBackup error:', err); showToast('الملف غير صالح — اختر ملف نسخة احتياطية لرفيق التثبيت'); }
  };
  reader.readAsText(file); e.target.value = '';
}

function restoreLastAutoSnapshot() {
  const snaps = getAutoSnapshots();
  if (!snaps.length) { showToast('لا توجد لقطات تلقائية محفوظة بعد'); return; }
  const latest = snaps[0];
  if (!confirm(`استعادة اللقطة المحفوظة بتاريخ ${latest.date} (${latest.reason})؟`)) return;
  corruptBackupKey = null;
  state = migrateState(latest.data);
  saveState(); renderAll(); showToast('تمت استعادة آخر لقطة تلقائية بنجاح ✓');
}

function importLegacyFromStorage() {
  const key = findLegacyStorageKey();
  if (!key) { showToast('لا توجد بيانات محفوظة من النسخ السابقة'); return; }
  try {
    saveAutoSnapshot(state, 'قبل استيراد نسخة سابقة');
    state = migrateState(JSON.parse(localStorage.getItem(key)));
    applyTheme(state.profile.theme, state.profile.customColors);
    saveState(); document.getElementById('onboardingOverlay').classList.remove('active');
    renderAll(); showToast('تم استيراد بياناتك السابقة وترقيتها بنجاح ✓');
  } catch (e) { console.warn(e); showToast('تعذّر قراءة بيانات النسخة السابقة'); }
}

function emergencyExportRaw() {
  const raw = localStorage.getItem(corruptBackupKey || STORAGE_KEY) || JSON.stringify(state);
  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `rafiq_emergency_backup_${todayStr()}.json`; a.click();
  URL.revokeObjectURL(url);
}

function openResetConfirmModal() {
  document.getElementById('resetConfirmInput').value = '';
  document.getElementById('confirmResetBtn').disabled = true;
  openModal('resetConfirmModal');
}

function executeResetAllData() {
  saveAutoSnapshot(state, 'قبل المسح الكامل');
  localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(OB_DRAFT_KEY);
  corruptBackupKey = null; state = getEmptyState();
  closeModal('resetConfirmModal'); openOnboarding(false);
  showToast('تم مسح البيانات — يمكنك بدء إعداد جديد الآن');
}

// Offline / Online + Smart PWA Install
function updateOnlineStatus() {
  const b = document.getElementById('offlineBanner');
  if (b) b.classList.toggle('show', !navigator.onLine);
}
window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);

let deferredPrompt = null;
function isRunningStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
function dismissInstallBar() {
  try { localStorage.setItem('rafiq_install_bar_dismissed', '1'); } catch (e) {}
  renderPriorityBanners();
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; renderPriorityBanners(); });
window.addEventListener('appinstalled', () => { deferredPrompt = null; renderPriorityBanners(); showToast('تم تثبيت «رفيق التثبيت» على هاتفك بنجاح ✓'); });

function handleSmartInstall() {
  if (isRunningStandalone()) { showToast('التطبيق مثبّت بالفعل على جهازك ✓'); return; }
  if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.then(() => { deferredPrompt = null; renderPriorityBanners(); }); return; }
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isInApp = /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line|Snapchat/i.test(ua);
  document.getElementById('installGuideBody').innerHTML = isInApp
    ? `<div class="calc-preview-card" style="margin-top:0;"><strong>أنت تفتح الرابط من متصفح داخلي (واتساب/تليجرام)</strong></div><ol style="padding-right:20px; font-size:0.86rem; line-height:1.9;"><li>اضغط الثلاث نقاط <strong>(⋮)</strong> أعلى الشاشة.</li><li>اختر <strong>«فتح في Chrome»</strong> (أو Safari على آيفون).</li><li>اضغط زر <strong>«تثبيت»</strong> لإضافته لشاشة هاتفك.</li></ol>`
    : (isIOS
      ? `<div class="calc-preview-card" style="margin-top:0;"><strong>تثبيت التطبيق على آيفون (Safari)</strong></div><ol style="padding-right:20px; font-size:0.86rem; line-height:1.9;"><li>اضغط زر <strong>المشاركة</strong> (المربع الذي فيه سهم لأعلى) أسفل الشاشة.</li><li>اختر <strong>«إضافة إلى الشاشة الرئيسية»</strong> ثم <strong>«إضافة»</strong>.</li></ol>`
      : `<div class="calc-preview-card" style="margin-top:0;"><strong>تثبيت التطبيق على أندرويد أو الكمبيوتر</strong></div><ol style="padding-right:20px; font-size:0.86rem; line-height:1.9;"><li>اضغط قائمة المتصفح <strong>(⋮)</strong> أعلى الشاشة.</li><li>اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«إضافة إلى الشاشة الرئيسية»</strong>.</li></ol>`);
  openModal('installGuideModal');
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW register failed:', err));
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'SW_UPDATED') {
        const up = document.getElementById('swUpdateBanner');
        if (up) up.classList.add('show');
      }
    });
  });
}

window.onerror = function (msg) {
  console.warn('Global error caught:', msg);
  const fb = document.getElementById('fatalErrorFallback');
  if (fb) fb.style.display = 'block';
};

window.RafiqCore = {
  APP_VERSION, formatLocalDate, todayStr, addDaysStr, diffDaysFromToday,
  computeSM2, recomputeJuzProgress, applyPagesAcrossJuzs, migrateState, normalizeV7State,
  buildPersonalizedPlan, buildLiveSchedule, resolveActiveRevJuz, resolveActiveNewSurah,
  estimatePagesFromAyahs, getSurahJuzForLoggedPages
};

