// v8: خطة واحدة لكل البرنامج + تسميع محسوب. البيانات داخل state فتدخل في النسخ الاحتياطي
function C() {
  if (!state.coach) {
    let o = {};
    try { o = JSON.parse(localStorage.getItem('rafiq_coach_v1')) || {}; } catch (e) {}
    state.coach = { share: o.withNew === false ? 0 : 0.4, pages: o.pages || {}, secs: [], done: {} };
  }
  return state.coach;
}
let quiz = null;

function memorizedPages() {
  const set = new Set(getDiagnosedMemorizedSet(state.profile));
  (state.juzList || []).forEach((j) => (j.surahs || []).forEach((s) => s.done && set.add(s.num)));
  const pages = new Set();
  SURAHS_DB.forEach((s) => { if (set.has(s.num)) for (let p = s.startPage; p <= s.endPage; p++) pages.add(p); });
  return [...pages].sort((a, b) => a - b);
}
const surahsOn = (p) => SURAHS_DB.filter((s) => s.startPage <= p && s.endPage >= p).map((s) => s.name).join('، ');

// سرعتك الفعلية: وسيط زمن آخر الصفحات المسمّعة
function pace() {
  const s = [...C().secs].sort((a, b) => a - b);
  if (s.length < 3) return { min: SR_CONFIG.minutesPerRevPageByLevel[getEffectiveLevel(state.profile)] || 7, real: false };
  return { min: Math.min(15, Math.max(1.5, s[Math.floor(s.length / 2)] / 60)), real: true };
}
function reviewQueue() {
  const t = todayStr(), rank = (p) => { const r = C().pages[p]; return !r ? 2 : r.score < 70 ? 0 : 1; };
  return memorizedPages().filter((p) => !C().pages[p] || C().pages[p].due <= t).sort((a, b) => rank(a) - rank(b) || a - b);
}
function todayPlan() {
  const time = Math.max(5, Number(state.profile.dailyMin) || 15), speed = pace(), total = memorizedPages().length;
  const share = C().share;
  const newSurah = share && time >= 10 ? resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum) : null;
  const newMin = newSurah ? Math.max(5, Math.round(time * share)) : 0, revMin = time - newMin;
  const n = total ? Math.max(1, Math.floor(revMin / speed.min)) : 0;
  const done = C().done.date === todayStr() ? C().done.n : 0;
  return { time, speed, total, newSurah, newMin, revMin, n, done, pages: reviewQueue().slice(0, Math.max(0, n - done)), weeks: n ? Math.ceil(total / (n * 6)) : 0 };
}

// الجدول الأسبوعي يتبع نفس الخطة
const baseSchedule = buildLiveSchedule;
buildLiveSchedule = function (...a) {
  const days = baseSchedule(...a);
  if (a[0] !== state.profile) return days;
  const x = todayPlan();
  if (!x.total) return days;
  return days.map((d) => {
    if (d.customEdited) return d;
    const s = x.newSurah && d.id !== 'fri';
    return { ...d, main: `مراجعة ${x.n} صفحة بترتيب «خطة النهارده» (${x.revMin} د)`, mainMin: x.revMin,
      second: s ? `حفظ جديد: سورة ${x.newSurah.name} (${x.newMin} د)` : '', secMin: s ? x.newMin : 0, solid: '', solMin: 0 };
  });
};
// صندوق التثبيت: أهم ٣ فقط في المرة، والباقي يفضل مستحق
const baseDue = getDueItems;
getDueItems = () => baseDue().sort((a, b) => a.priority - b.priority || b.overdueDays - a.overdueDays).slice(0, 3);

function strength() {
  const k = [0, 0, 0, 0];
  memorizedPages().forEach((p) => { const r = C().pages[p]; k[!r ? 3 : r.score >= 90 ? 0 : r.score >= 70 ? 1 : 2]++; });
  return `<div class="coach-bar">${['#3fae7a', '#d0a151', '#e06666', '#5a6b85'].map((c, i) => `<i style="flex:${k[i]};background:${c}"></i>`).join('')}</div>
    <p class="coach-note">متين ${k[0]}، محتاج مرور ${k[1]}، ضعيف ${k[2]}، لسه ما اتختبرش ${k[3]} (صفحة)</p>`;
}

