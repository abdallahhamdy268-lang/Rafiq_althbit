// ================= SPACED REPETITION DUE LIST & REVIEW MODAL (A4 FIXED + SURAH NAMES + CRITICAL) =================
function getDueItems() {
  const items = [];
  const today = todayStr();

  // 1. تثبيت جديد (مقاطع السور الطويلة)
  state.newLinkingGroups.filter((g) => !g.archived).forEach((g) => {
    const nextDate = g.nextReviewDate || today;
    const diff = diffDaysFromToday(nextDate, today);
    const hasUrgent = g.passages.some((p) => p.rating === 'يحتاج إعادة' || p.rating === 'نسيت تماماً');
    const isCritical = g.critical || g.passages.some((p) => p.rating === 'نسيت تماماً');
    if (diff <= 0 || hasUrgent) {
      const sumP = g.passages.reduce((s, p) => s + p.pages, 0);
      items.push({
        kind: 'new', id: g.id, title: g.surahName,
        subtitle: `${g.passages.length} مقاطع (${formatNum(sumP)} وجه) • تثبيت جديد وربط`,
        overdueDays: diff < 0 ? Math.abs(diff) : 0,
        priority: isCritical ? -1 : (hasUrgent ? 0 : (diff < 0 ? 1 : 3)),
        badge: isCritical ? 'موضع حرج' : (hasUrgent ? 'أولوية إعادة' : (diff < 0 ? `متأخر ${Math.abs(diff)} يوم` : 'مستحق اليوم'))
      });
    }
  });

  // 2. السور المكتملة المرحلة من «تثبيت الجديد» إلى «تثبيت القديم»
  (state.completedSurahsSolid || []).forEach((cs) => {
    const diff = diffDaysFromToday(cs.nextReviewDate || today, today);
    const isUrg = cs.rating === 'يحتاج إعادة' || cs.rating === 'نسيت تماماً';
    if (diff <= 0 || isUrg) {
      items.push({
        kind: 'surah_solid', id: cs.id, title: cs.surahName,
        subtitle: `سورة مكتملة (${formatNum(cs.pages)} وجه) • تثبيت دائم`,
        overdueDays: diff < 0 ? Math.abs(diff) : 0,
        priority: cs.rating === 'نسيت تماماً' ? -1 : (isUrg ? 0 : (diff < 0 ? 1 : 3)),
        badge: cs.rating === 'نسيت تماماً' ? 'موضع حرج' : (isUrg ? 'أولوية إعادة' : (diff < 0 ? `متأخر ${Math.abs(diff)} يوم` : 'مستحق اليوم'))
      });
    }
  });

  // 3. الأجزاء المكتملة (تثبيت قديم)
  state.juzList.filter((j) => j.donePages >= j.totalPages - 0.01).forEach((j) => {
    const meta = state.solidMeta[j.num];
    if (!meta) return;
    const diff = diffDaysFromToday(meta.nextReviewDate || today, today);
    const hasWeak = (Array.isArray(meta.weakSurahs) && meta.weakSurahs.length > 0) || (Array.isArray(meta.weakPages) && meta.weakPages.length > 0);
    const isUrg = meta.rating === 'يحتاج إعادة' || meta.rating === 'نسيت تماماً';
    if (diff <= 0 || isUrg) {
      const weakLabel = (meta.weakSurahs && meta.weakSurahs.length)
        ? ` • سور تحتاج تقوية: ${meta.weakSurahs.slice(0, 3).join('، ')}`
        : (meta.weakPages && meta.weakPages.length ? ` • أوجه متفلتة: ص ${meta.weakPages.slice(0, 3).join('، ')}` : ' • تثبيت قديم');
      items.push({
        kind: 'old', id: j.num, title: j.title,
        subtitle: `${j.range}${weakLabel}`,
        overdueDays: diff < 0 ? Math.abs(diff) : 0,
        priority: meta.rating === 'نسيت تماماً' ? -1 : (isUrg ? 0 : (hasWeak ? 1 : (diff < 0 ? 2 : 3))),
        badge: meta.rating === 'نسيت تماماً' ? 'موضع حرج' : (isUrg ? 'أولوية إعادة' : (diff < 0 ? `متأخر ${Math.abs(diff)} يوم` : 'مستحق اليوم'))
      });
    }
  });

  items.sort((a, b) => a.priority - b.priority || b.overdueDays - a.overdueDays);
  return items;
}

