// ================= BOOT =================
updateOnlineStatus();
applyTheme(state.profile.theme || 'royal', state.profile.customColors);
if (!state.onboarded) {
  openOnboarding(false);
} else {
  document.getElementById('calcDailyMin').value = state.calcDailyMin || state.profile.dailyMin || 45;
  document.getElementById('calcNewPages').value = state.calcNewPages ?? state.profile.pagesPerSession ?? 1;
  renderAll();
  renderTimer();
}


// ================= v7.5 ONE-TAP SURAH REVIEW + AUTO SM-2 =================
function computeAutoRatingFromWeakCount(weakCount) {
  if (weakCount <= 0) return 'ممتاز';
  if (weakCount <= 2) return 'جيد جداً';
  return 'جيد';
}

function toggleSolidJuzExpand(juzNum, currentlyOpen) {
  expandedSolidJuzs[juzNum] = !currentlyOpen;
  renderSolidTab();
}

function resetJuzCycle(juzNum) {
  const meta = state.solidMeta[juzNum];
  if (!meta) return;
  meta.reviewedSurahsInCycle = [];
  saveState(); renderAll();
  showToast('تم تصفير الدورة الحالية لهذا الجزء ↺');
}

function finalizeJuzCycleAuto(juzNum, weakList) {
  const t = todayStr();
  const level = getEffectiveLevel(state.profile);
  const meta = state.solidMeta[juzNum] || { reviews: 0, reps: 0, lapses: 0, ease: SR_CONFIG.defaultEase, intervalDays: 2 };
  const autoRating = computeAutoRatingFromWeakCount(weakList.length);
  const overdue = Math.max(0, -diffDaysFromToday(meta.nextReviewDate || t, t));
  const next = computeSM2(meta, autoRating, overdue, level);
  state.solidMeta[juzNum] = {
    ...meta,
    reviews: (meta.reviews || 0) + 1,
    reps: next.reps, lapses: next.lapses, ease: next.ease,
    lastReviewed: t, rating: autoRating, critical: false,
    intervalDays: next.intervalDays, nextReviewDate: addDaysStr(t, next.intervalDays),
    weakSurahs: [...weakList], weakPages: meta.weakPages || [],
    reviewedSurahsInCycle: []
  };
  expandedSolidJuzs[juzNum] = false;
  touchStreak(); saveState(); renderAll();
  showToast(`أتممت الجزء بتقييم تلقائي (${autoRating}) — الموعد القادم بعد ${next.intervalDays} يوم ✓`);
}

function quickCompleteFullJuz(juzNum) {
  const meta = state.solidMeta[juzNum] || {};
  const weakList = Array.isArray(meta.weakSurahs) ? meta.weakSurahs : [];
  finalizeJuzCycleAuto(juzNum, weakList);
}

function quickReviewSurahInJuz(juzNum, surahName, toggleWeakOnly) {
  const t = todayStr();
  const meta = state.solidMeta[juzNum] || { reviews: 0, reps: 0, lapses: 0, ease: SR_CONFIG.defaultEase, intervalDays: 2, nextReviewDate: t, weakSurahs: [], reviewedSurahsInCycle: [] };
  const doneNames = Array.isArray(meta.reviewedSurahsInCycle) ? [...meta.reviewedSurahsInCycle] : [];
  const weakList = Array.isArray(meta.weakSurahs) ? [...meta.weakSurahs] : [];
  let toastMsg = '';

  if (toggleWeakOnly) {
    const wIdx = weakList.indexOf(surahName);
    if (wIdx !== -1) {
      weakList.splice(wIdx, 1);
      toastMsg = `أُزيلت «${surahName}» من قائمة التظبيط ✓`;
    } else {
      weakList.push(surahName);
      if (!doneNames.includes(surahName)) doneNames.push(surahName);
      toastMsg = `سُجّلت «${surahName}» للمراجعة والتظبيط ⚠`;
    }
  } else {
    const dIdx = doneNames.indexOf(surahName);
    if (dIdx !== -1) {
      doneNames.splice(dIdx, 1);
      toastMsg = `أُلغي تحديد «${surahName}»`;
    } else {
      doneNames.push(surahName);
      toastMsg = `✓ تمت مراجعة «${surahName}»`;
    }
  }

  const surahs = getJuzSurahs(juzNum);
  if (doneNames.length >= surahs.length) {
    finalizeJuzCycleAuto(juzNum, weakList);
    return;
  }

  state.solidMeta[juzNum] = {
    ...meta,
    lastReviewed: t,
    weakSurahs: weakList,
    reviewedSurahsInCycle: doneNames
  };
  expandedSolidJuzs[juzNum] = true;
  touchStreak(); saveState(); renderAll();
  if (toastMsg) showToast(toastMsg);
}