function renderCoach() {
  const el = document.getElementById('coachCard');
  if (!el) return;
  const btn = (c, label, on = true) => `<button class="btn ${on ? '' : 'btn-outline'}" data-c="${c}">${label}</button>`;
  if (quiz) {
    const p = quiz.list[quiz.i];
    if (p === undefined) {
      const avg = Math.round(quiz.scores.reduce((a, b) => a + b, 0) / quiz.scores.length);
      el.innerHTML = `<h3>النتيجة: ${avg} من 100</h3><p>${avg >= 90 ? 'متين. هنباعد المراجعة.' : avg >= 70 ? 'محتاج مرور تاني خلال أيام.' : 'محتاج تثبيت. الصفحات الضعيفة هترجع لك بكرة.'}</p>${btn('end', 'تمام')}`;
      return;
    }
    const row = (k, label) => `<div class="coach-row"><span>${label}</span>${btn(k + '-', '−', false)}<b>${quiz[k]}</b>${btn(k + '+', '+', false)}</div>`;
    el.innerHTML = `<h3>صفحة ${p} (${surahsOn(p)})</h3><p>اقرأ أول سطر، اقفل المصحف، وكمّل من حفظك. اضغط «سجّل» أول ما تخلص علشان نعرف سرعتك.</p>
      ${row('t', 'تلقين أو غلط')}${row('w', 'توقف وتردد')}<div class="coach-row">${btn('next', `سجّل (${quiz.i + 1}/${quiz.list.length})`)}${btn('end', 'خروج', false)}</div>`;
    return;
  }
  const x = todayPlan(), need = Math.ceil(Math.ceil(x.total / 48) * x.speed.min);
  el.innerHTML = `<h3>خطة النهارده</h3><p>معاك كام دقيقة؟</p>
    <div class="coach-row">${[5, 15, 30, 60].map((m) => btn('m' + m, m, x.time === m)).join('')}</div>
    <div class="coach-row">${[[0, 'مراجعة بس'], [0.25, 'جديد قليل'], [0.4, 'متوازن'], [0.6, 'جديد أكتر']].map(([v, l]) => btn('h' + v, l, C().share === v)).join('')}</div>
    <p><b>مراجعة (${x.revMin} د):</b> ${x.pages.length ? 'صفحات ' + x.pages.join('، ') : !x.total ? 'لسه مفيش محفوظ مسجل' : x.done ? 'خلصت ورد النهارده ✓' : 'مفيش مستحق النهارده'}</p>
    ${x.newSurah ? `<p><b>جديد (${x.newMin} د):</b> سورة ${x.newSurah.name}</p>` : ''}
    ${x.weeks ? `<p class="coach-note">لفة المراجعة: حوالي ${x.weeks} أسبوع، على أساس ${x.speed.min.toFixed(1)} د للصفحة (${x.speed.real ? 'سرعتك الفعلية' : 'تقدير مبدئي'}).${x.weeks > 8 ? ` للفة في 8 أسابيع محتاج حوالي ${need} د مراجعة يوميًا.` : ''}</p>` : ''}
    <div class="coach-row">${x.pages.length ? btn('go', 'سمّع ورد المراجعة') : ''}${x.total ? btn('rand', 'اختبار عشوائي', false) : ''}</div>
    ${x.total ? strength() : ''}`;
}

function coachAction(c) {
  const start = (list) => { quiz = { list, i: 0, t: 0, w: 0, scores: [], at: Date.now() }; };
  if (c[0] === 'm') state.profile.dailyMin = Number(c.slice(1));
  else if (c[0] === 'h') C().share = Number(c.slice(1));
  else if (c === 'go') start(todayPlan().pages);
  else if (c === 'rand') start(memorizedPages().sort(() => Math.random() - 0.5).slice(0, 3));
  else if (c === 'end') quiz = null;
  else if (c === 'next') {
    const p = quiz.list[quiz.i], score = Math.max(0, 100 - 20 * quiz.t - 7 * quiz.w), old = C().pages[p];
    const ivl = score >= 90 ? Math.min(60, old && old.score >= 90 ? old.ivl * 2 : 7) : score >= 70 ? 4 : 1;
    const secs = (Date.now() - quiz.at) / 1000;
    if (secs > 30 && secs < 1200) C().secs = [...C().secs, secs].slice(-15);
    C().pages[p] = { score, ivl, due: addDaysStr(todayStr(), ivl) };
    C().done = { date: todayStr(), n: (C().done.date === todayStr() ? C().done.n : 0) + 1 };
    quiz.scores.push(score); quiz.i++; quiz.t = quiz.w = 0; quiz.at = Date.now();
    touchStreak();
  } else quiz[c[0]] = Math.max(0, quiz[c[0]] + (c[1] === '+' ? 1 : -1));
  saveState(); renderAll();
}

document.getElementById('coachCard').addEventListener('click', (e) => {
  const b = e.target.closest('[data-c]');
  if (b) coachAction(b.dataset.c);
});
const baseRenderAll = renderAll;
renderAll = function () { syncPlanAndScheduleLive(); baseRenderAll(); renderCoach(); };
renderAll();
