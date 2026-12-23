// ================= SOLID BOX (SNOWBALL NEW + SURAH-BASED OLD + FILTERED MUTASHABIHAT) =================
function setSolidTab(sub) { state.solidSubTab = sub; saveState(); renderSolidTab(); }
function setMutFilter(f) { state.mutFilter = f; renderSolidTab(); }

function formatDueTag(nextDateStr) {
  const diff = diffDaysFromToday(nextDateStr);
  if (diff < 0) return `<span class="tag tag-danger">متأخر ${Math.abs(diff)} يوم</span>`;
  if (diff === 0) return '<span class="tag tag-warn">مستحق اليوم</span>';
  return `<span class="tag tag-success">القادم بعد ${diff} يوم</span>`;
}

function ratingBadgeHtml(r) {
  const found = RATINGS.find((x) => x.id === r);
  return found ? `<span class="tag ${found.tagClass}">${found.id}</span>` : '<span class="tag tag-gold">بانتظار التقييم</span>';
}

function renderSolidTab() {
  const isKhatim = state.profile.mode === 'khatim';
  const tabNewBtn = document.getElementById('solidTabNew');
  const tabMutBtn = document.getElementById('solidTabMut');
  if (tabNewBtn) tabNewBtn.style.display = isKhatim ? 'none' : 'block';
  if (tabMutBtn) tabMutBtn.style.display = state.simpleMode ? 'none' : 'block';

  let sub = state.solidSubTab || (isKhatim ? 'old' : 'new');
  if (isKhatim && sub === 'new') sub = 'old';
  if (state.simpleMode && sub === 'mutashabihat') sub = 'new';
  state.solidSubTab = sub;

  ['New', 'Old', 'Mut', 'Logs'].forEach((k) => {
    const mapKey = k === 'Mut' ? 'mutashabihat' : k.toLowerCase();
    document.getElementById('solidTab' + k).classList.toggle('active', sub === mapKey);
    document.getElementById('solidPanel' + k).style.display = sub === mapKey ? 'block' : 'none';
  });

  const completedList = state.juzList.filter((j) => j.donePages >= j.totalPages - 0.01);
  const compSurahs = state.completedSurahsSolid || [];
  const activeGroups = state.newLinkingGroups.filter((g) => !g.archived);
  const archivedGroups = state.newLinkingGroups.filter((g) => g.archived);
  const totalNewPassages = activeGroups.reduce((s, g) => s + g.passages.length, 0);

  const solidTabNewEl = document.getElementById('solidTabNew');
  const solidTabOldEl = document.getElementById('solidTabOld');
  if (solidTabNewEl) solidTabNewEl.textContent = `تثبيت جديد (${totalNewPassages})`;
  if (solidTabOldEl) solidTabOldEl.textContent = `تثبيت قديم (${completedList.length + compSurahs.length})`;

  // 1. تثبيت جديد (نظام الكرة الثلجية: تقييم مستقل لكل مقطع + ربط ودمج + ترحيل السورة المكتملة)
  const linkContainer = document.getElementById('linkingGroupsContainer');
  const linkAlert = document.getElementById('linkingAlertBanner');
  const mergeCandidate = activeGroups.find((g) => g.passages.length >= 2);
  linkAlert.innerHTML = mergeCandidate ? `
    <div class="alert-banner">
      <div><strong>جاهز للربط والدمج في ${escapeHtml(mergeCandidate.surahName)}</strong> لديك ${mergeCandidate.passages.length} مقاطع — راجع أي مقطع ضعيف لوحده ثم اضغط «ربط ودمج» لتتلاحم في كتلة واحدة.</div>
    </div>` : '';

  if (activeGroups.length === 0 && archivedGroups.length === 0) {
    linkContainer.innerHTML = isKhatim
      ? '<div class="empty-state">أنت في وضع الخاتم — جميع أجزائك تُدار من تبويب «تثبيت قديم».</div>'
      : `<div class="empty-state">قسم <strong>تثبيت الجديد</strong> بانتظار أول ورد تسمّعه من الرئيسية.
          <div style="margin-top:10px;"><button type="button" class="btn btn-gold btn-sm" onclick="switchTab('dashboard'); toggleNewWirdForm(true);">ابدأ الورد الأول</button></div>
         </div>`;
  } else {
    let html = '';
    activeGroups.forEach((g) => {
      const sumPages = g.passages.reduce((s, p) => s + Number(p.pages || 0), 0);
      const isMut = Array.isArray(g.tags) && g.tags.includes('متشابهات');
      html += `
        <div class="link-group-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <div>
              <strong style="font-size:0.98rem; color:var(--accent-hi);">${escapeHtml(g.surahName)} ${isMut ? '<span class="tag tag-warn">متشابهات</span>' : ''}</strong>
              <div style="font-size:0.78rem; color:var(--text-muted);">${g.passages.length} مقطع (${formatNum(sumPages)} وجه) • مرات الربط: <strong>${g.linkCount}</strong></div>
            </div>
            ${formatDueTag(g.nextReviewDate || todayStr())}
          </div>
          <div>
            ${g.passages.map((p, idx) => {
              const isCrit = p.rating === 'نسيت تماماً';
              const isWeak = p.rating === 'جيد' || p.rating === 'يحتاج إعادة';
              return `
                <div class="passage-card-row ${isCrit ? 'critical' : (isWeak ? 'needs-work' : '')}">
                  <div>
                    <strong style="font-size:0.86rem;">${idx + 1}. ${escapeHtml(p.passage)}</strong>
                    <span style="font-size:0.77rem; color:var(--text-muted);"> (${formatNum(p.pages)} وجه) • ${ratingBadgeHtml(p.rating)}</span>
                  </div>
                  <div style="display:flex; gap:5px; align-items:center;">
                    <button type="button" class="btn btn-outline btn-sm" onclick="openSrReviewModal('passage', '${g.id}', '${escapeAttr(g.surahName + ' — ' + p.passage)}', 0, '${p.id}')">مراجعة وتقييم</button>
                    ${Array.isArray(p.mergedFrom) && p.mergedFrom.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" onclick="unmergeGroupPassages('${g.id}','${p.id}')">فك الدمج ↺</button>` : ''}
                    <button type="button" class="btn btn-ghost btn-sm" onclick="removeLinkPassage('${g.id}','${p.id}')" aria-label="نقل المقطع لسلة المحذوفات">×</button>
                  </div>
                </div>`;
            }).join('')}
          </div>
          <div style="display:flex; gap:7px; flex-wrap:wrap; margin-top:10px;">
            ${g.passages.length >= 2 ? `<button type="button" class="btn btn-gold btn-sm" onclick="mergeGroupPassages('${g.id}')">🔗 ربط ودمج المقاطع (${g.passages.length})</button>` : ''}
            <button type="button" class="btn btn-outline btn-sm" onclick="openSrReviewModal('new', '${g.id}', '${escapeAttr(g.surahName)}')">تقييم السورة ككل</button>
            <button type="button" class="btn btn-success btn-sm" onclick="graduateSurahToOldSolid('${g.id}')">اكتملت ← نقل للتثبيت الدائم ✓</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="toggleGroupMutTag('${g.id}')">${isMut ? 'إزالة المتشابهات' : '+ متشابهات'}</button>
          </div>
        </div>`;
    });
    if (archivedGroups.length > 0) {
      html += `<div style="margin-top:12px; font-size:0.83rem; font-weight:800; color:var(--success); margin-bottom:7px;">✓ سور اكتملت وانتقلت للتثبيت الدائم (${archivedGroups.length})</div>`;
      archivedGroups.forEach((g) => {
        html += `<div class="log-item"><div><strong style="font-size:0.9rem; color:var(--success);">${escapeHtml(g.surahName)}</strong></div><button type="button" class="btn btn-ghost btn-sm" onclick="toggleArchiveLinkGroup('${g.id}')">إعادة للربط</button></div>`;
      });
    }
    linkContainer.innerHTML = html;
  }

  // سلة محذوفات «تثبيت الجديد» (تُحفظ ٧ أيام ثم تُحذف تلقائياً)
  purgeExpiredSolidTrash(false);
  const trashItems = Array.isArray(state.solidTrash) ? state.solidTrash : [];
  if (trashItems.length > 0) {
    const today = todayStr();
    const trashHtml = `
      <details class="adv-settings-details" style="margin-top:14px;">
        <summary>🗑️ سلة المحذوفات (${trashItems.length}) — تُحذف نهائياً بعد ٧ أيام ▾</summary>
        <div style="margin-top:10px; display:flex; flex-direction:column; gap:8px;">
          ${trashItems.map((tr) => {
            const elapsed = Math.max(0, -diffDaysFromToday(tr.deletedAt || today, today));
            const daysLeft = Math.max(1, 7 - elapsed);
            return `
              <div class="log-item" style="align-items:center; margin-bottom:0;">
                <div>
                  <strong style="font-size:0.86rem;">${escapeHtml(tr.surahName)} — ${escapeHtml(tr.passage && tr.passage.passage ? tr.passage.passage : '')}</strong>
                  <div style="font-size:0.76rem; color:var(--text-muted); margin-top:2px;">
                    ${formatNum(tr.passage ? tr.passage.pages : 0)} وجه • متبقّي ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'} قبل الحذف النهائي
                  </div>
                </div>
                <div style="display:flex; gap:6px; flex-shrink:0;">
                  <button type="button" class="btn btn-success btn-sm" onclick="restoreFromSolidTrash('${tr.id}')">استرجاع ↺</button>
                  <button type="button" class="btn btn-danger btn-sm" onclick="permanentlyDeleteTrash('${tr.id}')" aria-label="حذف نهائي">حذف</button>
                </div>
              </div>`;
          }).join('')}
        </div>
      </details>`;
    linkContainer.innerHTML += trashHtml;
  }

  // 2. تثبيت قديم (دورة الخاتم + السور المكتملة المرحلة + الأجزاء المكتملة)
  const khatimBox = document.getElementById('khatimCycleBanner');
  if (khatimBox) {
    khatimBox.innerHTML = isKhatim ? `
      <div class="calc-preview-card" style="margin-top:0; margin-bottom:12px;">
        <strong>دورة الختم رقم ${state.khatimCycleNum || 1}</strong> (بدأت في ${state.khatimCycleStartedAt || todayStr()}) • الهدف: <strong>${state.profile.khatimCycleDays || 60} يوماً</strong> (${Math.ceil(604 / (state.profile.khatimCycleDays || 60))} وجه/يوم).
      </div>` : '';
  }

  const csBox = document.getElementById('completedSurahsSolidList');
  if (csBox) {
    csBox.innerHTML = compSurahs.length > 0 ? `
      <div style="font-size:0.84rem; font-weight:800; color:var(--accent-hi); margin-bottom:8px;">سور مكتملة في التثبيت الدائم (${compSurahs.length})</div>
      ${compSurahs.map((cs) => `
        <div class="log-item" style="align-items:center;">
          <div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <strong style="font-size:0.92rem;">${escapeHtml(cs.surahName)}</strong>
              ${formatDueTag(cs.nextReviewDate || todayStr())}
            </div>
            <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">المراجعات: <strong>${cs.reviews}</strong> • التقييم: <strong>${cs.rating || 'أول مراجعة'}</strong></div>
          </div>
          <button type="button" class="btn btn-gold btn-sm" onclick="openSrReviewModal('surah_solid', '${cs.id}', '${escapeAttr(cs.surahName)}')">+ راجعتها</button>
        </div>`).join('')}
    ` : '';
  }

  document.getElementById('solidCountBadge').textContent = `${completedList.length} أجزاء`;
  const solidEl = document.getElementById('solidBoxList');
  if (completedList.length === 0 && compSurahs.length === 0) {
    solidEl.innerHTML = '<div class="empty-state">قسم <strong>تثبيت القديم</strong> بانتظار أول جزء مكتمل أو سورة تكتمل من «تثبيت الجديد».</div>';
  } else {
    solidEl.innerHTML = completedList.map((j, idx) => {
      const meta = state.solidMeta[j.num] || { reviews: 0, lastReviewed: '', rating: '', nextReviewDate: todayStr(), weakSurahs: [], weakPages: [], reviewedSurahsInCycle: [] };
      const surahs = getJuzSurahs(j.num);
      const doneNames = Array.isArray(meta.reviewedSurahsInCycle) ? meta.reviewedSurahsInCycle : [];
      const remaining = surahs.filter((s) => !doneNames.includes(s.name));
      const cycleDone = surahs.length - remaining.length;
      const cyclePct = surahs.length > 0 ? Math.round((cycleDone / surahs.length) * 100) : 0;
      const weakSurahs = Array.isArray(meta.weakSurahs) ? meta.weakSurahs : [];
      const isDue = diffDaysFromToday(meta.nextReviewDate || todayStr()) <= 0;
      const isOpen = expandedSolidJuzs[j.num] !== undefined ? expandedSolidJuzs[j.num] : (idx === 0 && (isDue || cycleDone > 0));
      const jDb = JUZ_DB.find((x) => x.num === j.num);
      return `
        <div class="solid-old-card">
          <div class="solid-old-head">
            <div>
              <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                <strong class="solid-old-title">${escapeHtml(j.title)}</strong>
                ${formatDueTag(meta.nextReviewDate || todayStr())}
              </div>
              <div class="solid-old-sub">${escapeHtml(j.range || '')} • ${cycleDone > 0 ? `راجعت ${cycleDone} من ${surahs.length} سورة` : `${surahs.length} سورة`}</div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-gold btn-sm" onclick="quickCompleteFullJuz(${j.num})">✓ راجعت الجزء كله</button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="toggleSolidJuzExpand(${j.num}, ${isOpen ? 'true' : 'false'})">${isOpen ? 'إخفاء السور ▲' : 'تحديد السور ▾'}</button>
            </div>
          </div>
          ${cycleDone > 0 ? `
            <div class="solid-cycle-box">
              <div class="progress-block-head" style="font-size:0.78rem; margin-bottom:4px;">
                <span>تقدّم الدورة الحالية: ${cycleDone} من ${surahs.length} سورة (${cyclePct}%)</span>
                <button type="button" class="inline-undo-btn" onclick="resetJuzCycle(${j.num})">تصفير ↺</button>
              </div>
              <div class="bar-track" style="height:7px;"><div class="bar-fill-success" style="width:${cyclePct}%"></div></div>
            </div>` : ''}
          ${isOpen ? `
            <div class="inline-surah-hint">اضغط على السورة لتحديدها كـ «مُراجعة ✓» (أو اضغط مجدداً للإلغاء)، واضغط <strong>⚠</strong> إن احتاجت تظبيطاً:</div>
            <div class="surah-review-grid inline-surah-grid">
              ${surahs.map((s) => {
                const isDone = doneNames.includes(s.name);
                const isWeak = weakSurahs.includes(s.name);
                const pCount = jDb ? formatNum(getSurahPagesInJuz(s, jDb)) : formatNum(s.pages);
                return `
                  <div class="surah-review-card ${isDone ? 'reviewed' : ''} ${isWeak ? 'weak' : ''}">
                    <button type="button" class="surah-review-main" onclick="quickReviewSurahInJuz(${j.num}, '${escapeAttr(s.name)}', false)" aria-pressed="${isDone ? 'true' : 'false'}">
                      <span class="sr-check-dot" aria-hidden="true">${isDone ? '✓' : ''}</span>
                      <span class="sr-surah-meta">
                        <strong>${escapeHtml(s.name)}</strong>
                        <small>${pCount} وجه</small>
                      </span>
                    </button>
                    <button type="button" class="sr-weak-toggle ${isWeak ? 'active' : ''}" onclick="quickReviewSurahInJuz(${j.num}, '${escapeAttr(s.name)}', true)" title="تحديد كسورة تحتاج تظبيطاً" aria-pressed="${isWeak ? 'true' : 'false'}">⚠</button>
                  </div>`;
              }).join('')}
            </div>` : ''}
          <div class="solid-old-meta">
            <span>الدورات: <strong style="color:var(--accent-hi);">${meta.reviews || 0}</strong></span>
            <span>آخر تقييم تلقائي: <strong>${meta.rating || 'لم يُقيَّم بعد'}</strong></span>
          </div>
          ${weakSurahs.length > 0 ? `<div class="solid-weak-row"><span class="tag tag-warn">تحتاج تظبيط: ${weakSurahs.map(escapeHtml).join('، ')}</span></div>` : ''}
        </div>`;
    }).join('');
  }

  // 3. بنك المتشابهات وملاحظات التسميع (مفصولة بفلتر واضح + حماية log.note)
  const mutItems = [];
  state.juzList.forEach((j) => {
    const meta = state.solidMeta[j.num];
    const hasTag = Array.isArray(j.tags) && j.tags.includes('متشابهات');
    const hasWeak = meta && ((Array.isArray(meta.weakSurahs) && meta.weakSurahs.length > 0) || (Array.isArray(meta.weakPages) && meta.weakPages.length > 0));
    if (hasTag || hasWeak || (j.note && j.note.includes('متشابه'))) {
      const weakTxt = (meta && meta.weakSurahs && meta.weakSurahs.length) ? `سور للتقوية: ${meta.weakSurahs.join('، ')}` : (meta && meta.weakPages && meta.weakPages.length ? `أوجه متفلتة: ص ${meta.weakPages.join('، ')}` : '');
      mutItems.push({
        cat: 'mut', title: j.title, sub: `${j.range}${weakTxt ? ' • ' + weakTxt : ''}`, note: j.note || '',
        badge: (meta && meta.critical) ? '<span class="tag tag-danger">موضع حرج</span>' : '<span class="tag tag-warn">متشابهات</span>',
        actionsHtml: `${meta ? `<button type="button" class="btn btn-gold btn-sm" onclick="openSrReviewModal('old', ${j.num}, '${escapeAttr(j.title)}')">تقييم ✓</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm" onclick="clearJuzMutAndWeak(${j.num})">تصفير/إزالة</button>`
      });
    }
  });
  state.newLinkingGroups.forEach((g) => {
    if (Array.isArray(g.tags) && g.tags.includes('متشابهات')) {
      mutItems.push({
        cat: 'mut', title: g.surahName, sub: `${g.passages.length} مقاطع`, note: '',
        badge: g.critical ? '<span class="tag tag-danger">موضع حرج</span>' : '<span class="tag tag-warn">متشابهات</span>',
        actionsHtml: `<button type="button" class="btn btn-gold btn-sm" onclick="openSrReviewModal('new', '${g.id}', '${escapeAttr(g.surahName)}')">تقييم ✓</button>
          <button type="button" class="btn btn-ghost btn-sm" onclick="toggleGroupMutTag('${g.id}')">إزالة الوسم</button>`
      });
    }
  });
  state.maqraaLogs.forEach((log) => {
    if (log.mutDismissed) return;
    const isTagged = Array.isArray(log.tags) && log.tags.includes('متشابهات');
    const hasNote = !!(log.note && log.note.trim());
    if (isTagged || hasNote) {
      mutItems.push({
        cat: isTagged ? 'mut' : 'notes',
        title: `${log.surahName} — ${log.passage}`,
        sub: `الجزء ${log.juzNum} • ${log.date}`,
        note: log.note || 'موسوم ضمن بنك المتشابهات',
        badge: isTagged ? '<span class="tag tag-warn">متشابهات</span>' : '<span class="tag tag-info">ملاحظة تسميع</span>',
        actionsHtml: `<button type="button" class="btn btn-ghost btn-sm" onclick="clearLogMutAndNote('${log.id}')">إخفاء من البنك</button>`
      });
    }
  });

  const curMutF = state.mutFilter || 'all';
  const mutFilterBar = document.getElementById('mutFilterBar');
  if (mutFilterBar) {
    mutFilterBar.innerHTML = `
      <button type="button" class="btn btn-sm ${curMutF === 'all' ? 'btn-gold' : 'btn-ghost'}" onclick="setMutFilter('all')">الكل (${mutItems.length})</button>
      <button type="button" class="btn btn-sm ${curMutF === 'mut' ? 'btn-gold' : 'btn-ghost'}" onclick="setMutFilter('mut')">المتشابهات والمواضع الحرجة</button>
      <button type="button" class="btn btn-sm ${curMutF === 'notes' ? 'btn-gold' : 'btn-ghost'}" onclick="setMutFilter('notes')">ملاحظات التسميع</button>`;
  }
  const visibleMut = curMutF === 'all' ? mutItems : mutItems.filter((x) => x.cat === curMutF);
  document.getElementById('mutCountBadge').textContent = `${visibleMut.length} مواضع`;
  const mutEl = document.getElementById('mutashabihatList');
  mutEl.innerHTML = visibleMut.length === 0
    ? '<div class="empty-state">لا توجد عناصر في هذا التصنيف حالياً.</div>'
    : visibleMut.map((m) => `
      <div class="log-item" style="align-items:center; flex-wrap:wrap;">
        <div style="flex:1; min-width:200px;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <strong style="color:var(--warn); font-size:0.92rem;">${escapeHtml(m.title)}</strong>
            ${m.badge}
          </div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">${escapeHtml(m.sub)}</div>
          ${m.note ? `<div style="font-size:0.8rem; margin-top:3px;">📝 ${escapeHtml(m.note)}</div>` : ''}
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">${m.actionsHtml}</div>
      </div>`).join('');

  // 4. سجل التسميع
  document.getElementById('maqraaCountTag').textContent = `${state.maqraaLogs.length} حصص`;
  const logEl = document.getElementById('maqraaLogList');
  logEl.innerHTML = state.maqraaLogs.length === 0
    ? '<div class="empty-state">سجل حصص التسميع والتقييمات سيظهر هنا فور تأكيد أول تسميع.</div>'
    : state.maqraaLogs.map((item) => `
      <div class="log-item">
        <div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <strong style="font-size:0.9rem; color:var(--accent-hi);">${escapeHtml(item.surahName)} — ${escapeHtml(item.passage)}</strong>
            ${ratingBadgeHtml(item.rating)}
          </div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:2px;">${formatNum(item.pages)} وجه • الجزء ${item.juzNum} • ${item.date}</div>
          ${item.note ? `<div style="font-size:0.8rem; color:var(--text-main); margin-top:3px;">📝 ${escapeHtml(item.note)}</div>` : ''}
        </div>
        <button type="button" class="btn btn-danger btn-sm" onclick="deleteMaqraaLog('${item.id}')">حذف</button>
      </div>`).join('');
}

function addPassageToLinkingGroup(surahName, passage, pages, rating, date, tagMut = false) {
  const cleanName = surahName.trim();
  const level = getEffectiveLevel(state.profile);
  const next = computeSM2({ reps: 0, ease: SR_CONFIG.defaultEase, intervalDays: 1 }, rating, 0, level);
  let group = state.newLinkingGroups.find((g) => g.surahName === cleanName && !g.archived);
  if (!group) {
    group = {
      id: 'lg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      surahName: cleanName, archived: false, linkCount: 0,
      reps: next.reps, lapses: next.lapses, ease: next.ease, critical: rating === 'نسيت تماماً',
      lastLinked: date, rating, intervalDays: next.intervalDays,
      nextReviewDate: addDaysStr(date, next.intervalDays),
      tags: tagMut ? ['متشابهات'] : [], passages: []
    };
    state.newLinkingGroups.unshift(group);
  } else {
    const candidateDate = addDaysStr(date, next.intervalDays);
    if (!group.nextReviewDate || candidateDate < group.nextReviewDate) { group.nextReviewDate = candidateDate; group.rating = rating; }
    if (rating === 'نسيت تماماً') group.critical = true;
    if (tagMut && !group.tags.includes('متشابهات')) group.tags.push('متشابهات');
  }
  group.passages.push({ id: 'p_' + Date.now() + '_' + Math.floor(Math.random() * 1000), passage: passage.trim(), pages: Number(pages) || 1, rating, date });
}

function toggleGroupMutTag(groupId) {
  const g = state.newLinkingGroups.find((x) => x.id === groupId);
  if (!g) return;
  g.tags = Array.isArray(g.tags) ? g.tags : [];
  if (g.tags.includes('متشابهات')) { g.tags = g.tags.filter((t) => t !== 'متشابهات'); g.critical = false; }
  else g.tags.push('متشابهات');
  saveState(); renderAll();
}

function clearJuzMutAndWeak(juzNum) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (j && Array.isArray(j.tags)) j.tags = j.tags.filter((t) => t !== 'متشابهات');
  if (state.solidMeta[juzNum]) { state.solidMeta[juzNum].weakSurahs = []; state.solidMeta[juzNum].weakPages = []; state.solidMeta[juzNum].critical = false; }
  saveState(); renderAll(); showToast('تم تنظيف الوسم والمواضع المتفلتة لهذا الجزء ✓');
}

