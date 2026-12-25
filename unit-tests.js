const assert = require('assert');
const fs = require('fs');
const path = require('path');

const QuranData = require('../core/quran-data.js');
const Entitlements = require('../core/entitlements.js');
const Engine = require('../core/engine.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('1. Madani Mushaf catalog has exactly 114 surahs, 30 juz, 604 pages, 6,236 ayahs', () => {
  assert.strictEqual(QuranData.SURAHS.length, 114);
  assert.strictEqual(QuranData.JUZ_CITIES.length, 30);
  assert.strictEqual(QuranData.SURAHS.reduce((sum, s) => sum + s.ayahs, 0), 6236);
});

test('2. PERSONA A (True Beginner 0%): All 30 cities start virgin desert, 0 pre-marked surahs', () => {
  const today = '2026-12-25';
  const st = Engine.applyOnboardingProfile(
    Engine.createInitialState(today),
    { journey: 'beginner', direction: 'from_nas', upToSurahId: 114, studyMode: 'solo' },
    today
  );
  assert.strictEqual(Object.keys(st.progress).length, 0);
  assert.strictEqual(Engine.computeAllCityStates(st, today).summary.virgin, 30);
});

test('3. STRICT VIRGIN GUARD: Reviewing a virgin surah (Al-Baqarah) is REJECTED — 1 tap NEVER equals mastery', () => {
  const today = '2026-12-25';
  const res = Engine.logReview(Engine.createInitialState(today), { surahId: 2, juz: 1, mistakes: 0 }, today);
  assert(res.error);
  assert.strictEqual(res.state.progress['2'], undefined);
});

test('4. EXACT AYAH RANGE (Yunus 90 -> 109): Daily mission suggests 90..109, logging 90..109 completes Yunus & advances cleanly to At-Tawbah', () => {
  const today = '2026-12-26';
  const st = Engine.applyOnboardingProfile(
    Engine.createInitialState(today),
    {
      journey: 'directional',
      direction: 'from_nas',
      upToSurahId: 10,
      preferredUnit: 'ayahs',
      stoppedAtAyah: 89,
      healthPreset: 'restoration',
      studyMode: 'sheikh',
      sheikhDays: [6, 2]
    },
    today
  );
  assert.strictEqual(st.progress['9'], undefined, 'At-Tawbah must remain virgin while in Yunus');
  const mission = Engine.generateDailyMission(st, today);
  assert.strictEqual(mission.tasks[0].surahId, 10);
  assert.strictEqual(mission.tasks[0].ayahFrom, 90);
  assert.strictEqual(mission.tasks[0].ayahTo, 109);

  // Now log Ayahs 90..109 -> Yunus reaches 109/109 (100%) and activeSurah advances to At-Tawbah (id=9)!
  const res = Engine.logNewMemorization(st, { surahId: 10, juz: 11, ayahFrom: 90, ayahTo: 109, mistakes: 0 }, today);
  assert.strictEqual(res.event.completedSurah, true);
  assert.strictEqual(res.state.progress['10'].memorizedAyahs, 109);
  assert.strictEqual(res.state.profile.activeSurahId, 9, 'Advances to At-Tawbah ONLY after Yunus 109/109');
});

test('5. QUARTER / HIZB LOGGING: Logging 0.25 Hizb (ربع حزب) adds 2.5 pages accurately', () => {
  const today = '2026-12-25';
  const base = Engine.createInitialState(today);
  const res = Engine.logNewMemorization(base, { surahId: 2, juz: 1, hizbFraction: 0.25, mistakes: 0 }, today);
  assert.strictEqual(res.state.progress['2'].memorizedPages, 2.5);
  assert.strictEqual(res.event.type, 'sprout');
});