function renderRatingButtons(containerId, currentVal, onSelectFnName) {
  document.getElementById(containerId).innerHTML = RATINGS.map((r) => `
    <button type="button" role="radio" aria-checked="${currentVal === r.id}"
      class="rating-choice ${currentVal === r.id ? r.btnClass : ''}"
      style="${r.id === 'نسيت تماماً' ? 'grid-column: 1 / -1;' : ''}"
      onclick="${onSelectFnName}('${r.id}')">
      ${r.label}<small>${r.shortHint}</small>
    </button>
  `).join('');
}

function openSrReviewModal(kind, id, title, overdueDays = 0, passageId = null) {
  srTarget = { kind, id, passageId, title, overdueDays: Number(overdueDays) || 0 };
  selectedSrRating = '';
  selectedWeakSurahs = [];
  selectedWeakPages = [];
  selectedReviewedSurahs = [];

  const kindLabel = kind === 'passage' ? 'تقييم مقطع مستقل داخل السورة'
    : (kind === 'surah_solid' ? 'صندوق التثبيت — سورة مكتملة (تثبيت دائم)'
      : (kind === 'new' ? 'صندوق التثبيت — ربط وتثبيت السورة' : 'اختر السور التي راجعتها اليوم فقط (أو اضغط «الجزء كاملاً»)، وحدّد ما يحتاج تظبيطاً'));

  document.getElementById('srReviewTargetInfo').innerHTML = `
    <strong style="color:var(--accent-hi);">${escapeHtml(title)}</strong>
    <div style="font-size:0.8rem; color:var(--text-muted); margin-top:3px;">${kindLabel}</div>
  `;
  renderRatingButtons('srRatingGrid', '', 'selectSrRating');

  const wpWrap = document.getElementById('srWeakPagesWrap');
  const rateLbl = document.getElementById('srRatingLabel');
  if (kind === 'old') {
    const jDb = JUZ_DB.find((x) => x.num === Number(id));
    const meta = state.solidMeta[id] || {};
    selectedWeakSurahs = Array.isArray(meta.weakSurahs) ? [...meta.weakSurahs] : [];
    selectedWeakPages = Array.isArray(meta.weakPages) ? [...meta.weakPages] : [];
    selectedReviewedSurahs = Array.isArray(meta.reviewedSurahsInCycle) ? [...meta.reviewedSurahsInCycle] : [];
    if (rateLbl) rateLbl.textContent = '٢. كيف كان مستوى ثباتك فيما راجعته اليوم؟';
    if (jDb) {
      wpWrap.style.display = 'block';
      renderWeakSurahsAndPagesPicker(jDb);
    } else { wpWrap.style.display = 'none'; }
  } else {
    if (rateLbl) rateLbl.textContent = 'كيف كان مستوى ثباتك في هذه المراجعة؟';
    wpWrap.style.display = 'none';
  }
  updateSrConfirmBtn();
  openModal('srReviewModal');
}

