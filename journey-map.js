/**
 * world/journey-map.js — v10.0 Winding "Journey to the Khatmah" + Hero 3D Island Showcase
 * Uses bespoke studio-grade 3D isometric floating island artworks (zero primitive cubes!).
 * - Winding S-curve glowing path connecting all 30 stations in the user's memorization direction
 * - Every path segment & station displays unmistakable state badges:
 *   متقن ✦ | شتلة | قيد التعمير | يحتاج ريّ | ترميم | بكر
 * - Instant toggle to Hero Floating Island Close-Up with 8-stage growth bar
 * - Gentle floating golden light motes canvas for calm Sabr.Ai atmosphere
 */
(function (root) {
  'use strict';

  const ART_MAP = {
    virgin: 'assets/island-virgin.webp',
    seedling: 'assets/island-seedling.webp',
    oasis: 'assets/island-oasis.webp',
    village: 'assets/island-village.webp',
    building: 'assets/island-oasis.webp',
    near_mastered: 'assets/island-mastered.webp',
    mastered: 'assets/island-mastered.webp',
    fading: 'assets/island-restore.webp',
    ruined: 'assets/island-restore.webp'
  };

  function getProgressiveStage(status, pct) {
    const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
    if (status === 'ruined' || status === 'fading') {
      return { art: ART_MAP.ruined, stageKey: 'restore', tier: 0, label: status === 'ruined' ? 'ترميم / إعادة بناء' : 'يحتاج ريّ' };
    }
    if (status === 'mastered' || p >= 100) {
      return { art: ART_MAP.mastered, stageKey: 'mastered', tier: 5, label: 'متقن ✦' };
    }
    if (status === 'virgin' || p === 0) {
      return { art: ART_MAP.virgin, stageKey: 'virgin', tier: 0, label: 'بكر' };
    }
    if (p < 20) {
      return { art: ART_MAP.seedling, stageKey: 'seedling', tier: 1, label: 'بذرة وبداية' };
    }
    if (p < 45) {
      return { art: ART_MAP.oasis, stageKey: 'oasis', tier: 2, label: 'واحة ناشئة' };
    }
    if (p < 75) {
      return { art: ART_MAP.village, stageKey: 'village', tier: 3, label: 'عمران وبناء' };
    }
    return { art: ART_MAP.near_mastered, stageKey: 'near_mastered', tier: 4, label: 'قبيل التمام' };
  }

  const SEASON_ART = {
    lantern: 'assets/season-lantern.webp',
    crescent: 'assets/season-crescent.webp',
    eid: 'assets/season-eid.webp'
  };

  const DIAMOND_STAR_SVG = '<svg viewBox="0 0 24 24" class="aura-star-svg" aria-hidden="true"><path fill="currentColor" d="M12 1.5C12.9 7.8 16.2 11.1 22.5 12C16.2 12.9 12.9 16.2 12 22.5C11.1 16.2 7.8 12.9 1.5 12C7.8 11.1 11.1 7.8 12 1.5Z"/></svg>';

  const STATUS_META = {
    mastered: { label: 'متقن ✦', cls: 'st-mastered', stroke: '#f6d586', dash: '' },
    seedling: { label: 'شتلة', cls: 'st-seedling', stroke: '#2dd4bf', dash: '' },
    building: { label: 'قيد التعمير', cls: 'st-building', stroke: '#14b8a6', dash: '' },
    fading: { label: 'يحتاج ريّ', cls: 'st-fading', stroke: '#fbbf24', dash: '8 6' },
    ruined: { label: 'ترميم / إعادة بناء', cls: 'st-ruined', stroke: '#f87171', dash: '6 6' },
    virgin: { label: 'بكر', cls: 'st-virgin', stroke: 'rgba(235, 198, 118, 0.28)', dash: '4 8' }
  };

  function getIslandArt(status, pct) {
    if (typeof pct === 'number') return getProgressiveStage(status, pct).art;
    return ART_MAP[status] || ART_MAP.virgin;
  }

  function startAmbientMotes(canvas) {
    if (!canvas) return () => {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    let raf = 0;
    const motes = Array.from({ length: 38 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.00025,
      vy: -0.00025 - Math.random() * 0.00035,
      a: 0.25 + Math.random() * 0.55
    }));

    function resize() {
      canvas.width = canvas.clientWidth || 600;
      canvas.height = canvas.clientHeight || 500;
    }
    resize();
    window.addEventListener('resize', resize);

    function tick() {
      raf = requestAnimationFrame(tick);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.x += m.vx;
        m.y += m.vy;
        if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        if (m.x < -0.02) m.x = 1.02;
        if (m.x > 1.02) m.x = -0.02;
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(246, 213, 134, ${m.a})`;
        ctx.fill();
      }
    }
    tick();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }

  function renderWindingJourney(host, cities, activeJuz, selectedJuz, direction, onSelectCity, opts) {
    if (!host) return;
    const ordered = (cities || []).slice().sort((a, b) =>
      direction === 'from_nas' ? b.juz - a.juz : a.juz - b.juz
    );

    const stepY = 136;
    const padTop = 88;
    const totalH = padTop + ordered.length * stepY + 80;
    const W = 720;

    // Gentle S-curve X coordinates across 720px virtual coordinate space
    const pts = ordered.map((c, idx) => {
      const wave = Math.sin(idx * 0.85) * 0.23; // -0.31..+0.31 of width
      const xPct = 50 + wave * 100;
      const xPx = (xPct / 100) * W;
      const yPx = padTop + idx * stepY;
      return { city: c, idx, xPct, xPx, yPx };
    });

    // Build state-colored curved SVG segments between consecutive stations!
    let svgSegments = '';
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const st = a.city.state || a.city.status || 'virgin';
      const meta = STATUS_META[st] || STATUS_META.virgin;
      const midY = (a.yPx + b.yPx) / 2;
      const d = `M ${a.xPx.toFixed(1)} ${a.yPx.toFixed(1)} C ${a.xPx.toFixed(1)} ${midY.toFixed(1)}, ${b.xPx.toFixed(1)} ${midY.toFixed(1)}, ${b.xPx.toFixed(1)} ${b.yPx.toFixed(1)}`;
      svgSegments += `<path d="${d}" fill="none" stroke="${meta.stroke}" stroke-width="${st === 'mastered' ? 5 : 3.5}" stroke-linecap="round" ${meta.dash ? `stroke-dasharray="${meta.dash}"` : ''} opacity="0.88" />`;
    }

    const nodesHtml = pts.map(({ city, xPct, yPx }) => {
      const st = city.state || city.status || 'virgin';
      const meta = STATUS_META[st] || STATUS_META.virgin;
      const isFocus = city.juz === selectedJuz || city.juz === activeJuz;
      const mScore = Math.max(0, Math.min(100, Math.round(city.masteryScore || 0)));
      const prog = getProgressiveStage(st, mScore);
      const art = prog.art;
      const shortName = city.title || city.cityName || '';
      const indStyle = (opts && opts.indicatorStyle) || 'stars';
      const activeJuzSet = opts && opts.activeMissionJuzSet;
      const celebratedJuz = opts && opts.recentlyCelebratedJuz;
      const ringR = 47;
      const ringC = 2 * Math.PI * ringR;
      const ringOff = ringC - (mScore / 100) * ringC;

      // Health stars ONLY during active restoration (ruined/fading), active building (>=20% threshold), or brief 5.5s celebration!
      const isRestoring = (st === 'ruined' || st === 'fading');
      const isActiveBuild = Boolean(activeJuzSet && activeJuzSet.has(city.juz)) && mScore >= 20 && st !== 'mastered';
      const isCelebrating = celebratedJuz === city.juz;
      let starClass = '';
      let starCount = 0;
      if (isCelebrating) {
        starClass = 'is-gold is-celebrating';
        starCount = 8;
      } else if (isRestoring) {
        starClass = 'is-health';
        starCount = mScore >= 50 ? 6 : 4;
      } else if (isActiveBuild) {
        starClass = 'is-health';
        starCount = mScore >= 75 ? 7 : (mScore >= 45 ? 5 : 3);
      }

      const intensity = (mScore / 100).toFixed(2);
      let indicatorHtml = '';
      if (indStyle === 'stars' && starCount > 0) {
        indicatorHtml = `<div class="motion-stars-fx ${starClass}" style="--juz-intensity:${intensity};" aria-hidden="true">${
          Array.from({ length: starCount }, (_, idx) => `<span class="m-star ms-${idx + 1}">${DIAMOND_STAR_SVG}</span>`).join('')
        }</div>`;
      } else if (indStyle === 'ring') {
        indicatorHtml = `<svg class="station-progress-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="spr-bg" cx="50" cy="50" r="${ringR}"></circle>
          <circle class="spr-fg" cx="50" cy="50" r="${ringR}" stroke="${meta.stroke}" stroke-dasharray="${ringC.toFixed(1)}" stroke-dashoffset="${ringOff.toFixed(1)}"></circle>
        </svg>`;
      } else if (indStyle === 'bar') {
        indicatorHtml = `<div class="station-mini-bar"><div class="smb-fill" style="width:${mScore}%;background:${meta.stroke};"></div></div>`;
      }

      const labelText = (opts && opts.isReading)
        ? (st === 'mastered' ? 'مقروء ✦' : mScore > 0 ? `${prog.label} ${mScore}%` : 'لم يُقرأ')
        : `${prog.label}${mScore > 0 ? ` ${mScore}%` : ''}`;

      return `
        <button type="button" class="station-node ${isFocus ? 'is-active' : ''}" data-ind="${indStyle}" data-stage="${prog.stageKey}" data-station-juz="${city.juz}" style="left:${xPct.toFixed(1)}%; top:${yPx}px; --juz-intensity:${intensity};">
          <div class="station-art-wrap">
            ${indStyle === 'ring' ? indicatorHtml : ''}
            <img class="island-img" src="${art}" alt="جزيرة الجزء ${city.juz}" loading="lazy">
            ${indStyle === 'stars' ? indicatorHtml : ''}
            ${indStyle === 'bar' ? indicatorHtml : ''}
          </div>
          <div class="station-pill">
            <span>الجزء ${city.juz}${shortName ? ` • ${shortName}` : ''}</span>
            <span class="station-status-tag ${meta.cls}">${labelText}</span>
          </div>
        </button>
      `;
    }).join('');

    const prevScrollTop = host.scrollTop;
    const hadRendered = host.dataset.jmRendered === '1';
    host.innerHTML = `
      <div class="journey-canvas" style="height:${totalH}px;">
        <svg class="journey-svg-path" viewBox="0 0 ${W} ${totalH}" preserveAspectRatio="none">
          ${svgSegments}
        </svg>
        ${nodesHtml}
      </div>
    `;

    host.querySelectorAll('[data-station-juz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (onSelectCity) onSelectCity(Number(btn.getAttribute('data-station-juz')));
      });
    });
    if (hadRendered) {
      host.scrollTop = prevScrollTop;
    } else {
      host.dataset.jmRendered = '1';
    }
  }

  function renderHeroIsland(host, city, onBackToJourney, onStepJuz, onStartFocus, onMarkMastered, opts) {
    if (!host || !city) return;
    const st = city.state || city.status || 'virgin';
    const meta = STATUS_META[st] || STATUS_META.virgin;
    const covPct = Math.round(city.coveragePercent || 0);
    const mScore = Math.max(0, Math.min(100, Math.round(city.masteryScore || 0)));
    const isReading = Boolean(opts && opts.isReading);
    const filledSegs = st === 'virgin' ? 0 : Math.max(1, Math.min(8, Math.round((mScore / 100) * 8)));
    const heroLabel = isReading
      ? (st === 'mastered' ? 'مقروء ✦' : st === 'building' ? `يُقرأ الآن ${mScore}%` : 'لم يُقرأ')
      : meta.label;
    const heroSub = isReading
      ? `المرحلة ${filledSegs} من ٨ • تقدم القراءة في الجزء ${mScore}% (ص ${city.startPage || ''}–${city.endPage || ''})`
      : `المرحلة ${filledSegs} من ٨ • تغطية الحفظ ${covPct}% • الثبات الفعلي ${mScore}%`;

    host.innerHTML = `
      <div class="hero-diorama-wrap">
        <img class="island-img" src="${getIslandArt(st)}" alt="جزيرة الجزء ${city.juz}">
      </div>
      <div class="hero-meta-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
          <strong style="font-size:16px;">الجزء ${city.juz} — ${city.cityName || city.title || ''}</strong>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="station-status-tag ${meta.cls}">${heroLabel}</span>
            ${!isReading && st !== 'mastered' ? `<button type="button" class="done-badge" id="hero-mark-mastered" style="cursor:pointer;">✓ تحديد كمتقن ✦</button>` : ''}
          </div>
        </div>
        <div class="sheet-sub">${heroSub}</div>
        <div class="stage-bar">
          ${Array.from({ length: 8 }, (_, i) => `<div class="stage-seg ${i < filledSegs ? 'filled' : ''}"></div>`).join('')}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-secondary" id="hero-prev-juz" style="min-height:36px;padding:0 12px;">الجزء السابق</button>
            <button type="button" class="btn-secondary" id="hero-next-juz" style="min-height:36px;padding:0 12px;">التالي</button>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-secondary" id="hero-back-map" style="min-height:36px;padding:0 12px;">مسار الرحلة</button>
            <button type="button" class="btn-primary" id="hero-start-action" style="min-height:36px;padding:0 14px;">${isReading ? 'ابدأ جلسة القراءة' : (st === 'virgin' ? 'ابدأ حفظ الجزء' : 'ابدأ مراجعة وتعمير')}</button>
          </div>
        </div>
      </div>
    `;

    host.querySelector('#hero-prev-juz').addEventListener('click', () => onStepJuz(Math.max(1, city.juz - 1)));
    host.querySelector('#hero-next-juz').addEventListener('click', () => onStepJuz(Math.min(30, city.juz + 1)));
    host.querySelector('#hero-back-map').addEventListener('click', onBackToJourney);
    host.querySelector('#hero-start-action').addEventListener('click', () => onStartFocus(city.juz));
    const btnMaster = host.querySelector('#hero-mark-mastered');
    if (btnMaster && onMarkMastered) btnMaster.addEventListener('click', () => onMarkMastered(city.juz));
  }

  function renderSeasonOverlay(stageEl, seasonKey) {
    if (!stageEl) return;
    let layer = stageEl.querySelector('.season-3d-overlay');
    if (!seasonKey || seasonKey === 'none') {
      if (layer) layer.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'season-3d-overlay';
      layer.setAttribute('aria-hidden', 'true');
      stageEl.appendChild(layer);
    }
    if (layer.getAttribute('data-rendered-season') === seasonKey) return;
    layer.setAttribute('data-rendered-season', seasonKey);

    if (seasonKey === 'ramadan') {
      layer.innerHTML = `
        <img class="season-prop season-lantern sl-left" src="${SEASON_ART.lantern}" alt="">
        <img class="season-prop season-lantern sl-right" src="${SEASON_ART.lantern}" alt="">
        <img class="season-prop season-crescent" src="${SEASON_ART.crescent}" alt="">
      `;
    } else if (seasonKey === 'eid_fitr') {
      layer.innerHTML = `
        <img class="season-prop season-lantern sl-left eid-fitr-tint" src="${SEASON_ART.eid}" alt="">
        <img class="season-prop season-lantern sl-right eid-fitr-tint" src="${SEASON_ART.eid}" alt="">
        <img class="season-prop season-crescent" src="${SEASON_ART.crescent}" alt="">
      `;
    } else if (seasonKey === 'eid_adha') {
      layer.innerHTML = `
        <img class="season-prop season-lantern sl-left eid-adha-tint" src="${SEASON_ART.eid}" alt="">
        <img class="season-prop season-lantern sl-right eid-adha-tint" src="${SEASON_ART.eid}" alt="">
        <img class="season-prop season-crescent" src="${SEASON_ART.crescent}" alt="">
      `;
    } else if (seasonKey === 'dhul_hijjah') {
      layer.innerHTML = `
        <img class="season-prop season-crescent" src="${SEASON_ART.crescent}" alt="">
      `;
    }
  }

  root.OasisJourneyMap = {
    getIslandArt,
    STATUS_META,
    startAmbientMotes,
    renderWindingJourney,
    renderHeroIsland,
    renderSeasonOverlay
  };
})(typeof window !== 'undefined' ? window : globalThis);