// حماية سجل التسميع: لا تمسح log.note أبداً، بل تضبط mutDismissed = true فقط
function clearLogMutAndNote(logId) {
  const log = state.maqraaLogs.find((x) => x.id === logId);
  if (!log) return;
  log.tags = [];
  log.mutDismissed = true;
  saveState(); renderAll(); showToast('تم إخفاؤها من بنك المتشابهات مع حفظها في سجل التسميع ✓');
}

function populateManualLinkSurahSelect() {
  const sel = document.getElementById('mlSurah');
  if (!sel || sel.options.length === SURAHS_DB.length) return;
  sel.innerHTML = SURAHS_DB.map((s) => `<option value="سورة ${s.name}">${s.num}. سورة ${s.name} (الجزء ${s.juz})</option>`).join('');
}

function openManualLinkModal() {
  populateManualLinkSurahSelect();
  const activeS = resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum);
  if (activeS) document.getElementById('mlSurah').value = `سورة ${activeS.name}`;
  document.getElementById('mlTagMut').checked = false;
  openModal('manualLinkModal');
}

function saveManualLinkPassage(e) {
  e.preventDefault();
  addPassageToLinkingGroup(
    document.getElementById('mlSurah').value.trim(),
    document.getElementById('mlPassage').value.trim(),
    parseFloat(document.getElementById('mlPages').value) || 1,
    document.getElementById('mlRating').value,
    todayStr(),
    document.getElementById('mlTagMut').checked
  );
  saveState(); closeModal('manualLinkModal'); document.getElementById('mlPassage').value = '';
  renderAll(); showToast('أُضيف المقطع إلى صندوق التثبيت وجُدول تلقائياً ✓');
}

