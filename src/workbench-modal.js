// Codex Pulse v4.3 — Precision Matte Home Deck & 492px Right-Slide Drawer
// 4 Focused Tabs: 概览 · 提示词 · 伙伴 · 外观 (Zero Windows Color Emojis, Monochrome Linear SVG)
(() => {
  'use strict';

  // Keep media, playback and theme independent of the glass settings.
  const GLASS_AREAS = ['title','side','input','dock','drawer','popup'];
  const GLASS_LOOKS = [
    { id:'balanced', label:'均衡舒适', hint:'跟随主题，兼顾背景与文字', canvas:82, scrim:20, blur:0 },
    { id:'clear', label:'通透玻璃', hint:'减轻遮罩，保留更多壁纸细节', canvas:44, scrim:12, blur:0,
      title:[4,8], side:[5,10], input:[83,20], dock:[62,22], drawer:[60,24], popup:[65,20] },
    { id:'read', label:'专注阅读', hint:'柔化背景，提高文字对比度', canvas:94, scrim:68, blur:12,
      title:[44,12], side:[54,16], input:[98,12], dock:[94,14], drawer:[94,14], popup:[94,14] }
  ];
  function glassPatch(preset, fit) {
    const { canvas, scrim, blur } = preset;
    const patch = { panelOpacity:74, convScrim:canvas, localLook:{ fit, wallBlur:blur, wallDim:0, convScrim:scrim } };
    for (const key of GLASS_AREAS) {
      const [op, blurPx] = preset[key] || [null,null];
      patch[key+'Opacity'] = op;
      patch[key+'Blur'] = blurPx;
    }
    return patch;
  }
  function activeGlassLook(prefs) {
    const local = prefs.localWallLook;
    return GLASS_LOOKS.find(preset => {
      const {localLook,...fields} = glassPatch(preset, local.fit);
      return Object.keys(fields).every(k => (prefs[k] ?? null) === fields[k]) &&
        Object.keys(localLook).every(k => local[k] === localLook[k]);
    })?.id;
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));
  const ic = (name, size = 14) => window.__CodexPulseIcons?.ic(name, size) || '';

  const { shortToolName, activeAction, toolDuration } = window.__CodexPulseOptics;
  const slotNo = n => String(n).padStart(2, '0');

  function toolStatRow(tc, total, byAction) {
    const pct = clamp(tc.count / total * 100);
    const share = pct > 0 && pct < 0.1 ? '&lt;0.1' : Math.round(pct * 10) / 10;
    const label = byAction ? tc.name : shortToolName(tc.name);
    const names = tc.names?.join('、') || tc.name;
    return `<div class="pm-tool-row" title="${esc(label)} · ${esc(names)}">
      <div class="pm-tool-top">
        <b>${esc(label)}${tc.errors ? ` <em class="pm-tool-err">失败 ${Number(tc.errors)} 次</em>` : ''}</b>
        <span>${Number(tc.count)} 次 · ${share}%</span>
        <span>平均 ${toolDuration(tc.avgMs)}</span>
      </div>
      <div class="pm-tool-bar"><i style="width:${pct}%"></i></div>
    </div>`;
  }

  const LEGACY_PROMPT_ICON = { '🔍': 'search', '📐': 'compass', '🧪': 'flask', '🧹': 'compress', '📋': 'clipboard', '✦': 'sparkles', '⤓': 'download' };
  const promptIconSvg = (rawIcon, size = 13) => {
    const key = LEGACY_PROMPT_ICON[rawIcon] || (window.__CodexPulseIcons?.PATHS?.[rawIcon] ? rawIcon : 'sparkles');
    return ic(key, size);
  };

  const DEFAULT_QUICK_PROMPTS = [
    { id: 'review', icon: 'search', label: '审阅改动找风险', text: '请先审阅我最近的改动，重点检查边界条件、潜在回归与性能风险，再给出修改建议。', slash: 'review' },
    { id: 'plan', icon: 'compass', label: '先出方案再施工', text: '请先只读分析相关代码并给出简洁实施方案与取舍，等我确认后再修改文件。', slash: 'plan' },
    { id: 'test', icon: 'flask', label: '补测试并验证', text: '请为当前改动补充覆盖核心路径与边界情况的自动化测试，跑通并汇报验证结果。', slash: '' },
    { id: 'compact', icon: 'compress', label: '精简上下文', text: '/compact', slash: 'compact' },
    { id: 'handover', icon: 'clipboard', label: '提炼交接摘要', text: '__HANDOVER__', slash: '' }
  ];

  const TAB_ALIAS = {
    overview: 'pulse',
    heatmap: 'pulse',
    models: 'pulse',
    pulse: 'pulse',
    tools: 'tasks',
    tasks: 'tasks',
    prompts: 'tasks',
    companions: 'companions',
    workflow: 'atelier',
    appearance: 'atelier',
    atelier: 'atelier'
  };

  function fmtResetClockLocal(ts, nowMs = Date.now()) {
    if (!Number.isFinite(ts) || ts <= 0) return '';
    const dt = new Date(ts);
    const now = new Date(nowMs);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((dayStart(dt) - dayStart(now)) / 86400000);
    if (diffDays === 0) return `今日 ${hh}:${mm}`;
    if (diffDays === 1) return `明日 ${hh}:${mm}`;
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][dt.getDay()];
    return `${wd} ${hh}:${mm}`;
  }

  function fmtCountdownLocal(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '即将重置';
    const totalMin = Math.max(1, Math.round(ms / 60000));
    if (totalMin < 60) return `${totalMin}m`;
    const hrs = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hrs < 24) return mins > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const remH = hrs % 24;
    return remH > 0 ? `${days}天 ${remH}h` : `${days}天`;
  }

  function resolveResetPred(w, nowMs = Date.now()) {
    if (!w || !Number.isFinite(w.resetsAt)) return null;
    if (w.expired || w.resetsAt <= nowMs) return null;
    const effMin = (Number.isSafeInteger(w.minutes) && w.minutes > 0) ? w.minutes : 10080;
    const isShort = effMin <= 360;
    const kind = w.kind || (isShort ? '5h' : (effMin <= 1440 ? 'daily' : (effMin <= 11520 ? 'weekly' : 'monthly')));
    const shortTag = w.shortTag || (isShort ? `${Math.max(1, Math.round(effMin / 60))}h` : (effMin <= 1440 ? '日' : (effMin <= 11520 ? '周' : '月')));
    const windowMs = effMin * 60 * 1000;
    const remainingMs = Math.max(0, Math.min(windowMs, w.resetsAt - nowMs));
    if (w.resetPrediction && Number.isFinite(w.resetPrediction.safeRate)) {
      return {
        ...w.resetPrediction,
        windowKind: w.resetPrediction.windowKind || kind,
        shortTag: w.resetPrediction.shortTag || shortTag,
        resetClock: fmtResetClockLocal(w.resetsAt, nowMs),
        countdown: fmtCountdownLocal(remainingMs)
      };
    }
    const used = clamp(Number(w.usedPercent ?? w.percent ?? w.used_percent ?? (100 - (w.remainingPercent ?? 100))), 0, 100);
    const remPct = Math.max(0, Math.round((100 - used) * 10) / 10);
    const elapsedMs = Math.max(60000, windowMs - remainingMs);
    const unitMs = isShort ? 3600000 : 86400000;
    const unitLabel = isShort ? '%/h' : '%/天';
    const elapsedUnits = Math.max(1, elapsedMs / unitMs);
    const realRemUnits = remainingMs / unitMs;
    const safeRemUnits = Math.max(0.1, realRemUnits);
    const samplingWindowMs = effMin <= 360 ? 30 * 60 * 1000 : (effMin <= 1440 ? 3 * 3600 * 1000 : (effMin <= 11520 ? 12 * 3600 * 1000 : 24 * 3600 * 1000));
    const samplingUsedLimit = effMin <= 360 ? 15 : (effMin <= 1440 ? 12 : 10);
    const isSampling = elapsedMs < samplingWindowMs && used < samplingUsedLimit;
    const safeRate = Math.round((remPct / safeRemUnits) * 10) / 10;
    const burnRate = used <= 0.5 ? 0 : Math.round((used / elapsedUnits) * 10) / 10;
    let status = 'abundant';
    let projectedRemainAtReset = remPct;
    let depleteAt = null;
    let depleteClock = null;
    let gapMinutes = 0;
    let headline = `重置时预计余 ${Math.round(remPct)}%`;
    let advice = `余量极充裕 · 建议用量 ${safeRate}${unitLabel}`;
    if (isSampling) {
      status = 'sampling';
      projectedRemainAtReset = remPct;
      headline = '新周期采样中 · 余量充裕';
      advice = `建议用量 ${safeRate}${unitLabel}`;
    } else if (burnRate > 0.1) {
      const projUse = burnRate * realRemUnits;
      const applyOk = () => {
        projectedRemainAtReset = Math.max(0, Math.round((remPct - projUse) * 10) / 10);
        status = projectedRemainAtReset >= 25 ? 'abundant' : (projectedRemainAtReset >= 8 ? 'steady' : 'tight');
        headline = `重置时预计余 ${Math.round(projectedRemainAtReset)}%`;
        advice = projectedRemainAtReset >= 25 ? `可放心提速 · 建议用量 ${safeRate}${unitLabel}` : `保持当前节奏 · 建议用量 ${safeRate}${unitLabel}`;
      };
      if (projUse <= remPct) {
        applyOk();
      } else {
        const depAt = nowMs + Math.round((remPct / burnRate) * unitMs);
        if (depAt < w.resetsAt && (w.resetsAt - depAt) >= 60000) {
          depleteAt = depAt;
          gapMinutes = Math.max(1, Math.round((w.resetsAt - depAt) / 60000));
          const gapH = Math.max(1, Math.round(gapMinutes / 60));
          depleteClock = fmtResetClockLocal(depAt, nowMs);
          status = 'depleting';
          projectedRemainAtReset = 0;
          headline = `预计 ${depleteClock} 见底（早于重置 ${gapMinutes < 90 ? gapMinutes + 'm' : gapH + 'h'}）`;
          advice = `降速至 ≤${safeRate}${unitLabel} 可稳撑至重置`;
        } else {
          applyOk();
        }
      }
    }
    return {
      windowKind: kind,
      shortTag,
      resetAt: w.resetsAt,
      resetClock: fmtResetClockLocal(w.resetsAt, nowMs),
      countdown: fmtCountdownLocal(remainingMs),
      unitLabel, burnRate, safeRate, sampling: isSampling, status, projectedRemainAtReset,
      depleteAt, depleteClock, gapMinutes, headline, advice
    };
  }

  class WorkbenchModalController {
    constructor({ shadowRoot, getPrefs, updatePrefs, previewPrefs, commitPrefs, onUploadWallpaper, onRestoreWallBackup, onActivateWallpaperSlot, onDeleteWallpaperSlot, onToggleWallVideo, getWallpaperSlots, onClearWallpaper, onPreviewChime, onPreviewTactile, onNotify, onSaveExportFile, getSurfaceState, onCommand, onPetAction, onExportMarkdown, onInsertPrompt, onBuildHandover, onOpenHistorySearch, onInsertCompact, getHostSyncState, getHostHealth, onCopyDiagnostic, getTurnCount, onOpenChange, onDockPreview, getPomodoroState, onPomodoroAction }) {
      this.shadow = shadowRoot;
      this.getPrefs = getPrefs;
      this.updatePrefs = updatePrefs;
      this.previewPrefs = previewPrefs || updatePrefs;
      this.commitPrefs = commitPrefs || (() => {});
      this._livePatch = {};
      this._liveRaf = 0;
      this._liveCommitTimer = 0;
      this.onRestoreWallBackup = onRestoreWallBackup;
      this.onUploadWallpaper = onUploadWallpaper;
      this.onActivateWallpaperSlot = onActivateWallpaperSlot || null;
      this.onDeleteWallpaperSlot = onDeleteWallpaperSlot || null;
      this.onToggleWallVideo = onToggleWallVideo || null;
      this.getWallpaperSlots = getWallpaperSlots || (() => []);
      this.onClearWallpaper = onClearWallpaper;
      this.onPreviewChime = onPreviewChime;
      this.onPreviewTactile = onPreviewTactile || null;
      this.onNotify = onNotify || null;
      this.onSaveExportFile = onSaveExportFile || null;
      this.getSurfaceState = getSurfaceState || (() => ({}));
      this.onCommand = onCommand;
      this.onPetAction = onPetAction;
      this.onExportMarkdown = onExportMarkdown;
      this.onInsertPrompt = onInsertPrompt;
      this.onBuildHandover = onBuildHandover;
      this.onOpenHistorySearch = onOpenHistorySearch || null;
      this.onInsertCompact = onInsertCompact || null;
      this.getHostSyncState = getHostSyncState || (() => ({ mirrored: false }));
      this.getHostHealth = getHostHealth || (() => null);
      this.onCopyDiagnostic = onCopyDiagnostic || null;
      this.getTurnCount = getTurnCount || (() => 0);
      this.onOpenChange = onOpenChange || null;
      this.onDockPreview = onDockPreview;
      this.getPomodoroState = getPomodoroState || (() => ({ active: false, remainSec: 0, kind: 'focus' }));
      this.onPomodoroAction = onPomodoroAction || null;
      this._pomoTick = 0;
      this._previewTick = 0;
      this._renderCompPreviews = null;
      this.previewAction = 'idle';
      this.previewEmoteUntil = 0;
      this.telemetry = null;
      this.hasSnapshot = false;
      this.mountedAt = Date.now();
      this.activeNav = 'pulse';
      this.subNav = { pulse: 'live', tasks: 'actions', companions: 'forms', atelier: 'theme' };
      this.wardrobeSlot = 'head';
      this.honorGroup = 'companion';
      this.guardSec = 'chat';
      this.openDropdown = null;
      this.wallTab = null;
      this.wallTuneOpen = null;
      this.rimTuneOpen = false;
      this.promptFormOpen = false;
      this.editingPromptId = null;
      this.promptDraft = null;
      this.promptUndo = [];
      this.resetPromptsPending = false;
      this.turnAuditExpanded = false;
      this.healthCardOpen = false;
      this.subagentsCardOpen = false;
      this.subagentFilter = 'all';
      this.expandedSubagentId = '';
      this.expandedSessionTree = new Set();
      this.upgradeAlert = null;
      this.cssEditorOpen = null;
      this.selectedHour = -1;
      this.cyclesExpanded = false;
      this.scenesExpanded = false;
      this.selectedCycleIdx = 5;
      this.pendingWallSlot = 1;
      this.glassTarget = 'wallpaper';
      this.wallLibOpen = null;
      this.sessionQuery = '';
      this.handoverNotice = '';
      this.wallNotice = '';
      this.themeNotice = '';
      this.isOpen = false;
      this._prevFocus = null;
      this.sidebarBtn = null;
      this.homeCard = null;
      this._syncTimer = setTimeout(() => { if (!this.hasSnapshot) this.refreshHomeStudio(); }, 3600);
      this.mountModal();
      this.injectHostNavCss();
    }

    injectHostNavCss() {
      document.getElementById('codex-pulse-host-nav-css')?.remove();
      const st = document.createElement('style');
      st.id = 'codex-pulse-host-nav-css';
      st.textContent = `
        #codex-pulse-sidebar-entry{
          position:relative;display:flex;align-items:center;gap:8px;width:100%;min-height:30px;padding:5px 8px;border:0;outline:none;border-radius:8px;
          background:transparent;color:color-mix(in srgb,var(--wb-text-primary,var(--color-token-text-primary,#ffffff)) 80%,transparent);
          font:500 13px/1.35 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;cursor:pointer;text-align:left;
          -webkit-app-region:no-drag!important;app-region:no-drag!important;
          transition:background-color .14s ease,color .14s ease,transform .12s cubic-bezier(0.22,1,0.36,1),box-shadow .16s ease;margin-top:1px;
        }
        #codex-pulse-sidebar-entry:active{transform:scale(0.975)}
        #codex-pulse-sidebar-entry:focus-visible{outline:1.5px solid var(--cp-accent,#9aa6cc);outline-offset:1px}
        #codex-pulse-sidebar-entry:hover{
          background:color-mix(in srgb,var(--cp-accent,#9aa6cc) 7%,rgba(255,255,255,0.045));
          color:var(--wb-text-primary,var(--color-token-text-primary,#ffffff));
          box-shadow:inset 0 0 0 1px rgba(255,255,255,0.075);
        }
        html[data-pulse-light] #codex-pulse-sidebar-entry:hover{
          background:color-mix(in srgb,var(--cp-accent,#4f5d95) 6%,rgba(24,24,27,0.04));
          box-shadow:inset 0 0 0 1px rgba(24,24,27,0.085);
        }
        #codex-pulse-sidebar-entry[data-open="true"]{
          background:linear-gradient(90deg,color-mix(in srgb,var(--cp-accent,#9aa6cc) 21%,transparent),color-mix(in srgb,var(--cp-accent,#9aa6cc) 6%,transparent) 78%,transparent);
          color:var(--wb-text-primary,var(--color-token-text-primary,#ffffff));
          box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--cp-accent,#9aa6cc) 38%,rgba(255,255,255,0.08)),inset 0 1px 0 rgba(255,255,255,0.10);
        }
        html[data-pulse-light] #codex-pulse-sidebar-entry[data-open="true"]{
          background:linear-gradient(90deg,color-mix(in srgb,var(--cp-accent,#4f5d95) 14%,transparent),color-mix(in srgb,var(--cp-accent,#4f5d95) 4%,transparent) 78%,transparent);
          box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--cp-accent,#4f5d95) 30%,rgba(24,24,27,0.08)),inset 0 1px 0 rgba(255,255,255,0.88);
        }
        #codex-pulse-sidebar-entry[data-open="true"]::before{
          content:'';position:absolute;left:2px;top:50%;transform:translateY(-50%);
          width:2.5px;height:16px;border-radius:99px;pointer-events:none;
          background:linear-gradient(180deg,#ffffff,var(--cp-accent,#9aa6cc));
          box-shadow:0 0 10px color-mix(in srgb,var(--cp-accent,#9aa6cc) 74%,transparent);
        }
        html[data-pulse-light] #codex-pulse-sidebar-entry[data-open="true"]::before{
          background:linear-gradient(180deg,color-mix(in srgb,var(--cp-accent,#4f5d95) 62%,#18181b),var(--cp-accent,#4f5d95));
          box-shadow:0 0 6px color-mix(in srgb,var(--cp-accent,#4f5d95) 46%,transparent);
        }
        #codex-pulse-sidebar-entry[data-update] .cp-nav-lbl:after{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;vertical-align:middle;margin-left:7px;background:var(--cp-accent,currentColor)}
        #codex-pulse-sidebar-entry .cp-nav-ic{width:16px;height:16px;display:inline-grid;place-items:center;flex:none;color:inherit;opacity:.78}
        #codex-pulse-sidebar-entry .cp-nav-lbl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
        #codex-pulse-sidebar-entry[data-open="true"] .cp-nav-ic{opacity:1}
        #codex-pulse-sidebar-entry .cp-nav-live{
          display:inline-flex;align-items:center;gap:4px;margin-left:auto;margin-right:2px;flex:none;white-space:nowrap;
          font:500 10px/1 Consolas,'Segoe UI',monospace;font-variant-numeric:tabular-nums;
          color:var(--wb-text-secondary,#a1a1aa);padding:2px 6px;border-radius:99px;
          background:color-mix(in srgb,currentColor 6%,transparent);border:1px solid color-mix(in srgb,currentColor 12%,transparent);
        }
        #codex-pulse-sidebar-entry .cp-nav-live[hidden]{display:none!important}
        #codex-pulse-sidebar-entry .cp-nav-live[data-kind="dot"]{padding:0;background:transparent;border:0;margin-right:6px}
        #codex-pulse-sidebar-entry .cp-nav-ldot{width:5px;height:5px;border-radius:50%;background:#dfc196;box-shadow:0 0 6px rgba(223,193,150,0.65);display:block}
        #codex-pulse-sidebar-entry .cp-nav-live[data-tone="pomo"] .cp-nav-ldot{background:#6ee7b7;box-shadow:0 0 6px rgba(110,231,183,0.65)}
        #codex-pulse-sidebar-entry .cp-nav-live[data-tone="crit"] .cp-nav-ldot{background:#e87d8a;box-shadow:0 0 6px rgba(232,125,138,0.65)}
        html[data-pulse-light] #codex-pulse-sidebar-entry .cp-nav-live[data-tone="pomo"] .cp-nav-ldot{background:#15803d;box-shadow:none}
        html[data-pulse-light] #codex-pulse-sidebar-entry .cp-nav-live[data-tone="crit"] .cp-nav-ldot{background:#be123c;box-shadow:none}
        #codex-pulse-sidebar-entry .cp-nav-kbd{
          margin-left:auto;flex:none;padding:1.5px 5px;border-radius:4px;font:500 9.5px/1.2 Consolas,'Segoe UI',monospace;letter-spacing:.02em;
          border:1px solid color-mix(in srgb,currentColor 15%,transparent);background:color-mix(in srgb,currentColor 4.5%,transparent);
          box-shadow:inset 0 -1px 0 color-mix(in srgb,currentColor 8%,transparent);opacity:.52;transition:opacity .14s ease,border-color .14s ease;
        }
        #codex-pulse-sidebar-entry .cp-nav-live[data-kind="timer"]:not([hidden]) + .cp-nav-kbd{display:none!important}
        #codex-pulse-sidebar-entry .cp-nav-live[data-kind="dot"]:not([hidden]) + .cp-nav-kbd{margin-left:0}
        #codex-pulse-sidebar-entry:hover .cp-nav-kbd,#codex-pulse-sidebar-entry[data-open="true"] .cp-nav-kbd{opacity:.92;border-color:color-mix(in srgb,currentColor 24%,transparent)}

        [data-pulse-home-greeting="1"]{
          flex-direction:column!important;align-items:center!important;
          justify-content:center!important;padding-top:20px!important;padding-bottom:28px!important;
        }
        [data-pulse-home-greeting="1"][data-pulse-home-compact="1"]{
          padding-top:6px!important;padding-bottom:8px!important;
        }
        #codex-pulse-home-studio{
          margin-top:22px;width:min(736px,calc(100% - 32px));
          font:500 12px/1.45 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;
          font-variant-numeric:tabular-nums;color:var(--wb-text-secondary,var(--color-token-text-secondary,#a1a1aa));
          -webkit-app-region:no-drag!important;app-region:no-drag!important;align-self:center;
        }
        #codex-pulse-home-studio[data-compact="1"]{margin-top:8px!important;max-width:calc(100% - 16px)}
        #codex-pulse-home-studio .cp-ic{display:block;flex:none;opacity:.82}
        #codex-pulse-home-studio[data-mode="pill"]{width:auto;max-width:calc(100% - 16px)}
        .cphs-pill{
          position:relative;overflow:hidden;max-width:100%;white-space:nowrap;box-sizing:border-box;
          display:inline-flex;align-items:center;gap:8px;padding:6px 13px;border-radius:10px;
          border:1px solid color-mix(in srgb,var(--wb-text-primary,#f4f4f5) 10%,transparent);
          background:
            linear-gradient(180deg,rgba(255,255,255,0.03),transparent 55%),
            color-mix(in srgb,var(--wb-surface-secondary,var(--color-token-bg-secondary,#151518)) 96%,transparent);
          backdrop-filter:blur(16px);
          box-shadow:0 1px 0 rgba(255,255,255,0.05) inset,0 10px 28px rgba(0,0,0,0.26);
        }
        .cphs-pill b{color:var(--wb-text-primary,var(--color-token-text-primary,#f4f4f5));font-weight:600}
        .cphs-card{
          position:relative;overflow:hidden;
          padding:16px 18px;border-radius:16px;
          border:1px solid color-mix(in srgb,var(--wb-text-primary,#f4f4f5) 9.5%,transparent);
          background:
            radial-gradient(ellipse 62% 72% at 50% -18%,color-mix(in srgb,var(--cp-accent,#9aa6cc) 9%,transparent),transparent 72%),
            linear-gradient(180deg,rgba(255,255,255,0.03),rgba(255,255,255,0.005) 38%,transparent),
            color-mix(in srgb,var(--wb-surface-secondary,var(--color-token-bg-secondary,#151518)) 95%,transparent);
          backdrop-filter:blur(18px);
          box-shadow:0 1px 0 rgba(255,255,255,0.06) inset,0 18px 44px rgba(0,0,0,0.34);
          display:grid;grid-template-columns:minmax(0,1fr);gap:14px;
        }
        .cphs-card::before{
          content:'';position:absolute;left:10%;right:10%;top:0;height:1px;pointer-events:none;
          background:linear-gradient(90deg,transparent,rgba(244,244,245,0.28),transparent);
        }
        .cphs-card::after{
          content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;
          background:radial-gradient(280px circle at var(--mx,50%) var(--my,0%),rgba(255,255,255,0.06),transparent 65%);
          transition:opacity .22s ease;
        }
        .cphs-card[data-sheen="1"]::after{opacity:1}
        html[data-pulse-light] .cphs-card::after{
          background:radial-gradient(280px circle at var(--mx,50%) var(--my,0%),rgba(255,255,255,0.58),transparent 65%);
        }
        .cphs-btn:active{transform:scale(0.97)}
        html[data-pulse-light] .cphs-card{
          border-color:rgba(24,24,27,0.095);
          box-shadow:0 1px 0 rgba(255,255,255,0.88) inset,0 12px 32px rgba(24,24,27,0.07);
        }
        html[data-pulse-light] .cphs-card::before{
          background:linear-gradient(90deg,transparent,rgba(24,24,27,0.14),transparent);
        }
        .cphs-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-bottom:10px;border-bottom:1px solid var(--wb-border,rgba(255,255,255,0.07))}
        .cphs-badge{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:var(--wb-text-primary,#f4f4f5);white-space:nowrap;min-width:0;letter-spacing:-.01em}
        .cphs-badge i{width:6px;height:6px;border-radius:50%;background:#6ee7b7;box-shadow:0 0 0 2.5px rgba(110,231,183,0.20)}
        html[data-pulse-light] .cphs-badge i{background:#15803d;box-shadow:0 0 0 2.5px rgba(21,128,61,0.14)}
        .cphs-badge[data-offline="true"] i{background:#e5c37a;box-shadow:0 0 0 2.5px rgba(229,195,122,0.22)}
        .cphs-badge small{font-weight:400;font-size:11px;color:var(--wb-text-secondary,#a1a1aa);overflow:hidden;text-overflow:ellipsis}
        .cphs-acts{display:flex;align-items:center;gap:6px;flex-shrink:0}
        .cphs-btn{
          display:inline-flex;align-items:center;gap:5px;border:1px solid var(--wb-border,rgba(255,255,255,0.08));outline:none;border-radius:7px;
          background:rgba(255,255,255,0.025);color:var(--wb-text-secondary,#a1a1aa);
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);
          font:500 11.5px/1 inherit;padding:5px 9px;cursor:pointer;white-space:nowrap;flex-shrink:0;
          transition:background-color .14s,color .14s,border-color .14s,transform .12s cubic-bezier(0.22,1,0.36,1);
        }
        .cphs-btn[data-hs-act="companions"]{max-width:220px;overflow:hidden;text-overflow:ellipsis}
        .cphs-btn:hover{background:rgba(255,255,255,0.07);color:var(--wb-text-primary,#f4f4f5);border-color:rgba(255,255,255,0.16)}
        html[data-pulse-light] .cphs-btn:hover{background:rgba(24,24,27,0.055);color:#18181b;border-color:rgba(24,24,27,0.16)}
        .cphs-cols{display:grid;grid-template-columns:1.06fr .94fr;gap:24px;align-items:stretch;position:relative}
        .cphs-pane:nth-child(2){position:relative}
        .cphs-pane:nth-child(2)::before{
          content:'';position:absolute;top:2px;bottom:2px;left:-12px;width:1px;pointer-events:none;
          background:linear-gradient(180deg,transparent,rgba(255,255,255,0.16) 18%,rgba(255,255,255,0.16) 82%,transparent);
        }
        html[data-pulse-light] .cphs-pane:nth-child(2)::before{
          background:linear-gradient(180deg,transparent,rgba(24,24,27,0.14) 18%,rgba(24,24,27,0.14) 82%,transparent);
        }
        @media(max-width:640px){.cphs-cols{grid-template-columns:1fr}.cphs-pane:nth-child(2)::before{display:none}}
        .cphs-pane{display:flex;flex-direction:column;gap:9px;min-width:0}
        .cphs-phead{display:flex;justify-content:space-between;align-items:center;gap:8px}
        .cphs-phead strong{color:var(--wb-text-primary,#f4f4f5);font-size:12px;font-weight:600;letter-spacing:-.01em}
        .cphs-phead small{font-size:11px;opacity:.82;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .cphs-link{border:0;background:transparent;color:var(--wb-text-secondary,#a1a1aa);font-size:11px;font-weight:500;cursor:pointer;padding:2px 7px;border-radius:6px;transition:background-color .14s,color .14s}
        .cphs-link:hover{color:var(--wb-text-primary,#f4f4f5);background:rgba(148,163,184,0.10)}
        .cphs-proj-list{display:grid;gap:4px;min-width:0;margin:0 -9px}
        .cphs-proj{
          display:grid;gap:5px;padding:6px 9px;min-width:0;border-radius:8px;border:1px solid transparent;background:transparent;
          text-align:left;cursor:pointer;color:inherit;transition:background-color .14s,border-color .14s;
        }
        .cphs-proj:hover{background:rgba(255,255,255,0.038);border-color:rgba(255,255,255,0.065)}
        html[data-pulse-light] .cphs-proj:hover{background:rgba(24,24,27,0.035);border-color:rgba(24,24,27,0.065)}
        .cphs-proj-row{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:11.5px;min-width:0}
        .cphs-proj-row b{display:flex;align-items:center;gap:6px;min-width:0;line-height:1.15;color:var(--wb-text-primary,#f4f4f5);font-weight:500}
        .cphs-proj-row em,.cphs-proj-row span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-style:normal}
        .cphs-proj-row span{max-width:65%;flex:none;font-size:10.5px;opacity:.82;font-variant-numeric:tabular-nums}
        .cphs-proj-bar{height:3px;border-radius:99px;background:rgba(148,163,184,0.11);overflow:hidden}
        .cphs-proj-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--cp-accent,#9aa6cc) 48%,transparent),color-mix(in srgb,var(--cp-accent,#9aa6cc) 88%,var(--wb-text-primary,#f4f4f5)))}
        .cphs-prompts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
        .cphs-qchip{
          display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border-radius:8px;min-width:0;
          border:1px solid var(--wb-border,rgba(255,255,255,0.08));
          background:rgba(255,255,255,0.024);color:var(--wb-text-primary,#f4f4f5);
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);
          font:500 11.5px/1.15 inherit;cursor:pointer;transition:background-color .14s,border-color .14s,transform .12s ease;
        }
        .cphs-qchip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .cphs-qchip:last-child:nth-child(odd){grid-column:1 / -1}
        .cphs-qchip:hover{background:rgba(255,255,255,0.072);border-color:rgba(255,255,255,0.18)}
        .cphs-qchip:active{transform:scale(0.98)}
        html[data-pulse-light] .cphs-qchip{background:#ffffff;box-shadow:0 1px 2px rgba(24,24,27,0.04)}
        html[data-pulse-light] .cphs-qchip:hover{background:rgba(24,24,27,0.045);border-color:rgba(24,24,27,0.18)}
        .cphs-hint{margin-top:auto;padding-top:4px;font-size:10.5px;opacity:.82;display:flex;align-items:center;gap:4px}
        .cphs-kbd{
          display:inline-flex;align-items:center;padding:1px 5px;border-radius:4px;
          font:500 9.5px/1.25 Consolas,'Segoe UI',monospace;
          border:1px solid color-mix(in srgb,currentColor 20%,transparent);
          background:color-mix(in srgb,currentColor 6%,transparent);
        }
        .cphs-foot{
          display:flex;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--wb-border,rgba(255,255,255,0.07));font-size:11px;
        }
        .cphs-foot b{color:var(--wb-text-primary,#f4f4f5);font-weight:600}
        .cphs-qstrip{
          position:relative;flex:1;height:5px;border-radius:99px;overflow:visible;
          background:
            repeating-linear-gradient(90deg,transparent,transparent 11px,rgba(255,255,255,0.14) 11px,rgba(255,255,255,0.14) 12px),
            rgba(148,163,184,0.14);
          box-shadow:inset 0 1px 1px rgba(0,0,0,0.26);
        }
        html[data-pulse-light] .cphs-qstrip{
          background:
            repeating-linear-gradient(90deg,transparent,transparent 11px,rgba(24,24,27,0.12) 11px,rgba(24,24,27,0.12) 12px),
            rgba(24,24,27,0.09);
        }
        .cphs-qstrip i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--wb-text-primary,#f4f4f5) 56%,transparent),var(--wb-text-primary,#f4f4f5))}
        .cphs-qstrip em{position:absolute;top:-2.5px;bottom:-2.5px;width:1.5px;background:var(--wb-text-primary,#fff);border-radius:99px}
      `;
      (document.head || document.documentElement).appendChild(st);
      this.hostNavStyle = st;
    }

    syncHostEntries() {
      // Folder and thread names can equal built-in navigation labels. Never
      // insert into an archive header, even while the sidebar is remounting.
      const more = Array.from(document.querySelectorAll(
        '[data-sidebar-primary-navigation] [data-sidebar-nav-list] > button[aria-haspopup="menu"]'
      )).filter(b => /^(更多|More)$/i.test(b.textContent.trim()) && b.offsetWidth > 0);
      const anchor = more.length === 1 ? more[0] : null;
      document.querySelectorAll('#codex-pulse-sidebar-entry').forEach(n => {
        if (!anchor || n !== this.sidebarBtn) n.remove();
      });
      if (anchor && (!this.sidebarBtn || anchor.nextElementSibling !== this.sidebarBtn)) {
        if (!this.sidebarBtn) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.id = 'codex-pulse-sidebar-entry';
          btn.innerHTML = `
            <span class="cp-nav-ic"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg></span>
            <span class="cp-nav-lbl">Pulse 星台</span>
            <span class="cp-nav-live" data-cp-nav-live hidden></span>
            <span class="cp-nav-kbd">Alt+P</span>
          `;
          btn.setAttribute('aria-expanded', String(this.isOpen));
          btn.dataset.open = String(this.isOpen);
          btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); this.toggle(this.telemetry?.host?.updates?.tag ? 'pulse:live' : 'pulse'); });
          this.sidebarBtn = btn;
        }
        anchor.after(this.sidebarBtn);
      }
      this.syncSidebarStatus();

      // 2. Sync Blank-Home Mission Deck (or Pill / Off)
      const prefs = this.getPrefs();
      const greet = document.querySelector('[class*="Greeting-"]');
      if (prefs.homeMode === 'off' || !greet || greet.getBoundingClientRect().height < 24) {
        if (this.homeCard) this.homeCard.hidden = true;
        if (this._taggedGreeting) {
          this._taggedGreeting.removeAttribute('data-pulse-home-greeting');
          this._taggedGreeting.removeAttribute('data-pulse-home-compact');
          this._taggedGreeting = null;
        }
        return;
      }
      if (this._taggedGreeting !== greet) {
        this._taggedGreeting?.removeAttribute('data-pulse-home-greeting');
        this._taggedGreeting?.removeAttribute('data-pulse-home-compact');
        greet.setAttribute('data-pulse-home-greeting', '1');
        this._taggedGreeting = greet;
      }
      if (!this.homeCard || !this.homeCard.isConnected || this.homeCard.parentElement !== greet) {
        this.homeCard?.remove();
        document.querySelectorAll('#codex-pulse-home-studio').forEach(n => n.remove());
        const box = document.createElement('div');
        box.id = 'codex-pulse-home-studio';
        box.addEventListener('click', e => {
          const qp = e.target.closest('button[data-hs-prompt]');
          if (qp) {
            e.preventDefault();
            this.runQuickPromptById(qp.dataset.hsPrompt);
            return;
          }
          const proj = e.target.closest('button[data-hs-proj]');
          if (proj) {
            e.preventDefault();
            this.sessionQuery = proj.dataset.hsProj || '';
            this.open('tasks');
            return;
          }
          const b = e.target.closest('button[data-hs-act]');
          if (!b) return;
          e.preventDefault();
          const act = b.dataset.hsAct;
          if (act === 'collapse') { this.updatePrefs({ homeMode: 'pill' }); this.refreshHomeStudio(); }
          else if (act === 'expand') { this.updatePrefs({ homeMode: 'studio' }); this.refreshHomeStudio(); }
          else this.open(act);
        });
        let hsRaf = 0;
        box.addEventListener('pointermove', e => {
          if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
          const card = e.target.closest('.cphs-card');
          if (!card || hsRaf) return;
          const cx = e.clientX, cy = e.clientY;
          hsRaf = requestAnimationFrame(() => {
            hsRaf = 0;
            const r = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${Math.round(cx - r.left)}px`);
            card.style.setProperty('--my', `${Math.round(cy - r.top)}px`);
            card.dataset.sheen = '1';
          });
        }, { passive: true });
        box.addEventListener('pointerleave', () => {
          box.querySelectorAll('.cphs-card[data-sheen="1"]').forEach(c => { c.dataset.sheen = '0'; });
        });
        greet.appendChild(box);
        this.homeCard = box;
      }
      this.homeCard.hidden = false;
      this.refreshHomeStudio();
    }

    syncSidebarStatus() {
      if (!this.sidebarBtn || !this.sidebarBtn.isConnected) return;
      this.sidebarBtn.toggleAttribute('data-update', !!this.telemetry?.host?.updates?.tag);
      const openStr = String(this.isOpen);
      if (this.sidebarBtn.dataset.open !== openStr) {
        this.sidebarBtn.dataset.open = openStr;
        this.sidebarBtn.setAttribute('aria-expanded', openStr);
      }
      const evProg = window.__CodexPulsePixelStage?.evaluateProgression;
      if (evProg) {
        const curPrefs = this.getPrefs?.() || {};
        const progKey = `${this.telemetry?.generatedAt || 0}:${curPrefs.petTitle || ''}:${curPrefs.petLastLevel || 0}:${curPrefs.pomoStats?.totalCount || 0}`;
        if (this._lastProgTipKey !== progKey) {
          this._lastProgTipKey = progKey;
          const pr = evProg(this.telemetry, curPrefs);
          const nextTip = `Codex Pulse · Lv.${pr.bond.level} ${pr.activeTitle} (Alt+P)`;
          if (this.sidebarBtn.title !== nextTip) this.sidebarBtn.title = nextTip;
        }
      }
      const slot = this.sidebarBtn.querySelector('[data-cp-nav-live]');
      if (!slot) return;
      const ps = this.getPomodoroState?.() || { active: false, remainSec: 0 };
      if (ps.active && ps.remainSec > 0) {
        const totalSec = Math.max(1, Math.ceil(Number(ps.remainSec) || 0));
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        const txt = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        slot.hidden = false;
        slot.dataset.kind = 'timer';
        slot.dataset.tone = 'pomo';
        const nextH = `<i class="cp-nav-ldot"></i><span>${txt}</span>`;
        if (slot._lastHtml !== nextH) { slot._lastHtml = nextH; slot.innerHTML = nextH; }
        return;
      }
      const tel = this.telemetry || {};
      const ctxPct = Number(tel.session?.contextPercent || 0);
      const qWarn = Number(this.getPrefs?.()?.quotaWarnPct || 0);
      const ww = tel.quota?.windows?.find(w => w.minutes && w.minutes > 360) || tel.quota?.windows?.[0];
      const wkRem = ww && Number.isFinite(ww.usedPercent) ? Math.max(0, 100 - ww.usedPercent) : null;
      const crit = ctxPct >= 85;
      const warn = ctxPct >= 75 || (qWarn > 0 && wkRem != null && wkRem <= qWarn);
      if (crit || warn) {
        slot.hidden = false;
        slot.dataset.kind = 'dot';
        slot.dataset.tone = crit ? 'crit' : 'warn';
        const nextH = `<i class="cp-nav-ldot"></i>`;
        if (slot._lastHtml !== nextH) { slot._lastHtml = nextH; slot.innerHTML = nextH; }
        return;
      }
      slot.hidden = true;
    }

    clearPromptHistory() {
      this.promptUndo.length = 0;
      this.resetPromptsPending = false;
      clearTimeout(this.promptUndoTimer);
    }

    prunePromptUndo() {
      clearTimeout(this.promptUndoTimer);
      const now = Date.now();
      this.promptUndo = this.promptUndo.filter(x => x.until > now);
      if (this.promptUndo.length) {
        this.promptUndoTimer = setTimeout(() => this.prunePromptUndo(), this.promptUndo[0].until - now + 1);
      } else {
        const bar = this.body?.querySelector('[data-undo-row]');
        if (bar?.contains(this.shadow.activeElement)) this.body.querySelector('[data-toggle-prompt-form]')?.focus();
        bar?.remove();
      }
    }

    getPrompts() {
      const p = this.getPrefs()?.quickPrompts;
      return Array.isArray(p) ? p : DEFAULT_QUICK_PROMPTS;
    }

    runQuickPromptById(id) {
      const item = this.getPrompts().find(x => x.id === id);
      if (!item) return;
      if (item.text === '__HANDOVER__') {
        this.onBuildHandover?.('insert');
      } else {
        this.onInsertPrompt?.(item.text, item.slash || '');
      }
    }

    refreshHomeStudio() {
      if (!this.homeCard) return;
      const prefs = this.getPrefs();
      if (prefs.homeMode === 'off') {
        this.homeCard.hidden = true;
        return;
      }
      const { fmtTok, fmtCost, fmtReset, describeWindowMeta } = window.__CodexPulseOptics;
      const { COMPANIONS } = window.__CodexPulsePixelStage;
      const tel = this.telemetry || {};
      const offline = !this.hasSnapshot && (Date.now() - this.mountedAt >= 3500);
      const t = tel.today || {};
      const q = tel.quota || {};
      const s = tel.session || {};
      const hasToday = Number(t.total || 0) > 0;
      const pillSpendLbl = hasToday ? '今日' : '本会话';
      const todayTok = fmtTok(hasToday ? (t.total || 0) : (s.totalTokens || 0), prefs.unit);
      const todayCost = fmtCost(hasToday ? (t.costUsd || 0) : (s.costUsd || 0), prefs.currency);
      const savedCost = fmtCost(hasToday ? (t.cacheSavedUsd || 0) : (s.cacheSavedUsd || 0), prefs.currency);
      const w5 = q.windows?.find(w => w.minutes && w.minutes <= 360) || null;
      const ww = q.windows?.find(w => w.minutes && w.minutes > 360) || q.windows?.[0] || null;
      const wwTag = ww ? (describeWindowMeta?.(ww)?.shortTag || '周') : '周';
      const r5 = w5 ? clamp(100 - w5.usedPercent) : null;
      const rw = ww ? clamp(100 - ww.usedPercent) : null;
      const effIds = (prefs.companions || ['terminal']).filter(id => Boolean(COMPANIONS[id])).slice(0, 2);
      const activeNames = prefs.showCompanions === false
        ? []
        : (effIds.length ? effIds : ['terminal']).map(id => COMPANIONS[id]?.name).filter(Boolean);
      const namesTxt = activeNames.join(' · ') || '已收起';

      const greet = this._taggedGreeting || this.homeCard.parentElement;
      const mainEl = greet?.closest?.('main') || greet?.parentElement || null;
      const mainRect = mainEl ? mainEl.getBoundingClientRect() : null;
      const vh = window.innerHeight || 800;
      const mainW = mainRect ? mainRect.width : (window.innerWidth || 1280);
      const mainH = mainRect ? mainRect.height : vh;
      const prevTier = Number.isInteger(this._homeFitTier) ? this._homeFitTier : 0;

      // Adaptive home-studio tier (0=studio, 1=compact pill, 2=auto-hidden) with hysteresis so narrow/short viewports never push composer below viewport
      let tier = 2;
      const studioOk = prefs.homeMode !== 'pill'
        && mainW >= (prevTier === 0 ? 540 : 564)
        && mainH >= (prevTier === 0 ? 500 : 524)
        && vh >= (prevTier === 0 ? 560 : 584);
      const pillOk = mainW >= (prevTier <= 1 ? 340 : 364)
        && mainH >= (prevTier <= 1 ? 320 : 344);
      if (studioOk) tier = 0;
      else if (pillOk) tier = 1;

      const renderTier = tLevel => {
        this._homeFitTier = tLevel;
        if (tLevel >= 2) {
          this.homeCard.hidden = true;
          this.homeCard.dataset.mode = 'auto-hidden';
          this.homeCard.removeAttribute('data-compact');
          if (greet) {
            greet.removeAttribute('data-pulse-home-greeting');
            greet.removeAttribute('data-pulse-home-compact');
          }
          return;
        }
        this.homeCard.hidden = false;
        if (greet) {
          if (greet.getAttribute('data-pulse-home-greeting') !== '1') greet.setAttribute('data-pulse-home-greeting', '1');
          if (tLevel === 1) {
            if (greet.getAttribute('data-pulse-home-compact') !== '1') greet.setAttribute('data-pulse-home-compact', '1');
          } else {
            greet.removeAttribute('data-pulse-home-compact');
          }
        }
        let nextHtml = '';
        if (tLevel === 1) {
          this.homeCard.dataset.mode = 'pill';
          if (prefs.homeMode !== 'pill') this.homeCard.dataset.compact = '1';
          else this.homeCard.removeAttribute('data-compact');
          const rem = rw != null ? `${wwTag}余 ${Math.round(rw)}%` : (r5 != null ? `5h余 ${Math.round(r5)}%` : (offline ? '等待托盘' : '就绪'));
          const slim = mainW < 460;
          nextHtml = slim
            ? `<div class="cphs-pill"><span><b>${esc(todayTok)}</b> · <b>${esc(rem)}</b></span><button type="button" class="cphs-btn" data-hs-act="pulse">星台 →</button></div>`
            : `
              <div class="cphs-pill">
                <span>${pillSpendLbl} <b>${esc(todayTok)}</b> (${esc(todayCost)})</span>
                <span style="opacity:.35">·</span>
                <span><b>${esc(rem)}</b></span>
                <span style="opacity:.35">·</span>
                <span>陪伴 <b>${esc(namesTxt)}</b></span>
                ${prefs.homeMode === 'pill' ? '<button type="button" class="cphs-btn" data-hs-act="expand">展开任务台</button>' : ''}
                <button type="button" class="cphs-btn" data-hs-act="pulse">星台 →</button>
              </div>
            `;
        } else {
          this.homeCard.dataset.mode = 'studio';
          this.homeCard.removeAttribute('data-compact');
          const projects = (tel.projects || []).slice(0, 4);
          const prompts = this.getPrompts().slice(0, 6);
          const homeProjName = (document.querySelector('[class*="Greeting-"] button.underline')?.innerText || '').trim();
          const badgeText = offline
            ? '等待后台同步'
            : esc([homeProjName, s.model || ''].filter(Boolean).join(' · ') || 'Codex');
          const quotaSummary = rw != null
            ? `${q.plan ? esc(String(q.plan).toUpperCase()) + ' · ' : ''}${esc(wwTag)}余 <b>${rw.toFixed(0)}%</b>${ww?.etaText ? ' · ' + esc(ww.etaText) : (ww?.resetsAt ? ' · ' + fmtReset(ww.resetsAt) : '')}`
            : (offline ? '启动托盘后自动同步实时数据' : '正在同步配额…');
          nextHtml = `
            <div class="cphs-card">
              <div class="cphs-top">
                <span class="cphs-badge" data-offline="${offline}"><i></i>工作区概览 <small title="${badgeText}">${badgeText}</small></span>
                <div class="cphs-acts">
                  <button type="button" class="cphs-btn" data-hs-act="companions">${ic('sparkles', 12)}<span>${esc(namesTxt)}</span></button>
                  <button type="button" class="cphs-btn" data-hs-act="pulse">星台</button>
                  <button type="button" class="cphs-btn" data-hs-act="collapse" title="收起为单行">收起</button>
                </div>
              </div>
              <div class="cphs-cols">
                <div class="cphs-pane">
                  <div class="cphs-phead">
                    <strong>项目算力</strong>
                    <small>${tel.sessionCount || 0} 会话${tel.subagentTotalCount ? ` · ${tel.subagentTotalCount} 子代理` : ''} · 约省 ${esc(savedCost)}</small>
                  </div>
                  <div class="cphs-proj-list">
                    ${projects.length ? projects.map(pr => `
                      <button type="button" class="cphs-proj" data-hs-proj="${esc(pr.name)}" title="筛选「${esc(pr.name)}」相关会话">
                        <div class="cphs-proj-row">
                          <b>${ic('folder', 12)}<em>${esc(pr.name)}</em></b>
                          <span>${pr.sessions} 会话 · ${esc(fmtTok(pr.tokens, prefs.unit))} · ${esc(fmtCost(pr.costUsd, prefs.currency))}</span>
                        </div>
                        <div class="cphs-proj-bar"><i style="width:${Math.max(4, clamp(pr.sharePercent || 0, 0, 100))}%"></i></div>
                      </button>
                    `).join('') : `<div style="font-size:11px;opacity:.7;padding:4px 0">${offline ? '启动后台托盘后自动汇总本地项目算力。' : '正在扫描本地工作区账本…'}</div>`}
                  </div>
                </div>
                <div class="cphs-pane">
                  <div class="cphs-phead">
                    <strong>快捷提示词</strong>
                    <button type="button" class="cphs-link" data-hs-act="tasks">管理</button>
                  </div>
                  ${!prompts.length ? '<button class="cphs-link" data-hs-act="tasks">词库为空 · 新建提示词</button>' : ''}
                  <div class="cphs-prompts">
                    ${prompts.map(pr => `<button type="button" class="cphs-qchip" data-hs-prompt="${esc(pr.id)}" title="${esc(pr.text === '__HANDOVER__' ? '提炼当前多轮对话交接摘要' : pr.text)}">${promptIconSvg(pr.icon, 12)}<span>${esc(pr.label)}</span></button>`).join('')}
                  </div>
                  <div class="cphs-hint">按 <span class="cphs-kbd">Alt+J</span> 或输入 <span class="cphs-kbd">;;</span> 极速唤出</div>
                </div>
              </div>
              <div class="cphs-foot">
                <span>${pillSpendLbl} <b>${esc(todayTok)}</b> (${esc(todayCost)})</span>
                <div class="cphs-qstrip">
                  <i style="width:${rw ?? r5 ?? 0}%"></i>
                  ${Number.isFinite(ww?.pacePercent) ? `<em style="left:${clamp(ww.pacePercent)}%" title="匀速水位 ${ww.pacePercent.toFixed(0)}%"></em>` : ''}
                </div>
                <span>${quotaSummary}</span>
              </div>
            </div>
          `;
        }
        if (this.homeCard._lastHtml === nextHtml) return;
        this.homeCard._lastHtml = nextHtml;
        this.homeCard.innerHTML = nextHtml;
        for (const el of this.homeCard.querySelectorAll('.cphs-proj-row span,.cphs-phead small')) {
          el.title = el.textContent;
        }
      };

      renderTier(tier);

      // Monotonic downward-only vertical guard: never push main composer below visible viewport/main bottom
      const visBottom = Math.min(vh, mainRect ? mainRect.bottom : vh) - 2;
      const isEligibleMainComp = el => {
        if (!el || !el.isConnected || el.closest('[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) return false;
        if (el.closest('[data-pulse-side-chat="1"],[data-pulse-right-panel="1"],[data-app-shell-focus-area="right-panel"],[data-work-side-chat]:not([data-work-side-chat="false"]),[data-thread-summary-card-host],[data-summary-panel-variant],[role="dialog"],[role="alertdialog"],aside,nav')) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 200 && r.height >= 28;
      };
      let compEl = mainEl?.querySelector?.('[data-pulse-composer="true"]') || null;
      if (!isEligibleMainComp(compEl)) {
        compEl = null;
        if (mainEl) {
          for (const cand of mainEl.querySelectorAll('[data-codex-composer-root], [class*="ComposerLayoutRoot-"], [class*="ComposerSurface-"]')) {
            if (isEligibleMainComp(cand)) { compEl = cand; break; }
          }
        }
      }
      while (tier < 2 && compEl) {
        const cr = compEl.getBoundingClientRect();
        if (cr.height < 20 || cr.bottom <= visBottom) break;
        tier += 1;
        renderTier(tier);
      }
    }

    mountModal() {
      const backdrop = document.createElement('div');
      backdrop.id = 'pulse-modal-backdrop';
      backdrop.hidden = true;
      backdrop.innerHTML = `
        <aside id="pulse-modal" role="dialog" aria-modal="false" aria-label="Codex Pulse 星台侧滑抽屉">
          <header class="pm-drawer-head">
            <div class="pm-brand">
              <span class="pm-logo">${ic('pulse', 14)}</span>
              <strong>Codex Pulse</strong>
              <span class="pm-ver-tag">__PULSE_DISPLAY_VERSION__</span>
            </div>
            <div class="pm-head-right">
              <div class="pm-mini-seg" role="group" aria-label="币种" data-mcur-group>
                <button type="button" data-mcur="usd">$</button>
                <button type="button" data-mcur="cny">¥</button>
              </div>
              <div class="pm-mini-seg" role="group" aria-label="范围" data-mscope-group>
                <button type="button" data-mscope="current">当前</button>
                <button type="button" data-mscope="all">全部</button>
              </div>
              <button type="button" class="pm-close" data-mclose aria-label="收起面板 (Esc)">${ic('x', 14)}</button>
            </div>
          </header>
          <nav class="pm-tabbar" role="tablist">
            <button type="button" role="tab" data-mnav="pulse">概览</button>
            <button type="button" role="tab" data-mnav="tasks">工作台</button>
            <button type="button" role="tab" data-mnav="companions">伙伴</button>
            <button type="button" role="tab" data-mnav="atelier">定制</button>
          </nav>
          <div class="pm-body" id="pm-body"></div>
          <input type="file" id="pm-wall-file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm">
          <input type="file" id="pm-import-file" hidden accept="application/json,.json">
        </aside>
      `;
      this.backdrop = backdrop;
      this.modal = backdrop.querySelector('#pulse-modal');
      this.body = backdrop.querySelector('#pm-body');
      this.fileInput = backdrop.querySelector('#pm-wall-file');
      this.importInput = backdrop.querySelector('#pm-import-file');
      this.shadow.appendChild(backdrop);

      // One owner for the hover timer and the temporary layer, including rebuilt settings cards.
      const stop = this.stopDockPreview = () => {
        clearTimeout(this.previewDelay);
        this.previewOwner = null;
        if (backdrop.dataset.preview === 'dock') this.onDockPreview(false);
        delete backdrop.dataset.preview;
      };
      // Mouse movement and keyboard focus can point at different cards.
      this.modal.addEventListener('pointermove', () => {
        if (this.modal.hasAttribute('data-preview-keys')) this.modal.removeAttribute('data-preview-keys');
      });
      this.bindPreview = button => {
        button.addEventListener('focus', () => this.modal.toggleAttribute('data-preview-keys', button.matches(':focus-visible')));
        button.addEventListener('blur', () => this.modal.removeAttribute('data-preview-keys'));
        const show = () => {
          stop();
          if (!this.isOpen || !button.isConnected || button.disabled) return;
          const bar = button.dataset.previewTarget === 'bar';
          if (!bar && !this.onDockPreview?.(true)) return;
          this.previewOwner = button;
          backdrop.dataset.preview = bar ? 'bar' : 'dock';
        };
        const release = () => { if (this.previewOwner === button) stop(); };
        button.addEventListener('pointerenter', e => {
          if (e.buttons || button.disabled || e.pointerType !== 'mouse') return;
          stop();
          this.previewOwner = button;
          this.previewDelay = setTimeout(show, 250);
        });
        button.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && e.button === 0) show(); });
        button.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release(); });
        for (const type of ['pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, release);
        for (const type of ['keydown', 'keyup']) button.addEventListener(type, e => {
          if (e.key !== ' ' && e.key !== 'Enter') return;
          e.preventDefault();
          this.modal.toggleAttribute('data-preview-keys', true);
          if (!e.repeat) type === 'keydown' ? show() : release();
        });
      };
      window.addEventListener('blur', stop);
      this._onOutsidePointerDown = e => {
        if (!this.isOpen || !this.openDropdown) return;
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
        if (path.includes(this.modal) || this.modal.contains(e.target)) return;
        this.openDropdown = null;
        this.render();
      };
      window.addEventListener('pointerdown', this._onOutsidePointerDown, true);

      // Move only the presentation order. Blob keys, bindings and looks stay stable.
      this.modal.addEventListener('pointerdown', e => {
        const card = e.target.closest('.has-media .pm-slot-main');
        if (!card || e.button || !e.isPrimary || this.endSort) return;
        const id = e.pointerId, from = card.parentElement, body = this.body;
        let x = e.clientX, y = e.clientY, target, frame, ghost;
        const update = () => {
          const b = body.getBoundingClientRect();
          body.scrollTop += y < b.top + 45 ? -7 : y > b.bottom - 45 ? 7 : 0;
          const r = from.getBoundingClientRect();
          ghost.style.transform = `translate(${x - r.left - r.width / 2}px,${y - r.top - 28}px)`;
          const over = this.shadow.elementFromPoint(x,y)?.closest('.pm-slot-cell.has-media');
          if (over !== target) {
            target?.removeAttribute('data-dragover');
            target = over;
            if (target && target !== from) target.dataset.dragover = '1';
          }
          frame = requestAnimationFrame(update);
        };
        const hold = setTimeout(() => {
          if (!from.isConnected) return finish();
          card.setPointerCapture(id);
          ghost = card.cloneNode(true);
          ghost.removeAttribute('data-wall-slot-pick');
          ghost.classList.add('pm-ghost');
          from.append(ghost);
          from.classList.add('sorting');
          update();
        }, 380);
        const move = ev => {
          if (ev.pointerId !== id) return;
          x = ev.clientX; y = ev.clientY;
          if (!ghost && Math.hypot(x - e.clientX, y - e.clientY) > 7) finish();
        };
        const abort = new AbortController();
        const finish = this.endSort = ev => {
          if (ev?.pointerId != null && ev.pointerId !== id) return;
          abort.abort();
          this.endSort = null;
          clearTimeout(hold);
          cancelAnimationFrame(frame);
          if (!ghost) return;
          ghost.remove();
          from.classList.remove('sorting');
          target?.removeAttribute('data-dragover');
          const drop = ev?.type === 'pointerup' && this.shadow.elementFromPoint(ev.clientX,ev.clientY)?.closest('.pm-slot-cell.has-media');
          if (drop && drop !== from) {
            const order = this.getPrefs().wallOrder.slice();
            const a = +from.dataset.wallDropSlot, b = +drop.dataset.wallDropSlot;
            order.splice(order.indexOf(b),0,...order.splice(order.indexOf(a),1));
            this.updatePrefs({ wallOrder: order });
          }
          this.render();
        };
        for (const type of ['pointermove','pointerup','pointercancel','blur'])
          window.addEventListener(type,type === 'pointermove' ? move : finish,{ signal:abort.signal });
      });

      const storeWallpaper = async (f, slot) => {
        const res = await this.onUploadWallpaper?.(f, slot);
        if (res?.ok) { this.wallTab = 'slots'; this.wallLibOpen = true; }
        this.wallNotice = res?.ok ? `已存入暗房「${f.name.slice(0, 16)}」${f.size > 12 * 1024 * 1024 ? ' · 超过 12 MiB，仅当前工作台保存' : ''}`
          : res?.reason === 'too-large' ? '壁纸超过 40 MiB，请缩小文件后重试'
          : res?.reason === 'decode' ? (f.type.startsWith('video/') ? '视频无法解码，请尝试 H.264 格式的 MP4 或 WebM' : '图片无法解码，请换用 PNG 或 JPEG')
          : res?.reason === 'quota' ? '壁纸保存失败，本机可用存储空间不足'
          : res?.reason === 'permission' ? '壁纸保存失败，当前窗口没有本地存储权限'
          : res?.reason === 'storage' ? '壁纸保存失败，本地存储不可用，请重启 Codex 后重试'
          : '无法读取壁纸，请选择有效图片或 MP4、WebM 视频';
        this.onNotify?.({ icon: res?.ok ? 'check' : 'alert', tone: res?.ok ? 'ok' : 'warn', text: this.wallNotice });
        this.render();
      };
      this.fileInput.addEventListener('change', async e => {
        const f = e.target.files?.[0];
        this.fileInput.value = '';
        if (f) await storeWallpaper(f, this.pendingWallSlot || 1);
      });

      // Drag-and-drop wallpaper files strictly isolated from Codex composer attachments
      this.modal.addEventListener('dragenter', e => {
        const dz = e.target.closest?.('[data-wall-drop]');
        if (!dz) return;
        e.preventDefault(); e.stopPropagation();
        dz.setAttribute('data-dragover', '1');
      });
      this.modal.addEventListener('dragover', e => {
        const dz = e.target.closest?.('[data-wall-drop]');
        if (!dz) return;
        e.preventDefault(); e.stopPropagation();
        dz.setAttribute('data-dragover', '1');
      });
      this.modal.addEventListener('dragleave', e => {
        const dz = e.target.closest?.('[data-wall-drop]');
        if (dz && !dz.contains(e.relatedTarget)) dz.removeAttribute('data-dragover');
      });
      this.modal.addEventListener('drop', async e => {
        const dz = e.target.closest?.('[data-wall-drop]');
        if (!dz) return;
        e.preventDefault(); e.stopPropagation();
        dz.removeAttribute('data-dragover');
        const f = e.dataTransfer?.files?.[0];
        if (!f) return;
        const slots = this.getWallpaperSlots?.() || [];
        // A slot can be occupied on the desktop even if this profile has no local file.
        const mirrors = this.getSurfaceState?.()?.wallMirrors || [];
        const usedSet = new Set([...slots, ...mirrors.filter(s => !s.backupOnly)].map(s => s.slot));
        let slot = Number(dz.dataset.wallDropSlot || 0);
        if (!slot) {
          slot = this.getPrefs().wallOrder.find(i => !usedSet.has(i));
          if (!slot) {
            this.wallNotice = '槽位已满，请拖到要替换的槽位';
            this.render();
            return;
          }
        }
        await storeWallpaper(f, slot);
      });

      this.importInput.addEventListener('change', async e => {
        const f = e.target.files?.[0];
        this.importInput.value = '';
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          const prefs = this.getPrefs();
          const keys = Object.keys(parsed || {}).filter(k => Object.hasOwn(prefs, k));
          if (!keys.length || parsed.__resetAll || keys.some(k => parsed[k] == null ||
              typeof parsed[k] !== typeof prefs[k] || Array.isArray(parsed[k]) !== Array.isArray(prefs[k])) ||
              (parsed.quickPrompts && (parsed.quickPrompts.length > 12 ||
                parsed.quickPrompts.some(p => !p?.label?.trim() || !p.text?.trim() || p.text.trim().length > 600)))) {
            throw new Error('Invalid preferences');
          }
          if (parsed.quickPrompts) this.clearPromptHistory();
          this.updatePrefs(parsed);
          this.onNotify?.({ icon: 'check', tone: 'ok', text: '已导入并应用配置备份' });
          this.render();
        } catch {
          this.onNotify?.({ icon: 'alert', tone: 'warn', text: '配置文件格式无效' });
        }
      });

      this.modal.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        const reset = e.target.closest?.('[data-dd-id="glassReset"]');
        if (reset && ['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
          e.stopPropagation();
          e.preventDefault();
          if (this.openDropdown !== 'glassReset') {
            reset.querySelector('button').click();
            if (e.key !== 'ArrowUp' && e.key !== 'End') return;
          }
          const items = [...this.body.querySelectorAll('[data-dd-pick="glassReset"]')];
          const i = items.indexOf(e.target);
          const last = e.key === 'End' || (i < 0 && e.key === 'ArrowUp');
          const j = e.key === 'Home' ? 0 : last ? items.length - 1 : (i + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
          items[j]?.focus({preventScroll:true});
          return;
        }
        const slotBtn = e.target.closest?.('.pm-slot-cell.has-media .pm-slot-main[data-wall-slot-pick]');
        if (slotBtn && e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();
          e.stopPropagation();
          const id = Number(slotBtn.dataset.wallSlotPick);
          const prefs = this.getPrefs();
          const order = prefs.wallOrder.slice();
          const usedIds = new Set((this.getWallpaperSlots?.() || []).map(s => s.slot));
          const occupied = order.filter(x => usedIds.has(x));
          const oi = occupied.indexOf(id);
          const ni = oi + (e.key === 'ArrowLeft' ? -1 : 1);
          if (oi >= 0 && ni >= 0 && ni < occupied.length) {
            const targetId = occupied[ni];
            order.splice(order.indexOf(targetId), 0, ...order.splice(order.indexOf(id), 1));
            this.updatePrefs({ wallOrder: order });
            this.render();
            this.body.querySelector(`[data-wall-slot-pick="${id}"]`)?.focus?.({ preventScroll: true });
          }
          return;
        }
        const day = e.target.closest?.('[data-heat-day]');
        if (day && !e.altKey && !e.ctrlKey && !e.metaKey) {
          const dir = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -366, End: 366 }[e.key];
          if (dir) {
            e.preventDefault();
            e.stopPropagation();
            const cells = [...this.body.querySelectorAll('[data-heat-day]')];
            this.selectHeatDay(cells[clamp(cells.indexOf(day) + dir, 0, cells.length - 1)]);
            return;
          }
        }
        const tab = e.target.closest?.('[role="tab"]');
        if (tab && !e.altKey && !e.ctrlKey && !e.metaKey && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          const tabs = [...tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]:enabled')];
          const i = tabs.indexOf(tab) + (e.key === 'ArrowLeft' ? -1 : 1);
          const next = tabs[e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + tabs.length) % tabs.length];
          next?.focus();
          next?.click();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.handleEscape();
          return;
        }
        if (e.key === 'Tab' && this.isOpen) {
          const els = this._getFocusable();
          if (!els.length) { e.preventDefault(); return; }
          const idx = els.indexOf(this.shadow?.activeElement);
          if (e.shiftKey) {
            if (idx <= 0) { e.preventDefault(); els[els.length - 1].focus(); }
          } else if (idx === -1 || idx === els.length - 1) {
            e.preventDefault(); els[0].focus({ preventScroll: true });
          }
        }
      });

      this.modal.addEventListener('change', e => {
        if (e.target.matches('[data-up-auto]')) this.onCommand?.({type:'pulseUpdate',action:'auto'});
      });
      this.modal.addEventListener('click', e => {
        if (this.openDropdown && !e.target.closest('.pm-dd')) {
          const ddId = this.openDropdown;
          this.openDropdown = null;
          this.render();
          const tg = this.body.querySelector(`[data-dd-toggle="${CSS.escape(ddId)}"]`);
          try { tg?.focus?.({ preventScroll: true }); } catch {}
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.ddToggle) {
          const id = btn.dataset.ddToggle;
          if (id === 'glassReset') this.flushLiveCommit();
          this.openDropdown = this.openDropdown === id ? null : id;
          this.render();
          const menu = this.body.querySelector('.pm-dd-menu');
          if (menu) {
            // The entrance animation scales the menu. Use its final height for placement.
            const r = menu.parentElement.getBoundingClientRect();
            const view = this.body.getBoundingClientRect();
            if (id === 'glassReset') menu.querySelector('button')?.focus({preventScroll:true});
            const h = menu.offsetHeight + 6;
            if (r.bottom + h > view.bottom && r.top - h >= view.top) {
              menu.style.top = 'auto';
              menu.style.bottom = 'calc(100% + 6px)';
            } else this.body.scrollTop += Math.max(0, Math.ceil(r.bottom + h - view.bottom));
          }
          return;
        }
        if (btn.dataset.ddPick) {
          const kind = btn.dataset.ddPick;
          const val = btn.dataset.ddVal ?? '';
          this.openDropdown = null;
          if (kind === 'glassReset') {
            this.flushLiveCommit();
            const target = this.glassTarget || 'wallpaper';
            const defaults = glassPatch(GLASS_LOOKS[0], 'cover');
            if (val === 'all') {
              this.updatePrefs({ ...defaults, radiusTier:'soft' });
            } else if (target === 'wallpaper') {
              this.updatePrefs(this.getSurfaceState().localLook
                ? { localLook:defaults.localLook } : { convScrim:defaults.convScrim });
            } else {
              const patch = { [target + 'Opacity']:null, [target + 'Blur']:null };
              if (target === 'popup') patch.panelOpacity = defaults.panelOpacity;
              this.updatePrefs(patch);
            }
          } else if (kind === 'title') this.updatePrefs({ petTitle: val });
          else if (kind === 'codeFont') this.updatePrefs({ codeFont: val });
          this.render();
          return;
        }
        const flipWrap = btn.closest('.pm-subbar, .pm-mini-seg, .pm-wall-tabs');
        const prevActive = flipWrap?.querySelector('[aria-selected="true"], [aria-pressed="true"]');
        const prevRect = (prevActive && prevActive !== btn) ? prevActive.getBoundingClientRect() : null;
        const triggerFlip = nextSel => {
          if (!prevRect || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
          const nextEl = this.modal.querySelector(nextSel);
          if (!nextEl || typeof nextEl.animate !== 'function') return;
          const nr = nextEl.getBoundingClientRect();
          if (nr.width <= 0 || prevRect.width <= 0) return;
          const dx = prevRect.left - nr.left;
          const sx = prevRect.width / nr.width;
          if (Math.abs(dx) < 1 && Math.abs(sx - 1) < 0.02) return;
          nextEl.animate(
            [{ transform: `translateX(${dx.toFixed(1)}px) scaleX(${sx.toFixed(3)})`, opacity: 0.72 }, { transform: 'none', opacity: 1 }],
            { duration: 165, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
        };
        if (btn.hasAttribute('data-mclose')) { e.stopPropagation(); this.close(); return; }
        if (btn.dataset.mnav) { this.openDropdown = null; this.activeNav = TAB_ALIAS[btn.dataset.mnav] || 'pulse'; this.render(true); return; }
        if (btn.dataset.msub) {
          const nextSub = btn.dataset.msub;
          this.openDropdown = null;
          this.subNav[this.activeNav] = nextSub;
          this.render(true);
          triggerFlip(`.pm-subbar button[data-msub="${nextSub}"]`);
          return;
        }
        if (btn.dataset.basisPick) {
          const b = btn.dataset.basisPick;
          this.updatePrefs({ tokenBasis: b });
          this.render();
          triggerFlip(`button[data-basis-pick="${b}"]`);
          return;
        }
        if (btn.hasAttribute('data-toggle-cycles')) {
          this.cyclesExpanded = !this.cyclesExpanded;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-turn-audit')) {
          this.turnAuditExpanded = !this.turnAuditExpanded;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-health-card')) {
          this.healthCardOpen = !this.healthCardOpen;
          this.render();
          return;
        }
        if (btn.dataset.guardSec) {
          this.guardSec = btn.dataset.guardSec;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-apply-perf-rec')) {
          const recFps = Number(btn.dataset.recFps || 60);
          const recQual = btn.dataset.recQual || 'balanced';
          const qLbl = window.__CodexPulseSurface.WALL_QUALITIES[recQual]?.name || '均衡';
          this.updatePrefs({ fpsCap: recFps, wallQuality: recQual });
          this.onNotify?.({ icon: 'zap', tone: 'ok', text: `已同步推荐档位 · ${recFps} FPS · ${qLbl}画质` });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-sub-card')) {
          this.subagentsCardOpen = !this.subagentsCardOpen;
          this.render();
          return;
        }
        if (btn.dataset.subFilter) {
          this.subagentFilter = btn.dataset.subFilter;
          this.render();
          return;
        }
        if (btn.dataset.subToggle !== undefined) {
          const sid = btn.dataset.subToggle || '';
          this.expandedSubagentId = this.expandedSubagentId === sid ? '' : sid;
          this.render();
          return;
        }
        if (btn.dataset.toggleSessTree) {
          const tid = btn.dataset.toggleSessTree;
          if (this.expandedSessionTree.has(tid)) this.expandedSessionTree.delete(tid);
          else this.expandedSessionTree.add(tid);
          this.renderSessionsListOnly();
          return;
        }
        if (btn.hasAttribute('data-dismiss-upgrade-alert')) {
          this.upgradeAlert = null;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-scenes')) {
          this.scenesExpanded = !this.scenesExpanded;
          this.render();
          return;
        }
        if (btn.dataset.cyclePick != null) {
          this.selectedCycleIdx = Number(btn.dataset.cyclePick);
          this.render();
          return;
        }
        if (btn.dataset.autocompactPick != null) {
          const v = Number(btn.dataset.autocompactPick);
          this.updatePrefs({ autoCompactThreshold: v });
          this.render();
          triggerFlip(`button[data-autocompact-pick="${v}"]`);
          return;
        }
        if (btn.dataset.fpscapPick != null) {
          const v = Number(btn.dataset.fpscapPick);
          this.updatePrefs({ fpsCap: v });
          this.render();
          triggerFlip(`button[data-fpscap-pick="${v}"]`);
          return;
        }
        if (btn.dataset.wallqualityPick) {
          const q = btn.dataset.wallqualityPick;
          this.updatePrefs({ wallQuality: q });
          this.render();
          triggerFlip(`button[data-wallquality-pick="${q}"]`);
          return;
        }
        if (btn.dataset.wallFit) {
          this.absorbLivePatch();
          const look = this.getSurfaceState().localLook;
          if (look) this.updatePrefs({ localLook: { ...look, fit: btn.dataset.wallFit } });
          this.render();
          return;
        }
        if (btn.dataset.wallTab) {
          const wt = btn.dataset.wallTab;
          this.wallTab = wt;
          this.render();
          triggerFlip(`.pm-wall-tabs button[data-wall-tab="${wt}"]`);
          return;
        }
        if (btn.hasAttribute('data-toggle-wall-tune')) {
          const curTab = this.wallTab || this.resolveWallTab(this.getPrefs()?.wallpaper);
          const curOpen = this.wallTuneOpen !== null ? this.wallTuneOpen : (curTab !== 'scene');
          this.wallTuneOpen = !curOpen;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-rim-tune')) {
          this.rimTuneOpen = !this.rimTuneOpen;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-prompt-form')) {
          this.promptFormOpen = !this.promptFormOpen;
          if (!this.promptFormOpen) this.editingPromptId = null;
          this.render();
          if (this.promptFormOpen) this.body.querySelector('#pm-new-plabel')?.focus();
          return;
        }
        if (btn.hasAttribute('data-cancel-prompt-edit')) {
          this.editingPromptId = null;
          this.promptFormOpen = false;
          this.render();
          return;
        }
        if (btn.hasAttribute('data-fill-cur-proj')) {
          const inp = this.body.querySelector('#pm-new-pproj');
          const curP = String(this.telemetry?.git?.folderName || this.telemetry?.session?.folderName || '').trim();
          if (inp && curP) { inp.value = curP.slice(0, 32); inp.focus(); }
          return;
        }
        if (btn.hasAttribute('data-toggle-css-editor')) {
          const curOpen = this.cssEditorOpen !== null ? this.cssEditorOpen : Boolean((this.getPrefs()?.customCss || '').trim());
          this.cssEditorOpen = !curOpen;
          this.render();
          return;
        }
        if (btn.dataset.scalePick != null) {
          const sc = Number(btn.dataset.scalePick);
          this.updatePrefs({ scale: sc });
          this.render();
          triggerFlip(`button[data-scale-pick="${sc}"]`);
          return;
        }
        if (btn.dataset.shuffle != null) {
          this.updatePrefs({ wallShuffle: btn.dataset.shuffle === '1' });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-wall-lib')) {
          const slotsNow = this.getWallpaperSlots?.() || [];
          const curOpen = this.wallLibOpen !== null ? this.wallLibOpen : (slotsNow.length === 0);
          this.wallLibOpen = !curOpen;
          this.render();
          return;
        }
        if (btn.dataset.wallStep != null) {
          const delta = Number(btn.dataset.wallStep) < 0 ? -1 : 1;
          const p = this.getPrefs();
          const slotsNow = this.getWallpaperSlots?.() || [];
          const ids = new Set(slotsNow.map(s => s.slot));
          const checked = p.wallChecks.filter(id => ids.has(id));
          const pool = checked.length >= 2 ? checked : p.wallOrder.filter(id => ids.has(id));
          if (pool.length < 2) return;
          const cur = Number(this.getSurfaceState?.()?.wallSlot || p.wallSlot || pool[0]);
          const idx = pool.indexOf(cur);
          const nextSlot = pool[(idx < 0 ? 0 : idx + delta + pool.length) % pool.length];
          void Promise.resolve(this.onActivateWallpaperSlot?.(nextSlot)).then(() => {
            this.wallNotice = '';
            this.render();
          });
          return;
        }
        if (btn.hasAttribute('data-wall-start')) {
          const p = this.getPrefs();
          if (p.wallRun) {
            this.updatePrefs({wallRun:false});
            this.render();
          } else {
            const checks = p.wallChecks.filter(id => this.getWallpaperSlots().some(s => s.slot === id));
            const first = checks[p.wallShuffle ? Math.floor(Math.random()*checks.length) : 0];
            void this.onActivateWallpaperSlot(first).then(res => {
              if (res?.ok) this.updatePrefs({wallRun:true});
              this.wallNotice = res?.ok ? '' : '壁纸暂时无法读取';
              this.render();
            });
          }
          return;
        }
        if (btn.dataset.glassTarget) {
          this.flushLiveCommit();
          this.glassTarget = ['wallpaper', 'title', 'side', 'input', 'dock', 'drawer', 'popup'].includes(btn.dataset.glassTarget) ? btn.dataset.glassTarget : 'wallpaper';
          this.render();
          return;
        }
        if (btn.dataset.lookPreset) {
          this.flushLiveCommit();
          const preset = GLASS_LOOKS.find(x => x.id === btn.dataset.lookPreset);
          if (preset) {
            this.updatePrefs(glassPatch(preset, this.getPrefs().localWallLook.fit));
            this.render();
          }
          return;
        }
        if (btn.dataset.wallSlotPick != null) {
          const slot = Number(btn.dataset.wallSlotPick);
          const has = (this.getWallpaperSlots?.() || []).some(s => s.slot === slot);
          if (has) {
            void Promise.resolve(this.onActivateWallpaperSlot?.(slot)).then(() => {
              this.wallNotice = '';
              this.render();
            });
          } else {
            this.pendingWallSlot = slot;
            this.fileInput.click();
          }
          return;
        }
        if (btn.dataset.wallSlotUpload != null) {
          this.pendingWallSlot = Number(btn.dataset.wallSlotUpload) || 1;
          this.fileInput.click();
          return;
        }
        if (btn.dataset.wallSlotDel != null) {
          const slot = Number(btn.dataset.wallSlotDel);
          void Promise.resolve(this.onDeleteWallpaperSlot?.(slot)).then(res => {
            this.wallNotice = res?.ok ? `已移除壁纸` : '删除失败，请重试';
            this.render();
          });
          return;
        }
        if (btn.dataset.wallBindDark != null) {
          const slot = Number(btn.dataset.wallBindDark);
          const cur = Number(this.getPrefs()?.wallSlotDark || 0);
          this.updatePrefs({ wallSlotDark: cur === slot ? 0 : slot });
          this.render();
          return;
        }
        if (btn.dataset.wallBindLight != null) {
          const slot = Number(btn.dataset.wallBindLight);
          const cur = Number(this.getPrefs()?.wallSlotLight || 0);
          this.updatePrefs({ wallSlotLight: cur === slot ? 0 : slot });
          this.render();
          return;
        }
        if (btn.dataset.restoreWall) {
          this.wallNotice = this.onRestoreWallBackup(Number(btn.dataset.restoreWall));
          this.render();
          return;
        }
        if (btn.hasAttribute('data-wall-video-toggle')) {
          this.onToggleWallVideo?.();
          this.render();
          return;
        }
        if (btn.dataset.munit) { this.updatePrefs({ unit: btn.dataset.munit }); this.render(); return; }
        if (btn.dataset.mcur) { this.updatePrefs({ currency: btn.dataset.mcur }); this.render(); return; }
        if (btn.dataset.mscope) {
          this.updatePrefs({ scope: btn.dataset.mscope });
          this.onCommand?.({ type: 'setScope', scope: btn.dataset.mscope });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-toggle-year')) {
          this.yearOpen = !this.yearOpen;
          this.render();
          return;
        }
        if (btn.dataset.heatPage) {
          const strip = this.body.querySelector('.pm-heat-scroll');
          if (strip && btn.getAttribute('aria-disabled') !== 'true') {
            const step = strip.querySelector('button').offsetWidth + 3;
            strip.scrollLeft += Number(btn.dataset.heatPage) * Math.max(1, Math.floor(strip.clientWidth / step) - 1) * step;
          }
          return;
        }
        if (btn.dataset.heatDay) { this.selectHeatDay(btn); return; }
        if (btn.dataset.hourPick != null) {
          this.selectedHour = Number(btn.dataset.hourPick);
          this.render();
          return;
        }
        if (btn.dataset.filterProj != null) {
          this.sessionQuery = btn.dataset.filterProj;
          this.activeNav = 'tasks';
          this.subNav.tasks = 'ledger';
          this.render(true);
          return;
        }
        if (btn.dataset.runPrompt) {
          this.runQuickPromptById(btn.dataset.runPrompt);
          return;
        }
        if (btn.dataset.editPrompt) {
          this.editingPromptId = btn.dataset.editPrompt;
          this.promptFormOpen = true;
          this.render();
          this.body.querySelector('#pm-new-plabel')?.focus();
          return;
        }
        if (btn.dataset.movePrompt) {
          const id = btn.dataset.movePrompt;
          const dir = Number(btn.dataset.dir) || 0;
          const cur = [...this.getPrompts()];
          const idx = cur.findIndex(x => x.id === id);
          const nextIdx = idx + dir;
          if (idx >= 0 && nextIdx >= 0 && nextIdx < cur.length) {
            const [item] = cur.splice(idx, 1);
            cur.splice(nextIdx, 0, item);
            this.updatePrefs({ quickPrompts: cur });
            this.render();
          }
          return;
        }
        if (btn.dataset.delPrompt) {
          const list = [...this.getPrompts()];
          const index = list.findIndex(x => x.id === btn.dataset.delPrompt);
          if (index < 0) return;
          const [item] = list.splice(index, 1);
          this.promptUndo.push({ item, index, until: Date.now() + 8000 });
          this.resetPromptsPending = false;
          this.prunePromptUndo();
          if (this.editingPromptId === item.id) {
            this.editingPromptId = null;
            this.promptFormOpen = false;
          }
          this.updatePrefs({ quickPrompts: list });
          this.render();
          this.body.querySelector('[data-undo-prompt]')?.focus();
          return;
        }
        if (btn.hasAttribute('data-undo-prompt')) {
          this.prunePromptUndo();
          const rec = this.promptUndo.at(-1);
          if (!rec) return;
          const list = [...this.getPrompts()];
          if (list.length >= 12 || list.some(x => x.id === rec.item.id)) {
            return this.onNotify?.({ tone: 'warn', text: '词库已满或已有同一条目' });
          }
          this.promptUndo.pop();
          this.prunePromptUndo();
          list.splice(rec.index, 0, rec.item);
          this.updatePrefs({ quickPrompts: list });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-reset-prompts') || btn.hasAttribute('data-cancel-reset')) {
          this.resetPromptsPending = btn.hasAttribute('data-reset-prompts') && !this.resetPromptsPending;
          this.render();
          this.body.querySelector(this.resetPromptsPending ? '[data-cancel-reset]' : '[data-reset-prompts]')?.focus();
          return;
        }
        if (btn.hasAttribute('data-confirm-reset') && this.resetPromptsPending) {
          this.clearPromptHistory();
          this.editingPromptId = null;
          this.promptFormOpen = false;
          this.updatePrefs({ quickPrompts: DEFAULT_QUICK_PROMPTS });
          this.render();
          this.body.querySelector('[data-reset-prompts]')?.focus();
          return;
        }
        if (btn.hasAttribute('data-add-prompt')) {
          const lbl = this.modal.querySelector('#pm-new-plabel')?.value?.trim();
          const txt = this.modal.querySelector('#pm-new-ptext')?.value?.trim();
          const proj = this.modal.querySelector('#pm-new-pproj')?.value?.trim() || '';
          const cur = [...this.getPrompts()];
          const edit = this.editingPromptId;
          const idx = edit ? cur.findIndex(x => x.id === edit) : cur.length;
          const error = !lbl || !txt ? '请填写标题和提示词正文'
            : txt.length > 600 ? `正文超过 600 字符，需精简 ${txt.length - 600} 字符`
            : idx < 0 ? '原提示词已不存在' : idx >= 12 ? '词库已满 12 条，请先移除一条' : '';
          if (error) return this.onNotify?.({ icon: 'alert', tone: 'warn', text: error });
          const item = cur[idx] || { id: 'p_' + Date.now().toString(36), icon: 'sparkles', slash: '' };
          cur[idx] = { ...item, label: lbl, text: txt, project: proj };
          this.editingPromptId = null;
          this.promptFormOpen = false;
          this.updatePrefs({ quickPrompts: cur });
          this.onNotify?.({ icon: 'check', tone: 'ok', text: `已${edit ? '更新' : '添加'}快捷提示词「${lbl.slice(0, 12)}」` });
          this.render();
          return;
        }
        if (btn.dataset.handoverMode) {
          const res = this.onBuildHandover?.(btn.dataset.handoverMode);
          this.handoverNotice = res?.ok ? res.message : '当前页面未检测到多轮对话内容（请先切进任意历史对话）';
          this.render();
          return;
        }
        if (btn.hasAttribute('data-export-md')) {
          this.onExportMarkdown?.();
          return;
        }
        if (btn.dataset.lockSession !== undefined) {
          const tid = btn.dataset.lockSession || null;
          // Auto-expand parent session tree once when locking a child subagent (without permanently blocking collapse)
          if (tid) {
            const parentRow = (this.telemetry?.sessionsList || []).find(s => Array.isArray(s.subagents) && s.subagents.some(k => k.threadId === tid));
            if (parentRow?.threadId) this.expandedSessionTree.add(parentRow.threadId);
          }
          this.onCommand?.({ type: 'lockSession', threadId: tid });
          if (this.telemetry) this.telemetry = { ...this.telemetry, lockedThreadId:tid, fixedStats:null };
          this.onNotify?.({ icon: tid ? 'lock' : 'unlock', tone: 'info', text: tid ? '已固定此会话的统计数据' : '已解除锁定，恢复跟随当前会话' });
          this.render();
          return;
        }
        if (btn.dataset.update) {
          this.onCommand?.({ type: 'pulseUpdate', action: btn.dataset.update });
          return;
        }
        if (btn.hasAttribute('data-mrefresh')) {
          this.onCommand?.({ type: 'refreshQuota' });
          btn.textContent = '刷新中…';
          return;
        }
        if (btn.hasAttribute('data-refresh-tibo')) {
          this.onCommand?.({ type: 'refreshTibo' });
          btn.textContent = '同步中…';
          return;
        }
        if (btn.hasAttribute('data-open-community')) {
          this.activeNav = 'pulse';
          this.subNav.pulse = 'community';
          this.render(true);
          return;
        }
        if (btn.dataset.walkmodePick) {
          this.updatePrefs({ walkMode: btn.dataset.walkmodePick === 'walk' });
          this.render();
          return;
        }
        if (btn.dataset.charToggle) {
          const id = btn.dataset.charToggle;
          const prefs = this.getPrefs();
          const { COMPANIONS, MAX_ACTIVE } = window.__CodexPulsePixelStage;
          if (!COMPANIONS[id]) return;
          const list = (prefs.companions || ['terminal']).filter(x => Boolean(COMPANIONS[x]));
          if (list.includes(id)) {
            if (list.length > 1) list.splice(list.indexOf(id), 1);
          } else {
            if (list.length >= MAX_ACTIVE) list.shift();
            list.push(id);
          }
          this.updatePrefs({ companions: list.length ? list : ['terminal'], showCompanions: true });
          this.render();
          return;
        }
        if (btn.dataset.petAct) { this.onPetAction?.(btn.dataset.petAct); return; }
        if (btn.dataset.previewAct) {
          this.previewAction = btn.dataset.previewAct;
          this.previewEmoteUntil = this.previewAction === 'idle' ? 0 : (performance.now() + 950);
          this.body.querySelectorAll('button[data-preview-act]').forEach(b => {
            b.setAttribute('aria-pressed', String(b.dataset.previewAct === this.previewAction));
          });
          this._renderCompPreviews?.();
          return;
        }
        if (btn.dataset.fxlevelPick) {
          const lv = btn.dataset.fxlevelPick;
          this.updatePrefs({ petFxLevel: lv, petFx: lv !== 'off' });
          this.render();
          return;
        }
        if (btn.dataset.pomoAct) {
          this.onPomodoroAction?.(btn.dataset.pomoAct);
          this.render();
          return;
        }
        if (btn.hasAttribute('data-termhud-toggle')) {
          const cur = this.getPrefs();
          this.updatePrefs({ terminalHud: !cur.terminalHud });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-open-history')) {
          this.close();
          this.onOpenHistorySearch?.();
          return;
        }
        if (btn.hasAttribute('data-quick-compact')) {
          this.onInsertCompact?.();
          btn.innerHTML = `${ic('check', 11)}<span>已填入</span>`;
          setTimeout(() => { if (btn.isConnected) btn.innerHTML = `${ic('compress', 11)}<span>填入 /compact</span>`; }, 1400);
          return;
        }
        if (btn.dataset.insertVar) {
          const ta = this.body.querySelector('#pm-new-ptext');
          if (ta) {
            const v = btn.dataset.insertVar;
            const s = ta.selectionStart ?? ta.value.length;
            const e = ta.selectionEnd ?? ta.value.length;
            ta.value = ta.value.slice(0, s) + v + ta.value.slice(e);
            ta.focus();
            ta.setSelectionRange(s + v.length, s + v.length);
          }
          return;
        }
        if (btn.dataset.bmodePick) {
          const m = btn.dataset.bmodePick;
          this.updatePrefs({ bubbleMode: m, showBubbles: m !== 'quiet' });
          this.render();
          return;
        }
        if (btn.dataset.tintPick) {
          this.updatePrefs({ petTint: btn.dataset.tintPick });
          this.render();
          return;
        }
        if (btn.dataset.wardrobeForm) {
          this.wardrobeForm = btn.dataset.wardrobeForm;
          this.render();
          return;
        }
        if (btn.dataset.wardrobeSlot) {
          this.wardrobeSlot = btn.dataset.wardrobeSlot;
          this.render();
          return;
        }
        if (btn.dataset.honorGrp) {
          this.honorGroup = btn.dataset.honorGrp;
          this.render();
          return;
        }
        if (btn.dataset.titlePick) {
          this.updatePrefs({ petTitle: btn.dataset.titlePick });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-sync-outfits')) {
          const { COMPANION_ORDER, resolveOutfit } = window.__CodexPulsePixelStage;
          const p = this.getPrefs();
          const srcId = this.wardrobeForm || p.companions?.[0] || 'terminal';
          const srcOutfit = resolveOutfit(p.petOutfits, srcId, p.accessory);
          const nextOutfits = {};
          for (const fid of COMPANION_ORDER) nextOutfits[fid] = { head: srcOutfit.head, neck: srcOutfit.neck };
          this.updatePrefs({ petOutfits: nextOutfits, accessory: srcOutfit.head !== 'none' ? srcOutfit.head : srcOutfit.neck });
          this.onNotify?.({ icon: 'check', tone: 'ok', text: '已将该穿搭同步至全部伙伴' });
          this.render();
          return;
        }
        if (btn.dataset.outfitSlot && btn.dataset.accPick) {
          const { COMPANIONS, resolveOutfit } = window.__CodexPulsePixelStage;
          const p = this.getPrefs();
          const fid = COMPANIONS[this.wardrobeForm] ? this.wardrobeForm : (p.companions?.[0] || 'terminal');
          const slot = btn.dataset.outfitSlot === 'neck' ? 'neck' : 'head';
          const val = btn.dataset.accPick;
          const cur = resolveOutfit(p.petOutfits, fid, p.accessory);
          const nextOutfits = { ...(p.petOutfits || {}), [fid]: { ...cur, [slot]: val } };
          const leadAcc = nextOutfits[fid].head !== 'none' ? nextOutfits[fid].head : nextOutfits[fid].neck;
          this.updatePrefs({ petOutfits: nextOutfits, accessory: leadAcc });
          this.render();
          return;
        }
        if (btn.dataset.rwidthPick) {
          this.updatePrefs({ readingWidth: btn.dataset.rwidthPick });
          this.render();
          return;
        }
        if (btn.dataset.scenePreset) {
          const { SCENE_PRESETS } = window.__CodexPulseSurface;
          const sc = SCENE_PRESETS?.[btn.dataset.scenePreset];
          if (sc?.patch) {
            this.themeNotice = `已应用「${sc.name}」场景预设`;
            const patch = { ...sc.patch };
            if (!this.getPrefs().themeWall) delete patch.wallpaper;
            this.updatePrefs(patch);
            this.render();
          }
          return;
        }
        if (btn.dataset.accPick) {
          this.updatePrefs({ accessory: btn.dataset.accPick });
          this.render();
          return;
        }
        if (btn.dataset.qwarnPick != null) {
          this.updatePrefs({ quotaWarnPct: Number(btn.dataset.qwarnPick) || 0 });
          this.render();
          return;
        }
        if (btn.hasAttribute('data-export-report')) {
          this.exportTelemetryReport();
          btn.innerHTML = `${ic('check', 12)}<span>已导出简报</span>`;
          setTimeout(() => { if (btn.isConnected) btn.innerHTML = `${ic('download', 12)}<span>导出简报 (.md)</span>`; }, 1800);
          return;
        }
        if (btn.hasAttribute('data-recheck-health')) {
          this.render();
          this.onNotify?.({ icon: 'pulse', tone: 'info', text: '已检查插件与 Codex 界面的兼容性' });
          return;
        }
        if (btn.hasAttribute('data-copy-diag')) {
          this.onCopyDiagnostic?.();
          btn.innerHTML = `${ic('check', 12)}<span>已复制快照</span>`;
          setTimeout(() => { if (btn.isConnected) btn.innerHTML = `${ic('clipboard', 12)}<span>复制诊断快照</span>`; }, 1600);
          return;
        }
        if (btn.hasAttribute('data-test-chime')) {
          this.onPreviewChime?.('done');
          btn.innerHTML = `${ic('check', 11)}<span>已播放</span>`;
          setTimeout(() => { if (btn.isConnected) btn.innerHTML = `${ic('volume', 11)}<span>试听</span>`; }, 1200);
          return;
        }
        if (btn.hasAttribute('data-test-tactile')) {
          this.onPreviewTactile?.('success');
          btn.innerHTML = `${ic('check', 11)}<span>已触发</span>`;
          setTimeout(() => { if (btn.isConnected) btn.innerHTML = `${ic('volume', 11)}<span>试听</span>`; }, 1200);
          return;
        }
        if (btn.hasAttribute('data-clear-wall')) {
          this.onClearWallpaper?.();
          this.wallNotice = '已清除本地持久化壁纸并恢复主题星云背板';
          this.render();
          return;
        }
        if (btn.dataset.themePick) {
          const { PALETTES } = window.__CodexPulseSurface;
          const picked = btn.dataset.themePick;
          const cur = this.getPrefs();
          const palette = { theme: picked, accent: 'auto', rimTone: 'auto' };
          const mode = PALETTES[picked]?.mode;
          const isDarkCustom = mode === 'dark' && picked !== 'native';
          const isLightCustom = mode === 'light';
          if (cur.autoTheme && (isDarkCustom || isLightCustom)) {
            this.updatePrefs({ ...palette, [isDarkCustom ? 'darkTheme' : 'lightTheme']: picked });
            const eff = this.getSurfaceState?.()?.effectiveTheme;
            const slotLbl = isDarkCustom ? '夜间' : '日间';
            this.themeNotice = eff && eff !== picked
              ? `已将「${PALETTES[picked].name}」设为${slotLbl}偏好主题（系统切换至${slotLbl}模式时自动生效）`
              : `已更新${slotLbl}偏好主题为「${PALETTES[picked].name}」并保持自动切换`;
          } else {
            this.themeNotice = '';
            this.updatePrefs({
              ...palette,
              autoTheme: false,
              ...(isDarkCustom ? { darkTheme: picked } : {}),
              ...(isLightCustom ? { lightTheme: picked } : {})
            });
          }
          this.render();
          return;
        }
        if (btn.dataset.accentPick) { this.updatePrefs({ accent: btn.dataset.accentPick }); this.render(); return; }
        if (btn.dataset.radPick) { this.updatePrefs({ radiusTier: btn.dataset.radPick }); this.render(); return; }
        if (btn.dataset.rimPick) { this.updatePrefs({ rimTone: btn.dataset.rimPick }); this.render(); return; }
        if (btn.dataset.wallPick) {
          const wp = btn.dataset.wallPick;
          this.wallNotice = '';
          if (wp !== 'off') this.wallTab = this.resolveWallTab(wp);
          this.updatePrefs({ wallpaper: wp });
          this.render();
          return;
        }
        if (btn.dataset.moveMetric) {
          const group = btn.dataset.group;
          const list = Object.entries(this.getPrefs()[group]);
          const i = list.findIndex(([k]) => k === btn.dataset.moveMetric);
          const j = i + Number(btn.dataset.dir);
          if (i < 0 || !list[j]) return;
          [list[i],list[j]] = [list[j],list[i]];
          this.updatePrefs({ [group]: Object.fromEntries(list) });
          this.render();
          const next = this.body.querySelector(`[data-group="${group}"][data-move-metric="${btn.dataset.moveMetric}"]:enabled`);
          if (!this.modal.contains(this.shadow.activeElement)) next?.focus();
          return;
        }
        if (btn.dataset.barmodePick) { this.updatePrefs({ barMode: btn.dataset.barmodePick }); this.render(); return; }
        if (btn.dataset.homemodePick) { this.updatePrefs({ homeMode: btn.dataset.homemodePick }); this.render(); return; }
        if (btn.dataset.cssPreset) {
          const { CSS_PRESETS } = window.__CodexPulseSurface;
          const preset = CSS_PRESETS[btn.dataset.cssPreset];
          if (preset) { this.cssEditorOpen = true; this.updatePrefs({ customCss: preset.css }); this.render(); }
          return;
        }
        if (btn.hasAttribute('data-upload-wall')) { this.fileInput.click(); return; }
        if (btn.hasAttribute('data-export-cfg')) { this.exportConfig(); return; }
        if (btn.hasAttribute('data-import-cfg')) { this.importInput.click(); return; }
        if (btn.hasAttribute('data-reset-cfg') || btn.hasAttribute('data-cancel-cfg')) {
          this.resetAllPending = btn.hasAttribute('data-reset-cfg') && !this.resetAllPending;
          this.render();
          this.body.querySelector(this.resetAllPending ? '[data-cancel-cfg]' : '[data-reset-cfg]')?.focus();
          return;
        }
        if (btn.hasAttribute('data-confirm-cfg') && this.resetAllPending) {
          this.resetAllPending = false;
          this.clearPromptHistory();
          this.promptFormOpen = false;
          this.editingPromptId = null;
          this.updatePrefs({ __resetAll: true });
          this.render();
          this.body.querySelector('[data-reset-cfg]')?.focus();
          return;
        }
      });

      this.modal.addEventListener('change', e => {
        const el = e.target;
        if (el.dataset.prefRange) {
          this.flushLiveCommit();
          return;
        }
        if (el.dataset.wallCheck) {
          const s = new Set(this.getPrefs().wallChecks);
          if (el.checked) s.add(+el.dataset.wallCheck); else s.delete(+el.dataset.wallCheck);
          this.updatePrefs({wallChecks:[...s]});
          this.render();
        }
        else if (el.dataset.prefBool) { this.updatePrefs({ [el.dataset.prefBool]: el.checked }); this.render(); }
        else if (el.dataset.prefMetric) {
          const group = el.dataset.group;
          this.updatePrefs({ [group]: { ...this.getPrefs()[group], [el.dataset.prefMetric]: el.checked } });
          this.render();
        } else if (el.hasAttribute('data-title-select')) {
          this.updatePrefs({ petTitle: el.value });
          this.render();
        } else if (el.dataset.prefSelect) {
          const v = el.dataset.prefSelect === 'scale' ? Number(el.value) : el.value;
          this.updatePrefs({ [el.dataset.prefSelect]: v });
          this.render();
        }
      });

      const LIVE_KEYS = new Set(['wallBlur','wallDim','convScrim','panelOpacity','titleOpacity','titleBlur','sideOpacity','sideBlur','inputOpacity','inputBlur','dockOpacity','dockBlur','drawerOpacity','drawerBlur','popupOpacity','popupBlur']);
      this.modal.addEventListener('pointerup', e => { if (e.target?.dataset?.prefRange) this.flushLiveCommit(); });
      this.modal.addEventListener('input', e => {
        const el = e.target;
        if (el.dataset.prefRange) {
          const v = Number(el.value);
          const min = Number(el.min || 0);
          const max = Number(el.max || 100);
          const pct = Math.max(0, Math.min(100, ((v - min) / Math.max(1, max - min)) * 100));
          el.style.setProperty('--pct', `${pct.toFixed(1)}%`);
          const key = el.dataset.prefRange;
          const look = el.closest('[data-local-look]') && this.getSurfaceState().localLook;
          if (LIVE_KEYS.has(key)) {
            if (look && key !== 'panelOpacity') this._livePatch.localLook = { ...(this._livePatch.localLook || look), [key]: v };
            else this._livePatch[key] = v;
            if (!this._liveRaf) {
              this._liveRaf = requestAnimationFrame(() => {
                this._liveRaf = 0;
                const p = this._livePatch;
                this._livePatch = {};
                if (Object.keys(p).length) {
                  this.previewPrefs(p);
                  const buttons = this.body.querySelectorAll('[data-look-preset]');
                  if (buttons.length) {
                    const selected = activeGlassLook(this.getPrefs());
                    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.lookPreset === selected));
                  }
                }
              });
            }
            clearTimeout(this._liveCommitTimer);
            this._liveCommitTimer = setTimeout(() => {
              this._liveCommitTimer = 0;
              this.flushLiveCommit(true);
            }, 160);
          } else {
            this.updatePrefs((look && key !== 'panelOpacity') ? { localLook: { ...look, [key]: v } } : { [key]: v });
          }
          const out = el.closest('.pm-srow, .pm-range-row')?.querySelector('output');
          if (out) out.textContent = (v === 0 && el.dataset.zeroLabel) ? el.dataset.zeroLabel : (v + (el.dataset.unit || ''));
          if (el.dataset.prefRange === 'fpsCap') {
            this.body.querySelectorAll('button[data-fpscap-pick]').forEach(b => {
              b.setAttribute('aria-pressed', String(Number(b.dataset.fpscapPick) === v));
            });
          }
        } else if (el.dataset.prefCss) {
          this.updatePrefs({ customCss: el.value });
        } else if (el.id === 'pm-sess-q') {
          this.sessionQuery = el.value;
          this.renderSessionsListOnly();
        }
      });
    }

    exportConfig() {
      const data = JSON.stringify(this.getPrefs(), null, 2);
      const fileName = `codex-pulse-atelier-${window.__CodexPulseOptics.localDateStr()}.json`;
      if (this.onSaveExportFile?.({ fileName, content: data, kind: 'config' })?.handledByHost) return;
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.onNotify?.({ icon: 'download', tone: 'ok', text: '已导出星台配置备份 JSON' });
    }

    exportTelemetryReport() {
      const { fmtTok, fmtCost, fmtReset, describeWindowMeta } = window.__CodexPulseOptics;
      const prefs = this.getPrefs();
      const tel = this.telemetry || {};
      const t = tel.today || {};
      const s = tel.session || {};
      const q = tel.quota || {};
      const sa = tel.subagents || null;
      const sumDays = arr => (Array.isArray(arr) ? arr : []).reduce((acc, d) => {
        acc.tokens += Number(d.tokens || 0);
        acc.requests += Number(d.requests || 0);
        acc.costUsd += Number(d.costUsd || 0);
        return acc;
      }, { tokens: 0, requests: 0, costUsd: 0 });
      const d7 = sumDays(tel.trend?.days7);
      const d30 = sumDays(tel.trend?.days30);
      const peakH = Number.isInteger(tel.trend?.peakHour) && tel.trend.peakHour >= 0 ? `${String(tel.trend.peakHour).padStart(2, '0')}:00` : '—';
      const projects = (tel.projects || []).slice(0, 8);
      const models = (tel.models || []).slice(0, 6);
      const nowD = new Date();
      const todayStr = window.__CodexPulseOptics.localDateStr(nowD);
      const qParts = (Array.isArray(q.windows) ? q.windows : []).map(w => {
        const m = describeWindowMeta ? describeWindowMeta(w) : { fullLabel: w.label || '限额池' };
        const rem = clamp(100 - w.usedPercent).toFixed(0);
        return `${m.fullLabel}剩余 **${rem}%**${w.resetsAt ? ` (${fmtReset(w.resetsAt)})` : ''}`;
      });
      if (q.resetCredits?.availableCount > 0) qParts.push(`官方可用重置卡 **×${q.resetCredits.availableCount}**`);
      const lines = [
        `# Codex Pulse 算力与配额简报 (${todayStr})`,
        '',
        `- 生成时间：${nowD.toLocaleString('zh-CN')}`,
        `- 账号套餐：${q.plan ? String(q.plan).toUpperCase() : '本地快照'}${qParts.length ? ` · ${qParts.join(' · ')}` : ''}`,
        `- 高效巅峰时段：**${peakH}**`,
        ...(sa && sa.totalCount > 0 ? [`- 当前会话子代理编队：**${sa.totalCount} 个**（主会话 ${fmtCost(sa.mainCostUsd || 0, prefs.currency)} + 子代理 ${fmtCost(sa.totalCostUsd || 0, prefs.currency)}）`] : []),
        '',
        '## 用量与缓存节省概览',
        '',
        '| 周期 | 总用量 | 请求数 | 估算费用 | 缓存约省 |',
        '| :--- | :---: | :---: | :---: | :---: |',
        `| 今日全局 | ${fmtTok(t.total || 0, prefs.unit)} | ${t.requests || 0} | ${fmtCost(t.costUsd || 0, prefs.currency)} | ${fmtCost(t.cacheSavedUsd || 0, prefs.currency)} |`,
        `| 当前会话 | ${fmtTok(s.totalTokens || 0, prefs.unit)} | ${s.requests || 0} | ${fmtCost(s.costUsd || 0, prefs.currency)} | ${fmtCost(s.cacheSavedUsd || 0, prefs.currency)} |`,
        `| 近 7 天 | ${fmtTok(d7.tokens, prefs.unit)} | ${d7.requests} | ${fmtCost(d7.costUsd, prefs.currency)} | — |`,
        `| 近 30 天 | ${fmtTok(d30.tokens, prefs.unit)} | ${d30.requests} | ${fmtCost(d30.costUsd, prefs.currency)} | — |`,
        '',
        '## 活跃项目工作区算力分布',
        ''
      ];
      if (projects.length) {
        lines.push('| 项目 | 主会话 / 子代理 | 总用量 | 占比 | 估算费用 | 缓存已省 |', '| :--- | :---: | :---: | :---: | :---: | :---: |');
        for (const pr of projects) {
          lines.push(`| ${pr.name} | ${pr.sessions}${pr.subagents ? ` / ${pr.subagents}` : ''} | ${fmtTok(pr.tokens, prefs.unit)} | ${(pr.sharePercent || 0).toFixed(1)}% | ${fmtCost(pr.costUsd || 0, prefs.currency)} | ${fmtCost(pr.cacheSavedUsd || 0, prefs.currency)} |`);
        }
      } else {
        lines.push('_暂无项目工作区数据。_');
      }
      lines.push('', '## 主力模型性能速览', '');
      if (models.length) {
        lines.push('| 模型 | 占比 | 均/峰速 (tok/s) | 缓存命中 | 估算费用 |', '| :--- | :---: | :---: | :---: | :---: |');
        for (const m of models) {
          lines.push(`| ${m.model} | ${(m.sharePercent || 0).toFixed(0)}% | ${m.avgSpeed ? `${m.avgSpeed}/${m.peakSpeed || m.avgSpeed}` : '—'} | ${(m.cacheRate || 0).toFixed(0)}% | ${fmtCost(m.costUsd || 0, prefs.currency)} |`);
        }
      } else {
        lines.push('_暂无模型数据。_');
      }
      const md = lines.join('\n') + '\n';
      const fileName = `codex-pulse-report-${todayStr}.md`;
      if (this.onSaveExportFile?.({ fileName, content: md, kind: 'report' })?.handledByHost) {
        return md;
      }
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.onNotify?.({ icon: 'download', tone: 'ok', text: '已导出今日算力与配额简报' });
      return md;
    }

    setTelemetry(tel) {
      this.hasSnapshot = Boolean(tel);
      this.telemetry = tel;
      this.refreshHomeStudio();
      this.syncSidebarStatus();
      if (this.isOpen && (this.activeNav === 'pulse' || this.activeNav === 'tasks')) {
        // Avoid clobbering active text inputs or scroll position during live background snapshot pushes
        const activeEl = this.shadow?.activeElement;
        if (activeEl && this.body?.contains(activeEl) && /^(INPUT|TEXTAREA|SELECT)$/.test(activeEl.tagName)) {
          if (activeEl.id === 'pm-sess-q') this.renderSessionsListOnly();
          return;
        }
        const subScroll = this.body?.querySelector('.pm-sub-tree')?.scrollTop || 0;
        const sessScroll = this.body?.querySelector('#pm-sessions-list')?.scrollTop || 0;
        const bodyScroll = this.body?.scrollTop || 0;
        this.render();
        if (bodyScroll > 0 && this.body) this.body.scrollTop = bodyScroll;
        const nextSub = this.body?.querySelector('.pm-sub-tree');
        if (nextSub && subScroll > 0) nextSub.scrollTop = subScroll;
        const nextSess = this.body?.querySelector('#pm-sessions-list');
        if (nextSess && sessScroll > 0) nextSess.scrollTop = sessScroll;
      }
    }

    _getFocusable() {
      if (!this.modal) return [];
      return Array.from(this.modal.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter(el => {
        if (el.disabled || el.hidden || el.tabIndex < 0 || el.closest('[hidden]')) return false;
        return el.getClientRects().length > 0;
      });
    }

    _focusKey(el) {
      if (!el || !this.modal?.contains(el)) return '';
      if (el.id) return '#' + CSS.escape(el.id);
      if (el.dataset.ddPick) return `[data-dd-toggle="${CSS.escape(el.dataset.ddPick)}"]`;
      return [...el.attributes].filter(x => x.name.startsWith('data-') && x.name !== 'data-sheen')
        .map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join('');
    }

    open(tab) {
      if (!this.isOpen) {
        const ae = document.activeElement;
        this._prevFocus = (ae && ae !== document.body && ae !== this.shadow?.host) ? ae : null;
      }
      if (tab) {
        const [rawTab, rawSub] = String(tab).split(':');
        this.activeNav = TAB_ALIAS[rawTab] || 'pulse';
        if (rawSub) this.subNav[this.activeNav] = rawSub;
      }
      this.isOpen = true;
      this.backdrop.hidden = false;
      this.modal.setAttribute('data-open', 'true');
      this.syncSidebarStatus();
      this.render(true);
      this.onOpenChange?.(true);
      const tgt = this.modal.querySelector('[data-mnav][aria-selected="true"]') || this._getFocusable()[0];
      try { tgt?.focus?.({ preventScroll: true }); } catch {}
    }

    handleEscape() {
      if (this.resetPromptsPending || this.resetAllPending) {
        const selector = this.resetAllPending ? '[data-reset-cfg]' : '[data-reset-prompts]';
        this.resetAllPending = this.resetPromptsPending = false;
        this.render();
        this.body.querySelector(selector)?.focus?.({ preventScroll: true });
        return true;
      }
      if (this.openDropdown) {
        const ddId = this.openDropdown;
        this.openDropdown = null;
        this.render();
        this.body.querySelector(`[data-dd-toggle="${CSS.escape(ddId)}"]`)?.focus?.({ preventScroll: true });
        return true;
      }
      if (this.isOpen) {
        this.close();
        return true;
      }
      return false;
    }

    absorbLivePatch() {
      if (this._liveRaf) { cancelAnimationFrame(this._liveRaf); this._liveRaf = 0; }
      if (this._liveCommitTimer) { clearTimeout(this._liveCommitTimer); this._liveCommitTimer = 0; }
      if (Object.keys(this._livePatch).length) {
        const p = this._livePatch;
        this._livePatch = {};
        this.previewPrefs(p);
      }
    }

    flushLiveCommit(fromTimer = false) {
      const hadPending = Boolean(this._liveRaf || this._liveCommitTimer || Object.keys(this._livePatch).length || fromTimer);
      this.absorbLivePatch();
      if (hadPending) this.commitPrefs();
    }

    close() {
      this.flushLiveCommit();
      this.endSort?.();
      this.stopDockPreview();
      this.resetAllPending = this.resetPromptsPending = false;
      const prev = this._prevFocus;
      this._prevFocus = null;
      this.isOpen = false;
      this.openDropdown = null;
      this.previewAction = 'idle';
      this.previewEmoteUntil = 0;
      this.modal.removeAttribute('data-open');
      this.backdrop.hidden = true;
      this.syncSidebarStatus();
      this.onOpenChange?.(false);
      if (prev && prev.isConnected && !prev.disabled && prev.getClientRects().length > 0) {
        try { prev.focus({ preventScroll: true }); } catch {}
      }
    }

    toggle(tab) {
      if (this.isOpen && (!tab || TAB_ALIAS[tab] === this.activeNav)) this.close();
      else this.open(tab || this.activeNav);
    }

    setUpgradeAlert(info) {
      this.upgradeAlert = info || null;
      if (this.isOpen) this.render();
    }

    openTurnAudit() {
      this.healthCardOpen = true;
      this.turnAuditExpanded = true;
      this.subNav.pulse = 'live';
      this.open('pulse');
      requestAnimationFrame(() => {
        const el = this.body?.querySelector('[data-turn-audit-wrap]');
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }

    openSubagent(threadId = '') {
      const safeTid = (typeof threadId === 'string' && /^[a-zA-Z0-9_.:-]{1,96}$/.test(threadId.trim())) ? threadId.trim() : '';
      this.subagentsCardOpen = true;
      this.subagentFilter = 'all';
      if (safeTid) this.expandedSubagentId = safeTid;
      this.subNav.pulse = 'live';
      this.open('pulse');
      requestAnimationFrame(() => {
        const target = safeTid
          ? this.body?.querySelector(`[data-sub-node="${CSS.escape(safeTid)}"]`)
          : null;
        (target || this.body?.querySelector('[data-subagent-card]'))?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }

    render(animateSwitch = false) {
      if (this.endSort) return;
      if (animateSwitch) this.resetAllPending = this.resetPromptsPending = false;
      const hadFocus = this.isOpen && Boolean(this.modal?.contains(this.shadow?.activeElement));
      const fk = hadFocus ? this._focusKey(this.shadow?.activeElement) : '';
      // Keep the three unsaved fields only in this drawer, across telemetry and tab renders.
      const form = this.body.querySelector('.pm-add-prompt');
      if (!this.promptFormOpen) this.promptDraft = null;
      else if (form) {
        this.promptDraft = {
          id: form.dataset.editing,
          label: form.querySelector('#pm-new-plabel').value,
          project: form.querySelector('#pm-new-pproj').value,
          text: form.querySelector('#pm-new-ptext').value
        };
      }
      const prefs = this.getPrefs();
      if (this.previewOwner) this.stopDockPreview();
      this.modal.querySelectorAll('[data-mnav]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mnav === this.activeNav)));
      this.modal.querySelectorAll('[data-mcur]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mcur === prefs.currency)));
      this.modal.querySelectorAll('[data-mscope]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mscope === prefs.scope)));
      const pulseSub = ['live', 'trends', 'community'].includes(this.subNav.pulse) ? this.subNav.pulse : 'live';
      const tasksSub = this.subNav.tasks === 'ledger' ? 'ledger' : 'actions';
      const compRaw = this.subNav.companions === 'pomo' ? 'wardrobe' : this.subNav.companions;
      const compSub = ['forms', 'wardrobe', 'honors'].includes(compRaw) ? compRaw : 'forms';
      const showCur = (this.activeNav === 'pulse' && (pulseSub === 'live' || pulseSub === 'trends'))
        || (this.activeNav === 'tasks' && tasksSub === 'ledger')
        || (this.activeNav === 'companions' && compSub === 'honors');
      const showScope = this.activeNav === 'pulse' && pulseSub === 'live';
      const curGrp = this.modal.querySelector('[data-mcur-group]');
      const scopeGrp = this.modal.querySelector('[data-mscope-group]');
      if (curGrp) curGrp.hidden = !showCur;
      if (scopeGrp) scopeGrp.hidden = !showScope;

      if (animateSwitch && this.body) {
        this.body.scrollTop = 0;
        this.body.classList.remove('pm-tab-glide');
        void this.body.offsetWidth;
        this.body.classList.add('pm-tab-glide');
      }
      if (this.activeNav === 'pulse') this.renderPulse();
      else if (this.activeNav === 'tasks') this.renderTasks();
      else if (this.activeNav === 'companions') this.renderCompanions();
      else this.renderAtelier();
      if (hadFocus && !this.modal?.contains(this.shadow?.activeElement)) {
        const nextF = (fk && this.modal.querySelector(fk)) || this.modal.querySelector('[data-mnav][aria-selected=true]');
        try { nextF?.focus?.({ preventScroll: true }); } catch {}
      }
    }

    renderSubbar(items, activeKey) {
      return `<div class="pm-subbar" role="tablist">${items.map(([k, lbl]) => `<button type="button" role="tab" data-msub="${k}" aria-selected="${activeKey === k}">${lbl}</button>`).join('')}</div>`;
    }

    resolveWallTab(wallpaper) {
      if (wallpaper === 'custom') return 'slots';
      const grads = window.__CodexPulseSurface?.PRESET_GRADIENTS || {};
      if (wallpaper && wallpaper !== 'off' && grads[wallpaper]) return 'static';
      return 'scene';
    }

    renderSlider({ key, label, min, max, step = 1, value, unit = '', zeroLabel = '', displayText = '', dim = false, disabled = false }) {
      const nMin = Number(min), nMax = Number(max), nVal = Number(value);
      const pct = Math.max(0, Math.min(100, ((nVal - nMin) / Math.max(1, nMax - nMin)) * 100));
      const shown = displayText || ((nVal === 0 && zeroLabel) ? zeroLabel : `${nVal}${unit}`);
      return `
        <label class="pm-range-row" for="pm-range-${esc(key)}"${dim ? ' data-dim="true"' : ''}>
          <div class="pm-range-top">
            <span>${label}</span>
            <output>${esc(shown)}</output>
          </div>
          <input type="range" id="pm-range-${esc(key)}"${disabled ? ' disabled' : ''} aria-label="${esc(label)}" min="${nMin}" max="${nMax}" step="${step}" value="${nVal}" style="--pct:${pct.toFixed(1)}%" data-pref-range="${esc(key)}" data-unit="${esc(unit)}"${zeroLabel ? ` data-zero-label="${esc(zeroLabel)}"` : ''}>
        </label>`;
    }

    selectHeatDay(cell) {
      const old = this.body.querySelector('[data-heat-day][aria-pressed=true]');
      if (old) { old.tabIndex = -1; old.setAttribute('aria-pressed', 'false'); }
      this.heatDate = cell.dataset.heatDay;
      cell.setAttribute('aria-pressed', 'true');
      cell.tabIndex = 0;
      this.body.querySelector('[data-heat-detail]').textContent = cell.title;
      cell.focus({ preventScroll: true });
      cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    renderYear(rows, prefs, billable) {
      const open = Boolean(this.yearOpen);
      const head = `<section class="pm-card pm-cycles-card pm-year" data-open="${open}">
        <button type="button" class="pm-cycles-head" data-toggle-year aria-expanded="${open}">
          <span class="pm-cycles-hl">${ic('clock', 12)}<b>近一年活动热力图</b></span>
          <span class="pm-cycles-hr">${open ? '收起' : '展开'}${ic('chevronDown', 12)}</span>
        </button>`;
      if (!open) return head + '</section>';
      const { fmtTok, fmtCost } = window.__CodexPulseOptics;
      // Use a UTC index for civil dates. Day lengths can change across DST boundaries.
      const dates = new Map();
      for (const r of Array.isArray(rows) ? rows.slice(-365) : []) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(r?.date)) continue;
        const time = Date.parse(r.date);
        if (Number.isFinite(time) && new Date(time).toISOString().startsWith(r.date)) dates.set(time / 86400000, r);
      }
      if (!dates.size) return head + '<div class="pm-sub-note">暂无本地历史记录。</div></section>';
      const end = Math.max(...dates.keys());
      const days = [...dates.keys()].filter(d => d > end - 365).sort((a, b) => a - b);
      const start = days[0];
      const monday = start - (start + 3) % 7;
      const amount = r => Math.max(0, Number(billable ? r.billableTokens : r.tokens) || 0);
      const peak = Math.max(...days.map(d => amount(dates.get(d))));
      const selected = days.find(d => dates.get(d).date === this.heatDate) ?? end;
      const basis = billable ? '不含缓存' : '总用量';
      let detail = '', month = '', lastCol = -2, active = 0;
      const cells = days.map(d => {
        const r = dates.get(d), value = amount(r);
        if (value) active++;
        const title = esc(`${r.date} · ${basis} ${billable && r.billableTokens == null ? '—' : fmtTok(value, prefs.unit)} · ${Number(r.requests) || 0} 次请求 · 推算 ${fmtCost(Number(r.costUsd) || 0, prefs.currency)}`);
        const col = 1 + Math.floor((d - monday) / 7), row = 2 + (d - monday) % 7;
        const level = value > 0 ? Math.ceil(value * 4 / peak) : 0;
        const m = r.date.slice(5, 7);
        let label = '';
        if (m !== month && col - lastCol >= 3) {
          label = `<span aria-hidden="true" style="grid-area:1 / ${col}">${Number(m)}月</span>`;
          lastCol = col;
        }
        month = m;
        if (d === selected) detail = title;
        return label + `<button type="button" style="grid-area:${row} / ${col}" class="pm-heat-${level}" data-heat-day="${r.date}" title="${title}" aria-label="${title}" aria-pressed="${d === selected}" tabindex="${d === selected ? 0 : -1}"></button>`;
      }).join('');
      return head + `<div class="pm-sub-note">${dates.get(start).date} 至 ${dates.get(end).date} · ${active} 个活跃日</div>
        <div class="pm-heat-wrap">
          <div class="pm-heat-week" aria-hidden="true"><span>一</span><span>三</span><span>五</span><span>日</span></div>
          <div class="pm-heat-scroll"><div class="pm-heat-grid" role="group" aria-label="按日查看，左右切换周，上下切换天">${cells}</div></div>
        </div>
        <div class="pm-heat-caption">
          <span><button type="button" class="pm-mini-act" data-heat-page="-1">较早</button>
          <button type="button" class="pm-mini-act" data-heat-page="1">较近</button></span><span>少 ${[0,1,2,3,4].map(i => `<i class="pm-heat-${i}"></i>`).join('')} 多</span></div>
        <div class="pm-sub-note">点击日期查看详情。方向键左右换周，上下换天。</div>
        <div class="pm-bar-readout" role="status" data-heat-detail>${detail}</div>
        </section>`;
    }

    renderPulse() {
      const { fmtTok, fmtCost, fmtReset, describeWindowMeta } = window.__CodexPulseOptics;
      const prefs = this.getPrefs();
      const tel = this.telemetry || {};
      const t = tel.today || {};
      const s = tel.session || {};
      const q = tel.quota || {};
      const sa = tel.uiContext?.subagents || tel.subagents || null;
      const hourly = tel.trend?.hourly24 || Array.from({ length: 24 }, (_, hour) => ({ hour, tokens: 0, requests: 0, costUsd: 0, level: 0 }));
      const peakHour = Number.isInteger(tel.trend?.peakHour) && tel.trend.peakHour >= 0 ? tel.trend.peakHour : -1;
      const selH = this.selectedHour >= 0 && this.selectedHour < 24 ? this.selectedHour : (peakHour >= 0 ? peakHour : new Date().getHours());
      const curH = hourly[selH] || { hour: selH, tokens: 0, requests: 0, costUsd: 0 };
      const useBillable = prefs.tokenBasis === 'billable';
      const isCurScope = prefs.scope !== 'all';
      const kpiTokVal = isCurScope
        ? (useBillable ? (s.billableTokens ?? s.totalTokens ?? 0) : (s.totalTokens || 0))
        : (useBillable ? (t.billable ?? Math.max(0, (t.total || 0) - (t.cached || 0))) : (t.total || 0));
      const kpiTokLbl = isCurScope
        ? (s.isSubagent ? `子代理用量` : `本会话用量`)
        : '今日全局用量';
      const sessCachePct = Number(s.sessionCacheRate ?? s.cacheHitRate ?? 0);
      const cacheDetail = s.subagentCount > 0
        ? `主 ${Number(s.mainCacheRate ?? sessCachePct).toFixed(0)}% / 子 ${Number(s.subagentCacheRate ?? 0).toFixed(0)}%`
        : (s.latestCacheRate != null && Math.round(s.latestCacheRate) !== Math.round(sessCachePct) ? `最新 ${Number(s.latestCacheRate).toFixed(0)}%` : '');
      const kpiTokSub = isCurScope
        ? `${s.requests || 0} 次请求 · 缓存 ${s.isNewChat ? '—' : sessCachePct.toFixed(0) + '%'}${cacheDetail ? ` (${cacheDetail})` : ''}`
        : `${t.requests || 0} 次请求 · ${tel.sessionCount || 0} 主会话${tel.subagentTotalCount ? ` / ${tel.subagentTotalCount} 子代理` : ''}`;
      const kpiCostVal = isCurScope ? (s.costUsd || 0) : (t.costUsd || 0);
      const kpiCostLbl = isCurScope ? (s.isSubagent ? '子代理估算费用' : '本会话估算费用') : '今日估算费用';
      const kpiCostSub = isCurScope
        ? (s.subagentCount > 0
            ? `主 ${fmtCost(s.mainCostUsd || 0, prefs.currency)} + ${s.subagentCount} 子代理 ${fmtCost(s.subagentCostUsd || 0, prefs.currency)}`
            : `缓存约省 ${fmtCost(s.cacheSavedUsd || 0, prefs.currency)}`)
        : `缓存约省 ${fmtCost(t.cacheSavedUsd || 0, prefs.currency)}`;
      const hourlyTok = h => useBillable ? (h.billableTokens ?? h.tokens ?? 0) : (h.tokens || 0);
      const maxH = Math.max(1, ...hourly.map(h => hourlyTok(h)));
      const projects = (tel.projects || []).slice(0, 6);
      const models = (tel.models || []).slice(0, 6);
      const cycles = Array.isArray(tel.trend?.weeklyCycles) && tel.trend.weeklyCycles.length ? tel.trend.weeklyCycles : [];
      const maxCycleCost = Math.max(0.01, ...cycles.map(c => Number(c.costUsd || 0)));
      const selCycleIdx = cycles.length ? Math.max(0, Math.min(cycles.length - 1, this.selectedCycleIdx)) : 0;
      const curCycle = cycles[selCycleIdx] || null;

      const qWins = (Array.isArray(q.windows) ? q.windows : []).filter(w => !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > Date.now()));
      const w5 = qWins.find(w => w.minutes && w.minutes <= 360) || null;
      const ww = qWins.find(w => w.minutes && w.minutes > 360) || null;
      const priWin = ww || w5 || qWins[0] || null;
      const priMeta = priWin ? (describeWindowMeta ? describeWindowMeta(priWin) : { label: '周额度', fullLabel: '7 天周限额池', shortTag: '周' }) : null;
      const r5 = w5 ? clamp(100 - w5.usedPercent) : null;
      const rw = ww ? clamp(100 - ww.usedPercent) : null;
      const fmtRemPrefix = window.__CodexPulseOptics?.fmtRemPrefix || (x => (x && !String(x).startsWith('即将') ? `剩 ${x}` : String(x || '')));
      const actions = tel.tools?.byAction;
      const failedActions = actions
        ? actions.filter(t => t.errors > 0).sort((a, b) => b.errors - a.errors).slice(0, 5)
        : tel.tools?.hotspots?.errors || [];
      const slowActions = actions
        ? actions.filter(t => t.avgMs > 0).sort((a, b) => b.avgMs - a.avgMs).slice(0, 5)
        : tel.tools?.hotspots?.slow || [];
      const actionName = t => esc(actions ? t.name : shortToolName(t.name));
      const actionTip = t => esc(t.names?.join('、') || t.name);
      const fmtMD = ts => {
        if (!Number.isFinite(ts)) return '';
        const d = new Date(ts);
        return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
      };
      const sub = ['live', 'trends', 'community'].includes(this.subNav.pulse) ? this.subNav.pulse : 'live';

      const upgradeBannerHtml = this.upgradeAlert ? `
        <div class="pm-upgrade-banner" data-upgrade-alert="true">
          <div class="pm-ub-main">
            ${ic('alert', 13)}
            <span><b>Codex v${esc(this.upgradeAlert.version)} 部分界面未识别</b>（${this.upgradeAlert.okCount}/${this.upgradeAlert.totalCount} 正常${this.upgradeAlert.missing ? ` · 缺失 ${esc(this.upgradeAlert.missing)}` : ''}）</span>
          </div>
          <div class="pm-ub-acts">
            <button type="button" class="pm-mini-act" data-copy-diag>${ic('clipboard', 11)}<span>复制诊断</span></button>
            <button type="button" class="pm-mini-act" data-dismiss-upgrade-alert aria-label="关闭">${ic('x', 11)}</button>
          </div>
        </div>` : '';

      const lockedSubBannerHtml = (s.isSubagent && tel.lockedThreadId && tel.lockedThreadId === s.threadId) ? `
        <div class="pm-lock-banner" data-sub-lock-banner="true">
          <span>${ic('lock', 12)}<b>正在查看子代理统计 </b>${esc(s.agentNickname || s.title)}${s.parentTitle ? `（属 ${esc(s.parentTitle)}）` : ''}</span>
          <button type="button" class="pm-mini-act" title="固定后仅在星台概览的已固定区域显示该会话统计。" data-lock-session="">${ic('unlock', 11)}<span>回到主会话</span></button>
        </div>` : '';

      const rc = q.resetCredits;
      const rcFirst = rc?.credits?.[0] || null;
      const resetCreditBannerHtml = (rc && rc.availableCount > 0) ? `
        <div class="pm-qcredit-banner" data-pm-reset-credit="1">
          <span class="pv-qc-l">${ic('ticket', 12)}<b>官方可用重置卡 ×${rc.availableCount}</b><em>${esc(rcFirst?.title || 'Full reset')}</em></span>
          <span class="pv-qc-r">${rcFirst?.expiresAt ? `有效期至 ${fmtMD(rcFirst.expiresAt)}` : '随时可用'}</span>
        </div>` : '';

      const extraPools = Array.isArray(q.extraPools) ? q.extraPools.filter(ep => ep?.windows?.length) : [];
      const extraPoolsHtml = extraPools.length ? `
        <div class="pv-qextra">
          ${extraPools.flatMap(ep => ep.windows.map(ew => {
            const erem = clamp(100 - ew.usedPercent);
            const em = describeWindowMeta ? describeWindowMeta(ew) : { shortTag: '池' };
            return `<div class="pv-qextra-row"><span>${esc(ep.limitName || ep.limitId)} · ${esc(em.shortTag)}</span><b>剩余 ${erem.toFixed(0)}%${ew.resetsAt ? ` · ${fmtReset(ew.resetsAt)}` : ''}</b></div>`;
          })).join('')}
        </div>` : '';

      const subagentsCardHtml = (() => {
        const total = Number(sa?.totalCount || 0);
        if (total <= 0) {
          return `
        <section class="pm-card pm-sub-card" data-subagent-card="true" data-empty="true">
          <div class="pm-sub-head">
            <span class="pm-sub-hl">${ic('network', 13)}<h3>子代理任务</h3></span>
            <span class="pm-pill-tag">当前会话 0 代理</span>
          </div>
        </section>`;
        }
        const liveCnt = (sa.runningCount || 0) + (sa.waitingCount || 0);
        const errCnt = sa.errorCount || 0;
        const doneCnt = sa.doneCount || 0;
        const itemsAll = Array.isArray(sa.items) ? sa.items : [];
        const errFilterItems = itemsAll.filter(x => x.status === 'error' || (x.status !== 'stopped' && x.errorCalls > 0));
        const filterKey = ['all', 'running', 'error', 'cost'].includes(this.subagentFilter) ? this.subagentFilter : 'all';
        let list = itemsAll.slice();
        if (filterKey === 'running') list = list.filter(x => x.status === 'running' || x.status === 'waiting');
        else if (filterKey === 'error') list = errFilterItems;
        else if (filterKey === 'cost') list.sort((a, b) => (b.costUsd || 0) - (a.costUsd || 0));
        const combCostRaw = (sa.mainCostUsd || 0) + (sa.totalCostUsd || 0);
        const combTokRaw = (sa.mainTokens || 0) + (sa.totalTokens || 0);
        const mainPct = combCostRaw > 0.0001
          ? Math.round(((sa.mainCostUsd || 0) / combCostRaw) * 100)
          : (combTokRaw > 0 ? Math.round(((sa.mainTokens || 0) / combTokRaw) * 100) : 50);
        const subPct = Math.max(0, 100 - mainPct);
        const stLabel = it => it.status === 'running'
          ? (activeAction(it) || '运行中')
          : it.status === 'waiting' ? '待确认'
          : it.status === 'error' ? '失败'
          : it.status === 'stopped' ? '已停止'
          : it.status === 'completed' ? '刚完成'
          : '已结束';
        const fmtDur = ms => !Number.isFinite(ms) || ms <= 0 ? '—' : (ms >= 60000 ? `${Math.floor(ms / 60000)}m${Math.round((ms % 60000) / 1000)}s` : `${(ms / 1000).toFixed(1)}s`);
        return `
        <section class="pm-card pm-sub-card" data-subagent-card="true" data-open="${Boolean(this.subagentsCardOpen)}">
          <div class="pm-sub-head">
            <span class="pm-sub-hl">${ic('network', 13)}<h3>子代理任务</h3><span class="pm-pill-tag">${liveCnt > 0 ? `${liveCnt} 运行中 / 共 ${total}` : `共 ${total} 代理`}</span></span>
            <button type="button" class="pm-mini-act" data-toggle-sub-card aria-expanded="${Boolean(this.subagentsCardOpen)}"><span>${this.subagentsCardOpen ? '收起' : '展开'}</span>${ic('chevronDown', 11)}</button>
          </div>
          <div class="pm-sub-ribbon">
            ${this.subagentsCardOpen ? `
            <div class="pm-sub-stats">
              <div class="pm-sub-pills">
                ${liveCnt > 0 ? `<span class="pm-sub-stat is-run"><i></i>运行 ${liveCnt}</span>` : ''}
                ${errCnt > 0 ? `<span class="pm-sub-stat is-err"><i></i>异常 ${errCnt}</span>` : ''}
                <span class="pm-sub-stat is-done"><i></i>完工 ${doneCnt}</span>
              </div>
              <span>合计 <b>${fmtCost(sa.totalCostUsd || 0, prefs.currency)}</b></span>
            </div>` : ''}
            <div class="pm-sub-split">
              <div class="pm-sub-split-lbl">
                <span>主线程 <b>${fmtCost(sa.mainCostUsd || 0, prefs.currency)}</b> (${mainPct}%)</span>
                <span>子代理 <b>${fmtCost(sa.totalCostUsd || 0, prefs.currency)}</b> (${subPct}%)</span>
              </div>
              <div class="pm-sub-split-bar"><i class="is-main" style="width:${mainPct}%"></i><i class="is-subs" style="width:${subPct}%"></i></div>
            </div>
          </div>
          ${this.subagentsCardOpen ? `
            <div class="pm-sub-filters">
              <div class="pm-sub-fbar" role="group" aria-label="子代理筛选">
                <button type="button" class="pm-sub-fbtn" data-sub-filter="all" aria-pressed="${filterKey === 'all'}">全部 ${total}</button>
                <button type="button" class="pm-sub-fbtn" data-sub-filter="running" aria-pressed="${filterKey === 'running'}">运行中 ${liveCnt}</button>
                <button type="button" class="pm-sub-fbtn" data-sub-filter="error" aria-pressed="${filterKey === 'error'}">有异常 ${errFilterItems.length}</button>
                <button type="button" class="pm-sub-fbtn" data-sub-filter="cost" aria-pressed="${filterKey === 'cost'}">花费排行</button>
              </div>
            </div>
            ${list.length ? `
              <div class="pm-sub-tree">
                ${list.slice(0, 36).map(it => {
                  const isExp = Boolean(it.threadId && this.expandedSubagentId === it.threadId);
                  const isLocked = Boolean(it.threadId && tel.lockedThreadId && tel.lockedThreadId === it.threadId);
                  const tokShown = useBillable ? (it.billableTokens || 0) : (it.tokens || 0);
                  return `
                  <div class="pm-sub-node" data-sub-node="${esc(it.threadId || '')}" data-st="${esc(it.status || 'idle')}" data-locked="${isLocked}">
                    <button type="button" class="pm-sub-btn" data-sub-toggle="${esc(it.threadId || '')}" aria-expanded="${isExp}">
                      <div class="pm-sub-top">
                        <span class="pm-sub-id">
                          <i class="prd-sub-dot" data-st="${esc(it.status || 'idle')}"></i>
                          <b>${esc(it.taskGoal || it.nickname)}</b>
                          ${it.taskGoal ? `<code class="pm-sub-path">${esc(it.nickname)}</code>` : (it.shortPath && it.shortPath !== it.nickname ? `<code class="pm-sub-path">${esc(it.shortPath)}</code>` : '')}
                        </span>
                        <span class="pm-sub-tag" data-st="${esc(it.status || 'idle')}">${esc(stLabel(it))}</span>
                      </div>
                      <div class="pm-sub-bot">
                        <span class="pm-sub-metrics">${esc(it.model || 'Codex')} · ${it.toolCalls || 0} 次调用${it.errorCalls ? ` · 失败 ${it.errorCalls} 次` : ''} · ${fmtTok(tokShown, prefs.unit)}</span>
                        <span class="pm-sub-ctx">
                          <span class="pm-sub-ctxbar" title="上下文 ${Math.round(it.contextPercent || 0)}%"><i style="width:${clamp(it.contextPercent || 0, 4, 100)}%"></i></span>
                          <span class="pm-sub-costval">${fmtCost(it.costUsd || 0, prefs.currency)}</span>
                        </span>
                      </div>
                    </button>
                    ${isExp ? `
                      <div class="pm-sub-detail">
                        ${(it.status === 'error' && it.failureDetail && (it.failureDetail.step || it.failureDetail.reason)) ? `<div class="pm-sub-note">${esc([it.failureDetail.step, it.failureDetail.reason].filter(Boolean).join(' · '))}</div>` : ''}
                        <div class="pm-sub-dkv">
                          <div><span>总用量 / 扣除缓存后</span><b>${fmtTok(it.tokens || 0, prefs.unit)} / ${fmtTok(it.billableTokens || 0, prefs.unit)}</b></div>
                          <div><span>缓存 / 已省</span><b>${Math.round(it.cacheHitRate || 0)}% · ${fmtCost(it.cacheSavedUsd || 0, prefs.currency)}</b></div>
                          <div><span>上下文 / 用时</span><b>${Math.round(it.contextPercent || 0)}% · ${fmtDur(it.durationMs)}</b></div>
                        </div>
                        ${(it.recentTools || []).length ? `
                          <div class="pm-sub-dtools">
                            ${it.recentTools.map(rt => `<div class="pm-sub-dtool" title="${esc(rt.name)}"><span><i data-ok="${rt.ok !== false}"></i>${esc(rt.label || shortToolName(rt.name))}</span><small>${toolDuration(rt.durationMs)}</small></div>`).join('')}
                          </div>` : ''}
                        <div class="pm-sub-dacts">
                          <code>${esc(it.agentPath || it.threadId?.slice(0, 12) || '')}</code>
                          ${it.threadId ? `<button type="button" class="pm-mini-act" title="固定后仅在星台概览的已固定区域显示该会话统计。" data-lock-session="${isLocked ? '' : esc(it.threadId)}">${ic(isLocked ? 'unlock' : 'lock', 11)}<span>${isLocked ? '取消锁定' : '固定此子代理的统计数据'}</span></button>` : ''}
                        </div>
                      </div>` : ''}
                  </div>`;
                }).join('')}
                ${list.length > 36 ? `<small class="pm-sub-note" style="text-align:center">已展示前 36 / ${list.length} 个子代理</small>` : ''}
              </div>` : '<p class="pm-empty">当前筛选条件下暂无匹配的子代理。</p>'}
          ` : ''}
        </section>`;
      })();

      const up = tel.host?.updates;
      const updateCard = up ? `<section class="pm-card" data-update-card>
        <div class="pm-card-head"><h3>Pulse ${esc(up.tag || '更新')}</h3>
          <div class="pm-head-acts">
            <button class="pm-mini-act" data-update="check" ${up.busy?'disabled':''}>检查更新</button>
            ${up.tag?`<button class="pm-mini-act" data-update="install" ${up.busy?'disabled':''}>${ic('download',12)} 一键升级</button>`:''}
          </div>
        </div>
        ${up.notes?`<p style="white-space:pre-line;overflow-wrap:anywhere">${esc(up.notes)}</p>`:''}
        ${up.message?`<small role="status">${esc(up.message)}</small>`:''}
        <label class="pm-srow"><span>每天自动检查一次 GitHub 更新</span><input type="checkbox" role="switch" data-up-auto ${up.auto?'checked':''} ${up.busy?'disabled':''}></label>
      </section>` : '';
      const liveHtml = `
        ${upgradeBannerHtml}
        ${tel.lockedThreadId ? `<section class="pm-card" data-fixed-stats>
          <div class="pm-card-head"><h3>${ic('lock',12)}已固定 · ${esc(tel.fixedStats?.title || '统计会话')}</h3>
          <button type="button" class="pm-mini-act" data-lock-session="">取消锁定</button></div>
          ${tel.fixedStats ? `<div class="pm-sub-note">用量 ${fmtTok(tel.fixedStats.totalTokens || 0, prefs.unit)} · 费用 ${fmtCost(tel.fixedStats.costUsd || 0, prefs.currency)} · 上下文 ${Math.round(tel.fixedStats.contextPercent || 0)}% · 缓存 ${Math.round(tel.fixedStats.sessionCacheRate || 0)}% · ${tel.fixedStats.speed > 0 ? tel.fixedStats.speed.toFixed(1) + ' tok/s' : '—'}</div>` : '等待统计同步'}
        </section>` : lockedSubBannerHtml}
        <div class="pm-basis-bar">
          <span class="pm-basis-lbl">${isCurScope ? '当前会话' : '今日全部会话'} · ${useBillable ? '不含缓存用量' : '含缓存用量'}</span>
          <div class="pm-mini-seg pm-basis-seg" role="group" aria-label="Token 统计口径">
            <button type="button" data-basis-pick="total" aria-pressed="${!useBillable}">含缓存</button>
            <button type="button" data-basis-pick="billable" aria-pressed="${useBillable}">不含缓存</button>
          </div>
        </div>
        <div class="pm-kpi-grid pm-kpi-2">
          <div class="pm-kpi"><span title="用量按 Token 统计，K 表示千，M 表示百万">${esc(kpiTokLbl)}</span><strong>${fmtTok(kpiTokVal, prefs.unit)}</strong><small>${esc(kpiTokSub)}</small></div>
          <div class="pm-kpi"><span title="按模型参考价格估算，实际费用请以账单为准">${esc(kpiCostLbl)}</span><strong>${fmtCost(kpiCostVal, prefs.currency)}</strong><small>${esc(kpiCostSub)}</small></div>
          <div class="pm-kpi"><span title="Token 是模型处理文字的单位，一个 Token 不一定等于一个字">生成速度</span><strong>${s.speed > 0 ? s.speed.toFixed(1) : '—'} <small>Token/秒</small></strong><small>首字等待 ${toolDuration(s.firstTokenMs)} · 上下文 ${(s.contextPercent || 0).toFixed(0)}%</small></div>
          <div class="pm-kpi${prefs.quotaWarnPct > 0 && rw != null && rw <= prefs.quotaWarnPct ? ' pm-kpi-warn' : ''}">
            <span>${esc(priMeta ? `${priMeta.label}余量` : '配额余量')}</span>
            <strong>${rw != null ? rw.toFixed(0) + '%' : (r5 != null ? r5.toFixed(0) + '%' : '—')}</strong>
            <small>${priWin?.etaText ? esc(priWin.etaText) : (priWin && q.plan ? esc(String(q.plan).toUpperCase()) + ' 同步正常' : '待同步')}</small>
          </div>
        </div>

        ${subagentsCardHtml}

        ${(() => {
          const statusLabel = st => st === 'sampling' ? '采样中' : (st === 'depleting' ? '提前见底' : (st === 'tight' ? '偏紧' : (st === 'steady' ? '平稳' : '充裕')));
          return `
        <section class="pm-card" data-reset-pred-card="true">
          <div class="pm-card-head">
            <h3>官方配额与重置预测</h3>
            <div class="pm-head-acts">
              <button type="button" class="pm-mini-act" data-open-community>${ic('sparkles', 11)}<span>社区重置预测</span>${ic('chevronRight', 11)}</button>
              <button type="button" class="pm-mini-act" data-mrefresh title="刷新官方实时配额">${ic('refresh', 11)}<span>刷新</span></button>
            </div>
          </div>
          <div class="pm-quota-stack">
            ${tel.quotaError ? `<p role="status" class="pm-empty">${esc(window.__CodexPulseOptics.quotaNotice(tel.quotaError, qWins.length, tel.quota?.source))}</p>` : ''}
            ${resetCreditBannerHtml}
            ${qWins.length ? `<div class="pm-qpred-list">${qWins.map(w => {
              const meta = describeWindowMeta ? describeWindowMeta(w) : { fullLabel: w.label || '配额窗口', isShort: w.minutes && w.minutes <= 360 };
              const rem = clamp(100 - w.usedPercent);
              const isLow = !meta.isShort && prefs.quotaWarnPct > 0 && rem <= prefs.quotaWarnPct;
              const p = resolveResetPred(w);
              const st = p?.status || (isLow ? 'tight' : 'steady');
              const resetLine = p
                ? `${p.resetClock} 重置 · ${fmtRemPrefix(p.countdown)}`
                : (w.resetsAt && fmtReset(w.resetsAt) ? fmtReset(w.resetsAt) : '');
              const rateLine = p?.status === 'sampling'
                ? (w.usedPercent > 0
                  ? `本周期已用 <b>${Math.round(w.usedPercent)}%</b> · 建议 <b>${p.safeRate}${p.unitLabel}</b>`
                  : `建议用量 <b>${p.safeRate}${p.unitLabel}</b>`)
                : (p && p.burnRate > 0
                  ? `当前 <b>${p.burnRate}${p.unitLabel}</b> · 建议 <b>${p.safeRate}${p.unitLabel}</b>`
                  : (!meta.isShort && Number.isFinite(w.pacePercent)
                    ? `按时间应剩 ${w.pacePercent.toFixed(0)}% · ${w.paceDelta >= 0 ? `结余 +${w.paceDelta.toFixed(1)}%` : `多用 ${Math.abs(w.paceDelta).toFixed(1)}%`}`
                    : (p ? `建议用量 <b>${p.safeRate}${p.unitLabel}</b>` : '')));
              const insight = (!meta.isShort && w.depleteLabel)
                ? `${w.depleteLabel}${p?.advice ? ` · ${p.advice}` : ''}`
                : (p?.headline ? `${p.headline}${p.status === 'depleting' || p.status === 'tight' ? ` · ${p.advice}` : ''}` : '');
              return `
              <div class="pm-rpred-card" data-status="${esc(st)}">
                <div class="pm-rpred-top">
                  <span class="pm-rpred-ttl">${!meta.isShort && q.plan ? `<em>${esc(String(q.plan).toUpperCase())}</em>` : ''}${esc(meta.fullLabel)}${isLow ? `<em class="pm-qwarn-tag">${ic('alert', 10)}低于 ${prefs.quotaWarnPct}%</em>` : ''}</span>
                  <span class="pm-rpred-tr">
                    ${p ? `<em class="pm-rpred-badge" data-status="${esc(st)}">${statusLabel(st)}</em>` : ''}
                    <strong class="pm-rpred-rem">${rem.toFixed(0)}%</strong>
                  </span>
                </div>
                <div class="pm-qtrack">
                  <i style="width:${rem}%;background:${isLow || st === 'depleting' ? '#d97706' : (meta.isShort ? 'color-mix(in srgb,var(--fg) 46%,transparent)' : 'var(--fg)')}"></i>
                  ${!meta.isShort && Number.isFinite(w.pacePercent) ? `<em style="left:${clamp(w.pacePercent)}%" title="匀速水位 ${w.pacePercent.toFixed(0)}%"></em>` : ''}
                </div>
                <div class="pm-rpred-meta">
                  <span>${esc(resetLine)}</span>
                  <span>${rateLine}</span>
                </div>
                ${insight ? `<div class="pm-rpred-verdict">${esc(insight)}</div>` : ''}
              </div>`;
            }).join('')}</div>` : tel.quotaError ? '' : '<p class="pm-empty">当前暂无有效限额窗口（待同步），点击「刷新」拉取官方实时限额池。</p>'}
            ${extraPoolsHtml}
            <div class="pm-qwarn-row">
              <span>剩余额度低于此值时提醒</span>
              <div class="pm-mini-seg">
                ${[[0, '关'], [20, '≤20%'], [15, '≤15%'], [10, '≤10%']].map(([v, lbl]) => `<button type="button" data-qwarn-pick="${v}" aria-pressed="${(prefs.quotaWarnPct ?? 20) === v}">${lbl}</button>`).join('')}
              </div>
            </div>
            <label class="pm-srow"><span>仅在任务完成或手动刷新时更新额度</span><input type="checkbox" role="switch" data-pref-bool="passiveQuotaOnly" ${prefs.passiveQuotaOnly ? 'checked' : ''}></label>
          </div>
        </section>`;
        })()}

        ${(() => {
          const hLevel = s.contextHealth?.status || ((tel.tools?.errorCalls || 0) > 0 ? 'warning' : 'healthy');
          const needsCompact = s.contextPercent >= 65 || (s.contextHealth?.peakJump?.deltaTokens || 0) >= 35000;
          const summaryTxt = s.contextHealth?.advice || `缓存命中 ${(s.cacheHitRate || 0).toFixed(0)}%${(tel.tools?.errorCalls || 0) > 0 ? ` · 工具异常 ${tel.tools.errorCalls} 次` : ' · 状态平稳'}`;
          const rawTurns = Array.isArray(s.completedTurns) && s.completedTurns.length
            ? s.completedTurns
            : (Array.isArray(s.turnHistory) ? s.turnHistory : []);
          const turns10 = rawTurns.slice(-10);
          const dropCount = turns10.reduce((acc, cur, idx) => {
            if (idx === 0) return acc;
            const prev = turns10[idx - 1];
            return acc + (Number(prev?.cacheRate || 0) >= 70 && Number(cur?.cacheRate || 0) < 45 && Number(cur?.tokens || 0) >= 15000 && !cur?.compacted ? 1 : 0);
          }, 0);
          const maxTok = Math.max(1, ...turns10.map(x => Number(x.tokens || 0)));
          const baseIdx = Math.max(0, rawTurns.length - turns10.length);
          return `
        <section class="pm-card pm-health-card" data-compute-health-card="true" data-open="${Boolean(this.healthCardOpen)}" data-level="${esc(hLevel)}">
          <div class="pm-health-top">
            <button type="button" class="pm-health-toggle" data-toggle-health-card aria-expanded="${Boolean(this.healthCardOpen)}">
              <i class="pm-health-dot" data-level="${esc(hLevel)}"></i>
              <div class="pm-health-sum">
                <b>上下文与工具调用</b>
                <small>${esc(summaryTxt)}</small>
              </div>
            </button>
            <div class="pm-head-acts">
              ${needsCompact ? `<button type="button" class="pm-mini-act" data-quick-compact>${ic('compress', 11)}<span>/compact</span></button>` : ''}
              <button type="button" class="pm-mini-act pm-health-chev" data-toggle-health-card aria-expanded="${Boolean(this.healthCardOpen)}"><span>${this.healthCardOpen ? '收起' : '展开'}</span>${ic('chevronDown', 11)}</button>
            </div>
          </div>
          ${this.healthCardOpen ? `
            <div class="pm-health-bar" data-level="${esc(s.contextHealth?.status || 'healthy')}">
              <span>${ic('pulse', 12)}<b>上下文诊断：</b>${esc(s.contextHealth?.advice || `缓存命中 ${(s.cacheHitRate || 0).toFixed(0)}%`)}</span>
              ${s.contextHealth?.avgGrowthPerTurn > 0 ? `<small>均增 +${fmtTok(s.contextHealth.avgGrowthPerTurn, prefs.unit)}/轮</small>` : ''}
            </div>
            <div class="pm-hotspot-grid">
              <div class="pm-hotspot-col">
                <span class="pm-sub-lbl">近期失败操作</span>
                ${failedActions.length
                  ? failedActions.map(e => `<div class="pm-hrow is-err" title="${actionTip(e)} · 共 ${Number(e.count)} 次"><b>${actionName(e)}</b><span>失败 ${Number(e.errors)} 次 · ${Math.round(e.errors * 1000 / e.count) / 10}%</span></div>`).join('')
                  : '<div class="pm-hrow is-ok">近期工具调用无异常</div>'}
              </div>
              <div class="pm-hotspot-col">
                <span class="pm-sub-lbl">平均耗时最长的操作</span>
                ${slowActions.length
                  ? slowActions.map(st => `<div class="pm-hrow" title="${actionTip(st)} · 共 ${Number(st.count)} 次"><b>${actionName(st)}</b><span>${toolDuration(st.avgMs)}</span></div>`).join('')
                  : '<div class="pm-hrow is-ok">暂无耗时样本</div>'}
              </div>
            </div>
            <div class="pm-ta-wrap" data-turn-audit-wrap data-open="${Boolean(this.turnAuditExpanded)}">
              <button type="button" class="pm-cycles-head pm-ta-head" data-toggle-turn-audit aria-expanded="${Boolean(this.turnAuditExpanded)}">
                <span class="pm-cycles-hl">${ic('layers', 12)}<b>每轮用量与缓存命中率</b><em>${turns10.length ? `近 ${turns10.length} 轮${dropCount ? ` · ${dropCount} 次缓存命中率下降` : ''}` : '暂无已完成的回复'}</em></span>
                <span class="pm-cycles-hr"><span>${this.turnAuditExpanded ? '收起' : '展开'}</span>${ic('chevronDown', 12)}</span>
              </button>
              ${this.turnAuditExpanded ? (turns10.length ? `
                <div class="pm-ta-legend">
                  <span><i class="is-cache"></i>缓存复用</span>
                  <span><i class="is-in"></i>未缓存输入</span>
                  <span><i class="is-out"></i>输出</span>
                </div>
                <div class="pm-ta-list">
                  ${turns10.map((tr, idx) => {
                    const total = Math.max(1, Number(tr.tokens || 0));
                    const cached = Math.max(0, Number(tr.cachedTokens || 0));
                    const billable = tr.billableTokens != null ? Math.max(0, Number(tr.billableTokens)) : Math.max(0, total - cached);
                    const outTok = Math.max(0, Number(tr.outputTokens || 0));
                    const netIn = Math.max(0, billable - outTok);
                    const rowScale = Math.max(12, Math.round((total / maxTok) * 100));
                    const pCache = Math.round((cached / total) * 100);
                    const pIn = Math.round((netIn / total) * 100);
                    const pOut = Math.max(0, 100 - pCache - pIn);
                    const prev = idx > 0 ? turns10[idx - 1] : null;
                    const isDrop = Boolean(prev && Number(prev.cacheRate || 0) >= 70 && Number(tr.cacheRate || 0) < 45 && total >= 15000 && !tr.compacted);
                    const durStr = Number.isFinite(Number(tr.durationMs)) && tr.durationMs > 0
                      ? (tr.durationMs >= 1000 ? `${(tr.durationMs / 1000).toFixed(1)}s` : `${Math.round(tr.durationMs)}ms`)
                      : '';
                    return `
                    <div class="pm-ta-row${isDrop ? ' is-drop' : ''}">
                      <div class="pm-ta-top">
                        <span class="pm-ta-idx">#${baseIdx + idx + 1}${tr.steps > 1 ? ` · ${tr.steps}步` : ''}${durStr ? ` · ${durStr}` : ''}${isDrop ? ' <em class="pm-ta-drop">缓存命中率下降</em>' : ''}</span>
                        <span class="pm-ta-meta">命中 <b>${Math.round(Number(tr.cacheRate || 0))}%</b> · ${fmtTok(useBillable ? billable : total, prefs.unit)} · <b>${fmtCost(tr.costUsd || 0, prefs.currency)}</b></span>
                      </div>
                      <div class="pm-ta-track">
                        <div class="pm-ta-fill" style="width:${rowScale}%">
                          ${pCache > 0 ? `<i class="is-cache" style="width:${pCache}%"></i>` : ''}
                          ${pIn > 0 ? `<i class="is-in" style="width:${pIn}%"></i>` : ''}
                          ${pOut > 0 ? `<i class="is-out" style="width:${pOut}%"></i>` : ''}
                        </div>
                      </div>
                    </div>`;
                  }).join('')}
                </div>` : '<p class="pm-empty">当前会话尚无已完成轮次的缓存样本。</p>') : ''}
            </div>
          ` : ''}
        </section>`;
        })()}
      `;

      const heatScroll = this.body.querySelector('.pm-heat-scroll')?.scrollLeft;
      const trendsHtml = `
        ${sub === 'trends' ? this.renderYear(tel.trend?.heatmap365, prefs, useBillable) : ''}
        ${cycles.length ? `
        <section class="pm-card pm-cycles-card" data-cycles-card="true" data-open="${Boolean(this.cyclesExpanded)}">
          <button type="button" class="pm-cycles-head" data-toggle-cycles aria-expanded="${Boolean(this.cyclesExpanded)}">
            <span class="pm-cycles-hl">${ic('clock', 12)}<b>每周用量对比</b><em>近 ${cycles.length} 周 · 按推算花费</em></span>
            <span class="pm-cycles-hr"><span>${this.cyclesExpanded ? '收起' : '展开'}</span>${ic('chevronDown', 12)}</span>
          </button>
          ${this.cyclesExpanded ? `
            <div class="pm-caliper-wrap">
              <div class="pm-caliper-grid" aria-hidden="true">
                <i style="bottom:75%"><span>75%</span></i>
                <i style="bottom:50%"><span>50%</span></i>
                <i style="bottom:25%"><span>25%</span></i>
              </div>
              <div class="pm-caliper-bars">
                ${cycles.map((c, idx) => {
                  const rawPct = c.costUsd > 0 ? Math.round((c.costUsd / maxCycleCost) * 100) : 0;
                  const pct = c.costUsd > 0 ? Math.max(5, Math.min(100, rawPct >= 5 ? rawPct : (c.costUsd >= maxCycleCost * 0.02 ? 9 : 5))) : 3;
                  const cTok = useBillable ? (c.billableTokens || 0) : (c.tokens || 0);
                  return `<button type="button" class="pm-cbar${c.isCurrent ? ' is-cur' : ''}" data-cycle-pick="${idx}" aria-pressed="${idx === selCycleIdx}" title="${esc(c.label)} (${esc(c.rangeLabel)}) · ${fmtCost(c.costUsd, prefs.currency)} · ${fmtTok(cTok, prefs.unit)}">
                    <span class="pm-cbar-cost">${c.costUsd > 0 ? fmtCost(c.costUsd, prefs.currency) : '—'}</span>
                    <div class="pm-cbar-col"><i style="height:${pct}%"></i></div>
                    <span class="pm-cbar-lbl">${esc(c.label)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            ${curCycle ? `<div class="pm-bar-readout">${esc(curCycle.label)}（${esc(curCycle.rangeLabel)}）· 推算花费 <b>${fmtCost(curCycle.costUsd, prefs.currency)}</b> · ${useBillable ? '不含缓存' : '总用量'} <b>${fmtTok(useBillable ? (curCycle.billableTokens || 0) : (curCycle.tokens || 0), prefs.unit)}</b> · ${curCycle.requests} 次请求</div>` : ''}
          ` : ''}
        </section>` : ''}

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>各时段用量</h3>
            <span class="pm-pill-tag">${peakHour >= 0 ? `巅峰 ${String(peakHour).padStart(2, '0')}:00` : '等待样本'}</span>
          </div>
          <div class="pm-hour-bars">
            ${hourly.map(h => {
              const hv = hourlyTok(h);
              const pct = hv > 0 ? Math.max(10, Math.round((hv / maxH) * 100)) : 4;
              const isPeak = h.hour === peakHour;
              return `<button type="button" class="pm-hbar${isPeak ? ' is-peak' : ''}" data-hour-pick="${h.hour}" aria-pressed="${h.hour === selH}" title="${String(h.hour).padStart(2, '0')}:00 · ${fmtTok(hv, prefs.unit)} · ${h.requests}次">
                <i style="height:${pct}%"></i>
                <span>${h.hour % 4 === 0 ? String(h.hour).padStart(2, '0') : ''}</span>
              </button>`;
            }).join('')}
          </div>
          <div class="pm-bar-readout">${String(curH.hour).padStart(2, '0')}:00–${String((curH.hour + 1) % 24).padStart(2, '0')}:00 · ${useBillable ? '不含缓存' : '总用量'} <b>${fmtTok(hourlyTok(curH), prefs.unit)}</b> · ${curH.requests} 次请求 · ${fmtCost(curH.costUsd, prefs.currency)}</div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>各项目用量</h3>
            <div class="pm-head-acts">
              <span class="pm-pill-tag">${projects.length} 个项目</span>
              <button type="button" class="pm-ghost-btn" data-export-report>${ic('download', 12)}<span>导出简报 (.md)</span></button>
            </div>
          </div>
          <div class="pm-proj-grid">
            ${projects.length ? projects.map(pr => `
              <button type="button" class="pm-proj-item" data-filter-proj="${esc(pr.name)}" title="${esc(pr.name)}">
                <div class="pm-proj-top"><strong>${ic('folder', 13)}<em>${esc(pr.name)}</em></strong><span>${pr.sessions} 会话${pr.subagents ? ` · ${pr.subagents} 子代理` : ''} · ${fmtTok(pr.tokens, prefs.unit)} · <b>${fmtCost(pr.costUsd, prefs.currency)}</b></span></div>
                <div class="pm-proj-track"><i style="width:${Math.max(4, clamp(pr.sharePercent || 0, 0, 100))}%"></i></div>
              </button>
            `).join('') : '<p class="pm-empty">尚无本地项目会话数据。</p>'}
          </div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head"><h3>主力模型速度与成本</h3><div class="pm-mini-seg"><button type="button" data-munit="m" aria-pressed="${prefs.unit === 'm'}" title="K 表示千，M 表示百万">千/百万</button><button type="button" data-munit="wan" aria-pressed="${prefs.unit === 'wan'}">万/亿</button></div></div>
          <div class="pm-table-wrap">
            <table class="pm-table">
              <thead><tr><th>模型</th><th title="按含缓存的总用量计算">用量占比</th><th title="从请求到开始输出的等待时间，优先显示中位数">首字等待</th><th title="平均速度 / 峰值速度，单位为 Token/秒">均速/峰值</th><th>命中率</th><th>估算费用</th></tr></thead>
              <tbody>
                ${models.length ? models.map(m => `
                  <tr>
                    <td><b>${esc(m.model)}</b></td>
                    <td>${(m.sharePercent || 0).toFixed(0)}%</td>
                    <td title="${m.p50TtftMs != null ? '中位数' : '平均值'}">${toolDuration(m.p50TtftMs ?? m.avgTtftMs)}</td>
                    <td>${m.avgSpeed ? `${m.avgSpeed}/${m.peakSpeed || m.avgSpeed}` : '—'}</td>
                    <td>${(m.cacheRate || 0).toFixed(0)}%</td>
                    <td>${fmtCost(m.costUsd, prefs.currency)}</td>
                  </tr>
                `).join('') : '<tr><td colspan="6" class="pm-empty">暂无模型记录</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>
      `;

      const communityHtml = (() => {
        const tb = tel.tiboReset && tel.tiboReset.ok ? tel.tiboReset : null;
        const fmtShortDate = ts => {
          if (!Number.isFinite(ts)) return '';
          const d = new Date(ts);
          const pad = n => String(n).padStart(2, '0');
          return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        };
        const fmtDayOnly = ts => {
          if (!Number.isFinite(ts)) return '';
          const d = new Date(ts);
          const pad = n => String(n).padStart(2, '0');
          return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        };
        const commOn = Boolean(prefs.communityForecast);
        const commSwitchHtml = `<label class="pm-srow"><span>联网获取第三方社区预测（关闭不影响官方配额）</span><input type="checkbox" role="switch" data-pref-bool="communityForecast" ${commOn ? 'checked' : ''}></label>`;
        if (!tb) {
          return `
            <section class="pm-card" data-community-pred="true">
              <div class="pm-card-head">
                <h3>社区重置预测</h3>
                ${commOn ? `<button type="button" class="pm-ghost-btn" data-refresh-tibo>${ic('refresh', 12)}<span>立即同步</span></button>` : ''}
              </div>
              ${commSwitchHtml}
              <p class="pm-empty">${commOn ? '正在由本机后台守护同步社区重置概率与 @thsottiaux 官宣记录（渲染层零外网请求）…' : '当前为纯本地离线模式，未发起外部社区预测请求。开启上方开关即可同步第三方社区重置预测。'}</p>
            </section>`;
        }
        const p24 = clamp(tb.prob24h ?? 0, 0, 100);
        const lo = clamp(tb.prob24hLow ?? p24, 0, 100);
        const hi = clamp(tb.prob24hHigh ?? p24, lo, 100);
        const acc = tb.modelAccuracy || null;
        const bandTxt = (acc?.bandHits != null && acc?.bandCounted) ? `${acc.bandHits}/${acc.bandCounted} (${Math.round((acc.bandHits / acc.bandCounted) * 100)}%)` : '—';
        return `
          <section class="pm-card" data-community-pred="true">
            <div class="pm-card-head">
              <div class="pm-tibo-title">
                ${ic('sparkles', 13)}
                <h3>社区重置预测</h3>
                <code>@thsottiaux</code>
              </div>
              <div class="pm-tibo-acts">
                <em class="pm-tibo-badge" data-level="${esc(tb.level || 'watch')}">${esc(tb.levelLabel || '观望')}</em>
                <button type="button" class="pm-mini-act" data-refresh-tibo title="刷新社区重置预测">${ic('refresh', 11)}<span>刷新</span></button>
              </div>
            </div>
            ${commSwitchHtml}
            <div class="pm-comm-hero">
              <div class="pm-comm-main">
                <span class="pm-comm-lbl">未来 24 小时全员重置概率</span>
                <div class="pm-comm-numrow">
                  <strong data-level="${esc(tb.level || 'watch')}">${tb.prob24h != null ? `${tb.prob24h.toFixed(1)}%` : '—'}</strong>
                  <span>${tb.prob24hLow != null && tb.prob24hHigh != null ? `置信区间 ${Math.round(tb.prob24hLow)}% – ${Math.round(tb.prob24hHigh)}%` : '历史概率估算'}</span>
                </div>
              </div>
              <div class="pm-comm-gauge" title="24h 概率与置信区间">
                <div class="pm-comm-band" style="left:${lo.toFixed(1)}%;width:${Math.max(2, hi - lo).toFixed(1)}%"></div>
                <div class="pm-comm-fill" data-level="${esc(tb.level || 'watch')}" style="width:${p24.toFixed(1)}%"></div>
                <i class="pm-comm-pin" data-level="${esc(tb.level || 'watch')}" style="left:${p24.toFixed(1)}%"></i>
              </div>
              <div class="pm-comm-scale"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
              <small class="pm-tibo-sum">${esc(tb.summaryZh || '')}</small>
            </div>
            <div class="pm-comm-kpis">
              <div class="pm-tibo-kpi">
                <span>未来 6 小时概率</span>
                <b>${tb.prob6h != null ? `${tb.prob6h.toFixed(1)}%` : '—'}</b>
                <small>近期预测</small>
              </div>
              <div class="pm-tibo-kpi">
                <span>距上次全员重置</span>
                <b>${tb.daysSince != null ? `${tb.daysSince} 天` : '—'}</b>
                <small>${tb.recentMeanDays != null ? `近均 ${tb.recentMeanDays} 天${tb.recentMedianDays ? ` · 中位 ${tb.recentMedianDays} 天` : ''}` : '实时计时'}</small>
              </div>
              <div class="pm-tibo-kpi">
                <span>近 30 天重置频次</span>
                <b>${tb.resetsLast30Days != null ? `${tb.resetsLast30Days} 次` : '—'}</b>
                <small>${tb.totalResets != null ? `历史累计 ${tb.totalResets} 次` : '社区归档'}</small>
              </div>
              <div class="pm-tibo-kpi">
                <span>已储备重置卡</span>
                <b>${tb.bankedCount != null ? `${tb.bankedCount} 次` : '—'}</b>
                <small>${tb.bankedLastAt ? `上次发放 ${fmtDayOnly(tb.bankedLastAt)}` : '备用补偿统计'}</small>
              </div>
            </div>
          </section>

          <section class="pm-card">
            <div class="pm-card-head">
              <h3>最近 ${(tb.recent || []).length} 次官方重置实录</h3>
              <span class="pm-pill-tag">${tb.source === 'lunarwerx' ? 'LunarWerx 实时源' : 'Codex Resets 备源'}</span>
            </div>
            ${(tb.recent || []).length ? `
              <div class="pm-tibo-list">
                ${tb.recent.slice(0, 6).map(ev => `
                  <div class="pm-tibo-row">
                    <span class="pm-tibo-dt">${esc(fmtShortDate(ev.at))}${ev.gapDays != null ? ` <i>+${ev.gapDays}d</i>` : ''}</span>
                    ${ev.url
                      ? `<a class="pm-tibo-txt" href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer" title="打开 @thsottiaux 原帖">${esc(ev.text)}</a>`
                      : `<span class="pm-tibo-txt">${esc(ev.text)}</span>`}
                  </div>
                `).join('')}
              </div>` : '<p class="pm-empty">暂无最近官宣记录。</p>'}
          </section>

          <section class="pm-card">
            <div class="pm-card-head">
              <h3>预测准确度与数据来源</h3>
              ${acc?.version ? `<span class="pm-pill-tag">${esc(acc.version)}</span>` : ''}
            </div>
            <div class="pm-comm-cal">
              <div><span>24 小时实测命中率</span><b>${acc?.observed24hPct != null ? `${acc.observed24hPct.toFixed(1)}%` : '—'}</b></div>
              <div><span>24 小时预测均值</span><b>${acc?.forecast24hPct != null ? `${acc.forecast24hPct.toFixed(1)}%` : '—'}</b></div>
              <div><span>历史区间命中</span><b>${bandTxt}</b></div>
            </div>
            <small class="pm-tibo-sum">本机后台定期更新社区数据。预测仅供参考，实际重置时间以官方为准。</small>
          </section>
        `;
      })();

      this.body.innerHTML = this.renderSubbar([['live', '实时与体检'], ['trends', '时段与项目'], ['community', '社区重置预测']], sub)
        + (sub === 'trends' ? trendsHtml : (sub === 'community' ? communityHtml : up?.tag ? updateCard + liveHtml : liveHtml + updateCard));
      const heat = this.body.querySelector('.pm-heat-scroll');
      if (heat) {
        const cur = heat.querySelector('[aria-pressed=true]');
        const buttons = heat.closest('.pm-year').querySelectorAll('[data-heat-page]');
        const step = cur.offsetWidth + 3;
        // Align the rightmost page on whole weeks, with room for the last month label.
        heat.firstElementChild.style.paddingRight = (heat.clientWidth - 16) % step + 14 + 'px';
        const sync = () => {
          buttons[0].setAttribute('aria-disabled', String(heat.scrollLeft < 1));
          buttons[1].setAttribute('aria-disabled', String(heat.scrollLeft + heat.clientWidth >= heat.scrollWidth - 1));
        };
        heat.scrollLeft = heatScroll ?? Math.round((cur.offsetLeft - heat.clientWidth / 2) / step) * step;
        heat.addEventListener('scroll', sync, { passive: true });
        sync();
      }
    }

    renderTasks() {
      const prefs = this.getPrefs();
      const prompts = this.getPrompts();
      const stats = this.telemetry?.tools || {};
      const tools = stats.byAction || stats.byName || [];
      const turns = this.getTurnCount();
      const sub = this.subNav.tasks === 'ledger' ? 'ledger' : 'actions';

      const actionsHtml = `
        <section class="pm-card">
          <div class="pm-card-head">
            <h3>高频会话操作</h3>
            <span class="pm-pill-tag">当前 ${turns} 轮</span>
          </div>
          <p class="pm-hint">搜索本地历史，复制交接摘要，或导出含书签的 Markdown 文件。</p>
          <div class="pm-act-strip">
            <button type="button" class="pm-primary-btn" data-open-history>${ic('search', 12)}<span>搜历史 (Alt+F)</span></button>
            <button type="button" class="pm-ghost-btn" data-handover-mode="copy">${ic('clipboard', 12)}<span>复制摘要</span></button>
            <button type="button" class="pm-ghost-btn" data-export-md>${ic('download', 12)}<span>导出 .md</span></button>
          </div>
          ${this.handoverNotice ? `<div class="pm-notice">${esc(this.handoverNotice)}</div>` : ''}
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>快捷提示词库 · ${prompts.length}/12</h3>
            <div class="pm-head-acts">
              <span class="pm-pill-tag">Alt+J / ;;</span>
              <button type="button" class="pm-mini-act" data-toggle-prompt-form aria-pressed="${Boolean(this.promptFormOpen)}">${ic(this.promptFormOpen ? 'x' : 'plus', 11)}<span>${this.promptFormOpen ? '收起' : '新建'}</span></button>
              <button type="button" class="pm-mini-act" data-reset-prompts aria-expanded="${this.resetPromptsPending}">重置</button>
            </div>
          </div>
          ${this.resetPromptsPending ? `
            <div class="pm-notice pm-prompt-decision" role="group" aria-label="确认重置词库">
              <span>将用 ${DEFAULT_QUICK_PROMPTS.length} 条默认提示词替换当前 ${prompts.length} 条。${this.promptFormOpen ? '未保存的编辑也会清空。' : ''}</span>
              <button type="button" class="pm-mini-act" data-cancel-reset>取消</button>
              <button type="button" class="pm-mini-act" data-confirm-reset>确认重置</button>
            </div>` : this.promptUndo.length ? `
            <div class="pm-notice pm-prompt-decision" data-undo-row>
              <span role="status">已删除「${esc(this.promptUndo.at(-1).item.label)}」</span>
              <button type="button" class="pm-mini-act" data-undo-prompt title="删除后 8 秒内可撤销">撤销</button>
            </div>` : ''}
          ${!prompts.length ? '<div class="pm-sub-note">词库为空。点击「新建」添加，或重置为默认提示词。</div>' : ''}
          <label class="pm-srow" title="主聊可直发提示词、精简命令或交接摘要。侧聊与需求追问不会自动提交。">
            <span>允许词库 Shift + Enter 直接发送</span>
            <input type="checkbox" role="switch" data-pref-bool="promptDirectSend" ${prefs.promptDirectSend ? 'checked' : ''}>
          </label>
          <div class="pm-prompt-mgr">
            ${(() => {
              const curProj = String(this.telemetry?.git?.folderName || this.telemetry?.session?.folderName || '').trim().toLowerCase();
              const ordered = prompts.map((pr, idx) => ({
                pr, idx,
                isCurProj: Boolean(pr.project && curProj && pr.project.toLowerCase() === curProj)
              })).sort((a, b) => (Number(b.isCurProj) - Number(a.isCurProj)) || (a.idx - b.idx));
              return ordered.map(({ pr, idx, isCurProj }) => `
              <div class="pm-pm-row${isCurProj ? ' is-proj-pin' : ''}${this.editingPromptId === pr.id ? ' is-editing' : ''}">
                <button type="button" class="pm-pm-run" data-run-prompt="${esc(pr.id)}" title="${esc(pr.text)}">
                  <span>${promptIconSvg(pr.icon, 13)}<b>${esc(pr.label)}</b>${pr.project ? `<em class="pm-proj-badge${isCurProj ? ' is-cur' : ''}" title="${esc(pr.project)}">${esc(pr.project)}</em>` : ''}</span>
                  <small>${esc(pr.text === '__HANDOVER__' ? '自动提炼当前多轮对话交接摘要' : pr.text.slice(0, 46))}</small>
                </button>
                <div class="pm-pm-acts">
                  <button type="button" class="pm-pm-act" data-move-prompt="${esc(pr.id)}" data-dir="-1" aria-label="上移" title="上移" ${idx === 0 ? 'disabled' : ''}>${ic('up', 11)}</button>
                  <button type="button" class="pm-pm-act" data-move-prompt="${esc(pr.id)}" data-dir="1" aria-label="下移" title="下移" ${idx === prompts.length - 1 ? 'disabled' : ''}>${ic('down', 11)}</button>
                  <button type="button" class="pm-pm-act" data-edit-prompt="${esc(pr.id)}" aria-label="编辑" title="就地编辑">${ic('edit', 11)}</button>
                  <button type="button" class="pm-pm-del" data-del-prompt="${esc(pr.id)}" aria-label="删除" title="删除">${ic('x', 12)}</button>
                </div>
              </div>
            `).join('');
            })()}
          </div>
          ${(() => {
            if (!this.promptFormOpen) return '';
            const editing = this.editingPromptId ? prompts.find(x => x.id === this.editingPromptId) : null;
            const id = this.editingPromptId || '';
            const fields = this.promptDraft?.id === id ? this.promptDraft : editing;
            const curProjName = String(this.telemetry?.git?.folderName || this.telemetry?.session?.folderName || '').trim();
            return `
            <div class="pm-add-prompt" data-editing="${esc(id)}">
              <div class="pm-grid-2">
                <input type="text" id="pm-new-plabel" placeholder="短标题（如：审查当前改动）" maxlength="18" value="${esc(fields?.label || '')}">
                <div class="pm-pproj-wrap">
                  <input type="text" id="pm-new-pproj" placeholder="可选：绑定项目名（留空全局）" maxlength="32" value="${esc(fields?.project || '')}">
                  ${curProjName ? `<button type="button" class="pm-mini-act" data-fill-cur-proj title="填入当前项目「${esc(curProjName)}」">当前</button>` : ''}
                </div>
              </div>
              <div class="pm-var-chips">
                ${['{{branch}}', '{{project}}', '{{changed_files}}', '{{diff_stat}}', '{{recent_errors}}', '{{selection}}'].map(v => `<button type="button" class="pm-var-chip" data-insert-var="${v}">${v}</button>`).join('')}
              </div>
              <textarea id="pm-new-ptext" rows="2" placeholder="最多 600 字符，点击变量插入模板">${esc(fields?.text || '')}</textarea>
              <div class="pm-btn-row">
                <button type="button" class="pm-ghost-btn" data-add-prompt>${ic(editing ? 'check' : 'plus', 12)}<span>${editing ? '保存修改' : '添加到快捷库'}</span></button>
                ${editing ? `<button type="button" class="pm-mini-act" data-cancel-prompt-edit>取消编辑</button>` : ''}
              </div>
            </div>`;
          })()}
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>${ic('queue', 13)}待发草稿队列</h3>
            <span class="pm-pill-tag">Alt+Enter 入队</span>
          </div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>任务完成后自动发送下一条（倒计时 2 秒）</span><input type="checkbox" role="switch" data-pref-bool="queueAutoSend" ${prefs.queueAutoSend ? 'checked' : ''}></label>
            <span class="pm-sub-note">默认采用安全手动点击发送；开启自动连发后，在输入框打字可随时中止倒计时。</span>
          </div>
        </section>
      `;

      const totalToolCalls = Number(stats.totalCalls || 0);
      const recentTools = (stats.recent || []).slice(0, 5);
      const rows = tools.map(tc => toolStatRow(tc, totalToolCalls, !!stats.byAction));
      const expanded = this.body?.querySelector('.pm-tool-more')?.open;
      const ledgerHtml = `
        <section class="pm-card pm-card-grow">
          <div class="pm-card-head">
            <h3>固定统计会话</h3>
            <input type="search" id="pm-sess-q" class="pm-search" placeholder="筛选项目或标题…" value="${esc(this.sessionQuery)}">
          </div>
          <div class="pm-sessions" id="pm-sessions-list"></div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>工具调用统计</h3>
            <span class="pm-pill-tag" title="按操作分类，每份会话日志最多统计最近 120 次已结束的调用">近期 ${totalToolCalls} 次${stats.errorCalls ? ` · 失败 ${Number(stats.errorCalls)} 次` : ''}</span>
          </div>
          ${tools.length ? `
            <div class="pm-tool-list">
              ${rows.slice(0, 5).join('')}
              ${rows.length > 5 ? `<details class="pm-tool-more" ${expanded ? 'open' : ''}>
                <summary>其他 ${rows.length - 5} 类操作</summary>
                <div class="pm-tool-list">${rows.slice(5).join('')}</div>
              </details>` : ''}
            </div>
          ` : totalToolCalls ? '<p class="pm-empty">正在加载操作分类…</p>' : '<p class="pm-empty">尚无工具调用记录。</p>'}
          ${recentTools.length ? `
            <div class="pm-tool-recent">
              <div class="pm-tool-rhead"><span>最近操作 · 最新在前</span><span>单次耗时</span></div>
              ${recentTools.map(rt => {
                const isErr = Boolean(rt.isError || rt.status === 'error' || rt.ok === false);
                const label = rt.label || shortToolName(rt.name || rt.tool);
                return `<div class="pm-tool-ritem" title="${esc(label)} · ${esc(rt.name || rt.tool)} · ${isErr ? '失败' : '成功'}"><i class="pm-tool-rdot" data-err="${isErr}"></i><span class="pm-tool-rname">${esc(label)}</span>${isErr ? '<span class="pm-tool-err">失败</span>' : ''}<span class="pm-tool-rdur">${toolDuration(rt.durationMs)}</span></div>`;
              }).join('')}
            </div>
          ` : ''}
        </section>
      `;

      this.body.innerHTML = this.renderSubbar([['actions', '动作与词库'], ['ledger', '会话与工具']], sub) + (sub === 'ledger' ? ledgerHtml : actionsHtml);
      if (sub === 'ledger') this.renderSessionsListOnly();
    }

    renderSessionsListOnly() {
      const box = this.body.querySelector('#pm-sessions-list');
      if (!box) return;
      const { fmtTok, fmtCost } = window.__CodexPulseOptics;
      const prefs = this.getPrefs();
      const locked = this.telemetry?.lockedThreadId || null;
      const q = (this.sessionQuery || '').trim().toLowerCase();
      const rawList = this.telemetry?.sessionsList || [];
      const list = rawList.filter(s => {
        if (!q) return true;
        if ((s.title || '').toLowerCase().includes(q) || (s.folderName || '').toLowerCase().includes(q) || (s.model || '').toLowerCase().includes(q)) return true;
        return Array.isArray(s.subagents) && s.subagents.some(c =>
          (c.nickname || '').toLowerCase().includes(q) || (c.shortPath || '').toLowerCase().includes(q) || (c.model || '').toLowerCase().includes(q)
        );
      }).slice(0, 24);
      const scopeFoot = rawList.length ? `<div class="pm-sub-note">显示 ${list.length} / 最近 ${rawList.length} 条（更早的会话请用 Alt+F 搜索）</div>` : '';
      box.innerHTML = (list.length ? list.map(s => {
        const isLocked = Boolean(s.threadId && locked && locked === s.threadId);
        const kids = Array.isArray(s.subagents) ? s.subagents : [];
        const subCount = Number(s.subagentCount || kids.length || 0);
        const isTreeOpen = Boolean(s.threadId && this.expandedSessionTree.has(s.threadId));
        return `
          <div class="pm-sess-group">
            <div class="pm-sess-row" data-locked="${isLocked}">
              <div class="pm-sess-meta">
                <strong>${esc(s.title)}</strong>
                <small>${s.folderName ? `${ic('folder', 11)} ${esc(s.folderName)} · ` : ''}${esc(s.model)} · ${fmtTok(s.totalTokens, prefs.unit)} Token · 约 ${fmtCost(s.costUsd, prefs.currency)}</small>
              </div>
              <div class="pm-sess-acts">
                ${(subCount > 0 && s.threadId) ? `<button type="button" class="pm-sess-tree-btn" data-toggle-sess-tree="${esc(s.threadId)}" aria-expanded="${isTreeOpen}" title="展开/收起所属子代理">${ic('network', 11)}<span>+${subCount}</span></button>` : ''}
                ${s.threadId ? `<button type="button" class="pm-ghost-btn" title="固定后仅在星台概览的已固定区域显示该会话统计。" data-lock-session="${isLocked ? '' : esc(s.threadId)}">${isLocked ? `${ic('unlock', 11)}<span>解锁</span>` : `${ic('lock', 11)}<span>锁定</span>`}</button>` : ''}
              </div>
            </div>
            ${(subCount > 0 && isTreeOpen) ? `
              <div class="pm-sess-kids" data-sess-kids="${esc(s.threadId || '')}">
                ${kids.map(k => {
                  const kLocked = Boolean(k.threadId && locked && locked === k.threadId);
                  return `
                    <div class="pm-sess-kid" data-locked="${kLocked}">
                      <i class="prd-sub-dot" data-st="${esc(k.status || 'idle')}"></i>
                      <div class="pm-sess-kmeta">
                        <b>${esc(k.nickname)}${k.shortPath && k.shortPath !== k.nickname ? ` · ${esc(k.shortPath)}` : ''}</b>
                        <small>${esc(k.model || 'Codex')} · ${k.toolCalls || 0} 次调用 · ${fmtTok(k.tokens || 0, prefs.unit)} · ${fmtCost(k.costUsd || 0, prefs.currency)}</small>
                      </div>
                      ${k.threadId ? `<button type="button" class="pm-mini-act" title="固定后，切换对话时统计面板仍显示所选会话。解锁后恢复跟随当前对话。" data-lock-session="${kLocked ? '' : esc(k.threadId)}">${ic(kLocked ? 'unlock' : 'lock', 10)}<span>${kLocked ? '解锁' : '锁定'}</span></button>` : ''}
                    </div>`;
                }).join('')}
              </div>` : ''}
          </div>
        `;
      }).join('') : '<p class="pm-empty">未匹配到本地会话。</p>') + scopeFoot;
    }

    renderCompanions() {
      const { COMPANION_ORDER, COMPANIONS, ACCESSORIES, HEAD_ACCESSORY_ORDER, NECK_ACCESSORY_ORDER, PET_TINTS, PET_TINT_ORDER, RARE_TINT_ORDER, HONOR_GROUPS, FX_LEVELS, FX_LEVEL_ORDER, PREVIEW_ACTIONS, BUBBLE_MODES, MAX_ACTIVE, resolveOutfit, renderPrismScale, evaluateProgression, drawCompanionPreview } = window.__CodexPulsePixelStage;
      const { fmtCost } = window.__CodexPulseOptics;
      const prefs = this.getPrefs();
      const surf = this.getSurfaceState?.() || {};
      const active = new Set((prefs.companions || ['terminal']).filter(id => Boolean(COMPANIONS[id])).slice(0, MAX_ACTIVE));
      if (!active.size) active.add('terminal');
      const pomo = this.getPomodoroState();
      const todayLocal = window.__CodexPulseOptics.localDateStr();
      const todayPomos = prefs.pomoStats?.date === todayLocal ? Math.max(0, Number(prefs.pomoStats.count) || 0) : 0;
      const pomoDotsHtml = Array.from({ length: Math.max(4, Math.min(8, todayPomos)) }, (_, i) => `<i class="pm-pdot${i < todayPomos ? ' is-done' : ''}"></i>`).join('');
      const curBubbleMode = BUBBLE_MODES?.[prefs.bubbleMode] ? prefs.bubbleMode : (prefs.showBubbles === false ? 'quiet' : 'normal');
      const curTint = PET_TINTS?.[prefs.petTint] ? prefs.petTint : 'auto';
      const curFxLevel = FX_LEVELS?.[prefs.petFxLevel] ? prefs.petFxLevel : (prefs.petFx === false ? 'off' : 'normal');
      const fmtClock = sec => {
        const s = Math.max(0, Math.ceil(sec || 0));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      };
      const prog = evaluateProgression(this.telemetry, prefs);
      const { ms, bond, formStars, honors, titles, activeTitle, activeTitleId } = prog;
      const editForm = COMPANIONS[this.wardrobeForm] ? this.wardrobeForm : ([...active][0] || 'terminal');
      this.wardrobeForm = editForm;
      const editOutfit = resolveOutfit(prefs.petOutfits, editForm, prefs.accessory);
      const rawSub = this.subNav.companions === 'pomo' ? 'wardrobe' : this.subNav.companions;
      const sub = ['forms', 'wardrobe', 'honors'].includes(rawSub) ? rawSub : 'forms';
      const wSlot = ['head', 'neck', 'tint'].includes(this.wardrobeSlot) ? this.wardrobeSlot : 'head';
      const hGrp = HONOR_GROUPS.some(g => g.id === this.honorGroup) ? this.honorGroup : HONOR_GROUPS[0].id;

      const formsHtml = `
        <section class="pm-card">
          <div class="pm-card-head">
            <h3>极简微机宠（${active.size}/${MAX_ACTIVE}）</h3>
            <div class="pm-mini-seg">
              <button type="button" data-walkmode-pick="sit" aria-pressed="${!prefs.walkMode}">安静守右沿</button>
              <button type="button" data-walkmode-pick="walk" aria-pressed="${Boolean(prefs.walkMode)}">框沿轻漫步</button>
            </div>
          </div>
          <p class="pm-hint">支持悬停轻抚、双击专属动作、选中文本点击伙伴一键投喂追问，右键可看工坊名片与快捷操作。</p>
          <div class="pm-char-grid">
            ${COMPANION_ORDER.map(id => {
              const meta = COMPANIONS[id];
              const st = formStars[id]?.stars || 1;
              return `
                <button type="button" class="pm-char-card" data-char-toggle="${id}" aria-pressed="${active.has(id)}">
                  <div class="pm-char-stage"><canvas data-preview-id="${id}"></canvas></div>
                  <div class="pm-char-info">
                    <div class="pm-char-line"><strong>${esc(meta.fullName)}</strong><span class="pm-prism-wrap" title="默契 ${st}/5 阶">${renderPrismScale(st, 5, true)}</span></div>
                    <small>${esc(meta.role)}</small>
                  </div>
                </button>`;
            }).join('')}
          </div>
          <div class="pm-preview-box">
            <div class="pm-preview-head">
              <span><b>全动态预览</b> · 仅在上方预览窗演示</span>
              <span>点选切换状态</span>
            </div>
            <div class="pm-preview-acts" role="group" aria-label="伙伴动态预览">
              ${(PREVIEW_ACTIONS || []).map(act => `<button type="button" data-preview-act="${act.id}" aria-pressed="${this.previewAction === act.id}">${esc(act.name)}</button>`).join('')}
            </div>
          </div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>极简番茄专注钟</h3>
            <div class="pm-head-acts">
              <span class="pm-pomo-dots" title="今日已完成 ${todayPomos} 次 · 累计 ${prog.totalPomos} 次">${pomoDotsHtml}<b>今日 ${todayPomos}</b></span>
              ${pomo.active ? `<span class="pm-pill-tag" data-pomo-readout>${pomo.kind === 'break' ? '小憩中' : '专注中'} ${fmtClock(pomo.remainSec)}</span>` : ''}
            </div>
          </div>
          <div class="pm-pomo-bar">
            <div class="pm-pomo-acts">
              ${pomo.active
                ? `<button type="button" class="pm-primary-btn" data-pomo-act="stop">${ic('x', 12)}<span>停止倒计时</span></button>`
                : `<button type="button" class="pm-primary-btn" data-pomo-act="focus25">${ic('bell', 12)}<span>专注 25m</span></button>
                   <button type="button" class="pm-ghost-btn" data-pomo-act="break5">${ic('sunMoon', 12)}<span>休息 5m</span></button>`}
            </div>
            <label class="pm-srow" style="gap:8px;margin:0"><span style="font-size:11px;color:var(--sec)">终端盒微屏</span><input type="checkbox" role="switch" data-pref-bool="terminalHud" ${prefs.terminalHud ? 'checked' : ''}></label>
          </div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head"><h3>舞台与屏显参数</h3></div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>显示极简伙伴（Alt+M）</span><input type="checkbox" role="switch" data-pref-bool="showCompanions" ${prefs.showCompanions ? 'checked' : ''}></label>
            <label class="pm-srow"><span>响应打字 / 工具 / 报错联动</span><input type="checkbox" role="switch" data-pref-bool="autoLink" ${prefs.autoLink ? 'checked' : ''}></label>
            <label class="pm-srow"><span>45m 智能护眼与长任务安抚</span><input type="checkbox" role="switch" data-pref-bool="eyeCare" ${prefs.eyeCare !== false ? 'checked' : ''}></label>
            <div class="pm-div"></div>
            <div class="pm-srow">
              <span>像素粒子与特效强度</span>
              <div class="pm-mini-seg" style="flex-shrink:0">
                ${(FX_LEVEL_ORDER || ['off', 'soft', 'normal', 'vivid']).map(lv => `<button type="button" data-fxlevel-pick="${lv}" aria-pressed="${curFxLevel === lv}">${FX_LEVELS[lv].name}</button>`).join('')}
              </div>
            </div>
            <div class="pm-srow">
              <span>气泡反馈分级</span>
              <div class="pm-mini-seg" style="flex-shrink:0">
                ${Object.entries(BUBBLE_MODES).map(([k, lbl]) => `<button type="button" data-bmode-pick="${k}" aria-pressed="${curBubbleMode === k}">${lbl}</button>`).join('')}
              </div>
            </div>
            <div class="pm-srow">
              <span>伙伴尺寸</span>
              <div class="pm-mini-seg" style="flex-shrink:0">
                ${[[0, '小巧 S'], [1, '标准 M'], [2, '偏大 L']].map(([sv, slbl]) => `<button type="button" data-scale-pick="${sv}" aria-pressed="${Number(prefs.scale ?? 1) === sv}">${slbl}</button>`).join('')}
              </div>
            </div>
          </div>
        </section>
      `;

      const renderSlotTiles = (order, slot, curVal) => order.map(aid => {
        const acc = ACCESSORIES[aid];
        const unlocked = aid === 'none' || prog.isAccUnlocked(aid);
        const isSel = curVal === aid;
        const lbl = aid === 'none' ? (slot === 'neck' ? '无颈饰' : '无头饰') : acc.name;
        return `<button type="button" class="pm-acc-tile" data-outfit-slot="${slot}" data-acc-pick="${aid}" aria-pressed="${isSel}" ${unlocked ? '' : 'disabled'} title="${esc(unlocked ? lbl : acc.reqText)}">
          <div class="pm-acc-tile-row">
            <span>${esc(lbl)}</span>
            ${!unlocked ? ic('lock', 10) : (isSel ? ic('check', 11) : '')}
          </div>
          ${unlocked ? '' : `<small>${esc(acc.reqText)}</small>`}
        </button>`;
      }).join('');

      const curFs = formStars[editForm] || { stars: 1, pct: 0, totalActions: 0, pomos: 0 };
      const headLbl = editOutfit.head === 'none' ? '无' : (ACCESSORIES[editOutfit.head]?.name || '无');
      const neckLbl = editOutfit.neck === 'none' ? '无' : (ACCESSORIES[editOutfit.neck]?.name || '无');

      const wardrobeHtml = `
        <section class="pm-card pm-wardrobe-card" data-wardrobe-card="true">
          <div class="pm-card-head">
            <h3>高定衣橱</h3>
            <button type="button" class="pm-mini-act" data-sync-outfits title="将当前伙伴穿搭一键同步给全部伙伴">${ic('sparkles', 11)}<span>同步全员</span></button>
          </div>
          <div class="pm-wf-strip" role="group" aria-label="选择穿搭伙伴">
            ${COMPANION_ORDER.map(fid => {
              const fs = formStars[fid];
              const meta = COMPANIONS[fid];
              return `<button type="button" class="pm-wf-pill" data-wardrobe-form="${fid}" aria-pressed="${editForm === fid}" title="${esc(meta.fullName)} · 默契 ${fs.stars}/5 阶 · 互动 ${fs.totalActions} 次">
                <span class="pm-wf-name"><i style="background:${meta.accent}"></i><span>${esc(meta.name)}</span></span>
                ${renderPrismScale(fs.stars, 5, true)}
              </button>`;
            }).join('')}
          </div>
          <div class="pm-wardrobe-hero">
            <div class="pm-wardrobe-stage"><canvas data-wardrobe-preview="${editForm}"></canvas></div>
            <div class="pm-wardrobe-info">
              <div class="pm-wardrobe-title">
                <b>${esc(COMPANIONS[editForm].fullName)}</b>
                <span class="pm-wardrobe-tier">默契 ${curFs.stars}/5 阶</span>
              </div>
              <div class="pm-wardrobe-prism">${renderPrismScale(curFs.stars, 5, false)}</div>
              <div class="pm-star-bar" title="下一阶进度 ${curFs.pct}%"><i style="width:${curFs.pct}%"></i></div>
              <div class="pm-wardrobe-tags">
                <span data-empty="${editOutfit.head === 'none'}">头 · ${esc(headLbl)}</span>
                <span data-empty="${editOutfit.neck === 'none'}">颈 · ${esc(neckLbl)}</span>
              </div>
            </div>
          </div>
          <div class="pm-slot-seg" role="tablist" aria-label="衣橱槽位切换">
            <button type="button" role="tab" data-wardrobe-slot="head" aria-selected="${wSlot === 'head'}">头 / 眼饰</button>
            <button type="button" role="tab" data-wardrobe-slot="neck" aria-selected="${wSlot === 'neck'}">颈 / 徽饰</button>
            <button type="button" role="tab" data-wardrobe-slot="tint" aria-selected="${wSlot === 'tint'}">眼色</button>
          </div>
          ${wSlot === 'head'
            ? `<div class="pm-slot-grid">${renderSlotTiles(HEAD_ACCESSORY_ORDER, 'head', editOutfit.head)}</div>`
            : wSlot === 'neck'
              ? `<div class="pm-slot-grid">${renderSlotTiles(NECK_ACCESSORY_ORDER, 'neck', editOutfit.neck)}</div>`
              : `<div class="pm-tint-stack">
                  <div class="pm-sub-group">
                    <div class="pm-darkroom-head">
                      <span class="pm-sub-lbl">基础眼色</span>
                      ${(prefs.chromaSync !== false && surf.useThemeChroma) ? '<span class="pm-pill-tag">随主题联动</span>' : ''}
                    </div>
                    <div class="pm-grid-5">
                      ${PET_TINT_ORDER.map(tid => `<button type="button" class="pm-tint-btn" data-tint-pick="${tid}" aria-pressed="${curTint === tid}"><i class="pm-tint-dot" style="background:${PET_TINTS[tid].dot};color:${PET_TINTS[tid].dot}"></i><span>${PET_TINTS[tid].name}</span></button>`).join('')}
                    </div>
                  </div>
                  <div class="pm-div"></div>
                  <div class="pm-sub-group">
                    <div class="pm-darkroom-head">
                      <span class="pm-sub-lbl">荣誉限定眼色</span>
                      <span class="pm-pill-tag">${RARE_TINT_ORDER.filter(tid => prog.isTintUnlocked(tid)).length}/${RARE_TINT_ORDER.length}</span>
                    </div>
                    <div class="pm-rare-list">
                      ${RARE_TINT_ORDER.map(tid => {
                        const td = PET_TINTS[tid];
                        const ok = prog.isTintUnlocked(tid);
                        const sel = curTint === tid;
                        return `<button type="button" class="pm-rare-tile" data-rare-tint="${tid}" data-tint-pick="${tid}" aria-pressed="${sel}" ${ok ? '' : 'disabled'} title="${esc(td.reqText)}">
                          <span class="pm-rare-l"><i class="pm-tint-dot" style="background:${td.dot};color:${td.dot}"></i><span>${esc(td.name)}</span></span>
                          <span class="pm-rare-r">${!ok ? `<small>${esc(td.reqText)}</small>${ic('lock', 10)}` : (sel ? `<small>佩戴中</small>${ic('check', 11)}` : '')}</span>
                        </button>`;
                      }).join('')}
                    </div>
                  </div>
                </div>`}
        </section>
      `;

      const renderAtelierDropdown = ({ id, value, groups, ariaLabel }) => {
        const isOpen = this.openDropdown === id;
        const flat = groups.flatMap(g => g.items);
        const cur = flat.find(it => it.value === value) || flat[0] || { label: '', meta: '' };
        return `
          <div class="pm-dd" data-dd-id="${esc(id)}" data-open="${isOpen}">
            <button type="button" class="pm-dd-trigger" data-dd-toggle="${esc(id)}" aria-haspopup="listbox" aria-expanded="${isOpen}" aria-label="${esc(ariaLabel)}">
              <span class="pm-dd-val"><b>${esc(cur.label)}</b>${cur.meta ? `<em>${esc(cur.meta)}</em>` : ''}</span>
              ${ic('chevronDown', 12)}
            </button>
            ${isOpen ? `
              <div class="pm-dd-menu" role="listbox" data-dd-menu="${esc(id)}" aria-label="${esc(ariaLabel)}">
                ${groups.filter(g => g.items.length).map(g => `
                  ${g.label ? `<div class="pm-dd-grp">${esc(g.label)}</div>` : ''}
                  ${g.items.map(it => {
                    const sel = it.value === cur.value;
                    return `<button type="button" class="pm-dd-opt" role="option" data-dd-pick="${esc(id)}" data-dd-val="${esc(it.value)}" aria-selected="${sel}">
                      <span class="pm-dd-ol">${esc(it.label)}</span>
                      <span class="pm-dd-or">${it.meta ? `<em>${esc(it.meta)}</em>` : ''}${sel ? ic('check', 11) : ''}</span>
                    </button>`;
                  }).join('')}
                `).join('')}
              </div>` : ''}
          </div>`;
      };

      const honorTitleItems = titles.filter(t => String(t.id).startsWith('h:')).map(t => ({
        value: t.id,
        label: t.label,
        meta: t.source && t.source !== t.label ? t.source : '荣誉'
      }));
      const levelTitleItems = titles.filter(t => !String(t.id).startsWith('h:')).reverse().map(t => ({
        value: t.id,
        label: t.label,
        meta: t.source || ''
      }));
      const activeGroupList = honors.filter(h => h.group === hGrp);
      const honorsHtml = `
        <section class="pm-card pm-dossier-card${this.openDropdown === 'title' ? ' is-dd-open' : ''}" data-atelier-archive="true">
          <div class="pm-dossier-head">
            <div class="pm-dossier-id">
              <span class="pm-dossier-k">${ic('award', 12)}工坊铭牌</span>
              <strong class="pm-dossier-tier">Lv.${bond.level} · ${esc(bond.title)}</strong>
            </div>
            <span class="pm-dossier-xp">${bond.xp}${bond.level < bond.maxLevel ? ` / ${bond.nextXp}` : ''} XP</span>
          </div>
          <div class="pm-bond-bar"><i style="width:${bond.progressPct}%"></i></div>
          <div class="pm-dossier-metrics">
            <div><small>共伴</small><b>${ms.activeDays} 天</b></div>
            <div><small>连续</small><b>${ms.streakDays} 天</b></div>
            <div><small>省费</small><b>${fmtCost(ms.totalCacheSavedUsd, prefs.currency)}</b></div>
            <div><small>专注</small><b>${prog.totalPomos} 次</b></div>
          </div>
          <div class="pm-div"></div>
          <div class="pm-title-row" title="佩戴后展示于伙伴右键名片与侧栏星台悬停提示">
            <span>佩戴称号</span>
            ${renderAtelierDropdown({
              id: 'title',
              value: activeTitleId,
              ariaLabel: '佩戴称号',
              groups: [
                { label: '荣誉专属', items: honorTitleItems },
                { label: '工坊阶位', items: levelTitleItems }
              ]
            })}
          </div>
        </section>

        <section class="pm-card" data-honor-wall="true">
          <div class="pm-card-head">
            <h3>工坊荣誉册</h3>
            <span class="pm-pill-tag">${prog.honorCount} / ${honors.length}</span>
          </div>
          <div class="pm-slot-seg" role="tablist" aria-label="荣誉分组">
            ${HONOR_GROUPS.map(grp => {
              const gl = honors.filter(h => h.group === grp.id);
              const gd = gl.filter(h => h.unlocked).length;
              return `<button type="button" role="tab" data-honor-grp="${grp.id}" aria-selected="${hGrp === grp.id}">${esc(grp.name)} <em>${gd}/${gl.length}</em></button>`;
            }).join('')}
          </div>
          <div class="pm-honor-list">
            ${activeGroupList.map(h => `
              <div class="pm-honor-row" data-honor-id="${esc(h.id)}" data-unlocked="${h.unlocked}">
                <div class="pm-honor-med">${ic(h.icon, 13)}</div>
                <div class="pm-honor-mid">
                  <div class="pm-honor-head">
                    <b>${esc(h.name)}</b>
                    <span class="pm-honor-rew">${esc(h.reward)}</span>
                  </div>
                  <small class="pm-honor-desc">${esc(h.desc)}</small>
                </div>
                <div class="pm-honor-end">
                  ${h.unlocked
                    ? `<span class="pm-honor-done">${h.unlockedAt ? esc(h.unlockedAt.slice(5)) : '已点亮'}</span>`
                    : `<span class="pm-honor-prog">${h.cur}/${h.goal}</span><div class="pm-honor-bar"><i style="width:${h.pct}%"></i></div>`}
                </div>
              </div>`).join('')}
          </div>
        </section>
      `;

      const pageHtml = sub === 'wardrobe' ? wardrobeHtml : (sub === 'honors' ? honorsHtml : formsHtml);
      this.body.innerHTML = this.renderSubbar([['forms', '形态与专注'], ['wardrobe', '高定衣橱'], ['honors', '工坊荣誉']], sub) + pageHtml;

      const isLight = window.__CodexPulseSurface?.PALETTES?.[surf.effectiveTheme]?.mode === 'light';
      const ctxPct = this.telemetry?.session?.contextPercent || 40;
      const canvases = Array.from(this.body.querySelectorAll('canvas[data-preview-id]'));
      const wCanvas = this.body.querySelector('canvas[data-wardrobe-preview]');
      const renderPreviews = (tSec, anim) => {
        for (let i = 0; i < canvases.length; i++) {
          const cv = canvases[i];
          if (!cv.isConnected) continue;
          const fid = cv.dataset.previewId;
          drawCompanionPreview(cv, fid, isLight, surf.accent || null, {
            outfit: resolveOutfit(prefs.petOutfits, fid, prefs.accessory),
            terminalHud: Boolean(prefs.terminalHud),
            petTint: curTint,
            petFxLevel: curFxLevel,
            petFx: curFxLevel !== 'off',
            previewAction: this.previewAction || 'idle',
            showPreviewEmote: performance.now() < (this.previewEmoteUntil || 0),
            syncAccent: Boolean(prefs.chromaSync !== false && surf.useThemeChroma),
            contextPct: ctxPct,
            t: tSec + i * 0.7,
            animated: anim
          });
        }
        if (wCanvas && wCanvas.isConnected) {
          drawCompanionPreview(wCanvas, editForm, isLight, surf.accent || null, {
            width: 96,
            height: 80,
            scale: 1.04,
            outfit: editOutfit,
            terminalHud: Boolean(prefs.terminalHud),
            petTint: curTint,
            petFxLevel: curFxLevel,
            petFx: curFxLevel !== 'off',
            previewAction: 'idle',
            syncAccent: Boolean(prefs.chromaSync !== false && surf.useThemeChroma),
            contextPct: ctxPct,
            t: tSec,
            animated: anim
          });
        }
      };
      this._renderCompPreviews = () => renderPreviews(performance.now() / 1000, true);
      renderPreviews(0.8, false);
      clearInterval(this._previewTick);
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      if ((canvases.length || wCanvas) && !reduced) {
        this._previewTick = setInterval(() => {
          if (!this.isOpen || this.activeNav !== 'companions' || (!canvases[0]?.isConnected && !wCanvas?.isConnected)) {
            clearInterval(this._previewTick);
            return;
          }
          if (!document.hidden && !this.shadow.host.hasAttribute('data-sleep')) renderPreviews(performance.now() / 1000, true);
        }, 72);
      }

      clearInterval(this._pomoTick);
      if (pomo.active) {
        this._pomoTick = setInterval(() => {
          if (!this.isOpen || this.activeNav !== 'companions') { clearInterval(this._pomoTick); return; }
          const curP = this.getPomodoroState();
          const el = this.body.querySelector('[data-pomo-readout]');
          if (!curP.active || !el) { clearInterval(this._pomoTick); this.render(); return; }
          el.textContent = `${curP.kind === 'break' ? '小憩中' : '专注中'} ${fmtClock(curP.remainSec)}`;
        }, 1000);
      }
    }

    renderAtelier() {
      const { PALETTES, ACCENT_PRESETS, CODE_FONTS, CSS_PRESETS, RIM_TONES, PRESET_GRADIENTS, READING_WIDTHS, SCENE_PRESETS, AMBIENT_SCENES, WALL_QUALITIES } = window.__CodexPulseSurface;
      const prefs = this.getPrefs();
      const surfState = this.getSurfaceState?.() || {};
      const syncState = this.getHostSyncState?.() || {};
      const activeThemeKey = surfState.effectiveTheme || prefs.theme;
      const isLight = PALETTES[activeThemeKey]?.mode === 'light';
      const themeAutoAccent = PALETTES[activeThemeKey]?.accent || '#9aa6cc';
      const sub = ['theme', 'wallpaper', 'layout', 'guard'].includes(this.subNav.atelier) ? this.subNav.atelier : 'theme';
      const allScenes = Object.values(AMBIENT_SCENES || {});
      const staticGrads = Object.entries(PRESET_GRADIENTS || {}).filter(([id]) => id !== 'off');
      const monoRims = Object.entries(RIM_TONES || {}).filter(([id, r]) => id !== 'off' && id !== 'auto' && !r.prism);
      const prismRims = Object.entries(RIM_TONES || {}).filter(([, r]) => Boolean(r.prism));
      const slots = this.getWallpaperSlots?.() || [];
      const used = new Set([...slots, ...(surfState.wallMirrors || []).filter(s => !s.backupOnly)].map(s => s.slot));
      const order = prefs.wallOrder;
      const cells = order.filter(id => used.has(id)).concat(order.filter(id => !used.has(id))).slice(0, Math.max(6, used.size + 1));
      const num = id => slotNo(cells.indexOf(id) + 1 || id);
      const count = slots.filter(s => prefs.wallChecks.includes(s.slot)).length;
      const look = surfState.localLook;
      const activeWallTab = this.wallTab || this.resolveWallTab(prefs.wallpaper);
      const isSceneActive = Boolean(AMBIENT_SCENES?.[prefs.wallpaper]);
      const isStaticActive = Boolean(prefs.wallpaper !== 'off' && PRESET_GRADIENTS?.[prefs.wallpaper]);
      const activeWallBadge = prefs.wallpaper === 'off'
        ? '纯净哑光'
        : (isSceneActive
          ? `动态 · ${AMBIENT_SCENES[prefs.wallpaper].name}`
          : (isStaticActive
            ? `静态 · ${PRESET_GRADIENTS[prefs.wallpaper].name}`
            : (surfState.localName
              ? `本地 · ${num(surfState.wallSlot || prefs.wallSlot || 1)} 槽`
              : `${num(prefs.wallSlot || 1)} 槽未载入`)));
      const wallTuneOpen = this.wallTuneOpen !== null ? this.wallTuneOpen : (activeWallTab !== 'scene');
      const cssEditorOpen = this.cssEditorOpen !== null ? this.cssEditorOpen : Boolean((prefs.customCss || '').trim());
      const rimTuneOpen = Boolean(this.rimTuneOpen);

      const isScenePresetMatched = sc => Boolean(sc?.patch) && Object.entries(sc.patch).every(([k, v]) => (!prefs.themeWall && k === 'wallpaper') || prefs[k] === v);

      const themeHtml = `
        <section class="pm-card">
          <div class="pm-card-head">
            <h3>场景预设</h3>
            <span class="pm-pill-tag">6 套组合</span>
          </div>
          <div class="pm-grid-3">
            ${Object.entries(SCENE_PRESETS || {}).map(([id, sc]) => `
              <button type="button" class="pm-preset-card" data-scene-preset="${id}" aria-pressed="${isScenePresetMatched(sc)}">
                <div class="pm-preset-top">${ic(sc.icon || 'sparkles', 12)}<span>${esc(sc.name)}</span></div>
                <small>${esc(sc.desc || '')}</small>
              </button>`).join('')}
          </div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>主题色板</h3>
            <div class="pm-head-acts">
              ${prefs.autoTheme ? `<span class="pm-pill-tag">跟随系统</span>` : ''}
              <button type="button" class="pm-mini-act" data-theme-pick="native" aria-pressed="${activeThemeKey === 'native'}">原生跟随</button>
            </div>
          </div>
          <label class="pm-srow"><span>切换主题时同步更换背景</span><input type="checkbox" role="switch" data-pref-bool="themeWall" ${prefs.themeWall ? 'checked' : ''}></label>
          <span class="pm-sub-note">${prefs.themeWall ? '按场景预设或深浅主题绑定切换壁纸。' : '切换色板或场景时保留当前壁纸和轮播。'}</span>
          <div class="pm-theme-cols"><span>暗色 · 5</span><span>亮色 · 5</span></div>
          <div class="pm-theme-grid">
            ${['midnight', 'paper', 'cassette', 'linen', 'sakura', 'blossom', 'abyss', 'glacier', 'pine', 'celadon'].filter(id => PALETTES[id]).map(id => {
              const p = PALETTES[id];
              return `
              <button type="button" class="pm-theme-btn" data-theme-pick="${id}" aria-pressed="${activeThemeKey === id}">
                <i style="background:${p.chip}"></i>
                <span>${esc(p.name)}</span>
              </button>`;
            }).join('')}
          </div>
          <div class="pm-div"></div>
          <div class="pm-settings-grid">
            <div class="pm-sub-note">切换色板后，强调点缀色和光学流光会跟随主题，仍可单独调整。</div>
            <label class="pm-srow"><span>跟随系统明暗自动切换</span><input type="checkbox" role="switch" data-pref-bool="autoTheme" ${prefs.autoTheme ? 'checked' : ''}></label>
            <label class="pm-srow"><span>全色系联动（流光 / 浮窗 / 粒子球 / 伙伴眼色）</span><input type="checkbox" role="switch" data-pref-bool="chromaSync" ${prefs.chromaSync !== false ? 'checked' : ''}></label>
            <label class="pm-srow"><span>用户消息轻染色</span><input type="checkbox" role="switch" data-pref-bool="bubbleTint" ${prefs.bubbleTint ? 'checked' : ''}></label>
          </div>
          ${prefs.autoTheme ? `<div class="pm-sub-note">日间：<b>${esc(PALETTES[prefs.lightTheme]?.name || '陶瓷暖纸')}</b> · 夜间：<b>${esc(PALETTES[prefs.darkTheme]?.name || '黑曜石墨')}</b>（点选明/暗色板更新偏好，点原生关闭自动）</div>` : ''}
          ${this.themeNotice ? `<div class="pm-notice">${esc(this.themeNotice)}</div>` : ''}
        </section>

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>强调点缀色</h3>
            <span class="pm-pill-tag">${esc(ACCENT_PRESETS[prefs.accent]?.name || '跟随主题')}</span>
          </div>
          <div class="pm-grid-3">
            ${Object.entries(ACCENT_PRESETS).map(([id, a]) => {
              const swBg = id === 'auto'
                ? `conic-gradient(from 45deg, ${themeAutoAccent} 0 180deg, ${isLight ? '#e4e4e7' : '#27272a'} 180deg 360deg)`
                : (isLight ? (a.light || a.dark) : (a.dark || a.light));
              return `
                <button type="button" class="pm-accent-btn" data-accent-pick="${id}" aria-pressed="${prefs.accent === id}">
                  <i class="pm-swatch-dot${id === 'auto' ? ' is-auto' : ''}" style="background:${swBg}"></i>
                  <span>${esc(a.name)}</span>
                </button>`;
            }).join('')}
          </div>
        </section>

        <section class="pm-card" data-pointer-glow>
          <label class="pm-srow">
            <span>鼠标跟随光</span>
            <input type="checkbox" role="switch" data-pref-bool="pointerGlow" ${prefs.pointerGlow ? 'checked' : ''}>
          </label>
          ${this.renderSlider({ key: 'pointerGlowStrength', label: '鼠标光强度', min: 0, max: 100, value: prefs.pointerGlowStrength, unit: '%', dim: !prefs.pointerGlow, disabled: !prefs.pointerGlow })}
          <div class="pm-sub-note">${window.matchMedia('(prefers-reduced-motion: reduce)').matches ? '系统已减少动态效果，跟随光已暂停' : '作用于输入框、左侧栏和浮窗，独立于运行流光'}</div>
        </section>

        <section class="pm-card" data-rim-card="true">
          <div class="pm-card-head">
            <h3>光学流光</h3>
            <div class="pm-head-acts">
              <button type="button" class="pm-mini-act" data-rim-pick="auto" aria-pressed="${prefs.rimTone === 'auto'}">跟随主题</button>
              <button type="button" class="pm-mini-act" data-rim-pick="off" aria-pressed="${prefs.rimTone === 'off'}">关闭流光</button>
            </div>
          </div>
          <label class="pm-srow pm-busy-rim" title="关闭后保留静态边框和完成提示">
            <span>运行流光</span>
            <input type="checkbox" role="switch" data-pref-bool="busyRim" ${prefs.busyRim !== false ? 'checked' : ''} ${prefs.rimTone === 'off' ? 'disabled' : ''}>
          </label>
          <div class="pm-grid-4">
            ${monoRims.map(([id, r]) => {
              const stops = isLight ? (r.light || r.dark) : (r.dark || r.light);
              const grad = `linear-gradient(90deg, ${stops[0]}, ${stops[1] || stops[0]}, ${stops[2] || stops[0]})`;
              return `
                <button type="button" class="pm-rim-card" data-rim-pick="${id}" aria-pressed="${prefs.rimTone === id}">
                  <i class="pm-rim-line" style="background:${grad};--rim-glow:${stops[1] || stops[0]}"></i>
                  <span>${esc(r.name)}</span>
                </button>`;
            }).join('')}
          </div>
          <div class="pm-grid-2">
            ${prismRims.map(([id, r]) => {
              const stops = isLight ? (r.light || r.dark) : (r.dark || r.light);
              const grad = `linear-gradient(90deg, ${stops[0]}, ${stops[1] || stops[0]}, ${stops[2] || stops[0]})`;
              return `
                <button type="button" class="pm-rim-card is-prism" data-rim-pick="${id}" aria-pressed="${prefs.rimTone === id}">
                  <span class="pm-rim-meta"><span>${esc(r.name)}</span><small>${esc(r.desc || '双色棱镜')}</small></span>
                  <i class="pm-rim-line" style="background:${grad};--rim-glow:${stops[1] || stops[0]}"></i>
                </button>`;
            }).join('')}
          </div>
          <div class="pm-fold" data-open="${rimTuneOpen}">
            <button type="button" class="pm-fold-head" data-toggle-rim-tune aria-expanded="${rimTuneOpen}">
              <span>光效强度与顶部柔光</span>
              <span class="pm-fold-r"><span>${prefs.rimTone === 'off' ? '已关' : `${prefs.rimBrightness ?? 26}% · ${prefs.rimSpeed ?? 50}%`}${prefs.horizonGlow ? ' · 柔光开' : ''}</span>${ic('chevronDown', 12)}</span>
            </button>
            ${rimTuneOpen ? `
              <div class="pm-sliders">
                ${this.renderSlider({ key: 'rimBrightness', label: '空闲包边亮度', min: 10, max: 100, value: prefs.rimBrightness ?? 26, unit: '%', dim: prefs.rimTone === 'off' })}
                ${this.renderSlider({ key: 'rimSpeed', label: '输出光效速度', min: 20, max: 200, value: prefs.rimSpeed ?? 50, unit: '%', dim: prefs.rimTone === 'off' })}
              </div>
              <label class="pm-srow"><span>输入框顶部柔光</span><input type="checkbox" role="switch" data-pref-bool="horizonGlow" ${prefs.horizonGlow ? 'checked' : ''}></label>
            ` : ''}
          </div>
        </section>
      `;

      const glassTarget = ['wallpaper', 'title', 'side', 'input', 'dock', 'drawer', 'popup'].includes(this.glassTarget) ? this.glassTarget : 'wallpaper';
      const glassPanelHtml = (() => {
        const menuOpen = this.openDropdown === 'glassReset';
        const selected = activeGlassLook(prefs);
        const tabs = [
          ['wallpaper', '壁纸'],
          ['title', '标题栏'],
          ['side', '左栏'],
          ['input', '输入框'],
          ['dock', '右浮窗'],
          ['drawer', '星台抽屉'],
          ['popup', '弹层与卡片']
        ];
        let body = '';
        if (glassTarget === 'wallpaper') {
          if (look) {
            body = `
              <div class="pm-srow"><span>显示方式</span>
                <div class="pm-mini-seg" role="group" aria-label="壁纸显示方式">
                  ${[['cover','铺满'],['contain','完整显示'],['scale-down','原始大小']].map(([id, name]) =>
                    `<button type="button" data-wall-fit="${id}" aria-pressed="${look.fit === id}">${name}</button>`).join('')}
                </div>
              </div>
              <span class="pm-sub-note">${look.fit === 'cover' ? '铺满窗口，画面边缘可能被裁切。' : look.fit === 'contain' ? '等比缩放，保留完整画面，边缘可能留空。' : '小图和视频不放大，超出窗口时等比缩小。'}</span>
              <div class="pm-sliders" data-local-look>
                ${this.renderSlider({ key: 'wallBlur', label: '壁纸模糊', min: 0, max: 32, value: look.wallBlur, unit: 'px' })}
                ${this.renderSlider({ key: 'wallDim', label: '壁纸压暗', min: 0, max: 80, value: look.wallDim, unit: '%' })}
                ${this.renderSlider({ key: 'convScrim', label: '整窗遮罩', min: 0, max: 100, value: look.convScrim, unit: '%' })}
              </div>`;
          } else {
            body = `
              <div class="pm-sliders">
                ${this.renderSlider({ key: 'convScrim', label: '聊天画布遮罩', min: 20, max: 96, value: prefs.convScrim, unit: '%', dim: prefs.wallpaper === 'off' })}
              </div>
              <span class="pm-sub-note">动态光影与静态微光仅需调节画布遮罩；上传本地图片或视频后可调模糊、压暗与显示方式。</span>`;
          }
        } else {
          const meta = {
            title: ['标题栏', 8, 0, '菜单栏与会话标题栏'],
            side: ['左栏', 8, 0, '在整窗底色之上单独调节左栏'],
            input: ['输入框', 95, 16, '同步作用于上方「此计算机 | 项目」工具栏'],
            dock: ['右浮窗', 76, 18, '悬停保持可读，不透空'],
            drawer: ['星台抽屉', prefs.drawerOpacity ?? 72, 22, '独立控制右侧设置抽屉，0%～100% 真实生效'],
            popup: ['弹层与卡片', prefs.popupOpacity ?? prefs.panelOpacity ?? 74, 16, '首页概览卡、顶部提示条与各类浮层菜单']
          }[glassTarget];
          const isAuto = prefs[glassTarget + 'Opacity'] == null && prefs[glassTarget + 'Blur'] == null;
          body = `
            <div class="pm-sliders">
              ${this.renderSlider({ key: glassTarget + 'Opacity', label: meta[0] + '不透明度', min: 0, max: 100, value: prefs[glassTarget + 'Opacity'] ?? meta[1], unit: '%' })}
              ${this.renderSlider({ key: glassTarget + 'Blur', label: meta[0] + '背景模糊', min: 0, max: 32, value: prefs[glassTarget + 'Blur'] ?? meta[2], unit: 'px' })}
            </div>
            <span class="pm-sub-note">${isAuto ? '当前跟随主题 · ' : ''}${meta[3]}</span>`;
        }
        return `
        <section class="pm-card${menuOpen ? ' is-dd-open' : ''}" data-glass-panel="true">
          <div class="pm-card-head">
            <h3>显示与透明调节</h3>
            <div class="pm-head-acts">
              ${glassTarget === 'wallpaper' && look ? '<span class="pm-pill-tag">本地图片与视频共用</span>' : ''}
              ${glassTarget === 'wallpaper' && prefs.wallpaper === 'off' ? '<span class="pm-pill-tag">当前纯净哑光</span>' : ''}
              <div class="pm-dd" data-dd-id="glassReset">
                <button type="button" class="pm-mini-act" data-dd-toggle="glassReset" aria-expanded="${menuOpen}" aria-haspopup="menu">恢复默认 ${ic('chevronDown', 12)}</button>
                ${menuOpen ? `<div class="pm-dd-menu" role="menu" aria-label="恢复默认" data-dd-menu="glassReset">
                  <button type="button" class="pm-dd-opt" role="menuitem" data-dd-pick="glassReset" data-dd-val="current" data-glass-reset>恢复当前分区</button>
                  <button type="button" class="pm-dd-opt" role="menuitem" data-dd-pick="glassReset" data-dd-val="all" title="恢复七个分区和柔和圆角，保留主题、壁纸与轮播">恢复全部外观设置</button>
                </div>` : ''}
              </div>
            </div>
          </div>
          <div class="pm-look-presets" role="group" aria-label="外观预设">
            ${GLASS_LOOKS.map(x => `<button type="button" data-look-preset="${x.id}" aria-pressed="${selected === x.id}" title="${x.hint}">${x.label}</button>`).join('')}
          </div>
          <div class="pm-glass-tabs" role="group" aria-label="调节对象">
            ${tabs.map(([id, lbl]) => `<button type="button" data-glass-target="${id}" aria-pressed="${glassTarget === id}">${lbl}</button>`).join('')}
          </div>
          ${body}
        </section>`;
      })();

      const wallpaperHtml = `
        <section class="pm-card" data-darkroom-wall="true" data-wall-drop="1">
          <div class="pm-card-head">
            <h3>${ic('image', 13)}壁纸设置</h3>
            <div class="pm-head-acts">
              ${activeWallTab !== 'slots' && surfState.localVideo && prefs.wallpaper === 'custom' ? `<button type="button" class="pm-mini-act" data-wall-video-toggle>${ic(surfState.wallVideoPaused ? 'sparkles' : 'clock', 11)}<span>${surfState.wallVideoPaused ? (surfState.videoReduced ? '本次播放' : '继续') : '暂停'}</span></button>` : ''}
              ${prefs.wallpaper !== 'off' ? `<span class="pm-pill-tag">${esc(activeWallBadge)}</span>` : ''}
              <button type="button" class="pm-mini-act" data-wall-pick="off" aria-pressed="${prefs.wallpaper === 'off'}">纯净哑光</button>
            </div>
          </div>

          <div class="pm-wall-tabs" role="tablist" aria-label="壁纸来源">
            <button type="button" role="tab" data-wall-tab="scene" aria-selected="${activeWallTab === 'scene'}">动态光影 <em>${allScenes.length}</em></button>
            <button type="button" role="tab" data-wall-tab="static" aria-selected="${activeWallTab === 'static'}">静态微光 <em>${staticGrads.length}</em></button>
            <button type="button" role="tab" data-wall-tab="slots" aria-selected="${activeWallTab === 'slots'}">本地暗房 <em>${used.size}/${order.length}</em></button>
          </div>

          ${activeWallTab === 'scene' ? `
            <div class="pm-scene-grid">
              ${allScenes.map(sc => `
                <button type="button" class="pm-scene-card" data-wall-pick="${sc.id}" aria-pressed="${prefs.wallpaper === sc.id}" title="${esc(sc.tag || '')}">
                  <i class="pm-scene-prev" data-scene="${sc.id}"></i>
                  <strong>${esc(sc.name)}</strong>
                  <small>${esc(sc.desc)}</small>
                </button>`).join('')}
            </div>
            <div class="pm-div"></div>
            <div class="pm-sliders">
              ${this.renderSlider({ key: 'wallSpeed', label: '动态速度（轻柔呼吸）', min: 10, max: 100, value: prefs.wallSpeed ?? 45, unit: '%' })}
              ${this.renderSlider({ key: 'wallInteract', label: '鼠标响应（丝绸微澜）', min: 0, max: 100, value: prefs.wallInteract ?? 45, unit: '%', zeroLabel: '关闭' })}
            </div>
            <div class="pm-settings-grid">
              <div class="pm-srow">
                <span>画质（卡顿时自动降低）</span>
                <div class="pm-mini-seg" style="flex-shrink:0">
                  ${[['smooth', '流畅'], ['balanced', '均衡'], ['crisp', '锐利']].map(([id, lbl]) => `<button type="button" data-wallquality-pick="${id}" aria-pressed="${(prefs.wallQuality || 'balanced') === id}">${lbl}</button>`).join('')}
                </div>
              </div>
              <label class="pm-srow"><span>随点缀色统一染色</span><input type="checkbox" role="switch" data-pref-bool="wallTintByAccent" ${prefs.wallTintByAccent ? 'checked' : ''}></label>
            </div>
          ` : activeWallTab === 'static' ? `
            <div class="pm-grid-4">
              ${staticGrads.map(([id, g]) => `
                <button type="button" class="pm-grad-card" data-wall-pick="${id}" aria-pressed="${prefs.wallpaper === id}">
                  <i class="pm-grad-prev" style="background:${(isLight ? (g.lightPreviewCss || g.lightCss) : '') || g.previewCss || g.css}"></i>
                  <strong>${esc(g.name)}</strong>
                </button>`).join('')}
            </div>
            <span class="pm-sub-note">静态背景会随明暗模式调整，无需持续播放动画。</span>
          ` : `
            ${(() => {
              const byIdx = new Map(slots.map(s => [s.slot, s]));
              const activeSlot = prefs.wallpaper === 'custom' && surfState.localName ? Number(surfState.wallSlot || prefs.wallSlot || 1) : 0;
              const curRec = byIdx.get(activeSlot) || slots[0] || null;
              const libOpen = this.wallLibOpen !== null ? this.wallLibOpen : (slots.length === 0);
              const poolCount = count >= 2 ? count : slots.length;
              return `
            <div class="pm-wall-compact" data-wall-compact="true">
              <div class="pm-wc-thumb">${curRec?.thumb ? `<img src="${curRec.thumb}" alt="">` : ic(curRec?.isVideo ? 'sparkles' : 'image', 13)}</div>
              <div class="pm-wc-meta">
                <strong>${curRec ? esc(curRec.name) : '暂无本地素材'}</strong>
                <small>${curRec ? `${num(curRec.slot)} 槽 · ${curRec.isVideo ? '视频' : '图片'} · 已选 ${count}/${slots.length}` : '展开下方素材库上传图片或视频'}</small>
              </div>
              <div class="pm-wc-acts">
                <button type="button" class="pm-mini-act" data-wall-step="-1" ${poolCount < 2 ? 'disabled' : ''} title="上一张">${ic('up', 10)}</button>
                <button type="button" class="pm-mini-act" data-wall-step="1" ${poolCount < 2 ? 'disabled' : ''} title="下一张">${ic('down', 10)}</button>
                ${surfState.localVideo && prefs.wallpaper === 'custom' ? `<button type="button" class="pm-mini-act" data-wall-video-toggle>${surfState.wallVideoPaused ? (surfState.videoReduced ? '本次播放' : '继续') : '暂停'}</button>` : ''}
                <button type="button" class="pm-mini-act" data-wall-start aria-pressed="${prefs.wallRun}" ${!prefs.wallRun && count < 2 ? 'disabled' : ''}>${prefs.wallRun ? '停轮播' : '轮播'}·${count}</button>
                <button type="button" class="pm-mini-act" data-toggle-wall-lib aria-expanded="${libOpen}">${libOpen ? '收起素材库' : '展开素材库'}</button>
              </div>
            </div>
            ${libOpen ? `
            <div class="pm-darkroom-head">
              <span class="pm-sub-lbl">勾选至少两张 · 长按或 Alt+←/→ 排序</span>
              <span class="pm-darkroom-hint">每个文件 ≤40 MiB</span>
            </div>
            <div class="pm-srow">
              <div class="pm-mini-seg">
                <button data-shuffle="0" aria-pressed="${!prefs.wallShuffle}">顺序循环</button>
                <button data-shuffle="1" aria-pressed="${prefs.wallShuffle}">随机播放</button>
              </div>
              <select class="pm-mini-act" data-pref-select="wallSeconds" aria-label="图片停留时间">
                ${[5,10,15,30,60,300].map(t => `<option value="${t}" ${prefs.wallSeconds === t ? 'selected' : ''}>${t < 60 ? t+' 秒' : t/60+' 分钟'}</option>`).join('')}
              </select>
            </div>
            <div class="pm-slot-grid">
              ${(() => {
                const dBind = Number(prefs.wallSlotDark || 0);
                const lBind = Number(prefs.wallSlotLight || 0);
                return cells.map(idx => {
                  const rec = byIdx.get(idx);
                  const remote = surfState.wallMirrors?.find(s => s.slot === idx && !s.backupOnly);
                  const label = !remote ? '拖入 / 选择' : remote.localOnly ? '仅原工作台' : '等待同步';
                  const mismatch = rec && [prefs.wallVersions?.[idx], remote?.version].some(v => v && rec.version !== v);
                  const isAct = activeSlot === idx;
                  return `
                  <div class="pm-slot-cell${isAct ? ' is-active' : ''}${rec ? ' has-media' : ''}" data-wall-drop="1" data-wall-drop-slot="${idx}">
                    <button type="button" class="pm-slot-main" data-wall-slot-pick="${idx}" aria-pressed="${isAct}" title="${rec ? esc(rec.name) : remote ? `${num(idx)} 槽 · ${label}，点击或拖入可替换` : `点击或拖入 ${num(idx)} 号槽位`}">
                      ${rec
                        ? (rec.thumb
                          ? `<img src="${rec.thumb}" alt="" class="pm-slot-thumb" draggable="false">`
                          : `<span class="pm-slot-ph">${ic(rec.isVideo ? 'sparkles' : 'upload', 14)}<span>${rec.isVideo ? '视频' : '图片'}</span></span>`)
                        : `<span class="pm-slot-empty">${ic('upload', 12)}<span>${label}</span></span>`}
                      <em class="pm-slot-num">${num(idx)}${mismatch ? ' · 版本不同' : ''}</em>
                      ${rec?.isVideo ? `<b class="pm-slot-vidtag">${rec.mime === 'video/webm' ? 'WebM' : 'MP4'}</b>` : ''}
                    </button>
                    ${rec ? `
                      <input class="pm-check-wall" type="checkbox" data-wall-check="${idx}" aria-label="轮播 ${esc(rec.name)}" ${prefs.wallChecks.includes(idx) ? 'checked' : ''}>
                      <div class="pm-slot-bar">
                        <button type="button" class="pm-slot-act${dBind === idx ? ' is-on' : ''}" data-wall-bind-dark="${idx}" title="设为暗色主题专属壁纸">暗</button>
                        <button type="button" class="pm-slot-act${lBind === idx ? ' is-on' : ''}" data-wall-bind-light="${idx}" title="设为亮色主题专属壁纸">亮</button>
                        <button type="button" class="pm-slot-act" data-wall-slot-upload="${idx}" title="替换此槽位">${ic('upload', 10)}</button>
                        <button type="button" class="pm-slot-act is-del" data-wall-slot-del="${idx}" title="删除此槽位">${ic('x', 10)}</button>
                      </div>` : ''}
                  </div>`;
                }).join('');
              })()}
            </div>` : ''}`;
            })()}
          `}
          ${activeWallTab === 'slots' ? (surfState.wallMirrors || []).filter(s => s.localOnly || s.backupVersion).map(s => `
            <div class="pm-srow pm-recovery">
              <span>${num(s.slot)} 槽${s.localOnly ? ' · 新版仅保存在原工作台' : ''}${s.backupName ? `<br>旧备份 · ${esc(s.backupName)}` : ''}</span>
              ${s.backupVersion ? `<button type="button" class="pm-mini-act" data-restore-wall="${s.slot}">找回到空槽</button>` : ''}
            </div>`).join('') : ''}
          ${this.wallNotice ? `<div class="pm-notice">${esc(this.wallNotice)}</div>` : ''}
        </section>
        ${glassPanelHtml}
      `;

      const sidebarMotion = (key, label, strengthLabel) => {
        const enabled = prefs.sidebarBadges !== false;
        const on = prefs[key + 'Motion'] !== false;
        const strength = key + 'Strength';
        return `
          <label class="pm-srow"><span>${label}</span><input type="checkbox" role="switch" data-pref-bool="${key}Motion" ${on ? 'checked' : ''} ${enabled ? '' : 'disabled'}></label>
          ${this.renderSlider({ key: strength, label: strengthLabel, value: prefs[strength], min: 0, max: 100, unit: '%', zeroLabel: '静态', dim: !enabled || !on, disabled: !enabled || !on })}`;
      };
      const previewButton = (target, label) => {
        if (target !== 'bar' && !prefs.rightDock) return '';
        return `<button type="button" class="pm-card-preview" data-preview-target="${target}" aria-label="悬停或按住空格预览${label}">${ic(target === 'bar' ? 'panelBottom' : 'panelRight', 16)}</button>`;
      };
      const metricGroup = (group, master, heading) => {
        const dock = group === 'dockMetrics';
        const entries = Object.entries(prefs[group]);
        const count = entries.filter(([,on]) => on).length;
        const labels = { speed: '生成速度', cache: '缓存命中率', reset: dock ? '重置倒计时 / 短时额度' : '重置倒计时', context: '上下文', quota: '剩余额度' };
        return `<section class="pm-card pm-meters">
          <div class="pm-card-head">
            <h3><label for="pm-${master}">${heading}</label></h3>
            ${prefs[master] ? previewButton(dock ? 'quota' : 'bar', heading) : ''}
            <input id="pm-${master}" type="checkbox" role="switch" data-pref-bool="${master}" ${prefs[master] ? 'checked' : ''}>
          </div>
          ${prefs[master] ? `<div class="pm-sub-note">已开 ${count} / ${entries.length} · 至少保留 2 项 · ${count === 2 ? '先开启其他项即可替换' : dock ? '从左到右，逐行排列' : '按顺序从左到右显示'}</div>
          ${entries.map(([k,on],i) => `<div class="pm-srow">
            <label><input type="checkbox" role="switch" data-group="${group}" data-pref-metric="${k}" ${on ? 'checked' : ''} ${on && count <= 2 ? 'disabled' : ''}>${labels[k]}</label>
            <span class="pm-pm-acts">${[-1,1].map(d => `<button type="button" class="pm-pm-act" data-group="${group}" data-move-metric="${k}" data-dir="${d}" aria-label="${d < 0 ? '上移' : '下移'}${labels[k]}" title="${d < 0 ? '上移' : '下移'}" ${entries[i+d] ? '' : 'disabled'}>${ic(d < 0 ? 'up' : 'down', 13)}</button>`).join('')}</span>
          </div>`).join('')}` : ''}
        </section>`;
      };
      const layoutHtml = `
        <section class="pm-card">
          <div class="pm-card-head"><h3>浮窗与界面模块</h3>${previewButton('dock', '右侧浮窗')}</div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>抽屉舒适模式</span><input type="checkbox" role="switch" data-pref-bool="drawerComfort" ${prefs.drawerComfort ? 'checked' : ''}></label>
            <div class="pm-sub-note">放大抽屉文字和操作区，增加行间距。主工作区缩放保持不变。</div>
            <label class="pm-srow"><span>右侧悬浮概览卡</span><input type="checkbox" role="switch" data-pref-bool="rightDock" ${prefs.rightDock !== false ? 'checked' : ''}></label>
            <label class="pm-srow"><span>显示任务进度 3D 球</span><input type="checkbox" role="switch" data-pref-bool="showTaskOrb" ${prefs.showTaskOrb !== false ? 'checked' : ''} ${prefs.rightDock ? '' : 'disabled'}></label>
            <label class="pm-srow"><span>右侧栏收起时显示对话内执行轨</span><input type="checkbox" role="switch" data-pref-bool="showTurnCard" ${prefs.showTurnCard !== false ? 'checked' : ''}></label>
            <label class="pm-srow"><span>在回复旁显示用量、速度和估算费用</span><input type="checkbox" role="switch" data-pref-bool="turnFooterStats" ${prefs.turnFooterStats !== false ? 'checked' : ''}></label>
            <label class="pm-srow"><span>右侧轮次导轨与书签</span><input type="checkbox" role="switch" data-pref-bool="turnRail" ${prefs.turnRail ? 'checked' : ''}></label>
            <label class="pm-srow"><span>输入框上方 Git 分支栏</span><input type="checkbox" role="switch" data-pref-bool="showGitBar" ${prefs.showGitBar ? 'checked' : ''}></label>
            <label class="pm-srow"><span>沉浸专注模式（隐藏侧栏 · Alt+Z）</span><input type="checkbox" role="switch" data-pref-bool="focusMode" ${prefs.focusMode ? 'checked' : ''}></label>
            <div class="pm-div"></div>
            <div class="pm-srow">
              <span>对话阅读栏宽</span>
              <div class="pm-mini-seg">
                ${Object.entries(READING_WIDTHS || {}).map(([id, rw]) => `<button type="button" data-rwidth-pick="${id}" aria-pressed="${(prefs.readingWidth || 'standard') === id}">${rw.name.split(' ')[0]}</button>`).join('')}
              </div>
            </div>
            <div class="pm-srow">
              <span>状态条形态（Alt+B）</span>
              <div class="pm-mini-seg">
                <button type="button" data-barmode-pick="inline" aria-pressed="${prefs.barMode === 'inline'}">底栏</button>
                <button type="button" data-barmode-pick="floating" aria-pressed="${prefs.barMode === 'floating'}">悬浮条</button>
              </div>
            </div>
            <div class="pm-srow">
              <span>首页工作台</span>
              <div class="pm-mini-seg">
                <button type="button" data-homemode-pick="studio" aria-pressed="${prefs.homeMode === 'studio'}">双栏</button>
                <button type="button" data-homemode-pick="pill" aria-pressed="${prefs.homeMode === 'pill'}">单行</button>
                <button type="button" data-homemode-pick="off" aria-pressed="${prefs.homeMode === 'off'}">隐藏</button>
              </div>
            </div>
          </div>
        </section>
        ${metricGroup('dockMetrics','showDockMetrics','右栏额度卡片')}
        ${metricGroup('metrics','showInlineBar','底栏与悬浮条')}

        <section class="pm-card">
          <div class="pm-card-head"><h3>侧栏进度</h3></div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>分组、项目与会话状态图标</span><input type="checkbox" role="switch" data-pref-bool="sidebarBadges" ${prefs.sidebarBadges !== false ? 'checked' : ''}></label>
            <div class="pm-div"></div>
            ${sidebarMotion('groupDots', '折叠分组 · 气泡动画', '动画强度')}
            <div class="pm-div"></div>
            ${sidebarMotion('statusRing', '项目与会话 · 气泡动画', '动画强度')}
            <div class="pm-sub-note">关闭动画或将强度调至 0 时保留静态图标。关闭状态图标可恢复原生显示。</div>
          </div>
        </section>

        <section class="pm-card${this.openDropdown === 'codeFont' ? ' is-dd-open' : ''}">
          <div class="pm-card-head"><h3>阅读字体与排版样式</h3></div>
          <div class="pm-settings-grid">
            <div class="pm-srow"><span>等宽代码字体</span>
              <div class="pm-dd" data-dd-id="codeFont" data-open="${this.openDropdown === 'codeFont'}">
                <button type="button" class="pm-dd-trigger" data-dd-toggle="codeFont" aria-haspopup="listbox" aria-expanded="${this.openDropdown === 'codeFont'}" aria-label="等宽代码字体">
                  <span class="pm-dd-val"><b>${esc(CODE_FONTS[prefs.codeFont]?.name || CODE_FONTS.system?.name || '系统默认')}</b></span>
                  ${ic('chevronDown', 12)}
                </button>
                ${this.openDropdown === 'codeFont' ? `
                  <div class="pm-dd-menu" role="listbox" data-dd-menu="codeFont" aria-label="等宽代码字体">
                    ${Object.entries(CODE_FONTS).map(([id, f]) => {
                      const sel = (prefs.codeFont || 'system') === id;
                      return `<button type="button" class="pm-dd-opt" role="option" data-dd-pick="codeFont" data-dd-val="${esc(id)}" aria-selected="${sel}">
                        <span class="pm-dd-ol">${esc(f.name)}</span>
                        <span class="pm-dd-or">${sel ? ic('check', 11) : ''}</span>
                      </button>`;
                    }).join('')}
                  </div>` : ''}
              </div>
            </div>
          </div>
          ${this.renderSlider({ key: 'fontScale', label: '主工作区缩放', min: 85, max: 120, value: prefs.fontScale || 100, unit: '%' })}
          <div class="pm-fold" data-open="${Boolean(cssEditorOpen)}">
            <button type="button" class="pm-fold-head" data-toggle-css-editor aria-expanded="${Boolean(cssEditorOpen)}">
              <span>自定义 CSS 与阅读排版预设</span>
              <span class="pm-fold-r"><span>${(prefs.customCss || '').trim() ? '已自定义' : '默认'}</span>${ic('chevronDown', 12)}</span>
            </button>
            ${cssEditorOpen ? `
              <div class="pm-grid-2">
                ${Object.entries(CSS_PRESETS).map(([id, c]) => `<button type="button" class="pm-pill-btn" data-css-preset="${id}">${esc(c.name)}</button>`).join('')}
              </div>
              <textarea class="pm-css-box" rows="3" data-pref-css="1" placeholder="输入自定义 CSS，实时生效…">${esc(prefs.customCss || '')}</textarea>
            ` : ''}
          </div>
        </section>
      `;

      const curFps = Number(prefs.fpsCap ?? 60);
      const gSec = ['chat', 'perf', 'diag'].includes(this.guardSec) ? this.guardSec : 'chat';
      const guardChatHtml = `
        <section class="pm-card">
          <div class="pm-card-head"><h3>${ic('shield', 13)}上下文管理</h3></div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>上下文占用达到 75% 时在顶部提醒交接</span><input type="checkbox" role="switch" data-pref-bool="ctxGuard" ${prefs.ctxGuard !== false ? 'checked' : ''}></label>
            <div class="pm-srow">
              <span>达到设定比例 3 秒后自动压缩（/compact）</span>
              <div class="pm-mini-seg" style="flex-shrink:0">
                ${[[0, '关'], [75, '75%'], [80, '80%'], [85, '85%'], [90, '90%']].map(([v, lbl]) => `<button type="button" data-autocompact-pick="${v}" aria-pressed="${Number(prefs.autoCompactThreshold || 0) === v}">${lbl}</button>`).join('')}
              </div>
            </div>
            <label class="pm-srow"><span>切会话自动暂存未发送草稿（纯内存）</span><input type="checkbox" role="switch" data-pref-bool="sessionDraftGuard" ${prefs.sessionDraftGuard !== false ? 'checked' : ''}></label>
            <label class="pm-srow"><span>缓存命中率骤降时提醒（首轮和压缩后除外）</span><input type="checkbox" role="switch" data-pref-bool="cacheDropGuard" ${prefs.cacheDropGuard !== false ? 'checked' : ''}></label>
          </div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head"><h3>对话交互增强</h3></div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>对话与素材右键增强（Shift+右键原生）</span><input type="checkbox" role="switch" data-pref-bool="contextMenu" ${prefs.contextMenu !== false ? 'checked' : ''}></label>
            <label class="pm-srow"><span>长代码块 (≥28 行) 吸顶折叠</span><input type="checkbox" role="switch" data-pref-bool="codeFold" ${prefs.codeFold ? 'checked' : ''}></label>
            <label class="pm-srow"><span>划选正文弹出引用追问</span><input type="checkbox" role="switch" data-pref-bool="selectionQuote" ${prefs.selectionQuote ? 'checked' : ''}></label>
          </div>
        </section>
      `;

      const perf = surfState.perf || {};
      const sys = this.telemetry?.host?.sys || null;
      const memTotal = sys?.memTotalGb || perf.deviceMemoryGb || 0;
      const memUsed = sys?.memUsedGb || 0;
      const memPct = sys?.memUsedPct ?? null;
      const memWarn = (memPct != null && memPct >= 85) || (memTotal > 0 && memTotal <= 8);
      const scaleDrop = Number(perf.autoScale || 1) < 0.92;
      const perfRec = (() => {
        if (perf.gpuTier === 'software' || (memPct != null && memPct >= 88) || (memTotal > 0 && memTotal <= 8)) {
          return { fps: 30, qual: 'smooth', title: '轻载省电优先', reason: memWarn ? '当前内存余量偏紧' : '软件渲染/轻载设备' };
        }
        if (perf.gpuTier === 'high' && (memTotal === 0 || memTotal >= 16) && (memPct == null || memPct < 82)) {
          const topFps = (!scaleDrop && (memTotal >= 24 || memTotal === 0) && (memPct == null || memPct < 75)) ? 120 : 90;
          return { fps: scaleDrop ? 60 : topFps, qual: 'balanced', title: scaleDrop ? '稳帧优先建议' : '独显宽裕推荐', reason: scaleDrop ? '检测到动态壁纸轻度降档' : '独显与内存充裕' };
        }
        if (perf.gpuTier === 'mid') {
          return { fps: scaleDrop ? 30 : 60, qual: 'balanced', title: '均衡流畅推荐', reason: scaleDrop ? '检测到轻度降档' : '适合均衡画质' };
        }
        return { fps: 60, qual: 'smooth', title: '核显顺滑推荐', reason: '兼顾流畅与低功耗' };
      })();
      const recQualName = WALL_QUALITIES[perfRec.qual].name;
      const perfMatched = curFps === perfRec.fps && (prefs.wallQuality || 'balanced') === perfRec.qual;
      const memReadout = memPct != null
        ? `${memUsed.toFixed(1)} / ${Math.round(memTotal)}G`
        : (memTotal > 0 ? `≥${Math.round(memTotal)} GB` : '等待后台连接');
      const fpsReadout = perf.actualFps != null
        ? `${perf.actualFps} FPS${scaleDrop ? ` · 降档${Math.round(perf.autoScale * 100)}%` : ''}`
        : (AMBIENT_SCENES?.[prefs.wallpaper] ? '已休眠 0 FPS' : '静态壁纸');

      const guardPerfHtml = `
        <section class="pm-card">
          <div class="pm-card-head"><h3>${ic('bell', 13)}通知与触音反馈</h3></div>
          <div class="pm-settings-grid">
            <label class="pm-srow"><span>后台失焦与多会话并行提醒</span><input type="checkbox" role="switch" data-pref-bool="notifyDesktop" ${prefs.notifyDesktop !== false ? 'checked' : ''}></label>
            <div class="pm-srow">
              <span>后台完工极简柔音</span>
              <div class="pm-srow-right">
                <button type="button" class="pm-mini-act" data-test-chime>${ic('volume', 11)}<span>试听</span></button>
                <input type="checkbox" role="switch" aria-label="后台完工极简柔音" data-pref-bool="notifySound" ${prefs.notifySound !== false ? 'checked' : ''}>
              </div>
            </div>
            <div class="pm-srow">
              <span>交互机械微触音（腕表阻尼）</span>
              <div class="pm-srow-right">
                <button type="button" class="pm-mini-act" data-test-tactile>${ic('volume', 11)}<span>试听</span></button>
                <input type="checkbox" role="switch" aria-label="交互机械微触音" data-pref-bool="tactileSound" ${prefs.tactileSound ? 'checked' : ''}>
              </div>
            </div>
            <label class="pm-srow"><span>后台完工窗口标题提醒</span><input type="checkbox" role="switch" data-pref-bool="unreadBadge" ${prefs.unreadBadge ? 'checked' : ''}></label>
          </div>
        </section>

        <section class="pm-card">
          <div class="pm-card-head"><h3>${ic('zap', 13)}节能与性能帧率</h3></div>
          <div class="pm-settings-grid">
            <div class="pm-srow">
              <span>动效帧率档位</span>
              <div class="pm-mini-seg" style="flex-shrink:0">
                ${[[30, '30'], [60, '60'], [90, '90'], [120, '120'], [0, '原生']].map(([v, lbl]) => `<button type="button" data-fpscap-pick="${v}" aria-pressed="${curFps === v}">${lbl}</button>`).join('')}
              </div>
            </div>
          </div>
          ${this.renderSlider({ key: 'fpsCap', label: '自定义帧率上限', min: 24, max: 144, value: curFps === 0 ? 120 : curFps, unit: ' FPS', displayText: curFps === 0 ? '原生刷新' : `${curFps} FPS` })}
          <div class="pm-div"></div>
          <div class="pm-settings-grid">
            <label class="pm-srow pm-busy-rim"><span>后台限帧</span><input type="checkbox" role="switch" data-pref-bool="limitBackgroundFps" ${prefs.limitBackgroundFps ? 'checked' : ''}></label>
            ${this.renderSlider({ key: 'backgroundFps', label: '后台帧率上限', min: 10, max: 120, value: prefs.backgroundFps, unit: ' FPS', dim: !prefs.limitBackgroundFps, disabled: !prefs.limitBackgroundFps })}
            <div class="pm-sub-note">窗口失焦但仍可见时，默认保持前台帧率。开启后取两个上限中的较低值。完全遮挡或最小化时始终暂停。</div>
          </div>
        </section>

        <section class="pm-card pm-perf-card" data-perf-advisor="true">
          <div class="pm-card-head">
            <h3>本机性能参考</h3>
            <span class="pm-perf-gpu" title="${esc(perf.gpuName || '图形设备')}">${esc(perf.gpuName || '默认图形设备')}</span>
          </div>
          <div class="pm-perf-grid">
            <div class="pm-perf-cell" data-tone="${memWarn ? 'warn' : 'ok'}">
              <small>系统内存${memPct != null ? ` · ${memPct}%` : ''}</small>
              <b>${esc(memReadout)}</b>
              ${memPct != null ? `<div class="pm-perf-bar"><i style="width:${Math.min(100, memPct)}%"></i></div>` : ''}
            </div>
            <div class="pm-perf-cell">
              <small>页面脚本内存</small>
              <b>${perf.jsHeapMb != null ? `${perf.jsHeapMb} MB` : '暂未测得'}</b>
            </div>
            <div class="pm-perf-cell" data-tone="${scaleDrop ? 'warn' : 'ok'}">
              <small>壁纸实测帧率</small>
              <b>${esc(fpsReadout)}</b>
            </div>
          </div>
          <div class="pm-perf-rec">
            <div class="pm-perf-rec-l">
              <b>${esc(perfRec.title)} · ${perfRec.fps} FPS + ${esc(recQualName)}</b>
              <small>${esc(perfRec.reason)} · 同步前台帧率和画质</small>
            </div>
            <button type="button" class="pm-perf-apply" data-apply-perf-rec data-rec-fps="${perfRec.fps}" data-rec-qual="${esc(perfRec.qual)}" ${perfMatched ? 'disabled' : ''}>
              ${perfMatched ? `${ic('check', 11)}<span>已达推荐</span>` : `${ic('sparkles', 11)}<span>一键应用</span>`}
            </button>
          </div>
        </section>
      `;

      const guardDiagHtml = `
        ${(() => {
          const hh = this.getHostHealth?.();
          if (!hh) return '';
          const a = hh.anchors || {};
          const stText = hh.overall === 'healthy' ? '界面识别正常' : (hh.overall === 'degraded' ? '部分功能受限' : '界面识别异常');
          const verStr = hh.codexVersion && hh.codexVersion !== 'unknown' ? `OpenAI Codex v${hh.codexVersion}` : '等待客户端版本探测';
          const items = [
            ['输入框', a.composer?.ok ? (a.composer.selector === 'fallback:editor-ancestor' ? 'warn' : 'true') : 'false', `选择器: ${a.composer?.selector || 'none'} (${a.composer?.w || 0}×${a.composer?.h || 0})`],
            ['编辑器', a.editor?.ok ? 'true' : 'false', `编辑区: ${a.editor?.tag || 'none'}`],
            ['侧栏入口', a.sidebar?.ok ? 'true' : 'false', a.sidebar?.ok ? 'Pulse 星台侧栏入口正常' : '未找到侧栏入口'],
            ['消息流', a.transcript?.ok ? 'true' : 'false', `当前识别 ${a.transcript?.turns || 0} 轮对话`],
            ['右侧避让', a.rightPane?.ok ? 'true' : 'false', a.rightPane?.dockVisible ? '右侧浮窗显示中' : '已自动避让或收起'],
            ['原生上下文图标', a.nativeCtxSlot?.ok ? 'true' : 'false', a.nativeCtxSlot?.ok ? '已找到原生上下文图标' : '未找到原生上下文图标']
          ];
          return `
        <section class="pm-card" data-host-health-card="true">
          <div class="pm-card-head">
            <h3>界面兼容性检查</h3>
            <span class="pm-diag-badge" data-st="${esc(hh.overall)}">${esc(stText)} · ${hh.okCount}/${hh.totalCount}</span>
          </div>
          <div class="pm-diag-meta">
            <span>客户端 <code>${esc(verStr)}</code></span>
            <span>窗口尺寸 <code>${esc(hh.viewport)}</code></span>
          </div>
          <div class="pm-diag-grid">
            ${items.map(([lbl, okState, tip]) => `<span class="pm-diag-pill" data-ok="${okState}" title="${esc(tip)}"><i></i>${esc(lbl)}</span>`).join('')}
          </div>
          <div class="pm-btn-row">
            <button type="button" class="pm-ghost-btn" data-recheck-health>${ic('pulse', 12)}<span>重新检测</span></button>
            <button type="button" class="pm-ghost-btn" data-copy-diag>${ic('clipboard', 12)}<span>复制诊断快照</span></button>
            <span class="pm-mirror-tag">更新后自动检查 · 诊断已脱敏</span>
          </div>
        </section>`;
        })()}

        <section class="pm-card">
          <div class="pm-card-head">
            <h3>快捷键与配置备份</h3>
            <span class="pm-pill-tag">${syncState.mirrored ? '本机已镜像' : '配置备份'}</span>
          </div>
          <div class="pm-kbd-grid">
            <div class="pm-kbd-item"><span>展开 / 收起面板</span><code>Alt+P</code></div>
            <div class="pm-kbd-item"><span>打开提示词库</span><code>Alt+J / ;;</code></div>
            <div class="pm-kbd-item"><span>跨会话历史搜</span><code>Alt+F</code></div>
            <div class="pm-kbd-item"><span>草稿加入待发队</span><code>Alt+Enter</code></div>
            <div class="pm-kbd-item"><span>沉浸专注模式</span><code>Alt+Z</code></div>
            <div class="pm-kbd-item"><span>显示 / 隐藏伙伴</span><code>Alt+M</code></div>
            <div class="pm-kbd-item"><span>内联 / 悬浮条</span><code>Alt+B</code></div>
            <div class="pm-kbd-item"><span>填入 /compact</span><code>Alt+K</code></div>
            <div class="pm-kbd-item"><span>刷新官方配额</span><code>Alt+R</code></div>
            <div class="pm-kbd-item"><span>跳轮 · 右键书签</span><code>Alt+↑/↓</code></div>
          </div>
          <div class="pm-div"></div>
          <div class="pm-grid-3">
            <button type="button" class="pm-ghost-btn" data-export-cfg>${ic('download', 12)}<span>导出配置</span></button>
            <button type="button" class="pm-ghost-btn" data-import-cfg>${ic('upload', 12)}<span>导入配置</span></button>
            <button type="button" class="pm-ghost-btn" data-reset-cfg aria-expanded="${!!this.resetAllPending}">${ic('reset', 12)}<span>恢复默认</span></button>
          </div>
          ${this.resetAllPending ? `<div class="pm-notice pm-prompt-decision" role="group" aria-label="确认恢复默认配置">
            <span>将重置所有偏好设置，当前词库也会恢复默认。建议先导出配置。</span>
            <button type="button" class="pm-mini-act" data-cancel-cfg>取消</button>
            <button type="button" class="pm-mini-act" data-confirm-cfg>确认恢复</button>
          </div>` : ''}
        </section>
      `;

      const guardHtml = `
        <div class="pm-slot-seg" role="tablist" aria-label="护航系统分组">
          <button type="button" role="tab" data-guard-sec="chat" aria-selected="${gSec === 'chat'}">对话护航</button>
          <button type="button" role="tab" data-guard-sec="perf" aria-selected="${gSec === 'perf'}">提醒与帧率</button>
          <button type="button" role="tab" data-guard-sec="diag" aria-selected="${gSec === 'diag'}">自检与备份</button>
        </div>
        ${gSec === 'perf' ? guardPerfHtml : (gSec === 'diag' ? guardDiagHtml : guardChatHtml)}
      `;

      this.body.innerHTML = this.renderSubbar([['theme', '主题配色'], ['wallpaper', '壁纸暗房'], ['layout', '排版浮窗'], ['guard', '护航系统']], sub)
        + (sub === 'wallpaper' ? wallpaperHtml : (sub === 'layout' ? layoutHtml : (sub === 'guard' ? guardHtml : themeHtml)));
      if (sub === 'layout') this.body.querySelectorAll('.pm-card-preview').forEach(this.bindPreview);
    }

    destroy() {
      if (this._liveRaf) { cancelAnimationFrame(this._liveRaf); this._liveRaf = 0; }
      if (this._liveCommitTimer) { clearTimeout(this._liveCommitTimer); this._liveCommitTimer = 0; }
      this._livePatch = {};
      this.endSort?.();
      this.stopDockPreview?.();
      window.removeEventListener('blur', this.stopDockPreview);
      if (this._onOutsidePointerDown) window.removeEventListener('pointerdown', this._onOutsidePointerDown, true);
      this.clearPromptHistory();
      clearTimeout(this._syncTimer);
      clearInterval(this._pomoTick);
      clearInterval(this._previewTick);
      this._taggedGreeting?.removeAttribute('data-pulse-home-greeting');
      this._taggedGreeting?.removeAttribute('data-pulse-home-compact');
      this._taggedGreeting = null;
      this.sidebarBtn?.remove();
      this.homeCard?.remove();
      this.hostNavStyle?.remove();
      this.backdrop?.remove();
    }
  }

  window.__CodexPulseWorkbench = { WorkbenchModalController, DEFAULT_QUICK_PROMPTS };
})();