function updateSrConfirmBtn() {
  const btn = document.getElementById('confirmSrBtn');
  if (!btn || !srTarget) return;
  if (!selectedSrRating) {
    btn.disabled = true;
    btn.textContent = 'اختر التقييم أولاً لحفظ المراجعة';
    return;
  }
  btn.disabled = false;
  if (srTarget.kind === 'old') {
    const surahs = getJuzSurahs(Number(srTarget.id));
    const total = surahs.length;
    const revCount = selectedReviewedSurahs.length;
    if (total > 1 && revCount > 0 && revCount < total) {
      btn.textContent = `حفظ مراجعة (${revCount} من ${total} سورة) ومتابعة الدورة ✓`;
    } else {
      btn.textContent = 'اعتماد إتمام الجزء وجدولة الموعد القادم ✓';
    }
  } else {
    btn.textContent = 'حفظ وجدولة المراجعة القادمة تلقائياً ✓';
  }
}

function selectAllSurahsInReview() {
  if (!srTarget || srTarget.kind !== 'old') return;
  const jDb = JUZ_DB.find((x) => x.num === Number(srTarget.id));
  if (!jDb) return;
  selectedReviewedSurahs = getJuzSurahs(jDb.num).map((s) => s.name);
  renderWeakSurahsAndPagesPicker(jDb);
  updateSrConfirmBtn();
}

function clearReviewedSurahsInReview() {
  if (!srTarget || srTarget.kind !== 'old') return;
  const jDb = JUZ_DB.find((x) => x.num === Number(srTarget.id));
  if (!jDb) return;
  selectedReviewedSurahs = [];
  renderWeakSurahsAndPagesPicker(jDb);
  updateSrConfirmBtn();
}

// بطاقات سور مريحة للعين: تحديد ما راجعته اليوم + علامة «تظبيط» مستقلة
function renderWeakSurahsAndPagesPicker(jDb) {
  const surahs = getJuzSurahs(jDb.num);
  const total = surahs.length;
  const doneCount = surahs.filter((s) => selectedReviewedSurahs.includes(s.name)).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const counterEl = document.getElementById('srCycleCounter');
  const barEl = document.getElementById('srCycleBar');
  if (counterEl) counterEl.textContent = `مُحدَّد للمراجعة: ${doneCount} من ${total} سورة (${pct}%)`;
  if (barEl) barEl.style.width = `${pct}%`;

  const gridEl = document.getElementById('srWeakPagesGrid');
  if (gridEl) {
    gridEl.innerHTML = surahs.map((s) => {
      const isRev = selectedReviewedSurahs.includes(s.name);
      const isWeak = selectedWeakSurahs.includes(s.name);
      const pagesInJuz = formatNum(getSurahPagesInJuz(s, jDb));
      return `
        <div class="surah-review-card ${isRev ? 'reviewed' : ''} ${isWeak ? 'weak' : ''}">
          <button type="button" class="surah-review-main" onclick="toggleReviewedSurah('${escapeAttr(s.name)}', ${jDb.num})" aria-pressed="${isRev ? 'true' : 'false'}">
            <span class="sr-check-dot" aria-hidden="true">${isRev ? '✓' : ''}</span>
            <span class="sr-surah-meta">
              <strong>${escapeHtml(s.name)}</strong>
              <small>${pagesInJuz} وجه</small>
            </span>
          </button>
          <button type="button" class="sr-weak-toggle ${isWeak ? 'active' : ''}" onclick="toggleWeakSurah('${escapeAttr(s.name)}', ${jDb.num})" title="تحديد كسورة تحتاج تظبيطاً" aria-pressed="${isWeak ? 'true' : 'false'}">
            ${isWeak ? '⚠ تظبيط' : 'تظبيط'}
          </button>
        </div>`;
    }).join('');
  }

  const hasLongSurah = surahs.some((s) => s.pages > 5);
  const longSec = document.getElementById('srLongPagesSection');
  const longGrid = document.getElementById('srLongPagesGrid');
  if (longSec && longGrid) {
    if (hasLongSurah) {
      longSec.style.display = 'block';
      let pHtml = '';
      for (let p = jDb.startPage; p <= jDb.endPage; p++) {
        const sel = selectedWeakPages.includes(p);
        pHtml += `<button type="button" class="weak-page-chip ${sel ? 'selected' : ''}" onclick="toggleWeakPage(${p}, ${jDb.num})">ص ${p}</button>`;
      }
      longGrid.innerHTML = pHtml;
    } else {
      longSec.style.display = 'none';
      longGrid.innerHTML = '';
    }
  }
}

