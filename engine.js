/**
 * Rafiq Al-Tathbit v9.2 — Realistic Living Oasis Engine
 * Supports exact Ayah-range (من آية كذا لآية كذا), Page (وجه), and Quarter/Hizb (ربع/حزب) tracking!
 * Pure deterministic domain logic (Node & Browser compatible, zero DOM dependencies).
 */
(function (root) {
  'use strict';

  const QuranData =
    typeof module !== 'undefined' && module.exports
      ? require('./quran-data.js')
      : root.QuranData;

  const SCHEMA_VERSION = 9;

  function getLocalDateKey(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseDateKey(key) {
    if (!key || typeof key !== 'string') return new Date();
    const parts = key.split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0, 0);
  }

  function addDays(dateKey, days) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + Math.round(days));
    return getLocalDateKey(d);
  }

  function diffDays(fromKey, toKey) {
    const a = parseDateKey(fromKey);
    const b = parseDateKey(toKey);
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function getDayOfWeek(dateKey) {
    return parseDateKey(dateKey).getDay();
  }

  function createInitialState(todayKey) {
    const today = todayKey || getLocalDateKey();
    return {
      schemaVersion: SCHEMA_VERSION,
      createdAt: today,
      updatedAt: new Date().toISOString(),
      onboardingDone: false,
      tier: 'free',
      profile: {
        journey: 'directional',
        direction: 'from_nas',
        studyMode: 'solo',
        sheikhDays: [6, 2],
        dailyMinutes: 25,
        activeJuz: 30,
        activeSurahId: 114,
        preferredUnit: 'ayahs', // 'ayahs' | 'pages' | 'hizb'
        restorationFocus: false,
        mood: 'auto',
        notifications: { enabled: false, wakeHour: 8, quietStartHour: 22 },
        indicatorStyle: 'stars',
        seasonOverride: 'auto',
        liteMode: false,
        fontScale: 'normal',
        haptics: true
      },
      pause: { active: false, startedAt: null, reason: '' },
      streak: { current: 0, best: 0, lastActiveDate: null },
      points: 0,
      progress: {},
      trash: [],
      dailyLog: {},
      dailyPlan: {},
      reading: { configured: false, currentPage: 1, dailyTargetPages: 5, preferredUnit: 'pages', khatmatCount: 0, log: {} },
      khatimPlan: {
        active: false,
        mode: 'maintain',
        dailyJuz: 1,
        strongJuzList: []
      },
      habits: {
        items: [
          { id: 'h_new', title: 'ورد الحفظ الهادئ', icon: 'sprout', builtIn: true },
          { id: 'h_rev', title: 'ورد المراجعة اليومي', icon: 'dome', builtIn: true },
          { id: 'h_salah', title: 'الصلاة بالمحفوظ', icon: 'star4', builtIn: true },
          { id: 'h_listen', title: 'الاستماع المتقن للورد', icon: 'headphones', builtIn: true },
          { id: 'h_fajr', title: 'تثبيت الفجر الهادئ', icon: 'sun', builtIn: true }
        ],
        log: {}
      },
      history: []
    };
  }

  function computeRetrievability(record, todayKey, pauseState) {
    if (!record || !record.lastReview || record.memorizedPages <= 0) return 0;
    const effectiveToday =
      pauseState && pauseState.active && pauseState.startedAt ? pauseState.startedAt : todayKey;
    const elapsed = Math.max(0, diffDays(record.lastReview, effectiveToday));
    const stability = Math.max(0.5, Number(record.stability) || 1);
    return Math.max(0, Math.min(1, Math.pow(1 + elapsed / (9 * stability), -1)));
  }

  function mistakesToRating(mistakes) {
    const m = Number(mistakes);
    if (m <= 0) return 4;
    if (m <= 2) return 3;
    if (m <= 4) return 2;
    return 1;
  }

  function applyFsrsReview(record, rating, todayKey) {
    const r = Math.max(1, Math.min(4, Math.round(rating)));
    const prevS = Math.max(0.5, Number(record.stability) || 1.5);
    const prevD = Math.max(1, Math.min(10, Number(record.difficulty) || 5));
    const reps = (record.reps || 0) + 1;
    let lapses = record.lapses || 0;
    let newD = prevD;
    let newS = prevS;

    if (r === 1) {
      lapses += 1;
      newD = Math.min(10, prevD + 1.1);
      newS = Math.max(1, prevS * 0.4);
    } else if (r === 2) {
      newD = Math.min(10, prevD + 0.3);
      newS = Math.max(2, prevS * 1.3);
    } else if (r === 3) {
      newD = Math.max(1, prevD - 0.25);
      newS = Math.max(3.5, prevS * (2.05 - (newD - 1) * 0.06));
    } else {
      newD = Math.max(1, prevD - 0.6);
      newS = Math.max(5.5, prevS * (2.7 - (newD - 1) * 0.08));
    }

    newS = Math.round(Math.min(90, newS) * 10) / 10;
    const nextInterval = Math.max(1, Math.round(newS));
    const fullCovered =
      record.memorizedAyahs >= (record.totalAyahs || 1) ||
      record.memorizedPages >= record.totalPages;

    return Object.assign({}, record, {
      stability: newS,
      difficulty: Math.round(newD * 10) / 10,
      reps,
      lapses,
      lastReview: todayKey,
      nextReview: addDays(todayKey, nextInterval),
      isNewFront: fullCovered && r >= 3 && reps >= 2 ? false : record.isNewFront
    });
  }

  // ---------- Onboarding World Builder (Supports Exact Ayah, Page, or Hizb Stopping Point) ----------
  function buildDefaultWeeklySchedule(journey, studyMode, sheikhDays, dailyMinutes) {
    const isRevOnlyJourney = journey === 'returning' || journey === 'khatim';
    const sched = {
      0: isRevOnlyJourney ? 'review_only' : 'hifz_review', // الأحد
      1: isRevOnlyJourney ? 'review_only' : 'hifz_review', // الإثنين
      2: isRevOnlyJourney ? 'review_only' : 'hifz_review', // الثلاثاء
      3: isRevOnlyJourney ? 'review_only' : 'hifz_review', // الأربعاء
      4: isRevOnlyJourney ? 'review_only' : 'hifz_review', // الخميس
      5: 'review_only',                                     // الجمعة: مراجعة وربط أسبوعي افتراضياً
      6: dailyMinutes <= 10 ? 'rest' : (isRevOnlyJourney ? 'review_only' : 'hifz_review') // السبت
    };
    if (studyMode === 'sheikh' && Array.isArray(sheikhDays)) {
      sheikhDays.forEach((d) => {
        if (d >= 0 && d <= 6) sched[d] = 'sheikh';
      });
    }
    return sched;
  }


  function updateReviewStrategy(state, strategy, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    if (!next.profile) next.profile = {};
    next.profile.reviewStrategy = ['balanced', 'cycle', 'restoration'].includes(strategy) ? strategy : 'balanced';
    next.profile.restorationFocus = next.profile.reviewStrategy === 'restoration';
    if (next.dailyPlan) delete next.dailyPlan[today];
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function updateWeeklySchedule(state, weeklySchedule, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    if (!next.profile) next.profile = {};
    next.profile.weeklySchedule = Object.assign({}, next.profile.weeklySchedule || {}, weeklySchedule || {});
    const shDays = [];
    for (let d = 0; d <= 6; d++) {
      if (next.profile.weeklySchedule[d] === 'sheikh') shDays.push(d);
    }
    if (shDays.length) {
      next.profile.sheikhDays = shDays;
      next.profile.studyMode = 'sheikh';
    }
    if (next.dailyPlan) delete next.dailyPlan[today];
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function activateLightDayMode(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    const plan = ensureDailyPlanSnapshot(next, today);
    const incomplete = plan.tasks.filter((t) => !t.completed);
    const completed = plan.tasks.filter((t) => t.completed);
    const gentlePick = incomplete.length ? [Object.assign({}, incomplete[0], { zoneLabel: 'ورد الطاقة الخفيفة 🌿' })] : [];
    plan.tasks = completed.concat(gentlePick);
    plan.lightDay = true;
    plan.headline = 'وضع الطاقة الخفيفة 🌿 — مهمة واحدة يسيرة تكفي اليوم وتحفظ سلسلتك بلا أي ضغط';
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function applyOnboardingProfile(state, config, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    const journey = config.journey || 'directional';
    const direction = config.direction || 'from_nas';
    const studyMode = config.studyMode || 'solo';
    const sheikhDays =
      Array.isArray(config.sheikhDays) && config.sheikhDays.length
        ? config.sheikhDays
        : (next.profile && Array.isArray(next.profile.sheikhDays) && next.profile.sheikhDays.length ? next.profile.sheikhDays : [6, 2]);
    const dailyMinutes = Math.max(10, Math.min(120, Number(config.dailyMinutes) || 25));
    const mood = config.mood || (next.profile && next.profile.mood) || 'night';
    const healthPreset = journey === 'returning' ? 'restoration' : (config.healthPreset || 'mixed');
    const preferredUnit = config.preferredUnit || 'ayahs';

    next.onboardingDone = true;
    next.dailyPlan = {};
    next.updatedAt = new Date().toISOString();
    const weeklySchedule = (config.weeklySchedule && typeof config.weeklySchedule === 'object')
      ? Object.assign(buildDefaultWeeklySchedule(journey, studyMode, sheikhDays, dailyMinutes), config.weeklySchedule)
      : buildDefaultWeeklySchedule(journey, studyMode, sheikhDays, dailyMinutes);
    const syncedSheikhDays = Object.keys(weeklySchedule).filter((k) => weeklySchedule[k] === 'sheikh').map(Number);

    next.profile = Object.assign({}, next.profile, {
      journey,
      direction,
      studyMode: syncedSheikhDays.length ? 'sheikh' : studyMode,
      sheikhDays: syncedSheikhDays.length ? syncedSheikhDays : sheikhDays,
      weeklySchedule,
      dailyMinutes,
      preferredUnit,
      mood,
      restorationFocus: healthPreset === 'restoration' || journey === 'returning'
    });

    if (config.skipSeed) return next;

    const progress = {};
    const seedPastSurah = (s) => {
      let daysAgo = 2;
      let stability = 20;
      let reps = 4;
      if (healthPreset === 'strong') {
        daysAgo = (s.id % 4) + 1;
        stability = 24;
      } else if (healthPreset === 'restoration') {
        daysAgo = 40 + (s.id % 25);
        stability = 3.5;
        reps = 1;
      } else {
        const juz = s.juzStart;
        const mod = juz % 4;
        if (mod === 0 || juz === 30) { daysAgo = 1 + (s.id % 3); stability = 24; }
        else if (mod === 1) { daysAgo = 7 + (s.id % 4); stability = 10; }
        else if (mod === 2) { daysAgo = 18 + (s.id % 6); stability = 5.5; }
        else { daysAgo = 36 + (s.id % 14); stability = 3.5; }
      }
      progress[String(s.id)] = {
        surahId: s.id,
        memorizedPages: s.pages,
        totalPages: s.pages,
        memorizedAyahs: s.ayahs,
        totalAyahs: s.ayahs,
        stability,
        difficulty: 4.5,
        reps,
        lapses: healthPreset === 'restoration' ? 1 : 0,
        lastReview: addDays(today, -daysAgo),
        nextReview: addDays(today, Math.max(-14, Math.round(stability - daysAgo))),
        isNewFront: false,
        ayahRangesLogged: []
      };
    };

    if (journey === 'beginner') {
      const startSurahId = Number(config.upToSurahId) || (direction === 'from_baqarah' ? 1 : 114);
      const startSurah = QuranData.getSurah(startSurahId) || QuranData.getSurah(114);
      next.profile.activeSurahId = startSurah.id;
      next.profile.activeJuz = direction === 'from_nas' ? startSurah.juzStart : startSurah.juzEnd;
      next.progress = {};
      return next;
    }

    if (journey === 'khatim') {
      QuranData.SURAHS.forEach(seedPastSurah);
      next.profile.activeSurahId = direction === 'from_nas' ? 78 : 2;
      next.profile.activeJuz = direction === 'from_nas' ? 30 : 1;
      next.progress = progress;
      return next;
    }

    if (journey === 'custom') {
      const selectedIds = Array.isArray(config.customSurahIds) ? config.customSurahIds.map(Number) : [];
      selectedIds.forEach((id) => {
        const s = QuranData.getSurah(id);
        if (s) seedPastSurah(s);
      });
      const firstSurah = QuranData.getSurah(selectedIds[0] || 78) || QuranData.getSurah(78);
      next.profile.activeSurahId = firstSurah.id;
      next.profile.activeJuz = firstSurah.juzStart;
      next.progress = progress;
      return next;
    }

    // Directional: support exact stoppedAtAyah (e.g., 89 -> next is 90..109) OR stoppedPagesInSurah
    const activeSurahId = Number(config.upToSurahId) || 10;
    const activeSurah = QuranData.getSurah(activeSurahId) || QuranData.getSurah(10);
    const activeJuz = direction === 'from_nas' ? activeSurah.juzStart : activeSurah.juzEnd;
    next.profile.activeSurahId = activeSurah.id;
    next.profile.activeJuz = activeJuz;

    let memorizedAyahs = 0;
    let memorizedPages = 0;

    if (Number.isFinite(Number(config.stoppedAtAyah)) && Number(config.stoppedAtAyah) >= 0) {
      memorizedAyahs = Math.min(activeSurah.ayahs, Math.max(0, Math.round(Number(config.stoppedAtAyah))));
      memorizedPages =
        memorizedAyahs === 0
          ? 0
          : Math.min(
              activeSurah.pages,
              Math.max(0.5, Math.round((memorizedAyahs / activeSurah.ayahs) * activeSurah.pages * 10) / 10)
            );
    } else if (Number.isFinite(Number(config.stoppedPagesInSurah)) && Number(config.stoppedPagesInSurah) >= 0) {
      memorizedPages = Math.min(activeSurah.pages, Math.max(0, Number(config.stoppedPagesInSurah)));
      memorizedAyahs = Math.min(
        activeSurah.ayahs,
        Math.round((memorizedPages / Math.max(1, activeSurah.pages)) * activeSurah.ayahs)
      );
    } else {
      memorizedAyahs = Math.floor(activeSurah.ayahs * 0.5);
      memorizedPages = Math.round((memorizedAyahs / activeSurah.ayahs) * activeSurah.pages * 10) / 10;
    }

    QuranData.SURAHS.forEach((s) => {
      const isCompletedPast = direction === 'from_nas' ? s.id > activeSurah.id : s.id < activeSurah.id;
      if (isCompletedPast) {
        seedPastSurah(s);
      } else if (s.id === activeSurah.id && memorizedAyahs > 0) {
        progress[String(s.id)] = {
          surahId: s.id,
          memorizedPages,
          totalPages: s.pages,
          memorizedAyahs,
          totalAyahs: s.ayahs,
          stability: 2.5,
          difficulty: 5,
          reps: 1,
          lapses: 0,
          lastReview: addDays(today, -1),
          nextReview: today,
          isNewFront: memorizedAyahs < s.ayahs,
          ayahRangesLogged: [{ from: 1, to: memorizedAyahs, date: addDays(today, -1) }]
        };
      }
    });

    next.progress = progress;
    return next;
  }

  // ---------- Living 30-City State Computation ----------
  function computeAllCityStates(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    const mission = generateDailyMission(state, today);
    const missionJuzSet = new Set(mission.tasks.map((t) => t.juz));

    const cities = QuranData.JUZ_CITIES.map((cityDef) => {
      let memorizedPages = 0;
      let totalRetrievabilityWeighted = 0;
      let hasNewFront = false;
      let dueCount = 0;
      let masteredSurahs = 0;
      let maxRepsInCity = 0;

      const surahDetails = cityDef.surahs.map((sEntry) => {
        const rec = state.progress[String(sEntry.surahId)] || null;
        if (!rec || rec.memorizedPages <= 0) {
          return Object.assign({}, sEntry, {
            status: 'virgin',
            memorizedPagesInJuz: 0,
            memorizedAyahs: 0,
            retrievability: 0,
            due: false,
            record: null
          });
        }
        const ayahRatio = rec.totalAyahs
          ? Math.min(1, (rec.memorizedAyahs || 0) / Math.max(1, rec.totalAyahs))
          : Math.min(1, rec.memorizedPages / Math.max(1, rec.totalPages));
        const memInJuz = Math.round(sEntry.pages * ayahRatio * 10) / 10;
        const ret = computeRetrievability(rec, today, state.pause);
        const isDue = !state.pause.active && rec.nextReview <= today;

        memorizedPages += memInJuz;
        totalRetrievabilityWeighted += ret * memInJuz;
        maxRepsInCity = Math.max(maxRepsInCity, rec.reps || 0);
        if (rec.isNewFront || ayahRatio < 0.99) hasNewFront = true;
        if (isDue) dueCount += 1;

        let status = 'mastered';
        if (rec.memorizedPages <= 2 && (rec.reps || 0) <= 1 && ayahRatio < 0.99) {
          status = 'seedling';
        } else if (rec.isNewFront || ayahRatio < 0.99) {
          status = 'building';
        } else if (ret < 0.44) {
          status = 'ruined';
        } else if (ret < 0.72) {
          status = 'fading';
        } else if ((rec.reps || 0) < 2) {
          status = 'seedling';
        } else {
          masteredSurahs += 1;
        }

        return Object.assign({}, sEntry, {
          status,
          memorizedPagesInJuz: memInJuz,
          memorizedAyahs: rec.memorizedAyahs || Math.round(sEntry.ayahs * ayahRatio),
          retrievability: Math.round(ret * 100),
          due: isDue,
          record: rec
        });
      });

      const coverage = Math.min(1, memorizedPages / Math.max(1, cityDef.totalPages));
      const avgRet = memorizedPages > 0 ? totalRetrievabilityWeighted / memorizedPages : 0;

      let cityState = 'virgin';
      if (memorizedPages <= 0) {
        cityState = 'virgin';
      } else if (memorizedPages <= 3 && coverage < 0.25 && maxRepsInCity <= 1) {
        cityState = 'seedling';
      } else if (
        (cityDef.juz === state.profile.activeJuz && state.profile.journey !== 'khatim') ||
        (hasNewFront && coverage < 0.96)
      ) {
        cityState = 'building';
      } else if (avgRet >= 0.70 && maxRepsInCity >= 2) {
        cityState = 'mastered';
      } else if (avgRet >= 0.45) {
        cityState = 'fading';
      } else if (avgRet >= 0.25 && maxRepsInCity >= 1 && masteredSurahs >= 1) {
        cityState = 'building';
      } else {
        cityState = 'ruined';
      }

      const masteryScore =
        cityState === 'virgin'
          ? 0
          : cityState === 'seedling'
          ? Math.max(8, Math.round(coverage * 35))
          : Math.round(
              cityState === 'building'
                ? Math.max(18, coverage * 75 + avgRet * 25)
                : avgRet * 100
            );

      const buildingCount =
        cityState === 'virgin' || cityState === 'seedling'
          ? 0
          : cityState === 'building'
          ? Math.max(2, Math.min(8, Math.round(coverage * 8)))
          : cityState === 'ruined'
          ? 5
          : Math.max(5, Math.min(9, Math.round(5 + (masteryScore / 100) * 4)));

      const villagerCount =
        cityState === 'mastered' ? 5 : cityState === 'building' ? 3 : cityState === 'fading' ? 1 : 0;

      return {
        juz: cityDef.juz,
        title: cityDef.title,
        cityName: cityDef.cityName,
        startPage: cityDef.startPage,
        endPage: cityDef.endPage,
        totalPages: cityDef.totalPages,
        memorizedPages: Math.round(memorizedPages * 10) / 10,
        coveragePercent: Math.round(coverage * 100),
        avgRetrievability: Math.round(avgRet * 100),
        masteryScore,
        state: cityState,
        buildingCount,
        villagerCount,
        dueCount,
        masteredSurahs,
        hasTodayMission: missionJuzSet.has(cityDef.juz),
        surahs: surahDetails
      };
    });

    const ordered =
      state.profile.direction === 'from_baqarah' ? cities : cities.slice().reverse();

    return {
      citiesByJuz: cities,
      orderedCities: ordered,
      summary: {
        mastered: cities.filter((c) => c.state === 'mastered').length,
        building: cities.filter((c) => c.state === 'building' || c.state === 'seedling').length,
        fading: cities.filter((c) => c.state === 'fading').length,
        ruined: cities.filter((c) => c.state === 'ruined').length,
        virgin: cities.filter((c) => c.state === 'virgin').length,
        totalMemorizedPages: Math.round(cities.reduce((acc, c) => acc + c.memorizedPages, 0))
      }
    };
  }

  // ---------- Preview Impact Before Committing (for Stage 3 Honest Evaluation) ----------
  function previewReviewImpact(state, surahId, mistakes, todayKey) {
    const today = todayKey || getLocalDateKey();
    const s = QuranData.getSurah(Number(surahId));
    const rec = state.progress[String(surahId)];
    if (!s || !rec) return null;
    const beforePct = Math.round(computeRetrievability(rec, today, state.pause) * 100);
    const rating = mistakesToRating(mistakes);
    const updated = applyFsrsReview(rec, rating, today);
    const afterPct = Math.round(computeRetrievability(updated, today, state.pause) * 100);
    const daysUntil = Math.max(1, diffDays(today, updated.nextReview));
    return {
      surahName: s.name,
      beforePct,
      afterPct,
      nextReview: updated.nextReview,
      daysUntil,
      rating: mistakesToRating(mistakes)
    };
  }


  function getDailyReviewPageBudget(dailyMin, isReviewOnlyToday, activeSeasonKey, isSheikhToday) {
    let base = 5;
    if (dailyMin <= 12) base = 2;
    else if (dailyMin <= 18) base = 3;
    else if (dailyMin <= 30) base = 5;
    else if (dailyMin <= 50) base = 8;
    else base = 12;

    if (isReviewOnlyToday && dailyMin > 12) base = Math.round(base * 1.35 * 2) / 2;
    if (isSheikhToday) base = Math.max(2, Math.round(base * 0.65 * 2) / 2);
    if (activeSeasonKey === 'ramadan') base = Math.round(base * 1.3 * 2) / 2;
    else if (activeSeasonKey === 'eid_fitr' || activeSeasonKey === 'eid_adha') base = Math.max(1.5, Math.round(base * 0.5 * 2) / 2);
    else if (activeSeasonKey === 'dhul_hijjah' && dailyMin >= 25) base = Math.round(base * 1.15 * 2) / 2;
    return Math.max(1.5, base);
  }

  function getDefaultReviewStrategy(journey) {
    if (journey === 'khatim') return 'cycle';
    if (journey === 'returning') return 'restoration';
    return 'balanced';
  }

  function buildDailyTasksCore(state, today, extraCount) {
    const dow = getDayOfWeek(today);
    const tomorrowDow = (dow + 1) % 7;
    const isSheikhMode = state.profile.studyMode === 'sheikh';
    const sheikhDays = Array.isArray(state.profile.sheikhDays) ? state.profile.sheikhDays : [];
    const weekly = (state.profile && state.profile.weeklySchedule) || null;
    const todayType = weekly && weekly[dow] ? weekly[dow] : (isSheikhMode && sheikhDays.includes(dow) ? 'sheikh' : 'hifz_review');
    const isSheikhToday = todayType === 'sheikh' || (isSheikhMode && sheikhDays.includes(dow));
    const isSheikhTomorrow = (weekly && weekly[tomorrowDow] === 'sheikh') || (isSheikhMode && sheikhDays.includes(tomorrowDow));
    const isRestToday = todayType === 'rest';
    const hasAnyProgress = Object.keys(state.progress || {}).length > 0;
    const isReviewOnlyToday = (todayType === 'review_only' && hasAnyProgress) || state.profile.journey === 'returning';

    const tasks = [];
    const dailyMin = state.profile.dailyMinutes || 25;
    const isKhatim = state.profile.journey === 'khatim';
    const activeSeason = getActiveSeason(state, today);

    if (isRestToday && !extraCount) {
      return {
        paused: false,
        restDay: true,
        todayType: 'rest',
        dayRole: 'rest',
        sheikhStatus: 'rest',
        tasks: [],
        headline: 'اليوم يوم راحتك الأسبوعي 🌿 — سلسلتك محفوظة بأمان، ويمكنك إضافة مراجعة اختيارية متى شئت'
      };
    }

    // 1. New Memorization Front (non-Khatim) — auto-advance if activeSurah is already 100% memorized
    let activeSurah = QuranData.getSurah(state.profile.activeSurahId || 114);
    if (!isKhatim && activeSurah) {
      const curRec = state.progress[String(activeSurah.id)];
      if (curRec && (curRec.memorizedAyahs || 0) >= activeSurah.ayahs) {
        const orderedSurahs = state.profile.direction === 'from_baqarah'
          ? QuranData.SURAHS.slice().sort((a, b) => a.id - b.id)
          : QuranData.SURAHS.slice().sort((a, b) => b.id - a.id);
        const nextUnmem = orderedSurahs.find((s) => {
          const r = state.progress[String(s.id)];
          return !r || (r.memorizedAyahs || 0) < s.ayahs;
        });
        if (nextUnmem) activeSurah = nextUnmem;
      }
    }
    const allowNewToday = !isKhatim && !isReviewOnlyToday && activeSeason.key !== 'eid_fitr' && activeSeason.key !== 'eid_adha';
    if (allowNewToday && activeSurah) {
      const rec = state.progress[String(activeSurah.id)];
      const doneAyahs = rec ? rec.memorizedAyahs || 0 : 0;
      const donePages = rec ? rec.memorizedPages || 0 : 0;
      const remainingAyahs = Math.max(0, activeSurah.ayahs - doneAyahs);

      if (remainingAyahs > 0) {
        const nextAyahFrom = doneAyahs + 1;
        const idealBatch = dailyMin <= 12 ? 5 : (dailyMin >= 40 ? 20 : 12);
        const nextAyahTo =
          remainingAyahs <= idealBatch + 8
            ? activeSurah.ayahs
            : Math.min(activeSurah.ayahs, nextAyahFrom + idealBatch - 1);

        const nextPage = Math.min(
          activeSurah.endPage,
          activeSurah.startPage + Math.floor((doneAyahs / Math.max(1, activeSurah.ayahs)) * activeSurah.pages)
        );
        const targetJuz =
          QuranData.JUZ_CITIES.find((j) => nextPage >= j.startPage && nextPage <= j.endPage)?.juz ||
          activeSurah.juzStart;

        const useAyahDetail = state.profile.preferredUnit === 'ayahs' || activeSurah.isLong;
        tasks.push({
          id: `new_${activeSurah.id}_${today}`,
          type: 'new',
          zoneLabel: isSheikhTomorrow ? 'تجهيز لتسميع الغد مع الشيخ' : isSheikhToday ? 'ورد يوم التسميع مع الشيخ' : 'تأسيس وبناء جديد',
          juz: targetJuz,
          surahId: activeSurah.id,
          surahName: activeSurah.name,
          suggestedPages: 1,
          ayahFrom: nextAyahFrom,
          ayahTo: nextAyahTo,
          targetPage: nextPage,
          detail: useAyahDetail
            ? `سورة ${activeSurah.name}: من آية ${nextAyahFrom} إلى ${nextAyahTo} (من ${activeSurah.ayahs} آية)`
            : `الوجه ${nextPage} من سورة ${activeSurah.name} (محفوظ ${Math.floor(donePages)}/${activeSurah.pages})`,
          estMinutes: 10,
          completed: false
        });
      }
    }

    // 2. Khatim Daily Juz Plan (Active from Day 1, respects dailyJuz = 1, 2, or 5!)
    if (isKhatim) {
      const kp = state.khatimPlan || { mode: 'maintain', dailyJuz: 1, cursorJuz: 1 };
      const dailyJuzCount = Math.max(1, Math.min(5, Number(kp.dailyJuz) || 1));
      let targetJuzList = [];
      if (kp.mode === 'restore') {
        const weakJuz = [];
        for (let j = 1; j <= 30; j++) {
          const jSurahs = QuranData.SURAHS.filter((s) => s.juzStart <= j && s.juzEnd >= j);
          const rets = jSurahs.map((s) => state.progress[String(s.id)]).filter(Boolean).map((r) => computeRetrievability(r, today, state.pause));
          const avg = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
          if (avg < 0.72) weakJuz.push({ juz: j, avg });
        }
        weakJuz.sort((a, b) => a.juz - b.juz);
        targetJuzList = weakJuz.slice(0, dailyJuzCount + (extraCount || 0)).map((x) => x.juz);
      }
      if (!targetJuzList.length) {
        const startJuz = kp.cursorJuz || 1;
        for (let k = 0; k < dailyJuzCount + (extraCount || 0); k++) {
          targetJuzList.push(((startJuz - 1 + k) % 30) + 1);
        }
      }

      targetJuzList.forEach((juzNum) => {
        const jSurahs = QuranData.SURAHS.filter((s) => s.juzStart <= juzNum && s.juzEnd >= juzNum);
        const leadSurah = jSurahs[0];
        if (!leadSurah) return;
        const rec = state.progress[String(leadSurah.id)];
        const ret = rec ? computeRetrievability(rec, today, state.pause) : 0.4;
        const jCity = QuranData.JUZ_CITIES.find((c) => c.juz === juzNum);
        tasks.push({
          id: `khatim_juz_${juzNum}_${today}`,
          type: kp.mode === 'restore' ? 'revive' : 'review',
          zoneLabel: kp.mode === 'restore' ? `ترميم الخاتم — الجزء ${juzNum}` : `ورد الختمة اليومي — الجزء ${juzNum}`,
          juz: juzNum,
          surahId: leadSurah.id,
          surahName: `الجزء ${juzNum} (${jCity ? (jCity.cityName || jCity.title || leadSurah.name) : leadSurah.name})`,
          suggestedPages: 20,
          detail: `مراجعة الجزء ${juzNum} كاملاً — بدءاً من سورة ${leadSurah.name}`,
          retrievability: Math.round(ret * 100),
          estMinutes: 20,
          completed: false
        });
      });

      const headline = kp.mode === 'restore'
        ? `خطة ترميم الخاتم — ${dailyJuzCount} جزء يومياً لإحياء الأجزاء الضعيفة بالتدرج`
        : `ورد الخاتم المنتظم — ${dailyJuzCount} جزء يومياً لإتمام الختمة في ${Math.ceil(30 / dailyJuzCount)} يوماً`;
      return {
        paused: false,
        sheikhStatus: isSheikhMode ? (isSheikhToday ? 'today' : isSheikhTomorrow ? 'tomorrow' : 'normal') : 'solo',
        tasks,
        headline
      };
    }

    // 3. Restoration / Review Tasks — STRICTLY from memorized surahs, COHESIVE Juz-by-Juz!
    const candidates = [];
    Object.keys(state.progress).forEach((key) => {
      const rec = state.progress[key];
      if (!rec || rec.memorizedPages <= 0) return;
      const s = QuranData.getSurah(rec.surahId);
      if (!s) return;
      const ret = computeRetrievability(rec, today, state.pause);
      const isDue = rec.nextReview <= today || ret < 0.75;
      if (isDue) {
        candidates.push({
          rec,
          surah: s,
          ret,
          isRuined: ret < 0.44,
          juz: state.profile.direction === 'from_nas' ? s.juzStart : s.juzEnd
        });
      }
    });

    const ruinedCount = candidates.filter((c) => c.isRuined).length;
    const strategy = (state.profile && state.profile.reviewStrategy) || getDefaultReviewStrategy(state.profile && state.profile.journey);
    const isRestoration = strategy === 'restoration' || Boolean(state.profile.restorationFocus || ruinedCount >= 5);
    const dir = (state.profile && state.profile.direction) || 'from_baqarah';

    candidates.sort((a, b) => {
      const aCont = a.rec.reviewCursorPage && a.rec.reviewCursorPage > a.surah.startPage ? 1 : 0;
      const bCont = b.rec.reviewCursorPage && b.rec.reviewCursorPage > b.surah.startPage ? 1 : 0;
      if (aCont !== bCont) return bCont - aCont;

      if (isSheikhTomorrow || isSheikhToday || strategy === 'balanced') {
        if (a.rec.isNewFront !== b.rec.isNewFront) return a.rec.isNewFront ? -1 : 1;
      }
      if (strategy === 'cycle') {
        if (a.juz !== b.juz) return dir === 'from_baqarah' ? a.juz - b.juz : b.juz - a.juz;
        return dir === 'from_baqarah' ? a.surah.id - b.surah.id : b.surah.id - a.surah.id;
      }
      if (isRestoration) {
        if (a.isRuined !== b.isRuined) return a.isRuined ? -1 : 1;
        if (a.juz !== b.juz) return dir === 'from_baqarah' ? a.juz - b.juz : b.juz - a.juz;
        return dir === 'from_baqarah' ? a.surah.id - b.surah.id : b.surah.id - a.surah.id;
      }
      if (Math.abs(a.ret - b.ret) > 0.14) return a.ret - b.ret;
      if (a.juz !== b.juz) return dir === 'from_baqarah' ? a.juz - b.juz : b.juz - a.juz;
      return dir === 'from_baqarah' ? a.surah.id - b.surah.id : b.surah.id - a.surah.id;
    });

    const pageBudget = getDailyReviewPageBudget(dailyMin, isReviewOnlyToday, activeSeason.key, isSheikhToday) + ((extraCount || 0) * 2.5);
    const maxReviewCards = (dailyMin <= 12 ? 1 : (dailyMin >= 45 ? 3 : 2)) + (extraCount || 0);
    const pickedSurahs = new Set(tasks.map((t) => t.surahId));
    let usedPages = 0;
    let revCardsAdded = 0;

    for (let i = 0; i < candidates.length && revCardsAdded < maxReviewCards && (usedPages < pageBudget || revCardsAdded === 0); i++) {
      const c = candidates[i];
      if (pickedSurahs.has(c.surah.id)) continue;

      const remainingBudget = Math.max(1.5, Math.round((pageBudget - usedPages) * 2) / 2);

      // CASE 1: Short surahs (< 2 pages, e.g. Juz Amma) -> Bundle consecutive due short surahs in the SAME Juz into ONE balanced card!
      if (c.surah.pages < 2) {
        const sameJuzShorts = candidates.filter((x) => x.juz === c.juz && x.surah.pages < 2 && !pickedSurahs.has(x.surah.id));
        sameJuzShorts.sort((x, y) => (dir === 'from_baqarah' ? x.surah.id - y.surah.id : y.surah.id - x.surah.id));
        const bundle = [];
        let bundlePages = 0;
        const targetBundlePages = Math.min(Math.max(2, remainingBudget), 4.5);
        for (let k = 0; k < sameJuzShorts.length; k++) {
          const item = sameJuzShorts[k];
          if (bundle.length > 0 && bundlePages + item.surah.pages > targetBundlePages + 0.6) break;
          bundle.push(item);
          bundlePages += item.surah.pages;
        }
        bundle.forEach((b) => pickedSurahs.add(b.surah.id));
        const bPages = Math.max(0.5, Math.round(bundlePages * 10) / 10);
        const avgRet = Math.round((bundle.reduce((acc, b) => acc + b.ret, 0) / bundle.length) * 100);
        const firstS = bundle[0].surah;
        const lastS = bundle[bundle.length - 1].surah;
        const bundleIds = bundle.map((b) => b.surah.id);
        const isMulti = bundle.length > 1;
        tasks.push({
          id: `rev_bundle_${firstS.id}_${lastS.id}_${today}`,
          type: bundle.some((b) => b.isRuined) ? 'revive' : 'review',
          zoneLabel: bundle.some((b) => b.isRuined)
            ? `حزمة ترميم الجزء ${c.juz}`
            : (strategy === 'cycle' ? `دورة مراجعة الجزء ${c.juz}` : `حزمة تثبيت الجزء ${c.juz}`),
          juz: c.juz,
          surahId: firstS.id,
          bundleSurahIds: bundleIds,
          surahName: isMulti ? `من ${firstS.name} إلى ${lastS.name}` : firstS.name,
          suggestedPages: bPages,
          detail: isMulti
            ? `حزمة متكافئة: ${bundle.length} سور (${bPages} وجه) — يُحدَّث ثباتها جميعاً بضغطة واحدة`
            : `سورة ${firstS.name} (${bPages} وجه)`,
          retrievability: avgRet,
          estMinutes: Math.max(4, Math.round(bPages * 2.5)),
          completed: false
        });
        usedPages += bPages;
        revCardsAdded += 1;
        continue;
      }

      pickedSurahs.add(c.surah.id);

      // CASE 2: Long surahs (> 6 pages, e.g. Al-Baqarah, Al-Imran, Al-A'raf) -> Sequential budget-sized segment with saved cursor!
      if (c.surah.pages > 6) {
        const segSize = Math.max(2, Math.min(Math.round(remainingBudget), 5));
        const totalSegs = Math.max(2, Math.ceil(c.surah.pages / segSize));
        const curStart = (c.rec.reviewCursorPage && c.rec.reviewCursorPage >= c.surah.startPage && c.rec.reviewCursorPage <= c.surah.endPage)
          ? c.rec.reviewCursorPage
          : c.surah.startPage;
        const segEnd = Math.min(c.surah.endPage, curStart + segSize - 1);
        const segIdx = Math.min(totalSegs, Math.floor((curStart - c.surah.startPage) / segSize) + 1);
        const segPages = segEnd - curStart + 1;
        tasks.push({
          id: `rev_${c.surah.id}_p${curStart}_${today}`,
          type: c.isRuined ? 'revive' : 'review',
          zoneLabel: c.rec.isNewFront
            ? 'الربط القريب (مقطع متسلسل)'
            : (c.isRuined ? `ترميم سورة ${c.surah.name} بالتدرج` : `مقطع مراجعة متكافئ`),
          juz: c.juz,
          surahId: c.surah.id,
          segFromPage: curStart,
          segToPage: segEnd,
          segIndex: segIdx,
          segTotal: totalSegs,
          surahName: `${c.surah.name} (المقطع ${segIdx}/${totalSegs})`,
          suggestedPages: segPages,
          detail: `سورة ${c.surah.name} • ص ${curStart} إلى ص ${segEnd} (${segPages} أوجه — ينتقل تلقائياً للمقطع التالي)`,
          retrievability: Math.round(c.ret * 100),
          estMinutes: Math.max(5, Math.round(segPages * 2.5)),
          completed: false
        });
        usedPages += segPages;
        revCardsAdded += 1;
        continue;
      }

      // CASE 3: Medium surahs (2..6 pages) -> Whole cohesive surah card
      tasks.push({
        id: `rev_${c.surah.id}_${today}`,
        type: c.isRuined ? 'revive' : 'review',
        zoneLabel: (isSheikhToday || isSheikhTomorrow) && c.rec.isNewFront
          ? 'الربط القريب لتسميع الشيخ'
          : (c.rec.isNewFront ? 'الربط القريب' : (c.isRuined ? `ترميم الجزء ${c.juz}` : 'ريّ وتثبيت')),
        juz: c.juz,
        surahId: c.surah.id,
        surahName: c.surah.name,
        suggestedPages: c.surah.pages,
        detail: `سورة ${c.surah.name} كاملة (${c.surah.pages} أوجه)`,
        retrievability: Math.round(c.ret * 100),
        estMinutes: Math.max(5, Math.round(c.surah.pages * 2.5)),
        completed: false
      });
      usedPages += c.surah.pages;
      revCardsAdded += 1;
    }

    // Sheikh Day & Prep take headline priority over generic restoration text!
    let headline = 'خطة اليوم متوازنة ومبنية بدقة على تقدمك الفعلي';
    if (activeSeason.key === 'eid_fitr') {
      headline = 'عيد فطر مبارك ✦ — تقبّل الله صيامكم، تم تخفيف ورد اليوم تلقائياً بلا أي ضغط';
    } else if (activeSeason.key === 'eid_adha') {
      headline = 'عيد أضحى مبارك ✦ — تقبّل الله طاعتكم، ورد معايدة خفيف للحفاظ على سلسلتك';
    } else if (activeSeason.key === 'ramadan') {
      headline = 'موسم رمضان المبارك 🌙 — تم تعزيز ورد المراجعة والتلاوة تلقائياً لختمة رمضان';
    } else if (isReviewOnlyToday && state.profile.journey === 'returning') {
      headline = 'خطة العودة والترميم الهادئ — بدون حفظ جديد، نُحيي محفوظك جزءاً بجزء بلا ضغط';
    } else if (isReviewOnlyToday) {
      headline = 'اليوم في جدولك مخصص للمراجعة والربط فقط (بدون حفظ جديد)';
    } else if (isSheikhToday) {
      headline = 'اليوم موعد التسميع مع الشيخ — ورد خفيف ومركّز على القريب بدون ضغط';
    } else if (isSheikhTomorrow) {
      headline = 'غداً موعد التسميع مع الشيخ — الأولوية لتجهيز الحفظ الجديد والماضي القريب';
    } else if (isRestoration) {
      headline = 'خطة ترميم متماسكة — نُحيي المحفوظ جزءاً بجزء بالترتيب بلا تشتيت';
    }

    return {
      paused: false,
      todayType,
      dayRole: todayType,
      sheikhStatus: isSheikhMode ? (isSheikhToday ? 'today' : isSheikhTomorrow ? 'tomorrow' : 'normal') : 'solo',
      tasks,
      headline
    };
  }

  // ---------- Strictly Grounded Closed Daily Mission (Daily Checklist with ✓ Done State!) ----------
  function generateDailyMission(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    if (state.pause && state.pause.active) {
      return {
        paused: true,
        sheikhStatus: 'paused',
        tasks: [],
        allDone: false,
        doneCount: 0,
        totalCount: 0,
        headline: 'أنت في وضع الإجازة / أيام العذر — سلسلتك محفوظة بأمان بدون أي ضغط.'
      };
    }

    const saved = state.dailyPlan && state.dailyPlan[today];
    if (saved && Array.isArray(saved.tasks) && saved.tasks.length > 0) {
      // Refresh live retrievability on incomplete review tasks
      const tasks = saved.tasks.map((t) => {
        if (t.completed) return t;
        const rec = state.progress[String(t.surahId)];
        if (rec && t.type !== 'new') {
          return Object.assign({}, t, { retrievability: Math.round(computeRetrievability(rec, today, state.pause) * 100) });
        }
        return t;
      });
      const doneCount = tasks.filter((t) => t.completed).length;
      return {
        paused: false,
        dayRole: saved.dayRole || saved.todayType || 'hifz_review',
        lightMode: Boolean(saved.lightDay),
        sheikhStatus: saved.sheikhStatus,
        tasks,
        doneCount,
        totalCount: tasks.length,
        allDone: tasks.length > 0 && doneCount === tasks.length,
        headline: doneCount === tasks.length && tasks.length > 0
          ? 'أتممت ورد اليوم بالكامل ✦ يمكنك التوقف هنا أو إضافة مراجعة إضافية اختيارياً'
          : saved.headline
      };
    }

    const built = buildDailyTasksCore(state, today, 0);
    // Reflect any surahs already logged today (e.g. if called before plan was cached)
    const dayLog = state.dailyLog && state.dailyLog[today];
    const doneIds = new Set((dayLog && dayLog.doneSurahIds) || []);
    const tasks = built.tasks.map((t) => {
      if (doneIds.has(`${t.type === 'new' ? 'new' : 'rev'}:${t.surahId}`)) {
        const rec = state.progress[String(t.surahId)];
        return Object.assign({}, t, {
          completed: true,
          retrievability: rec ? Math.round(computeRetrievability(rec, today, state.pause) * 100) : t.retrievability
        });
      }
      return t;
    });
    const doneCount = tasks.filter((t) => t.completed).length;
    return Object.assign({}, built, {
      tasks,
      doneCount,
      totalCount: tasks.length,
      allDone: tasks.length > 0 && doneCount === tasks.length
    });
  }

  function ensureDailyPlanSnapshot(next, today) {
    if (!next.dailyPlan) next.dailyPlan = {};
    if (!next.dailyPlan[today] || !Array.isArray(next.dailyPlan[today].tasks) || !next.dailyPlan[today].tasks.length) {
      const built = buildDailyTasksCore(next, today, 0);
      next.dailyPlan[today] = {
        dayRole: built.dayRole || built.todayType || 'hifz_review',
        sheikhStatus: built.sheikhStatus,
        headline: built.headline,
        tasks: built.tasks
      };
    }
    return next.dailyPlan[today];
  }

  function markDailyTaskDone(next, today, kind, surahId, extraMeta) {
    const plan = ensureDailyPlanSnapshot(next, today);
    const rec = next.progress[String(surahId)];
    const newPct = rec ? Math.round(computeRetrievability(rec, today, next.pause) * 100) : 100;
    let matched = false;
    plan.tasks = plan.tasks.map((t) => {
      const isMatch = (kind === 'new' ? t.type === 'new' : t.type !== 'new') && Number(t.surahId) === Number(surahId);
      if (isMatch && !t.completed) {
        matched = true;
        return Object.assign({}, t, {
          completed: true,
          retrievability: newPct,
          nextReview: rec ? rec.nextReview : null
        }, extraMeta || {});
      }
      return t;
    });
    if (!next.dailyLog[today]) {
      next.dailyLog[today] = { newPages: 0, reviews: 0, minutes: 0, golden: false, caughtUp: false, doneSurahIds: [] };
    }
    if (!Array.isArray(next.dailyLog[today].doneSurahIds)) next.dailyLog[today].doneSurahIds = [];
    const tag = `${kind === 'new' ? 'new' : 'rev'}:${surahId}`;
    if (!next.dailyLog[today].doneSurahIds.includes(tag)) next.dailyLog[today].doneSurahIds.push(tag);
    return matched;
  }

  function addExtraReviewTask(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    const plan = ensureDailyPlanSnapshot(next, today);
    const existingIds = new Set(plan.tasks.map((t) => Number(t.surahId)));
    const expanded = buildDailyTasksCore(next, today, plan.tasks.length + 2);
    const candidate = expanded.tasks.find((t) => t.type !== 'new' && !existingIds.has(Number(t.surahId)));
    if (candidate) {
      plan.tasks.push(candidate);
      return { state: next, added: candidate };
    }
    return { state: next, added: null };
  }

  function touchStreakAndLog(next, todayKey, delta) {
    if (!next.dailyLog[todayKey]) {
      next.dailyLog[todayKey] = { newPages: 0, reviews: 0, minutes: 0, golden: false, caughtUp: false };
    }
    const log = next.dailyLog[todayKey];
    log.newPages += delta.newPages || 0;
    log.reviews += delta.reviews || 0;
    log.minutes += delta.minutes || 5;
    if (log.newPages >= 0.5 || log.reviews >= 2) log.golden = true;

    if (next.streak.lastActiveDate !== todayKey) {
      let checkDay = addDays(todayKey, -1);
      const weekly = next.profile && next.profile.weeklySchedule;
      let bridgedRest = false;
      for (let step = 0; step < 3; step++) {
        if (next.streak.lastActiveDate === checkDay) { bridgedRest = true; break; }
        const cDow = getDayOfWeek(checkDay);
        if (weekly && weekly[cDow] === 'rest') {
          checkDay = addDays(checkDay, -1);
        } else {
          break;
        }
      }
      if (next.streak.lastActiveDate === checkDay) bridgedRest = true;
      if (bridgedRest || (next.pause && next.pause.active)) {
        next.streak.current = (next.streak.current || 0) + 1;
      } else {
        next.streak.current = 1;
      }
      next.streak.lastActiveDate = todayKey;
      next.streak.best = Math.max(next.streak.best || 0, next.streak.current);
    }
  }

  /**
   * Logs new memorization by Ayah range (from..to), Pages (وجه), OR Quarter/Hizb (ربع/حزب)!
   */
  function logNewMemorization(state, payload, todayKey) {
    const today = todayKey || getLocalDateKey();
    const surah = QuranData.getSurah(Number(payload.surahId));
    if (!surah) return { state, event: null };

    const next = JSON.parse(JSON.stringify(state));
    ensureDailyPlanSnapshot(next, today);
    const key = String(surah.id);
    const mistakes = Number(payload.mistakes || 0);
    const existing = next.progress[key];
    const wasVirgin = !existing || existing.memorizedPages <= 0;

    let newMemAyahs = existing ? existing.memorizedAyahs || 0 : 0;
    let newMemPages = existing ? existing.memorizedPages || 0 : 0;
    let pagesAdded = 1;
    let detailLabel = '+1 وجه';

    const ayahFrom = Number(payload.ayahFrom);
    const ayahTo = Number(payload.ayahTo);

    if (Number.isFinite(ayahFrom) && Number.isFinite(ayahTo) && ayahTo >= ayahFrom && ayahTo > 0) {
      const clampedTo = Math.min(surah.ayahs, Math.round(ayahTo));
      const clampedFrom = Math.max(1, Math.round(ayahFrom));
      const countAyahs = Math.max(1, clampedTo - clampedFrom + 1);
      newMemAyahs = Math.min(surah.ayahs, Math.max(newMemAyahs, clampedTo));
      newMemPages = Math.min(
        surah.pages,
        Math.max(0.5, Math.round((newMemAyahs / surah.ayahs) * surah.pages * 10) / 10)
      );
      pagesAdded = Math.max(0.5, Math.round((countAyahs / surah.ayahs) * surah.pages * 10) / 10);
      detailLabel = `آيات ${clampedFrom}–${clampedTo}`;
    } else if (payload.hizbFraction && Number(payload.hizbFraction) > 0) {
      // 1 Hizb = 10 pages, 1/4 Hizb (ربع) = 2.5 pages, 1/2 Hizb = 5 pages
      pagesAdded = Number(payload.hizbFraction) * 10;
      newMemPages = Math.min(surah.pages, Math.round((newMemPages + pagesAdded) * 10) / 10);
      newMemAyahs = Math.min(surah.ayahs, Math.round((newMemPages / surah.pages) * surah.ayahs));
      detailLabel =
        payload.hizbFraction === 0.25 ? 'ربع حزب' : payload.hizbFraction === 0.5 ? 'نصف حزب' : 'حزب كامل';
    } else {
      pagesAdded = Math.max(0.5, Number(payload.pagesCount) || 1);
      newMemPages = Math.min(surah.pages, Math.round((newMemPages + pagesAdded) * 10) / 10);
      newMemAyahs = Math.min(surah.ayahs, Math.round((newMemPages / surah.pages) * surah.ayahs));
      detailLabel = `+${pagesAdded} وجه`;
    }

    const isComplete = newMemAyahs >= surah.ayahs || newMemPages >= surah.pages;
    if (isComplete) {
      newMemAyahs = surah.ayahs;
      newMemPages = surah.pages;
    }

    if (existing) {
      existing.memorizedPages = newMemPages;
      existing.memorizedAyahs = newMemAyahs;
      existing.totalAyahs = surah.ayahs;
      existing.lastReview = today;
      existing.nextReview = addDays(today, mistakes >= 3 ? 1 : 2);
      existing.stability = Math.max(1.5, mistakes >= 3 ? 1.5 : existing.stability || 2);
      existing.reps = (existing.reps || 0) + 1;
      existing.isNewFront = !isComplete;
      if (Number.isFinite(ayahFrom) && Number.isFinite(ayahTo) && ayahTo > 0) {
        existing.ayahRangesLogged = existing.ayahRangesLogged || [];
        existing.ayahRangesLogged.push({ from: ayahFrom, to: ayahTo, date: today });
      }
    } else {
      next.progress[key] = {
        surahId: surah.id,
        memorizedPages: newMemPages,
        totalPages: surah.pages,
        memorizedAyahs: newMemAyahs,
        totalAyahs: surah.ayahs,
        stability: mistakes >= 3 ? 1.2 : 2,
        difficulty: 5,
        reps: 1,
        lapses: 0,
        lastReview: today,
        nextReview: addDays(today, 1),
        isNewFront: !isComplete,
        ayahRangesLogged:
          Number.isFinite(ayahFrom) && Number.isFinite(ayahTo) && ayahTo > 0
            ? [{ from: ayahFrom, to: ayahTo, date: today }]
            : []
      };
    }

    const juz =
      Number(payload.juz) ||
      (next.profile.direction === 'from_nas' ? surah.juzStart : surah.juzEnd);
    next.profile.activeJuz = juz;
    next.profile.activeSurahId = surah.id;

    // Advance cleanly to the next Surah ONLY when current surah reaches 100% ayahs!
    if (isComplete && (next.profile.journey === 'directional' || next.profile.journey === 'beginner')) {
      const nextId = next.profile.direction === 'from_nas' ? surah.id - 1 : surah.id + 1;
      const nextSurah = QuranData.getSurah(nextId);
      if (nextSurah) {
        next.profile.activeSurahId = nextSurah.id;
        next.profile.activeJuz =
          next.profile.direction === 'from_nas' ? nextSurah.juzStart : nextSurah.juzEnd;
      }
    }

    next.updatedAt = new Date().toISOString();
    touchStreakAndLog(next, today, {
      newPages: pagesAdded,
      minutes: Math.max(5, Number(payload.minutes) || 10)
    });

    next.history.unshift({
      type: wasVirgin ? 'sprout' : 'build',
      juz,
      surahId: surah.id,
      surahName: surah.name,
      detail: detailLabel,
      date: today
    });
    next.history = next.history.slice(0, 40);

    const earnedNew = Math.max(15, Math.round((typeof addedPages !== 'undefined' ? addedPages : 1) * 25));
    next.points = (next.points || 0) + earnedNew;
    markDailyTaskDone(next, today, 'new', surah.id);
    return {
      state: next,
      pointsEarned: earnedNew,
      event: {
        type: wasVirgin ? 'sprout' : 'build',
        juz,
        surahId: surah.id,
        surahName: surah.name,
        completedSurah: isComplete
      }
    };
  }

  function logReview(state, payload, todayKey) {
    const today = todayKey || getLocalDateKey();
    const surah = QuranData.getSurah(Number(payload.surahId));
    if (!surah) return { state, event: null, error: 'سورة غير موجودة' };

    const key = String(surah.id);
    const existing = state.progress[key];
    if (!existing || existing.memorizedPages <= 0) {
      return {
        state,
        event: null,
        error: 'لا يمكن مراجعة سورة بكر قبل تأسيس حفظها أولاً.'
      };
    }

    const next = JSON.parse(JSON.stringify(state));
    const rating =
      typeof payload.mistakes === 'number'
        ? mistakesToRating(payload.mistakes)
        : Number(payload.rating) || 3;

    // CRITICAL: Lock today's dailyPlan snapshot BEFORE updating progress so reviewed surah gets ✓ and NEVER gets replaced!
    ensureDailyPlanSnapshot(next, today);
    const prevRet = computeRetrievability(existing, today, state.pause);
    const bundleIds = Array.isArray(payload.bundleSurahIds) && payload.bundleSurahIds.length > 1
      ? payload.bundleSurahIds.map(Number)
      : null;
    if (bundleIds) {
      bundleIds.forEach((bid) => {
        const bRec = next.progress[String(bid)];
        if (bRec && bRec.memorizedPages > 0) {
          next.progress[String(bid)] = applyFsrsReview(bRec, rating, today);
        }
      });
    } else if (payload.segToPage && Number(payload.segToPage) < surah.endPage) {
      const nextCursor = Number(payload.segToPage) + 1;
      next.progress[key] = Object.assign({}, next.progress[key], {
        lastReview: today,
        nextReview: addDays(today, 1),
        reviewCursorPage: nextCursor,
        reps: (next.progress[key].reps || 0) + 1
      });
    } else {
      next.progress[key] = applyFsrsReview(next.progress[key], rating, today);
      next.progress[key].reviewCursorPage = null;
    }
    markDailyTaskDone(next, today, 'rev', surah.id);
    next.updatedAt = new Date().toISOString();

    const juz =
      Number(payload.juz) ||
      (next.profile.direction === 'from_nas' ? surah.juzStart : surah.juzEnd);
    const wasRuinedOrFading = prevRet < 0.72;

    touchStreakAndLog(next, today, { reviews: 1, minutes: Math.max(5, Number(payload.minutes) || 8) });
    next.history.unshift({
      type: wasRuinedOrFading ? 'revive' : 'reinforce',
      juz,
      surahId: surah.id,
      surahName: surah.name,
      rating,
      detail: payload.rangeLabel || `تقييم ${rating}/4`,
      date: today
    });
    next.history = next.history.slice(0, 40);

    return {
      state: next,
      pointsEarned: (next.points = (next.points || 0) + (wasRuinedOrFading ? 35 : 20), wasRuinedOrFading ? 35 : 20),
      event: { type: wasRuinedOrFading ? 'revive' : 'reinforce', juz, surahId: surah.id, surahName: surah.name }
    };
  }

  function togglePauseMode(state, reason, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    if (next.pause.active) {
      const pausedDays = Math.max(0, diffDays(next.pause.startedAt || today, today));
      if (pausedDays > 0) {
        Object.keys(next.progress).forEach((k) => {
          const rec = next.progress[k];
          if (rec.lastReview) rec.lastReview = addDays(rec.lastReview, pausedDays);
          if (rec.nextReview) rec.nextReview = addDays(rec.nextReview, pausedDays);
        });
      }
      next.pause = { active: false, startedAt: null, reason: '' };
    } else {
      next.pause = { active: true, startedAt: today, reason: reason || 'إجازة / عذر' };
    }
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function catchUpYesterday(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    const yesterday = addDays(today, -1);
    const next = JSON.parse(JSON.stringify(state));
    if (!next.dailyLog[yesterday]) {
      next.dailyLog[yesterday] = { newPages: 0, reviews: 1, minutes: 10, golden: true, caughtUp: true };
      next.streak.current = Math.max(1, (next.streak.current || 0) + 1);
      next.streak.best = Math.max(next.streak.best || 0, next.streak.current);
      if (!next.streak.lastActiveDate || next.streak.lastActiveDate < yesterday) {
        next.streak.lastActiveDate = yesterday;
      }
      next.updatedAt = new Date().toISOString();
    }
    return next;
  }

  function getSevenDayStrip(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    const dayNames = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
    const strip = [];
    for (let i = 6; i >= 0; i--) {
      const k = addDays(today, -i);
      const entry = state.dailyLog[k] || null;
      strip.push({
        date: k,
        label: dayNames[getDayOfWeek(k)],
        isToday: i === 0,
        isYesterday: i === 1,
        active: Boolean(entry && (entry.newPages > 0 || entry.reviews > 0)),
        golden: Boolean(entry && entry.golden),
        caughtUp: Boolean(entry && entry.caughtUp)
      });
    }
    return strip;
  }

  function importBackup(rawJson, todayKey) {
    const today = todayKey || getLocalDateKey();
    const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!parsed || typeof parsed !== 'object') throw new Error('ملف النسخة الاحتياطية غير صالح');
    if (parsed.schemaVersion === SCHEMA_VERSION && parsed.progress) {
      return Object.assign(createInitialState(today), parsed, {
        onboardingDone: true,
        updatedAt: new Date().toISOString()
      });
    }
    const next = createInitialState(today);
    next.onboardingDone = true;
    const addLegacySurah = (surahId, isMastered) => {
      const s = QuranData.getSurah(Number(surahId));
      if (!s) return;
      next.progress[String(s.id)] = {
        surahId: s.id,
        memorizedPages: s.pages,
        totalPages: s.pages,
        memorizedAyahs: s.ayahs,
        totalAyahs: s.ayahs,
        stability: isMastered ? 18 : 4,
        difficulty: 4.5,
        reps: isMastered ? 5 : 2,
        lapses: 0,
        lastReview: addDays(today, isMastered ? -3 : -1),
        nextReview: addDays(today, isMastered ? 12 : 1),
        isNewFront: !isMastered,
        ayahRangesLogged: []
      };
    };
    if (Array.isArray(parsed.solidOld)) {
      parsed.solidOld.forEach((item) => addLegacySurah(typeof item === 'object' ? item.surahId || item.id : item, true));
    }
    if (Array.isArray(parsed.solidNew)) {
      parsed.solidNew.forEach((item) => addLegacySurah(typeof item === 'object' ? item.surahId || item.id : item, false));
    }
    if (parsed.streak && typeof parsed.streak === 'number') {
      next.streak.current = parsed.streak;
      next.streak.best = parsed.streak;
    }
    return next;
  }

  const SUGGESTED_HABITS = [
    { id: 's_prayers', title: 'الصلوات الخمس في وقتها', icon: 'dome' },
    { id: 's_read', title: 'ورد القراءة والتلاوة', icon: 'book' },
    { id: 's_azkar', title: 'أذكار الصباح والمساء', icon: 'sun' },
    { id: 's_listen', title: 'الاستماع لقارئ متقن', icon: 'headphones' },
    { id: 's_qiyam', title: 'ركعتان قيام ليل', icon: 'moon' },
    { id: 's_dua', title: 'الدعاء بالتثبيت والبركة', icon: 'star4' }
  ];

  function ensureHabits(state) {
    if (!state.habits || !Array.isArray(state.habits.items)) {
      state.habits = {
        items: [
          { id: 'h_new', title: 'ورد الحفظ اليومي', icon: 'sprout', builtIn: false },
          { id: 'h_rev', title: 'مراجعة التثبيت', icon: 'dome', builtIn: false }
        ],
        log: {}
      };
    }
    if (!state.habits.log) state.habits.log = {};
    return state.habits;
  }

  function isHabitScheduledOn(habit, dateKey) {
    if (!habit || !Array.isArray(habit.days) || habit.days.length === 0 || habit.days.length >= 7) return true;
    return habit.days.includes(getDayOfWeek(dateKey));
  }

  function getAutoPlanHabits(state, dateKey) {
    const dKey = dateKey || getLocalDateKey();
    const dow = getDayOfWeek(dKey);
    const prof = (state && state.profile) || {};
    const weekly = prof.weeklySchedule || buildDefaultWeeklySchedule(prof.journey, prof.studyMode, prof.sheikhDays, prof.dailyMinutes);
    const role = weekly[dow] || 'hifz_review';
    const dLog = (state && state.dailyLog && state.dailyLog[dKey]) || {};
    const plan = (state && state.dailyPlan && state.dailyPlan[dKey]) || null;
    const readPages = (state && state.reading && state.reading.dailyLog && state.reading.dailyLog[dKey]) || 0;
    const manualLog = (state && state.habits && state.habits.log && state.habits.log[dKey]) || {};
    const isHifzJourney = prof.journey !== 'khatim' && prof.journey !== 'returning';
    const hasProgress = Object.keys((state && state.progress) || {}).length > 0;

    const auto = [];
    if (isHifzJourney) {
      const hifzSched = (role === 'hifz_review' || role === 'sheikh') || (role === 'review_only' && !hasProgress);
      const hifzDone = Boolean((dLog.newPages || 0) > 0 || (plan && Array.isArray(plan.tasks) && plan.tasks.some((t) => t.type === 'new' && t.completed)));
      auto.push({
        id: 'auto_hifz',
        title: 'ورد الحفظ الجديد',
        auto: true,
        targetMode: 'hifz',
        scheduled: hifzSched,
        done: hifzDone,
        roleHint: role === 'rest' ? 'يوم راحة' : (role === 'review_only' ? 'مراجعة فقط' : 'حسب خطتك')
      });
    }
    const revSched = role !== 'rest' && (hasProgress || prof.journey === 'khatim' || prof.journey === 'returning');
    const revDone = Boolean((dLog.reviews || 0) > 0 || (plan && Array.isArray(plan.tasks) && plan.tasks.some((t) => t.type !== 'new' && t.completed)));
    auto.push({
      id: 'auto_review',
      title: 'ورد المراجعة والترميم',
      auto: true,
      targetMode: 'hifz',
      scheduled: revSched,
      done: revDone,
      roleHint: role === 'rest' ? 'يوم راحة' : (hasProgress ? 'حسب خطتك' : 'يبدأ بعد أول حفظ')
    });
    const readDone = Boolean(readPages > 0 || manualLog.auto_reading);
    auto.push({
      id: 'auto_reading',
      title: 'ورد القراءة اليومي',
      auto: true,
      targetMode: 'reading',
      scheduled: role !== 'rest',
      done: readDone,
      roleHint: role === 'rest' ? 'يوم راحة' : 'رحلة القراءة'
    });
    return auto;
  }

  function getTodayHabits(state, todayKey) {
    const today = todayKey || getLocalDateKey();
    const h = ensureHabits(JSON.parse(JSON.stringify(state)));
    const dayLog = h.log[today] || {};
    const autoItems = getAutoPlanHabits(state, today);
    const customItems = h.items.map((it) => Object.assign({}, it, {
      days: Array.isArray(it.days) && it.days.length ? it.days.slice() : null,
      scheduled: isHabitScheduledOn(it, today),
      done: Boolean(dayLog[it.id])
    }));
    const scheduledAuto = autoItems.filter((a) => a.scheduled);
    const scheduledCustom = customItems.filter((c) => c.scheduled);
    const allScheduled = scheduledAuto.concat(scheduledCustom);
    const doneCount = allScheduled.filter((i) => i.done).length;
    return {
      date: today,
      items: customItems,
      autoItems,
      customItems,
      doneCount,
      total: allScheduled.length,
      pct: allScheduled.length ? Math.round((doneCount / allScheduled.length) * 100) : 100
    };
  }

  function toggleHabit(state, habitId, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    const h = ensureHabits(next);
    if (!h.log[today]) h.log[today] = {};
    const nowOn = !h.log[today][habitId];
    h.log[today][habitId] = nowOn;
    if (nowOn) next.points = (next.points || 0) + 10;
    else next.points = Math.max(0, (next.points || 0) - 10);
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function addCustomHabit(state, title, days) {
    const clean = String(title || '').trim();
    if (!clean) return state;
    const next = JSON.parse(JSON.stringify(state));
    const h = ensureHabits(next);
    const normDays = Array.isArray(days) && days.length > 0 && days.length < 7
      ? Array.from(new Set(days.map(Number).filter((d) => d >= 0 && d <= 6))).sort((a, b) => a - b)
      : null;
    h.items.push({ id: 'h_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999), title: clean.slice(0, 60), icon: 'habits', builtIn: false, days: normDays });
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function updateHabitDays(state, habitId, days) {
    const next = JSON.parse(JSON.stringify(state));
    const h = ensureHabits(next);
    const normDays = Array.isArray(days) && days.length > 0 && days.length < 7
      ? Array.from(new Set(days.map(Number).filter((d) => d >= 0 && d <= 6))).sort((a, b) => a - b)
      : null;
    h.items = h.items.map((it) => (it.id === habitId ? Object.assign({}, it, { days: normDays }) : it));
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function removeCustomHabit(state, habitId) {
    const next = JSON.parse(JSON.stringify(state));
    const h = ensureHabits(next);
    h.items = h.items.filter((it) => it.id !== habitId);
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function markJuzMastered(state, juzNum, todayKey) {
    const today = todayKey || getLocalDateKey();
    const j = Math.max(1, Math.min(30, Number(juzNum) || 1));
    const next = JSON.parse(JSON.stringify(state));
    const surahs = QuranData.SURAHS.filter((s) => s.juzStart <= j && s.juzEnd >= j);
    surahs.forEach((s) => {
      const prev = next.progress[String(s.id)];
      next.progress[String(s.id)] = {
        surahId: s.id,
        memorizedPages: s.pages,
        totalPages: s.pages,
        memorizedAyahs: s.ayahs,
        totalAyahs: s.ayahs,
        stability: 14,
        difficulty: 3.5,
        reps: Math.max(3, (prev && prev.reps ? prev.reps : 0) + 1),
        lapses: prev ? prev.lapses || 0 : 0,
        lastReview: today,
        nextReview: addDays(today, 14),
        isNewFront: false,
        ayahRangesLogged: (prev && prev.ayahRangesLogged) || [{ from: 1, to: s.ayahs, date: today }]
      };
      markDailyTaskDone(next, today, 'rev', s.id);
      markDailyTaskDone(next, today, 'new', s.id);
    });
    if (next.profile && surahs.some((s) => s.id === next.profile.activeSurahId)) {
      const ordered = next.profile.direction === 'from_baqarah'
        ? QuranData.SURAHS.slice().sort((a, b) => a.id - b.id)
        : QuranData.SURAHS.slice().sort((a, b) => b.id - a.id);
      const nextUnmem = ordered.find((s) => {
        const r = next.progress[String(s.id)];
        return !r || (r.memorizedAyahs || 0) < s.ayahs;
      });
      if (nextUnmem) {
        next.profile.activeSurahId = nextUnmem.id;
        next.profile.activeJuz = nextUnmem.juzStart;
      }
    }
    const pointsEarned = 60;
    next.points = (next.points || 0) + pointsEarned;
    next.updatedAt = new Date().toISOString();
    return { state: next, juz: j, surahsCount: surahs.length, pointsEarned, nextReview: addDays(today, 14) };
  }

  function applyKhatimPlan(state, opts, todayKey) {
    const today = todayKey || getLocalDateKey();
    const mode = opts && opts.mode === 'restore' ? 'restore' : 'maintain';
    const dailyJuz = [1, 2, 5].includes(Number(opts && opts.dailyJuz)) ? Number(opts.dailyJuz) : 1;
    const strongList = Array.isArray(opts && opts.strongJuzList) ? opts.strongJuzList.map(Number) : [];
    const strongSet = new Set(strongList);
    const next = applyOnboardingProfile(state, {
      journey: 'khatim',
      direction: 'from_baqarah',
      healthPreset: mode === 'restore' ? 'restoration' : 'strong',
      dailyMinutes: dailyJuz >= 5 ? 90 : (dailyJuz === 2 ? 50 : 30),
      studyMode: (state.profile && state.profile.studyMode) || 'solo',
      preferredUnit: 'hizb'
    }, today);
    next.khatimPlan = {
      active: true,
      mode,
      dailyJuz,
      strongJuzList: Array.from(strongSet).sort((a, b) => a - b)
    };
    if (mode === 'restore' && strongSet.size > 0) {
      QuranData.SURAHS.forEach((s) => {
        if (strongSet.has(s.juzStart) && next.progress[String(s.id)]) {
          next.progress[String(s.id)].stability = 18;
          next.progress[String(s.id)].reps = 4;
          next.progress[String(s.id)].lastReview = addDays(today, -2);
          next.progress[String(s.id)].nextReview = addDays(today, 14);
        }
      });
    }
    return next;
  }

  const RANKS = [
    { level: 1, min: 0, title: 'غارس الشتلة' },
    { level: 2, min: 150, title: 'مؤسس الواحة' },
    { level: 3, min: 400, title: 'باني القباب' },
    { level: 4, min: 900, title: 'حارس التثبيت' },
    { level: 5, min: 1800, title: 'عامر المدن' },
    { level: 6, min: 3500, title: 'أمين الختمة' }
  ];

  function getRankInfo(points) {
    const pts = Math.max(0, Math.round(Number(points) || 0));
    let cur = RANKS[0];
    let next = RANKS[1];
    for (let i = 0; i < RANKS.length; i++) {
      if (pts >= RANKS[i].min) {
        cur = RANKS[i];
        next = RANKS[i + 1] || null;
      }
    }
    const pct = next
      ? Math.min(100, Math.round(((pts - cur.min) / (next.min - cur.min)) * 100))
      : 100;
    return {
      points: pts,
      level: cur.level,
      title: cur.title,
      nextTitle: next ? next.title : cur.title,
      nextMin: next ? next.min : cur.min,
      pct
    };
  }


  // ---------- Independent Reading Journey (ورد القراءة المرن — فتور وهمة عالية) ----------
  function ensureReading(state) {
    if (!state.reading) {
      state.reading = { configured: false, currentPage: 1, dailyTargetPages: 5, preferredUnit: 'pages', khatmatCount: 0, log: {} };
    }
    if (!state.reading.log) state.reading.log = {};
    return state.reading;
  }

  function configureReadingPlan(state, opts) {
    const next = JSON.parse(JSON.stringify(state));
    const r = ensureReading(next);
    r.configured = true;
    r.currentPage = Math.max(1, Math.min(604, Math.round(Number(opts && opts.startPage) || r.currentPage || 1)));
    r.dailyTargetPages = Math.max(0.5, Math.min(100, Number(opts && opts.dailyTargetPages) || r.dailyTargetPages || 5));
    r.preferredUnit = (opts && ['pages', 'hizb', 'ayahs'].includes(opts.preferredUnit)) ? opts.preferredUnit : (r.preferredUnit || 'pages');
    next.updatedAt = new Date().toISOString();
    return next;
  }

  function logReadingSession(state, opts, todayKey) {
    const today = todayKey || getLocalDateKey();
    const next = JSON.parse(JSON.stringify(state));
    const r = ensureReading(next);
    r.configured = true;
    let addedPages = 0;
    if (opts && opts.hizbFraction) {
      addedPages = Math.max(0.25, Number(opts.hizbFraction) * 10);
    } else if (opts && opts.ayahsCount) {
      addedPages = Math.max(0.25, Math.round((Number(opts.ayahsCount) / 15) * 4) / 4);
    } else {
      addedPages = Math.max(0.25, Number(opts && opts.pagesCount) || r.dailyTargetPages || 1);
    }
    addedPages = Math.round(addedPages * 4) / 4;

    const prevPage = Math.max(1, Math.min(604, Number(r.currentPage) || 1));
    let rawNext = prevPage + addedPages;
    let khatmahCompleted = false;
    while (rawNext > 604) {
      rawNext -= 604;
      r.khatmatCount = (r.khatmatCount || 0) + 1;
      khatmahCompleted = true;
    }
    r.currentPage = Math.max(1, Math.min(604, Math.round(rawNext * 10) / 10));
    if (!r.log[today]) r.log[today] = { pages: 0, minutes: 0, sessions: 0 };
    r.log[today].pages = Math.round((r.log[today].pages + addedPages) * 10) / 10;
    r.log[today].minutes += Math.max(1, Math.round(Number(opts && opts.minutes) || 10));
    r.log[today].sessions += 1;

    const pointsEarned = Math.min(80, Math.max(10, Math.round(addedPages * 6))) + (khatmahCompleted ? 100 : 0);
    next.points = (next.points || 0) + pointsEarned;
    touchStreakAndLog(next, today, { minutes: Math.max(1, Math.round(Number(opts && opts.minutes) || 10)) });
    next.updatedAt = new Date().toISOString();

    const remainingPages = Math.max(0, 604 - r.currentPage);
    const estDaysLeft = Math.max(1, Math.ceil(remainingPages / Math.max(0.5, r.dailyTargetPages || 5)));
    return {
      state: next,
      addedPages,
      newPage: Math.floor(r.currentPage),
      khatmahCompleted,
      khatmatCount: r.khatmatCount || 0,
      pointsEarned,
      estDaysLeft
    };
  }

  function computeReadingCities(state) {
    const r = ensureReading(JSON.parse(JSON.stringify(state)));
    const curPage = Math.max(1, Math.min(604, Number(r.currentPage) || 1));
    const orderedCities = QuranData.JUZ_CITIES.map((c) => {
      let stateKey = 'virgin';
      let pct = 0;
      if (curPage > c.endPage) {
        stateKey = 'mastered';
        pct = 100;
      } else if (curPage >= c.startPage && curPage <= c.endPage) {
        stateKey = 'building';
        pct = Math.max(5, Math.min(99, Math.round(((curPage - c.startPage + 1) / Math.max(1, c.totalPages)) * 100)));
      }
      return {
        juz: c.juz,
        title: c.title,
        cityName: c.cityName,
        startPage: c.startPage,
        endPage: c.endPage,
        totalPages: c.totalPages,
        state: stateKey,
        coveragePercent: pct,
        masteryScore: pct
      };
    });
    const curJuzObj = orderedCities.find((c) => c.state === 'building') || orderedCities[0];
    return { orderedCities, currentJuz: curJuzObj ? curJuzObj.juz : 1, currentPage: Math.floor(curPage) };
  }

  // ---------- Islamic Seasons Engine (رمضان، عيد الفطر، عشر ذي الحجة، عيد الأضحى) ----------
  const SEASONS = {
    none: { key: 'none', title: '', badge: '', hint: '', readingMultiplier: 1 },
    ramadan: {
      key: 'ramadan',
      title: 'موسم شهر رمضان المبارك 🌙',
      badge: 'رمضان كريم',
      hint: 'شهر القرآن — تحدي ختمة رمضان مفعّل بمضاعفة ورد القراءة وتعزيز المراجعة اليومية.',
      readingMultiplier: 2
    },
    eid_fitr: {
      key: 'eid_fitr',
      title: 'عيد فطر مبارك ✦',
      badge: 'عيد الفطر',
      hint: 'تقبّل الله صيامكم وقيامكم! ورد معايدة خفيف بدون حفظ جديد للحفاظ على الاستمرارية بفرح.',
      readingMultiplier: 0.5
    },
    dhul_hijjah: {
      key: 'dhul_hijjah',
      title: 'العشر الأوائل من ذي الحجة ✦',
      badge: 'أيام مباركة',
      hint: 'أحب الأيام إلى الله — اغتنمها بزيادة يسيرة في ورد القراءة والتثبيت.',
      readingMultiplier: 1.5
    },
    eid_adha: {
      key: 'eid_adha',
      title: 'عيد أضحى مبارك ✦',
      badge: 'عيد الأضحى',
      hint: 'تقبّل الله طاعتكم وأيامكم المباركة! ورد معايدة خفيف بدون حفظ جديد وبلا أي ضغط.',
      readingMultiplier: 0.5
    }
  };

  function getActiveSeason(state, todayKey) {
    const override = (state && state.profile && state.profile.seasonOverride) || 'auto';
    if (override === 'eid') return SEASONS.eid_fitr;
    if (override !== 'auto') return SEASONS[override] || SEASONS.none;
    try {
      const dt = todayKey ? new Date(todayKey + 'T12:00:00') : new Date();
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic', { month: 'numeric', day: 'numeric' }).formatToParts(dt);
      const hm = Number((parts.find((p) => p.type === 'month') || {}).value);
      const hd = Number((parts.find((p) => p.type === 'day') || {}).value);
      if (hm === 9) return SEASONS.ramadan;
      if (hm === 10 && hd >= 1 && hd <= 3) return SEASONS.eid_fitr;
      if (hm === 12 && hd >= 1 && hd <= 9) return SEASONS.dhul_hijjah;
      if (hm === 12 && hd >= 10 && hd <= 13) return SEASONS.eid_adha;
    } catch (_) {}
    return SEASONS.none;
  }


  // ---------- Real-Time Daylight-Aware Mood Engine (Winter / Summer DST / Equinox) ----------
  function resolveAdaptiveMood(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date();
    const y = d.getFullYear();
    const m = d.getMonth(); // 0=Jan .. 11=Dec
    const mins = d.getHours() * 60 + d.getMinutes();

    // Detect OS/device Daylight Saving Time (DST) automatically offline
    const janOff = new Date(y, 0, 1).getTimezoneOffset();
    const julOff = new Date(y, 6, 1).getTimezoneOffset();
    const maxOff = Math.max(janOff, julOff);
    const hasDst = janOff !== julOff;
    const isDST = hasDst && d.getTimezoneOffset() < maxOff;

    // Combine DST with Northern-Hemisphere / Arab-world solar calendar
    let seasonKey = 'equinox';
    let seasonLabel = 'توقيت معتدل';
    let dawnStart = 4 * 60 + 45;
    let dayStart = 9 * 60 + 30;
    let twilightStart = 17 * 60 + 45;
    let nightStart = 19 * 60 + 30;

    if (isDST || (m >= 4 && m <= 8)) {
      seasonKey = 'summer_dst';
      seasonLabel = 'توقيت صيفي';
      dawnStart = 4 * 60 + 30;      // 04:30 AM
      dayStart = 9 * 60 + 30;       // 09:30 AM
      twilightStart = 19 * 60;      // 07:00 PM
      nightStart = 20 * 60 + 45;    // 08:45 PM
    } else if (m === 10 || m === 11 || m === 0 || m === 1) {
      seasonKey = 'winter';
      seasonLabel = 'توقيت شتوي';
      dawnStart = 5 * 60;           // 05:00 AM
      dayStart = 9 * 60 + 30;       // 09:30 AM
      twilightStart = 16 * 60 + 45; // 04:45 PM
      nightStart = 18 * 60 + 30;    // 06:30 PM
    }

    let moodId = 'night';
    let periodLabel = 'ليل';
    let greeting = 'سكينة الليل — خلوة هادئة مع القرآن';
    let icon = 'moon';

    if (mins >= dawnStart && mins < dayStart) {
      moodId = 'dawn';
      periodLabel = 'فجر';
      greeting = 'فجر البركة — وقت صفاء الحفظ والذكر';
      icon = 'sun';
    } else if (mins >= dayStart && mins < twilightStart) {
      moodId = 'oasis_day';
      periodLabel = 'نهار';
      greeting = 'طاب يومك — نور الهمّة والثبات';
      icon = 'sun';
    } else if (mins >= twilightStart && mins < nightStart) {
      moodId = 'twilight';
      periodLabel = 'غسق';
      greeting = 'سكينة المغرب — مراجعة هادئة قبل المساء';
      icon = 'sunset';
    }

    return { moodId, periodLabel, greeting, icon, seasonKey, seasonLabel, isDST };
  }

  const OasisEngine = {
    SCHEMA_VERSION,
    getLocalDateKey,
    addDays,
    diffDays,
    createInitialState,
    computeRetrievability,
    mistakesToRating,
    applyFsrsReview,
    applyOnboardingProfile,
    computeAllCityStates,
    generateDailyMission,
    logNewMemorization,
    logReview,
    togglePauseMode,
    catchUpYesterday,
    getSevenDayStrip,
    importBackup,
    getTodayHabits,
    toggleHabit,
    addCustomHabit,
    removeCustomHabit,
    updateHabitDays,
    getAutoPlanHabits,
    isHabitScheduledOn,
    applyKhatimPlan,
    getRankInfo,
    previewReviewImpact,
    addExtraReviewTask,
    markJuzMastered,
    SUGGESTED_HABITS,
    configureReadingPlan,
    logReadingSession,
    computeReadingCities,
    getActiveSeason,
    buildDefaultWeeklySchedule,
    updateWeeklySchedule,
    updateReviewStrategy,
    getDailyReviewPageBudget,
    activateLightDayMode,
    resolveAdaptiveMood
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = OasisEngine;
  } else {
    root.OasisEngine = OasisEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