function purgeExpiredSolidTrash(shouldSave = true) {
  if (!Array.isArray(state.solidTrash) || state.solidTrash.length === 0) return;
  const today = todayStr();
  const before = state.solidTrash.length;
  state.solidTrash = state.solidTrash.filter((tr) => {
    const elapsed = -diffDaysFromToday(tr.deletedAt || today, today);
    return elapsed < 7;
  });
  if (shouldSave && state.solidTrash.length !== before) saveState();
}

function removeLinkPassage(groupId, passageId) {
  const g = state.newLinkingGroups.find((x) => x.id === groupId);
  if (!g) return;
  const target = g.passages.find((p) => p.id === passageId);
  if (!target) return;
  state.solidTrash = Array.isArray(state.solidTrash) ? state.solidTrash : [];
  state.solidTrash.unshift({
    id: 'tr_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    groupId: g.id,
    surahNum: g.surahNum || null,
    surahName: g.surahName,
    juzNum: g.juzNum || null,
    passage: { ...target },
    deletedAt: todayStr()
  });
  g.passages = g.passages.filter((p) => p.id !== passageId);
  if (g.passages.length === 0) state.newLinkingGroups = state.newLinkingGroups.filter((x) => x.id !== groupId);
  saveState(); renderAll();
  showToast('نُقل المقطع إلى «سلة المحذوفات» (يمكنك استرجاعه خلال ٧ أيام) 🗑️');
}