function toggleReviewedSurah(surahName, juzNum) {
  if (selectedReviewedSurahs.includes(surahName)) {
    selectedReviewedSurahs = selectedReviewedSurahs.filter((x) => x !== surahName);
  } else {
    selectedReviewedSurahs.push(surahName);
  }
  const jDb = JUZ_DB.find((x) => x.num === juzNum);
  if (jDb) renderWeakSurahsAndPagesPicker(jDb);
  updateSrConfirmBtn();
}

function toggleWeakSurah(surahName, juzNum) {
  if (selectedWeakSurahs.includes(surahName)) selectedWeakSurahs = selectedWeakSurahs.filter((x) => x !== surahName);
  else selectedWeakSurahs.push(surahName);
  const jDb = JUZ_DB.find((x) => x.num === juzNum);
  if (jDb) renderWeakSurahsAndPagesPicker(jDb);
}

function toggleWeakPage(pageNum, juzNum) {
  if (selectedWeakPages.includes(pageNum)) selectedWeakPages = selectedWeakPages.filter((x) => x !== pageNum);
  else selectedWeakPages.push(pageNum);
  selectedWeakPages.sort((a, b) => a - b);
  const jDb = JUZ_DB.find((x) => x.num === juzNum);
  if (jDb) renderWeakSurahsAndPagesPicker(jDb);
}

function selectSrRating(rate) {
  selectedSrRating = rate;
  renderRatingButtons('srRatingGrid', rate, 'selectSrRating');
  updateSrConfirmBtn();
}