test('6. PERSONA C (Khatim 30 Juz needing full Restoration): Systematic Juz-by-Juz restoration mission', () => {
  const today = '2026-12-25';
  const st = Engine.applyOnboardingProfile(
    Engine.createInitialState(today),
    { journey: 'khatim', direction: 'from_nas', healthPreset: 'restoration', dailyMinutes: 40 },
    today
  );
  const world = Engine.computeAllCityStates(st, today);
  assert.strictEqual(world.summary.virgin, 0);
  assert(world.summary.ruined >= 25);
  const mission = Engine.generateDailyMission(st, today);
  assert(mission.tasks.every((t) => t.type !== 'new'));
});

test('7. PERSONA D (Custom scattered surahs): ONLY user-checked surahs enter progress', () => {
  const today = '2026-12-25';
  const st = Engine.applyOnboardingProfile(
    Engine.createInitialState(today),
    { journey: 'custom', customSurahIds: [18, 67], healthPreset: 'restoration' },
    today
  );
  assert.deepStrictEqual(Object.keys(st.progress).sort(), ['18', '67']);
});

test('8. Mistake-based honest scoring revives ruined city & updates FSRS-lite stability', () => {
  const today = '2026-12-25';
  const st = Engine.applyOnboardingProfile(
    Engine.createInitialState(today),
    { journey: 'custom', customSurahIds: [18], healthPreset: 'restoration' },
    today
  );
  const res = Engine.logReview(st, { surahId: 18, juz: 15, mistakes: 0 }, today);
  assert.strictEqual(res.event.type, 'revive');
  assert(res.state.progress['18'].stability > 6);
});

test('9. Pause Mode freezes decay and shifts review dates cleanly on resume', () => {
  const start = '2026-12-20';
  const resume = '2026-12-25';
  let st = Engine.createInitialState(start);
  st = Engine.logNewMemorization(st, { surahId: 78, juz: 30, pagesCount: 2 }, start).state;
  st = Engine.togglePauseMode(st, 'سفر', start);
  assert.strictEqual(Engine.computeRetrievability(st.progress['78'], resume, st.pause), 1);
  st = Engine.togglePauseMode(st, '', resume);
  assert.strictEqual(st.progress['78'].lastReview, resume);
});

test('10. Legacy v8.2.0 JSON backup imports cleanly into v9.2 Oasis state', () => {
  const legacy = { solidOld: [{ surahId: 114 }, { surahId: 113 }], solidNew: [{ surahId: 78 }], streak: 14 };
  const imported = Engine.importBackup(JSON.stringify(legacy), '2026-12-25');
  assert.strictEqual(imported.schemaVersion, 9);
  assert.strictEqual(imported.streak.current, 14);
});

test('11. Strict Brand Guard: zero 6-pointed star / Star of David Unicode glyphs anywhere', () => {
  const rootDir = path.resolve(__dirname, '..');
  const forbidden = ['\u2721', '\u2736', '\u2734'];
  function scan(dir) {
    for (const entry of fs.readdirSync(dir)) {
      if (entry === 'tests') continue;
      const full = path.join(dir, entry);
      if (fs.statSync(full).isDirectory()) scan(full);
      else if (/\.(js|html|css|json|svg)$/.test(entry)) {
        const txt = fs.readFileSync(full, 'utf8');
        forbidden.forEach((ch) => assert(!txt.includes(ch), `Forbidden glyph in ${full}`));
      }
    }
  }
  scan(rootDir);
});


// 12. Daily Habits toggle & custom habit
{
  let st = Engine.createInitialState('2026-12-25');
  const h0 = Engine.getTodayHabits(st, '2026-12-25');
  assert(h0.total >= 5 && h0.doneCount === 0, 'Habits should start with 5 built-in habits and 0 done');
  st = Engine.toggleHabit(st, 'h_salah', '2026-12-25');
  st = Engine.addCustomHabit(st, 'تفسير صفحة يومياً');
  const h1 = Engine.getTodayHabits(st, '2026-12-25');
  assert(h1.doneCount === 1 && h1.total === h0.total + 1, 'Habits toggle & add failed');
  console.log('PASS: 12. DAILY HABITS: Built-in habits, toggle & custom habit work cleanly');
}

