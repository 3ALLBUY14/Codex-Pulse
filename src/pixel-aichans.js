// Codex Pulse v5.1 — Living Minimalist Pure-Code Desk Companion Engine (Zero Sprite Assets)
// Modules A/B/C/D:
//   A. Terminal OLED Live Telemetry HUD (3x5 dot-matrix tok/s, context%, Pomodoro), tool-specific animations,
//      speed-reactive cadence, stalled '?', >=75% context sweat-drop & late-night care (max 1/night)
//   B. Dual-Companion Bonding (manual nose-boop, sync completion jump, sleep guard, keystroke gaze sync)
//   C. Hover rub-petting, 4 form-exclusive double-click animations (HUD toggle / cat stretch / penguin slide / shiba spin),
//      and minimalist 25m/5m Pomodoro focus timer
//   D. Real ~/.codex coding milestones & 3 crisp 4-6px pure-code micro-accessories (glasses / scarf / headset)
(() => {
  'use strict';

  const MAX_ACTIVE = 2;
  const COMPANION_ORDER = ['terminal', 'cat', 'penguin', 'shiba'];
  const ACCESSORY_ORDER = ['none', 'glasses', 'scarf', 'headset'];
  const HEAD_ACCESSORY_ORDER = ['none', 'glasses', 'headset', 'beret', 'halo', 'crown'];
  const NECK_ACCESSORY_ORDER = ['none', 'scarf', 'bowtie', 'chain', 'cape'];
  const NIGHT_CARE_KEY = 'codex-pulse.v51.nightCareDay';

  const COMPANIONS = {
    terminal: {
      id: 'terminal', name: '终端盒', fullName: '终端盒',
      role: '工业极简 · 点阵屏', accent: '#7c8cf8',
      baseW: 54, baseH: 50,
      petMsg: '信号稳定，随时继续推进。',
      cheerMsg: '本轮任务已顺利完成。'
    },
    cat: {
      id: 'cat', name: '黑曜猫', fullName: '黑曜猫',
      role: '纯黑猫身 · 豆豆眼', accent: '#e4e4e7',
      baseW: 62, baseH: 48,
      petMsg: '咕噜咕噜…状态正好，继续写吧。',
      cheerMsg: '完美落盘，伸个懒腰庆祝一下。'
    },
    penguin: {
      id: 'penguin', name: '小企鹅', fullName: '小企鹅',
      role: '黑白高定 · 琥珀喙', accent: '#5ec2e6',
      baseW: 54, baseH: 46,
      petMsg: '拍拍小翅膀，代码思路很清爽。',
      cheerMsg: '顺利通关，摇摆庆祝中。'
    },
    shiba: {
      id: 'shiba', name: '小柴犬', fullName: '小柴犬',
      role: '立耳卷尾 · 经典萌', accent: '#d99058',
      baseW: 62, baseH: 48,
      petMsg: '尾巴摇起来了，随时陪你排错。',
      cheerMsg: '一气呵成，漂亮收工。'
    }
  };

  const ACCESSORIES = {
    none:    { id: 'none',    slot: 'head', name: '无饰品',   reqText: '默认纯粹原貌',             isUnlocked: () => true },
    glasses: { id: 'glasses', slot: 'head', name: '细框眼镜', reqText: '累计编码 1 天或省 $1',     isUnlocked: (m) => m.activeDays >= 1 || m.totalCacheSavedUsd >= 1 },
    headset: { id: 'headset', slot: 'head', name: '极简耳机', reqText: '累计编码 7 天或省 $20',    isUnlocked: (m) => m.activeDays >= 7 || m.totalCacheSavedUsd >= 20 },
    beret:   { id: 'beret',   slot: 'head', name: '画家贝雷帽', reqText: '工坊 Lv.3 或累计 3 番茄', isUnlocked: (m, ctx) => (ctx?.level || 1) >= 3 || (ctx?.totalPomos || 0) >= 3 },
    halo:    { id: 'halo',    slot: 'head', name: '信号星环', reqText: '舰队指挥官荣誉或 Lv.5',    isUnlocked: (m, ctx) => (ctx?.level || 1) >= 5 || Boolean(ctx?.unlockedMap?.admiral) },
    crown:   { id: 'crown',   slot: 'head', name: '精工小冠', reqText: '工坊 Lv.8 或高定藏家荣誉', isUnlocked: (m, ctx) => (ctx?.level || 1) >= 8 || Boolean(ctx?.unlockedMap?.collector) },
    scarf:   { id: 'scarf',   slot: 'neck', name: '迷你围巾', reqText: '累计编码 3 天或省 $5',     isUnlocked: (m) => m.activeDays >= 3 || m.totalCacheSavedUsd >= 5 },
    bowtie:  { id: 'bowtie',  slot: 'neck', name: '高定领结', reqText: '工坊 Lv.2 或任一伙伴默契 2 阶', isUnlocked: (m, ctx) => (ctx?.level || 1) >= 2 || (ctx?.maxStar || 1) >= 2 },
    chain:   { id: 'chain',   slot: 'neck', name: '怀表金链', reqText: '缓存炼金师荣誉或 Lv.4',    isUnlocked: (m, ctx) => (ctx?.level || 1) >= 4 || Boolean(ctx?.unlockedMap?.alchemist) },
    cape:    { id: 'cape',    slot: 'neck', name: '星台披风', reqText: '工坊 Lv.7 或点亮 8 荣誉',  isUnlocked: (m, ctx) => (ctx?.level || 1) >= 7 || (ctx?.honorCount || 0) >= 8 }
  };

  const PET_TINTS = {
    auto:    { id: 'auto',    name: '原色',     screenPx: null,      catEye: null,      darkEye: null,      dot: '#e4e7f0' },
    amber:   { id: 'amber',   name: '琥珀金',   screenPx: '#f0c678', catEye: '#f0c678', darkEye: '#9a5b13', dot: '#e5b96c' },
    ice:     { id: 'ice',     name: '冰霜蓝',   screenPx: '#bae6fd', catEye: '#bae6fd', darkEye: '#1d5fa3', dot: '#8ccdf8' },
    emerald: { id: 'emerald', name: '终端翠',   screenPx: '#6ee7b7', catEye: '#6ee7b7', darkEye: '#157a48', dot: '#52dc96' },
    iris:    { id: 'iris',    name: '雾月紫',   screenPx: '#d6ccfb', catEye: '#d6ccfb', darkEye: '#5b46a8', dot: '#b6a5ee' },
    molten:  { id: 'molten',  name: '熔岩曜金', screenPx: '#fbbf24', catEye: '#fbbf24', darkEye: '#b45309', dot: '#f59e0b', rare: true, honorId: 'toolsmith', reqText: '「千锤百炼」荣誉解锁' },
    aurora:  { id: 'aurora',  name: '极光青',   screenPx: '#5eead4', catEye: '#5eead4', darkEye: '#0f766e', dot: '#2dd4bf', rare: true, honorId: 'nightowl',  reqText: '「守夜人」荣誉解锁' },
    rose:    { id: 'rose',    name: '星辉玫瑰', screenPx: '#fda4af', catEye: '#fda4af', darkEye: '#be123c', dot: '#fb7185', rare: true, honorId: 'alchemist', reqText: '「缓存炼金师」荣誉解锁' }
  };
  const PET_TINT_ORDER = ['auto', 'amber', 'ice', 'emerald', 'iris'];
  const RARE_TINT_ORDER = ['molten', 'aurora', 'rose'];

  const FX_LEVELS = {
    off:    { id: 'off',    name: '关闭', mult: 0,    maxSparks: 0,  ambient: false, chaser: false, pulse: false, ripple: false },
    soft:   { id: 'soft',   name: '轻柔', mult: 0.4,  maxSparks: 6,  ambient: false, chaser: false, pulse: true,  ripple: true  },
    normal: { id: 'normal', name: '标准', mult: 1.0,  maxSparks: 12, ambient: true,  chaser: true,  pulse: true,  ripple: true  },
    vivid:  { id: 'vivid',  name: '丰盈', mult: 1.5,  maxSparks: 18, ambient: true,  chaser: true,  pulse: true,  ripple: true  }
  };
  const FX_LEVEL_ORDER = ['off', 'soft', 'normal', 'vivid'];

  const PREVIEW_ACTIONS = [
    { id: 'idle',     name: '待机' },
    { id: 'perch',    name: '趴栏' },
    { id: 'pet',      name: '摸摸头' },
    { id: 'trick',    name: '招牌动作' },
    { id: 'walk',     name: '轻漫步' },
    { id: 'typing',   name: '敲字' },
    { id: 'thinking', name: '思考' },
    { id: 'tool',     name: '工具' },
    { id: 'joy',      name: '欢呼' },
    { id: 'error',    name: '报错' },
    { id: 'chase',    name: '追逐' },
    { id: 'doze',     name: '小憩' }
  ];

  const BOND_TIERS = [
    { lv: 1,  title: '初识搭档', minXp: 0 },
    { lv: 2,  title: '默契同频', minXp: 60 },
    { lv: 3,  title: '高效拍档', minXp: 160 },
    { lv: 4,  title: '星台密友', minXp: 320 },
    { lv: 5,  title: '精工匠侣', minXp: 550 },
    { lv: 6,  title: '暗房行者', minXp: 850 },
    { lv: 7,  title: '舰队领航', minXp: 1250 },
    { lv: 8,  title: '零熵筑造', minXp: 1750 },
    { lv: 9,  title: '星穹宗师', minXp: 2400 },
    { lv: 10, title: '传奇共创', minXp: 3200 }
  ];

  const FORM_STAR_STEPS = [0, 15, 45, 100, 180];
  const FORM_SOUL_TITLES = {
    terminal: '星台核心维护者',
    cat: '黑曜猫首席搭档',
    penguin: '极地领航拍档',
    shiba: '柴犬默契共创'
  };

  function computeFormStar(bond = {}, id = 'terminal') {
    const bf = bond?.byForm?.[id] || {};
    const pets = Math.max(0, Number(bf.pets || 0));
    const tricks = Math.max(0, Number(bf.tricks || 0));
    const feeds = Math.max(0, Number(bf.feeds || 0));
    const pomos = Math.max(0, Number(bf.pomos || 0));
    const pts = pets * 3 + tricks * 5 + feeds * 8 + pomos * 12;
    let stars = 1;
    let nextPts = FORM_STAR_STEPS[1];
    for (let i = 0; i < FORM_STAR_STEPS.length; i++) {
      if (pts >= FORM_STAR_STEPS[i]) {
        stars = i + 1;
        nextPts = FORM_STAR_STEPS[i + 1] || FORM_STAR_STEPS[i];
      }
    }
    const basePts = FORM_STAR_STEPS[stars - 1] || 0;
    const pct = stars >= 5 ? 100 : Math.max(4, Math.min(100, Math.round(((pts - basePts) / Math.max(1, nextPts - basePts)) * 100)));
    return { id, stars, pts, nextPts, pct, pets, tricks, feeds, pomos, totalActions: pets + tricks + feeds };
  }

  function resolveOutfit(petOutfits, actorId, legacyAcc = 'none') {
    const raw = petOutfits && typeof petOutfits === 'object' ? petOutfits[actorId] : null;
    if (raw && typeof raw === 'object') {
      const head = (typeof raw.head === 'string' && ACCESSORIES[raw.head]?.slot === 'head') ? raw.head : 'none';
      const neck = (typeof raw.neck === 'string' && ACCESSORIES[raw.neck]?.slot === 'neck') ? raw.neck : 'none';
      return { head, neck };
    }
    const acc = ACCESSORIES[legacyAcc];
    if (!acc || legacyAcc === 'none') return { head: 'none', neck: 'none' };
    return acc.slot === 'neck' ? { head: 'none', neck: legacyAcc } : { head: legacyAcc, neck: 'none' };
  }

  function computeBondLevel(ms = {}, bond = {}, totalPomos = 0) {
    const pets = Math.max(0, Number(bond?.pets || 0));
    const tricks = Math.max(0, Number(bond?.tricks || 0));
    const feeds = Math.max(0, Number(bond?.feeds || 0));
    const xp = Math.max(0,
      (Number(ms?.activeDays || 0) * 18) +
      (Number(ms?.streakDays || 0) * 12) +
      Math.min(900, Math.round(Number(ms?.totalCacheSavedUsd || 0) * 1.5)) +
      Math.min(450, Math.floor(Number(ms?.totalToolCalls || 0) / 12)) +
      Math.min(450, Number(ms?.totalSubagents || 0) * 8) +
      (Math.max(0, Number(totalPomos || 0)) * 20) +
      (pets * 3) + (tricks * 5) + (feeds * 8)
    );
    let tier = BOND_TIERS[0];
    let nextTier = BOND_TIERS[1];
    for (let i = 0; i < BOND_TIERS.length; i++) {
      if (xp >= BOND_TIERS[i].minXp) {
        tier = BOND_TIERS[i];
        nextTier = BOND_TIERS[i + 1] || null;
      }
    }
    const progressPct = nextTier
      ? Math.max(4, Math.min(100, Math.round(((xp - tier.minXp) / Math.max(1, nextTier.minXp - tier.minXp)) * 100)))
      : 100;
    return {
      level: tier.lv,
      maxLevel: BOND_TIERS[BOND_TIERS.length - 1].lv,
      title: tier.title,
      xp,
      nextXp: nextTier ? nextTier.minXp : tier.minXp,
      progressPct,
      totalActions: pets + tricks + feeds
    };
  }

  const HONOR_GROUPS = [
    { id: 'companion', name: '日常共伴' },
    { id: 'craft',     name: '工程战绩' },
    { id: 'secret',    name: '暗房彩蛋' }
  ];

  const HONORS = [
    { id: 'first_spark',  group: 'companion', icon: 'sparkles', name: '初鸣星台',   desc: '累计编码 1 天',               reward: '细框眼镜',               title: '',           cur: c => c.ms.activeDays,       goal: 1,    unit: '天' },
    { id: 'streak_7',     group: 'companion', icon: 'clock',    name: '七日同频',   desc: '连续活跃编码 7 天',           reward: '称号 · 七日同频',         title: '七日同频',   cur: c => c.ms.streakDays,       goal: 7,    unit: '天' },
    { id: 'zen_pomo',     group: 'companion', icon: 'bell',     name: '静心匠人',   desc: '累计完成 5 次番茄专注',       reward: '称号 · 静心匠人',         title: '静心匠人',   cur: c => c.totalPomos,          goal: 5,    unit: '次' },
    { id: 'soulmate',     group: 'companion', icon: 'heart',    name: '灵魂拍档',   desc: '任一伙伴默契达 5 阶满级',     reward: '伙伴专属称号',            title: '__form__',   cur: c => c.maxStar,             goal: 5,    unit: '阶' },
    { id: 'alchemist',    group: 'craft',     icon: 'flask',    name: '缓存炼金师', desc: '累计缓存省费达 $20',          reward: '怀表金链 · 星辉玫瑰眼',   title: '缓存炼金师', cur: c => Math.floor(c.ms.totalCacheSavedUsd), goal: 20, unit: '$' },
    { id: 'toolsmith',    group: 'craft',     icon: 'terminal', name: '千锤百炼',   desc: '累计工具调用达 1,000 次',     reward: '熔岩曜金眼 · 称号',       title: '千锤百炼',   cur: c => c.ms.totalToolCalls,   goal: 1000, unit: '次' },
    { id: 'admiral',      group: 'craft',     icon: 'network',  name: '舰队指挥官', desc: '累计调度子代理达 20 个',      reward: '信号星环 · 称号',         title: '舰队指挥官', cur: c => c.ms.totalSubagents,   goal: 20,   unit: '个' },
    { id: 'multithread',  group: 'craft',     icon: 'layers',   name: '多线大师',   desc: '累计开展主会话达 10 个',      reward: '称号 · 多线领航',         title: '多线领航',   cur: c => c.ms.totalSessions,    goal: 10,   unit: '会话' },
    { id: 'nightowl',     group: 'secret',    icon: 'sunMoon',  name: '守夜人',     desc: '00:00–05:00 深夜活跃编码',    reward: '极光青眼 · 暗夜守望',     title: '暗夜守望',   cur: c => c.ms.nightRequests,    goal: 1,    unit: '次' },
    { id: 'zero_entropy', group: 'secret',    icon: 'compress', name: '零熵控场',   desc: '执行上下文压缩或高命中 ≥90%', reward: '称号 · 零熵控场',         title: '零熵控场',   cur: c => (c.ms.totalCompactions >= 1 || c.ms.bestCacheRate >= 90 ? 1 : 0), goal: 1, unit: '项' },
    { id: 'hyper_pulse',  group: 'secret',    icon: 'zap',      name: '极速脉冲',   desc: '触发 ≥50 tok/s 极速输出',     reward: '称号 · 极速脉搏',         title: '极速脉搏',   cur: c => Math.round(c.ms.peakSpeed), goal: 50, unit: 't/s' },
    { id: 'collector',    group: 'secret',    icon: 'award',    name: '高定藏家',   desc: '累计点亮 8 枚荣誉勋章',       reward: '星台披风 · 精工小冠',     title: '高定藏家',   cur: c => c.baseHonorCount,      goal: 8,    unit: '枚' }
  ];

  function renderPrismScale(filled = 1, total = 5, compact = false) {
    const n = Math.max(1, Math.min(8, Number(total) || 5));
    const on = Math.max(0, Math.min(n, Math.round(Number(filled) || 0)));
    const w = compact ? 36 : 46;
    const h = compact ? 8 : 10;
    const step = 9.2;
    const vbW = (n - 1) * step + 9;
    let parts = '';
    for (let i = 0; i < n; i++) {
      const cx = (4.5 + i * step).toFixed(1);
      const pts = `${cx},1.1 ${(4.5 + i * step + 3.1).toFixed(1)},4.5 ${cx},7.9 ${(4.5 + i * step - 3.1).toFixed(1)},4.5`;
      if (i < on) {
        parts += `<polygon class="cp-pf is-on" points="${pts}"/>`
          + `<path class="cp-pf-hi" d="M${(4.5 + i * step - 1.9).toFixed(1)},4.1 L${cx},2.1 L${(4.5 + i * step + 1.9).toFixed(1)},4.1"/>`;
      } else {
        parts += `<polygon class="cp-pf is-off" points="${pts}"/>`;
      }
    }
    return `<svg class="cp-prism${compact ? ' is-sm' : ''}" width="${w}" height="${h}" viewBox="0 0 ${vbW.toFixed(1)} 9" aria-hidden="true">${parts}</svg>`;
  }

  const BUBBLE_MODES = {
    normal: '完整反馈',
    alerts: '仅告警',
    quiet: '静音'
  };

  function computeMilestones(tel) {
    const car = tel?.career && typeof tel.career === 'object' ? tel.career : null;
    if (car) {
      return {
        activeDays: Math.max(0, Number(car.activeDays || 0)),
        streakDays: Math.max(0, Number(car.streakDays || 0)),
        totalCacheSavedUsd: Math.max(0, Math.round(Number(car.totalCacheSavedUsd || 0) * 100) / 100),
        totalSessions: Math.max(0, Number(car.totalSessions || 0)),
        totalSubagents: Math.max(0, Number(car.totalSubagents || 0)),
        totalToolCalls: Math.max(0, Number(car.totalToolCalls || 0)),
        totalCompactions: Math.max(0, Number(car.totalCompactions || 0)),
        nightRequests: Math.max(0, Number(car.nightRequests || 0)),
        peakSpeed: Math.max(0, Number(car.peakSpeed || 0)),
        bestCacheRate: Math.max(0, Number(car.bestCacheRate || 0))
      };
    }
    const days = Array.isArray(tel?.trend?.heatmap365) ? tel.trend.heatmap365 : [];
    let activeDays = 0;
    for (const d of days) if (Number(d?.tokens || 0) > 0 || Number(d?.requests || 0) > 0) activeDays++;
    let streakDays = 0;
    for (let i = days.length - 1; i >= 0; i--) {
      const has = Number(days[i]?.tokens || 0) > 0 || Number(days[i]?.requests || 0) > 0;
      if (has) streakDays++;
      else if (i === days.length - 1) continue;
      else break;
    }
    const projSaved = (Array.isArray(tel?.projects) ? tel.projects : []).reduce((s, p) => s + Number(p?.cacheSavedUsd || 0), 0);
    const totalCacheSavedUsd = Math.max(Number(tel?.today?.cacheSavedUsd || 0), projSaved);
    const h24 = Array.isArray(tel?.trend?.hourly24) ? tel.trend.hourly24 : [];
    const nightRequests = h24.filter(h => Number(h?.hour) >= 0 && Number(h?.hour) < 5).reduce((s, h) => s + Number(h?.requests || 0), 0);
    const modPeak = (Array.isArray(tel?.models) ? tel.models : []).reduce((mx, m) => Math.max(mx, Number(m?.peakSpeed || 0)), Number(tel?.session?.speed || 0));
    return {
      activeDays,
      streakDays,
      totalCacheSavedUsd: Math.round(totalCacheSavedUsd * 100) / 100,
      totalSessions: Math.max(0, Number(tel?.sessionCount || (tel?.sessionsList || []).length || 0)),
      totalSubagents: Math.max(0, Number(tel?.subagentTotalCount || tel?.subagents?.totalCount || 0)),
      totalToolCalls: Math.max(0, Number(tel?.tools?.totalCalls || 0)),
      totalCompactions: Math.max(0, Number(tel?.session?.compactions || 0)),
      nightRequests,
      peakSpeed: Math.round(modPeak * 10) / 10,
      bestCacheRate: Math.max(0, Number(tel?.session?.cacheHitRate || 0))
    };
  }

  function evaluateProgression(tel, prefs = {}) {
    const ms = computeMilestones(tel);
    const ps = prefs?.pomoStats || {};
    const totalPomos = Math.max(Number(ps.totalCount || 0), Number(ps.count || 0));
    const bond = computeBondLevel(ms, prefs?.petBond, totalPomos);
    const formStars = {};
    let maxStar = 1;
    let maxStarForm = 'terminal';
    for (const id of COMPANION_ORDER) {
      const fs = computeFormStar(prefs?.petBond, id);
      formStars[id] = fs;
      if (fs.stars > maxStar || (fs.stars === maxStar && fs.pts > (formStars[maxStarForm]?.pts || 0))) {
        maxStar = fs.stars;
        maxStarForm = id;
      }
    }
    const persisted = (prefs?.petHonors && typeof prefs.petHonors === 'object') ? prefs.petHonors : {};
    const ctx = { ms, totalPomos, level: bond.level, maxStar, baseHonorCount: 0, unlockedMap: {}, honorCount: 0 };
    const evalPass = [];
    for (const h of HONORS) {
      if (h.id === 'collector') continue;
      const cur = Math.max(0, Number(h.cur(ctx) || 0));
      const met = Boolean(persisted[h.id]) || cur >= h.goal;
      if (met) { ctx.baseHonorCount += 1; ctx.unlockedMap[h.id] = persisted[h.id] || true; }
      evalPass.push({ h, cur, met });
    }
    const collDef = HONORS.find(h => h.id === 'collector');
    if (collDef) {
      const cur = ctx.baseHonorCount;
      const met = Boolean(persisted.collector) || cur >= collDef.goal;
      if (met) ctx.unlockedMap.collector = persisted.collector || true;
      evalPass.push({ h: collDef, cur, met });
    }
    ctx.honorCount = Object.keys(ctx.unlockedMap).length;
    const honors = evalPass.map(({ h, cur, met }) => ({
      id: h.id,
      group: h.group,
      icon: h.icon,
      name: h.name,
      desc: h.desc,
      reward: h.reward,
      title: h.title === '__form__' ? (FORM_SOUL_TITLES[maxStarForm] || '灵魂拍档') : h.title,
      unlocked: met,
      unlockedAt: typeof persisted[h.id] === 'string' ? persisted[h.id] : '',
      cur: met ? Math.max(cur, h.goal) : cur,
      goal: h.goal,
      unit: h.unit,
      pct: met ? 100 : Math.min(99, Math.round((cur / Math.max(1, h.goal)) * 100))
    }));
    const titles = [];
    const seenT = new Set();
    const pushTitle = (id, label, source) => {
      if (!label || seenT.has(label)) return;
      seenT.add(label);
      titles.push({ id, label, source });
    };
    for (const t of BOND_TIERS) {
      if (t.lv <= bond.level) pushTitle(`lv:${t.lv}`, t.title, `Lv.${t.lv}`);
    }
    for (const h of honors) {
      if (h.unlocked && h.title) pushTitle(`h:${h.id}`, h.title, h.name);
    }
    const picked = String(prefs?.petTitle || '').trim();
    const activeTitleObj = titles.find(t => t.id === picked || t.label === picked) || titles.find(t => t.id === `lv:${bond.level}`) || titles[0] || { id: 'lv:1', label: bond.title, source: 'Lv.1' };
    const isAccUnlocked = id => Boolean(ACCESSORIES[id]?.isUnlocked?.(ms, ctx));
    const isTintUnlocked = id => {
      const t = PET_TINTS[id];
      if (!t) return false;
      return !t.rare || Boolean(ctx.unlockedMap[t.honorId]);
    };
    return {
      ms,
      bond,
      totalPomos,
      formStars,
      maxStar,
      honors,
      honorCount: ctx.honorCount,
      unlockedMap: ctx.unlockedMap,
      titles,
      activeTitle: activeTitleObj.label,
      activeTitleId: activeTitleObj.id,
      isAccUnlocked,
      isTintUnlocked
    };
  }

  const SLASH_MSG = {
    compact: '正在整理并精简上下文…',
    plan: '先梳理方案再动手。',
    review: '切换至审阅模式，逐行排查边界。',
    clear: '界面已清爽，准备下一段任务。',
    model: '模型通道已就绪。'
  };

  function describeToolAction(kind, name) {
    const n = String(name || '');
    if (kind === 'ImageView' || /image|screenshot|view_img/i.test(n)) return { key: 'img', msg: '正在端详参考画面…' };
    if (/test|pytest|jest|vitest|check|lint|build/i.test(n)) return { key: 'test', msg: '正在运行测试校验…' };
    if (kind === 'FileChange' || /patch|edit|write|replace/i.test(n)) return { key: 'edit', msg: '正在修改代码文件…' };
    if (/read|grep|search|find|glob|outline|list|dir|stat/i.test(n)) return { key: 'read', msg: '正在查阅代码与资料…' };
    if (kind === 'Extension' || /mcp|web|fetch|browser/i.test(n)) return { key: 'ext', msg: '正在调用工具扩展…' };
    return { key: 'cmd', msg: '正在运行终端命令…' };
  }

  // Ultra-crisp 3x5 dot-matrix pixel font for Terminal OLED HUD
  const FONT_3X5 = {
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'],
    '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'],
    '9': ['111', '101', '111', '001', '111'],
    ':': ['0', '1', '0', '1', '0'],
    '%': ['101', '001', '010', '100', '101'],
    't': ['010', '111', '010', '010', '011'],
    'k': ['101', '101', '110', '101', '101'],
    '-': ['000', '000', '111', '000', '000']
  };

  function drawPixelText(ctx, text, cx, cy, p, color) {
    const chars = String(text || '').split('');
    let totalW = 0;
    for (let i = 0; i < chars.length; i++) {
      const g = FONT_3X5[chars[i]];
      totalW += (g ? g[0].length : 2) * p + (i < chars.length - 1 ? p : 0);
    }
    let x = Math.round(cx - totalW / 2);
    const y0 = Math.round(cy - 2.5 * p);
    ctx.fillStyle = color;
    for (const ch of chars) {
      const g = FONT_3X5[ch];
      if (!g) { x += 2 * p; continue; }
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < g[r].length; c++) {
          if (g[r][c] === '1') ctx.fillRect(x + c * p, y0 + r * p, p, p);
        }
      }
      x += (g[0].length + 1) * p;
    }
  }

  function hexToRgbStr(hex, fallback = '154,166,204') {
    if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return fallback;
    const n = parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }

  const THEME_EYE_MAP = {
    '#d4d8e2': { light: '#eef0f6', dark: '#334155' },
    '#475569': { light: '#cbd5e1', dark: '#334155' },
    '#7c8cf8': { light: '#b4c6fc', dark: '#2748a8' },
    '#2563eb': { light: '#93c5fd', dark: '#1d4ed8' },
    '#67c7e8': { light: '#bae6fd', dark: '#0369a1' },
    '#0284c7': { light: '#bae6fd', dark: '#0369a1' },
    '#d99058': { light: '#f0be88', dark: '#9a4e1c' },
    '#c2410c': { light: '#f0be88', dark: '#9a4e1c' },
    '#b794f4': { light: '#d6ccfb', dark: '#5b46a8' },
    '#6d28d9': { light: '#d6ccfb', dark: '#5b46a8' },
    '#5eead4': { light: '#7deed4', dark: '#116e5a' },
    '#0f766e': { light: '#7deed4', dark: '#116e5a' },
    '#e5a93c': { light: '#f0c678', dark: '#9a5b13' },
    '#b45309': { light: '#f0c678', dark: '#9a5b13' },
    '#f08ca4': { light: '#fecdd3', dark: '#9f1239' },
    '#be123c': { light: '#fecdd3', dark: '#9f1239' }
  };

  function resolveSyncedEyes(accent) {
    const key = String(accent || '').toLowerCase();
    if (THEME_EYE_MAP[key]) return THEME_EYE_MAP[key];
    return accent ? { light: accent, dark: accent } : null;
  }

  function resolvePalette(isLight, accent, petTint = 'auto', companionId = null, syncAccent = false) {
    const tint = PET_TINTS[petTint] || PET_TINTS.auto;
    const compAccent = companionId && COMPANIONS[companionId]?.accent ? COMPANIONS[companionId].accent : null;
    const syncedEye = syncAccent ? resolveSyncedEyes(accent) : null;
    const effScreenPx = syncedEye ? syncedEye.light : (tint.screenPx || '#f4f4f5');
    const effCatEye = syncedEye ? syncedEye.light : (tint.catEye || (isLight ? '#ffffff' : '#f8fafc'));
    const effPetEye = syncedEye ? syncedEye.dark : (tint.darkEye || (isLight ? '#18181b' : '#111113'));
    if (isLight) {
      const fx = (syncAccent && accent) ? accent : ((companionId === 'cat' ? '#525868' : compAccent) || accent || '#3b5998');
      return {
        isLight: true,
        ink: '#18181b', inkMid: '#52525b', inkSoft: '#a1a1aa',
        shell: '#ffffff', shellStroke: 'rgba(24,24,27,0.22)', bevel: 'rgba(255,255,255,0.9)',
        screen: '#18181b', screenPx: effScreenPx,
        accent: accent || '#2563eb', fx, fxRgb: hexToRgbStr(fx, '59,89,152'),
        hasCustomTint: false,
        amber: '#d97706',
        catEye: effCatEye, catPupil: '#09090b', catMouth: '#e4e4e7',
        petEye: effPetEye,
        sweat: '#3b82f6', err: '#dc2626', ok: '#16a34a'
      };
    }
    const fx = (syncAccent && accent) ? accent : (compAccent || accent || '#9aa6cc');
    return {
      isLight: false,
      ink: '#f4f4f5', inkMid: '#a1a1aa', inkSoft: '#52525b',
      shell: '#222227', shellStroke: 'rgba(255,255,255,0.18)', bevel: 'rgba(255,255,255,0.08)',
      screen: '#09090b', screenPx: effScreenPx,
      accent: accent || '#9aa6cc', fx, fxRgb: hexToRgbStr(fx, '154,166,204'),
      hasCustomTint: false,
      amber: '#e5a93c',
      catEye: effCatEye, catPupil: '#09090b', catMouth: '#d4d4d8',
      petEye: effPetEye,
      sweat: '#93c5fd', err: '#ef4444', ok: '#22c55e'
    };
  }

  // Luminous pure-pixel emblems with crisp pure-white highlight cores ('W') — zero dust/crumbs
  const PIXEL_GLYPHS = {
    heart: ['.11.11.', '1W11111', '1111111', '.11111.', '..111..', '...1...'],
    note:  ['...111', '...1.1', '...1..', '.111..', '1W11..', '.11...'],
    star:  ['..1..', '..1..', '11W11', '..1..', '..1..'],
    code:  ['1....', '.1...', '..1..', '.1...', '1..WW'],
    moon:  ['..11.', '.1W..', '1W...', '.1W..', '..11.'],
    flake: ['1.1.1', '.1W1.', '1WWW1', '.1W1.', '1.1.1'],
    paw:   ['.1.1.', '1...1', '.1W1.', '.111.']
  };

  const ACTOR_SIGNATURE_GLYPH = {
    terminal: 'code',
    cat:      'moon',
    penguin:  'flake',
    shiba:    'paw'
  };

  const BRIGHT_ACTOR_FX = {
    dark:  { terminal: '#a5b4fc', cat: '#f8fafc', penguin: '#7dd3fc', shiba: '#fcd34d', heart: '#fda4af' },
    light: { terminal: '#4338ca', cat: '#312e81', penguin: '#0369a1', shiba: '#b45309', heart: '#e11d48' }
  };

  function brightenHexForDark(hex) {
    if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return '#e4e8ff';
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * 0.65 + 255 * 0.35));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * 0.65 + 255 * 0.35));
    const b = Math.min(255, Math.round((n & 255) * 0.65 + 255 * 0.35));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function resolveEmblemCore(isLight, baseColor) {
    if (!isLight) return '#ffffff';
    if (typeof baseColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(baseColor)) return '#6366f1';
    const n = parseInt(baseColor.slice(1), 16);
    const r = Math.min(242, Math.round(((n >> 16) & 255) * 0.68 + 255 * 0.32));
    const g = Math.min(242, Math.round(((n >> 8) & 255) * 0.68 + 255 * 0.32));
    const b = Math.min(246, Math.round((n & 255) * 0.68 + 255 * 0.32));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function resolveLuminousColor(actorId, mood, pal, syncAccent) {
    const table = pal.isLight ? BRIGHT_ACTOR_FX.light : BRIGHT_ACTOR_FX.dark;
    if (mood === 'pet') return table.heart;
    if (syncAccent && pal.accent) return pal.isLight ? pal.accent : brightenHexForDark(pal.accent);
    return table[actorId] || (pal.isLight ? pal.fx : brightenHexForDark(pal.fx));
  }

  function drawPixelGlyph(ctx, key, cx, cy, p, color, coreColor = '#ffffff') {
    const g = PIXEL_GLYPHS[key] || PIXEL_GLYPHS.star;
    const rows = g.length, cols = g[0].length;
    const x0 = Math.round(cx - (cols * p) / 2);
    const y0 = Math.round(cy - (rows * p) / 2);
    for (let r = 0; r < rows; r++) {
      const row = g[r];
      let c = 0;
      while (c < cols) {
        const ch = row[c];
        if (ch !== '1' && ch !== 'W') { c++; continue; }
        let end = c + 1;
        while (end < cols && row[end] === ch) end++;
        ctx.fillStyle = ch === 'W' ? coreColor : color;
        ctx.fillRect(x0 + c * p, y0 + r * p, (end - c) * p, p);
        c = end;
      }
    }
  }

  // Pure-pixel emoticons rendered inside compact stepped pixel speech bubbles (ZERO text)
  const PIXEL_EMOTES = {
    heart: ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'],
    note:  ['0001110', '0001001', '0001000', '0111000', '1111000', '0110000'],
    dots:  ['0000000', '0000000', '1001001', '1001001', '0000000', '0000000'],
    code:  ['0010100', '0100010', '1000001', '0100010', '0010100'],
    alert: ['001100', '001100', '001100', '000000', '001100'],
    zzz:   ['0001111', '0000010', '1110100', '0010111', '0100000', '1110000'],
    clock: ['11111', '01110', '00100', '01110', '11111'],
    ok:    ['0000010', '0000100', '1001000', '0110000', '0010000'],
    spark: ['00100', '00100', '11111', '00100', '00100'],
    sig:   ['001', '011', '111'],
    purr:  ['01100', '10011'],
    flake: ['10101', '01110', '11011', '01110', '10101'],
    paw:   ['01010', '10001', '01110', '01110']
  };

  function drawEmoteGlyph(ctx, key, cx, cy, p, color) {
    const g = PIXEL_EMOTES[key] || PIXEL_EMOTES.spark;
    const rows = g.length, cols = g[0].length;
    const x0 = Math.round(cx - (cols * p) / 2);
    const y0 = Math.round(cy - (rows * p) / 2);
    ctx.fillStyle = color;
    for (let r = 0; r < rows; r++) {
      const row = g[r];
      let c = 0;
      while (c < cols) {
        if (row[c] !== '1') { c++; continue; }
        let end = c + 1;
        while (end < cols && row[end] === '1') end++;
        ctx.fillRect(x0 + c * p, y0 + r * p, (end - c) * p, p);
        c = end;
      }
    }
  }

  // Draws a crisp stepped pure-pixel speech balloon with pixel tail + centered 2px emoticon
  function drawPixelSpeechBubble(ctx, x, y, w, h, tailOffsetX, emote, pal, isMini = false) {
    const b = isMini ? 1 : 2;
    const bg = pal.isLight ? '#ffffff' : '#16171d';
    const border = pal.isLight ? '#27272a' : '#d4d4d8';
    const shadow = pal.isLight ? 'rgba(24,24,27,0.18)' : 'rgba(0,0,0,0.45)';
    const bh = h - b * 2;
    ctx.save();
    // Subtle pixel drop shadow
    ctx.fillStyle = shadow;
    ctx.fillRect(x + b * 2, y + bh, w - b * 3, b);
    // Crisp stepped pixel body (clipped 1-unit corners)
    ctx.fillStyle = bg;
    ctx.fillRect(x + b, y + b, w - b * 2, bh - b * 2);
    ctx.fillRect(x + b * 2, y, w - b * 4, bh);
    // Stepped pixel border
    ctx.fillStyle = border;
    ctx.fillRect(x + b * 2, y, w - b * 4, b);             // top
    ctx.fillRect(x + b * 2, y + bh - b, w - b * 4, b);    // bottom
    ctx.fillRect(x, y + b * 2, b, bh - b * 4);            // left
    ctx.fillRect(x + w - b, y + b * 2, b, bh - b * 4);    // right
    // 4 stepped corner pixels
    ctx.fillRect(x + b, y + b, b, b);
    ctx.fillRect(x + w - b * 2, y + b, b, b);
    ctx.fillRect(x + b, y + bh - b * 2, b, b);
    ctx.fillRect(x + w - b * 2, y + bh - b * 2, b, b);
    // Crisp stepped bottom pixel tail
    const tx = Math.max(x + b * 3, Math.min(x + w - b * 5, Math.round(x + tailOffsetX)));
    ctx.fillStyle = bg;
    ctx.fillRect(tx, y + bh - b, b * 2, b);
    ctx.fillRect(tx, y + bh, b, b);
    ctx.fillStyle = border;
    ctx.fillRect(tx - b, y + bh, b, b);
    ctx.fillRect(tx + b, y + bh, b, b);
    ctx.fillRect(tx, y + bh + b, b, b);
    // Emoticon color matched to semantic mood
    let eCol = pal.fx;
    if (emote === 'alert') eCol = pal.err;
    else if (emote === 'heart') eCol = pal.isLight ? '#e11d48' : '#fb7185';
    else if (emote === 'zzz') eCol = pal.isLight ? '#3f3f46' : pal.inkMid;
    else if (emote === 'ok') eCol = pal.ok;
    else if (emote === 'clock') eCol = pal.amber;
    const ep = isMini ? 1.5 : 2;
    drawEmoteGlyph(ctx, emote, x + w / 2, y + bh / 2, ep, eCol);
    ctx.restore();
  }

  function drawPixelFootPulse(ctx, cx, rimY, rx, yOff, pal, strength, t, reduced) {
    if (strength <= 0.42) return;
    const lift = Math.max(0, -(yOff || 0));
    if (lift > 22) return;
    const p = 2;
    const step = reduced ? 0 : (Math.floor(t * 4.5) % 2);
    const span = Math.round(rx + 3 + step * 2);
    const a = Math.min(0.65, (pal.isLight ? 0.50 : 0.62) * strength);
    ctx.save();
    ctx.fillStyle = `rgba(${pal.fxRgb},${a.toFixed(2)})`;
    // Crisp symmetric 2px pixel footing ticks flanking companion silhouette
    ctx.fillRect(Math.round(cx - span - 4), Math.round(rimY - p), 4, p);
    ctx.fillRect(Math.round(cx + span), Math.round(rimY - p), 4, p);
    ctx.fillStyle = `rgba(${pal.fxRgb},${(a * 0.48).toFixed(2)})`;
    ctx.fillRect(Math.round(cx - span - 8), Math.round(rimY - p), 2, p);
    ctx.fillRect(Math.round(cx + span + 6), Math.round(rimY - p), 2, p);
    ctx.restore();
  }

  function drawNightPixelLamp(ctx, cx, rimY, rx, t, reduced) {
    const blink = reduced ? 0.85 : (0.68 + 0.28 * Math.sin(t * 2.1));
    const lx = Math.round(cx + rx + 8);
    const ly = Math.round(rimY - 12);
    ctx.save();
    ctx.fillStyle = `rgba(229,195,130,${(blink * 0.9).toFixed(2)})`;
    ctx.fillRect(lx, ly, 4, 4);
    ctx.fillStyle = `rgba(255,245,214,${blink.toFixed(2)})`;
    ctx.fillRect(lx + 1, ly + 1, 2, 2);
    ctx.fillStyle = `rgba(229,195,130,${(blink * 0.42).toFixed(2)})`;
    ctx.fillRect(lx + 1, ly - 3, 2, 2);
    ctx.fillRect(lx + 1, ly + 5, 2, 2);
    ctx.fillRect(lx - 3, ly + 1, 2, 2);
    ctx.fillRect(lx + 5, ly + 1, 2, 2);
    ctx.restore();
  }

  function drawContactShadow(ctx, cx, rimY, rx, yOff, pal) {
    const lift = Math.max(0, -(yOff || 0));
    const scale = Math.max(0.45, 1 - lift / 42);
    const alpha = Math.max(0.10, (pal.isLight ? 0.16 : 0.44) * scale);
    const r = Math.max(8, rx * scale);
    ctx.save();
    const grad = ctx.createRadialGradient(cx, rimY - 0.5, r * 0.15, cx, rimY - 0.5, r);
    const rgb = pal.isLight ? '24,24,27' : '0,0,0';
    grad.addColorStop(0, `rgba(${rgb},${alpha.toFixed(2)})`);
    grad.addColorStop(0.68, `rgba(${rgb},${(alpha * 0.42).toFixed(2)})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, rimY - 0.5, r, Math.max(1.8, r * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3-frame natural blink: 0=open, 1=half-closed, 2=closed
  function getBlinkStage(t, period, reduced, st) {
    if (reduced || st !== 'idle') return 0;
    const rem = period - (t % period);
    if (rem > 0.22) return 0;
    if (rem > 0.17 || rem < 0.05) return 1;
    return 2;
  }

  function getBreathOffset(t, reduced, st) {
    if (reduced) return 0;
    if (st === 'doze') return Math.sin(t * 1.25) > 0.35 ? -1 : 0;
    if (st === 'idle') return Math.sin(t * 2.05) > 0.55 ? -0.8 : 0;
    return 0;
  }

  function drawMatrix(ctx, rows, cx, by, px, map) {
    const h = rows.length, w = rows[0].length;
    const x0 = Math.round(cx - (w * px) / 2);
    const y0 = Math.round(by - h * px);
    // Merge horizontal same-color spans + 0.35px overlap so high-DPI scaled pixel art has ZERO subpixel row seams
    for (let r = 0; r < h; r++) {
      const row = rows[r];
      const ry = Math.floor(y0 + r * px);
      const rh = Math.ceil(y0 + (r + 1) * px) - ry;
      let c = 0;
      while (c < w) {
        const ch = row[c];
        if (ch === '.' || !map[ch]) { c++; continue; }
        let end = c + 1;
        while (end < w && row[end] === ch) end++;
        const rx = Math.floor(x0 + c * px);
        const rw = Math.ceil(x0 + end * px) - rx;
        ctx.fillStyle = map[ch];
        ctx.fillRect(rx, ry, rw, rh);
        c = end;
      }
    }
    return { x0, y0, w: w * px, h: h * px };
  }

  function drawOverheadState(ctx, x, y, t, st, pal, reduced, env = {}) {
    // 1. Minimalist 28x2px Pomodoro hairline bar above animal companions (Terminal displays MM:SS directly in OLED)
    if (env.pomoActive && !env.isTerminal) {
      const bw = 28, bh = 2;
      const bx = Math.round(x - bw / 2), by = Math.round(y - 7);
      ctx.fillStyle = pal.isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.14)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = env.pomoKind === 'break' ? pal.ok : pal.ink;
      ctx.fillRect(bx, by, Math.max(2, Math.round(bw * Math.max(0, Math.min(1, env.pomoProgress || 0)))), bh);
      y -= 6;
    }

    // 2. Context >= 75% subtle animated pixel sweat-drop beside lead companion
    if (env.ctxHigh && st !== 'error' && st !== 'doze') {
      const dropY = reduced ? 0 : Math.round(((t * 1.4) % 1) * 4);
      ctx.fillStyle = pal.sweat;
      ctx.fillRect(Math.round(x + 16), Math.round(y + 8 + dropY), 2, 3);
      ctx.fillRect(Math.round(x + 15.5), Math.round(y + 10 + dropY), 3, 2);
    }

    if (env.stalled && st !== 'error') {
      ctx.fillStyle = pal.amber;
      const bob = reduced ? 0 : Math.round(Math.sin(t * 5) * 1.5);
      ctx.fillRect(Math.round(x - 2), Math.round(y - 12 + bob), 5, 2);
      ctx.fillRect(Math.round(x + 1), Math.round(y - 10 + bob), 2, 3);
      ctx.fillRect(Math.round(x - 1), Math.round(y - 7 + bob), 2, 2);
      ctx.fillRect(Math.round(x - 1), Math.round(y - 3 + bob), 2, 2);
      return;
    }

    if (env.pasteAlert && st !== 'error') {
      // Crisp miniature '!' spark above head on code paste
      ctx.save();
      ctx.fillStyle = pal.fx;
      const py = Math.round(y - 11);
      ctx.fillRect(Math.round(x - 1), py, 2, 6);
      ctx.fillRect(Math.round(x - 1), py + 8, 2, 2);
      ctx.restore();
      return;
    }

    if (st === 'thinking') {
      for (let i = 0; i < 3; i++) {
        const a = (reduced ? 0.6 : t * 4.2) + i * (Math.PI * 2 / 3);
        const sz = i === 0 ? 3 : 2;
        ctx.fillStyle = i === 0 ? pal.fx : pal.inkMid;
        ctx.fillRect(Math.round(x + Math.cos(a) * 10 - sz / 2), Math.round(y - 5 + Math.sin(a) * 2.5 - sz / 2), sz, sz);
      }
    } else if (st === 'tool' && !env.isTerminal && env.petFx !== false) {
      // Miniature holographic pixel tool badge above animal companions synced with petTint
      const tk = env.toolKey || 'cmd';
      const bob = reduced ? 0 : Math.round(Math.sin(t * 5) * 1);
      const hy = Math.round(y - 7 + bob);
      ctx.save();
      ctx.fillStyle = pal.fx;
      if (tk === 'edit') {
        const prog = reduced ? 0.7 : ((t * 1.4) % 1);
        ctx.fillRect(Math.round(x - 7), hy + 3, Math.max(3, Math.round(14 * prog)), 1.5);
        ctx.fillStyle = pal.ink;
        ctx.fillRect(Math.round(x - 7 + 14 * prog), hy, 2, 3);
      } else if (tk === 'read') {
        const sx = Math.round(x - 6 + ((reduced ? 0.5 : (0.5 + 0.5 * Math.sin(t * 5))) * 11));
        ctx.fillStyle = `rgba(${pal.fxRgb},0.32)`;
        ctx.fillRect(Math.round(x - 6), hy, 12, 1.5);
        ctx.fillRect(Math.round(x - 6), hy + 3, 9, 1.5);
        ctx.fillStyle = pal.fx;
        ctx.fillRect(sx, hy - 1, 2, 6);
      } else if (tk === 'test') {
        const step = Math.floor(t * 4) % 3;
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i <= step ? pal.ok : `rgba(${pal.fxRgb},0.3)`;
          ctx.fillRect(Math.round(x - 6 + i * 5), hy + 1, 2.5, 2.5);
        }
      } else {
        ctx.fillRect(Math.round(x - 5), hy, 1.8, 1.8);
        ctx.fillRect(Math.round(x - 3), hy + 1.8, 1.8, 1.8);
        ctx.fillRect(Math.round(x - 5), hy + 3.6, 1.8, 1.8);
        if (reduced || Math.floor(t * 4) % 2 === 0) ctx.fillRect(Math.round(x), hy + 3.6, 5, 1.8);
      }
      ctx.restore();
    } else if (st === 'error') {
      ctx.fillStyle = pal.err;
      ctx.fillRect(Math.round(x - 1.5), Math.round(y - 11), 3, 6);
      ctx.fillRect(Math.round(x - 1.5), Math.round(y - 3), 3, 2.5);
    } else if (st === 'doze') {
      const f = reduced ? 0.35 : (t * 0.55) % 1;
      ctx.save();
      ctx.fillStyle = pal.inkMid;
      ctx.globalAlpha = 1 - f;
      ctx.font = '600 10px Consolas,monospace';
      ctx.fillText('z', Math.round(x + 9 + f * 5), Math.round(y - f * 10));
      ctx.restore();
    }
  }

  function headAccessoryLift(acc) {
    const head = (acc && typeof acc === 'object') ? acc.head : acc;
    return (head === 'beret' || head === 'halo' || head === 'crown') ? 6 : 0;
  }

  // Module D: Crisp Pure-Code Dual-Slot Micro-Accessories (Head/Eye + Neck/Collar, 4-Form Fitted)
  function drawAccessory(ctx, id, geom, px, pal, accOrOutfit, t, reduced) {
    if (!accOrOutfit || !geom) return;
    let head = 'none', neck = 'none';
    if (typeof accOrOutfit === 'object') {
      head = accOrOutfit.head || 'none';
      neck = accOrOutfit.neck || 'none';
    } else if (accOrOutfit !== 'none') {
      const def = ACCESSORIES[accOrOutfit];
      if (def?.slot === 'neck') neck = accOrOutfit;
      else head = accOrOutfit;
    }
    if (head === 'none' && neck === 'none') return;
    const gold = pal.isLight ? '#b45309' : '#eab308';
    const goldHi = pal.isLight ? '#d97706' : '#fef08a';
    const velvet = pal.isLight ? '#334155' : '#312e4a';
    const velvetEdge = pal.isLight ? '#1e293b' : '#5b5685';

    if (id === 'terminal') {
      const mx = Math.round(geom.x + geom.w / 2);
      if (neck === 'scarf') {
        ctx.fillStyle = pal.hasCustomTint ? pal.fx : pal.amber;
        ctx.fillRect(Math.round(geom.x + 5), Math.round(geom.y + geom.h - 4), Math.round(geom.w - 10), 1.5);
      } else if (neck === 'bowtie') {
        const by = Math.round(geom.y + geom.h - 5);
        ctx.fillStyle = pal.fx;
        ctx.fillRect(mx - 5, by, 4, 3);
        ctx.fillRect(mx + 1, by, 4, 3);
        ctx.fillStyle = goldHi;
        ctx.fillRect(mx - 1, by + 0.5, 2, 2);
      } else if (neck === 'chain') {
        const bx = Math.round(geom.x + geom.w - 9), by = Math.round(geom.y + geom.h - 6);
        ctx.fillStyle = gold;
        ctx.fillRect(bx, by, 6, 3.5);
        ctx.fillStyle = goldHi;
        ctx.fillRect(bx + 1, by + 1, 2, 1.5);
      } else if (neck === 'cape') {
        const sway = reduced ? 0 : Math.round(Math.sin(t * 3.4) * 0.8);
        ctx.fillStyle = velvet;
        ctx.fillRect(Math.round(geom.x - 3), Math.round(geom.y + 13 + sway), 3, 13);
        ctx.fillRect(Math.round(geom.x + geom.w), Math.round(geom.y + 13 - sway), 3, 13);
        ctx.fillStyle = pal.fx;
        ctx.fillRect(Math.round(geom.x - 2.5), Math.round(geom.y + 15 + sway), 1.5, 8);
        ctx.fillRect(Math.round(geom.x + geom.w + 1), Math.round(geom.y + 15 - sway), 1.5, 8);
      }
      if (head === 'glasses') {
        ctx.save();
        ctx.strokeStyle = pal.hasCustomTint ? pal.fx : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(geom.sx + geom.sw - 8, geom.sy + 2);
        ctx.lineTo(geom.sx + geom.sw - 2, geom.sy + 8);
        ctx.stroke();
        ctx.restore();
      } else if (head === 'headset') {
        ctx.fillStyle = pal.inkMid;
        ctx.fillRect(Math.round(geom.x - 2.5), Math.round(geom.y + 9), 2.5, 11);
        ctx.fillRect(Math.round(geom.x + geom.w), Math.round(geom.y + 9), 2.5, 11);
        ctx.fillStyle = pal.fx;
        ctx.fillRect(Math.round(geom.x - 2), Math.round(geom.y + 12), 1.4, 5);
        ctx.fillRect(Math.round(geom.x + geom.w + 0.6), Math.round(geom.y + 12), 1.4, 5);
      } else if (head === 'beret') {
        ctx.fillStyle = velvet;
        ctx.fillRect(Math.round(geom.x + 8), Math.round(geom.y - 3), Math.round(geom.w - 14), 3);
        ctx.fillStyle = velvetEdge;
        ctx.fillRect(Math.round(geom.x + 11), Math.round(geom.y - 5), Math.round(geom.w - 22), 2);
        ctx.fillStyle = gold;
        ctx.fillRect(Math.round(geom.x + geom.w - 10), Math.round(geom.y - 2.5), 2, 2);
      } else if (head === 'halo') {
        const bob = reduced ? 0 : Math.round(Math.sin(t * 2.8) * 1);
        const hy = Math.round(geom.y - 7 + bob);
        ctx.fillStyle = pal.fx;
        ctx.fillRect(mx - 8, hy, 16, 1.5);
        ctx.fillStyle = goldHi;
        ctx.fillRect(mx - 10, hy + 1, 2, 1.5);
        ctx.fillRect(mx + 8, hy + 1, 2, 1.5);
      } else if (head === 'crown') {
        const cy = Math.round(geom.y - 5);
        ctx.fillStyle = gold;
        ctx.fillRect(mx - 6, cy + 3, 12, 2.5);
        ctx.fillRect(mx - 6, cy + 1, 2.5, 2.5);
        ctx.fillRect(mx - 1.5, cy, 3, 3.5);
        ctx.fillRect(mx + 3.5, cy + 1, 2.5, 2.5);
        ctx.fillStyle = pal.fx;
        ctx.fillRect(mx - 1, cy + 3.5, 2, 1.5);
      }
      return;
    }

    const { x0, y0, w, eyeY, neckY } = geom;
    const midX = Math.round(x0 + w / 2);

    if (neck === 'scarf' && Number.isFinite(neckY)) {
      const sway = reduced ? 0 : Math.round(Math.sin(t * 4) * 1);
      const sw = Math.round(w * 0.54);
      const sx = Math.round(midX - sw / 2);
      ctx.fillStyle = pal.isLight ? '#b45309' : '#d99058';
      ctx.fillRect(sx, Math.round(neckY), sw, px);
      if (pal.hasCustomTint) {
        ctx.fillStyle = pal.fx;
        ctx.fillRect(sx + 2, Math.round(neckY), sw - 4, 1.2);
      }
      ctx.fillStyle = pal.isLight ? '#92400e' : '#b47444';
      ctx.fillRect(sx + sw - px + sway, Math.round(neckY + px), px, Math.round(px * 1.4));
    } else if (neck === 'bowtie' && Number.isFinite(neckY)) {
      const by = Math.round(neckY);
      ctx.fillStyle = pal.fx;
      ctx.fillRect(midX - 2 * px, by, Math.round(1.6 * px), px + 1);
      ctx.fillRect(midX + Math.round(0.4 * px), by, Math.round(1.6 * px), px + 1);
      ctx.fillStyle = goldHi;
      ctx.fillRect(midX - Math.round(0.4 * px), by + 0.5, Math.max(2, Math.round(0.8 * px)), px);
    } else if (neck === 'chain' && Number.isFinite(neckY)) {
      const ny = Math.round(neckY);
      ctx.fillStyle = gold;
      ctx.fillRect(midX - 2 * px, ny, px, 1.5);
      ctx.fillRect(midX - px, ny + 1.5, px, 1.5);
      ctx.fillRect(midX, ny + 2.5, px, 1.5);
      ctx.fillRect(midX + px, ny + 1.5, px, 1.5);
      ctx.fillStyle = goldHi;
      ctx.fillRect(midX - 1, ny + 3, 3, 3);
    } else if (neck === 'cape' && Number.isFinite(neckY)) {
      const sway = reduced ? 0 : Math.round(Math.sin(t * 3.8) * 1);
      const ny = Math.round(neckY);
      const cw = Math.round(w * 0.34);
      ctx.fillStyle = velvet;
      ctx.fillRect(midX - cw - 2, ny, 3.5, Math.round(px * 2.6 + sway));
      ctx.fillRect(midX + cw - 1.5, ny, 3.5, Math.round(px * 2.6 - sway));
      ctx.fillStyle = velvetEdge;
      ctx.fillRect(midX - cw, ny, cw * 2, Math.max(2, Math.round(px * 0.7)));
      ctx.fillStyle = gold;
      ctx.fillRect(midX - 1.5, ny, 3, Math.max(2, Math.round(px * 0.7)));
    }

    if (head === 'glasses' && Number.isFinite(eyeY)) {
      ctx.strokeStyle = pal.isLight ? '#3f3f46' : '#d4d4d8';
      ctx.lineWidth = 1;
      const fw = Math.round(2 * px + 3), fh = Math.round(2 * px + 2);
      const lx = Math.round(geom.exL - 1.5), rx = Math.round(geom.exR - 1.5), fy = Math.round(eyeY - 1);
      ctx.strokeRect(lx + 0.5, fy + 0.5, fw, fh);
      ctx.strokeRect(rx + 0.5, fy + 0.5, fw, fh);
      ctx.beginPath();
      ctx.moveTo(lx + fw + 0.5, fy + Math.round(fh / 2) + 0.5);
      ctx.lineTo(rx + 0.5, fy + Math.round(fh / 2) + 0.5);
      ctx.stroke();
      ctx.fillStyle = pal.fx;
      ctx.fillRect(lx + 2, fy + 2, 1.5, 1.5);
      ctx.fillRect(rx + 2, fy + 2, 1.5, 1.5);
    } else if (head === 'headset') {
      ctx.strokeStyle = pal.isLight ? '#27272a' : '#d4d4d8';
      ctx.lineWidth = 1.6;
      const archR = Math.round(w * 0.36);
      ctx.beginPath();
      ctx.arc(midX, y0 + 4.5 * px, archR, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.fillStyle = pal.fx;
      ctx.fillRect(Math.round(midX - archR - 1.5), Math.round(y0 + 4 * px), 2.5, Math.round(2 * px));
      ctx.fillRect(Math.round(midX + archR - 1), Math.round(y0 + 4 * px), 2.5, Math.round(2 * px));
    } else if (head === 'beret') {
      const by = Math.round(y0 - px + 1);
      ctx.fillStyle = velvet;
      ctx.fillRect(midX - 2.5 * px, by, 5.5 * px, px + 1);
      ctx.fillStyle = velvetEdge;
      ctx.fillRect(midX - 1.5 * px, by - px + 1, 3.8 * px, px);
      ctx.fillStyle = gold;
      ctx.fillRect(midX + 0.6 * px, by - px - 1, 2, 2);
    } else if (head === 'halo') {
      const bob = reduced ? 0 : Math.round(Math.sin(t * 2.8) * 1);
      const hy = Math.round(y0 - 2 * px + bob);
      ctx.fillStyle = pal.fx;
      ctx.fillRect(midX - 2.5 * px, hy, 5 * px, 1.5);
      ctx.fillStyle = goldHi;
      ctx.fillRect(midX - 3 * px, hy + 1, 2, 1.5);
      ctx.fillRect(midX + 2.5 * px, hy + 1, 2, 1.5);
    } else if (head === 'crown') {
      const cy = Math.round(y0 - px - 1);
      ctx.fillStyle = gold;
      ctx.fillRect(midX - 2 * px, cy + px, 4 * px, Math.max(2, px - 0.5));
      ctx.fillRect(midX - 2 * px, cy + 1, Math.max(2, px - 0.5), px);
      ctx.fillRect(midX - Math.round(px * 0.5), cy, Math.max(2, px), px + 1);
      ctx.fillRect(midX + px + 1, cy + 1, Math.max(2, px - 0.5), px);
      ctx.fillStyle = pal.fx;
      ctx.fillRect(midX - 1, cy + px + 0.5, 2, 1.5);
    }
  }

  // 1. Mini Dot-Matrix Hardware Terminal (Classic Industrial Form + Subtle Contact Shadow & 3-Frame Blink)
  function drawTerminal(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env = {}) {
    const isPerch = st === 'perch';
    const shakeX = (!reduced && st === 'error') ? Math.round(Math.sin(t * 42) * 2) : 0;
    const rate = env.speedRate || 1;
    const bob = reduced ? 0 : (st === 'joy' ? -Math.abs(Math.sin(t * 7)) * 6 : (st === 'typing' ? -Math.abs(Math.sin(t * 12 * rate)) * 1.3 : (isPerch ? Math.sin(t * 2.1) * 0.45 : 0)));
    const w = 44 * s, h = (isPerch ? 28 : 36) * s;
    const x = Math.round(cx - w / 2 + shakeX);
    const y = Math.round(isPerch ? (rimY - h + 1.5 * s + bob) : (rimY - h - 2.5 * s + bob));

    if (!isPerch) drawContactShadow(ctx, cx + shakeX, rimY, 19 * s, (env.jumpY || 0) + (st === 'joy' ? bob : 0), pal);

    // Antenna + status LED
    const antSway = (isPerch && !reduced) ? Math.sin(t * 2.2) * 1.4 * s : 0;
    ctx.strokeStyle = pal.inkMid;
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(x + 11 * s, y);
    ctx.lineTo(x + 11 * s + antSway, y - 6 * s);
    ctx.stroke();
    const ledCol = st === 'error' || env.ctxCritical ? pal.err
      : (env.ctxHigh || env.stalled ? pal.amber
        : (st === 'tool' || st === 'thinking' || env.pomoActive || pal.hasCustomTint ? pal.fx
          : (st === 'joy' ? pal.ok : pal.inkMid)));
    const ledX = Math.round(x + 11 * s + antSway), ledY = Math.round(y - 7.5 * s);
    if (env.petFx !== false && ((st !== 'idle' && !isPerch) || env.pomoActive)) {
      const pulse = reduced ? 1 : (Math.floor(t * 3.5) % 2 === 0 ? 0.72 : 0.34);
      ctx.save();
      ctx.fillStyle = ledCol;
      ctx.globalAlpha = pulse;
      ctx.fillRect(ledX - 1, ledY - 4, 2, 2);
      ctx.fillRect(ledX - 4, ledY - 1, 2, 2);
      ctx.fillRect(ledX + 2, ledY - 1, 2, 2);
      ctx.restore();
    }
    ctx.fillStyle = ledCol;
    ctx.fillRect(ledX - 2, ledY - 2, Math.max(3, Math.round(4 * s)), Math.max(3, Math.round(4 * s)));

    // Rubber feet grounded flush on rimY (non-perch)
    if (!isPerch) {
      ctx.fillStyle = pal.inkMid;
      ctx.fillRect(x + 7 * s, Math.round(y + h), 7 * s, 2.5 * s);
      ctx.fillRect(x + w - 14 * s, Math.round(y + h), 7 * s, 2.5 * s);
    }

    // Matte chassis
    ctx.fillStyle = pal.shell;
    ctx.strokeStyle = pal.shellStroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 7 * s);
    ctx.fill();
    ctx.stroke();

    // Specular top bevel
    ctx.fillStyle = pal.bevel;
    ctx.fillRect(x + 5 * s, y + 1.5, w - 10 * s, 1);

    // Inset OLED Dot-Matrix Screen
    const sx = x + 6 * s, sy = y + (isPerch ? 4.5 : 6) * s, sw = w - 12 * s, sh = (isPerch ? 18 : 20) * s;
    ctx.fillStyle = pal.screen;
    ctx.beginPath();
    ctx.roundRect(sx, sy, sw, sh, 4 * s);
    ctx.fill();

    // Speaker vents & rotary knob (normal) OR twin rail-gripping clamp paws (perch)
    if (isPerch) {
      const gw = Math.round(7.5 * s), gh = Math.round(4.8 * s);
      const gy0 = Math.round(rimY - 0.5);
      for (const gx0 of [Math.round(x + 6.5 * s), Math.round(x + w - 6.5 * s - gw)]) {
        ctx.fillStyle = pal.shell;
        ctx.strokeStyle = pal.shellStroke;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(gx0 + 0.5, gy0 + 0.5, gw - 1, gh - 1, 2.2 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.bevel;
        ctx.fillRect(gx0 + 2, gy0 + 1.5, gw - 4, 1);
      }
    } else {
      ctx.fillStyle = pal.inkSoft;
      for (let i = 0; i < 3; i++) ctx.fillRect(x + (8 + i * 4) * s, y + 30 * s, 2 * s, 2 * s);
      ctx.beginPath();
      ctx.arc(x + w - 10 * s, y + 31 * s, 2.1 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // OLED Content: Pomodoro MM:SS or Live Telemetry HUD Mode (auto-enabled in duo-division!) vs Expressive Pixel Eyes
    const p = Math.max(1.5, 2 * s);
    const scx = sx + sw / 2, scy = sy + sh / 2;
    const showHud = Boolean((env.terminalHud || env.duoHudAuto || env.pomoActive) && st !== 'error' && !pet && st !== 'joy');

    if (showHud) {
      const fp = Math.max(1.2, Math.round(1.5 * s * 2) / 2);
      if (env.pomoActive) {
        const rem = Math.max(0, Math.ceil(env.pomoRemainSec || 0));
        const mm = String(Math.floor(rem / 60)).padStart(2, '0');
        const ss = String(rem % 60).padStart(2, '0');
        drawPixelText(ctx, `${mm}:${ss}`, scx, scy - 1.5 * s, fp, env.pomoKind === 'break' ? pal.ok : pal.screenPx);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(sx + 3 * s, sy + sh - 3.5 * s, sw - 6 * s, 1.5 * s);
        ctx.fillStyle = env.pomoKind === 'break' ? pal.ok : pal.accent;
        ctx.fillRect(sx + 3 * s, sy + sh - 3.5 * s, Math.round((sw - 6 * s) * Math.max(0, Math.min(1, env.pomoProgress || 0))), 1.5 * s);
      } else {
        const hasCtx = env.hasCtx !== false && env.contextPct !== null && Number.isFinite(env.contextPct);
        const showTps = hasCtx && (st === 'typing' || st === 'tool') && (env.speedTps > 0) && (Math.floor(t / 4) % 2 === 0);
        const label = !hasCtx
          ? '--'
          : (showTps
            ? `${Math.min(999, Math.round(env.speedTps))}t`
            : `${Math.min(100, Math.round(env.contextPct || 0))}%`);
        const col = (!showTps && env.ctxHigh) ? pal.amber : pal.screenPx;
        drawPixelText(ctx, label, scx, scy - 1.5 * s, fp, col);
        const barFill = !hasCtx ? 0 : (showTps ? Math.min(1, (env.speedTps || 0) / 100) : Math.min(1, (env.contextPct || 0) / 100));
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(sx + 3 * s, sy + sh - 3.5 * s, sw - 6 * s, 1.5 * s);
        if (barFill > 0) {
          ctx.fillStyle = (!showTps && env.ctxCritical) ? pal.err : (showTps ? pal.accent : (env.ctxHigh ? pal.amber : pal.screenPx));
          ctx.fillRect(sx + 3 * s, sy + sh - 3.5 * s, Math.max(2, Math.round((sw - 6 * s) * barFill)), 1.5 * s);
        }
      }
    } else {
      const blinkStage = getBlinkStage(t, 3.6, reduced, st);
      ctx.fillStyle = pal.screenPx;

      if (env.habit === 'ecg' && st === 'idle' && !pet) {
        // Idle habit: subtle miniature ECG pulse wave sweeping across OLED
        const prog = reduced ? 0.6 : ((t * 1.1) % 1);
        ctx.strokeStyle = pal.screenPx;
        ctx.lineWidth = Math.max(1.2, 1.3 * s);
        ctx.beginPath();
        const pts = [[0,0],[0.26,0],[0.38,-4.5],[0.52,4.5],[0.64,-2.2],[0.78,0],[1,0]];
        const maxX = sx + 4 * s + (sw - 8 * s) * Math.min(1, prog * 1.35);
        for (let i = 0; i < pts.length; i++) {
          const px0 = sx + 4 * s + pts[i][0] * (sw - 8 * s);
          const py0 = scy + pts[i][1] * s;
          if (px0 > maxX) break;
          if (i === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
        }
        ctx.stroke();
      } else if (st === 'tool') {
        const tk = env.toolKey || 'cmd';
        if (tk === 'edit') {
          const prog = reduced ? 0.65 : ((t * 1.4) % 1);
          const lx = sx + 5 * s, ly = scy + 3 * s, lw = (sw - 10 * s) * prog;
          ctx.fillStyle = pal.accent;
          ctx.fillRect(lx, ly, lw, p);
          ctx.fillStyle = pal.screenPx;
          ctx.fillRect(lx + lw, ly - 3 * s, p, 3 * s);
        } else if (tk === 'read') {
          const scan = sx + 4 * s + ((reduced ? 0.5 : (0.5 + 0.5 * Math.sin(t * 5))) * (sw - 10 * s));
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(sx + 5 * s, scy - 4 * s, sw - 10 * s, p * 0.8);
          ctx.fillRect(sx + 5 * s, scy, sw - 14 * s, p * 0.8);
          ctx.fillRect(sx + 5 * s, scy + 4 * s, sw - 12 * s, p * 0.8);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(scan, sy + 2 * s, p, sh - 4 * s);
        } else if (tk === 'test') {
          const step = Math.floor(t * 4) % 3;
          for (let i = 0; i < 3; i++) {
            ctx.fillStyle = i <= step ? pal.ok : '#52525b';
            ctx.fillRect(scx + (-8 + i * 7) * s, scy - 1 * s, 3 * s, 3 * s);
          }
        } else {
          ctx.fillRect(sx + 6 * s, scy - 4 * s, p, p);
          ctx.fillRect(sx + 8 * s, scy - 2 * s, p, p);
          ctx.fillRect(sx + 10 * s, scy, p, p);
          ctx.fillRect(sx + 8 * s, scy + 2 * s, p, p);
          ctx.fillRect(sx + 6 * s, scy + 4 * s, p, p);
          if (reduced || Math.floor(t * 4) % 2 === 0) {
            ctx.fillStyle = pal.accent;
            ctx.fillRect(sx + 15 * s, scy + 2 * s, 7 * s, p);
          }
        }
      } else if (st === 'thinking') {
        for (let i = 0; i < 3; i++) {
          const dy = reduced ? 0 : Math.round(Math.sin(t * 6 - i * 1.1) * 3 * s);
          ctx.fillStyle = i === 1 ? pal.accent : pal.screenPx;
          ctx.fillRect(scx + (-8 + i * 7) * s, scy - 1 * s + dy, 3 * s, 3 * s);
        }
      } else if (st === 'error') {
        // 1B: Crisp 3x3 coral-red dizzy X X + subtle glitch scan bar
        ctx.fillStyle = '#fb7185';
        for (const ox of [-9, 3]) {
          ctx.fillRect(scx + ox * s, scy - 3 * s, p, p);
          ctx.fillRect(scx + (ox + 4) * s, scy - 3 * s, p, p);
          ctx.fillRect(scx + (ox + 2) * s, scy - 1 * s, p, p);
          ctx.fillRect(scx + ox * s, scy + 1 * s, p, p);
          ctx.fillRect(scx + (ox + 4) * s, scy + 1 * s, p, p);
        }
        ctx.fillStyle = 'rgba(251,113,133,0.35)';
        ctx.fillRect(sx + 3 * s, scy + 5 * s, sw - 6 * s, Math.max(1.2, 1.5 * s));
      } else if (pet || st === 'joy') {
        for (const ox of [-8, 4]) {
          ctx.fillRect(scx + ox * s, scy, p, p);
          ctx.fillRect(scx + (ox + 2) * s, scy - 2 * s, p, p);
          ctx.fillRect(scx + (ox + 4) * s, scy, p, p);
        }
      } else if (st === 'doze' || blinkStage === 2) {
        ctx.fillStyle = st === 'doze' ? '#71717a' : pal.screenPx;
        ctx.fillRect(scx - 9 * s, scy, 6 * s, p);
        ctx.fillRect(scx + 3 * s, scy, 6 * s, p);
      } else if (blinkStage === 1) {
        ctx.fillRect(scx - 8 * s, scy - 1 * s, 4 * s, 3 * s);
        ctx.fillRect(scx + 4 * s, scy - 1 * s, 4 * s, 3 * s);
      } else {
        const gx = (st === 'typing' && !reduced) ? Math.round(Math.sin(t * 10 * rate) * 3 * s) : Math.round(lookX * 2.5 * s);
        const gy = (st === 'idle' || st === 'perch') ? Math.round(lookY * 1.5 * s) : 0;
        ctx.fillRect(scx - 8 * s + gx, scy - 3 * s + gy, 4 * s, 6 * s);
        ctx.fillRect(scx + 4 * s + gx, scy - 3 * s + gy, 4 * s, 6 * s);
        if (env.yawn) ctx.fillRect(scx - 1.5 * s, scy + 4 * s, 3 * s, 2.5 * s);
      }
    }

    // Terminal HUD toggle scanline flash FX
    if (env.petFx !== false && env.hudFlashProg > 0 && env.hudFlashProg < 1) {
      ctx.save();
      const scanY = sy + env.hudFlashProg * sh;
      ctx.fillStyle = `rgba(${pal.fxRgb},${((1 - env.hudFlashProg) * 0.68).toFixed(2)})`;
      ctx.fillRect(sx + 1, scanY, sw - 2, 2.2 * s);
      ctx.restore();
    }
    drawAccessory(ctx, 'terminal', { x, y, w, h, sx, sy, sw, sh }, p, pal, env.outfit || env.accessory, t, reduced);
    const lift = headAccessoryLift(env.outfit || env.accessory) * s;
    drawOverheadState(ctx, cx + shakeX, y - 9 * s - lift, t, st, pal, reduced, { ...env, isTerminal: true });
    return { top: y - 8 * s - lift };
  }

  // 2. Classic Obsidian Black Cat (Original Beloved 16x13 Silhouette + Pure Black Belly + Redesigned Soft Rounded Big-Pupil Eyes + ω Mouth)
  function drawCat(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env = {}) {
    const px = Math.max(2, Math.round(3 * s));
    const rate = env.speedRate || 1;
    const isPerch = st === 'perch';
    const blinkStage = getBlinkStage(t, 3.8, reduced, st);
    const earTwitch = !reduced && (st === 'idle' || isPerch) && ((t % 5.1 > 4.92) || (env.habit === 'ear' && Math.floor(t * 7) % 2 === 0));
    const walkStep = (!reduced && st === 'walk') ? Math.floor(t * 3.8) % 2 : 0;
    const typingStep = (!reduced && st === 'typing') ? Math.floor(t * 9 * rate) % 2 : walkStep;
    const shakeX = (!reduced && st === 'error') ? Math.round(Math.sin(t * 42) * 2) : 0;
    const yOff = (!reduced && st === 'joy') ? -Math.abs(Math.sin(t * 7)) * 7 * s : 0;
    const isStretch = st === 'stretch';

    if (!isPerch) drawContactShadow(ctx, cx + shakeX, rimY, 19 * s, (env.jumpY || 0) + yOff, pal);

    ctx.save();
    if (env.facing === -1) {
      ctx.translate(cx + shakeX, 0);
      ctx.scale(-1, 1);
      ctx.translate(-(cx + shakeX), 0);
    }

    // Classic articulated tail (2J: startled upright bristled tail on error; tucked behind rail on perch)
    const tailPhase = reduced ? 0 : Math.sin(t * (st === 'typing' || st === 'joy' ? 8 * rate : 2.5));
    const tx = Math.round(cx + 6 * px + shakeX);
    const ty = Math.round(rimY - 3 * px + yOff);
    if (!isPerch) {
      ctx.fillStyle = pal.isLight ? '#141417' : '#9ca3af';
      if (isStretch) {
        for (let i = 0; i < 6; i++) ctx.fillRect(tx + (i > 3 ? -px : 0), ty - i * px, px, px);
      } else if (st === 'error') {
        ctx.fillRect(tx, ty, px, px);
        ctx.fillRect(tx + px, ty - px * 4, Math.round(px * 1.5), Math.round(px * 4.5));
        ctx.fillStyle = pal.isLight ? '#3f3f46' : '#0c0c0e';
        ctx.fillRect(tx + px + Math.round(px * 0.5), ty - px * 3, Math.max(1.5, Math.round(px * 0.5)), px * 2);
      } else {
        ctx.fillRect(tx, ty, px, px);
        ctx.fillRect(tx + px, ty - px, px, px);
        ctx.fillRect(tx + px * (tailPhase > 0.2 ? 2 : 1), ty - px * 2, px, px);
        ctx.fillRect(tx + px * (tailPhase > 0.2 ? 2 : (tailPhase < -0.2 ? 0 : 1)), ty - px * 3, px, px);
      }
    }

    const rows = isStretch ? [
      '................',
      '......OOOOOO....',
      '.....ObbbbbbO...',
      '..OO.ObbbbbbbO..',
      '.OeeOObbbbbbbbO.',
      'ObbbbbbbbbbbbbO.',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'OObbbbbbbbbbbbbO',
      '..OOOOO...ObbbO.',
      '..........OOOO..'
    ] : isPerch ? [
      earTwitch ? '..O..........OO.' : '..OO........OO..',
      '.OeeO......OeeO.',
      '.ObbOOOOOOOObbO.',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      '.ObbbbbbbbbbbbO.',
      '.OObbOOOOOObbOO.',
      '.ObbO......ObbO.',
      '..OO........OO..'
    ] : st === 'doze' ? [
      '................',
      '................',
      '................',
      '..OO........OO..',
      '.OeeO......OeeO.',
      '.ObbOOOOOOOObbO.',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      '.ObbbbbbbbbbbbO.',
      '..OOOOOOOOOOOO..'
    ] : [
      earTwitch ? '..O..........OO.' : '..OO........OO..',
      '.OeeO......OeeO.',
      '.ObbOOOOOOOObbO.',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      '.ObbbbbbbbbbbbO.',
      '..ObbbbbbbbbbO..',
      '..ObbbbbbbbbbO..',
      '..ObbbbbbbbbbO..',
      typingStep ? '..OO.ObbbbO.OO..' : '..ObbObbbbObbO..',
      '..OOO.OOOO.OOO..'
    ];

    const map = pal.isLight
      ? { O: '#111113', b: '#141417', e: '#3f3f46' }
      : { O: '#a1a1aa', b: '#0c0c0e', e: '#27272a' };
    const box = drawMatrix(ctx, rows, cx + shakeX, rimY + yOff + (isPerch ? 2 * px : 0), px, map);

    // Crisp classic pixel bean eyes (2x2 pure-white pixel block + grounded 1x1.2 black pupil pixel, zero round eyes & zero hollow-box look)
    const canGaze = !isStretch && st !== 'doze' && st !== 'error';
    const gazeX = canGaze ? Math.round(lookX * 1.6 * (env.facing || 1)) : 0;
    const gazeY = canGaze ? Math.round(lookY * 1.0) : 0;
    const exL = box.x0 + (isStretch ? 2 : 4) * px + gazeX;
    const exR = box.x0 + (isStretch ? 7 : 10) * px + gazeX;
    const ey = box.y0 + (isStretch ? 5 : (isPerch ? 4 : (st === 'doze' ? 7 : 5))) * px + gazeY;

    const drawPixelBeanEye = (x, y, _isRight = false, halfClosed = false) => {
      const ew = 2 * px;
      const eh = Math.round(1.9 * px);
      const pw = px;
      const lookLeft = canGaze && (lookX * (env.facing || 1) < -0.25);
      const pupilX = lookLeft ? x : (x + ew - pw);
      if (halfClosed) {
        const hh = Math.max(2, px);
        ctx.fillStyle = pal.catEye;
        ctx.fillRect(x, y + eh - hh, ew, hh);
        ctx.fillStyle = pal.catPupil;
        ctx.fillRect(pupilX, y + eh - hh, pw, hh);
        return;
      }
      // Option C: classic 2x2 Japanese two-tone pixel bean eye (parallel sclera + full-height black pupil shifting left/right with gaze)
      ctx.fillStyle = pal.catEye;
      ctx.fillRect(x, y, ew, eh);
      ctx.fillStyle = pal.catPupil;
      ctx.fillRect(pupilX, y, pw, eh);
    };

    if (st === 'tool') {
      const scanOff = reduced ? 0 : (Math.floor(t * 5) % 2 === 0 ? -1 : 1);
      drawPixelBeanEye(exL + scanOff, ey, false, false);
      drawPixelBeanEye(exR + scanOff, ey, true, false);
    } else if (pet || st === 'joy' || isStretch) {
      ctx.fillStyle = pal.catEye;
      for (const x of [exL, exR]) {
        ctx.fillRect(x, ey + px, px, px);
        ctx.fillRect(x + px, ey, px, px);
        ctx.fillRect(x + 2 * px, ey + px, px, px);
      }
    } else if (st === 'error') {
      // 2J: Silver furrowed anxious brows (\ /) + classic Option C bean eyes + crisp blue sweat
      ctx.fillStyle = '#e4e4e7';
      ctx.fillRect(exL, ey - px, px, Math.max(1.5, Math.round(px * 0.65)));
      ctx.fillRect(exL + px, ey - Math.round(px * 0.5), px, Math.max(1.5, Math.round(px * 0.65)));
      ctx.fillRect(exR + px, ey - px, px, Math.max(1.5, Math.round(px * 0.65)));
      ctx.fillRect(exR, ey - Math.round(px * 0.5), px, Math.max(1.5, Math.round(px * 0.65)));
      const eh = Math.max(4, Math.round(px * 1.65));
      ctx.fillStyle = pal.catEye;
      ctx.fillRect(exL, ey + 1, 2 * px, eh);
      ctx.fillRect(exR, ey + 1, 2 * px, eh);
      ctx.fillStyle = pal.catPupil;
      ctx.fillRect(exL + px, ey + 1, px, eh);
      ctx.fillRect(exR, ey + 1, px, eh);
      const swX = Math.round(exR + 2.5 * px), swY = Math.round(ey - px * 0.6);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(swX, swY, 2, 4);
      ctx.fillRect(swX - 1, swY + 2, 4, 2.5);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(swX, swY + 2, 1.5, 1.5);
    } else if (blinkStage === 2 || st === 'doze') {
      ctx.fillStyle = pal.catEye;
      ctx.fillRect(exL, ey + px, 2 * px, Math.max(2, Math.round(px * 0.65)));
      ctx.fillRect(exR, ey + px, 2 * px, Math.max(2, Math.round(px * 0.65)));
    } else {
      drawPixelBeanEye(exL, ey, false, blinkStage === 1);
      drawPixelBeanEye(exR, ey, true, blinkStage === 1);
    }

    // Crisp monochrome pixel ω (cat mouth) right below eyes
    const mp = Math.max(1.5, Math.round(px * 0.56));
    const mcx = Math.round(box.x0 + (isStretch ? 5.5 : 8) * px + gazeX * 0.45);
    const mcy = Math.round(box.y0 + (isStretch ? 7.3 : (isPerch ? 6.1 : (st === 'doze' ? 9.2 : 7.3))) * px + gazeY * 0.45);
    if (env.yawn && st === 'idle') {
      ctx.fillStyle = pal.catMouth;
      ctx.fillRect(Math.round(mcx - mp), mcy, Math.round(mp * 2), Math.round(mp * 1.8));
    } else if (st === 'error') {
      // 2J: Tight inverted ∧ anxious cat mouth
      ctx.fillStyle = pal.catMouth;
      ctx.fillRect(Math.round(mcx - 1.6 * mp), Math.round(mcy + mp), mp, mp);
      ctx.fillRect(Math.round(mcx - 0.5 * mp), mcy, mp, mp);
      ctx.fillRect(Math.round(mcx + 0.6 * mp), Math.round(mcy + mp), mp, mp);
    } else {
      ctx.fillStyle = pal.catMouth;
      ctx.fillRect(Math.round(mcx - 2.5 * mp), mcy, mp, mp);
      ctx.fillRect(Math.round(mcx - 1.5 * mp), Math.round(mcy + mp), mp, mp);
      ctx.fillRect(Math.round(mcx - 0.5 * mp), mcy, mp, mp);
      ctx.fillRect(Math.round(mcx + 0.5 * mp), Math.round(mcy + mp), mp, mp);
      ctx.fillRect(Math.round(mcx + 1.5 * mp), mcy, mp, mp);
    }

    if (!isStretch) {
      drawAccessory(ctx, 'cat', { x0: box.x0, y0: box.y0, w: box.w, exL, exR, eyeY: ey, neckY: box.y0 + 8 * px }, px, pal, env.outfit || env.accessory, t, reduced);
    } else if (env.petFx !== false) {
      // Cat stretch signature FX: crisp stepped pixel moonlight arc over arched back
      ctx.save();
      const acx = box.x0 + 8.5 * px, acy = box.y0 + 4.5 * px, ar = 6.2 * px;
      for (let i = 0; i < 7; i++) {
        const ang = Math.PI * (1.16 + (i / 6) * 0.68);
        const alpha = (i === 0 || i === 6) ? 0.38 : 0.78;
        ctx.fillStyle = `rgba(${pal.fxRgb},${alpha})`;
        ctx.fillRect(Math.round(acx + Math.cos(ang) * ar - 1), Math.round(acy + Math.sin(ang) * ar - 1), 2, 2);
      }
      ctx.restore();
    }
    ctx.restore();
    const lift = headAccessoryLift(env.outfit || env.accessory) * s;
    drawOverheadState(ctx, cx + shakeX, box.y0 - 4 - lift, t, st, pal, reduced, env);
    return { top: box.y0 };
  }

  // 3. Classic Monochrome Pixel Penguin (Original Beloved 16x12 Silhouette + Contact Shadow & 3-Frame Blink)
  function drawPenguin(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env = {}) {
    const px = Math.max(2, Math.round(3 * s));
    const rate = env.speedRate || 1;
    const shakeX = (!reduced && st === 'error') ? Math.round(Math.sin(t * 42) * 2) : 0;
    const waddle = (!reduced && st === 'walk')
      ? Math.floor(t * 3.6) % 2
      : ((!reduced && (st === 'typing' || st === 'tool' || st === 'joy' || env.habit === 'flap')) ? Math.floor(t * 9 * rate) % 2 : 0);
    const yOff = (!reduced && st === 'joy') ? -Math.abs(Math.sin(t * 7)) * 7 * s : 0;
    const blinkStage = getBlinkStage(t, 3.5, reduced, st);
    const isSlide = st === 'slide';
    const isPerch = st === 'perch';

    if (!isPerch) drawContactShadow(ctx, cx + shakeX, rimY, 17 * s, (env.jumpY || 0) + yOff, pal);

    ctx.save();
    if (env.facing === -1) {
      ctx.translate(cx + shakeX, 0);
      ctx.scale(-1, 1);
      ctx.translate(-(cx + shakeX), 0);
    }

    const rows = isSlide ? [
      '................',
      '................',
      '................',
      '....OOOOOO......',
      '..ObbbbbbbOOO...',
      '.ObwwbbbbbbbbOO.',
      'aObwwwwbbbbbbbbO',
      '.OwwwwwwwwwwwwbO',
      '..OOOOOOOOOOOOaa'
    ] : isPerch ? [
      '....OOOOOOOO....',
      '...ObbbbbbbbO...',
      '..ObbbbbbbbbbO..',
      '..ObwwbbbbwwbO..',
      '..ObwwwwwwwwbO..',
      '..ObwwwaawwwbO..',
      '.OObbwwwwwwbbOO.',
      '.ObbO.OOOO.ObbO.',
      '..OO........OO..'
    ] : st === 'doze' ? [
      '................',
      '....OOOOOOOO....',
      '...ObbbbbbbbO...',
      '..ObwwbbbbwwbO..',
      '..ObwwwwwwwwbO..',
      '..ObwwwaawwwbO..',
      '.ObbwwwwwwwwbbO.',
      '.ObbwwwwwwwwbbO.',
      '..ObbwwwwwwbbO..',
      '...OOaa..aaOO...'
    ] : [
      '....OOOOOOOO....',
      '...ObbbbbbbbO...',
      '..ObbbbbbbbbbO..',
      '..ObwwbbbbwwbO..',
      '..ObwwwwwwwwbO..',
      '..ObwwwaawwwbO..',
      waddle ? 'OObbwwwwwwwwbbOO' : '.ObbwwwwwwwwbbO.',
      waddle ? 'O.bbwwwwwwwwbb.O' : 'ObbbwwwwwwwwbbbO',
      '.ObbwwwwwwwwbbO.',
      '.ObbwwwwwwwwbbO.',
      '..ObbwwwwwwbbO..',
      waddle ? '...OOaa...aaO...' : '...Oaa...aaOO...'
    ];

    const map = pal.isLight
      ? { O: '#18181b', b: '#18181b', w: '#faf9f5', a: '#d97706' }
      : { O: '#e4e4e7', b: '#222227', w: '#f4f4f5', a: '#e5a93c' };
    const box = drawMatrix(ctx, rows, cx + shakeX, rimY + yOff + (isPerch ? 2 * px : 0), px, map);

    const gx = (st === 'idle' || isPerch) ? Math.round(lookX * 1.5 * (env.facing || 1)) : 0;
    const gy = (st === 'idle' || isPerch) ? Math.round(lookY * 0.8) : 0;
    const exL = box.x0 + (isSlide ? 3 : 4) * px + gx;
    const exR = box.x0 + (isSlide ? 6 : 10) * px + gx;
    const ey = box.y0 + (isSlide ? 5 : (isPerch ? 3 : 4)) * px + gy;

    if (st === 'tool') {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL, ey, px + 1, 2 * px - 1);
      ctx.fillRect(exR + 1, ey, px + 1, 2 * px - 1);
      ctx.fillStyle = pal.fx;
      ctx.fillRect(exL, ey, 2, 2);
      ctx.fillRect(exR + 1, ey, 2, 2);
    } else if (pet || st === 'joy' || isSlide) {
      ctx.fillStyle = pal.petEye;
      for (const x of (isSlide ? [exL] : [exL, exR])) {
        ctx.fillRect(x, ey + px, px, px);
        ctx.fillRect(x + px, ey, px, px);
      }
    } else if (st === 'error') {
      // 3D: Cute T_T teary pixel eyes with high-contrast blue tear streams on white face
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL, ey + 1, 2 * px, Math.max(2, Math.round(px * 0.68)));
      ctx.fillRect(exR, ey + 1, 2 * px, Math.max(2, Math.round(px * 0.68)));
      const tw = Math.max(2, Math.round(px * 0.68));
      const th = Math.round(px * 1.65);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(exL + Math.round(px * 0.6), ey + 1 + tw, tw, th);
      ctx.fillRect(exR + Math.round(px * 0.6), ey + 1 + tw, tw, th);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(exL + Math.round(px * 0.6), ey + 1 + tw, tw, Math.max(2, Math.round(th * 0.42)));
      ctx.fillRect(exR + Math.round(px * 0.6), ey + 1 + tw, tw, Math.max(2, Math.round(th * 0.42)));
    } else if (blinkStage === 2 || st === 'doze') {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL, ey + px, 2 * px, Math.max(2, Math.round(px * 0.7)));
      ctx.fillRect(exR, ey + px, 2 * px, Math.max(2, Math.round(px * 0.7)));
    } else if (blinkStage === 1) {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL, ey + Math.round(px * 0.6), px + 1, Math.round(px * 1.1));
      ctx.fillRect(exR + 1, ey + Math.round(px * 0.6), px + 1, Math.round(px * 1.1));
    } else {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL, ey, px + 1, 2 * px - 1);
      ctx.fillRect(exR + 1, ey, px + 1, 2 * px - 1);
    }

    if (!isSlide) {
      drawAccessory(ctx, 'penguin', { x0: box.x0, y0: box.y0, w: box.w, exL, exR, eyeY: ey, neckY: box.y0 + 7 * px }, px, pal, env.outfit || env.accessory, t, reduced);
    }
    ctx.restore();
    const lift = headAccessoryLift(env.outfit || env.accessory) * s;
    drawOverheadState(ctx, cx + shakeX, box.y0 - 4 - lift, t, st, pal, reduced, env);
    return { top: box.y0 - lift };
  }

  // 4. Classic Monochrome Pixel Shiba (Original Beloved 16x12 Silhouette + Contact Shadow & 3-Frame Blink)
  function drawShiba(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env = {}) {
    const px = Math.max(2, Math.round(3 * s));
    const rate = env.speedRate || 1;
    const shakeX = (!reduced && st === 'error') ? Math.round(Math.sin(t * 42) * 2) : 0;
    const step = (!reduced && st === 'walk')
      ? Math.floor(t * 4.0) % 2
      : ((!reduced && (st === 'typing' || st === 'spin')) ? Math.floor(t * 10 * rate) % 2 : 0);
    const yOff = (!reduced && (st === 'joy' || st === 'spin')) ? -Math.abs(Math.sin(t * 9)) * 6 * s : 0;
    const blinkStage = getBlinkStage(t, 3.5, reduced, st);
    const isPerch = st === 'perch';
    const spinDir = (st === 'spin' && !reduced) ? (Math.floor(t * 7) % 2 === 0 ? 1 : -1) : (env.facing || 1);

    if (!isPerch) drawContactShadow(ctx, cx + shakeX, rimY, 19 * s, (env.jumpY || 0) + yOff, pal);

    ctx.save();
    if (spinDir === -1) {
      ctx.translate(cx + shakeX, 0);
      ctx.scale(-1, 1);
      ctx.translate(-(cx + shakeX), 0);
    }

    // Curly wagging tail (4H: startled upright tail on error; tucked behind rail on perch)
    const wag = reduced ? 0 : Math.round(Math.sin(t * (st === 'joy' || st === 'typing' || st === 'spin' || env.habit === 'wag' ? 12 * rate : 4)) * 1.5);
    const tx = Math.round(cx + 5.5 * px + shakeX);
    const ty = Math.round(rimY - 4 * px + yOff + wag);
    if (!isPerch) {
      if (st === 'error') {
        ctx.fillStyle = pal.isLight ? '#52525b' : '#d4d4d8';
        ctx.fillRect(tx + px, ty - px * 2, Math.round(px * 1.5), px * 4);
        ctx.fillStyle = pal.isLight ? '#e4e4e7' : '#faf9f5';
        ctx.fillRect(tx + px, ty - px * 2, Math.round(px * 1.5), px);
        if (pal.isLight) {
          ctx.fillStyle = '#3f3f46';
          ctx.fillRect(tx + px, ty - px * 2, Math.round(px * 1.5), 1);
        }
      } else {
        ctx.fillStyle = pal.isLight ? '#52525b' : '#d4d4d8';
        ctx.fillRect(tx, ty + px, 2 * px, 2 * px);
        ctx.fillRect(tx + px, ty, 2 * px, 2 * px);
        ctx.fillStyle = pal.isLight ? '#faf9f5' : '#27272a';
        ctx.fillRect(tx + px, ty + px, px, px);
      }
    }

    const rows = isPerch ? [
      '..OO........OO..',
      '.ObbO......ObbO.',
      '.ObbOOOOOOOObbO.',
      'ObbbbbbbbbbbbbbO',
      'ObwwbbbbbbbbwwbO',
      'ObwwwwwmmwwwwwbO',
      '.ObwwwwwwwwwwbO.',
      '.OOwwOOOOOOwwOO.',
      '.OwwO......OwwO.',
      '..OO........OO..'
    ] : st === 'doze' ? [
      '................',
      '..OO........OO..',
      '.ObbOOOOOOOObbO.',
      'ObbbbbbbbbbbbbbO',
      'ObwwbbbbbbbbwwbO',
      'ObwwwwwmmwwwwwbO',
      'ObwwwwwwwwwwwwbO',
      '.ObbbwwwwwwbbbO.',
      '..OOOOOOOOOOOO..'
    ] : [
      '..OO........OO..',
      '.ObbO......ObbO.',
      '.ObbOOOOOOOObbO.',
      'ObbbbbbbbbbbbbbO',
      'ObbbbbbbbbbbbbbO',
      'ObwwbbbbbbbbwwbO',
      'ObwwwwwmmwwwwwbO',
      '.ObwwwwwwwwwwbO.',
      '..ObbwwwwwwbbO..',
      '..ObbwwwwwwbbO..',
      step ? '..OO.ObbbbO.OO..' : '..ObbObbbbObbO..',
      '..OOO.OOOO.OOO..'
    ];

    const map = pal.isLight
      ? { O: '#18181b', b: '#52525b', w: '#faf9f5', m: '#18181b' }
      : { O: '#e4e4e7', b: '#71717a', w: '#f4f4f5', m: '#111113' };
    const box = drawMatrix(ctx, rows, cx + shakeX, rimY + yOff + (isPerch ? 2 * px : 0), px, map);

    const gx = (st === 'idle' || isPerch) ? Math.round(lookX * 1.5 * spinDir) : 0;
    const gy = (st === 'idle' || isPerch) ? Math.round(lookY * 0.8) : 0;
    const exL = box.x0 + 4 * px + gx;
    const exR = box.x0 + 10 * px + gx;
    const ey = box.y0 + 4 * px + gy;

    if (st !== 'error') {
      ctx.fillStyle = '#faf9f5';
      ctx.fillRect(exL + 1, ey - px, px, Math.max(1.5, Math.round(px * 0.65)));
      ctx.fillRect(exR + 1, ey - px, px, Math.max(1.5, Math.round(px * 0.65)));
    }

    if (st === 'tool') {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL + 1, ey, px + 1, 2 * px - 1);
      ctx.fillRect(exR + 1, ey, px + 1, 2 * px - 1);
      ctx.fillStyle = pal.fx;
      ctx.fillRect(exL + 1, ey, 2, 2);
      ctx.fillRect(exR + 1, ey, 2, 2);
    } else if (pet || st === 'joy' || st === 'spin') {
      ctx.fillStyle = pal.petEye;
      for (const x of [exL, exR]) {
        ctx.fillRect(x, ey + px, px, px);
        ctx.fillRect(x + px, ey, px, px);
      }
      ctx.fillStyle = pal.amber;
      ctx.fillRect(box.x0 + 7 * px + 1, box.y0 + 7 * px, px + 1, px + 1);
    } else if (st === 'error') {
      // 4H: Furrowed anxious white Shiba brows (\ /) + shrunk dark dot eyes + crisp blue sweat + startled mouth flush
      const bw = Math.max(2, Math.round(px * 0.68));
      ctx.fillStyle = '#faf9f5';
      ctx.fillRect(exL, ey - px, bw, bw);
      ctx.fillRect(exL + bw, ey - px + bw, bw, bw);
      ctx.fillRect(exR + px, ey - px, bw, bw);
      ctx.fillRect(exR + px - bw, ey - px + bw, bw, bw);
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL + 1, ey + 1, px, Math.round(px * 1.35));
      ctx.fillRect(exR + 1, ey + 1, px, Math.round(px * 1.35));
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(box.x0 + 7 * px + 1, box.y0 + 7 * px, px + 1, Math.max(2, Math.round(px * 0.68)));
      const swX = Math.round(exR + 2.6 * px), swY = Math.round(ey - px * 0.5);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(swX, swY, 2, 4);
      ctx.fillRect(swX - 1, swY + 2, 4, 2.5);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(swX, swY + 2, 1.5, 1.5);
    } else if (blinkStage === 2 || st === 'doze') {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL, ey + px, 2 * px, Math.max(2, Math.round(px * 0.7)));
      ctx.fillRect(exR, ey + px, 2 * px, Math.max(2, Math.round(px * 0.7)));
    } else if (blinkStage === 1) {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL + 1, ey + Math.round(px * 0.6), px + 1, Math.round(px * 1.1));
      ctx.fillRect(exR + 1, ey + Math.round(px * 0.6), px + 1, Math.round(px * 1.1));
    } else {
      ctx.fillStyle = pal.petEye;
      ctx.fillRect(exL + 1, ey, px + 1, 2 * px - 1);
      ctx.fillRect(exR + 1, ey, px + 1, 2 * px - 1);
      if (env.yawn) {
        ctx.fillStyle = pal.amber;
        ctx.fillRect(box.x0 + 7 * px + 1, box.y0 + 7 * px, px + 1, px);
      }
    }

    drawAccessory(ctx, 'shiba', { x0: box.x0, y0: box.y0, w: box.w, exL, exR, eyeY: ey, neckY: box.y0 + 8 * px }, px, pal, env.outfit || env.accessory, t, reduced);
    if (st === 'spin' && env.petFx !== false) {
      // Shiba spin signature FX: orbiting discrete pixel whirlwind blocks around paws
      ctx.save();
      const a0 = reduced ? 0 : t * 11;
      for (let i = 0; i < 6; i++) {
        const ang = a0 + i * 0.52;
        const alpha = (0.32 + (i / 5) * 0.56).toFixed(2);
        const wx = Math.round(cx + shakeX + Math.cos(ang) * 20 * s);
        const wy = Math.round(rimY - 3 * s + Math.sin(ang) * 4 * s);
        ctx.fillStyle = `rgba(${pal.fxRgb},${alpha})`;
        ctx.fillRect(wx - 1, wy - 1, i >= 4 ? 3 : 2, 2);
      }
      ctx.restore();
    }
    ctx.restore();
    const lift = headAccessoryLift(env.outfit || env.accessory) * s;
    drawOverheadState(ctx, cx + shakeX, box.y0 - 4 - lift, t, st, pal, reduced, env);
    return { top: box.y0 - lift };
  }

  function renderForm(ctx, id, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env = {}) {
    const fxOn = env.petFx !== false;
    // Pure-pixel footing pulse when active (zero smooth vector radial halos)
    if (fxOn && env.nightLamp && st === 'doze') {
      drawNightPixelLamp(ctx, cx, rimY, 19 * s, t, reduced);
    } else if (fxOn && !env.isPreview) {
      const pulseStr = env.auraStrength ?? (
        ['thinking', 'tool', 'typing', 'joy', 'stretch', 'slide', 'spin'].includes(st) ? 0.85
          : (pet ? 0.78 : 0)
      );
      if (pulseStr > 0.42) {
        drawPixelFootPulse(ctx, cx, rimY, 18 * s, env.jumpY || 0, pal, pulseStr, t, reduced);
      }
    }
    const sx = env.squashX || 1;
    const sy = env.squashY || 1;
    const hasSquash = fxOn && !reduced && (Math.abs(sx - 1) > 0.005 || Math.abs(sy - 1) > 0.005);
    if (hasSquash) {
      ctx.save();
      ctx.translate(cx, rimY);
      ctx.scale(sx, sy);
      ctx.translate(-cx, -rimY);
    }
    let out;
    if (id === 'cat') out = drawCat(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env);
    else if (id === 'penguin') out = drawPenguin(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env);
    else if (id === 'shiba') out = drawShiba(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env);
    else out = drawTerminal(ctx, cx, rimY, s, t, st, pal, pet, lookX, lookY, reduced, env);
    if (hasSquash) ctx.restore();
    return out;
  }

  function drawCompanionPreview(canvas, id, isLight = false, accent = null, opts = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Number(opts.width) || 76, H = Number(opts.height) || 64;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    }
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    const pal = resolvePalette(isLight, accent, opts.petTint || 'auto', id, Boolean(opts.syncAccent));
    const tVal = Number.isFinite(opts.t) ? opts.t : 0.8;
    const anim = Boolean(opts.animated);
    const act = opts.previewAction || 'idle';
    const fxLevel = FX_LEVELS[opts.petFxLevel] ? opts.petFxLevel : (opts.petFx === false ? 'off' : 'normal');
    const fxCfg = FX_LEVELS[fxLevel];
    const fxOn = fxLevel !== 'off';

    let st = 'idle';
    let pet = false;
    let cx = W / 2;
    let rimY = H - 7;
    let facing = 1;
    let lookX = 0, lookY = 0;
    let hudFlashProg = 0;
    let previewHud = Boolean(opts.terminalHud);
    let previewEmote = '';
    const toolKeys = ['cmd', 'edit', 'read', 'test'];
    const toolKey = toolKeys[Math.floor(tVal * 0.7) % toolKeys.length];

    if (act === 'perch') {
      st = 'perch';
      rimY = H - 10;
      lookX = anim ? Math.sin(tVal * 1.2) * 0.55 : 0;
      lookY = anim ? Math.sin(tVal * 0.85) * 0.28 : 0;
      // Subtle composer rail guide so paws visibly grip over the top border
      ctx.fillStyle = isLight ? 'rgba(24,24,27,0.16)' : 'rgba(255,255,255,0.15)';
      ctx.fillRect(6, rimY, W - 12, 1);
    } else if (act === 'pet') {
      pet = true;
      rimY -= anim ? Math.abs(Math.sin(tVal * 4.5)) * 4 : 2;
      previewEmote = 'heart';
    } else if (act === 'trick') {
      if (id === 'terminal') {
        previewHud = true;
        hudFlashProg = (tVal * 0.85) % 1;
        previewEmote = 'sig';
      } else if (id === 'cat') {
        st = 'stretch';
        previewEmote = 'purr';
      } else if (id === 'penguin') {
        st = 'slide';
        cx = W / 2 + (anim ? Math.sin(tVal * 2.2) * 8 : 0);
        facing = anim && Math.cos(tVal * 2.2) > 0 ? -1 : 1;
        previewEmote = 'flake';
      } else if (id === 'shiba') {
        st = 'spin';
        previewEmote = 'paw';
      }
    } else if (act === 'walk') {
      st = 'walk';
      const sw = anim ? Math.sin(tVal * 1.1) : 0;
      cx = W / 2 + sw * 7;
      facing = (anim && Math.cos(tVal * 1.1) < 0) ? -1 : 1;
    } else if (act === 'typing') {
      st = 'typing';
      facing = -1;
      lookX = -0.65;
    } else if (act === 'thinking') {
      st = 'thinking';
      previewEmote = 'dots';
    } else if (act === 'tool') {
      st = 'tool';
      previewEmote = 'code';
    } else if (act === 'joy') {
      st = 'joy';
      previewEmote = 'note';
    } else if (act === 'error') {
      st = 'error';
      previewEmote = 'alert';
    } else if (act === 'doze') {
      st = 'doze';
      previewEmote = 'zzz';
    } else if (act === 'chase') {
      const chX = W / 2 + Math.sin(tVal * 2.4) * 20;
      const chY = 14 + (id === 'shiba' ? (6 - Math.abs(Math.sin(tVal * 5.2)) * 8) : Math.sin(tVal * 4.2) * 3);
      lookX = Math.max(-1, Math.min(1, (chX - cx) / 22));
      lookY = -0.7;
      if (Math.abs(chX - cx) < 6 && anim) rimY -= 4;
      if (fxOn) {
        const rx = Math.round(chX), ry = Math.round(chY);
        if (id === 'terminal') {
          ctx.fillStyle = pal.fx;
          ctx.fillRect(rx - 2, ry - 3, 4, 6);
          if (Math.floor(tVal * 6) % 2 === 0) { ctx.fillStyle = isLight ? '#fff' : '#09090b'; ctx.fillRect(rx - 1, ry - 1, 2, 2); }
        } else if (id === 'penguin') {
          const fCol = resolveLuminousColor('penguin', 'trick', pal, Boolean(opts.syncAccent));
          drawPixelGlyph(ctx, 'flake', rx, ry, 1.5, fCol, resolveEmblemCore(isLight, fCol));
        } else if (id === 'shiba') {
          ctx.fillStyle = resolveLuminousColor('shiba', 'trick', pal, Boolean(opts.syncAccent));
          ctx.fillRect(rx - 2, ry - 2, 4, 4);
          ctx.fillStyle = isLight ? '#fef3c7' : '#ffffff';
          ctx.fillRect(rx - 1, ry - 2, 2, 1.5);
        } else {
          const cCol = resolveLuminousColor('cat', 'trick', pal, Boolean(opts.syncAccent));
          drawPixelGlyph(ctx, 'star', rx, ry, 1.5, cCol, resolveEmblemCore(isLight, cCol));
        }
      }
    }

    const prevScale = Number(opts.scale) || (W > 84 ? 1.05 : 0.90);
    renderForm(ctx, id, cx, rimY, prevScale, tVal, st, pal, pet, lookX, lookY, !anim, {
      facing,
      accessory: opts.accessory || 'none',
      outfit: opts.outfit || null,
      terminalHud: previewHud,
      hudFlashProg,
      toolKey,
      contextPct: Number(opts.contextPct || 40),
      petFx: fxOn,
      isPreview: true,
      auraStrength: (act !== 'idle' && act !== 'perch' && act !== 'doze' && fxCfg.pulse) ? 0.68 : 0
    });

    // Luminous upward-floating pure-pixel emblems in preview (clean, crisp, zero gray crumbs)
    if (fxOn && ['pet', 'trick', 'typing', 'joy', 'chase'].includes(act)) {
      const mood = act === 'pet' ? 'pet' : (act === 'joy' ? 'joy' : 'trick');
      const sigGlyph = ACTOR_SIGNATURE_GLYPH[id] || 'star';
      const glyphs = mood === 'pet' ? ['heart', 'star'] : (mood === 'joy' ? ['note', 'star'] : [sigGlyph, 'star']);
      const col = resolveLuminousColor(id, mood, pal, Boolean(opts.syncAccent));
      const pCount = fxLevel === 'vivid' ? 3 : (fxLevel === 'soft' ? 1 : 2);
      for (let i = 0; i < pCount; i++) {
        const ph = ((tVal * 0.72 + i * (1 / pCount)) % 1);
        const side = i % 2 === 0 ? -1 : 1;
        const px0 = cx + side * (24 + Math.sin(ph * Math.PI) * 5);
        const py0 = rimY - 22 - ph * 22;
        const gKey = glyphs[i % glyphs.length];
        if (ph < 0.78) {
          drawPixelGlyph(ctx, gKey, px0, py0, 1.5, col, resolveEmblemCore(isLight, col));
        } else {
          // Crisp final star pop-out (no muddy low-alpha gray smear; jewel-toned on Porcelain light)
          ctx.fillStyle = isLight ? col : '#ffffff';
          ctx.fillRect(Math.round(px0 - 1), Math.round(py0 - 1), 2, 2);
        }
      }
    }

    // Miniature pure-pixel emoticon bubble: transient flash ONLY on trigger (never persistent)
    if (previewEmote && opts.showPreviewEmote) {
      drawPixelSpeechBubble(ctx, W - 22, 2, 20, 17, 5, previewEmote, pal, true);
    }
    ctx.restore();
  }

  class PixelStageController {
    constructor({ shadowRoot, onOpenModal, onToggleCompanion, onToggleWalk, onToggleTerminalHud, onBuildHandover, onQuickCompact, onQuickReview, onFeedSelection, onBondAction, onPomodoroDone, onPomodoroChange, onNotifyToast, isPopoverOpen, onMenuOpen, onTactile } = {}) {
      this.shadow = shadowRoot;
      this.onOpenModal = onOpenModal;
      this.onToggleCompanion = onToggleCompanion;
      this.onMenuOpen = onMenuOpen || null;
      this.onTactile = onTactile || null;
      this.onToggleWalk = onToggleWalk;
      this.onToggleTerminalHud = onToggleTerminalHud;
      this.onBuildHandover = onBuildHandover;
      this.onQuickCompact = onQuickCompact;
      this.onQuickReview = onQuickReview;
      this.onFeedSelection = onFeedSelection;
      this.onBondAction = onBondAction;
      this.onPomodoroDone = onPomodoroDone;
      this.onPomodoroChange = onPomodoroChange;
      this.onNotifyToast = onNotifyToast;
      this.isPopoverOpen = isPopoverOpen || (() => false);
      this.activeIds = ['terminal'];
      this.walkMode = false;
      this.terminalHud = false;
      this.accessory = 'none';
      this.petOutfits = null;
      this.activeTitle = '初识搭档';
      this.formStars = {};
      this.scale = 1;
      this.autoLink = true;
      this.showBubbles = true;
      this.bubbleMode = 'normal';
      this.petTint = 'auto';
      this.petFxLevel = 'normal';
      this.petFx = true;
      this.eyeCare = true;
      this.chromaSync = true;
      this.useThemeChroma = false;
      this.bondLevel = 1;
      this.isLight = false;
      this.accent = '#9aa6cc';
      this.actors = new Map();
      this.sparks = [];
      this.ripples = [];
      this.trails = [];
      this.ceilWaves = [];
      this.windLines = [];
      this.firefly = null;
      this.nextFireflyAt = performance.now() + 14000;
      this.nextHabitAt = performance.now() + 11000;
      this.nextPerchAt = performance.now() + 24000;
      this.nextPassiveBondAt = performance.now() + 22000;
      this.lastKeystrokeAt = 0;
      this.scrollLookY = 0;
      this.scrollLookUntil = 0;
      this.pasteAlertUntil = 0;
      this.stageRect = null;
      this.leftReserve = 8;
      this.rightReserve = 0;
      this.stageWidth = 360;
      this.stageHeight = 112;
      this.rimY = 104;
      this.blockedRects = [];
      this.blockedClientRects = [];
      this.exemptEls = [];
      this.anchorMode = '';
      this._targetStage = null;
      this._stableAnchor = null;
      this._lastLandedAt = 0;
      this._flightActive = false;
      this._lastBlockScan = 0;
      this.dpr = 1;
      this.telemetryPhase = 'idle';
      this.telemetrySpeed = 0;
      this.telemetrySpeedStatus = 'idle';
      this.telemetryCtxPct = 0;
      this.sideSnap = null;
      this.activeToolKey = 'cmd';
      this.lastToolErrors = -1;
      this.lastToolBubbleKey = '';
      this.lastToolBubbleAt = 0;
      this.lastSlashCmd = '';
      this.lastSlashAt = 0;
      this.encounter = null;
      this.lastTypingSparkAt = 0;
      this.lastTrailAt = 0;
      this.activeFocusSec = 0;
      this.busySinceMs = 0;
      this.longWaitNotified = false;
      this.hudFlashUntil = 0;
      this.lookOverrideUntil = 0;
      this.lookOverrideX = 0;
      this.rubState = { id: '', lastX: 0, dir: 0, flips: 0, lastAt: 0 };
      this.lastClickInfo = { id: '', at: 0 };
      this.pomodoro = { active: false, kind: 'focus', totalSec: 1500, endAt: 0 };
      this.pointer = { clientX: 0, clientY: 0, active: false };
      this.drag = null;
      this.menuTarget = null;
      this.raf = 0;
      this.lastFrame = 0;
      this.fpsCap = 60;
      this.windowVisible = !document.hidden;
      this._lastDrawAt = 0;
      this.destroyed = false;
      this.mountDom();
      this.bindGlobalEvents();
    }

    mountDom() {
      const ic = (name, size = 12) => window.__CodexPulseIcons?.ic(name, size) || '';
      const wrap = document.createElement('div');
      wrap.id = 'pulse-pixel-stage';
      wrap.hidden = true;
      wrap.innerHTML = `
        <canvas id="pulse-stage-cv" aria-label="Codex Pulse 极简伙伴"></canvas>
        <div id="pulse-speech-bubble" hidden role="status" aria-live="polite">
          <canvas id="psb-cv" width="34" height="28" aria-hidden="true"></canvas>
        </div>
      `;
      this.wrap = wrap;
      this.canvas = wrap.querySelector('#pulse-stage-cv');
      this.ctx = this.canvas.getContext('2d');
      this.bubble = wrap.querySelector('#pulse-speech-bubble');
      this.bubbleCanvas = wrap.querySelector('#psb-cv');

      // Mount Companion Right-Click Instrument directly on shadow root (position:fixed z:48 — never trapped inside stage z:5!)
      const menu = document.createElement('div');
      menu.id = 'pulse-pet-menu';
      menu.setAttribute('role', 'menu');
      menu.hidden = true;
      menu.innerHTML = `
        <div class="ppm-head">
          <div class="ppm-head-col">
            <span class="ppm-id"><i class="ppm-accent-dot" id="ppm-actor-dot"></i><b id="ppm-actor-name">终端盒</b><span class="ppm-stars" id="ppm-actor-stars"></span></span>
            <small class="ppm-title-line" id="ppm-actor-title">Lv.1 · 初识搭档</small>
          </div>
          <em class="ppm-cap" id="ppm-actor-cap">1/2 出场</em>
        </div>
        <div class="ppm-skin-row" role="group" aria-label="快捷切换伙伴形态（最多 2 只）">
          ${COMPANION_ORDER.map(id => `<button type="button" class="ppm-skin-chip" data-pform="${id}"><i style="background:${COMPANIONS[id].accent}"></i><span>${COMPANIONS[id].name}</span></button>`).join('')}
        </div>
        <div class="ppm-top-strip" role="group" aria-label="伙伴互动动作">
          <button type="button" class="ppm-qbtn" data-pact="pet">${ic('heart', 13)}<span>摸摸头</span></button>
          <button type="button" class="ppm-qbtn" data-pact="trick">${ic('sparkles', 13)}<span>招牌</span></button>
          <button type="button" class="ppm-qbtn" data-pact="perch">${ic('eye', 13)}<span>趴栏</span></button>
          <button type="button" class="ppm-qbtn" data-pact="doze">${ic('sunMoon', 13)}<span>小憩</span></button>
        </div>
        <div class="ppm-rows">
          <button type="button" class="ppm-row is-accent" data-pact="feed" id="ppm-feed-btn" hidden><span class="ppm-rl">${ic('sparkles', 12)}<span>投喂选中文本追问</span></span></button>
          <button type="button" class="ppm-row is-accent" data-pact="handover" id="ppm-handover-btn" hidden><span class="ppm-rl">${ic('clipboard', 12)}<span>复制上下文交接摘要</span></span></button>
          <button type="button" class="ppm-row" data-pact="compact"><span class="ppm-rl">${ic('compress', 12)}<span>精简上下文</span></span><kbd class="ppm-kbd">Alt+K</kbd></button>
          <button type="button" class="ppm-row" data-pact="review"><span class="ppm-rl">${ic('search', 12)}<span>审阅本地改动</span></span></button>
          <button type="button" class="ppm-row" data-pact="pomodoro" id="ppm-pomo-btn"><span class="ppm-rl">${ic('bell', 12)}<span>开始 25m 专注</span></span></button>
          <button type="button" class="ppm-row" data-pact="toggle_walk" id="ppm-walk-btn"><span class="ppm-rl">${ic('compass', 12)}<span>开启框沿轻漫步</span></span></button>
        </div>
        <div class="ppm-foot-split">
          <button type="button" class="ppm-fbtn" data-pact="reset">${ic('reset', 12)}<span>归位</span></button>
          <button type="button" class="ppm-fbtn" data-pact="manage">${ic('sliders', 12)}<span>伙伴设置</span></button>
        </div>
      `;
      this.shadow.appendChild(menu);
      this.menu = menu;
      this.walkBtn = menu.querySelector('#ppm-walk-btn');
      this.pomoBtn = menu.querySelector('#ppm-pomo-btn');
      this.handoverBtn = menu.querySelector('#ppm-handover-btn');
      this.feedBtn = menu.querySelector('#ppm-feed-btn');
      this.actorNameEl = menu.querySelector('#ppm-actor-name');
      this.actorDotEl = menu.querySelector('#ppm-actor-dot');
      this.actorCapEl = menu.querySelector('#ppm-actor-cap');
      this.actorStarsEl = menu.querySelector('#ppm-actor-stars');
      this.actorTitleEl = menu.querySelector('#ppm-actor-title');

      this.canvas.style.pointerEvents = 'none';
      this.canvas.addEventListener('pointerdown', e => this.onPointerDown(e));
      this.canvas.addEventListener('pointermove', e => this.onPointerMove(e));
      this.canvas.addEventListener('pointerup', e => this.onPointerUp(e));
      this.canvas.addEventListener('lostpointercapture', e => this.onPointerUp(e));
      this.canvas.addEventListener('contextmenu', e => this.onContextMenu(e));

      this.menu.addEventListener('click', e => {
        const fbtn = e.target.closest('button[data-pform]');
        if (fbtn) {
          e.stopPropagation();
          this.onTactile?.('toggle');
          this.onToggleCompanion?.(fbtn.dataset.pform);
          this.syncMenuBadges();
          return;
        }
        const btn = e.target.closest('button[data-pact]');
        if (!btn) return;
        e.stopPropagation();
        this.onTactile?.('tap');
        this.menu.hidden = true;
        this.runMenuAction(btn.dataset.pact);
      });
    }

    bindGlobalEvents() {
      let lastMoveAt = 0;
      this._onDocMove = e => {
        if (this.destroyed || this.wrap.hidden) return;
        const now = performance.now();
        if (now - lastMoveAt < 32) {
          this.pointer.clientX = e.clientX;
          this.pointer.clientY = e.clientY;
          // Keep the hover animation throttled, but release the canvas even
          // on a short move from a companion onto a neighbouring control.
          if (!this.drag && this.canvas.style.pointerEvents === 'auto' && !this.actorHitTest(e.clientX, e.clientY)) {
            this.canvas.style.pointerEvents = 'none';
          }
          return;
        }
        lastMoveAt = now;
        this.pointer = { clientX: e.clientX, clientY: e.clientY, active: true };
        const hit = this.actorHitTest(e.clientX, e.clientY);
        this.canvas.style.pointerEvents = hit ? 'auto' : 'none';
        this.canvas.style.cursor = this.drag ? 'grabbing' : (hit ? 'pointer' : 'default');
        if (hit && !this.drag) this.handleHoverRub(hit.actor, e.clientX, now);
      };
      this._onDocDown = e => {
        if (!this.menu.hidden) {
          const path = e.composedPath ? e.composedPath() : [];
          if (!path.includes(this.menu)) this.menu.hidden = true;
        }
      };
      document.addEventListener('pointermove', this._onDocMove, { passive: true });
      document.addEventListener('pointerdown', this._onDocDown);
    }

    setPlayback(visible, cap) {
      this.fpsCap = cap;
      this.windowVisible = visible;
      if (visible) this.wake();
      else {
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.cancelEncounter();
        if (this._flightActive) this._collapseToTargetStage(true);
      }
    }

    getActorPalette(actorId = null) {
      return resolvePalette(this.isLight, this.accent, this.petTint, actorId, this.chromaSync && this.useThemeChroma);
    }

    getFxCfg() {
      return FX_LEVELS[this.petFxLevel] || (this.petFx ? FX_LEVELS.normal : FX_LEVELS.off);
    }

    wakeActor(actor, now = performance.now()) {
      if (!actor) return;
      actor.overrideState = '';
      actor.overrideUntil = 0;
      actor.idleSince = now;
    }

    handleHoverRub(actor, clientX, now) {
      const rs = this.rubState;
      if (rs.id !== actor.id) {
        rs.id = actor.id; rs.lastX = clientX; rs.dir = 0; rs.flips = 0;
        return;
      }
      if (now - rs.lastAt < 2600) return;
      const dx = clientX - rs.lastX;
      if (Math.abs(dx) < 6) return;
      const nd = Math.sign(dx);
      if (rs.dir !== 0 && nd !== rs.dir) rs.flips++;
      rs.dir = nd;
      rs.lastX = clientX;
      if (rs.flips >= 3) {
        rs.flips = 0;
        rs.lastAt = now;
        this.wakeActor(actor, now);
        actor.petUntil = now + 1700;
        actor.vy = -96;
        actor.sx = 1.09; actor.sy = 0.91;
        const ap = this.getActorPalette(actor.id);
        this.spawnSparks(actor.x, this.rimY - 30 * this.scaleFactor(), 2, { actorId: actor.id, mood: 'pet' });
        this.spawnRipple(actor.x, ap.fx);
        this.sayEmote(actor, 'heart');
        this.onBondAction?.('pet', actor.id);
        this.wake();
      }
    }

    scaleFactor() {
      return [0.85, 1.0, 1.18][this.scale] || 1.0;
    }

    setThemeMode(isLight, accent, chromaSync = undefined, useThemeChroma = undefined) {
      this.isLight = Boolean(isLight);
      if (accent) this.accent = accent;
      if (typeof chromaSync === 'boolean') this.chromaSync = chromaSync;
      if (typeof useThemeChroma === 'boolean') this.useThemeChroma = useThemeChroma;
      this.drawOnce(performance.now());
    }

    configure(cfg = {}) {
      const prevIds = this.activeIds.join(',');
      const prevScale = this.scale;
      if (Array.isArray(cfg.activeIds)) {
        const clean = [...new Set(cfg.activeIds.filter(id => Boolean(COMPANIONS[id])))].slice(0, MAX_ACTIVE);
        this.activeIds = clean.length ? clean : ['terminal'];
      }
      if (typeof cfg.walkMode === 'boolean') this.walkMode = cfg.walkMode;
      if (typeof cfg.terminalHud === 'boolean') this.terminalHud = cfg.terminalHud;
      if (typeof cfg.accessory === 'string' && ACCESSORIES[cfg.accessory]) this.accessory = cfg.accessory;
      if (cfg.petOutfits && typeof cfg.petOutfits === 'object') this.petOutfits = cfg.petOutfits;
      if (typeof cfg.activeTitle === 'string' && cfg.activeTitle) this.activeTitle = cfg.activeTitle;
      if (cfg.formStars && typeof cfg.formStars === 'object') this.formStars = cfg.formStars;
      if ([0, 1, 2].includes(Number(cfg.scale))) this.scale = Number(cfg.scale);
      if (typeof cfg.autoLink === 'boolean') this.autoLink = cfg.autoLink;
      if (typeof cfg.bubbleMode === 'string' && BUBBLE_MODES[cfg.bubbleMode]) {
        this.bubbleMode = cfg.bubbleMode;
        this.showBubbles = cfg.bubbleMode !== 'quiet';
        if (this.bubbleMode === 'quiet') this.hideBubble();
      } else if (typeof cfg.showBubbles === 'boolean') {
        this.showBubbles = cfg.showBubbles;
        this.bubbleMode = cfg.showBubbles ? 'normal' : 'quiet';
        if (!this.showBubbles) this.hideBubble();
      }
      if (typeof cfg.petTint === 'string' && PET_TINTS[cfg.petTint]) {
        this.petTint = cfg.petTint;
      }
      if (typeof cfg.petFxLevel === 'string' && FX_LEVELS[cfg.petFxLevel]) {
        this.petFxLevel = cfg.petFxLevel;
        this.petFx = cfg.petFxLevel !== 'off';
        if (!this.petFx) {
          this.sparks.length = 0; this.ripples.length = 0; this.trails.length = 0;
          this.ceilWaves.length = 0; this.windLines.length = 0; this.firefly = null;
        }
      } else if (typeof cfg.petFx === 'boolean') {
        this.petFx = cfg.petFx;
        this.petFxLevel = cfg.petFx ? (this.petFxLevel === 'off' ? 'normal' : this.petFxLevel) : 'off';
      }
      if (typeof cfg.eyeCare === 'boolean') this.eyeCare = cfg.eyeCare;
      if (typeof cfg.chromaSync === 'boolean') this.chromaSync = cfg.chromaSync;
      if (typeof cfg.useThemeChroma === 'boolean') this.useThemeChroma = cfg.useThemeChroma;
      if (Number.isFinite(Number(cfg.bondLevel))) this.bondLevel = Math.max(1, Math.min(10, Math.round(Number(cfg.bondLevel))));
      const changed = prevIds !== this.activeIds.join(',');
      if (changed || prevScale !== this.scale || !this.walkMode) this.cancelEncounter();
      if (changed) this.hideBubble();
      this.syncActors(changed);
      this.syncMenuBadges();
      this.drawOnce(performance.now());
      this.wake();
    }

    hideBubble() {
      if (!this.bubble) return;
      this.bubble.hidden = true;
      clearTimeout(this.bubble._t);
    }

    getPomodoroState() {
      if (!this.pomodoro.active) return { active: false, kind: 'focus', remainSec: 0, totalSec: this.pomodoro.totalSec, progress: 0 };
      const remainSec = Math.max(0, (this.pomodoro.endAt - Date.now()) / 1000);
      const progress = Math.max(0, Math.min(1, 1 - remainSec / Math.max(1, this.pomodoro.totalSec)));
      return { active: true, kind: this.pomodoro.kind, remainSec, totalSec: this.pomodoro.totalSec, progress };
    }

    startPomodoro(minutes = 25, kind = 'focus') {
      const totalSec = Math.max(1, Math.round(Number(minutes) * 60));
      this.pomodoro = { active: true, kind: kind === 'break' ? 'break' : 'focus', totalSec, endAt: Date.now() + totalSec * 1000 };
      this.syncMenuBadges();
      this.onPomodoroChange?.(this.getPomodoroState());
      const lead = [...this.actors.values()][0];
      if (lead) {
        this.sayEmote(lead, 'clock', {
          toast: kind === 'break' ? `已开启 ${Math.round(totalSec / 60)} 分钟小憩倒计时` : `已开启 ${Math.round(totalSec / 60)} 分钟安静专注`,
          icon: 'bell', tone: 'info'
        });
      }
      this.wake();
      return this.getPomodoroState();
    }

    stopPomodoro(silent = false) {
      this.pomodoro.active = false;
      this.pomodoro.endAt = 0;
      this.syncMenuBadges();
      this.onPomodoroChange?.(this.getPomodoroState());
      if (!silent) {
        const lead = [...this.actors.values()][0];
        if (lead) this.sayEmote(lead, 'ok', { toast: '已停止当前专注倒计时', icon: 'bell', tone: 'info' });
      }
      this.drawOnce(performance.now());
      return this.getPomodoroState();
    }

    syncMenuBadges() {
      const ic = (name, size = 12) => window.__CodexPulseIcons?.ic(name, size) || '';
      const targetId = this.menuTarget?.id || this.activeIds[0] || 'terminal';
      const targetMeta = COMPANIONS[targetId] || COMPANIONS.terminal;
      if (this.actorNameEl) this.actorNameEl.textContent = targetMeta?.fullName || targetMeta?.name || '伙伴';
      if (this.actorDotEl) this.actorDotEl.style.background = targetMeta?.accent || '#9aa6cc';
      if (this.actorCapEl) this.actorCapEl.textContent = `${this.activeIds.length}/${MAX_ACTIVE} 出场`;
      if (this.actorStarsEl) {
        const stCnt = Math.max(1, Math.min(5, Number(this.formStars?.[targetId]?.stars || 1)));
        this.actorStarsEl.innerHTML = renderPrismScale(stCnt, 5, true);
        this.actorStarsEl.title = `默契 ${stCnt}/5 阶`;
      }
      if (this.actorTitleEl) {
        this.actorTitleEl.textContent = `Lv.${this.bondLevel} · ${this.activeTitle || '初识搭档'}`;
      }
      if (this.walkBtn) {
        this.walkBtn.innerHTML = this.walkMode
          ? `<span class="ppm-rl">${ic('reset', 12)}<span>切回安静守右沿</span></span>`
          : `<span class="ppm-rl">${ic('compass', 12)}<span>开启框沿轻漫步</span></span>`;
      }
      if (this.pomoBtn) {
        const ps = this.getPomodoroState();
        if (ps.active) {
          const mm = String(Math.floor(Math.ceil(ps.remainSec) / 60)).padStart(2, '0');
          const ss = String(Math.ceil(ps.remainSec) % 60).padStart(2, '0');
          this.pomoBtn.innerHTML = `<span class="ppm-rl">${ic('x', 12)}<span>停止${ps.kind === 'break' ? '休息' : '专注'}</span></span><kbd class="ppm-kbd">${mm}:${ss}</kbd>`;
        } else {
          this.pomoBtn.innerHTML = `<span class="ppm-rl">${ic('bell', 12)}<span>开始 25m 专注</span></span>`;
        }
      }
      if (this.handoverBtn) {
        this.handoverBtn.hidden = this.telemetryCtxPct < 75;
      }
      if (this.feedBtn) {
        this.feedBtn.hidden = !this.getValidSelectionText();
      }
      this.menu.querySelectorAll('button[data-pform]').forEach(b => {
        b.setAttribute('aria-pressed', String(this.activeIds.includes(b.dataset.pform)));
      });
    }

    closeMenu() {
      if (this.menu) this.menu.hidden = true;
    }

    isMenuOpen() {
      return Boolean(this.menu && !this.menu.hidden);
    }

    // Sprite pixels round to integers. Even the small cat and dog use a 3px grid.
    static pairGap(s) { return Math.max(Math.round(60 * s), 18 * Math.round(3 * s) + 4); }
    static pairInset(s) { return 9 * Math.round(3 * s) - 3; }
    static pairFloor(s) { return 2 * this.pairInset(s) + this.pairGap(s); }

    minActorX(left = this.leftReserve) {
      return Math.max(30, left + (this.activeIds.length === 2 ? PixelStageController.pairInset(this.scaleFactor()) : 24));
    }

    maxActorX(width = this.stageWidth, right = this.rightReserve, left = this.leftReserve) {
      const min = this.minActorX(left), end = width - right;
      // In tight bands spend the extra right margin before shrinking the gap.
      if (this.activeIds.length < 2) return Math.max(min, end - 34);
      const s = this.scaleFactor();
      return Math.max(min, end - 34, Math.min(min + PixelStageController.pairGap(s), end - PixelStageController.pairInset(s)));
    }

    // Preserve a swap or a drag across layout changes without reordering preferences.
    stageIds() {
      const ids = this.activeIds.slice(0, MAX_ACTIVE);
      if (this.actors.get(ids[0])?.x > this.actors.get(ids[1])?.x) ids.reverse();
      return ids;
    }

    separatePair() {
      if (this.actors.size !== 2 || this.drag || this._flightActive || this.encounter) return;
      const [a, b] = this.actors.values();
      const [l, r] = a.x <= b.x ? [a, b] : [b, a];
      const lo = this.minActorX(), hi = this.maxActorX();
      const gap = Math.min(hi - lo, PixelStageController.pairGap(this.scaleFactor()));
      if (r.x - l.x >= gap) return;
      l.x = Math.max(lo, Math.min(hi - gap, (l.x + r.x - gap) / 2));
      r.x = l.x + gap;
      l.vx = Math.min(0, l.vx);
      r.vx = Math.max(0, r.vx);
    }

    cancelEncounter() {
      if (!this.encounter) return;
      this.encounter = null;
      this.separatePair();
    }

    // Keep both walkers moving until they have exchanged sides. Speed up
    // smoothly through the overlap, then resume their normal walking pace.
    stepEncounter(dt, now, gap) {
      const { l, r } = this.encounter;
      const dx = l.x - r.x;
      const speed = 11.5 + 26 * Math.max(0, 1 - (dx / gap) ** 2);
      const step = Math.min(speed * dt, (gap - dx) / 2);
      l.walkDir = l.facing = 1;
      r.walkDir = r.facing = -1;
      l.x += step;
      r.x -= step;
      if (l.x - r.x >= gap - 0.001) {
        this.encounter = null;
        for (const a of [l, r]) a.walkUntil = now + 900 + Math.random() * 1200;
      }
    }

    getCeilY(id = 'terminal') {
      const s = this.scaleFactor();
      const headRoom = Math.round((id === 'terminal' ? 58 : 52) * s);
      return -Math.max(48, this.rimY - headRoom);
    }

    spawnCeilWave(cx, y, color = null) {
      if (!this.petFx) return;
      const pal = resolvePalette(this.isLight, this.accent, this.petTint, null, this.chromaSync && this.useThemeChroma);
      while (this.ceilWaves.length >= 6) this.ceilWaves.shift();
      this.ceilWaves.push({
        x: cx,
        y: Math.max(4, y),
        w: 12 * this.scaleFactor(),
        maxW: 48 * this.scaleFactor(),
        life: 1.0,
        rgb: color ? hexToRgbStr(color, pal.fxRgb) : pal.fxRgb
      });
    }

    syncActors(forceReset = false) {
      if (forceReset) this.cancelEncounter();
      const now = performance.now();
      const s = this.scaleFactor();
      const ids = this.stageIds();
      for (const id of [...this.actors.keys()]) {
        if (!ids.includes(id)) {
          this.actors.delete(id);
          if (this.menuTarget && this.menuTarget.id === id) this.menuTarget = null;
        }
      }
      const gap = Math.max(Math.round(66 * s), PixelStageController.pairGap(s));
      const rightX = this.maxActorX();
      const span = Math.max(0, rightX - this.minActorX());
      const effGap = Math.min(gap, span);
      ids.forEach((id, idx) => {
        const targetX = Math.max(this.minActorX(), rightX - (ids.length - 1 - idx) * effGap);
        const existing = this.actors.get(id);
        if (!existing || forceReset) {
          this.actors.set(id, {
            id, x: targetX, homeX: targetX, y: 0, vx: 0, vy: 0, facing: 1,
            sx: 1, sy: 1, jump: null,
            overrideState: '', overrideUntil: 0, petUntil: 0,
            idleSince: now, walkDir: 0, walkUntil: 0, topY: this.rimY - 46 * s
          });
        } else {
          existing.homeX = targetX;
          if (!existing.jump) existing.x = Math.max(this.minActorX(), Math.min(this.maxActorX(), existing.x));
        }
      });
      this.separatePair();
    }

    _applyStageBox(ox, oy, w, h, rimY) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this._stageOriginLeft = ox;
      this._stageOriginTop = oy;
      this.stageWidth = w;
      this.stageHeight = h;
      this.rimY = rimY;
      this.wrap.style.transform = `translate3d(${ox}px,${oy}px,0)`;
      this.wrap.style.width = w + 'px';
      this.wrap.style.height = h + 'px';
      if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        this.canvas.style.width = w + 'px';
        this.canvas.style.height = h + 'px';
      }
      this.dpr = dpr;
    }

    _collapseToTargetStage(snapActors = true) {
      const t = this._targetStage;
      if (!t) return;
      const prevOx = this._stageOriginLeft || 0;
      const prevOy = this._stageOriginTop || 0;
      const prevRimY = this.rimY || t.rimY;
      const actorClient = [...this.actors.values()].map(a => ({
        a,
        cx: a.jump ? a.jump.ex : (Number.isFinite(a.landedClientX) ? a.landedClientX : (prevOx + a.x)),
        cy: a.jump ? a.jump.ey : (prevOy + prevRimY + a.y)
      }));
      this._flightActive = false;
      this._lastLandedAt = performance.now();
      this.leftReserve = t.leftReserve;
      this.rightReserve = t.rightReserve;
      this._applyStageBox(t.ox, t.oy, t.w, t.h, t.rimY);
      const fxDx = prevOx - t.ox;
      const fxDy = prevOy - t.oy;
      if (fxDx || fxDy) {
        for (const sp of this.sparks) { sp.x += fxDx; sp.y += fxDy; }
        for (const rp of this.ripples) { rp.x += fxDx; }
      }
      this._stableAnchor = { ox: t.ox, oy: t.oy, w: t.w, bottom: this.stageRect ? this.stageRect.bottom : (t.oy + t.rimY + 98) };
      if (snapActors) {
        const minX = this.minActorX();
        const maxX = this.maxActorX();
        for (const item of actorClient) {
          const { a, cx } = item;
          a.jump = null;
          a.landedClientX = null;
          a.x = Math.max(minX, Math.min(maxX, cx - t.ox));
          a.y = 0;
          a.vx = 0;
          a.vy = 0;
        }
        this.syncActors(false);
        // Ensure dual companions never overlap on landing (always enforce target home separation!)
        const ids = this.stageIds();
        if (ids.length > 1) {
          const s = this.scaleFactor();
          const gap = Math.max(Math.round(66 * s), PixelStageController.pairGap(s));
          const effGap = Math.min(gap, Math.max(0, maxX - minX));
          ids.forEach((id, idx) => {
            const act = this.actors.get(id);
            if (!act) return;
            const tx = Math.max(minX, maxX - (ids.length - 1 - idx) * effGap);
            act.homeX = tx;
            if (Math.abs(act.x - tx) > 2) act.x = tx;
          });
        }
      }
      this.refreshNativePopovers(performance.now(), true);
    }

    getCompanionLayout() {
      const ox = this._stageOriginLeft || 0;
      const oy = this._stageOriginTop || 0;
      const actors = [...this.actors.values()].map(a => ({
        id: a.id,
        clientX: Math.round(ox + a.x),
        clientY: Math.round(oy + this.rimY + a.y),
        jumping: Boolean(a.jump),
        landingCue: Boolean(this.petFx && performance.now() < a.cueUntil)
      }));
      return {
        visible: Boolean(!this.wrap.hidden && this.stageRect),
        anchorMode: this.anchorMode,
        encounter: this.encounter ? 'pass' : null,
        jumping: this._flightActive,
        stageRect: this.stageRect ? { left: Math.round(this.stageRect.left), top: Math.round(this.stageRect.top), width: Math.round(this.stageRect.width) } : null,
        actors
      };
    }

    setStageBounds(rect, leftReserve = 8, rightReserve = 0, opts = {}) {
      const nextRight = Math.max(0, Math.round(rightReserve || 0));
      const nextLeft = Math.max(0, Math.round(leftReserve || 0));
      const s = this.scaleFactor();
      const w = Math.round(rect?.width || 0);
      if (w < 120 || (this.activeIds.length === 2 &&
          this.maxActorX(w, nextRight, nextLeft) - this.minActorX(nextLeft) < PixelStageController.pairGap(s))) {
        this.cancelEncounter();
        this.canvas.style.pointerEvents = 'none';
        if (!this.wrap.hidden) this.wrap.hidden = true;
        this.stageRect = null;
        this._targetStage = null;
      this._stableAnchor = null;
      this._lastLandedAt = 0;
        this._flightActive = false;
        this.anchorMode = '';
        this.exemptEls = [];
        for (const a of this.actors.values()) { a.jump = null; a.landedClientX = null; }
        return;
      }
      const nextMode = opts.anchorMode === 'side' ? 'side' : 'main';
      this.exemptEls = Array.isArray(opts.exemptEls) ? opts.exemptEls.filter(Boolean) : [];
      const h = Math.round(180 * s);
      const rimY = h - 8;
      const ox = Math.round(rect.left);
      const oy = Math.round(rect.top - rimY);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const prevTarget = this._targetStage;
      const settleNow = document.hidden || !this.windowVisible;
      const unchanged = Boolean(
        !this.wrap.hidden && this.stageRect && prevTarget &&
        prevTarget.ox === ox && prevTarget.oy === oy &&
        prevTarget.w === w && prevTarget.h === h &&
        prevTarget.leftReserve === nextLeft && prevTarget.rightReserve === nextRight &&
        this.anchorMode === nextMode && this.dpr === dpr
      );
      if (unchanged && !(settleNow && this._flightActive)) return;
      this.cancelEncounter();

      // Drop stale hits when the stage itself moves.
      if (!this.drag) this.canvas.style.pointerEvents = 'none';
      const wasVisible = !this.wrap.hidden && Boolean(this.stageRect) && this.actors.size > 0;
      const prevMode = this.anchorMode;
      const prevOx = this._stageOriginLeft || 0;
      const prevOy = this._stageOriginTop || 0;
      const prevRimY = this.rimY || rimY;
      const prevActorClient = [...this.actors.values()].map(a => ({
        id: a.id,
        cx: a.jump ? (prevOx + a.x) : (Number.isFinite(a.landedClientX) ? a.landedClientX : (prevOx + a.x)),
        cy: prevOy + prevRimY + a.y
      }));

      const modeChanged = Boolean(prevMode && prevMode !== nextMode);
      if (modeChanged) {
        // These effects are local to the old canvas origin. A new pane has
        // its own coordinate system and may already be at the end of its arc.
        for (const fx of [this.sparks, this.ripples, this.trails, this.ceilWaves, this.windLines]) fx.length = 0;
        this.firefly = null;
        for (const a of this.actors.values()) a.cueUntil = 0;
      }
      const anchor = this._stableAnchor;
      const nowMs = performance.now();
      const movedX = anchor ? Math.abs(ox - anchor.ox) : 0;
      const movedY = anchor ? Math.abs(oy - anchor.oy) : 0;
      const resizedW = anchor ? Math.abs(w - anchor.w) : 0;
      const isTypingGrow = Boolean(anchor && movedX === 0 && resizedW < 4 && Math.abs(rect.bottom - anchor.bottom) <= 4 && movedY >= 4 && movedY <= 44);
      const tailSettle = Boolean(anchor && !modeChanged && (nowMs - (this._lastLandedAt || 0) < 200) && movedX < 18 && movedY < 18 && resizedW < 24);
      const stageShifted = Boolean(anchor && !isTypingGrow && !tailSettle && (movedX >= 4 || movedY >= 8 || resizedW >= 24));
      this._targetStage = { ox, oy, w, h, rimY, leftReserve: nextLeft, rightReserve: nextRight };
      this.stageRect = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
      this.anchorMode = nextMode;
      this.wrap.hidden = false;

      // Compute exact target client X coordinates for each actor (never chase off-screen past viewport edges!)
      const vwClamp = window.innerWidth || (ox + w);
      const ids = this.stageIds();
      const tMinX = this.minActorX(nextLeft);
      const tMaxX = this.maxActorX(w, nextRight, nextLeft);
      const span = Math.max(0, tMaxX - tMinX);
      const effGap = Math.min(Math.max(Math.round(66 * s), PixelStageController.pairGap(s)), span);
      const targetClientXById = new Map();
      ids.forEach((id, idx) => {
        const rawX = ox + Math.max(tMinX, tMaxX - (ids.length - 1 - idx) * effGap);
        targetClientXById.set(id, Math.max(24, Math.min(vwClamp - 24, rawX)));
      });
      const targetClientY = rect.top;

      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      let maxDist = 0;
      for (const p of prevActorClient) {
        const tx = targetClientXById.get(p.id);
        if (tx != null) maxDist = Math.max(maxDist, Math.hypot(tx - p.cx, targetClientY - p.cy));
      }

      // Live mid-flight target calibration: NEVER restart startAt/dur/sparks when same-mode target translates/resizes!
      const fitUnion = (l, t, r, b, ey) => {
        const uL = Math.floor(Math.max(0, l)), uT = Math.floor(Math.max(0, t));
        const uR = Math.ceil(Math.min(window.innerWidth || r, r)), uB = Math.ceil(Math.min(window.innerHeight || b, b));
        return [uL, uT, Math.max(w, uR - uL), Math.max(h, uB - uT), Math.round(ey - uT)];
      };
      if (this._flightActive && !settleNow && !reduced && !modeChanged) {
        let uL = this._stageOriginLeft || 0, uT = this._stageOriginTop || 0;
        let uR = uL + this.stageWidth, uB = uT + this.stageHeight, any = false;
        const padX = Math.round(48 * s);
        for (const a of this.actors.values()) {
          if (!a.jump) continue;
          const nx = targetClientXById.get(a.id);
          if (nx != null) a.jump.ex = nx;
          a.jump.ey = targetClientY;
          a.facing = a.jump.ex >= a.jump.sx ? 1 : -1;
          any = true;
          uL = Math.min(uL, a.jump.ex - padX, a.jump.sx - padX, ox);
          uR = Math.max(uR, a.jump.ex + padX, a.jump.sx + padX, ox + w);
          uT = Math.min(uT, Math.min(a.jump.sy, a.jump.ey) - a.jump.arcH - Math.round(70 * s), oy);
          uB = Math.max(uB, Math.max(a.jump.sy, a.jump.ey) + 12, oy + h);
        }
        if (any) {
          this._stableAnchor = { ox, oy, w, bottom: rect.bottom };
          const [nl, nt, nw, nh, nry] = fitUnion(uL, uT, uR, uB, targetClientY);
          if (nl !== this._stageOriginLeft || nt !== this._stageOriginTop || nw !== this.stageWidth || nh !== this.stageHeight || nry !== this.rimY) {
            this._applyStageBox(nl, nt, nw, nh, nry);
            for (const a of this.actors.values()) {
              const p = prevActorClient.find(it => it.id === a.id);
              if (p) { a.x = p.cx - nl; a.y = p.cy - (nt + nry); }
            }
          }
          this.refreshNativePopovers(performance.now(), false);
          this.wake();
          return;
        }
      }

      // Decide if this warrants a synchronized light hop or cross-pane parabolic arc
      const shouldJump = wasVisible && !settleNow && !reduced && (modeChanged || stageShifted || (!isTypingGrow && !tailSettle && maxDist > 48));

      if (shouldJump && (modeChanged || stageShifted || maxDist > 6)) {
        const now = performance.now();
        const wasFlying = this._flightActive;
        const padX = Math.round(48 * s);
        let uL = ox, uR = ox + w, uT = oy, uB = oy + h;
        const isSmallShift = !modeChanged && maxDist < 120;
        // Synchronized shared duration & 0ms stagger prevents dual companions from ever crossing or overlapping horizontally!
        const sharedDur = isSmallShift
          ? Math.max(240, Math.min(340, 220 + maxDist * 0.5))
          : Math.max(340, Math.min(520, 270 + maxDist * 0.20));
        ids.forEach((id, idx) => {
          const a = this.actors.get(id);
          const prev = prevActorClient.find(p => p.id === id);
          const ex = targetClientXById.get(id) ?? (ox + tMaxX);
          const ey = targetClientY;
          const sx = prev ? prev.cx : ex;
          const sy = prev ? prev.cy : ey;
          const dist = Math.hypot(ex - sx, ey - sy);
          const rawArc = (isSmallShift
            ? Math.max(24, Math.min(44, 18 + maxDist * 0.28))
            : Math.max(36, Math.min(76, maxDist * 0.11))) + (idx % 2 === 1 ? 4 : 0);
          const maxSafeArc = Math.max(18, Math.min(sy, ey) - Math.round(54 * s));
          const arcH = Math.min(rawArc, maxSafeArc);
          if (a) {
            a.cueUntil = 0;
            a.jump = { sx, sy, ex, ey, startAt: now, dur: sharedDur, arcH };
            a.landedClientX = null;
            a.facing = ex >= sx ? 1 : -1;
            a.vx = 0; a.vy = 0; a.walkDir = 0;
            if (!wasFlying) { a.sx = 0.90; a.sy = 1.12; }
            a.idleSince = now;
            uL = Math.min(uL, sx - padX, ex - padX);
            uR = Math.max(uR, sx + padX, ex + padX);
            uT = Math.min(uT, Math.min(sy, ey) - arcH - Math.round(64 * s));
            uB = Math.max(uB, Math.max(sy, ey) + 12);
          }
        });
        const [nl, nt, uw, uh, uRimY] = fitUnion(uL, uT, uR, uB, targetClientY);
        uL = nl; uT = nt;
        this._flightActive = true;
        this._stableAnchor = { ox, oy, w, bottom: rect.bottom };
        this.leftReserve = 0;
        this.rightReserve = 0;
        this._applyStageBox(uL, uT, uw, uh, uRimY);
        for (const a of this.actors.values()) {
          if (a.jump) {
            a.x = a.jump.sx - uL;
            a.y = a.jump.sy - (uT + uRimY);
          }
        }
        this.canvas.style.pointerEvents = 'none';
        this.hideBubble();
        this.refreshNativePopovers(now, true);
        this.drawOnce(now);
        this.wake();
        return;
      }

      const prevW = this.stageWidth;
      const prevR = this.rightReserve;
      this._flightActive = false;
      this.leftReserve = nextLeft;
      this.rightReserve = nextRight;
      this._applyStageBox(ox, oy, w, h, rimY);
      if (!anchor || isTypingGrow || tailSettle || reduced || modeChanged) {
        this._stableAnchor = { ox, oy, w, bottom: rect.bottom };
      }
      for (const a of this.actors.values()) { a.jump = null; a.landedClientX = null; }
      this.syncActors(settleNow || !prevTarget || Math.abs(w - prevW) > 12 || Math.abs(nextRight - prevR) > 16 || Math.abs(nextLeft - prevTarget.leftReserve) > 16 || modeChanged);
      this.refreshNativePopovers(performance.now(), true);
      this.drawOnce(performance.now());
    }

    refreshNativePopovers(now = performance.now(), force = false) {
      if (!force && now - this._lastBlockScan < 60) return this.blockedRects;
      this._lastBlockScan = now;
      if (!this.stageRect || this.wrap.hidden) {
        this.blockedRects = [];
        this.blockedClientRects = [];
        return this.blockedRects;
      }
      const ox = Math.round(this.stageRect.left);
      const oy = Math.round(this.stageRect.top - this.rimY);
      const sw = this.stageWidth;
      const sh = this.stageHeight;
      const localList = [];
      const clientList = [];
      const nodes = document.querySelectorAll('[data-radix-popper-content-wrapper], [data-radix-menu-content], [data-radix-select-content], [data-radix-popover-content], [role="menu"]:not([hidden]):not([aria-hidden="true"]):not([data-state="closed"]), [role="dialog"]:not([hidden]):not([aria-hidden="true"]):not([data-state="closed"]), [role="listbox"]:not([hidden]):not([aria-hidden="true"]):not([data-state="closed"]), [data-floating-ui-portal] > *, [data-app-shell-focus-area="right-panel"], [role="tabpanel"][data-app-shell-tab-panel-controller="right"], [data-pulse-side-chat="1"], [data-pulse-right-panel="1"], [data-pulse-right-tabbar="1"], div[data-work-side-chat]:not([data-work-side-chat="false"]), [data-thread-summary-card-host], [data-summary-panel-variant], [data-above-composer-portal] :is(button,[role="button"]), #pulse-composer-gitbar');
      for (const el of nodes) {
        if (el === document.body || el === document.documentElement || el.id === 'codex-pulse-root' || el.closest('#codex-pulse-root, [hidden], [inert], [aria-hidden="true"], [data-state="closed"]')) continue;
        if (this.exemptEls.length && this.exemptEls.includes(el)) continue;
        const r = el.getBoundingClientRect();
        if (el.closest('[data-above-composer-portal]') ? !r.width || !r.height : r.width < 48 || r.height < 24) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
        const lx = r.left - ox;
        const ly = r.top - oy;
        if (lx + r.width <= -2 || lx >= sw + 2 || ly + r.height <= -2 || ly >= sh + 2) continue;
        const inner = el.firstElementChild || el;
        const rad = Math.max(0, Math.min(20, parseFloat(getComputedStyle(inner).borderRadius) || parseFloat(cs.borderRadius) || 12));
        localList.push({ x: lx, y: ly, w: r.width, h: r.height, r: rad });
        clientList.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
      this.blockedRects = localList;
      this.blockedClientRects = clientList;
      if (localList.length && this.bubble && !this.bubble.hidden) {
        const br = this.bubble.getBoundingClientRect();
        if (clientList.some(c => br.right > c.left && br.left < c.right && br.bottom > c.top && br.top < c.bottom)) {
          this.hideBubble();
        }
      }
      return this.blockedRects;
    }

    getBlockedRects() {
      this.refreshNativePopovers(performance.now(), true);
      return this.blockedClientRects.map(c => ({ ...c }));
    }

    getValidSelectionText() {
      try {
        const sel = window.getSelection?.();
        if (!sel || sel.isCollapsed) return '';
        const anchorEl = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
        if (anchorEl?.closest?.('[data-pulse-composer="true"], #codex-pulse-root')) return '';
        const txt = String(sel.toString() || '').trim();
        return (txt.length >= 4 && txt.length <= 800) ? txt : '';
      } catch { return ''; }
    }

    spawnRipple(cx, color = null, maxR = 26) {
      const fx = this.getFxCfg();
      if (!fx.ripple) return;
      const pal = this.getActorPalette(null);
      while (this.ripples.length >= 8) this.ripples.shift();
      this.ripples.push({
        x: cx,
        r: 8,
        maxR: maxR * this.scaleFactor() * (this.petFxLevel === 'soft' ? 0.78 : 1),
        life: 1.0,
        rgb: color ? hexToRgbStr(color, pal.fxRgb) : pal.fxRgb
      });
    }

    spawnSparks(cx, cy, count = 2, optsOrColor = null) {
      const fx = this.getFxCfg();
      if (!fx.mult || fx.maxSparks <= 0) return;
      const opts = (optsOrColor && typeof optsOrColor === 'object') ? optsOrColor : { color: optsOrColor };
      if (opts.mood === 'dust') return; // zero dust/crumb particles ever
      const actorId = (opts.actorId && ACTOR_SIGNATURE_GLYPH[opts.actorId]) ? opts.actorId : (this.activeIds[0] || 'terminal');
      const ap = this.getActorPalette(actorId);
      const syncAccent = Boolean(this.chromaSync && this.useThemeChroma);
      const mood = opts.mood || 'trick';
      const sigGlyph = ACTOR_SIGNATURE_GLYPH[actorId] || 'star';
      const glyphCycle = mood === 'pet' ? ['heart', 'star'] : (mood === 'joy' ? ['note', 'star'] : [sigGlyph, 'star']);
      const maxBurst = this.petFxLevel === 'vivid' ? 4 : (this.petFxLevel === 'soft' ? 1 : 3);
      const n = Math.min(maxBurst, Math.max(1, Math.round(Math.min(3, count) * fx.mult)));
      const s = this.scaleFactor();
      for (let i = 0; i < n; i++) {
        while (this.sparks.length >= fx.maxSparks) this.sparks.shift();
        const glyph = glyphCycle[i % glyphCycle.length];
        const col = resolveLuminousColor(actorId, glyph === 'heart' ? 'pet' : mood, ap, syncAccent);
        const side = (i % 2 === 0 ? -1 : 1);
        const ox = opts.dirX ? (-6 * s) : (side * (16 + i * 5 + Math.random() * 5) * s);
        const oy = opts.dirX ? (-(10 + Math.random() * 8) * s) : (-(10 + i * 4 + Math.random() * 5) * s);
        this.sparks.push({
          x: cx + ox,
          y: cy + oy,
          vx: opts.dirX ? -(26 + Math.random() * 18) : (side * (8 + Math.random() * 9)),
          vy: -(24 + Math.random() * 14),
          life: 0.92 + Math.random() * 0.22,
          glyph,
          sway: side * (0.7 + Math.random() * 0.5),
          phase: Math.random() * Math.PI * 2,
          color: col,
          core: resolveEmblemCore(ap.isLight, col)
        });
      }
    }

    setOverride(actor, state, ms) {
      if (!actor) return;
      actor.overrideState = state;
      actor.overrideUntil = performance.now() + ms;
      actor.idleSince = performance.now();
    }

    maybeLateNightCare(lead) {
      const hr = new Date().getHours();
      if (!(hr >= 23 || hr < 5) || !lead || !this.showBubbles || this.isPopoverOpen?.()) return;
      const dayKey = new Date().toISOString().slice(0, 10);
      try {
        if (localStorage.getItem(NIGHT_CARE_KEY) === dayKey) return;
        localStorage.setItem(NIGHT_CARE_KEY, dayKey);
      } catch {}
      this.sayEmote(lead, 'clock', { category: 'alert', toast: '夜深了，跑完这一轮记得早点休息', icon: 'sunMoon', tone: 'info' });
    }

    notifyComposerActivity({ isKeystroke = false, slashCmd = '' } = {}) {
      if (!this.autoLink || this.destroyed || !this.actors.size) return;
      const now = performance.now();
      const list = [...this.actors.values()];
      if (slashCmd && SLASH_MSG[slashCmd] && (slashCmd !== this.lastSlashCmd || now - this.lastSlashAt > 3500)) {
        this.lastSlashCmd = slashCmd;
        this.lastSlashAt = now;
        for (const a of list) this.setOverride(a, slashCmd === 'review' ? 'tool' : 'thinking', 3200);
        this.sayEmote(list[0], slashCmd === 'review' ? 'code' : 'dots');
        this.wake();
        return;
      }
      if (isKeystroke) {
        // Keystroke cadence: subtle synchronized nod + restrained per-level keystroke pixel sparks
        this.lookOverrideX = -0.85;
        this.lookOverrideUntil = now + 1300;
        const beat = (now - this.lastKeystrokeAt) >= 95;
        if (beat) this.lastKeystrokeAt = now;
        const fx = this.getFxCfg();
        const chance = this.petFxLevel === 'vivid' ? 0.44 : 0.22;
        for (const a of list) {
          a.facing = -1;
          this.setOverride(a, 'typing', 1900);
          if (beat && fx.ambient && !this._flightActive && !a.jump) {
            a.sx = 1.045; a.sy = 0.955;
            if (Math.random() < chance) {
              const ap = this.getActorPalette(a.id);
              this.spawnSparks(a.x - 10 * this.scaleFactor(), this.rimY - 22 * this.scaleFactor(), 1, {
                actorId: a.id, color: ap.fx, dirX: -1
              });
            }
          }
        }
        this.wake();
      }
    }

    // User Action FX 1: Enter Send Boost — forward lean hop + optical thruster stream toward composer
    triggerSendBoost() {
      if (this.destroyed || !this.actors.size) return;
      const now = performance.now();
      const s = this.scaleFactor();
      for (const a of this.actors.values()) {
        a.facing = -1;
        a.idleSince = now;
        a.vy = -108;
        a.sx = 0.90; a.sy = 1.12;
        this.setOverride(a, 'thinking', 2400);
        const ap = this.getActorPalette(a.id);
        this.spawnRipple(a.x, ap.fx, 26);
        this.spawnSparks(a.x - 10 * s, this.rimY - 22 * s, 2, { actorId: a.id, mood: 'trick', dirX: -1 });
      }
      this.wake();
    }

    // User Action FX 2: Long Code Paste — startled mini-hop + miniature '!' spark
    triggerPasteReact() {
      if (this.destroyed || !this.actors.size) return;
      const now = performance.now();
      this.pasteAlertUntil = now + 720;
      for (const a of this.actors.values()) {
        a.facing = -1;
        a.idleSince = now;
        a.vy = -124;
        a.sx = 0.91; a.sy = 1.12;
        const ap = this.getActorPalette(a.id);
        this.spawnSparks(a.x, this.rimY - 34 * this.scaleFactor(), 2, { actorId: a.id, mood: 'trick' });
      }
      this.wake();
    }

    // User Action FX 3: Code Copy — joyful ^ ^ mini-hop + confirmation pixel wave
    triggerCopyReact() {
      if (this.destroyed || !this.actors.size) return;
      const now = performance.now();
      for (const a of this.actors.values()) {
        a.idleSince = now;
        a.petUntil = now + 1150;
        a.vy = -112;
        a.sx = 0.92; a.sy = 1.10;
        const ap = this.getActorPalette(a.id);
        this.spawnRipple(a.x, ap.fx, 26);
        this.spawnSparks(a.x, this.rimY - 30 * this.scaleFactor(), 2, { actorId: a.id, mood: 'joy' });
      }
      this.wake();
    }

    // User Action FX 4: Transcript Scroll Reading — vertical eye scan + subtle breeze streaks
    notifyScroll(deltaY = 0) {
      if (this.destroyed || !this.actors.size || Math.abs(deltaY) < 18) return;
      const now = performance.now();
      const dir = Math.sign(deltaY);
      this.scrollLookY = dir * 0.85;
      this.scrollLookUntil = now + 480;
      if (this.petFx && this.windLines.length < 4 && Math.random() < 0.45) {
        const list = [...this.actors.values()];
        const a = list[Math.floor(Math.random() * list.length)];
        const ap = resolvePalette(this.isLight, this.accent, this.petTint, a.id, this.chromaSync && this.useThemeChroma);
        this.windLines.push({
          x: a.x + (Math.random() - 0.5) * 28,
          y: this.rimY - (14 + Math.random() * 24) * this.scaleFactor(),
          vy: -dir * 42,
          life: 0.42,
          rgb: ap.fxRgb
        });
      }
      this.wake();
    }

    // User Action FX 5: Window Focus Return — warm silent welcome hop
    triggerWelcomeBack() {
      if (this.destroyed || !this.actors.size) return;
      const now = performance.now();
      let idx = 0;
      for (const a of this.actors.values()) {
        a.idleSince = now;
        a.petUntil = now + 1150;
        a.vy = -(88 + idx * 14);
        a.sx = 0.93; a.sy = 1.09;
        const ap = resolvePalette(this.isLight, this.accent, this.petTint, a.id, this.chromaSync && this.useThemeChroma);
        this.spawnRipple(a.x, ap.fx, 24);
        idx++;
      }
      this.wake();
    }

    // User Action FX 6: Theme / Accent / Eye Color Change — crisp makeover flash ring
    triggerChromaFlash() {
      if (this.destroyed || !this.actors.size) return;
      const now = performance.now();
      for (const a of this.actors.values()) {
        a.idleSince = now;
        a.vy = -96;
        a.sx = 0.92; a.sy = 1.10;
        const ap = this.getActorPalette(a.id);
        this.spawnRipple(a.x, ap.fx, 30);
        this.spawnSparks(a.x, this.rimY - 28 * this.scaleFactor(), 4, { actorId: a.id, color: ap.fx });
      }
      this.wake();
    }

    triggerToolErrorAlert(errCount = 1) {
      const list = [...this.actors.values()];
      if (!list.length) return;
      for (const a of list) this.setOverride(a, 'error', 3600);
      this.sayEmote(list[0], 'alert', { category: 'alert', toast: `检测到工具执行异常（累计 ${errCount} 次）`, icon: 'alert', tone: 'warn' });
      this.wake();
    }

    // Module C: 4 Form-Exclusive Double-Click Easter Eggs (with Signature Pure-Pixel FX & Emote)
    triggerDoubleClick(actor) {
      if (!actor) return false;
      const now = performance.now();
      const ap = this.getActorPalette(actor.id);
      this.wakeActor(actor, now);
      actor.sx = 1.10; actor.sy = 0.90;
      this.onBondAction?.('trick', actor.id);
      if (actor.id === 'terminal') {
        const next = !this.terminalHud;
        this.terminalHud = next;
        this.hudFlashUntil = now + 340;
        this.onToggleTerminalHud?.(next);
        this.spawnRipple(actor.x, ap.fx);
        this.spawnSparks(actor.x, this.rimY - 34 * this.scaleFactor(), 2, { actorId: 'terminal', mood: 'trick' });
        this.sayEmote(actor, 'sig');
      } else if (actor.id === 'cat') {
        this.setOverride(actor, 'stretch', 2300);
        this.spawnSparks(actor.x, this.rimY - 34 * this.scaleFactor(), 3, { actorId: 'cat', mood: 'trick' });
        this.spawnRipple(actor.x, ap.fx, 28);
        this.sayEmote(actor, 'purr');
      } else if (actor.id === 'penguin') {
        this.setOverride(actor, 'slide', 1800);
        const goLeft = actor.x > (this.minActorX() + this.maxActorX()) / 2;
        actor.facing = goLeft ? 1 : -1;
        actor.vx = goLeft ? -72 : 72;
        actor.y = -1;
        this.spawnSparks(actor.x, this.rimY - 18, 3, { actorId: 'penguin', mood: 'trick' });
        this.sayEmote(actor, 'flake');
      } else if (actor.id === 'shiba') {
        this.setOverride(actor, 'spin', 1700);
        actor.vy = -135;
        actor.sx = 0.90; actor.sy = 1.12;
        this.spawnSparks(actor.x, this.rimY - 32 * this.scaleFactor(), 3, { actorId: 'shiba', mood: 'trick' });
        this.spawnRipple(actor.x, ap.fx, 30);
        this.sayEmote(actor, 'paw');
      }
      this.wake();
      return true;
    }

    // Module B: Trigger Dual-Companion Encounter Nose-Boop & Combined Celebration
    triggerBondEncounter() {
      const now = performance.now();
      const list = [...this.actors.values()];
      if (list.length < 2) return false;
      this.cancelEncounter();
      const [a, b] = list[0].x <= list[1].x ? [list[0], list[1]] : [list[1], list[0]];
      const apA = this.getActorPalette(a.id), apB = this.getActorPalette(b.id);
      this.wakeActor(a, now); this.wakeActor(b, now);
      const midX = (a.x + b.x) / 2;
      if (Math.abs(b.x - a.x) > 58) {
        a.x = Math.max(this.minActorX(), midX - 28 * this.scaleFactor());
        b.x = Math.min(this.maxActorX(), midX + 28 * this.scaleFactor());
        this.separatePair();
      }
      a.facing = 1;
      b.facing = -1;
      a.walkDir = 0; b.walkDir = 0;
      a.petUntil = now + 1900;
      b.petUntil = now + 1900;
      a.vy = -112; b.vy = -112;
      a.sx = 0.90; a.sy = 1.12;
      b.sx = 0.90; b.sy = 1.12;
      this.spawnSparks(a.x, this.rimY - 34 * this.scaleFactor(), 2, { actorId: a.id, mood: 'pet' });
      this.spawnSparks(b.x, this.rimY - 34 * this.scaleFactor(), 2, { actorId: b.id, mood: 'pet' });
      this.spawnRipple(midX, apA.fx, 34);
      this.onBondAction?.('trick', a.id);
      this.sayEmote(a, 'heart');
      this.wake();
      return true;
    }

    setSideTelemetry(sideSnap) {
      const next = (sideSnap && typeof sideSnap === 'object' && sideSnap.threadId) ? sideSnap : null;
      const prevSig = this.sideSnap ? `${this.sideSnap.threadId}|${this.sideSnap.contextPercent}|${this.sideSnap.speed}|${this.sideSnap.activePhase}|${this.sideSnap.hasContext}` : '';
      const nextSig = next ? `${next.threadId}|${next.contextPercent}|${next.speed}|${next.activePhase}|${next.hasContext}` : '';
      if (prevSig === nextSig) return;
      this.sideSnap = next;
      if (this.anchorMode === 'side' && !this.wrap.hidden) this.drawOnce(performance.now());
    }

    getSideHudState() {
      const onSide = this.anchorMode === 'side';
      const ss = onSide ? this.sideSnap : null;
      const hasCtx = onSide ? Boolean(ss && ss.hasContext !== false && (ss.hasContext === true || ss.contextUsed > 0 || ss.contextPercent > 0)) : true;
      return {
        anchorMode: this.anchorMode,
        threadId: onSide ? (ss?.threadId || null) : null,
        hasCtx,
        contextPct: onSide ? (hasCtx ? Number(ss?.contextPercent || 0) : null) : this.telemetryCtxPct,
        speedTps: onSide ? (Number(ss?.speed) || 0) : this.telemetrySpeed,
        phase: onSide ? (ss?.activePhase || 'idle') : this.telemetryPhase
      };
    }

    applyTelemetry(tel) {
      if (!tel || tel.mode !== 'live' || !this.autoLink) return;
      const s = tel.session || {};
      const prev = this.telemetryPhase;
      this.telemetryPhase = s.activePhase || 'idle';
      this.telemetrySpeed = Number(s.speed || 0);
      this.telemetrySpeedStatus = s.speedStatus || 'idle';
      this.telemetryCtxPct = Number(s.contextPercent || 0);
      const now = performance.now();

      const curErr = Number(tel.tools?.errorCalls || 0);
      if (this.anchorMode === 'side') {
        this.lastToolErrors = curErr;
        return;
      }
      if (this.lastToolErrors >= 0 && curErr > this.lastToolErrors) {
        this.lastToolErrors = curErr;
        this.triggerToolErrorAlert(curErr);
        return;
      }
      this.lastToolErrors = curErr;

      const list = [...this.actors.values()];
      for (const a of list) {
        if (this.telemetryPhase === 'thinking') this.setOverride(a, 'thinking', 4200);
        else if (this.telemetryPhase === 'tool') this.setOverride(a, 'tool', 4200);
        else if (this.telemetryPhase === 'generating') this.setOverride(a, 'typing', 3600);
      }

      // Module B: Synchronized completion jump + per-character pixel celebration
      if (this.anchorMode !== 'side' && this.telemetryPhase === 'completed' && ['thinking', 'tool', 'generating'].includes(prev)) {
        list.forEach((a, idx) => {
          setTimeout(() => {
            if (this.destroyed) return;
            const ap = this.getActorPalette(a.id);
            this.setOverride(a, 'joy', 3400);
            a.vy = -155;
            a.sx = 0.89; a.sy = 1.13;
            this.spawnSparks(a.x, this.rimY - 32 * this.scaleFactor(), 3, { actorId: a.id, mood: 'joy' });
            this.spawnRipple(a.x, ap.fx, 30);
            this.wake();
          }, idx * 70);
        });
        this.maybeLateNightCare(list[0]);
      }

      if (this.telemetryPhase === 'tool') {
        const desc = describeToolAction(s.toolKind, s.activeToolName);
        this.activeToolKey = desc.key;
        const lead = list[0];
        if (lead && this.showBubbles && !this.isPopoverOpen?.()) {
          const cooled = this.lastToolBubbleAt === 0 || now - this.lastToolBubbleAt > 2400;
          if (desc.key !== this.lastToolBubbleKey && cooled) {
            this.lastToolBubbleKey = desc.key;
            this.lastToolBubbleAt = now;
            this.sayEmote(lead, 'code');
          }
        }
      } else {
        this.lastToolBubbleKey = '';
      }
      this.wake();
    }

    actorHitTest(clientX, clientY, stageBox = null) {
      if (!this.stageRect || this.wrap.hidden || this._flightActive) return null;
      if (!stageBox) this.refreshNativePopovers(performance.now());
      for (const c of this.blockedClientRects) {
        if (clientX >= c.left && clientX <= c.right && clientY >= c.top && clientY <= c.bottom) return null;
      }
      const r = stageBox || this.canvas.getBoundingClientRect();
      const lx = clientX - r.left, ly = clientY - r.top;
      const s = this.scaleFactor();
      for (const a of [...this.actors.values()].reverse()) {
        const meta = COMPANIONS[a.id];
        const hw = (meta.baseW * s) * 0.52;
        const hh = meta.baseH * s + 8;
        if (lx >= a.x - hw && lx <= a.x + hw && ly >= this.rimY + a.y - hh && ly <= this.rimY + a.y + 4) {
          return { actor: a, lx, ly };
        }
      }
      return null;
    }

    onContextMenu(e) {
      const hit = this.actorHitTest(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      this.onMenuOpen?.('pet-menu');
      this.onTactile?.('tap');
      this.menuTarget = hit.actor;
      this.syncMenuBadges();
      this.menu.hidden = false;
      const mw = this.menu.offsetWidth || 248;
      const mh = this.menu.offsetHeight || 260;
      const mx = Math.max(10, Math.min(window.innerWidth - mw - 10, Math.round(e.clientX - mw / 2)));
      const preferTop = Math.round(e.clientY - mh - 14);
      const my = preferTop >= 46
        ? preferTop
        : Math.max(46, Math.min(window.innerHeight - mh - 10, Math.round(e.clientY + 12)));
      this.menu.style.left = mx + 'px';
      this.menu.style.top = my + 'px';
    }

    runMenuAction(act) {
      const activeList = [...this.actors.values()];
      const a = (this.menuTarget && this.actors.has(this.menuTarget.id)) ? this.menuTarget : activeList[0];
      const ap = this.getActorPalette(a?.id || null);
      if (act === 'manage') { this.onOpenModal?.('companions'); return; }
      if (act === 'compact') {
        this.onQuickCompact?.();
        if (a) {
          this.wakeActor(a);
          a.vy = -110; a.sx = 0.92; a.sy = 1.1;
          this.setOverride(a, 'thinking', 2400);
          this.spawnSparks(a.x, this.rimY - 30 * this.scaleFactor(), 4, { actorId: a.id, color: ap.fx });
          this.sayEmote(a, 'dots');
        }
        this.wake();
        return;
      }
      if (act === 'review') {
        this.onQuickReview?.();
        if (a) {
          this.wakeActor(a);
          a.vy = -110; a.sx = 0.92; a.sy = 1.1;
          this.setOverride(a, 'tool', 2600);
          this.spawnSparks(a.x, this.rimY - 30 * this.scaleFactor(), 4, { actorId: a.id, color: ap.fx });
          this.sayEmote(a, 'code');
        }
        this.wake();
        return;
      }
      if (act === 'feed') {
        const sel = this.getValidSelectionText();
        if (sel && a) {
          this.wakeActor(a);
          this.onFeedSelection?.(sel);
          this.onBondAction?.('feed', a.id);
          a.petUntil = performance.now() + 1800;
          a.vy = -140; a.sx = 0.9; a.sy = 1.12;
          this.spawnSparks(a.x, this.rimY - 32 * this.scaleFactor(), 2, { actorId: a.id, mood: 'pet' });
          this.spawnRipple(a.x, ap.fx, 30);
          this.sayEmote(a, 'heart');
        }
        this.wake();
        return;
      }
      if (act === 'bond') {
        this.triggerBondEncounter();
        return;
      }
      if (act === 'pomodoro') {
        if (this.pomodoro.active) this.stopPomodoro();
        else this.startPomodoro(25, 'focus');
        return;
      }
      if (act === 'handover') {
        const res = this.onBuildHandover?.('copy');
        if (a) this.sayEmote(a, res?.ok ? 'ok' : 'alert', { toast: res?.ok ? '已复制上下文交接摘要' : '请先切进多轮对话再交接', icon: 'clipboard', tone: res?.ok ? 'ok' : 'warn' });
        return;
      }
      if (act === 'toggle_walk') {
        const next = !this.walkMode;
        this.onToggleWalk?.(next);
        if (a) this.sayEmote(a, 'ok', { toast: next ? '已开启框沿轻漫步' : '已切回安静守右沿', icon: 'compass', tone: 'info' });
        return;
      }
      if (act === 'reset') {
        this.syncActors(true);
        this.sparks.length = 0;
        this.ripples.length = 0;
        this.trails.length = 0;
        const fresh = [...this.actors.values()][0];
        if (fresh) this.sayEmote(fresh, 'ok');
        this.wake();
        return;
      }
      if (!a) return;
      if (act === 'trick' || act === 'sig') {
        this.triggerDoubleClick(a);
      } else if (act === 'pet' || act === 'wave') {
        const now = performance.now();
        this.wakeActor(a, now);
        a.petUntil = now + 2000;
        a.vy = -155; a.sx = 0.9; a.sy = 1.12;
        this.spawnSparks(a.x, this.rimY - 30 * this.scaleFactor(), 2, { actorId: a.id, mood: 'pet' });
        this.spawnRipple(a.x, ap.fx);
        this.onBondAction?.('pet', a.id);
        this.sayEmote(a, 'heart');
      } else if (act === 'cheer' || act === 'fireworks') {
        for (const c of this.actors.values()) {
          const cp = this.getActorPalette(c.id);
          this.wakeActor(c);
          this.setOverride(c, 'joy', 3400);
          c.vy = -165; c.sx = 0.9; c.sy = 1.12;
          this.spawnSparks(c.x, this.rimY - 32 * this.scaleFactor(), 3, { actorId: c.id, mood: 'joy' });
          this.spawnRipple(c.x, cp.fx, 30);
        }
        this.sayEmote(a, 'note');
      } else if (act === 'perch') {
        for (const c of this.actors.values()) {
          this.wakeActor(c);
          this.setOverride(c, 'perch', 14000);
          c.sx = 1.06; c.sy = 0.94;
        }
      } else if (act === 'doze') {
        for (const c of this.actors.values()) this.setOverride(c, 'doze', 7500);
        this.sayEmote(a, 'zzz');
      }
      this.wake();
    }

    onPointerDown(e) {
      if (e.button !== 0) return;
      this.menu.hidden = true;
      const hit = this.actorHitTest(e.clientX, e.clientY);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      // Preserve the grabbed position even in the middle of a crossing.
      this.encounter = null;
      this.canvas.setPointerCapture(e.pointerId);
      this.drag = {
        id: e.pointerId, actor: hit.actor,
        sx: e.clientX, sy: e.clientY, ox: hit.actor.x, oy: hit.actor.y,
        lx: e.clientX, ly: e.clientY, lt: performance.now(), moved: false
      };
      this.canvas.style.cursor = 'grabbing';
      this.wake();
    }

    onPointerMove(e) {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const d = this.drag, a = d.actor;
      const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (Math.hypot(dx, dy) > 4) d.moved = true;
      const now = performance.now();
      const dt = Math.max(0.01, (now - d.lt) / 1000);
      a.vx = (e.clientX - d.lx) / dt;
      a.vy = (e.clientY - d.ly) / dt;
      d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
      a.x = Math.max(this.minActorX(), Math.min(this.maxActorX(), d.ox + dx));
      const ceilY = this.getCeilY(a.id);
      const rawY = d.oy + dy;
      if (rawY < ceilY) {
        const over = Math.min(44, ceilY - rawY);
        a.y = ceilY;
        a.sx = 1 + over * 0.0052;
        a.sy = Math.max(0.76, 1 - over * 0.0052);
        if (!d.touchedCeil) {
          d.touchedCeil = true;
          const pal = resolvePalette(this.isLight, this.accent, this.petTint, a.id, this.chromaSync && this.useThemeChroma);
          const headTop = this.rimY + ceilY - (a.id === 'terminal' ? 48 : 42) * this.scaleFactor();
          this.spawnCeilWave(a.x, headTop, pal.fx);
        }
      } else {
        d.touchedCeil = false;
        a.y = Math.min(0, rawY);
      }
      this.drawOnce(now);
    }

    onPointerUp(e) {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const d = this.drag, a = d.actor;
      this.drag = null;
      this.canvas.style.cursor = 'pointer';
      const now = performance.now();
      if (!d.moved) {
        this.separatePair();
        if (this.lastClickInfo.id === a.id && now - this.lastClickInfo.at < 340) {
          this.lastClickInfo = { id: '', at: 0 };
          this.triggerDoubleClick(a);
          return;
        }
        this.lastClickInfo = { id: a.id, at: now };
        this.wakeActor(a, now);
        const ap = this.getActorPalette(a.id);
        const sel = this.getValidSelectionText();
        if (sel && this.onFeedSelection) {
          this.onFeedSelection(sel);
          this.onBondAction?.('feed', a.id);
          a.petUntil = now + 1900;
          a.vy = -145; a.sx = 0.90; a.sy = 1.12;
          this.spawnSparks(a.x, this.rimY - 32 * this.scaleFactor(), 2, { actorId: a.id, mood: 'pet' });
          this.spawnRipple(a.x, ap.fx, 30);
          this.sayEmote(a, 'heart');
        } else {
          a.petUntil = now + 2000;
          a.vy = -155; a.sx = 0.90; a.sy = 1.12;
          this.spawnSparks(a.x, this.rimY - 30 * this.scaleFactor(), 2, { actorId: a.id, mood: 'pet' });
          this.spawnRipple(a.x, ap.fx);
          this.onBondAction?.('pet', a.id);
          this.sayEmote(a, 'heart');
        }
      } else {
        a.vx = Math.max(-240, Math.min(240, a.vx));
        a.vy = Math.max(-260, Math.min(220, a.vy));
        if ((a.y === 0 && a.vy >= 0) || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) a.vx = a.vy = a.y = 0;
        a.walkDir = 0;
        a.walkUntil = now + 900;
        this.separatePair();
      }
      this.wake();
    }

    sayEmote(actor, emote = 'spark', opts = {}) {
      const category = opts.category || 'normal';
      if (!this.showBubbles || this.bubbleMode === 'quiet' || !actor) return;
      if (this.bubbleMode === 'alerts' && category !== 'alert') return;
      const cv = this.bubbleCanvas;
      if (!cv) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = 34, H = 28;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        cv.style.width = W + 'px';
        cv.style.height = H + 'px';
      }
      const bctx = cv.getContext('2d');
      if (bctx) {
        bctx.save();
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bctx.imageSmoothingEnabled = false;
        bctx.clearRect(0, 0, W, H);
        const ap = this.getActorPalette(actor.id);
        drawPixelSpeechBubble(bctx, 0, 0, W, H, Math.round(W / 2 - 2), emote, ap, false);
        bctx.restore();
      }
      this.bubble.dataset.emote = emote;
      this.bubble.hidden = false;
      const bx = Math.max(6, Math.min(this.stageWidth - W - 6 - (this.rightReserve || 0), Math.round(actor.x - W / 2)));
      const anchorTop = Number.isFinite(actor.topY) ? actor.topY : (this.rimY - 48 * this.scaleFactor());
      const bottomOffset = Math.max(58, Math.round(this.stageHeight - anchorTop + 10));
      this.bubble.style.left = bx + 'px';
      this.bubble.style.top = 'auto';
      this.bubble.style.bottom = bottomOffset + 'px';
      clearTimeout(this.bubble._t);
      this.bubble._t = setTimeout(() => { this.bubble.hidden = true; }, 950);
      if (opts.toast && this.onNotifyToast) {
        this.onNotifyToast({ icon: opts.icon || 'sparkles', tone: opts.tone || 'info', text: opts.toast });
      }
    }

    sayBubble(actor, text, category = 'normal') {
      const emote = category === 'alert' ? 'alert' : 'spark';
      this.sayEmote(actor, emote, { category, toast: category === 'alert' ? String(text || '').trim() : null, icon: 'bell', tone: category === 'alert' ? 'warn' : 'info' });
    }

    step(dt, now) {
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      const minX = this.minActorX(), maxX = this.maxActorX();

      // Check Pomodoro completion
      if (this.pomodoro.active && Date.now() >= this.pomodoro.endAt) {
        const doneKind = this.pomodoro.kind;
        this.pomodoro.active = false;
        this.pomodoro.endAt = 0;
        this.syncMenuBadges();
        this.onPomodoroChange?.(this.getPomodoroState());
        const list = [...this.actors.values()];
        for (const c of list) {
          this.setOverride(c, c.id === 'cat' ? 'stretch' : 'joy', 3400);
          c.vy = -140;
          this.spawnSparks(c.x, this.rimY - 32 * this.scaleFactor(), 3, { actorId: c.id, mood: 'joy' });
        }
        if (list[0]) {
          this.sayEmote(list[0], 'note', {
            category: 'alert',
            toast: doneKind === 'break' ? '小憩结束，精神满满继续推进吧' : '专注 25 分钟完成，起身喝口水歇 5 分钟吧',
            icon: 'bell', tone: 'ok'
          });
        }
        this.onPomodoroDone?.(doneKind);
      }

      const list = [...this.actors.values()];
      const fx = this.getFxCfg();
      const isBusy = ['thinking', 'tool', 'generating'].includes(this.telemetryPhase);

      // Smart 45-minute eye-care break nudge & 90s long-task gentle reassurance
      if (this.eyeCare && list.length && !document.hidden) {
        if (isBusy) {
          if (!this.busySinceMs) this.busySinceMs = now;
          if (!this.longWaitNotified && (now - this.busySinceMs) > 90000 && !this.isPopoverOpen?.()) {
            this.longWaitNotified = true;
            this.sayEmote(list[0], 'dots', { category: 'alert', toast: '深度推理推进中，伙伴陪你盯着进度', icon: 'pulse', tone: 'info' });
          }
        } else {
          this.busySinceMs = 0;
          this.longWaitNotified = false;
        }
        const anyAwake = list.some(a => (now - a.idleSince) < 95000);
        if (anyAwake) {
          this.activeFocusSec += dt;
          if (this.activeFocusSec >= 2700 && !this.isPopoverOpen?.()) {
            this.activeFocusSec = 0;
            const lead = list[0];
            this.setOverride(lead, lead.id === 'cat' ? 'stretch' : 'joy', 2400);
            this.sayEmote(lead, 'clock', { category: 'alert', toast: '已连续专注 45 分钟，起身远眺喝口水吧', icon: 'sunMoon', tone: 'info' });
          }
        } else {
          this.activeFocusSec = Math.max(0, this.activeFocusSec - dt * 2);
        }
      }

      // Per-level streaming pixel micro-particles
      if (fx.ambient && !reduced && !this._flightActive && this.telemetryPhase === 'generating' && list.length && !list.some(a => a.jump)) {
        const baseInt = this.petFxLevel === 'vivid' ? 540 : 880;
        const minInt = this.petFxLevel === 'vivid' ? 280 : 460;
        const interval = Math.max(minInt, baseInt - Math.min(340, (this.telemetrySpeed || 0) * 4));
        if (now - this.lastTypingSparkAt >= interval) {
          this.lastTypingSparkAt = now;
          const a = list[Math.floor(Math.random() * list.length)];
          const ap = this.getActorPalette(a.id);
          this.spawnSparks(a.x, this.rimY - 34 * this.scaleFactor(), 1, { actorId: a.id, color: ap.fx });
        }
      }

      let anyJumping = false;
      const pair = list.length === 2;
      const gap = pair ? PixelStageController.pairGap(this.scaleFactor()) : 0;
      const canWalk = this.walkMode && !reduced && (!pair || maxX - minX >= gap + 12);
      if (this.encounter && (!canWalk || !pair || this._flightActive || this.drag)) this.cancelEncounter();
      if (pair && canWalk && !this.encounter && !this.drag && !this._flightActive) {
        const [l, r] = list[0].x <= list[1].x ? list : [list[1], list[0]];
        // Start before a random idle deadline can strand the pair together.
        if (l.walkDir > r.walkDir && r.x - l.x <= gap + 4 && r.x - l.x >= gap - 0.001 &&
            list.every(a => !a.jump && !a.y && !a.vy && now >= a.overrideUntil && now >= a.petUntil)) {
          this.encounter = { l, r };
        }
      }
      for (const a of list) {
        // Spring damping for squash & stretch back to (1, 1)
        const spDamp = Math.min(1, dt * 13);
        a.sx = (a.sx || 1) + (1 - (a.sx || 1)) * spDamp;
        a.sy = (a.sy || 1) + (1 - (a.sy || 1)) * spDamp;

        if (a.jump) {
          if (reduced) {
            a.landedClientX = a.jump.ex;
            a.jump = null;
          } else {
            const j = a.jump;
            const rawT = (now - j.startAt) / j.dur;
            if (rawT < 0) {
              anyJumping = true;
              a.x = j.sx - (this._stageOriginLeft || 0);
              a.y = j.sy - ((this._stageOriginTop || 0) + this.rimY);
              continue;
            }
            const t = Math.min(1, rawT);
            const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            const cx = j.sx + (j.ex - j.sx) * e;
            const cy = j.sy + (j.ey - j.sy) * t - 4 * j.arcH * t * (1 - t);
            a.x = cx - (this._stageOriginLeft || 0);
            a.y = cy - ((this._stageOriginTop || 0) + this.rimY);
            a.facing = j.ex >= j.sx ? 1 : -1;
            if (t < 1) {
              if (t > 0) j.airborne = true;
              anyJumping = true;
              continue;
            }
            a.jump = null;
            a.landedClientX = j.ex;
            // A stalled first frame can skip the whole arc. Keep the feet on the new rim.
            if (!j.airborne && this.petFx) a.cueUntil = now + 280;
            a.sx = 1.14; a.sy = 0.86;
            const aPal = this.getActorPalette(a.id);
            this.spawnRipple(a.x, aPal.fx, 28);
            this.spawnSparks(a.x, this.rimY - 18 * this.scaleFactor(), 2, { actorId: a.id, mood: 'joy' });
            continue;
          }
        }

        if (this.drag?.actor === a) continue;
        // Slide horizontal momentum for penguin belly-slide + frost trail FX
        if (now < a.overrideUntil && a.overrideState === 'slide') {
          a.x += a.vx * dt;
          a.vx *= Math.pow(0.95, dt * 60);
          a.y = 0;
          if (a.x <= minX || a.x >= maxX) a.vx *= -0.4;
          if (this.petFx && !reduced && now - this.lastTrailAt >= 75 && Math.abs(a.vx) > 8) {
            this.lastTrailAt = now;
            const ap = this.getActorPalette(a.id);
            while (this.trails.length >= 6) this.trails.shift();
            this.trails.push({ x: a.x, y: this.rimY - 5, life: 0.88, col: resolveLuminousColor('penguin', 'trick', ap, this.chromaSync && this.useThemeChroma) });
          }
        } else if (a.y < 0 || a.vy !== 0) {
          a.vy += 680 * dt;
          a.y += a.vy * dt;
          a.x += a.vx * dt;
          a.vx *= Math.pow(0.86, dt * 60);
          const ceilY = this.getCeilY(a.id);
          if (a.y < ceilY) {
            const hitV = Math.abs(a.vy);
            a.y = ceilY;
            a.vy = Math.max(52, hitV * 0.48);
            a.sx = 1.18; a.sy = 0.82;
            const aPal = this.getActorPalette(a.id);
            const headTop = this.rimY + ceilY - (a.id === 'terminal' ? 48 : 42) * this.scaleFactor();
            this.spawnCeilWave(a.x, headTop, aPal.fx);
          }
          if (a.x <= minX && a.vx < -20) {
            a.x = minX; a.vx = -a.vx * 0.48; a.sx = 0.88; a.sy = 1.10;
          } else if (a.x >= maxX && a.vx > 20) {
            a.x = maxX; a.vx = -a.vx * 0.48; a.sx = 0.88; a.sy = 1.10;
          }
          if (a.y >= 0) {
            const impact = Math.abs(a.vy);
            a.y = 0;
            a.vy = impact > 65 ? -a.vy * 0.25 : 0;
            a.vx *= 0.6;
            if (impact > 55) {
              a.sx = 1.14; a.sy = 0.86;
              const aPal = this.getActorPalette(a.id);
              this.spawnRipple(a.x, aPal.fx, Math.min(32, 18 + impact * 0.08));
            }
          }
        }

        if (this.encounter) continue;
        if (canWalk && a.y === 0 && now > a.overrideUntil && now > a.petUntil) {
          if (now > a.walkUntil) {
            const pick = Math.random();
            a.walkDir = pick < 0.34 ? -1 : (pick < 0.68 ? 1 : 0);
            a.walkUntil = now + (a.walkDir === 0 ? 3400 + Math.random() * 2800 : 2400 + Math.random() * 2600);
          }
          if (a.walkDir !== 0) {
            a.facing = a.walkDir;
            a.x += a.walkDir * 11.5 * dt;
            if (a.x <= minX) { a.x = minX; a.walkDir = 1; a.facing = 1; }
            if (a.x >= maxX) { a.x = maxX; a.walkDir = -1; a.facing = -1; }
          }
        } else {
          a.walkDir = 0;
        }
        a.x = Math.max(minX, Math.min(maxX, a.x));
      }
      if (this._flightActive && !anyJumping) this._collapseToTargetStage(true);

      // Only walking permits a temporary overlap. Keep drops and resting poses clear.
      if (pair && !this.drag && !this._flightActive) {
        if (this.encounter) this.stepEncounter(dt, now, gap);
        this.separatePair();
        const [a, b] = list[0].x <= list[1].x ? list : [list[1], list[0]];
        const dist = b.x - a.x;
        // Sleep guard: if one dozes while other is awake & idle, gently scoot closer
        const aDoze = (now - a.idleSince > 95000) || (now < a.overrideUntil && a.overrideState === 'doze');
        const bDoze = (now - b.idleSince > 95000) || (now < b.overrideUntil && b.overrideState === 'doze');
        if (!this.encounter && !reduced && aDoze !== bDoze && dist > Math.max(68, gap + 6)) {
          const sleeper = aDoze ? a : b;
          const guard = aDoze ? b : a;
          const dir = Math.sign(sleeper.x - guard.x);
          guard.facing = dir;
          guard.x += dir * 10 * dt;
        }
      }

      // Idle Autonomous Micro-Theater (skip during flight so no mid-air ambient dust spawns)
      if (!reduced && !isBusy && !this.drag && !this.encounter && !this._flightActive && list.length) {
        const awakeIdle = list.filter(a => a.y === 0 && now > a.overrideUntil && now > a.petUntil && (now - a.idleSince) < 95000);
        // 1. Role-matched pixel chaser object (cursor / silver mote / snowflake / bouncy pixel ball)
        if (this.firefly) {
          const ff = this.firefly;
          ff.age += dt;
          ff.x += ff.vx * dt;
          if (ff.targetId === 'shiba') {
            ff.y = ff.baseY + 12 * this.scaleFactor() - Math.abs(Math.sin(ff.age * 5.2)) * 16 * this.scaleFactor();
          } else if (ff.targetId === 'penguin') {
            ff.y = ff.baseY + Math.sin(ff.age * 2.8) * 5 * this.scaleFactor() + ff.age * 3.5;
          } else {
            ff.y = ff.baseY + Math.sin(ff.age * 4.2) * 6 * this.scaleFactor();
          }
          const target = this.actors.get(ff.targetId);
          const nextGap = this.petFxLevel === 'vivid' ? (11000 + Math.random() * 8000) : (20000 + Math.random() * 14000);
          if (!ff.pounced && target && Math.abs(ff.x - target.x) < 18 * this.scaleFactor() && ff.age > 0.7) {
            ff.pounced = true;
            target.vy = -94;
            target.sx = 0.92; target.sy = 1.10;
            target.petUntil = now + 900;
            this.spawnSparks(ff.x, ff.y, 4, { actorId: target.id, color: ff.color });
            this.firefly = null;
            this.nextFireflyAt = now + nextGap;
          } else if (ff.age > 3.6) {
            this.firefly = null;
            this.nextFireflyAt = now + nextGap;
          }
        } else if (fx.chaser && awakeIdle.length && now >= this.nextFireflyAt) {
          const target = awakeIdle[Math.floor(Math.random() * awakeIdle.length)];
          const ap = this.getActorPalette(target.id);
          const fromLeft = target.x > this.stageWidth * 0.5;
          this.firefly = {
            targetId: target.id,
            x: target.x + (fromLeft ? -64 : 64) * this.scaleFactor(),
            baseY: this.rimY - 54 * this.scaleFactor(),
            y: this.rimY - 54 * this.scaleFactor(),
            vx: (fromLeft ? 34 : -34) * this.scaleFactor(),
            age: 0,
            pounced: false,
            color: ap.fx,
            rgb: ap.fxRgb
          };
        }

        // 2. Role-specific idle micro-habits (ECG scan / ear twitch / wing flap / tail wag)
        if (awakeIdle.length && now >= this.nextHabitAt) {
          this.nextHabitAt = now + 15000 + Math.random() * 12000;
          const a = awakeIdle[Math.floor(Math.random() * awakeIdle.length)];
          const hMap = { terminal: 'ecg', cat: 'ear', penguin: 'flap', shiba: 'wag' };
          a.habit = hMap[a.id] || '';
          a.habitUntil = now + 1500;
        }

        // 2b. Occasional cozy edge-perch ("趴栏") with awake idle gaze-tracking expression
        if (awakeIdle.length && now >= this.nextPerchAt) {
          const perchCands = awakeIdle.filter(a => a.walkDir === 0 && (now - a.idleSince) >= 14000 && (now - a.idleSince) < 76000);
          if (perchCands.length) {
            const target = perchCands[Math.floor(Math.random() * perchCands.length)];
            this.setOverride(target, 'perch', 10000 + Math.random() * 6000);
            target.sx = 1.05; target.sy = 0.95;
            this.nextPerchAt = now + 38000 + Math.random() * 24000;
          } else {
            this.nextPerchAt = now + 10000;
          }
        }

        // 3. Natural passive duo glance & synchronized blink when 2 companions idle together
        if (awakeIdle.length === 2 && now >= this.nextPassiveBondAt) {
          this.nextPassiveBondAt = now + 26000 + Math.random() * 16000;
          const [a, b] = awakeIdle[0].x <= awakeIdle[1].x ? [awakeIdle[0], awakeIdle[1]] : [awakeIdle[1], awakeIdle[0]];
          a.facing = 1; b.facing = -1;
          a.petUntil = now + 850; b.petUntil = now + 850;
          a.sx = 1.05; a.sy = 0.95; b.sx = 1.05; b.sy = 0.95;
          if (this.petFx) {
            const ap = this.getActorPalette(a.id);
            this.spawnSparks((a.x + b.x) / 2, this.rimY - 36 * this.scaleFactor(), 1, { actorId: a.id, mood: 'pet' });
          }
        }
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.x += (sp.vx + Math.sin(now / 210 + (sp.phase || i)) * 9 * (sp.sway || 0)) * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.pow(0.95, dt * 60);
        sp.vy *= Math.pow(0.96, dt * 60);
        sp.life -= dt * 1.08;
        if (sp.life <= 0) this.sparks.splice(i, 1);
      }
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.life -= dt * 1.65;
        rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 7.5);
        if (rp.life <= 0) this.ripples.splice(i, 1);
      }
      for (let i = this.trails.length - 1; i >= 0; i--) {
        this.trails[i].life -= dt * 2.1;
        if (this.trails[i].life <= 0) this.trails.splice(i, 1);
      }
      for (let i = this.ceilWaves.length - 1; i >= 0; i--) {
        const cw = this.ceilWaves[i];
        cw.life -= dt * 2.3;
        cw.w += (cw.maxW - cw.w) * Math.min(1, dt * 10);
        if (cw.life <= 0) this.ceilWaves.splice(i, 1);
      }
      for (let i = this.windLines.length - 1; i >= 0; i--) {
        const wl = this.windLines[i];
        wl.y += wl.vy * dt;
        wl.life -= dt * 2.4;
        if (wl.life <= 0) this.windLines.splice(i, 1);
      }
    }

    drawOnce(now = performance.now()) {
      if (!this.windowVisible || document.hidden) return;
      if (this.destroyed || this.wrap.hidden || !this.ctx) return;
      const ctx = this.ctx;
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      const pal = resolvePalette(this.isLight, this.accent, this.petTint);
      const s = this.scaleFactor();
      const t = now / 1000;
      const stageBox = { left: this._stageOriginLeft || 0, top: this._stageOriginTop || 0, width: this.stageWidth || 0 };
      // A pet can walk out from under a stationary pointer.
      if (!this.drag && this.canvas.style.pointerEvents === 'auto' &&
          !this.actorHitTest(this.pointer.clientX, this.pointer.clientY, stageBox)) this.canvas.style.pointerEvents = 'none';
      const hr = new Date().getHours();
      const isLateNight = hr >= 23 || hr < 5;
      const pomo = this.getPomodoroState();
      const speedRate = 1 + Math.min(0.6, (this.telemetrySpeed || 0) / 85);

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, this.stageWidth, this.stageHeight);
      if (this.blockedRects.length && now - this._lastBlockScan >= 260) this.refreshNativePopovers(now);

      // Render pure-pixel penguin frost shards, discrete ground pixel waves & ceiling bump segments
      const pUnit = Math.max(1.5, Math.round(2 * s));
      if (this.petFx) {
        for (const tr of this.trails) {
          if (tr.life > 0.25) {
            const trCol = tr.col || (pal.isLight ? '#0369a1' : '#7dd3fc');
            drawPixelGlyph(ctx, 'flake', tr.x, tr.y, Math.max(1.5, Math.round(1.5 * s)), trCol, resolveEmblemCore(pal.isLight, trCol));
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(tr.x - 1), Math.round(tr.y - 1), 2, 2);
          }
        }
        for (const rp of this.ripples) {
          const a = Math.max(0, Math.min(1, rp.life));
          const dashW = Math.max(2, Math.round((4 + (1 - a) * 2) * s));
          const gap = Math.round(rp.r);
          const ry = Math.round(this.rimY - 2);
          ctx.fillStyle = `rgba(${rp.rgb},${(a * (pal.isLight ? 0.56 : 0.76)).toFixed(2)})`;
          ctx.fillRect(Math.round(rp.x - gap - dashW), ry, dashW, 2);
          ctx.fillRect(Math.round(rp.x + gap), ry, dashW, 2);
          if (a > 0.35) {
            ctx.fillStyle = `rgba(${rp.rgb},${(a * 0.42).toFixed(2)})`;
            ctx.fillRect(Math.round(rp.x - gap - dashW - 4), ry - 2, 2, 2);
            ctx.fillRect(Math.round(rp.x + gap + dashW + 2), ry - 2, 2, 2);
          }
        }
        for (const cw of this.ceilWaves) {
          const a = Math.max(0, Math.min(1, cw.life));
          const step = Math.round(cw.w * 0.22);
          const cy = Math.round(cw.y);
          for (let k = -2; k <= 2; k++) {
            const wAlpha = (a * (1 - Math.abs(k) * 0.28) * 0.88).toFixed(2);
            ctx.fillStyle = `rgba(${cw.rgb},${wAlpha})`;
            ctx.fillRect(Math.round(cw.x + k * step - 2), cy, k === 0 ? 4 : 3, 2);
          }
        }
      }

      const onSideHud = this.anchorMode === 'side';
      const ssHud = onSideHud ? this.sideSnap : null;
      const effPhase = onSideHud ? (ssHud?.activePhase || 'idle') : this.telemetryPhase;
      const effSpeed = onSideHud ? (Number(ssHud?.speed) || 0) : this.telemetrySpeed;
      const effSpeedStatus = onSideHud ? (ssHud?.speedStatus || 'idle') : this.telemetrySpeedStatus;
      const effHasCtx = onSideHud ? Boolean(ssHud && ssHud.hasContext !== false && (ssHud.hasContext === true || ssHud.contextUsed > 0 || ssHud.contextPercent > 0)) : true;
      const effCtxPct = onSideHud ? (effHasCtx ? Number(ssHud?.contextPercent || 0) : null) : this.telemetryCtxPct;
      const isBusy = ['thinking', 'tool', 'generating'].includes(effPhase);
      const hasDuo = this.actors.size >= 2;
      const hudFlashProg = (this.hudFlashUntil > now) ? (1 - (this.hudFlashUntil - now) / 340) : 0;
      let idx = 0;
      for (const a of this.actors.values()) {
        let st = 'idle';
        if (isBusy && a.overrideState === 'perch') { a.overrideUntil = 0; a.overrideState = ''; }
        if (now < a.overrideUntil && a.overrideState) st = a.overrideState;
        else if (this.encounter) st = 'walk';
        else if (isBusy) st = effPhase === 'generating' ? 'typing' : effPhase;
        else if (a.walkDir !== 0) st = 'walk';
        else if (now - a.idleSince > 95000) st = 'doze';
        if (isBusy) a.idleSince = now;
        const pet = now < a.petUntil;

        let lookX = 0, lookY = 0, hoverProx = 0;
        if (this.firefly && this.firefly.targetId === a.id) {
          lookX = Math.max(-1, Math.min(1, (this.firefly.x - a.x) / 48));
          lookY = Math.max(-1, Math.min(1, (this.firefly.y - (this.rimY - 24 * s)) / 48));
        } else if (now < this.scrollLookUntil) {
          lookY = this.scrollLookY;
        } else if (now < this.lookOverrideUntil) {
          lookX = this.lookOverrideX;
          lookY = 0.25;
        } else if (this.pointer.active && stageBox.width > 0) {
          const ax = stageBox.left + a.x;
          const ay = stageBox.top + this.rimY - 24 * s;
          const dx = this.pointer.clientX - ax;
          const dy = this.pointer.clientY - ay;
          lookX = Math.max(-1, Math.min(1, dx / 140));
          lookY = Math.max(-1, Math.min(1, dy / 120));
          const dist = Math.hypot(dx, dy);
          if (dist < 76) hoverProx = 1 - dist / 76;
        }

        const env = {
          facing: a.facing || 1,
          jumpY: a.y || 0,
          squashX: a.sx || 1,
          squashY: a.sy || 1,
          hoverProx,
          petFx: this.petFx,
          habit: (a.habitUntil && now < a.habitUntil) ? a.habit : '',
          pasteAlert: now < this.pasteAlertUntil,
          nightLamp: (hr >= 22 || hr < 5),
          hudFlashProg: a.id === 'terminal' ? hudFlashProg : 0,
          duoHudAuto: hasDuo && a.id === 'terminal' && isBusy,
          speedRate,
          speedTps: effSpeed,
          hasCtx: effHasCtx,
          contextPct: effCtxPct,
          ctxHigh: idx === 0 && effCtxPct !== null && effCtxPct >= 75,
          ctxCritical: idx === 0 && effCtxPct !== null && effCtxPct >= 85,
          stalled: idx === 0 && isBusy && effSpeedStatus === 'stalled',
          toolKey: this.activeToolKey,
          terminalHud: this.terminalHud,
          accessory: this.accessory,
          outfit: resolveOutfit(this.petOutfits, a.id, this.accessory),
          yawn: isLateNight && st === 'idle' && !reduced && (t % 11 > 10.2),
          pomoActive: pomo.active,
          pomoKind: pomo.kind,
          pomoRemainSec: pomo.remainSec,
          pomoProgress: pomo.progress
        };

        const actorPal = resolvePalette(this.isLight, this.accent, this.petTint, a.id, this.chromaSync && this.useThemeChroma);
        if (reduced || !this.petFx) a.cueUntil = 0;
        if (now < a.cueUntil) {
          const k = (a.cueUntil - now) / 280;
          const cy = Math.round(this.rimY - (6 + 7 * (1 - k)) * s);
          ctx.save();
          ctx.fillStyle = actorPal.fx;
          ctx.globalAlpha = Math.min(1, k * 1.6);
          for (const dir of [-1, 1]) {
            const cx = Math.round(a.x + dir * (21 + 7 * (1 - k)) * s);
            ctx.fillRect(cx - 2, cy, 5, 2);
            ctx.fillRect(cx, cy - 2, 1, 6);
            ctx.fillRect(cx - dir * 4, cy - 5, 2, 2);
          }
          ctx.restore();
        }
        const res = renderForm(ctx, a.id, a.x, this.rimY + a.y, s, t, st, actorPal, pet, lookX, lookY, reduced, env);
        a.topY = res?.top ?? (this.rimY + a.y - 46 * s);
        idx++;
      }

      // Render role-matched pure-pixel chaser object & stepped pixel scroll breeze
      if (this.petFx) {
        for (const wl of this.windLines) {
          const wx = Math.round(wl.x), wy = Math.round(wl.y);
          ctx.fillStyle = `rgba(${wl.rgb},${Math.max(0, wl.life * 0.52).toFixed(2)})`;
          ctx.fillRect(wx, wy, 2, 4);
          ctx.fillStyle = `rgba(${wl.rgb},${Math.max(0, wl.life * 0.28).toFixed(2)})`;
          ctx.fillRect(wx, wy + 5, 2, 2);
        }
        if (this.firefly) {
          const ff = this.firefly;
          const fx = Math.round(ff.x), fy = Math.round(ff.y);
          const fid = ff.targetId;
          if (fid === 'terminal') {
            // Blinking pixel block cursor
            ctx.fillStyle = ff.color;
            ctx.fillRect(fx - 2, fy - 3, 4, 6);
            if (Math.floor(t * 6) % 2 === 0) {
              ctx.fillStyle = pal.isLight ? '#ffffff' : '#09090b';
              ctx.fillRect(fx - 1, fy - 1, 2, 2);
            }
          } else if (fid === 'penguin') {
            // Crisp drifting pixel snowflake
            const fCol = resolveLuminousColor('penguin', 'trick', pal, this.chromaSync && this.useThemeChroma);
            drawPixelGlyph(ctx, 'flake', fx, fy, Math.max(1.5, Math.round(1.6 * s)), fCol, resolveEmblemCore(pal.isLight, fCol));
          } else if (fid === 'shiba') {
            // Bouncing pixel ball (3x3 clipped corners)
            ctx.fillStyle = resolveLuminousColor('shiba', 'trick', pal, this.chromaSync && this.useThemeChroma);
            ctx.fillRect(fx - 2, fy - 3, 4, 6);
            ctx.fillRect(fx - 3, fy - 2, 6, 4);
            ctx.fillStyle = pal.isLight ? '#fef3c7' : '#ffffff';
            ctx.fillRect(fx - 1, fy - 2, 2, 2);
          } else {
            // Cat: crisp luminous 4-point pixel star
            const cCol = resolveLuminousColor('cat', 'trick', pal, this.chromaSync && this.useThemeChroma);
            drawPixelGlyph(ctx, 'star', fx, fy, 1.5, cCol, resolveEmblemCore(pal.isLight, cCol));
          }
        }
      }

      // Luminous upward-floating pure-pixel emblems (full clarity + crisp final star pop-out, zero muddy gray fade)
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        if (sp.life > 0.24) {
          drawPixelGlyph(ctx, sp.glyph || 'star', sp.x, sp.y, pUnit, sp.color || '#ffffff', sp.core || resolveEmblemCore(pal.isLight, sp.color));
        } else {
          ctx.fillStyle = pal.isLight ? (sp.color || '#312e81') : '#ffffff';
          ctx.fillRect(Math.round(sp.x - 1), Math.round(sp.y - 1), 2, 2);
        }
      }
      ctx.restore();
    }

    isHighMotion(now) {
      if (this._flightActive || this.encounter) return true;
      if (['thinking', 'tool', 'generating'].includes(this.telemetryPhase)) return true;
      if (this.sparks.length || this.ripples.length || this.trails.length || this.ceilWaves.length || this.windLines.length || this.firefly) return true;
      if (this.hudFlashUntil > now || this.scrollLookUntil > now || this.lookOverrideUntil > now) return true;
      if (this.pointer.active && this.stageWidth > 0) {
        const px = this.pointer.clientX - (this._stageOriginLeft || 0);
        const py = this.pointer.clientY - (this._stageOriginTop || 0);
        if (px >= -70 && px <= this.stageWidth + 70 && py >= -40 && py <= this.stageHeight + 70) return true;
      }
      for (const a of this.actors.values()) {
        if (a.walkDir !== 0 || Math.abs(a.vx) > 0.5 || Math.abs(a.vy) > 0.5 || Math.abs(a.y) > 0.5) return true;
        if (now < a.overrideUntil || now < a.petUntil || now < a.cueUntil) return true;
      }
      return false;
    }

    wake() {
      if (this.destroyed || this.raf || this.wrap.hidden || document.hidden || !this.windowVisible) return;
      this.lastFrame = performance.now();
      const loop = now => {
        this.raf = 0;
        if (this.destroyed || document.hidden || !this.windowVisible || this.wrap.hidden) return;
        const busyNow = ['thinking', 'tool', 'generating'].includes(this.telemetryPhase);
        const cap = this.fpsCap;
        const calmIdle = !busyNow && !this.isHighMotion(now);
        const targetFps = calmIdle ? Math.min(cap || 14, 14) : cap;
        if (window.__CodexPulseSurface.isDrawDue(this, now, targetFps)) {
          this._lastDrawAt = now;
          const dt = Math.min(0.08, Math.max(0.004, (now - this.lastFrame) / 1000));
          this.lastFrame = now;
          this.step(dt, now);
          this.drawOnce(now);
        }
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }

    triggerMilestoneCelebration() {
      const list = [...this.actors.values()];
      if (!list.length) return;
      for (const c of list) {
        const cp = this.getActorPalette(c.id);
        this.wakeActor(c);
        this.setOverride(c, 'joy', 2800);
        c.vy = -170; c.sx = 0.88; c.sy = 1.14;
        this.spawnSparks(c.x, this.rimY - 34 * this.scaleFactor(), 4, { actorId: c.id, mood: 'joy' });
        this.spawnRipple(c.x, cp.fx, 34);
      }
      this.sayEmote(list[0], 'star');
      this.wake();
    }

    destroy() {
      this.destroyed = true;
      this.encounter = null;
      this._flightActive = false;
      this.exemptEls = [];
      this._targetStage = null;
      this._stableAnchor = null;
      this._lastLandedAt = 0;
      if (this.raf) cancelAnimationFrame(this.raf);
      clearTimeout(this.bubble?._t);
      document.removeEventListener('pointermove', this._onDocMove);
      document.removeEventListener('pointerdown', this._onDocDown);
      this.menu?.remove();
      this.wrap?.remove();
    }
  }

  window.__CodexPulsePixelStage = {
    COMPANIONS,
    COMPANION_ORDER,
    ACCESSORIES,
    ACCESSORY_ORDER,
    HEAD_ACCESSORY_ORDER,
    NECK_ACCESSORY_ORDER,
    PET_TINTS,
    PET_TINT_ORDER,
    RARE_TINT_ORDER,
    BOND_TIERS,
    HONOR_GROUPS,
    HONORS,
    FX_LEVELS,
    FX_LEVEL_ORDER,
    PREVIEW_ACTIONS,
    PIXEL_EMOTES,
    BUBBLE_MODES,
    MAX_ACTIVE,
    resolveOutfit,
    renderPrismScale,
    computeFormStar,
    computeMilestones,
    computeBondLevel,
    evaluateProgression,
    drawCompanionPreview,
    PixelStageController
  };
})();
