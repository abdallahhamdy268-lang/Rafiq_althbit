/**
 * core/notifications.js — v18.0 Smart Priority & Offline Notification Adapter
 * Hybrid architecture:
 *  - On Android APK / Capacitor: schedules true OS-level offline LocalNotifications (fires even if app is closed)
 *  - On Web / PWA: schedules offline Service Worker + Web Notifications with priority queue & natural time jitter
 */
(function (root) {
  'use strict';

  const Engine = root.OasisEngine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const SENT_LOG_KEY = 'rafiq_notif_sent_v18';

  let activeTimers = [];

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  // Deterministic natural jitter (-18..+22 mins) so notifications feel human, not robotic
  function getDailyJitterMinutes(dateKey, slotKey) {
    const h = hashString(`${dateKey}:${slotKey}`);
    return (h % 41) - 18;
  }

  function formatHourMin(totalMins) {
    const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMins)));
    const h24 = Math.floor(clamped / 60);
    const m = clamped % 60;
    const suffix = h24 < 12 ? 'ص' : 'م';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  function getSentLog() {
    try {
      return JSON.parse(localStorage.getItem(SENT_LOG_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  function markSent(dateKey, slotId) {
    try {
      const log = getSentLog();
      if (!log[dateKey]) log[dateKey] = {};
      log[dateKey][slotId] = true;
      // Keep only last 3 days
      const keys = Object.keys(log).sort();
      while (keys.length > 3) delete log[keys.shift()];
      localStorage.setItem(SENT_LOG_KEY, JSON.stringify(log));
    } catch (_) {}
  }

  function wasSent(dateKey, slotId) {
    const log = getSentLog();
    return Boolean(log[dateKey] && log[dateKey][slotId]);
  }

  /**
   * Builds today's smart priority-ordered notification queue:
   *  1. Morning wake-up: Habits FIRST ("عاداتك سر حياتك") so the user starts the day aligned with their goals.
   *  2. Midday & Evening: Ordered strictly by real importance (Sheikh Day > Urgent Restoration > Hifz > Review > Reading).
   *  3. Completed tasks & Rest Days are automatically suppressed (zero guilt, zero spam).
   */
  function buildSmartNotificationPlan(state, dateInput) {
    if (!state || !Engine) return { suppressed: true, reason: 'لا توجد خطة مفعّلة بعد', items: [] };
    const now = dateInput instanceof Date ? dateInput : new Date();
    const dateKey = Engine.getLocalDateKey(now);
    const profile = state.profile || {};
    const cfg = profile.notifications || { enabled: false, wakeHour: 8, quietStartHour: 22 };
    const wakeHour = Math.max(5, Math.min(11, Number(cfg.wakeHour) || 8));
    const quietStart = Math.max(20, Math.min(23, Number(cfg.quietStartHour) || 22));

    // Pause Mode or Rest Day -> zero-guilt silence
    if (state.pauseMode && state.pauseMode.active) {
      return { suppressed: true, reason: 'وضع الإجازة مفعّل — الإشعارات متوقفة بهدوء', items: [] };
    }
    const daily = Engine.generateDailyMission ? Engine.generateDailyMission(state, dateKey) : null;
    const weekly = profile.weeklySchedule || {};
    const dayRole = (daily && (daily.dayRole || daily.todayType)) || weekly[now.getDay()] || 'hifz_review';
    if (dayRole === 'rest' || (daily && daily.isRestDay)) {
      return { suppressed: true, reason: 'اليوم يوم راحة في جدولك — لا إشعارات مزعجة اليوم 🌿', items: [] };
    }

    const items = [];

    // --- SLOT 1 (MORNING WAKE-UP): ALWAYS HABITS FIRST ---
    const autoHabits = Engine.getAutoPlanHabits ? Engine.getAutoPlanHabits(state, dateKey) : [];
    const customHabits = ((state.habits && state.habits.items) || []).filter((h) =>
      Engine.isHabitScheduledOn ? Engine.isHabitScheduledOn(h, dateKey) : true
    );
    const doneCustomMap = (state.habits && state.habits.logs && state.habits.logs[dateKey]) || {};
    const hasPendingHabits =
      autoHabits.some((a) => !a.done) ||
      customHabits.some((h) => !doneCustomMap[h.id]);

    if (hasPendingHabits) {
      const mMins = wakeHour * 60 + 15 + getDailyJitterMinutes(dateKey, 'morning_habits');
      items.push({
        id: 'morning_habits',
        priority: 1,
        priorityLabel: 'الأولوية ١ • بداية اليوم',
        title: 'عاداتك سر حياتك ✦',
        body: 'صباح البركة! افتح جدول عاداتك وتذكّر أهدافك الصغيرة لهذا اليوم.',
        minuteOfDay: mMins,
        timeLabel: formatHourMin(mMins),
        targetMode: 'habits',
        targetTab: 'mission'
      });
    }

    // --- DYNAMIC IMPORTANCE QUEUE FOR REMAINING UNFINISHED TASKS ---
    const allTasks = (daily && Array.isArray(daily.tasks)) ? daily.tasks : [];
    const pendingHifz = allTasks.find((t) => t.type === 'new' && !t.completed);
    const pendingReviews = allTasks.filter((t) => t.type !== 'new' && !t.completed);
    const candidates = [];

    // Priority A: Sheikh day preparation
    if (daily && (daily.sheikhStatus === 'today' || dayRole === 'sheikh') && (pendingHifz || pendingReviews.length > 0)) {
      candidates.push({
        id: 'sheikh_prep',
        weight: 100,
        priorityLabel: 'أولوية قصوى • يوم الشيخ',
        title: 'استعد لحلقة الشيخ اليوم ✦',
        body: 'راجع وردك سريعاً قبل التسميع لتدخل الحلقة بقلب مطمئن وثابت.',
        targetMode: 'hifz',
        targetTab: 'mission'
      });
    }

    // Priority B: Urgent Restoration Review (ruined/fading Juz or restoration review)
    const urgentRev = pendingReviews.find((t) => t.type === 'revive' || (t.health != null && t.health < 55) || (t.zoneLabel && t.zoneLabel.includes('ترميم')));
    if (urgentRev) {
      candidates.push({
        id: 'urgent_review',
        weight: 90,
        priorityLabel: 'أولوية عالية • ترميم وتثبيت',
        title: 'متنساش المراجعة 🌿',
        body: `جزيرتك (${urgentRev.surahName || 'ورد الترميم'}) تنتظر الريّ اليوم — دقائق هادئة تثبّت محفوظك.`,
        targetMode: 'hifz',
        targetTab: 'mission'
      });
    }

    // Priority C: Unfinished Hifz task
    if (pendingHifz) {
      candidates.push({
        id: 'daily_hifz',
        weight: 80,
        priorityLabel: 'أولوية أساسية • حفظ جديد',
        title: 'عليك حفظ اليوم 📖',
        body: `وردك الجديد (${pendingHifz.surahName || 'الحفظ اليومي'}) جاهز — خطوة يسيرة اليوم تصنع فرقاً كبيراً.`,
        targetMode: 'hifz',
        targetTab: 'mission'
      });
    }

    // Priority D: Regular Review (if no urgent review already added)
    if (!urgentRev && pendingReviews.length > 0) {
      const firstRev = pendingReviews[0];
      candidates.push({
        id: 'regular_review',
        weight: 70,
        priorityLabel: 'أولوية مهمة • تثبيت المحفوظ',
        title: 'متنساش المراجعة ✦',
        body: `حزمة المراجعة (${firstRev.surahName || 'ورد المراجعة'}) بانتظارك — التثبيت سرّ البقاء.`,
        targetMode: 'hifz',
        targetTab: 'mission'
      });
    }

    // Priority E: Reading Ward (if enabled & not logged today)
    const readDone = Boolean(state.reading && state.reading.logs && state.reading.logs[dateKey]);
    if (state.reading && state.reading.enabled && !readDone) {
      candidates.push({
        id: 'daily_reading',
        weight: 55,
        priorityLabel: 'أولوية مسائية • ورد التلاوة',
        title: 'ورد التلاوة اليومي 🌙',
        body: 'دقائق هادئة مع صفحاتك اليومية من المصحف تنوّر يومك.',
        targetMode: 'reading',
        targetTab: 'mission'
      });
    }

    candidates.sort((a, b) => b.weight - a.weight);

    // Pick top 2 remaining importance-ordered notifications across Afternoon & Evening natural windows
    const slotAnchors = [
      Math.min((quietStart - 4) * 60, (wakeHour + 5) * 60 + 20), // Midday / Afternoon (~1:30–2:00 PM)
      Math.min((quietStart - 1) * 60 - 20, (wakeHour + 10) * 60 + 30) // Evening (~6:30–8:30 PM)
    ];

    candidates.slice(0, 2).forEach((cand, idx) => {
      const jitter = getDailyJitterMinutes(dateKey, cand.id);
      const mins = Math.min(quietStart * 60 - 15, Math.max((wakeHour + 2) * 60, slotAnchors[idx] + jitter));
      items.push({
        id: cand.id,
        priority: idx + 2,
        priorityLabel: cand.priorityLabel,
        title: cand.title,
        body: cand.body,
        minuteOfDay: mins,
        timeLabel: formatHourMin(mins),
        targetMode: cand.targetMode,
        targetTab: cand.targetTab
      });
    });

    items.sort((a, b) => a.minuteOfDay - b.minuteOfDay);

    return {
      suppressed: items.length === 0,
      reason: items.length === 0 ? 'أنجزت كل أورادك وعاداتك اليوم — بوركت همّتك ✦' : '',
      dateKey,
      items
    };
  }

  function isCapacitorLocalAvailable() {
    return Boolean(
      typeof window !== 'undefined' &&
      window.Capacitor &&
      window.Capacitor.Plugins &&
      window.Capacitor.Plugins.LocalNotifications
    );
  }

  function getPermissionStatus() {
    if (isCapacitorLocalAvailable()) return 'native';
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission; // 'default' | 'granted' | 'denied'
  }

  async function requestPermission() {
    if (isCapacitorLocalAvailable()) {
      try {
        const res = await window.Capacitor.Plugins.LocalNotifications.requestPermissions();
        return res && res.display === 'granted' ? 'granted' : 'denied';
      } catch (_) {
        return 'denied';
      }
    }
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    try {
      return await Notification.requestPermission();
    } catch (_) {
      return 'denied';
    }
  }

  async function dispatchWebNotification(item) {
    const payload = {
      body: item.body,
      dir: 'rtl',
      lang: 'ar',
      tag: `rafiq-${item.id}`,
      renotify: true,
      data: { targetMode: item.targetMode || 'hifz', targetTab: item.targetTab || 'mission' }
    };
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(item.title, payload);
          return true;
        }
      }
    } catch (_) {}
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const n = new Notification(item.title, payload);
        n.onclick = () => {
          try { window.focus(); } catch (_) {}
          window.dispatchEvent(new CustomEvent('rafiq:notif-open', { detail: payload.data }));
          n.close();
        };
        return true;
      }
    } catch (_) {}
    return false;
  }

  function clearWebTimers() {
    activeTimers.forEach((t) => clearTimeout(t));
    activeTimers = [];
  }

  async function syncSchedule(state) {
    clearWebTimers();
    const cfg = state && state.profile && state.profile.notifications;
    if (!cfg || !cfg.enabled) {
      if (isCapacitorLocalAvailable()) {
        try {
          await window.Capacitor.Plugins.LocalNotifications.cancel({
            notifications: [{ id: 1801 }, { id: 1802 }, { id: 1803 }]
          });
        } catch (_) {}
      }
      return { scheduled: 0, mode: 'off' };
    }

    const now = new Date();
    const plan = buildSmartNotificationPlan(state, now);
    if (plan.suppressed || !plan.items.length) {
      return { scheduled: 0, mode: 'suppressed', reason: plan.reason };
    }

    const nowMins = now.getHours() * 60 + now.getMinutes();

    // Path 1: Native Android / Capacitor OS-Level Offline Alarms
    if (isCapacitorLocalAvailable()) {
      try {
        const LocalNotifications = window.Capacitor.Plugins.LocalNotifications;
        await LocalNotifications.cancel({
          notifications: [{ id: 1801 }, { id: 1802 }, { id: 1803 }]
        });
        const upcoming = plan.items
          .map((item, idx) => {
            const fireAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(item.minuteOfDay / 60), item.minuteOfDay % 60, 0);
            if (fireAt.getTime() <= now.getTime() + 15000) return null;
            return {
              id: 1801 + idx,
              title: item.title,
              body: item.body,
              schedule: { at: fireAt, allowWhileIdle: true },
              extra: { targetMode: item.targetMode, targetTab: item.targetTab }
            };
          })
          .filter(Boolean);
        if (upcoming.length) {
          await LocalNotifications.schedule({ notifications: upcoming });
        }
        return { scheduled: upcoming.length, mode: 'capacitor_native' };
      } catch (_) {}
    }

    // Path 2: Offline Web / PWA Service Worker Timers
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return { scheduled: 0, mode: 'permission_needed' };
    }

    let scheduled = 0;
    plan.items.forEach((item) => {
      if (wasSent(plan.dateKey, item.id)) return;
      const diffMins = item.minuteOfDay - nowMins;
      if (diffMins > 0) {
        const delayMs = diffMins * 60 * 1000;
        const tid = setTimeout(() => {
          if (!wasSent(plan.dateKey, item.id)) {
            markSent(plan.dateKey, item.id);
            dispatchWebNotification(item);
          }
        }, delayMs);
        activeTimers.push(tid);
        scheduled += 1;
      }
    });

    return { scheduled, mode: 'pwa_web' };
  }

  async function sendTestNotification(state) {
    const plan = buildSmartNotificationPlan(state, new Date());
    const sample = (plan.items && plan.items[0]) || {
      id: 'test_sample',
      title: 'عاداتك سر حياتك ✦',
      body: 'تذكير تجريبي من رفيق التثبيت — خطوة صغيرة كل يوم تصنع أثراً عظيماً.',
      targetMode: 'habits',
      targetTab: 'mission'
    };
    const delivered = await dispatchWebNotification(sample);
    return { delivered, item: sample };
  }

  const OasisNotifications = {
    buildSmartNotificationPlan,
    getPermissionStatus,
    requestPermission,
    syncSchedule,
    sendTestNotification,
    isCapacitorLocalAvailable
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = OasisNotifications;
  } else {
    root.OasisNotifications = OasisNotifications;
  }
})(typeof window !== 'undefined' ? window : globalThis);