function confirmSrReview() {
  if (!srTarget || !selectedSrRating) return;
  const t = todayStr();
  const level = getEffectiveLevel(state.profile);
  const isCritical = selectedSrRating === 'نسيت تماماً';

  if (srTarget.kind === 'old') {
    const meta = state.solidMeta[srTarget.id] || { reviews: 0, reps: 0, lapses: 0, ease: SR_CONFIG.defaultEase, intervalDays: 2 };
    const surahs = getJuzSurahs(Number(srTarget.id));
    const totalSurahs = surahs.length;
    const isPartialCycle = totalSurahs > 1 && selectedReviewedSurahs.length > 0 && selectedReviewedSurahs.length < totalSurahs;
    const finalWeakSurahs = (selectedSrRating === 'ممتاز' && selectedWeakSurahs.length === 0) ? [] : [...selectedWeakSurahs];
    const finalWeakPages = (selectedSrRating === 'ممتاز' && selectedWeakPages.length === 0) ? [] : [...selectedWeakPages];

    if (isPartialCycle) {
      // مراجعة جزئية: حفظ السور المنجزة في الدورة الحالية مع إبقاء الجزء جاهزاً لاستكمال الباقي
      state.solidMeta[srTarget.id] = {
        ...meta,
        lastReviewed: t,
        rating: selectedSrRating,
        critical: isCritical || !!meta.critical,
        nextReviewDate: meta.nextReviewDate || t,
        weakSurahs: finalWeakSurahs,
        weakPages: finalWeakPages,
        reviewedSurahsInCycle: [...selectedReviewedSurahs]
      };
      showToast(`تم حفظ مراجعة ${selectedReviewedSurahs.length} من ${totalSurahs} سورة — تبقّى ${totalSurahs - selectedReviewedSurahs.length} سورة لإتمام الدورة ✓`);
    } else {
      // إتمام الجزء كاملاً (أو تحديد الكل) ← حساب SM-2 وتصفير دورة السور للمرة القادمة
      const next = computeSM2(meta, selectedSrRating, srTarget.overdueDays, level);
      state.solidMeta[srTarget.id] = {
        ...meta,
        reviews: (meta.reviews || 0) + 1,
        reps: next.reps, lapses: next.lapses, ease: next.ease,
        lastReviewed: t, rating: selectedSrRating, critical: isCritical,
        intervalDays: next.intervalDays, nextReviewDate: addDaysStr(t, next.intervalDays),
        weakSurahs: finalWeakSurahs, weakPages: finalWeakPages,
        reviewedSurahsInCycle: []
      };
      showToast(`تمت مراجعة الجزء كاملاً (${selectedSrRating}) — الموعد القادم بعد ${next.intervalDays} يوم ✓`);
    }
    if (isCritical) {
      const j = state.juzList.find((x) => x.num === Number(srTarget.id));
      if (j) { j.tags = Array.isArray(j.tags) ? j.tags : []; if (!j.tags.includes('متشابهات')) j.tags.push('متشابهات'); }
    }
  } else if (srTarget.kind === 'passage') {
    // تقييم مقطع مستقل داخل «تثبيت الجديد»
    const g = state.newLinkingGroups.find((x) => x.id === srTarget.id);
    if (g) {
      const p = g.passages.find((x) => x.id === srTarget.passageId);
      if (p) {
        p.rating = selectedSrRating;
        p.lastReviewed = t;
      }
      if (isCritical) { g.tags = Array.isArray(g.tags) ? g.tags : []; if (!g.tags.includes('متشابهات')) g.tags.push('متشابهات'); g.critical = true; }
      const next = computeSM2(g, selectedSrRating, srTarget.overdueDays, level);
      g.intervalDays = next.intervalDays;
      g.nextReviewDate = addDaysStr(t, next.intervalDays);
      showToast(`تم تحديث تقييم المقطع إلى (${selectedSrRating}) ✓`);
    }
  } else if (srTarget.kind === 'surah_solid') {
    const cs = (state.completedSurahsSolid || []).find((x) => x.id === srTarget.id);
    if (cs) {
      const next = computeSM2(cs, selectedSrRating, srTarget.overdueDays, level);
      cs.reviews = (cs.reviews || 0) + 1;
      cs.reps = next.reps; cs.lapses = next.lapses; cs.ease = next.ease;
      cs.lastReviewed = t; cs.rating = selectedSrRating; cs.critical = isCritical;
      cs.intervalDays = next.intervalDays; cs.nextReviewDate = addDaysStr(t, next.intervalDays);
      showToast(`تمت مراجعة ${cs.surahName} (${selectedSrRating}) — القادمة بعد ${next.intervalDays} يوم ✓`);
    }
  } else {
    // kind === 'new' (تقييم ربط السورة بالكامل) — A4 FIXED: أي تقييم غير إعادة/نسيت يُخرجها من hasUrgent
    const g = state.newLinkingGroups.find((x) => x.id === srTarget.id);
    if (g) {
      const next = computeSM2(g, selectedSrRating, srTarget.overdueDays, level);
      g.linkCount = (g.linkCount || 0) + 1;
      g.reps = next.reps; g.lapses = next.lapses; g.ease = next.ease;
      g.lastLinked = t; g.rating = selectedSrRating; g.critical = isCritical;
      g.intervalDays = next.intervalDays; g.nextReviewDate = addDaysStr(t, next.intervalDays);
      if (selectedSrRating !== 'يحتاج إعادة' && selectedSrRating !== 'نسيت تماماً') {
        g.passages.forEach((p) => {
          if (p.rating === 'يحتاج إعادة' || p.rating === 'نسيت تماماً') p.rating = selectedSrRating;
        });
      }
      if (isCritical) { g.tags = Array.isArray(g.tags) ? g.tags : []; if (!g.tags.includes('متشابهات')) g.tags.push('متشابهات'); }
      showToast(`تم ربط ${g.surahName} (${selectedSrRating}) — الموعد القادم بعد ${next.intervalDays} يوم ✓`);
    }
  }
  touchStreak(); saveState(); closeModal('srReviewModal'); renderAll();
}