function restoreFromSolidTrash(trashId) {
  state.solidTrash = Array.isArray(state.solidTrash) ? state.solidTrash : [];
  const idx = state.solidTrash.findIndex((t) => t.id === trashId);
  if (idx === -1) return;
  const tr = state.solidTrash[idx];
  state.solidTrash.splice(idx, 1);

  let g = state.newLinkingGroups.find((x) => !x.archived && (x.id === tr.groupId || x.surahName === tr.surahName));
  if (!g) {
    const t = todayStr();
    g = {
      id: tr.groupId || ('lg_' + Date.now()),
      surahNum: tr.surahNum || null,
      surahName: tr.surahName,
      juzNum: tr.juzNum || null,
      passages: [],
      linkCount: 0, reviews: 0, reps: 0, lapses: 0,
      ease: SR_CONFIG.defaultEase, intervalDays: 1,
      nextReviewDate: t, archived: false, tags: []
    };
    state.newLinkingGroups.unshift(g);
  }
  g.passages.push({ ...tr.passage });
  saveState(); renderAll();
  showToast(`تم استرجاع مقطع «${tr.surahName}» بنجاح ↺`);
}

function permanentlyDeleteTrash(trashId) {
  if (!Array.isArray(state.solidTrash)) return;
  state.solidTrash = state.solidTrash.filter((t) => t.id !== trashId);
  saveState(); renderAll();
  showToast('تم الحذف النهائي للمقطع.');
}