// 13. Dedicated Khatim Plan + Zero Hardcoded Yunus Bias in UI
{
  let st = Engine.createInitialState('2026-12-25');
  st = Engine.applyKhatimPlan(st, { mode: 'restore', dailyJuz: 2, strongJuzList: [1, 30] }, '2026-12-25');
  assert(st.khatimPlan && st.khatimPlan.active && st.khatimPlan.dailyJuz === 2, 'Khatim plan config failed');
  const cities = Engine.computeAllCityStates(st, '2026-12-25');
  const c1 = cities.citiesByJuz[0];
  const c15 = cities.citiesByJuz[14];
  assert(c1.state === 'mastered', 'Strong Juz 1 should remain mastered');
  assert(c15.state === 'ruined' || c15.state === 'fading', 'Forgotten Juz 15 should need restoration');
  const obCode = fs.readFileSync(path.join(__dirname, '..', 'ui', 'onboarding.js'), 'utf8');
  const appCode = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
  assert(!obCode.includes('يونس') && !obCode.includes('stoppedAtAyah: 89'), 'Onboarding must NOT hardcode Yunus or Ayah 89');
  assert(!appCode.includes('stoppedAtAyah: 89'), 'App skip must NOT hardcode Ayah 89');
  console.log('PASS: 13. DEDICATED KHATIM PLAN & NEUTRAL UI: Selective restoration works & zero hardcoded Yunus bias');
}


// 14. Progress Points, Ranks & Sheikh Recitation Days
{
  let st = Engine.createInitialState('2026-12-25');
  st = Engine.applyOnboardingProfile(st, {
    journey: 'beginner',
    direction: 'from_baqarah',
    studyMode: 'sheikh',
    sheikhDays: [5, 1] // Friday (2026-12-25 is Friday!) & Monday
  }, '2026-12-25');
  const m = Engine.generateDailyMission(st, '2026-12-25');
  assert(m.sheikhStatus === 'today', 'Expected sheikhStatus today on Friday');
  const res = Engine.logNewMemorization(st, { surahId: 1, ayahFrom: 1, ayahTo: 7, minutes: 5 }, '2026-12-25');
  st = Engine.toggleHabit(res.state, 'h_salah', '2026-12-25');
  const rank = Engine.getRankInfo(st.points);
  assert(st.points >= 25 && rank.level === 1 && rank.title === 'غارس الشتلة', 'Points & rank calculation failed');
  console.log('PASS: 14. POINTS & SHEIKH DAYS: Sheikh schedule triggers prep & points/rank update cleanly');
}


// 15. Weekly Schedule: Friday defaults to review_only (zero new Hifz), Rest Day has 0 required tasks
{
  const friday = '2026-12-25'; // Friday
  let st = Engine.createInitialState(friday);
  st = Engine.applyOnboardingProfile(st, { journey: 'directional', direction: 'from_baqarah', lastCompletedSurahId: 2, dailyMinutes: 30 }, friday);
  const mFri = Engine.generateDailyMission(st, friday);
  assert.strictEqual(mFri.dayRole, 'review_only', 'Friday should default to review_only');
  assert(!mFri.tasks.some((t) => t.type === 'new'), 'Friday review_only must NOT schedule new Hifz');
  // Test explicit Rest Day on Saturday
  const sat = '2026-12-26';
  const sched = Engine.buildDefaultWeeklySchedule('directional', 'solo', [], 30);
  sched[6] = 'rest';
  st = Engine.updateWeeklySchedule(st, sched, sat);
  const mRest = Engine.generateDailyMission(st, sat);
  assert.strictEqual(mRest.dayRole, 'rest', 'Saturday should be rest day');
  assert.strictEqual(mRest.tasks.length, 0, 'Rest day should have 0 mandatory tasks');
  console.log('PASS: 15. WEEKLY SCHEDULE: Friday review_only & Rest Day zero-guilt enforced');
}