// ================= SNOWBALL MERGE & GRADUATE SURAH TO PERMANENT SOLID BOX =================
function mergeGroupPassages(groupId) {
  const g = state.newLinkingGroups.find((x) => x.id === groupId);
  if (!g || g.passages.length < 2) return;
  const totalPages = Number(g.passages.reduce((s, p) => s + Number(p.pages || 0), 0).toFixed(2));
  const firstLabel = g.passages[0].passage;
  const lastLabel = g.passages[g.passages.length - 1].passage;
  const mergedLabel = `كتلة مدمجة (${firstLabel} ← ${lastLabel})`;
  const hasWeak = g.passages.some((p) => p.rating === 'يحتاج إعادة' || p.rating === 'نسيت تماماً');
  const originalPassages = g.passages.map((p) => ({ ...p }));
  g.passages = [{
    id: 'p_merged_' + Date.now(),
    passage: mergedLabel,
    pages: totalPages,
    rating: hasWeak ? 'جيد' : (g.rating || 'جيد جداً'),
    date: todayStr(),
    mergedFrom: originalPassages
  }];
  g.linkCount = (g.linkCount || 0) + 1;
  g.lastLinked = todayStr();
  saveState(); renderAll();
  showToast(`تم ربط ودمج مقاطع ${g.surahName} في كتلة واحدة (${formatNum(totalPages)} وجه) ✓`);
}

function graduateSurahToOldSolid(groupId) {
  const g = state.newLinkingGroups.find((x) => x.id === groupId);
  if (!g) return;
  const totalPages = Number(g.passages.reduce((s, p) => s + Number(p.pages || 0), 0).toFixed(2));
  const t = todayStr();
  state.completedSurahsSolid = Array.isArray(state.completedSurahsSolid) ? state.completedSurahsSolid : [];
  if (!state.completedSurahsSolid.some((x) => x.surahName === g.surahName)) {
    state.completedSurahsSolid.unshift({
      id: 'cs_' + Date.now(),
      surahName: g.surahName,
      pages: totalPages,
      reviews: 0, reps: 0, lapses: 0, ease: SR_CONFIG.defaultEase,
      lastReviewed: t, rating: '',
      intervalDays: SR_CONFIG.firstAutoReviewDays,
      nextReviewDate: addDaysStr(t, SR_CONFIG.firstAutoReviewDays),
      addedAt: t
    });
  }
  g.archived = true;
  touchStreak(); saveState(); renderAll();
  showToast(`مبارك! انتقلت ${g.surahName} كسورة مكتملة إلى «تثبيت القديم» بدورة مراجعة دائمة ✓`);
}

