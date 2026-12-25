/**
 * ui/app.js — v10.0 Split-View Controller (Plan Beside World + Forest + Habits + Points + Sheikh Days)
 */
(function (root) {
  'use strict';

  const QuranData = root.QuranData;
  const Engine = root.OasisEngine;
  const Notif = root.OasisNotifications;
  const Storage = root.StorageAdapter || { loadState: async () => null, saveState: async () => {} };
  const Icons = root.OasisIcons;
  const Journey = root.OasisJourneyMap;

  const MOODS = [
    { id: 'auto', label: 'تلقائي ✦', icon: 'sun' },
    { id: 'dawn', label: 'فجر ذهبي', icon: 'sun' },
    { id: 'oasis_day', label: 'ضحى الواحة', icon: 'sun' },
    { id: 'twilight', label: 'سكون الغسق', icon: 'sunset' },
    { id: 'night', label: 'سماء الليل', icon: 'moon' }
  ];
  const WEEK_LABELS = { 6: 'السبت', 0: 'الأحد', 1: 'الاثنين', 2: 'الثلاثاء', 3: 'الأربعاء', 4: 'الخميس', 5: 'الجمعة' };

  let state = null;
  let activeTab = 'mission'; // 'mission' | 'habits' | 'city' | 'tools'
  let stageView = 'journey';
  let activeWeekBrush = 'review_only';
  let recentlyCelebratedJuz = null;
  let celebrateTimer = null;
  let lastRenderedTab = null;
  let habitNewDays = null; // null = daily, or array of 0..6
  let editingHabitDaysId = null;

  function triggerIslandCelebration(juz) {
    if (!juz) return;
    recentlyCelebratedJuz = juz;
    refreshAll();
    if (celebrateTimer) clearTimeout(celebrateTimer);
    celebrateTimer = setTimeout(() => {
      recentlyCelebratedJuz = null;
      refreshAll();
    }, 5800);
  }
  let appJourneyMode = 'hifz'; // 'hifz' | 'reading' // 'journey' | 'island'
  let selectedJuz = 1;
  let citySurahQuery = '';
  let focusTimerInterval = null;

  function $(id) { return document.getElementById(id); }

  function showToast(msg) {
    const el = $('toast-bar');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 3400);
  }

  function closeModals() {
    ['khatim-modal', 'session-modal'].forEach((id) => {
      const el = $(id);
      if (el) el.classList.remove('open');
    });
    if (focusTimerInterval) {
      clearInterval(focusTimerInterval);
      focusTimerInterval = null;
    }
  }

  async function saveState() {
    try { await Storage.saveState(state); } catch (_) {}
    if (Notif && state) {
      try { Notif.syncSchedule(state); } catch (_) {}
    }
  }

  function renderStaticIcons() {
    if ($('brand-emblem')) $('brand-emblem').innerHTML = Icons.star4(18);
    if ($('ic-khatim-top')) $('ic-khatim-top').innerHTML = Icons.khatim(16);
    if ($('ic-tab-mission')) $('ic-tab-mission').innerHTML = Icons.mission(17);
    if ($('ic-tab-habits')) $('ic-tab-habits').innerHTML = Icons.habits(17);
    if ($('ic-tab-city')) $('ic-tab-city').innerHTML = Icons.dome(17);
    if ($('ic-tab-tools')) $('ic-tab-tools').innerHTML = Icons.tools(17);
  }

  let lastResolvedMoodId = null;
  function applyMood() {
    const prefId = (state && state.profile && state.profile.mood) || 'auto';
    const btn = $('btn-mood-cycle');
    if (prefId === 'auto' && Engine.resolveAdaptiveMood) {
      const live = Engine.resolveAdaptiveMood(new Date());
      document.documentElement.setAttribute('data-mood', live.moodId);
      document.documentElement.setAttribute('data-mood-auto', 'true');
      lastResolvedMoodId = live.moodId;
      if (btn) {
        btn.innerHTML = `${Icons[live.icon](15)} <span>تلقائي • ${live.periodLabel}</span>`;
        btn.title = `يتكيّف تلقائياً مع الوقت الفعلي (${live.seasonLabel}) — اضغط للتبديل أو التثبيت اليدوي`;
      }
      return live;
    }
    const meta = MOODS.find((m) => m.id === prefId && m.id !== 'auto') || MOODS[4];
    document.documentElement.setAttribute('data-mood', meta.id);
    document.documentElement.setAttribute('data-mood-auto', 'false');
    lastResolvedMoodId = meta.id;
    if (btn) {
      btn.innerHTML = `${Icons[meta.icon](15)} <span>${meta.label}</span>`;
      btn.title = 'اضغط للتبديل بين الأجواء أو العودة للوضع التلقائي حسب الوقت';
    }
    return null;
  }

  function refreshAll() {
    const sideHost = $('side-panel-body');
    const mapHost = $('journey-map-host');
    const prevSideScroll = (sideHost && lastRenderedTab === activeTab) ? sideHost.scrollTop : 0;
    const prevMapScroll = mapHost ? mapHost.scrollTop : 0;
    const prevWinY = window.scrollY || 0;
    const today = Engine.getLocalDateKey();
    const cityData = Engine.computeAllCityStates(state, today);
    const cities = cityData.orderedCities || [];
    const activeJuz = (state.profile && state.profile.activeJuz) || 1;
    if (!selectedJuz) selectedJuz = activeJuz;

    const mastered = cities.filter((c) => (c.state || c.status) === 'mastered').length;
    const restore = cities.filter((c) => ['ruined', 'fading'].includes(c.state || c.status)).length;
    const rDataNow = appJourneyMode === 'reading' ? Engine.computeReadingCities(state) : null;
    if ($('hud-summary-chip')) {
      if (appJourneyMode === 'reading' && rDataNow) {
        const readDone = rDataNow.orderedCities.filter((c) => c.state === 'mastered').length;
        const kNum = ((state.reading && state.reading.khatmatCount) || 0) + 1;
        $('hud-summary-chip').textContent = `الختمة ${kNum} • صفحة ${rDataNow.currentPage}/٦٠٤ • ${readDone} جزء مقروء`;
      } else {
        $('hud-summary-chip').textContent = state.khatimPlan && state.khatimPlan.active
          ? `خطة الخاتم • ${mastered} متقن • ${restore} للترميم`
          : `${mastered} متقن • ${restore} يحتاج ترميم/ريّ`;
      }
    }

    const rank = Engine.getRankInfo(state.points || 0);
    if ($('hud-points-chip')) {
      $('hud-points-chip').innerHTML = `${Icons.star4(14)} <span>${rank.points} نقطة • ${rank.title}</span>`;
    }
    if ($('hud-streak-chip')) {
      $('hud-streak-chip').innerHTML = `${Icons.flame(14)} <span>${(state.streak && state.streak.current) || 0} يوم</span>`;
    }

    const hab = Engine.getTodayHabits(state, today);
    if ($('habits-badge')) $('habits-badge').textContent = `${hab.doneCount}/${hab.total}`;

    applyMood();

    // Update World Stage (Journey Map OR Hero Island OR Dedicated Full-Stage Habits Sanctuary)
    const isHabitsMode = appJourneyMode === 'habits';
    const splitEl = document.querySelector('.workspace-split');
    if (splitEl) splitEl.classList.toggle('is-habits-mode', isHabitsMode);
    const stageCtrl = document.querySelector('.stage-controls');
    if (stageCtrl) stageCtrl.hidden = isHabitsMode;

    const dir = (state.profile && state.profile.direction) || 'from_baqarah';
    $('btn-view-journey').classList.toggle('active', stageView === 'journey');
    $('btn-view-island').classList.toggle('active', stageView === 'island');
    $('journey-map-host').hidden = isHabitsMode || stageView !== 'journey';
    $('hero-island-host').hidden = isHabitsMode || stageView !== 'island';
    if ($('habits-stage-host')) $('habits-stage-host').hidden = !isHabitsMode;

    const activeSeason = Engine.getActiveSeason(state, today);
    document.documentElement.setAttribute('data-season', activeSeason.key || 'none');
    if (Journey && typeof Journey.renderSeasonOverlay === 'function') {
      Journey.renderSeasonOverlay(document.querySelector('.journey-stage'), isHabitsMode ? 'none' : (activeSeason.key || 'none'));
    }
    if ($('btn-mode-hifz')) $('btn-mode-hifz').classList.toggle('active', appJourneyMode === 'hifz');
    if ($('btn-mode-read')) $('btn-mode-read').classList.toggle('active', appJourneyMode === 'reading');
    if ($('btn-mode-habits')) $('btn-mode-habits').classList.toggle('active', isHabitsMode);

    const indStyle = (state.profile && state.profile.indicatorStyle) || 'stars';
    if (isHabitsMode) {
      renderHabitsStage(today);
    } else if (stageView === 'journey') {
      if (appJourneyMode === 'reading') {
        const rData = Engine.computeReadingCities(state);
        Journey.renderWindingJourney($('journey-map-host'), rData.orderedCities, rData.currentJuz, rData.currentJuz, 'from_baqarah', (juz) => {
          selectedJuz = juz;
          openReadingSession(juz);
        }, { indicatorStyle: indStyle, isReading: true });
      } else {
        const todayMission = Engine.generateDailyMission(state, today);
        const activeMissionJuzSet = new Set((todayMission.tasks || []).filter((t) => !t.completed).map((t) => t.juz).filter(Boolean));
        if (activeJuz) activeMissionJuzSet.add(activeJuz);
        Journey.renderWindingJourney($('journey-map-host'), cities, activeJuz, selectedJuz, dir, (juz) => {
          selectedJuz = juz;
          activeTab = 'city';
          stageView = 'island';
          refreshAll();
        }, { indicatorStyle: indStyle, isReading: false, activeMissionJuzSet, recentlyCelebratedJuz });
      }
    } else if (appJourneyMode === 'reading') {
      const rData = rDataNow || Engine.computeReadingCities(state);
      const curRCity = rData.orderedCities.find((c) => c.juz === selectedJuz) || rData.orderedCities.find((c) => c.juz === rData.currentJuz) || rData.orderedCities[0];
      Journey.renderHeroIsland(
        $('hero-island-host'),
        curRCity,
        () => { stageView = 'journey'; refreshAll(); },
        (nextJuz) => { selectedJuz = nextJuz; refreshAll(); },
        (juz) => openReadingSession(juz),
        null,
        { isReading: true }
      );
    } else {
      const curCity = cities.find((c) => c.juz === selectedJuz) || cities[0];
      Journey.renderHeroIsland(
        $('hero-island-host'),
        curCity,
        () => { stageView = 'journey'; refreshAll(); },
        (nextJuz) => { selectedJuz = nextJuz; refreshAll(); },
        (juz) => {
          const surahs = QuranData.SURAHS.filter((s) => s.juzStart <= juz && s.juzEnd >= juz);
          if (!surahs.length) return;
          const todayKey = Engine.getLocalDateKey();
          const incomplete = surahs.find((s) => {
            const r = state.progress[String(s.id)];
            return !r || (r.memorizedAyahs || 0) < s.ayahs;
          });
          const needsRev = surahs
            .map((s) => ({ s, r: state.progress[String(s.id)] }))
            .filter((x) => x.r && x.r.memorizedPages > 0)
            .sort((a, b) => Engine.computeRetrievability(a.r, todayKey, state.pause) - Engine.computeRetrievability(b.r, todayKey, state.pause));
          if (needsRev.length && (!incomplete || curCity.state === 'ruined' || curCity.state === 'fading' || curCity.state === 'mastered')) {
            openForestSession('review', needsRev[0].s.id);
          } else if (incomplete) {
            openForestSession('new', incomplete.id);
          } else {
            openForestSession('review', surahs[0].id);
          }
        },
        (juz) => openConfirmMasterJuz(juz)
      );
    }

    // Update Side Panel Tabs & Body (Always visible beside the world!)
    document.querySelectorAll('.panel-tab').forEach((t) => {
      t.classList.toggle('active', t.getAttribute('data-tab') === activeTab);
    });
    renderSidePanel(cities, today, rank);
    lastRenderedTab = activeTab;
    if (sideHost) sideHost.scrollTop = prevSideScroll;
    if (mapHost) mapHost.scrollTop = prevMapScroll;
    requestAnimationFrame(() => {
      if (sideHost && lastRenderedTab === activeTab) sideHost.scrollTop = prevSideScroll;
      if (mapHost) mapHost.scrollTop = prevMapScroll;
      if (Math.abs((window.scrollY || 0) - prevWinY) > 4) window.scrollTo(0, prevWinY);
    });
  }


  function formatHabitDaysBadge(days) {
    if (!Array.isArray(days) || days.length === 0 || days.length >= 7) return 'يومياً';
    const sorted = days.slice().sort((a, b) => a - b);
    if (sorted.length === 1 && sorted[0] === 5) return 'الجمعة فقط';
    if (sorted.length === 2 && sorted[0] === 1 && sorted[1] === 4) return 'الإثنين والخميس';
    return sorted.map((d) => WEEK_LABELS[d]).join('، ');
  }

  function renderHabitsStage(today) {
    const host = $('habits-stage-host');
    if (!host) return;
    const prevScroll = host.scrollTop;
    const hab = Engine.getTodayHabits(state, today);
    const strip = Engine.getSevenDayStrip(state, today);
    const r = 28;
    const c = 2 * Math.PI * r;
    const off = c - (hab.pct / 100) * c;
    const dayOrder = [6, 0, 1, 2, 3, 4, 5];
    const shortDay = { 6: 'س', 0: 'ح', 1: 'ن', 2: 'ث', 3: 'ر', 4: 'خ', 5: 'ج' };

    // Build 7-day auto-plan rows
    const autoMapByDay = {};
    strip.forEach((d) => {
      autoMapByDay[d.date] = Engine.getAutoPlanHabits(state, d.date);
    });
    const autoRows = hab.autoItems || [];

    // Smart suggestions with logical default days
    const smartSuggestions = [
      { title: 'قراءة سورة الكهف', days: [5], tag: 'الجمعة' },
      { title: 'صيام النفل', days: [1, 4], tag: 'الإثنين والخميس' },
      { title: 'أذكار الصباح والمساء', days: null, tag: 'يومياً' },
      { title: 'صلاة الضحى', days: null, tag: 'يومياً' },
      { title: 'قيام الليل والوتر', days: null, tag: 'يومياً' },
      { title: 'سورة الملك قبل النوم', days: null, tag: 'يومياً' },
      { title: 'الاستماع للقارئ المفضل', days: null, tag: 'يومياً' },
      { title: 'الدعاء والاستغفار', days: null, tag: 'يومياً' }
    ].filter((s) => !(hab.customItems || []).some((it) => it.title === s.title));

    const daysHeaderHtml = `
      <div class="hab-days-cols">
        ${strip.map((d) => `<div class="hab-day-col-hdr ${d.date === today ? 'is-today' : ''}"><span>${d.label}</span></div>`).join('')}
      </div>
    `;

    const autoRowsHtml = autoRows.map((a) => `
      <div class="hab-matrix-row is-auto-row">
        <div class="hab-row-info">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong class="hab-row-title">${a.title}</strong>
            <span class="hab-tag-auto">تلقائي من خطتك</span>
          </div>
          <div class="sheet-sub" style="font-size:11px;">${a.scheduled ? (a.done ? 'أُنجز اليوم تلقائياً ✓' : 'يُعلَّم تلقائياً عند إتمام وردك') : `${a.roleHint} — بلا أي تقصير`}</div>
        </div>
        <div class="hab-days-cols">
          ${strip.map((d) => {
            const match = (autoMapByDay[d.date] || []).find((x) => x.id === a.id) || { scheduled: false, done: false };
            const isT = d.date === today;
            if (!match.scheduled) {
              return `<div class="hab-cell is-off ${isT ? 'is-today' : ''}" title="غير مجدول في هذا اليوم — بلا تقصير">—</div>`;
            }
            if (match.done) {
              return `<div class="hab-cell is-done ${isT ? 'is-today' : ''}" title="تم الإنجاز ✓">${Icons.check(13)}</div>`;
            }
            if (isT) {
              return `<button type="button" class="hab-cell is-auto-go is-today" data-auto-go="${a.targetMode}" title="اضغط للانتقال لإتمام الورد">←</button>`;
            }
            return `<div class="hab-cell is-past" title="يوم سابق">·</div>`;
          }).join('')}
        </div>
      </div>
    `).join('');

    const customRowsHtml = (hab.customItems || []).map((it) => {
      const isEditing = editingHabitDaysId === it.id;
      const curDays = Array.isArray(it.days) && it.days.length ? it.days : [0, 1, 2, 3, 4, 5, 6];
      return `
        <div class="hab-matrix-row">
          <div class="hab-row-info">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong class="hab-row-title">${it.title}</strong>
              <span class="hab-tag-days">${formatHabitDaysBadge(it.days)}</span>
              <button type="button" class="hab-mini-act" data-edit-hdays="${it.id}" title="تحديد أيام هذه العادة">أيام</button>
              <button type="button" class="hab-mini-act is-del" data-del-habit="${it.id}" title="حذف العادة">×</button>
            </div>
          </div>
          <div class="hab-days-cols">
            ${strip.map((d) => {
              const sched = Engine.isHabitScheduledOn(it, d.date);
              const done = Boolean(state.habits && state.habits.log && state.habits.log[d.date] && state.habits.log[d.date][it.id]);
              const isT = d.date === today;
              if (!sched) {
                return `<div class="hab-cell is-off ${isT ? 'is-today' : ''}" title="غير مجدولة في هذا اليوم">—</div>`;
              }
              return `<button type="button" class="hab-cell ${done ? 'is-done' : ''} ${isT ? 'is-today' : ''}" data-hid="${it.id}" data-hdate="${d.date}" title="${it.title} (${d.label})">${done ? Icons.check(13) : ''}</button>`;
            }).join('')}
          </div>
          ${isEditing ? `
            <div class="hab-day-editor">
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:6px;">
                <span class="sheet-sub" style="font-size:11px;font-weight:700;">أيام التكرار:</span>
                <button type="button" class="preset-btn" style="flex:0 0 auto;min-height:26px;" data-set-hpreset="${it.id}:daily">يومياً</button>
                <button type="button" class="preset-btn" style="flex:0 0 auto;min-height:26px;" data-set-hpreset="${it.id}:mon_thu">الإثنين والخميس</button>
                <button type="button" class="preset-btn" style="flex:0 0 auto;min-height:26px;" data-set-hpreset="${it.id}:fri">الجمعة فقط</button>
              </div>
              <div class="hab-day-pills">
                ${dayOrder.map((dNum) => `<button type="button" class="hab-dpill ${curDays.includes(dNum) ? 'active' : ''}" data-toggle-hday="${it.id}:${dNum}">${WEEK_LABELS[dNum]}</button>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    const composerDays = Array.isArray(habitNewDays) && habitNewDays.length ? habitNewDays : [0, 1, 2, 3, 4, 5, 6];

    host.innerHTML = `
      <div class="habits-sanctuary">
        <div class="card hab-hero-card">
          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:14px;">
              <div style="position:relative;width:68px;height:68px;flex-shrink:0;">
                <svg viewBox="0 0 68 68" style="width:68px;height:68px;transform:rotate(-90deg);">
                  <circle cx="34" cy="34" r="${r}" fill="none" stroke="var(--surface-subtle)" stroke-width="6"></circle>
                  <circle cx="34" cy="34" r="${r}" fill="none" stroke="var(--emerald-bright)" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"></circle>
                </svg>
                <div style="position:absolute;inset:0;display:grid;place-items:center;font-weight:800;font-size:14px;color:var(--emerald-bright);">${hab.pct}%</div>
              </div>
              <div>
                <h2 style="margin:0 0 4px;font-size:18px;font-weight:800;">واحة عاداتك اليوم (${hab.doneCount}/${hab.total})</h2>
                <div class="sheet-sub">عادات خطتك تتحدّث تلقائياً مع تسميعك، والأيام غير المجدولة لا تُحسب عليك أبداً.</div>
              </div>
            </div>
            <button type="button" class="btn-secondary" id="btn-habits-back-hifz" style="min-height:36px;">← العودة لرحلة الحفظ</button>
          </div>
        </div>

        <div class="card hab-section-card">
          <div class="hab-matrix-header">
            <div class="card-title" style="margin:0;">${Icons.star4(15)} عادات خطتك التلقائية (مربوطة بجدولك الأسبوعي)</div>
            ${daysHeaderHtml}
          </div>
          ${autoRowsHtml}
        </div>

        <div class="card hab-section-card">
          <div class="hab-matrix-header">
            <div class="card-title" style="margin:0;">${Icons.habits(15)} عاداتك الخاصة (بأيام مخصصة لكل عادة)</div>
            ${daysHeaderHtml}
          </div>
          ${customRowsHtml || `<div class="sheet-sub" style="padding:12px 0;">لا توجد عادات خاصة بعد — أضف عادتك الأولى من الأسفل أو اختر من المقترحات الجاهزة.</div>`}
        </div>

        <div class="card hab-section-card">
          <div class="card-title" style="margin-bottom:8px;">+ إضافة عادة جديدة بأيامها المناسبة</div>
          <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <input type="text" id="new-habit-input" class="field-input" style="flex:1 1 220px;" placeholder="اكتب اسم العادة (مثلاً: ورد استغفار، صيام الإثنين والخميس)...">
            <button type="button" class="btn-primary" id="btn-add-habit" style="min-height:38px;padding:0 18px;">إضافة العادة</button>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            <span class="sheet-sub" style="font-size:11.5px;font-weight:700;">التكرار:</span>
            <button type="button" class="preset-btn ${!habitNewDays ? 'active' : ''}" style="flex:0 0 auto;" data-new-hpreset="daily">يومياً</button>
            <button type="button" class="preset-btn ${Array.isArray(habitNewDays) && habitNewDays.join(',') === '1,4' ? 'active' : ''}" style="flex:0 0 auto;" data-new-hpreset="mon_thu">الإثنين والخميس</button>
            <button type="button" class="preset-btn ${Array.isArray(habitNewDays) && habitNewDays.join(',') === '5' ? 'active' : ''}" style="flex:0 0 auto;" data-new-hpreset="fri">الجمعة فقط</button>
            <div class="hab-day-pills" style="margin-right:auto;">
              ${dayOrder.map((dNum) => `<button type="button" class="hab-dpill ${composerDays.includes(dNum) ? 'active' : ''}" data-new-hday="${dNum}">${shortDay[dNum]}</button>`).join('')}
            </div>
          </div>
          ${smartSuggestions.length ? `
            <div class="sheet-sub" style="margin:8px 0 6px;font-size:11.5px;">مقترحات جاهزة بأيامها بضغطة واحدة:</div>
            <div class="pill-row">
              ${smartSuggestions.map((s) => `<button type="button" class="pill-btn" style="min-height:30px;font-size:11.5px;" data-suggest-habit="${s.title}" data-suggest-days="${s.days ? s.days.join(',') : ''}">+ ${s.title} <span style="opacity:0.7;">(${s.tag})</span></button>`).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    // Bind events
    if ($('btn-habits-back-hifz')) {
      $('btn-habits-back-hifz').addEventListener('click', () => { appJourneyMode = 'hifz'; activeTab = 'mission'; refreshAll(); });
    }
    host.querySelectorAll('[data-auto-go]').forEach((b) => {
      b.addEventListener('click', () => {
        appJourneyMode = b.getAttribute('data-auto-go') === 'reading' ? 'reading' : 'hifz';
        activeTab = 'mission';
        refreshAll();
      });
    });
    host.querySelectorAll('[data-hid]').forEach((b) => {
      b.addEventListener('click', async () => {
        state = Engine.toggleHabit(state, b.getAttribute('data-hid'), b.getAttribute('data-hdate'));
        await saveState();
        refreshAll();
      });
    });
    host.querySelectorAll('[data-del-habit]').forEach((b) => {
      b.addEventListener('click', async () => {
        state = Engine.removeCustomHabit(state, b.getAttribute('data-del-habit'));
        if (editingHabitDaysId === b.getAttribute('data-del-habit')) editingHabitDaysId = null;
        await saveState();
        refreshAll();
        showToast('تم حذف العادة');
      });
    });
    host.querySelectorAll('[data-edit-hdays]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-edit-hdays');
        editingHabitDaysId = editingHabitDaysId === id ? null : id;
        renderHabitsStage(today);
      });
    });
    host.querySelectorAll('[data-set-hpreset]').forEach((b) => {
      b.addEventListener('click', async () => {
        const [id, p] = b.getAttribute('data-set-hpreset').split(':');
        const days = p === 'mon_thu' ? [1, 4] : (p === 'fri' ? [5] : null);
        state = Engine.updateHabitDays(state, id, days);
        await saveState();
        refreshAll();
      });
    });
    host.querySelectorAll('[data-toggle-hday]').forEach((b) => {
      b.addEventListener('click', async () => {
        const [id, dStr] = b.getAttribute('data-toggle-hday').split(':');
        const dNum = Number(dStr);
        const item = (state.habits && state.habits.items || []).find((x) => x.id === id);
        let cur = item && Array.isArray(item.days) && item.days.length ? item.days.slice() : [0, 1, 2, 3, 4, 5, 6];
        if (cur.includes(dNum)) {
          if (cur.length > 1) cur = cur.filter((x) => x !== dNum);
        } else {
          cur.push(dNum);
        }
        state = Engine.updateHabitDays(state, id, cur.length >= 7 ? null : cur);
        await saveState();
        refreshAll();
      });
    });
    host.querySelectorAll('[data-new-hpreset]').forEach((b) => {
      b.addEventListener('click', () => {
        const p = b.getAttribute('data-new-hpreset');
        habitNewDays = p === 'mon_thu' ? [1, 4] : (p === 'fri' ? [5] : null);
        renderHabitsStage(today);
      });
    });
    host.querySelectorAll('[data-new-hday]').forEach((b) => {
      b.addEventListener('click', () => {
        const dNum = Number(b.getAttribute('data-new-hday'));
        let cur = Array.isArray(habitNewDays) && habitNewDays.length ? habitNewDays.slice() : [0, 1, 2, 3, 4, 5, 6];
        if (cur.includes(dNum)) {
          if (cur.length > 1) cur = cur.filter((x) => x !== dNum);
        } else {
          cur.push(dNum);
        }
        habitNewDays = cur.length >= 7 ? null : cur.sort((a, b2) => a - b2);
        renderHabitsStage(today);
      });
    });
    host.querySelectorAll('[data-suggest-habit]').forEach((b) => {
      b.addEventListener('click', async () => {
        const title = b.getAttribute('data-suggest-habit');
        const dRaw = b.getAttribute('data-suggest-days');
        const days = dRaw ? dRaw.split(',').map(Number) : null;
        state = Engine.addCustomHabit(state, title, days);
        await saveState();
        refreshAll();
        showToast(`تمت إضافة «${title}» إلى واحة عاداتك ✓`);
      });
    });
    if ($('btn-add-habit')) {
      const addNow = async () => {
        const inp = $('new-habit-input');
        if (!inp || !inp.value.trim()) return;
        state = Engine.addCustomHabit(state, inp.value.trim(), habitNewDays);
        habitNewDays = null;
        await saveState();
        refreshAll();
        showToast('تمت إضافة العادة بنجاح ✓');
      };
      $('btn-add-habit').addEventListener('click', addNow);
      if ($('new-habit-input')) $('new-habit-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') addNow(); });
    }

    host.scrollTop = prevScroll;
    requestAnimationFrame(() => { host.scrollTop = prevScroll; });
  }

  function renderSidePanel(cities, today, rank) {
    const host = $('side-panel-body');
    if (!host) return;

    if (activeTab === 'mission') {
      const season = Engine.getActiveSeason(state, today);
      const seasonBanner = season && season.key !== 'none' ? `
        <div class="season-banner">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">
            <strong style="font-size:13px;">${season.title}</strong>
            <span class="done-badge">${season.badge}</span>
          </div>
          <div class="sheet-sub">${season.hint}</div>
        </div>
      ` : '';

      if (appJourneyMode === 'reading') {
        const r = state.reading || { currentPage: 1, dailyTargetPages: 5, preferredUnit: 'pages', khatmatCount: 0, log: {} };
        const curPage = Math.max(1, Math.min(604, Math.floor(r.currentPage || 1)));
        const pct = Math.min(100, Math.round((curPage / 604) * 100));
        const todayPages = (r.log && r.log[today] && r.log[today].pages) || 0;
        const targetNow = Math.max(0.5, Math.round((r.dailyTargetPages || 5) * (season.readingMultiplier || 1) * 2) / 2);
        const estDays = Math.max(1, Math.ceil(Math.max(0, 604 - curPage) / Math.max(0.5, targetNow)));
        const curJuzObj = QuranData.JUZ_CITIES.find((c) => curPage >= c.startPage && curPage <= c.endPage) || QuranData.JUZ_CITIES[0];

        host.innerHTML = `
          ${seasonBanner}
          <div class="card" style="background:linear-gradient(135deg, var(--emerald-soft), var(--gold-soft));">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <strong style="font-size:14px;">${Icons.book(16)} رحلة ورد القراءة</strong>
              <span class="done-badge">الختمة رقم ${(r.khatmatCount || 0) + 1}</span>
            </div>
            <div class="sheet-sub" style="margin-top:4px;">وصلت إلى <strong>صفحة ${curPage}</strong> من ٦٠٤ (الجزء ${curJuzObj.juz}) • المتبقي ~${estDays} يوماً</div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>

          <div class="card ${todayPages >= targetNow ? 'task-card is-done' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
              <div class="card-title" style="margin:0;">${Icons.sprout(16)} ورد قراءة اليوم (مرن للفتور والهمة)</div>
              ${todayPages >= targetNow ? `<span class="done-badge">${Icons.check(11)} أتممت الهدف</span>` : ''}
            </div>
            <div class="sheet-sub" style="margin-bottom:10px;">
              الهدف اليومي: <strong>${targetNow} وجه</strong> • قرأت اليوم: <strong>${todayPages} وجه</strong>
            </div>
            <button type="button" class="btn-primary" id="btn-start-reading" style="width:100%;">${Icons.sparkle(15)} ابدأ جلسة القراءة والتركيز</button>
          </div>

          <div class="card">
            <div class="card-title">${Icons.tools(15)} ضبط هدف ورد القراءة</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
              <div>
                <label class="sheet-sub">الصفحة الحالية (١–٦٠٤):</label>
                <input type="number" id="read-cfg-page" class="field-input" min="1" max="604" value="${curPage}" style="width:100%;margin-top:3px;">
              </div>
              <div>
                <label class="sheet-sub">الهدف اليومي (بالأوجه):</label>
                <input type="number" id="read-cfg-target" class="field-input" min="0.5" max="100" step="0.5" value="${r.dailyTargetPages || 5}" style="width:100%;margin-top:3px;">
              </div>
            </div>
            <button type="button" id="btn-save-read-cfg" class="btn-secondary" style="width:100%;min-height:36px;">حفظ إعداد ورد القراءة</button>
          </div>
        `;
        $('btn-start-reading').addEventListener('click', () => openReadingSession());
        $('btn-save-read-cfg').addEventListener('click', async () => {
          state = Engine.configureReadingPlan(state, {
            startPage: Number($('read-cfg-page').value) || 1,
            dailyTargetPages: Number($('read-cfg-target').value) || 5
          });
          await saveState();
          refreshAll();
          showToast('تم حفظ إعداد ورد القراءة بنجاح ✦');
        });
        return;
      }

      const mission = Engine.generateDailyMission(state, today);
      const tasks = mission.tasks || [];
      const newTask = tasks.find((t) => t.type === 'new') || null;
      const revTasks = tasks.filter((t) => t.type !== 'new');

      const sheikhDays = (state.profile && state.profile.sheikhDays) || [];
      const sheikhBanner = state.profile && state.profile.studyMode === 'sheikh' ? `
        <div class="card" style="background:var(--emerald-soft);border-color:var(--border-strong);">
          <div class="card-title" style="color:var(--emerald-bright);">${Icons.book(16)} جدول التسميع مع الشيخ</div>
          <div class="sheet-sub">
            أيامك: ${sheikhDays.map((d) => WEEK_LABELS[d]).join('، ') || 'غير محددة'}
            ${mission.sheikhStatus === 'today' ? ' — <strong>اليوم موعد التسميع!</strong>' : (mission.sheikhStatus === 'tomorrow' ? ' — <strong>غداً موعد التسميع (ليلة تحضير)</strong>' : '')}
          </div>
        </div>
      ` : '';

      const restDayBanner = mission.dayRole === 'rest' ? `
        <div class="all-done-banner" style="background:linear-gradient(135deg, var(--gold-soft), var(--emerald-soft));">
          <div style="font-size:13.5px;font-weight:800;color:var(--gold-bright);margin-bottom:4px;">🌿 اليوم يوم راحة مُجدول في خطتك الأسبوعية</div>
          <div class="sheet-sub" style="margin-bottom:8px;">سلسلة التزامك محفوظة بالكامل ولا يوجد أي تقصير! استرح مطمئناً أو اختر مراجعة خفيفة إن أحببت.</div>
          <button type="button" class="btn-secondary" id="btn-add-extra-rev" style="min-height:34px;font-size:12px;">+ مراجعة خفيفة اختيارية</button>
        </div>
      ` : '';

      const allDoneBanner = (mission.allDone && mission.dayRole !== 'rest') ? `
        <div class="all-done-banner">
          <div style="font-size:13.5px;font-weight:800;color:var(--done-ink);margin-bottom:4px;">${Icons.check(15)} أتممت ورد اليوم بالكامل (${mission.doneCount}/${mission.totalCount}) ✦</div>
          <div class="sheet-sub" style="margin-bottom:8px;">بارك الله في همّتك! يمكنك التوقف هنا مطمئناً أو إضافة مراجعة إضافية اختيارياً.</div>
          <button type="button" class="btn-secondary" id="btn-add-extra-rev" style="min-height:34px;font-size:12px;">+ أضف مراجعة إضافية</button>
        </div>
      ` : '';

      const lightDayBar = (!mission.allDone && mission.dayRole !== 'rest' && !mission.lightMode && tasks.length > 1) ? `
        <div style="display:flex;justify-content:flex-end;margin:-4px 0 8px;">
          <button type="button" class="pill-btn" id="btn-light-day" style="min-height:30px;font-size:11.5px;padding:0 11px;">🌿 اليوم طاقتي خفيفة (خفّف الورد)</button>
        </div>
      ` : (mission.lightMode ? `<div class="sheet-sub" style="margin:-2px 0 8px;color:var(--emerald-bright);font-weight:700;">🌿 وضع اليوم الخفيف مُفعّل — يكفيك هذا الورد اليسير بلا أي ضغط</div>` : '');

      host.innerHTML = `
        ${(() => {
          const live = Engine.resolveAdaptiveMood ? Engine.resolveAdaptiveMood(new Date()) : null;
          if (!live) return '';
          const isAuto = ((state.profile && state.profile.mood) || 'auto') === 'auto';
          const parts = live.greeting.split(' — ');
          return `<div class="time-greeting-bar"><span><strong>${parts[0]}</strong> — ${parts[1] || ''}</span><span class="time-season-pill">${isAuto ? '✦ ' + live.seasonLabel : live.seasonLabel}</span></div>`;
        })()}
        <div class="card" style="background:linear-gradient(135deg, var(--emerald-soft), var(--gold-soft));">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:13.5px;">${Icons.star4(15)} ${rank.title} (المستوى ${rank.level})</strong>
            <span class="sheet-sub" style="color:var(--gold-bright);font-weight:800;">${rank.points} / ${rank.nextMin} نقطة</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${rank.pct}%"></div></div>
          <div class="sheet-sub" style="margin-top:6px;">${mission.headline || ''}</div>
        </div>

        ${seasonBanner}
        ${sheikhBanner}
        ${restDayBanner}
        ${allDoneBanner}
        ${lightDayBar}

        ${newTask ? `
          <div class="card task-card ${newTask.completed ? 'is-done' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
              <div class="card-title" style="margin:0;">${Icons.sprout(16)} ${newTask.zoneLabel || 'ورد الحفظ الجديد'}</div>
              ${newTask.completed ? `<span class="done-badge">${Icons.check(12)} أُنجز اليوم</span>` : ''}
            </div>
            <strong style="font-size:14.5px;">سورة ${newTask.surahName}</strong>
            <div class="sheet-sub" style="margin:3px 0 10px;">${newTask.detail || ''} • الجزء ${newTask.juz}</div>
            <button type="button" class="${newTask.completed ? 'btn-secondary' : 'btn-primary'}" id="btn-run-new" style="width:100%;">
              ${newTask.completed ? 'تسجيل حفظ إضافي' : 'ابدأ جلسة الغابة والحفظ'}
            </button>
          </div>
        ` : ''}

        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px;">
            <div class="card-title" style="margin:0;">${Icons.dome(16)} ورد المراجعة والترميم (${revTasks.filter((x) => x.completed).length}/${revTasks.length})</div>
          </div>
          ${revTasks.length ? revTasks.map((item) => `
            <div class="surah-item ${item.completed ? 'is-mastered' : ''}">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:13px;">${(item.surahName.startsWith('الجزء') || item.surahName.startsWith('من ')) ? item.surahName : `سورة ${item.surahName}`}</strong>
                  ${item.completed ? `<span class="done-badge">${Icons.check(11)} تم ${item.retrievability || 100}%</span>` : `<span class="sheet-sub" style="font-weight:700;">ثبات ${item.retrievability || 0}%</span>`}
                </div>
                <div class="sheet-sub">الجزء ${item.juz} • ${item.zoneLabel || 'مراجعة'}${item.suggestedPages ? ` • ${item.suggestedPages} وجه` : ''}</div>
                ${item.detail && (item.bundleSurahIds || item.segFromPage) ? `<div class="sheet-sub" style="font-size:11px;color:var(--gold-bright);margin-top:2px;">${item.detail}</div>` : ''}
              </div>
              <button type="button" class="${item.completed ? 'btn-secondary' : 'btn-primary'}" style="min-height:34px;padding:0 12px;font-size:12px;" data-rev-surah="${item.surahId}" data-rev-idx="${revTasks.indexOf(item)}">
                ${item.completed ? 'إعادة' : 'تسميع'}
              </button>
            </div>
          `).join('') : `<div class="sheet-sub">لا توجد مراجعات مستحقة اليوم — انقر أي محطة على خريطة الرحلة لمراجعتها.</div>`}
        </div>
      `;

      const runNew = $('btn-run-new');
      if (runNew && newTask) runNew.addEventListener('click', () => openForestSession('new', newTask.surahId, newTask));
      host.querySelectorAll('[data-rev-surah]').forEach((b) => {
        b.addEventListener('click', () => {
          const rIdx = Number(b.getAttribute('data-rev-idx'));
          const hint = Number.isFinite(rIdx) && revTasks[rIdx] ? revTasks[rIdx] : null;
          openForestSession('review', Number(b.getAttribute('data-rev-surah')), hint);
        });
      });
      const btnExtra = $('btn-add-extra-rev');
      if (btnExtra) {
        btnExtra.addEventListener('click', async () => {
          const res = Engine.addExtraReviewTask(state, today);
          state = res.state;
          await saveState();
          refreshAll();
          showToast(res.added ? `أُضيفت مراجعة إضافية: ${res.added.surahName}` : 'لا توجد سور إضافية مستحقة حالياً');
        });
      }
      const btnLight = $('btn-light-day');
      if (btnLight) {
        btnLight.addEventListener('click', async () => {
          state = Engine.activateLightDayMode(state, today);
          await saveState();
          refreshAll();
          showToast('تم تفعيل وضع اليوم الخفيف 🌿 يكفيك ورد يسير بلا أي ضغط');
        });
      }
    } else if (activeTab === 'habits') {
      const hab = Engine.getTodayHabits(state, today);
      const r = 26;
      const circ = 2 * Math.PI * r;
      const offset = circ - (hab.pct / 100) * circ;
      const days = Engine.getSevenDayStrip(state, today);
      const hLog = (state.habits && state.habits.log) || {};

      host.innerHTML = `
        <div class="habits-hero">
          <div class="habit-ring-wrap">
            <svg width="64" height="64" viewBox="0 0 64 64">
              <circle class="habit-ring-bg" cx="32" cy="32" r="${r}"></circle>
              <circle class="habit-ring-fg" cx="32" cy="32" r="${r}" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
            </svg>
            <div class="habit-ring-val">${hab.pct}%</div>
          </div>
          <div>
            <strong style="font-size:13.5px;">أنجزت ${hab.doneCount} من ${hab.total} عادات اليوم</strong>
            <div class="sheet-sub">كل عادة تُضاف لها +١٠ نقاط تعمير</div>
          </div>
        </div>

        ${hab.items.length ? `<div style="overflow-x:auto;">
          <table class="habit-matrix">
            <thead>
              <tr>
                <th>العادة</th>
                ${days.map((d) => `<th class="${d.isToday ? 'is-today' : ''}">${d.label}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${hab.items.map((it) => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                      <span>${it.title}</span>
                      <button type="button" class="habit-del-btn" title="حذف العادة" data-del-habit="${it.id}">✕</button>
                    </div>
                  </td>
                  ${days.map((d) => {
                    const checked = Boolean(hLog[d.date] && hLog[d.date][it.id]);
                    return `<td><button type="button" class="h-cell-btn ${checked ? 'checked' : ''}" data-hid="${it.id}" data-hdate="${d.date}">${checked ? Icons.check(13) : ''}</button></td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>` : `<div class="card"><div class="sheet-sub" style="text-align:center;padding:8px 0;">لا توجد عادات مضافة حالياً — أضف عادتك الخاصة أدناه أو اختر من الاقتراحات السريعة بضغطة ✦</div></div>`}

        <div style="display:flex;gap:6px;margin-top:10px;">
          <input type="text" id="new-habit-input" class="field-input" placeholder="اكتب أي عادة خاصة بك..." style="flex:1;">
          <button type="button" id="btn-add-habit" class="btn-primary" style="min-height:40px;padding:0 14px;">إضافة</button>
        </div>
        <div class="card" style="margin-top:10px;">
          <div class="card-title" style="font-size:12px;">${Icons.plus(14)} اقتراحات سريعة (اختيارية بضغطة)</div>
          <div class="pill-row">
            ${(Engine.SUGGESTED_HABITS || [])
              .filter((sg) => !hab.items.some((x) => x.title === sg.title))
              .map((sg) => `<button type="button" class="pill-btn" data-suggest-habit="${sg.title}">+ ${sg.title}</button>`)
              .join('') || '<span class="sheet-sub">أضفت كل الاقتراحات الجاهزة — يمكنك كتابة أي عادة خاصة بك أعلاه.</span>'}
          </div>
        </div>
      `;

      host.querySelectorAll('[data-hid]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          state = Engine.toggleHabit(state, btn.getAttribute('data-hid'), btn.getAttribute('data-hdate'));
          await saveState();
          refreshAll();
        });
      });
      host.querySelectorAll('[data-del-habit]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          state = Engine.removeCustomHabit(state, btn.getAttribute('data-del-habit'));
          await saveState();
          refreshAll();
        });
      });
      host.querySelectorAll('[data-suggest-habit]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          state = Engine.addCustomHabit(state, btn.getAttribute('data-suggest-habit'));
          await saveState();
          refreshAll();
          showToast('تمت إضافة العادة إلى جدولك ✓');
        });
      });
      $('btn-add-habit').addEventListener('click', async () => {
        const inp = $('new-habit-input');
        if (!inp || !inp.value.trim()) return;
        state = Engine.addCustomHabit(state, inp.value.trim());
        await saveState();
        refreshAll();
      });
    } else if (activeTab === 'city') {
      const city = cities.find((c) => c.juz === selectedJuz) || cities[0];
      const normQ = (str) => String(str || '').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim();
      const qClean = normQ(citySurahQuery).replace(/^ال/, '');
      const surahs = qClean
        ? QuranData.SURAHS.filter((s) => {
            const n = normQ(s.name);
            return n.includes(qClean) || n.replace(/^ال/, '').includes(qClean) || String(s.id) === qClean;
          }).slice(0, 14)
        : QuranData.SURAHS.filter((s) => s.juzStart <= city.juz && s.juzEnd >= city.juz);
      const st = city.state || city.status || 'virgin';
      const meta = Journey.STATUS_META[st] || Journey.STATUS_META.virgin;

      host.innerHTML = `
        <div style="margin-bottom:8px;">
          <input type="text" id="city-surah-search" class="field-input" style="width:100%;" value="${citySurahQuery.replace(/"/g, '&quot;')}" placeholder="بحث سريع في كل السور (اكتب أول حرفين مثلاً: مل، كه، يو)..." autocomplete="off">
        </div>
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
            <strong>الجزء ${city.juz} — ${city.cityName || city.title || ''}</strong>
            <span class="station-status-tag ${meta.cls}">${meta.label}</span>
          </div>
          <div class="sheet-sub" style="margin-bottom:${st !== 'mastered' ? '8px' : '0'};">تغطية الحفظ ${Math.round(city.coveragePercent || 0)}% • الثبات والإتقان الفعلي ${Math.round(city.masteryScore || 0)}%</div>
          ${st !== 'mastered' ? `<button type="button" class="done-badge" id="city-mark-mastered" style="cursor:pointer;padding:5px 10px;">${Icons.check(12)} تحديد الجزء ${city.juz} كمتقن بالكامل ✦</button>` : ''}
        </div>
        ${surahs.map((s) => {
          const rec = state.progress[String(s.id)];
          const memAyahs = rec ? (rec.memorizedAyahs || Math.round((rec.memorizedPages / s.pages) * s.ayahs)) : 0;
          const covPct = Math.min(100, Math.round((memAyahs / s.ayahs) * 100));
          const isVirgin = !rec || rec.memorizedPages <= 0;
          const stabPct = isVirgin ? 0 : Math.round(Engine.computeRetrievability(rec, today, state.pause) * 100);
          const isSolid = !isVirgin && stabPct >= 75;
          const needsRestore = !isVirgin && stabPct < 45;
          const barPct = isVirgin ? 0 : stabPct;
          return `
            <div class="surah-item ${isSolid ? 'is-mastered' : ''}">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:13px;">سورة ${s.name}</strong>
                  ${isSolid ? `<span class="surah-check-badge">${Icons.check(11)} مثبّتة ${stabPct}%</span>` : ''}
                  ${needsRestore ? `<span class="station-status-tag st-ruined">ثبات ${stabPct}% • ترميم</span>` : ''}
                  ${!isVirgin && !isSolid && !needsRestore ? `<span class="station-status-tag st-fading">ثبات ${stabPct}% • ريّ</span>` : ''}
                </div>
                <div class="sheet-sub">
                  ${isVirgin ? `لم يبدأ حفظها (${s.ayahs} آية)` : `محفوظ ${memAyahs}/${s.ayahs} آية (${covPct}%) • الثبات الحالي ${stabPct}%`}
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${barPct}%"></div></div>
              </div>
              <div style="display:flex;gap:5px;flex-shrink:0;">
                ${covPct < 100 ? `<button type="button" class="btn-primary" style="min-height:32px;padding:0 10px;font-size:11.5px;" data-cnew="${s.id}">حفظ</button>` : ''}
                ${!isVirgin ? `<button type="button" class="${needsRestore ? 'btn-primary' : 'btn-secondary'}" style="min-height:32px;padding:0 10px;font-size:11.5px;" data-crev="${s.id}">${needsRestore ? 'ترميم' : 'مراجعة'}</button>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      `;

      host.querySelectorAll('[data-cnew]').forEach((b) => b.addEventListener('click', () => openForestSession('new', Number(b.getAttribute('data-cnew')))));
      host.querySelectorAll('[data-crev]').forEach((b) => b.addEventListener('click', () => openForestSession('review', Number(b.getAttribute('data-crev')))));
      if ($('city-mark-mastered')) $('city-mark-mastered').addEventListener('click', () => openConfirmMasterJuz(city.juz));
      const cSearch = $('city-surah-search');
      if (cSearch) {
        cSearch.addEventListener('input', () => {
          citySurahQuery = cSearch.value;
          const pos = cSearch.selectionStart || citySurahQuery.length;
          renderSidePanel(cities, today, rank);
          const nextEl = $('city-surah-search');
          if (nextEl) { nextEl.focus(); nextEl.setSelectionRange(pos, pos); }
        });
      }
    } else {
      const strip = Engine.getSevenDayStrip(state, today);
      host.innerHTML = `
        <div class="card">
          <div class="card-title">${Icons.flame(16)} استمرارية آخر ٧ أيام</div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:5px;text-align:center;">
            ${strip.map((d) => `
              <div style="padding:7px 2px;border-radius:10px;background:${d.active ? 'var(--emerald-soft)' : 'var(--surface-subtle)'};border:1px solid ${d.active ? 'var(--emerald-bright)' : 'var(--border)'};">
                <div style="font-size:10px;color:var(--ink-muted);">${d.label}</div>
                <div style="margin-top:3px;">${d.active ? Icons.star4(13) : '•'}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-title">${Icons.book(15)} جدولك الأسبوعي الذكي</div>
          <div class="sheet-sub" style="margin-bottom:6px;">اختر قالباً جاهزاً، أو اختر نوع اليوم من الفرشاة ثم المس الأيام لتلوينها مباشرة:</div>
          <div class="preset-row">
            <button type="button" class="preset-btn" data-tool-preset="balanced">متوازن (الجمعة مراجعة)</button>
            <button type="button" class="preset-btn" data-tool-preset="light">خفيف (يومان راحة)</button>
            <button type="button" class="preset-btn" data-tool-preset="sheikh_plan">مسار الشيخ</button>
          </div>
          <div class="brush-bar" role="group" aria-label="فرشاة نوع اليوم">
            ${[
              { k: 'hifz_review', l: 'حفظ+مر' },
              { k: 'review_only', l: 'مراجعة' },
              { k: 'sheikh', l: 'مع الشيخ' },
              { k: 'rest', l: 'راحة 🌿' }
            ].map((b) => `<button type="button" class="brush-pill ${activeWeekBrush === b.k ? 'active' : ''}" data-brush="${b.k}" data-tool-brush="${b.k}">${b.l}</button>`).join('')}
          </div>
          <div class="weekly-grid">
            ${[6, 0, 1, 2, 3, 4, 5].map((d) => {
              const sched = (state.profile && state.profile.weeklySchedule) || Engine.buildDefaultWeeklySchedule(state.profile && state.profile.journey, state.profile && state.profile.studyMode, state.profile && state.profile.sheikhDays, state.profile && state.profile.dailyMinutes);
              const role = sched[d] || 'hifz_review';
              const roleLbl = { hifz_review: 'حفظ+مر', review_only: 'مراجعة', sheikh: 'الشيخ', rest: 'راحة' }[role] || 'حفظ+مر';
              return `<button type="button" class="week-day-chip" data-tool-wday="${d}" data-role="${role}">
                <span class="wd-name">${WEEK_LABELS[d]}</span>
                <span class="wd-role">${roleLbl}</span>
              </button>`;
            }).join('')}
          </div>
        </div>

        <div class="card">
          <div class="card-title">${Icons.compass(15)} استراتيجية المراجعة اليومية</div>
          <div class="sheet-sub" style="margin-bottom:8px;">تُجمَّع السور القصيرة وتُقسَّم السور الطويلة تلقائياً حسب وقتك في كل الاستراتيجيات:</div>
          <div class="pill-row">
            ${[
              { k: 'balanced', t: 'الربط + التثبيت الذكي' },
              { k: 'cycle', t: 'الدورة المنتظمة' },
              { k: 'restoration', t: 'الترميم الهادئ (جزء بجزء)' }
            ].map((o) => `<button type="button" class="pill-btn ${((state.profile && state.profile.reviewStrategy) || 'balanced') === o.k ? 'active' : ''}" data-rev-strat="${o.k}">${o.t}</button>`).join('')}
          </div>
        </div>

        ${(() => {
          if (!Notif) return '';
          const ncfg = (state.profile && state.profile.notifications) || { enabled: false, wakeHour: 8, quietStartHour: 22 };
          const plan = Notif.buildSmartNotificationPlan(state, new Date());
          const perm = Notif.getPermissionStatus();
          const wakeOpts = [6, 7, 8, 9, 10].map((h) => `<button type="button" class="pill-btn ${Number(ncfg.wakeHour || 8) === h ? 'active' : ''}" data-notif-wake="${h}">${h} ص</button>`).join('');
          const queueHtml = plan.suppressed
            ? `<p class="sheet-sub" style="margin-top:6px;">${plan.reason}</p>`
            : `<div class="notif-queue-list">${plan.items.map((it) => `
                <div class="notif-queue-item">
                  <div>
                    <strong>${it.title}</strong>
                    <span class="sheet-sub">${it.priorityLabel} • ${it.body}</span>
                  </div>
                  <span class="notif-queue-time">${it.timeLabel}</span>
                </div>
              `).join('')}</div>`;
          const capNote = Notif.isCapacitorLocalAvailable()
            ? 'وضع تطبيق أندرويد: إشعارات أوفلاين ١٠٠٪ على مستوى النظام.'
            : 'تعمل أوفلاين عبر التطبيق/المتصفح، وجاهزة تلقائياً لمنبّه النظام عند تحويله لـ APK.';
          return `
        <div class="card" id="tools-notif-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <div class="card-title" style="margin-bottom:0;">${Icons.star4(15)} الإشعارات الذكية الأوفلاين</div>
            <span class="done-badge" style="font-size:10.5px;">${ncfg.enabled ? 'مفعّلة ✦' : 'متوقفة'}</span>
          </div>
          <p class="sheet-sub" style="margin-bottom:8px;">تبدأ بعاداتك أولاً عند الاستيقاظ («عاداتك سر حياتك»)، ثم ترتّب الباقي حسب الأهمية بأوقات طبيعية متغيرة، وتصمت في أيام الراحة وعند إتمام الورد.</p>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            <button type="button" id="btn-toggle-notif" class="${ncfg.enabled ? 'btn-secondary' : 'btn-primary'}" style="flex:1;min-height:36px;font-size:12px;">${ncfg.enabled ? 'إيقاف الإشعارات' : 'تفعيل الإشعارات الذكية'}</button>
            <button type="button" id="btn-test-notif" class="btn-secondary" style="min-height:36px;font-size:12px;padding:0 12px;">جرّب إشعار الآن</button>
          </div>
          <div style="margin-bottom:6px;">
            <span class="sheet-sub" style="display:block;margin-bottom:4px;">وقت الاستيقاظ التقريبي (لإشعار العادات الأول):</span>
            <div class="pill-row">${wakeOpts}</div>
          </div>
          <span class="sheet-sub" style="display:block;margin-top:8px;font-weight:700;color:var(--ink);">جدول أولويات اليوم (بأوقات متغيرة تلقائياً):</span>
          ${queueHtml}
          <p class="sheet-sub" style="margin-top:7px;font-size:10.5px;opacity:0.85;">${capNote}${perm === 'denied' ? ' (إذن الإشعارات محظور في إعدادات المتصفح)' : ''}</p>
        </div>`;
        })()}

        <div class="card">
          <div class="card-title">${Icons.star4(15)} شكل مؤشر التقدم على الجزيرة</div>
          <div class="pill-row">
            ${[
              { k: 'stars', t: 'نجوم الصحة المتحركة ✦' },
              { k: 'bar', t: 'شريط التعمير' },
              { k: 'ring', t: 'حلقة النور' },
              { k: 'none', t: 'هادئ (بدون)' }
            ].map((o) => `<button type="button" class="pill-btn ${((state.profile && state.profile.indicatorStyle) || 'stars') === o.k ? 'active' : ''}" data-ind-style="${o.k}">${o.t}</button>`).join('')}
          </div>
        </div>

        <div class="card" style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" id="tool-help-guide" class="btn-primary">؟ دليل استخدام التطبيق</button>
          <button type="button" id="tool-khatim" class="btn-gold">${Icons.khatim(16)} فتح خطة الخاتم</button>
          <button type="button" id="tool-pause" class="btn-secondary">${state.pause && state.pause.active ? 'إلغاء وضع الإجازة' : 'تفعيل وضع الإجازة'}</button>
          <button type="button" id="tool-export" class="btn-secondary">تصدير نسخة احتياطية JSON</button>
          <button type="button" id="tool-import" class="btn-secondary">استيراد نسخة احتياطية</button>
          <button type="button" id="tool-reboard" class="btn-secondary">إعادة إعداد الرحلة وأيام الشيخ</button>
        </div>
      `;

      host.querySelectorAll('[data-tool-preset]').forEach((b) => {
        b.addEventListener('click', async () => {
          const p = b.getAttribute('data-tool-preset');
          const revOnly = state.profile && (state.profile.journey === 'khatim' || state.profile.journey === 'returning');
          const base = revOnly ? 'review_only' : 'hifz_review';
          let sched;
          if (p === 'balanced') sched = { 0: base, 1: base, 2: base, 3: base, 4: base, 5: 'review_only', 6: base };
          else if (p === 'light') sched = { 0: base, 1: 'review_only', 2: base, 3: 'review_only', 4: base, 5: 'rest', 6: 'rest' };
          else sched = { 0: base, 1: base, 2: 'sheikh', 3: base, 4: base, 5: 'review_only', 6: 'sheikh' };
          state = Engine.updateWeeklySchedule(state, sched, today);
          await saveState();
          refreshAll();
          showToast('تم تطبيق القالب الأسبوعي بنجاح ✦');
        });
      });
      host.querySelectorAll('[data-tool-brush]').forEach((b) => {
        b.addEventListener('click', () => {
          activeWeekBrush = b.getAttribute('data-tool-brush');
          host.querySelectorAll('[data-tool-brush]').forEach((x) => x.classList.toggle('active', x === b));
        });
      });
      host.querySelectorAll('[data-tool-wday]').forEach((b) => {
        b.addEventListener('click', async () => {
          const d = Number(b.getAttribute('data-tool-wday'));
          const sched = Object.assign({}, (state.profile && state.profile.weeklySchedule) || Engine.buildDefaultWeeklySchedule(state.profile && state.profile.journey, state.profile && state.profile.studyMode, state.profile && state.profile.sheikhDays, state.profile && state.profile.dailyMinutes));
          sched[d] = activeWeekBrush || 'hifz_review';
          state = Engine.updateWeeklySchedule(state, sched, today);
          await saveState();
          refreshAll();
          showToast(`تم ضبط يوم ${WEEK_LABELS[d]} بلمسة واحدة ✦`);
        });
      });
      
      const togNotifBtn = $('btn-toggle-notif');
      if (togNotifBtn && Notif) {
        togNotifBtn.addEventListener('click', async () => {
          if (!state.profile.notifications) state.profile.notifications = { enabled: false, wakeHour: 8, quietStartHour: 22 };
          if (!state.profile.notifications.enabled) {
            const perm = await Notif.requestPermission();
            state.profile.notifications.enabled = true;
            await saveState();
            refreshAll();
            if (perm === 'granted' || perm === 'native') {
              showToast('تم تفعيل الإشعارات الذكية — ستصلك العادات أولاً ثم الأهم فالأهم ✦');
            } else {
              showToast('تم حفظ جدول الإشعارات الذكي (فعّل إذن الإشعارات في المتصفح لتظهر على الهاتف)');
            }
          } else {
            state.profile.notifications.enabled = false;
            await saveState();
            refreshAll();
            showToast('تم إيقاف الإشعارات الذكية');
          }
        });
      }
      const testNotifBtn = $('btn-test-notif');
      if (testNotifBtn && Notif) {
        testNotifBtn.addEventListener('click', async () => {
          await Notif.requestPermission();
          const res = await Notif.sendTestNotification(state);
          if (res.delivered) {
            showToast(`أُرسل إشعار تجريبي: «${res.item.title}»`);
          } else {
            showToast(`معاينة الإشعار: ${res.item.title} — ${res.item.body}`);
          }
        });
      }
      host.querySelectorAll('[data-notif-wake]').forEach((b) => b.addEventListener('click', async () => {
        if (!state.profile.notifications) state.profile.notifications = { enabled: false, wakeHour: 8, quietStartHour: 22 };
        state.profile.notifications.wakeHour = Number(b.getAttribute('data-notif-wake')) || 8;
        await saveState();
        refreshAll();
        showToast(`تم ضبط بداية الصباح على ${state.profile.notifications.wakeHour} صباحاً`);
      }));

      host.querySelectorAll('[data-rev-strat]').forEach((b) => {
        b.addEventListener('click', async () => {
          state = Engine.updateReviewStrategy(state, b.getAttribute('data-rev-strat'), today);
          await saveState();
          refreshAll();
          showToast('تم تحديث استراتيجية المراجعة وتعديل ورد اليوم تلقائياً ✦');
        });
      });
      host.querySelectorAll('[data-ind-style]').forEach((b) => {
        b.addEventListener('click', async () => {
          state.profile.indicatorStyle = b.getAttribute('data-ind-style');
          await saveState();
          refreshAll();
          showToast('تم تحديث شكل مؤشر الجزيرة ✦');
        });
      });
      if ($('tool-help-guide')) $('tool-help-guide').addEventListener('click', openHelpGuideModal);
      $('tool-khatim').addEventListener('click', openKhatimModal);
      $('tool-pause').addEventListener('click', async () => {
        state = Engine.togglePauseMode(state, 'إجازة مؤقتة', today);
        await saveState();
        refreshAll();
        showToast(state.pause.active ? 'تم تفعيل وضع الإجازة وتجميد التآكل' : 'تم استئناف الرحلة بنجاح');
      });
      $('tool-export').addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rafiq-altathbit-${today}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('تم تحميل النسخة الاحتياطية');
      });
      $('tool-import').addEventListener('click', () => $('hidden-import-input').click());
      $('tool-reboard').addEventListener('click', launchOnboarding);
    }
  }

  // ---------- Forest-Style 3-Stage Focus Session (Setup -> Focus -> Evaluate -> Confirmed!) ----------
  function openForestSession(mode, surahId, taskHint) {
    closeModals();
    const s = QuranData.getSurah(surahId);
    if (!s) return;
    const rec = state.progress[String(s.id)];
    const curAyah = rec ? (rec.memorizedAyahs || Math.round((rec.memorizedPages / s.pages) * s.ayahs)) : 0;
    const modal = $('session-modal');

    let targetMinutes = 25;
    let remainingSeconds = targetMinutes * 60;
    let elapsedSeconds = 0;
    let phase = 'setup'; // 'setup' | 'running' | 'paused' | 'evaluate' | 'confirmed'
    let unit = (state.profile && state.profile.preferredUnit) || 'ayahs';
    let mistakes = 0;
    let confirmSummary = null;

    let draftFrom = taskHint && taskHint.ayahFrom ? taskHint.ayahFrom : Math.min(s.ayahs, curAyah + 1);
    let draftTo = taskHint && taskHint.ayahTo ? taskHint.ayahTo : Math.min(s.ayahs, draftFrom + 9);
    let draftPages = 1;
    let draftHizb = '0.25';

    function captureDraftInputs() {
      const elFrom = $('ses-from');
      const elTo = $('ses-to');
      const elPages = $('ses-pages');
      const elHizb = $('ses-hizb');
      if (elFrom) draftFrom = Number(elFrom.value) || draftFrom;
      if (elTo) draftTo = Number(elTo.value) || draftTo;
      if (elPages) draftPages = Number(elPages.value) || draftPages;
      if (elHizb) draftHizb = elHizb.value || draftHizb;
    }

    function stopTimer() {
      if (focusTimerInterval) {
        clearInterval(focusTimerInterval);
        focusTimerInterval = null;
      }
    }

    function getStageKey() {
      if (phase === 'setup') return 'virgin';
      if (phase === 'evaluate' || phase === 'confirmed') return 'mastered';
      const total = Math.max(1, targetMinutes * 60);
      const ratio = elapsedSeconds / total;
      if (ratio >= 0.75 || elapsedSeconds >= 45) return 'mastered';
      if (ratio >= 0.25 || elapsedSeconds >= 12) return 'seedling';
      return 'virgin';
    }

    function formatClock(sec) {
      const safe = Math.max(0, sec);
      const mm = String(Math.floor(safe / 60)).padStart(2, '0');
      const ss = String(safe % 60).padStart(2, '0');
      return `${mm}:${ss}`;
    }

    function startTicking() {
      stopTimer();
      phase = 'running';
      drawSession();
      focusTimerInterval = setInterval(() => {
        if (remainingSeconds > 0) {
          remainingSeconds -= 1;
          elapsedSeconds += 1;
        }
        const el = $('timer-readout');
        if (el) el.textContent = formatClock(remainingSeconds);
        const img = $('forest-stage-img');
        if (img) img.src = Journey.getIslandArt(getStageKey());
        if (remainingSeconds <= 0) {
          stopTimer();
          phase = 'evaluate';
          drawSession();
          showToast('اكتمل وقت الجلسة! قيّم أداءك الآن لاعتماد التقدم ✦');
        }
      }, 1000);
    }

    async function commitEvaluatedSession() {
      captureDraftInputs();
      stopTimer();
      const today = Engine.getLocalDateKey();
      const mins = Math.max(1, Math.round((elapsedSeconds || targetMinutes * 60) / 60));

      if (mode === 'new') {
        const payload = { surahId: s.id, minutes: mins };
        if (unit === 'ayahs') {
          payload.ayahFrom = Math.max(1, Math.min(s.ayahs, Number(draftFrom) || 1));
          payload.ayahTo = Math.max(payload.ayahFrom, Math.min(s.ayahs, Number(draftTo) || payload.ayahFrom));
        } else if (unit === 'pages') {
          payload.pagesCount = Number(draftPages) || 1;
        } else {
          payload.hizbFraction = Number(draftHizb) || 0.25;
        }
        const prevSurahId = state.profile ? state.profile.activeSurahId : s.id;
        const res = Engine.logNewMemorization(state, payload, today);
        state = res.state;
        const hab = Engine.getTodayHabits(state, today);
        const hNewItem = hab.items.find((i) => i.id === 'h_new'); if (hNewItem && !hNewItem.done) state = Engine.toggleHabit(state, 'h_new', today);
        const nextActive = state.profile ? state.profile.activeSurahId : s.id;
        const updatedRec = state.progress[String(s.id)];
        const covPct = updatedRec ? Math.min(100, Math.round(((updatedRec.memorizedAyahs || 0) / s.ayahs) * 100)) : 100;
        selectedJuz = s.juzStart;
        await saveState();
        refreshAll();

        const nextS = nextActive && nextActive !== prevSurahId ? QuranData.getSurah(nextActive) : null;
        confirmSummary = {
          title: nextS ? `أتممت سورة ${s.name} ١٠٠٪ ✦` : `تم تسجيل حفظك في سورة ${s.name} ✓`,
          detail: nextS
            ? `انتقلنا تلقائياً إلى سورة ${nextS.name} لتبدأ من الآية ١ في الجلسة القادمة.`
            : `نسبة تغطية سورة ${s.name} الآن ${covPct}% (${updatedRec ? updatedRec.memorizedAyahs : s.ayahs}/${s.ayahs} آية).`,
          points: res.pointsEarned || 20
        };
        triggerIslandCelebration(s.juzStart || selectedJuz);
        phase = 'confirmed';
        drawSession();
      } else {
        const prevPct = rec ? Math.round(Engine.computeRetrievability(rec, today, state.pause) * 100) : 0;
        const res = Engine.logReview(state, {
          surahId: s.id,
          mistakes,
          minutes: mins,
          bundleSurahIds: taskHint && taskHint.bundleSurahIds ? taskHint.bundleSurahIds : undefined,
          segFromPage: taskHint && taskHint.segFromPage ? taskHint.segFromPage : undefined,
          segToPage: taskHint && taskHint.segToPage ? taskHint.segToPage : undefined
        }, today);
        if (res.rejected) {
          showToast(res.reason || 'ابدأ بحفظ السورة أولاً قبل مراجعتها');
          return;
        }
        state = res.state;
        const hab = Engine.getTodayHabits(state, today);
        const hRevItem = hab.items.find((i) => i.id === 'h_rev'); if (hRevItem && !hRevItem.done) state = Engine.toggleHabit(state, 'h_rev', today);
        const updatedRec = state.progress[String(s.id)];
        const afterPct = updatedRec ? Math.round(Engine.computeRetrievability(updatedRec, today, state.pause) * 100) : 100;
        selectedJuz = s.juzStart;
        await saveState();
        refreshAll();

        confirmSummary = {
          title: `تم اعتماد مراجعة سورة ${s.name} ✓`,
          detail: `ارتفع ثبات السورة من ${prevPct}% إلى ${afterPct}% • المراجعة القادمة: ${updatedRec ? updatedRec.nextReview : 'قريباً'}.`,
          points: res.pointsEarned || 20
        };
        triggerIslandCelebration(s.juzStart || selectedJuz);
        phase = 'confirmed';
        drawSession();
      }
    }

    function drawSession() {
      const stageArt = Journey.getIslandArt(getStageKey());
      const stepIdx = phase === 'setup' ? 1 : (phase === 'running' || phase === 'paused' ? 2 : 3);
      const stepperHtml = `
        <div class="session-stepper">
          <div class="step-pill ${stepIdx === 1 ? 'active' : 'done'}">١. الإعداد</div>
          <div class="step-pill ${stepIdx === 2 ? 'active' : (stepIdx > 2 ? 'done' : '')}">٢. التركيز</div>
          <div class="step-pill ${stepIdx === 3 ? 'active' : ''}">٣. التقييم والاعتماد</div>
        </div>
      `;

      let bodyHtml = '';
      let footerHtml = '';

      if (phase === 'setup') {
        const rangeBlock = mode === 'new' ? `
          <div class="card">
            <div class="card-title">مقدار الحفظ في سورة ${s.name} (إجمالي ${s.ayahs} آية)</div>
            <div class="pill-row" style="margin-bottom:9px;">
              <button type="button" class="pill-btn ${unit === 'ayahs' ? 'active' : ''}" data-su="ayahs">بالآيات</button>
              <button type="button" class="pill-btn ${unit === 'pages' ? 'active' : ''}" data-su="pages">بالوجه</button>
              <button type="button" class="pill-btn ${unit === 'hizb' ? 'active' : ''}" data-su="hizb">بالربع / الحزب</button>
            </div>
            ${unit === 'ayahs' ? `
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label class="sheet-sub">من آية:</label>
                <input type="number" id="ses-from" class="field-input" min="1" max="${s.ayahs}" value="${draftFrom}" style="width:82px;">
                <label class="sheet-sub">إلى آية:</label>
                <input type="number" id="ses-to" class="field-input" min="1" max="${s.ayahs}" value="${draftTo}" style="width:82px;">
              </div>
            ` : unit === 'pages' ? `
              <div style="display:flex;align-items:center;gap:8px;">
                <label class="sheet-sub">عدد الأوجه:</label>
                <input type="number" id="ses-pages" class="field-input" min="0.25" max="${s.pages}" step="0.25" value="${draftPages}" style="width:88px;">
              </div>
            ` : `
              <select id="ses-hizb" class="field-select">
                <option value="0.25" ${draftHizb === '0.25' ? 'selected' : ''}>ربع حزب (٢.٥ وجه)</option>
                <option value="0.5" ${draftHizb === '0.5' ? 'selected' : ''}>نصف حزب (٥ أوجه)</option>
                <option value="1" ${draftHizb === '1' ? 'selected' : ''}>حزب كامل (١٠ أوجه)</option>
              </select>
            `}
          </div>
        ` : '';

        bodyHtml = `
          <div class="forest-stage-wrap">
            <div class="forest-ring"><img id="forest-stage-img" class="island-img" src="${stageArt}" alt="الواحة"></div>
            <div class="forest-timer-digits" id="timer-readout">${formatClock(remainingSeconds)}</div>
          </div>
          <div class="card">
            <div class="card-title">${Icons.clock(15)} اختر مدة الجلسة قبل الانطلاق</div>
            <div class="pill-row" style="margin-bottom:8px;">
              ${[10, 15, 25, 45, 60].map((m) => `
                <button type="button" class="pill-btn ${targetMinutes === m ? 'active' : ''}" data-dur="${m}">${m} دقيقة</button>
              `).join('')}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <label class="sheet-sub">أو مدة مخصصة (بالدقائق):</label>
              <input type="number" id="ses-custom-mins" class="field-input" min="1" max="180" value="${targetMinutes}" style="width:82px;">
            </div>
          </div>
          ${rangeBlock}
        `;
        footerHtml = `
          <button type="button" class="btn-secondary" id="skip-to-eval">${Icons.check(14)} أتممتها بالفعل ← انتقل للتقييم</button>
          <button type="button" class="btn-primary" id="start-session">${Icons.sparkle(15)} انطلاق الجلسة</button>
        `;
      } else if (phase === 'running' || phase === 'paused') {
        bodyHtml = `
          <div class="forest-stage-wrap">
            <div class="forest-ring"><img id="forest-stage-img" class="island-img" src="${stageArt}" alt="نمو الواحة"></div>
            <div class="forest-timer-digits" id="timer-readout">${formatClock(remainingSeconds)}</div>
            <div class="sheet-sub" style="margin-top:6px;">
              ${phase === 'running' ? 'ركّز الآن في مصحفك — واحتك تنمو تدريجياً مع وقتك' : 'الجلسة متوقفة مؤقتاً — يمكنك الاستئناف أو الانتقال للتقييم'}
            </div>
          </div>
        `;
        footerHtml = `
          <button type="button" class="btn-secondary" id="cancel-session">إلغاء الجلسة</button>
          <button type="button" class="btn-secondary" id="pause-session">${phase === 'running' ? 'إيقاف مؤقت' : 'استئناف'}</button>
          <button type="button" class="btn-primary" id="go-to-eval">${Icons.check(15)} أنهيت الآن ← انتقل للتقييم</button>
        `;
      } else if (phase === 'evaluate') {
        if (mode === 'review') {
          const today = Engine.getLocalDateKey();
          const impact = Engine.previewReviewImpact(state, s.id, mistakes, today);
          bodyHtml = `
            <div class="card">
              <div class="card-title">${Icons.dome(16)} التقييم الصادق لمراجعة سورة ${s.name}</div>
              <div class="sheet-sub" style="margin-bottom:9px;">اختر عدد أخطائك بصدق ليحسب التطبيق موعد المراجعة الأمثل:</div>
              <div class="pill-row">
                ${[
                  { v: 0, t: '٠ أخطاء (متقن)' },
                  { v: 2, t: '١–٢ خطأ (جيد)' },
                  { v: 4, t: '٣–٤ أخطاء (متوسط)' },
                  { v: 6, t: '٥+ أخطاء (يحتاج تكرار)' }
                ].map((o) => `<button type="button" class="pill-btn ${mistakes === o.v ? 'active' : ''}" data-mk="${o.v}">${o.t}</button>`).join('')}
              </div>
              ${impact ? `
                <div class="impact-preview-box">
                  <strong>أثر هذا التقييم على سورة ${s.name}:</strong><br>
                  الثبات سيرتفع من <strong>${impact.beforePct}%</strong> إلى <strong>${impact.afterPct}%</strong> • المراجعة القادمة بعد <strong>${impact.daysUntil} يوم</strong> (${impact.nextReview}).
                </div>
              ` : ''}
            </div>
          `;
        } else {
          bodyHtml = `
            <div class="card">
              <div class="card-title">${Icons.sprout(16)} تأكيد مقدار الحفظ في سورة ${s.name}</div>
              <div class="pill-row" style="margin-bottom:9px;">
                <button type="button" class="pill-btn ${unit === 'ayahs' ? 'active' : ''}" data-su="ayahs">بالآيات</button>
                <button type="button" class="pill-btn ${unit === 'pages' ? 'active' : ''}" data-su="pages">بالوجه</button>
                <button type="button" class="pill-btn ${unit === 'hizb' ? 'active' : ''}" data-su="hizb">بالربع / الحزب</button>
              </div>
              ${unit === 'ayahs' ? `
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <label class="sheet-sub">من آية:</label>
                  <input type="number" id="ses-from" class="field-input" min="1" max="${s.ayahs}" value="${draftFrom}" style="width:82px;">
                  <label class="sheet-sub">إلى آية:</label>
                  <input type="number" id="ses-to" class="field-input" min="1" max="${s.ayahs}" value="${draftTo}" style="width:82px;">
                </div>
              ` : unit === 'pages' ? `
                <div style="display:flex;align-items:center;gap:8px;">
                  <label class="sheet-sub">عدد الأوجه:</label>
                  <input type="number" id="ses-pages" class="field-input" min="0.25" max="${s.pages}" step="0.25" value="${draftPages}" style="width:88px;">
                </div>
              ` : `
                <select id="ses-hizb" class="field-select">
                  <option value="0.25" ${draftHizb === '0.25' ? 'selected' : ''}>ربع حزب (٢.٥ وجه)</option>
                  <option value="0.5" ${draftHizb === '0.5' ? 'selected' : ''}>نصف حزب (٥ أوجه)</option>
                  <option value="1" ${draftHizb === '1' ? 'selected' : ''}>حزب كامل (١٠ أوجه)</option>
                </select>
              `}
            </div>
          `;
        }
        footerHtml = `
          <button type="button" class="btn-secondary" id="back-to-setup">رجوع</button>
          <button type="button" class="btn-primary" id="finish-session">${Icons.check(15)} اعتماد وتثبيت النتيجة</button>
        `;
      } else {
        bodyHtml = `
          <div class="celebration-card">
            <div class="celebration-icon">${Icons.check(28)}</div>
            <h3 style="margin:0 0 6px;font-size:16.5px;">${confirmSummary ? confirmSummary.title : 'تم الاعتماد بنجاح ✓'}</h3>
            <div class="sheet-sub" style="margin-bottom:10px;">${confirmSummary ? confirmSummary.detail : ''}</div>
            <span class="done-badge">+${confirmSummary ? confirmSummary.points : 20} نقطة تقدم ✦</span>
          </div>
        `;
        footerHtml = `
          <button type="button" class="btn-primary" id="done-close-session" style="width:100%;">العودة إلى الخطة والخريطة</button>
        `;
      }

      modal.innerHTML = `
        <div class="sheet">
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${mode === 'new' ? Icons.sprout(19) : Icons.dome(19)} ${mode === 'new' ? 'جلسة حفظ' : 'جلسة مراجعة وترميم'} — سورة ${s.name}</h2>
              <div class="sheet-sub">الجزء ${s.juzStart} • ${s.ayahs} آية</div>
            </div>
            <button type="button" class="icon-btn" id="close-session">${Icons.close(15)}</button>
          </div>
          ${phase !== 'confirmed' ? stepperHtml : ''}
          ${bodyHtml}
          <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px;">
            ${footerHtml}
          </div>
        </div>
      `;
      modal.classList.add('open');

      $('close-session').addEventListener('click', closeModals);
      modal.querySelectorAll('[data-dur]').forEach((b) => b.addEventListener('click', () => {
        captureDraftInputs();
        targetMinutes = Number(b.getAttribute('data-dur')) || 25;
        remainingSeconds = targetMinutes * 60;
        drawSession();
      }));
      const customMins = $('ses-custom-mins');
      if (customMins) {
        customMins.addEventListener('input', () => {
          const v = Math.max(1, Math.min(180, Number(customMins.value) || 25));
          targetMinutes = v;
          remainingSeconds = v * 60;
          const el = $('timer-readout');
          if (el) el.textContent = formatClock(remainingSeconds);
        });
      }
      modal.querySelectorAll('[data-su]').forEach((b) => b.addEventListener('click', () => {
        captureDraftInputs();
        unit = b.getAttribute('data-su');
        drawSession();
      }));
      modal.querySelectorAll('[data-mk]').forEach((b) => b.addEventListener('click', () => {
        mistakes = Number(b.getAttribute('data-mk'));
        drawSession();
      }));

      if ($('start-session')) $('start-session').addEventListener('click', () => {
        captureDraftInputs();
        remainingSeconds = Math.max(1, targetMinutes) * 60;
        elapsedSeconds = 0;
        startTicking();
      });
      if ($('skip-to-eval')) $('skip-to-eval').addEventListener('click', () => {
        captureDraftInputs();
        stopTimer();
        phase = 'evaluate';
        drawSession();
      });
      if ($('go-to-eval')) $('go-to-eval').addEventListener('click', () => {
        captureDraftInputs();
        stopTimer();
        phase = 'evaluate';
        drawSession();
      });
      if ($('back-to-setup')) $('back-to-setup').addEventListener('click', () => {
        captureDraftInputs();
        stopTimer();
        phase = 'setup';
        drawSession();
      });
      if ($('pause-session')) $('pause-session').addEventListener('click', () => {
        if (phase === 'running') {
          stopTimer();
          phase = 'paused';
          drawSession();
        } else {
          startTicking();
        }
      });
      if ($('cancel-session')) $('cancel-session').addEventListener('click', () => {
        closeModals();
        showToast('أُلغيت الجلسة قبل اكتمالها');
      });
      if ($('finish-session')) $('finish-session').addEventListener('click', commitEvaluatedSession);
      if ($('done-close-session')) $('done-close-session').addEventListener('click', closeModals);
    }

    drawSession();
  }


  // ---------- Direct "Mark Whole Juz Mastered ✦" Confirmation ----------
  function openConfirmMasterJuz(juzNum) {
    closeModals();
    const modal = $('session-modal');
    const jCity = QuranData.JUZ_CITIES.find((c) => c.juz === Number(juzNum));
    modal.innerHTML = `
      <div class="sheet">
        <div class="sheet-header">
          <div>
            <h2 class="sheet-title">${Icons.star4(18)} تحديد الجزء ${juzNum} كمتقن بالكامل</h2>
            <div class="sheet-sub">${jCity ? jCity.name : ''}</div>
          </div>
          <button type="button" class="icon-btn" id="close-mj">${Icons.close(15)}</button>
        </div>
        <div class="impact-preview-box" style="margin-top:0;margin-bottom:14px;">
          هل أنت متقن للجزء <strong>${juzNum}</strong> بالكامل دون الحاجة لمراجعة سوره الآن؟<br>
          سيتم تثبيت جميع سوره بنسبة <strong>١٠٠٪</strong>، وتحويل الجزيرة فوراً إلى <strong>واحة مزهرة ✦</strong>، وجدولة مراجعته المتباعدة بعد <strong>١٤ يوماً</strong>.
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn-secondary" id="cancel-mj">إلغاء</button>
          <button type="button" class="btn-primary" id="confirm-mj">${Icons.check(15)} نعم، ثبّت الجزء كمتقن ✦</button>
        </div>
      </div>
    `;
    modal.classList.add('open');
    $('close-mj').addEventListener('click', closeModals);
    $('cancel-mj').addEventListener('click', closeModals);
    $('confirm-mj').addEventListener('click', async () => {
      const today = Engine.getLocalDateKey();
      const res = Engine.markJuzMastered(state, juzNum, today);
      state = res.state;
      selectedJuz = Number(juzNum);
      await saveState();
      closeModals();
      refreshAll();
      showToast(`أحسنت! تم تثبيت الجزء ${juzNum} كمتقن ✦ (+${res.pointsEarned} نقطة • المراجعة القادمة بعد ١٤ يوماً)`);
    });
  }


  // ---------- Forest-Style Flexible Reading Session (ورد القراءة المرن) ----------
  function openReadingSession(juzHint) {
    closeModals();
    const modal = $('session-modal');
    const r = state.reading || { currentPage: 1, dailyTargetPages: 5, preferredUnit: 'pages' };
    let targetMinutes = 20;
    let remainingSeconds = targetMinutes * 60;
    let elapsedSeconds = 0;
    let phase = 'setup'; // 'setup' | 'running' | 'paused' | 'log' | 'confirmed'
    let unit = r.preferredUnit || 'pages';
    let draftPages = r.dailyTargetPages || 5;
    let draftHizb = '0.5';
    let draftAyahs = 25;
    let summary = null;

    function stopTimer() {
      if (focusTimerInterval) { clearInterval(focusTimerInterval); focusTimerInterval = null; }
    }
    function fmt(sec) {
      const s = Math.max(0, sec);
      return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
    function capture() {
      if ($('rd-pages')) draftPages = Number($('rd-pages').value) || draftPages;
      if ($('rd-hizb')) draftHizb = $('rd-hizb').value || draftHizb;
      if ($('rd-ayahs')) draftAyahs = Number($('rd-ayahs').value) || draftAyahs;
    }
    function startTicking() {
      stopTimer();
      phase = 'running';
      draw();
      focusTimerInterval = setInterval(() => {
        if (remainingSeconds > 0) { remainingSeconds -= 1; elapsedSeconds += 1; }
        const el = $('timer-readout');
        if (el) el.textContent = fmt(remainingSeconds);
        if (remainingSeconds <= 0) {
          stopTimer();
          phase = 'log';
          draw();
          showToast('اكتمل وقت القراءة! سجّل ما قرأته الآن ✦');
        }
      }, 1000);
    }

    async function commitRead() {
      capture();
      stopTimer();
      const today = Engine.getLocalDateKey();
      const mins = Math.max(1, Math.round((elapsedSeconds || targetMinutes * 60) / 60));
      const payload = { minutes: mins };
      if (unit === 'pages') payload.pagesCount = Math.max(0.25, Number(draftPages) || 1);
      else if (unit === 'hizb') payload.hizbFraction = Number(draftHizb) || 0.25;
      else payload.ayahsCount = Math.max(1, Number(draftAyahs) || 10);

      const res = Engine.logReadingSession(state, payload, today);
      state = res.state;
      await saveState();
      refreshAll();
      summary = {
        title: res.khatmahCompleted ? `مبارك! أتممت الختمة رقم ${res.khatmatCount} ✦` : `تقبّل الله تلاوتك ✓ (+${res.addedPages} وجه)`,
        detail: `وصلت الآن إلى صفحة ${res.newPage} من ٦٠٤ • المتبقي نحو ${res.estDaysLeft} يوماً للختمة.`,
        points: res.pointsEarned
      };
      phase = 'confirmed';
      draw();
    }

    function draw() {
      const stageArt = Journey.getIslandArt(phase === 'setup' ? 'virgin' : (phase === 'confirmed' ? 'mastered' : 'seedling'));
      const amountCard = `
        <div class="card">
          <div class="card-title">مقدار ما قرأته (مرن لأيام الفتور أو الهمة العالية)</div>
          <div class="pill-row" style="margin-bottom:8px;">
            <button type="button" class="pill-btn ${unit === 'pages' ? 'active' : ''}" data-ru="pages">بالصفحات</button>
            <button type="button" class="pill-btn ${unit === 'hizb' ? 'active' : ''}" data-ru="hizb">بالربع / الحزب</button>
            <button type="button" class="pill-btn ${unit === 'ayahs' ? 'active' : ''}" data-ru="ayahs">بالآيات</button>
          </div>
          ${unit === 'pages' ? `
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <label class="sheet-sub">عدد الأوجه المقروءة:</label>
              <input type="number" id="rd-pages" class="field-input" min="0.25" max="100" step="0.25" value="${draftPages}" style="width:90px;">
            </div>
          ` : unit === 'hizb' ? `
            <select id="rd-hizb" class="field-select">
              <option value="0.25" ${draftHizb === '0.25' ? 'selected' : ''}>ربع حزب (٢.٥ وجه)</option>
              <option value="0.5" ${draftHizb === '0.5' ? 'selected' : ''}>نصف حزب (٥ أوجه)</option>
              <option value="1" ${draftHizb === '1' ? 'selected' : ''}>حزب كامل (١٠ أوجه)</option>
              <option value="2" ${draftHizb === '2' ? 'selected' : ''}>جزء كامل (٢٠ وجهاً)</option>
            </select>
          ` : `
            <div style="display:flex;align-items:center;gap:8px;">
              <label class="sheet-sub">عدد الآيات المقروءة:</label>
              <input type="number" id="rd-ayahs" class="field-input" min="1" max="500" value="${draftAyahs}" style="width:90px;">
            </div>
          `}
        </div>
      `;

      let body = '';
      let foot = '';
      if (phase === 'setup') {
        body = `
          <div class="forest-stage-wrap">
            <div class="forest-ring"><img class="island-img" src="${stageArt}" alt="جلسة القراءة"></div>
            <div class="forest-timer-digits" id="timer-readout">${fmt(remainingSeconds)}</div>
          </div>
          <div class="card">
            <div class="card-title">${Icons.clock(15)} مدة جلسة القراءة والتركيز</div>
            <div class="pill-row">
              ${[10, 15, 20, 30, 45].map((m) => `<button type="button" class="pill-btn ${targetMinutes === m ? 'active' : ''}" data-rdur="${m}">${m} دقيقة</button>`).join('')}
            </div>
          </div>
          ${amountCard}
        `;
        foot = `
          <button type="button" class="btn-secondary" id="rd-quick-log">${Icons.check(14)} قرأت بالفعل ← اعتماد</button>
          <button type="button" class="btn-primary" id="rd-start">${Icons.sparkle(15)} انطلاق جلسة القراءة</button>
        `;
      } else if (phase === 'running' || phase === 'paused') {
        body = `
          <div class="forest-stage-wrap">
            <div class="forest-ring"><img class="island-img" src="${stageArt}" alt="نمو الواحة"></div>
            <div class="forest-timer-digits" id="timer-readout">${fmt(remainingSeconds)}</div>
            <div class="sheet-sub" style="margin-top:6px;">استمتع بتلاوتك بهدوء وتركيز كامل</div>
          </div>
        `;
        foot = `
          <button type="button" class="btn-secondary" id="rd-cancel">إلغاء</button>
          <button type="button" class="btn-secondary" id="rd-pause">${phase === 'running' ? 'إيقاف مؤقت' : 'استئناف'}</button>
          <button type="button" class="btn-primary" id="rd-to-log">${Icons.check(15)} أنهيت ← تسجيل ما قرأت</button>
        `;
      } else if (phase === 'log') {
        body = amountCard;
        foot = `
          <button type="button" class="btn-secondary" id="rd-back">رجوع</button>
          <button type="button" class="btn-primary" id="rd-commit">${Icons.check(15)} اعتماد ورد القراءة</button>
        `;
      } else {
        body = `
          <div class="celebration-card">
            <div class="celebration-icon">${Icons.check(28)}</div>
            <h3 style="margin:0 0 6px;font-size:16.5px;">${summary ? summary.title : 'تم الاعتماد ✓'}</h3>
            <div class="sheet-sub" style="margin-bottom:10px;">${summary ? summary.detail : ''}</div>
            <span class="done-badge">+${summary ? summary.points : 15} نقطة ✦</span>
          </div>
        `;
        foot = `<button type="button" class="btn-primary" id="rd-done-close" style="width:100%;">العودة إلى رحلة القراءة</button>`;
      }

      modal.innerHTML = `
        <div class="sheet">
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${Icons.book(19)} جلسة ورد القراءة والتركيز${juzHint ? ` — الجزء ${juzHint}` : ''}</h2>
              <div class="sheet-sub">صفحة ${Math.floor((state.reading && state.reading.currentPage) || r.currentPage || 1)} من ٦٠٤</div>
            </div>
            <button type="button" class="icon-btn" id="rd-close">${Icons.close(15)}</button>
          </div>
          ${body}
          <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px;">${foot}</div>
        </div>
      `;
      modal.classList.add('open');

      $('rd-close').addEventListener('click', closeModals);
      modal.querySelectorAll('[data-rdur]').forEach((b) => b.addEventListener('click', () => {
        capture();
        targetMinutes = Number(b.getAttribute('data-rdur')) || 20;
        remainingSeconds = targetMinutes * 60;
        draw();
      }));
      modal.querySelectorAll('[data-ru]').forEach((b) => b.addEventListener('click', () => {
        capture();
        unit = b.getAttribute('data-ru');
        draw();
      }));
      if ($('rd-start')) $('rd-start').addEventListener('click', () => { capture(); remainingSeconds = targetMinutes * 60; elapsedSeconds = 0; startTicking(); });
      if ($('rd-quick-log')) $('rd-quick-log').addEventListener('click', () => { capture(); phase = 'log'; draw(); });
      if ($('rd-pause')) $('rd-pause').addEventListener('click', () => { if (phase === 'running') { stopTimer(); phase = 'paused'; draw(); } else { startTicking(); } });
      if ($('rd-cancel')) $('rd-cancel').addEventListener('click', closeModals);
      if ($('rd-to-log')) $('rd-to-log').addEventListener('click', () => { stopTimer(); phase = 'log'; draw(); });
      if ($('rd-back')) $('rd-back').addEventListener('click', () => { phase = 'setup'; draw(); });
      if ($('rd-commit')) $('rd-commit').addEventListener('click', commitRead);
      if ($('rd-done-close')) $('rd-done-close').addEventListener('click', closeModals);
    }
    draw();
  }

  // ---------- Built-In Usage Guide Modal (دليل استخدام التطبيق) ----------

  // ---------- Interactive Live Spotlight Walkthrough Tour (Inside & Outside Every Icon!) ----------
  function startInteractiveTour() {
    closeModals();
    const existing = document.getElementById('tour-overlay-root');
    if (existing) existing.remove();

    const steps = [
      {
        sel: '.journey-mode-switch',
        title: '١. المساحات الثلاث المستقلة',
        text: 'من هنا تتنقل بحرية بين ٣ عوالم مستقلة وهادئة: «الحفظ» لخريطة الجزر ووردك اليومي، «القراءة» لختمة التلاوة المرنة، و«عاداتي» لجدول عاداتك الواسع.',
        prepare: () => { appJourneyMode = 'hifz'; stageView = 'journey'; activeTab = 'mission'; refreshAll(); }
      },
      {
        sel: '#hud-points-chip',
        title: '٢. نقاط التعمير ورتبتك',
        text: 'كل حفظ أو مراجعة أو عادة تنجزها تزيد نقاطك وترفع رتبتك، وبجانبها عداد «الاستمرارية» الذي يحفظ سلسلتك حتى في أيام الراحة المجدولة.',
        prepare: () => { appJourneyMode = 'hifz'; refreshAll(); }
      },
      {
        sel: '#btn-mood-cycle',
        title: '٣. تبديل المودات الأربعة',
        text: 'الواحة تتكيّف تلقائياً مع وقتك الفعلي (فجر، نهار، غسق، ليل) وتراعي التوقيت الشتوي والصيفي! ويمكنك بالضغط هنا تثبيت أي مود تفضّله يدوياً متى شئت.',
        prepare: () => {}
      },
      {
        sel: '#btn-khatim-plan',
        title: '٤. بوابة خطة الخاتم',
        text: 'إذا كنت خاتماً للقرآن الكريم، افتح من هنا خطتك المخصصة لصيانة الـ ٣٠ جزءاً أو ترميم الأجزاء المتفلتة فقط بانتظام.',
        prepare: () => {}
      },
      {
        sel: '#journey-map-host',
        title: '٥. خريطة الـ ٣٠ جزيرة (٦ مراحل بصرية)',
        text: 'كل جزء جزيرة تتطور عبر ٦ مراحل بصرية من البكر إلى الواحة والعمران حتى الإتقان الذهبي. ونجوم الصحة الخضراء تظهر فقط وقت الترميم أو الإعمار الفعلي.',
        prepare: () => { appJourneyMode = 'hifz'; stageView = 'journey'; refreshAll(); }
      },
      {
        sel: '.stage-controls',
        title: '٦. أزرار التحكم بالخريطة واللوحة',
        text: 'يمكنك إخفاء اللوحة الجانبية لتكبير الخريطة، أو التبديل بين «مسار الرحلة (٣٠)» و«الجزيرة عن قرب» لمعاينة أي جزء بتفصيل أكبر.',
        prepare: () => { appJourneyMode = 'hifz'; stageView = 'journey'; refreshAll(); }
      },
      {
        sel: '#side-panel-body',
        title: '٧. من الداخل — خطة اليوم المقفولة والموزونة',
        text: 'هنا مهامك اليومية بمقدار متكافئ حسب وقتك: تُجمَّع السور القصيرة في حزمة واحدة، وتُقسَّم الطويلة لمقاطع متتالية، وما تُتمه يأخذ ✓ تم. ولو يومك مزدحم اضغط «اليوم طاقتي خفيفة 🌿».',
        prepare: () => { appJourneyMode = 'hifz'; activeTab = 'mission'; refreshAll(); }
      },
      {
        sel: '[data-tab="city"]',
        title: '٨. من الداخل — تبويب «المحطة»',
        text: 'يعرض كل سور الجزء المختار وحالة ثبات كل سورة، ويتيح لك تثبيت أي جزء تحفظه من قبل بضغطة واحدة عبر «تحديد كمتقن ✦».',
        prepare: () => { appJourneyMode = 'hifz'; activeTab = 'city'; refreshAll(); }
      },
      {
        sel: '[data-tab="tools"]',
        title: '٩. من الداخل — تبويب «أدواتي»',
        text: 'مركز التحكم الكامل: جدولك الأسبوعي الذكي (قوالب جاهزة + فرشاة تلوين الأيام)، استراتيجية المراجعة، شكل مؤشر الجزر، وضع الإجازة، والنسخ الاحتياطي.',
        prepare: () => { appJourneyMode = 'hifz'; activeTab = 'tools'; refreshAll(); }
      },
      {
        sel: '#btn-mode-read',
        title: '١٠. من الداخل — رحلة القراءة والختمة',
        text: 'مساحة مستقلة لورد التلاوة اليومي بالصفحات أو الأرباع أو الآيات مع مؤقت تركيز وعدّاد ختماتك دون أي خلط مع جدول الحفظ.',
        prepare: () => { appJourneyMode = 'reading'; stageView = 'journey'; activeTab = 'mission'; refreshAll(); }
      },
      {
        sel: '#btn-mode-habits',
        title: '١١. من الداخل — واحة عاداتي المستقلة',
        text: 'شاشة واسعة وهادئة لعاداتك: عادات خطتك (الحفظ والمراجعة والقراءة) تُعلَّم تلقائياً ✓، ويمكنك إضافة عاداتك الخاصة وتحديد أيامها (يومياً، الإثنين والخميس، الجمعة فقط...).',
        prepare: () => { appJourneyMode = 'habits'; refreshAll(); }
      },
      {
        sel: '#btn-help-guide',
        title: '١٢. جاهز للانطلاق ✦',
        text: 'يمكنك إعادة هذه الجولة التفاعلية في أي وقت بضغطة على «؟ تعليمات». بارك الله في همّتك وجعل القرآن ربيع قلبك!',
        prepare: () => { appJourneyMode = 'hifz'; stageView = 'journey'; activeTab = 'mission'; refreshAll(); }
      }
    ];

    let idx = 0;
    const rootEl = document.createElement('div');
    rootEl.id = 'tour-overlay-root';
    rootEl.className = 'tour-overlay-root';
    rootEl.innerHTML = `
      <div class="tour-spotlight-box" id="tour-spot"></div>
      <div class="tour-tooltip-card" id="tour-card" role="dialog" aria-live="polite">
        <div class="tour-step-meta">
          <span id="tour-counter" class="done-badge"></span>
          <button type="button" class="hab-mini-act" id="tour-skip">تخطي الجولة ×</button>
        </div>
        <h3 id="tour-title" class="tour-title"></h3>
        <p id="tour-text" class="tour-text"></p>
        <div class="tour-actions">
          <button type="button" class="btn-secondary" id="tour-prev" style="min-height:34px;padding:0 12px;font-size:12px;">السابق</button>
          <button type="button" class="btn-primary" id="tour-next" style="min-height:34px;padding:0 16px;font-size:12px;">التالي ←</button>
        </div>
      </div>
    `;
    document.body.appendChild(rootEl);

    async function finishTour() {
      rootEl.remove();
      appJourneyMode = 'hifz';
      stageView = 'journey';
      activeTab = 'mission';
      state.tourCompleted = true;
      await saveState();
      refreshAll();
    }

    function positionStep() {
      const step = steps[idx];
      if (step.prepare) step.prepare();
      requestAnimationFrame(() => {
        const target = document.querySelector(step.sel);
        const spot = document.getElementById('tour-spot');
        const card = document.getElementById('tour-card');
        if (!spot || !card) return;

        document.getElementById('tour-counter').textContent = `الخطوة ${idx + 1} من ${steps.length}`;
        document.getElementById('tour-title').textContent = step.title;
        document.getElementById('tour-text').textContent = step.text;
        document.getElementById('tour-prev').disabled = idx === 0;
        document.getElementById('tour-next').textContent = idx === steps.length - 1 ? 'ابدأ رحلتي ✦' : 'التالي ←';

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let rect = target ? target.getBoundingClientRect() : null;
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          rect = { left: vw / 2 - 80, top: vh / 2 - 30, width: 160, height: 60, bottom: vh / 2 + 30, right: vw / 2 + 80 };
        }
        const pad = 6;
        const sl = Math.max(4, rect.left - pad);
        const st = Math.max(4, rect.top - pad);
        const sw = Math.min(vw - sl - 4, rect.width + pad * 2);
        const sh = Math.min(vh - st - 4, rect.height + pad * 2);
        spot.style.left = sl + 'px';
        spot.style.top = st + 'px';
        spot.style.width = sw + 'px';
        spot.style.height = sh + 'px';

        // Smart viewport-clamped positioning for tooltip card
        const cardW = Math.min(340, vw - 24);
        card.style.width = cardW + 'px';
        const cardH = card.offsetHeight || 190;
        let top = st + sh + 14;
        if (top + cardH > vh - 14) top = Math.max(12, st - cardH - 14);
        if (top + cardH > vh - 12) top = Math.max(12, vh - cardH - 14);
        let left = sl + sw / 2 - cardW / 2;
        left = Math.max(12, Math.min(vw - cardW - 12, left));
        card.style.top = top + 'px';
        card.style.left = left + 'px';
      });
    }

    document.getElementById('tour-skip').addEventListener('click', finishTour);
    document.getElementById('tour-prev').addEventListener('click', () => { if (idx > 0) { idx -= 1; positionStep(); } });
    document.getElementById('tour-next').addEventListener('click', () => {
      if (idx < steps.length - 1) { idx += 1; positionStep(); }
      else finishTour();
    });
    positionStep();
  }

  function openHelpGuideModal() {
    startInteractiveTour();
  }


  // ---------- Hidden Owner-Only Season Preview Gate (5 taps on Brand Title) ----------
  function openOwnerSeasonPreviewModal() {
    closeModals();
    const modal = $('session-modal');
    const cur = (state.profile && state.profile.seasonOverride) || 'auto';
    const opts = [
      { k: 'auto', t: 'تلقائي بالهجري (الوضع الحقيقي)', d: 'يعمل تلقائياً عند حلول رمضان أو العيد أو عشر ذي الحجة' },
      { k: 'ramadan', t: 'معاينة: شهر رمضان المبارك 🌙', d: 'يزيد ورد المراجعة (+١) ويضاعف هدف القراءة (×٢) مع أجواء رمضان' },
      { k: 'eid_fitr', t: 'معاينة: عيد الفطر المبارك ✦', d: '١-٣ شوال — ورد مراجعة لطيف بلا ضغط وزينة فوانيس وهلال وميدالية عيد الفطر' },
      { k: 'eid_adha', t: 'معاينة: عيد الأضحى المبارك ✦', d: '١٠-١٣ ذي الحجة — ورد مراجعة خفيف بلا ضغط مع أجواء عيد الأضحى المبارك' },
      { k: 'dhul_hijjah', t: 'معاينة: عشر ذي الحجة ✦', d: 'يعزّز القراءة (×١.٥) والمراجعة اليسيرة في الأيام المباركة' },
      { k: 'none', t: 'معاينة: يوم عادي (بدون موسم)', d: 'يعرض البرنامج الطبيعي القياسي بدون أي موسم' }
    ];
    modal.innerHTML = `
      <div class="sheet">
        <div class="sheet-header">
          <div>
            <h2 class="sheet-title">${Icons.moon(18)} بوابة معاينة المواسم (للمالك فقط)</h2>
            <div class="sheet-sub">مخفية عن المستخدمين — جرّب تأثير كل موسم على الخطة والأجواء ثم أعدها إلى «تلقائي بالهجري»</div>
          </div>
          <button type="button" class="icon-btn" id="owner-close">${Icons.close(15)}</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${opts.map((o) => `
            <button type="button" class="card" data-owner-season="${o.k}" style="text-align:right;cursor:pointer;border-color:${cur === o.k ? 'var(--gold-bright)' : 'var(--border)'};background:${cur === o.k ? 'var(--gold-soft)' : 'var(--surface)'};">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <strong style="font-size:13.5px;">${o.t}</strong>
                ${cur === o.k ? `<span class="done-badge">${Icons.check(11)} مفعّل</span>` : ''}
              </div>
              <div class="sheet-sub" style="margin-top:3px;">${o.d}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    modal.classList.add('open');
    $('owner-close').addEventListener('click', closeModals);
    modal.querySelectorAll('[data-owner-season]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.getAttribute('data-owner-season');
        state.profile.seasonOverride = key;
        state.dailyPlan = {}; // regenerate today's Hifz & Reading plan immediately for the previewed season!
        await saveState();
        closeModals();
        refreshAll();
        showToast(key === 'auto' ? 'عاد التطبيق للوضع التلقائي بالهجري ✓' : 'تم تفعيل معاينة الموسم وتحديث الخطة والأجواء ✦');
      });
    });
  }

  // ---------- Dedicated Khatim Plan Modal ----------
  function openKhatimModal() {
    closeModals();
    const modal = $('khatim-modal');
    const kp = state.khatimPlan || { mode: 'maintain', dailyJuz: 1, strongJuzList: [] };
    const draft = { mode: kp.mode || 'maintain', dailyJuz: kp.dailyJuz || 1, strong: new Set(kp.strongJuzList || []) };

    function drawKhatim() {
      const juzGrid = Array.from({ length: 30 }, (_, i) => i + 1).map((j) =>
        `<button type="button" class="juz-pill ${draft.strong.has(j) ? 'strong' : ''}" data-kj="${j}">ج ${j}</button>`
      ).join('');
      modal.innerHTML = `
        <div class="sheet">
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${Icons.khatim(19)} خطة الخاتم (٣٠ جزءاً)</h2>
              <div class="sheet-sub">اختر وتيرة ختمتك أو خطة ترميم شاملة للأجزاء المنسية</div>
            </div>
            <button type="button" class="icon-btn" id="close-khatim">${Icons.close(15)}</button>
          </div>
          <div class="card">
            <div class="grid-2">
              <button type="button" class="option-card ${draft.mode === 'maintain' ? 'selected' : ''}" data-km="maintain">
                <div class="opt-head">${Icons.star4(15)} ختمة تثبيت منتظمة</div>
                <span class="sheet-sub">توزيع الـ ٣٠ جزءاً بانتظام</span>
              </button>
              <button type="button" class="option-card ${draft.mode === 'restore' ? 'selected' : ''}" data-km="restore">
                <div class="opt-head">${Icons.restore(15)} خطة ترميم شاملة</div>
                <span class="sheet-sub">إعادة بناء الأجزاء المنسية تدريجياً</span>
              </button>
            </div>
          </div>
          <div class="card">
            <div class="pill-row">
              <button type="button" class="pill-btn ${draft.dailyJuz === 1 ? 'active' : ''}" data-kd="1">جزء يومياً (٣٠ يوماً)</button>
              <button type="button" class="pill-btn ${draft.dailyJuz === 2 ? 'active' : ''}" data-kd="2">جزآن يومياً (١٥ يوماً)</button>
              <button type="button" class="pill-btn ${draft.dailyJuz === 5 ? 'active' : ''}" data-kd="5">٥ أجزاء (تحزيب أسبوعي)</button>
            </div>
          </div>
          ${draft.mode === 'restore' ? `
            <div class="card">
              <div class="card-title">حدد الأجزاء المتقنة حالياً (والباقي يدخل خطة الترميم)</div>
              <div class="juz-picker-grid">${juzGrid}</div>
            </div>
          ` : ''}
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn-secondary" id="cancel-khatim">إلغاء</button>
            <button type="button" class="btn-primary" id="save-khatim">تفعيل خطة الخاتم</button>
          </div>
        </div>
      `;
      modal.classList.add('open');

      $('close-khatim').addEventListener('click', closeModals);
      $('cancel-khatim').addEventListener('click', closeModals);
      modal.querySelectorAll('[data-km]').forEach((b) => b.addEventListener('click', () => { draft.mode = b.getAttribute('data-km'); drawKhatim(); }));
      modal.querySelectorAll('[data-kd]').forEach((b) => b.addEventListener('click', () => { draft.dailyJuz = Number(b.getAttribute('data-kd')); drawKhatim(); }));
      modal.querySelectorAll('[data-kj]').forEach((b) => b.addEventListener('click', () => {
        const j = Number(b.getAttribute('data-kj'));
        if (draft.strong.has(j)) draft.strong.delete(j); else draft.strong.add(j);
        drawKhatim();
      }));
      $('save-khatim').addEventListener('click', async () => {
        state = Engine.applyKhatimPlan(state, { mode: draft.mode, dailyJuz: draft.dailyJuz, strongJuzList: Array.from(draft.strong) }, Engine.getLocalDateKey());
        await saveState();
        closeModals();
        refreshAll();
        showToast('تم تفعيل خطة الخاتم بنجاح');
      });
    }
    drawKhatim();
  }

  function launchOnboarding() {
    root.OasisOnboarding.renderOnboarding(
      $('onboarding-modal'),
      state,
      async (payload) => {
        const today = Engine.getLocalDateKey();
        if (payload.journey === 'khatim') {
          state = Engine.applyKhatimPlan(state, { mode: payload.khatimMode || 'maintain', dailyJuz: payload.khatimDailyJuz || 1, strongJuzList: [] }, today);
          if (payload.dailyMinutes) state.profile.dailyMinutes = Number(payload.dailyMinutes);
          if (payload.weeklySchedule) state = Engine.updateWeeklySchedule(state, payload.weeklySchedule, today);
          if (payload.studyMode === 'sheikh') {
            state.profile.studyMode = 'sheikh';
            state.profile.sheikhDays = payload.sheikhDays || [6, 2];
          }
        } else {
          state = Engine.applyOnboardingProfile(state, payload, today);
        }
        appJourneyMode = 'hifz';
        activeTab = 'mission';
        stageView = 'journey';
        selectedJuz = (state.profile && state.profile.activeJuz) || 1;
        await saveState();
        refreshAll();
        showToast('تم بناء رحلتك وخطتك بدقة');
        if (!state.tourCompleted) setTimeout(() => startInteractiveTour(), 350);
      },
      () => $('hidden-import-input').click(),
      async () => {
        state = Engine.applyOnboardingProfile(state, { journey: 'beginner', direction: 'from_baqarah', dailyMinutes: 25 }, Engine.getLocalDateKey());
        appJourneyMode = 'hifz';
        activeTab = 'mission';
        stageView = 'journey';
        selectedJuz = 1;
        await saveState();
        refreshAll();
        showToast('تم تخطي الإعداد — يمكنك تعديل رحلتك أو خطة الخاتم في أي وقت');
      }
    );
  }

  async function init() {
    renderStaticIcons();
    Journey.startAmbientMotes($('ambient-motes-canvas'));
    const loaded = await Storage.loadState();
    state = loaded || Engine.createInitialState();
    selectedJuz = (state.profile && state.profile.activeJuz) || 1;

    refreshAll();

    document.querySelectorAll('.panel-tab').forEach((t) => {
      t.addEventListener('click', () => { activeTab = t.getAttribute('data-tab'); refreshAll(); });
    });
    $('btn-view-journey').addEventListener('click', () => { stageView = 'journey'; refreshAll(); });
    $('btn-view-island').addEventListener('click', () => { stageView = 'island'; refreshAll(); });
    if ($('btn-mode-hifz')) $('btn-mode-hifz').addEventListener('click', () => { appJourneyMode = 'hifz'; stageView = 'journey'; activeTab = 'mission'; refreshAll(); });
    if ($('btn-mode-read')) $('btn-mode-read').addEventListener('click', () => { appJourneyMode = 'reading'; stageView = 'journey'; activeTab = 'mission'; refreshAll(); });
    if ($('btn-mode-habits')) $('btn-mode-habits').addEventListener('click', () => { appJourneyMode = 'habits'; refreshAll(); });
    if ($('btn-help-guide')) $('btn-help-guide').addEventListener('click', openHelpGuideModal);
    const brandGate = document.querySelector('.brand-group');
    if (brandGate) {
      let secretTaps = 0;
      let secretTimer = null;
      brandGate.addEventListener('click', () => {
        secretTaps += 1;
        if (secretTimer) clearTimeout(secretTimer);
        if (secretTaps >= 5) {
          secretTaps = 0;
          openOwnerSeasonPreviewModal();
        } else {
          secretTimer = setTimeout(() => { secretTaps = 0; }, 2500);
        }
      });
    }
    setInterval(() => {
      if (state && state.profile && (state.profile.mood || 'auto') === 'auto' && Engine.resolveAdaptiveMood) {
        const live = Engine.resolveAdaptiveMood(new Date());
        if (live.moodId !== lastResolvedMoodId) {
          applyMood();
          if (activeTab === 'mission') refreshAll();
        }
      }
    }, 60000);


    window.addEventListener('rafiq:notif-open', (ev) => {
      const d = (ev && ev.detail) || {};
      if (d.targetMode) appJourneyMode = d.targetMode;
      if (d.targetTab) activeTab = d.targetTab;
      refreshAll();
    });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (ev && ev.data && ev.data.type === 'NAVIGATE_FROM_NOTIFICATION') {
          const d = ev.data.data || {};
          if (d.targetMode) appJourneyMode = d.targetMode;
          if (d.targetTab) activeTab = d.targetTab;
          refreshAll();
        }
      });
    }

    $('btn-khatim-plan').addEventListener('click', openKhatimModal);
    $('btn-mood-cycle').addEventListener('click', async () => {
      const cur = (state.profile && state.profile.mood) || 'auto';
      const idx = MOODS.findIndex((m) => m.id === cur);
      const next = MOODS[(idx + 1) % MOODS.length];
      state.profile.mood = next.id;
      const live = applyMood();
      await saveState();
      if (next.id === 'auto' && live) {
        showToast(`الواحة الآن تتكيّف تلقائياً مع وقتك (${live.periodLabel} • ${live.seasonLabel})`);
      } else {
        showToast(`تم تثبيت جو الواحة على: ${next.label}`);
      }
    });
    const togBtn = $('btn-toggle-panel');
    if (togBtn) {
      togBtn.addEventListener('click', () => {
        const split = document.querySelector('.workspace-split');
        if (!split) return;
        const collapsed = split.classList.toggle('panel-collapsed');
        togBtn.textContent = collapsed ? 'إظهار الخطة' : 'إخفاء الخطة';
      });
    }

    $('hidden-import-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          state = Engine.importBackup(String(reader.result || ''), Engine.getLocalDateKey());
          await saveState();
          $('onboarding-modal').classList.remove('open');
          closeModals();
          refreshAll();
          showToast('تم استيراد النسخة الاحتياطية بنجاح');
        } catch (err) {
          showToast(err.message || 'تعذر قراءة الملف');
        }
      };
      reader.readAsText(file);
    });

    if (!state.onboardingDone) launchOnboarding();
  }

  window.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
