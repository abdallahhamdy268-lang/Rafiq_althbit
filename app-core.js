// ==========================================================================
// رفيق التثبيت v7.2 — app.js (الواجهة، صندوق التثبيت بالكرة الثلجية، المؤقت)
// يعتمد على: data.js + engine.js + storage.js
// ==========================================================================

const CUSTOM_CSS_VARS = [
  '--bg-deep', '--bg-grad-1', '--bg-grad-2', '--bg-card', '--bg-card-end',
  '--bg-card-2', '--bg-hero-start', '--bg-hero-end', '--bg-header', '--bg-nav',
  '--bg-input', '--bg-surface', '--bg-surface-strong', '--border-subtle',
  '--accent-hi', '--accent-mid', '--accent-deep', '--accent-grad',
  '--accent-soft', '--accent-border', '--accent-border-strong',
  '--btn-primary-text', '--text-main', '--text-muted', '--text-dim',
  '--ring-track', '--shadow-card'
];

// ================= COLOR & CONTRAST ENGINE =================
function hexToRgb(hex) {
  const clean = String(hex || '#00112B').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHex(r, g, b) {
  const clamp = (x) => Math.max(0, Math.min(255, Math.round(x)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function mixHex(hexA, hexB, weightA) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(a.r * w + b.r * (1 - w), a.g * w + b.g * (1 - w), a.b * w + b.b * (1 - w));
}

function rgbaStr(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function getContrastRatio(hex1, hex2) {
  const l1 = getLuminance(hex1);
  const l2 = getLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function clearCustomCssVars() {
  CUSTOM_CSS_VARS.forEach((v) => document.documentElement.style.removeProperty(v));
}

function applyCustomPalette(bgHex, accentHex) {
  const root = document.documentElement;
  const isDark = getLuminance(bgHex) < 0.36;
  let safeAccent = accentHex;
  if (getContrastRatio(bgHex, accentHex) < 3.0) {
    safeAccent = isDark ? mixHex('#FFFFFF', accentHex, 0.55) : mixHex('#000000', accentHex, 0.55);
  }
  const textMain = isDark ? '#F7F8FA' : '#141D26';
  const textMuted = mixHex(textMain, bgHex, isDark ? 0.74 : 0.72);
  const textDim = mixHex(textMain, bgHex, 0.58);
  const bgCard = isDark ? mixHex('#FFFFFF', bgHex, 0.065) : mixHex('#FFFFFF', bgHex, 0.78);
  const bgCardEnd = isDark ? mixHex('#FFFFFF', bgHex, 0.035) : mixHex('#FFFFFF', bgHex, 0.52);
  const bgCard2 = isDark ? mixHex('#FFFFFF', bgHex, 0.105) : mixHex('#000000', bgHex, 0.045);
  const bgHeroStart = isDark ? mixHex(safeAccent, bgHex, 0.14) : mixHex('#FFFFFF', bgHex, 0.84);
  const bgHeroEnd = isDark ? bgHex : mixHex(safeAccent, bgHex, 0.08);
  const bgInput = isDark ? mixHex('#000000', bgHex, 0.26) : '#FFFFFF';
  const accentHi = isDark ? mixHex('#FFFFFF', safeAccent, 0.22) : safeAccent;
  const accentMid = safeAccent;
  const accentDeep = mixHex('#000000', safeAccent, 0.22);
  const btnPrimaryText = getLuminance(safeAccent) > 0.34 ? '#0B1320' : '#FFFFFF';

  const vars = {
    '--bg-deep': bgHex,
    '--bg-grad-1': rgbaStr(safeAccent, isDark ? 0.13 : 0.09),
    '--bg-grad-2': rgbaStr(isDark ? '#FFFFFF' : safeAccent, 0.06),
    '--bg-card': bgCard, '--bg-card-end': bgCardEnd, '--bg-card-2': bgCard2,
    '--bg-hero-start': bgHeroStart, '--bg-hero-end': bgHeroEnd,
    '--bg-header': rgbaStr(bgHex, 0.94),
    '--bg-nav': rgbaStr(isDark ? mixHex('#000000', bgHex, 0.15) : bgCard, 0.97),
    '--bg-input': bgInput, '--bg-surface': rgbaStr(textMain, 0.045),
    '--bg-surface-strong': rgbaStr(isDark ? '#000000' : textMain, isDark ? 0.44 : 0.07),
    '--border-subtle': rgbaStr(textMain, 0.18),
    '--accent-hi': accentHi, '--accent-mid': accentMid, '--accent-deep': accentDeep,
    '--accent-grad': `linear-gradient(135deg, ${accentHi} 0%, ${accentMid} 55%, ${accentDeep} 100%)`,
    '--accent-soft': rgbaStr(safeAccent, isDark ? 0.15 : 0.11),
    '--accent-border': rgbaStr(safeAccent, isDark ? 0.30 : 0.24),
    '--accent-border-strong': rgbaStr(accentHi, 0.56),
    '--btn-primary-text': btnPrimaryText,
    '--text-main': textMain, '--text-muted': textMuted, '--text-dim': textDim,
    '--ring-track': rgbaStr(textMain, 0.12),
    '--shadow-card': isDark ? '0 10px 28px rgba(0, 0, 0, 0.45)' : '0 8px 22px rgba(0, 0, 0, 0.08)'
  };
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  const meta = document.getElementById('metaThemeColor');
  if (meta) meta.setAttribute('content', bgHex);
}

function triggerHaptic(kind = 'tap') {
  try {
    if (typeof state !== 'undefined' && state.profile && state.profile.haptics === false) return;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'gold' ? [16, 45, 22] : [12]);
    }
  } catch (e) {}
}

function getAmbientTimeSlot() {
  const h = new Date().getHours();
  if (h >= 4 && h < 7) return 'fajr';
  if (h >= 7 && h < 17) return 'day';
  return 'evening';
}

function applyUxPreferences() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const p = (typeof state !== 'undefined' && state.profile) ? state.profile : {};
  const scale = ['normal', 'large', 'xlarge'].includes(p.fontScale) ? p.fontScale : 'normal';
  document.documentElement.setAttribute('data-font-scale', scale);
  document.documentElement.setAttribute('data-calm-hints', p.calmHints ? 'true' : 'false');
  if (p.ambientTime) {
    document.documentElement.setAttribute('data-ambient-time', getAmbientTimeSlot());
  } else {
    document.documentElement.removeAttribute('data-ambient-time');
  }
}

function applyTheme(themeId, customColors) {
  if (themeId === 'custom') {
    const cc = customColors || state.profile.customColors || { bg: '#00112B', accent: '#D0A151' };
    document.documentElement.setAttribute('data-theme', 'custom');
    applyCustomPalette(cc.bg, cc.accent);
    applyUxPreferences();
    return;
  }
  clearCustomCssVars();
  const t = THEMES.find((x) => x.id === themeId) || THEMES[0];
  document.documentElement.setAttribute('data-theme', t.id);
  const meta = document.getElementById('metaThemeColor');
  if (meta) meta.setAttribute('content', t.meta);
  applyUxPreferences();
}

// ================= APP RUNTIME STATE =================
let corruptBackupKey = null;
let storageQuotaWarning = false;
let editingDayId = null;
let selectedRating = '';
let selectedSrRating = '';
let selectedWeakSurahs = [];
let selectedReviewedSurahs = [];
let expandedSolidJuzs = {};
let selectedWeakPages = [];
let srTarget = null; // { kind: 'old'|'new'|'passage'|'surah_solid', id, passageId?, title, overdueDays }
let surahSearchQuery = '';
let quickFocusSearch = '';
let newWirdFormOpen = false;
let obShowRevStartPicker = false;
let lastFocusBeforeModal = null;

let obDraft = {
  step: 1, isEditing: false, theme: 'royal',
  customColors: { bg: '#00112B', accent: '#D0A151' },
  level: 'intermediate', mode: 'from_nas',
  stopSurahNum: 78, stopSurahCompleted: false,
  beginnerDir: 'from_nas', khatimStart: 'from_baqarah',
  khatimSpecificJuz: [1, 2, 3], khatimCycleDays: 60,
  scatteredSurahs: [], scatteredContinue: 'org_nas',
  revStartMode: 'auto', revStartJuz: 30, stability: 'weak',
  dailyMin: 45, studyStyle: 'solo', maqraaDays: ['mon', 'thu'],
  pagesPerSession: 1, remEnabled: false
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (parseErr) {
        console.warn('Corrupt v7 JSON detected:', parseErr);
        const bk = `${STORAGE_KEY}_corrupt_${Date.now()}`;
        try { localStorage.setItem(bk, raw); } catch (e2) { console.warn(e2); }
        corruptBackupKey = bk;
        return getEmptyState();
      }
      return normalizeV7State(parsed);
    }
    const v6Raw = localStorage.getItem('rafiq_altathbit_v6');
    if (v6Raw) {
      const v6Parsed = JSON.parse(v6Raw);
      if (v6Parsed && v6Parsed.onboarded) {
        const migrated = migrateState(v6Parsed);
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated)); } catch (e3) { console.warn(e3); }
        return migrated;
      }
    }
  } catch (e) {
    console.warn('loadState error:', e);
  }
  return getEmptyState();
}