// ================= PRIORITY BANNER ROUTER (MAX 1 BANNER AT A TIME ON HOME) =================
function renderPriorityBanners() {
  const storageBox = document.getElementById('storageAlertBanner');
  const remBox = document.getElementById('inAppReminderBanner');
  const weekBox = document.getElementById('weekDueBanner');
  const guideBox = document.getElementById('firstTimeGuideBanner');
  const installBar = document.getElementById('smartInstallBar');

  if (storageBox) storageBox.innerHTML = '';
  if (remBox) remBox.innerHTML = '';
  if (weekBox) weekBox.innerHTML = '';
  if (guideBox) guideBox.innerHTML = '';
  if (installBar) installBar.classList.remove('show');

  // 1) أولوية قصوى: تلف التخزين أو امتلاء المساحة أو تذكير النسخ الاحتياطي
  if (corruptBackupKey && storageBox) {
    const hasSnap = getAutoSnapshots().length > 0;
    storageBox.innerHTML = `
      <div class="alert-banner alert-danger">
        <div><strong>تم رصد تلف في البيانات المخزّنة — وحفظنا نسخة خام منها لحمايتها</strong></div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${hasSnap ? '<button type="button" class="btn btn-gold btn-sm" onclick="restoreLastAutoSnapshot()">استعادة آخر لقطة</button>' : ''}
          <button type="button" class="btn btn-outline btn-sm" onclick="emergencyExportRaw()">تصدير النسخة الخام</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="openResetConfirmModal()">البدء من جديد</button>
        </div>
      </div>`;
    return;
  }
  if (storageQuotaWarning && storageBox) {
    storageBox.innerHTML = `
      <div class="alert-banner alert-danger">
        <div><strong>مساحة تخزين المتصفح ممتلئة</strong> يُنصح بتصدير نسخة احتياطية JSON الآن.</div>
        <button type="button" class="btn btn-gold btn-sm" onclick="exportBackup()">تصدير نسخة الآن</button>
      </div>`;
    return;
  }
  if (state.onboarded && state.lastBackupAt && diffDaysFromToday(todayStr(), state.lastBackupAt) >= SR_CONFIG.backupReminderDays && storageBox) {
    storageBox.innerHTML = `
      <div class="alert-banner">
        <div><strong>تذكير النسخ الاحتياطي</strong> مرّ أكثر من أسبوعين دون حفظ نسخة احتياطية JSON.</div>
        <button type="button" class="btn btn-gold btn-sm" onclick="exportBackup()">تصدير JSON الآن</button>
      </div>`;
    return;
  }

  // 2) تذكير اليوم النشط داخل التطبيق
  if (state.reminders.length && remBox) {
    const now = new Date();
    const nowHHMM = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const activeDue = state.reminders.find((r) => r.enabled && r.time <= nowHHMM && r.lastTriggeredDate !== todayStr());
    if (activeDue) {
      remBox.innerHTML = `
        <div class="alert-banner">
          <div><strong>🔔 تذكير موعد ${activeDue.time}</strong>${escapeHtml(buildSmartMessage(activeDue.type))}</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="dismissReminderToday('${activeDue.id}')">حسناً</button>
        </div>`;
      return;
    }
  }

  // 3) اقتراح إغلاق الأسبوع بعد مرور 7 أيام
  if (state.weekStartedAt && diffDaysFromToday(todayStr(), state.weekStartedAt) >= 7 && weekBox) {
    weekBox.innerHTML = `
      <div class="alert-banner">
        <div><strong>أتممت أسبوعاً كاملاً!</strong> يمكنك أرشفة الأسبوع السابق والبدء بأسبوع جديد بضغطة واحدة.</div>
        <button type="button" class="btn btn-gold btn-sm" onclick="archiveWeek()">إغلاق الأسبوع الآن</button>
      </div>`;
    return;
  }

  // 4) الدليل الترحيبي لأول مرة
  if (!state.welcomeDismissed && guideBox) {
    guideBox.innerHTML = `
      <div class="alert-banner">
        <div style="flex:1; min-width:220px;">
          <strong>دليل سريع في سطرين</strong>
          <div style="font-size:0.81rem; color:var(--text-main); margin-top:3px;">
            ١) <strong>المراجعة:</strong> راجع جزءك النشط وعند إتمامه يدخل <strong>صندوق التثبيت</strong> ويحل الجزء التالي مكانه تلقائياً.<br/>
            ٢) <strong>الجديد:</strong> سجّل وردك بالآيات، وعند تسميعه ينتقل لـ «تثبيت الجديد» لتدمج مقاطعه حتى تكتمل السورة.
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="dismissWelcomeGuide()">فهمت، إخفاء</button>
      </div>`;
    return;
  }

  // 5) شريط التثبيت الذكي (لا يظهر إلا بعد إغلاق الدليل الترحيبي وعند عدم التثبيت)
  const dismissedInstall = localStorage.getItem('rafiq_install_bar_dismissed') === '1';
  if (installBar && !isRunningStandalone() && !dismissedInstall) {
    installBar.classList.add('show');
  }
}