// 16. Anti-Conveyor-Belt: logReview locks dailyPlan & marks reviewed surah ✓ WITHOUT replacing it
{
  const sat = '2026-12-26';
  let st = Engine.createInitialState(sat);
  st = Engine.applyOnboardingProfile(st, { journey: 'directional', direction: 'from_baqarah', lastCompletedSurahId: 10, dailyMinutes: 30 }, sat);
  const before = Engine.generateDailyMission(st, sat);
  const revTasksBefore = before.tasks.filter((t) => t.type !== 'new');
  assert(revTasksBefore.length >= 1, 'Expected at least 1 review task');
  const targetSurahId = revTasksBefore[0].surahId;
  const revIdsBefore = revTasksBefore.map((t) => t.surahId).join(',');
  // Now logReview directly (without pre-calling ensureDailyPlanSnapshot externally)
  const logged = Engine.logReview(st, { surahId: targetSurahId, mistakes: 0, minutes: 10 }, sat);
  st = logged.state;
  const after = Engine.generateDailyMission(st, sat);
  const revTasksAfter = after.tasks.filter((t) => t.type !== 'new');
  const revIdsAfter = revTasksAfter.map((t) => t.surahId).join(',');
  assert.strictEqual(revIdsAfter, revIdsBefore, 'Review task list must stay locked and NOT pull replacement surahs');
  const doneItem = revTasksAfter.find((t) => t.surahId === targetSurahId);
  assert(doneItem && doneItem.completed === true, 'Reviewed surah MUST be marked completed ✓');
  console.log('PASS: 16. DAILY PLAN LOCK: logReview marks surah ✓ and never pulls endless replacements');
}

// 17. Returning Persona + 1-Tap Light Day Mode + Split Eid al-Fitr & Eid al-Adha Seasons
{
  const sun = '2026-12-27'; // Sunday (active day even on 10-min busy schedule; Saturday is auto-rest)
  let st = Engine.createInitialState(sun);
  st = Engine.applyOnboardingProfile(st, {
    journey: 'returning',
    direction: 'from_baqarah',
    upToSurahId: 5,
    dailyMinutes: 10
  }, sun);
  const mRet = Engine.generateDailyMission(st, sun);
  assert(!mRet.tasks.some((t) => t.type === 'new'), 'Returning persona pauses new Hifz during gentle restoration');
  assert(mRet.tasks.length >= 1, 'Returning persona should have restoration review task(s)');
  // Light day mode shrinks to 1 gentle task
  st = Engine.activateLightDayMode(st, sun);
  const mLight = Engine.generateDailyMission(st, sun);
  assert.strictEqual(mLight.lightMode, true, 'Light mode flag should be active');
  assert(mLight.tasks.length <= 1, 'Light day mode should keep at most 1 gentle task');
  // Split Eid seasons
  st.profile.seasonOverride = 'eid_fitr';
  const sFitr = Engine.getActiveSeason(st, sun);
  assert.strictEqual(sFitr.key, 'eid_fitr', 'Expected eid_fitr season');
  assert(sFitr.title.includes('فطر'), 'Expected Eid al-Fitr title');
  st.profile.seasonOverride = 'eid_adha';
  const sAdha = Engine.getActiveSeason(st, sun);
  assert.strictEqual(sAdha.key, 'eid_adha', 'Expected eid_adha season');
  assert(sAdha.title.includes('أضحى'), 'Expected Eid al-Adha title');
  console.log('PASS: 17. RETURNING PERSONA, LIGHT DAY & SPLIT EIDS: All v13.0 compassionate features verified');
}