let state = loadState();

function saveState() {
  if (corruptBackupKey) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageQuotaWarning = false;
    const snaps = getAutoSnapshots();
    if (state.onboarded && (!snaps.length || snaps[0].date !== todayStr())) {
      saveAutoSnapshot(state, 'يومي');
    }
  } catch (e) {
    console.warn('saveState failed:', e);
    storageQuotaWarning = true;
    showToast('تعذّر الحفظ في ذاكرة المتصفح — يُنصح بتصدير نسخة احتياطية الآن');
    renderPriorityBanners();
  }
}

function syncPlanAndScheduleLive() {
  if (!state.onboarded || !state.juzList || state.juzList.length !== 30) return;
  const resolvedRev = resolveActiveRevJuz(state.juzList, state.activeRevJuzNum);
  state.activeRevJuzNum = resolvedRev ? resolvedRev.num : null;
  const resolvedNew = resolveActiveNewSurah(state.profile, state.juzList, state.activeNewSurahNum);
  state.activeNewSurahNum = resolvedNew ? resolvedNew.num : null;
  const hasLinkingItems = state.newLinkingGroups.some((g) => !g.archived && g.passages.length > 0);
  state.schedule = buildLiveSchedule(
    state.profile, state.juzList, state.activeRevJuzNum, state.activeNewSurahNum,
    state.schedule, { hasLinkingItems }
  );
}

