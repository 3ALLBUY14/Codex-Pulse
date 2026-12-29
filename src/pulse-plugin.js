// Codex Pulse — Main Orchestrator & Complete Shadow DOM Stylesheet
// Connects PixelStageController (48x56) + InlineOpticsController + PrismSurfaceController + WorkbenchEnhancerController + WorkbenchModalController.
(() => {
  'use strict';

  const PULSE_VERSION = '__PULSE_RELEASE_VERSION__';
  function bootPulsePlugin() {
    if (typeof window.__CODEX_PULSE_TEARDOWN__ === 'function') {
      try { window.__CODEX_PULSE_TEARDOWN__(); } catch {}
    }
    for (const id of [
      'codex-pulse-root', 'codex-pulse-backdrop', 'codex-pulse-host-theme', 'codex-pulse-custom-css',
      'pulse-inline-optics', 'pulse-composer-gitbar', 'codex-pulse-sidebar-entry',
      'codex-pulse-home-strip', 'codex-pulse-home-studio'
    ]) {
      document.querySelectorAll('#' + id).forEach(n => n.remove());
    }
    for (const attr of ['data-pulse-dock-open', 'data-pulse-meter', 'data-pulse-has-scene', 'data-pulse-theme', 'data-pulse-streaming']) {
      document.documentElement.removeAttribute(attr);
    }

    window.__CODEX_PULSE_VERSION__ = PULSE_VERSION;
    window.__CODEX_PULSE_MOUNTED__ = true;

    const PREF_KEY = 'codex-pulse.v2.settings';
    const PREF_TS_KEY = 'codex-pulse.v52.updatedAt';
    const { COMPANIONS, COMPANION_ORDER, ACCESSORIES, PET_TINTS, FX_LEVELS, BUBBLE_MODES, MAX_ACTIVE, resolveOutfit, computeMilestones, computeBondLevel, evaluateProgression, PixelStageController } = window.__CodexPulsePixelStage;
    const { InlineOpticsController, StatusDetailCard, CURRENCIES, localDateStr } = window.__CodexPulseOptics;
    const { PALETTES, LEGACY_THEME_MAP, LEGACY_RIM_MAP, LEGACY_WALL_MAP, ACCENT_PRESETS, CODE_FONTS, RIM_TONES, PRESET_GRADIENTS, AMBIENT_SCENES, READING_WIDTHS, SCENE_PRESETS, PrismSurfaceController, wallIds } = window.__CodexPulseSurface;
    const { WorkbenchEnhancerController } = window.__CodexPulseEnhancer;
    const { WorkbenchModalController, DEFAULT_QUICK_PROMPTS } = window.__CodexPulseWorkbench;

    const DEFAULTS = {
      theme: 'midnight',
      autoTheme: false,
      darkTheme: 'midnight',
      lightTheme: 'paper',
      accent: 'auto',
      chromaSync: true,
      radiusTier: 'soft',
      codeFont: 'default',
      ligatures: true,
      fontScale: 100,
      readingWidth: 'standard',
      focusMode: false,
      customCss: '',
      sidebarBeam: true,
      rimTone: 'auto',
      busyRim: true,
      pointerGlow: true,
      pointerGlowStrength: 50,
      drawerComfort: false,
      promptDirectSend: false,
      rimBrightness: 26,
      rimSpeed: 50,
      horizonGlow: false,
      homeMode: 'studio', // 'studio' | 'pill' | 'off'
      barMode: 'inline',  // 'inline' | 'floating'
      showInlineBar: true,
      showDockMetrics: true,
      rightDock: true,
      rightDockCollapsed: false,
      showTurnCard: true,
      sidebarBadges: true,
      groupDotsMotion: true,
      groupDotsStrength: 60,
      statusRingMotion: true,
      statusRingStrength: 60,
      showTaskOrb: true,
      floatPos: { x: -1, y: 12 },
      metrics: { speed: true, cache: true, reset: true, context: true, quota: true },
      dockMetrics: { reset: true, quota: true, context: true, cache: true },
      showGitBar: true,
      ctxGuard: true,
      cacheDropGuard: true,
      quotaWarnPct: 20,
      notifyDesktop: true,
      notifySound: true,
      tactileSound: false,
      codeFold: true,
      turnRail: true,
      selectionQuote: true,
      unreadBadge: true,
      queueAutoSend: false,
      sessionDraftGuard: true,
      turnFooterStats: true,
      contextMenu: true,
      tokenBasis: 'total',
      autoCompactThreshold: 0,
      limitBackgroundFps: false,
      backgroundFps: 30,
      fpsCap: 60,
      passiveQuotaOnly: false,
      communityForecast: false,
      dockFilesOpen: false,
      wallSlot: 1,
      themeWall: false,
      wallOrder: wallIds, wallChecks: [], wallRun: false, wallShuffle: false, wallSeconds: 30,
      wallVersions: {},
      wallLooks: {},
      localWallLook: { fit: 'cover', wallBlur: 0, wallDim: 0, convScrim: 20 },
      v68WallLookMigrated: true,
      wallSlotDark: 0,
      wallSlotLight: 0,
      compact: false,
      bubbleTint: true,
      wallpaper: 'off',
      wallBlur: 14,
      wallDim: 32,
      convScrim: 82,
      panelOpacity: 74,
      v70GlassSplitMigrated: true,
      wallSpeed: 45,
      wallInteract: 45,
      wallQuality: 'balanced',
      wallTintByAccent: false,
      v41AtelierMigrated: true,
      v43CraftMigrated: true,
      v50MinimalPetMigrated: true,
      quickPrompts: DEFAULT_QUICK_PROMPTS,
      showCompanions: true,
      walkMode: false,   // false = quiet right-rim anchor (default), true = gentle rim stroll
      terminalHud: false,
      accessory: 'none', // 'none' | 'glasses' | 'scarf' | 'headset'
      companions: ['terminal'],
      showBubbles: true,
      bubbleMode: 'normal', // 'normal' | 'alerts' | 'quiet'
      petTint: 'auto',      // 'auto' | 'amber' | 'ice' | 'emerald' | 'iris'
      petFxLevel: 'normal', // 'off' | 'soft' | 'normal' | 'vivid'
      petFx: true,
      eyeCare: true,
      petBond: { pets: 0, tricks: 0, feeds: 0, byForm: { terminal: { pets: 0, tricks: 0, feeds: 0, pomos: 0 }, cat: { pets: 0, tricks: 0, feeds: 0, pomos: 0 }, penguin: { pets: 0, tricks: 0, feeds: 0, pomos: 0 }, shiba: { pets: 0, tricks: 0, feeds: 0, pomos: 0 } } },
      petOutfits: { terminal: { head: 'none', neck: 'none' }, cat: { head: 'none', neck: 'none' }, penguin: { head: 'none', neck: 'none' }, shiba: { head: 'none', neck: 'none' } },
      petHonors: {},
      petHonorsHydrated: false,
      petLastLevel: 0,
      petTitle: '',
      pomoStats: { date: '', count: 0, totalCount: 0 },
      autoLink: true,
      scale: 1,
      unit: 'm',
      currency: 'usd',
      scope: 'current'
    };

    function sanitizePrefs(raw) {
      const out = { ...DEFAULTS, metrics: { ...DEFAULTS.metrics }, floatPos: { ...DEFAULTS.floatPos }, quickPrompts: DEFAULT_QUICK_PROMPTS.map(p => ({ ...p })), petOutfits: Object.fromEntries(COMPANION_ORDER.map(id => [id, { head: 'none', neck: 'none' }])), petBond: { pets: 0, tricks: 0, feeds: 0, byForm: Object.fromEntries(COMPANION_ORDER.map(id => [id, { pets: 0, tricks: 0, feeds: 0, pomos: 0 }])) }, petHonors: {}, pomoStats: { date: '', count: 0, totalCount: 0 } };
      if ((raw && raw.__resetAll) || !raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
      const mappedTheme = LEGACY_THEME_MAP?.[raw.theme] || raw.theme;
      if (PALETTES[mappedTheme]) out.theme = mappedTheme;
      const mappedDark = LEGACY_THEME_MAP?.[raw.darkTheme] || raw.darkTheme;
      if (PALETTES[mappedDark] && PALETTES[mappedDark].mode === 'dark' && mappedDark !== 'native') out.darkTheme = mappedDark;
      if (PALETTES[raw.lightTheme] && PALETTES[raw.lightTheme].mode === 'light') out.lightTheme = raw.lightTheme;
      if (ACCENT_PRESETS[raw.accent]) out.accent = raw.accent;
      if (['sharp', 'balanced', 'soft'].includes(raw.radiusTier)) out.radiusTier = raw.radiusTier;
      if (CODE_FONTS[raw.codeFont]) out.codeFont = raw.codeFont;
      const mappedRim = LEGACY_RIM_MAP?.[raw.rimTone] || raw.rimTone;
      if (RIM_TONES[mappedRim]) out.rimTone = mappedRim;
      if (['studio', 'pill', 'off'].includes(raw.homeMode)) out.homeMode = raw.homeMode;
      if (['inline', 'floating'].includes(raw.barMode)) out.barMode = raw.barMode;
      for (const b of ['autoTheme', 'chromaSync', 'ligatures', 'focusMode', 'showInlineBar', 'rightDock', 'rightDockCollapsed', 'dockFilesOpen', 'showTurnCard', 'showTaskOrb', 'sidebarBadges', 'groupDotsMotion', 'statusRingMotion', 'sidebarBeam', 'busyRim', 'horizonGlow', 'showGitBar', 'pointerGlow', 'drawerComfort', 'promptDirectSend', 'ctxGuard', 'cacheDropGuard', 'notifyDesktop', 'notifySound', 'tactileSound', 'codeFold', 'turnRail', 'selectionQuote', 'unreadBadge', 'queueAutoSend', 'sessionDraftGuard', 'turnFooterStats', 'contextMenu', 'limitBackgroundFps', 'passiveQuotaOnly', 'communityForecast', 'wallTintByAccent', 'compact', 'bubbleTint', 'showCompanions', 'walkMode', 'terminalHud', 'showBubbles', 'autoLink', 'petFx', 'eyeCare', 'petHonorsHydrated']) {
        if (typeof raw[b] === 'boolean') out[b] = raw[b];
      }
      if (raw.tokenBasis === 'total' || raw.tokenBasis === 'billable') out.tokenBasis = raw.tokenBasis;
      if (Number.isFinite(raw.backgroundFps)) out.backgroundFps = Math.max(10, Math.min(120, Math.round(raw.backgroundFps)));
      if ([0, 75, 80, 85, 90].includes(Number(raw.autoCompactThreshold))) out.autoCompactThreshold = Number(raw.autoCompactThreshold);
      if (raw.fpsCap != null && Number.isFinite(Number(raw.fpsCap))) {
        const n = Math.round(Number(raw.fpsCap));
        out.fpsCap = n === 0 ? 0 : Math.max(24, Math.min(144, n));
      }
      if (raw.wallVersions && typeof raw.wallVersions === 'object') {
        out.wallVersions = {};
        for (const i of wallIds) {
          const v = raw.wallVersions[i];
          if (typeof v === 'string' && v) out.wallVersions[i] = v.slice(0, 80);
        }
      }
      out.wallLooks = {};
      for (const i of wallIds) {
        const item = raw.wallLooks?.[i];
        if (item && typeof item === 'object') {
          const itemVer = typeof item.version === 'string' && item.version ? item.version.slice(0, 80) : (out.wallVersions[i] || '');
          out.wallLooks[i] = window.__CodexPulseSurface.wallLook(item, itemVer);
        }
      }
      if (Number.isFinite(Number(raw.wallSlot))) out.wallSlot = Math.max(1, Math.min(wallIds.length, Math.round(Number(raw.wallSlot))));
      const sharedFn = window.__CodexPulseSurface.sharedWallLook;
      if (raw.v68WallLookMigrated === true && raw.localWallLook && typeof raw.localWallLook === 'object') {
        out.localWallLook = sharedFn(raw.localWallLook);
      } else {
        const curLegacy = raw.wallLooks?.[out.wallSlot];
        const expectedVer = out.wallVersions[out.wallSlot] || '';
        const verOk = Boolean(curLegacy && typeof curLegacy === 'object' && (!expectedVer || !curLegacy.version || curLegacy.version === expectedVer));
        out.localWallLook = verOk ? sharedFn(curLegacy) : sharedFn(null);
      }
      out.v68WallLookMigrated = true;
      if (Number.isFinite(Number(raw.wallSlotDark))) out.wallSlotDark = Math.max(0, Math.min(wallIds.length, Math.round(Number(raw.wallSlotDark))));
      if (Number.isFinite(Number(raw.wallSlotLight))) out.wallSlotLight = Math.max(0, Math.min(wallIds.length, Math.round(Number(raw.wallSlotLight))));
      if (typeof raw.readingWidth === 'string' && READING_WIDTHS?.[raw.readingWidth]) out.readingWidth = raw.readingWidth;
      if (typeof raw.bubbleMode === 'string' && BUBBLE_MODES?.[raw.bubbleMode]) {
        out.bubbleMode = raw.bubbleMode;
        out.showBubbles = raw.bubbleMode !== 'quiet';
      } else if (typeof raw.showBubbles === 'boolean') {
        out.bubbleMode = raw.showBubbles ? 'normal' : 'quiet';
      }
      if (typeof raw.petTint === 'string' && PET_TINTS?.[raw.petTint]) out.petTint = raw.petTint;
      if (typeof raw.petFxLevel === 'string' && FX_LEVELS?.[raw.petFxLevel]) {
        out.petFxLevel = raw.petFxLevel;
        out.petFx = raw.petFxLevel !== 'off';
      } else if (typeof raw.petFx === 'boolean') {
        out.petFx = raw.petFx;
        out.petFxLevel = raw.petFx ? 'normal' : 'off';
      }
      if (raw.petBond && typeof raw.petBond === 'object') {
        const cl = v => Math.max(0, Math.min(99999, Math.round(Number(v) || 0)));
        const pets = cl(raw.petBond.pets), tricks = cl(raw.petBond.tricks), feeds = cl(raw.petBond.feeds);
        const byForm = {};
        const hasBy = raw.petBond.byForm && typeof raw.petBond.byForm === 'object';
        const leadId = (Array.isArray(raw.companions) && COMPANIONS[raw.companions[0]]) ? raw.companions[0] : 'terminal';
        for (const fid of COMPANION_ORDER) {
          const rf = hasBy ? raw.petBond.byForm[fid] : null;
          if (rf && typeof rf === 'object') {
            byForm[fid] = { pets: cl(rf.pets), tricks: cl(rf.tricks), feeds: cl(rf.feeds), pomos: cl(rf.pomos) };
          } else if (!hasBy && fid === leadId && (pets || tricks || feeds)) {
            byForm[fid] = { pets, tricks, feeds, pomos: 0 };
          } else {
            byForm[fid] = { pets: 0, tricks: 0, feeds: 0, pomos: 0 };
          }
        }
        out.petBond = { pets, tricks, feeds, byForm };
      }
      if (raw.pomoStats && typeof raw.pomoStats === 'object') {
        const d = typeof raw.pomoStats.date === 'string' ? raw.pomoStats.date.slice(0, 10) : '';
        const c = Math.max(0, Math.min(99, Math.round(Number(raw.pomoStats.count) || 0)));
        const tc = Math.max(c, Math.min(9999, Math.round(Number(raw.pomoStats.totalCount) || 0)));
        out.pomoStats = { date: d, count: c, totalCount: tc };
      }
      if (typeof raw.accessory === 'string' && ACCESSORIES[raw.accessory]) out.accessory = raw.accessory;
      if (raw.petOutfits && typeof raw.petOutfits === 'object') {
        for (const fid of COMPANION_ORDER) {
          out.petOutfits[fid] = resolveOutfit(raw.petOutfits, fid, 'none');
        }
      } else if (out.accessory !== 'none') {
        for (const fid of COMPANION_ORDER) out.petOutfits[fid] = resolveOutfit(null, fid, out.accessory);
      }
      if (raw.petHonors && typeof raw.petHonors === 'object' && !Array.isArray(raw.petHonors)) {
        const cleanH = {};
        for (const [k, v] of Object.entries(raw.petHonors).slice(0, 20)) {
          if (typeof k === 'string' && k.length <= 24 && v) cleanH[k] = typeof v === 'string' ? v.slice(0, 10) : '1';
        }
        out.petHonors = cleanH;
      }
      if (Number.isFinite(Number(raw.petLastLevel))) out.petLastLevel = Math.max(0, Math.min(10, Math.round(Number(raw.petLastLevel))));
      if (typeof raw.petTitle === 'string') out.petTitle = raw.petTitle.trim().slice(0, 32);
      if (Number.isFinite(Number(raw.quotaWarnPct))) out.quotaWarnPct = Math.max(0, Math.min(50, Math.round(Number(raw.quotaWarnPct))));
      if (typeof raw.customCss === 'string') out.customCss = raw.customCss.slice(0, 16000);
      if (Number.isFinite(Number(raw.fontScale))) out.fontScale = Math.max(85, Math.min(120, Math.round(Number(raw.fontScale))));
      const mappedWall = LEGACY_WALL_MAP?.[raw.wallpaper] || raw.wallpaper;
      if (mappedWall === 'custom' || PRESET_GRADIENTS[mappedWall] || AMBIENT_SCENES?.[mappedWall]) {
        out.wallpaper = mappedWall;
      }
      if (!raw.v43CraftMigrated) {
        if (out.wallpaper === 'auto') out.wallpaper = 'off';
        if (raw.horizonGlow === true) out.horizonGlow = false;
        if (Number(raw.rimBrightness) === 38) out.rimBrightness = 26;
      }
      out.v41AtelierMigrated = true;
      out.v43CraftMigrated = true;
      if (Array.isArray(raw.quickPrompts)) {
        const LEGACY_QP_IC = { '🔍': 'search', '📐': 'compass', '🧪': 'flask', '🧹': 'compress', '📋': 'clipboard', '✦': 'sparkles', '⤓': 'download' };
        const iconPaths = window.__CodexPulseIcons?.PATHS || null;
        const cleaned = raw.quickPrompts
          .filter(p => p && typeof p.label === 'string' && typeof p.text === 'string' && p.label.trim() && p.text.trim())
          .slice(0, 12)
          .map((p, idx) => {
            const rawIc = typeof p.icon === 'string' ? p.icon.trim() : '';
            const mappedIc = LEGACY_QP_IC[rawIc] || rawIc;
            const validIc = (mappedIc && iconPaths && iconPaths[mappedIc]) ? mappedIc : 'sparkles';
            return {
              id: typeof p.id === 'string' && p.id ? p.id.slice(0, 24) : `qp_${idx}`,
              icon: validIc,
              label: p.label.trim().slice(0, 20),
              text: p.text.trim().slice(0, 600),
              slash: typeof p.slash === 'string' ? p.slash.slice(0, 16) : '',
              project: typeof p.project === 'string' ? p.project.trim().slice(0, 32) : ''
            };
          });
        if (cleaned.length || !raw.quickPrompts.length) out.quickPrompts = cleaned;
      }
      if (Number.isFinite(Number(raw.wallBlur))) out.wallBlur = Math.max(0, Math.min(32, Math.round(Number(raw.wallBlur))));
      if (Number.isFinite(Number(raw.wallDim))) out.wallDim = Math.max(0, Math.min(85, Math.round(Number(raw.wallDim))));
      if (Number.isFinite(Number(raw.convScrim))) out.convScrim = Math.max(20, Math.min(96, Math.round(Number(raw.convScrim))));
      const validIds = ids => Array.isArray(ids) ? ids.filter(id => wallIds.includes(id)) : [];
      out.wallOrder = [...new Set([...validIds(raw.wallOrder), ...wallIds])];
      const checks = new Set(validIds(raw.wallChecks));
      out.wallChecks = out.wallOrder.filter(i => checks.has(i));
      out.wallRun = raw.wallRun === true && out.wallChecks.length >= 2 && out.wallpaper === 'custom';
      out.themeWall = raw.themeWall === true;
      out.wallShuffle = raw.wallShuffle === true;
      if ([5,10,15,30,60,300].includes(Number(raw.wallSeconds))) out.wallSeconds = Number(raw.wallSeconds);
      for (const k of ['titleOpacity','titleBlur','sideOpacity','sideBlur','inputOpacity','inputBlur','dockOpacity','dockBlur','drawerOpacity','drawerBlur','popupOpacity','popupBlur']) {
        if (raw[k] != null && raw[k] !== '' && typeof raw[k] !== 'boolean' && Number.isFinite(Number(raw[k]))) {
          out[k] = Math.max(0, Math.min(k.endsWith('Blur') ? 32 : 100, Math.round(Number(raw[k]))));
        }
      }
      if (raw.panelOpacity != null && raw.panelOpacity !== '' && typeof raw.panelOpacity !== 'boolean' && Number.isFinite(Number(raw.panelOpacity))) {
        out.panelOpacity = Math.max(45, Math.min(98, Math.round(Number(raw.panelOpacity))));
      }
      if (!raw.v70GlassSplitMigrated && raw.panelOpacity != null && raw.panelOpacity !== '' && typeof raw.panelOpacity !== 'boolean' && Number.isFinite(Number(raw.panelOpacity)) && Math.round(Number(raw.panelOpacity)) !== 82) {
        if (out.drawerOpacity === undefined) out.drawerOpacity = out.panelOpacity;
        if (out.popupOpacity === undefined) out.popupOpacity = out.panelOpacity;
        out.panelOpacity = 74;
      }
      out.v70GlassSplitMigrated = true;
      if (Number.isFinite(Number(raw.wallSpeed))) out.wallSpeed = Math.max(10, Math.min(100, Math.round(Number(raw.wallSpeed))));
      if (raw.wallInteract != null && Number.isFinite(Number(raw.wallInteract))) out.wallInteract = Math.max(0, Math.min(100, Math.round(Number(raw.wallInteract))));
      if (['smooth', 'balanced', 'crisp'].includes(raw.wallQuality)) out.wallQuality = raw.wallQuality;
      for (const key of ['pointerGlowStrength', 'groupDotsStrength', 'statusRingStrength']) {
        if (Number.isFinite(raw[key])) out[key] = Math.max(0, Math.min(100, Math.round(raw[key])));
      }
      if (Number.isFinite(Number(raw.rimBrightness))) out.rimBrightness = Math.max(10, Math.min(100, Math.round(Number(raw.rimBrightness))));
      if (Number.isFinite(Number(raw.rimSpeed))) out.rimSpeed = Math.max(20, Math.min(200, Math.round(Number(raw.rimSpeed))));
      // Preserve the order of known metric keys through JSON round trips.
      out.showDockMetrics = raw.showDockMetrics !== false;
      for (const group of ['metrics', 'dockMetrics']) {
        const input = raw[group];
        if (!input || typeof input !== 'object') continue;
        const map = out[group] = {};
        for (const key of Object.keys(input)) {
          const k = key === 'cost' && group === 'metrics' && !Object.hasOwn(input, 'reset') ? 'reset' : key;
          if (Object.hasOwn(DEFAULTS[group], k)) map[k] = input[key] !== false;
        }
        for (const k of Object.keys(DEFAULTS[group])) map[k] ??= true;
        let count = Object.values(map).filter(Boolean).length;
        for (const k of ['context', 'quota']) if (count < 2 && !map[k]) { map[k] = true; count++; }
      }
      if (raw.floatPos && typeof raw.floatPos === 'object') {
        if (Number.isFinite(Number(raw.floatPos.x))) out.floatPos.x = Math.round(Number(raw.floatPos.x));
        if (Number.isFinite(Number(raw.floatPos.y))) out.floatPos.y = Math.round(Number(raw.floatPos.y));
      }
      if (Array.isArray(raw.companions)) {
        const valid = [...new Set(raw.companions.filter(id => Boolean(COMPANIONS[id])))].slice(0, MAX_ACTIVE);
        if (valid.length) out.companions = valid;
      }
      if (!raw.v50MinimalPetMigrated) {
        if (!out.companions.length) out.companions = ['terminal'];
      }
      out.v50MinimalPetMigrated = true;
      if ([0, 1, 2].includes(Number(raw.scale))) out.scale = Number(raw.scale);
      if (raw.unit === 'm' || raw.unit === 'wan') out.unit = raw.unit;
      if (CURRENCIES[raw.currency]) out.currency = raw.currency;
      if (raw.scope === 'current' || raw.scope === 'all') out.scope = raw.scope;
      return out;
    }

    let prefs = sanitizePrefs(null);
    let hasLocalPrefs = false;
    let hadLocalPrefsAtBoot = false;
    let localPrefsUpdatedAt = 0;
    let hostPrefsSynced = false;
    const wallVersion = () => window.__CodexPulseSurface.wallVersion();
    let restoreRequest = null;
    let hostWallSlots = [], wallIndexReady = false, wallBootTimer = 0;
    const pendingWalls = new Map();
    const acceptWallVersion = (slot, version) => {
      const marker = hostWallSlots.find(s => s.slot === slot);
      // The preference record also protects against a late or failed mirror write.
      const expected = prefs.wallVersions[slot];
      if (expected && expected !== version) return false;
      // A different window's index can arrive before its settings. Apply
      // the same guard to ordinary mirrors and local-only replacements.
      if (marker?.backupOnly) return false;
      if ((marker?.version || marker?.localOnly) && marker.version !== version) return false;
      return true;
    };
    const canMirror = s => !s.localOnly && !s.backupOnly && acceptWallVersion(s.slot, s.version);
    let hostSaveTimer = 0;
    let enhancerRef = null;
    try {
      const rawLs = localStorage.getItem(PREF_KEY);
      if (rawLs) {
        prefs = sanitizePrefs(JSON.parse(rawLs));
        hasLocalPrefs = true;
        hadLocalPrefsAtBoot = true;
      }
      localPrefsUpdatedAt = Number(localStorage.getItem(PREF_TS_KEY) || 0) || 0;
    } catch {}
    function scheduleHostPrefsMirror(isAuto = false) {
      clearTimeout(hostSaveTimer);
      hostSaveTimer = setTimeout(() => {
        hostSaveTimer = 0;
        if (typeof window.__codexPulseSend === 'function') {
          window.__codexPulseSend(JSON.stringify({
            type: 'savePrefs',
            updatedAt: localPrefsUpdatedAt || Date.now(),
            hydrated: Boolean(hostPrefsSynced || hadLocalPrefsAtBoot),
            force: !isAuto,
            prefs,
            bookmarks: enhancerRef?.getBookmarkStore?.() || undefined
          }));
          hostPrefsSynced = true;
        }
      }, 360);
    }
    function savePrefs(skipMirror = false, isAuto = false) {
      if (isAuto && !hadLocalPrefsAtBoot && !hostPrefsSynced) return;
      if (!isAuto) hadLocalPrefsAtBoot = true;
      localPrefsUpdatedAt = Date.now();
      hasLocalPrefs = true;
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
        localStorage.setItem(PREF_TS_KEY, String(localPrefsUpdatedAt));
      } catch {}
      if (!skipMirror) scheduleHostPrefsMirror(isAuto);
    }

    function playSoftChime(kind = 'done') {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        const ctx = new AC();
        const now = ctx.currentTime;
        const notes = kind === 'warning' ? [523.25, 392.0] : [587.33, 880.0];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.085);
          gain.gain.setValueAtTime(0.0001, now + i * 0.085);
          gain.gain.linearRampToValueAtTime(0.048, now + i * 0.085 + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.19);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.085);
          osc.stop(now + i * 0.085 + 0.21);
        });
        setTimeout(() => { try { ctx.close(); } catch {} }, 460);
        return true;
      } catch {
        return false;
      }
    }

    function playTactileTick(kind = 'tap', force = false) {
      if (!force && !prefs.tactileSound) return false;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        const ctx = new AC();
        const now = ctx.currentTime;
        const seq = kind === 'success'
          ? [[760, 0, 0.022, 0.032], [1140, 0.032, 0.028, 0.026]]
          : kind === 'toggle'
            ? [[920, 0, 0.018, 0.028], [1320, 0.022, 0.018, 0.020]]
            : [[1120, 0, 0.016, 0.028]];
        for (const [freq, off, dur, peak] of seq) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + off);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.68, now + off + dur);
          gain.gain.setValueAtTime(0.0001, now + off);
          gain.gain.linearRampToValueAtTime(peak, now + off + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + off + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + off);
          osc.stop(now + off + dur + 0.01);
        }
        setTimeout(() => { try { ctx.close(); } catch {} }, 180);
        return true;
      } catch {
        return false;
      }
    }

    const host = document.createElement('div');
    host.id = 'codex-pulse-root';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:45;';
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    // Let the pet and bookmark handlers run first. A right-click in the
    // remaining Pulse UI must not bubble out or open Electron's default menu.
    shadow.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
    });

    const SHADOW_CSS = `
      :host{
        --bg:#111113;--card:#17171a;--elev:#202024;--rail:#131316;
        --fg:#f4f4f5;--sec:#a8a8b2;--ter:#8e8e98;--bdr:rgba(255,255,255,0.08);
        --ac:#9aa6cc;--ac-bg:rgba(154,166,204,0.11);
        --ctl-on:#e4e4e7;--ctl-thumb:#111113;
        --hover:rgba(255,255,255,0.048);--active:rgba(255,255,255,0.09);
        --sh-float:0 1px 2px rgba(0,0,0,0.32),0 18px 42px rgba(0,0,0,0.46),inset 0 1px 0 rgba(255,255,255,0.055);
        font:12.5px/1.5 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;
        font-variant-numeric:tabular-nums;color:var(--fg);
      }
      :host([data-light="true"]){
        --ctl-on:#18181b;--ctl-thumb:#ffffff;
        --hover:rgba(24,24,27,0.04);--active:rgba(24,24,27,0.075);
        --sh-float:0 1px 2px rgba(24,24,27,0.06),0 16px 38px rgba(24,24,27,0.11),inset 0 1px 0 rgba(255,255,255,0.88);
      }
      *{box-sizing:border-box}[hidden]{display:none!important}
      ::-webkit-scrollbar{width:5px;height:5px}
      ::-webkit-scrollbar-track{background:transparent}
      ::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg) 14%,transparent);border-radius:99px}
      ::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--fg) 28%,transparent)}
      @keyframes cpSpringPop{from{opacity:0;transform:translateY(6px) scale(0.985)}to{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes cpDrawerGlide{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:translateX(0)}}
      @keyframes cpRiseIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
      @keyframes cpTabGlide{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
      @keyframes cpToastIn{from{opacity:0;transform:translateY(-3px) scale(0.97)}to{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes cpToastOut{from{opacity:1;transform:translateY(0) scale(1)}to{opacity:0;transform:translateY(-3px) scale(0.97)}}
      @keyframes cpCenterIn{from{opacity:0;transform:translate(-50%,-3px) scale(0.97)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
      .pm-tab-glide{animation:cpTabGlide .14s cubic-bezier(0.22,1,0.36,1) both}

      /* v6.0 Titlebar-Mounted Single-Track Optical Toast Capsule (36px Electron Titlebar, z:54, zero overlap) */
      #pulse-toast-stack{
        position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:54;
        display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;
        max-width:min(520px,calc(100vw - 476px));
      }
      @media (max-width:980px){
        #pulse-toast-stack{max-width:min(440px,calc(100vw - 172px))}
      }
      .pt-pill{
        position:relative;overflow:hidden;pointer-events:auto;cursor:pointer;
        display:inline-flex;align-items:center;gap:6px;height:28px;min-height:28px;padding:0 11px;border-radius:99px;
        background:
          linear-gradient(180deg,rgba(255,255,255,0.055),transparent 58%),
          color-mix(in srgb,var(--card) 96%,transparent);
        backdrop-filter:blur(16px);
        border:1px solid color-mix(in srgb,var(--fg) 13%,transparent);
        box-shadow:0 4px 16px rgba(0,0,0,0.34),inset 0 1px 0 rgba(255,255,255,0.10);
        color:var(--fg);font:500 11.5px/1 'Segoe UI Variable','Segoe UI','Microsoft YaHei UI',system-ui,sans-serif;letter-spacing:.01em;
        white-space:nowrap;max-width:100%;
        animation:cpToastIn .18s cubic-bezier(0.22,1,0.36,1) both;
      }
      .pt-pill[data-has-act="1"]{padding:0 4px 0 11px}
      .pt-pill::before{
        content:'';position:absolute;left:18%;right:18%;top:0;height:1px;pointer-events:none;
        background:linear-gradient(90deg,transparent,rgba(244,244,245,0.44),transparent);
      }
      :host([data-light="true"]) .pt-pill{
        background:linear-gradient(180deg,#ffffff,#f8f7f3);
        border-color:rgba(24,24,27,0.13);
        box-shadow:0 4px 14px rgba(24,24,27,0.10),inset 0 1px 0 rgba(255,255,255,0.96);
      }
      :host([data-light="true"]) .pt-pill::before{
        background:linear-gradient(90deg,transparent,rgba(255,255,255,0.98),transparent);
      }
      .pt-pill[data-leaving="1"]{animation:cpToastOut .15s ease forwards}
      .pt-pill .pt-ic{display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;color:var(--ac);flex:none}
      .pt-pill .pt-ic svg{display:block}
      .pt-pill .pt-txt{display:inline-flex;align-items:center;line-height:1.15;min-width:0;overflow:hidden;text-overflow:ellipsis;transform:translateY(-0.5px)}
      .pt-pill[data-tone="ok"] .pt-ic{color:#6ee7b7}
      .pt-pill[data-tone="warn"] .pt-ic{color:#dfc196}
      :host([data-light="true"]) .pt-pill[data-tone="ok"] .pt-ic{color:#15803d}
      :host([data-light="true"]) .pt-pill[data-tone="warn"] .pt-ic{color:#a16207}
      .pt-act{
        display:inline-flex;align-items:center;justify-content:center;height:20px;margin-left:2px;padding:0 8px 0.5px;border-radius:99px;
        font:500 10.5px/1 'Segoe UI Variable','Segoe UI','Microsoft YaHei UI',system-ui,sans-serif;white-space:nowrap;
        color:var(--fg);background:color-mix(in srgb,var(--ac) 18%,var(--elev));
        border:1px solid color-mix(in srgb,var(--ac) 42%,var(--bdr));flex:none;cursor:pointer;
        transition:background-color .12s ease,border-color .12s ease;
      }
      .pt-act:hover{background:color-mix(in srgb,var(--ac) 28%,var(--elev));border-color:color-mix(in srgb,var(--ac) 60%,var(--bdr))}

      /* v6.0 Pointer-Tracked Radial Specular Sheen + Local Rim Catchlight */
      .pm-card,#pulse-right-dock,#pulse-optics-popover,#pulse-quick-palette,#pulse-ctx-menu,#pulse-pet-menu{position:relative}
      .pm-card::after,#pulse-right-dock::after,#pulse-optics-popover::after,#pulse-quick-palette::after,#pulse-ctx-menu::after,#pulse-pet-menu::after{
        content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;z-index:1;
        background:radial-gradient(240px circle at var(--mx,50%) var(--my,0%),rgba(255,255,255,0.11),transparent 62%);
        transition:opacity .22s ease;
      }
      :host([data-light="true"]) .pm-card::after,:host([data-light="true"]) #pulse-right-dock::after,
      :host([data-light="true"]) #pulse-optics-popover::after,:host([data-light="true"]) #pulse-quick-palette::after,
      :host([data-light="true"]) #pulse-ctx-menu::after,:host([data-light="true"]) #pulse-pet-menu::after{
        background:radial-gradient(250px circle at var(--mx,50%) var(--my,0%),color-mix(in srgb,var(--ac) 24%,transparent),color-mix(in srgb,var(--ac) 7%,transparent) 42%,transparent 68%);
      }
      [data-sheen="1"]::after{opacity:var(--cp-sheen,.5)!important}
      [data-sheen="1"]{border-color:color-mix(in srgb,var(--fg) 15%,transparent)!important}
      :host([data-light="true"]) [data-sheen="1"]{border-color:color-mix(in srgb,var(--ac) 32%,var(--bdr))!important}
      #pulse-modal[data-open="true"]{animation:cpDrawerGlide .18s cubic-bezier(0.22,1,0.36,1) both}
      #pulse-optics-popover:not([hidden]),#pulse-quick-palette:not([hidden]),#pulse-pet-menu:not([hidden]){
        animation:cpSpringPop .15s cubic-bezier(0.22,1,0.36,1) both;
      }
      #pulse-right-dock[data-peek="true"]:not([hidden]){animation:cpDrawerGlide .16s cubic-bezier(0.22,1,0.36,1) both}
      #pulse-draft-queue:not([hidden]),#pulse-speech-bubble:not([hidden]){
        animation:cpRiseIn .14s cubic-bezier(0.22,1,0.36,1) both;
      }
      .cp-ic{display:inline-block;vertical-align:middle;flex:none;opacity:.86}
      :is(.pm-mini-act,.pm-ghost-btn,.pm-primary-btn,.pm-pill-btn,.pv-chip-btn,.pv-link-btn,.prd-foot-link,.prd-rl,.prd-rt-l,.prd-rs-lbl,.prd-tb-l,.prd-tb-r,.pcm-rl,.ppm-rl,.pdq-badge,.pdq-btn,.pm-card-head h3,.pm-preset-top,.pm-tibo-title,.pm-cycles-hl,.pm-cycles-hr,.pm-fold-r,.pm-qwarn-tag,.pm-proj-top strong,.pm-pm-run span,.pm-sess-meta small,.pv-kicker,.pm-sub-note){line-height:1.15}
      :is(.pm-mini-act,.pm-ghost-btn,.pm-primary-btn,.pm-pill-btn,.pv-chip-btn,.pv-link-btn,.prd-foot-link,.prd-rl,.prd-rt-l,.prd-rs-lbl,.prd-tb-l,.prd-tb-r,.pcm-rl,.ppm-rl,.pdq-badge,.pdq-btn,.pm-card-head h3,.pm-preset-top,.pm-tibo-title,.pm-cycles-hl,.pm-cycles-hr,.pm-fold-r,.pm-qwarn-tag,.pm-proj-top strong,.pm-pm-run span,.pm-sess-meta small,.pv-kicker,.pm-sub-note,.prd-fbar-btn,.ppm-fbtn,#pulse-selection-btw button,#pulse-focus-exit) .cp-ic{display:block}
      button,input,select,textarea{font:inherit;color:inherit;background:transparent;border:0}
      button,select{cursor:pointer;touch-action:manipulation}
      button:active:not(:disabled){transform:scale(0.985)}
      button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:1.5px solid var(--ac);outline-offset:1.5px}
      #pulse-optics-popover,#pulse-optics-popover *,#pulse-floating-statusbar,#pulse-floating-statusbar *,
      #pulse-modal,#pulse-modal *,#pulse-stage-cv,#pulse-pet-menu,#pulse-pet-menu *,
      #pulse-turn-rail,#pulse-turn-rail *,#pulse-selection-btw,#pulse-selection-btw *,
      #pulse-ctx-guard,#pulse-ctx-guard *,#pulse-quick-palette,#pulse-quick-palette *,
      #pulse-toast-stack,#pulse-toast-stack *,
      #pulse-auto-compact,#pulse-auto-compact *,#pulse-ctx-menu,#pulse-ctx-menu *{
        -webkit-app-region:no-drag!important;app-region:no-drag!important;
      }

      /* Optical Hairline Rim & Optional Horizon Layer */
      #pulse-rim-layer{position:fixed;left:0;top:0;pointer-events:none;will-change:transform}
      #pulse-prism-rim-cv{position:absolute;inset:0;pointer-events:none}
      #pulse-horizon-glow{
        position:absolute;left:14%;right:14%;top:-26px;height:56px;pointer-events:none;z-index:-1;
        background:radial-gradient(ellipse closest-side,color-mix(in srgb,var(--cp-horizon-ac,var(--ac)) 12%,transparent),transparent 90%);
        filter:blur(14px);opacity:.65;
      }
      #pulse-horizon-glow[data-light="true"]{opacity:.32}

      /* 48x56 Pixel AI-Chan Stage, Matte Speech Bubble, Context Menu & Habitat Glow */
      #pulse-pixel-stage{position:fixed;left:0;top:0;pointer-events:none;will-change:transform;z-index:5;transition:opacity .15s ease}
      :host([data-palette-over-pets="true"]) #pulse-pixel-stage{opacity:0;visibility:hidden}
      #pulse-stage-cv{display:block}
      :host([data-light="true"]) #pulse-stage-cv{
        filter:drop-shadow(0 1px 1.5px rgba(24,24,27,0.18)) drop-shadow(0 0 .5px rgba(24,24,27,0.24));
      }

      /* Compact Pure-Pixel Emoticon Speech Bubble (Zero Text, Zero Frosted Card Bloat) */
      #pulse-speech-bubble{
        position:absolute;padding:0;margin:0;border:none;background:transparent;box-shadow:none;line-height:0;
        pointer-events:none;z-index:14;display:block;
      }
      #pulse-speech-bubble canvas{display:block;image-rendering:pixelated}

      /* Right-Click Companion Instrument (Top-Layer Fixed z:48 Optical Precision Edition) */
      #pulse-pet-menu{
        position:fixed;pointer-events:auto;width:248px;padding:8px;border-radius:13px;overflow:hidden;
        background:
          radial-gradient(ellipse 64% 48% at 50% -18%,color-mix(in srgb,var(--ac) 10%,transparent),transparent 72%),
          linear-gradient(180deg,rgba(255,255,255,0.036),transparent 36%),
          color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));
        border:1px solid color-mix(in srgb,var(--fg) 12%,transparent);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.08);
        display:grid;gap:6px;z-index:48;color:var(--fg);
      }
      #pulse-pet-menu::before{
        content:'';position:absolute;left:16%;right:16%;top:0;height:1px;pointer-events:none;z-index:2;
        background:linear-gradient(90deg,transparent,rgba(226,232,255,0.38),transparent);
      }
      :host([data-light="true"]) #pulse-pet-menu{
        background:linear-gradient(180deg,rgba(255,255,255,0.48),transparent 38%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        border-color:var(--bdr);
        box-shadow:0 10px 30px rgba(24,24,27,0.13),inset 0 1px 0 rgba(255,255,255,0.96);
      }
      :host([data-light="true"]) #pulse-pet-menu::before{
        background:linear-gradient(90deg,transparent,rgba(255,255,255,0.95),transparent);
      }
      .ppm-head{
        display:flex;align-items:flex-start;justify-content:space-between;gap:6px;padding:1px 3px 3px;
      }
      .ppm-head-col{display:grid;gap:2px;min-width:0}
      .ppm-id{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--fg)}
      .ppm-id b{font-weight:600;letter-spacing:-.01em}
      .ppm-stars{display:inline-flex;align-items:center;margin-left:1px}
      .cp-prism{display:block;flex:none;overflow:visible}
      .cp-pf.is-on{fill:#e4d3b0;stroke:rgba(255,248,232,0.58);stroke-width:.55;filter:drop-shadow(0 0 3px rgba(228,211,176,0.34))}
      .cp-pf-hi{fill:none;stroke:rgba(255,252,244,0.72);stroke-width:.55;stroke-linecap:round;stroke-linejoin:round}
      .cp-pf.is-off{fill:none;stroke:var(--fg);stroke-width:.85;opacity:.22}
      :host([data-light="true"]) .cp-pf.is-on{fill:#9f7f45;stroke:rgba(120,90,38,0.55);filter:none}
      :host([data-light="true"]) .cp-pf-hi{stroke:rgba(255,246,224,0.82)}
      :host([data-light="true"]) .cp-pf.is-off{opacity:.26}
      .ppm-title-line{font:500 10px/1.2 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-left:11px}
      .ppm-accent-dot{width:6px;height:6px;border-radius:50%;flex:none;box-shadow:0 0 6px currentColor}
      .ppm-cap{
        font:500 9.5px/1.2 Consolas,monospace;font-style:normal;color:var(--ter);
        padding:1.5px 6px;border-radius:99px;background:var(--rail);border:1px solid var(--bdr);
      }
      #pulse-pet-menu .ppm-skin-row{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;
        padding:3px;border-radius:8px;background:var(--rail);border:1px solid var(--bdr);
      }
      #pulse-pet-menu .ppm-skin-chip{
        display:inline-flex;align-items:center;justify-content:center;gap:3px;
        padding:4px 2px;border-radius:6px;font-size:10px;font-weight:500;
        background:transparent;border:1px solid transparent;color:var(--sec);white-space:nowrap;
        transition:background-color .13s ease,color .13s ease,border-color .13s ease;
      }
      #pulse-pet-menu .ppm-skin-chip i{width:4.5px;height:4.5px;border-radius:50%;flex:none;opacity:.8}
      :host([data-light="true"]) #pulse-pet-menu .ppm-skin-chip i{box-shadow:0 0 0 1px rgba(24,24,27,0.22);opacity:1}
      #pulse-pet-menu .ppm-skin-chip:hover{color:var(--fg);background:var(--hover)}
      #pulse-pet-menu .ppm-skin-chip[aria-pressed="true"]{
        background:var(--card);color:var(--fg);font-weight:600;border-color:color-mix(in srgb,var(--fg) 14%,transparent);
        box-shadow:0 1px 2px rgba(0,0,0,0.22);
      }
      :host([data-light="true"]) #pulse-pet-menu .ppm-skin-chip[aria-pressed="true"]{
        background:#ffffff;border-color:rgba(24,24,27,0.12);box-shadow:0 1px 3px rgba(24,24,27,0.08);
      }
      .ppm-top-strip{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;
        padding-bottom:6px;border-bottom:1px solid var(--bdr);
      }
      .ppm-qbtn{
        display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
        padding:6px 2px;border-radius:7px;background:var(--rail);border:1px solid var(--bdr);
        color:var(--sec);font-size:10px;transition:background-color .14s ease,color .14s ease,border-color .14s ease;
      }
      .ppm-qbtn:hover{background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .ppm-rows{display:grid;gap:2px}
      .ppm-row{
        display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;
        padding:6px 7px;border-radius:7px;font-size:11.5px;color:var(--fg);text-align:left;
        transition:background-color .12s ease,color .12s ease;
      }
      .ppm-row:hover{background:var(--hover)}
      .ppm-row.is-accent{
        background:color-mix(in srgb,var(--ac) 12%,var(--rail));border:1px solid color-mix(in srgb,var(--ac) 28%,transparent);
      }
      .ppm-row.is-accent:hover{background:color-mix(in srgb,var(--ac) 20%,var(--rail))}
      .ppm-rl{display:inline-flex;align-items:center;gap:7px;min-width:0}
      .ppm-rl .cp-ic{color:var(--sec)}
      .ppm-kbd{
        padding:1.5px 5px;border-radius:4px;font:500 9.5px/1.2 Consolas,monospace;
        color:var(--ter);background:var(--rail);border:1px solid var(--bdr);flex:none;
      }
      .ppm-foot-split{
        display:grid;grid-template-columns:1fr 1fr;gap:5px;padding-top:5px;border-top:1px solid var(--bdr);
      }
      .ppm-fbtn{
        display:inline-flex;align-items:center;justify-content:center;gap:5px;
        padding:5px 6px;border-radius:7px;background:var(--rail);border:1px solid var(--bdr);
        font-size:11px;color:var(--sec);transition:background-color .12s ease,color .12s ease;
      }
      .ppm-fbtn:hover{background:var(--hover);color:var(--fg)}

      /* Draggable Floating Statusbar (Precision Instrument Strip) */
      #pulse-floating-statusbar{
        position:fixed;pointer-events:auto;z-index:26;display:inline-flex;align-items:center;gap:2px;
        padding:3px 6px;border-radius:8px;background:color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid var(--bdr);
        box-shadow:var(--sh-float);font-size:11.5px;color:var(--sec);user-select:none;
      }
      #pulse-floating-statusbar .pfb-grip{cursor:grab;padding:0 4px;opacity:.42;font-size:11px}
      #pulse-floating-statusbar button{
        display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 6px;border-radius:5px;
        color:inherit;font-size:11.5px;white-space:nowrap;
      }
      #pulse-floating-statusbar button:hover,#pulse-floating-statusbar button[aria-expanded="true"]{background:var(--hover);color:var(--fg)}
      #pulse-floating-statusbar .pio-sep{display:inline-block;width:1px;height:10px;margin:0 3px;background:currentColor;opacity:.14;border-radius:1px;pointer-events:none;flex:none}
      #pulse-floating-statusbar .pio-svg{display:block;flex:none}
      #pulse-floating-statusbar .pio-dot{width:6px;height:6px;border-radius:50%;flex:none;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,0.72),#71717a 68%);box-shadow:0 0 0 1px rgba(255,255,255,0.14)}
      #pulse-floating-statusbar [data-tone="fast"] .pio-dot{background:radial-gradient(circle at 34% 30%,#ecfdf5,#34d399 68%);box-shadow:0 0 6px rgba(110,231,183,0.52),0 0 0 1px rgba(110,231,183,0.28)}
      #pulse-floating-statusbar [data-tone="normal"] .pio-dot{background:radial-gradient(circle at 34% 30%,color-mix(in srgb,var(--ac) 20%,white),var(--ac) 70%);box-shadow:0 0 5px color-mix(in srgb,var(--ac) 45%,transparent),0 0 0 1px color-mix(in srgb,var(--ac) 25%,transparent)}
      #pulse-floating-statusbar [data-tone="slow"] .pio-dot,#pulse-floating-statusbar [data-tone="sync"] .pio-dot{background:radial-gradient(circle at 34% 30%,#fef3c7,#dfc196 68%);box-shadow:0 0 5px rgba(223,193,150,0.42),0 0 0 1px rgba(223,193,150,0.25)}
      #pulse-floating-statusbar [data-tone="stalled"] .pio-dot{background:radial-gradient(circle at 34% 30%,#ffe4e6,#e87d8a 68%);box-shadow:0 0 6px rgba(232,125,138,0.48)}
      :host([data-light="true"]) #pulse-floating-statusbar [data-tone="fast"] .pio-dot{background:radial-gradient(circle at 34% 30%,#a7f3d0,#15803d 72%);box-shadow:0 0 0 1px rgba(21,128,61,0.22)}
      :host([data-light="true"]) #pulse-floating-statusbar [data-tone="normal"] .pio-dot{box-shadow:0 0 0 1px color-mix(in srgb,var(--ac) 22%,transparent)}
      @keyframes cpCtxBoil{0%,100%{box-shadow:0 0 0 0 rgba(244,114,128,0.22)}50%{box-shadow:0 0 0 2.5px rgba(244,114,128,0.06)}}
      #pulse-floating-statusbar .pio-ctx-tag{font-size:10px;font-style:normal;opacity:.72}
      #pulse-floating-statusbar button[data-quota-low="true"]{
        background:rgba(217,119,6,0.18);border:1px solid rgba(217,119,6,0.48);color:#fbbf24;font-weight:600;padding:0 6px;
      }
      :host([data-light="true"]) #pulse-floating-statusbar button[data-quota-low="true"]{
        background:rgba(180,83,9,0.12);border-color:rgba(180,83,9,0.40);color:#92400e;
      }

      /* Context High-Waterline Handover Guard (36px Titlebar Single-Track Capsule) */
      #pulse-ctx-guard{
        position:fixed;top:4px;pointer-events:auto;z-index:51;display:inline-flex;align-items:center;gap:6px;overflow:hidden;
        height:28px;padding:0 5px 0 11px;border-radius:99px;
        background:
          linear-gradient(180deg,rgba(255,255,255,0.045),transparent 62%),
          color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid rgba(229,195,122,0.34);
        box-shadow:0 4px 16px rgba(0,0,0,0.32),inset 0 1px 0 rgba(255,255,255,0.08);
        font-size:11.5px;line-height:1;color:var(--fg);white-space:nowrap;
        animation:cpToastIn .15s cubic-bezier(0.22,1,0.36,1);
        transition:opacity .16s ease,transform .16s cubic-bezier(0.22,1,0.36,1);
      }
      :host([data-toast-active="true"]) #pulse-ctx-guard{
        animation:none;opacity:0!important;transform:translateY(-3px) scale(0.96)!important;pointer-events:none!important;
      }
      #pulse-ctx-guard[data-compact="1"] .pcg-sub{display:none}
      #pulse-ctx-guard::before{
        content:'';position:absolute;left:16%;right:16%;top:0;height:1px;pointer-events:none;
        background:linear-gradient(90deg,transparent,rgba(229,195,122,0.55),transparent);
      }
      #pulse-ctx-guard[data-level="critical"]{border-color:rgba(244,114,128,0.44)}
      #pulse-ctx-guard[data-level="critical"]::before{background:linear-gradient(90deg,transparent,rgba(244,114,128,0.6),transparent)}
      #pulse-ctx-guard .pcg-dot{width:5.5px;height:5.5px;border-radius:50%;background:#e5c37a;box-shadow:0 0 0 2px rgba(229,195,122,0.22);flex:none}
      #pulse-ctx-guard[data-level="critical"] .pcg-dot{background:#f47280;box-shadow:0 0 0 2px rgba(244,114,128,0.24)}
      #pulse-ctx-guard .pcg-txt{color:var(--sec);display:inline-flex;align-items:center;gap:2px}
      #pulse-ctx-guard .pcg-txt b{color:var(--fg);font-weight:600;font-variant-numeric:tabular-nums}
      #pulse-ctx-guard .pcg-primary{
        display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px;border-radius:99px;
        background:var(--fg);color:var(--bg);font-size:10.5px;font-weight:600;line-height:1;
      }
      #pulse-ctx-guard .pcg-primary:hover{opacity:.9}
      #pulse-ctx-guard .pcg-btn{
        display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px;border-radius:99px;
        background:var(--elev);border:1px solid var(--bdr);color:var(--sec);font-size:10.5px;line-height:1;
      }
      #pulse-ctx-guard .pcg-btn:hover{color:var(--fg);background:var(--active)}
      #pulse-ctx-guard .pcg-btn[aria-busy="true"],.pv-chip-btn[data-pv-compact][aria-busy="true"]{opacity:.72;cursor:progress}
      #pulse-ctx-guard .pcg-close{width:20px;height:20px;border-radius:99px;color:var(--ter);display:grid;place-items:center}
      #pulse-ctx-guard .pcg-close:hover{background:var(--hover);color:var(--fg)}
      :host([data-light="true"]) #pulse-ctx-guard{
        background:linear-gradient(180deg,rgba(255,255,255,0.44),transparent 58%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);border-color:rgba(180,83,9,0.28);
        box-shadow:0 4px 14px rgba(24,24,27,0.10),inset 0 1px 0 rgba(255,255,255,0.92);
      }
      :host([data-light="true"]) #pulse-ctx-guard[data-level="critical"]{border-color:rgba(190,18,60,0.34)}
      :host([data-light="true"]) #pulse-ctx-guard::before{background:linear-gradient(90deg,transparent,rgba(255,255,255,0.95),transparent)}
      :host([data-light="true"]) #pulse-ctx-guard .pcg-dot{background:#b45309;box-shadow:0 0 0 2px rgba(180,83,9,0.14)}
      :host([data-light="true"]) #pulse-ctx-guard[data-level="critical"] .pcg-dot{background:#be123c;box-shadow:0 0 0 2px rgba(190,18,60,0.14)}
      :host([data-light="true"]) #pulse-floating-statusbar{
        background:linear-gradient(180deg,rgba(255,255,255,0.44),transparent 58%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);border-color:rgba(24,24,27,0.12);
        box-shadow:0 6px 20px rgba(24,24,27,0.10),inset 0 1px 0 rgba(255,255,255,0.92);
      }

      /* Quick Prompt Command Palette (Precision Atelier 14px Modal) */
      #pulse-quick-palette{
        position:fixed;pointer-events:auto;z-index:34;display:grid;gap:0;border-radius:14px;overflow:hidden;
        background:
          radial-gradient(ellipse 60% 45% at 50% -12%,rgba(165,180,252,0.08),transparent 72%),
          linear-gradient(180deg,rgba(255,255,255,0.03),transparent 30%),
          color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid color-mix(in srgb,var(--fg) 10%,transparent);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.06);
      }
      #pulse-quick-palette::before{
        content:'';position:absolute;left:12%;right:12%;top:0;height:1px;pointer-events:none;z-index:2;
        background:linear-gradient(90deg,transparent,rgba(226,232,255,0.38),transparent);
      }
      :host([data-light="true"]) #pulse-quick-palette,:host([data-light="true"]) #pulse-optics-popover{
        background:linear-gradient(180deg,rgba(255,255,255,0.48),transparent 36%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        border-color:var(--bdr);
        box-shadow:0 12px 34px rgba(24,24,27,0.12),inset 0 1px 0 rgba(255,255,255,0.94);
      }
      :host([data-light="true"]) #pulse-quick-palette::before,:host([data-light="true"]) #pulse-optics-popover::before{
        background:linear-gradient(90deg,transparent,rgba(255,255,255,0.96),transparent);
      }
      .pqp-tabs{
        display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:var(--rail);border:1px solid var(--bdr);flex:none;
      }
      .pqp-tabs button{
        padding:3px 8px;border-radius:5px;font-size:11px;font-weight:500;color:var(--sec);
        transition:background-color .13s ease,color .13s ease;
      }
      .pqp-tabs button:hover{color:var(--fg)}
      .pqp-tabs button[aria-selected="true"]{
        background:var(--card);color:var(--fg);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,0.22);
      }
      :host([data-light="true"]) .pqp-tabs button[aria-selected="true"]{
        background:#ffffff;box-shadow:0 1px 2px rgba(24,24,27,0.08);
      }
      .pqp-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--bdr)}
      #pqp-search{flex:1;min-width:0;font-size:12.5px;color:var(--fg);outline:none}
      #pqp-search::placeholder{color:var(--ter)}
      .pqp-close{width:24px;height:24px;border-radius:6px;color:var(--ter);display:grid;place-items:center}
      .pqp-close:hover{background:var(--hover);color:var(--fg)}
      .pqp-list{max-height:224px;overflow-y:auto;padding:6px;display:grid;gap:2px;scrollbar-width:thin}
      .pqp-item{
        position:relative;display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:8px;text-align:left;
        border:1px solid transparent;background:transparent;transition:background-color .12s,border-color .12s;
      }
      .pqp-item:hover,.pqp-item[aria-selected="true"]{
        background:linear-gradient(90deg,color-mix(in srgb,var(--fg) 6.5%,transparent),color-mix(in srgb,var(--fg) 2%,transparent) 78%,transparent);
        border-color:color-mix(in srgb,var(--fg) 11%,transparent);
      }
      .pqp-item[aria-selected="true"]::before{
        content:'';position:absolute;left:2px;top:50%;transform:translateY(-50%);
        width:2px;height:14px;border-radius:99px;pointer-events:none;
        background:linear-gradient(180deg,#f4f4f5,#a1a1aa);box-shadow:0 0 5px rgba(244,244,245,0.28);
      }
      :host([data-light="true"]) .pqp-item[aria-selected="true"]::before{
        background:linear-gradient(180deg,#27272a,#52525b);box-shadow:none;
      }
      .pqp-ic{width:24px;height:24px;border-radius:6px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);display:grid;place-items:center;flex:none}
      .pqp-item[aria-selected="true"] .pqp-ic{color:var(--fg)}
      #pulse-quote-layer{position:fixed;inset:0;pointer-events:none;z-index:30}
      .pqc-strip{
        position:fixed;pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:6px;
        max-height:58px;overflow-y:auto;scrollbar-width:none;padding:1px 0;
      }
      .pqc-strip[hidden]{display:none!important}
      .pqc-strip:not([data-open])::-webkit-scrollbar{display:none}
      .pqc-strip[data-open]{max-height:min(144px,20vh);scrollbar-width:thin}
      .pqc-strip>.pqc-chip[hidden]{display:none!important}
      .pqc-strip [data-fold-quotes]{height:24px;border-radius:12px;padding-inline:9px;color:var(--ac);background:var(--elev);border:1px solid var(--bdr)}
      .pqc-chip{
        display:inline-flex;align-items:center;max-width:min(260px,100%);height:24px;border-radius:99px;
        background:color-mix(in srgb,var(--elev) 94%,transparent);
        border:1px solid var(--bdr);box-shadow:0 2px 8px rgba(0,0,0,0.22),inset 0 1px 0 rgba(255,255,255,0.06);
        overflow:hidden;flex:0 1 auto;transition:border-color .14s,background-color .14s;
      }
      .pqc-strip .pqc-chip[data-picked]{background:color-mix(in srgb,var(--ac) 32%,var(--card));border-color:var(--ac);box-shadow:inset 0 0 0 1px var(--ac)}
      .pqc-chip:hover,.pqc-chip:focus-within{border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr))}
      :host([data-light="true"]) .pqc-chip{background:color-mix(in srgb,var(--card) 96%,transparent);box-shadow:0 1px 6px rgba(24,24,27,0.08)}
      .pqc-main{
        display:inline-flex;align-items:center;gap:5px;min-width:0;height:100%;padding:0 6px 0 8px;
        background:transparent;border:0;outline:none;color:var(--fg);cursor:pointer;
        font:500 11px/1 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;white-space:nowrap;
      }
      .pqc-main:active{transform:scale(0.98)}
      .pqc-main svg{flex:none;color:var(--sec)}
      .pqc-txt{min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--fg)}
      .pqc-meta{flex:none;font-style:normal;font-size:10px;color:var(--ter);padding-left:4px;border-left:1px solid var(--bdr)}
      .pqc-del{
        display:inline-grid;place-items:center;width:20px;height:100%;padding:0 2px 0 0;flex:none;
        background:transparent;border:0;outline:none;color:var(--ter);cursor:pointer;
        transition:color .12s,background-color .12s;
      }
      .pqc-del:hover,.pqc-del:focus-visible{color:#f47280;background:rgba(244,114,128,0.12)}
      :host([data-light="true"]) .pqc-del:hover,:host([data-light="true"]) .pqc-del:focus-visible{color:#be123c;background:rgba(190,18,60,0.08)}
      #pulse-quote-popover{
        position:fixed;pointer-events:auto;z-index:2147482520;border-radius:14px;overflow:hidden;
        background:linear-gradient(180deg,rgba(255,255,255,0.04),transparent 36%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid var(--bdr);
        box-shadow:0 18px 44px rgba(0,0,0,0.52),inset 0 1px 0 rgba(255,255,255,0.07);
      }
      #pulse-quote-popover[hidden]{display:none!important}
      #pulse-grill-tip{
        position:fixed;pointer-events:auto;z-index:31;display:inline-flex;align-items:center;gap:6px;
        padding:4px 10px;border-radius:999px;font-size:11.5px;line-height:1.3;cursor:pointer;
        border:1px solid color-mix(in srgb,var(--accent,#9aa6cc) 42%,var(--line));
        background:color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);color:var(--fg);
        box-shadow:0 6px 18px rgba(0,0,0,0.34),inset 0 1px 0 rgba(255,255,255,0.06);
        transition:background .14s ease,border-color .14s ease,transform .12s ease;
      }
      #pulse-grill-tip[hidden]{display:none!important}
      #pulse-grill-tip:hover{border-color:color-mix(in srgb,var(--accent,#9aa6cc) 72%,var(--line));background:color-mix(in srgb,var(--accent,#9aa6cc) 14%,var(--card))}
      #pulse-grill-tip:active{transform:scale(.97)}
      #pulse-grill-tip:focus-visible{outline:2px solid var(--accent,#9aa6cc);outline-offset:1px}
      :host([data-light="true"]) #pulse-grill-tip{box-shadow:0 4px 14px rgba(24,24,27,0.12),inset 0 1px 0 rgba(255,255,255,0.9)}
      .pqc-chip.is-grill{
        background:color-mix(in srgb,var(--ac) 12%,var(--card));
        border-color:color-mix(in srgb,var(--ac) 44%,var(--bdr));box-shadow:inset 0 1px 0 var(--hover);
      }
      :host([data-light="true"]) .pqc-chip.is-grill{background:color-mix(in srgb,var(--ac) 7%,var(--card))}
      .is-grill .pqc-main{padding:0 4px 0 8px;gap:6px;font-weight:600}
      .is-grill .pqc-main svg{color:color-mix(in srgb,var(--ac) 68%,var(--fg))}
      .is-grill .pqc-main svg:last-child{color:var(--sec)}
      .is-grill .pqc-del{padding:0;width:22px;color:var(--sec)}
      .is-grill .pqc-main:hover,.is-grill .pqc-main[aria-expanded="true"]{background:var(--active)}
      .is-grill button:focus-visible,#pulse-grill-pop button:focus-visible{outline:2px solid var(--ac);outline-offset:-2px;border-radius:8px}
      #pulse-grill-pop{
        position:fixed;pointer-events:auto;z-index:37;max-height:calc(100vh - 24px);overflow:auto;
        border:1px solid color-mix(in srgb,var(--ac) 17%,var(--bdr));border-radius:16px;
        background:radial-gradient(ellipse at 4% 0,color-mix(in srgb,var(--ac) 10%,transparent),transparent 54%),color-mix(in srgb,var(--card) 97%,transparent);
        backdrop-filter:blur(24px) saturate(135%);box-shadow:var(--sh-float);
        --ink:color-mix(in srgb,var(--sec) 80%,var(--fg));
      }
      #pulse-grill-pop .pqe-head{border:0;padding:12px 12px 6px 16px}
      #pulse-grill-pop .pqe-title{gap:8px;font-size:13px}
      #pulse-grill-pop .pqe-title em{color:var(--ink);border-radius:20px;padding:2px 7px;background:var(--hover)}
      .pgp-modes{display:grid;gap:3px;padding:4px 8px 10px}
      .pgp-mode{
        display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:10px;
        border:1px solid transparent;background:transparent;color:var(--fg);cursor:pointer;text-align:left;
        font:500 12px/1.35 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;
        transition:background-color .14s,border-color .14s;
      }
      .pgp-mode small{font-size:11px;color:var(--ink)}
      .pgp-mode svg{flex:none;color:var(--ink)}
      .pgp-mode svg:last-child{margin-left:auto;visibility:hidden}
      .pgp-mode:hover{background:var(--hover)}
      .pgp-mode[aria-pressed="true"]{border-color:color-mix(in srgb,var(--ac) 48%,transparent);background:color-mix(in srgb,var(--ac) 14%,transparent)}
      .pgp-mode[aria-pressed="true"] svg{visibility:visible;color:color-mix(in srgb,var(--ac) 72%,var(--fg))}
      .pgp-mode:active,.is-grill .pqc-del:active{background:var(--active);transform:scale(.985)}
      .pgp-rules{margin:0 16px;padding-top:10px;border-top:1px solid var(--bdr);font-size:11px;font-weight:600}
      .pgp-prev{margin:5px 16px 0;min-height:6.4em;font-size:11.5px;line-height:1.6;color:var(--ink);overflow-wrap:anywhere;user-select:text}
      #pulse-grill-pop .pqe-hint{color:var(--ink);padding-left:4px}
      .pgp-rm:hover{color:color-mix(in srgb,#f43f5e 65%,var(--fg));border-color:#f43f5e77}
      @media(max-height:560px){
        #pulse-grill-pop .pqe-head,#pulse-grill-pop .pqe-foot{padding-block:5px}
        .pgp-modes{padding-block:0 5px}
        .pgp-mode{padding-block:5px}
        .pgp-rules{padding-top:5px}
        .pgp-prev{margin-top:3px;line-height:1.45;min-height:5.8em}
      }
      :host([data-light="true"]) #pulse-quote-popover{
        background:linear-gradient(180deg,rgba(255,255,255,0.88),transparent 38%),color-mix(in srgb,var(--card) 96%,transparent);
        box-shadow:0 14px 34px rgba(24,24,27,0.14),inset 0 1px 0 rgba(255,255,255,0.96);
      }
      .pqe-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--bdr)}
      .pqe-title{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--fg)}
      .pqe-ic{width:22px;height:22px;border-radius:6px;display:grid;place-items:center;background:var(--elev);border:1px solid var(--bdr);color:var(--sec)}
      .pqe-title em{font-style:normal;font-size:10.5px;color:var(--ter);padding:1px 6px;border-radius:99px;background:var(--elev);border:1px solid var(--bdr)}
      .pqe-well{
        margin:10px 12px 0;border-radius:10px;overflow:hidden;
        background:color-mix(in srgb,var(--rail) 88%,transparent);
        border:1px solid var(--bdr);transition:border-color .14s,box-shadow .14s;
      }
      .pqe-well:focus-within{border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr));box-shadow:0 0 0 2px color-mix(in srgb,var(--ac) 14%,transparent)}
      .pqe-ta{
        display:block;width:100%;min-height:108px;max-height:220px;padding:10px 12px;border:0;outline:none;resize:none;
        background:transparent;color:var(--fg);font:12.5px/1.58 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;box-sizing:border-box;scrollbar-width:thin;
      }
      .pqe-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px 10px}
      .pqe-hint{font-size:10.5px;color:var(--ter);min-width:0}
      .pqe-hint kbd{font:500 9.5px/1.2 Consolas,monospace;padding:1px 4px;border-radius:4px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec)}
      .pqe-err{font-size:11px;color:#f47280;min-width:0}
      :host([data-light="true"]) .pqe-err{color:#be123c}
      .pqe-acts{display:inline-flex;gap:6px;flex:none}
      .pqe-btn{
        padding:4.5px 12px;border-radius:7px;font-size:11.5px;font-weight:500;cursor:pointer;
        background:var(--elev);border:1px solid var(--bdr);color:var(--sec);
        transition:color .12s,border-color .12s,background-color .12s,transform .1s;
      }
      .pqe-btn:hover,.pqe-btn:focus-visible{color:var(--fg);border-color:color-mix(in srgb,var(--ac) 48%,var(--bdr));outline:none}
      .pqe-btn:active{transform:scale(0.97)}
      .pqe-btn.is-pri{background:color-mix(in srgb,var(--ac) 22%,var(--card));border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr));color:var(--fg)}
      .pqp-main{flex:1;min-width:0;display:grid;gap:1px}
      .pqp-main b{font-size:12px;color:var(--fg);font-weight:500}
      .pqp-main small{font-size:11px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pqp-tag{flex:none;font:10.5px/1.2 Consolas,monospace;color:var(--sec);background:var(--elev);border:1px solid var(--bdr);padding:2px 6px;border-radius:5px}
      .pqp-empty{padding:20px 12px;text-align:center;font-size:12px;color:var(--sec)}
      .pqp-foot{
        display:flex;justify-content:space-between;gap:8px;padding:7px 12px;font-size:10.5px;color:var(--ter);
        background:var(--rail);border-top:1px solid var(--bdr);
      }
      .pqp-foot kbd{
        font:500 10px/1.2 Consolas,monospace;padding:1px 4px;border-radius:4px;
        background:var(--elev);border:1px solid var(--bdr);color:var(--sec);margin-right:3px;
      }

      /* Right-Edge Turn Minimap Outline Rail */
      #pulse-turn-rail{
        position:fixed;right:10px;top:50%;transform:translateY(-50%);pointer-events:auto;z-index:16;
        display:flex;flex-direction:column;align-items:center;gap:5px;padding:6px 4px;border-radius:8px;
        background:color-mix(in srgb,var(--card) 90%,transparent);backdrop-filter:blur(12px);border:1px solid var(--bdr);
        opacity:.30;transition:opacity .15s ease;
      }
      #pulse-turn-rail[data-split-hidden="1"]{display:none!important}
      #pulse-turn-rail:hover,#pulse-turn-rail:focus-within{opacity:1;box-shadow:var(--sh-float)}
      #pulse-turn-rail .ptr-dots{display:flex;flex-direction:column;gap:5px;max-height:240px;overflow:hidden;padding:2px 0}
      #pulse-turn-rail .ptr-dot{width:6px;height:6px;padding:0;border-radius:50%;background:var(--ter);opacity:.55;transition:transform .12s,opacity .12s}
      #pulse-turn-rail .ptr-dot[data-role="user"]{background:var(--fg);opacity:.65}
      #pulse-turn-rail .ptr-dot[data-bookmarked="true"]{background:#e5a93c!important;opacity:1!important;transform:scale(1.32)}
      #pulse-turn-rail .ptr-dot:hover,#pulse-turn-rail .ptr-dot[aria-current="true"]{transform:scale(1.45);opacity:1;background:var(--fg)}
      #pulse-turn-rail .ptr-act{width:20px;height:20px;padding:0;border-radius:5px;color:var(--sec);display:grid;place-items:center}
      #pulse-turn-rail .ptr-bm-jump{color:#e5a93c}
      #pulse-turn-rail .ptr-act:hover{background:var(--hover);color:var(--fg)}
      #pulse-rail-tip{
        position:fixed;pointer-events:none;z-index:17;max-width:248px;padding:5.5px 10px;border-radius:8px;
        background:linear-gradient(180deg,rgba(255,255,255,0.04),transparent 58%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid color-mix(in srgb,var(--fg) 10%,transparent);
        color:var(--fg);font-size:11px;box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.08);
      }
      :host([data-light="true"]) #pulse-rail-tip{
        background:linear-gradient(180deg,rgba(255,255,255,0.44),transparent 58%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);border-color:rgba(24,24,27,0.11);
        box-shadow:0 4px 16px rgba(24,24,27,0.09),inset 0 1px 0 rgba(255,255,255,0.92);
      }
      #pulse-right-dock[data-quote-yield]{visibility:hidden!important}
      #pulse-selection-btw{
        position:fixed;pointer-events:auto;z-index:28;display:inline-flex;align-items:center;width:max-content;white-space:nowrap;gap:2px;padding:3px;border-radius:18px;
        background:var(--card);border:1px solid color-mix(in srgb,var(--fg) 12%,transparent);box-shadow:0 4px 16px #1112;
      }
      #cp-handle{display:none;pointer-events:none;position:fixed;z-index:28;box-sizing:border-box;width:32px;height:32px;place-items:center;
        color:#9db5ff;background:var(--card);border-radius:50%;box-shadow:0 3px 9px #1c2d5319,inset 0 0 0 1px #8493ae3b}
      :host([data-light=true]) #cp-handle{color:#4262db}
      #cp-handle svg{width:18px;height:18px}
      #pulse-selection-btw[data-hold]{visibility:hidden;pointer-events:none}
      #pulse-selection-btw[data-hold]:not([hidden]) + #cp-handle{display:grid}
      #pulse-selection-btw[data-joint]{background:none;border:none;box-shadow:none;padding:0}
      #pulse-selection-btw[data-joint]::before{content:'';width:1px;height:16px;background:currentColor;opacity:.18;margin:0 4px}
      #pulse-selection-btw[data-joint=wrap]{padding:0 5.5px}
      #pulse-selection-btw[data-joint=wrap]::before{position:absolute;top:-3px;left:0;width:95%;height:1px}
      #pulse-selection-btw button{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 9px;border-radius:14px;font:500 12px/1.2 'Segoe UI',system-ui,sans-serif;color:var(--fg)}
      #pulse-selection-btw button:hover{background:color-mix(in srgb,currentColor 7%,transparent)}

      /* Precision Optical Popover (14px Anodized Glass + Specular Rim + Recessed Lens Well) */
      #pulse-optics-popover{
        position:fixed;pointer-events:auto;width:420px;max-width:calc(100vw - 24px);
        max-height:calc(100vh - 24px);padding:16px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;box-sizing:border-box;
        border-radius:14px;
        background:
          radial-gradient(ellipse 56% 42% at 50% -14%,rgba(165,180,252,0.08),transparent 72%),
          linear-gradient(180deg,rgba(255,255,255,0.03),transparent 30%),
          color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid color-mix(in srgb,var(--fg) 10%,transparent);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.06);z-index:30;
      }
      #pulse-optics-popover::before{
        content:'';position:absolute;left:14%;right:14%;top:0;height:1px;pointer-events:none;
        background:linear-gradient(90deg,transparent,rgba(226,232,255,0.38),transparent);
      }
      .pv-head,.pv-foot,.pv-big-row,.pv-qrow-top,.pv-speed-top,.pv-quota-summary{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pv-kicker{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;font:600 12px/1.15 inherit;color:var(--fg);letter-spacing:-.01em}
      .pv-head-acts{display:flex;align-items:center;gap:6px}
      .pv-chip-btn{
        display:inline-flex;align-items:center;gap:4px;font-size:11px;padding:4px 9px;border-radius:6px;
        background:var(--elev);border:1px solid var(--bdr);color:var(--fg);font-weight:500;
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);
      }
      .pv-chip-btn:hover{background:var(--active)}
      .pv-chip-btn[data-ctx-cta="urgent"]{background:rgba(225,29,72,0.24);border-color:rgba(244,114,128,0.58);color:#ffe4e6;font-weight:600}
      .pv-chip-btn[data-ctx-cta="urgent"]:hover{background:rgba(225,29,72,0.34)}
      :host([data-light="true"]) .pv-chip-btn[data-ctx-cta="urgent"]{background:#be123c;border-color:#9f1239;color:#ffffff}
      .pv-icon-btn{width:24px;height:24px;border-radius:6px;color:var(--ter);display:grid;place-items:center}
      .pv-icon-btn:hover{background:var(--hover);color:var(--fg)}
      .pv-vial-layout{display:flex;gap:14px;margin-top:12px;align-items:center}
      .pv-vial-well{
        flex:none;width:112px;height:112px;display:grid;place-items:center;padding:0;border-radius:50%;
        background:transparent;border:0;box-shadow:none;
      }
      .pv-vial-well canvas{width:112px;height:112px;display:block}
      .pv-vial-main{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:8px}
      .pv-big-row strong{font-size:22px;font-weight:600;letter-spacing:-.03em;line-height:1}
      .pv-big-row span,.pv-sub-telemetry{font-size:11px;color:var(--sec)}
      .pv-sub-telemetry{display:flex;gap:5px;white-space:nowrap}
      .pv-seg-bar{display:flex;height:6px;border-radius:99px;overflow:hidden;background:var(--elev);gap:1px}
      .pv-seg-bar i{display:block;height:100%}
      .pv-slice-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
      .pv-slice-item{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:6px;background:var(--rail);border:1px solid var(--bdr);font-size:11px;white-space:nowrap}
      .pv-slice-item span{display:flex;align-items:center;gap:5px;color:var(--sec);white-space:nowrap}
      .pv-slice-item i{width:6px;height:6px;border-radius:50%;display:block;flex:none}
      .pv-slice-item b{font-weight:600;color:var(--fg);flex:none}
      .pv-foot{margin-top:12px;padding-top:10px;border-top:1px solid var(--bdr);font-size:11px;color:var(--sec)}
      .pv-link-btn{display:inline-flex;align-items:center;gap:4px;color:var(--fg);font-weight:500;font-size:11px}
      .pv-link-btn:hover{color:var(--ac)}
      .pv-quota-body{display:grid;gap:10px;margin-top:12px}
      .pv-kicker-wrap{display:inline-flex;align-items:center;gap:6px;min-width:0}
      .pv-plan-tag{
        padding:2px 6px;border-radius:5px;font:600 9.5px/1.2 Consolas,'Segoe UI',monospace;letter-spacing:.04em;
        color:var(--sec);background:var(--elev);border:1px solid var(--bdr);
      }
      .pv-quota-summary{
        padding:7px 10px;border-radius:8px;background:var(--rail);border:1px solid var(--bdr);
      }
      .pv-qstatus{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--fg)}
      .pv-qstatus i{width:6px;height:6px;border-radius:50%;background:var(--ter);flex:none}
      .pv-qstatus[data-tone="ok"] i{background:#22c55e}
      .pv-qstatus[data-tone="warn"] i{background:#f59e0b}
      .pv-qstatus[data-tone="crit"] i{background:#ef4444}
      .pv-qtoday{font-size:11px;color:var(--sec);font-variant-numeric:tabular-nums}
      .pv-qtoday b{color:var(--fg);font-weight:600}
      .pv-qcard{
        display:grid;gap:9px;padding:11px 12px;border-radius:10px;
        background:var(--rail);border:1px solid var(--bdr);
      }
      .pv-qrow-top{align-items:baseline}
      .pv-qrow-top span{font-size:12px;font-weight:500;color:var(--fg)}
      .pv-qcard-val{display:inline-flex;align-items:baseline;gap:6px;font-variant-numeric:tabular-nums}
      .pv-qcard-val strong{font-size:18px;font-weight:600;letter-spacing:-.02em;line-height:1;color:var(--fg)}
      .pv-qcard-val strong small{font-size:11px;font-weight:500;color:var(--sec);margin-left:1px}
      .pv-qrst{
        padding:2px 6px;border-radius:5px;font:500 10.5px/1.2 Consolas,'Segoe UI',monospace;
        color:var(--sec);background:var(--elev);border:1px solid var(--bdr);
      }
      .pv-qtrack{position:relative;height:6px;border-radius:99px;background:var(--elev);overflow:visible}
      .pv-qtrack i{display:block;height:100%;border-radius:99px}
      .pv-qtrack em{position:absolute;top:-2.5px;bottom:-2.5px;width:2px;border-radius:99px;background:var(--fg)}
      .pv-qmetrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .pv-qm-cell{
        display:grid;gap:2px;padding:6px 8px;border-radius:7px;min-width:0;
        background:color-mix(in srgb,var(--card) 78%,transparent);border:1px solid var(--bdr);
      }
      .pv-qm-lbl{font-size:10px;color:var(--ter);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pv-qm-val{font-size:12px;font-weight:600;color:var(--fg);line-height:1.25;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pv-qm-val[data-tone="ok"]{color:#4ade80}
      .pv-qm-val[data-tone="warn"]{color:#fbbf24}
      .pv-qm-sub{font-size:10px;color:var(--sec);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pv-qm-sub[data-tone="ok"]{color:#4ade80}
      .pv-qm-sub[data-tone="warn"]{color:#fbbf24}
      :host([data-light="true"]) .pv-qm-val[data-tone="ok"],:host([data-light="true"]) .pv-qm-sub[data-tone="ok"]{color:#15803d}
      :host([data-light="true"]) .pv-qm-val[data-tone="warn"],:host([data-light="true"]) .pv-qm-sub[data-tone="warn"]{color:#b45309}
      .pv-speed-top{margin-top:10px}
      .pv-speed-top strong{font-size:22px;font-weight:600;letter-spacing:-.02em}
      .pv-speed-top strong small{font-size:12px;font-weight:400;color:var(--sec)}
      .pv-speed-right{display:grid;text-align:right;font-size:11px;color:var(--sec);gap:2px}
      .pv-speed-right b{color:var(--fg);font-weight:600}
      .pv-tone-pill{display:inline-block;margin-left:6px;padding:2px 7px;border-radius:5px;font-size:11px;font-weight:500;background:var(--elev);color:var(--sec);border:1px solid var(--bdr)}
      .pv-tone-pill[data-tone="fast"]{color:#22c55e}
      .pv-tone-pill[data-tone="normal"]{color:#60a5fa}
      .pv-tone-pill[data-tone="slow"]{color:#d97706}
      .pv-tone-pill[data-tone="stalled"]{color:#ef4444}
      .pv-wave-box{height:66px;margin-top:10px;border-radius:8px;background:var(--rail);border:1px solid var(--bdr);padding:4px;overflow:hidden;cursor:crosshair}
      .pv-wave-box svg{width:100%;height:100%;display:block}
      .pv-xreadout{margin-top:6px;font-size:11px;color:var(--sec);background:var(--rail);border:1px solid var(--bdr);padding:5px 8px;border-radius:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pv-wave-legend{display:flex;gap:14px;margin-top:6px;font-size:11px;color:var(--ter)}
      .pv-wave-legend span{display:flex;align-items:center;gap:5px}
      .pv-wave-legend i{width:10px;height:2px;border-radius:2px;display:block}
      .pv-tool-stream{margin-top:12px;padding-top:10px;border-top:1px solid var(--bdr);display:grid;gap:6px}
      .pv-ts-head{display:flex;justify-content:space-between;font-size:11px;color:var(--sec)}
      .pv-ts-head b{color:var(--fg);font-weight:500}
      .pv-ts-list{display:flex;flex-wrap:wrap;gap:5px}
      .pv-ts-pill{display:inline-flex;align-items:center;gap:5px;padding:3px 7px;border-radius:5px;background:var(--rail);border:1px solid var(--bdr);font-size:11px;color:var(--fg)}
      .pv-ts-pill i{width:5px;height:5px;border-radius:50%;background:#22c55e;display:block}
      .pv-ts-pill[data-ok="false"] i{background:#ef4444}
      .pv-ts-pill small{color:var(--ter);font-size:10px}
      .pv-empty{font-size:12px;color:var(--ter);text-align:center;padding:12px 0;margin:0}

      /* 500px Non-Blocking Right-Slide Precision Atelier Drawer */
      #pulse-modal-backdrop{
        position:fixed;inset:0;pointer-events:none;z-index:40;display:flex;justify-content:flex-end;
        padding:40px 12px 12px;transition:opacity .15s ease;
      }
      #pulse-modal-backdrop[data-preview]{opacity:.12}
      #pulse-right-dock[inert]{z-index:41;pointer-events:none}
      @starting-style{#pulse-right-dock[inert]{opacity:0}}
      #pulse-modal{
        position:relative;pointer-events:auto;width:min(492px,94vw);height:100%;display:flex;flex-direction:column;
        border-radius:14px;overflow:hidden;opacity:1;
        background:
          linear-gradient(180deg,rgba(255,255,255,0.032),transparent 20%),
          color-mix(in srgb,var(--bg) var(--drawer-op,72%),transparent);
        backdrop-filter:var(--drawer-blur,blur(22px) saturate(125%));-webkit-backdrop-filter:var(--drawer-blur,blur(22px) saturate(125%));
        border:1px solid color-mix(in srgb,var(--fg) 10%,transparent);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.06);
      }
      :host([data-light="true"]) #pulse-modal{
        background:
          linear-gradient(180deg,rgba(255,255,255,0.44),transparent 24%),
          color-mix(in srgb,var(--bg) var(--drawer-op,72%),transparent);
        border-color:rgba(24,24,27,0.10);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.88);
      }
      :host([data-drawer-zero]) #pulse-modal,
      :host([data-light="true"][data-drawer-zero]) #pulse-modal{
        background:transparent!important;background-image:none!important;box-shadow:none!important;
      }
      :host([data-drawer-zero]) #pulse-modal::before{display:none!important}
      #pulse-modal::before{
        content:'';position:absolute;left:12%;right:12%;top:0;height:1px;pointer-events:none;z-index:3;
        background:linear-gradient(90deg,transparent,rgba(226,232,255,0.36),transparent);
      }
      :host([data-light="true"]) #pulse-modal::before{
        background:linear-gradient(90deg,transparent,rgba(255,255,255,0.95),transparent);
      }
      .pm-drawer-head{
        white-space:nowrap;display:flex;align-items:center;justify-content:space-between;gap:10px;
        padding:14px 18px 12px;border-bottom:1px solid color-mix(in srgb,var(--bdr) 78%,transparent);
        background:transparent;min-width:0;
      }
      .pm-brand{display:flex;align-items:center;gap:8px;min-width:0;flex:1}
      .pm-brand strong{font-size:13.5px;font-weight:600;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis}
      .pm-logo{
        width:25px;height:25px;border-radius:7px;
        background:radial-gradient(circle at 32% 28%,rgba(255,255,255,0.07),rgba(0,0,0,0.38));
        border:1px solid color-mix(in srgb,var(--fg) 12%,transparent);
        box-shadow:inset 0 1px 2px rgba(0,0,0,0.38);
        color:var(--fg);display:grid;place-items:center;
      }
      :host([data-light="true"]) .pm-logo{
        background:linear-gradient(180deg,#ffffff,#efeee9);
        box-shadow:0 1px 2px rgba(24,24,27,0.07),inset 0 1px 0 #ffffff;
      }
      .pm-ver-tag{font-size:10.5px;padding:1px 6px;border-radius:4px;background:color-mix(in srgb,var(--elev) 62%,transparent);color:var(--ter);border:1px solid var(--bdr);font-weight:500;flex:none}
      .pm-head-right{display:flex;align-items:center;gap:6px;flex:none}
      .pm-mini-seg{display:inline-flex;gap:2px;padding:2px;border-radius:6px;background:color-mix(in srgb,var(--elev) 62%,transparent);border:1px solid var(--bdr)}
      .pm-mini-seg[hidden]{display:none!important}
      .pm-mini-seg button{height:22px;padding:0 8px;border-radius:4px;font-size:11px;color:var(--sec);font-weight:500}
      .pm-mini-seg button:hover:not(:disabled){color:var(--fg);background:color-mix(in srgb,var(--fg) 7%,transparent)}
      .pm-mini-seg button[aria-pressed="true"]{background:color-mix(in srgb,var(--card) 88%,transparent);color:var(--fg);font-weight:600;border:1px solid var(--bdr);box-shadow:0 1px 2px rgba(0,0,0,0.18)}
      .pm-mini-seg button:disabled{opacity:.42;cursor:not-allowed}
      #pulse-modal :is(button,input,select,textarea):focus-visible{outline:1.5px solid color-mix(in srgb,var(--ac) 78%,transparent);outline-offset:1px}
      .pm-close{width:26px;height:26px;border-radius:6px;color:var(--ter);display:grid;place-items:center;flex:none}
      .pm-close:hover{background:var(--hover);color:var(--fg)}

      /* Linear / Apple Segmented Tab Rail (Monochrome Elevated Active State) */
      .pm-tabbar{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;
        margin:12px 18px 0;padding:3px;border-radius:8px;
        background:color-mix(in srgb,var(--elev) 60%,transparent);border:1px solid var(--bdr);
      }
      .pm-tabbar button{
        height:28px;border-radius:6px;font-size:12px;font-weight:500;color:var(--sec);background:transparent;
      }
      .pm-tabbar button[aria-selected="false"]{background:transparent;color:var(--sec)}
      .pm-tabbar button:hover{color:var(--fg)}
      .pm-tabbar button[aria-selected="true"]{
        background:var(--card);color:var(--fg);font-weight:600;
        box-shadow:0 1px 2px rgba(0,0,0,0.22),inset 0 1px 0 rgba(255,255,255,0.06);
      }
      :host([data-light="true"]) .pm-tabbar button[aria-selected="true"]{
        box-shadow:0 1px 2px rgba(24,24,27,0.08),0 0 0 1px rgba(24,24,27,0.04);
      }

      /* Elevated Scannable Drawer Cards & 2nd-Level Segmented Sub-Bar */
      .pm-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:14px 18px 22px;display:flex;flex-direction:column;gap:12px;scrollbar-width:thin;background:transparent}
      .pm-body > *{flex-shrink:0}
      .pm-subbar{
        display:flex;align-items:center;gap:4px;padding:0 0 8px;
        border-bottom:1px solid var(--bdr);margin-bottom:2px;flex:none;
      }
      .pm-subbar button{
        padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:500;color:var(--sec);
        border:1px solid transparent;transition:background-color .12s,color .12s,border-color .12s;
      }
      .pm-subbar button:hover{color:var(--fg);background:var(--hover)}
      .pm-subbar button[aria-selected="true"]{
        background:var(--card);color:var(--fg);font-weight:600;border-color:var(--bdr);
        box-shadow:0 1px 2px rgba(0,0,0,0.16);
      }
      .pm-kpi-grid{display:grid;gap:8px}
      .pm-kpi-2{grid-template-columns:repeat(2,minmax(0,1fr))}
      .pm-kpi{
        position:relative;overflow:hidden;
        padding:9px 12px 10px;border-radius:10px;
        background:color-mix(in srgb,var(--card) calc(var(--drawer-op,72%) * 0.90),transparent);
        border:1px solid var(--bdr);box-shadow:inset 0 1px 0 rgba(255,255,255,0.05);
        display:grid;gap:2px;
      }
      :host([data-light="true"]) .pm-kpi{
        background:color-mix(in srgb,var(--card) calc(var(--drawer-op,72%) * 0.92),transparent);
        box-shadow:0 1px 2px rgba(24,24,27,0.04),inset 0 1px 0 rgba(255,255,255,0.72);
      }
      .pm-kpi span{font-size:11px;color:var(--ter)}
      .pm-kpi strong{font-size:19px;font-weight:600;letter-spacing:-.025em;line-height:1.1;color:var(--fg)}
      .pm-kpi-warn{border-color:rgba(229,195,122,0.42)}
      .pm-kpi-warn strong{color:#e5c37a}
      :host([data-light="true"]) .pm-kpi-warn strong{color:#b45309}
      .pm-kpi strong small{font-size:11px;font-weight:400;color:var(--sec)}
      .pm-kpi small{font-size:11px;color:var(--sec);overflow-wrap:anywhere}
      .pm-card{
        position:relative;overflow:hidden;flex-shrink:0;
        padding:14px 15px;border-radius:11px;
        background:color-mix(in srgb,var(--card) calc(var(--drawer-op,72%) * 0.90),transparent);
        border:1px solid var(--bdr);box-shadow:inset 0 1px 0 rgba(255,255,255,0.045);
        display:grid;gap:11px;
      }
      .pm-card.pm-card-grow{display:flex;flex-direction:column}
      :host([data-light="true"]) .pm-card{
        background:color-mix(in srgb,var(--card) calc(var(--drawer-op,72%) * 0.92),transparent);
        box-shadow:0 1px 3px rgba(24,24,27,0.04),inset 0 1px 0 rgba(255,255,255,0.72);
      }
      .pm-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pm-card-head h3{margin:0;font-size:13px;font-weight:600;color:var(--fg);letter-spacing:-.01em}
      .pm-pill-tag{font-size:11px;padding:2px 7px;border-radius:5px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);font-weight:500}
      .pm-hint{margin:0;font-size:12px;color:var(--sec);line-height:1.5}
      .pm-notice{padding:8px 10px;border-radius:6px;background:var(--elev);border:1px solid var(--bdr);color:var(--fg);font-size:11.5px}
      .pm-btn-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .pm-preview-box{display:flex;flex-direction:column;gap:7px;padding-top:2px;border-top:1px solid color-mix(in srgb,var(--fg) 6%,transparent)}
      .pm-preview-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted)}
      .pm-preview-head b{font-weight:600;color:var(--fg)}
      .pm-preview-acts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
      .pm-preview-acts button{height:27px;padding:0 6px;border-radius:7px;border:1px solid color-mix(in srgb,var(--fg) 9%,transparent);background:color-mix(in srgb,var(--fg) 3%,transparent);color:var(--muted);font-size:11px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .15s,border-color .15s,color .15s}
      .pm-preview-acts button:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 7%,transparent)}
      .pm-preview-acts button[aria-pressed="true"]{color:var(--fg);font-weight:600;background:color-mix(in srgb,var(--ac) 18%,transparent);border-color:color-mix(in srgb,var(--ac) 48%,transparent)}
      :host([data-light="true"]) .pm-preview-acts button{color:#3f3f46;background:rgba(24,24,27,0.045);border-color:rgba(24,24,27,0.13);font-weight:500}
      :host([data-light="true"]) .pm-preview-acts button:hover{color:#18181b;background:rgba(24,24,27,0.08)}
      :host([data-light="true"]) .pm-preview-acts button[aria-pressed="true"]{color:var(--fg);background:#ffffff;border-color:color-mix(in srgb,var(--ac) 48%,rgba(24,24,27,0.28));box-shadow:0 1px 3px rgba(24,24,27,0.08)}
      .pm-primary-btn{
        display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:6px;
        background:var(--fg);color:var(--bg);font-size:11.5px;font-weight:600;
      }
      .pm-primary-btn:hover{opacity:.9}
      .pm-ghost-btn,.pm-pill-btn{
        display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:6px;
        border:1px solid var(--bdr);background:transparent;font-size:11.5px;font-weight:500;color:var(--sec);white-space:nowrap;
      }
      .pm-ghost-btn:disabled,.pm-pill-btn:disabled{opacity:.42;cursor:not-allowed}
      .pm-ghost-btn:hover:not(:disabled),.pm-pill-btn:hover:not(:disabled){background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-pill-btn[aria-pressed="true"],.pm-ghost-btn[aria-pressed="true"]{
        background:var(--active);color:var(--fg);font-weight:600;
        border-color:color-mix(in srgb,var(--fg) 26%,transparent);
      }
      .pm-quota-stack{display:grid;gap:10px}
      .pm-quota-stack .pm-empty[role="status"],.pv-quota-body .pv-empty[role="status"]{color:var(--sec);padding:3px 0;line-height:1.55;text-wrap:balance}
      .pm-qtrack{position:relative;height:5px;border-radius:99px;background:var(--elev)}
      .pm-qtrack i{display:block;height:100%;border-radius:99px}
      .pm-qtrack em{position:absolute;top:-2.5px;bottom:-2.5px;width:2px;background:var(--fg);border-radius:99px}
      .pm-sub-note{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:11px;color:var(--ter)}

      /* Monochrome Data Bars (24h Cadence & Workspace Compute) */
      .pm-hour-bars{height:80px;display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;align-items:end;padding-top:4px}
      .pm-hbar{height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;padding:0}
      .pm-hbar i{display:block;width:100%;min-height:3px;border-radius:2px 2px 1px 1px;background:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-hbar.is-peak i{background:var(--ac)}
      .pm-hbar[aria-pressed="true"] i,.pm-hbar:hover i{background:var(--fg)}
      .pm-hbar span{font-size:9.5px;height:11px;line-height:11px;color:var(--ter)}
      .pm-bar-readout{font-size:11.5px;color:var(--sec)}
      .pm-bar-readout b{color:var(--fg);font-weight:600}
      .pm-proj-grid{display:grid;gap:4px;min-width:0;margin:0 -8px}
      .pm-proj-item{display:grid;gap:5px;padding:7px 8px;min-width:0;border-radius:7px;background:transparent;text-align:left}
      .pm-proj-item:hover{background:var(--hover)}
      .pm-proj-top{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;min-width:0}
      .pm-proj-top strong{display:flex;align-items:center;gap:6px;min-width:0;font-weight:500;color:var(--fg)}
      .pm-proj-top em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-proj-top span{flex:none;font-size:11px;color:var(--sec)}
      .pm-proj-top b{color:var(--fg);font-weight:600}
      .pm-proj-track{height:4px;border-radius:99px;background:var(--elev);overflow:hidden}
      .pm-proj-track i{display:block;height:100%;border-radius:99px;background:color-mix(in srgb,var(--fg) 56%,transparent)}

      /* Clean Hairline Tables, Prompt Rows & Sessions */
      .pm-table-wrap{overflow-x:auto}
      .pm-table{width:100%;border-collapse:collapse;font-size:11px;text-align:left;font-variant-numeric:tabular-nums}
      .pm-table th{padding:4px 4px 8px;color:var(--ter);font-size:10.5px;font-weight:500;white-space:nowrap;border-bottom:1px solid var(--bdr)}
      .pm-table tbody tr{border-bottom:1px solid color-mix(in srgb,var(--bdr) 65%,transparent)}
      .pm-table tbody tr:last-child{border-bottom:0}
      .pm-table tbody tr:hover{background:var(--hover)}
      .pm-table td{padding:7px 4px;white-space:nowrap;color:var(--sec)}
      .pm-table th:first-child,.pm-table td:first-child{padding-left:2px;max-width:112px;overflow:hidden;text-overflow:ellipsis}
      .pm-table th:last-child,.pm-table td:last-child{padding-right:2px;text-align:right}
      .pm-table td b{color:var(--fg);font-weight:500}
      .pm-prompt-mgr{display:grid;gap:2px}
      .pm-pm-row{display:flex;align-items:center;gap:4px;border-radius:7px;transition:background-color .12s ease}
      .pm-pm-row.is-proj-pin{background:color-mix(in srgb,var(--ac) 6%,transparent)}
      .pm-pm-row.is-editing{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ac) 42%,var(--bdr))}
      .pm-pm-run{flex:1;min-width:0;display:grid;gap:2px;padding:7px 8px;margin-left:-8px;border-radius:7px;background:transparent;text-align:left}
      .pm-pm-run:hover{background:var(--hover)}
      .pm-pm-run span{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--fg);min-width:0}
      .pm-pm-run b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-pm-run small{font-size:11px;color:var(--ter);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-left:20px}
      .pm-proj-badge{font:500 9.5px/1.1 'Segoe UI',sans-serif;font-style:normal;padding:1.5px 5px;border-radius:4px;background:var(--elev);border:1px solid var(--bdr);color:var(--ter);flex:none}
      .pm-proj-badge{max-width:44%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-proj-badge.is-cur{color:var(--fg);border-color:color-mix(in srgb,var(--ac) 40%,var(--bdr));background:color-mix(in srgb,var(--ac) 14%,var(--elev))}
      .pm-pm-acts{display:inline-flex;align-items:center;gap:2px;flex:none}
      .pm-pm-act,.pm-pm-del{width:22px;height:22px;border-radius:5px;color:var(--ter);display:grid;place-items:center;flex:none}
      .pm-pm-act:hover:not(:disabled){background:var(--hover);color:var(--fg)}
      .pm-pm-act:disabled{opacity:.28;cursor:default}
      .pm-pm-del:hover{background:rgba(239,68,68,0.14);color:#ef4444}
      .pm-pproj-wrap{display:flex;align-items:center;gap:4px;min-width:0}
      .pm-pproj-wrap input{flex:1;min-width:0}
      .pm-var-chips{display:flex;flex-wrap:wrap;gap:4px}
      .pqp-item.is-proj-pin{background:color-mix(in srgb,var(--ac) 7%,transparent)}
      .pqp-tag.is-proj{color:var(--fg);border-color:color-mix(in srgb,var(--ac) 42%,var(--bdr));background:color-mix(in srgb,var(--ac) 14%,var(--elev))}
      .pm-add-prompt{display:grid;gap:8px;padding-top:10px;border-top:1px solid var(--bdr)}
      .pm-add-prompt input,.pm-add-prompt textarea,.pm-search{
        padding:6px 10px;border-radius:6px;background:var(--card);border:1px solid var(--bdr);
        font-size:12px;color:var(--fg);cursor:text;
      }
      .pm-search{width:168px}
      .pm-sessions{display:flex;flex-direction:column;gap:4px;max-height:clamp(128px,calc(100vh - 380px),360px);overflow-y:auto;overflow-x:hidden;padding-right:2px}
      .pm-sess-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:8px;background:transparent;border:1px solid transparent;transition:background-color .13s ease,border-color .13s ease}
      .pm-sess-row:hover{background:var(--hover);border-color:color-mix(in srgb,var(--fg) 7%,transparent)}
      .pm-sess-row[data-locked="true"]{background:var(--active);border-color:color-mix(in srgb,var(--ac) 34%,transparent)}
      .pm-sess-meta{min-width:0;flex:1;display:grid;gap:2px}
      .pm-sess-meta strong{font-size:12px;font-weight:500;color:var(--fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-sess-meta small{display:flex;align-items:center;gap:4px;font-size:11px;color:var(--ter);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-empty{font-size:12px;color:var(--ter);text-align:center;padding:12px 0;margin:0}
      .pm-tool-list,.pm-tool-row,.pm-tool-recent{display:grid;grid-template-columns:minmax(0,1fr)}
      .pm-tool-list{gap:10px}
      .pm-tool-more summary{cursor:pointer;color:var(--sec);font-size:11px}
      .pm-tool-more[open] summary{margin-bottom:9px}
      .pm-tool-row{gap:4px}
      .pm-tool-top{display:grid;grid-template-columns:minmax(0,1fr) auto 9em;align-items:center;gap:8px;font-size:11.5px}
      .pm-tool-top span:last-child{text-align:right}
      @media(max-width:400px){
        .pm-tool-top{grid-template-columns:minmax(0,1fr) auto}
        .pm-tool-top b{grid-column:1/-1}
      }
      .pm-tool-top b{font-weight:500;color:var(--fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pm-tool-top span{font-size:11px;color:var(--sec);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pm-tool-err{color:#e87d8a;font-weight:600;font-style:normal;flex:none}
      :host([data-light="true"]) .pm-tool-err{color:#be123c}
      .pm-tool-bar{height:3px;border-radius:99px;background:var(--elev);overflow:hidden}
      .pm-tool-bar i{display:block;height:100%;border-radius:99px;background:var(--ac)}
      .pm-tool-recent{gap:7px;padding-top:10px;border-top:1px solid var(--bdr)}
      .pm-tool-rhead{display:flex;justify-content:space-between;font-size:11px;color:var(--sec);margin-bottom:2px}
      .pm-tool-ritem{display:flex;align-items:center;gap:7px;font-size:11px;color:var(--sec)}
      .pm-tool-rdot{width:5px;height:5px;border-radius:50%;flex:none;background:#4ade80}
      .pm-tool-rdot[data-err="true"]{background:#e87d8a}
      .pm-tool-rname{color:var(--fg);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
      .pm-tool-rdur{font-variant-numeric:tabular-nums;color:var(--ter);flex:none}

      /* 4-Character Companion Cards (Clean 8px Architecture) */
      .pm-char-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .pm-char-card{
        position:relative;display:flex;align-items:center;gap:11px;padding:9px 11px;border-radius:10px;
        background:var(--card);border:1px solid var(--bdr);text-align:left;
        transition:background-color .15s ease,border-color .15s ease,box-shadow .15s ease,transform .12s ease;
      }
      .pm-char-card:hover:not(:disabled){background:var(--hover);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-char-card:active:not(:disabled){transform:scale(0.985)}
      .pm-char-card[aria-pressed="true"]{
        background:linear-gradient(180deg,color-mix(in srgb,var(--fg) 4%,var(--active)),var(--active));
        border-color:color-mix(in srgb,var(--ac) 42%,var(--bdr));
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.07),0 4px 14px rgba(0,0,0,0.18);
      }
      :host([data-light="true"]) .pm-char-card[aria-pressed="true"]{
        background:linear-gradient(180deg,#ffffff,#f3f4f8);
        border-color:rgba(24,24,27,0.28);
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.96),0 3px 10px rgba(24,24,27,0.06);
      }
      .pm-char-card[data-unavail="true"]{opacity:.42;cursor:not-allowed}
      .pm-char-stage{
        width:80px;height:66px;flex:none;border-radius:9px;display:grid;place-items:center;overflow:hidden;
        background:
          radial-gradient(ellipse 74% 58% at 50% 82%,rgba(255,255,255,0.055),transparent 72%),
          radial-gradient(circle at 38% 24%,rgba(255,255,255,0.04),rgba(0,0,0,0.46));
        border:1px solid rgba(255,255,255,0.085);
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.06),inset 0 2px 10px rgba(0,0,0,0.46);
      }
      :host([data-light="true"]) .pm-char-stage{
        background:
          radial-gradient(ellipse 74% 58% at 50% 82%,rgba(24,24,27,0.04),transparent 72%),
          radial-gradient(circle at 38% 24%,#ffffff,#efeff3);
        border-color:rgba(24,24,27,0.095);
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.95),inset 0 1px 6px rgba(24,24,27,0.06);
      }
      .pm-char-card canvas{width:76px;height:64px;display:block}
      .pm-char-info{min-width:0;flex:1;display:grid;gap:3px}
      .pm-char-line{display:flex;align-items:center;gap:8px;min-width:0}
      .pm-char-line strong{font-size:12px;font-weight:500;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-char-info small{font-size:10.8px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-tint-dot{width:6px;height:6px;border-radius:50%;display:inline-block;margin-right:4px;vertical-align:0;box-shadow:0 0 5px currentColor}
      :host([data-light="true"]) .pm-tint-dot{box-shadow:0 0 0 1px rgba(24,24,27,0.28)}
      .pm-bond-bar{height:2.5px;border-radius:99px;background:color-mix(in srgb,var(--fg) 10%,transparent);overflow:hidden}
      .pm-bond-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--ac) 58%,transparent),var(--ac));transition:width .24s ease}

      /* Companion Atelier: Precision Prism Scale, Boutique Wardrobe Studio & Dossier Honors */
      .pm-pomo-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .pm-pomo-acts{display:inline-flex;align-items:center;gap:6px}
      .pm-prism-wrap{display:inline-flex;align-items:center;flex:none;margin-left:auto}
      .pm-star-bar{height:2px;border-radius:99px;background:color-mix(in srgb,var(--fg) 10%,transparent);overflow:hidden}
      .pm-star-bar i{display:block;height:100%;background:linear-gradient(90deg,color-mix(in srgb,#e4d3b0 60%,var(--ac)),#e4d3b0);border-radius:99px}
      :host([data-light="true"]) .pm-star-bar i{background:linear-gradient(90deg,color-mix(in srgb,#9f7f45 65%,var(--ac)),#9f7f45)}
      .pm-wardrobe-card{gap:11px}
      .pm-wf-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}
      .pm-wf-pill{
        display:grid;justify-items:center;gap:5px;padding:7px 4px;border-radius:9px;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);
        transition:background-color .14s ease,border-color .14s ease,color .14s ease;
      }
      .pm-wf-pill:hover{background:var(--hover);color:var(--fg)}
      .pm-wf-pill[aria-pressed="true"]{
        background:color-mix(in srgb,var(--ac) 13%,var(--elev));
        border-color:color-mix(in srgb,var(--ac) 46%,var(--bdr));color:var(--fg);
      }
      .pm-wf-name{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:500;white-space:nowrap}
      .pm-wf-pill[aria-pressed="true"] .pm-wf-name{font-weight:600}
      .pm-wf-name i{width:5px;height:5px;border-radius:50%;flex:none}
      .pm-wardrobe-hero{
        display:grid;grid-template-columns:116px minmax(0,1fr);gap:12px;align-items:center;
        padding:10px 12px;border-radius:11px;background:var(--elev);border:1px solid var(--bdr);
      }
      .pm-wardrobe-stage{
        width:116px;height:90px;border-radius:9px;display:grid;place-items:center;position:relative;overflow:hidden;
        background:radial-gradient(ellipse 68% 54% at 50% 66%,color-mix(in srgb,var(--ac) 15%,transparent),transparent 74%),var(--rail);
        border:1px solid var(--bdr);
      }
      .pm-wardrobe-stage::after{
        content:'';position:absolute;left:18px;right:18px;bottom:10px;height:1px;
        background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--fg) 16%,transparent),transparent);
      }
      .pm-wardrobe-info{display:grid;gap:6px;min-width:0}
      .pm-wardrobe-title{display:flex;align-items:baseline;justify-content:space-between;gap:6px}
      .pm-wardrobe-title b{font-size:12.5px;font-weight:600;color:var(--fg);letter-spacing:-.01em}
      .pm-wardrobe-tier{font:500 10px/1 Consolas,monospace;color:var(--ter)}
      .pm-wardrobe-prism{display:flex;align-items:center;min-height:11px}
      .pm-wardrobe-tags{display:flex;flex-wrap:wrap;gap:5px;padding-top:1px}
      .pm-wardrobe-tags span{
        font-size:10px;line-height:1.2;padding:2.5px 7px;border-radius:6px;
        background:var(--rail);border:1px solid var(--bdr);color:var(--fg);
      }
      .pm-wardrobe-tags span[data-empty="true"]{color:var(--ter)}
      .pm-slot-seg{
        display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;
        border-radius:9px;background:var(--rail);border:1px solid var(--bdr);
      }
      .pm-slot-seg button{
        display:inline-flex;align-items:center;justify-content:center;gap:4px;
        height:26px;border-radius:6.5px;font-size:11px;font-weight:500;color:var(--sec);
        background:transparent;border:1px solid transparent;
        transition:background-color .13s ease,color .13s ease,border-color .13s ease;
      }
      .pm-slot-seg button:hover{color:var(--fg)}
      .pm-slot-seg button[aria-selected="true"]{
        background:var(--elev);border-color:color-mix(in srgb,var(--fg) 13%,transparent);
        color:var(--fg);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,0.16);
      }
      :host([data-light="true"]) .pm-slot-seg button[aria-selected="true"]{box-shadow:0 1px 2px rgba(24,24,27,0.06)}
      .pm-slot-seg em{font:500 9.5px/1 Consolas,monospace;font-style:normal;color:var(--ter)}
      .pm-slot-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .pm-acc-tile{
        display:grid;gap:3px;min-height:38px;align-content:center;padding:7px 9px;border-radius:8px;text-align:left;
        background:var(--rail);border:1px solid var(--bdr);color:var(--fg);
        transition:background-color .13s ease,border-color .13s ease;
      }
      .pm-acc-tile:hover:not(:disabled){background:var(--hover);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-acc-tile[aria-pressed="true"]{background:color-mix(in srgb,var(--ac) 14%,var(--elev));border-color:color-mix(in srgb,var(--ac) 50%,transparent)}
      .pm-acc-tile:disabled{opacity:.46;cursor:not-allowed}
      .pm-acc-tile-row{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:11.5px;font-weight:500}
      .pm-acc-tile[aria-pressed="true"] .pm-acc-tile-row{font-weight:600}
      .pm-acc-tile-row .cp-ic{color:var(--ac);flex:none}
      .pm-acc-tile:disabled .pm-acc-tile-row .cp-ic{color:var(--ter)}
      .pm-acc-tile small{font-size:9.5px;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-rare-list{display:grid;gap:6px}
      .pm-rare-tile{
        display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:9px;
        background:var(--rail);border:1px solid var(--bdr);color:var(--fg);font-size:11.5px;font-weight:500;
        transition:background-color .13s ease,border-color .13s ease;
      }
      .pm-rare-tile:hover:not(:disabled){background:var(--hover)}
      .pm-rare-tile[aria-pressed="true"]{background:color-mix(in srgb,var(--ac) 14%,var(--elev));border-color:color-mix(in srgb,var(--ac) 50%,transparent);font-weight:600}
      .pm-rare-tile:disabled{opacity:.48;cursor:not-allowed}
      .pm-rare-l{display:inline-flex;align-items:center;gap:6px;min-width:0}
      .pm-rare-r{display:inline-flex;align-items:center;gap:5px;color:var(--ter);flex:none}
      .pm-rare-r small{font-size:10px;color:var(--ter)}
      .pm-rare-tile[aria-pressed="true"] .pm-rare-r{color:var(--ac)}
      .pm-rare-tile[aria-pressed="true"] .pm-rare-r small{color:var(--ac)}
      .pm-dossier-card{gap:10px}
      .pm-dossier-head{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}
      .pm-dossier-id{display:grid;gap:3px;min-width:0}
      .pm-dossier-k{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--ter);letter-spacing:.03em}
      .pm-dossier-tier{font-size:13.5px;font-weight:600;color:var(--fg);letter-spacing:-.01em}
      .pm-dossier-xp{font:500 10.5px/1 Consolas,monospace;color:var(--ter)}
      .pm-dossier-metrics{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;
        padding:8px 2px 2px;
      }
      .pm-dossier-metrics>div{
        display:grid;gap:2px;padding:6px 8px;border-radius:8px;background:var(--rail);border:1px solid var(--bdr);
      }
      .pm-dossier-metrics small{font-size:9.5px;color:var(--ter)}
      .pm-dossier-metrics b{font:600 11.5px/1.2 Consolas,'Segoe UI Variable',sans-serif;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-card.is-dd-open{overflow:visible;z-index:20}
      .pm-title-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:11.5px;color:var(--sec)}
      .pm-dd{position:relative;flex:none}
      .pm-dd-trigger{
        display:inline-flex;align-items:center;justify-content:space-between;gap:8px;
        min-width:186px;max-width:246px;height:30px;padding:0 9px 0 11px;border-radius:8px;
        background:linear-gradient(180deg,rgba(255,255,255,0.036),transparent 55%),var(--elev);
        border:1px solid var(--bdr);color:var(--fg);cursor:pointer;
        box-shadow:inset 0 1px 0 rgba(255,255,255,0.05);
        transition:border-color .15s ease,background-color .15s ease,box-shadow .15s ease;
      }
      .pm-dd-trigger:hover{border-color:color-mix(in srgb,var(--fg) 22%,var(--bdr));background:var(--hover)}
      .pm-dd-trigger[aria-expanded="true"]{
        border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr));
        box-shadow:0 0 0 2.5px color-mix(in srgb,var(--ac) 14%,transparent),inset 0 1px 0 rgba(255,255,255,0.08);
      }
      .pm-dd-trigger .cp-ic{color:var(--ter);flex:none;transition:transform .18s cubic-bezier(0.22,1,0.36,1),color .15s ease}
      .pm-dd-trigger[aria-expanded="true"] .cp-ic{transform:rotate(180deg);color:var(--ac)}
      .pm-dd-val{display:inline-flex;align-items:baseline;gap:6px;min-width:0;overflow:hidden}
      .pm-dd-val b{font:500 11.5px/1.2 'Segoe UI Variable','Microsoft YaHei UI',sans-serif;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-dd-val em{font:500 10px/1 Consolas,monospace;font-style:normal;color:var(--ter);flex:none}
      .pm-dd-menu{
        position:absolute;right:0;top:calc(100% + 6px);min-width:236px;max-width:276px;max-height:min(268px,calc(100vh - 214px));overflow-y:auto;
        padding:5px;border-radius:11px;z-index:40;display:grid;gap:2px;
        background:color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));
        border:1px solid color-mix(in srgb,var(--fg) 14%,transparent);
        box-shadow:0 16px 38px rgba(0,0,0,0.52),0 2px 8px rgba(0,0,0,0.28),inset 0 1px 0 rgba(255,255,255,0.09);
        animation:pmDdIn .14s cubic-bezier(0.22,1,0.36,1);
      }
      @keyframes pmDdIn{from{opacity:0;transform:translateY(-4px) scale(.985)}to{opacity:1;transform:none}}
      .pm-dd-menu::-webkit-scrollbar{width:4px}
      .pm-dd-menu::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg) 18%,transparent);border-radius:99px}
      :host([data-light="true"]) .pm-dd-trigger{
        background:linear-gradient(180deg,#ffffff,#f7f6f2);
        box-shadow:0 1px 2px rgba(24,24,27,0.04),inset 0 1px 0 #ffffff;
      }
      :host([data-light="true"]) .pm-dd-menu{
        background:color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        border-color:rgba(24,24,27,0.11);
        box-shadow:0 14px 34px rgba(24,24,27,0.12),0 2px 6px rgba(24,24,27,0.05),inset 0 1px 0 rgba(255,255,255,0.82);
      }
      .pm-dd-grp{
        font:600 9.5px/1 'Segoe UI Variable','Microsoft YaHei UI',sans-serif;letter-spacing:.06em;
        color:var(--ter);padding:6px 9px 3px;
      }
      .pm-dd-grp:first-child{padding-top:3px}
      .pm-dd-opt{
        display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;
        padding:6.5px 9px;border-radius:7px;background:transparent;border:1px solid transparent;
        color:var(--sec);text-align:left;cursor:pointer;
        transition:background-color .11s ease,color .11s ease,border-color .11s ease;
      }
      .pm-dd-opt:hover{background:var(--hover);color:var(--fg)}
      .pm-dd-opt[aria-selected="true"]{
        background:color-mix(in srgb,var(--ac) 13%,transparent);
        border-color:color-mix(in srgb,var(--ac) 26%,transparent);color:var(--fg);
      }
      .pm-dd-ol{font:500 11.5px/1.25 'Segoe UI Variable','Microsoft YaHei UI',sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-dd-opt[aria-selected="true"] .pm-dd-ol{font-weight:600}
      .pm-dd-or{display:inline-flex;align-items:center;gap:5px;flex:none}
      .pm-dd-or em{font:500 9.5px/1 Consolas,monospace;font-style:normal;color:var(--ter)}
      .pm-dd-opt[aria-selected="true"] .pm-dd-or em{color:var(--ac)}
      .pm-dd-or .cp-ic{color:var(--ac)}
      .pm-honor-list{display:grid;gap:6px}
      .pm-honor-row{
        display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:9px;align-items:center;
        padding:8px 10px;border-radius:9px;background:var(--rail);border:1px solid var(--bdr);
      }
      .pm-honor-row[data-unlocked="true"]{
        background:linear-gradient(90deg,color-mix(in srgb,var(--ac) 7%,transparent),transparent 55%),var(--elev);
        border-color:color-mix(in srgb,var(--ac) 34%,var(--bdr));
      }
      .pm-honor-med{
        width:28px;height:28px;border-radius:8px;display:grid;place-items:center;
        background:var(--elev);border:1px solid var(--bdr);color:var(--ter);
      }
      .pm-honor-row[data-unlocked="true"] .pm-honor-med{
        background:color-mix(in srgb,var(--ac) 14%,var(--elev));
        border-color:color-mix(in srgb,var(--ac) 40%,var(--bdr));color:var(--ac);
      }
      .pm-honor-mid{display:grid;gap:2px;min-width:0}
      .pm-honor-head{display:flex;align-items:center;gap:6px;min-width:0}
      .pm-honor-head b{font-size:11.5px;font-weight:600;color:var(--fg);white-space:nowrap}
      .pm-honor-row[data-unlocked="false"] .pm-honor-head b{color:var(--sec)}
      .pm-honor-rew{
        font-size:9.5px;color:var(--ter);padding:1px 5px;border-radius:4px;
        background:color-mix(in srgb,var(--fg) 5%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
      }
      .pm-honor-row[data-unlocked="true"] .pm-honor-rew{color:var(--ac);background:color-mix(in srgb,var(--ac) 11%,transparent)}
      .pm-honor-desc{font-size:10px;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-honor-end{display:grid;justify-items:end;gap:4px;min-width:44px}
      .pm-honor-done{font:500 10px/1 Consolas,monospace;color:#6ee7b7}
      :host([data-light="true"]) .pm-honor-done{color:#15803d}
      .pm-honor-prog{font:500 10px/1 Consolas,monospace;color:var(--ter)}
      .pm-honor-bar{width:40px;height:2px;border-radius:99px;background:color-mix(in srgb,var(--fg) 10%,transparent);overflow:hidden}
      .pm-honor-bar i{display:block;height:100%;border-radius:99px;background:var(--ac)}

      /* Appearance, Workflow Controls & Mechanical Keycaps */
      :host([data-sleep]) *, :host([data-sleep]) *::before, :host([data-sleep]) *::after{animation-play-state:paused!important;transition:none!important}
      .pm-settings-grid,.pm-sliders{display:grid;gap:10px}
      .pm-srow{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;color:var(--fg)}
      .pm-srow>span{min-width:0;color:var(--sec)}
      .pm-busy-rim{min-height:26px;cursor:pointer}
      .pm-busy-rim:hover>span{color:var(--fg)}
      .pm-busy-rim:has(:disabled){opacity:.55;cursor:default}
      .pm-busy-rim input:disabled{cursor:default}
      .pm-busy-rim:active input:enabled{transform:scale(.96)}
      .pm-srow-right{display:inline-flex;align-items:center;gap:8px;flex:none}
      .pm-head-acts{display:inline-flex;align-items:center;gap:6px;flex:none}
      .pm-mini-act{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:6px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);font-size:11px;white-space:nowrap;transition:background-color .14s,color .14s,border-color .14s}
      .pm-mini-act:hover{color:var(--fg);background:var(--active)}
      .pm-mini-act[aria-pressed="true"]{background:var(--active);color:var(--fg);font-weight:600;border-color:color-mix(in srgb,var(--ac) 48%,var(--bdr))}
      .pm-qwarn-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--bdr);font-size:11.5px;color:var(--sec)}
      .pm-qwarn-tag{display:inline-flex;align-items:center;gap:3px;margin-left:6px;padding:1px 6px;border-radius:4px;background:rgba(217,119,6,0.16);color:#f59e0b;font-style:normal;font-size:10.5px;font-weight:600}
      :host([data-light="true"]) .pm-qwarn-tag{background:rgba(180,83,9,0.12);color:#92400e}
      .pm-qpred-list{display:grid;gap:6px}
      .pm-card[data-reset-pred-card="true"]{padding:11px 14px;gap:8px}
      .pm-rpred-card{display:grid;gap:5px;padding:8px 10px;border-radius:9px;background:var(--elev);border:1px solid var(--bdr)}
      .pm-rpred-card[data-status="depleting"]{border-color:rgba(239,68,68,0.34);background:linear-gradient(180deg,rgba(239,68,68,0.06),transparent 65%),var(--elev)}
      .pm-rpred-card[data-status="tight"]{border-color:rgba(245,158,11,0.32)}
      :host([data-light="true"]) .pm-rpred-card{background:#ffffff;border-color:rgba(24,24,27,0.10)}
      :host([data-light="true"]) .pm-rpred-card[data-status="depleting"]{border-color:rgba(220,38,38,0.30);background:linear-gradient(180deg,rgba(220,38,38,0.045),transparent 65%),#ffffff}
      :host([data-light="true"]) .pm-rpred-card[data-status="tight"]{border-color:rgba(180,83,9,0.28)}
      .pm-rpred-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:var(--fg)}
      .pm-rpred-ttl{display:inline-flex;align-items:center;gap:5px;min-width:0;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-rpred-ttl>em:not(.pm-qwarn-tag){font:600 9.5px/1 Consolas,monospace;font-style:normal;color:var(--ter);padding:1.5px 5px;border-radius:4px;background:var(--rail);border:1px solid var(--bdr)}
      .pm-rpred-tr{display:inline-flex;align-items:center;gap:6px;flex:none}
      .pm-rpred-rem{font:600 12px/1 Consolas,'Segoe UI Variable',monospace;color:var(--fg)}
      .pm-rpred-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;color:var(--ter);flex-wrap:wrap}
      .pm-rpred-meta b{color:var(--sec);font-weight:600;font-family:Consolas,'Segoe UI',monospace}
      .pm-sub-card[data-empty="true"],.pm-sub-card[data-open="false"]{padding:10px 14px;gap:7px}
      .pm-health-card{padding:10px 14px;gap:9px}
      .pm-health-top{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pm-health-toggle{
        display:flex;align-items:center;gap:8px;min-width:0;flex:1;padding:0;border:0;background:transparent;text-align:left;cursor:pointer;
      }
      .pm-health-dot{width:7px;height:7px;border-radius:50%;flex:none;background:#34d399;box-shadow:0 0 6px rgba(52,211,153,0.45)}
      .pm-health-dot[data-level="warning"]{background:#f59e0b;box-shadow:0 0 6px rgba(245,158,11,0.45)}
      .pm-health-dot[data-level="danger"]{background:#f87171;box-shadow:0 0 6px rgba(248,113,113,0.45)}
      .pm-health-sum{display:grid;gap:2px;min-width:0}
      .pm-health-sum b{font-size:12.5px;font-weight:600;color:var(--fg);line-height:1.2}
      .pm-health-sum small{font-size:10.5px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-health-chev .cp-ic{transition:transform .16s ease}
      .pm-health-card[data-open="true"] .pm-health-chev .cp-ic{transform:rotate(180deg)}
      .pm-perf-card{gap:9px}
      .pm-perf-gpu{font:500 10.5px/1 Consolas,'Segoe UI Variable',monospace;color:var(--sec);padding:2.5px 7px;border-radius:6px;background:var(--rail);border:1px solid var(--bdr);max-width:210px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-perf-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .pm-perf-cell{display:grid;gap:3px;padding:7px 9px;border-radius:8px;background:var(--rail);border:1px solid var(--bdr)}
      .pm-perf-cell small{font-size:9.5px;color:var(--ter)}
      .pm-perf-cell b{font:600 12px/1.15 Consolas,'Segoe UI Variable',sans-serif;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-perf-cell[data-tone="warn"] b{color:#f59e0b}
      :host([data-light="true"]) .pm-perf-cell[data-tone="warn"] b{color:#b45309}
      .pm-perf-bar{height:2px;border-radius:99px;background:color-mix(in srgb,var(--fg) 10%,transparent);overflow:hidden;margin-top:1px}
      .pm-perf-bar i{display:block;height:100%;border-radius:99px;background:var(--ac)}
      .pm-perf-cell[data-tone="warn"] .pm-perf-bar i{background:#f59e0b}
      .pm-perf-rec{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:9px;background:var(--elev);border:1px solid var(--bdr)}
      .pm-perf-rec-l{display:grid;gap:2px;min-width:0}
      .pm-perf-rec-l b{font-size:11.5px;font-weight:600;color:var(--fg)}
      .pm-perf-rec-l small{font-size:10px;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-perf-apply{display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:7px;font-size:11px;font-weight:600;flex:none;background:color-mix(in srgb,var(--ac) 16%,var(--elev));border:1px solid color-mix(in srgb,var(--ac) 48%,var(--bdr));color:var(--fg);transition:background-color .13s ease,border-color .13s ease}
      .pm-perf-apply:hover:not(:disabled){background:color-mix(in srgb,var(--ac) 24%,var(--elev))}
      .pm-perf-apply:disabled{opacity:.72;cursor:default;background:var(--rail);border-color:var(--bdr);color:var(--sec);font-weight:500}
      .pm-rpred-badge{font-style:normal;padding:1px 6px;border-radius:99px;font-size:10px;font-weight:600;background:rgba(34,197,94,0.14);color:#4ade80}
      .pm-rpred-badge[data-status="sampling"]{background:rgba(56,189,248,0.14);color:#7dd3fc}
      .pm-rpred-badge[data-status="steady"]{background:var(--active);color:var(--fg)}
      .pm-rpred-badge[data-status="tight"]{background:rgba(245,158,11,0.16);color:#f59e0b}
      .pm-rpred-badge[data-status="depleting"]{background:rgba(239,68,68,0.16);color:#f87171}
      :host([data-light="true"]) .pm-rpred-badge{background:rgba(21,128,61,0.10);color:#15803d}
      :host([data-light="true"]) .pm-rpred-badge[data-status="sampling"]{background:rgba(2,132,199,0.10);color:#0369a1}
      :host([data-light="true"]) .pm-rpred-badge[data-status="steady"]{background:rgba(24,24,27,0.07);color:#27272a}
      :host([data-light="true"]) .pm-rpred-badge[data-status="tight"]{background:rgba(180,83,9,0.11);color:#92400e}
      :host([data-light="true"]) .pm-rpred-badge[data-status="depleting"]{background:rgba(185,28,28,0.10);color:#b91c1c}
      .pm-rpred-verdict{font-size:11.5px;font-weight:500;color:var(--fg)}
      .pm-rpred-card[data-status="depleting"] .pm-rpred-verdict{color:#f87171}
      :host([data-light="true"]) .pm-rpred-card[data-status="depleting"] .pm-rpred-verdict{color:#b91c1c}
      .pm-tibo-title{display:inline-flex;align-items:center;gap:6px;min-width:0;font-size:11.5px;color:var(--fg)}
      .pm-tibo-title strong{font-weight:600;white-space:nowrap}
      .pm-tibo-title code{font-size:10px;color:var(--sec);padding:1px 5px}
      .pm-tibo-acts{display:inline-flex;align-items:center;gap:5px;flex:none}
      .pm-tibo-badge{font-style:normal;padding:2px 7px;border-radius:99px;font-size:10px;font-weight:600;background:var(--active);color:var(--sec)}
      .pm-tibo-badge[data-level="watch"]{background:var(--ac-bg)}
      .pm-tibo-badge[data-level="watch"],.pm-comm-numrow strong[data-level="watch"],.prd-tibo-strip[data-level="watch"] .prd-tb-pct{color:color-mix(in srgb,var(--ac) 80%,var(--fg))}
      .pm-tibo-badge[data-level="warm"]{background:rgba(245,158,11,0.16);color:#f59e0b}
      .pm-tibo-badge[data-level="hot"]{background:rgba(34,197,94,0.16);color:#4ade80}
      :host([data-light="true"]) .pm-tibo-badge[data-level="warm"]{background:rgba(180,83,9,0.11);color:#92400e}
      :host([data-light="true"]) .pm-tibo-badge[data-level="hot"]{background:rgba(21,128,61,0.11);color:#15803d}
      .pm-tibo-kpi{display:grid;gap:2px;padding:7px 8px;border-radius:8px;background:var(--elev);border:1px solid var(--bdr)}
      :host([data-light="true"]) .pm-tibo-kpi{background:#ffffff;border-color:rgba(24,24,27,0.10)}
      .pm-tibo-kpi span{font-size:10px;color:var(--ter);white-space:nowrap}
      .pm-tibo-kpi b{font:600 13px/1.2 Consolas,'Segoe UI',monospace;color:var(--fg)}
      .pm-tibo-kpi small{font-size:10px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-tibo-sum{font-size:10.5px;color:var(--sec);line-height:1.4}
      .pm-tibo-list{display:grid;gap:4px}
      .pm-tibo-row{display:flex;align-items:baseline;gap:7px;padding:4px 7px;border-radius:6px;background:color-mix(in srgb,var(--elev) 72%,transparent);border:1px solid var(--bdr);font-size:10.5px}
      :host([data-light="true"]) .pm-tibo-row{background:#faf9f6;border-color:rgba(24,24,27,0.08)}
      .pm-tibo-dt{flex:none;font:500 10px/1.2 Consolas,monospace;color:var(--ter);white-space:nowrap}
      .pm-tibo-dt i{font-style:normal;color:var(--sec);margin-left:2px}
      .pm-tibo-txt{flex:1;min-width:0;color:var(--sec);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      a.pm-tibo-txt:hover{color:var(--fg);text-decoration:underline}
      .pm-comm-hero{display:grid;gap:7px;padding:10px 11px;border-radius:9px;background:var(--elev);border:1px solid var(--bdr)}
      :host([data-light="true"]) .pm-comm-hero{background:#ffffff;border-color:rgba(24,24,27,0.10)}
      .pm-comm-main{display:grid;gap:3px}
      .pm-comm-lbl{font-size:10.5px;color:var(--ter)}
      .pm-comm-numrow{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
      .pm-comm-numrow strong{font:700 22px/1.1 Consolas,'Segoe UI',monospace;letter-spacing:-.02em;color:var(--fg)}
      .pm-comm-numrow strong[data-level="warm"]{color:#f59e0b}
      .pm-comm-numrow strong[data-level="hot"]{color:#4ade80}
      :host([data-light="true"]) .pm-comm-numrow strong[data-level="warm"]{color:#b45309}
      :host([data-light="true"]) .pm-comm-numrow strong[data-level="hot"]{color:#15803d}
      .pm-comm-numrow span{font-size:11px;color:var(--sec)}
      .pm-comm-gauge{position:relative;height:7px;border-radius:99px;background:color-mix(in srgb,var(--fg) 10%,transparent);overflow:visible;margin:2px 0}
      .pm-comm-band{position:absolute;top:0;bottom:0;border-radius:99px;background:color-mix(in srgb,var(--ac) 24%,transparent)}
      .pm-comm-fill{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:var(--ac);opacity:.72}
      .pm-comm-fill[data-level="watch"]{opacity:.94}
      .pm-comm-fill[data-level="warm"]{background:#f59e0b;opacity:.88}
      .pm-comm-fill[data-level="hot"]{background:#4ade80;opacity:.9}
      :host([data-light="true"]) .pm-comm-fill[data-level="warm"]{background:#d97706}
      :host([data-light="true"]) .pm-comm-fill[data-level="hot"]{background:#16a34a}
      .pm-comm-pin{position:absolute;top:50%;width:9px;height:9px;border-radius:50%;transform:translate(-50%,-50%);background:var(--fg);border:2px solid var(--card);box-shadow:0 1px 3px rgba(0,0,0,0.35)}
      .pm-comm-scale{display:flex;justify-content:space-between;font:500 9.5px/1 Consolas,monospace;color:var(--ter)}
      .pm-comm-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      .pm-comm-cal{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .pm-comm-cal>div{display:grid;gap:2px;padding:7px 8px;border-radius:7px;background:var(--elev);border:1px solid var(--bdr)}
      :host([data-light="true"]) .pm-comm-cal>div{background:#ffffff;border-color:rgba(24,24,27,0.10)}
      .pm-comm-cal span{font-size:10px;color:var(--ter)}
      .pm-comm-cal b{font:600 11.5px/1.2 Consolas,monospace;color:var(--fg)}
      .pm-sub-group{display:grid;gap:8px;padding-top:4px}
      .pm-sub-lbl{font-size:11.5px;color:var(--sec);font-weight:500}
      .pm-div{height:1px;background:var(--bdr);margin:2px 0}
      .pm-card-head h3{display:inline-flex;align-items:center;gap:6px}
      .pm-card-head h3 .cp-ic{color:var(--sec);opacity:.86}
      .pm-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
      .pm-grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .pm-grid-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
      .pm-grid-5{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
      .pm-act-strip{display:grid;grid-template-columns:1.35fr 1fr .8fr;gap:6px}
      .pm-act-strip button,.pm-grid-3 .pm-ghost-btn,.pm-grid-2 .pm-pill-btn,.pm-add-prompt .pm-ghost-btn{justify-content:center}
      .pm-theme-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:-2px 0 -2px;padding:0 2px;font-size:10px;font-weight:500;letter-spacing:.03em;color:var(--ter)}
      .pm-theme-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      .pm-theme-btn{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;background:var(--card);border:1px solid var(--bdr);font-size:11.5px;color:var(--sec);transition:background-color .14s,border-color .14s,color .14s}
      .pm-theme-btn:last-child:nth-child(odd){grid-column:1 / -1}
      .pm-theme-btn:hover{background:var(--hover);color:var(--fg)}
      .pm-theme-btn i{width:14px;height:14px;border-radius:50%;flex:none;border:1px solid color-mix(in srgb,var(--fg) 30%,transparent)}
      .pm-theme-btn span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-theme-tag{margin-left:auto;font-size:10.5px;color:var(--ter);font-weight:400;flex:none}
      .pm-theme-btn[aria-pressed="true"]{background:var(--active);border-color:color-mix(in srgb,var(--ac) 48%,var(--bdr));color:var(--fg);font-weight:600}
      .pm-preset-card{
        display:grid;gap:2px;padding:7px 9px;border-radius:9px;text-align:left;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);
        transition:background-color .14s,border-color .14s,color .14s;
      }
      .pm-preset-card:hover{background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-preset-card[aria-pressed="true"]{background:color-mix(in srgb,var(--ac) 11%,var(--active));border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr));color:var(--fg)}
      .pm-preset-top{display:flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:var(--fg)}
      .pm-preset-top .cp-ic{color:var(--sec);flex:none}
      .pm-preset-card[aria-pressed="true"] .pm-preset-top .cp-ic{color:var(--ac)}
      .pm-preset-card small{font-size:10px;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-accent-btn{
        display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;min-width:0;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);font-size:11.5px;font-weight:500;
        transition:background-color .14s,border-color .14s,color .14s;
      }
      .pm-accent-btn:hover{background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-accent-btn[aria-pressed="true"]{background:var(--active);color:var(--fg);font-weight:600;border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr))}
      .pm-accent-btn span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-swatch-dot{
        width:10px;height:10px;border-radius:50%;flex:none;
        box-shadow:inset 0 0 0 1px rgba(255,255,255,0.24),0 0 0 1px rgba(0,0,0,0.22);
      }
      .pm-swatch-dot.is-auto{position:relative;box-shadow:0 0 0 1px color-mix(in srgb,var(--fg) 28%,transparent)}
      :host([data-light="true"]) .pm-swatch-dot{box-shadow:inset 0 0 0 1px rgba(24,24,27,0.18)}
      .pm-grad-card{
        display:grid;gap:5px;padding:6px;border-radius:9px;text-align:left;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);
        transition:background-color .14s,border-color .14s,color .14s;
      }
      .pm-grad-card:hover{background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-grad-card[aria-pressed="true"]{border-color:var(--ac);background:color-mix(in srgb,var(--ac) 10%,var(--rail));color:var(--fg)}
      .pm-grad-prev{display:block;height:24px;border-radius:6px;border:1px solid var(--bdr)}
      :host([data-light="true"]) .pm-grad-prev{border:1px solid color-mix(in srgb,var(--fg) 17%,transparent)}
      .pm-grad-card strong{font-size:11px;font-weight:500;color:inherit;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-grad-card[aria-pressed="true"] strong{font-weight:600}
      .pm-rim-card{
        display:grid;gap:6px;padding:8px 6px 7px;border-radius:8px;justify-items:center;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);font-size:11px;font-weight:500;
        transition:background-color .14s,border-color .14s,color .14s;
      }
      .pm-rim-card:hover{background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pm-rim-card[aria-pressed="true"]{background:var(--active);color:var(--fg);font-weight:600;border-color:color-mix(in srgb,var(--ac) 52%,var(--bdr))}
      .pm-rim-line{display:block;width:72%;height:3px;border-radius:99px;box-shadow:0 0 6px var(--rim-glow,transparent)}
      .pm-rim-card.is-prism{
        display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;text-align:left;
      }
      .pm-rim-card.is-prism .pm-rim-meta{display:grid;gap:2px;min-width:0}
      .pm-rim-card.is-prism .pm-rim-meta span{font-size:11.5px;font-weight:600;color:var(--fg);line-height:1.15}
      .pm-rim-card.is-prism .pm-rim-meta small{font-size:10px;color:var(--ter);line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-rim-card.is-prism .pm-rim-line{width:46px;height:4px;flex:none}
      .pm-tint-stack{display:grid;gap:9px}
      .pm-qwarn-row+.pm-srow{padding-top:6px}
      .pm-tint-btn{
        display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 4px;border-radius:7px;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);font-size:11px;font-weight:500;white-space:nowrap;
        transition:background-color .14s,border-color .14s,color .14s;
      }
      .pm-tint-btn:hover{background:var(--hover);color:var(--fg)}
      .pm-tint-btn[aria-pressed="true"]{background:var(--active);color:var(--fg);font-weight:600;border-color:color-mix(in srgb,var(--ac) 48%,var(--bdr))}
      .pm-tint-btn .pm-tint-dot{margin-right:0}
      [data-glass-panel] .pm-card-head,[data-glass-panel] .pm-head-acts{flex-wrap:wrap;max-width:100%;gap:6px}
      [data-dd-menu="glassReset"]{min-width:168px;font-size:12px}
      [data-dd-menu="glassReset"] button{white-space:nowrap}
      .pm-look-presets{display:flex;gap:6px}
      .pm-look-presets button{flex:1;display:flex;gap:6px;justify-content:center;align-items:center;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);border-radius:8px;padding:7px 2px;font-size:12px}
      .pm-look-presets button:hover{background:var(--hover);color:var(--fg)}
      .pm-look-presets button[aria-pressed="true"]{background:color-mix(in srgb,var(--ac) 11%,var(--card));border-color:color-mix(in srgb,var(--ac) 62%,var(--bdr));font-weight:600;color:var(--fg)}
      .pm-look-presets button[aria-pressed="true"]::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--ac)}
      .pm-glass-tabs{display:flex;flex-wrap:wrap;gap:3px;padding:3px;border-radius:8px;background:color-mix(in srgb,var(--elev) 60%,transparent);border:1px solid var(--bdr)}
      .pm-glass-tabs button{flex:1 1 auto;min-width:0;height:26px;padding:0 8px;border-radius:6px;font-size:11px;font-weight:500;color:var(--sec);background:transparent;white-space:nowrap}
      .pm-glass-tabs button:hover{color:var(--fg)}
      .pm-glass-tabs button[aria-pressed="true"]{background:color-mix(in srgb,var(--card) 90%,transparent);color:var(--fg);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,0.18)}
      .pm-wall-compact{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:9px;background:color-mix(in srgb,var(--elev) 58%,transparent);border:1px solid var(--bdr);flex-wrap:wrap}
      .pm-wc-thumb{width:46px;height:30px;border-radius:5px;overflow:hidden;flex:none;background:var(--rail);display:grid;place-items:center;border:1px solid var(--bdr)}
      .pm-wc-thumb img{width:100%;height:100%;object-fit:cover;display:block}
      .pm-wc-meta{flex:1;min-width:96px;display:grid;gap:1px}
      .pm-wc-meta strong{font-size:11.5px;font-weight:600;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-wc-meta small{font-size:10px;color:var(--ter)}
      .pm-wc-acts{display:inline-flex;align-items:center;gap:4px;flex:none;flex-wrap:wrap}
      .pm-wall-tabs{
        display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;padding:3px;border-radius:8px;
        background:var(--elev);border:1px solid var(--bdr);
      }
      .pm-wall-tabs button{
        height:26px;border-radius:6px;font-size:11.5px;font-weight:500;color:var(--sec);background:transparent;
        display:inline-flex;align-items:center;justify-content:center;gap:4px;
        transition:background-color .14s,color .14s;
      }
      .pm-wall-tabs button:hover{color:var(--fg)}
      .pm-wall-tabs button[aria-selected="true"]{
        background:var(--card);color:var(--fg);font-weight:600;
        box-shadow:0 1px 2px rgba(0,0,0,0.18),inset 0 1px 0 rgba(255,255,255,0.05);
      }
      :host([data-light="true"]) .pm-wall-tabs button[aria-selected="true"]{box-shadow:0 1px 2px rgba(24,24,27,0.08)}
      .pm-wall-tabs em{font-style:normal;font-size:10px;color:var(--ter);font-family:Consolas,monospace}
      .pm-fold{border-top:1px solid var(--bdr);padding-top:8px;display:grid;gap:9px}
      .pm-fold-head{
        display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;
        padding:2px 0;font-size:11.5px;font-weight:500;color:var(--sec);text-align:left;
      }
      .pm-fold-head:hover{color:var(--fg)}
      .pm-fold-r{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:var(--ter);font-family:Consolas,monospace}
      :host([data-light="true"]) .pm-fold-r{color:var(--sec)}
      .pm-fold[data-open="true"] .pm-fold-r .cp-ic{transform:rotate(180deg)}
      .pm-fold-r .cp-ic{transition:transform .16s ease}
      .pm-kbd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 14px}
      .pm-kbd-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 0;font-size:11.5px;color:var(--sec)}
      .pm-kbd-item span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-kbd-item code{
        flex:none;color:var(--fg);background:var(--elev);border:1px solid var(--bdr);
        box-shadow:inset 0 -1px 0 rgba(0,0,0,0.22);padding:2px 6px;border-radius:5px;font-weight:500;
      }
      :host([data-light="true"]) .pm-kbd-item code{background:#ffffff;border-color:rgba(24,24,27,0.12);box-shadow:inset 0 -1px 0 rgba(24,24,27,0.12)}
      .pm-meters{gap:6px}
      .pm-meters .pm-card-head h3{flex:1}
      .pm-meters .pm-card-head label{flex:1;display:flex;align-items:center;cursor:pointer}
      .pm-card-preview{
        display:grid;place-items:center;flex:none;width:32px;height:26px;padding:0;border-radius:6px;
        color:var(--sec);opacity:0;transition:opacity .13s ease,color .12s ease,background .12s ease;
      }
      [data-preview-keys] .pm-card-preview:focus-visible,
      #pulse-modal:not([data-preview-keys]) .pm-card:hover>.pm-card-head>.pm-card-preview{opacity:1}
      .pm-card-preview:is(:hover,:focus-visible){color:var(--ac);background:color-mix(in srgb,var(--ac) 10%,transparent)}
      .pm-card-preview:active{background:color-mix(in srgb,var(--ac) 16%,transparent)}
      :host([data-comfort]) .pm-card-preview{width:44px;height:32px}
      .pm-meters .pm-srow{gap:4px;flex-wrap:nowrap}
      .pm-meters .pm-srow+.pm-srow{border-top:1px solid var(--bdr)}
      .pm-meters .pm-srow label{display:flex;align-items:center;gap:10px;min-height:34px;flex:1;cursor:pointer}
      .pm-meters .pm-srow label:has(:disabled),.pm-meters input:disabled{cursor:not-allowed}
      .pm-meters input:disabled{opacity:.62}
      .pm-meters .pm-pm-act{width:28px;height:28px}
      .pm-meters .pm-pm-act:active:not(:disabled){background:var(--active)}
      .pm-css-box{
        width:100%;padding:10px 12px;border-radius:8px;background:var(--card);border:1px solid var(--bdr);
        font:12px/1.45 Consolas,'JetBrains Mono',monospace;color:var(--fg);resize:vertical;cursor:text;
      }
      code{font-family:Consolas,monospace;font-size:11px;padding:1px 5px;border-radius:4px;background:var(--elev)}
      input[role="switch"]{
        appearance:none;-webkit-appearance:none;width:32px;height:18px;border-radius:99px;
        background:color-mix(in srgb,var(--fg) 18%,transparent);padding:2px;transition:background-color .14s;cursor:pointer;flex:none;
      }
      input[role="switch"]:before{content:'';display:block;width:14px;height:14px;border-radius:50%;background:var(--fg);opacity:.85;transition:transform .14s cubic-bezier(0.22,1,0.36,1),background-color .14s}
      input[role="switch"]:checked{background:var(--ctl-on)}
      input[role="switch"]:checked:before{transform:translateX(14px);background:var(--ctl-thumb);opacity:1}
      .pm-range-row{display:grid;gap:6px;font-size:12px;color:var(--fg)}
      .pm-range-row[data-dim="true"]{opacity:.56}
      .pm-range-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
      .pm-range-top>span{color:var(--sec);font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-range-top>output{font:600 11px/1 Consolas,'Segoe UI',monospace;color:var(--fg);min-width:0;text-align:right;flex:none}
      input[type="range"]{
        appearance:none;-webkit-appearance:none;width:100%;height:4px;border-radius:99px;cursor:pointer;outline:none;
        background:linear-gradient(90deg,var(--ac) 0%,var(--ac) var(--pct,50%),color-mix(in srgb,var(--fg) 15%,transparent) var(--pct,50%),color-mix(in srgb,var(--fg) 15%,transparent) 100%);
      }
      input[type="range"]::-webkit-slider-thumb{
        appearance:none;-webkit-appearance:none;width:13px;height:13px;border-radius:50%;
        background:var(--ctl-on);border:2px solid var(--bg);box-shadow:0 1px 3px rgba(0,0,0,0.36);cursor:pointer;
        transition:transform .12s ease;
      }
      input[type="range"]::-webkit-slider-thumb:hover{transform:scale(1.12)}
      output{min-width:36px;text-align:right;flex:none;font-size:11.5px;color:var(--fg);font-weight:500}

      /* v5.2 Dual-Mode Palette, Draft Queue, Git Popover, Health Diagnostics & Focus Exit */
      .pqp-tabs{display:inline-flex;gap:2px;padding:2px;border-radius:6px;background:var(--elev);border:1px solid var(--bdr);flex:none}
      .pqp-tabs button{padding:2px 8px;border-radius:4px;font-size:11px;font-weight:500;color:var(--sec);white-space:nowrap}
      .pqp-tabs button[aria-selected="true"]{background:var(--active);color:var(--fg)}
      .pqp-hmeta{padding:4px 8px;font-size:10.5px;color:var(--ter)}
      .pqp-hitem .pqp-main{gap:3px}
      .pqp-htop{display:flex;align-items:center;gap:6px;min-width:0}
      .pqp-htop b{font-size:12px;font-weight:600;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pqp-role{font-style:normal;font-size:10px;padding:1px 5px;border-radius:4px;background:var(--elev);color:var(--sec);flex:none}
      .pqp-role[data-role="error"]{background:rgba(239,68,68,0.16);color:#f87171}
      :host([data-light="true"]) .pqp-role[data-role="error"]{background:rgba(220,38,38,0.10);color:#b91c1c}
      .pqp-time{font-style:normal;margin-left:auto;font-size:10.5px;color:var(--ter);flex:none}
      .pqp-hsnip{display:block;font-size:11px;color:var(--sec);line-height:1.4;white-space:normal;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
      .pqp-hsnip mark{background:color-mix(in srgb,var(--fg) 18%,transparent);color:var(--fg);padding:0 2px;border-radius:2px}

      #pulse-draft-queue{
        position:fixed;z-index:12;pointer-events:auto;border-radius:10px;padding:6px 10px;overflow:hidden;
        background:
          linear-gradient(180deg,rgba(255,255,255,0.03),transparent 55%),
          color-mix(in srgb,var(--card) 97%,transparent);
        backdrop-filter:blur(16px);
        border:1px solid color-mix(in srgb,var(--fg) 10%,transparent);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.055);
        display:grid;gap:6px;font-size:11.5px;color:var(--fg);
      }
      #pulse-draft-queue::before{
        content:'';position:absolute;left:14%;right:14%;top:0;height:1px;pointer-events:none;
        background:linear-gradient(90deg,transparent,rgba(226,232,255,0.34),transparent);
      }
      #pulse-draft-queue[data-ready="true"]{border-color:color-mix(in srgb,var(--ac) 40%,transparent)}
      :host([data-light="true"]) #pulse-draft-queue{
        background:linear-gradient(180deg,#ffffff,#faf9f6);
        border-color:rgba(24,24,27,0.12);
        box-shadow:0 8px 24px rgba(24,24,27,0.10),inset 0 1px 0 rgba(255,255,255,0.96);
      }
      :host([data-light="true"]) #pulse-draft-queue::before{
        background:linear-gradient(90deg,transparent,rgba(255,255,255,0.98),transparent);
      }
      :host([data-light="true"]) #pulse-draft-queue[data-ready="true"]{border-color:color-mix(in srgb,var(--ac) 46%,rgba(24,24,27,0.16))}
      .pdq-row{display:flex;align-items:center;gap:6px;min-width:0}
      .pdq-badge{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:5px;background:var(--elev);color:var(--fg);font-size:10.5px;font-weight:600;flex:none}
      .pdq-preview{flex:1;min-width:40px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--sec);font-size:11.5px}
      .pdq-acts{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pdq-btn{display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:5px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);font-size:10.5px;white-space:nowrap}
      .pdq-btn:hover{color:var(--fg);background:var(--active)}
      .pdq-btn[aria-pressed="true"]{background:var(--active);border-color:color-mix(in srgb,var(--fg) 30%,transparent);color:var(--fg);font-weight:600}
      .pdq-send{background:var(--ctl-on);color:var(--ctl-thumb);border-color:transparent;font-weight:600}
      .pdq-send:hover{opacity:.9;background:var(--ctl-on);color:var(--ctl-thumb)}
      .pdq-ic-btn{width:20px;height:20px;display:grid;place-items:center;border-radius:4px;color:var(--ter)}
      .pdq-ic-btn:hover{color:var(--fg);background:var(--hover)}
      .pdq-cd{font-size:10.5px;color:var(--fg);font-weight:600;white-space:nowrap}
      .pdq-list{display:grid;gap:4px;padding-top:5px;border-top:1px solid var(--bdr);max-height:132px;overflow:auto}
      .pdq-item{display:flex;align-items:center;gap:6px;font-size:11px}
      .pdq-idx{color:var(--ter);font-size:10px;width:18px;flex:none}
      .pdq-itxt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--sec)}

      #pulse-optics-popover.is-diff-wide{width:min(468px,calc(100vw - 24px))}
      .pv-git-eye{color:var(--ter);opacity:.45;display:inline-flex;align-items:center;flex:none;transition:opacity .12s ease,transform .12s ease}
      .pv-git-row:hover .pv-git-eye{opacity:.95;transform:translateX(1px)}
      .pv-diff-hl{display:flex;align-items:center;gap:7px;min-width:0;flex:1}
      .pv-diff-file{font:500 11px/1.2 Consolas,'JetBrains Mono',monospace;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
      .pv-diff-box{
        max-height:244px;overflow:auto;border-radius:7px;background:color-mix(in srgb,var(--bg,#111216) 84%,transparent);
        border:1px solid var(--bdr);padding:6px 0;font:400 10.5px/1.46 Consolas,'JetBrains Mono',monospace;
      }
      :host([data-light="true"]) .pv-diff-box{background:#f8fafc}
      .pv-dl{padding:0 9px;white-space:pre;min-width:max-content;color:var(--sec)}
      .pv-dl.is-add{background:rgba(34,197,94,0.12);color:#86efac}
      .pv-dl.is-del{background:rgba(239,68,68,0.12);color:#fca5a5}
      .pv-dl.is-hunk{background:color-mix(in srgb,var(--ac) 13%,transparent);color:var(--fg);font-weight:500;padding-top:2px;padding-bottom:2px}
      .pv-dl.is-meta{color:var(--ter);opacity:.78}
      :host([data-light="true"]) .pv-dl.is-add{background:rgba(22,163,74,0.11);color:#14532d}
      :host([data-light="true"]) .pv-dl.is-del{background:rgba(220,38,38,0.10);color:#991b1b}
      :host([data-light="true"]) .pv-dl.is-hunk{background:rgba(79,93,149,0.10);color:#1e3a8a}
      .pv-diff-empty{padding:22px 12px;text-align:center;font-size:11.5px;color:var(--ter)}
      .pv-diff-trunc{margin-top:5px;font-size:10px;color:var(--ter);text-align:right}
      .pv-diff-foot{gap:6px;flex-wrap:wrap}
      .pv-diff-fr{display:inline-flex;align-items:center;gap:5px;margin-left:auto}
      .pv-git-body{padding:4px 0}
      .pv-git-list{display:grid;gap:3px;max-height:220px;overflow:auto}
      .pv-git-row{display:flex;align-items:center;gap:7px;width:100%;padding:5px 7px;border-radius:6px;text-align:left;font-size:11.5px;color:var(--fg)}
      .pv-git-row:hover{background:var(--hover)}
      .pv-git-st{min-width:28px;padding:0 3px;height:16px;display:grid;place-items:center;border-radius:4px;background:var(--elev);font:600 10px/1 Consolas,monospace;color:var(--sec);flex:none}
      .pv-git-st[data-st="A"]{color:#22c55e}
      .pv-git-st[data-st="D"]{color:#ef4444}
      .pv-git-st[data-st="?"]{color:#f59e0b}
      :host([data-light="true"]) .pv-git-st[data-st="A"]{color:#15803d}
      :host([data-light="true"]) .pv-git-st[data-st="D"]{color:#b91c1c}
      :host([data-light="true"]) .pv-git-st[data-st="?"]{color:#b45309}
      .pv-git-path{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:Consolas,'JetBrains Mono',monospace;font-size:11px}
      .pv-git-num{display:inline-flex;gap:4px;font:500 10.5px/1 Consolas,monospace;flex:none}
      .pv-git-num b{color:#22c55e;font-weight:500}
      .pv-git-num em{color:#f87171;font-style:normal}
      :host([data-light="true"]) .pv-git-num b{color:#15803d}
      :host([data-light="true"]) .pv-git-num em{color:#b91c1c}
      .pv-health-line{display:flex;align-items:center;gap:6px;margin-top:8px;padding:6px 8px;border-radius:6px;background:var(--elev);border:1px solid var(--bdr);font-size:11px;color:var(--sec)}
      .pv-health-line[data-level="warning"]{border-color:rgba(217,119,6,0.34);color:#f59e0b}
      .pv-health-line[data-level="critical"]{border-color:rgba(239,68,68,0.38);color:#f87171}
      :host([data-light="true"]) .pv-health-line[data-level="warning"]{color:#92400e;background:rgba(217,119,6,0.08)}
      :host([data-light="true"]) .pv-health-line[data-level="critical"]{color:#b91c1c;background:rgba(220,38,38,0.08)}

      .pm-sub-note.is-warn{color:#f59e0b;font-weight:500}
      :host([data-light="true"]) .pm-sub-note.is-warn{color:#92400e}
      .pm-health-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:8px;background:var(--card);border:1px solid var(--bdr);font-size:11.5px;color:var(--sec)}
      .pm-health-bar>span{display:inline-flex;align-items:center;gap:5px;min-width:0;flex:1;line-height:1.35}
      .pm-health-bar>span .cp-ic{flex:none;color:var(--ac)}
      .pm-health-bar b{color:var(--fg);font-weight:500;flex:none}
      .pm-health-bar small{color:var(--ter);white-space:nowrap;flex:none}
      .pm-health-bar[data-level="warning"]{border-color:rgba(217,119,6,0.34)}
      .pm-health-bar[data-level="critical"]{border-color:rgba(239,68,68,0.42)}
      .pm-hotspot-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      @media(max-width:420px){.pm-hotspot-grid{grid-template-columns:minmax(0,1fr)}}
      .pm-hotspot-col{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;padding:8px 10px;border-radius:8px;background:var(--card);border:1px solid var(--bdr);align-content:start}
      .pm-hrow{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:11px;color:var(--sec)}
      .pm-hrow b{color:var(--fg);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-hrow span{flex:none;font-size:10.5px;color:var(--ter)}
      .pm-hrow.is-err span{color:#f87171;font-weight:600}
      :host([data-light="true"]) .pm-hrow.is-err span{color:#b91c1c}
      .pm-hrow.is-ok{color:var(--ter)}
      .pm-upgrade-banner{
        display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:9px;
        background:rgba(217,119,6,0.12);border:1px solid rgba(217,119,6,0.34);font-size:11.5px;color:#fbbf24;
      }
      :host([data-light="true"]) .pm-upgrade-banner{background:rgba(217,119,6,0.08);color:#92400e}
      .pm-ub-main{display:flex;align-items:center;gap:6px;min-width:0;flex:1;line-height:1.35}
      .pm-ub-main .cp-ic{flex:none}
      .pm-ub-acts{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pm-ta-wrap{margin-top:8px;padding-top:8px;border-top:1px solid var(--bdr);display:grid;gap:7px}
      .pm-ta-head{padding:2px 0}
      .pm-ta-wrap[data-open="true"] .pm-cycles-hr .cp-ic{transform:rotate(180deg)}
      .pm-ta-legend{display:flex;align-items:center;gap:10px;font-size:10px;color:var(--ter)}
      .pm-ta-legend span{display:inline-flex;align-items:center;gap:4px}
      .pm-ta-legend i{width:7px;height:7px;border-radius:2px;display:inline-block}
      .pm-ta-legend i.is-cache,.pm-ta-fill i.is-cache{background:#6ee7b7}
      .pm-ta-legend i.is-in,.pm-ta-fill i.is-in{background:#93b4e8}
      .pm-ta-legend i.is-out,.pm-ta-fill i.is-out{background:#dfc196}
      :host([data-light="true"]) .pm-ta-legend i.is-cache,:host([data-light="true"]) .pm-ta-fill i.is-cache{background:#16a34a}
      :host([data-light="true"]) .pm-ta-legend i.is-in,:host([data-light="true"]) .pm-ta-fill i.is-in{background:#3b5998}
      :host([data-light="true"]) .pm-ta-legend i.is-out,:host([data-light="true"]) .pm-ta-fill i.is-out{background:#b45309}
      .pm-ta-list{display:grid;gap:6px}
      .pm-ta-row{display:grid;gap:3px;padding:5px 7px;border-radius:7px;background:var(--card);border:1px solid transparent}
      .pm-ta-row.is-drop{border-color:rgba(232,125,138,0.42);background:rgba(232,125,138,0.06)}
      :host([data-light="true"]) .pm-ta-row.is-drop{border-color:rgba(190,18,60,0.28);background:rgba(190,18,60,0.05)}
      .pm-ta-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;font-variant-numeric:tabular-nums}
      .pm-ta-idx{color:var(--sec);display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
      .pm-ta-drop{font-style:normal;font-size:9.5px;padding:1px 5px;border-radius:4px;background:rgba(232,125,138,0.18);color:#fda4af;font-weight:600}
      :host([data-light="true"]) .pm-ta-drop{background:rgba(190,18,60,0.12);color:#be123c}
      .pm-ta-meta{color:var(--ter);white-space:nowrap}
      .pm-ta-meta b{color:var(--fg);font-weight:500}
      .pm-ta-track{height:5px;border-radius:99px;background:var(--elev);overflow:hidden}
      .pm-ta-fill{height:100%;display:flex;border-radius:99px;overflow:hidden}
      .pm-ta-fill i{height:100%;display:block}

      .pm-var-chip{padding:2px 6px;border-radius:4px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);font:10.5px/1.2 Consolas,monospace}
      .pm-var-chip:hover{color:var(--fg);background:var(--active)}
      .pm-pomo-dots{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--sec)}
      .pm-pomo-dots b{font-weight:500;margin-left:2px;color:var(--fg)}
      .pm-pdot{width:6px;height:6px;border-radius:50%;border:1px solid color-mix(in srgb,var(--fg) 34%,transparent);background:transparent}
      .pm-pdot.is-done{background:var(--fg);border-color:var(--fg)}
      .pm-mirror-tag{margin-left:auto;font-size:10.5px;color:var(--ter);align-self:center;white-space:nowrap}
      .pm-diag-badge{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:99px;font-size:10.5px;font-weight:600;background:rgba(34,197,94,0.14);color:#4ade80;border:1px solid rgba(34,197,94,0.26)}
      .pm-diag-badge[data-st="degraded"]{background:rgba(245,158,11,0.14);color:#f59e0b;border-color:rgba(245,158,11,0.28)}
      .pm-diag-badge[data-st="broken"]{background:rgba(239,68,68,0.14);color:#f87171;border-color:rgba(239,68,68,0.32)}
      :host([data-light="true"]) .pm-diag-badge{background:rgba(21,128,61,0.10);color:#15803d;border-color:rgba(21,128,61,0.24)}
      :host([data-light="true"]) .pm-diag-badge[data-st="degraded"]{background:rgba(180,83,9,0.10);color:#92400e;border-color:rgba(180,83,9,0.26)}
      :host([data-light="true"]) .pm-diag-badge[data-st="broken"]{background:rgba(185,28,28,0.10);color:#b91c1c;border-color:rgba(185,28,28,0.26)}
      .pm-diag-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--sec)}
      .pm-diag-meta code{font-size:10.5px;color:var(--fg)}
      .pm-diag-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .pm-diag-pill{display:flex;align-items:center;justify-content:center;gap:4px;padding:5px 4px;border-radius:7px;background:var(--elev);border:1px solid var(--bdr);font-size:10.5px;color:var(--sec);white-space:nowrap;overflow:hidden}
      .pm-diag-pill i{width:6px;height:6px;border-radius:50%;flex:none;background:#4ade80}
      .pm-diag-pill[data-ok="false"] i{background:#f87171}
      .pm-diag-pill[data-ok="warn"] i{background:#f59e0b}
      :host([data-light="true"]) .pm-diag-pill{background:#ffffff;border-color:rgba(24,24,27,0.10)}
      :host([data-light="true"]) .pm-diag-pill i{background:#16a34a}
      :host([data-light="true"]) .pm-diag-pill[data-ok="false"] i{background:#dc2626}
      :host([data-light="true"]) .pm-diag-pill[data-ok="warn"] i{background:#d97706}

      #pulse-focus-exit{
        position:fixed;left:14px;top:44px;z-index:16;pointer-events:auto;
        display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border-radius:7px;
        background:var(--card);border:1px solid color-mix(in srgb,var(--fg) 18%,transparent);
        color:var(--fg);font-size:11.5px;box-shadow:0 2px 10px rgba(0,0,0,0.12);
        opacity:.76;transition:opacity .16s ease,background-color .16s ease;
      }
      #pulse-focus-exit:hover{opacity:.98;background:var(--elev)}
      #pulse-focus-exit code{font-size:10px;opacity:.85}

      /* Restrained Left Sidebar & Composer Pointer-Tracked Sheen Overlays (100% GPU-Composited translate3d, Zero CPU Repaint) */
      #pulse-sidebar-sheen,#pulse-composer-sheen{
        position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:4;opacity:0;
        transition:opacity .22s ease;will-change:opacity;overflow:hidden;contain:strict;
      }
      #pulse-sidebar-sheen .cp-sh-orb,#pulse-composer-sheen .cp-sh-orb{
        position:absolute;left:0;top:0;width:360px;height:360px;border-radius:50%;pointer-events:none;
        will-change:transform;transform:translate3d(-999px,-999px,0);
      }
      #pulse-sidebar-sheen .cp-sh-orb{
        background:radial-gradient(circle,color-mix(in srgb,var(--ac) 22%,rgba(255,255,255,0.155)),transparent 66%);
      }
      #pulse-sidebar-sheen .cp-sh-edge{
        position:absolute;right:0;top:0;width:1px;height:260px;pointer-events:none;
        will-change:transform;transform:translate3d(0,-999px,0);
        background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--ac) 68%,rgba(255,255,255,0.9)),transparent);
      }
      :host([data-light="true"]) #pulse-sidebar-sheen .cp-sh-orb{
        background:radial-gradient(circle,color-mix(in srgb,var(--ac) 22%,transparent),color-mix(in srgb,var(--ac) 6%,transparent) 46%,transparent 70%);
      }
      :host([data-light="true"]) #pulse-sidebar-sheen .cp-sh-edge{
        background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--ac) 84%,transparent),transparent);
      }
      #pulse-composer-sheen .cp-sh-orb{
        width:420px;height:420px;
        background:radial-gradient(circle,color-mix(in srgb,var(--ac) 24%,rgba(255,255,255,0.144)),transparent 66%);
      }
      :host([data-light="true"]) #pulse-composer-sheen .cp-sh-orb{
        background:radial-gradient(circle,color-mix(in srgb,var(--ac) 22%,transparent),color-mix(in srgb,var(--ac) 6%,transparent) 46%,transparent 70%);
      }
      #pulse-sidebar-sheen[data-active="1"],#pulse-composer-sheen[data-active="1"]{opacity:var(--cp-sheen,.5)}

      /* v5.5 Right Floating Overview Card (Precision Anodized Obsidian / Frosted Porcelain) */
      #pulse-right-dock{
        position:fixed;right:14px;top:84px;width:244px;max-height:calc(100vh - 100px);z-index:15;pointer-events:auto;
        border-radius:14px;overflow-x:hidden;overflow-y:auto;scrollbar-width:thin;
        background:
          linear-gradient(180deg, rgba(255,255,255,0.036), transparent 28%),
          color-mix(in srgb,var(--card) var(--dock-op,76%),transparent);
        backdrop-filter:var(--dock-blur,blur(18px));border:1px solid var(--bdr);
        box-shadow:var(--sh-float), inset 0 1px 0 rgba(255,255,255,0.06);
        display:flex;flex-direction:column;color:var(--fg);font-size:12px;
        transition:opacity .2s cubic-bezier(0.22,1,0.36,1),backdrop-filter .2s ease;
      }
      #pulse-right-dock::before{
        content:'';position:absolute;left:14%;right:14%;top:0;height:1px;pointer-events:none;z-index:2;
        background:linear-gradient(90deg, transparent, rgba(226,232,255,0.34), transparent);
      }
      :host([data-light="true"]) #pulse-right-dock{
        background:linear-gradient(180deg, rgba(255,255,255,0.44), transparent 34%), color-mix(in srgb,var(--card) var(--dock-op,76%),transparent);
        border-color:var(--bdr);
        box-shadow:var(--sh-float), inset 0 1px 0 rgba(255,255,255,0.88);
      }
      :host([data-light="true"]) #pulse-right-dock::before{
        background:linear-gradient(90deg, transparent, rgba(255,255,255,0.95), transparent);
      }
      :host([data-dock-bg]) #pulse-right-dock{background:color-mix(in srgb,var(--card) var(--dock-op),transparent)!important}
      :host([data-dock-bg]) #pulse-right-dock::after{display:none}
      :host([data-dock-blur]) #pulse-right-dock#pulse-right-dock{backdrop-filter:var(--dock-blur)!important;-webkit-backdrop-filter:var(--dock-blur)!important}
      .prd-head{display:flex;align-items:center;justify-content:space-between;padding:10px 12px 8px}
      .prd-title{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:500;color:var(--sec)}
      .prd-dot,.prdt-dot{width:6px;height:6px;border-radius:50%;background:var(--ter);flex:none}
      .prd-dot[data-phase="thinking"],.prdt-dot[data-phase="thinking"]{background:var(--ac)}
      .prd-dot[data-phase="tool"],.prdt-dot[data-phase="tool"]{background:#f59e0b}
      .prd-dot[data-phase="generating"],.prdt-dot[data-phase="generating"]{background:#38bdf8}
      .prd-dot[data-phase="waiting"],.prdt-dot[data-phase="waiting"]{background:#e5b567;box-shadow:0 0 6px rgba(229,181,103,0.55)}
      .prd-dot[data-phase="error"],.prdt-dot[data-phase="error"]{background:#f47280;box-shadow:0 0 6px rgba(244,114,128,0.52)}
      .prd-dot[data-phase="completed"],.prdt-dot[data-phase="completed"]{background:#22c55e}
      :host([data-light="true"]) .prd-dot[data-phase="waiting"],:host([data-light="true"]) .prdt-dot[data-phase="waiting"]{background:#b45309;box-shadow:0 0 5px rgba(180,83,9,0.34)}
      :host([data-light="true"]) .prd-dot[data-phase="error"],:host([data-light="true"]) .prdt-dot[data-phase="error"]{background:#be123c;box-shadow:0 0 5px rgba(190,18,60,0.34)}
      .prd-hacts{display:inline-flex;align-items:center;gap:2px}
      .prd-ic-btn{width:24px;height:24px;border-radius:6px;color:var(--ter);display:grid;place-items:center}
      .prd-ic-btn:hover{background:var(--hover);color:var(--fg)}
      .prd-sec{padding:6px 10px 8px;border-top:1px solid var(--bdr);display:grid;gap:3px;flex:none}
      .prd-sec,.prd-steps,.prd-flist,.prd-sub-list,.prd-bg-list{grid-template-columns:minmax(0,1fr)}
      .prd-menu{border-top:0;padding-top:2px}
      .prd-row{
        display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;
        padding:6px 7px;border-radius:7px;color:var(--fg);font-size:12px;text-align:left;
      }
      .prd-row:hover{background:var(--hover)}
      .prd-rl{display:inline-flex;align-items:center;gap:8px;min-width:0;color:var(--fg)}
      .prd-rl .cp-ic{color:var(--sec)}
      .prd-row-split{display:flex;align-items:center;gap:4px}
      .prd-row-split .prd-row{flex:1;min-width:0}
      .prd-mini-chip{
        flex:none;padding:3px 6px;border-radius:5px;background:color-mix(in srgb,var(--elev) 58%,transparent);border:1px solid var(--bdr);
        color:var(--sec);font:500 10px/1.2 Consolas,monospace;
      }
      .prd-mini-chip:hover{color:var(--fg);background:var(--active)}
      .prd-diff{display:inline-flex;align-items:center;gap:5px;font:500 11px/1 Consolas,monospace}
      .prd-add{color:#4ade80;font-weight:500}
      .prd-del{color:#f87171;font-style:normal}
      :host([data-light="true"]) .prd-add{color:#15803d}
      :host([data-light="true"]) .prd-del{color:#b91c1c}
      .prd-dirty{font-size:10.5px;color:#f59e0b;font-weight:500}
      :host([data-light="true"]) .prd-dirty{color:#b45309}
      .prd-meta{font-size:11px;color:var(--ter)}
      .prd-meta[data-active="true"]{color:var(--fg);font-weight:600}
      .prd-kbd{
        padding:1.5px 5px;border-radius:4px;font:500 9.5px/1.2 Consolas,'Segoe UI',monospace;letter-spacing:.02em;
        color:var(--sec);background:var(--rail);border:1px solid var(--bdr);
        box-shadow:inset 0 -1px 0 rgba(0,0,0,0.22);opacity:.84;transition:opacity .14s ease,border-color .14s ease,color .14s ease;
      }
      :host([data-light="true"]) .prd-kbd{opacity:.9;box-shadow:inset 0 -1px 0 rgba(24,24,27,0.08)}
      .prd-row:hover .prd-kbd{opacity:1;color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .prd-subhead,.prd-subhead-static{
        display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;
        padding:3px 4px;font-size:11.5px;color:var(--sec);font-weight:500;
      }
      .prd-subhead:hover{color:var(--fg)}
      .prd-sh-r{display:inline-flex;align-items:center;gap:4px;color:var(--ter)}
      .prd-sh-r b{font-weight:500;font-size:11px}
      .prd-flist{display:grid;gap:2px;margin-top:2px}
      .prd-frow-wrap{position:relative;display:flex;align-items:center;gap:2px}
      .prd-frow{
        display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:6px;
        font-size:11px;color:var(--sec);text-align:left;flex:1;min-width:0;
      }
      .prd-frow:hover{background:var(--hover);color:var(--fg)}
      .prd-fdiff{
        width:20px;height:20px;border-radius:5px;display:grid;place-items:center;flex:none;
        color:var(--ter);opacity:.38;transition:opacity .12s ease,background-color .12s ease,color .12s ease;
      }
      .prd-frow-wrap:hover .prd-fdiff,.prd-fdiff:focus-visible{opacity:1}
      .prd-fdiff:hover{background:var(--hover);color:var(--fg)}
      .prd-fst{min-width:25px;padding:0 2px;height:14px;display:grid;place-items:center;border-radius:3px;background:var(--elev);font:600 9.5px/1 Consolas,monospace;flex:none}
      .prd-fst[data-st="A"]{color:#22c55e}
      .prd-fst[data-st="D"]{color:#ef4444}
      .prd-fst[data-st="?"]{color:#f59e0b}
      :host([data-light="true"]) .prd-fst[data-st="A"]{color:#15803d}
      :host([data-light="true"]) .prd-fst[data-st="D"]{color:#b91c1c}
      :host([data-light="true"]) .prd-fst[data-st="?"]{color:#b45309}
      .prd-fpath{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:Consolas,monospace}
      .prd-fnum{display:inline-flex;gap:3px;font:500 10px/1 Consolas,monospace;flex:none}
      .prd-fnum b{color:#4ade80;font-weight:500}
      .prd-fnum em{color:#f87171;font-style:normal}
      :host([data-light="true"]) .prd-fnum b{color:#15803d}
      :host([data-light="true"]) .prd-fnum em{color:#b91c1c}
      .prd-fbar{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding-top:4px;margin-top:2px;border-top:1px solid var(--bdr)}
      .prd-fbar-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:4px 6px;border-radius:6px;background:color-mix(in srgb,var(--elev) 58%,transparent);border:1px solid var(--bdr);color:var(--sec);font-size:10.5px;white-space:nowrap}
      .prd-fbar-btn:hover{color:var(--fg);background:var(--active)}
      .prd-fbar-btn.is-pri{color:var(--fg);border-color:color-mix(in srgb,var(--ac) 38%,var(--bdr));background:color-mix(in srgb,var(--ac) 13%,color-mix(in srgb,var(--elev) 58%,transparent))}
      :host([data-light="true"]) .prd-fbar-btn.is-pri{background:color-mix(in srgb,var(--ac) 10%,#ffffff);border-color:color-mix(in srgb,var(--ac) 34%,rgba(24,24,27,0.12))}
      .pv-chip-pri{color:var(--fg)!important;border-color:color-mix(in srgb,var(--ac) 42%,var(--bdr))!important;background:color-mix(in srgb,var(--ac) 15%,var(--elev))!important}
      :host([data-light="true"]) .pv-chip-pri{background:color-mix(in srgb,var(--ac) 11%,#ffffff)!important}

      .prd-prog-sec{padding:11px 12px 11px;gap:10px}
      .prd-prog-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
      .prd-sublbl{font-size:11.5px;color:var(--sec);font-weight:500;display:inline-flex;align-items:center;gap:6px}
      .prd-scnt{font-style:normal;padding:1px 6px;border-radius:99px;background:var(--elev);border:1px solid var(--bdr);color:var(--fg);font-size:10px;font-weight:500}
      .prd-spct{font:500 10.5px/1 Consolas,'Segoe UI',monospace;color:var(--ter)}
      .prd-orb-row{display:flex;align-items:center;gap:11px;min-width:0;cursor:default}
      .prd-orb-lens[hidden]{display:none}
      .prd-orb-lens{
        width:56px;height:56px;flex:none;border-radius:50%;display:grid;place-items:center;
        background:radial-gradient(circle at 32% 28%, rgba(255,255,255,0.055), rgba(0,0,0,0.46));
        border:1px solid rgba(255,255,255,0.085);
        box-shadow:inset 0 2px 10px rgba(0,0,0,0.52), 0 1px 0 rgba(255,255,255,0.04);
      }
      :host([data-light="true"]) .prd-orb-lens{
        background:radial-gradient(circle at 32% 28%, #ffffff, #ecebe6);
        border-color:rgba(24,24,27,0.10);
        box-shadow:inset 0 2px 6px rgba(24,24,27,0.07), 0 1px 0 rgba(255,255,255,0.9);
      }
      #prd-orb-cv{width:54px;height:54px;display:block;flex:none;cursor:pointer}
      .prd-orb-txt{min-width:0;flex:1;display:grid;grid-template-columns:minmax(0,1fr);gap:3px}
      .prd-orb-top{display:flex;align-items:center;justify-content:space-between;gap:5px;min-width:0}
      .prd-orb-txt strong{font-size:12.5px;font-weight:600;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-.01em}
      .prd-orb-txt strong[data-phase="tool"],.prd-orb-txt strong[data-phase="waiting"]{color:#e5c37a}
      :host([data-light="true"]) .prd-orb-txt strong[data-phase="tool"],:host([data-light="true"]) .prd-orb-txt strong[data-phase="waiting"]{color:#a16207}
      .prd-orb-txt strong[data-phase="completed"]{color:#6ee7b7}
      :host([data-light="true"]) .prd-orb-txt strong[data-phase="completed"]{color:#15803d}
      .prd-orb-rate{
        flex:none;padding:1px 5px;border-radius:4px;background:var(--elev);border:1px solid var(--bdr);
        font:500 10px/1.3 Consolas,'Segoe UI',monospace;color:var(--sec);
      }
      .prd-orb-txt small{font-size:10.5px;line-height:1.45;color:var(--sec);white-space:normal;text-wrap:balance;word-break:keep-all;overflow-wrap:anywhere}
      .prd-orb-txt small[data-project]{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

      /* 14-LED Precision Tactile Matrix Progress Capsule (Zero Garish Gradient) */
      .prd-led-bar{
        display:flex;align-items:center;justify-content:space-between;gap:4px;
        height:14px;padding:0 7px;border-radius:99px;
        background:color-mix(in srgb,var(--rail) 52%,transparent);border:1px solid var(--bdr);
        box-shadow:inset 0 1px 2px rgba(0,0,0,0.22);
      }
      :host([data-light="true"]) .prd-led-bar{box-shadow:inset 0 1px 2px rgba(24,24,27,0.06)}
      .prd-led-bar i{
        width:3.5px;height:3.5px;border-radius:50%;display:block;flex:none;
        background:color-mix(in srgb,var(--fg) 14%,transparent);
        transition:background-color .2s ease,box-shadow .2s ease,transform .2s ease;
      }
      .prd-led-bar i.is-lit{background:color-mix(in srgb,var(--fg) 78%,transparent)}
      .prd-led-bar i.is-head{
        background:var(--ac);transform:scale(1.25);
        box-shadow:0 0 6px color-mix(in srgb,var(--ac) 78%,transparent);
      }
      :host([data-light="true"]) .prd-led-bar i.is-head{background:var(--ac);box-shadow:0 0 5px color-mix(in srgb,var(--ac) 48%,transparent)}

      .prd-steps{position:relative;display:grid;gap:3px;padding:2px 0}
      .prd-srow:not(:last-child)::after{
        content:'';position:absolute;left:9.5px;top:calc(50% + 5.65px);bottom:calc(-50% + .65px);width:1px;
        background:color-mix(in srgb,var(--fg) 18%,transparent);pointer-events:none;
      }
      .prd-srow{
        position:relative;display:flex;align-items:center;gap:7px;font-size:11px;color:var(--sec);min-width:0;
        padding:3px 6px 3px 4px;border-radius:6px;border:1px solid transparent;
      }
      .prd-srow[data-st="active"]{
        background:linear-gradient(90deg, color-mix(in srgb,var(--ac) 13%,transparent), transparent 85%);
        border-color:color-mix(in srgb,var(--ac) 24%,transparent);
      }
      :host([data-light="true"]) .prd-srow[data-st="active"]{
        background:linear-gradient(90deg, color-mix(in srgb,var(--ac) 8%,transparent), transparent 85%);
        border-color:color-mix(in srgb,var(--ac) 18%,transparent);
      }
      .prd-srow span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .prd-srow[data-st="done"] span:last-child,.prd-srow[data-st="stopped"] span:last-child{color:var(--ter);opacity:.76}
      .prd-srow[data-st="pending"] span:last-child{color:var(--sec);opacity:.82}
      .prd-srow[data-st="active"] span:last-child{color:var(--fg);font-weight:500}
      .prd-srow[data-st="waiting"] span:last-child{color:#e5b567}
      .prd-srow[data-st="error"] span:last-child{color:#f47280}
      :host([data-light="true"]) .prd-srow[data-st="waiting"] span:last-child{color:#a16207}
      :host([data-light="true"]) .prd-srow[data-st="error"] span:last-child{color:#b91c1c}
      .prd-srow>svg{width:12px;height:12px;flex:none;display:block}
      .prds-spin{color:var(--ac)}
      .prds-ok{color:#60dcad}
      .prds-err{color:#ff7f91}
      .prds-pend{color:#9aa6be}
      .prds-stop{color:#b3bbcb}
      .prds-wait{color:#ffc065}
      :host([data-light="true"]) .prds-ok{color:#108258}
      :host([data-light="true"]) .prds-err{color:#d43c4f}
      :host([data-light="true"]) .prds-pend{color:#8490a4}
      :host([data-light="true"]) .prds-stop{color:#646e83}
      :host([data-light="true"]) .prds-wait{color:#bf7009}
      .prd-prog-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;color:var(--ter)}
      .prd-foot-link{display:inline-flex;align-items:center;gap:3px;color:var(--sec);font-size:11px}
      .prd-foot-link:hover{color:var(--fg)}
      .prd-elapsed{color:var(--ter);font-size:11px;white-space:nowrap}

      .prd-quota-sec{padding:8px 12px 11px;gap:7px}
      .prd-reset-wrap{display:grid;gap:6px;padding-top:4px;border-top:1px solid var(--bdr)}
      .prd-reset-toggle{padding:2px 2px}
      .prd-rt-l{display:inline-flex;align-items:center;gap:5px}
      .prd-reset-wrap[data-open="true"] [data-prd-rt-chev] svg{transform:rotate(180deg)}
      .prd-reset-wrap [data-prd-rt-chev] svg{transition:transform .16s ease}
      .prd-reset-body{display:grid;gap:6px}
      .prd-reset-strip{
        display:grid;gap:2.5px;width:100%;padding:6px 8.5px;border-radius:8px;text-align:left;
        background:color-mix(in srgb,var(--rail) 46%,color-mix(in srgb,var(--fg) 4%,transparent));border:1px solid var(--bdr);transition:border-color .14s,background-color .14s;
      }
      .prd-reset-strip:hover{background:var(--hover);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .prd-reset-strip[data-status="depleting"]{border-color:rgba(239,68,68,0.34)}
      .prd-reset-strip[data-status="tight"]{border-color:rgba(245,158,11,0.30)}
      :host([data-light="true"]) .prd-reset-strip{background:rgba(255,255,255,0.56);border-color:rgba(24,24,27,0.10)}
      :host([data-light="true"]) .prd-reset-strip[data-status="depleting"]{border-color:rgba(220,38,38,0.30)}
      .prd-rs-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;color:var(--sec)}
      .prd-rs-lbl{display:inline-flex;align-items:center;gap:4px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .prd-rs-cd{font:600 10.5px/1 Consolas,'Segoe UI',monospace;color:var(--fg);flex:none}
      .prd-rs-bot{display:flex;align-items:center;justify-content:space-between;gap:4px;color:var(--ter)}
      .prd-rs-msg{font-size:10.5px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .prd-reset-strip[data-status="abundant"] .prd-rs-msg{color:#6ee7b7}
      .prd-reset-strip[data-status="sampling"] .prd-rs-msg{color:#7dd3fc}
      .prd-reset-strip[data-status="tight"] .prd-rs-msg{color:#e5c37a}
      .prd-reset-strip[data-status="depleting"] .prd-rs-msg{color:#f87171}
      :host([data-light="true"]) .prd-reset-strip[data-status="abundant"] .prd-rs-msg{color:#15803d}
      :host([data-light="true"]) .prd-reset-strip[data-status="sampling"] .prd-rs-msg{color:#0369a1}
      :host([data-light="true"]) .prd-reset-strip[data-status="tight"] .prd-rs-msg{color:#a16207}
      :host([data-light="true"]) .prd-reset-strip[data-status="depleting"] .prd-rs-msg{color:#b91c1c}
      .prd-tibo-strip{
        display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;
        padding:5px 8.5px;border-radius:7px;background:color-mix(in srgb,var(--rail) 46%,color-mix(in srgb,var(--fg) 4%,transparent));border:1px solid var(--bdr);
        font-size:10.5px;color:var(--sec);transition:border-color .14s,background-color .14s;
      }
      .prd-tibo-strip:hover{background:var(--hover);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      :host([data-light="true"]) .prd-tibo-strip{background:rgba(255,255,255,0.56);border-color:rgba(24,24,27,0.10)}
      .prd-tb-l{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;color:var(--fg);font-weight:500}
      .prd-tb-r{display:inline-flex;align-items:center;gap:3px;flex:none;color:var(--ter)}
      .prd-tb-pct{font:600 10.5px/1 Consolas,monospace;color:var(--sec);flex:none}
      .prd-tibo-strip[data-level="warm"] .prd-tb-pct{color:#e5c37a}
      .prd-tibo-strip[data-level="hot"] .prd-tb-pct{color:#6ee7b7}
      :host([data-light="true"]) .prd-tibo-strip[data-level="warm"] .prd-tb-pct{color:#a16207}
      :host([data-light="true"]) .prd-tibo-strip[data-level="hot"] .prd-tb-pct{color:#15803d}
      .prd-qcnt{font-style:normal;margin-left:4px;padding:1px 5px;border-radius:4px;background:var(--elev);color:var(--ter);font-size:10px}
      .prd-qgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      .prd-qgrid>.prd-qbox:nth-child(3 of :not([hidden])):last-child{grid-column:1/-1}
      .prd-qbox{
        position:relative;overflow:hidden;display:flex;align-items:center;justify-content:space-between;gap:4px;
        padding:7px 7.5px 11px;border-radius:8px;
        background:color-mix(in srgb,var(--rail) 46%,color-mix(in srgb,var(--fg) 4%,transparent));
        border:1px solid var(--bdr);box-shadow:inset 0 1px 2px rgba(0,0,0,0.18);
        font-size:11.5px;color:var(--fg);transition:border-color .16s,background-color .16s,box-shadow .16s;
      }
      :host([data-light="true"]) .prd-qbox{
        background:rgba(255,255,255,0.56);
        box-shadow:inset 0 1px 2px rgba(24,24,27,0.04);
      }
      .prd-qbox:hover{background:var(--hover);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      #pulse-right-dock,:host([data-light="true"]) #pulse-right-dock,#pulse-modal,:host([data-light="true"]) #pulse-modal{box-shadow:0 9px 26px rgba(12,18,35,.14),inset 0 1px 0 rgba(255,255,255,.12)}
      #pulse-right-dock[data-rest]:not([hidden]) {box-shadow:0 6px 22px rgba(13,20,34,.09);--bdr:color-mix(in srgb,var(--fg) 8%,transparent)}
      #pulse-right-dock[data-rest] .prd-orb-lens{opacity:.62;box-shadow:none}
      #pulse-right-dock[data-rest] .prd-qbox:not(:hover){background:color-mix(in srgb,var(--card) 32%,transparent);box-shadow:none;border-color:var(--bdr)}
      #pulse-right-dock[data-plan] :is(.prds-spin,.prds-wait,.prd-led-bar i,.prd-srow){animation:none!important}
      #pulse-right-dock[data-plan] .prd-orb-lens canvas{visibility:hidden}
      #pulse-right-dock[data-plan] .prd-orb-lens::after{content:'≡';position:absolute;inset:0;display:grid;place-items:center;color:var(--sec);font-size:18px}
      #pulse-right-dock[data-ctx-note] [data-mkey="context"] .prd-ql::after{content:'';width:5px;height:5px;background:#cd8233;border-radius:50%}
      .prd-ql{display:inline-flex;align-items:center;gap:4px;color:var(--ter);font-size:10px;letter-spacing:.01em;line-height:1.15;flex:none;white-space:nowrap}
      .prd-qbox b{font-weight:600;font-size:11px;color:var(--fg);font-variant-numeric:tabular-nums;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}
      .prd-qbox:has([data-tone="warn"]) b{color:#e8cb8a}
      :host([data-light="true"]) .prd-qbox:has([data-tone="warn"]) b{color:#92400e}
      .prd-qbar{
        position:absolute;left:7px;right:7px;bottom:4.5px;height:3px;border-radius:99px;display:block;overflow:hidden;
        background:color-mix(in srgb,var(--fg) 9%,transparent);box-shadow:inset 0 1px 1px rgba(0,0,0,0.22);
      }
      .prd-qbar::after{
        content:'';position:absolute;inset:0;pointer-events:none;
        background:linear-gradient(90deg,transparent calc(25% - .5px),var(--rail) calc(25% - .5px),var(--rail) calc(25% + .5px),transparent calc(25% + .5px),transparent calc(50% - .5px),var(--rail) calc(50% - .5px),var(--rail) calc(50% + .5px),transparent calc(50% + .5px),transparent calc(75% - .5px),var(--rail) calc(75% - .5px),var(--rail) calc(75% + .5px),transparent calc(75% + .5px));
      }
      :host([data-light="true"]) .prd-qbar{box-shadow:inset 0 1px 1px rgba(24,24,27,0.08)}
      :host([data-light="true"]) .prd-qbar::after{
        background:linear-gradient(90deg,transparent calc(25% - .5px),#ffffff calc(25% - .5px),#ffffff calc(25% + .5px),transparent calc(25% + .5px),transparent calc(50% - .5px),#ffffff calc(50% - .5px),#ffffff calc(50% + .5px),transparent calc(50% + .5px),transparent calc(75% - .5px),#ffffff calc(75% - .5px),#ffffff calc(75% + .5px),transparent calc(75% + .5px));
      }
      .prd-qbar em{position:relative;display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--ac) 68%,transparent),var(--ac));transition:width .25s ease}
      .prd-qbar em::after{content:'';position:absolute;right:0;top:0;bottom:0;width:3px;border-radius:99px;background:rgba(255,255,255,0.62)}
      #pulse-right-dock .prd-qbar em[data-tone="neutral"]{background:linear-gradient(90deg,#858c99,#a6acb7)}
      .prd-qbar em[data-tone="cyan"]{background:linear-gradient(90deg,#6085bf,#93c5fd)}
      .prd-qbar em[data-tone="ok"]{background:linear-gradient(90deg,#34a87e,#6ee7b7)}
      .prd-qbar em[data-tone="warn"]{background:linear-gradient(90deg,#c59545,#e5c37a)}
      .prd-qbar em[data-tone="crit"]{background:linear-gradient(90deg,#d63f5b,#f47280)}
      :host([data-light="true"]) .prd-qbar em{background:linear-gradient(90deg,color-mix(in srgb,var(--ac) 74%,transparent),var(--ac))}
      :host([data-light="true"]) .prd-qbar em::after{background:rgba(255,255,255,0.45)}
      :host([data-light="true"]) .prd-qbar em[data-tone="cyan"]{background:linear-gradient(90deg,#0369a1,#0284c7)}
      :host([data-light="true"]) .prd-qbar em[data-tone="ok"]{background:linear-gradient(90deg,#166534,#15803d)}
      :host([data-light="true"]) .prd-qbar em[data-tone="warn"]{background:linear-gradient(90deg,#92400e,#b45309)}
      :host([data-light="true"]) .prd-qbar em[data-tone="crit"]{background:linear-gradient(90deg,#9f1239,#be123c)}

      #pulse-right-dock[data-peek="true"]{
        z-index:28;
        box-shadow:0 2px 6px rgba(0,0,0,0.42),0 24px 56px rgba(0,0,0,0.62),inset 0 1px 0 rgba(255,255,255,0.08);
      }
      #pulse-right-dock-tab{
        position:fixed;right:0;top:116px;z-index:15;pointer-events:auto;
        display:inline-flex;flex-direction:column;align-items:center;gap:6px;
        width:22px;padding:10px 3px;border-radius:9px 0 0 9px;border-right:0!important;
        background:color-mix(in srgb,var(--card) 92%,transparent);
        backdrop-filter:blur(14px);border:1px solid color-mix(in srgb,var(--fg) 10%,transparent);
        box-shadow:-2px 4px 14px rgba(0,0,0,0.22);
        color:var(--sec);font-size:10.5px;font-weight:500;letter-spacing:.12em;
        opacity:.42;transition:opacity .16s ease,width .16s ease,transform .16s cubic-bezier(0.22,1,0.36,1),color .16s ease,background-color .16s ease,border-color .16s ease;
      }
      #pulse-right-dock-tab .prdt-lbl{writing-mode:vertical-rl;text-orientation:upright;line-height:1}
      #pulse-right-dock-tab[data-urgent="true"]{
        opacity:.88;border-color:color-mix(in srgb,var(--fg) 18%,transparent);
      }
      #pulse-right-dock-tab:hover{
        opacity:.98;width:27px;transform:translateX(-2px);color:var(--fg);background:var(--elev);
        border-color:color-mix(in srgb,var(--fg) 18%,transparent);
      }

      /* Codex Pulse Original Optical-Etched Components (36px Titlebar Auto-Compact Dual-Rail) */
      #pulse-auto-compact{
        position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:55;pointer-events:auto;
        display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 5px 0 11px;border-radius:99px;overflow:hidden;
        background:linear-gradient(180deg,rgba(255,255,255,0.05),transparent 58%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid color-mix(in srgb,var(--ac) 36%,var(--bdr));
        box-shadow:0 4px 16px rgba(0,0,0,0.34),inset 0 1px 0 rgba(255,255,255,0.09);font-size:11.5px;line-height:1;color:var(--fg);
        animation:cpCenterIn .16s cubic-bezier(0.22,1,0.36,1) both;
      }
      :host([data-light="true"]) #pulse-auto-compact{
        background:linear-gradient(180deg,rgba(255,255,255,0.44),transparent 58%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);border-color:color-mix(in srgb,var(--ac) 34%,rgba(24,24,27,0.14));
        box-shadow:0 4px 14px rgba(24,24,27,0.10),inset 0 1px 0 rgba(255,255,255,0.92);
      }
      #pulse-auto-compact .pac-dot{width:5.5px;height:5.5px;border-radius:50%;background:var(--ac);box-shadow:0 0 8px var(--ac);flex:none}
      #pulse-auto-compact .pac-txt{color:var(--sec);font-variant-numeric:tabular-nums;white-space:nowrap}
      #pulse-auto-compact .pac-txt b{color:var(--fg);font-weight:600}
      #pulse-auto-compact .pac-txt em{font-style:normal;color:var(--fg);font-weight:600}
      #pulse-auto-compact .pac-txt code{padding:1px 4px;border-radius:4px;background:var(--elev);border:1px solid var(--bdr);font:500 10px/1 Consolas,monospace;color:var(--fg)}
      #pulse-auto-compact .pac-primary{
        display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:99px;background:var(--fg);color:var(--bg);font-size:10.5px;font-weight:600;line-height:1;
      }
      #pulse-auto-compact .pac-cancel{
        display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:99px;background:var(--elev);border:1px solid var(--bdr);color:var(--sec);font-size:10.5px;line-height:1;
      }
      #pulse-auto-compact .pac-cancel:hover{color:var(--fg);background:var(--active)}
      #pulse-auto-compact .pac-rail{position:absolute;left:12px;right:12px;bottom:0;height:2px;border-radius:99px;background:var(--bdr);overflow:hidden}
      #pulse-auto-compact .pac-rail em{display:block;width:100%;height:100%;transform-origin:left center;background:linear-gradient(90deg,var(--ac),color-mix(in srgb,var(--fg) 75%,var(--ac)));transition:transform .06s linear}

      #pulse-ctx-menu{
        position:fixed;z-index:48;pointer-events:auto;width:236px;padding:7px;border-radius:12px;overflow:hidden;
        background:
          radial-gradient(ellipse 64% 48% at 50% -18%,color-mix(in srgb,var(--ac) 9%,transparent),transparent 72%),
          linear-gradient(180deg,rgba(255,255,255,0.035),transparent 36%),
          color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        backdrop-filter:var(--popup-blur,blur(16px));border:1px solid var(--bdr);
        box-shadow:var(--sh-float),inset 0 1px 0 rgba(255,255,255,0.08);color:var(--fg);
        animation:cpSpringPop .14s cubic-bezier(0.22,1,0.36,1) both;
      }
      :host([data-tint-morph="1"]) #pulse-right-dock,
      :host([data-tint-morph="1"]) #pulse-modal,
      :host([data-tint-morph="1"]) #pulse-optics-popover,
      :host([data-tint-morph="1"]) #pulse-quick-palette,
      :host([data-tint-morph="1"]) #pulse-pet-menu,
      :host([data-tint-morph="1"]) #pulse-ctx-menu {
        transition:background-color .85s ease,background .85s ease,border-color .85s ease,opacity .2s cubic-bezier(0.22,1,0.36,1),backdrop-filter .2s ease !important;
      }
      /* Quality-tiered compositor blur when live WebGL2 backdrop is active */
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-right-dock,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-modal,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-optics-popover,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-quick-palette,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-pet-menu,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-ctx-menu,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-floating-statusbar,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-auto-compact,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) #pulse-ctx-guard,
      :host([data-scene-wall="1"][data-wall-quality="smooth"]) .pm-dd-menu {
        backdrop-filter:none !important;
        -webkit-backdrop-filter:none !important;
      }
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-right-dock,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-modal,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-optics-popover,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-quick-palette,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-pet-menu,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-ctx-menu,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-floating-statusbar,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-auto-compact,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) #pulse-ctx-guard,
      :host([data-scene-wall="1"][data-wall-quality="balanced"]) .pm-dd-menu {
        backdrop-filter:blur(8px) !important;
        -webkit-backdrop-filter:blur(8px) !important;
      }
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-right-dock,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-modal,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-optics-popover,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-quick-palette,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-pet-menu,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-ctx-menu,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-floating-statusbar,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-auto-compact,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) #pulse-ctx-guard,
      :host([data-scene-wall="1"][data-wall-quality="crisp"]) .pm-dd-menu {
        backdrop-filter:blur(14px) !important;
        -webkit-backdrop-filter:blur(14px) !important;
      }
      :host([data-dock-blur]) #pulse-right-dock#pulse-right-dock{backdrop-filter:var(--dock-blur)!important;-webkit-backdrop-filter:var(--dock-blur)!important}
      :host([data-drawer-blur]) #pulse-modal#pulse-modal{backdrop-filter:var(--drawer-blur)!important;-webkit-backdrop-filter:var(--drawer-blur)!important}
      :host([data-popup-blur][data-popup-blur][data-popup-blur]) :is(#pulse-optics-popover,#pulse-quick-palette,#pulse-pet-menu,#pulse-ctx-menu,#pulse-auto-compact,#pulse-ctx-guard,#pulse-floating-statusbar,.pm-dd-menu){backdrop-filter:var(--popup-blur)!important;-webkit-backdrop-filter:var(--popup-blur)!important}
      :host([data-light="true"]) #pulse-ctx-menu{
        background:linear-gradient(180deg,rgba(255,255,255,0.48),transparent 36%),color-mix(in srgb,var(--card) var(--popup-op,74%),transparent);
        border-color:var(--bdr);
        box-shadow:0 8px 28px rgba(24,24,27,0.13),inset 0 1px 0 rgba(255,255,255,0.94);
      }
      .pcm-head{
        display:flex;align-items:center;justify-content:space-between;padding:1px 4px 5px;
        font-size:9.5px;letter-spacing:.04em;color:var(--ter);text-transform:uppercase;
      }
      .pcm-head em{font-style:normal;opacity:.75;font-family:Consolas,monospace}
      .pcm-top-strip{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding-bottom:6px;margin-bottom:5px;
        border-bottom:1px solid var(--bdr);
      }
      .pcm-qbtn{
        display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
        padding:6px 2px;border-radius:7px;background:var(--rail);border:1px solid var(--bdr);
        color:var(--sec);font-size:10px;transition:background-color .14s ease,color .14s ease,border-color .14s ease;
      }
      .pcm-qbtn:hover:not(:disabled){background:var(--hover);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .pcm-qbtn:disabled,.pcm-row:disabled{opacity:.38;cursor:not-allowed}
      .pcm-rows{display:grid;gap:2px}
      .pcm-row{
        display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;
        padding:6px 7px;border-radius:7px;font-size:11.5px;color:var(--fg);text-align:left;
        transition:background-color .12s ease;
      }
      .pcm-row:hover:not(:disabled){background:var(--hover)}
      .pcm-rl{display:inline-flex;align-items:center;gap:7px;min-width:0}
      .pcm-rl .cp-ic{color:var(--sec)}
      #pulse-ctx-menu:is([data-mode="asset"],[data-mode="sidebar"]){
        width:min(232px,calc(100vw - 20px));max-height:calc(100vh - 56px);overflow:auto;
        .pcm-head{color:var(--sec);font-size:10.5px;padding:3px 7px 7px;letter-spacing:0}
        .pcm-head em{font-size:9.5px;opacity:1;color:var(--ter)}
        .pcm-row{min-height:32px;font-size:12px;padding:5px 9px}
        .pcm-rl{gap:9px;overflow-wrap:anywhere}
        .pcm-row:disabled{color:var(--ter);opacity:.62;cursor:default}
        .pcm-row:enabled:is(:hover,:focus-visible){background:var(--ac-bg);color:var(--fg)}
        .pcm-row:is(:hover,:focus-visible) .cp-ic{color:var(--ac)}
        .pcm-row:focus-visible{outline:1px solid var(--ac);outline-offset:-1px}
        .pcm-row:active{background:color-mix(in srgb,var(--ac) 19%,var(--rail))}
        &[data-mode="asset"] .pcm-rows::after,[role="separator"]{content:"";height:1px;margin:3px 6px;background:var(--bdr)}
        &[data-mode="asset"] .pcm-row:last-child{order:1}
      }
      #pulse-ctx-menu[data-mode="sidebar"]{
        width:max-content;min-width:min(148px,90vw);max-width:min(268px,calc(100vw - 20px));
        overflow:visible;padding:5px;border-radius:13px;outline:none;
        .pcm-rows{max-height:calc(100vh - 72px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
        .pcm-submenu{
          position:absolute;z-index:2;min-width:min(164px,90vw);width:max-content;max-width:min(275px,calc(100vw - 20px));
          padding:inherit;border-radius:inherit;border:inherit;box-shadow:inherit;background:inherit;backdrop-filter:inherit;
        }
        .pcm-row{font-size:12.5px;gap:22px;line-height:1.4}
        .pcm-row[aria-expanded=true]{background:var(--ac-bg)}
        .pcm-row > .cp-ic{color:var(--ter)}
        .pcm-rl > span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .pcm-symbol{display:grid;place-items:center;width:14px;flex:none}
        .pcm-row[aria-checked=true] .cp-ic{color:var(--ac)}
        @media (prefers-reduced-transparency:reduce),(forced-colors:active){
          background:var(--card);backdrop-filter:none
        }
      }
      .pcm-kbd{
        padding:1.5px 5px;border-radius:4px;font:500 9.5px/1.2 Consolas,monospace;
        color:var(--ter);background:var(--rail);border:1px solid var(--bdr);flex:none;
      }

      /* Billable / Total Basis Strip & 6-Week Caliper Chart */
      .pm-basis-bar{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:6px 10px;border-radius:9px;background:var(--rail);border:1px solid var(--bdr);
      }
      .pm-basis-lbl{font-size:11px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-year{--day:16px;--pitch:calc(var(--day) + 3px);grid-template-columns:minmax(0,1fr)}
      .pm-year .pm-cycles-head{min-height:26px}
      .pm-heat-wrap{display:flex;align-items:start;gap:6px;font-size:11px;color:var(--sec)}
      .pm-heat-week{display:grid;padding-top:var(--pitch);grid-auto-rows:var(--pitch);row-gap:var(--pitch);text-align:center;align-items:center}
      .pm-heat-scroll{min-width:0;overflow-x:auto;scrollbar-width:thin;scroll-padding-inline:4px}
      .pm-heat-grid{position:relative;width:max-content;display:grid;grid-auto-columns:var(--pitch);grid-auto-rows:var(--pitch);padding:0 14px 5px 2px}
      .pm-heat-grid span{width:max-content;white-space:nowrap}
      .pm-heat-0{background:color-mix(in srgb,var(--fg) 8%,var(--card))}
      .pm-heat-1{background:color-mix(in srgb,var(--ac) 28%,var(--card))}
      .pm-heat-2{background:color-mix(in srgb,var(--ac) 53%,var(--card))}
      .pm-heat-3{background:color-mix(in srgb,var(--ac) 76%,var(--card))}
      .pm-heat-4{background:var(--ac)}
      .pm-heat-grid button{width:var(--day);height:var(--day);padding:0;border-radius:3px}
      .pm-heat-grid button:is(:hover,[aria-pressed=true]){outline:1.5px solid var(--fg);outline-offset:0}
      .pm-heat-caption,.pm-heat-caption span{display:flex;gap:5px;align-items:center;justify-content:space-between;flex-wrap:wrap;color:var(--sec);font-size:11px}
      [data-heat-page][aria-disabled=true]{opacity:.55;cursor:default}
      .pm-heat-caption i{width:10px;height:10px;border-radius:2px}
      :host([data-comfort]) .pm-year{--day:24px}
      :host([data-comfort]) :is(.pm-cycles-hl,.pm-bar-readout,.pm-heat-caption span){font-size:13px}
      .pm-cycles-card{padding:10px 12px}
      .pm-cycles-head{
        display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;
        padding:2px 0;color:var(--fg);
      }
      .pm-cycles-hl{display:inline-flex;align-items:center;gap:6px;font-size:12px}
      .pm-cycles-hl b{font-weight:600}
      .pm-cycles-hl em{font-style:normal;font-size:10.5px;color:var(--ter)}
      .pm-cycles-hr{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--sec)}
      .pm-cycles-card[data-open="true"] .pm-cycles-hr .cp-ic{transform:rotate(180deg)}
      .pm-cycles-hr .cp-ic{transition:transform .16s ease}
      .pm-caliper-wrap{position:relative;margin-top:10px;padding:10px 6px 4px;border-radius:8px;background:var(--rail);border:1px solid var(--bdr)}
      .pm-caliper-grid{position:absolute;left:8px;right:8px;top:24px;bottom:22px;pointer-events:none}
      .pm-caliper-grid i{position:absolute;left:0;right:0;height:0;border-top:1px dashed color-mix(in srgb,var(--fg) 10%,transparent);display:block}
      .pm-caliper-grid i span{position:absolute;right:0;top:-11px;font:500 8.5px/1 Consolas,monospace;color:var(--ter);opacity:.62}
      .pm-caliper-bars{position:relative;z-index:1;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;align-items:end}
      .pm-cbar{display:flex;flex-direction:column;align-items:center;gap:4px;padding:3px 2px;border-radius:6px;transition:background-color .14s ease}
      .pm-cbar:hover,.pm-cbar[aria-pressed="true"]{background:var(--hover)}
      .pm-cbar-cost{font:500 9.5px/1 Consolas,monospace;color:var(--ter);font-variant-numeric:tabular-nums;white-space:nowrap}
      .pm-cbar[aria-pressed="true"] .pm-cbar-cost,.pm-cbar.is-cur .pm-cbar-cost{color:var(--fg)}
      .pm-cbar-col{width:100%;max-width:26px;height:72px;display:flex;align-items:flex-end;justify-content:center}
      .pm-cbar-col i{
        display:block;width:100%;border-radius:3px 3px 1px 1px;position:relative;
        background:color-mix(in srgb,var(--fg) 22%,transparent);border-top:1.5px solid color-mix(in srgb,var(--fg) 56%,transparent);
        transition:height .22s cubic-bezier(0.22,1,0.36,1),background-color .14s ease;
      }
      .pm-cbar.is-cur .pm-cbar-col i{
        background:color-mix(in srgb,var(--ac) 34%,transparent);border-top-color:var(--ac);
      }
      .pm-cbar[aria-pressed="true"] .pm-cbar-col i{
        background:color-mix(in srgb,var(--fg) 42%,transparent);border-top-color:var(--fg);
      }
      .pm-cbar-lbl{font-size:10px;color:var(--sec);white-space:nowrap}

      /* Film-Darkroom 3x2 Wallpaper Gallery & 4x2 Authentic WebGL2 Scene Cards */
      .pm-scene-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
      .pm-scene-card{
        display:grid;gap:3px;padding:6px;border-radius:9px;text-align:left;
        background:var(--rail);border:1px solid var(--bdr);transition:border-color .15s ease,background-color .15s ease;
      }
      .pm-scene-card:hover{background:var(--hover)}
      .pm-scene-card[aria-pressed="true"]{border-color:var(--ac);background:color-mix(in srgb,var(--ac) 10%,var(--rail))}
      .pm-scene-card strong{font-size:10.5px;font-weight:600;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-scene-card small{font-size:9px;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-scene-prev{display:block;height:28px;border-radius:6px;border:1px solid var(--bdr);position:relative;overflow:hidden}
      .pm-scene-prev[data-scene="light_rays"]{background:conic-gradient(from 168deg at 50% -18%,transparent 0deg,rgba(210,226,248,0.44) 14deg,transparent 28deg,rgba(190,214,244,0.34) 44deg,transparent 60deg),#080b12}
      .pm-scene-prev[data-scene="side_rays"]{background:conic-gradient(from 206deg at 104% -6%,transparent 0deg,rgba(255,196,107,0.48) 15deg,rgba(150,200,255,0.42) 34deg,transparent 56deg),#0b0a0e}
      .pm-scene-prev[data-scene="ghost_fibers"]{background:radial-gradient(ellipse 84% 38% at 50% 50%,rgba(139,92,246,0.52),rgba(88,132,236,0.22) 55%,transparent 76%),linear-gradient(158deg,#080612,#16102c 52%,#090714)}
      .pm-scene-prev[data-scene="galaxy"]{background:radial-gradient(circle at 22% 34%,rgba(232,240,255,0.95) 0.8px,transparent 2.4px),radial-gradient(circle at 66% 28%,rgba(168,205,255,0.9) 1px,transparent 3.2px),radial-gradient(circle at 46% 68%,rgba(218,228,255,0.85) 0.8px,transparent 2.2px),radial-gradient(circle at 82% 58%,rgba(178,206,255,0.82) 0.9px,transparent 2.8px),radial-gradient(circle at 34% 76%,rgba(196,214,250,0.65) 0.6px,transparent 1.8px),radial-gradient(circle at 58% 46%,rgba(244,248,255,0.72) 0.6px,transparent 1.8px),radial-gradient(ellipse 68% 48% at 54% 52%,rgba(92,126,196,0.22),transparent 72%),#05070e}
      .pm-scene-prev[data-scene="liquid_metal"]{background:linear-gradient(128deg,#0a0b0f 10%,#252a36 42%,#9aa4b6 50%,#1d212c 64%,#090a0e)}
      .pm-scene-prev[data-scene="iridescence"]{background:linear-gradient(128deg,#110f1a 6%,rgba(148,188,224,0.48) 32%,rgba(208,162,216,0.46) 58%,rgba(142,202,196,0.42) 82%,#0c0a14)}
      .pm-scene-prev[data-scene="neuro_noise"]{background:radial-gradient(ellipse 58% 46% at 30% 42%,rgba(148,184,234,0.44),transparent 62%),radial-gradient(ellipse 52% 44% at 72% 62%,rgba(116,154,218,0.36),transparent 60%),linear-gradient(135deg,#070a13,#10192b 48%,#0a0f1c 74%,#060911)}
      .pm-scene-prev[data-scene="water_shimmer"]{background:radial-gradient(ellipse 74% 48% at 32% 38%,rgba(148,208,232,0.52),transparent 62%),radial-gradient(ellipse 68% 45% at 76% 68%,rgba(86,162,194,0.42),transparent 60%),linear-gradient(142deg,#061118,#0f2634 55%,#07151e)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="light_rays"]{background:conic-gradient(from 168deg at 50% -18%,transparent 0deg,rgba(56,102,164,0.42) 14deg,transparent 28deg,rgba(92,132,188,0.32) 44deg,transparent 60deg),linear-gradient(180deg,#e6edf7,#f6f8fc)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="side_rays"]{background:conic-gradient(from 206deg at 104% -6%,transparent 0deg,rgba(198,126,46,0.44) 15deg,rgba(48,112,196,0.40) 34deg,transparent 56deg),linear-gradient(160deg,#f5efe6,#eef2f7)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="ghost_fibers"]{background:radial-gradient(ellipse 84% 40% at 50% 50%,rgba(104,72,202,0.42),rgba(48,104,196,0.22) 55%,transparent 76%),linear-gradient(158deg,#f1eef9,#e7e2f5 52%,#f4f2fa)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="galaxy"]{background:radial-gradient(circle at 22% 34%,rgba(44,72,148,0.90) 1px,transparent 2.6px),radial-gradient(circle at 66% 28%,rgba(78,56,162,0.85) 1.1px,transparent 3.2px),radial-gradient(circle at 46% 68%,rgba(36,92,158,0.82) 1px,transparent 2.6px),radial-gradient(circle at 80% 70%,rgba(66,86,154,0.80) 0.9px,transparent 2.4px),linear-gradient(160deg,#e8eef8,#f3f6fc)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="liquid_metal"]{background:linear-gradient(128deg,#eef1f6 8%,#b5c0d2 40%,#ffffff 50%,#8f9cb2 64%,#e8edf5)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="iridescence"]{background:linear-gradient(128deg,#f2eff9 6%,rgba(116,174,228,0.52) 32%,rgba(198,136,214,0.48) 58%,rgba(104,192,184,0.46) 82%,#eef3fa)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="neuro_noise"]{background:radial-gradient(ellipse 58% 46% at 30% 42%,rgba(54,94,166,0.42),transparent 62%),radial-gradient(ellipse 52% 44% at 72% 62%,rgba(86,124,188,0.34),transparent 60%),linear-gradient(160deg,#ebf0f9,#f5f7fc)}
      :host([data-light="true"]) .pm-scene-prev[data-scene="water_shimmer"]{background:radial-gradient(ellipse 74% 48% at 32% 38%,rgba(255,255,255,0.88),transparent 60%),radial-gradient(ellipse 68% 45% at 76% 68%,rgba(102,168,202,0.46),transparent 60%),linear-gradient(160deg,#bddceb,#dff0f7)}
      .pm-darkroom-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
      .pm-darkroom-hint{font:500 9.5px/1 Consolas,monospace;color:var(--ter)}
      .pm-slot-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;padding:4px;border-radius:10px;border:1px dashed transparent;transition:border-color .16s ease,background-color .16s ease}
      [data-wall-drop][data-dragover="1"]{border-color:var(--ac)!important;background:color-mix(in srgb,var(--ac) 8%,transparent)}
      .pm-slot-cell{
        position:relative;display:flex;flex-direction:column;border-radius:8px;overflow:hidden;
        background:var(--rail);border:1px solid var(--bdr);transition:border-color .15s ease,box-shadow .15s ease;
      }
      .pm-slot-cell.is-active{border-color:var(--ac);box-shadow:0 0 0 1px color-mix(in srgb,var(--ac) 35%,transparent)}
      .pm-slot-main{position:relative;width:100%;height:58px;display:grid;place-items:center;overflow:hidden;padding:0}
      .pm-slot-thumb{width:100%;height:100%;object-fit:cover;display:block}
      .has-media .pm-slot-main{touch-action:none;user-select:none;cursor:grab}
      .pm-slot-cell.sorting{overflow:visible;z-index:5}
      .sorting>:not(.pm-ghost){opacity:.3}
      .pm-slot-main.pm-ghost{position:absolute;top:0;left:0;pointer-events:none;border-radius:8px;box-shadow:var(--sh-float);outline:2px solid var(--ac);cursor:grabbing}
      .pm-slot-cell[data-dragover]{outline:2px solid var(--ac)}
      .pm-check-wall{position:absolute;top:5px;left:5px;width:16px;height:16px;cursor:pointer;accent-color:var(--ac);margin:0;box-shadow:0 1px 4px #0006}
      [data-wall-start]:disabled{opacity:.5;cursor:default}
      select[data-pref-select=wallSeconds] option{color:var(--fg);background:var(--card)}
      .pm-slot-empty,.pm-slot-ph{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:9.5px;color:var(--ter)}
      .pm-slot-num{
        position:absolute;left:4px;bottom:3px;padding:1px 4px;border-radius:4px;
        font:600 8.5px/1.1 Consolas,monospace;font-style:normal;color:#f4f4f5;
        background:rgba(10,10,14,0.68);backdrop-filter:blur(4px);
      }
      .pm-slot-vidtag{
        position:absolute;right:4px;top:3px;padding:1px 4px;border-radius:4px;
        font:600 8px/1.1 Consolas,monospace;color:#f4f4f5;background:rgba(10,10,14,0.72);
      }
      .pm-slot-bar{
        display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--bdr);background:var(--card);
      }
      .pm-slot-act{
        height:20px;display:grid;place-items:center;font-size:9.5px;color:var(--ter);
        border-right:1px solid var(--bdr);transition:background-color .12s ease,color .12s ease;
      }
      .pm-slot-act:last-child{border-right:0}
      .pm-slot-act:hover{background:var(--hover);color:var(--fg)}
      .pm-slot-act.is-on{background:color-mix(in srgb,var(--ac) 20%,transparent);color:var(--fg);font-weight:600}
      .pm-slot-act.is-del:hover{color:#f47280}

      /* Quota Reset Credits Voucher, Right Dock Subagent Strip & Drawer Spine-Tree Constellation */
      .pv-qcredit,.pm-qcredit-banner{
        display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6.5px 9px;border-radius:8px;
        background:linear-gradient(90deg,rgba(110,231,183,0.10),rgba(147,180,232,0.06));
        border:1px solid rgba(110,231,183,0.28);font-size:11px;color:var(--fg);
      }
      :host([data-light="true"]) .pv-qcredit,:host([data-light="true"]) .pm-qcredit-banner{
        background:linear-gradient(90deg,rgba(22,163,74,0.08),rgba(59,89,152,0.05));
        border-color:rgba(22,163,74,0.26);color:#14532d;
      }
      .pv-qc-l{display:inline-flex;align-items:center;gap:5px;min-width:0}
      .pv-qc-l .cp-ic{color:#6ee7b7;flex:none}
      :host([data-light="true"]) .pv-qc-l .cp-ic{color:#15803d}
      .pv-qc-l b{font-weight:600;white-space:nowrap}
      .pv-qc-l em{font-style:normal;font-size:10px;color:var(--sec);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pv-qc-r{font:500 10px/1 Consolas,monospace;color:#6ee7b7;flex:none}
      :host([data-light="true"]) .pv-qc-r{color:#15803d}
      .pv-qextra{display:grid;gap:4px;padding-top:4px;border-top:1px dashed var(--bdr)}
      .pv-qextra-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;color:var(--sec)}
      .pv-qextra-row b{font-weight:600;color:var(--fg);font-family:Consolas,monospace}

      .prd-sub-sec{padding:7px 12px 8px;gap:5px}
      .prd-sub-toggle{padding:1px 0}
      .prd-sub-hl{display:inline-flex;align-items:center;gap:5px;min-width:0}
      .prd-sub-hl .cp-ic{color:var(--sec);flex:none}
      .prd-sub-sec[data-live="true"] .prd-sub-hl .cp-ic{color:var(--ac)}
      .prd-sub-badge{
        display:inline-flex;align-items:center;gap:4px;font-style:normal;padding:1px 6px;border-radius:99px;font:600 9.5px/1.2 Consolas,monospace;
        background:var(--elev);color:var(--sec);border:1px solid var(--bdr);font-variant-numeric:tabular-nums;
      }
      .prd-sub-badge[data-live="true"]{background:color-mix(in srgb,var(--ac) 18%,transparent);border-color:color-mix(in srgb,var(--ac) 44%,transparent);color:var(--fg)}
      .prd-live-dot{width:4.5px;height:4.5px;border-radius:50%;background:var(--ac);box-shadow:0 0 5px color-mix(in srgb,var(--ac) 80%,transparent);flex:none}
      .prd-sub-cost{font:500 10px/1 Consolas,monospace;color:var(--ter)}
      .prd-sub-sec[data-open="true"] .prd-sh-r > svg{transform:rotate(180deg)}
      .prd-sub-sec .prd-sh-r > svg{transition:transform .16s ease}
      .prd-st-ic{width:12px;height:12px;--psb-write:cpSbWrite;--psb-finish:cpSbFinish;--psb-breathe:cpSbBreath}
      .prd-bg-row .prd-st-ic{width:16px;height:16px}
      .prd-sub-list{display:grid;gap:3px;padding-top:3px}
      .prd-sub-row{
        position:relative;display:flex;flex-direction:column;gap:2px;width:100%;padding:5px 6px;border-radius:6px;text-align:left;
        background:color-mix(in srgb,var(--rail) 46%,color-mix(in srgb,var(--fg) 4%,transparent));border:1px solid transparent;font-size:10.5px;color:var(--fg);
        transition:background-color .13s ease,border-color .13s ease;
      }
      :host([data-light="true"]) .prd-sub-row{background:rgba(255,255,255,0.56)}
      .prd-sub-row[data-depth="2"]{margin-left:10px;width:calc(100% - 10px)}
      .prd-sub-row[data-depth="3"]{margin-left:18px;width:calc(100% - 18px)}
      .prd-sub-row[data-depth="4"]{margin-left:24px;width:calc(100% - 24px)}
      .prd-sub-row[data-depth]:not([data-depth="1"])::before{
        content:"";position:absolute;left:-6px;top:5px;bottom:5px;width:1.5px;border-radius:1px;background:var(--bdr);
      }
      .prd-sub-row:hover{background:var(--hover);border-color:var(--bdr)}
      .prd-sub-row[data-st="running"]{border-color:color-mix(in srgb,var(--ac) 34%,transparent);background:color-mix(in srgb,var(--ac) 9%,color-mix(in srgb,var(--rail) 46%,transparent))}
      .prd-sub-row[data-st="waiting"]{border-color:rgba(229,181,103,0.36);background:rgba(229,181,103,0.07)}
      .prd-sub-row[data-st="error"]{border-color:rgba(244,114,128,0.34)}
      .prd-sub-l1{display:flex;align-items:center;gap:5px;min-width:0;width:100%}
      .prd-sub-goal{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;font-size:10.5px;line-height:1.25}
      .prd-sub-l2{display:flex;align-items:center;gap:4px;padding-left:17px;min-width:0;font:500 9.5px/1.2 Consolas,monospace;color:var(--ter);font-variant-numeric:tabular-nums}
      .prd-sub-act{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .prd-sub-sep{opacity:.5;flex:none}
      .prd-sub-row[data-st="running"] .prd-sub-l2{color:var(--ac)}
      .prd-sub-row[data-st="waiting"] .prd-sub-l2{color:#e5b567}
      .prd-sub-row[data-st="error"] .prd-sub-l2{color:#f47280}
      .prd-sub-row[data-st="completed"] .prd-sub-l2{color:#6ee7b7}
      :host([data-light="true"]) .prd-sub-row[data-st="waiting"] .prd-sub-l2{color:#a16207}
      :host([data-light="true"]) .prd-sub-row[data-st="error"] .prd-sub-l2{color:#b91c1c}
      :host([data-light="true"]) .prd-sub-row[data-st="completed"] .prd-sub-l2{color:#15803d}
      .prd-sub-dot{width:5.5px;height:5.5px;border-radius:50%;flex:none;background:var(--ter);opacity:.65}
      .prd-sub-dot[data-st="running"]{background:var(--ac);opacity:1;box-shadow:0 0 6px color-mix(in srgb,var(--ac) 80%,transparent)}
      .prd-sub-dot[data-st="waiting"]{background:#e5b567;opacity:1}
      .prd-sub-dot[data-st="error"]{background:#f47280;opacity:1}
      .prd-sub-dot[data-st="completed"]{background:#6ee7b7;opacity:.9}
      .prd-sub-dot[data-st="stopped"]{border-radius:1.5px;background:var(--ter);opacity:.85}
      :host([data-light="true"]) .prd-sub-dot[data-st="waiting"]{background:#a16207}
      :host([data-light="true"]) .prd-sub-dot[data-st="error"]{background:#b91c1c}
      :host([data-light="true"]) .prd-sub-dot[data-st="completed"]{background:#15803d}
      .prd-sub-more{
        display:flex;align-items:center;justify-content:space-between;width:100%;padding:4px 6px;margin-top:2px;
        border-radius:6px;font-size:10.5px;color:var(--sec);transition:background-color .13s ease,color .13s ease;
      }
      .prd-sub-more:hover{background:var(--hover);color:var(--fg)}

      /* Right Dock Cross-Session Parallel Strip (Distinct Left-Rail Switcher Aesthetic) */
      .prd-bg-sec{padding:7px 12px 8px;gap:5px}
      .prd-bg-toggle{padding:1px 0}
      .prd-bg-sec[data-live="true"] .prd-sub-hl .cp-ic{color:var(--ac)}
      .prd-bg-sec[data-urgent="true"] .prd-sub-hl .cp-ic{color:#e5b567}
      :host([data-light="true"]) .prd-bg-sec[data-urgent="true"] .prd-sub-hl .cp-ic{color:#a16207}
      .prd-bg-pill{
        font-style:normal;padding:1px 5px;border-radius:4px;font:600 9.5px/1.2 Consolas,monospace;
        background:var(--elev);color:var(--sec);border:1px solid var(--bdr);
      }
      .prd-bg-pill[data-live="true"]{background:color-mix(in srgb,var(--ac) 16%,transparent);border-color:color-mix(in srgb,var(--ac) 40%,transparent);color:var(--fg)}
      .prd-bg-alert{display:inline-flex;align-items:center;gap:3px;font:600 10px/1 Consolas,monospace;color:var(--ter);font-variant-numeric:tabular-nums}
      .prd-bg-alert[data-tone="wait"]{color:#e5b567}
      .prd-bg-alert[data-tone="err"]{color:#f47280}
      .prd-bg-alert[data-tone="run"]{color:var(--ac)}
      .prd-bg-alert[data-tone="ok"]{color:#6ee7b7}
      .prd-bg-alert[data-tone="stop"]{color:var(--ter)}
      :host([data-light="true"]) .prd-bg-alert[data-tone="wait"]{color:#a16207}
      :host([data-light="true"]) .prd-bg-alert[data-tone="err"]{color:#b91c1c}
      :host([data-light="true"]) .prd-bg-alert[data-tone="ok"]{color:#15803d}
      .prd-bg-sec[data-open="true"] .prd-sh-r > svg{transform:rotate(180deg)}
      .prd-bg-sec .prd-sh-r > svg{transition:transform .16s ease}
      .prd-bg-list{display:grid;gap:3px;padding-top:3px}
      .prd-bg-row{
        position:relative;display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;
        padding:4px 6px 4px 9px;border-radius:5px;text-align:left;
        background:color-mix(in srgb,var(--rail) 46%,color-mix(in srgb,var(--fg) 4%,transparent));border:1px solid var(--bdr);font-size:10.5px;color:var(--fg);
        transition:background-color .13s ease,border-color .13s ease;
      }
      :host([data-light="true"]) .prd-bg-row{background:rgba(255,255,255,0.56)}
      .prd-bg-row::before{
        content:"";position:absolute;left:2.5px;top:5px;bottom:5px;width:2px;border-radius:2px;background:var(--ter);opacity:.6;
      }
      .prd-bg-row[data-st="running"]::before{background:var(--ac);opacity:1}
      .prd-bg-row[data-st="waiting"]::before{background:#e5b567;opacity:1}
      .prd-bg-row[data-st="error"]::before{background:#f47280;opacity:1}
      .prd-bg-row[data-st="completed"]::before{background:#6ee7b7;opacity:.95}
      .prd-bg-row[data-st="stopped"]::before{background:var(--ter);opacity:.65}
      .prd-bg-row[data-st="waiting"]{border-color:rgba(229,181,103,0.38);background:rgba(229,181,103,0.08)}
      .prd-bg-row[data-st="error"]{border-color:rgba(244,114,128,0.36)}
      .prd-bg-row:hover{background:var(--hover);border-color:color-mix(in srgb,var(--fg) 18%,transparent)}
      .prd-bg-name{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}
      .prd-bg-meta{flex:none;display:inline-flex;align-items:center;gap:4px;font:500 9.5px/1 Consolas,monospace;color:var(--ter);font-variant-numeric:tabular-nums}
      .prd-bg-meta .cp-ic{opacity:.42;transition:transform .13s ease,opacity .13s ease}
      .prd-bg-row:hover .prd-bg-meta .cp-ic{opacity:.9;transform:translateX(1px)}
      .prd-bg-row[data-st="running"] .prd-bg-meta{color:var(--ac)}
      .prd-bg-row[data-st="waiting"] .prd-bg-meta{color:#e5b567}
      .prd-bg-row[data-st="error"] .prd-bg-meta{color:#f47280}
      .prd-bg-row[data-st="completed"] .prd-bg-meta{color:#6ee7b7}
      :host([data-light="true"]) .prd-bg-row[data-st="waiting"]{border-color:rgba(161,98,7,0.3);background:rgba(245,158,11,0.08)}
      :host([data-light="true"]) .prd-bg-row[data-st="waiting"] .prd-bg-meta{color:#a16207}
      :host([data-light="true"]) .prd-bg-row[data-st="waiting"]::before{background:#a16207}
      :host([data-light="true"]) .prd-bg-row[data-st="error"] .prd-bg-meta{color:#b91c1c}
      :host([data-light="true"]) .prd-bg-row[data-st="error"]::before{background:#b91c1c}
      :host([data-light="true"]) .prd-bg-row[data-st="completed"] .prd-bg-meta{color:#15803d}
      :host([data-light="true"]) .prd-bg-row[data-st="completed"]::before{background:#15803d}
      #pulse-status-card{
        position:fixed;z-index:2147483640;pointer-events:none;min-width:210px;max-width:268px;padding:9px 11px;border-radius:10px;
        background:color-mix(in srgb,var(--bg,#121319) 95%,#1b1e29);backdrop-filter:blur(16px);
        border:1px solid var(--bdr);box-shadow:0 12px 30px rgba(0,0,0,0.46),inset 0 1px 0 rgba(255,255,255,0.08);
        color:var(--fg);font:400 11px/1.45 'Segoe UI Variable','Microsoft YaHei UI',system-ui,sans-serif;
      }
      #pulse-status-card[hidden]{display:none!important}
      #pulse-status-card[data-st="error"]{border-color:rgba(244,114,128,0.42)}
      :host([data-light="true"]) #pulse-status-card{
        background:rgba(252,251,248,0.98);border-color:rgba(24,24,27,0.12);
        box-shadow:0 10px 26px rgba(24,24,27,0.12),inset 0 1px 0 #fff;
      }
      :host([data-light="true"]) #pulse-status-card[data-st="error"]{border-color:rgba(190,18,60,0.34)}
      .psc-head{display:flex;align-items:center;gap:6px;margin-bottom:5px;font-size:11.5px;font-weight:600;color:var(--fg)}
      .psc-ic{width:14px;height:14px;border-radius:50%;display:grid;place-items:center;flex:none;font:700 10px/1 'Segoe UI',sans-serif;font-style:normal}
      #pulse-status-card[data-st="error"] .psc-ic{color:#f47280;border:1.2px solid rgba(244,114,128,0.5)}
      :host([data-light="true"]) #pulse-status-card[data-st="error"] .psc-ic{color:#be123c;border-color:rgba(190,18,60,0.42)}
      #pulse-status-card[data-st="stopped"] .psc-ic{border:1.2px solid color-mix(in srgb,var(--ter) 55%,transparent)}
      #pulse-status-card[data-st="stopped"] .psc-ic::before{content:"";width:5px;height:5px;border-radius:1px;background:var(--ter)}
      .psc-msg{margin:0;color:var(--sec)}
      .psc-grid{margin:0;display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 8px}
      .psc-grid dt{color:var(--ter);white-space:nowrap}
      .psc-grid dd{margin:0;color:var(--fg);word-break:break-word;font-variant-numeric:tabular-nums}

      /* Drawer Subagent Bus / Spine-Tree Constellation (Distinct Telemetry Topology Aesthetic) */
      .pm-sub-card{display:grid;gap:9px}
      .pm-sub-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pm-sub-card [data-toggle-sub-card] .cp-ic{transition:transform .16s ease}
      .pm-sub-card[data-open="true"] [data-toggle-sub-card] .cp-ic{transform:rotate(180deg)}
      .pm-sub-hl{display:inline-flex;align-items:center;gap:6px;min-width:0}
      .pm-sub-hl .cp-ic{color:var(--ac);flex:none}
      .pm-sub-hl h3{margin:0;font-size:12.5px;font-weight:600;color:var(--fg)}
      .pm-sub-ribbon{
        display:grid;gap:6px;padding:8px 10px;border-radius:9px;
        background:linear-gradient(180deg,rgba(255,255,255,0.025),transparent),var(--rail);border:1px solid var(--bdr);
      }
      :host([data-light="true"]) .pm-sub-ribbon{background:#f8f8f6}
      .pm-sub-stats{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--sec)}
      .pm-sub-pills{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}
      .pm-sub-stat{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:99px;background:var(--card);border:1px solid var(--bdr);font-size:10px;color:var(--sec)}
      .pm-sub-stat i{width:5px;height:5px;border-radius:50%;display:inline-block}
      .pm-sub-stat.is-run{color:var(--fg);border-color:color-mix(in srgb,var(--ac) 40%,transparent)}
      .pm-sub-stat.is-run i{background:var(--ac);box-shadow:0 0 6px var(--ac)}
      .pm-sub-stat.is-err{color:#f47280;border-color:rgba(244,114,128,0.34)}
      .pm-sub-stat.is-err i{background:#f47280}
      .pm-sub-stat.is-done i{background:#6ee7b7}
      :host([data-light="true"]) .pm-sub-stat.is-err{color:#b91c1c}
      :host([data-light="true"]) .pm-sub-stat.is-err i{background:#b91c1c}
      :host([data-light="true"]) .pm-sub-stat.is-done i{background:#15803d}
      .pm-sub-split{display:grid;gap:4px}
      .pm-sub-split-lbl{display:flex;align-items:center;justify-content:space-between;font-size:10px;color:var(--ter)}
      .pm-sub-split-lbl b{color:var(--fg);font-weight:600;font-family:Consolas,monospace}
      .pm-sub-split-bar{display:flex;height:4px;border-radius:99px;overflow:hidden;background:color-mix(in srgb,var(--fg) 10%,transparent)}
      .pm-sub-split-bar i.is-main{background:var(--ac)}
      .pm-sub-split-bar i.is-subs{background:#6ee7b7}
      :host([data-light="true"]) .pm-sub-split-bar i.is-subs{background:#15803d}
      .pm-sub-filters{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
      .pm-sub-fbar{display:inline-flex;gap:3px;flex-wrap:wrap}
      .pm-sub-fbtn{
        padding:3px 7px;border-radius:6px;font-size:10.5px;color:var(--sec);background:var(--rail);border:1px solid var(--bdr);
        transition:background-color .13s ease,color .13s ease,border-color .13s ease;
      }
      .pm-sub-fbtn:hover{background:var(--hover);color:var(--fg)}
      .pm-sub-fbtn[aria-pressed="true"]{background:var(--active);border-color:color-mix(in srgb,var(--ac) 46%,var(--bdr));color:var(--fg);font-weight:600}
      .pm-sub-tree{position:relative;display:grid;gap:6px;padding:0 2px 6px 16px;max-height:348px;overflow-y:auto}
      .pm-sub-node{
        position:relative;border-radius:8px;background:var(--rail);border:1px solid var(--bdr);
        transition:border-color .14s ease,background-color .14s ease;
      }
      .pm-sub-node::after{
        content:'';position:absolute;left:-11px;top:-6px;bottom:-6px;width:1.5px;pointer-events:none;
        background:color-mix(in srgb,var(--ac) 28%,var(--bdr));
      }
      .pm-sub-node:first-child::after{top:16px}
      .pm-sub-node:last-child:not(:first-child)::after{bottom:auto;height:23px}
      .pm-sub-node:only-child::after{display:none}
      .pm-sub-node::before{
        content:'';position:absolute;left:-11px;top:16px;width:11px;height:1.5px;pointer-events:none;
        background:color-mix(in srgb,var(--ac) 28%,var(--bdr));
      }
      .pm-sub-node[data-st="running"]::before{background:color-mix(in srgb,var(--ac) 62%,transparent)}
      .pm-sub-node[data-st="running"]{border-color:color-mix(in srgb,var(--ac) 42%,transparent)}
      .pm-sub-node[data-st="error"]{border-color:rgba(244,114,128,0.36)}
      .pm-sub-node[data-locked="true"]{border-color:var(--ac);box-shadow:0 0 0 1px color-mix(in srgb,var(--ac) 30%,transparent)}
      .pm-sub-btn{
        display:grid;gap:4px;width:100%;padding:7px 9px;text-align:left;color:var(--fg);border-radius:8px;
      }
      .pm-sub-btn:hover{background:var(--hover)}
      .pm-sub-top{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
      .pm-sub-id{display:inline-flex;align-items:center;gap:6px;min-width:0;flex:1}
      .pm-sub-id b{font-size:11.5px;font-weight:600;color:var(--fg);white-space:nowrap}
      .pm-sub-path{
        font:500 10px/1.2 Consolas,monospace;color:var(--sec);padding:1px 5px;border-radius:4px;
        background:var(--card);border:1px solid var(--bdr);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:126px;
      }
      .pm-sub-tag{font:600 9.5px/1.2 Consolas,monospace;padding:1.5px 5px;border-radius:4px;background:var(--elev);color:var(--sec);flex:none}
      .pm-sub-tag[data-st="running"]{background:color-mix(in srgb,var(--ac) 20%,transparent);color:var(--fg)}
      .pm-sub-tag[data-st="waiting"]{background:rgba(229,181,103,0.18);color:#e5c37a}
      :host([data-light="true"]) .pm-sub-tag[data-st="waiting"]{background:rgba(180,83,9,0.12);color:#92400e}
      .pm-sub-tag[data-st="error"]{background:rgba(244,114,128,0.16);color:#f47280}
      :host([data-light="true"]) .pm-sub-tag[data-st="error"]{color:#b91c1c}
      .pm-sub-bot{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10px;color:var(--ter)}
      .pm-sub-metrics{display:inline-flex;align-items:center;gap:6px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-sub-ctx{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pm-sub-ctxbar{width:34px;height:3px;border-radius:99px;background:color-mix(in srgb,var(--fg) 12%,transparent);overflow:hidden;display:inline-block}
      .pm-sub-ctxbar i{display:block;height:100%;border-radius:99px;background:var(--ac)}
      .pm-sub-costval{font:600 10.5px/1 Consolas,monospace;color:var(--fg);flex:none}
      .pm-sub-detail{
        display:grid;gap:7px;padding:7px 9px 9px;border-top:1px dashed var(--bdr);background:color-mix(in srgb,var(--card) 75%,transparent);
        border-radius:0 0 8px 8px;
      }
      .pm-sub-dkv{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
      .pm-sub-dkv>div{padding:4px 6px;border-radius:6px;background:var(--rail);border:1px solid var(--bdr);display:grid;gap:1px}
      .pm-sub-dkv span{font-size:9.5px;color:var(--ter)}
      .pm-sub-dkv b{font:600 10.5px/1.2 Consolas,monospace;color:var(--fg)}
      .pm-sub-dtools{display:grid;gap:3px}
      .pm-sub-dtool{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;color:var(--sec)}
      .pm-sub-dtool span{display:inline-flex;align-items:center;gap:5px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-sub-dtool i{width:5px;height:5px;border-radius:50%;background:#6ee7b7;flex:none}
      .pm-sub-dtool i[data-ok="false"]{background:#f47280}
      :host([data-light="true"]) .pm-sub-dtool i{background:#15803d}
      :host([data-light="true"]) .pm-sub-dtool i[data-ok="false"]{background:#b91c1c}
      .pm-sub-dacts{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:2px}
      .pm-sub-dacts code{flex:1;min-width:0;font:500 10.5px/1.2 Consolas,monospace;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-sub-dacts .pm-mini-act{flex:none}
      .pm-lock-banner{
        display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:9px;
        background:color-mix(in srgb,var(--ac) 12%,var(--rail));border:1px solid color-mix(in srgb,var(--ac) 38%,transparent);
        font-size:11px;color:var(--fg);
      }
      .pm-lock-banner>span{display:inline-flex;align-items:center;gap:6px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-sess-group{display:grid;gap:4px}
      .pm-sess-acts{display:inline-flex;align-items:center;gap:4px;flex:none}
      .pm-sess-tree-btn{
        display:inline-flex;align-items:center;gap:3px;padding:4px 7px;border-radius:7px;font-size:10.5px;
        background:var(--rail);border:1px solid var(--bdr);color:var(--sec);white-space:nowrap;
      }
      .pm-sess-tree-btn:hover{background:var(--hover);color:var(--fg)}
      .pm-sess-tree-btn[aria-expanded="true"]{border-color:color-mix(in srgb,var(--ac) 40%,var(--bdr));background:color-mix(in srgb,var(--ac) 11%,var(--rail));color:var(--fg)}
      .pm-sess-kids{position:relative;display:grid;gap:5px;margin-left:14px;padding-left:12px;border-left:1.5px solid color-mix(in srgb,var(--ac) 28%,var(--bdr))}
      .pm-sess-kid{
        position:relative;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:7px;
        background:var(--rail);border:1px solid var(--bdr);font-size:10.5px;
      }
      .pm-sess-kid::before{
        content:'';position:absolute;left:-12px;top:50%;width:12px;height:1.5px;pointer-events:none;
        background:color-mix(in srgb,var(--ac) 28%,var(--bdr));
      }
      .pm-sess-kid[data-locked="true"]{border-color:var(--ac)}
      .pm-sess-kmeta{display:grid;gap:1px;min-width:0;flex:1}
      .pm-sess-kmeta b{font-weight:600;color:var(--fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pm-sess-kmeta small{font-size:10px;color:var(--ter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

      .pm-prompt-decision{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
      .pm-prompt-decision>span,.pm-recovery>span{flex:1 1 140px;min-width:0;overflow-wrap:anywhere}
      .pm-recovery{flex-wrap:wrap}
      :host([data-comfort]) #pulse-modal{width:min(560px,94vw)}
      :host([data-comfort]) .pm-body{gap:16px;font-size:14px;line-height:1.5}
      :host([data-comfort]) :is(.pm-card,.pm-settings-grid,.pm-sliders){gap:14px}
      :host([data-comfort]) .pm-card-head h3{font-size:15px}
      :host([data-comfort]) :is(.pm-srow,.pm-pm-run span,.pm-range-top>span,.pm-notice,.pm-tabbar button){font-size:14px}
      :host([data-comfort]) .pm-srow{min-height:36px}
      :host([data-comfort]) .pm-subbar{flex-wrap:wrap;row-gap:6px}
      :host([data-comfort]) :is(.pm-tabbar button,.pm-subbar button,.pm-mini-act,.pm-ghost-btn,.pm-primary-btn,.pm-pill-btn,.pm-mini-seg button,.pm-close){min-height:32px}
      :host([data-comfort]) :is(.pm-subbar button,.pm-mini-act,.pm-ghost-btn,.pm-primary-btn,.pm-pill-btn,.pm-pm-run small,.pm-sub-note,.pm-range-top>output){font-size:13px;line-height:1.4}
      :host([data-comfort]) :is(.pm-pm-act,.pm-pm-del,.pm-close){width:30px;height:30px}
      :host([data-comfort]) .pm-pm-run{gap:5px;padding-block:10px}
      :host([data-comfort]) input[role="switch"]{width:44px;height:26px;padding:3px}
      :host([data-comfort]) input[role="switch"]:before{width:20px;height:20px}
      :host([data-comfort]) input[role="switch"]:checked:before{transform:translateX(18px)}
      :host([data-comfort]) input[type=range]{min-height:26px;background-size:100% 5px;background-repeat:no-repeat;background-position:center}
      :host([data-comfort]) input[type=range]::-webkit-slider-thumb{width:17px;height:17px}
      :host([data-comfort]) :is(.pm-fold-head,.pm-meters label,.pm-cycles-head){min-height:32px}
      :host([data-comfort]) .pm-mini-seg button{min-width:24px}
      :host([data-comfort]) .pm-slot-act{height:30px;font-size:12px}
      :host([data-comfort]) :is(.pm-hint,.pm-slot-empty,.pm-slot-ph,.pm-pill-tag){font-size:12.5px}
      :host([data-comfort]) .pm-head-acts{max-width:100%;flex-wrap:wrap}
      :host([data-comfort]) .pm-hour-bars{grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));height:172px;row-gap:12px}
      :host([data-comfort]) .pm-hbar span{height:15px;font-size:12px;line-height:15px}
      @media (forced-colors:active){
        input[type=checkbox],input[type=range],input[type=range]::-webkit-slider-thumb{appearance:auto!important}
        input[type=checkbox]::before,input[type=checkbox]::after{display:none!important}
        input[type=range]{height:16px}
        button[aria-selected=true],button[aria-pressed=true]{outline:2px solid Highlight;outline-offset:-2px}
        button:focus-visible{outline:2px dashed ButtonText;outline-offset:0}
      }
      @media (max-width:450px){.pm-ver-tag{display:none}}
      @media (max-width:345px){.pm-brand strong{display:none}}
      @media (max-width:400px){
        .pm-drawer-head .pm-mini-seg button{padding-inline:5px}
      }
      @media (max-width:450px){
        :host([data-comfort]) .pm-hour-bars{grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(3,minmax(0,1fr));height:252px}
        :host([data-comfort]) .pm-slot-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        .pm-body{padding-inline:10px}
        .pm-card{padding-inline:10px}
        .pm-srow{flex-wrap:wrap;gap:6px}
        .pm-srow>span{flex:1 1 120px}
        .pm-char-grid{grid-template-columns:1fr}
        .pm-theme-btn{padding-inline:5px;gap:4px}
        .pm-subbar button{padding-inline:6px}
        .pm-drawer-head{padding-inline:10px;gap:6px}
      }
      @media (prefers-reduced-motion: reduce){
        *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition:none!important}
        button:active:not(:disabled){transform:none!important}
      }
    `;

    const styleNode = document.createElement('style');
    styleNode.textContent = window.__CodexPulseIcons.bubbleCss + SHADOW_CSS;
    shadow.appendChild(styleNode);

    // v6.0 Top-Center Dynamic Optical Toast Capsule Controller
    const toastStack = document.createElement('div');
    toastStack.id = 'pulse-toast-stack';
    toastStack.setAttribute('aria-live', 'polite');
    shadow.appendChild(toastStack);

    const activeToasts = [];
    const icSvg = (name, size = 13) => window.__CodexPulseIcons?.ic(name, size) || '';
    const positionTitlebarToast = () => {
      const vw = window.innerWidth || 1280;
      const safeL = vw >= 980 ? 326 : 16;
      const safeR = vw - (vw >= 980 ? 150 : 144);
      const maxW = Math.max(200, Math.min(520, safeR - safeL));
      const idealLeft = vw / 2;
      const cx = (idealLeft - maxW / 2 < safeL || idealLeft + maxW / 2 > safeR)
        ? Math.round((safeL + safeR) / 2)
        : Math.round(idealLeft);
      toastStack.style.left = `${cx}px`;
      toastStack.style.maxWidth = `${maxW}px`;
    };
    const syncToastTrackState = () => {
      const hasActiveToast = activeToasts.length > 0;
      host.setAttribute('data-toast-active', String(hasActiveToast));
    };
    function dismissToast(entry) {
      if (!entry || entry.removed) return;
      entry.removed = true;
      clearTimeout(entry.timer);
      const i = activeToasts.indexOf(entry);
      if (i >= 0) activeToasts.splice(i, 1);
      entry.el.dataset.leaving = '1';
      setTimeout(() => {
        entry.el.remove();
        syncToastTrackState();
      }, 170);
    }
    function showToast({ icon = 'check', text = '', tone = 'ok', duration = 1850, silent = false, actionLabel = '', onAction = null } = {}) {
      const msg = String(text || '').trim();
      if (!msg) return false;
      if (!silent) playTactileTick(tone === 'ok' ? 'success' : 'tap');
      const dup = !actionLabel && activeToasts.find(t => !t.removed && t.text === msg);
      if (dup) {
        clearTimeout(dup.timer);
        dup.timer = setTimeout(() => dismissToast(dup), duration);
        return true;
      }
      while (activeToasts.length >= 1) {
        const oldest = activeToasts[0];
        if (!oldest) break;
        dismissToast(oldest);
      }
      positionTitlebarToast();
      const escHtml = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const el = document.createElement('div');
      el.className = 'pt-pill';
      el.dataset.tone = tone;
      if (actionLabel) el.dataset.hasAct = '1';
      el.innerHTML = `<span class="pt-ic">${icSvg(icon, 13)}</span><span class="pt-txt">${escHtml(msg)}</span>${actionLabel ? `<button type="button" class="pt-act">${escHtml(actionLabel)}</button>` : ''}`;
      const entry = { el, text: msg, removed: false, timer: 0, dur: duration };
      if (actionLabel && typeof onAction === 'function') {
        const actBtn = el.querySelector('.pt-act');
        actBtn?.addEventListener('click', ev => {
          ev.stopPropagation();
          try { onAction(); } catch {}
          dismissToast(entry);
        });
      }
      el.addEventListener('click', () => dismissToast(entry));
      el.addEventListener('pointerenter', () => clearTimeout(entry.timer));
      el.addEventListener('pointerleave', () => {
        if (!entry.removed) entry.timer = setTimeout(() => dismissToast(entry), actionLabel ? 2200 : 900);
      });
      toastStack.appendChild(el);
      activeToasts.push(entry);
      syncToastTrackState();
      entry.timer = setTimeout(() => dismissToast(entry), duration);
      return true;
    }

    let exportReqSeq = 0;
    function requestHostExport({ fileName, content, kind = 'export' } = {}) {
      if (typeof window.__codexPulseSend !== 'function' || !content) return { handledByHost: false };
      const reqId = `exp_${++exportReqSeq}_${Date.now()}`;
      sendHostCommand({ type: 'saveExportFile', reqId, fileName, content, kind });
      return { handledByHost: true, reqId };
    }

    // v6.0 Pointer-Tracked Radial Specular Sheen (Single rAF-throttled Shadow listener w/ cached target rect)
    const motionPref = window.matchMedia('(prefers-reduced-motion: reduce)');
    const glowEnabled = () => prefs.pointerGlow && prefs.pointerGlowStrength > 0 && !motionPref.matches;
    let sheenRaf = 0;
    let sheenEl = null;
    let sheenRect = null;
    let sheenRectAt = 0;
    const clearSheen = () => {
      if (sheenRaf) { cancelAnimationFrame(sheenRaf); sheenRaf = 0; }
      if (sheenEl) { sheenEl.removeAttribute('data-sheen'); sheenEl = null; sheenRect = null; }
    };
    const onShadowPointerMove = e => {
      if (!glowEnabled()) return;
      const target = e.composedPath().find(n => n && n.nodeType === 1 && n.matches?.('.pm-card, #pulse-right-dock, #pulse-optics-popover, #pulse-quick-palette, #pulse-ctx-menu, #pulse-pet-menu'));
      if (!target) { clearSheen(); return; }
      const cx = e.clientX, cy = e.clientY;
      if (sheenRaf) return;
      sheenRaf = requestAnimationFrame(() => {
        sheenRaf = 0;
        const now = performance.now();
        if (sheenEl !== target || !sheenRect || now - sheenRectAt > 350) {
          if (sheenEl && sheenEl !== target) sheenEl.removeAttribute('data-sheen');
          sheenEl = target;
          sheenRect = target.getBoundingClientRect();
          sheenRectAt = now;
        }
        target.style.setProperty('--mx', `${Math.round(cx - sheenRect.left)}px`);
        target.style.setProperty('--my', `${Math.round(cy - sheenRect.top)}px`);
        if (!target.hasAttribute('data-sheen')) target.setAttribute('data-sheen', '1');
      });
    };
    shadow.addEventListener('pointermove', onShadowPointerMove, { passive: true });
    document.addEventListener('pointerleave', clearSheen);

    // Restrained Left Sidebar & Composer Pointer Sheen (100% GPU-Composited translate3d + Cached Rects, Zero Per-Frame Layout/Repaint)
    const sbSheen = document.createElement('div');
    sbSheen.id = 'pulse-sidebar-sheen';
    sbSheen.setAttribute('aria-hidden', 'true');
    const sbOrb = document.createElement('i');
    sbOrb.className = 'cp-sh-orb';
    const sbEdge = document.createElement('i');
    sbEdge.className = 'cp-sh-edge';
    sbSheen.append(sbOrb, sbEdge);
    const cpSheen = document.createElement('div');
    cpSheen.id = 'pulse-composer-sheen';
    cpSheen.setAttribute('aria-hidden', 'true');
    const cpOrb = document.createElement('i');
    cpOrb.className = 'cp-sh-orb';
    cpSheen.append(cpOrb);
    shadow.prepend(cpSheen);
    shadow.prepend(sbSheen);
    let hostSheenRaf = 0;
    let hostSheenCache = { sbEl: null, sbR: null, sbAt: 0, cpEl: null, cpR: null, cpRad: '18px', cpAt: 0 };
    const invalidateSheenCache = () => {
      hostSheenCache.sbAt = 0; hostSheenCache.cpAt = 0; sheenRectAt = 0;
      if (cpSheen.hasAttribute('data-active')) {
        const cEl = composerEl && composerEl.isConnected ? composerEl : null;
        const r = cEl ? visibleRect(cEl) : null;
        if (!r || r.width < 160 || r.height < 36 || lastHostPtrX < r.left || lastHostPtrX > r.right || lastHostPtrY < r.top || lastHostPtrY > r.bottom) {
          clearCpSheen();
        } else {
          hostSheenCache.cpEl = cEl;
          hostSheenCache.cpR = r;
          hostSheenCache.cpAt = performance.now();
          cpSheen.style.left = `${Math.round(r.left)}px`;
          cpSheen.style.top = `${Math.round(r.top)}px`;
          cpSheen.style.width = `${Math.round(r.width)}px`;
          cpSheen.style.height = `${Math.round(r.height)}px`;
          cpSheen.style.borderRadius = getComputedStyle(cEl).borderRadius || '18px';
          cpOrb.style.transform = `translate3d(${Math.round(lastHostPtrX - r.left - 210)}px,${Math.round(lastHostPtrY - r.top - 210)}px,0)`;
        }
      }
    };
    const clearSbSheen = () => { if (sbSheen.hasAttribute('data-active')) sbSheen.removeAttribute('data-active'); };
    const clearCpSheen = () => { if (cpSheen.hasAttribute('data-active')) cpSheen.removeAttribute('data-active'); };
    const clearHostSheens = () => {
      if (hostSheenRaf) { cancelAnimationFrame(hostSheenRaf); hostSheenRaf = 0; }
      clearSbSheen(); clearCpSheen();
    };
    const syncGlow = e => {
      if (e?.type === 'change') queueMicrotask(() => {
        if (!destroyed && modal?.isOpen && modal.activeNav === 'atelier') modal.render();
      });
      host.style.setProperty('--cp-sheen', String(glowEnabled() ? prefs.pointerGlowStrength / 100 : 0));
      if (!glowEnabled()) { clearSheen(); clearHostSheens(); }
    };
    motionPref.addEventListener('change', syncGlow);
    window.addEventListener('blur', clearSheen);
    let lastHostPtrX = 0, lastHostPtrY = 0, lastHostComp = null, lastHostSb = null;
    const onDocHostPointerMove = e => {
      if (!glowEnabled()) return;
      const raw = e.target;
      if (raw !== host) clearSheen();
      if (!raw || raw.nodeType !== 1 || raw === host) { clearHostSheens(); return; }
      const comp = raw.closest?.('[data-pulse-composer="true"]') || null;
      const sb = comp ? null : (raw.closest?.('aside, nav[class*="Navigation-"], nav.sidebar-foreground, [class*="sidebar-foreground"]') || null);
      if (!comp && (!sb || sb.id === 'pulse-right-dock')) { clearHostSheens(); return; }
      lastHostPtrX = e.clientX;
      lastHostPtrY = e.clientY;
      lastHostComp = comp;
      lastHostSb = sb;
      if (hostSheenRaf) return;
      hostSheenRaf = requestAnimationFrame(() => {
        hostSheenRaf = 0;
        const now = performance.now();
        const cx = lastHostPtrX, cy = lastHostPtrY;
        const cEl = lastHostComp, sEl = lastHostSb;
        if (cEl) {
          clearSbSheen();
          if (hostSheenCache.cpEl !== cEl || !hostSheenCache.cpR || now - hostSheenCache.cpAt > 400) {
            const r = cEl.getBoundingClientRect();
            hostSheenCache.cpEl = cEl;
            hostSheenCache.cpR = r;
            hostSheenCache.cpAt = now;
            if (r.width >= 160 && r.height >= 36) {
              hostSheenCache.cpRad = getComputedStyle(cEl).borderRadius || '18px';
              cpSheen.style.left = `${Math.round(r.left)}px`;
              cpSheen.style.top = `${Math.round(r.top)}px`;
              cpSheen.style.width = `${Math.round(r.width)}px`;
              cpSheen.style.height = `${Math.round(r.height)}px`;
              cpSheen.style.borderRadius = hostSheenCache.cpRad;
            }
          }
          const r = hostSheenCache.cpR;
          if (!r || r.width < 160 || r.height < 36) { clearCpSheen(); return; }
          cpOrb.style.transform = `translate3d(${Math.round(cx - r.left - 210)}px,${Math.round(cy - r.top - 210)}px,0)`;
          if (!cpSheen.hasAttribute('data-active')) cpSheen.setAttribute('data-active', '1');
        } else if (sEl) {
          clearCpSheen();
          if (hostSheenCache.sbEl !== sEl || !hostSheenCache.sbR || now - hostSheenCache.sbAt > 400) {
            const r = sEl.getBoundingClientRect();
            hostSheenCache.sbEl = sEl;
            hostSheenCache.sbR = r;
            hostSheenCache.sbAt = now;
            if (r.width >= 120 && r.width <= 460 && r.height >= 160 && r.left <= 80) {
              sbSheen.style.left = `${Math.round(r.left)}px`;
              sbSheen.style.top = `${Math.round(r.top)}px`;
              sbSheen.style.width = `${Math.round(r.width)}px`;
              sbSheen.style.height = `${Math.round(r.height)}px`;
            }
          }
          const r = hostSheenCache.sbR;
          if (!r || r.width < 120 || r.width > 460 || r.height < 160 || r.left > 80) { clearSbSheen(); return; }
          sbOrb.style.transform = `translate3d(${Math.round(cx - r.left - 180)}px,${Math.round(cy - r.top - 180)}px,0)`;
          sbEdge.style.transform = `translate3d(0,${Math.round(cy - r.top - 130)}px,0)`;
          if (!sbSheen.hasAttribute('data-active')) sbSheen.setAttribute('data-active', '1');
        }
      });
    };
    document.addEventListener('pointermove', onDocHostPointerMove, { passive: true });
    document.addEventListener('pointerleave', clearHostSheens);
    window.addEventListener('blur', clearHostSheens);

    const sendHostCommand = cmd => {
      if (typeof window.__codexPulseSend === 'function') {
        window.__codexPulseSend(JSON.stringify(cmd));
        return true;
      }
      return false;
    };

    let modal;
    let optics;
    let stage;
    let hostTintMorphTimer = 0;
    const syncThemeVisuals = res => {
      if (!res) return;
      const { isLight, palette } = res;
      if (res.tintMorph) {
        clearTimeout(hostTintMorphTimer);
        host.setAttribute('data-tint-morph', '1');
        hostTintMorphTimer = setTimeout(() => host.removeAttribute('data-tint-morph'), 880);
      } else {
        clearTimeout(hostTintMorphTimer);
        host.removeAttribute('data-tint-morph');
      }
      host.setAttribute('data-light', String(isLight));
      host.setAttribute('data-chroma-sync', String(Boolean(res.chromaSync && res.useThemeChroma)));
      host.setAttribute('data-scene-wall', res.isSceneWall ? '1' : '0');
      host.setAttribute('data-wall-quality', res.wallQuality || 'balanced');
      if (palette) {
        host.style.setProperty('--bg', palette.canvas || '#121318');
        host.style.setProperty('--card', palette.card || '#17181f');
        host.style.setProperty('--elev', palette.elevated || '#1e2029');
        host.style.setProperty('--rail', palette.rail || '#0e0f14');
        host.style.setProperty('--fg', palette.fg || '#eef1f7');
        host.style.setProperty('--sec', palette.sec || '#9ca3b5');
        host.style.setProperty('--ter', palette.ter || '#6b7285');
        host.style.setProperty('--bdr', palette.border || 'rgba(255,255,255,0.09)');
        host.style.setProperty('--ac', palette.accent || '#818cf8');
        host.style.setProperty('--ac-bg', palette.accentBg || 'rgba(99,102,241,0.16)');
      }
      const syncHostGlassVars = () => {
        const dOp = prefs.drawerOpacity ?? 72;
        const pOp = prefs.popupOpacity ?? prefs.panelOpacity ?? 74;
        const toBlur = (v, def) => v != null ? (v > 0 ? `blur(${v}px)` : 'none') : def;
        host.style.setProperty('--panel-op', `${Math.round(Number(prefs.panelOpacity ?? 74))}%`);
        host.style.setProperty('--drawer-op', `${dOp}%`);
        host.toggleAttribute('data-drawer-zero', dOp === 0);
        host.toggleAttribute('data-drawer-blur', prefs.drawerBlur != null);
        host.style.setProperty('--drawer-blur', toBlur(prefs.drawerBlur, 'blur(22px) saturate(125%)'));
        host.toggleAttribute('data-dock-bg', prefs.dockOpacity != null);
        host.toggleAttribute('data-dock-blur', prefs.dockBlur != null);
        host.style.setProperty('--dock-op', `${prefs.dockOpacity ?? 76}%`);
        host.style.setProperty('--dock-blur', toBlur(prefs.dockBlur, 'blur(18px)'));
        host.toggleAttribute('data-popup-bg', prefs.popupOpacity != null);
        host.toggleAttribute('data-popup-blur', prefs.popupBlur != null);
        host.style.setProperty('--popup-op', `${pOp}%`);
        host.style.setProperty('--popup-blur', toBlur(prefs.popupBlur, 'blur(16px)'));
      };
      syncHostGlassVars();
      optics?.setThemeMode(isLight, palette?.accent, res.chromaSync, res.useThemeChroma);
      stage?.setThemeMode(isLight, palette?.accent, res.chromaSync, res.useThemeChroma);
    };

    const surface = new PrismSurfaceController({
      acceptWallVersion,
      shadowRoot: shadow,
      onSystemThemeChange: res => {
        syncThemeVisuals(res);
        if (modal?.isOpen && (modal.activeNav === 'atelier' || modal.activeNav === 'companions')) modal.render();
      },
      onWallpaperRestored: info => {
        if (info?.res) syncThemeVisuals(info.res);
        if (info?.ok && info.slot && prefs.wallpaper === 'custom') {
          prefs.wallSlot = info.slot;
          if (prefs.wallRun) savePrefs(true, true);
        }
        if (info && !info.ok && prefs.wallpaper === 'custom' && hostPrefsSynced && wallIndexReady && !hostWallSlots.some(s => s.slot === prefs.wallSlot)) {
          prefs = sanitizePrefs({ ...prefs, wallpaper: 'off' });
          savePrefs(false, true);
        }
        if (modal?.isOpen && modal.activeNav === 'atelier') modal.render();
      },
      onWallHost: (op, a) => {
        if (op === 'load') {
          if (!wallIndexReady && typeof window.__codexPulseSend === 'function') return true;
          return requestMirror(hostWallSlots.find(s => s.slot === a));
        }
        // The host may echo the saved index before the thumbnail list refreshes.
        if (op === 'save' || op === 'local') prefs.wallVersions = { ...prefs.wallVersions, [a.slot]: a.version };
        sendHostCommand(op === 'del' ? { type: 'deleteWallpaperSlot', slot: a }
          : { type: op === 'save' ? 'saveWallpaperSlot' : 'markLocalWallpaperSlot', ...a });
      },
      onExitFocus: () => {
        prefs = sanitizePrefs({ ...prefs, focusMode: false });
        savePrefs();
        applyAll();
        if (modal?.isOpen && modal.activeNav === 'atelier') modal.render();
      }
    });
    function requestMirror(rec) {
      if (!rec || !canMirror(rec)) return false;
      const pending = pendingWalls.get(rec.slot);
      if (pending && pending.version === rec.version && Date.now() - pending.at < 10000) return true;
      pendingWalls.set(rec.slot, { version: rec.version, at: Date.now() });
      if (sendHostCommand({ type: 'loadWallpaperSlot', slot: rec.slot })) return true;
      pendingWalls.delete(rec.slot);
      return false;
    }

    // Let the desktop version index arrive before opening an older profile's
    // IndexedDB. Standalone and older bridges still work without an index event.
    function restoreSelectedWall() {
      clearTimeout(wallBootTimer);
      wallBootTimer = 0;
      if (destroyed || !(prefs.wallpaper === 'custom' || prefs.wallSlotDark || prefs.wallSlotLight)) return;
      const restore = () => {
        wallBootTimer = 0;
        if (!destroyed) void surface.restorePersistedWallpaper();
      };
      if (!wallIndexReady && typeof window.__codexPulseSend === 'function') wallBootTimer = setTimeout(restore, 360);
      else restore();
    }
    let statusCard = null;
    // Unified Transient Menu Mutex & Top-Banner Toast Clearance
    const dismissTransientMenus = (except = '') => {
      statusCard?.hide?.();
      if (except !== 'grill') enhancerRef?.closeGrillPopover?.(false);
      if (except !== 'ctx-menu') enhancerRef?.closeContextMenu?.();
      if (except !== 'pet-menu') stage?.closeMenu?.();
      if (except !== 'selection') enhancerRef?.closeSelectionPill?.();
      if (except !== 'popover' && optics?.openKind) optics.closePopover();
      if (except !== 'palette' && enhancerRef?.paletteOpen) enhancerRef.closeQuickPalette();
    };
    const syncTopBannerClearance = () => {
      const hasTop = Boolean(
        (enhancerRef?.autoCompactEl && !enhancerRef.autoCompactEl.hidden) ||
        (optics?.ctxGuardEl && !optics.ctxGuardEl.hidden)
      );
      host.setAttribute('data-top-banner', String(hasTop));
    };

    stage = new PixelStageController({
      shadowRoot: shadow,
      isPopoverOpen: () => Boolean(optics?.openKind),
      onMenuOpen: src => dismissTransientMenus(src),
      onTactile: kind => playTactileTick(kind || 'tap'),
      onOpenModal: tab => modal?.open(tab),
      onToggleCompanion: id => {
        if (!COMPANIONS[id]) return;
        const list = (prefs.companions || ['terminal']).filter(x => Boolean(COMPANIONS[x]));
        if (list.includes(id)) {
          if (list.length > 1) list.splice(list.indexOf(id), 1);
        } else {
          if (list.length >= MAX_ACTIVE) list.shift();
          list.push(id);
        }
        prefs = sanitizePrefs({ ...prefs, companions: list.length ? list : ['terminal'], showCompanions: true });
        savePrefs();
        applyAll();
        if (modal?.isOpen && modal.activeNav === 'companions') modal.render();
      },
      onToggleWalk: next => {
        prefs = sanitizePrefs({ ...prefs, walkMode: Boolean(next) });
        savePrefs();
        applyAll();
        if (modal?.isOpen && modal.activeNav === 'companions') modal.render();
      },
      onToggleTerminalHud: next => {
        prefs = sanitizePrefs({ ...prefs, terminalHud: Boolean(next) });
        savePrefs();
        applyAll();
        if (modal?.isOpen && modal.activeNav === 'companions') modal.render();
      },
      onBuildHandover: mode => enhancer.buildHandoverBrief(mode),
      onQuickCompact: () => {
        if (!optics?.insertCompactCommand?.()) return;
        showToast({ icon: 'compress', tone: 'ok', text: '伙伴已填入 /compact 指令' });
      },
      onQuickReview: () => {
        const rev = (prefs.quickPrompts || DEFAULT_QUICK_PROMPTS).find(p => p.id === 'review');
        enhancer?.insertTextToComposer?.(rev?.text || '请先审阅我最近的改动，重点检查边界条件、潜在回归与性能风险，再给出修改建议。');
        showToast({ icon: 'search', tone: 'info', text: '伙伴已装填改动审阅提示词' });
      },
      onFeedSelection: selText => {
        const clean = String(selText || '').trim().slice(0, 600);
        if (!clean) return;
        const quote = clean.split(/\r?\n/).map(l => `> ${l}`).join('\n');
        enhancer?.insertTextToComposer?.(`${quote}\n\n请基于以上内容帮我分析：`);
        showToast({ icon: 'sparkles', tone: 'ok', text: '伙伴已将选中引用装入输入框' });
      },
      onBondAction: (kind, actorId) => {
        const fid = COMPANIONS[actorId] ? actorId : (prefs.companions?.[0] || 'terminal');
        const cur = prefs.petBond || { pets: 0, tricks: 0, feeds: 0, byForm: {} };
        const byForm = { ...(cur.byForm || {}) };
        const fc = { pets: 0, tricks: 0, feeds: 0, pomos: 0, ...(byForm[fid] || {}) };
        const next = { ...cur, byForm };
        if (kind === 'pet') { next.pets = (Number(next.pets) || 0) + 1; fc.pets += 1; }
        else if (kind === 'trick') { next.tricks = (Number(next.tricks) || 0) + 1; fc.tricks += 1; }
        else if (kind === 'feed') { next.feeds = (Number(next.feeds) || 0) + 1; fc.feeds += 1; }
        byForm[fid] = fc;
        prefs = sanitizePrefs({ ...prefs, petBond: next });
        savePrefs();
        syncProgression(latestTelemetry, true);
        if (modal?.isOpen && modal.activeNav === 'companions' && modal.subNav?.companions === 'pomo') modal.render();
      },
      onPomodoroDone: kind => {
        if (kind === 'focus') {
          const today = localDateStr();
          const prevCount = prefs.pomoStats?.date === today ? (Number(prefs.pomoStats.count) || 0) : 0;
          const prevTotal = Math.max(prevCount, Number(prefs.pomoStats?.totalCount || 0));
          const byForm = { ...(prefs.petBond?.byForm || {}) };
          for (const fid of (prefs.companions || ['terminal'])) {
            if (!COMPANIONS[fid]) continue;
            byForm[fid] = { pets: 0, tricks: 0, feeds: 0, pomos: 0, ...(byForm[fid] || {}), pomos: (Number(byForm[fid]?.pomos) || 0) + 1 };
          }
          prefs = sanitizePrefs({
            ...prefs,
            pomoStats: { date: today, count: prevCount + 1, totalCount: prevTotal + 1 },
            petBond: { ...(prefs.petBond || {}), byForm }
          });
          savePrefs();
          syncProgression(latestTelemetry, true);
          if (modal?.isOpen && modal.activeNav === 'companions') modal.render();
        }
        if (prefs.notifySound !== false) playSoftChime('done');
        emitBackgroundAlert({
          kind: 'pomodoro',
          level: 'info',
          title: kind === 'break' ? '小憩时间到' : '番茄专注已完成',
          body: kind === 'break' ? '5 分钟小憩结束，精神满满继续推进吧。' : '25 分钟专注完成，起身喝口水歇 5 分钟吧。'
        });
      },
      onPomodoroChange: () => {
        optics?.refreshRightDock?.();
        if (modal?.isOpen && modal.activeNav === 'companions') modal.render();
      },
      onNotifyToast: ({ icon, tone, text }) => {
        if (text) showToast({ icon: icon || 'sparkles', tone: tone || 'info', text });
      }
    });
    shadow.appendChild(stage.wrap);

    statusCard = new StatusDetailCard(shadow);
    const enhancer = new WorkbenchEnhancerController({
      shadowRoot: shadow,
      statusCard,
      getPrompts: () => prefs.quickPrompts || DEFAULT_QUICK_PROMPTS,
      getTelemetry: () => latestTelemetry,
      getActiveUiThread: () => detectActiveUiThread(),
      onTriggerSlash: cmd => {
        surface.triggerKeystrokeBeat();
        stage.notifyComposerActivity({ isKeystroke: true, slashCmd: cmd || '' });
      },
      onSearchSessions: (reqId, query) => {
        sendHostCommand({ type: 'searchSessions', reqId, query });
      },
      onQueueAutoSendChange: on => {
        prefs = sanitizePrefs({ ...prefs, queueAutoSend: Boolean(on) });
        savePrefs();
        if (modal?.isOpen && modal.activeNav === 'tasks') modal.render();
      },
      onBookmarksChange: () => {
        scheduleHostPrefsMirror();
      },
      onNotify: payload => { syncTopBannerClearance(); showToast(payload); },
      onSaveExportFile: requestHostExport,
      onMenuOpen: src => dismissTransientMenus(src),
      onTactile: kind => playTactileTick(kind || 'tap'),
      onAutoCompactToggle: visible => {
        optics?.setAutoCompactVisible?.(visible);
        syncTopBannerClearance();
      },
      onManualCompactStateChange: () => optics?.syncManualCompactUi?.(),
      onFeedPet: selText => {
        const quoted = String(selText || '').trim().slice(0, 1000);
        if (!quoted) return;
        enhancer.insertIntoComposer(`> ${quoted.replace(/\n/g, '\n> ')}\n\n请重点解析这段内容：`);
        stage?.notifyComposerActivity?.({ isKeystroke: true });
        showToast({ icon: 'sparkles', tone: 'ok', text: '已投喂伙伴并填入追问' });
      },
      onOpenDrawer: tab => modal?.open(tab || 'pulse'),
      onReviewGit: () => {
        const prompt = optics?.buildGitReviewPrompt?.('review');
        if (prompt) {
          enhancer.insertIntoComposer(prompt);
          showToast({ icon: 'fileCode', tone: 'ok', text: '已生成 Git 改动审阅指令' });
        } else {
          optics?.openGitPopover?.();
        }
      },
      onToggleFocus: () => {
        prefs = sanitizePrefs({ ...prefs, focusMode: !prefs.focusMode });
        savePrefs(); applyAll();
        showToast({ icon: 'eye', tone: 'info', text: prefs.focusMode ? '已进入沉浸专注模式 (Alt+Z)' : '已退出专注模式' });
      },
      getGitDiff: () => optics?._resolveGitView?.().gd || null,
      onOpenTurnAudit: () => {
        stage.hideBubble();
        modal?.openTurnAudit?.();
        syncLayout();
      },
      onTriggerHostShortcut: (action, reqId) => sendHostCommand({ type: 'triggerShortcut', action, reqId })
    });
    enhancerRef = enhancer;

    const isSafeSessionId = id => typeof id === 'string' && /^[a-zA-Z0-9_.:-]{1,96}$/.test(id.trim());
    const jumpToSession = item => {
      statusCard?.hide?.();
      if (!item) return;
      const rawTid = typeof item.threadId === 'string' ? item.threadId.trim() : '';
      if (rawTid && !isSafeSessionId(rawTid)) return;
      const canonical = rawTid
        ? ((latestTelemetry?.sessionsList || []).find(x => x && x.threadId === rawTid) || { ...item, threadId: rawTid })
        : item;
      const res = enhancer.focusSidebarSession(canonical);
      if (res?.ok) {
        playTactileTick('tap');
        return;
      }
      if (modal) {
        modal.sessionQuery = String(canonical.title || '').slice(0, 24);
        modal.open('tasks:ledger');
        showToast({ icon: 'layers', tone: 'info', text: '左侧栏暂未展示该会话，已在会话目录中定位' });
      }
    };

    optics = new InlineOpticsController({
      shadowRoot: shadow,
      statusCard,
      onOpenDashboard: tab => modal?.open(tab),
      onOpenSubagent: tid => modal?.openSubagent?.(tid),
      onJumpSession: jumpToSession,
      onCommand: sendHostCommand,
      onBuildHandover: mode => {
        const res = enhancer.buildHandoverBrief(mode);
        if (res?.ok) showToast({ icon: 'clipboard', tone: 'ok', text: mode === 'insert' ? '已提炼交接摘要并填入输入框' : '已复制结构化交接摘要' });
        else if (res?.message) showToast({ icon: 'alert', tone: 'warn', text: res.message });
        return res;
      },
      onInsertCompact: () => enhancer.insertCompactCommand(),
      onManualCompact: opts => enhancer.triggerManualCompact(opts),
      getManualCompactState: () => enhancer.getManualCompactUiState(),
      getCompactIdentity: () => enhancer.captureManualCompactIdentity(),
      onInsertText: text => {
        enhancer.insertIntoComposer(text);
        surface.triggerKeystrokeBeat();
        showToast({ icon: 'check', tone: 'ok', text: '已插入到输入框' });
      },
      onRequestGitDiff: reqId => sendHostCommand({ type: 'getGitDiff', reqId }),
      onRequestFileDiff: (reqId, filePath) => sendHostCommand({ type: 'getFileDiff', reqId, path: filePath }),
      onOpenHistorySearch: () => enhancer.openHistorySearch(''),
      onPomodoroToggle: () => {
        const ps = stage.getPomodoroState();
        if (ps.active) {
          stage.stopPomodoro();
          showToast({ icon: 'clock', tone: 'info', text: '已结束本轮番茄专注' });
        } else {
          stage.startPomodoro(25, 'focus');
          showToast({ icon: 'clock', tone: 'ok', text: '番茄专注 25 分钟已启动' });
        }
        modal?.syncSidebarStatus();
      },
      getPomodoroState: () => stage.getPomodoroState(),
      onRightDockCollapse: collapsed => {
        prefs = sanitizePrefs({ ...prefs, rightDockCollapsed: Boolean(collapsed) });
        savePrefs();
        syncLayout();
        playTactileTick('toggle');
      },
      onDockFilesToggle: open => {
        prefs = sanitizePrefs({ ...prefs, dockFilesOpen: Boolean(open) });
        savePrefs();
      },
      onOrbClick: info => {
        const phaseTxt = info?.phase === 'generating' ? `正在生成回复 · ${(info.speed || 0).toFixed(1)} tok/s`
          : info?.phase === 'tool' ? '正在执行操作'
          : info?.phase === 'thinking' ? '正在思考'
          : info?.phase === 'waiting' ? '等待你的操作确认'
          : `系统就绪 · 上下文 ${info?.ctxPct || 0}%`;
        showToast({ icon: 'pulse', tone: 'info', text: phaseTxt });
      },
      onPopoverOpen: () => { dismissTransientMenus('popover'); if (stage.bubble) stage.bubble.hidden = true; playTactileTick('tap'); },
      onFloatMove: pos => {
        prefs = sanitizePrefs({ ...prefs, floatPos: pos });
        savePrefs();
      }
    });

    modal = new WorkbenchModalController({
      shadowRoot: shadow,
      getPrefs: () => prefs,
      previewPrefs: patch => {
        if (patch.localLook) {
          const { localLook, ...rest } = patch;
          patch = { ...rest, localWallLook: window.__CodexPulseSurface.sharedWallLook(localLook), v68WallLookMigrated: true };
        }
        prefs = sanitizePrefs({ ...prefs, ...patch });
        const dOp = prefs.drawerOpacity ?? 72;
        const pOp = prefs.popupOpacity ?? prefs.panelOpacity ?? 74;
        const toBlur = (v, def) => v != null ? (v > 0 ? `blur(${v}px)` : 'none') : def;
        host.style.setProperty('--panel-op', `${Math.round(Number(prefs.panelOpacity ?? 74))}%`);
        host.style.setProperty('--drawer-op', `${dOp}%`);
        host.toggleAttribute('data-drawer-zero', dOp === 0);
        host.toggleAttribute('data-drawer-blur', prefs.drawerBlur != null);
        host.style.setProperty('--drawer-blur', toBlur(prefs.drawerBlur, 'blur(22px) saturate(125%)'));
        host.toggleAttribute('data-dock-bg', prefs.dockOpacity != null);
        host.toggleAttribute('data-dock-blur', prefs.dockBlur != null);
        host.style.setProperty('--dock-op', `${prefs.dockOpacity ?? 76}%`);
        host.style.setProperty('--dock-blur', toBlur(prefs.dockBlur, 'blur(18px)'));
        host.toggleAttribute('data-popup-bg', prefs.popupOpacity != null);
        host.toggleAttribute('data-popup-blur', prefs.popupBlur != null);
        host.style.setProperty('--popup-op', `${pOp}%`);
        host.style.setProperty('--popup-blur', toBlur(prefs.popupBlur, 'blur(16px)'));
        surface.applyLiveVars(patch);
      },
      commitPrefs: () => {
        savePrefs();
        applyAll();
      },
      updatePrefs: patch => {
        modal?.absorbLivePatch?.();
        if (patch.localLook) {
          const { localLook, ...rest } = patch;
          patch = { ...rest, localWallLook: window.__CodexPulseSurface.sharedWallLook(localLook), v68WallLookMigrated: true };
        }
        const prevTheme = prefs.theme;
        const prevAccent = prefs.accent;
        const prevChroma = prefs.chromaSync;
        const prevTint = prefs.petTint;
        const prevFocus = prefs.focusMode;
        const prevDock = prefs.rightDock;
        prefs = sanitizePrefs(patch?.__resetAll ? patch : { ...prefs, ...patch });
        savePrefs();
        applyAll();
        if (prefs.theme !== prevTheme || prefs.accent !== prevAccent || prefs.chromaSync !== prevChroma || prefs.petTint !== prevTint) {
          stage?.triggerChromaFlash?.();
        }
        if (patch?.__resetAll) showToast({ icon: 'reset', tone: 'info', text: '已恢复全部默认配置' });
        else if (patch?.theme && prefs.theme !== prevTheme) showToast({ icon: 'sparkles', tone: 'ok', text: `已切换主题 · ${PALETTES[prefs.theme]?.name || prefs.theme}` });
        else if (patch?.focusMode !== undefined && prefs.focusMode !== prevFocus) showToast({ icon: 'eye', tone: 'info', text: prefs.focusMode ? '已进入沉浸专注模式 (Alt+Z)' : '已退出专注模式' });
        else if (patch?.rightDock !== undefined && prefs.rightDock !== prevDock) playTactileTick('toggle');
      },
      onUploadWallpaper: async (file, slotIdx = 1) => {
        modal?.flushLiveCommit?.();
        const res = await surface.setWallpaperSlot(slotIdx || prefs.wallSlot || 1, file);
        if (res?.ok) {
          modal?.absorbLivePatch?.();
          prefs = sanitizePrefs({ ...prefs, wallpaper: 'custom', wallRun: prefs.wallRun && prefs.wallChecks.includes(res.slot), wallSlot: res.slot || 1, wallVersions: { ...prefs.wallVersions, [res.slot]: res.version } });
          savePrefs();
          applyAll();
        }
        return res;
      },
      onActivateWallpaperSlot: async slotIdx => {
        modal?.flushLiveCommit?.();
        const res = await surface.activateWallpaperSlot(slotIdx, true);
        if (res?.ok) {
          modal?.absorbLivePatch?.();
          prefs = sanitizePrefs({ ...prefs, wallpaper: 'custom', wallRun: prefs.wallRun && prefs.wallChecks.includes(res.slot), wallSlot: res.slot });
          savePrefs();
          applyAll();
        }
        return res;
      },
      onDeleteWallpaperSlot: async slotIdx => {
        modal?.flushLiveCommit?.();
        const res = await surface.deleteWallpaperSlot(slotIdx);
        if (!res?.ok) return res;
        modal?.absorbLivePatch?.();
        const patch = { wallOrder: [...prefs.wallOrder.filter(i => i !== slotIdx),slotIdx], wallChecks: prefs.wallChecks.filter(i => i !== slotIdx), wallVersions: { ...prefs.wallVersions } };
        delete patch.wallVersions[slotIdx];
        if (prefs.wallSlotDark === slotIdx) patch.wallSlotDark = 0;
        if (prefs.wallSlotLight === slotIdx) patch.wallSlotLight = 0;
        if (surface.wallpaper !== 'custom') patch.wallpaper = surface.wallpaper;
        else patch.wallSlot = surface.wallSlot;
        prefs = sanitizePrefs({ ...prefs, ...patch });
        savePrefs();
        applyAll();
        return res;
      },
      onRestoreWallBackup: slot => {
        const source = hostWallSlots.find(s => s.slot === slot && s.backupVersion);
        if (!source) return '备份已变更，请重新打开暗房';
        const occupied = new Set([...surface.getWallpaperSlots(), ...hostWallSlots.filter(s => !s.backupOnly)].map(s => s.slot));
        const target = prefs.wallOrder.find(i => i !== slot && !occupied.has(i));
        if (!target) return '没有其他空槽，请先腾出一个位置';
        const reqId = wallVersion();
        restoreRequest = { reqId, target, slot, backupVersion: source.backupVersion };
        if (!sendHostCommand({ type: 'loadWallpaperSlot', slot, reqId, backupVersion: source.backupVersion })) {
          restoreRequest = null;
          return '未连接本机守护进程';
        }
        return `正在将旧备份复制到空槽…`;
      },
      onToggleWallVideo: () => surface.toggleWallVideoPaused(),
      getWallpaperSlots: () => surface.getWallpaperSlots(),
      onClearWallpaper: () => {
        modal?.absorbLivePatch?.();
        surface.clearLocalWallpaper('off');
        prefs = sanitizePrefs({ ...prefs, wallpaper: 'off' });
        savePrefs();
        applyAll();
        showToast({ icon: 'sparkles', tone: 'info', text: '已清除自定义壁纸' });
      },
      onPreviewChime: kind => playSoftChime(kind),
      onPreviewTactile: kind => playTactileTick(kind || 'success', true),
      onNotify: payload => showToast(payload),
      onSaveExportFile: requestHostExport,
      getSurfaceState: () => ({
        localLook: surface.localLook(),
        effectiveTheme: surface.resolveEffectiveTheme(),
        localName: surface.localName,
        localVideo: Boolean(surface.localVideo),
        wallSlot: surface.wallSlot || 1,
        wallVideoPaused: Boolean(surface.videoHold),
        videoReduced: motionPref.matches,
        wallMirrors: hostWallSlots,
        systemIsLight: surface.systemIsLight,
        accent: host.style.getPropertyValue('--ac') || '',
        useThemeChroma: Boolean(surface._useThemeChroma),
        perf: surface.getPerfTelemetry()
      }),
      onCommand: sendHostCommand,
      onExportMarkdown: () => enhancer.exportConversationMarkdown(),
      onInsertPrompt: (text, slash) => {
        enhancer.insertIntoComposer(enhancer.expandPromptTemplate(text));
        surface.triggerKeystrokeBeat();
        stage.notifyComposerActivity({ isKeystroke: true, slashCmd: slash || '' });
        showToast({ icon: 'sparkles', tone: 'ok', text: '已将快捷提示词填入输入框' });
      },
      onBuildHandover: mode => {
        const res = enhancer.buildHandoverBrief(mode);
        if (res?.ok) showToast({ icon: 'clipboard', tone: 'ok', text: mode === 'insert' ? '已填入交接摘要' : '已复制交接摘要' });
        return res;
      },
      onOpenHistorySearch: () => enhancer.openHistorySearch(''),
      onInsertCompact: () => {
        if (!optics.insertCompactCommand()) return;
        surface.triggerKeystrokeBeat();
        stage.notifyComposerActivity({ slashCmd: 'compact' });
        showToast({ icon: 'compress', tone: 'ok', text: '已填入 /compact 指令' });
      },
      getHostSyncState: () => ({ mirrored: hostPrefsSynced }),
      getHostHealth: () => collectHostHealth(),
      onCopyDiagnostic: () => copyDiagnosticSnapshot(),
      getTurnCount: () => enhancer.turnNodes.length,
      onDockPreview: on => optics.setDockPreview(on),
      onOpenChange: open => { if (open) stage.hideBubble(); playTactileTick('toggle'); syncLayout(); },
      getPomodoroState: () => stage.getPomodoroState(),
      onPomodoroAction: act => {
        if (act === 'focus25') {
          stage.startPomodoro(25, 'focus');
          showToast({ icon: 'clock', tone: 'ok', text: '番茄专注 25 分钟已启动' });
        } else if (act === 'break5') {
          stage.startPomodoro(5, 'break');
          showToast({ icon: 'clock', tone: 'info', text: '短休 5 分钟已开始' });
        } else {
          stage.stopPomodoro();
          showToast({ icon: 'clock', tone: 'info', text: '已停止当前番茄计时' });
        }
        modal?.syncSidebarStatus();
      },
      onPetAction: act => stage.runMenuAction(act)
    });

    let composerEl = null;
    let composerSelector = '';
    let latestTelemetry = null;
    let lastSnapshotAt = 0;
    let lastSentScope = null;

    function visibleRect(el) {
      if (!el || el.nodeType !== 1) return null;
      const r = el.getBoundingClientRect();
      return (r.width >= 200 && r.height >= 28 && r.bottom > 0 && r.top < window.innerHeight) ? r : null;
    }

    const EXPLICIT_SIDE_CHAT_SEL = '[role="tabpanel"][data-app-shell-tab-panel-controller="right"]:is([data-tab-id^="sidechat:"], [data-tab-id^="sidechat-loading:"]), div[data-work-side-chat]:not([data-work-side-chat="false"]), [data-side-chat]:not([data-side-chat="false"]), [data-sidechat]:not([data-sidechat="false"]), [data-btw]:not([data-btw="false"]), [data-side-conversation]:not([data-side-conversation="false"]), [data-rail-side-chat]:not([data-rail-side-chat="false"])';
    const SECONDARY_PANEL_SEL = `${EXPLICIT_SIDE_CHAT_SEL}, [role="tabpanel"][data-app-shell-tab-panel-controller="right"], [data-app-shell-focus-area="right-panel"], [data-app-shell-tab-strip-controller="right"], [data-thread-summary-card-host], [data-summary-panel-variant], [data-app-action-review-scroll], [data-pulse-side-chat="1"], [data-pulse-right-panel="1"], [data-pulse-right-tabbar="1"]`;
    const isHiddenOrInertNode = el => {
      if (!el || el === document.body || el === document.documentElement || !el.isConnected) return true;
      if (el.closest('[hidden], [inert], [aria-hidden="true"], [data-state="closed"]')) return true;
      const cs = getComputedStyle(el);
      return cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05;
    };
    const editSubmit = form => form && !form.closest('[data-codex-composer-root],[data-pulse-composer]') &&
      form.querySelector('[data-codex-escape-boundary] .ProseMirror') &&
      form.querySelector('button[type="button"]~button[type="submit"]');
    const isElInSecondarySurface = raw => {
      const el = raw && raw.nodeType === 3 ? raw.parentElement : raw;
      if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return false;
      if (editSubmit(el.closest('form.relative.flex.w-full.flex-col'))) return true;
      const hit = el.closest(`${SECONDARY_PANEL_SEL}, [role="dialog"], [role="alertdialog"], aside.app-shell-left-panel, aside.left-nav, nav`);
      return Boolean(hit && hit !== document.body && hit !== document.documentElement);
    };
    const findLeftNavAside = () => {
      const direct = document.querySelector('aside.app-shell-left-panel, aside.left-nav');
      if (direct && !direct.closest(SECONDARY_PANEL_SEL)) return direct;
      for (const a of document.querySelectorAll('#root aside, aside')) {
        if (a.matches(SECONDARY_PANEL_SEL) || a.closest(SECONDARY_PANEL_SEL)) continue;
        if (a.querySelector('[data-sidebar-archive-thread-id], [data-app-action-sidebar-thread-id], [class*="navigation-header"], button.nav-row, #codex-pulse-sidebar-entry, .sidebar-item')) return a;
      }
      return null;
    };

    // The Orbit profile trigger is much narrower than a composer. Inactive pages stay mounted.
    const visibleDot = el => !isHiddenOrInertNode(el) && el.getClientRects().length && el.offsetWidth > 0;
    const isDotAssistantActive = () => Array.from(document.querySelectorAll(
      '[data-dot-composer], [data-app-shell-main-pane] [data-orbit-profile-trigger]'
    )).some(visibleDot);

    function mainVisibleRect(el) {
      const r = visibleRect(el);
      if (!r) return null;
      const vw = window.innerWidth || 0;
      return (!vw || (r.right > 0 && r.left < vw)) ? r : null;
    }

    function findComposerDetailed() {
      if (isDotAssistantActive()) return { el: null, selector: 'dot-isolated' };
      // A Radix menu can mask the footer from assistive technology while
      // leaving it on screen. Retain only the already mounted visual anchor.
      if (composerEl?.isConnected && composerEl.closest('[data-aria-hidden="true"][aria-hidden="true"]') &&
          !composerEl.closest('[hidden],[inert],[data-state="closed"],[aria-hidden="true"]:not([data-aria-hidden="true"])') &&
          document.querySelector('[data-radix-menu-content][role="menu"]') && !isElInSecondarySurface(composerEl) &&
          mainVisibleRect(composerEl) && getComputedStyle(composerEl).visibility === 'visible') {
        return { el: composerEl, selector: composerSelector };
      }
      const selectors = [
        '[data-codex-composer-root]',
        '[class*="ComposerSurface-"]',
        '[class*="ComposerLayoutBody-"]',
        '.composer-surface-chrome',
        '.merged-multiline-composer',
        'form:has(textarea)'
      ];
      for (const sel of selectors) {
        let list;
        try { list = document.querySelectorAll(sel); } catch { continue; }
        let fallbackMatch = null;
        for (const n of list) {
          if (isHiddenOrInertNode(n) || isElInSecondarySurface(n)) continue;
          if (n.hasAttribute?.('data-dot-composer') || n.closest?.('[data-dot-composer]')) continue;
          // The persistent status portal and the editable surface share a root. Its
          // height is not part of the frame, even when the portal is temporarily empty.
          let innerBody = null;
          if (sel === '[data-codex-composer-root]' && n.querySelector('[data-above-composer-portal], [data-occupies-composer-rail], [data-composer-rail], [data-composer-utility-rail], [class*="HomeComposer-"]')) {
            const drop = n.querySelector('[data-codex-composer-reference-drop-target]');
            innerBody = (drop || n).querySelector('[data-composer-surface-variant], [data-composer-body], [class*="ComposerSurface-"], [class*="ComposerLayoutBody-"], .composer-surface-chrome') || drop;
          }
          const pick = (innerBody && !isHiddenOrInertNode(innerBody) && mainVisibleRect(innerBody)) ? innerBody : n;
          if (!mainVisibleRect(pick)) continue;
          if (pick.closest('[data-app-shell-focus-area="main"]')) return { el: pick, selector: innerBody && pick === innerBody ? `${sel}>body` : sel };
          if (!fallbackMatch) fallbackMatch = pick;
        }
        if (fallbackMatch) return { el: fallbackMatch, selector: sel };
      }
      for (const ed of document.querySelectorAll('.ProseMirror[contenteditable="true"], [role="textbox"][contenteditable="true"], textarea')) {
        if (isHiddenOrInertNode(ed) || isElInSecondarySurface(ed)) continue;
        if (ed.getBoundingClientRect().width < 120) continue;
        let cur = ed.parentElement;
        for (let i = 0; i < 8 && cur && cur !== document.body; i++, cur = cur.parentElement) {
          if (isHiddenOrInertNode(cur) || isElInSecondarySurface(cur)) break;
          if (!mainVisibleRect(cur)) continue;
          if ((parseFloat(getComputedStyle(cur).borderRadius) || 0) >= 10) return { el: cur, selector: 'fallback:editor-ancestor' };
        }
      }
      return { el: null, selector: 'none' };
    }

    function findComposer() {
      return findComposerDetailed().el;
    }

    function collectHostHealth() {
      const comp = findComposerDetailed();
      const compRect = comp.el ? visibleRect(comp.el) : null;
      const ed = enhancer?.findVisibleComposerEditor?.() || null;
      const sb = modal?.sidebarBtn;
      const sbOk = Boolean(sb && sb.isConnected && sb.getBoundingClientRect().width > 20);
      const turns = enhancer?.turnNodes?.length || 0;
      const mainEl = document.querySelector('main, [role="main"], [class*="Thread"], [class*="Conversation"]');
      const transcriptOk = Boolean(turns > 0 || (mainEl && mainEl.getBoundingClientRect().width > 160));
      const dock = optics?.dockEl;
      const rightPaneOk = Boolean(dock && dock.isConnected);
      const trailingSlot = comp.el?.querySelector?.('[data-composer-trailing-controls="true"]') || null;
      const nativeCtxOk = Boolean(trailingSlot);
      const anchors = {
        composer: { ok: Boolean(compRect), selector: comp.selector, w: Math.round(compRect?.width || 0), h: Math.round(compRect?.height || 0) },
        editor: { ok: Boolean(ed), tag: ed ? (ed.tagName === 'TEXTAREA' ? 'textarea' : 'contenteditable') : 'none' },
        sidebar: { ok: sbOk },
        transcript: { ok: transcriptOk, turns },
        rightPane: { ok: rightPaneOk, dockVisible: Boolean(dock && !dock.hidden) },
        nativeCtxSlot: { ok: nativeCtxOk }
      };
      const okCount = Object.values(anchors).filter(a => a.ok).length;
      const overall = (!anchors.composer.ok || !anchors.editor.ok)
        ? 'broken'
        : (okCount === 6 && comp.selector !== 'fallback:editor-ancestor' ? 'healthy' : 'degraded');
      const hostInfo = latestTelemetry?.host || {};
      return {
        overall,
        okCount,
        totalCount: 6,
        pulseVersion: PULSE_VERSION,
        codexVersion: hostInfo.codexVersion || 'unknown',
        attachedCount: Number(hostInfo.attachedCount) || 1,
        effectiveTheme: surface.resolveEffectiveTheme(),
        isLight: host.getAttribute('data-light') === 'true',
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        telemetryConnected: Boolean(latestTelemetry),
        lastSnapshotAgeMs: lastSnapshotAt ? Math.max(0, Date.now() - lastSnapshotAt) : -1,
        anchors
      };
    }

    const UPGRADE_VER_KEY = 'codex-pulse.v1.lastAuditedCodexVer';
    let upgradeAuditVer = '';
    let upgradeAuditTimer1 = 0;
    let upgradeAuditTimer2 = 0;
    const cacheDropAlertedThreads = new Set();

    function runUpgradeHealthAudit(ver, pass = 1) {
      if (destroyed || !ver || ver === 'unknown') return null;
      const h = collectHostHealth();
      const onChatRoute = Boolean(h.anchors.composer.ok || h.anchors.transcript.ok);
      if (!onChatRoute) return { skipped: true, reason: 'non-chat-route', health: h };
      if (h.overall === 'healthy' && h.okCount === h.totalCount) {
        try { localStorage.setItem(UPGRADE_VER_KEY, ver); } catch {}
        modal?.setUpgradeAlert?.(null);
        showToast({ icon: 'shield', tone: 'ok', text: `Codex 已更新至 ${ver} · ${h.okCount}/${h.totalCount} 项界面检查通过`, duration: 3600 });
        return { audited: true, healthy: true, health: h };
      }
      if (pass === 1) {
        clearTimeout(upgradeAuditTimer2);
        upgradeAuditTimer2 = setTimeout(() => runUpgradeHealthAudit(ver, 2), 3500);
        return { pendingRetry: true, health: h };
      }
      try { localStorage.setItem(UPGRADE_VER_KEY, ver); } catch {}
      const missing = Object.entries(h.anchors).filter(([, v]) => !v.ok).map(([k]) => ({composer:'输入框',editor:'编辑区',sidebar:'侧栏入口',transcript:'消息列表',rightPane:'右侧面板',nativeCtxSlot:'上下文图标'})[k] || '界面控件').join('、');
      const alertInfo = { version: ver, okCount: h.okCount, totalCount: h.totalCount, overall: h.overall, missing };
      modal?.setUpgradeAlert?.(alertInfo);
      showToast({ icon: 'alert', tone: 'warn', text: `Codex ${ver} 检测到 ${h.totalCount - h.okCount} 项界面未识别，可在星台复制诊断`, duration: 4800 });
      emitBackgroundAlert({
        kind: 'upgrade-degraded',
        level: 'warning',
        title: `Codex ${ver} 界面兼容性提醒`,
        body: `检测到 ${h.okCount}/${h.totalCount} 项界面正常（未识别 ${missing || '部分控件'}），请在 Pulse 星台一键复制脱敏诊断。`
      });
      return { audited: true, healthy: false, health: h, alertInfo };
    }

    function scheduleUpgradeHealthAudit(ver) {
      if (!ver || ver === 'unknown' || upgradeAuditVer === ver) return;
      let prevVer = '';
      try { prevVer = localStorage.getItem(UPGRADE_VER_KEY) || ''; } catch {}
      if (!prevVer) {
        try { localStorage.setItem(UPGRADE_VER_KEY, ver); } catch {}
        upgradeAuditVer = ver;
        return;
      }
      if (prevVer === ver) {
        upgradeAuditVer = ver;
        return;
      }
      upgradeAuditVer = ver;
      clearTimeout(upgradeAuditTimer1);
      clearTimeout(upgradeAuditTimer2);
      upgradeAuditTimer1 = setTimeout(() => runUpgradeHealthAudit(ver, 1), 2500);
    }

    function formatDiagnosticSnapshot() {
      const h = collectHostHealth();
      const a = h.anchors;
      return [
        `Codex Pulse __PULSE_DISPLAY_VERSION__ · 宿主健康诊断快照（已脱敏）`,
        `Codex 客户端版本: ${h.codexVersion} · 已挂载窗口: ${h.attachedCount || 1}`,
        `总体健康: ${h.overall} (${h.okCount}/${h.totalCount}) · 视口: ${h.viewport} · 主题: ${h.effectiveTheme} (${h.isLight ? 'light' : 'dark'})`,
        `遥测通道: ${h.telemetryConnected ? `connected (${h.lastSnapshotAgeMs}ms ago)` : 'standalone'}`,
        `锚点明细:`,
        `- composer: ${a.composer.ok ? 'OK' : 'MISS'} [${a.composer.selector}] (${a.composer.w}x${a.composer.h})`,
        `- editor: ${a.editor.ok ? 'OK' : 'MISS'} [${a.editor.tag}]`,
        `- sidebar: ${a.sidebar.ok ? 'OK' : 'MISS'}`,
        `- transcript: ${a.transcript.ok ? 'OK' : 'MISS'} (turns=${a.transcript.turns})`,
        `- rightPane: ${a.rightPane.ok ? 'OK' : 'MISS'} (dockVisible=${a.rightPane.dockVisible})`,
        `- nativeCtxSlot: ${a.nativeCtxSlot.ok ? 'OK' : 'MISS'}`
      ].join('\n');
    }

    function copyDiagnosticSnapshot() {
      const text = formatDiagnosticSnapshot();
      try { navigator.clipboard?.writeText?.(text); } catch {}
      showToast({ icon: 'check', tone: 'ok', text: '已复制脱敏宿主诊断快照' });
      return text;
    }

    let lastPetClearance = -1;
    let lastPetsOn = null;
    let cachedCompRadEl = null;
    let cachedCompRad = 22;

    // Zero-:has() static DOM anchor tagger (replaces all 25 host :has() CSS rules with O(1) data-pulse-* attributes)
    const hostTags = {
      chatPort:null, chatFooter:null, fadeCard:null, fadeScroll:null, fadePad:null, mist:new Set(), keyRows:new Set(), keys:new Set(), keyTitles:new Set(),
      startupPass: null,
      compWrap: null,
      compChildren: new Set(),
      editForms: new Set(),
      editActions: new Set(),
      editSend: new Set(),
      railPass: new Set(),
      homeInset: null,
      dialogScrim: null,
      imageDialog: null,
      captionTip: null,
      capsules: new Map(),
      leftNav: null,
      profileRow: null,
      usageBtn: null,
      navGroups: new Set(),
      sideChats: new Set(),
      sideFooters: new Set(),
      rightPanels: new Set(),
      summaryHosts: new Set(),
      rightTabbars: new Set(),
      topBars: new Set(),
      opaquePanels: new Set(),
      secondaryComposers: new Set(),
      mainCompSurfaces: new Set(),
      emptyNavSlots: new Set(),
      emptyNavGaps: new Set(),
      scScrims: new Set()
    };
    const swapTag = (key, next, attr, val = '1') => {
      const prev = hostTags[key];
      if (prev === next) {
        if (next && next.getAttribute(attr) !== val) next.setAttribute(attr, val);
        return;
      }
      if (prev && prev.isConnected) prev.removeAttribute(attr);
      hostTags[key] = next || null;
      if (next) next.setAttribute(attr, val);
    };
    const syncSetTag = (key, nextSet, attr, val = '1') => {
      const prevSet = hostTags[key];
      for (const prev of prevSet) {
        if (!nextSet.has(prev)) {
          if (prev.isConnected) prev.removeAttribute(attr);
          prevSet.delete(prev);
        }
      }
      for (const el of nextSet) {
        if (!prevSet.has(el)) prevSet.add(el);
        if (el.getAttribute(attr) !== val) el.setAttribute(attr, val);
      }
    };
    const syncSidebarActiveGroups = asideEl => {
      const aside = asideEl || findLeftNavAside();
      const next = new Set();
      if (aside) {
        for (const el of aside.querySelectorAll('[aria-current="page"]')) {
          const grp = el.closest('.group.relative');
          if (grp) next.add(grp);
        }
      }
      for (const prev of hostTags.navGroups) {
        if (!next.has(prev)) {
          if (prev.isConnected) prev.removeAttribute('data-pulse-nav-active');
          hostTags.navGroups.delete(prev);
        }
      }
      for (const grp of next) {
        if (!hostTags.navGroups.has(grp)) hostTags.navGroups.add(grp);
        if (grp.getAttribute('data-pulse-nav-active') !== '1') grp.setAttribute('data-pulse-nav-active', '1');
      }
      // 13b: Tag truly empty sidebar thread-row icon slots (zero :has()!) so empty 16px+8px gutter collapses cleanly
      const nextEmptySlots = new Set();
      const nextEmptyGaps = new Set();
      if (aside) {
        for (const row of aside.querySelectorAll('[data-app-action-sidebar-thread-row][data-sidebar-archive-thread-id].sidebar-item')) {
          const slot = row.querySelector('.w-4.shrink-0');
          if (!slot) continue;
          const isEmptySlot = slot.children.length === 0
            ? !slot.textContent.trim()
            : (slot.children.length === 1 && slot.firstElementChild.tagName === 'DIV'
              && slot.firstElementChild.children.length === 0 && !slot.firstElementChild.textContent.trim()
              && slot.firstElementChild.getBoundingClientRect().height < 2);
          if (isEmptySlot) {
            nextEmptySlots.add(slot);
            if (slot.parentElement?.classList?.contains('gap-2')) nextEmptyGaps.add(slot.parentElement);
          }
        }
      }
      syncSetTag('emptyNavSlots', nextEmptySlots, 'data-pulse-empty-slot');
      syncSetTag('emptyNavGaps', nextEmptyGaps, 'data-pulse-empty-gap');
    };
    // Watch text changes only inside mounted user messages. The native renderer
    // reuses existing spans for search and conversation virtualization.
    const bubbleSel = '[data-user-message-bubble]';
    const markBubbleLine = (el, attr, on) => {
      if (on) {
        if (!el.hasAttribute(attr)) el.setAttribute(attr, '1');
      } else el.removeAttribute(attr);
    };
    // Native message text, skill tokens and thread names remain available to edit, copy and search.
    const {grillHead} = window.__CodexPulseEnhancer;
    const cleanGrillView = el => {
      for (const key of ['data-pulse-grill-hidden','data-pulse-grill-title','data-pulse-grill-rest']) el.removeAttribute(key);
      el.style.removeProperty('--pulse-title-size');
      el.style.removeProperty('--pulse-title-line');
    };
    const grillView = (el,attr,value) => {
      if (el.getAttribute(attr) === value) return;
      if (attr !== 'data-pulse-grill-hidden' && !el.style.getPropertyValue('--pulse-title-size')) {
        const st = getComputedStyle(el);
        el.style.setProperty('--pulse-title-size',st.fontSize);
        el.style.setProperty('--pulse-title-line',st.lineHeight);
      }
      el.setAttribute(attr,value);
    };
    const grillBox = ':is([data-selected-text-overlay-target][data-markdown-text-tone],[data-cp-grill-source])';
    const grillBtn = 'button[data-cp-grill]';
    const syncGrillBody = box => {
      const raw = box.textContent;
      // A paired message has an independent visible copy of the instruction.
      const head = !box.hasAttribute('data-cp-fold') && grillHead(raw);
      let btn = box.previousElementSibling;
      if (!btn?.matches(grillBtn)) btn = null;
      const hidden = '[data-pulse-grill-hidden],[data-pulse-grill-rest]';
      const pending = new Set(box.querySelectorAll(hidden));
      if (box.matches(hidden)) pending.add(box);
      const start = head && document.createTreeWalker(box,NodeFilter.SHOW_TEXT).nextNode();
      if (!head?.n || start?.parentElement?.closest('pre,code,blockquote,[contenteditable=true]')) {
        btn?.remove();
        pending.forEach(cleanGrillView);
        return;
      }

      // Match the complete prefix first. Do not wrap or split React's text nodes.
      // Mark whole elements, or suppress only the direct text of a mixed paragraph.
      let left = head.n + (raw.slice(head.n).match(/^\s*/)?.[0].length || 0);
      const cuts = new Map();
      let body = false;
      const consume = node => {
        for (const child of node.childNodes) {
          if (child.nodeType!==1 && child.nodeType!==3) continue;
          const text = child.textContent;
          if (!left) {
            if (!body && child.nodeName === 'BR') {
              cuts.set(child,null);
              continue;
            }
            // Never hide interleaved body text we cannot preserve in order.
            if (child.nodeType === 3 && cuts.has(node) && text.trim()) {
              if (body) return false;
              cuts.set(node,text);
            }
            body = true;
          } else if (child.nodeType === 3) {
            cuts.set(node,text.slice(left));
            body = text.length > left;
            left = Math.max(0,left-text.length);
          } else if (text.length <= left) {
            if (text || child.nodeName === 'BR') cuts.set(child,null);
            left -= text.length;
          } else if (!consume(child)) return false;
        }
        return true;
      };
      if (left >= raw.length) cuts.set(box,null);
      else if (!consume(box) || left) {
        btn?.remove();
        pending.forEach(cleanGrillView);
        return;
      }
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = e => {
          e.stopPropagation();
          btn.setAttribute('aria-expanded',String(btn.getAttribute('aria-expanded')!=='true'));
          if (btn.nextElementSibling?.matches(grillBox)) syncGrillBody(btn.nextElementSibling);
        };
        box.before(btn);
      }
      if (btn.dataset.cpGrill !== head.name) {
        btn.dataset.cpGrill = head.name;
        btn.setAttribute('aria-label',head.name+' · 追问说明');
        btn.setAttribute('aria-expanded','false');
        btn.innerHTML = window.__CodexPulseIcons.ic(head.icon,13);
      }
      if (btn.getAttribute('aria-expanded')!=='true') {
        for (const [node,rest] of cuts) {
          pending.delete(node);
          const attr = rest===null?'data-pulse-grill-hidden':'data-pulse-grill-rest';
          if (!node.hasAttribute(attr) && node.matches(hidden)) cleanGrillView(node);
          grillView(node,attr,rest??'1');
        }
      }
      pending.forEach(cleanGrillView);
    };
    const syncGrillTitles = snapshot => {
      const byId = new Map((snapshot?.sessionsList || []).map(it=>[it?.threadId,it?.grillTitle]));
      const session = snapshot?.session;
      if (session?.threadId && session.grillTitle) byId.set(session.threadId,session.grillTitle);
      const update = (el,id) => {
        if (!el) return;
        const raw = el.textContent.trim(), head = grillHead(raw,true);
        const recovered = id && byId.get(id.replace(/^local:(?:client-new-thread:)?/,''));
        const title = head && (head.n ? raw.slice(head.n).trim() : recovered?.mode === head.name ? recovered.body : '');
        if (!title && !el.hasAttribute('data-pulse-grill-title')) return;
        if (title) grillView(el,'data-pulse-grill-title',title.replace(/\s+/g,' '));
        else if (el.hasAttribute('data-pulse-grill-title')) cleanGrillView(el);
        const host = el.closest('[data-pulse-sb-title-tip]');
        if (host && host.title !== (title || raw)) host.title=title || raw;
      };
      for (const el of document.querySelectorAll('[data-app-action-sidebar-thread-row] [data-thread-title]')) {
        const r=el.closest('[data-app-action-sidebar-thread-row]');
        update(el,r.getAttribute('data-sidebar-archive-thread-id') || r.getAttribute('data-app-action-sidebar-thread-id'));
      }
      const outer = document.querySelector('[data-app-shell-header-toolbar] button[aria-haspopup] .truncate');
      const top = outer?.querySelector('.truncate') || outer;
      if (top && (top.hasAttribute('data-pulse-grill-title') || top.textContent.trim().startsWith('【需求追问·'))) update(top,detectActiveUiThread()?.threadId);
    };
    const tagOneBubble = bub => {
      if (!bub?.isConnected) return;
      enhancer._qRender(bub);
      const excluded = '#codex-pulse-root,[data-pulse-composer="true"],[data-pulse-secondary-composer="1"],pre,code,[contenteditable="true"]';
      const boxSel = grillBox;
      for (const button of bub.querySelectorAll(grillBtn)) {
        if (!button.nextElementSibling?.matches(boxSel)) button.remove();
      }
      for (const block of bub.querySelectorAll(boxSel)) syncGrillBody(block);
      for (const el of bub.querySelectorAll(boxSel + '>p,' + boxSel + '>span[data-markdown-copy],[data-pulse-bq],[data-pulse-bq-sep]')) {
        const eligible = el.parentElement.matches(boxSel) && !el.closest(excluded);
        if (el.tagName === 'P') {
          const marker = el.firstChild;
          const raw = eligible && marker?.tagName === 'SPAN' && marker.textContent === '>' ? el.textContent.trimEnd() : '';
          markBubbleLine(el, 'data-pulse-bq', /^>[ \t\u00a0]+[^\s=<>]/.test(raw) && !/^>\s*\d+(?:\.\d+)?$/.test(raw));
        } else {
          markBubbleLine(el, 'data-pulse-bq-sep', eligible && el.hasAttribute('data-markdown-copy')
            && el.previousElementSibling?.hasAttribute('data-pulse-bq') && !el.textContent.trim());
        }
      }
    };
    const bubbleObserver = new MutationObserver(records => {
      if (destroyed) return;
      const dirty = new Set();
      for (const {target} of records) dirty.add((target.nodeType === 1 ? target : target.parentElement)?.closest(bubbleSel));
      dirty.forEach(tagOneBubble);
    });
    const watchBubble = bub => {
      if (!bub.isConnected) return;
      tagOneBubble(bub);
      bubbleObserver.observe(bub, {childList:true, subtree:true, characterData:true, attributes:true,
        attributeFilter:['data-markdown-copy','data-markdown-text-tone','data-selected-text-overlay-target','contenteditable']});
    };
    // Use a body portal so the editor and the horizontally scrolling upload strip cannot clip hints.
    const hintEvents = new AbortController();
    let hintAnchor, hintCard;
    const hideHint = () => {
      hintCard?.remove();
      hintCard = hintAnchor = null;
    };
    const placeHint = () => {
      if (!hintAnchor?.isConnected || !hintAnchor.getClientRects().length) return hideHint();
      const a = hintAnchor.getBoundingClientRect(), b = hintCard.getBoundingClientRect();
      const block = hintAnchor.closest('form[data-pulse-edit]')?.getBoundingClientRect() || a;
      const x = Math.max(8, Math.min(innerWidth - b.width - 8, a.left + (a.width-b.width)/2));
      const above = block.top - b.height - 9, below = block.bottom + 9;
      const y = above >= 8 ? above : below + b.height <= innerHeight - 8 ? below :
        Math.max(8,Math.min(innerHeight-b.height-8, a.top - b.height - 9));
      hintCard.style.left = x+'px';
      hintCard.style.top = y+'px';
    };
    // Remember metadata only, scoped to the composer. Never read file contents or fetch an image URL.
    const uploadMeta = new WeakMap();
    for (const type of ['change','paste','drop']) document.addEventListener(type,e=>{
      const files = e.clipboardData?.files || e.dataTransfer?.files || e.target.files;
      const owner = files?.length && e.target.closest?.('[data-codex-composer-root]');
      if (!owner) return;
      let known = uploadMeta.get(owner);
      if (!known) uploadMeta.set(owner,known=new Map());
      for (const file of files) {
        const prior = known.get(file.name);
        known.set(file.name,prior===null || (prior && prior.size!==file.size) ? null : {size:file.size,type:file.type});
        if (known.size>64) known.delete(known.keys().next().value);
      }
    },{capture:true,signal:hintEvents.signal});
    const fillTileHint = (tile,card) => {
      const src = tile.hasAttribute('data-pulse-img-thumb') && tile.querySelector('img');
      const name = enhancer.attachmentName(tile);
      const meta = uploadMeta.get(tile.closest('[data-codex-composer-root]'))?.get(name);
      const mime = tile.dataset.fileType || tile.querySelector('[data-file-type]')?.dataset.fileType || meta?.type ||
        (src && /^data:(image\/[^;,]+)/i.exec(src.src)?.[1]);
      const ext = name.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toUpperCase();
      let size = Number(tile.dataset.fileSize ?? tile.querySelector('[data-file-size]')?.dataset.fileSize ?? meta?.size);
      if (!Number.isFinite(size) && src) {
        const data = src.src, start = /^data:image\/[^;,]+;base64,/i.exec(data)?.[0].length;
        if (start && (data.length-start)%4===0) size = (data.length-start)*.75 - (data.endsWith('==')?2:data.endsWith('=')?1:0);
      }
      const title = document.createElement('strong'), info = document.createElement('small');
      title.textContent = name || (src?'图片':'文件');
      const details = [mime || ext || (src?'图片':'文件')];
      if (Number.isFinite(size) && size>=0) details.push(size<1024 ? size+' B' :
        size<1048576 ? (size/1024).toFixed(1)+' KiB' : (size/1048576).toFixed(1)+' MiB');
      if (src && src.naturalWidth && src.naturalHeight) {
        const canvas = document.createElement('canvas');
        const scale = Math.min(264/src.naturalWidth,innerHeight*.36/src.naturalHeight,2);
        canvas.width = Math.max(1,Math.round(src.naturalWidth*scale*2));
        canvas.height = Math.max(1,Math.round(src.naturalHeight*scale*2));
        canvas.style.width=canvas.width/2+'px';
        canvas.getContext('2d')?.drawImage(src,0,0,canvas.width,canvas.height);
        card.append(canvas);
        details.push(src.naturalWidth+' × '+src.naturalHeight);
      } else if (src && !src.complete) {
        src.addEventListener('load',()=>{
          if (hintCard!==card || hintAnchor!==tile) return;
          card.replaceChildren();fillTileHint(tile,card);placeHint();
        },{once:true,signal:hintEvents.signal});
      }
      info.textContent = details.join(' · ');
      card.append(title,info);
    };
    const hintSelector = '[data-pulse-edit-info],[data-pulse-file-thumb],[data-pulse-img-thumb]';
    const hintEvent = e => {
      const anchor = e.target.closest?.(hintSelector);
      if (e.type === 'pointerout' || e.type === 'focusout') {
        if (anchor && hintAnchor === anchor && !anchor.contains(e.relatedTarget)) hideHint();
        return;
      }
      if (anchor === hintAnchor) return;
      hideHint();
      if (!anchor) return;
      hintAnchor = anchor;
      const card = hintCard = document.createElement('div');
      card.dataset.pulseHintCard = '1';
      card.setAttribute('role','tooltip');
      if (anchor.hasAttribute('data-pulse-edit-info')) card.textContent = anchor.getAttribute('aria-label');
      else fillTileHint(anchor,card);
      document.body.append(card);
      placeHint();
    };
    for (const ev of ['pointerover','pointerout','focusin','focusout']) document.addEventListener(ev, hintEvent,{capture:true,signal:hintEvents.signal});
    for (const ev of ['blur','resize','scroll']) window.addEventListener(ev,hideHint,{capture:ev==='scroll',signal:hintEvents.signal});
    window.addEventListener('keydown',e=>{ if (e.key==='Escape') hideHint(); },{capture:true,signal:hintEvents.signal});

    const editNotices = new Map();
    const syncEditNotice = (form, actions) => {
      // Keep newer-history status, confirmation logic and both native buttons intact.
      const native = Array.from(form.querySelectorAll('span')).find(el=>
        !el.closest('.ProseMirror,[data-pulse-edit-note],[data-composer-attachments-row]') &&
        (/^Sending this edit will replace the reply and remove later messages from this chat\.$/.test(el.textContent.trim()) ||
         el.nextElementSibling?.matches('button[data-codex-escape-boundary][aria-label]') && el.parentElement.parentElement?.matches('.text-secondary')));
      const row = native && !native.parentElement.contains(actions.querySelector('button[type=submit]')) ? native.parentElement : native;
      const host = row?.parentElement || actions;
      const prev = editNotices.get(form);
      if (prev && prev.row === row && prev.note.parentElement === host) return;
      prev?.dispose();
      const note = document.createElement('div');
      note.dataset.pulseEditNote = '1';
      const label = document.createElement('span');
      label.textContent = '发送将替换原回复，并移除后续消息';
      const info = document.createElement('span');
      info.dataset.pulseEditInfo = '1';
      info.setAttribute('role','img');
      info.tabIndex = 0;
      info.setAttribute('aria-label','将在同一工作区继续，已改动的文件和已执行的命令不会回滚');
      info.textContent = 'i';
      note.append(label,info);
      row?.setAttribute('data-pulse-edit-old','1');
      host.insertBefore(note, row || host.firstChild);
      editNotices.set(form, {note,row,dispose(){
        if (hintAnchor === info) hideHint();
        row?.removeAttribute('data-pulse-edit-old');
        note.remove();
        editNotices.delete(form);
      }});
    };
    // Native shortcuts may be mounted on hover or when Alt is pressed.
    function syncKeyHints() {
      const rows = new Set(), keys = new Set(), titles = new Set();
      const aside = findLeftNavAside();
      for (const row of aside?.querySelectorAll('[data-app-action-sidebar-thread-row],[data-sidebar-archive-thread-id]') || []) {
        if (!/Alt\s*\+\s*\d/i.test(row.textContent)) continue;
        const title = row.querySelector('[data-pulse-sb-title],[data-thread-title],[data-marquee-content]');
        for (const k of row.querySelectorAll('kbd,span,div,code')) {
          if (title?.contains(k) || !/^Alt\s*\+\s*\d$/i.test(k.textContent.trim()) ||
              [...k.children].some(c => c.textContent === k.textContent)) continue;
          keys.add(k); rows.add(row);
          if (title) titles.add(title);
        }
      }
      syncSetTag('keyRows', rows, 'data-pulse-key-row');
      syncSetTag('keys', keys, 'data-pulse-key');
      syncSetTag('keyTitles', titles, 'data-pulse-key-title');
    }

    // The desktop app places both the scrolling transcript and an absolute footer
    // inside one scrollport. Fade the transcript and its inline card separately.
    let fadeFrame = 0, fadeEditor = null, fadeQuestion = null;
    const queueFade = () => {
      if (!destroyed && !fadeFrame) fadeFrame = requestAnimationFrame(() => {
        fadeFrame = 0;
        measureFade();
      });
    };
    function setFadeCard(card, shared) {
      const prev = hostTags.fadeCard;
      if (prev && prev !== card) {
        prev.style.removeProperty('--cp-card-end');
        prev.style.removeProperty('--cp-card-extra');
      }
      swapTag('fadeCard',card,'data-pulse-fade-card',shared ? 'text' : 'pane');
    }
    function measureFade() {
      const { chatPort: port, fadeScroll: target, fadePad: list } = hostTags;
      if (!port?.isConnected || !target?.isConnected || !list?.isConnected || !fadeEditor?.isConnected) return;
      const pr = port.getBoundingClientRect(), cr = fadeEditor.getBoundingClientRect();
      const shared = target !== port;
      const card = document.getElementById('pulse-turn-progress');
      const box = card && !card.hidden ? card.getBoundingClientRect() : null;
      const inline = box?.height && card.previousElementSibling === list && port.contains(card) && getComputedStyle(card).position === 'relative';
      const plan = card?.dataset.collapsed === '0' && (shared || !inline) ? box : null;
      setFadeCard(inline ? card : null, shared);
      const git = document.getElementById('pulse-composer-gitbar')?.getBoundingClientRect();
      const ask = fadeQuestion?.isConnected ? fadeQuestion.getBoundingClientRect() : null;
      let end = cr.top;
      for (const box of [git,ask,plan]) {
        if (box?.width && box.height && box.bottom > pr.top && box.right > cr.left && box.left < cr.right) end = Math.min(end,box.top);
      }
      const set = (el,k,v) => {
        const val = Math.round(v) + 'px';
        if (el.style.getPropertyValue(k) !== val) el.style.setProperty(k,val);
      };
      const free = port.scrollHeight - port.clientHeight;
      const bottom = free - port.scrollTop;
      const lr = list.getBoundingClientRect();
      // Native shells already reserve the editor height below the list. Deduct
      // that space once. An inline plan moves with the list, unlike a popup.
      const after = shared ? Math.max(0,pr.bottom - lr.bottom + bottom) : 0;
      const floor = shared ? (inline ? 34 : 52) : Number(list.dataset.pulseBasePad || 0);
      const fixed = Math.min(cr.top,git?.height ? git.top : Infinity,ask?.height ? ask.top : Infinity);
      const needed = inline ? floor : Math.max(floor,pr.bottom - fixed + (shared ? 48 : 64) - after);
      const pad = Math.ceil(needed)+'px';
      let adjusted = list.style.getPropertyValue('--cp-fade-pad') !== pad;
      if (adjusted) list.style.setProperty('--cp-fade-pad', pad);
      if (inline) {
        // An inline card follows the thread. Its fade ends at the fixed UI,
        // even when collapsed. Do not reserve space the host already provides.
        const old = parseFloat(card.style.getPropertyValue('--cp-card-extra')) || 0;
        const gap = fixed - box.bottom + bottom;
        const extra = Math.max(0,Math.round(48 - gap + old));
        if (extra !== old) {
          set(card,'--cp-card-extra',extra);
          adjusted = true;
        }
      }
      if (adjusted) {
        if (free > 0 && Math.abs(bottom) < 2) port.scrollTop = port.scrollHeight;
        queueFade();
      }
      if (inline && shared) set(card,'--cp-card-end',fixed - (adjusted ? card.getBoundingClientRect().top : box.top));
      const top = shared ? target.getBoundingClientRect().top : pr.top;
      set(target,'--cp-fade',Math.max(pr.top + 48,end) - top);
      // Reuse the actual scroll pane and composer geometry, including split
      // views. The backdrop never participates in layout or pointer handling.
      const wall = surface.backdrop;
      if (wall && surface.wallpaper === 'custom' && surface.localUrl) {
        const edge = Math.max(0, Math.min(196, cr.left - pr.left, pr.right - cr.right));
        const inset = [pr.top, innerWidth - cr.right - edge, innerHeight - end, cr.left - edge]
          .map(n => Math.max(0,Math.round(n)) + 'px').join(' ');
        if (wall.style.getPropertyValue('--cp-reading-box') !== inset) wall.style.setProperty('--cp-reading-box',inset);
        set(wall,'--cp-reading-edge',edge);
      }
      const scrollable = port.scrollHeight > port.clientHeight + 1;
      if (scrollable !== port.hasAttribute('data-pulse-track')) port.toggleAttribute('data-pulse-track',scrollable);
    }
    function trackWidth(port) {
      const cs = getComputedStyle(port);
      const width = port.offsetWidth - port.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
      return Math.max(0,Math.round(width / (cs.scrollbarGutter?.includes('both-edges') ? 2 : 1)))+'px';
    }
    // The side chat has its own scrollport and may have no turns yet. The
    // full-width host footer owns both bands, independent of the input width.
    function syncSideFooters(chats) {
      const next = new Set();
      for (const chat of chats) {
        for (const wrap of chat.querySelectorAll('[data-thread-scroll-footer]')) {
          const footer = wrap.parentElement, port = footer?.parentElement;
          if (!port?.matches('.thread-scroll-container,[data-app-action-timeline-scroll]') ||
              !chat.contains(port) || !wrap.querySelector('[data-thread-composer-backdrop]') || isHiddenOrInertNode(wrap)) continue;
          next.add(footer);
          const track = port.scrollHeight > port.clientHeight + 1 ? trackWidth(port) : '0px';
          if (footer.style.getPropertyValue('--cp-footer-track') !== track) footer.style.setProperty('--cp-footer-track',track);
        }
      }
      for (const old of hostTags.sideFooters) {
        if (!next.has(old)) {
          old.style.removeProperty('--cp-footer-track');
          old.removeAttribute('data-pulse-side-footer');
        }
      }
      syncSetTag('sideFooters',next,'data-pulse-side-footer');
    }
    function bindFade(port, list, comp, question) {
      const prev = hostTags.chatPort;
      const target = port?.contains(comp) ? list : port;
      if (prev !== port || !port) setFadeCard(null);
      if (prev !== port) {
        prev?.removeEventListener('scroll',queueFade);
        prev?.removeAttribute('data-pulse-track');
        prev?.style.removeProperty('--cp-track-w');
        surface.backdrop?.style.removeProperty('--cp-reading-box');
        port?.addEventListener('scroll',queueFade,{passive:true});
      }
      if (hostTags.fadeScroll !== target) hostTags.fadeScroll?.style.removeProperty('--cp-fade');
      if (hostTags.fadePad && hostTags.fadePad !== list) {
        hostTags.fadePad.style.removeProperty('--cp-fade-pad');
        delete hostTags.fadePad.dataset.pulseBasePad;
      }
      if (list && list !== hostTags.fadePad) list.dataset.pulseBasePad = String(parseFloat(getComputedStyle(list).paddingBottom) || 0);
      swapTag('chatPort',port,'data-pulse-chat-port');
      swapTag('fadeScroll',target,'data-pulse-fade-scroll',target === port ? 'pane' : 'text');
      swapTag('fadePad',list,'data-pulse-fade-pad');
      fadeEditor = comp;
      fadeQuestion = question;
      if (port) {
        const w = trackWidth(port);
        if (port.style.getPropertyValue('--cp-track-w') !== w) port.style.setProperty('--cp-track-w',w);
        queueFade();
      } else if (fadeFrame) {
        cancelAnimationFrame(fadeFrame);
        fadeFrame = 0;
      }
    }
    function syncChatLayers(comp) {
      const root = document.documentElement;
      const menu = document.querySelector('.shell-debug-panel-margins > [class*="--app-shell-application-menu-height"]');
      const menuHeight = (menu?.offsetHeight || 0) + 'px';
      if (root.style.getPropertyValue('--cp-menu-h') !== menuHeight) root.style.setProperty('--cp-menu-h', menuHeight);
      const cr = comp?.getBoundingClientRect();
      const control = cr && [...document.querySelectorAll(
        '[data-request-user-input],[data-question-card],[class*="QuestionCard-"],[class*="UserInputRequest-"],[data-above-composer-portal] [role="radiogroup"],textarea[placeholder], [contenteditable][data-placeholder],input[placeholder],[data-above-composer-portal] button,[data-in-progress-fixed-content] button,[data-codex-composer-root] button'
      )].find(el => {
        if (el.closest('aside,[data-pulse-side-chat],[data-pulse-right-panel],#codex-pulse-root,[data-conversation-role]') || isHiddenOrInertNode(el)) return false;
        if (el.matches('button') && !/^(跳过|skip)$/i.test(el.textContent.trim())) return false;
        if (el.matches('textarea,input,[contenteditable]') && !/^(回复|回答|reply|answer|type your answer)/i.test(el.getAttribute('placeholder') || el.dataset.placeholder || '')) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.left < cr.right && r.right > cr.left && r.top < cr.top && r.bottom > cr.top - 480;
      });
      let question = control || null;
      if (control) {
        for (let el = control.parentElement; el && !el.contains(comp); el = el.parentElement) {
          const r = el.getBoundingClientRect();
          if (r.height > 0 && r.width > 0 && r.bottom <= cr.top + 8 && r.top >= 0 && r.height <= innerHeight * .8) question = el;
          if (el.matches('[data-request-user-input],[data-question-card],[data-above-composer-portal]')) break;
        }
      }
      root.toggleAttribute('data-pulse-question', Boolean(question));
      const main = comp?.closest('main') || document.querySelector('main');
      const transcript = enhancer.getVisibleTranscript?.();
      const chat = Boolean(cr && !visibleGreeting() && (transcript || main?.querySelector('[data-conversation-role],[data-virtualized-turn]')));
      root.toggleAttribute('data-pulse-chat',chat);
      let port = null;
      if (chat && prefs.wallpaper !== 'off' && transcript && !transcript.contains(comp)) {
        for (let el = transcript; el && el !== document.body; el = el.parentElement) {
          if (!/^(auto|scroll)$/.test(getComputedStyle(el).overflowY) || el.clientHeight < 90) continue;
          const r = el.getBoundingClientRect();
          if (r.bottom > cr.top + 4 && cr.top > r.top + 90) port = el;
          break;
        }
      }
      const footer = comp?.closest('[data-thread-scroll-footer]')?.parentElement;
      swapTag('chatFooter',footer && footer !== port && !footer.contains(transcript) && prefs.wallpaper !== 'off' ? footer : null,'data-pulse-chat-footer');
      bindFade(port,port ? transcript : null,comp,question);
      const mist = new Set();
      if (main && prefs.wallpaper !== 'off') {
        for (const el of main.querySelectorAll('[class*="gradient-to-t"],[class*="gradient-to-b"],[class*="scrollFade-"],[class*="bottomFade-"],[class*="composerFade-"],[class*="scrollShadow-"],[data-scroll-fade]')) {
          if (el.childElementCount || el.closest('[data-conversation-role],[data-pulse-side-chat]')) continue;
          const css = getComputedStyle(el);
          if (css.pointerEvents === 'none' && /absolute|fixed|sticky/.test(css.position)) mist.add(el);
        }
      }
      syncSetTag('mist',mist,'data-pulse-native-mist');
    }
    const syncHostStyleAnchors = compEl => {
      const browser = document.querySelector('[data-browser-host-root] [data-browser-sidebar-webview]');
      swapTag('browserPortal',browser?.closest('[data-embedded-frame-host-root]') || null,'data-pulse-browser-portal');
      syncKeyHints();
      syncChatLayers(compEl);
      const forms = new Set(), actions = new Set(), send = new Set();
      for (const f of document.forms) {
        if (!f.matches('.relative.flex.w-full.flex-col')) continue;
        const btn = editSubmit(f);
        if (!btn) continue;
        forms.add(f);
        actions.add(btn.parentElement);
        syncEditNotice(f,btn.parentElement);
        if (!btn.querySelector('svg')) send.add(btn);
      }
      for (const [form,item] of editNotices) if (!forms.has(form)) item.dispose();
      if (hintAnchor && !hintAnchor.isConnected) hideHint();
      syncSetTag('editForms', forms, 'data-pulse-edit');
      syncSetTag('editActions', actions, 'data-pulse-edit-actions');
      syncSetTag('editSend', send, 'data-pulse-edit-send');
      // 1. Startup loader passthrough
      const rootEl = document.getElementById('root');
      const loaderEl = rootEl?.classList.contains('startup-page-reveal') ? document.querySelector('body > .startup-loader') : null;
      swapTag('startupPass', loaderEl, 'data-pulse-startup-pass');

      // 2. Composer bottom atmospheric mist wrapper + direct children (replaces 69.9ms :has() > *)
      const wrapEl = compEl?.closest?.('div.relative.w-full.shrink-0') || null;
      swapTag('compWrap', wrapEl, 'data-pulse-composer-wrap');
      const nextKids = new Set();
      if (wrapEl) {
        for (let ch = wrapEl.firstElementChild; ch; ch = ch.nextElementSibling) nextKids.add(ch);
      }
      for (const prev of hostTags.compChildren) {
        if (!nextKids.has(prev)) {
          if (prev.isConnected) prev.removeAttribute('data-pulse-composer-child');
          hostTags.compChildren.delete(prev);
        }
      }
      for (const ch of nextKids) {
        if (!hostTags.compChildren.has(ch)) hostTags.compChildren.add(ch);
        if (ch.getAttribute('data-pulse-composer-child') !== '1') ch.setAttribute('data-pulse-composer-child', '1');
      }

      // 3. Blank-home composer pet clearance inset
      const homeInset = compEl?.closest?.('[class*="--home-composer-inline-inset"]')?.querySelector?.(':scope > .col-start-1.row-start-1') || null;
      swapTag('homeInset', (homeInset && homeInset.querySelector('.rounded-3xl')) ? homeInset : null, 'data-pulse-home-inset');

      // 4. Gallery lightbox and the attachment viewer share the native modal shell.
      // Keep both the dialog and its own scrim separate from regular card dialogs.
      let scrimEl = null;
      const dialogs = document.querySelectorAll('.codex-dialog');
      const viewer = Array.from(dialogs).find(el => el.matches('.fixed.inset-0[role="dialog"]') &&
        el.querySelector('[data-testid="image-preview-dismiss-area"],[data-image-text-stage],[data-image-viewer-canvas]'));
      const dlg = viewer || dialogs[0];
      if (dlg) {
        for (let p = dlg.previousElementSibling; p; p = p.previousElementSibling) {
          if (p.matches('.fixed.inset-0[data-state="open"]')) { scrimEl = p; break; }
        }
      }
      swapTag('imageDialog', scrimEl && viewer, 'data-pulse-image');
      swapTag('dialogScrim', scrimEl, 'data-pulse-dialog-scrim', viewer ? 'image' : '1');

      const controls = navigator.windowControlsOverlay;
      const tip = controls?.visible && document.querySelector('[data-radix-popper-content-wrapper] > [role="tooltip"][data-side="top"]');
      let under = null;
      if (tip?.id) {
        const bar = controls.getTitlebarAreaRect();
        const trigger = document.querySelector('[aria-describedby~="' + CSS.escape(tip.id) + '"]');
        const r = tip.getBoundingClientRect();
        if (trigger && r.right > bar.right && trigger.getBoundingClientRect().top - r.height - 5 < bar.bottom)
          under = tip.parentElement;
      }
      swapTag('captionTip', under, 'data-pulse-caption-tip');

      // 5. Top-right official toolbar capsules (replaces 8 capsule :has() button rules)
      const nextCaps = new Map();
      for (const tog of document.querySelectorAll('[data-thread-summary-panel-toggle="true"], [data-app-shell-workspace-layout-toggle="main"]')) {
        const cap = tog.closest('[class*="capsule-"]');
        if (!cap || nextCaps.has(cap)) continue;
        const isMulti = cap.querySelectorAll('button').length >= 2;
        if (isMulti) nextCaps.set(cap, 'multi');
        else if (tog.matches('[data-app-shell-workspace-layout-toggle="main"]')) nextCaps.set(cap, 'single');
      }
      for (const [prev] of hostTags.capsules) {
        if (!nextCaps.has(prev)) {
          if (prev.isConnected) prev.removeAttribute('data-pulse-capsule');
          hostTags.capsules.delete(prev);
        }
      }
      for (const [cap, mode] of nextCaps) {
        if (hostTags.capsules.get(cap) !== mode) hostTags.capsules.set(cap, mode);
        if (cap.getAttribute('data-pulse-capsule') !== mode) cap.setAttribute('data-pulse-capsule', mode);
      }

      // 6. Left sidebar anchor, account footer, circular usage dial & active group rows
      const aside = findLeftNavAside();
      swapTag('leftNav', aside, 'data-pulse-left-nav');
      surface.syncSidebarMetrics?.(aside);
      const profBtn = aside?.querySelector('button[aria-label="打开个人资料菜单"], button[aria-label*="profile" i], button[aria-haspopup="menu"][data-block]') || null;
      swapTag('profileRow', profBtn?.closest?.('.sidebar-item') || null, 'data-pulse-profile-row');
      const usageBtn = aside?.querySelector('button[aria-label="用量"], button[aria-label*="usage" i]')
        || aside?.querySelector('[class*="turntable-"]')?.closest?.('button')
        || null;
      swapTag('usageBtn', usageBtn, 'data-pulse-usage-btn');
      syncSidebarActiveGroups(aside);

      // 7. Native Side Chat, Right Summary/Review Panels & Single-Layer Secondary Composers (strictly ignoring body/false/inert/hidden/generic terminal-docs panels)
      const nextSideChats = new Set();
      for (const el of document.querySelectorAll(EXPLICIT_SIDE_CHAT_SEL)) {
        if (isHiddenOrInertNode(el) || el.closest('#codex-pulse-root')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 80 || r.height < 48) continue;
        const anc = el.parentElement?.closest?.(EXPLICIT_SIDE_CHAT_SEL);
        if (anc && anc !== document.body && anc !== document.documentElement && !isHiddenOrInertNode(anc)) continue;
        nextSideChats.add(el);
      }
      syncSetTag('sideChats', nextSideChats, 'data-pulse-side-chat');
      syncSideFooters(nextSideChats);

      const REVIEW_SUMMARY_SEL = '[data-thread-summary-card-host], [data-summary-panel-variant], [data-app-action-review-scroll], [data-app-action-review-file-toggle], [role="tabpanel"][data-app-shell-tab-panel-controller="right"][data-tab-id^="review:"], [role="tabpanel"][data-app-shell-tab-panel-controller="right"][data-tab-id^="summary:"]';
      const nextRightPanels = new Set();
      for (const rp of document.querySelectorAll('[data-app-shell-focus-area="right-panel"]')) {
        if (isHiddenOrInertNode(rp) || rp.closest('#codex-pulse-root')) continue;
        const hasActiveSide = [...nextSideChats].some(sc => rp === sc || rp.contains(sc));
        const hasActiveRevSum = Array.from(rp.querySelectorAll(REVIEW_SUMMARY_SEL)).some(el => !isHiddenOrInertNode(el));
        if (!hasActiveSide && !hasActiveRevSum) continue;
        const r = rp.getBoundingClientRect();
        if (r.width >= 80 && r.height >= 36) nextRightPanels.add(rp);
      }
      for (const el of document.querySelectorAll('[data-thread-summary-card-host], [data-summary-panel-variant], [data-app-action-review-scroll]')) {
        if (isHiddenOrInertNode(el) || el.closest('#codex-pulse-root')) continue;
        if (el.closest('[data-app-shell-focus-area="right-panel"]')) continue;
        const tabHost = el.closest('[data-app-shell-tab-panel-controller][role="tabpanel"]');
        const target = (tabHost && !isHiddenOrInertNode(tabHost) && !nextSideChats.has(tabHost)) ? tabHost : el;
        if (target === document.body || target === document.documentElement || nextSideChats.has(target)) continue;
        const r = target.getBoundingClientRect();
        if (r.width >= 80 && r.height >= 36) nextRightPanels.add(target);
      }
      syncSetTag('rightPanels', nextRightPanels, 'data-pulse-right-panel');

      const nextRightTabbars = new Set();
      const hasRightFocusPanel = [...nextRightPanels].some(el => el.matches?.('[data-app-shell-focus-area="right-panel"]'));
      for (const strip of document.querySelectorAll('[data-app-shell-tab-strip-controller="right"]')) {
        if (isHiddenOrInertNode(strip) || strip.closest('#codex-pulse-root')) continue;
        const hasSupportedSelectedTab = Boolean(strip.querySelector('[data-app-shell-tab-controller="right"]:is([data-tab-id^="sidechat:"], [data-tab-id^="sidechat-loading:"], [data-tab-id^="review:"], [data-tab-id^="summary:"]) button[role="tab"][aria-selected="true"]'));
        if (!hasSupportedSelectedTab && nextSideChats.size === 0 && !hasRightFocusPanel) continue;
        const row = strip.closest('[data-app-shell-tab-row]') || strip;
        if (row === document.body || row === document.documentElement || isHiddenOrInertNode(row)) continue;
        const r = row.getBoundingClientRect();
        if (r.width >= 48 && r.height >= 16) nextRightTabbars.add(row);
      }
      syncSetTag('rightTabbars', nextRightTabbars, 'data-pulse-right-tabbar');

      // Mark overlay/floating side chats, right panels & right tabbars (fixed/absolute/sticky or overlapping main content) so CSS uses opaque non-bleed surface without changing positioning
      const nextOpaquePanels = new Set();
      const mainContentEl = document.querySelector('#chat-thread, [data-app-shell-focus-area="main"], #home-greet');
      const mainContentR = mainContentEl ? mainContentEl.getBoundingClientRect() : null;
      const ovRect = (a, b) => Boolean(a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2);
      for (const el of new Set([...nextRightPanels, ...nextSideChats, ...nextRightTabbars])) {
        if (nextRightPanels.has(el.parentElement?.closest?.('[data-pulse-right-panel="1"]'))) continue;
        const pos = getComputedStyle(el).position;
        if (pos === 'fixed' || pos === 'absolute' || pos === 'sticky' || (mainContentR && ovRect(el.getBoundingClientRect(), mainContentR))) {
          nextOpaquePanels.add(el);
        }
      }
      syncSetTag('opaquePanels', nextOpaquePanels, 'data-pulse-panel-opaque');

      const nextSecComps = new Set();
      const pickSingleComposerLayer = (unit, sc) => {
        const surfList = Array.from(unit.querySelectorAll('[class*="ComposerSurface-"], .composer-surface-chrome, .merged-multiline-composer'))
          .filter(el => el !== sc && el !== compEl && !compEl?.contains(el) && !el.contains(compEl) && !isHiddenOrInertNode(el));
        const roundedSurf = surfList.find(el => (parseFloat(getComputedStyle(el).borderRadius) || 0) >= 6);
        if (roundedSurf) return roundedSurf;
        if (surfList[0]) return surfList[0];
        if (unit !== sc && unit !== compEl && !compEl?.contains(unit) && !unit.contains(compEl) && !isHiddenOrInertNode(unit)) {
          if ((parseFloat(getComputedStyle(unit).borderRadius) || 0) >= 6) return unit;
        }
        const bodyEl = unit.querySelector('[class*="ComposerLayoutBody-"], [data-composer-body]');
        if (bodyEl && bodyEl !== sc && bodyEl !== compEl && !compEl?.contains(bodyEl) && !bodyEl.contains(compEl) && !isHiddenOrInertNode(bodyEl)) return bodyEl;
        return (unit !== sc && unit !== compEl && !compEl?.contains(unit) && !unit.contains(compEl) && !isHiddenOrInertNode(unit)) ? unit : null;
      };
      const secContainers = [...nextSideChats, ...nextRightPanels];
      for (const sc of secContainers) {
        const roots = Array.from(sc.querySelectorAll('[data-codex-composer-root]')).filter(el => !isHiddenOrInertNode(el));
        if (roots.length) {
          for (const rt of roots) {
            const best = pickSingleComposerLayer(rt, sc);
            if (!best) continue;
            const r = best.getBoundingClientRect();
            if (r.width >= 80 && r.height >= 28) nextSecComps.add(best);
          }
        } else {
          for (const ed of sc.querySelectorAll('.ProseMirror[contenteditable="true"], [role="textbox"][contenteditable="true"], textarea')) {
            if (isHiddenOrInertNode(ed)) continue;
            const hostUnit = ed.closest('[class*="ComposerSurface-"], .composer-surface-chrome, .merged-multiline-composer, form') || ed.parentElement;
            const best = hostUnit ? pickSingleComposerLayer(hostUnit, sc) : null;
            if (!best) continue;
            const r = best.getBoundingClientRect();
            if (r.width >= 80 && r.height >= 28) nextSecComps.add(best);
          }
        }
      }
      for (const a of [...nextSecComps]) {
        for (const b of [...nextSecComps]) {
          if (a !== b && a.contains(b)) { nextSecComps.delete(a); break; }
        }
      }
      syncSetTag('secondaryComposers', nextSecComps, 'data-pulse-secondary-composer');

      // Tag visible Dot assistant header first so Dot view suppresses the gray topbar band cleanly
      const nextDotHeaders = new Set();
      document.querySelectorAll('[data-app-shell-main-pane] [data-orbit-profile-trigger]').forEach(tr => {
        if (!visibleDot(tr)) return;
        const hd = tr.closest('[class*="header-"], .z-50') || tr.parentElement;
        if (hd && !isHiddenOrInertNode(hd)) nextDotHeaders.add(hd);
      });
      const dotViewActive = nextDotHeaders.size > 0 || isDotAssistantActive();
      document.documentElement.toggleAttribute('data-pulse-dot-view', dotViewActive);
      document.querySelectorAll('[data-pulse-dot-header]').forEach(el => {
        if (!nextDotHeaders.has(el)) el.removeAttribute('data-pulse-dot-header');
      });
      nextDotHeaders.forEach(el => {
        if (el.getAttribute('data-pulse-dot-header') !== '1') el.setAttribute('data-pulse-dot-header', '1');
      });
      // Tag visible main topbar / conversation header without :has() in host CSS (suppressed in Dot view)
      const nextTopBars = new Set();
      if (!dotViewActive) {
        for (const el of document.querySelectorAll('[data-app-shell-titlebar]')) {
          if (isHiddenOrInertNode(el) || el.closest('#codex-pulse-root,[data-pulse-side-chat],[data-pulse-right-panel],[data-pulse-dot-header]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width >= 120 && r.height >= 20) nextTopBars.add(el);
        }
        if (!nextTopBars.size) {
          for (const el of document.querySelectorAll('[data-thread-header],[class*="ThreadHeader-"],[class*="PageHeader-"]')) {
            if (isHiddenOrInertNode(el) || el.closest('#codex-pulse-root,[data-pulse-side-chat],[data-pulse-right-panel],[data-pulse-dot-header]')) continue;
            const r = el.getBoundingClientRect();
            if (r.width >= 120 && r.height >= 20) nextTopBars.add(el);
          }
        }
      }
      syncSetTag('topBars', nextTopBars, 'data-pulse-top-bar');
      // Tag right panel hosting a visible (non-hidden/non-inert) native summary variant without :has()
      const summaries = new Set();
      for (const rp of nextRightPanels) {
        const hasVisSum = Array.from(rp.querySelectorAll('[data-summary-panel-variant="summary"]')).some(el => !isHiddenOrInertNode(el) && Boolean(visibleRect(el)));
        if (hasVisSum) summaries.add(rp);
      }
      syncSetTag('summaryHosts', summaries, 'data-pulse-summary-host');
      document.documentElement.toggleAttribute('data-pulse-summary-open', summaries.size > 0);

      // Mark full-panel opaque dark scrim wrappers between side-chat and right-panel/main so atmospheric backdrop is not veiled
      const nextScScrims = new Set();
      for (const sc of nextSideChats) {
        const sr = sc.getBoundingClientRect();
        if (sr.width < 120 || sr.height < 80) continue;
        let cur = sc.parentElement;
        for (let d = 0; d < 10 && cur && cur !== document.body && cur !== document.documentElement; d++, cur = cur.parentElement) {
          if (cur.matches?.('main, [data-app-shell-main-surface], [data-app-shell-workspace-row], [role="dialog"], [role="menu"], [role="listbox"], [data-summary-panel-variant], [data-thread-summary-card-host]')) break;
          if (nextRightPanels.has(cur) || nextSideChats.has(cur)) continue;
          const cr = cur.getBoundingClientRect();
          if (cr.width < sr.width * 0.85 || cr.height < sr.height * 0.85) continue;
          if (hostTags.scScrims.has(cur)) {
            nextScScrims.add(cur);
            continue;
          }
          const bg = getComputedStyle(cur).backgroundColor || '';
          const isVisBg = bg && bg !== 'transparent' && !/^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/i.test(bg);
          if (isVisBg) {
            const m = bg.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)/);
            if (!m || parseFloat(m[1]) > 0.02) nextScScrims.add(cur);
          }
        }
      }
      syncSetTag('scScrims', nextScScrims, 'data-pulse-sc-scrim');

      // Tag inner main-composer surface shells so CSS flattens double borders & oklab focus gray boxes cleanly
      const nextMainCompInner = new Set();
      if (compEl && !isHiddenOrInertNode(compEl)) {
        for (const el of compEl.querySelectorAll('[class*="ComposerSurface-"], [class*="ComposerLayoutRoot-"], [class*="ComposerLayoutBody-"], .composer-surface-chrome, .merged-multiline-composer')) {
          if (el === compEl || isElInSecondarySurface(el)) continue;
          nextMainCompInner.add(el);
        }
      }
      syncSetTag('mainCompSurfaces', nextMainCompInner, 'data-pulse-main-comp-inner');
    };
    const clearHostStyleAnchors = () => {
      bindFade(null,null,null,null);
      swapTag('browserPortal',null,'data-pulse-browser-portal');
      swapTag('chatFooter',null,'data-pulse-chat-footer');
      document.documentElement.removeAttribute('data-pulse-question');
      document.documentElement.removeAttribute('data-pulse-chat');
      syncSetTag('mist',new Set(),'data-pulse-native-mist');
      syncSetTag('keys',new Set(),'data-pulse-key');
      syncSetTag('keyRows',new Set(),'data-pulse-key-row');
      syncSetTag('keyTitles',new Set(),'data-pulse-key-title');
      syncSetTag('editForms', new Set(), 'data-pulse-edit');
      syncSetTag('editActions', new Set(), 'data-pulse-edit-actions');
      syncSetTag('editSend', new Set(), 'data-pulse-edit-send');
      syncSetTag('railPass', new Set(), 'data-pulse-rail-pass');
      syncSetTag('summaryHosts', new Set(), 'data-pulse-summary-host');
      document.documentElement.removeAttribute('data-pulse-summary-open');
      swapTag('startupPass', null, 'data-pulse-startup-pass');
      swapTag('compWrap', null, 'data-pulse-composer-wrap');
      for (const ch of hostTags.compChildren) if (ch.isConnected) ch.removeAttribute('data-pulse-composer-child');
      hostTags.compChildren.clear();
      swapTag('homeInset', null, 'data-pulse-home-inset');
      swapTag('dialogScrim', null, 'data-pulse-dialog-scrim');
      swapTag('imageDialog', null, 'data-pulse-image');
      swapTag('captionTip', null, 'data-pulse-caption-tip');
      for (const [cap] of hostTags.capsules) if (cap.isConnected) cap.removeAttribute('data-pulse-capsule');
      hostTags.capsules.clear();
      swapTag('leftNav', null, 'data-pulse-left-nav');
      swapTag('profileRow', null, 'data-pulse-profile-row');
      swapTag('usageBtn', null, 'data-pulse-usage-btn');
      for (const grp of hostTags.navGroups) if (grp.isConnected) grp.removeAttribute('data-pulse-nav-active');
      hostTags.navGroups.clear();
      syncSideFooters([]);
      syncSetTag('sideChats', new Set(), 'data-pulse-side-chat');
      syncSetTag('rightPanels', new Set(), 'data-pulse-right-panel');
      syncSetTag('rightTabbars', new Set(), 'data-pulse-right-tabbar');
      syncSetTag('topBars', new Set(), 'data-pulse-top-bar');
      document.documentElement.removeAttribute('data-pulse-dot-view');
      document.querySelectorAll('[data-pulse-dot-header]').forEach(el => el.removeAttribute('data-pulse-dot-header'));
      syncSetTag('opaquePanels', new Set(), 'data-pulse-panel-opaque');
      syncSetTag('secondaryComposers', new Set(), 'data-pulse-secondary-composer');
      syncSetTag('mainCompSurfaces', new Set(), 'data-pulse-main-comp-inner');
      syncSetTag('emptyNavSlots', new Set(), 'data-pulse-empty-slot');
      syncSetTag('emptyNavGaps', new Set(), 'data-pulse-empty-gap');
      syncSetTag('scScrims', new Set(), 'data-pulse-sc-scrim');
    };

    let destroyed = false;
    let lastSentUiThreadSig = '';
    let lastSentUiThreadId = '';
    let uiThreadMicroPending = false;
    let uiClickTimer = 0;
    function visibleGreeting() {
      const el = document.querySelector('[class*="Greeting-"],[data-pulse-home-greeting]');
      if (!el || isHiddenOrInertNode(el) || isElInSecondarySurface(el) || !el.getClientRects().length) return null;
      if (!el.querySelector('button.underline') && document.querySelector('[data-conversation-role],[data-virtualized-turn]')) return null;
      return el;
    }
    function detectActiveUiThread() {
      const greet = visibleGreeting();
      if (greet) return { threadId:null, isNewChat:true, title:'新对话',
        project:(greet.querySelector('button.underline')?.textContent || '').trim().slice(0,180) };
      const nav = findLeftNavAside();
      if (!nav) return null;
      const hasSidebarThreads = Boolean(nav.querySelector('[data-sidebar-archive-thread-id], [data-app-action-sidebar-thread-id]'));
      if (!hasSidebarThreads) return null;
      const activeRows = nav.querySelectorAll(
        '[data-app-action-sidebar-thread-active="true"], [data-app-action-sidebar-thread-selected="true"], [aria-current="page"][data-sidebar-archive-thread-id], [aria-current="page"][data-app-action-sidebar-thread-id]'
      );
      // A collapsed project can retain its previous selected row under aria-hidden.
      const candidates = [...activeRows].filter(r =>
        !r.closest('[aria-hidden="true"],[hidden],[inert]') && (activeRows.length === 1 || r.getClientRects().length));
      if (activeRows.length > 1 && candidates.length !== 1) return null;
      const activeRow = candidates[0] || (!activeRows.length && nav.querySelector('[aria-current="page"]')?.closest?.('[data-sidebar-archive-thread-id], [data-app-action-sidebar-thread-id]'));
      if (activeRow) {
        const rawId = activeRow.getAttribute('data-sidebar-archive-thread-id')
          || activeRow.getAttribute('data-app-action-sidebar-thread-id')
          || '';
        const m = rawId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        const tid = m?.[0];
        if (tid) {
          const title = String(
            activeRow.getAttribute('data-app-action-sidebar-thread-title')
            || activeRow.getAttribute('aria-label')
            || activeRow.querySelector('[data-marquee-content],[data-thread-title]')?.textContent
            || activeRow.textContent
            || ''
          ).replace(/\s+/g, ' ').trim().slice(0, 80);
          return { threadId: tid, isNewChat: false, title };
        }
      }
      const navCur = nav.querySelector('[aria-current="page"]');
      const navTxt = String(navCur?.textContent || '').replace(/\s+/g, ' ').trim();
      const hasZeroTurns = Boolean(document.querySelector('[data-pulse-composer="true"]'))
        && !document.querySelector('[data-conversation-role], [data-message-author-role], [data-local-conversation-user-anchor], [data-response-update-item], [data-virtualized-turn]');
      if (/新聊天|new chat/i.test(navTxt) || hasZeroTurns) {
        return { threadId: null, isNewChat: true, title: '新对话' };
      }
      return null;
    }
    let uiProject = '';
    let staleBeforeSend = '';
    function watchFirstSend(e) {
      if (lastSentUiThreadSig !== 'new') return;
      if (e.type === 'keydown' && (e.key !== 'Enter' || e.shiftKey || e.isComposing)) return;
      if (e.target?.closest?.('[data-pulse-composer="true"]')) {
        const row = findLeftNavAside()?.querySelector('[data-app-action-sidebar-thread-active="true"],[data-app-action-sidebar-thread-selected="true"],[aria-current="page"][data-sidebar-archive-thread-id]') || '';
        staleBeforeSend = row?.getAttribute('data-sidebar-archive-thread-id') || row?.getAttribute('data-app-action-sidebar-thread-id') || '';
      }
    }
    function clearSelection(snapshot, info) {
      const home = info.isNewChat;
      return { ...snapshot, _delta:false, uiSelection:home ? 'new:' + (info.project || '') : info.threadId,
        uiContext:null, lockedThreadId:null, git:null, tools:{ totalCalls:0, errorCalls:0 }, requests:[],
        subagents:{ items:[],totalCount:0,runningCount:0,waitingCount:0 }, session:{
          title:info.title, folderName:info.project || '', threadId:info.threadId, isNewChat:home,
          contextUsed:0, contextPercent:0, speed:0, requests:0, totalTokens:0, costUsd:0,
          activePhase:'idle', status:'idle', activeTurn:false, completedTurns:[], turnHistory:[],
          contextHealth:{ status:'healthy', advice:home ? '等待首条消息' : '同步当前对话', alerts:[] },
          turnSteps:{ items:[],totalCount:0,doneCount:0,progressPercent:0 }
        }
      };
    }
    const syncActiveUiThread = (force = false) => {
      if (destroyed) return null;
      const info = detectActiveUiThread();
      if (!info) return null;
      if (!info.isNewChat && staleBeforeSend && staleBeforeSend.includes(info.threadId)) return null;
      if (!info.isNewChat) staleBeforeSend = '';
      const sig = info.isNewChat ? 'new' : `tid:${info.threadId}`;
      if (lastSentUiThreadSig && sig !== lastSentUiThreadSig) {
        enhancerRef?.cancelPendingPaste?.('session-switch');
        statusCard?.hide?.();
      }
      const changed = sig !== lastSentUiThreadSig || (info.project || '') !== uiProject;
      if (force || changed) {
        uiProject = info.project || '';
        lastSentUiThreadSig = sig;
        lastSentUiThreadId = info.isNewChat ? '' : String(info.threadId || '');
        if (changed && latestTelemetry && (info.isNewChat || latestTelemetry.session?.threadId !== info.threadId)) {
          window.__codexPulseUpdate(clearSelection(latestTelemetry, info));
        }
        sendHostCommand({
          type: 'setUiThread',
          project:uiProject,
          threadId: info.threadId,
          isNewChat: Boolean(info.isNewChat),
          title: info.title || ''
        });
        enhancer?.syncSessionDraft?.();
        optics?.syncManualCompactUi?.();
      }
      return info;
    };
    const scheduleUiThreadSync = () => {
      if (destroyed || uiThreadMicroPending) return;
      uiThreadMicroPending = true;
      queueMicrotask(() => {
        uiThreadMicroPending = false;
        syncActiveUiThread(false);
      });
    };

    const SIDE_UUID_RE = /^sidechat:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
    const STRICT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let lastSentSideTid = '';
    let lastSideSnap = null;
    const findVisibleSideComposer = () => {
      const vw = window.innerWidth || 1920;
      let bestPanel = null, bestComp = null, bestRect = null;
      for (const scComp of hostTags.secondaryComposers) {
        const scPanel = scComp.closest?.('[data-pulse-side-chat="1"]');
        if (!scPanel || isHiddenOrInertNode(scPanel) || isHiddenOrInertNode(scComp)) continue;
        if (scPanel.closest('[data-state="closed"],[data-closing],[aria-hidden="true"]')) continue;
        const sr = visibleRect(scComp);
        if (!sr) continue;
        const visW = Math.min(vw, sr.right) - Math.max(0, sr.left);
        if (sr.left >= vw - 24 || sr.right <= 24 || visW < Math.min(180, sr.width * 0.45)) continue;
        if (!bestRect || sr.width > bestRect.width) { bestPanel = scPanel; bestComp = scComp; bestRect = sr; }
      }
      return { panel: bestPanel, comp: bestComp, rect: bestRect };
    };
    const syncSideThread = (bestSidePanel, bestSideComp) => {
      if (destroyed) return '';
      let rawTid = '';
      if (bestSidePanel && bestSideComp) {
        const dt = String(bestSidePanel.getAttribute('data-tab-id') || '');
        const m = dt.match(SIDE_UUID_RE);
        if (m) rawTid = m[1];
        else {
          const exp = String(bestSidePanel.getAttribute('data-side-thread-id') || '');
          if (STRICT_UUID_RE.test(exp)) rawTid = exp;
        }
      }
      const mainTid = latestTelemetry?.session?.threadId || '';
      const effTid = (rawTid && rawTid !== mainTid) ? rawTid : '';
      if (effTid !== lastSentSideTid) {
        lastSentSideTid = effTid;
        lastSideSnap = null;
        sendHostCommand({ type: 'setSideThread', threadId: effTid || null });
        stage.setSideTelemetry(null);
      }
      if (bestSideComp && prefs.theme !== 'native') optics.attachToSideComposer(bestSideComp, effTid);
      else optics.attachToSideComposer(null, '');
      optics.updateSideTelemetry(lastSideSnap, effTid, mainTid, !latestTelemetry);
      return effTid;
    };

    // Turn diff actions live in the scrolling transcript. The fixed timer is
    // narrower than its transparent ancestors, including the outer footer.
    // Only mark the path to the timer while a real action is under that path.
    const diffHeaders = document.getElementsByClassName('group/turn-diff-header');
    let hasDiffActions = false;
    function syncDiffActions(rect, bandHeight) {
      if (!diffHeaders.length && !hasDiffActions) return;
      const actions = [];
      const pass = new Set();
      const footer = rect && composerEl?.closest('[data-thread-find-composer]');
      if (footer?.parentElement?.matches('[data-thread-composer-backdrop]')) {
        const top = rect.top - bandHeight;
        const overlaps = b => b.bottom > top && b.top < rect.top && b.right > rect.left && b.left < rect.right;
        for (const header of diffHeaders) {
          if (!overlaps(header.getBoundingClientRect())) continue;
          if (!header.closest('[data-app-action-timeline-scroll]') || isElInSecondarySurface(header) || isHiddenOrInertNode(header)) continue;
          for (const button of header.querySelectorAll(':scope > div > button')) {
            const b = button.getBoundingClientRect();
            if (b.width && b.height && overlaps(b) && !isHiddenOrInertNode(button)) actions.push(b);
          }
        }
        if (actions.length) {
          const mount = composerEl.closest('[data-codex-composer-root]');
          const portal = mount?.querySelector('[data-above-composer-portal]');
          const chip = portal?.querySelector('[data-in-progress-fixed-content] :is(.w-fit,[role="status"],[role="timer"])');
          const edge = Math.min(footer.getBoundingClientRect().top, chip?.getBoundingClientRect().top ?? rect.top);
          if (mount && footer.contains(mount) && actions.some(b => b.bottom > edge)) {
            // In idle mode the Git bar can still leave an empty strip above
            // the editor. Never step through an unknown portal or a control.
            const first = chip?.parentElement || (!portal?.offsetHeight && mount.parentElement);
            for (let n = first; n; n = n.parentElement) {
              if (!n.matches('div:not([role],[tabindex],[contenteditable],[inert],[hidden],[aria-hidden="true"],.pointer-events-none)')) break;
              pass.add(n);
              if (n === footer) break;
            }
            if (!pass.has(footer)) pass.clear();
          }
        }
      }
      syncSetTag('railPass', pass, 'data-pulse-rail-pass');
      hasDiffActions = actions.length > 0;
    }

    function syncCompanionStage(rect, source = 'layout') {
      const s = [0.85, 1, 1.18][prefs.scale] || 1;
      const bandHeight = Math.round(54 * s);
      // Native buttons need a clear hit path through the empty footer. They
      // can scroll behind the pets without changing their lane or landing site.
      syncDiffActions(rect, bandHeight);
      if (source === 'scroll') return;
      const sideInfo = findVisibleSideComposer();
      // Motion frames only adjust placement. Full layout handles identity, theme and telemetry.
      if (source === 'layout') syncSideThread(sideInfo.panel, sideInfo.comp);
      let chosen = null;
      if (prefs.showCompanions) {
        const petCount = Math.max(1, Math.min(2, (prefs.companions || ['terminal']).length));
        // Match the stage's compact margins and rounded sprite grid.
        const pairFloor = PixelStageController.pairFloor(s);
        const minNeedW = petCount > 1 ? Math.max(pairFloor, Math.round(118 * s)) : Math.round(56 * s);
        const isVisRect = r => Boolean(r && r.width > 8 && r.height > 8);
        const isMpNode = el => Boolean(el && (el.matches?.('[class*="ModelPickerDropdownContent-"]') || (el.matches?.('[data-radix-popper-content-wrapper]') && el.querySelector?.('[class*="ModelPickerDropdownContent-"]'))));
        const collectObs = extra => {
          const out = [];
          const pushEl = el => {
            if (!el || isMpNode(el) || isHiddenOrInertNode(el) || el.closest?.('#codex-pulse-root')) return;
            const r = el.getBoundingClientRect();
            if (isVisRect(r)) out.push(r);
          };
          const gitBar = document.getElementById('pulse-composer-gitbar');
          if (gitBar && !gitBar.hidden) pushEl(gitBar);
          for (const el of document.querySelectorAll('[data-summary-panel-variant], [data-thread-summary-card-host], [data-app-action-review-scroll], [data-radix-popper-content-wrapper], [data-radix-menu-content], [data-radix-select-content], [data-radix-popover-content], [role="menu"], [role="dialog"], [role="listbox"], [data-floating-ui-portal] > *')) pushEl(el);
          if (modal?.isOpen && modal.modal) {
            const mr = modal.modal.getBoundingClientRect();
            if (isVisRect(mr)) out.push(mr);
          }
          for (const el of extra || []) pushEl(el);
          return out;
        };
        const computeSafeBand = (baseRect, obsList) => {
          if (!baseRect || baseRect.width < 120) return null;
          const bL = baseRect.left + 6;
          const bR = baseRect.right - 6;
          const bandTop = baseRect.top - bandHeight;
          const bandBot = baseRect.top + 4;
          let segs = [[bL, bR]];
          for (const o of obsList) {
            if (o.bottom <= bandTop || o.top >= bandBot) continue;
            const cL = o.left - 8, cR = o.right + 8;
            const next = [];
            for (const [a, b] of segs) {
              if (cR <= a || cL >= b) { next.push([a, b]); continue; }
              if (cL > a) next.push([a, cL]);
              if (cR < b) next.push([cR, b]);
            }
            segs = next;
          }
          let fit = segs.filter(([a, b]) => b - a >= minNeedW);
          if (!fit.length && petCount > 1) fit = segs.filter(([a, b]) => Math.round(b) - Math.round(a) >= pairFloor);
          if (!fit.length) return null;
          const best = fit[fit.length - 1];
          return {
            stageRect: baseRect,
            leftReserve: Math.max(0, Math.round(best[0] - baseRect.left)),
            rightReserve: Math.max(0, Math.round(baseRect.right - best[1]))
          };
        };

        // 1. Prefer visible official side chat secondary composer (skip exiting/off-screen side panes immediately!)
        const vw = window.innerWidth || 1920;
        const { panel: activeSide, comp: bestSideComp, rect: bestSideRect } = sideInfo;
        if (bestSideComp && bestSideRect) {
          const activeRp = activeSide?.closest('[data-pulse-right-panel="1"]') || null;
          const sideObs = collectObs([...hostTags.sideChats, ...hostTags.rightPanels].filter(el => el !== activeSide && el !== activeRp));
          const clipRight = bestSideRect.right > vw - 12 ? Math.round(bestSideRect.right - (vw - 12)) : 0;
          const band = computeSafeBand(bestSideRect, sideObs);
          if (band) {
            const rightReserve = Math.max(band.rightReserve, clipRight);
            if (petCount < 2 || Math.round(bestSideRect.width) - band.leftReserve - rightReserve >= pairFloor) {
              chosen = { ...band, rightReserve, mode: 'side', exemptEls: [activeSide, activeRp].filter(Boolean) };
            }
          }
        }
        // 2. Fall back to main composer (avoiding side chats, right panels, git bar, summary & menus)
        if (!chosen && rect && !document.documentElement.hasAttribute('data-pulse-question')) {
          let mainStageRect = rect;
          const hostWrap = composerEl?.closest('[data-codex-composer-root],.min-w-0.w-full') || composerEl?.parentElement?.parentElement;
          const nativeRail = hostWrap?.querySelector('[data-composer-utility-rail], [class*="rail-"][class*="attached-"]');
          if (nativeRail) {
            const nr = nativeRail.getBoundingClientRect();
            if (nr.height >= 16 && nr.height <= 80 && nr.width >= rect.width * 0.45 && nr.top < rect.top - 10) {
              const l = Math.max(rect.left, nr.left), r = Math.min(rect.right, nr.right);
              if (r - l >= 180) mainStageRect = { left: l, right: r, width: r - l, top: nr.top, bottom: rect.bottom, height: rect.bottom - nr.top };
            }
          }
          const mainObs = collectObs([...hostTags.sideChats, ...hostTags.rightPanels]);
          for (const rail of hostWrap?.querySelectorAll('[data-occupies-composer-rail], [data-in-progress-fixed-content]') || []) {
            const chip = rail.querySelector('.w-fit, [role="status"], [role="timer"]') || rail;
            const r = chip.getBoundingClientRect();
            if (isVisRect(r)) mainObs.push(r);
          }
          const band = computeSafeBand(mainStageRect, mainObs);
          if (band) chosen = { ...band, mode: 'main', exemptEls: [] };
        }
        if (chosen) {
          stage.setStageBounds(chosen.stageRect, chosen.leftReserve, chosen.rightReserve, {
            anchorMode: chosen.mode, exemptEls: chosen.exemptEls
          });
          stage.wake();
        } else {
          stage.setStageBounds(null);
        }
      } else {
        stage.setStageBounds(null);
      }
      const petsOnMain = Boolean(prefs.showCompanions && chosen?.mode === 'main');
      document.documentElement.toggleAttribute('data-pulse-main-pets', petsOnMain);
      const petClearance = petsOnMain
        ? ([56, 66, 78][prefs.scale] || 66)
        : 16;
      if (petClearance !== lastPetClearance) {
        lastPetClearance = petClearance;
        document.documentElement.style.setProperty('--cp-pet-clearance', petClearance + 'px');
      }
      const nextPetsOn = Boolean(prefs.showCompanions && ((rect && !document.documentElement.hasAttribute('data-pulse-question')) || hostTags.secondaryComposers.size > 0));
      if (nextPetsOn !== lastPetsOn) {
        lastPetsOn = nextPetsOn;
        document.documentElement.toggleAttribute('data-pulse-pets-on', nextPetsOn);
      }
      return chosen;
    }

    const isRimBlocked = rect => {
      if (!rect) return false;
      const rL = rect.left - 14, rR = rect.right + 14, rT = rect.top - 14, rB = rect.bottom + 14;
      for (const rp of new Set([...hostTags.sideChats, ...hostTags.rightPanels])) {
        if (isHiddenOrInertNode(rp)) continue;
        const pr = rp.getBoundingClientRect();
        if (pr.width > 40 && pr.height > 24 && rL < pr.right && rR > pr.left && rT < pr.bottom && rB > pr.top) return true;
      }
      return false;
    };
    let lastScannedSideSig = '';
    const sideScanSig = () => {
      if (!hostTags.sideChats.size) return '';
      const out = [];
      for (const el of hostTags.sideChats) out.push(el.getAttribute('data-tab-id') || el.id || 'sc');
      return `${hostTags.sideChats.size}:${out.join('|')}`;
    };
    const syncLayout = function syncLayout() {
      modal.syncHostEntries();
      const compRes = findComposerDetailed();
      const next = compRes.el;
      composerSelector = compRes.selector;
      if (next !== composerEl) {
        composerEl?.removeAttribute('data-pulse-composer');
        composerEl = next;
        composerEl?.setAttribute('data-pulse-composer', 'true');
        cachedCompRadEl = null;
      }
      syncHostStyleAnchors(composerEl);
      // Pre-apply compact thumbnail (34px) & quote-capsule tags BEFORE measuring composer geometry to prevent stale +62px overshoot
      enhancer.scanComposerImageThumbs?.();
      enhancer.syncQuoteCapsules?.();
      let rect = visibleRect(composerEl);
      if (composerEl && cachedCompRadEl !== composerEl) {
        cachedCompRadEl = composerEl;
        cachedCompRad = parseFloat(getComputedStyle(composerEl).borderRadius) || 22;
      }
      surface.setComposerBounds(isRimBlocked(rect) ? null : rect, composerEl ? cachedCompRad : 22);
      if (composerEl) optics.attachToComposer(composerEl);
      else optics.refreshGitBar();
      invalidateSheenCache();
      syncCompanionStage(rect);
      optics.positionPopover();
      optics.positionFloatingBar();
      optics.positionContextGuard();
      positionTitlebarToast();
      enhancer.positionAutoCompact?.();
      const curSideSig = sideScanSig();
      const forceSideScan = Boolean(curSideSig && curSideSig !== lastScannedSideSig);
      lastScannedSideSig = curSideSig;
      enhancer.scanDom(forceSideScan, { skipComposerPre: true });
      // One-shot local re-measure if scanDom changed composer geometry (e.g., async image load or quote fold)
      if (composerEl) {
        const nextR = visibleRect(composerEl);
        if (nextR && (!rect || Math.abs(nextR.top - rect.top) > 1 || Math.abs(nextR.height - rect.height) > 1 || Math.abs(nextR.left - rect.left) > 1 || Math.abs(nextR.width - rect.width) > 1)) {
          rect = nextR;
          surface.setComposerBounds(isRimBlocked(rect) ? null : rect, cachedCompRad);
          invalidateSheenCache();
          syncCompanionStage(rect);
        }
      }
      const dockLayout = optics.positionRightDock(rect, Boolean(modal?.isOpen), enhancer.getRailLayoutInfo?.());
      if (dockLayout.hasRightOverlay && modal?.previewOwner && modal.previewOwner.dataset.previewTarget !== 'bar') modal.stopDockPreview();
      optics.syncTurnProgressCard();
      enhancer.setRailRightOffset(optics.getRightDockReserve(), dockLayout);
      syncGrillTitles(latestTelemetry);
      enhancer.syncSidebarBadges(latestTelemetry);
      enhancer.syncTurnFooters?.(latestTelemetry);
      enhancer.syncSessionDraft();
      enhancer.positionQuickPalette();
      enhancer.positionDraftQueue();
      syncActiveUiThread(false);
      syncResizeObservers();
    }

    function syncProgression(tel, allowCelebrate = false) {
      if (!evaluateProgression) return null;
      const prog = evaluateProgression(tel, prefs);
      const isLive = tel?.mode === 'live';
      const today = localDateStr();
      const prevHonors = prefs.petHonors || {};
      const newlyUnlocked = prog.honors.filter(h => h.unlocked && !prevHonors[h.id]);
      const prevLv = Number(prefs.petLastLevel || 0);
      const leveledUp = prog.bond.level > prevLv;
      let dirty = false;
      const nextHonors = { ...prevHonors };
      for (const h of newlyUnlocked) { nextHonors[h.id] = today; dirty = true; }
      const wasHydrated = Boolean(prefs.petHonorsHydrated);
      if (isLive && !wasHydrated) {
        prefs = sanitizePrefs({ ...prefs, petHonors: nextHonors, petLastLevel: prog.bond.level, petHonorsHydrated: true });
        savePrefs(false, true);
      } else if (dirty || leveledUp) {
        prefs = sanitizePrefs({ ...prefs, petHonors: nextHonors, petLastLevel: Math.max(prevLv, prog.bond.level) });
        savePrefs(false, true);
        if (allowCelebrate && wasHydrated) {
          stage?.triggerMilestoneCelebration?.();
          const msg = leveledUp
            ? `工坊升至 Lv.${prog.bond.level}「${prog.bond.title}」`
            : `点亮荣誉「${newlyUnlocked[0].name}」· 解锁 ${newlyUnlocked[0].reward}`;
          showToast({
            icon: 'award',
            tone: 'ok',
            text: msg,
            duration: 5200,
            actionLabel: leveledUp ? '去查看' : '去佩戴',
            onAction: () => { modal?.open?.(leveledUp ? 'companions:honors' : 'companions:wardrobe'); syncLayout(); }
          });
        }
      }
      stage?.configure?.({
        bondLevel: prog.bond.level,
        activeTitle: prog.activeTitle,
        formStars: prog.formStars,
        petOutfits: prefs.petOutfits
      });
      modal?.syncSidebarStatus?.();
      return prog;
    }

    // Keyboard focus and visibility are independent. Windows can keep a
    // fully covered Electron renderer "visible", including on a second screen.
    let covered = false, coverLease = 0, focused = document.hasFocus(), effectiveFps = 0;
    function syncPlayback(visible = !document.hidden && !covered) {
      if (destroyed) return;
      const cap = !focused && prefs.limitBackgroundFps
        ? Math.min(prefs.fpsCap || Infinity, prefs.backgroundFps) : prefs.fpsCap;
      effectiveFps = visible ? cap : 0;
      host.toggleAttribute('data-sleep', !visible);
      document.documentElement.toggleAttribute('data-pulse-sleep', !visible);
      surface.setPlayback(visible, cap);
      stage.setPlayback(visible, cap);
      optics.setPlayback(visible, cap);
    }
    function windowVisibility(rows) {
      if (!Array.isArray(rows)) return;
      // Match only Codex client areas, in physical pixels (including page
      // zoom). When two windows are indistinguishable, favour a visible one.
      let best = Infinity, next = false;
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 7 || !row.every(Number.isFinite)) continue;
        const [x,y,w,h,dpi,hidden,front] = row;
        if (Math.abs(innerWidth * devicePixelRatio - w) > 6 || Math.abs(innerHeight * devicePixelRatio - h) > 6) continue;
        const distance = Math.abs(screenX * dpi / 96 - x) + Math.abs(screenY * dpi / 96 - y)
          + (Boolean(front) === focused ? 0 : 80);
        if (distance < best) { best = distance; next = hidden === 1; }
        else if (distance === best && !hidden) next = false;
      }
      clearTimeout(coverLease);
      if (next) coverLease = setTimeout(() => windowVisibility([]), 6500);
      if (next !== covered) { covered = next; syncPlayback(); }
    }

    function applyAll() {
      syncGlow();
      host.toggleAttribute('data-comfort', prefs.drawerComfort);

      const surfRes = surface.configure({
        theme: prefs.theme,
        autoTheme: prefs.autoTheme,
        darkTheme: prefs.darkTheme,
        lightTheme: prefs.lightTheme,
        accent: prefs.accent,
        chromaSync: prefs.chromaSync !== false,
        radiusTier: prefs.radiusTier,
        codeFont: prefs.codeFont,
        ligatures: prefs.ligatures,
        fontScale: prefs.fontScale,
        readingWidth: prefs.readingWidth,
        focusMode: prefs.focusMode,
        customCss: prefs.customCss,
        sidebarBeam: prefs.sidebarBeam,
        rimTone: prefs.rimTone,
        busyRim: prefs.busyRim,
        rimBrightness: prefs.rimBrightness,
        rimSpeed: prefs.rimSpeed,
        horizonGlow: prefs.horizonGlow,
        compact: prefs.compact,
        bubbleTint: prefs.bubbleTint,
        wallpaper: prefs.wallpaper,
        wallBlur: prefs.wallBlur,
        wallLooks: prefs.wallLooks,
        localWallLook: prefs.localWallLook,
        wallDim: prefs.wallDim,
        convScrim: prefs.convScrim,
        panelOpacity: prefs.panelOpacity ?? 74,
        titleOpacity: prefs.titleOpacity ?? null, titleBlur: prefs.titleBlur ?? null,
        sideOpacity: prefs.sideOpacity ?? null, sideBlur: prefs.sideBlur ?? null,
        inputOpacity: prefs.inputOpacity ?? null, inputBlur: prefs.inputBlur ?? null,
        popupOpacity: prefs.popupOpacity ?? null, popupBlur: prefs.popupBlur ?? null,
        wallRun: prefs.wallRun, wallShuffle: prefs.wallShuffle, wallSeconds: prefs.wallSeconds, wallChecks: prefs.wallChecks,
        wallSpeed: prefs.wallSpeed ?? 45,
        wallInteract: prefs.wallInteract ?? 45,
        wallQuality: prefs.wallQuality || 'balanced',
        wallTintByAccent: Boolean(prefs.wallTintByAccent),
        wallSlot: prefs.wallSlot,
        wallSlotDark: prefs.themeWall ? prefs.wallSlotDark : 0,
        wallSlotLight: prefs.themeWall ? prefs.wallSlotLight : 0,
        fpsCap: prefs.fpsCap ?? 60
      });
      syncThemeVisuals(surfRes);
      optics.configure({
        unit: prefs.unit,
        currency: prefs.currency,
        barMode: prefs.barMode,
        showInlineBar: prefs.showInlineBar,
        rightDock: prefs.rightDock,
        showTaskOrb: prefs.showTaskOrb,
        rightDockCollapsed: prefs.rightDockCollapsed,
        dockFilesOpen: prefs.dockFilesOpen,
        showTurnCard: prefs.showTurnCard,
        showGitBar: prefs.showGitBar,
        ctxGuard: prefs.ctxGuard,
        quotaWarnPct: prefs.quotaWarnPct,
        metrics: prefs.metrics,
        dockMetrics: prefs.dockMetrics,
        showDockMetrics: prefs.showDockMetrics,
        floatPos: prefs.floatPos
      });
      enhancer.configure({
        codeFold: prefs.codeFold,
        turnRail: prefs.turnRail,
        selectionQuote: prefs.selectionQuote,
        unreadBadge: prefs.unreadBadge,
        sidebarBadges: prefs.sidebarBadges,
        groupDotsStrength: prefs.groupDotsMotion ? prefs.groupDotsStrength : 0,
        statusRingStrength: prefs.statusRingMotion ? prefs.statusRingStrength : 0,
        queueAutoSend: prefs.queueAutoSend,
        promptDirectSend: prefs.promptDirectSend,
        sessionDraftGuard: prefs.sessionDraftGuard,
        turnFooterStats: prefs.turnFooterStats !== false,
        contextMenu: prefs.contextMenu !== false,
        tokenBasis: prefs.tokenBasis || 'total',
        unit: prefs.unit,
        currency: prefs.currency,
        autoCompactThreshold: prefs.autoCompactThreshold || 0
      });
      syncPlayback();
      sendHostCommand({ type: 'setPassiveQuota', enabled: Boolean(prefs.passiveQuotaOnly) });
      sendHostCommand({ type: 'setCommunityForecast', enabled: Boolean(prefs.communityForecast) });
      const nextScope = prefs.scope === 'all' ? 'all' : 'current';
      if (nextScope !== lastSentScope) {
        lastSentScope = nextScope;
        sendHostCommand({ type: 'setScope', scope: nextScope });
      }
      const progNow = evaluateProgression ? evaluateProgression(latestTelemetry, prefs) : null;
      const bondLv = progNow?.bond?.level || computeBondLevel?.(computeMilestones?.(latestTelemetry) || {}, prefs.petBond, Math.max(prefs.pomoStats?.totalCount || 0, prefs.pomoStats?.count || 0))?.level || 1;
      stage.configure({
        walkMode: prefs.walkMode,
        terminalHud: prefs.terminalHud,
        accessory: prefs.accessory,
        petOutfits: prefs.petOutfits,
        activeTitle: progNow?.activeTitle || '初识搭档',
        formStars: progNow?.formStars || {},
        activeIds: prefs.companions,
        scale: prefs.scale,
        autoLink: prefs.autoLink,
        showBubbles: prefs.showBubbles,
        bubbleMode: prefs.bubbleMode,
        petTint: prefs.petTint,
        petFxLevel: prefs.petFxLevel || (prefs.petFx === false ? 'off' : 'normal'),
        petFx: prefs.petFx !== false,
        eyeCare: prefs.eyeCare !== false,
        chromaSync: prefs.chromaSync !== false,
        useThemeChroma: Boolean(surfRes?.useThemeChroma),
        bondLevel: bondLv
      });
      if (latestTelemetry) optics.updateTelemetry(latestTelemetry, prefs.unit, prefs.currency);
      syncLayout();
    }

    const onKeydown = e => {
      if (e.isComposing || e.keyCode === 229 ||
          (e.altKey && (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey))) return;
      const k = e.key.toLowerCase();
      if (e.altKey && k === 'p') {
        e.preventDefault();
        modal.toggle();
      } else if (e.altKey && k === 'm') {
        e.preventDefault();
        prefs = sanitizePrefs({ ...prefs, showCompanions: !prefs.showCompanions });
        savePrefs(); applyAll();
      } else if (e.altKey && k === 'b') {
        e.preventDefault();
        prefs = sanitizePrefs({ ...prefs, barMode: prefs.barMode === 'inline' ? 'floating' : 'inline' });
        savePrefs(); applyAll();
      } else if (e.altKey && k === 'j') {
        e.preventDefault();
        if (enhancer.paletteOpen && enhancer.paletteMode === 'prompts') enhancer.closeQuickPalette();
        else {
          const sc = enhancer.getSideChatScope?.(e.target) || enhancer.getSideChatScope?.(document.activeElement);
          const sed = sc ? enhancer.findSideEditorInScope?.(sc) : null;
          enhancer.openQuickPalette({ trigger: 'hotkey', mode: 'prompts', editor: sed || null, sideScope: sc || null });
        }
      } else if (e.altKey && k === 'f') {
        if (enhancer.paletteSideScope || isElInSecondarySurface(e.target) || isElInSecondarySurface(document.activeElement)) return;
        e.preventDefault();
        if (enhancer.paletteOpen && enhancer.paletteMode === 'history') enhancer.closeQuickPalette();
        else enhancer.openHistorySearch('');
      } else if (e.altKey && k === 'z') {
        e.preventDefault();
        prefs = sanitizePrefs({ ...prefs, focusMode: !prefs.focusMode });
        savePrefs(); applyAll();
        showToast({ icon: 'eye', tone: 'info', text: prefs.focusMode ? '已进入沉浸专注模式 (Alt+Z)' : '已退出专注模式' });
        if (modal?.isOpen && modal.activeNav === 'atelier') modal.render();
      } else if (e.altKey && e.key === 'Enter') {
        const t = e.target;
        if (t && !isElInSecondarySurface(t) && enhancer.findVisibleComposerEditor()?.contains(t)) {
          e.preventDefault();
          e.stopPropagation();
          enhancer.enqueueFromComposer();
        }
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === 'Enter') {
        const t = e.target;
        if (t && !isElInSecondarySurface(t) && t.closest?.('[data-pulse-composer="true"]') && !enhancer.paletteOpen &&
            !t.closest?.('button, [role="button"], [data-composer-attachments], a') &&
            Boolean(t.closest?.('textarea, [contenteditable="true"], [role="textbox"], .ProseMirror'))) {
          surface.triggerSendPulse();
          stage.triggerSendBoost();
        }
      } else if (e.altKey && k === 'k') {
        if (isElInSecondarySurface(e.target) || isElInSecondarySurface(document.activeElement)) return;
        e.preventDefault();
        if (!optics.insertCompactCommand()) return;
        stage.notifyComposerActivity({ slashCmd: 'compact' });
        showToast({ icon: 'compress', tone: 'ok', text: '已填入 /compact 指令' });
      } else if (e.altKey && k === 'r') {
        e.preventDefault();
        sendHostCommand({ type: 'refreshQuota' });
        showToast({ icon: 'refresh', tone: 'info', text: '正在刷新官方配额数据…' });
      } else if (e.altKey && e.key === 'ArrowUp') {
        if (enhancer.stepTurn(-1)) e.preventDefault();
      } else if (e.altKey && e.key === 'ArrowDown') {
        if (enhancer.stepTurn(1)) e.preventDefault();
      } else if (e.key === 'Escape') {
        if (statusCard?.isOpen?.()) statusCard.hide();
        else if (enhancer.isContextMenuOpen?.()) enhancer.closeContextMenu();
        else if (enhancer.isQuotePopoverOpen?.()) enhancer.closeQuotePopover(true);
        else if (stage.isMenuOpen?.()) stage.closeMenu();
        else if (enhancer.paletteOpen) enhancer.closeQuickPalette();
        else if (optics.openKind) optics.closePopover();
        else if (optics.dismissDockPeek()) return;
        else if (modal.isOpen) { e.preventDefault(); e.stopPropagation(); modal.handleEscape(); }
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
        const t = e.target;
        if (t && !isElInSecondarySurface(t) && t.closest?.('[data-pulse-composer="true"]')) {
          enhancer.cancelAutoSend();
          surface.triggerKeystrokeBeat();
          stage.notifyComposerActivity({ isKeystroke: true });
        }
      }
    };
    const onComposerInput = e => {
      const t = e.target;
      if (!t) return;
      const sc = enhancer.getSideChatScope?.(t);
      if (sc) {
        const sed = enhancer.findSideEditorInScope?.(sc);
        if (sed && (t === sed || sed.contains(t))) {
          const raw = (sed.tagName === 'TEXTAREA' || sed.tagName === 'INPUT') ? (sed.value || '') : (sed.textContent || '');
          enhancer.handleComposerTextForPalette(raw, sed, sc);
          enhancer.handleGrillInput?.(e, sed, sc);
          enhancer.scheduleQuoteSync?.();
        }
        return;
      }
      if (isElInSecondarySurface(t) || !t.closest?.('[data-pulse-composer="true"]')) return;
      const raw = (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT') ? (t.value || '') : (t.textContent || '');
      const m = raw.trim().match(/^\/(compact|plan|review|clear|model|btw)\b/i);
      surface.triggerKeystrokeBeat();
      stage.notifyComposerActivity({ isKeystroke: true, slashCmd: m ? m[1].toLowerCase() : '' });
      enhancer.handleComposerTextForPalette(raw, t);
      enhancer.handleGrillInput?.(e, t, null);
      enhancer.scheduleQuoteSync?.();
    };
    const onComposerPaste = e => {
      const t = e.target;
      if (!t || isElInSecondarySurface(t) || !t.closest?.('[data-pulse-composer="true"]')) return;
      const txt = e.clipboardData?.getData?.('text/plain') || '';
      const hasImg = Array.from(e.clipboardData?.items || []).some(it => String(it?.type || '').startsWith('image/'));
      if (hasImg || txt.length >= 60 || txt.includes('\n')) stage.triggerPasteReact();
    };
    const onGlobalCopy = () => {
      if (!destroyed) stage.triggerCopyReact();
    };
    let lastWheelAt = 0;
    const onGlobalWheel = e => {
      if (destroyed) return;
      const now = performance.now();
      if (now - lastWheelAt < 85) return;
      lastWheelAt = now;
      if (Math.abs(e.deltaY) >= 24) stage.notifyScroll(e.deltaY);
    };
    const BG_SEEN_KEY = 'codex-pulse-bg-alert-seen-v1';
    const FG_WIN_KEY = 'codex-pulse-fg-win-v1';
    const winInstId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    let lastFgBeatAt = 0;
    const beatFocusedWin = (now = Date.now(), force = false) => {
      if (document.hidden || !document.hasFocus()) return;
      if (!force && now - lastFgBeatAt < 2000) return;
      lastFgBeatAt = now;
      try { localStorage.setItem(FG_WIN_KEY, JSON.stringify({ id: winInstId, at: now })); } catch {}
    };
    const clearFocusedWin = () => {
      lastFgBeatAt = 0;
      try {
        const rec = JSON.parse(localStorage.getItem(FG_WIN_KEY) || 'null');
        if (rec && rec.id === winInstId) localStorage.removeItem(FG_WIN_KEY);
      } catch {}
    };
    let lastBlurAt = 0;
    const onWinBlur = () => {
      lastBlurAt = Date.now();
      focused = false;
      statusCard?.hide?.();
      clearFocusedWin();
      syncPlayback();
    };
    const onWinFocus = () => {
      focused = true;
      beatFocusedWin(Date.now(), true);
      syncPlayback();
      if (!destroyed && latestTelemetry) enhancer?.syncSidebarBadges?.(latestTelemetry);
      if (!destroyed && Math.abs((surface.rimDpr || 0) - Math.min(2, window.devicePixelRatio || 1)) >= 0.001) {
        scheduleSync(true);
      }
      if (!destroyed && lastBlurAt > 0 && (Date.now() - lastBlurAt) >= 15000) {
        stage.triggerWelcomeBack();
      }
      lastBlurAt = 0;
    };
    const fgBeatTimer = setInterval(() => { if (!destroyed) beatFocusedWin(); }, 3000);
    beatFocusedWin(Date.now(), true);
    window.addEventListener('pagehide', clearFocusedWin);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('input', onComposerInput, true);
    document.addEventListener('paste', onComposerPaste, true);
    document.addEventListener('copy', onGlobalCopy, true);
    window.addEventListener('wheel', onGlobalWheel, { passive: true });
    window.addEventListener('blur', onWinBlur);
    window.addEventListener('focus', onWinFocus);

    // Event-driven bounded motion tracker (follows same-size panel/composer CSS transitions with zero idle polling)
    let motionRafId = 0;
    let motionUntil = 0;
    let motionLastSig = '';
    let motionLastCompSig = '';
    let motionStableFrames = 0;
    const motionRectSig = () => {
      const q = v => Math.round(v / 2) * 2;
      const rSig = el => {
        if (!el || !el.isConnected) return '';
        const r = el.getBoundingClientRect();
        return `${q(r.left)},${q(r.top)},${q(r.width)},${q(r.height)}`;
      };
      const secs = [];
      for (const sc of hostTags.secondaryComposers) secs.push(rSig(sc));
      const cSig = rSig(composerEl);
      return { sig: `${cSig}|${secs.join(';')}`, cSig };
    };
    const tickMotion = () => {
      motionRafId = 0;
      if (destroyed || document.hidden) return;
      const { sig, cSig } = motionRectSig();
      if (sig !== motionLastSig) {
        motionLastSig = sig;
        motionStableFrames = 0;
        const prevMainPets = document.documentElement.hasAttribute('data-pulse-main-pets');
        const rect = visibleRect(composerEl);
        syncCompanionStage(rect, 'motion');
        if (cSig !== motionLastCompSig) {
          motionLastCompSig = cSig;
          surface.setComposerBounds(isRimBlocked(rect) ? null : rect, composerEl ? cachedCompRad : 22);
          invalidateSheenCache();
        }
        if (prevMainPets !== document.documentElement.hasAttribute('data-pulse-main-pets')) {
          optics.syncTurnProgressCard();
        }
      } else {
        motionStableFrames += 1;
      }
      if (performance.now() < motionUntil && motionStableFrames < 4) motionRafId = requestAnimationFrame(tickMotion);
      else scheduleSync(false);
    };
    const kickMotionTrack = (ms = 420) => {
      if (destroyed || document.hidden) return;
      motionUntil = Math.max(motionUntil, performance.now() + ms);
      motionStableFrames = 0;
      if (!motionRafId) motionRafId = requestAnimationFrame(tickMotion);
    };
    const MOTION_EL_SEL = '[data-app-shell-focus-area],[data-pulse-right-panel],[data-pulse-side-chat],[data-pulse-secondary-composer],[data-summary-panel-variant],[data-thread-summary-card-host],[data-codex-composer-root],[class*="ComposerSurface-"],[data-app-shell-main-surface]';
    const onLayoutTransition = e => {
      if (destroyed) return;
      const t = e?.target;
      if (!t || t.nodeType !== 1 || t.closest?.('#codex-pulse-root')) return;
      if (!t.matches?.(MOTION_EL_SEL) && !t.querySelector?.('[data-pulse-composer="true"],[data-pulse-secondary-composer="1"],[data-pulse-side-chat="1"]')) return;
      kickMotionTrack(460);
    };
    let syncRafId = 0;
    let syncThrottleTimer = 0;
    let lastSyncRunAt = 0;
    const scheduleSync = (immediate = false) => {
      if (destroyed) return;
      const runNow = () => {
        syncRafId = 0;
        if (destroyed) return;
        lastSyncRunAt = performance.now();
        syncLayout();
      };
      if (immediate) {
        clearTimeout(syncThrottleTimer);
        syncThrottleTimer = 0;
        if (!syncRafId) syncRafId = requestAnimationFrame(runNow);
        return;
      }
      const elapsed = performance.now() - lastSyncRunAt;
      if (elapsed >= 120) {
        if (!syncRafId) syncRafId = requestAnimationFrame(runNow);
      } else if (!syncThrottleTimer && !syncRafId) {
        syncThrottleTimer = setTimeout(() => {
          syncThrottleTimer = 0;
          if (!destroyed && !syncRafId) syncRafId = requestAnimationFrame(runNow);
        }, Math.max(16, 120 - elapsed));
      }
    };
    const isSelfMutNode = n => {
      if (!n || n.nodeType !== 1) return false;
      const id = n.id;
      if (id === 'codex-pulse-root' || id === 'codex-pulse-sidebar-entry' || id === 'pulse-inline-optics' || id === 'pulse-side-optics' || id === 'pulse-composer-gitbar' || id === 'pulse-turn-progress' || id === 'codex-pulse-home-studio') return true;
      const cl = n.classList;
      return Boolean(cl && (cl.contains('pulse-sb-badge') || cl.contains('pulse-sb-date') || cl.contains('cp-turn-foot') || cl.contains('pulse-code-bar')));
    };
    // Chromium can suspend animation frames in the background. Only repair a
    // missing composer mount here, leaving ordinary layout work on the frame.
    const repairHiddenComposer = (switching = false) => {
      if (!document.hidden || destroyed) return;
      if (!switching && composerEl?.isConnected && optics.inlineHost?.isConnected && optics.gitBar?.isConnected) return;
      const el = findComposer();
      if (!el) return;
      if (el !== composerEl ||
          (!optics.inlineHost?.isConnected && optics.composerFooter(el)) ||
          (!optics.gitBar?.isConnected && optics.gitBarMount(el))) {
        syncLayout();
      }
    };
    const onBodyMutations = recs => {
      if (destroyed || !recs?.length) return;
      enhancer.syncAssetMenuTarget();
      let needSync = false;
      let needAttachSync = false;
      let attachScopes = null;
      let needPopover = false;
      let needUiThread = false;
      let needSbSync = false;
      const queueAttachScope = el => {
        if (!el || el.nodeType !== 1) return;
        const row = el.matches?.('[data-composer-attachments-row]') ? el : (el.closest?.('[data-composer-attachments-row]') || el);
        if (!attachScopes) attachScopes = new Set();
        attachScopes.add(row);
        needAttachSync = true;
      };
      for (let i = 0; i < recs.length; i++) {
        const m = recs[i];
        const t = m.target;
        // Preloading and retiring wallpaper tracks never change the host layout.
        if (isSelfMutNode(t) || t?.closest?.('#codex-pulse-root, #codex-pulse-backdrop, #pulse-inline-optics, #pulse-side-optics, #pulse-turn-progress, #codex-pulse-home-studio')) continue;
        if (m.type === 'attributes') {
          if (t?.closest?.('[data-composer-attachments-row]')) queueAttachScope(t);
          if (m.attributeName === 'data-history-message-id') {
            tagOneBubble(t.matches(bubbleSel) ? t : t.querySelector(bubbleSel));
            continue;
          }
          if (m.attributeName === 'aria-current') {
            needUiThread = true;
            needSbSync = true;
            const grp = t?.closest?.('.group.relative');
            if (grp) {
              if (t.getAttribute('aria-current') === 'page') {
                grp.setAttribute('data-pulse-nav-active', '1');
                hostTags.navGroups.add(grp);
              } else {
                grp.removeAttribute('data-pulse-nav-active');
                hostTags.navGroups.delete(grp);
              }
            }
          } else if (m.attributeName === 'data-app-action-sidebar-thread-active' || m.attributeName === 'data-app-action-sidebar-thread-selected' || m.attributeName === 'data-sidebar-archive-thread-id' || m.attributeName === 'data-app-action-sidebar-thread-id' || m.attributeName === 'data-app-action-sidebar-project-label') {
            needUiThread = true;
            needSbSync = true;
          } else if (m.attributeName === 'data-sidebar-indicator' || m.attributeName === 'data-app-action-sidebar-project-collapsed' || (m.attributeName === 'aria-expanded' && t?.matches?.('[data-app-action-sidebar-project-row],[data-app-action-sidebar-section-toggle]'))) {
            needSbSync = true;
          } else if (m.attributeName === 'aria-expanded' || m.attributeName === 'data-state' || m.attributeName === 'data-open' || m.attributeName === 'data-popup-open') {
            if (t?.closest?.('[data-app-action-sidebar-thread-row] :is(.ms-2,[data-pulse-sb-slot],[data-sidebar-preview-action],[aria-haspopup])')) {
              needSbSync = true;
              continue;
            }
            if (m.attributeName !== 'data-state') continue;
          } else if (m.attributeName === 'data-tab-id' || m.attributeName === 'aria-selected' || m.attributeName === 'inert' || m.attributeName === 'data-work-side-chat' || m.attributeName === 'data-side-chat') {
            syncHostStyleAnchors(composerEl);
          }
          if (t?.closest?.('aside:is(.app-shell-left-panel, .left-nav, [data-pulse-left-nav="1"])') && m.attributeName !== 'aria-current') continue;
          if (t?.matches?.('[data-radix-popper-content-wrapper], [role="menu"], [role="dialog"], [role="listbox"], [data-floating-ui-portal], [data-app-shell-focus-area="right-panel"], [role="tabpanel"][data-app-shell-tab-panel-controller="right"]')) needPopover = true;
          needSync = true;
        } else if (m.type === 'childList') {
          let onlySelf = true;
          if (t?.closest?.('[data-above-composer-portal]')) needPopover = true;
          const popSel = '[data-radix-popper-content-wrapper], [data-floating-ui-portal], [role="menu"], [role="dialog"], [role="listbox"], [data-side-chat]';
          for (const n of m.addedNodes) {
            if (!isSelfMutNode(n)) {
              onlySelf = false;
              if (n.nodeType === 1) {
                if (n.matches?.(popSel) || n.querySelector?.(popSel)) needPopover = true;
                if (n.matches(bubbleSel)) watchBubble(n);
                else if (n.childElementCount) n.querySelectorAll(bubbleSel).forEach(watchBubble);
                if (t?.closest?.('[data-composer-attachments-row]')) queueAttachScope(t);
                else if (n.matches?.('[data-composer-attachments-row]') || n.querySelector?.('[data-composer-attachments-row]')) queueAttachScope(n);
              }
            }
          }
          for (const n of m.removedNodes) {
            if (!isSelfMutNode(n)) {
              onlySelf = false;
              if (n.nodeType === 1) {
                if (n.matches?.(popSel) || n.querySelector?.(popSel)) needPopover = true;
                if (t?.closest?.('[data-composer-attachments-row]') || n.matches?.('[data-composer-attachments-row]')) needAttachSync = true;
              }
            }
          }
          if (!onlySelf) {
            if (t?.closest?.('[data-app-action-sidebar-thread-row] :is(.ms-2,[data-pulse-sb-slot],[data-sidebar-preview-action])')) {
              needSbSync = true;
            } else {
              needSync = true;
              if (t?.closest?.('aside,[data-app-action-sidebar-thread-row]') || t?.tagName === 'ASIDE') { needUiThread = true; needSbSync = true; }
            }
          }
        }
      }
      if (attachScopes) {
        for (const sc of attachScopes) enhancer.tagComposerThumbsInScope?.(sc);
      }
      if (needUiThread || (needSync && (lastSentUiThreadSig === 'new' || document.querySelector('[class*="Greeting-"]')))) scheduleUiThreadSync();
      if (needSbSync) { syncKeyHints(); enhancer.invalidateSidebarBadges?.(); enhancer.syncSidebarBadges(latestTelemetry); }
      if (needUiThread || needSync) repairHiddenComposer(needUiThread);
      if (needPopover || needAttachSync) {
        if (needPopover) { stage?.refreshNativePopovers?.(performance.now(), true); kickMotionTrack(420); }
        scheduleSync(true);
      }
      else if (needSync) scheduleSync(false);
    };
    let scrollRafId = 0;
    const onAnyScroll = e => {
      if (destroyed) return;
      statusCard?.hide?.();
      invalidateSheenCache();
      const t = e?.target;
      if (t && t.nodeType === 1 && t.closest?.('aside')) return;
      if (scrollRafId) return;
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = 0;
        if (destroyed) return;
        optics?.positionPopover?.();
        optics?.positionFloatingBar?.();
        if (diffHeaders.length || hasDiffActions) syncCompanionStage(visibleRect(composerEl), 'scroll');
        stage?.refreshNativePopovers?.(performance.now());
        enhancer?.syncTurnFooters?.(latestTelemetry);
      });
    };
    let lastWatchVw = window.innerWidth || 0;
    let lastWatchVh = window.innerHeight || 0;
    const onWinResize = () => {
      lastWatchVw = window.innerWidth || 0;
      lastWatchVh = window.innerHeight || 0;
      invalidateSheenCache();
      modal?.syncHostEntries?.();
      optics?.syncInlineFit?.();
      optics?.scheduleInlineFit?.();
      scheduleSync(true);
    };
    const onVisResizeSync = () => {
      focused = document.hasFocus();
      if (document.hidden || !focused) clearFocusedWin();
      else beatFocusedWin(Date.now(), true);
      syncPlayback();
      if (destroyed) return;
      if (document.hidden) return repairHiddenComposer(true);
      scheduleSync(true);
      if (latestTelemetry) enhancer?.syncSidebarBadges?.(latestTelemetry);
      if ((window.innerWidth || 0) !== lastWatchVw || (window.innerHeight || 0) !== lastWatchVh) {
        onWinResize();
      } else {
        modal?.syncHostEntries?.();
        optics?.syncInlineFit?.();
      }
    };
    let bootFitTimer1 = setTimeout(() => {
      bootFitTimer1 = 0;
      if (!destroyed && ((window.innerWidth || 0) !== lastWatchVw || (window.innerHeight || 0) !== lastWatchVh)) onWinResize();
    }, 150);
    let bootFitTimer2 = setTimeout(() => {
      bootFitTimer2 = 0;
      if (!destroyed && ((window.innerWidth || 0) !== lastWatchVw || (window.innerHeight || 0) !== lastWatchVh)) onWinResize();
    }, 450);
    let syncTimer1 = 0;
    let syncTimer2 = 0;
    const onHostClickSync = e => {
      if (destroyed) return;
      const t = e?.target;
      if (!t || t === host || t.closest?.('#codex-pulse-root')) return;
      if (t.closest?.('[data-pcb="copy"]')) stage.triggerCopyReact();
      else if (t.closest?.('[data-pulse-composer="true"] button:is([aria-label="发送"],[aria-label="Send"],[aria-label="Send message"]), [data-pulse-composer="true"] button.bg-composer-primary')) {
        watchFirstSend(e);
        surface.triggerSendPulse();
        stage.triggerSendBoost();
      }
      if (!t.closest?.('button,a,[role="button"],[role="tab"],[role="menuitem"],[role="option"],summary,input,[data-interactive-row-button],aside')) return;
      if (t.closest?.('aside')) {
        staleBeforeSend = '';
        scheduleUiThreadSync();
        clearTimeout(uiClickTimer);
        uiClickTimer = setTimeout(() => { if (!destroyed) syncActiveUiThread(false); }, 80);
      }
      if (t.closest?.('[data-thread-summary-panel-toggle],[data-app-shell-workspace-layout-toggle],[data-app-shell-tab-controller],[role="tab"],[aria-expanded]')) {
        kickMotionTrack(460);
        scheduleSync(true);
      } else {
        scheduleSync(false);
      }
      clearTimeout(syncTimer1);
      clearTimeout(syncTimer2);
      syncTimer1 = setTimeout(() => { if (!destroyed) scheduleSync(false); }, 300);
    };
    const roTargets = new Set();
    let layoutRo = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
      if (destroyed) return;
      invalidateSheenCache();
      modal?.syncHostEntries?.();
      optics?.syncInlineFit?.();
      optics?.syncSideFit?.();
      const compResized = Boolean(entries?.some?.(en => en.target === composerEl || hostTags.secondaryComposers.has(en.target)));
      scheduleSync(compResized);
    }) : null;
    function syncResizeObservers() {
      if (!layoutRo || destroyed) return;
      const footerRow = composerEl?.isConnected
        ? optics.composerFooter(composerEl)
        : null;
      const next = new Set([
        optics.getThreadPaneElement?.(),
        hostTags.chatPort, hostTags.fadePad, fadeQuestion,
        document.getElementById('pulse-turn-progress'),
        document.querySelector('.rounded-s-xl-base.bg-surface'),
        document.querySelector('main'),
        document.querySelector('aside.left-nav, aside.app-shell-left-panel, [data-pulse-left-nav="1"]'),
        composerEl?.closest?.('.workspace-wrap'),
        composerEl?.closest('[data-codex-composer-root]'),
        composerEl?.closest('[data-codex-composer-root]')?.querySelector('[data-above-composer-portal] :is(.w-fit,[role="status"],[role="timer"])'),
        document.querySelector('#chat-thread,[data-rail-chat-transcript="true"],[data-thread-find-target="conversation"]'),
        composerEl?.isConnected ? composerEl : null,
        footerRow,
        optics.sideCompEl?.isConnected ? optics.sideCompEl : null,
        optics.sideHost?.isConnected ? optics.sideHost.parentElement : null,
        ...hostTags.secondaryComposers, ...hostTags.sideFooters,
        ...document.querySelectorAll('[data-pulse-right-panel="1"], [data-pulse-side-chat="1"]')
      ].filter(Boolean));
      for (const el of [...roTargets]) {
        if (!next.has(el) || !el.isConnected) { try { layoutRo.unobserve(el); } catch {} roTargets.delete(el); }
      }
      for (const el of next) {
        if (!roTargets.has(el)) { try { layoutRo.observe(el); roTargets.add(el); } catch {} }
      }
    }
    const mo = new MutationObserver(onBodyMutations);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'inert', 'aria-pressed', 'aria-current', 'aria-hidden', 'aria-selected', 'aria-expanded', 'data-state', 'data-open', 'data-popup-open', 'data-tab-id', 'data-work-side-chat', 'data-side-chat', 'data-history-message-id', 'data-turn-id', 'data-response-id', 'data-message-id', 'data-turn-index', 'data-virtualized-turn', 'data-app-action-sidebar-thread-active', 'data-app-action-sidebar-thread-selected', 'data-sidebar-archive-thread-id', 'data-app-action-sidebar-thread-id', 'data-app-action-sidebar-project-label', 'data-app-action-sidebar-project-collapsed', 'data-sidebar-indicator'] });
    document.querySelectorAll(bubbleSel).forEach(watchBubble);
    document.addEventListener('keydown', watchFirstSend, true);
    document.addEventListener('click', onHostClickSync, true);
    document.addEventListener('transitionrun', onLayoutTransition, true);
    document.addEventListener('transitionstart', onLayoutTransition, true);
    document.addEventListener('transitionend', onLayoutTransition, true);
    window.addEventListener('resize', onWinResize, { passive: true });
    window.visualViewport?.addEventListener('resize', onWinResize, { passive: true });
    document.addEventListener('visibilitychange', onVisResizeSync);
    window.addEventListener('scroll', onAnyScroll, { passive: true, capture: true });

    let prevTelemetryPhase = 'idle';
    let prevTelemetryStatus = 'idle';
    let prevTelemetryThreadSig = '';
    let prevLockedSig = '';
    let turnActiveSinceMs = 0;
    let quotaAlertDay = '';
    const lastAlertAt = new Map();
    const bgSessionStates = new Map();
    let bgStateHydrated = false;
    const seenAlertKeys = new Map();

    const isWindowUnfocused = () => Boolean(document.hidden || !document.hasFocus());
    const hasOtherFocusedWindow = (now = Date.now()) => {
      try {
        const rec = JSON.parse(localStorage.getItem(FG_WIN_KEY) || 'null');
        return Boolean(rec && rec.id && rec.id !== winInstId && Number.isFinite(rec.at) && (now - rec.at) >= -2000 && (now - rec.at) < 8500);
      } catch {
        return false;
      }
    };
    const claimSeenAlertKey = (key, now = Date.now()) => {
      if (!key) return true;
      const cutoff = now - 86400000;
      const map = new Map();
      try {
        const raw = JSON.parse(localStorage.getItem(BG_SEEN_KEY) || '[]');
        if (Array.isArray(raw)) {
          for (const pair of raw) {
            if (Array.isArray(pair) && typeof pair[0] === 'string' && Number.isFinite(pair[1]) && pair[1] >= cutoff) {
              map.set(pair[0], pair[1]);
            }
          }
        }
      } catch {}
      for (const [k, ts] of seenAlertKeys) {
        if (ts >= cutoff) map.set(k, ts);
        else seenAlertKeys.delete(k);
      }
      if (map.has(key)) {
        seenAlertKeys.set(key, map.get(key));
        return false;
      }
      map.set(key, now);
      seenAlertKeys.set(key, now);
      while (map.size > 48) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
      }
      try { localStorage.setItem(BG_SEEN_KEY, JSON.stringify([...map.entries()])); } catch {}
      return true;
    };
    function emitBackgroundAlert({ kind, level = 'info', title, body, force = false, eventKey = '' }) {
      const wantDesktop = prefs.notifyDesktop !== false;
      const wantSound = prefs.notifySound !== false;
      if (!wantDesktop && !wantSound) return false;
      if (!force && !isWindowUnfocused()) return false;
      const now = Date.now();
      if (!force && hasOtherFocusedWindow(now)) return false;
      if (!force && now - (lastAlertAt.get(kind) || 0) < 15000) return false;
      if (eventKey && !claimSeenAlertKey(eventKey, now)) return false;
      lastAlertAt.set(kind, now);
      if (wantDesktop) {
        sendHostCommand({ type: 'notify', level, title, body });
      }
      if (wantSound) {
        playSoftChime(level === 'warning' ? 'warning' : 'done');
      }
      return true;
    }

    window.__codexPulseUpdate = function (snapshot) {
      if (!snapshot || typeof snapshot !== 'object') return;
      if (snapshot.uiSelection !== undefined && lastSentUiThreadSig !== 'new' && visibleGreeting()) syncActiveUiThread();
      const expected = lastSentUiThreadSig === 'new' ? 'new:' + uiProject : lastSentUiThreadId;
      if (expected && typeof snapshot.uiSelection === 'string' && expected !== snapshot.uiSelection) return;
      if (lastSentUiThreadSig === 'new' && snapshot.uiSelection === undefined && visibleGreeting() && !snapshot.session?.isNewChat) return;
      beatFocusedWin();
      const sPre = snapshot.session || {};
      const curThreadSig = sPre.isNewChat ? '__new__' : String(sPre.threadId || '');
      const curLockedSig = String(snapshot.lockedThreadId || '');
      const threadSwitched = Boolean(prevTelemetryThreadSig && curThreadSig && curThreadSig !== prevTelemetryThreadSig);
      const lockSwitched = curLockedSig !== prevLockedSig;
      if (snapshot._delta && latestTelemetry) {
        if (snapshot.trend === undefined && latestTelemetry.trend) snapshot.trend = latestTelemetry.trend;
        if (!threadSwitched && snapshot.requests === undefined && latestTelemetry.requests) snapshot.requests = latestTelemetry.requests;
        if (snapshot.subagents === undefined && latestTelemetry.subagents && !threadSwitched && !lockSwitched && !sPre.isNewChat) {
          const prevSubParent = String(latestTelemetry.subagents.parentThreadId || '');
          const prevSubLock = String(latestTelemetry.subagents.lockedSubagentId || '');
          if (!prevSubParent || !sPre.threadId || prevSubParent === sPre.threadId || prevSubLock === sPre.threadId) {
            snapshot.subagents = latestTelemetry.subagents;
          }
        }
        if (snapshot.uiContext === null) {
          delete snapshot.uiContext;
        } else if (snapshot.uiContext === undefined && curLockedSig && !lockSwitched && latestTelemetry.uiContext) {
          const prevUi = latestTelemetry.uiContext;
          const prevUiTid = prevUi.isNewChat ? '' : String(prevUi.threadId || '');
          if (!lastSentUiThreadSig || (prevUi.isNewChat && lastSentUiThreadSig === 'new') || (prevUiTid && prevUiTid === lastSentUiThreadId)) {
            snapshot.uiContext = prevUi;
          }
        }
        if (!threadSwitched && snapshot.tools === undefined && latestTelemetry.tools) {
          snapshot.tools = latestTelemetry.tools;
        } else if (!threadSwitched && snapshot.tools?._lite && latestTelemetry.tools) {
          snapshot.tools = (threadSwitched || lockSwitched)
            ? { byName: [], hotspots: { errors: [], slow: [] }, ...snapshot.tools, _lite: undefined }
            : { ...latestTelemetry.tools, ...snapshot.tools, _lite: undefined };
        }
        if (snapshot.sessionsList === undefined && latestTelemetry.sessionsList) {
          snapshot.sessionsList = latestTelemetry.sessionsList;
        } else if (snapshot._sessionsLite && Array.isArray(snapshot.sessionsList) && Array.isArray(latestTelemetry.sessionsList)) {
          const prevMap = new Map(latestTelemetry.sessionsList.map(it => [it?.threadId, it]));
          snapshot.sessionsList = snapshot.sessionsList.map(it => {
            const prev = it?.threadId ? prevMap.get(it.threadId) : null;
            if (!prev) return it;
            const merged = { ...prev, ...it };
            if (!('failureDetail' in it) && it.status !== 'error') merged.failureDetail = null;
            if (!('hasError' in it)) merged.hasError = it.status === 'error';
            if (!('isStopped' in it)) merged.isStopped = it.status === 'stopped';
            return merged;
          });
        }
        if (snapshot.sessionUpdatedAt === undefined && latestTelemetry.sessionUpdatedAt) {
          snapshot.sessionUpdatedAt = latestTelemetry.sessionUpdatedAt;
        } else if (snapshot._updatedAtDelta && snapshot.sessionUpdatedAt && typeof snapshot.sessionUpdatedAt === 'object') {
          const mergedUpd = { ...(latestTelemetry.sessionUpdatedAt || {}) };
          for (const [k, v] of Object.entries(snapshot.sessionUpdatedAt)) {
            if (v == null) delete mergedUpd[k];
            else if (Number.isFinite(v) && v > 0) mergedUpd[k] = v;
          }
          snapshot.sessionUpdatedAt = mergedUpd;
        }
      }
      if (sPre.isNewChat) {
        snapshot = { ...snapshot, tools:{ totalCalls:0,errorCalls:0,recent:[],byName:[],byAction:[] }, requests:[] };
      }
      latestTelemetry = snapshot;
      lastSnapshotAt = Date.now();
      const s = snapshot.session || {};
      const phase = s.activePhase || 'idle';
      const isActive = ['thinking', 'tool', 'generating'].includes(phase);
      const curStatus = s.status || (phase === 'completed' ? 'completed' : isActive ? 'running' : 'idle');
      const isStatsLockedAway = Boolean(curLockedSig && (snapshot.uiContext || !lastSentUiThreadId || curLockedSig !== lastSentUiThreadId));
      if (threadSwitched || lockSwitched) {
        statusCard?.hide?.();
        if (threadSwitched) enhancer.cancelPendingPaste?.('session-switch');
        prevTelemetryPhase = phase;
        prevTelemetryStatus = curStatus;
        turnActiveSinceMs = isActive ? (Number(s.turnStartedAt || s.activeTurnStartedAt) || Date.now()) : 0;
      } else if (isActive && !turnActiveSinceMs) {
        turnActiveSinceMs = Number(s.turnStartedAt || s.activeTurnStartedAt) || Date.now();
      } else if (!isActive && curStatus !== 'completed' && phase !== 'completed') {
        turnActiveSinceMs = 0;
      }
      prevTelemetryThreadSig = curThreadSig;
      prevLockedSig = curLockedSig;

      // 1. Current foreground long-task completion (>= 8s) notification (excludes stopped, error, tool retry, and stats-locked sessions)
      const wasActiveFg = ['running', 'waiting'].includes(prevTelemetryStatus) || ['thinking', 'tool', 'generating'].includes(prevTelemetryPhase);
      const isExplicitCompletedFg = !s.isStopped && !s.hasError && curStatus !== 'stopped' && curStatus !== 'error'
        && curStatus !== 'running' && curStatus !== 'waiting' && (curStatus === 'completed' || phase === 'completed');
      if (!threadSwitched && !lockSwitched && !isStatsLockedAway && !s.isNewChat && wasActiveFg && isExplicitCompletedFg) {
        const started = Number(s.turnStartedAt || s.activeTurnStartedAt) || turnActiveSinceMs;
        const doneAt = Number(s.completedAt || 0);
        const elapsedMs = (started > 0 && doneAt >= started)
          ? (doneAt - started)
          : (started ? Math.max(0, Date.now() - started) : Number(s.durationMs || 0));
        turnActiveSinceMs = 0;
        if (elapsedMs >= 8000) {
          const sec = Math.max(8, Math.round(elapsedMs / 1000));
          const fgDoneTs = Number(s.completedAt || s.statusUpdatedAt || 0);
          emitBackgroundAlert({
            kind: 'turn-complete',
            level: 'info',
            title: 'Codex 任务已完成',
            body: `当前任务耗时 ${sec}s 已输出完毕，可切回查看结果。`,
            eventKey: `fgd:${s.threadId || 'cur'}:${fgDoneTs || Math.floor(Date.now() / 15000)}`
          });
        }
      }
      prevTelemetryPhase = phase;
      prevTelemetryStatus = curStatus;

      // 2. Cross-session parallel alerts: ONLY on live transition into waiting or explicit current-turn error (privacy-safe, cross-window & remount deduped)
      if (Array.isArray(snapshot.sessionsList)) {
        const visibleUi = snapshot.uiContext || null;
        const curUiId = String(lastSentUiThreadId || '');
        const visibleMainId = visibleUi
          ? (visibleUi.isNewChat ? '' : String(visibleUi.threadId || ''))
          : (curUiId || (curLockedSig && snapshot.subagents?.lockedSubagentId !== curLockedSig ? '' : String(snapshot.subagents?.parentThreadId || s.threadId || '')));
        const seenBgTids = new Set();
        const isForegroundSession = tid => visibleUi
          ? Boolean(visibleMainId && tid === visibleMainId)
          : Boolean((visibleMainId && tid === visibleMainId) || (curUiId && tid === curUiId));
        const notifyParallel = ({ kind, eventKey, level, icon, tone, title, body, toastText, item, duration = 4800 }) => {
          const wantPopup = prefs.notifyDesktop !== false;
          const wantSound = prefs.notifySound !== false;
          if (!wantPopup && !wantSound) return false;
          const now = Date.now();
          if (now - (lastAlertAt.get(kind) || 0) < 15000) return false;
          const unfocused = isWindowUnfocused();
          if (unfocused && hasOtherFocusedWindow(now)) return false;
          if (eventKey && !claimSeenAlertKey(eventKey, now)) return false;
          lastAlertAt.set(kind, now);
          if (unfocused) {
            if (wantPopup) sendHostCommand({ type: 'notify', level, title, body });
            if (wantSound) playSoftChime(level === 'warning' ? 'warning' : 'done');
          } else {
            if (wantPopup) {
              showToast({
                icon, tone, text: toastText, duration,
                silent: true,
                actionLabel: '切过去',
                onAction: () => jumpToSession(item)
              });
            }
            if (wantSound) playSoftChime(level === 'warning' ? 'warning' : 'done');
          }
          return true;
        };
        for (const it of snapshot.sessionsList) {
          const tid = String(it?.threadId || '').trim();
          if (!tid || !isSafeSessionId(tid)) continue;
          seenBgTids.add(tid);
          const prev = bgSessionStates.get(tid);
          const st = String(it.status || 'idle');
          const waiting = Boolean(it.waitingForInput || st === 'waiting');
          const isExplicitErr = st === 'error' && !it.isStopped;
          const waitTs = Number(it.statusUpdatedAt || it.lastExecEventAt || it.updatedAt || it.turnStartedAt || it.activeTurnStartedAt || 0);
          const errTs = Number(it.failedAt || it.failureDetail?.eventAt || it.statusUpdatedAt || it.lastExecEventAt || it.turnStartedAt || 0);
          const curEvTs = isExplicitErr ? errTs : (waiting ? waitTs : Number(it.statusUpdatedAt || it.lastExecEventAt || it.updatedAt || 0));
          bgSessionStates.set(tid, { status: st, waitingForInput: waiting, eventTs: curEvTs });
          if (!bgStateHydrated || isForegroundSession(tid) || !prev) continue;
          if (waiting && !prev.waitingForInput && prev.status !== 'waiting') {
            if (waitTs > 0 && prev.eventTs > 0 && waitTs < prev.eventTs) continue;
            notifyParallel({
              kind: `bg-wait:${tid}`,
              eventKey: waitTs > 0 ? `w:${tid}:${waitTs}` : '',
              level: 'warning',
              icon: 'bell',
              tone: 'warn',
              title: '后台会话等待确认',
              body: '有其他会话等待确认，可切过去处理。',
              toastText: '后台会话等待确认',
              item: it,
              duration: 6000
            });
          } else if (isExplicitErr && prev.status !== 'error' && (prev.status === 'running' || prev.status === 'waiting')) {
            if (errTs > 0 && prev.eventTs > 0 && errTs < prev.eventTs) continue;
            notifyParallel({
              kind: `bg-err:${tid}`,
              eventKey: errTs > 0 ? `e:${tid}:${errTs}` : '',
              level: 'warning',
              icon: 'alert',
              tone: 'warn',
              title: '后台会话执行失败',
              body: '有其他会话本轮执行失败，可切过去查看。',
              toastText: '后台会话执行失败',
              item: it,
              duration: 5400
            });
          }
        }
        if (bgSessionStates.size > 160) {
          for (const k of bgSessionStates.keys()) { if (!seenBgTids.has(k)) bgSessionStates.delete(k); }
        }
        bgStateHydrated = true;
      }

      // 3. Long-window quota low-waterline warning (once per local calendar day)
      const qWarn = Number(prefs.quotaWarnPct || 0);
      if (qWarn > 0) {
        const nowQ = Date.now();
        const ww = snapshot.quota?.windows?.find(w => w.minutes && w.minutes > 360 && !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > nowQ)) || null;
        if (ww && Number.isFinite(ww.usedPercent)) {
          const rem = Math.max(0, Math.min(100, 100 - ww.usedPercent));
          const todayKey = localDateStr();
          if (rem <= qWarn && quotaAlertDay !== todayKey) {
            quotaAlertDay = todayKey;
            const wLbl = window.__CodexPulseOptics?.describeWindowMeta?.(ww)?.fullLabel || ww.label || '周期配额';
            emitBackgroundAlert({
              kind: 'quota-low',
              level: 'warning',
              title: `Codex ${ww.shortTag || '周期'}配额低水位预警`,
              body: `${wLbl}剩余 ${Math.round(rem)}%，已低于 ${qWarn}% 警戒线，注意控制节奏。`,
              eventKey: `quota:${todayKey}`
            });
          }
        }
      }

      // 4. Codex upgrade settled self-audit (6-anchor check)
      if (snapshot.host?.codexVersion) {
        scheduleUpgradeHealthAudit(snapshot.host.codexVersion);
      }

      // 5. Cache-drop guard (excludes Turn 1 and post-/compact natural rebuild; once per session)
      if (prefs.cacheDropGuard && !isActive && Array.isArray(s.completedTurns) && s.completedTurns.length >= 2) {
        const tid = String(s.threadId || 'default');
        if (!cacheDropAlertedThreads.has(tid)) {
          const prevT = s.completedTurns[s.completedTurns.length - 2];
          const curT = s.completedTurns[s.completedTurns.length - 1];
          const th = Array.isArray(s.turnHistory) ? s.turnHistory : [];
          const recentCompacted = th.slice(-2).some(x => Boolean(x?.compacted));
          if (!recentCompacted && Number(prevT?.cacheRate || 0) >= 70 && Number(curT?.cacheRate || 0) < 45 && Number(curT?.tokens || 0) >= 15000) {
            cacheDropAlertedThreads.add(tid);
            showToast({
              icon: 'alert',
              tone: 'warn',
              text: `前缀缓存命中骤降至 ${Math.round(curT.cacheRate)}%（上轮 ${Math.round(prevT.cacheRate)}%），可在概览查看逐轮剖析`,
              duration: 4200
            });
          }
        }
      }

      surface.setBusy(isActive, s.speed || 0);
      enhancer.syncSessionDraft('', false, snapshot);
      enhancer.notifyTelemetryPhase(phase, snapshot);
      syncGrillTitles(snapshot);
      enhancer.syncSidebarBadges(snapshot);
      enhancer.syncTurnFooters(snapshot);
      const sMainTid = snapshot.session?.threadId || '';
      if (snapshot.sideSession !== undefined) {
        const ss = snapshot.sideSession;
        if (ss === null || !lastSentSideTid || lastSentSideTid === sMainTid) {
          lastSideSnap = null;
        } else if (ss.threadId === lastSentSideTid) {
          lastSideSnap = ss;
        }
      } else if (lastSideSnap && (lastSideSnap.threadId !== lastSentSideTid || lastSideSnap.threadId === sMainTid)) {
        lastSideSnap = null;
      }
      optics.updateSideTelemetry(lastSideSnap, lastSentSideTid, sMainTid, false);
      stage.setSideTelemetry(lastSideSnap);
      optics.updateTelemetry(snapshot, prefs.unit, prefs.currency);
      syncTopBannerClearance();
      syncProgression(snapshot, true);
      stage.applyTelemetry(snapshot);
      modal.setTelemetry(snapshot.fixedStats ? { ...snapshot, lockedThreadId:snapshot.fixedStats.threadId } : snapshot);
    };

    window.__codexPulseEvent = function (evt) {
      if (!evt || typeof evt !== 'object') return;
      if (evt.type === 'windowVisibility') return windowVisibility(evt.windows);
      if (evt.type === 'searchResult') {
        enhancer.receiveSearchResult(evt);
      } else if (evt.type === 'shortcutResult') {
        enhancer.receiveShortcutResult?.(evt);
      } else if (evt.type === 'gitDiff') {
        optics.receiveGitDiff(evt);
      } else if (evt.type === 'fileDiff') {
        optics.receiveFileDiff?.(evt);
      } else if (evt.type === 'exportSaved') {
        if (evt.ok && evt.path) {
          showToast({
            icon: 'download',
            tone: 'ok',
            text: `已保存 ${evt.fileName || '导出文件'}（文档\\CodexPulse\\exports）`,
            duration: 5600,
            actionLabel: '打开位置',
            onAction: () => sendHostCommand({ type: 'revealExportFile', path: evt.path })
          });
        } else {
          showToast({ icon: 'alert', tone: 'warn', text: `导出保存失败：${window.__CodexPulseOptics.readFailure(evt.error, '请检查保存目录是否可写')}`, duration: 3600 });
        }
      } else if (evt.type === 'hostPrefs' && evt.data && typeof evt.data === 'object') {
        hostPrefsSynced = true;
        const remoteTs = Number(evt.data.updatedAt) || 0;
        if (evt.data.bookmarks) enhancer.mergeBookmarkStore(evt.data.bookmarks);
        if (evt.data.prefs && typeof evt.data.prefs === 'object') {
          if (!hadLocalPrefsAtBoot || remoteTs > localPrefsUpdatedAt) {
            prefs = sanitizePrefs(evt.data.prefs);
            localPrefsUpdatedAt = remoteTs || Date.now();
            hasLocalPrefs = true;
            hadLocalPrefsAtBoot = true;
            try {
              localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
              localStorage.setItem(PREF_TS_KEY, String(localPrefsUpdatedAt));
            } catch {}
            applyAll();
            surface.reconcileWallVersion();
            restoreSelectedWall();
            if (latestTelemetry) syncProgression(latestTelemetry, false);
            if (modal?.isOpen) modal.render();
          } else if (hadLocalPrefsAtBoot && localPrefsUpdatedAt > remoteTs) {
            scheduleHostPrefsMirror();
          }
        } else if (evt.data.empty) {
          if (hadLocalPrefsAtBoot) scheduleHostPrefsMirror();
          else if (latestTelemetry) syncProgression(latestTelemetry, false);
        }
      } else if (evt.type === 'hostWallpapersMeta') {
        wallIndexReady = true;
        hostWallSlots = Array.isArray(evt.slots) ? evt.slots : [];
        surface.reconcileWallVersion();
        if (wallBootTimer) restoreSelectedWall();
        void surface.refreshWallpaperSlots().then(local => {
          if (destroyed) return;
          const have = new Set((local || []).map(x => x.slot));
          for (const s of hostWallSlots) {
            if (!have.has(s.slot)) requestMirror(s);
          }
          if (modal?.isOpen && modal.activeNav === 'atelier') modal.render();
        });
      } else if (evt.type === 'wallSyncFailed') {
        showToast({ tone: 'warn', text: '壁纸已保存在当前窗口，备份同步失败，请保留原文件' });
      } else if (evt.type === 'hostWallpaperSlot') {
        const meta = hostWallSlots.find(s => s.slot === evt.slot);
        if (!evt.backupVersion) pendingWalls.delete(evt.slot);
        if (evt.backupVersion) {
          const req = restoreRequest;
          if (!req || evt.reqId !== req.reqId || evt.slot !== req.slot || evt.backupVersion !== req.backupVersion) return;
          restoreRequest = null;
          const rec = { ...evt, slot: req.target, manual: true, version: wallVersion() };
          const ok = meta?.backupVersion === evt.backupVersion && !hostWallSlots.some(s => s.slot === req.target && !s.backupOnly);
          void (ok ? surface.importHostWallpaperSlot(rec) : Promise.resolve(null)).then(res => {
            if (res?.ok) {
              prefs.wallVersions = { ...prefs.wallVersions, [rec.slot]: rec.version };
              savePrefs();
              sendHostCommand({ type: 'saveWallpaperSlot', onlyIfEmpty: true, slot: rec.slot, version: rec.version, name: rec.name, mime: rec.mime, thumb: rec.thumb, dataUrl: rec.dataUrl });
            }
            modal.wallNotice = res?.ok ? `旧备份已复制到空槽，当前壁纸未切换` : '找回失败，请检查备份和空槽后重试';
            if (modal.isOpen) modal.render();
          });
        } else if ((!meta && !wallIndexReady) || (meta && canMirror(meta) && (!meta.version || meta.version === evt.version))) {
          void surface.importHostWallpaperSlot(evt).then(() => {
            if (modal?.isOpen && modal.activeNav === 'atelier') modal.render();
          });
        }
      }
    };

    window.__codexPulseRefresh = () => applyAll();

    window.__codexPulseApi = {
      canPaste: reqId => enhancer.canPaste(reqId),
      openModal: (tab = 'pulse') => { stage.hideBubble(); modal.open(tab); syncLayout(); },
      closeModal: () => { modal.close(); syncLayout(); },
      setTheme: id => { modal?.absorbLivePatch?.(); prefs = sanitizePrefs({ ...prefs, theme: id, autoTheme: false, accent: 'auto', rimTone: 'auto' }); savePrefs(); applyAll(); if (modal.isOpen && (modal.activeNav === 'companions' || modal.activeNav === 'atelier')) modal.render(); },
      setAutoTheme: (on, darkTheme) => { prefs = sanitizePrefs({ ...prefs, autoTheme: Boolean(on), ...(darkTheme ? { darkTheme } : {}) }); savePrefs(); applyAll(); },
      setSystemLightForTest: isLight => surface.setSystemLightForTest(isLight),
      setWalkMode: on => { prefs = sanitizePrefs({ ...prefs, walkMode: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'companions') modal.render(); },
      setTerminalHud: on => { prefs = sanitizePrefs({ ...prefs, terminalHud: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'companions') modal.render(); },
      setAccessory: acc => {
        const nextOutfits = {};
        const def = ACCESSORIES[acc];
        for (const fid of COMPANION_ORDER) {
          const cur = resolveOutfit(prefs.petOutfits, fid, prefs.accessory);
          if (!def || acc === 'none') nextOutfits[fid] = { head: 'none', neck: 'none' };
          else if (def.slot === 'neck') nextOutfits[fid] = { ...cur, neck: acc };
          else nextOutfits[fid] = { ...cur, head: acc };
        }
        prefs = sanitizePrefs({ ...prefs, accessory: def ? acc : 'none', petOutfits: nextOutfits });
        savePrefs(); applyAll();
        if (modal.isOpen && modal.activeNav === 'companions') modal.render();
      },
      setOutfitSlot: (formId, slot, accId) => {
        const fid = COMPANIONS[formId] ? formId : (prefs.companions?.[0] || 'terminal');
        const nextOutfits = { ...(prefs.petOutfits || {}) };
        const cur = resolveOutfit(nextOutfits, fid, prefs.accessory);
        const val = (accId === 'none' || ACCESSORIES[accId]?.slot === slot) ? accId : 'none';
        nextOutfits[fid] = { ...cur, [slot]: val };
        prefs = sanitizePrefs({ ...prefs, accessory: val !== 'none' ? val : (nextOutfits[fid].head !== 'none' ? nextOutfits[fid].head : nextOutfits[fid].neck), petOutfits: nextOutfits });
        savePrefs(); applyAll();
        if (modal.isOpen && modal.activeNav === 'companions') modal.render();
      },
      setPetTitle: titleId => {
        prefs = sanitizePrefs({ ...prefs, petTitle: String(titleId || '') });
        savePrefs(); applyAll();
        if (modal.isOpen && modal.activeNav === 'companions') modal.render();
      },
      getProgression: () => evaluateProgression ? evaluateProgression(latestTelemetry, prefs) : null,
      startPomodoro: (min = 25, kind = 'focus') => stage.startPomodoro(min, kind),
      stopPomodoro: () => stage.stopPomodoro(true),
      triggerDoubleClickTest: id => { const a = stage.actors.get(id) || [...stage.actors.values()][0]; return stage.triggerDoubleClick(a); },
      triggerBondTest: () => stage.triggerBondEncounter(),
      setCompanions: list => { prefs = sanitizePrefs({ ...prefs, companions: list, showCompanions: true }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'companions') modal.render(); },
      toggleCompanions: () => { prefs = sanitizePrefs({ ...prefs, showCompanions: !prefs.showCompanions }); savePrefs(); applyAll(); return prefs.showCompanions; },
      setBarMode: m => { prefs = sanitizePrefs({ ...prefs, barMode: m }); savePrefs(); applyAll(); },
      toggleBarMode: () => { prefs = sanitizePrefs({ ...prefs, barMode: prefs.barMode === 'inline' ? 'floating' : 'inline' }); savePrefs(); applyAll(); return prefs.barMode; },
      insertCompact: () => { if (!optics.insertCompactCommand()) return false; surface.triggerKeystrokeBeat(); stage.notifyComposerActivity({ slashCmd: 'compact' }); return true; },
      buildHandover: (mode = 'copy') => enhancer.buildHandoverBrief(mode),
      openQuickPalette: (query = '') => enhancer.openQuickPalette({ trigger: 'hotkey', query, mode: 'prompts' }),
      openHistorySearch: (query = '') => enhancer.openHistorySearch(query),
      closeQuickPalette: () => enhancer.closeQuickPalette(),
      openGitPopover: () => optics.openGitPopover(),
      enqueueDraft: text => (text != null ? enhancer.enqueueText(text) : enhancer.enqueueFromComposer()),
      sendNextDraft: () => enhancer.sendNextQueued(),
      cancelAutoSend: () => enhancer.cancelAutoSend(),
      getQueueState: () => enhancer.getQueueState(),
      setQueueAutoSend: on => { prefs = sanitizePrefs({ ...prefs, queueAutoSend: Boolean(on) }); savePrefs(); applyAll(); },
      setReadingWidth: w => { prefs = sanitizePrefs({ ...prefs, readingWidth: w }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); },
      setFocusMode: on => { prefs = sanitizePrefs({ ...prefs, focusMode: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); },
      toggleFocusMode: () => { prefs = sanitizePrefs({ ...prefs, focusMode: !prefs.focusMode }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); showToast({ icon: 'eye', tone: 'info', text: prefs.focusMode ? '已进入沉浸专注模式 (Alt+Z)' : '已退出专注模式' }); return prefs.focusMode; },
      openTurnAudit: () => { stage.hideBubble(); modal?.openTurnAudit?.(); syncLayout(); },
      openSubagent: tid => { stage.hideBubble(); modal?.openSubagent?.(tid || ''); syncLayout(); },
      detectActiveUiThread: () => detectActiveUiThread(),
      syncActiveUiThread: (force = false) => syncActiveUiThread(force),
      setCacheDropGuard: on => { prefs = sanitizePrefs({ ...prefs, cacheDropGuard: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); return prefs.cacheDropGuard; },
      runUpgradeHealthAuditForTest: (ver, pass = 2) => runUpgradeHealthAudit(ver, pass),
      setRightDock: (on, collapsed = false) => { prefs = sanitizePrefs({ ...prefs, rightDock: Boolean(on), rightDockCollapsed: Boolean(collapsed) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); },
      setShowInlineBar: on => { prefs = sanitizePrefs({ ...prefs, showInlineBar: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); },
      setSidebarBadges: on => { prefs = sanitizePrefs({ ...prefs, sidebarBadges: Boolean(on) }); savePrefs(); applyAll(); },
      triggerOrbHoverTest: (on = true, rx = 4, ry = -4) => { optics.orbSpinner?.setHover(on, rx, ry); return Boolean(optics.orbSpinner?.hover?.active); },
      triggerOrbClickTest: () => {
        const ok = Boolean(optics.orbSpinner?.triggerImpulse(1.15));
        showToast({ icon: 'pulse', tone: 'info', text: '系统就绪 · 光学脉冲联调' });
        return ok;
      },
      triggerRimSendTest: () => surface.triggerSendPulse(),
      triggerRimCompletionTest: () => surface.triggerCompletionPulse(),
      showToast: opts => showToast(opts),
      testTactileTick: (kind = 'success') => playTactileTick(kind, true),
      setTactileSound: on => { prefs = sanitizePrefs({ ...prefs, tactileSound: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'atelier') modal.render(); },
      setBubbleMode: m => { prefs = sanitizePrefs({ ...prefs, bubbleMode: m, showBubbles: m !== 'quiet' }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'companions') modal.render(); },
      setPetTint: tint => { prefs = sanitizePrefs({ ...prefs, petTint: tint }); savePrefs(); applyAll(); if (modal.isOpen && modal.activeNav === 'companions') modal.render(); },
      applyScenePreset: id => { const sc = SCENE_PRESETS?.[id]; if (!sc?.patch) return false; prefs = sanitizePrefs({ ...prefs, ...sc.patch, ...(!prefs.themeWall ? { wallpaper: prefs.wallpaper } : {}) }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); return true; },
      expandPromptTemplate: text => enhancer.expandPromptTemplate(text),
      toggleBookmark: idx => enhancer.toggleBookmark(idx),
      exportConversationMarkdown: () => enhancer.exportConversationMarkdown(),
      exportTelemetryReport: () => modal.exportTelemetryReport(),
      getHostHealth: () => collectHostHealth(),
      getDiagnosticSnapshot: () => formatDiagnosticSnapshot(),
      getSessionDraftStats: () => enhancer.getSessionDraftStats(),
      resolveSessionKey: () => enhancer.resolveSessionKey(),
      syncSessionDraftForTest: (key, immediate = true) => enhancer.syncSessionDraft(key, immediate),
      setAutoCompactThreshold: v => { prefs = sanitizePrefs({ ...prefs, autoCompactThreshold: Number(v) || 0 }); savePrefs(); applyAll(); },
      getAutoCompactState: () => enhancer.getAutoCompactState(),
      setTokenBasis: b => { prefs = sanitizePrefs({ ...prefs, tokenBasis: b }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); },
      setTurnFooterStats: on => { prefs = sanitizePrefs({ ...prefs, turnFooterStats: Boolean(on) }); savePrefs(); applyAll(); },
      getVialState: () => optics.vial ? { tier: optics.vial.tier, rollAngle: optics.vial.rollAngle, rollVel: optics.vial.rollVel, sloshVel: optics.vial.sloshVel, bubbles: optics.vial.bubbles.length } : null,
      setWindowFocusForTest: visible => {
        syncPlayback(visible && !document.hidden && !covered);
        return { focused: visible, rimRunning: !!surface.raf, sceneRunning: !!surface._sceneRaf };
      },
      setWallpaperPreset: id => { modal?.absorbLivePatch?.(); prefs = sanitizePrefs({ ...prefs, wallpaper: id }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); },
      getWallpaperSlots: () => surface.getWallpaperSlots(),
      setPanelOpacity: v => { modal?.absorbLivePatch?.(); prefs = sanitizePrefs({ ...prefs, panelOpacity: Number(v) }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); },
      setWallSpeed: v => { prefs = sanitizePrefs({ ...prefs, wallSpeed: Number(v) }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); return prefs.wallSpeed; },
      setWallInteract: v => { prefs = sanitizePrefs({ ...prefs, wallInteract: Number(v) }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); return prefs.wallInteract; },
      setWallQuality: q => { prefs = sanitizePrefs({ ...prefs, wallQuality: q }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); return prefs.wallQuality; },
      getWallPerfStats: () => surface.getPerfStats(),
      setWallTintByAccent: on => { prefs = sanitizePrefs({ ...prefs, wallTintByAccent: Boolean(on) }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); return prefs.wallTintByAccent; },
      setFpsCap: v => { prefs = sanitizePrefs({ ...prefs, fpsCap: Number(v) }); savePrefs(); applyAll(); if (modal.isOpen) modal.render(); return prefs.fpsCap; },
      getCompanionBlockedRects: () => stage.getBlockedRects(),
      getCompanionLayout: () => stage.getCompanionLayout(),
      getSideTelemetryState: () => ({ sideThreadId: lastSentSideTid, sideSnap: lastSideSnap, hud: stage.getSideHudState?.() || null }),
      testChime: (kind = 'done') => playSoftChime(kind),
      triggerBackgroundAlertTest: (kind = 'turn-complete') => emitBackgroundAlert({ kind, level: kind === 'tool-error' ? 'warning' : 'info', title: 'Codex 任务已完成', body: '后台提醒联调测试', force: true }),
      triggerBeat: () => surface.triggerKeystrokeBeat(),
      triggerPetAction: act => stage.runMenuAction(act),
      triggerTyping: () => { surface.triggerKeystrokeBeat(); stage.notifyComposerActivity({ isKeystroke: true }); },
      triggerSlash: cmd => stage.notifyComposerActivity({ slashCmd: cmd }),
      triggerToolError: () => stage.triggerToolErrorAlert(1),
      triggerFireworks: () => stage.runMenuAction('cheer'),
      getState: () => ({
        version: PULSE_VERSION,
        mounted: true,
        isProgrammatic: true,
        walkMode: prefs.walkMode,
        terminalHud: prefs.terminalHud,
        accessory: prefs.accessory,
        bubbleMode: prefs.bubbleMode,
        petTint: prefs.petTint,
        todayPomodoros: prefs.pomoStats?.date === localDateStr() ? (prefs.pomoStats.count || 0) : 0,
        pomodoroActive: stage.getPomodoroState().active,
        pomodoroRemainSec: Math.round(stage.getPomodoroState().remainSec),
        theme: prefs.theme,
        autoTheme: prefs.autoTheme,
        darkTheme: prefs.darkTheme,
        effectiveTheme: surface.resolveEffectiveTheme(),
        readingWidth: prefs.readingWidth,
        focusMode: prefs.focusMode,
        rightDock: prefs.rightDock,
        rightDockVisible: Boolean(optics.dockEl && !optics.dockEl.hidden),
        showDockMetrics: prefs.showDockMetrics,
        metrics: { ...prefs.metrics },
        dockMetrics: { ...prefs.dockMetrics },
        rightDockCollapsed: prefs.rightDockCollapsed,
        turnCardVisible: Boolean(optics.turnCardEl && !optics.turnCardEl.hidden),
        sidebarBadgeCount: document.querySelectorAll('.pulse-sb-badge').length,
        sidebarBadges: prefs.sidebarBadges,
        groupDotsMotion: prefs.groupDotsMotion,
        groupDotsStrength: prefs.groupDotsStrength,
        statusRingMotion: prefs.statusRingMotion,
        statusRingStrength: prefs.statusRingStrength,
        showTaskOrb: prefs.showTaskOrb,
        showInlineBar: prefs.showInlineBar,
        queueAutoSend: prefs.queueAutoSend,
        queueCount: enhancer.getQueueState().count,
        paletteMode: enhancer.paletteMode,
        hostPrefsSynced,
        accent: prefs.accent,
        barMode: prefs.barMode,
        homeMode: prefs.homeMode,
        rimTone: prefs.rimTone,
        busyRim: prefs.busyRim,
        wallpaper: prefs.wallpaper,
        wallQuality: prefs.wallQuality || 'balanced',
        fpsCap: prefs.fpsCap ?? 60,
        limitBackgroundFps: prefs.limitBackgroundFps,
        backgroundFps: prefs.backgroundFps,
        fullyCovered: covered,
        effectiveFps,
        localWallpaperName: surface.localName,
        quotaWarnPct: prefs.quotaWarnPct,
        tactileSound: Boolean(prefs.tactileSound),
        toastCount: activeToasts.filter(t => !t.removed).length,
        ctxGuard: prefs.ctxGuard,
        ctxGuardVisible: Boolean(optics.ctxGuardEl && !optics.ctxGuardEl.hidden),
        quickPaletteOpen: Boolean(enhancer.paletteOpen),
        bookmarkCount: enhancer.getBookmarksForCurrent().size,
        companions: [...prefs.companions],
        actorCount: stage.actors.size,
        hasComposer: Boolean(composerEl),
        hasInlineOptics: Boolean(optics.inlineHost?.isConnected),
        hasFloatingBar: Boolean(optics.floatBar && !optics.floatBar.hidden),
        hasSidebarEntry: Boolean(modal.sidebarBtn?.isConnected),
        hasHomeStudio: Boolean(modal.homeCard && !modal.homeCard.hidden),
        turnCount: enhancer.turnNodes.length,
        modalOpen: modal.isOpen,
        backgroundLiveCount: Number(latestTelemetry?.backgroundTasks?.liveCount || 0),
        backgroundWaitingCount: Number(latestTelemetry?.backgroundTasks?.waitingCount || 0),
        telemetryMode: latestTelemetry?.mode || 'waiting'
      })
    };

    window.__CODEX_PULSE_TEARDOWN__ = () => {
      destroyed = true;
      clearInterval(fgBeatTimer);
      window.removeEventListener('pagehide', clearFocusedWin);
      clearFocusedWin();
      clearTimeout(coverLease);
      document.documentElement.removeAttribute('data-pulse-sleep');
      clearTimeout(hostSaveTimer);
      clearTimeout(wallBootTimer);
      clearTimeout(upgradeAuditTimer1);
      clearTimeout(upgradeAuditTimer2);
      if (syncRafId) { cancelAnimationFrame(syncRafId); syncRafId = 0; }
      document.documentElement.removeAttribute('data-pulse-dot-view');
      document.querySelectorAll('[data-pulse-dot-header]').forEach(el => el.removeAttribute('data-pulse-dot-header'));
      document.querySelectorAll('[data-pulse-summary-host]').forEach(el => el.removeAttribute('data-pulse-summary-host'));
      if (sheenRaf) { cancelAnimationFrame(sheenRaf); sheenRaf = 0; }
      if (hostSheenRaf) { cancelAnimationFrame(hostSheenRaf); hostSheenRaf = 0; }
      motionPref.removeEventListener('change', syncGlow);
      window.removeEventListener('blur', clearSheen);
      shadow.removeEventListener('pointermove', onShadowPointerMove);
      document.removeEventListener('pointerleave', clearSheen);
      document.removeEventListener('pointermove', onDocHostPointerMove);
      document.removeEventListener('pointerleave', clearHostSheens);
      window.removeEventListener('blur', clearHostSheens);
      sbSheen.remove();
      cpSheen.remove();
      clearTimeout(hostTintMorphTimer);
      clearTimeout(syncThrottleTimer);
      if (scrollRafId) { cancelAnimationFrame(scrollRafId); scrollRafId = 0; }
      overlayZMo.disconnect();
      mo.disconnect();
      if (layoutRo) { try { layoutRo.disconnect(); } catch {} layoutRo = null; }
      roTargets.clear();
      clearTimeout(syncTimer1);
      clearTimeout(syncTimer2);
      clearTimeout(uiClickTimer);
      clearTimeout(bootFitTimer1);
      clearTimeout(bootFitTimer2);
      document.removeEventListener('keydown', watchFirstSend, true);
      document.removeEventListener('click', onHostClickSync, true);
      document.removeEventListener('transitionrun', onLayoutTransition, true);
      document.removeEventListener('transitionstart', onLayoutTransition, true);
      document.removeEventListener('transitionend', onLayoutTransition, true);
      cancelAnimationFrame(motionRafId); motionRafId = 0;
      document.removeEventListener('keydown', onKeydown);
      document.removeEventListener('input', onComposerInput, true);
      document.removeEventListener('paste', onComposerPaste, true);
      document.removeEventListener('copy', onGlobalCopy, true);
      window.removeEventListener('wheel', onGlobalWheel);
      hintEvents.abort();
      hideHint();
      for (const item of editNotices.values()) item.dispose();
      bubbleObserver.disconnect();
      document.querySelectorAll(grillBtn).forEach(n=>n.remove());
      document.querySelectorAll('[data-pulse-grill-title],[data-pulse-grill-rest],[data-pulse-grill-hidden]').forEach(cleanGrillView);
      document.querySelectorAll('[data-pulse-bq],[data-pulse-bq-sep]').forEach(n => { n.removeAttribute('data-pulse-bq'); n.removeAttribute('data-pulse-bq-sep'); });
      window.removeEventListener('blur', onWinBlur);
      window.removeEventListener('focus', onWinFocus);
      window.removeEventListener('resize', onWinResize);
      window.visualViewport?.removeEventListener('resize', onWinResize);
      document.removeEventListener('visibilitychange', onVisResizeSync);
      window.removeEventListener('scroll', onAnyScroll, { capture: true });
      clearHostStyleAnchors();
      composerEl?.removeAttribute('data-pulse-composer');
      document.documentElement.removeAttribute('data-pulse-pets-on');
      document.documentElement.removeAttribute('data-pulse-main-pets');
      document.querySelectorAll('[data-pulse-has-turn-card]').forEach(n => n.removeAttribute('data-pulse-has-turn-card'));
      document.documentElement.style.removeProperty('--cp-pet-clearance');
      modal.destroy();
      enhancer.destroy();
      optics.destroy();
      statusCard?.destroy?.();
      stage.destroy();
      surface.destroy();
      host.remove();
      window.__CODEX_PULSE_MOUNTED__ = false;
    };

    // Dynamic host z-index: rest at z:45 (below native Codex popovers z:60 so model card naturally layers over companions),
    // automatically elevate to 2147483640 ONLY while an interactive Pulse drawer/menu/popover/palette/toast is visible.
    const ELEVATED_OVERLAY_IDS = [
      'pulse-modal-backdrop', 'pulse-pet-menu', 'pulse-ctx-menu',
      'pulse-optics-popover', 'pulse-quick-palette', 'pulse-palette-backdrop',
      'pulse-selection-btw', 'pulse-status-card'
    ];
    const syncHostZIndex = () => {
      let elevated = false;
      for (let i = 0; i < ELEVATED_OVERLAY_IDS.length; i++) {
        const el = shadow.getElementById(ELEVATED_OVERLAY_IDS[i]);
        if (el && !el.hidden) { elevated = true; break; }
      }
      host.style.zIndex = elevated ? '2147483640' : '45';
    };
    const overlayZMo = new MutationObserver(syncHostZIndex);
    for (const id of ELEVATED_OVERLAY_IDS) {
      const el = shadow.getElementById(id);
      if (el) overlayZMo.observe(el, { attributes: true, attributeFilter: ['hidden'] });
    }
    const origModalOpen = modal.open.bind(modal);
    const origModalClose = modal.close.bind(modal);
    modal.open = (...args) => { const r = origModalOpen(...args); syncHostZIndex(); sendHostCommand({ type: 'setDrawerOpen', open: true }); return r; };
    modal.close = (...args) => { const r = origModalClose(...args); syncHostZIndex(); sendHostCommand({ type: 'setDrawerOpen', open: false }); return r; };
    syncHostZIndex();

    applyAll();
    void surface.refreshWallpaperSlots().then(restoreSelectedWall);
  }

  if (document.body) bootPulsePlugin();
  else window.addEventListener('DOMContentLoaded', bootPulsePlugin, { once: true });
})();