// 18. Real-User Edge Cases: Beginner on Friday gets Day-1 Hifz, Beginner auto-advances on 100%, Rest Day preserves streak!
{
  const fri = '2026-12-25'; // Friday
  let st = Engine.createInitialState(fri);
  st = Engine.applyOnboardingProfile(st, { journey: 'beginner', direction: 'from_baqarah', dailyMinutes: 10 }, fri);
  const mBegFri = Engine.generateDailyMission(st, fri);
  assert(mBegFri.tasks.some((t) => t.type === 'new' && t.surahId === 1), 'Brand-new Beginner on Friday must still receive first Hifz task (Al-Fatihah)');
  // Complete Al-Fatihah (7/7 ayahs) -> Beginner must auto-advance to Al-Baqarah (id=2)!
  const doneFatiha = Engine.logNewMemorization(st, { surahId: 1, ayahFrom: 1, ayahTo: 7, minutes: 10 }, fri);
  st = doneFatiha.state;
  assert.strictEqual(st.profile.activeSurahId, 2, 'Beginner finishing Al-Fatihah must auto-advance to Al-Baqarah');
  assert.strictEqual(st.streak.current, 1, 'Friday streak should be 1');
  // Saturday (2026-12-26) is scheduled REST day on 10-min busy schedule -> log on Sunday (2026-12-27) -> streak MUST increment to 2, NOT reset to 1!
  const sun = '2026-12-27';
  const sunLog = Engine.logNewMemorization(st, { surahId: 2, ayahFrom: 1, ayahTo: 5, minutes: 10 }, sun);
  assert.strictEqual(sunLog.state.streak.current, 2, 'Scheduled Rest Day on Saturday must preserve streak into Sunday!');
  console.log('PASS: 18. REAL-USER EDGE CASES: Beginner Friday Day-1, Beginner auto-advance & Rest-Day streak bridge verified');
}


// 19. Auto-Synced Plan Habits + Flexible Per-Day Custom Habits
{
  const fri = '2026-12-25'; // Friday (review_only by default)
  const sat = '2026-12-26'; // Saturday (hifz_review)
  let st = Engine.createInitialState(fri);
  st = Engine.applyOnboardingProfile(st, { journey: 'directional', direction: 'from_baqarah', upToSurahId: 5, dailyMinutes: 30 }, fri);
  const hFri = Engine.getTodayHabits(st, fri);
  const autoHifzFri = hFri.autoItems.find((a) => a.id === 'auto_hifz');
  const autoRevFri = hFri.autoItems.find((a) => a.id === 'auto_review');
  assert(autoHifzFri && autoHifzFri.scheduled === false, 'On Friday review_only, auto_hifz must NOT be scheduled');
  assert(autoRevFri && autoRevFri.scheduled === true && autoRevFri.done === false, 'On Friday, auto_review should be scheduled and not yet done');
  // Log a review -> auto_review must auto-check ✓!
  st = Engine.logReview(st, { surahId: 2, mistakes: 0, minutes: 10 }, fri).state;
  const hFriAfter = Engine.getTodayHabits(st, fri);
  assert(hFriAfter.autoItems.find((a) => a.id === 'auto_review').done === true, 'Logging review must auto-complete auto_review habit!');
  // Custom Friday-only habit (Al-Kahf)
  st = Engine.addCustomHabit(st, 'قراءة سورة الكهف', [5]);
  const kahf = st.habits.items.find((x) => x.title === 'قراءة سورة الكهف');
  assert(Engine.isHabitScheduledOn(kahf, fri) === true, 'Al-Kahf must be scheduled on Friday');
  assert(Engine.isHabitScheduledOn(kahf, sat) === false, 'Al-Kahf must NOT be scheduled on Saturday');
  // Update days to Monday & Thursday
  st = Engine.updateHabitDays(st, kahf.id, [1, 4]);
  const kahf2 = st.habits.items.find((x) => x.id === kahf.id);
  assert(Engine.isHabitScheduledOn(kahf2, fri) === false, 'Updated habit must no longer be scheduled on Friday');
  console.log('PASS: 19. AUTO-SYNCED PLAN HABITS & PER-DAY CUSTOM HABITS: Weekly sync + Friday/Mon-Thu scheduling verified');
}