// ================= THEMES UI =================
function setTheme(themeId) {
  state.profile.theme = themeId;
  obDraft.theme = themeId;
  applyTheme(themeId, state.onboarded ? state.profile.customColors : obDraft.customColors);
  if (state.onboarded) saveState();
  renderThemeGrids();
}

function updateCustomColor(field, value) {
  obDraft.customColors = { ...(obDraft.customColors || { bg: '#00112B', accent: '#D0A151' }), [field]: value };
  state.profile.customColors = { ...obDraft.customColors };
  state.profile.theme = 'custom';
  obDraft.theme = 'custom';
  applyTheme('custom', state.profile.customColors);
  if (state.onboarded) saveState();
  renderThemeGrids();
}

function renderThemeGrids() {
  const current = state.onboarded ? state.profile.theme : obDraft.theme;
  const cc = (state.onboarded ? state.profile.customColors : obDraft.customColors) || { bg: '#00112B', accent: '#D0A151' };
  const tilesHtml = THEMES.map((t) => `
    <button type="button" class="theme-tile ${current === t.id ? 'selected' : ''}" onclick="setTheme('${t.id}')">
      <div class="theme-swatches">${t.swatches.map((c) => `<span class="swatch" style="background:${c};"></span>`).join('')}</div>
      <strong style="display:block; font-size:0.82rem; color:var(--text-main);">${t.name}</strong>
      <small style="font-size:0.74rem; color:var(--text-muted);">${t.desc}</small>
    </button>
  `).join('') + `
    <button type="button" class="theme-tile ${current === 'custom' ? 'selected' : ''}" onclick="setTheme('custom')">
      <div class="theme-swatches"><span class="swatch" style="background:${cc.bg};"></span><span class="swatch" style="background:${cc.accent};"></span></div>
      <strong style="display:block; font-size:0.82rem; color:var(--text-main);">تخصيص حر</strong>
      <small style="font-size:0.74rem; color:var(--text-muted);">اختر ألوانك بتباين تلقائي</small>
    </button>`;
  const ratio = getContrastRatio(cc.bg, cc.accent);
  const customBoxHtml = current === 'custom' ? `
    <div class="custom-theme-box">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
        <strong style="font-size:0.84rem; color:var(--accent-hi);">إعدادات التخصيص الحر</strong>
        <span class="tag ${ratio >= 4.5 ? 'tag-success' : 'tag-gold'}">${ratio >= 4.5 ? `تباين مريح (${ratio.toFixed(1)}:1)` : 'تم ضبط تباين النصوص تلقائياً'}</span>
      </div>
      <div class="color-picker-row">
        <label class="color-input-wrap"><input type="color" value="${cc.bg}" oninput="updateCustomColor('bg', this.value)" /><div class="color-input-meta"><strong>لون الخلفية</strong><span>${cc.bg.toUpperCase()}</span></div></label>
        <label class="color-input-wrap"><input type="color" value="${cc.accent}" oninput="updateCustomColor('accent', this.value)" /><div class="color-input-meta"><strong>اللون الأساسي</strong><span>${cc.accent.toUpperCase()}</span></div></label>
      </div>
    </div>` : '';
  ['modal', 'settings'].forEach((prefix) => {
    const g = document.getElementById(prefix + 'ThemeGrid');
    const c = document.getElementById(prefix + 'CustomThemeContainer');
    if (g) g.innerHTML = tilesHtml;
    if (c) c.innerHTML = customBoxHtml;
  });
}

function openThemeModal() { renderThemeGrids(); openModal('themeModal'); }

