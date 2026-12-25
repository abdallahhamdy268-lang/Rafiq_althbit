/**
 * Rafiq Al-Tathbit v9.0 — Future-Proof Entitlements & Feature Flags
 * Clean separation between Free core experience and optional future Pro / Cloud modules.
 */
(function (root) {
  'use strict';

  const TIERS = {
    FREE: 'free',
    PRO: 'pro'
  };

  const FEATURES = {
    oasis_3d_world: { tier: TIERS.FREE, label: 'عالم الواحة الـ 3D الكامل (30 مدينة)' },
    four_core_moods: { tier: TIERS.FREE, label: '4 مودات جوية للواحة' },
    fsrs_lite_engine: { tier: TIERS.FREE, label: 'محرك التكرار المتباعد FSRS-lite' },
    page_doctor_timer: { tier: TIERS.FREE, label: 'مؤقت طبيب الصفحة المرن والساعة المفتوحة' },
    pause_mode: { tier: TIERS.FREE, label: 'وضع الإجازة وأيام العذر' },
    local_backup_import: { tier: TIERS.FREE, label: 'النسخ الاحتياطي واستيراد v8.2.0' },
    cloud_sync_realtime: { tier: TIERS.PRO, label: 'المزامنة السحابية التلقائية بين الأجهزة', comingSoon: true },
    extra_biomes_pack: { tier: TIERS.PRO, label: 'حزمة عوالم ومواسم 3D إضافية', comingSoon: true },
    audio_recitation_coach: { tier: TIERS.PRO, label: 'المدرب الصوتي وتتبع المتشابهات بالذكاء', comingSoon: true },
    deep_analytics_export: { tier: TIERS.PRO, label: 'تقارير إتقان تفصيلية للشيخ والحلقة', comingSoon: true }
  };

  function hasFeature(userTier, featureKey) {
    const def = FEATURES[featureKey];
    if (!def) return false;
    if (def.tier === TIERS.FREE) return true;
    return userTier === TIERS.PRO;
  }

  function listRoadmapFeatures() {
    return Object.keys(FEATURES)
      .filter((k) => FEATURES[k].tier === TIERS.PRO)
      .map((k) => Object.assign({ key: k }, FEATURES[k]));
  }

  const Entitlements = {
    TIERS,
    FEATURES,
    hasFeature,
    listRoadmapFeatures
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Entitlements;
  } else {
    root.Entitlements = Entitlements;
  }
})(typeof window !== 'undefined' ? window : globalThis);