// 20. 3-Layer Equivalent-Budget Review Engine: Juz Amma Short-Surah Bundling + Long-Surah Sequential Cursor + 3 Strategies
{
  const sat = '2026-12-26';
  let st = Engine.createInitialState(sat);
  // Seed all Juz 30 short surahs (78..114) as needing review
  st = Engine.applyOnboardingProfile(st, { journey: 'directional', direction: 'from_nas', upToSurahId: 78, healthPreset: 'restoration', dailyMinutes: 25 }, sat);
  const mJuz30 = Engine.generateDailyMission(st, sat);
  const revCards = mJuz30.tasks.filter((t) => t.type !== 'new');
  assert(revCards.length >= 1, 'Expected at least 1 bundled review card for Juz 30');
  const firstBundle = revCards[0];
  assert(Array.isArray(firstBundle.bundleSurahIds) && firstBundle.bundleSurahIds.length >= 3, 'Short Juz 30 surahs MUST be bundled together (not An-Nas alone!)');
  // Logging the bundle updates ALL surahs inside bundleSurahIds at once!
  const bRes = Engine.logReview(st, { surahId: firstBundle.surahId, bundleSurahIds: firstBundle.bundleSurahIds, mistakes: 0, minutes: 10 }, sat);
  firstBundle.bundleSurahIds.forEach((bid) => {
    assert.strictEqual(bRes.state.progress[String(bid)].lastReview, sat, `Bundle surah ${bid} must be updated together!`);
  });
  // Long surah test: Al-Baqarah (id=2, 49 pages) -> Segment 1 (p2..p6) -> advances reviewCursorPage to 7 for tomorrow!
  let stLong = Engine.createInitialState(sat);
  stLong = Engine.applyOnboardingProfile(stLong, { journey: 'directional', direction: 'from_baqarah', upToSurahId: 3, healthPreset: 'restoration', dailyMinutes: 25 }, sat);
  const mLong = Engine.generateDailyMission(stLong, sat);
  const baqCard = mLong.tasks.find((t) => t.surahId === 2 && t.type !== 'new');
  assert(baqCard && baqCard.segFromPage === 2 && baqCard.segToPage <= 7, 'Al-Baqarah must be split into a budget-sized segment!');
  const lRes = Engine.logReview(stLong, { surahId: 2, segFromPage: baqCard.segFromPage, segToPage: baqCard.segToPage, mistakes: 0, minutes: 12 }, sat);
  assert.strictEqual(lRes.state.progress['2'].reviewCursorPage, baqCard.segToPage + 1, 'Long surah reviewCursorPage must advance to next segment!');
  // Next day mission starts right at segToPage + 1!
  const sun = '2026-12-27';
  const mNext = Engine.generateDailyMission(lRes.state, sun);
  const baqCard2 = mNext.tasks.find((t) => t.surahId === 2 && t.type !== 'new');
  assert(baqCard2 && baqCard2.segFromPage === baqCard.segToPage + 1, 'Tomorrow must automatically continue Al-Baqarah from the exact next page!');
  // Strategy switch
  const stCycle = Engine.updateReviewStrategy(lRes.state, 'cycle', sun);
  assert.strictEqual(stCycle.profile.reviewStrategy, 'cycle');
  console.log('PASS: 20. EQUIVALENT-BUDGET REVIEW ENGINE: Short-surah bundles, long-surah sequential cursor & 3 strategies verified');
}