function unmergeGroupPassages(groupId, passageId) {
  const g = state.newLinkingGroups.find((x) => x.id === groupId);
  if (!g) return;
  const idx = g.passages.findIndex((p) => p.id === passageId);
  if (idx === -1) return;
  const p = g.passages[idx];
  if (!Array.isArray(p.mergedFrom) || p.mergedFrom.length < 2) return;
  g.passages.splice(idx, 1, ...p.mergedFrom.map((orig) => ({ ...orig })));
  saveState(); renderAll();
  showToast(`تم فك دمج مقاطع ${g.surahName} واستعادة المقاطع الأصلية ↺`);
}

function toggleArchiveLinkGroup(groupId) {
  const g = state.newLinkingGroups.find((x) => x.id === groupId);
  if (!g) return;
  g.archived = !g.archived;
  saveState(); renderAll();
}

function deleteMaqraaLog(id) { state.maqraaLogs = state.maqraaLogs.filter((x) => x.id !== id); saveState(); renderAll(); }

// ================= 30-JUZ MAP =================
function setMapFilter(filter) { state.mapFilter = filter; saveState(); renderMap(); }

function renderMap() {
  const revCount = state.juzList.filter((j) => j.track === 'revision').length;
  const newCount = state.juzList.filter((j) => j.track === 'new').length;
  const fRev = document.getElementById('filterRev');
  const fNew = document.getElementById('filterNew');
  const fMut = document.getElementById('filterMut');
  const fAll = document.getElementById('filterAll');

  fRev.textContent = `المراجعة (${revCount})`;
  fNew.textContent = `الجديد (${newCount})`;
  fRev.style.display = revCount > 0 ? 'block' : 'none';
  fNew.style.display = (state.profile.mode !== 'khatim' && newCount > 0) ? 'block' : 'none';

  if (state.mapFilter === 'new' && (newCount === 0 || state.profile.mode === 'khatim')) state.mapFilter = 'revision';
  if (state.mapFilter === 'revision' && revCount === 0) state.mapFilter = 'new';

  [fRev, fNew, fMut, fAll].forEach((b) => b.classList.remove('active'));
  if (state.mapFilter === 'revision') fRev.classList.add('active');
  if (state.mapFilter === 'new') fNew.classList.add('active');
  if (state.mapFilter === 'mutashabihat') fMut.classList.add('active');
  if (state.mapFilter === 'all') fAll.classList.add('active');

  const filtered = state.juzList.filter((j) => {
    if (state.mapFilter === 'all') return true;
    if (state.mapFilter === 'mutashabihat') {
      const meta = state.solidMeta[j.num];
      return (Array.isArray(j.tags) && j.tags.includes('متشابهات')) ||
        (meta && ((meta.weakSurahs && meta.weakSurahs.length) || (meta.weakPages && meta.weakPages.length))) ||
        (j.note && j.note.includes('متشابه'));
    }
    return j.track === state.mapFilter;
  });

  const phases = [];
  filtered.forEach((j) => {
    let group = phases.find((p) => p.name === j.phase);
    if (!group) { group = { name: j.phase, items: [] }; phases.push(group); }
    group.items.push(j);
  });

  const curRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
  let html = '';
  phases.forEach((ph) => {
    const phDone = ph.items.filter((j) => j.donePages >= j.totalPages - 0.01).length;
    html += `<div class="phase-header"><h3>${ph.name}</h3><span>${phDone} / ${ph.items.length} مكتمل</span></div>`;
    ph.items.forEach((j) => {
      const pct = Math.min(100, Math.round((j.donePages / j.totalPages) * 100));
      const completed = j.donePages >= j.totalPages - 0.01;
      const isActive = curRev && curRev.num === j.num;
      const expanded = !!state.expandedJuz[j.num];
      const isMut = Array.isArray(j.tags) && j.tags.includes('متشابهات');
      const fillClass = completed ? 'bar-fill-success' : (j.track === 'new' ? 'bar-fill-info' : 'bar-fill-gold');

      html += `
        <div class="juz-card ${completed ? 'completed' : ''} ${isActive && !completed ? 'active-juz' : ''}">
          <div class="juz-top">
            <div>
              <div class="juz-title">
                <span>${j.title}</span>
                <span class="tag ${j.track === 'new' ? 'tag-info' : 'tag-gold'}">${j.track === 'new' ? 'جديد' : 'مراجعة'}</span>
                ${isMut ? '<span class="tag tag-warn">متشابهات</span>' : ''}
                ${completed ? '<span class="tag tag-success">✓ في صندوق التثبيت</span>' : (isActive ? '<span class="tag tag-gold">النشط</span>' : '')}
              </div>
              <div class="juz-sub">${j.range}</div>
            </div>
            <div style="text-align:left; flex-shrink:0;">
              <strong style="color:${completed ? 'var(--success)' : 'var(--accent-hi)'}; font-size:0.94rem;">${formatNum(j.donePages)} / ${j.totalPages}</strong>
              <div style="font-size:0.76rem; color:var(--text-muted);">${pct}%</div>
            </div>
          </div>
          <div class="bar-track"><div class="${fillClass}" style="width:${pct}%"></div></div>
          <div class="juz-controls">
            <button type="button" class="btn btn-ghost btn-sm" onclick="adjustJuzPages(${j.num}, -1)">-١</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="adjustJuzPages(${j.num}, 0.5)">+٠.٥</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="adjustJuzPages(${j.num}, 1)">+١ وجه</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="adjustJuzPages(${j.num}, 3)">+٣</button>
            ${!completed ? `<button type="button" class="btn btn-success btn-sm" onclick="completeJuz(${j.num})">إتمام ✓</button>` : `<button type="button" class="btn btn-ghost btn-sm" onclick="resetJuz(${j.num})">إعادة فتح</button>`}
            ${!completed && !isActive ? `<button type="button" class="btn btn-gold btn-sm" onclick="setActiveRevJuz(${j.num})">ابدأ به الآن</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" onclick="toggleJuzMutTag(${j.num})">${isMut ? 'إزالة المتشابهات' : '+ متشابهات'}</button>
            ${j.surahs && j.surahs.length > 0 ? `<button type="button" class="btn btn-ghost btn-sm" onclick="toggleExpandJuz(${j.num})">${expanded ? 'السور ▲' : `السور (${j.surahs.length}) ▼`}</button>` : ''}
            <button type="button" class="btn btn-ghost btn-sm" onclick="flipJuzTrack(${j.num})">نقل لـ ${j.track === 'new' ? 'المراجعة' : 'الجديد'}</button>
          </div>
          ${j.surahs && expanded ? `<div class="surah-list">${j.surahs.map((s, idx) => `<button type="button" class="surah-chip ${s.done ? 'done' : ''}" onclick="toggleSurah(${j.num}, ${idx})"><span>${s.done ? '✓' : '○'} ${escapeHtml(s.name)}</span><small>${formatNum(s.pages)}</small></button>`).join('')}</div>` : ''}
          <div style="margin-top:8px;"><input type="text" value="${escapeAttr(j.note || '')}" placeholder="ملاحظة أو متشابهات..." onchange="updateJuzNote(${j.num}, this.value)" style="padding:8px 10px; font-size:0.82rem;" /></div>
        </div>`;
    });
  });
  document.getElementById('juzMapContainer').innerHTML = html || '<div class="empty-state">لا توجد أجزاء مطابقة لهذا الفلتر حالياً.</div>';
}

function toggleJuzMutTag(juzNum) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (!j) return;
  j.tags = Array.isArray(j.tags) ? j.tags : [];
  if (j.tags.includes('متشابهات')) j.tags = j.tags.filter((t) => t !== 'متشابهات');
  else j.tags.push('متشابهات');
  saveState(); renderAll();
}

function flipJuzTrack(juzNum) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (!j) return;
  j.track = j.track === 'new' ? 'revision' : 'new';
  j.phase = j.track === 'new' ? 'مسار الحفظ الجديد' : 'مسار المراجعة';
  if (j.surahs) j.surahs.forEach((s) => { s.track = j.track; });
  syncPlanAndScheduleLive(); saveState(); renderAll();
}

function adjustJuzPages(juzNum, delta) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (!j) return;
  const surahDonePages = (j.surahs || []).reduce((sum, s) => sum + (s.done ? Number(s.pages || 0) : 0), 0);
  const floorLogged = -(Number(j.basePages || 0) + surahDonePages);
  const ceilLogged = j.totalPages - (Number(j.basePages || 0) + surahDonePages);
  j.loggedPages = Math.max(floorLogged, Math.min(ceilLogged, Number(((j.loggedPages || 0) + delta).toFixed(2))));
  recomputeJuzProgress(j);
  if (delta > 0) touchStreak();
  syncSolidBoxMembership(j); syncPlanAndScheduleLive(); saveState(); renderAll();
}

function completeJuz(juzNum) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (!j) return;
  j.loggedPages = Math.max(0, Number(j.loggedPages || 0));
  if (j.surahs) j.surahs.forEach((s) => { s.done = true; });
  recomputeJuzProgress(j); touchStreak(); syncSolidBoxMembership(j); syncPlanAndScheduleLive(); saveState(); renderAll();
}

function resetJuz(juzNum) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (!j) return;
  j.loggedPages = 0; j.basePages = 0;
  if (j.surahs) j.surahs.forEach((s) => { s.done = false; });
  recomputeJuzProgress(j); syncSolidBoxMembership(j); syncPlanAndScheduleLive(); saveState(); renderAll();
}

function toggleSurah(juzNum, idx) {
  const j = state.juzList.find((x) => x.num === juzNum);
  if (!j || !j.surahs || !j.surahs[idx]) return;
  const s = j.surahs[idx];
  if (!s.done && s.pages > 5) {
    if (!confirm(`سورة ${s.name} تبلغ ${formatNum(s.pages)} وجهاً في هذا الجزء — هل أتممتها بالكامل فعلاً؟`)) return;
  }
  s.done = !s.done;
  recomputeJuzProgress(j);
  if (s.done) touchStreak();
  syncSolidBoxMembership(j); syncPlanAndScheduleLive(); saveState(); renderAll();
}

function toggleExpandJuz(juzNum) { state.expandedJuz[juzNum] = !state.expandedJuz[juzNum]; saveState(); renderMap(); }
function updateJuzNote(juzNum, val) { const j = state.juzList.find((x) => x.num === juzNum); if (j) { j.note = val; saveState(); } }

function quickAddRevPage() {
  const curRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
  if (!curRev) { showToast('ما شاء الله! جميع أجزاء المراجعة مكتملة في صندوق التثبيت'); return; }
  adjustJuzPages(curRev.num, 1);
  if (curRev.donePages < curRev.totalPages - 0.01) showToast(`+١ وجه في ${curRev.title} (${formatNum(curRev.donePages)}/${curRev.totalPages})`);
}

