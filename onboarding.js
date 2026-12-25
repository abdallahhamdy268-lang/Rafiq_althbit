/**
 * ui/onboarding.js — v10.0 Complete Neutral Onboarding
 * Restores:
 * - "كيف حال محفوظك السابق؟" (strong / mixed / restoration)
 * - "أيام التسميع مع الشيخ" (Saturday..Friday picker) when studyMode === 'sheikh'
 * - 100% neutral defaults (zero hardcoded Yunus / Ayah 89)
 */
(function (root) {
  'use strict';

  const WEEK_DAYS = [
    { d: 6, label: 'السبت' },
    { d: 0, label: 'الأحد' },
    { d: 1, label: 'الاثنين' },
    { d: 2, label: 'الثلاثاء' },
    { d: 3, label: 'الأربعاء' },
    { d: 4, label: 'الخميس' },
    { d: 5, label: 'الجمعة' }
  ];


  function normalizeAr(str) {
    return String(str || '')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function matchSurahs(query) {
    const q = normalizeAr(query).replace(/^ال/, '');
    if (!q) return [];
    return QuranData.SURAHS.filter((s) => {
      const n = normalizeAr(s.name);
      const nNoAl = n.replace(/^ال/, '');
      return n.includes(q) || nNoAl.includes(q) || String(s.id) === q;
    }).slice(0, 8);
  }

  function renderOnboarding(container, initialState, onComplete, onImportClick, onSkip) {
    const QuranData = root.QuranData;
    const Icons = root.OasisIcons;
    const draft = {
      step: 1,
      journey: 'beginner',
      direction: 'from_baqarah',
      activeSurahId: 2,
      preferredUnit: 'ayahs',
      stoppedAtAyah: 0,
      activePagesDone: 0,
      healthPreset: 'mixed',
      khatimMode: 'maintain',
      khatimDailyJuz: 1,
      selectedSurahIds: [],
      studyMode: 'solo',
      sheikhDays: [6, 2],
      dailyMinutes: 25,
      activeBrush: 'review_only',
      weeklySchedule: { 0: 'hifz_review', 1: 'hifz_review', 2: 'hifz_review', 3: 'hifz_review', 4: 'hifz_review', 5: 'review_only', 6: 'hifz_review' }
    };

    const DAY_CYCLE = ['hifz_review', 'review_only', 'sheikh', 'rest'];
    const DAY_META = {
      hifz_review: { label: 'حفظ+مراجعة', cls: 'st-building' },
      review_only: { label: 'مراجعة فقط', cls: 'st-fading' },
      sheikh:      { label: 'مع الشيخ',   cls: 'st-mastered' },
      rest:        { label: 'راحة 🌿',    cls: 'st-virgin' }
    };

    function syncWeeklyDefaults() {
      const E = root.OasisEngine;
      if (E && E.buildDefaultWeeklySchedule) {
        draft.weeklySchedule = E.buildDefaultWeeklySchedule(draft.journey, draft.studyMode, draft.sheikhDays, draft.dailyMinutes);
      }
    }

    function syncDefaultSurah() {
      draft.activeSurahId = draft.direction === 'from_nas' ? 114 : 2;
      draft.stoppedAtAyah = 0;
      draft.activePagesDone = 0;
    }

    function healthSelectorHtml() {
      return `
        <div class="card" style="margin-top:10px;">
          <div class="card-title">${Icons.restore(17)} كيف حال محفوظك السابق حالياً؟</div>
          <div class="sheet-sub" style="margin-bottom:8px;">بناءً على إجابتك نحدد هل تبدأ بمراجعة دورية مريحة أم خطة ترميم تدريجية.</div>
          <div class="grid-3">
            <button type="button" class="option-card ${draft.healthPreset === 'strong' ? 'selected' : ''}" data-health="strong">
              <div class="opt-head">${Icons.star4(15)} قوي ومتقن</div>
              <span class="sheet-sub">مراجعة دورية هادئة</span>
            </button>
            <button type="button" class="option-card ${draft.healthPreset === 'mixed' ? 'selected' : ''}" data-health="mixed">
              <div class="opt-head">${Icons.droplet(15)} متوسط ومتفاوت</div>
              <span class="sheet-sub">موازنة بين القوي والضعيف</span>
            </button>
            <button type="button" class="option-card ${draft.healthPreset === 'restoration' ? 'selected' : ''}" data-health="restoration">
              <div class="opt-head">${Icons.restore(15)} نسيت معظمه</div>
              <span class="sheet-sub">خطة ترميم شاملة للماضي</span>
            </button>
          </div>
        </div>
      `;
    }

    function draw() {
      const selectedSurah = QuranData.getSurah(draft.activeSurahId) || QuranData.SURAHS[1];
      if (draft.stoppedAtAyah >= selectedSurah.ayahs) {
        draft.stoppedAtAyah = Math.max(0, selectedSurah.ayahs - 1);
      }

      let bodyHtml = '';

      if (draft.step === 1) {
        bodyHtml = `
          <div class="card">
            <div class="card-title">${Icons.compass(18)} ١. أين أنت الآن في رحلتك نحو الختمة؟</div>
            <div class="sheet-sub" style="margin-bottom:10px;">نضبط مسار رحلتك وخطتك بدقة على واقعك الحقيقي بدون أي افتراضات مسبقة.</div>
            <div class="grid-2">
              <button type="button" class="option-card ${draft.journey === 'beginner' ? 'selected' : ''}" data-journey="beginner">
                <div class="opt-head">${Icons.sprout(17)} أبدأ من الصفر</div>
                <span class="sheet-sub">كل المحطات بكر تبدأ بأول شتلة تحفظها</span>
              </button>
              <button type="button" class="option-card ${draft.journey === 'directional' ? 'selected' : ''}" data-journey="directional">
                <div class="opt-head">${Icons.book(17)} أكمل حفظي الحالي</div>
                <span class="sheet-sub">أحدد اتجاه الحفظ والسورة والآية وحال المحفوظ السابق</span>
              </button>
              <button type="button" class="option-card ${draft.journey === 'khatim' ? 'selected' : ''}" data-journey="khatim">
                <div class="opt-head">${Icons.khatim(17)} خاتم للقرآن (خطة الخاتم)</div>
                <span class="sheet-sub">خطة ختمة منتظمة أو خطة ترميم تدريجية للأجزاء المنسية</span>
              </button>
              <button type="button" class="option-card ${draft.journey === 'returning' ? 'selected' : ''}" data-journey="returning">
                <div class="opt-head">${Icons.restore(17)} عائد للترميم بعد انقطاع</div>
                <span class="sheet-sub">إيقاف الحفظ الجديد مؤقتاً وإحياء القديم جزءاً بجزء بلا ضغط</span>
              </button>
              <button type="button" class="option-card ${draft.journey === 'custom' ? 'selected' : ''}" data-journey="custom">
                <div class="opt-head">${Icons.layers(17)} حفظ متفرّق</div>
                <span class="sheet-sub">أختار بيدي السور المحفوظة وحالة إتقانها</span>
              </button>
            </div>
          </div>
        `;
      } else if (draft.step === 2) {
        if (draft.journey === 'beginner') {
          bodyHtml = `
            <div class="card">
              <div class="card-title">${Icons.sprout(18)} ٢. من أين تحب أن تبدأ رحلتك؟</div>
              <div class="grid-2">
                <button type="button" class="option-card ${draft.direction === 'from_baqarah' ? 'selected' : ''}" data-dir="from_baqarah">
                  <div class="opt-head">من البقرة نزولاً (١ ← ٣٠)</div>
                  <span class="sheet-sub">البدء من الجزء الأول وسورة البقرة</span>
                </button>
                <button type="button" class="option-card ${draft.direction === 'from_nas' ? 'selected' : ''}" data-dir="from_nas">
                  <div class="opt-head">من الناس صعوداً (٣٠ ← ١)</div>
                  <span class="sheet-sub">البدء من جزء عمّ وسورة الناس</span>
                </button>
              </div>
            </div>
          `;
        } else if (draft.journey === 'directional' || draft.journey === 'returning') {
          const surahOpts = QuranData.SURAHS.map((s) =>
            `<option value="${s.id}" ${s.id === draft.activeSurahId ? 'selected' : ''}>${s.id}. سورة ${s.name} (${s.ayahs} آية • ج${s.juzStart})</option>`
          ).join('');
          bodyHtml = `
            <div class="card">
              <div class="card-title">${Icons.book(18)} ٢. حدد اتجاهك وموضع توقفك الدقيق</div>
              <div class="pill-row" style="margin-bottom:9px;">
                <button type="button" class="pill-btn ${draft.direction === 'from_baqarah' ? 'active' : ''}" data-dir="from_baqarah">من البقرة نزولاً (١ ← ٣٠)</button>
                <button type="button" class="pill-btn ${draft.direction === 'from_nas' ? 'active' : ''}" data-dir="from_nas">من الناس صعوداً (٣٠ ← ١)</button>
              </div>

              <input type="text" id="ob-surah-search" class="field-input" style="width:100%;margin-bottom:6px;" placeholder="ابحث عن السورة بالاسم أو أول حرفين (مثلاً: بق، يو، كه)..." autocomplete="off">
              <div id="ob-surah-suggestions" class="pill-row" style="margin-bottom:8px;"></div>
              <select id="ob-surah-select" class="field-select" style="width:100%;margin-bottom:9px;">${surahOpts}</select>

              <div class="pill-row" style="margin-bottom:9px;">
                <button type="button" class="pill-btn ${draft.preferredUnit === 'ayahs' ? 'active' : ''}" data-unit="ayahs">بالآيات</button>
                <button type="button" class="pill-btn ${draft.preferredUnit === 'pages' ? 'active' : ''}" data-unit="pages">بالوجه (الصفحة)</button>
                <button type="button" class="pill-btn ${draft.preferredUnit === 'hizb' ? 'active' : ''}" data-unit="hizb">بالربع / الحزب</button>
              </div>

              ${draft.preferredUnit === 'ayahs' ? `
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <label for="ob-ayah-input" class="sheet-sub">آخر آية حفظتها في سورة ${selectedSurah.name} (٠ إن لم تبدأها):</label>
                  <input type="number" id="ob-ayah-input" class="field-input" min="0" max="${selectedSurah.ayahs - 1}" value="${draft.stoppedAtAyah}" style="width:86px;">
                  <span class="sheet-sub" style="color:var(--gold-bright);font-weight:700;">← يبدأ وردك من آية ${draft.stoppedAtAyah + 1}</span>
                </div>
              ` : `
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <label for="ob-pages-input" class="sheet-sub">الأوجه المحفوظة من سورة ${selectedSurah.name} (من ${selectedSurah.pages}):</label>
                  <input type="number" id="ob-pages-input" class="field-input" min="0" max="${Math.max(0, selectedSurah.pages - 1)}" step="0.5" value="${draft.activePagesDone}" style="width:86px;">
                </div>
              `}
            </div>
            ${healthSelectorHtml()}
          `;
        } else if (draft.journey === 'khatim') {
          bodyHtml = `
            <div class="card">
              <div class="card-title">${Icons.khatim(18)} ٢. حال ختمتك ومعدل وردك اليومي</div>
              <div class="grid-2" style="margin-bottom:10px;">
                <button type="button" class="option-card ${draft.khatimMode === 'maintain' ? 'selected' : ''}" data-kmode="maintain">
                  <div class="opt-head">${Icons.star4(16)} ختمة تثبيت منتظمة</div>
                  <span class="sheet-sub">توزيع الأجزاء الـ ٣٠ بانتظام</span>
                </button>
                <button type="button" class="option-card ${draft.khatimMode === 'restore' ? 'selected' : ''}" data-kmode="restore">
                  <div class="opt-head">${Icons.restore(16)} خطة ترميم شاملة</div>
                  <span class="sheet-sub">إعادة بناء الأجزاء المنسية تدريجياً</span>
                </button>
              </div>
              <div class="pill-row">
                <button type="button" class="pill-btn ${draft.khatimDailyJuz === 1 ? 'active' : ''}" data-kjuz="1">جزء يومياً (٣٠ يوماً)</button>
                <button type="button" class="pill-btn ${draft.khatimDailyJuz === 2 ? 'active' : ''}" data-kjuz="2">جزآن يومياً (١٥ يوماً)</button>
                <button type="button" class="pill-btn ${draft.khatimDailyJuz === 5 ? 'active' : ''}" data-kjuz="5">٥ أجزاء (تحزيب أسبوعي)</button>
              </div>
            </div>
          `;
        } else {
          const checks = QuranData.SURAHS.map((s) => {
            const on = draft.selectedSurahIds.includes(s.id);
            return `<button type="button" class="pill-btn ${on ? 'active' : ''}" data-custom-surah="${s.id}">${s.name}</button>`;
          }).join('');
          bodyHtml = `
            <div class="card">
              <div class="card-title">${Icons.layers(18)} ٢. اختر السور التي تحفظها حالياً (${draft.selectedSurahIds.length})</div>
              <div class="pill-row" style="max-height:175px;overflow-y:auto;padding:4px 0;">${checks}</div>
            </div>
            ${healthSelectorHtml()}
          `;
        }
      } else {
        bodyHtml = `
          <div class="card">
            <div class="card-title">${Icons.tools(18)} ٣. طريقة الحفظ وأيام التسميع مع الشيخ</div>
            <div class="grid-2" style="margin-bottom:10px;">
              <button type="button" class="option-card ${draft.studyMode === 'solo' ? 'selected' : ''}" data-smode="solo">
                <div class="opt-head">أحفظ بمفردي</div>
                <span class="sheet-sub">تقييم ذاتي صادق بعدد الأخطاء</span>
              </button>
              <button type="button" class="option-card ${draft.studyMode === 'sheikh' ? 'selected' : ''}" data-smode="sheikh">
                <div class="opt-head">مع شيخ / معلم</div>
                <span class="sheet-sub">تحديد أيام التسميع وتجهيز الورد قبلها</span>
              </button>
            </div>

            ${draft.studyMode === 'sheikh' ? `
              <div class="card" style="background:var(--emerald-soft);border-color:var(--emerald-bright);">
                <div class="card-title" style="color:var(--emerald-bright);">ما هي أيام التسميع مع الشيخ؟</div>
                <div class="sheet-sub" style="margin-bottom:8px;">سنُجهّز لك ورد التحضير والمراجعة في اليوم السابق لكل موعد تسميع تلقائياً.</div>
                <div class="pill-row">
                  ${WEEK_DAYS.map((wd) => {
                    const on = draft.sheikhDays.includes(wd.d);
                    return `<button type="button" class="pill-btn ${on ? 'active' : ''}" data-sday="${wd.d}">${wd.label}</button>`;
                  }).join('')}
                </div>
              </div>
            ` : ''}

            <label class="sheet-sub" style="display:block;margin:10px 0 6px;">وقتك اليومي المريح (حتى لو ١٠ دقائق للمشغولين):</label>
            <div class="pill-row">
              ${[10, 15, 25, 45, 60].map((m) => `<button type="button" class="pill-btn ${draft.dailyMinutes === m ? 'active' : ''}" data-mins="${m}">${m === 10 ? '١٠ د (مشغول/خفيف)' : `${m} دقيقة`}</button>`).join('')}
            </div>

            <div style="margin-top:12px;">
              <div class="card-title" style="font-size:13px;margin-bottom:4px;">${Icons.compass(15)} جدولك الأسبوعي الذكي</div>
              <div class="sheet-sub" style="margin-bottom:6px;">اختر قالباً جاهزاً بضغطة واحدة، أو اختر الدور من الفرشاة ثم المس الأيام لتلوينها مباشرة:</div>
              <div class="preset-row">
                <button type="button" class="preset-btn" data-ob-preset="balanced">متوازن (الجمعة مراجعة)</button>
                <button type="button" class="preset-btn" data-ob-preset="light">خفيف (يومان راحة)</button>
                <button type="button" class="preset-btn" data-ob-preset="sheikh_plan">مسار الشيخ</button>
              </div>
              <div class="brush-bar" role="group" aria-label="فرشاة نوع اليوم">
                ${[
                  { k: 'hifz_review', l: 'حفظ+مر' },
                  { k: 'review_only', l: 'مراجعة' },
                  { k: 'sheikh', l: 'مع الشيخ' },
                  { k: 'rest', l: 'راحة 🌿' }
                ].map((b) => `<button type="button" class="brush-pill ${draft.activeBrush === b.k ? 'active' : ''}" data-brush="${b.k}" data-ob-brush="${b.k}">${b.l}</button>`).join('')}
              </div>
              <div class="weekly-grid">
                ${WEEK_DAYS.map((wd) => {
                  const t = (draft.weeklySchedule && draft.weeklySchedule[wd.d]) || 'hifz_review';
                  const m = DAY_META[t] || DAY_META.hifz_review;
                  return `<button type="button" class="week-day-chip" data-wday="${wd.d}" data-role="${t}">
                    <strong>${wd.label}</strong>
                    <span class="station-status-tag ${m.cls}">${m.label}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>
        `;
      }

      const prevSheet = container.querySelector('.sheet');
      const prevSheetScroll = prevSheet ? prevSheet.scrollTop : 0;
      const prevStep = Number(container.dataset.obStep || 0);
      container.innerHTML = `
        <div class="sheet">
          <div class="sheet-header">
            <div>
              <h2 class="sheet-title">${Icons.star4(20)} أهلاً بك في رحلة الختمة</h2>
              <div class="sheet-sub">خطوة ${draft.step} من ٣ — إعداد دقيق يناسب واقعك وجدولك</div>
            </div>
            <button type="button" id="ob-skip" class="pill-btn">تخطي</button>
          </div>
          ${bodyHtml}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:12px;">
            <div>
              ${draft.step > 1 ? `<button type="button" id="ob-back" class="btn-secondary">السابق</button>` : `<button type="button" id="ob-import" class="btn-secondary">استيراد نسخة</button>`}
            </div>
            <button type="button" id="ob-next" class="btn-primary">${draft.step < 3 ? 'التالي' : 'ابدأ رحلتي الآن'}</button>
          </div>
        </div>
      `;
      container.classList.add('open');
      container.dataset.obStep = String(draft.step);
      const newSheet = container.querySelector('.sheet');
      if (newSheet && prevStep === draft.step) newSheet.scrollTop = prevSheetScroll;

      container.querySelectorAll('[data-journey]').forEach((b) => b.addEventListener('click', () => { draft.journey = b.getAttribute('data-journey'); if (draft.journey === 'returning') draft.healthPreset = 'restoration'; syncWeeklyDefaults(); draw(); }));
      container.querySelectorAll('[data-dir]').forEach((b) => b.addEventListener('click', () => { draft.direction = b.getAttribute('data-dir'); syncDefaultSurah(); draw(); }));
      container.querySelectorAll('[data-unit]').forEach((b) => b.addEventListener('click', () => { draft.preferredUnit = b.getAttribute('data-unit'); draw(); }));
      container.querySelectorAll('[data-health]').forEach((b) => b.addEventListener('click', () => { draft.healthPreset = b.getAttribute('data-health'); draw(); }));
      container.querySelectorAll('[data-kmode]').forEach((b) => b.addEventListener('click', () => { draft.khatimMode = b.getAttribute('data-kmode'); draw(); }));
      container.querySelectorAll('[data-kjuz]').forEach((b) => b.addEventListener('click', () => { draft.khatimDailyJuz = Number(b.getAttribute('data-kjuz')); draw(); }));
      container.querySelectorAll('[data-smode]').forEach((b) => b.addEventListener('click', () => { draft.studyMode = b.getAttribute('data-smode'); syncWeeklyDefaults(); draw(); }));
      container.querySelectorAll('[data-ob-preset]').forEach((b) => b.addEventListener('click', () => {
        const p = b.getAttribute('data-ob-preset');
        const revOnly = draft.journey === 'khatim' || draft.journey === 'returning';
        const base = revOnly ? 'review_only' : 'hifz_review';
        if (p === 'balanced') {
          draft.weeklySchedule = { 0: base, 1: base, 2: base, 3: base, 4: base, 5: 'review_only', 6: base };
        } else if (p === 'light') {
          draft.weeklySchedule = { 0: base, 1: 'review_only', 2: base, 3: 'review_only', 4: base, 5: 'rest', 6: 'rest' };
        } else if (p === 'sheikh_plan') {
          draft.studyMode = 'sheikh';
          draft.weeklySchedule = { 0: base, 1: base, 2: 'sheikh', 3: base, 4: base, 5: 'review_only', 6: 'sheikh' };
        }
        draft.sheikhDays = Object.keys(draft.weeklySchedule).filter((k) => draft.weeklySchedule[k] === 'sheikh').map(Number);
        draw();
      }));
      container.querySelectorAll('[data-ob-brush]').forEach((b) => b.addEventListener('click', () => {
        draft.activeBrush = b.getAttribute('data-ob-brush');
        draw();
      }));
      container.querySelectorAll('[data-wday]').forEach((b) => b.addEventListener('click', () => {
        const d = Number(b.getAttribute('data-wday'));
        draft.weeklySchedule[d] = draft.activeBrush || 'hifz_review';
        draft.sheikhDays = Object.keys(draft.weeklySchedule).filter((k) => draft.weeklySchedule[k] === 'sheikh').map(Number);
        draw();
      }));
      container.querySelectorAll('[data-mins]').forEach((b) => b.addEventListener('click', () => { draft.dailyMinutes = Number(b.getAttribute('data-mins')); syncWeeklyDefaults(); draw(); }));
      container.querySelectorAll('[data-sday]').forEach((b) => {
        b.addEventListener('click', () => {
          const d = Number(b.getAttribute('data-sday'));
          const idx = draft.sheikhDays.indexOf(d);
          if (idx >= 0) { if (draft.sheikhDays.length > 1) draft.sheikhDays.splice(idx, 1); }
          else draft.sheikhDays.push(d);
          syncWeeklyDefaults();
          draw();
        });
      });
      container.querySelectorAll('[data-custom-surah]').forEach((b) => {
        b.addEventListener('click', () => {
          const id = Number(b.getAttribute('data-custom-surah'));
          const idx = draft.selectedSurahIds.indexOf(id);
          if (idx >= 0) draft.selectedSurahIds.splice(idx, 1);
          else draft.selectedSurahIds.push(id);
          draw();
        });
      });

      const sSearch = container.querySelector('#ob-surah-search');
      const sBox = container.querySelector('#ob-surah-suggestions');
      if (sSearch && sBox) {
        sSearch.addEventListener('input', () => {
          const hits = matchSurahs(sSearch.value);
          sBox.innerHTML = hits.map((s) =>
            `<button type="button" class="pill-btn ${s.id === draft.activeSurahId ? 'active' : ''}" data-pick-surah="${s.id}">${s.name} (ج${s.juzStart})</button>`
          ).join('');
          sBox.querySelectorAll('[data-pick-surah]').forEach((b) => {
            b.addEventListener('click', () => {
              draft.activeSurahId = Number(b.getAttribute('data-pick-surah'));
              draft.stoppedAtAyah = 0;
              draft.activePagesDone = 0;
              draw();
            });
          });
        });
      }
      const sel = container.querySelector('#ob-surah-select');
      if (sel) sel.addEventListener('change', () => { draft.activeSurahId = Number(sel.value); draft.stoppedAtAyah = 0; draft.activePagesDone = 0; draw(); });
      const ayahInp = container.querySelector('#ob-ayah-input');
      if (ayahInp) ayahInp.addEventListener('input', () => { draft.stoppedAtAyah = Math.max(0, Math.min(selectedSurah.ayahs - 1, Number(ayahInp.value) || 0)); });
      const pagesInp = container.querySelector('#ob-pages-input');
      if (pagesInp) pagesInp.addEventListener('input', () => { draft.activePagesDone = Math.max(0, Math.min(selectedSurah.pages - 0.5, Number(pagesInp.value) || 0)); });

      if (container.querySelector('#ob-skip')) container.querySelector('#ob-skip').addEventListener('click', () => { container.classList.remove('open'); onSkip(); });
      if (container.querySelector('#ob-import')) container.querySelector('#ob-import').addEventListener('click', () => onImportClick());
      if (container.querySelector('#ob-back')) container.querySelector('#ob-back').addEventListener('click', () => { draft.step -= 1; draw(); });
      container.querySelector('#ob-next').addEventListener('click', () => {
        if (draft.step < 3) { draft.step += 1; draw(); }
        else {
          container.classList.remove('open');
          onComplete({
            journey: draft.journey,
            direction: draft.direction,
            upToSurahId: draft.activeSurahId,
            preferredUnit: draft.preferredUnit,
            stoppedAtAyah: draft.preferredUnit === 'ayahs' ? draft.stoppedAtAyah : undefined,
            activePagesDone: draft.preferredUnit !== 'ayahs' ? draft.activePagesDone : undefined,
            healthPreset: draft.journey === 'khatim'
              ? (draft.khatimMode === 'restore' ? 'restoration' : 'strong')
              : draft.healthPreset,
            khatimDailyJuz: draft.khatimDailyJuz,
            khatimMode: draft.khatimMode,
            customSurahIds: draft.selectedSurahIds,
            studyMode: draft.studyMode,
            sheikhDays: draft.studyMode === 'sheikh' ? draft.sheikhDays.slice() : [],
            dailyMinutes: draft.dailyMinutes,
            weeklySchedule: draft.weeklySchedule
          });
        }
      });
    }

    draw();
  }

  root.OasisOnboarding = { renderOnboarding };
})(typeof window !== 'undefined' ? window : globalThis);