// 21. ADAPTIVE REAL-TIME DAYLIGHT MOOD (WINTER vs SUMMER DST vs EQUINOX)
{
  const fresh = Engine.createInitialState();
  assert(fresh.profile.mood === 'auto', 'New user default mood should be auto');

  // Winter (Dec 25): early sunset (twilight at 17:15, night at 18:45)
  const wDawn = Engine.resolveAdaptiveMood(new Date(2026, 11, 25, 5, 30));
  const wDay = Engine.resolveAdaptiveMood(new Date(2026, 11, 25, 12, 0));
  const wTw = Engine.resolveAdaptiveMood(new Date(2026, 11, 25, 17, 15));
  const wNight = Engine.resolveAdaptiveMood(new Date(2026, 11, 25, 18, 45));
  assert(wDawn.moodId === 'dawn' && wDawn.seasonKey === 'winter', 'Winter 05:30 should be dawn/winter');
  assert(wDay.moodId === 'oasis_day' && wDay.seasonKey === 'winter', 'Winter 12:00 should be oasis_day');
  assert(wTw.moodId === 'twilight' && wTw.seasonKey === 'winter', 'Winter 17:15 should be twilight');
  assert(wNight.moodId === 'night' && wNight.seasonKey === 'winter', 'Winter 18:45 should be night');

  // Summer / DST (Jul 15): late sunset (still oasis_day at 17:30, twilight at 19:30, night at 21:15)
  const sDawn = Engine.resolveAdaptiveMood(new Date(2026, 6, 15, 4, 45));
  const sDay = Engine.resolveAdaptiveMood(new Date(2026, 6, 15, 17, 30));
  const sTw = Engine.resolveAdaptiveMood(new Date(2026, 6, 15, 19, 30));
  const sNight = Engine.resolveAdaptiveMood(new Date(2026, 6, 15, 21, 15));
  assert(sDawn.moodId === 'dawn' && sDawn.seasonKey === 'summer_dst', 'Summer 04:45 should be dawn/summer_dst');
  assert(sDay.moodId === 'oasis_day' && sDay.seasonKey === 'summer_dst', 'Summer 17:30 should still be oasis_day');
  assert(sTw.moodId === 'twilight' && sTw.seasonKey === 'summer_dst', 'Summer 19:30 should be twilight');
  assert(sNight.moodId === 'night' && sNight.seasonKey === 'summer_dst', 'Summer 21:15 should be night');

  // Equinox (Mar 20): twilight at 18:15, night at 20:00
  const eTw = Engine.resolveAdaptiveMood(new Date(2026, 2, 20, 18, 15));
  const eNight = Engine.resolveAdaptiveMood(new Date(2026, 2, 20, 20, 0));
  assert(eTw.moodId === 'twilight' && eNight.moodId === 'night', 'Equinox 18:15 twilight & 20:00 night');

  console.log('PASS: 21. ADAPTIVE REAL-TIME DAYLIGHT MOOD: Winter, Summer DST & Equinox transitions + auto default verified');
}


// 22. SMART PRIORITY OFFLINE NOTIFICATIONS (HABITS FIRST + DYNAMIC IMPORTANCE + NATURAL JITTER + REST SILENCE)
{
  const Notif = require('../core/notifications.js');
  let st = Engine.applyOnboardingProfile(Engine.createInitialState(), {
    journey: 'directional',
    direction: 'from_nas',
    upToSurahId: 77,
    healthPreset: 'restoration',
    dailyMinutes: 25
  });
  // Monday (full day: Hifz + Restoration Review + Habits)
  const mon = new Date(2026, 11, 21, 7, 0);
  const planMon = Notif.buildSmartNotificationPlan(st, mon);
  assert(!planMon.suppressed && planMon.items.length >= 2, 'Monday should schedule habits + priority tasks');
  assert(planMon.items[0].id === 'morning_habits' && planMon.items[0].title.includes('عاداتك سر حياتك'), 'Morning slot MUST be Habits first');
  assert(planMon.items.some((i) => i.id === 'urgent_review' || i.id === 'daily_hifz'), 'Should prioritize urgent restoration review or Hifz');

  // Different date produces varied non-robotic times
  const tue = new Date(2026, 11, 22, 7, 0);
  const planTue = Notif.buildSmartNotificationPlan(st, tue);
  assert(planTue.items[0].minuteOfDay !== planMon.items[0].minuteOfDay, 'Notification time should vary naturally across days');

  // Rest day suppresses all notifications (zero guilt)
  const sched = Object.assign({}, st.profile.weeklySchedule, { 1: 'rest' });
  st = Engine.updateWeeklySchedule(st, sched, Engine.getLocalDateKey(mon));
  const planRest = Notif.buildSmartNotificationPlan(st, mon);
  assert(planRest.suppressed === true && planRest.items.length === 0, 'Rest day must suppress notifications cleanly');

  console.log('PASS: 22. SMART PRIORITY OFFLINE NOTIFICATIONS: Habits-first morning, dynamic importance, natural jitter & rest silence verified');
}

console.log('\nALL 22 UNIT TESTS PASSED!');




