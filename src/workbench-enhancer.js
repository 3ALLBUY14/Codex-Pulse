// Codex Pulse v4.2 — Conversation, Quick Prompt Palette, Rail Bookmarks & Code Block Enhancer
// 1. Sticky Code Block Header + Line Count + 1-Click Fold/Expand (>=28 lines) + Word-Wrap + Copy
// 2. Right-Edge Turn Minimap Outline Rail + Bookmark Pinning (Right-Click / Shift+Click) + Hover Preview + Alt+Up/Down Jump + Scroll Top/Bottom + Export Chat Markdown
// 3. Composer Quick Prompt Command Palette (Alt+J / ;;) with Enter insert and opt-in Shift+Enter send
// 4. Text Selection Floating Quick-Quote Pill into Composer & Background Unread Title Reminder
(() => {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toEl = n => (n && n.nodeType === 3 ? n.parentElement : n);
  const isNonCompInput = e => e?.type === 'input' && e.isComposing === false && !/composition/i.test(String(e.inputType || ''));
  const SIDE_CHAT_SEL = '[role="tabpanel"][data-app-shell-tab-panel-controller="right"]:is([data-tab-id^="sidechat:"], [data-tab-id^="sidechat-loading:"]), div[data-work-side-chat]:not([data-work-side-chat="false"]), [data-side-chat]:not([data-side-chat="false"]), [data-sidechat]:not([data-sidechat="false"]), [data-btw]:not([data-btw="false"]), [data-side-conversation]:not([data-side-conversation="false"]), [data-rail-side-chat]:not([data-rail-side-chat="false"]), [data-pulse-side-chat="1"]';
  const SECONDARY_AREA_SEL = `${SIDE_CHAT_SEL}, [data-app-shell-focus-area="right-panel"], [data-app-shell-tab-strip-controller="right"], [data-pulse-right-panel="1"], [data-pulse-right-tabbar="1"], [data-pulse-secondary-composer="1"], [data-thread-summary-card-host], [data-summary-panel-variant], [data-app-action-review-scroll]`;
  const BOOKMARK_KEY = 'codex-pulse.v42.bookmarks';
  const QUEUE_MAX_CHARS = 4000;
  const BLOCK_TAGS = new Set(['P', 'DIV', 'LI', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
  const ATTACHMENT_NODE_SEL = 'img, video, audio, [data-attachment], [data-attachment-id], [data-composer-attachment], [data-composer-attachment-pill], [data-file-attachment], [data-image-attachment], [data-file-id], [data-testid*="attachment" i], [data-testid*="file-chip" i], [data-testid*="image-preview" i], [aria-label*="移除附件" i], [aria-label*="删除附件" i], [aria-label*="remove attachment" i], [aria-label*="remove file" i], [aria-label*="remove image" i]';
  const IMG_MIME_ORDER = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp'];
  const GRILL_HINT_RE = /^(\s*)\/g$/i;
  const GRILL_RE = /^(\s*)\/g(?:r)?ill[\s-]me(?=\s|$)/i;
  const GRILL_SP_RE = /^(\s*)(?:\/g|\/g(?:r)?ill[\s-]me)[ \u00a0]/i;
  const GRILL_TAB_RE = /^(\s*)(?:\/g|\/g(?:r)?ill[\s-]me)$/i;
  const GRILL_MODES = [
    ['快速确认', 'zap', '先问最关键的 1–3 个问题', '只问最关键的 1 到 3 个问题，推荐项放在首位。'],
    ['深度追问', 'layers', '逐项确认，解释推荐理由', '每次只问一个关键问题，推荐项放在首位并说明取舍，等我回答。优先使用提问卡。'],
    ['方案评审', 'shield', '检查风险，比较替代方案', '指出关键风险和隐含假设，对比替代方案并说明推荐理由。']
  ].map(([name, icon, desc, rule]) => ({
    name, icon, desc,
    text: `【需求追问·${name}】有 $pulse-grill 时请使用。先查上下文，跳过已知信息。${rule}发问后立即等待我的实际回复，不代答、不提前总结。发卡成功、预选和超时都不算回答。答完再汇总方案和验收标准，等我明确确认才动手。补充意见不算确认。`
  }));
  const grillHead = (raw,short=false) => {
    if (!raw.startsWith('【需求追问·')) return null;
    const normalized = raw.replace(/^([^\n】]+】有)\s*(?:Pulse\s*需求追问|需求追问|\$pulse-grill)\s*时请使用。/,'$1 $pulse-grill 时请使用。');
    for (const {name,text,icon} of GRILL_MODES) {
      if (normalized.startsWith(text)) return {name,icon,text,n:raw.length-normalized.length+text.length};
      // Native 60-character auto-titles end in a display ellipsis, including the stored index entry.
      if (short && normalized.length>=48 && text.startsWith(normalized.replace(/(?:…|\.{3})$/,''))) return {name,n:0};
    }
    return null;
  };
  const ic = (name, size = 13) => window.__CodexPulseIcons?.ic(name, size) || '';
  const LEGACY_PAL_ICON = { '🔍': 'search', '📐': 'compass', '🧪': 'flask', '🧹': 'compress', '📋': 'clipboard', '✦': 'sparkles', '⤓': 'download' };
  const palIconSvg = raw => {
    const key = LEGACY_PAL_ICON[raw] || (window.__CodexPulseIcons?.PATHS?.[raw] ? raw : 'sparkles');
    return ic(key, 13);
  };

  function shortHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'c_' + (h >>> 0).toString(36);
  }

  class WorkbenchEnhancerController {
    constructor({ shadowRoot, statusCard, getPrompts, getTelemetry, getActiveUiThread, getGitDiff, onTriggerSlash, onSearchSessions, onQueueAutoSendChange, onBookmarksChange, onNotify, onSaveExportFile, onFeedPet, onOpenDrawer, onOpenTurnAudit, onReviewGit, onToggleFocus, onMenuOpen, onTactile, onAutoCompactToggle, onTriggerHostShortcut, onManualCompactStateChange } = {}) {
      this.destroyed = false;
      this.shadow = shadowRoot;
      this.statusCard = statusCard || null;
      this.getPrompts = getPrompts || (() => []);
      this.getTelemetry = getTelemetry || (() => null);
      this.getActiveUiThread = getActiveUiThread || null;
      this.getGitDiff = getGitDiff || (() => null);
      this.onTriggerSlash = onTriggerSlash || null;
      this.onSearchSessions = onSearchSessions || null;
      this.onQueueAutoSendChange = onQueueAutoSendChange || null;
      this.onBookmarksChange = onBookmarksChange || null;
      this.onNotify = onNotify || null;
      this.onSaveExportFile = onSaveExportFile || null;
      this.onFeedPet = onFeedPet || null;
      this.onOpenDrawer = onOpenDrawer || null;
      this.onOpenTurnAudit = onOpenTurnAudit || null;
      this.onReviewGit = onReviewGit || null;
      this.onToggleFocus = onToggleFocus || null;
      this.onMenuOpen = onMenuOpen || null;
      this.onTactile = onTactile || null;
      this.onAutoCompactToggle = onAutoCompactToggle || null;
      this.onTriggerHostShortcut = onTriggerHostShortcut || null;
      this.onManualCompactStateChange = onManualCompactStateChange || null;
      this._manualCompactJobs = new Map();
      this._manualCompactAcquiring = new Set();
      this._manualCompactFlash = new Map();
      this._manualCompactSuppressedTurn = new Map();
      this._recentAutoCompactSubmit = new Map();
      this._manualCompactSlowMs = 60000;
      this._manualCompactTimeoutMs = 5 * 60000;
      this._onManualCompactPageHide = () => this._releaseAllManualCompactJobs();
      window.addEventListener('pagehide', this._onManualCompactPageHide);
      this._sideChatTimer = 0;
      this._sideChatPollTimer = 0;
      this._sideComposing = false;
      this._pasteSeq = 0;
      this._pendingPaste = null;
      this._palComposing = false;
      this.codeFold = true;
      this.turnRail = true;
      this.selectionQuote = true;
      this.unreadBadge = true;
      this.sidebarBadges = true;
      this.queueAutoSend = false;
      this.sessionDraftGuard = true;
      this.turnFooterStats = true;
      this.contextMenu = true;
      this.tokenBasis = 'total';
      this.unit = 'm';
      this.currency = 'usd';
      this.autoCompactThreshold = 0;
      this._autoCompactHandled = new Map();
      this._autoCompactTimer = 0;
      this._autoCompactEndAt = 0;
      this._autoCompactThread = '';
      this._autoCompactEditor = null;
      this._autoCompactPct = 0;
      this._busyThreadKey = '';
      this._lastPhaseKey = '';
      this._ctxSnap = null;
      this.sessionDrafts = new Map();
      this._manualOnlyDrafts = new Set();
      this._sendAttemptDrafts = new Map();
      this._newChatBackup = null;
      this._lastMainEd = null;
      this.activeSessionKey = '';
      this._restoreTimer = 0;
      this._draftInputSuppressed = 0;
      this._isComposing = false;
      this.turnNodes = [];
      this.activeTurnIdx = -1;
      this.bookmarkStore = this.loadBookmarks();
      this.paletteOpen = false;
      this.paletteMode = 'prompts'; // 'prompts' | 'history'
      this.paletteTrigger = 'hotkey'; // 'hotkey' | 'semicolon'
      this.paletteQuery = '';
      this.paletteItems = [];
      this.paletteIdx = 0;
      this.paletteTargetEd = null;
      this.paletteSideScope = null;
      this.paletteSideScopeKey = '';
      this._selSideScope = null;
      this._selSideScopeKey = '';
      this.historyHits = [];
      this.historyMeta = { scannedCount: 0, elapsedMs: 0, loading: false, notice: '' };
      this._searchTimer = 0;
      this._searchSeq = 0;
      this._activeSearchReqId = '';
      this.draftQueue = [];
      this._queueReadySessions = new Set();
      this.queueExpanded = false;
      this.queueReadyHighlight = false;
      this._autoSendTimer = 0;
      this._autoSendEndAt = 0;
      this._autoSendSessionKey = '';
      this._autoSendEditor = null;
      this._autoSendItemId = '';
      this._pendingSubmit = null;
      this._quoteState = null;
      this._quoteTriggerBtn = null;
      this._quoteCapEls = { main: null, side: null };
      this._quoteStyleEls = { main: null, side: null };
      this._quoteRuleSigs = { main: '', side: '' };
      this._quoteEnds = new WeakMap();
      this._qDrafts = new Map();
      this._qPending = new Map();
      this._qViews = new Map();
      this._qLocations = this._qRead();
      this._quoteRaf = 0;
      this._lastRenderedQueueKey = '';
      this.baseTitle = document.title || 'Codex';
      this.hasUnread = false;
      this.lastPhase = 'idle';
      this._sbErrFlashed = new Map();
      this._sbMidnightTimer = 0;
      this._sbDayKey = '';
      this._sbCardRows = new WeakMap();
      const openAttr = ':is([aria-expanded="true"],[data-state="open"],[data-open]:not([data-open="false"]),[data-popup-open]:not([data-popup-open="false"]))';
      this._sbMenuSel = `:is(.ms-2,[data-pulse-sb-slot],[data-sidebar-preview-action]) ${openAttr},[aria-haspopup]${openAttr}`;
      const rowFor = t => toEl(t)?.closest?.('[data-pulse-sb-row]');
      const actionZone = '[data-sidebar-preview-action],[data-pulse-sb-slot]';
      const hideCard = () => { if (this.statusCard?.side === 'left') this.statusCard.hide(); };
      const openSbCard = e => {
        if (!this.sidebarBadges || this.destroyed) return;
        const tgt = toEl(e.target), row = rowFor(tgt);
        if (!row) return;
        const focus = e.type === 'focusin';
        const menu = this._syncSbMenu(row);
        const action = tgt.closest(actionZone);
        const ring = tgt.closest('.pulse-sb-badge');
        // Latch actions until row exit. Approaching from the right must leave the
        // full date and the ring reachable, including across the row padding.
        if (focus && !action && tgt.matches(':focus-visible')) row.removeAttribute('data-pulse-sb-actions');
        if (!menu && (focus ? action : !action && !ring && e.clientX < row.querySelector('.pulse-sb-date')?.getBoundingClientRect().left)
            && row.querySelector('[data-sidebar-preview-action] button,[data-pulse-sb-slot] button')) {
          row.toggleAttribute('data-pulse-sb-actions', true);
        }
        if (menu || action || row.hasAttribute('data-pulse-sb-actions') || (!focus && !ring)) {
          hideCard();
          return;
        }
        const meta = this._sbCardRows.get(row);
        if (!meta || (meta.st !== 'error' && meta.st !== 'stopped')) return;
        const tid = String(row.dataset.sidebarArchiveThreadId || row.dataset.appActionSidebarThreadId || '').trim().toLowerCase().replace(/^local:/, '');
        if (meta.tid && tid !== meta.tid) return;
        this.statusCard?.show({ anchor: row, threadId: meta.tid, status: meta.st, telemetry: this.getTelemetry?.(), side: 'left', mode: focus ? 'focus' : 'hover' });
      };
      const leaveSbRow = e => {
        const row = rowFor(e.target);
        if (!row || (e.relatedTarget?.nodeType && row.contains(e.relatedTarget))) return;
        if (e.type === 'focusout' ? !row.matches(':hover') : !row.querySelector('button:focus-visible')) {
          row.removeAttribute('data-pulse-sb-actions');
        }
        if (this.statusCard?.anchor === row && (e.type === 'focusout' || this.statusCard.mode === 'hover')) hideCard();
      };
      this._onSbEnter = openSbCard;
      this._onSbLeave = leaveSbRow;
      this._onSbPointerDown = e => {
        hideCard();
        if (toEl(e.target)?.closest?.('[data-app-action-sidebar-thread-row] :is([data-sidebar-preview-action],.ms-2,button)')) {
          queueMicrotask(() => { if (!this.destroyed && this._lastSbTel) this.syncSidebarBadges(this._lastSbTel, true); });
        }
      };
      document.addEventListener('pointerover', this._onSbEnter, true);
      document.addEventListener('pointerout', this._onSbLeave, true);
      document.addEventListener('focusin', openSbCard, true);
      document.addEventListener('focusout', leaveSbRow, true);
      document.addEventListener('pointerdown', this._onSbPointerDown, true);
      this.injectHostEnhancerCss();
      this.mountShadowWidgets();
    }

    loadBookmarks() {
      try {
        const raw = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || '{}');
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
      } catch {}
      return {};
    }

    saveBookmarks() {
      try {
        const keys = Object.keys(this.bookmarkStore);
        while (keys.length > 30) {
          delete this.bookmarkStore[keys.shift()];
        }
        localStorage.setItem(BOOKMARK_KEY, JSON.stringify(this.bookmarkStore));
      } catch {}
      this.onBookmarksChange?.(this.getBookmarkStore());
    }

    getBookmarkStore() {
      const out = {};
      for (const [k, v] of Object.entries(this.bookmarkStore || {})) {
        if (Array.isArray(v) && v.length) out[k] = v.filter(n => Number.isInteger(n) && n >= 0).slice(0, 40);
      }
      return out;
    }

    mergeBookmarkStore(remote) {
      if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return false;
      let changed = false;
      for (const [k, v] of Object.entries(remote)) {
        if (!Array.isArray(v) || !v.length) continue;
        if (!Array.isArray(this.bookmarkStore[k]) || !this.bookmarkStore[k].length) {
          this.bookmarkStore[k] = v.filter(n => Number.isInteger(n) && n >= 0).slice(0, 40);
          changed = true;
        }
      }
      if (changed) {
        try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify(this.bookmarkStore)); } catch {}
        if (this.rail) this.rail._sig = '';
        this.scanDom();
      }
      return changed;
    }

    detectTurnRole(el, idx) {
      if (el?.hasAttribute?.('data-local-conversation-user-anchor')) return 'user';
      if (el?.hasAttribute?.('data-response-update-item')) return 'assistant';
      return el?.getAttribute?.('data-conversation-role')
        || el?.getAttribute?.('data-message-author-role')
        || (idx % 2 === 0 ? 'user' : 'assistant');
    }

    cleanTurnText(el, preserveNewlines = false) {
      if (!el) return '';
      const clone = el.cloneNode(true);
      clone.querySelectorAll?.('.pulse-code-bar, [data-conversation-role]').forEach(b => {
        if (b.classList?.contains('pulse-code-bar') || (b.textContent || '').trim().length <= 16) b.remove();
      });
      let txt = String(clone.innerText || '');
      txt = txt.replace(/^(?:今天|昨天|\d{1,2}[:/]\d{2})?\s*(?:你说：|ChatGPT\s*说：(?:ChatGPT)?)\s*/i, '');
      return preserveNewlines ? txt.trim() : txt.replace(/\s+/g, ' ').trim();
    }

    getConversationKey() {
      const title = (document.title || 'Codex').replace(/^\(✓ 新回复\)\s*/, '').trim();
      const first = this.turnNodes[0] ? this.cleanTurnText(this.turnNodes[0]).slice(0, 24) : '';
      return shortHash(`${title}|${first}`);
    }

    getBookmarksForCurrent() {
      const key = this.getConversationKey();
      const arr = this.bookmarkStore[key];
      return new Set(Array.isArray(arr) ? arr.filter(n => Number.isInteger(n) && n >= 0) : []);
    }

    toggleBookmark(idx) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= this.turnNodes.length) return false;
      const key = this.getConversationKey();
      const set = this.getBookmarksForCurrent();
      let pinned = false;
      if (set.has(idx)) {
        set.delete(idx);
      } else {
        set.add(idx);
        pinned = true;
      }
      const sorted = [...set].sort((a, b) => a - b);
      if (sorted.length) this.bookmarkStore[key] = sorted;
      else delete this.bookmarkStore[key];
      this.saveBookmarks();
      if (this.rail) this.rail._sig = '';
      this.scanDom(true);
      this.onNotify?.({ icon: 'star', tone: pinned ? 'ok' : 'info', text: pinned ? `已收藏第 ${idx + 1} 轮书签` : `已取消第 ${idx + 1} 轮书签` });
      return pinned;
    }

    jumpNextBookmark() {
      const sorted = [...this.getBookmarksForCurrent()].filter(i => i < this.turnNodes.length).sort((a, b) => a - b);
      if (!sorted.length) return false;
      const next = sorted.find(i => i > this.activeTurnIdx) ?? sorted[0];
      return this.jumpToTurn(next);
    }

    injectHostEnhancerCss() {
      document.getElementById('codex-pulse-enhancer-css')?.remove();
      const st = document.createElement('style');
      st.id = 'codex-pulse-enhancer-css';
      st.textContent = window.__CodexPulseIcons.bubbleCss + `
        [data-pulse-turn-list="1"]{padding-bottom:var(--cp-pet-clearance,88px)!important}
        [data-pulse-turn-list="1"][data-pulse-has-turn-card="1"]{padding-bottom:0!important}
        /* The annotation portal has its own decoration behind the translated row. */
        [data-cp-shell],[data-cp-shell] :where(:not([data-cp-join],[data-cp-join] *)){visibility:hidden!important}
        [data-cp-join]{
          visibility:visible!important;pointer-events:auto!important;
          box-sizing:border-box!important;display:flex!important;align-items:center!important;gap:2px!important;
          width:max-content!important;max-width:none!important;height:36px!important;
          padding:3px calc(3px + var(--cp-jpad,0px)) 3px 3px!important;
          translate:var(--cp-jx,0px) var(--cp-jy,0px)!important;animation:none!important;transition:none!important;
          background:var(--cp-jbg)!important;color:var(--cp-jink)!important;
          border:1px solid color-mix(in srgb,currentColor 12%,transparent)!important;border-radius:18px!important;
          box-shadow:0 4px 16px #1112!important;white-space:nowrap!important
        }
        [data-cp-join=wrap]{height:68px!important;min-width:200px!important;padding-bottom:35px!important;justify-content:center!important}
        [data-cp-join] :is(div,span,button){background:transparent!important;border:none!important;box-shadow:none!important;color:inherit!important;font:500 12px/1.2 'Segoe UI',system-ui,sans-serif!important}
        [data-cp-join] :is(button,[role=button],[role=menuitem]){display:inline-flex!important;align-items:center!important;height:28px!important;padding:0 9px!important;border-radius:14px!important}
        [data-cp-join] :is(button,[role=button],[role=menuitem]):hover{background:color-mix(in srgb,currentColor 7%,transparent)!important}
        [data-cp-fold]{display:none!important}
        .cp-sent-refs{white-space:pre-wrap;overflow-wrap:anywhere}
        .cp-sent-refs button{display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:color-mix(in srgb,currentColor 5%,transparent);border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:99px;font-size:.88em;line-height:1.6;color:inherit;cursor:pointer;padding:1px 9px;margin:2px 4px 4px 0}
        .cp-sent-refs button[aria-expanded=true]{font-weight:600}
        [data-pulse-qhost="1"]{padding-top:var(--cp-qstrip-h,32px)!important;position:relative!important}
        [data-codex-composer-root] [data-composer-attachments-scroll-container]{padding:4px 12px!important}
        [data-codex-composer-root] [data-composer-attachments-row]{gap:4px!important;align-items:center!important}
        [data-codex-composer-root] [data-pulse-file-thumb]{
          position:relative;box-sizing:border-box;display:block;isolation:isolate;cursor:default;font-size:0!important;
          padding:0!important;background:color-mix(in srgb,currentColor 5%,transparent);
          border:1px solid color-mix(in srgb,currentColor 16%,transparent);
          &:is(:hover,:focus-within){border-color:color-mix(in srgb,currentColor 45%,transparent)}
          &>:not([data-pulse-img-rm]){width:100%!important;height:100%!important;max-height:100%;overflow:hidden!important;border-radius:5px!important;opacity:0}
          & button:not([data-pulse-img-rm]){position:absolute!important;inset:0;z-index:1;height:100%!important;width:100%!important;padding:0!important}
          &::before,&::after{content:"";position:absolute;pointer-events:none;left:50%;transform:translateX(-50%);color:inherit}
          &::before{top:4px;width:13px;height:15px;background:currentColor;opacity:.84;
            clip-path:polygon(0 0,66% 0,100% 31%,100% 100%,0 100%,0 0,10% 9%,10% 91%,90% 91%,90% 36%,55% 36%,55% 9%,10% 9%,0 0)}
          &::after{content:attr(data-pulse-file-thumb);bottom:2px;font:650 8px/1.15 system-ui,sans-serif;letter-spacing:.12px}
          &[data-pulse-file-thumb=""]::before{top:8px;width:14px;height:17px}
        }
        [data-codex-composer-root] [data-pulse-img-thumb] img{width:100%!important;height:100%!important;object-fit:cover;border-radius:6px}
        [data-codex-composer-root] [data-pulse-img-surf] .truncate{display:none!important}
        [data-codex-composer-root] [data-composer-attachments-row]>:is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]){width:34px!important;height:34px!important;min-width:34px!important;min-height:34px!important;border-radius:6px!important;flex:none!important;overflow:visible!important}
        [data-codex-composer-root] [data-composer-attachments-row]>[data-pulse-img-thumb="1"]>button:not([data-pulse-img-rm="1"]){padding:0!important;border:0!important;background:transparent!important;width:100%!important;height:100%!important;border-radius:6px!important;overflow:hidden!important;display:block!important}
        [data-codex-composer-root] [data-pulse-img-surf="1"]{display:block!important;width:100%!important;height:100%!important;border-radius:6px!important;overflow:hidden!important}
        [data-codex-composer-root] :is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]) [data-pulse-img-rm="1"]{position:absolute!important;top:-4px!important;right:-4px!important;width:16px!important;height:16px!important;min-width:16px!important;min-height:16px!important;z-index:3!important;border-radius:99px!important;box-shadow:0 1px 4px rgba(0,0,0,0.45)!important}
        [data-codex-composer-root] :is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]):hover [data-pulse-img-rm="1"],
        [data-codex-composer-root] :is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]):focus-within [data-pulse-img-rm="1"],
        [data-codex-composer-root] :is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]) [data-pulse-img-rm="1"]:focus-visible{opacity:1!important;pointer-events:auto!important}
        [data-codex-composer-root] :is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]) [data-pulse-img-rm="1"]:focus-visible{outline:2px solid var(--cp-accent,#9aa6cc)!important;outline-offset:1px!important}
        html[data-pulse-light] [data-codex-composer-root] :is([data-pulse-file-thumb],[data-pulse-img-thumb="1"]) [data-pulse-img-rm="1"]{box-shadow:0 1px 3px rgba(24,24,27,0.22)!important}
        pre[data-pulse-code="1"]{
          position:relative;border-radius:10px!important;overflow:hidden;
          border:1px solid rgba(255,255,255,0.085)!important;
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.045),0 4px 16px rgba(0,0,0,0.22)!important;
        }
        html[data-pulse-light] pre[data-pulse-code="1"]{
          border-color:rgba(24,24,27,0.095)!important;
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.9),0 2px 10px rgba(24,24,27,0.05)!important;
        }
        pre[data-pulse-folded="1"]{max-height:208px!important;overflow:hidden!important}
        pre[data-pulse-folded="1"]::after{
          content:'';position:absolute;left:0;right:0;bottom:0;height:58px;pointer-events:none;
          background:linear-gradient(to bottom,transparent,var(--color-token-text-code-block-background,#0b0b0e));
        }
        pre[data-pulse-wrap="1"],pre[data-pulse-wrap="1"] code{white-space:pre-wrap!important;word-break:break-word!important}
        .pulse-code-bar{
          position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:flex-end;gap:5px;
          padding:6px 11px;margin:0 0 6px;border-radius:0;
          background:
            linear-gradient(180deg,rgba(255,255,255,0.035),rgba(255,255,255,0.008)),
            color-mix(in srgb,var(--color-token-bg-secondary,#141418) 94%,transparent);
          backdrop-filter:blur(12px);border:0;border-bottom:1px solid rgba(255,255,255,0.075);
          font:500 10.5px/1.2 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums;
          color:var(--color-token-text-secondary,#9ca3b5);
          -webkit-app-region:no-drag!important;app-region:no-drag!important;user-select:none;
        }
        html[data-pulse-light] .pulse-code-bar{
          background:linear-gradient(180deg,#ffffff,#f7f6f2);border-bottom-color:rgba(24,24,27,0.08);
        }
        .pulse-code-bar .pcb-lines{margin-right:auto;display:inline-flex;align-items:center;gap:6px;opacity:.78;letter-spacing:.02em}
        .pulse-code-bar .pcb-lang{
          padding:1px 5px;border-radius:4px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.07);
          font:600 9.5px/1.2 Consolas,monospace;text-transform:uppercase;color:var(--color-token-text-primary,#e4e4e7);
        }
        html[data-pulse-light] .pulse-code-bar .pcb-lang{background:rgba(24,24,27,0.05);border-color:rgba(24,24,27,0.08);color:#27272a}
        .pulse-code-bar button{
          display:inline-flex;align-items:center;gap:4px;
          border:1px solid rgba(255,255,255,0.075);outline:none;border-radius:5px;padding:2.5px 8px;
          background:rgba(255,255,255,0.03);color:inherit;font:inherit;cursor:pointer;
          transition:background-color .14s ease,color .14s ease,border-color .14s ease,transform .12s cubic-bezier(0.22,1,0.36,1);
        }
        .pulse-code-bar button:active{transform:scale(0.96)}
        html[data-pulse-light] .pulse-code-bar button{border-color:rgba(24,24,27,0.09);background:rgba(24,24,27,0.03)}
        .pulse-code-bar button:hover{
          background:rgba(255,255,255,0.075);border-color:rgba(255,255,255,0.16);
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.06);color:var(--color-token-text-primary,#f4f4f5);
        }
        html[data-pulse-light] .pulse-code-bar button:hover{
          background:rgba(24,24,27,0.065);border-color:rgba(24,24,27,0.16);color:#18181b;
        }
        .pulse-code-bar button[data-copied="1"]{
          color:#6ee7b7!important;border-color:rgba(110,231,183,0.32)!important;background:rgba(110,231,183,0.10)!important;
        }
        html[data-pulse-light] .pulse-code-bar button[data-copied="1"]{
          color:#15803d!important;border-color:rgba(21,128,61,0.28)!important;background:rgba(21,128,61,0.08)!important;
        }
        @keyframes cpTurnLand{
          0%{box-shadow:0 0 0 1.5px color-mix(in srgb,var(--cp-accent,#9aa6cc) 72%,transparent),0 0 22px color-mix(in srgb,var(--cp-accent,#9aa6cc) 22%,transparent)}
          100%{box-shadow:0 0 0 1.5px transparent,0 0 0 transparent}
        }
        .pulse-turn-land{animation:cpTurnLand .88s cubic-bezier(0.22,1,0.36,1) both;border-radius:10px}
        /* Inline editing in a turn uses a form separate from the bottom composer.
           Keep the original ProseMirror node, file controls and submit handling. */
        [data-pulse-grill-hidden],[data-pulse-grill-title]>*{display:none!important}
        [data-pulse-grill-title]{font-size:0!important;line-height:0!important;white-space:nowrap;min-width:0}
        [data-pulse-grill-title]::before{
          content:attr(data-pulse-grill-title);display:block;width:100%;overflow:hidden;text-overflow:ellipsis;
          white-space:nowrap;font-size:var(--pulse-title-size);line-height:var(--pulse-title-line)
        }
        /* A mixed Markdown paragraph owns the raw prompt text, the original skill
           token, a line break and the user's rich content. Keep all nodes in place. */
        [data-pulse-grill-rest]{font-size:0!important;line-height:0!important;letter-spacing:0!important}
        [data-pulse-grill-rest]::before,[data-pulse-grill-rest]>:not([data-pulse-grill-hidden]){
          font-size:var(--pulse-title-size);line-height:var(--pulse-title-line)
        }
        [data-pulse-grill-rest]::before{content:attr(data-pulse-grill-rest);white-space:pre-wrap}
        button[data-cp-grill]{
          display:flex;align-items:center;gap:6px;width:max-content;max-width:100%;margin:0 0 6px;padding:3px 10px;
          border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:99px;
          background:color-mix(in srgb,currentColor 5%,transparent);color:inherit;
          font:550 12px/18px 'Segoe UI',system-ui,sans-serif;cursor:pointer;user-select:none
        }
        button[data-cp-grill]::before{content:attr(data-cp-grill)}
        button[data-cp-grill] svg{order:-1;color:var(--color-token-link,currentColor)}
        button[data-cp-grill]::after{content:'';width:5px;height:5px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:translateY(-1px) rotate(45deg)}
        button[data-cp-grill][aria-expanded=true]::after{transform:translateY(1px) rotate(225deg)}
        button[data-cp-grill]:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
        button[data-cp-grill]:focus-visible{outline:2px solid currentColor;outline-offset:2px}
        [data-pulse-hint-card]{
          & canvas{display:block;margin:0 auto 8px;max-width:min(264px,calc(100vw - 44px));max-height:36vh;object-fit:contain;border-radius:6px}
          & strong{font-weight:550;display:block;unicode-bidi:plaintext}
          & small{display:block;margin-top:3px;font-size:11px;opacity:.75}
          position:fixed;z-index:2147483646;pointer-events:none;box-sizing:border-box;
          width:max-content;max-width:min(292px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:hidden;
          padding:10px 13px;border-radius:12px;background:rgb(26 28 33/.92);color:#f0f1f2;
          border:1px solid #ffffff24;box-shadow:0 6px 22px #0003,inset 0 1px #ffffff08;
          backdrop-filter:blur(18px);font:13px/1.55 system-ui,sans-serif;overflow-wrap:anywhere;text-align:left;
          html[data-pulse-light] &{background:rgb(252 253 255/.94);color:#232629;border-color:#191e2a22}
        }
        form[data-pulse-edit]{
          & [data-pulse-edit-old]{display:none!important}
          & [data-pulse-edit-note]{display:flex;align-items:center;gap:9px;color:color-mix(in srgb,var(--pe-fg) 77%,transparent);font-size:12px;line-height:1.55;flex:1 1 auto;min-width:0;white-space:normal}
          & [data-pulse-edit-info]{box-sizing:border-box;border:1.3px solid currentColor;cursor:help;display:inline-grid;place-items:center;width:15px;height:15px;flex:none;border-radius:50%;font:600 11px/1 system-ui}
          & [data-pulse-edit-info]:is(:hover,:focus-visible){color:var(--pe-fg);box-shadow:0 0 0 4px var(--pe-soft);outline-offset:3px}
          --pe-bg:#1b1c22;--pe-fg:#f2f3f7;--pe-line:#ffffff1f;--pe-soft:#ffffff0b;--pe-shadow:#0003;
          --pe-ac:var(--cp-accent,#a5b4fc);
          --pe-edge:color-mix(in srgb,var(--pe-ac) 28%,var(--pe-line));
          html[data-pulse-light] &{
            --pe-bg:#fafbfc;--pe-fg:#20232a;--pe-line:#191e2a26;--pe-soft:#181b2109;--pe-shadow:#18253613
          }
          box-sizing:border-box;min-width:0;
          border:1px solid transparent!important;border-radius:clamp(13px,var(--cp-radius,18px),22px)!important;
          background:linear-gradient(125deg,color-mix(in srgb,var(--pe-ac) 6%,var(--pe-bg)),var(--pe-bg) 65%) padding-box,
            linear-gradient(122deg,var(--pe-edge),var(--pe-line) 62%,var(--pe-edge)) border-box!important;
          color:var(--pe-fg)!important;box-shadow:inset 0 1px var(--pe-soft),0 6px 20px var(--pe-shadow)!important;
          &:focus-within{
            --pe-edge:color-mix(in srgb,var(--pe-ac) 72%,var(--pe-line));
            box-shadow:0 0 0 3px color-mix(in srgb,var(--pe-ac) 9%,transparent),0 6px 20px var(--pe-shadow)!important
          }
          & .ProseMirror{color:var(--pe-fg)!important;caret-color:var(--pe-ac);line-height:1.55;overflow-wrap:anywhere}
          & .ProseMirror ::selection{background:color-mix(in srgb,var(--pe-ac) 30%,transparent)}
          &>div>[data-codex-escape-boundary]{
            min-width:0;margin:0;padding:12px 14px 10px;max-height:min(42vh,24em);overflow:auto;scrollbar-width:thin
          }
          &>div>[data-pulse-edit-actions]{
            padding:9px 0 10px;margin-inline:12px;gap:7px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--pe-line)
          }
          & [data-pulse-edit-actions]>button:is([type="button"],[type="submit"]){
            box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;
            min-height:30px;height:auto!important;min-width:54px;max-width:100%;padding:4px 12px!important;
            font:500 13px/20px "Segoe UI",system-ui,sans-serif;letter-spacing:.02em;white-space:normal;
            border:1px solid var(--pe-line)!important;border-radius:10px!important;
            color:var(--pe-fg)!important;background:var(--pe-soft)!important;
            &[type="submit"]{
              background:color-mix(in srgb,var(--pe-ac) 18%,var(--pe-fg))!important;color:var(--pe-bg)!important;
              border-color:transparent!important;font-weight:600;box-shadow:0 2px 5px var(--pe-shadow)
            }
            &[data-pulse-edit-send]:not([aria-busy="true"])::before{
              content:"";width:13px;height:13px;background:currentColor;flex:none;
              clip-path:polygon(8% 46%,83% 8%,92% 14%,65% 93%,56% 94%,43% 63%,70% 32%,36% 57%,9% 54%)
            }
            &:enabled:not([aria-disabled="true"]):hover{box-shadow:0 0 0 2px var(--pe-edge);filter:brightness(1.07)}
            &:focus-visible{outline:2px solid var(--pe-ac)!important;outline-offset:2px}
            &:disabled,&[aria-disabled="true"]{opacity:.48!important;box-shadow:none}
            @media(prefers-reduced-motion:no-preference){
              transition:box-shadow .14s,transform .12s,filter .14s;
              &:enabled:not([aria-disabled="true"]):active{transform:scale(.96)}
            }
          }
        }
        /* Single conversation mark, fixed-height rows and short dates. */
        [data-pulse-sb-row]{height:30px;min-height:30px;max-height:30px;box-sizing:border-box}
        [data-pulse-sb-row="plain"]{display:flex!important;align-items:center!important;flex-wrap:nowrap!important;min-width:0!important;padding-inline-end:30px!important;white-space:nowrap!important;overflow:hidden!important}
        [data-pulse-sb-flex="1"]{display:flex!important;align-items:center!important;flex-wrap:nowrap!important;min-width:0!important;width:100%!important;height:100%!important}
        [data-pulse-sb-title="1"]{flex:1 1 0!important;min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
        [data-pulse-sb-row] :is([data-thread-title-trigger],[data-thread-title],[data-marquee-content]){display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important}
        [data-pulse-sb-row] [data-thread-title][data-marquee-text]>*,
        [data-pulse-sb-row] [data-thread-title][data-marquee-text]>*>*{
          display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;
          margin-inline:0!important;padding-inline:0!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;
          mask-image:none!important;-webkit-mask-image:none!important;transform:none!important;animation:none!important
        }
        [data-pulse-sb-row] [data-thread-title][data-marquee-text]>*>*>[aria-hidden="true"]{display:none!important}
        /* The date owns the 8px gap and 16px badge column even when the native
           actions collapse or float. An in-flow slot uses the same 16px. */
        [data-pulse-sb-row="ms2"] .pulse-sb-date{margin-inline-end:24px!important}
        [data-pulse-sb-slot="ms2"]{flex:0 0 16px!important;width:16px!important;min-width:16px!important;max-width:16px!important;margin-inline-start:-16px!important;display:inline-flex!important;align-items:center!important;justify-content:flex-end!important;gap:4px!important}
        [data-pulse-sb-slot]>*{flex-shrink:0!important}
        [data-pulse-sb-row]:not([data-pulse-sb-actions],[data-pulse-sb-menu-open]) :is([data-sidebar-preview-action]>*,[data-pulse-sb-slot] button){opacity:0!important;pointer-events:none!important}
        [data-pulse-sb-row]:not([data-pulse-sb-actions],[data-pulse-sb-menu-open]) [data-pulse-sb-slot]{pointer-events:none!important}
        :is([data-pulse-sb-actions],[data-pulse-sb-menu-open]) [data-sidebar-preview-action]>*{opacity:1!important;pointer-events:auto!important}
        :is([data-pulse-sb-actions],[data-pulse-sb-menu-open]) :is(.pulse-sb-date,.pulse-sb-badge){opacity:0!important;pointer-events:none!important;transition:none}
        .pulse-sb-date{
          flex:0 0 34px;width:34px;min-width:34px;margin-inline-start:6px;text-align:right;white-space:nowrap;overflow:hidden;
          font:500 10.5px/1 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums;
          color:var(--color-token-text-secondary,#9ea3b0);opacity:.88;user-select:none
        }
        [data-pulse-sb-row="plain"]>.pulse-sb-date{margin-inline-start:auto;padding-inline-start:6px}
        html[data-pulse-light] .pulse-sb-date{color:#52525b;opacity:.92}
        .pulse-sb-badge{
          position:absolute;right:10px;top:50%;transform:translateY(-50%);pointer-events:none;z-index:5;
          width:16px;height:16px;display:grid;place-items:center;transition:opacity .12s ease;
        }
        [data-pulse-sb-row]>.pulse-sb-badge{pointer-events:auto}
        [data-pulse-sb-row="ms2"]>.pulse-sb-badge{right:8px}
        [data-pulse-sb-row="plain"]>.pulse-sb-badge{right:6px}
        .pulse-sb-badge svg{display:block;overflow:visible}
        .pulse-sb-badge[data-group]{
          position:static;transform:none;flex:none;margin-inline-end:4px;opacity:1!important;--cp-m:var(--cp-dots,.6);
        }
        [data-pulse-sb-group="replace"] [data-sidebar-section-status]{display:none}
        html[data-pulse-sb~="ring"] .pulse-sb-badge:not([data-group]),
        html[data-pulse-sb~="dots"] .pulse-sb-badge[data-group]{
          --psb-write:cpSbWrite;--psb-finish:cpSbFinish;--psb-breathe:cpSbBreath;--psb-check:cpSbCheck;
          --psb-speed:calc(2.8s - 1.4s * var(--cp-m,var(--cp-ring,.6)))
        }
        [data-pulse-sb-native-st="1"]{display:none!important}
        [data-pulse-sb-active="1"]:not([data-pulse-sb-row]) [class*="animate-spin"]{opacity:0!important;pointer-events:none!important}
        [data-pulse-sb-active="1"]:not([data-pulse-sb-row]):is(:hover,:focus-within)>.pulse-sb-badge:not([data-group]){opacity:0!important}
        html[data-pulse-sleep]{--cp-playback:paused}
        html[data-pulse-sleep] :is(.pulse-sb-badge,#pulse-inline-optics,#pulse-turn-progress) *{animation-play-state:paused!important}
        /* Codex Pulse Original Optical-Etched Right-Aligned Per-Turn Micro-Telemetry */
        .cp-turn-foot{
          position:relative;display:inline-flex;align-items:center;align-self:center;gap:6px;margin-left:auto;padding:2.5px 9px;
          border-radius:99px;border:1px solid rgba(255,255,255,0.06);background:rgba(255,255,255,0.018);
          font:500 10.5px/1.15 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums;
          letter-spacing:.01em;color:var(--color-token-text-tertiary,#8e8e98);white-space:nowrap;
          opacity:.66;user-select:none;transition:opacity .16s ease,border-color .16s ease,background-color .16s ease,color .16s ease;
          -webkit-app-region:no-drag!important;app-region:no-drag!important;
        }
        .cp-turn-foot:hover{
          opacity:.98;color:var(--color-token-text-primary,#e4e4e7);
          background:rgba(255,255,255,0.052);border-color:color-mix(in srgb,var(--cp-accent,#9aa6cc) 36%,rgba(255,255,255,0.12));
        }
        .cp-turn-foot.is-block{display:inline-flex;margin:6px 0 2px auto}
        .cp-turn-foot .cpt-dot{width:2.5px;height:2.5px;border-radius:50%;background:currentColor;opacity:.42;flex:none}
        .cp-turn-foot .cpt-m{color:var(--color-token-text-secondary,#a8a8b2);font-weight:600}
        .cp-turn-foot .cpt-cost{color:var(--color-token-text-secondary,#b8bcc8)}
        html[data-pulse-light] .cp-turn-foot{color:#71717a;border-color:rgba(24,24,27,0.08);background:rgba(24,24,27,0.02)}
        html[data-pulse-light] .cp-turn-foot:hover{color:#18181b;background:rgba(24,24,27,0.048);border-color:color-mix(in srgb,var(--cp-accent,#4f46e5) 32%,rgba(24,24,27,0.12))}
        html[data-pulse-light] .cp-turn-foot .cpt-m,html[data-pulse-light] .cp-turn-foot .cpt-cost{color:#52525b}
      `;
      (document.head || document.documentElement).appendChild(st);
      this.hostStyle = st;
    }

    mountShadowWidgets() {
      const rail = document.createElement('nav');
      rail.id = 'pulse-turn-rail';
      rail.setAttribute('aria-label', '对话轮次导轨大纲');
      rail.hidden = true;
      this.shadow.appendChild(rail);
      this.rail = rail;

      const tip = document.createElement('div');
      tip.id = 'pulse-rail-tip';
      tip.hidden = true;
      this.shadow.appendChild(tip);
      this.railTip = tip;

      const qPill = document.createElement('div');
      qPill.id = 'pulse-selection-btw';
      qPill.hidden = true;
      qPill.innerHTML = `<button type="button" data-sq="ask">${ic('quote', 12)}<span>引用追问</span></button><button type="button" data-sq="copy">${ic('copy', 12)}<span>复制引用</span></button>`;
      this.shadow.appendChild(qPill);
      qPill.insertAdjacentHTML('afterend', `<span id="cp-handle" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="4.3" y="6.5" width="15.4" height="11" rx=".8" opacity=".15"/><path d="M4.3 4.7v12.6M19.7 6.7v12.6M7.9 10h8.2M7.9 14h5.8" stroke="currentColor" stroke-linecap="round" stroke-width="1.9"/><circle cx="4.3" cy="4.2" r="2.65"/><circle cx="19.7" cy="19.8" r="2.65"/></svg></span>`);
      this.quotePill = qPill;

      rail.addEventListener('click', e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.dataset.rturn != null) {
          if (e.shiftKey) this.toggleBookmark(Number(btn.dataset.rturn));
          else this.jumpToTurn(Number(btn.dataset.rturn));
        } else if (btn.dataset.ract === 'top') this.scrollMain('top');
        else if (btn.dataset.ract === 'bottom') this.scrollMain('bottom');
        else if (btn.dataset.ract === 'bmark') this.jumpNextBookmark();
        else if (btn.dataset.ract === 'export') this.exportConversationMarkdown();
      });

      rail.addEventListener('contextmenu', e => {
        const dot = e.target.closest('button[data-rturn]');
        if (!dot) return;
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(dot.dataset.rturn);
        const pinned = this.toggleBookmark(idx);
        const r = dot.getBoundingClientRect();
        this.railTip.textContent = pinned ? `★ 已收藏第 ${idx + 1} 轮（右键取消）` : `已取消第 ${idx + 1} 轮书签`;
        this.railTip.hidden = false;
        this.railTip.style.top = Math.max(8, Math.round(r.top - 4)) + 'px';
        this.railTip.style.right = Math.round(window.innerWidth - r.left + 10) + 'px';
      });

      rail.addEventListener('pointerover', e => {
        const dot = e.target.closest('button[data-rturn]');
        if (!dot) { this.railTip.hidden = true; return; }
        const r = dot.getBoundingClientRect();
        const bm = dot.dataset.bookmarked === 'true';
        const base = dot.dataset.preview || `第 ${Number(dot.dataset.rturn) + 1} 轮`;
        this.railTip.textContent = bm ? `★ ${base} · 右键取消书签` : `${base} · 右键收藏`;
        this.railTip.hidden = false;
        this.railTip.style.top = Math.max(8, Math.round(r.top - 4)) + 'px';
        this.railTip.style.right = Math.round(window.innerWidth - r.left + 10) + 'px';
      });
      rail.addEventListener('pointerleave', () => { this.railTip.hidden = true; });

      // Dual-Mode Quick Prompt & Cross-Session History Palette (Alt+J / ;; / Alt+F)
      const pal = document.createElement('div');
      pal.id = 'pulse-quick-palette';
      pal.setAttribute('role', 'dialog');
      pal.setAttribute('aria-label', '极速提示词与历史检索面板');
      pal.hidden = true;
      pal.innerHTML = `
        <div class="pqp-head">
          <div class="pqp-tabs" role="tablist">
            <button type="button" data-pqp-mode="prompts" aria-selected="true">提示词</button>
            <button type="button" data-pqp-mode="history" aria-selected="false">搜历史</button>
          </div>
          <input type="text" id="pqp-search" autocomplete="off" spellcheck="false" placeholder="筛选快捷提示词或动作…">
          <button type="button" class="pqp-close" data-pqp-close aria-label="关闭">${ic('x', 13)}</button>
        </div>
        <div class="pqp-list" id="pqp-list" role="listbox"></div>
        <div class="pqp-foot" id="pqp-foot"><span><kbd>↑↓</kbd>选择</span><span><kbd>Enter</kbd>填入</span><span><kbd>Esc</kbd>关闭</span></div>
      `;
      this.shadow.appendChild(pal);
      this.paletteEl = pal;
      this.paletteSearch = pal.querySelector('#pqp-search');
      this.paletteList = pal.querySelector('#pqp-list');
      this.paletteFoot = pal.querySelector('#pqp-foot');

      // Follow-up Draft Queue Strip (Safe Manual Default + Optional 2.0s Cancelable Auto-Send)
      const qBar = document.createElement('div');
      qBar.id = 'pulse-draft-queue';
      qBar.setAttribute('aria-label', '待发草稿队列');
      qBar.hidden = true;
      this.shadow.appendChild(qBar);
      this.queueEl = qBar;

      // Batch 17a: External Shadow DOM Multi-Quote Capsule Strips (main & side independent) + High-Craft Quote Editor
      const qcLayer = document.createElement('div');
      qcLayer.id = 'pulse-quote-layer';
      for (const kind of ['main', 'side']) {
        const strip = document.createElement('div');
        strip.className = 'pqc-strip';
        strip.dataset.qslot = kind;
        strip.hidden = true;
        strip.addEventListener('pointerdown', e => { e.preventDefault(); });
        strip.addEventListener('click', e => {
          if (e.target.closest('[data-fold-quotes]')) {
            strip._more = !strip._more;
            strip.scrollTop=0;
            this.syncQuoteCapsules();
            return;
          }
          const gBtn = e.target.closest('button[data-grill-act]');
          if (gBtn) {
            e.stopPropagation();
            if (gBtn.dataset.grillAct === 'rm') this.removeGrillHead(kind, gBtn);
            else if (this._grillPopState?.kind === kind) this.closeGrillPopover(true);
            else this.openGrillPopover(kind, gBtn);
            return;
          }
          const delBtn = e.target.closest('button.pqc-del');
          if (delBtn) {
            e.stopPropagation();
            this.deleteQuoteBlock(kind, Number(delBtn.dataset.qidx), delBtn);
            return;
          }
          const editBtn = e.target.closest('button.pqc-main');
          if (editBtn) this.openQuotePopover(kind, Number(editBtn.dataset.qidx), editBtn);
        });
        qcLayer.appendChild(strip);
        this._quoteCapEls[kind] = strip;
      }
      this.shadow.appendChild(qcLayer);
      this.quoteLayer = qcLayer;

      const qp = document.createElement('div');
      qp.id = 'pulse-quote-popover';
      qp.setAttribute('role', 'dialog');
      qp.setAttribute('aria-label', '编辑引用内容');
      qp.hidden = true;
      qp.innerHTML = `
        <div class="pqe-head">
          <span class="pqe-title"><i class="pqe-ic">${ic('quote', 12)}</i><b>编辑引用</b><em data-pqe-lines></em></span>
          <button type="button" class="pqp-close" data-pqe-act="cancel" aria-label="关闭">${ic('x', 13)}</button>
        </div>
        <div class="pqe-well"><textarea id="pqe-text" class="pqe-ta" rows="5" spellcheck="false" placeholder="编辑引用正文（自动保留 > 前缀）…"></textarea></div>
        <div class="pqe-foot">
          <span class="pqe-hint" data-pqe-err><kbd>Ctrl+Enter</kbd> 保存 · <kbd>Esc</kbd> 取消</span>
          <div class="pqe-acts">
            <button type="button" class="pqe-btn" data-pqe-act="cancel">取消</button>
            <button type="button" class="pqe-btn is-pri" data-pqe-act="save">保存</button>
          </div>
        </div>
      `;
      qp.addEventListener('click', e => {
        const act = e.target.closest('[data-pqe-act]')?.dataset.pqeAct;
        if (act === 'cancel') this.closeQuotePopover(true);
        else if (act === 'save') this.saveQuotePopover();
      });
      qp.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) { e.stopPropagation(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeQuotePopover(true); return; }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); this.saveQuotePopover(); return; }
        if (e.key === 'Enter' || e.key === 'Alt' || e.altKey) e.stopPropagation();
      });
      this.shadow.appendChild(qp);
      this.quotePopEl = qp;
      this.quotePopTa = qp.querySelector('#pqe-text');
      this.quotePopErr = qp.querySelector('[data-pqe-err]');
      this.quotePopLines = qp.querySelector('[data-pqe-lines]');
      const gPop = document.createElement('div');
      gPop.id = 'pulse-grill-pop';
      gPop.setAttribute('role', 'dialog');
      gPop.setAttribute('aria-label', '需求追问模式');
      gPop.hidden = true;
      gPop.innerHTML = `
        <div class="pqe-head">
          <span class="pqe-title">${ic('compass', 15)}<b>需求追问</b><em>仅本次</em></span>
          <button type="button" class="pqp-close" data-gpop-act="close" aria-label="关闭">${ic('x', 13)}</button>
        </div>
        <div class="pgp-modes">
          ${GRILL_MODES.map((m, i) => `<button type="button" class="pgp-mode" data-gpick="${i}" aria-pressed="false">${ic(m.icon, 15)}<b>${m.name}</b><small>${m.desc}</small>${ic('check', 15)}</button>`).join('')}
        </div>
        <div class="pgp-rules">随任务发送的规则</div>
        <div class="pgp-prev" data-gpop-prev></div>
        <div class="pqe-foot">
          <span class="pqe-hint">移除后保留正文和附件</span>
          <button type="button" class="pqe-btn pgp-rm" data-gpop-act="rm">移除模式</button>
        </div>
      `;
      gPop.addEventListener('pointerdown', e => { e.preventDefault(); });
      gPop.addEventListener('click', e => {
        const pick = e.target.closest('button[data-gpick]');
        if (pick && this._grillPopState) { this.setGrillMode(this._grillPopState.kind, Number(pick.dataset.gpick)); return; }
        const act = e.target.closest('[data-gpop-act]')?.dataset.gpopAct;
        if (act === 'close') this.closeGrillPopover(true);
        else if (act === 'rm' && this._grillPopState) this.removeGrillHead(this._grillPopState.kind, null);
      });
      gPop.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeGrillPopover(true); }
      });
      this.shadow.appendChild(gPop);
      this.grillPopEl = gPop;
      this.grillPopPrev = gPop.querySelector('[data-gpop-prev]');
      this._grillPopState = null;

      const gTip = document.createElement('button');
      gTip.id = 'pulse-grill-tip';
      gTip.type = 'button';
      gTip.hidden = true;
      gTip.textContent = '需求追问 · 点击开启';
      gTip.title = '点击或按 Tab 开启（默认深度追问），按 Esc 关闭';
      gTip.addEventListener('pointerdown', e => e.preventDefault());
      gTip.addEventListener('click', () => { if (this._grillEd) this.expandGrillCommand(this._grillEd, this._grillSide, this._grillKey, 1); });
      this.shadow.appendChild(gTip);
      this.grillTipEl = gTip;
      this._grillEd = null;
      this._grillSide = null;
      this._grillKey = '';
      this._grillPasteAt = 0;
      this._grillPasteEd = null;
      this._grillAutoTimer = 0;
      this._onGrillPaste = e => {
        const el = e.target?.nodeType === 1 ? e.target : e.target?.parentElement;
        const edHit = el?.closest?.('textarea,[contenteditable="true"],[role="textbox"],.ProseMirror');
        if (edHit && this._qPaste(e,edHit)) {
          clearTimeout(this._grillAutoTimer);
          this._grillPasteEd=null;
          return;
        }
        if (edHit) { clearTimeout(this._grillAutoTimer); this._grillAutoTimer = 0; this._grillPasteAt = performance.now(); this._grillPasteEd = edHit; }
      };
      this._onGrillKey = e => {
        if (this.destroyed || this.paletteOpen || e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape' && this.isGrillPopoverOpen()) { e.preventDefault(); e.stopPropagation(); this.closeGrillPopover(true); return; }
        if (this._grillAutoTimer && /^(Enter|Arrow|Home|End|Page)/.test(e.key)) this.hideGrillTip();
        if (e.key === 'Escape') { this.hideGrillTip(); return; }
        if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
        let ed = this._grillEd, side = this._grillSide, key = this._grillKey;
        if (!ed || !this.grillTipEl || this.grillTipEl.hidden) {
          // The side editor may reconcile its DOM without an input event.
          // Only take Tab for a complete command at the current caret.
          side = this.getSideChatScope(e.target);
          ed = side && this.findSideEditorInScope(side);
          if (!ed || !ed.contains(e.target)) return;
          const line = this._firstGrillScope(ed), text = this._grillText(line);
          if (!GRILL_TAB_RE.test(text.trimEnd())) return;
          if (ed.tagName === 'TEXTAREA') {
            if (ed.selectionStart !== ed.selectionEnd || ed.selectionEnd !== text.length) return;
          } else {
            const sel = getSelection();
            if (!sel?.isCollapsed || !line.contains(sel.anchorNode) ||
                this._charOffsetIn(line,sel.anchorNode,sel.anchorOffset) !== text.length) return;
          }
          key = this._grillScopeKey(side);
        }
        if (!ed.isConnected || (document.activeElement !== ed && !ed.contains(document.activeElement))) { this.hideGrillTip(); return; }
        if (this.expandGrillCommand(ed, side, key, 1)) {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      this._onGrillBlur = () => this.hideGrillTip();
      document.addEventListener('paste', this._onGrillPaste, true);
      document.addEventListener('keydown', this._onGrillKey, true);
      document.addEventListener('focusout', this._onGrillBlur, true);
      this._onQuoteDocDown = e => {
        const path = e.composedPath ? e.composedPath() : [];
        if (this.grillPopEl && !this.grillPopEl.hidden && !path.includes(this.grillPopEl) && !path.includes(this.quoteLayer)) this.closeGrillPopover(false);
        if (!this.quotePopEl || this.quotePopEl.hidden) return;
        if (!path.includes(this.quotePopEl) && !path.includes(this.quoteLayer)) this.closeQuotePopover(false);
      };
      document.addEventListener('pointerdown', this._onQuoteDocDown);
      this._onQuoteSel = () => {
        if (this._grillAutoTimer && this._grillEd) {
          const ed = this._grillEd, sc = this._firstGrillScope(ed), isTa = ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT';
          let atEnd = false;
          if (isTa) atEnd = ed.selectionStart === ed.selectionEnd && ed.selectionEnd === String(ed.value || '').length;
          else {
            const sel = window.getSelection?.();
            atEnd = Boolean(sel?.isCollapsed && sc.contains(sel.anchorNode) && this._charOffsetIn(sc, sel.anchorNode, sel.anchorOffset) === this._grillText(sc).length);
          }
          if (!atEnd) this.hideGrillTip();
        }
        this.scheduleQuoteSync();
      };
      document.addEventListener('selectionchange', this._onQuoteSel);
      // The floating chip is outside ProseMirror. Chromium otherwise clamps a
      // drag to the first visible body line and never reaches the hidden text.
      let dragEditor;
      this._quoteDrag = e => {
        if (e.type === 'mousedown') {
          if(e.button===0 && !e.composedPath().includes(this.quotePill) && !toEl(e.target)?.closest('[data-cp-join]')){
            this._qStop?.();
            this._qHeld=true;
            this._qReleased=0;
          }
          dragEditor = e.button === 0 && toEl(e.target)?.closest?.('[data-pulse-qhost]');
          return;
        }
        if(this._qHeld && (e.type==='mouseup'||e.type==='blur'||!(e.buttons&1))){
          this._qHeld=false;
          this._qReleased=performance.now();
          if(e.type==='blur')this._qStop?.();
        }
        const ed = dragEditor;
        if (e.type === 'mouseup' || e.type === 'blur' || !(e.buttons & 1)) dragEditor = null;
        if (!ed?.isConnected || e.type === 'blur' || this._isComposing || this._sideComposing) return;
        const strip = this._quoteCapEls[ed.dataset.pulseQslot];
        if (!strip || strip.hidden || ed !== strip._editor) return;
        const hit = this.shadow.elementFromPoint(e.clientX, e.clientY)?.closest('.pqc-chip');
        if (!hit || !strip.contains(hit)) return;
        const idx = hit.querySelector('[data-qidx]')?.dataset.qidx;
        const b = this.parseQuoteBlocks(ed)[idx], sel = getSelection();
        if (!b || !ed.contains(sel?.anchorNode)) return;
        const before = sel.getRangeAt(0).comparePoint(b.quoteEls[0], 0) > 0 ||
          (sel.anchorNode.compareDocumentPosition(b.quoteEls[0]) & Node.DOCUMENT_POSITION_FOLLOWING);
        const p = before ? b.quoteEls.at(-1) : b.quoteEls[0];
        e.preventDefault();
        sel.extend(...this._charPointIn(p, before ? p.textContent.length : 0));
      };
      for (const type of ['mousedown','mousemove','mouseup','blur']) window.addEventListener(type, this._quoteDrag, type !== 'blur');
      this._quoteAction = e => {
        if (this.destroyed || e.defaultPrevented || e.isComposing || this._isComposing || this._sideComposing) return;
        const ed = toEl(e.target)?.closest?.('[data-pulse-qhost]');
        if (!ed || this._quoteCapEls[ed.dataset.pulseQslot]?._editor !== ed) return;
        const sel = window.getSelection();
        if (!sel?.rangeCount || sel.isCollapsed || !ed.contains(sel.anchorNode) || !ed.contains(sel.focusNode)) return;
        const clip = e.type === 'copy' || e.type === 'cut';
        if (e.type === 'keydown' && !['Backspace','Delete'].includes(e.key)) return;
        const part = this._wholeQuoteRange(ed, sel);
        if (!part || !this._applyQuoteRange(sel, part.range)) return;
        // Leave rich selections to the editor's clipboard serializer.
        if (!clip || !e.clipboardData || part.text == null) return;
        e.preventDefault();
        e.stopPropagation();
        try { e.clipboardData.setData('text/plain', part.text); } catch { return; }
        if (e.type === 'cut') document.execCommand('delete', false);
      };
      for (const event of ['copy','cut','keydown','beforeinput']) document.addEventListener(event, this._quoteAction, true);
      this._bsHoldLock = false;
      this._lastQuoteDelUndo = null;
      this._onQuoteBackspace = e => this._handleQuoteBackspace(e);
      this._onQuoteBsKeyUp = e => { if (e.key === 'Backspace') this._bsHoldLock = false; };
      this._onQuoteBsInput = e => {
        if (!this._lastQuoteDelUndo) return;
        if (e.inputType === 'historyUndo') this._handleQuoteUndoFold(e.target);
        else this._lastQuoteDelUndo = null;
      };
      this._onQuoteBsReset = () => { this._bsHoldLock = false; this._lastQuoteDelUndo = null; };
      document.addEventListener('keydown', this._onQuoteBackspace, true);
      document.addEventListener('keyup', this._onQuoteBsKeyUp, true);
      document.addEventListener('input', this._onQuoteBsInput, true);
      window.addEventListener('blur', this._onQuoteBsReset);
      this._onQuoteResize = e => {
        if (e.type === 'resize') { this.hideGrillTip(); this.closeGrillPopover(false); }
        this.scheduleQuoteSync();
      };
      window.addEventListener('resize', this._onQuoteResize);
      window.addEventListener('scroll', this._onQuoteResize, true);

      qBar.addEventListener('pointerdown', e => { e.preventDefault(); });
      qBar.addEventListener('click', e => {
        const btn = e.target.closest('button[data-qact]');
        if (!btn) return;
        if (this._lastRenderedQueueKey !== this.resolveSessionKey()) { this.renderDraftQueue(); return; }
        const act = btn.dataset.qact;
        if (act === 'send-next') this.sendNextQueued();
        else if (act === 'cancel-auto') this.cancelAutoSend();
        else if (act === 'toggle-auto') {
          this.queueAutoSend = !this.queueAutoSend;
          if (!this.queueAutoSend) this.cancelAutoSend();
          this.onQueueAutoSendChange?.(this.queueAutoSend);
          this.renderDraftQueue();
        } else if (act === 'toggle-expand') {
          this.queueExpanded = !this.queueExpanded;
          this.renderDraftQueue();
        } else if (act === 'clear') {
          this.clearSessionQueue();
        } else if (act === 'send-idx') {
          this.sendQueuedAt(Number(btn.dataset.qidx), { expectedItemId: btn.dataset.qid || '' });
        } else if (act === 'del-idx') {
          this.removeQueuedAt(Number(btn.dataset.qidx), btn.dataset.qid || '');
        }
      });

      pal.addEventListener('pointerdown', e => {
        if (!e.target.closest('input')) e.preventDefault();
      });
      pal.addEventListener('click', e => {
        if (e.target.closest('[data-pqp-close]')) { this.closeQuickPalette(); return; }
        const mBtn = e.target.closest('button[data-pqp-mode]');
        if (mBtn) {
          this.setPaletteMode(mBtn.dataset.pqpMode);
          return;
        }
        const row = e.target.closest('button[data-pqp-idx]');
        if (!row) return;
        const idx = Number(row.dataset.pqpIdx);
        if (this.paletteMode === 'history') {
          if (this.historyMeta.loading || this._searchTimer) return;
          const hit = this.historyHits[idx];
          if (hit) this.executeHistoryHit(hit, { copyOnly: e.shiftKey });
        } else {
          const item = this.paletteItems[idx];
          if (item) this.executePaletteItem(item, { autoSend: e.shiftKey });
        }
      });
      this.paletteSearch.addEventListener('compositionstart', () => {
        this._palComposing = true;
        if (this.paletteMode === 'history') {
          this.invalidateHistorySearch({ clearHits: true });
        }
      });
      this.paletteSearch.addEventListener('compositionupdate', () => {
        this._palComposing = true;
      });
      this.paletteSearch.addEventListener('compositionend', () => {
        this._palComposing = false;
        if (!this.paletteOpen) return;
        this.paletteQuery = this.paletteSearch.value;
        this.paletteIdx = 0;
        if (this.paletteMode === 'history') this.scheduleHistorySearch();
        else this.renderQuickPaletteList();
      });
      this.paletteSearch.addEventListener('blur', () => {
        this._palComposing = false;
      });
      this.paletteSearch.addEventListener('input', e => {
        if (this._palComposing && isNonCompInput(e)) this._palComposing = false;
        this.paletteQuery = this.paletteSearch.value;
        this.paletteIdx = 0;
        if (this.paletteMode === 'history') {
          if (e.isComposing || this._palComposing) {
            this.invalidateHistorySearch({ clearHits: true });
            this.renderHistoryList();
            return;
          }
          this.scheduleHistorySearch();
        } else {
          this.renderQuickPaletteList();
        }
      });
      this.paletteSearch.addEventListener('keydown', e => {
        if (!this.paletteOpen) return;
        if (e.isComposing || e.keyCode === 229 || this._palComposing) return;
        if (e.key === 'Tab') {
          e.preventDefault();
          this.setPaletteMode(this.paletteMode === 'prompts' ? 'history' : 'prompts');
          return;
        }
        if (e.key === 'ArrowDown') { e.preventDefault(); this.movePaletteSelection(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); this.movePaletteSelection(-1); }
        else if (e.key === 'Enter') {
          e.preventDefault();
          if (this.paletteMode === 'history') {
            if (this.historyMeta.loading || this._searchTimer) return;
            const hit = this.historyHits[this.paletteIdx];
            if (hit) this.executeHistoryHit(hit, { copyOnly: e.shiftKey });
          } else {
            const item = this.paletteItems[this.paletteIdx];
            if (item) this.executePaletteItem(item, { autoSend: e.shiftKey });
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.closeQuickPalette();
        }
      });

      this._onPalDocDown = e => {
        if (!this.paletteOpen) return;
        const path = e.composedPath ? e.composedPath() : [];
        if (!path.includes(this.paletteEl)) this.closeQuickPalette();
      };
      this._onPalKeyCapture = e => {
        if (!this.paletteOpen || this.paletteTrigger !== 'semicolon') return;
        if (e.isComposing || e.keyCode === 229 || this._isComposing) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); this.movePaletteSelection(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); this.movePaletteSelection(-1); }
        else if (e.key === 'Enter') {
          const item = this.paletteItems[this.paletteIdx];
          if (item) {
            e.preventDefault();
            e.stopPropagation();
            this.executePaletteItem(item, { autoSend: e.shiftKey });
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.closeQuickPalette();
        }
      };
      document.addEventListener('pointerdown', this._onPalDocDown);
      document.addEventListener('keydown', this._onPalKeyCapture, true);

      qPill.addEventListener('pointerdown', e => {
        // Keep the range and the native half of the joined menu until click.
        // Otherwise the host treats the shadow button as an outside press and
        // removes its row, shifting both actions out from under the pointer.
        e.preventDefault();
        if (e.button === 0 && e.target.closest('button[data-sq]')) e.stopPropagation();
      });
      qPill.addEventListener('click', e => {
        const b = e.target.closest('button[data-sq]');
        if (!b || !this.selectedText) return;
        // The cached prefix is for selection UI only. Quote the entire live range.
        const selection = window.getSelection();
        const text = selection?.toString().trim();
        if (!text || text.slice(0, 1800) !== this.selectedText) return;
        const quoted = text.split(/\r?\n/).map(l => `> ${l}`).join('\n') + '\n\n';
        if (b.dataset.sq === 'copy') {
          void this._qCopy(quoted);
        } else {
          const scope=this._selSideScope;
          if (scope && (!scope.isConnected || this.getSideScopeKey(scope)!==this._selSideScopeKey)) return;
          const ed=scope?this.findSideEditorInScope(scope):this.findVisibleComposerEditor();
          if (this._qInsert(ed,quoted,!!scope)) this.onNotify?.({icon:'quote',tone:'ok',text:scope?'已引用到侧聊输入框':'已引用到输入框'});
        }
        if (b.dataset.sq === 'copy') selection.removeAllRanges();
        this._selSideScope = null;
        this._selSideScopeKey = '';
        this.quotePill.hidden = true;
      });

      this._onSel = () => {
        if (!this.selectionQuote) { this.quotePill.hidden = true; return; }
        const sel = window.getSelection();
        const txt = sel ? sel.toString().trim() : '';
        if (!txt || txt.length < 5 || !sel.rangeCount) {
          this.quotePill.hidden = true;
          this._selSideScope = null;
          this._selSideScopeKey = '';
          return;
        }
        const range = sel.getRangeAt(0);
        const container = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
        const sideScope = container ? this.getSideChatScope(container) : null;
        const inBlocked = !container || container.closest('[data-pulse-composer="true"], [data-pulse-secondary-composer="1"], [role="dialog"], [role="alertdialog"]');
        const inForeignSec = this.isInSecondaryArea(container) && !sideScope;
        if (inBlocked || inForeignSec || (!sideScope && container.closest('aside'))) {
          this.quotePill.hidden = true;
          this._selSideScope = null;
          this._selSideScopeKey = '';
          return;
        }
        const rect = range.getBoundingClientRect();
        if (!rect || rect.width < 4) { this.quotePill.hidden = true; return; }
        this._selSideScope = sideScope || null;
        this._selSideScopeKey = sideScope ? this.getSideScopeKey(sideScope) : '';
        this.selectedText = txt.slice(0, 1800);
        this.quotePill.hidden = false;
        this._qFollow();
      };

      this._onFocus = () => {
        if (this.hasUnread) {
          this.hasUnread = false;
          document.title = this.baseTitle;
        }
        if (!this.destroyed && this.sessionDraftGuard) this.tryAutoRestoreDraft();
      };

      document.addEventListener('selectionchange', this._onSel);
      window.addEventListener('focus', this._onFocus);

      this._onComposerGuardActivity = e => {
        if (this.destroyed || this._draftInputSuppressed) return;
        const t = e.target;
        const el = toEl(t);
        if (!el || this.isInSecondaryArea(el) || !el.closest?.('[data-pulse-composer="true"]')) return;
        const ed = this.findVisibleComposerEditor();
        const inEd = Boolean(ed && (t === ed || ed.contains(t)));
        if (e.type === 'compositionstart' || e.type === 'compositionupdate') {
          if (inEd) { this._isComposing = true; if (e.type === 'compositionstart') this.hideGrillTip(); }
        } else if (e.type === 'compositionend' || (this._isComposing && isNonCompInput(e))) {
          if (inEd) this._isComposing = false;
        }
        this.cancelComposerActions();
        if (e.type !== 'input' && e.type !== 'compositionend') return;
        // Decouple quote capsule sync from sessionDraftGuard so disabling drafts never blocks quote folding/undo
        if (inEd) this.scheduleQuoteSync();
        if (!this.sessionDraftGuard || !inEd) return;
        // Capture at input time. At the next telemetry update this node may belong to a different chat.
        const key = this.resolveSessionKey();
        if (key !== this.activeSessionKey) this.syncSessionDraft();
        this.cancelDraftRestore();
        this.cancelUndoSync();
        this.captureSessionDraft(key, this.getEditorText(ed));
      };
      this._onSideCompGuard = e => {
        if (this.destroyed) return;
        const el = toEl(e.target);
        if (!el || !this.hasExplicitSideChatMarker(el)) return;
        if (e.type === 'compositionstart' || e.type === 'compositionupdate') { this._sideComposing = true; if (e.type === 'compositionstart') this.hideGrillTip(); }
        else if (e.type === 'compositionend' || e.type === 'focusout' || isNonCompInput(e)) { this._sideComposing = false; this.scheduleQuoteSync(); }
      };
      this._onComposerFocusOut = e => {
        if (this.destroyed || !this._isComposing) return;
        const t = e.target;
        const ed = this.findVisibleComposerEditor();
        if (!ed || !(t === ed || ed.contains(t))) return;
        const rel = e.relatedTarget;
        if (rel && (rel === ed || ed.contains(rel))) return;
        this._isComposing = false;
        this.scheduleQuoteSync();
      };
      this._onComposerFileChange = e => {
        if (e.target?.matches?.('input[type="file"]') && !this.isInSecondaryArea(e.target) &&
            (e.target.closest('[data-pulse-composer="true"]') || e.target.closest('[data-codex-composer-root]'))) this.cancelComposerActions();
      };
      this._onVisibilityGuard = () => {
        if (document.hidden) this._onWindowBlurGuard();
        else if (!this.destroyed && this.sessionDraftGuard) this.tryAutoRestoreDraft();
      };
      this._onWindowBlurGuard = () => {
        this.hideGrillTip();
        this.closeGrillPopover(false);
        this._isComposing = false;
        this._palComposing = false;
        this._sideComposing = false;
        this.cancelComposerActions();
        this.cancelPendingPaste();
        this.cancelUndoSync();
      };
      this._onDraftUndoKey = e => {
        if (this.destroyed || !this.sessionDraftGuard || e.isComposing || e.keyCode === 229 || this._isComposing || this.paletteOpen) return;
        const k = String(e.key || '').toLowerCase();
        if (!(e.ctrlKey || e.metaKey) || e.altKey || !(k === 'z' || (e.ctrlKey && !e.metaKey && !e.shiftKey && k === 'y'))) return;
        const el = toEl(e.target);
        if (!el || this.isInSecondaryArea(el) || !el.closest?.('[data-pulse-composer="true"]') || el.closest?.('button,[role="button"],[data-composer-attachments],a')) return;
        const ed = this.findVisibleComposerEditor();
        if (!ed || !(el === ed || ed.contains(el))) return;
        const key = this.resolveSessionKey(), before = this.getEditorText(ed);
        // A host history transaction can change ProseMirror without an input event.
        const sync = () => {
          if (this.destroyed || this._undoSyncTimer !== timer || !this.sessionDraftGuard || this._isComposing) return;
          if (this.resolveSessionKey() !== key || !ed.isConnected || ed !== this.findVisibleComposerEditor()) return;
          const after = this.getEditorText(ed);
          if (after === before) return;
          this.cancelUndoSync();
          this.cancelDraftRestore();
          this.captureSessionDraft(key, after);
        };
        this.cancelUndoSync();
        const timer = this._undoSyncTimer = setTimeout(sync, 32);
        queueMicrotask(sync);
      };
      this._qAttempt=e=>this._qSending(e);
      for(const type of ['click','keydown','submit']) document.addEventListener(type,this._qAttempt,true);
      this._onDraftSendKey = e => {
        const el = toEl(e.target);
        if (this.destroyed || !el || this.isInSecondaryArea(el) || !el.closest?.('[data-pulse-composer="true"]')) return;
        const isEdKey = !el.closest?.('button, [role="button"], [data-composer-attachments], a') &&
          Boolean(el.closest?.('textarea, [contenteditable="true"], [role="textbox"], .ProseMirror'));
        if (!e.defaultPrevented && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.cancelComposerActions();
        if (isEdKey && !this.paletteOpen && e.key === 'Enter' && !e.shiftKey && !e.altKey &&
            !e.isComposing && e.keyCode !== 229 && !this._isComposing) this.checkDraftAfterSend(e);
      };
      this._onDraftSendClick = e => {
        const btn = toEl(e.target)?.closest?.('[data-pulse-composer="true"] button');
        if (btn && !btn.disabled && !this.isInSecondaryArea(btn) &&
            !/stop|cancel|voice|停止|中止|取消|语音|录音/i.test(btn.ariaLabel || '') &&
            (btn.matches('.bg-composer-primary,[type="submit"],[data-testid="send-button"]') ||
              /^(发送|提交|发送消息|send|send message|send prompt)$/i.test(btn.ariaLabel || ''))) {
          this.cancelComposerActions();
          this.checkDraftAfterSend();
        }
      };
      this._onDraftSendSubmit = e => {
        const f = toEl(e.target);
        if (!this.destroyed && f && !this.isInSecondaryArea(f) && (f.closest?.('[data-pulse-composer="true"]') || f.querySelector?.('[data-pulse-composer="true"]'))) {
          this.cancelComposerActions();
          this.checkDraftAfterSend();
        }
      };
      this._composerEvents = ['beforeinput', 'input', 'paste', 'drop', 'compositionstart', 'compositionupdate', 'compositionend'];
      for (const type of this._composerEvents) document.addEventListener(type, this._onComposerGuardActivity, true);
      this._sideCompEvents = ['compositionstart', 'compositionupdate', 'compositionend', 'input', 'focusout'];
      for (const type of this._sideCompEvents) document.addEventListener(type, this._onSideCompGuard, true);
      document.addEventListener('focusout', this._onComposerFocusOut, true);
      document.addEventListener('change', this._onComposerFileChange, true);
      document.addEventListener('visibilitychange', this._onVisibilityGuard);
      window.addEventListener('blur', this._onWindowBlurGuard);
      document.addEventListener('keydown', this._onDraftSendKey, true);
      document.addEventListener('keydown', this._onDraftUndoKey, true);
      document.addEventListener('click', this._onDraftSendClick, true);
      document.addEventListener('submit', this._onDraftSendSubmit, true);

      // Dual-Rail Optical 3s Cancellable Auto-Compact Capsule
      const ac = document.createElement('div');
      ac.id = 'pulse-auto-compact';
      ac.setAttribute('role', 'status');
      ac.hidden = true;
      ac.innerHTML = `
        <span class="pac-dot"></span>
        <span class="pac-txt">上下文 <b data-ac-pct>0%</b> · <em data-ac-sec>3.0s</em> 后自动发送 <code>/compact</code></span>
        <button type="button" class="pac-primary" data-ac-act="now">立即压缩</button>
        <button type="button" class="pac-cancel" data-ac-act="cancel">取消</button>
        <i class="pac-rail"><em data-ac-bar></em></i>
      `;
      ac.addEventListener('click', e => {
        const b = e.target.closest('button[data-ac-act]');
        if (!b) return;
        if (b.dataset.acAct === 'now') this.executeAutoCompactNow();
        else this.cancelAutoCompact(true);
      });
      this.shadow.appendChild(ac);
      this.autoCompactEl = ac;

      // Full-Workspace 4-Mode Optical Precision Context Menu (excludes left sidebar & native dialogs)
      const cm = document.createElement('div');
      cm.id = 'pulse-ctx-menu';
      cm.setAttribute('role', 'menu');
      cm.hidden = true;
      cm.addEventListener('mousedown', e => {
        // Prevent losing ProseMirror caret or active text selection when clicking menu actions
        e.preventDefault();
      });
      cm.addEventListener('click', e => {
        if (this._ctxSnap?.nav) return this._ctxSnap.nav.select(e.target.closest('button'));
        const b = e.target.closest('button[data-cma]');
        if (!b) return;
        e.stopPropagation();
        this.runContextMenuAction(b.dataset.cma);
      });
      cm.addEventListener('pointerover', e => this._ctxSnap?.nav?.hover(e.target.closest('button')));
      cm.addEventListener('pointerleave', () => this._ctxSnap?.nav?.hover(null));
      this.shadow.appendChild(cm);
      this.ctxMenuEl = cm;

      this._onDocContextMenu = e => this.handleDocumentContextMenu(e);
      // Run last, after the host's delegated handlers. Leave editing, selected
      // text, special surfaces and real media/link commands to their owners.
      this._onAssetMenu = e => {
        this.handleAssetMenu(e);
        if (!this.contextMenu || e.defaultPrevented || e.shiftKey || e.clientY < 42) return;
        const t = e.composedPath()[0];
        if (!t?.closest || t.isContentEditable || window.getSelection()?.toString() ||
            t.closest('input,textarea,select,option,[role="textbox"],[role="listbox"],[role="combobox"],a,[role="link"],video,audio,img,canvas,iframe,object,embed,[data-pulse-native-menu],.monaco-editor,.xterm,[data-tab-id^="terminal:"],[data-composer-attachment-pill],[data-dot-file-card],[data-dot-file-chip]')) return;
        // Electron's only fallback for an ordinary blank surface is Select All.
        this._restoreMenu?.();
        e.preventDefault();
      };
      this._onCtxCloseDown = e => {
        this._restoreMenu?.();
        if (!this.ctxMenuEl || this.ctxMenuEl.hidden) return;
        if (e.composedPath().includes(this.ctxMenuEl)) return;
        this.closeContextMenu();
      };
      this._onCtxCloseKey = e => {
        if (this._ctxSnap?.nav) return this._ctxSnap.nav.key(e);
        if (this._ctxSnap?.mode === 'asset') {
          if (e.key === 'Tab') return this.closeContextMenu();
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            const origin = this._ctxSnap.activeAtMenu;
            this.closeContextMenu();
            if (origin?.isConnected) origin.focus({ preventScroll: true });
            return;
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            e.stopPropagation();
            const items = [...cm.querySelectorAll('button:enabled')];
            if (!items.length) return;
            const i = items.indexOf(this.shadow.activeElement);
            items[(items.length + (e.key === 'ArrowDown' ? i + 1 : Math.max(0, i) - 1)) % items.length].focus({ preventScroll: true });
            return;
          }
        }
        if (e.key === 'Escape' && this.ctxMenuEl && !this.ctxMenuEl.hidden) {
          this.closeContextMenu();
        }
      };
      this._onCtxBlur = () => {
        this.closeContextMenu();
        this.cancelPendingPaste('blur');
      };
      this._onCtxCloseScroll = () => this.closeContextMenu();
      document.addEventListener('contextmenu', this._onDocContextMenu, true);
      window.addEventListener('contextmenu', this._onAssetMenu);
      document.addEventListener('pointerdown', this._onCtxCloseDown, true);
      // Editors can consume Escape on document before it reaches the menu.
      window.addEventListener('keydown', this._onCtxCloseKey, true);
      window.addEventListener('blur', this._onCtxBlur);
      window.addEventListener('resize', this._onCtxCloseScroll);
    }

    cancelComposerActions() {
      this.cancelAutoSend();
      if (this._autoCompactTimer) this.cancelAutoCompact(false);
      this.cancelPendingSubmit('cancelled');
      this.cancelDraftRestore();
    }

    cancelUndoSync() {
      if (this._undoSyncTimer) clearTimeout(this._undoSyncTimer);
      this._undoSyncTimer = 0;
    }

    stopDraftWatch() {
      this._sendObserver?.disconnect();
      this._sendObserver = null;
      clearTimeout(this._sendWatchTimer);
    }

    checkDraftAfterSend(enter) {
      if (this.destroyed || !this.sessionDraftGuard) return;
      const ed = this.findVisibleComposerEditor(), key = this.resolveSessionKey();
      if (!ed || !this.sessionDrafts.has(key) || !this.getEditorText(ed).trim()) return;
      // Input replaces the draft generation, even when the user types the same message again.
      // Hosts commonly prevent Enter, then silently clear the editor after an async submit.
      this.stopDraftWatch();
      const att = {};
      this._sendAttemptDrafts.set(key, att);
      const check = () => {
        if (this.destroyed || this._sendAttemptDrafts.get(key) !== att || this.resolveSessionKey() !== key) return;
        const current = ed.isConnected ? ed : this.findVisibleComposerEditor();
        if (current && !this.getEditorText(current).trim()) {
          this.clearSessionDraft(key);
          this.stopDraftWatch();
        }
      };
      this._sendObserver = new MutationObserver(check);
      this._sendObserver.observe(ed, { childList: true, characterData: true, subtree: true });
      queueMicrotask(() => {
        att.vetoed = enter?.defaultPrevented;
        check();
      });
      this._sendWatchTimer = setTimeout(() => {
        this.stopDraftWatch();
        check();
        // A shortcut, validation failure or picker may leave the text untouched.
        if (this._sendAttemptDrafts.get(key) === att && this.resolveSessionKey() === key &&
            ed.isConnected && this.getEditorText(ed).trim()) this._sendAttemptDrafts.delete(key);
      }, 3500);
    }

    matchesLiveThread(key, tel = this.getTelemetry?.()) {
      if (!key?.startsWith('tid:') || tel?.lockedThreadId || tel?.subagents?.lockedSubagentId ||
          tel?.session?.isLocked || tel?.session?.isNewChat) return false;
      const ui = this.getActiveUiThread?.();
      return Boolean(ui?.threadId && key === `tid:${ui.threadId}` && ui.threadId === tel?.session?.threadId);
    }

    resolveSessionKey(overrideThreadId = '', telemetry = null) {
      if (typeof overrideThreadId === 'string' && overrideThreadId.trim()) {
        const raw = overrideThreadId.trim();
        return /^(?:tid|ui|dom):/.test(raw) ? raw : `tid:${raw}`;
      }
      const ui = this.getActiveUiThread?.();
      if (ui?.threadId) return `tid:${ui.threadId}`;
      if (ui?.isNewChat) return 'ui:new';
      const tel = telemetry || this.getTelemetry?.() || null;
      const telLocked = Boolean(tel?.lockedThreadId || tel?.subagents?.lockedSubagentId || tel?.session?.isLocked);
      if (!telLocked) {
        if (tel?.session?.isNewChat) return 'ui:new';
        const tid = String(tel?.session?.threadId || '').trim();
        if (tid) return `tid:${tid}`;
      }
      const pathKey = `${location.pathname || '/'}`;
      const titleKey = (document.title || 'Codex').replace(/^\(✓ 新回复\)\s*/, '').trim();
      return `dom:${pathKey}:${shortHash(titleKey)}`;
    }

    runWithDraftInputSuppressed(fn) {
      this._draftInputSuppressed += 1;
      try {
        return typeof fn === 'function' ? fn() : undefined;
      } finally {
        this._draftInputSuppressed = Math.max(0, this._draftInputSuppressed - 1);
      }
    }

    cancelDraftRestore() {
      clearTimeout(this._restoreTimer);
      this._restoreTimer = 0;
      this._restoreKey = '';
      this._restoreLeft = 0;
    }

    _isOtherInputFocused(ed) {
      if (this.paletteOpen || this.isQuotePopoverOpen() || this.shadow?.activeElement) return true;
      const ae = document.activeElement;
      if (!ae || ae === document.body || ae === document.documentElement || ae === ed || ed?.contains?.(ae)) return false;
      if (this.isInSecondaryArea(ae)) return true;
      return Boolean(ae.matches?.('input, textarea, select, [contenteditable="true"], [role="searchbox"], [role="combobox"], [role="textbox"]') || ae.closest?.('[role="search"], [role="dialog"]'));
    }

    tryAutoRestoreDraft(keyOverride = '', hasExplicitOverride = false, immediate = false) {
      if (this.destroyed || !this.sessionDraftGuard || document.hidden || (document.hasFocus && !document.hasFocus())) return false;
      const key = keyOverride || this.activeSessionKey || this.resolveSessionKey();
      if (!key || !key.startsWith('tid:')) return false;
      if (key !== this.activeSessionKey) return false;
      const uiTid = this.getActiveUiThread?.()?.threadId;
      if (!hasExplicitOverride && (!uiTid || uiTid !== key.slice(4))) return false;
      if (this._manualOnlyDrafts.has(key)) return false;
      const saved = this.sessionDrafts.get(key);
      if (!saved || !saved.trim()) return false;
      const curEd = this.findVisibleComposerEditor();
      if (this._sendAttemptDrafts.has(key)) {
        if (curEd && !this.getEditorText(curEd).trim()) this.clearSessionDraft(key);
        return false;
      }
      if (curEd && this._isOtherInputFocused(curEd)) return false;
      if (curEd && (this._isComposing || this._pendingPaste || this.hasComposerAttachments() || this.getEditorText(curEd).trim())) return false;
      this.cancelDraftRestore();
      this._restoreKey = key;
      this._restoreLeft = 6;
      const attempt = () => {
        this._restoreTimer = 0;
        if (this.destroyed || document.hidden || (document.hasFocus && !document.hasFocus()) || !this.sessionDraftGuard || this.activeSessionKey !== key || this._restoreKey !== key) return false;
        const curUiTid = this.getActiveUiThread?.()?.threadId;
        if (!hasExplicitOverride && (!curUiTid || curUiTid !== key.slice(4))) return false;
        if (this._manualOnlyDrafts.has(key)) return false;
        const latest = this.sessionDrafts.get(key);
        if (!latest || !latest.trim()) return false;
        const ed = this.findVisibleComposerEditor();
        if (this._sendAttemptDrafts.has(key)) {
          if (ed && !this.getEditorText(ed).trim()) this.clearSessionDraft(key);
          return false;
        }
        if (!ed || !this.isEditorVisible(ed)) {
          if (--this._restoreLeft > 0) this._restoreTimer = setTimeout(attempt, 220);
          return false;
        }
        if (this._isOtherInputFocused(ed)) return false;
        if (this._isComposing || this._pendingPaste || this.hasComposerAttachments() || this.getEditorText(ed).trim()) return false;
        const prevFocus = document.activeElement;
        this.setEditorText(ed, latest, { suppressDraftCapture: true });
        if (prevFocus && prevFocus !== ed && prevFocus.isConnected) {
          try { prevFocus.focus({ preventScroll: true }); } catch {}
        }
        this._restoreKey = '';
        this._restoreLeft = 0;
        this.onNotify?.({ icon: 'clipboard', tone: 'info', text: '已恢复本会话未发送草稿（纯内存暂存）' });
        return true;
      };
      if (immediate) return attempt();
      this._restoreTimer = setTimeout(attempt, 110);
      return true;
    }

    captureSessionDraft(key, rawText) {
      if (this.destroyed || !this.sessionDraftGuard || !key) return false;
      const text = String(rawText ?? '').replace(/\r\n?/g, '\n');
      if (this._sendAttemptDrafts.has(key)) this.stopDraftWatch();
      this._newChatBackup = null;
      if (text.trim()) {
        this._manualOnlyDrafts.delete(key);
        this._sendAttemptDrafts.delete(key);
        this.sessionDrafts.delete(key);
        this.sessionDrafts.set(key, text);
        while (this.sessionDrafts.size > 16) {
          const oldest = this.sessionDrafts.keys().next().value;
          this.sessionDrafts.delete(oldest);
          this._manualOnlyDrafts.delete(oldest);
          this._sendAttemptDrafts.delete(oldest);
        }
        return true;
      }
      this.sessionDrafts.delete(key);
      this._manualOnlyDrafts.delete(key);
      this._sendAttemptDrafts.delete(key);
      return false;
    }

    saveCurrentSessionDraft(keyOverride = '') {
      if (this.destroyed || !this.sessionDraftGuard) return false;
      const key = keyOverride || this.resolveSessionKey();
      if (!key) return false;
      this.activeSessionKey = key;
      const ed = this.findVisibleComposerEditor();
      if (!ed) return false;
      return this.captureSessionDraft(key, this.getEditorText(ed));
    }

    clearSessionDraft(keyOverride = '') {
      const key = keyOverride || this.activeSessionKey || this.resolveSessionKey();
      if (key) {
        this.sessionDrafts.delete(key);
        this._manualOnlyDrafts.delete(key);
        this._sendAttemptDrafts.delete(key);
        if (this._newChatBackup?.key === key) this._newChatBackup = null;
      }
    }

    syncSessionDraft(threadId = '', immediate = false, telemetry = null) {
      if (this.destroyed) return false;
      const hasExplicitOverride = typeof threadId === 'string' && threadId.trim().length > 0;
      const nextKey = this.resolveSessionKey(hasExplicitOverride ? threadId : '', telemetry);
      if (!nextKey) return false;
      if (!this.activeSessionKey) {
        this.activeSessionKey = nextKey;
        if (this._lastRenderedQueueKey !== nextKey) this.renderDraftQueue();
        return false;
      }
      const curMainEd = this.findVisibleComposerEditor();
      const edReplaced = Boolean(curMainEd && this._lastMainEd && curMainEd !== this._lastMainEd);
      this._lastMainEd = curMainEd || this._lastMainEd;
      if (nextKey === this.activeSessionKey) {
        if (this._autoSendTimer && !this.canAutoSendNow(this._autoSendSessionKey, this._autoSendEditor)) {
          this.cancelAutoSend();
        }
        if (this._lastRenderedQueueKey !== nextKey) this.renderDraftQueue();
        if (edReplaced && nextKey.startsWith('tid:') && this.sessionDrafts.has(nextKey)) {
          this.tryAutoRestoreDraft(nextKey, hasExplicitOverride, false);
        }
        return false;
      }
      this.cancelComposerActions();
      this.cancelPendingPaste();
      clearTimeout(this._queueConfirmTimer);
      this.closeContextMenu();
      if (this.paletteOpen) this.closeQuickPalette();
      this.closeSelectionPill();
      this.selectedText = '';
      this._isComposing = false;
      this._busyThreadKey = '';
      if (!this.activeSessionKey.startsWith('tid:')) this.sessionDrafts.delete(this.activeSessionKey);
      this.stopDraftWatch();
      this.hideGrillTip();
      const prevAtt = this._sendAttemptDrafts.get(this.activeSessionKey);
      if (prevAtt?.vetoed) this._sendAttemptDrafts.delete(this.activeSessionKey);
      if (!this.activeSessionKey.startsWith('tid:')) this._sendAttemptDrafts.delete(this.activeSessionKey);
      this._newChatBackup = null;
      this.cancelUndoSync();
      this.activeSessionKey = nextKey;
      this.renderDraftQueue();
      this._emitManualCompactState();
      return this.tryAutoRestoreDraft(nextKey, hasExplicitOverride, immediate);
    }

    getSessionDraftStats() {
      return {
        enabled: Boolean(this.sessionDraftGuard),
        activeKey: this.activeSessionKey,
        count: this.sessionDrafts.size,
        keys: [...this.sessionDrafts.keys()]
      };
    }

    getRailLayoutInfo() {
      const vis = Boolean(this.turnRail && this.rail && !this.rail.hidden);
      const tr = this.turnRail ? document.querySelector('#chat-thread,[data-rail-chat-transcript="true"],[data-thread-find-target="conversation"]') : null;
      const r = vis ? this.rail.getBoundingClientRect() : null;
      return { active: vis || Boolean(tr && tr.getBoundingClientRect().height > 60), width: r?.width > 12 ? Math.round(r.width) : 28, height: r?.height > 20 ? Math.round(r.height) : 180 };
    }

    setRailRightOffset(px = 0, info = null) {
      if (!this.rail) return;
      const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
      const rW = this.rail.offsetWidth > 12 ? this.rail.offsetWidth : 28;
      const rH = this.rail.offsetHeight > 20 ? this.rail.offsetHeight : 180;
      const isSplit = Boolean(info?.hasRightSplit && info.paneRect);
      const rr = isSplit ? Math.max(10, Math.round(vw - info.paneRect.right + 10)) : 10 + Math.max(0, Math.round(Number(px) || 0));
      this.rail.style.right = rr + 'px';
      const rl = vw - rr - rW, rt = Math.max(0, (vh - rH) / 2), rb = Math.min(vh, (vh + rH) / 2);
      const hitO = Boolean(info?.overlayRects?.some(o => o && rl < o.right + 4 && vw - rr > o.left - 4 && rt < o.bottom + 4 && rb > o.top - 4));
      const cR = info?.contentRect;
      const hitC = isSplit
        ? Boolean(info.paneRect.width < 460 || (cR && cR.right <= info.paneRect.right + 8 && rl < cR.right + 4 && rt < cR.bottom && rb > cR.top))
        : Boolean(info?.contentRight > 0 && rl < info.contentRight + 4);
      if (hitC || hitO) this.rail.setAttribute('data-split-hidden', '1');
      else this.rail.removeAttribute('data-split-hidden');
    }

    configure(cfg = {}) {
      for (const k of ['codeFold', 'turnRail', 'selectionQuote', 'unreadBadge', 'sidebarBadges', 'queueAutoSend', 'promptDirectSend', 'sessionDraftGuard', 'turnFooterStats', 'contextMenu']) {
        if (typeof cfg[k] === 'boolean') this[k] = cfg[k];
      }
      this.syncBadgeMotion(cfg.groupDotsStrength, cfg.statusRingStrength);
      if (cfg.tokenBasis === 'total' || cfg.tokenBasis === 'billable') this.tokenBasis = cfg.tokenBasis;
      if (typeof cfg.unit === 'string' && cfg.unit) this.unit = cfg.unit;
      if (typeof cfg.currency === 'string' && cfg.currency) this.currency = cfg.currency;
      if (Number.isFinite(Number(cfg.autoCompactThreshold))) {
        const v = Number(cfg.autoCompactThreshold);
        this.autoCompactThreshold = [0, 75, 80, 85, 90].includes(v) ? v : 0;
        if (!this.autoCompactThreshold) this.cancelAutoCompact(false);
      }
      if (!this.contextMenu) this.closeContextMenu();
      if (!this.sessionDraftGuard) {
        this.cancelDraftRestore();
        this.stopDraftWatch();
        this.cancelUndoSync();
        this.sessionDrafts.clear();
        this._manualOnlyDrafts.clear();
        this._sendAttemptDrafts.clear();
        this._newChatBackup = null;
      }
      if (!this.queueAutoSend) this.cancelAutoSend();
      this.renderDraftQueue();
      this._sbDirty = true;
      this._lastTfSig = '';
      this.syncSidebarBadges(this.getTelemetry?.());
      this.scanDom(true);
      this.syncTurnFooters(this.getTelemetry?.());
    }

    syncBadgeMotion(dots = 60, ring = 60) {
      const root = document.documentElement;
      if (!this.sidebarBadges || this.destroyed) {
        root.removeAttribute('data-pulse-sb');
        root.style.removeProperty('--cp-dots');
        root.style.removeProperty('--cp-ring');
        return;
      }
      const modes = [dots && 'dots', ring && 'ring'].filter(Boolean).join(' ');
      if (root.dataset.pulseSb !== modes) root.dataset.pulseSb = modes;
      root.style.setProperty('--cp-dots', dots / 100);
      root.style.setProperty('--cp-ring', ring / 100);
    }

    invalidateSidebarBadges() {
      this._sbDirty = true;
    }

    syncGroupDots() {}

    _syncSbMenu(row) {
      const open = Boolean(row.querySelector(this._sbMenuSel));
      if (open) row.setAttribute('data-pulse-sb-menu-open', '1');
      else row.removeAttribute('data-pulse-sb-menu-open');
      return open;
    }

    syncSidebarBadges(tel, force = false) {
      const aside = document.querySelector('aside.app-shell-left-panel,aside.left-nav,aside[data-pulse-left-nav="1"]') || document.querySelector('#root aside,aside');
      const clr = n => {
        if (!n) return;
        n.querySelectorAll?.(':scope>.pulse-sb-badge').forEach(b => b.remove());
        n.querySelectorAll?.('.pulse-sb-date').forEach(d => d.remove());
        n.querySelectorAll?.('[data-pulse-sb-flex],[data-pulse-sb-title],[data-pulse-sb-slot],[data-pulse-sb-native-st],[data-pulse-sb-title-tip]').forEach(c => {
          c.removeAttribute('data-pulse-sb-flex');
          c.removeAttribute('data-pulse-sb-title');
          c.removeAttribute('data-pulse-sb-slot');
          c.removeAttribute('data-pulse-sb-native-st');
          if (c.hasAttribute('data-pulse-sb-title-tip')) { c.removeAttribute('title'); c.removeAttribute('data-pulse-sb-title-tip'); }
        });
        n.removeAttribute?.('data-pulse-sb-active');
        n.removeAttribute?.('data-pulse-sb-group');
        n.removeAttribute?.('data-pulse-sb-row');
        n.removeAttribute?.('data-pulse-sb-flex');
        n.removeAttribute?.('data-pulse-sb-title');
        n.removeAttribute?.('data-pulse-sb-slot');
        n.removeAttribute?.('data-pulse-sb-menu-open');
        n.removeAttribute?.('data-pulse-sb-actions');
        if (n.dataset?.cpPosSet === '1') { n.style.removeProperty('position'); delete n.dataset.cpPosSet; }
      };
      if (!this.sidebarBadges || !aside || !tel) {
        clearTimeout(this._sbExpiry);
        clearTimeout(this._sbMidnightTimer);
        this._sbMidnightTimer = 0;
        this._sbDayKey = '';
        this._sbCardRows = new WeakMap();
        if (this.statusCard?.side === 'left') this.statusCard.hide();
        this._lastSbTel = null; this._lastSbAside = null; this._sbDirty = true;
        this._sbRows?.forEach(clr); this._sbRows?.clear();
        document.querySelectorAll('.pulse-sb-badge,.pulse-sb-date').forEach(n => n.remove());
        document.querySelectorAll('[data-pulse-sb-active],[data-pulse-sb-row],[data-pulse-sb-group],[data-pulse-sb-flex],[data-pulse-sb-title],[data-pulse-sb-slot],[data-pulse-sb-native-st],[data-pulse-sb-menu-open],[data-pulse-sb-title-tip],[data-cp-pos-set]').forEach(clr);
        return;
      }
      const nowDate = new Date();
      const now = nowDate.getTime();
      const dayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;
      if (!force && this._lastSbTel === tel && this._lastSbAside === aside && !this._sbDirty && this._sbDayKey === dayKey) return;
      this._lastSbTel = tel; this._lastSbAside = aside; this._sbDirty = false; this._sbDayKey = dayKey;
      const s = tel.session || {}, ph = s.activePhase || 'idle', prio = { waiting: 5, error: 4, running: 3, completed: 2, stopped: 1, idle: 0 };
      const higher = (a, b) => (prio[b] || 0) > (prio[a] || 0) ? b : a;
      let expiry = Infinity;
      const recent = time => {
        const t = Number(time);
        if (!Number.isFinite(t) || t <= 0) return 'idle';
        const end = t + 10000;
        if (!(end > now && end <= now + 15000)) return 'idle';
        expiry = Math.min(end, expiry);
        return 'completed';
      };
      const itemSt = it => it.waitingForInput ? 'waiting'
        : (it.isStopped || it.status === 'stopped') ? 'stopped'
        : it.status === 'error' ? 'error'
        : it.status === 'completed' ? recent(it.completedAt)
        : (it.status || 'idle');
      const aSt = s.waitingForInput ? 'waiting'
        : (s.isStopped || s.status === 'stopped') ? 'stopped'
        : s.status === 'error' ? 'error'
        : (s.status === 'running' || ['thinking', 'tool', 'generating'].includes(ph)) ? 'running'
        : (s.status === 'completed' || ph === 'completed') ? recent(s.completedAt || s.completedTurns?.at(-1)?.completedAt)
        : 'idle';
      const nm = v => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const normId = v => nm(v).replace(/^local:/, '');
      const rowText = el => {
        if (!el) return '';
        const t = el.querySelector?.('[data-marquee-content],[data-thread-title]');
        if (t) return nm(t.textContent);
        let out = '';
        for (const ch of el.childNodes) {
          if (ch.nodeType === 3) out += ' ' + ch.nodeValue;
          else if (ch.nodeType === 1 && !ch.classList.contains('pulse-sb-date') && !ch.classList.contains('pulse-sb-badge') && !ch.classList.contains('ms-2')) out += ' ' + ch.textContent;
        }
        return nm(out);
      };
      const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
      const yestStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - 1).getTime();
      const tomStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1).getTime();
      const pad2 = n => String(n).padStart(2, '0');
      const fmtDate = ts => {
        const t = Number(ts);
        if (!Number.isFinite(t) || t <= 0) return { short: '', full: '' };
        const d = new Date(t);
        if (Number.isNaN(d.getTime())) return { short: '', full: '' };
        const hh = pad2(d.getHours()), mm = pad2(d.getMinutes());
        const full = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${hh}:${mm}`;
        const short = (t >= todayStart && t < tomStart) ? `${hh}:${mm}`
          : (t >= yestStart && t < todayStart) ? '昨天'
          : `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
        return { short, full };
      };
      const readNativeRowUpdatedAt = (r, tid) => {
        try {
          const rawId = r.getAttribute('data-sidebar-archive-thread-id');
          const hostId = r.getAttribute('data-app-action-sidebar-thread-host-id');
          if (!rawId || !rawId.trim() || !hostId || !hostId.trim() || normId(rawId) !== tid) return 0;
          const fk = Object.keys(r).find(k => k.startsWith('__reactFiber$'));
          let f = fk ? r[fk] : null;
          let best = 0;
          const maxTs = now + 86400000;
          for (let d = 0; f && d <= 40; d++, f = f.return) {
            if (f.memoizedProps?.conversationId !== rawId) continue;
            const data = f.updateQueue?.memoCache?.data;
            if (!Array.isArray(data)) continue;
            for (let i = 0, il = Math.min(data.length, 64); i < il; i++) {
              const slot = data[i];
              if (!Array.isArray(slot)) continue;
              for (let k = 0, kl = Math.min(slot.length, 256); k < kl; k++) {
                const j = slot[k];
                if (!j || typeof j !== 'object') continue;
                if (j.conversationId !== rawId || j.hostId !== hostId) continue;
                const u = j.updatedAt;
                if (typeof u === 'number' && Number.isFinite(u) && u >= 946684800000 && u <= maxTs && u > best) best = u;
              }
            }
          }
          return best;
        } catch {
          return 0;
        }
      };
      const pMap = new Map(), pRawCnt = new Map(), sPMap = new Map(), byId = new Map(), byT = new Map(), tCnt = new Map(), updById = new Map(), errSigById = new Map(), aId = normId(s.threadId);
      const putUpd = (id, ts) => {
        const k = normId(id), n = Number(ts);
        if (k && Number.isFinite(n) && n > 0 && n > (updById.get(k) || 0)) updById.set(k, n);
      };
      if (tel.sessionUpdatedAt && typeof tel.sessionUpdatedAt === 'object') {
        for (const [k, v] of Object.entries(tel.sessionUpdatedAt)) putUpd(k, v);
      }
      const projs = tel.projects || [];
      for (const p of projs) { const k = nm(p?.name); if (k) pRawCnt.set(k, (pRawCnt.get(k) || 0) + 1); }
      for (const p of projs) { const k = nm(p?.name); if (k && pRawCnt.get(k) === 1 && p.status !== 'completed') pMap.set(k, p.status || 'idle'); }
      const list = tel.sessionsList || [];
      for (const it of list) { const tk = nm(it?.title); if (tk) tCnt.set(tk, (tCnt.get(tk) || 0) + 1); }
      for (const it of list) {
        if (!it) continue;
        const st = itemSt(it);
        const ik = normId(it.threadId || it.id), tk = nm(it.title), fk = nm(it.folderName);
        if (ik) {
          byId.set(ik, st);
          putUpd(ik, it.updatedAt);
          if (st === 'error') errSigById.set(ik, String(it.failedAt || it.failureDetail?.eventAt || it.statusUpdatedAt || '1'));
        }
        if (tk && (tCnt.get(tk) || 0) <= 1 && st !== 'idle') byT.set(tk, st);
        if (fk && (!sPMap.has(fk) || (prio[st] || 0) > (prio[sPMap.get(fk)] || 0))) sPMap.set(fk, st);
      }
      for (const bgArr of [tel.backgroundTasks?.items, tel.uiContext?.backgroundTasks?.items]) {
        if (!Array.isArray(bgArr)) continue;
        for (const it of bgArr) {
          if (!it) continue;
          const ik = normId(it.threadId || it.id);
          if (!ik) continue;
          putUpd(ik, it.updatedAt);
          const st = itemSt(it);
          if (!byId.has(ik) && st !== 'idle') byId.set(ik, st);
          if (st === 'error' && !errSigById.has(ik)) errSigById.set(ik, String(it.failedAt || it.failureDetail?.eventAt || it.statusUpdatedAt || '1'));
        }
      }
      if (!s.isNewChat && aId) {
        if (!byId.has(aId) && aSt !== 'idle') byId.set(aId, aSt);
        if (aSt === 'error' && !errSigById.has(aId)) errSigById.set(aId, String(s.failedAt || s.failureDetail?.eventAt || s.statusUpdatedAt || '1'));
      }
      if (!s.isNewChat && !aId && aSt !== 'idle') {
        const sk = nm(s.title); if (sk && (tCnt.get(sk) || 0) <= 1 && !byT.has(sk)) byT.set(sk, aSt);
      }
      const pRows = aside.querySelectorAll('[data-app-action-sidebar-project-row]'), tRows = aside.querySelectorAll('[data-app-action-sidebar-thread-row]');
      const pCnt = new Map();
      pRows.forEach(r => { const k = nm(r.getAttribute('data-app-action-sidebar-project-label') || r.textContent); if (k) pCnt.set(k, (pCnt.get(k) || 0) + 1); });
      const isCol = r => {
        const c = r.getAttribute('data-app-action-sidebar-project-collapsed'), a = r.getAttribute('aria-expanded');
        if (c === 'true' || (c !== 'false' && a === 'false')) return true;
        if (c === 'false' || a === 'true') return false;
        return !r.closest('[data-sidebar-project-container-id]')?.querySelector('[data-app-action-sidebar-thread-row]');
      };
      const TIP = { running: '运行中', waiting: '等待操作确认 / 提问', error: '执行失败', stopped: '本轮已中断', completed: '本轮已完成', unread: '有未读回复' };
      const prev = this._sbRows || new Set(), next = new Set(), colBox = new Set();
      const cardRows = new WeakMap();
      const put = (el, st, unread = false, group = false, errKey = '', errSig = '1', keepRow = false) => {
        if (!el) return;
        let b = el.querySelector(':scope>.pulse-sb-badge');
        if (unread && (!st || st === 'idle')) st = 'unread';
        if (st !== 'error' && errKey) this._sbErrFlashed.delete(errKey);
        if (!st || st === 'idle') {
          if (keepRow) {
            if (b) b.remove();
            el.removeAttribute('data-pulse-sb-active');
            el.querySelectorAll('[data-pulse-sb-native-st]').forEach(c => c.removeAttribute('data-pulse-sb-native-st'));
            next.add(el);
          } else {
            clr(el);
          }
          return;
        }
        next.add(el);
        if (el.getAttribute('data-pulse-sb-active') !== '1') el.setAttribute('data-pulse-sb-active', '1');
        if (!group && getComputedStyle(el).position === 'static') { el.style.position = 'relative'; el.dataset.cpPosSet = '1'; }
        if (!b) { b = document.createElement('span'); b.className = 'pulse-sb-badge'; el.appendChild(b); }
        const sameShape = b.dataset.st === st && b.hasAttribute('data-group') === group;
        const hadUnread = b.dataset.unread === 'true';
        const tip = TIP[st] + (unread && st !== 'unread' ? '，有未读回复' : '');
        if (!sameShape || hadUnread !== unread) {
          b.dataset.unread = unread ? 'true' : 'false';
          // A thread with a custom detail card should not also get a browser tooltip.
          b.title = keepRow && (st === 'error' || st === 'stopped') ? '' : tip;
          b.setAttribute('aria-label', tip);
        }
        if (!sameShape) {
          b.dataset.st = st;
          b.toggleAttribute('data-group', group);
          b.setAttribute('role', 'img');
          b.innerHTML = window.__CodexPulseIcons.statusBubbles[st] || '';
        }
        if (st === 'error' && errKey) {
          if (this._sbErrFlashed.get(errKey) !== errSig) {
            this._sbErrFlashed.set(errKey, errSig);
            if (document.documentElement.matches(group ? '[data-pulse-sb~="dots"]' : '[data-pulse-sb~="ring"]')
              && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
              b.querySelector('.psb-err')?.animate(
                [{ opacity: .5, transform: 'scale(.84)' }, { opacity: 1, transform: 'scale(1.18)' }, { opacity: 1, transform: 'scale(1)' }],
                { duration: 480, easing: 'ease-out' }
              );
            }
          }
        }
      };
      const isEndSlot = el => {
        if (!el || el.nodeType !== 1 || el.classList.contains('pulse-sb-date') || el.classList.contains('pulse-sb-badge') || el.hasAttribute('data-sidebar-preview-action')) return false;
        const cl = el.classList, cls = typeof el.className === 'string' ? el.className : '';
        return cl.contains('ms-2') || cl.contains('ms-[3px]') || /\b(?:group-hover:min-w-|group-focus-visible:min-w-|ms-\[?\d)/.test(cls);
      };
      const findRowSlot = r => {
        const trig = r.querySelector('[data-thread-title-trigger]');
        if (trig && trig.closest('[data-app-action-sidebar-thread-row]') === r) {
          for (let cur = trig; cur && cur.parentElement && cur.parentElement !== r; cur = cur.parentElement) {
            const par = cur.parentElement;
            if (par.parentElement !== r && !par.matches?.('.flex.w-full')) continue;
            let sib = cur.nextElementSibling;
            while (sib?.classList.contains('pulse-sb-date')) sib = sib.nextElementSibling;
            if (isEndSlot(sib)) return { flexHost: par, titleEl: cur, endSlot: sib };
            let last = par.lastElementChild;
            while (last && (last.classList.contains('pulse-sb-date') || last.classList.contains('pulse-sb-badge'))) last = last.previousElementSibling;
            if (last && last !== cur && isEndSlot(last)) return { flexHost: par, titleEl: cur, endSlot: last };
            break;
          }
        }
        const firstFlex = r.querySelector(':scope>.flex.w-full');
        if (firstFlex) {
          let last = firstFlex.lastElementChild;
          while (last && (last.classList.contains('pulse-sb-date') || last.classList.contains('pulse-sb-badge'))) last = last.previousElementSibling;
          if (isEndSlot(last)) {
            let prev = last.previousElementSibling;
            while (prev?.classList.contains('pulse-sb-date')) prev = prev.previousElementSibling;
            return { flexHost: firstFlex, titleEl: prev && prev !== firstFlex ? prev : null, endSlot: last };
          }
        }
        for (const cand of r.querySelectorAll('.ms-2,.ms-\\[3px\\],[class*="group-hover:min-w-14"]')) {
          if (cand.closest('[data-app-action-sidebar-thread-row]') !== r || cand.closest('[data-sidebar-preview-action]')) continue;
          const par = cand.parentElement;
          if (!par) continue;
          let prev = cand.previousElementSibling;
          while (prev?.classList.contains('pulse-sb-date')) prev = prev.previousElementSibling;
          return { flexHost: par, titleEl: prev && prev !== r ? prev : null, endSlot: cand };
        }
        return null;
      };
      const syncThreadRowLayout = (r, tid, active) => {
        if (getComputedStyle(r).position === 'static') { r.style.position = 'relative'; r.dataset.cpPosSet = '1'; }
        const parts = findRowSlot(r);
        const endSlot = parts?.endSlot || null;
        r.setAttribute('data-pulse-sb-row', endSlot ? 'ms2' : 'plain');
        let dateHost = r, beforeEl = null, titleEl = parts?.titleEl || null;
        if (endSlot) {
          const flexHost = parts.flexHost;
          if (flexHost) {
            flexHost.setAttribute('data-pulse-sb-flex', '1');
            if (titleEl && titleEl !== r) titleEl.setAttribute('data-pulse-sb-title', '1');
            endSlot.setAttribute('data-pulse-sb-slot', 'ms2');
            dateHost = flexHost;
            beforeEl = endSlot;
          }
          for (const ch of endSlot.children) {
            const isBtn = ch.tagName === 'BUTTON' || Boolean(ch.querySelector('button'));
            const isNativeSt = !isBtn && (ch.classList.contains('group-hover:hidden') || ch.matches('[role="status"],[data-loading-indicator],.bg-unread') || Boolean(ch.querySelector('[role="status"],[data-loading-indicator],.bg-unread')));
            if (active && isNativeSt) ch.setAttribute('data-pulse-sb-native-st', '1');
            else ch.removeAttribute('data-pulse-sb-native-st');
          }
        } else {
          beforeEl = r.querySelector(':scope>.pulse-sb-badge');
        }
        if (this._sbCardRows.get(r)?.tid !== tid) r.removeAttribute('data-pulse-sb-actions');
        if (this._syncSbMenu(r) && this.statusCard?.anchor === r) this.statusCard.hide(r);
        const tipHost = r.querySelector('[data-thread-title-trigger],[data-thread-title]') || titleEl;
        if (tipHost) {
          const rawTitle = r.querySelector('[data-pulse-grill-title]')?.dataset.pulseGrillTitle || r.getAttribute('data-app-action-sidebar-thread-title')
            || r.querySelector('[data-marquee-content],[data-thread-title]')?.textContent
            || titleEl?.textContent || '';
          const fullT = String(rawTitle).replace(/\s+/g, ' ').trim();
          if (fullT && (!tipHost.hasAttribute('title') || tipHost.hasAttribute('data-pulse-sb-title-tip'))) {
            if (tipHost.title !== fullT) tipHost.title = fullT;
            tipHost.setAttribute('data-pulse-sb-title-tip', '1');
          }
        }
        let dEl = r.querySelector('.pulse-sb-date');
        if (!dEl) {
          dEl = document.createElement('span');
          dEl.className = 'pulse-sb-date';
        }
        if (dEl.parentElement !== dateHost || (beforeEl && dEl.nextElementSibling !== beforeEl)) {
          dateHost.insertBefore(dEl, beforeEl);
        }
        const dt = tid ? fmtDate(updById.get(tid) || readNativeRowUpdatedAt(r, tid)) : { short: '', full: '' };
        if (dEl.textContent !== dt.short) dEl.textContent = dt.short;
        if (dt.full) { if (dEl.title !== dt.full) dEl.title = dt.full; }
        else if (dEl.hasAttribute('title')) dEl.removeAttribute('title');
      };
      const resolveThreadSt = r => {
        const tid = normId(r.getAttribute('data-sidebar-archive-thread-id') || r.getAttribute('data-app-action-sidebar-thread-id'));
        const isC = !s.isNewChat && (r.getAttribute('aria-current') === 'page' || r.getAttribute('data-app-action-sidebar-thread-active') === 'true' || r.getAttribute('data-app-action-sidebar-thread-selected') === 'true');
        if (tid) return byId.has(tid) ? byId.get(tid) : (isC && (!aId || tid === aId) ? aSt : 'idle');
        return isC ? aSt : (byT.get(nm(r.getAttribute('data-app-action-sidebar-thread-title')) || rowText(r)) || 'idle');
      };
      const nativeUnread = r => r.dataset.sidebarIndicator === 'unread' ||
        (!r.dataset.sidebarIndicator && Boolean(r.querySelector('.bg-unread')));
      const info = new Map();
      for (const r of tRows) {
        const tid = normId(r.dataset.sidebarArchiveThreadId || r.dataset.appActionSidebarThreadId);
        const unread = nativeUnread(r);
        let st = resolveThreadSt(r);
        const native = r.dataset.sidebarIndicator;
        if (native === 'working') st = higher('running', st);
        if (native === 'error' || native === 'failed') st = st === 'stopped' ? 'stopped' : higher('error', st);
        if (native === 'waiting' || native === 'approval') st = 'waiting';
        if (native === 'stopped') st = higher('stopped', st);
        info.set(r, { tid, st, unread, errSig: (tid && errSigById.get(tid)) || '1' });
      }
      const aggregate = (box, st, unread = false) => {
        let errSig = '1';
        for (const r of box?.querySelectorAll('[data-app-action-sidebar-thread-row]') || []) {
          const row = info.get(r);
          if (!row) continue;
          st = higher(st, row.st);
          unread ||= row.unread;
          if (row.st === 'error' && row.errSig) errSig = row.errSig;
        }
        return { st, unread, errSig };
      };
      const folders = new Map();
      pRows.forEach(r => {
        const col = isCol(r), bx = r.closest('[data-sidebar-project-container-id]');
        if (col && bx) colBox.add(bx);
        const lbl = nm(r.getAttribute('data-app-action-sidebar-project-label') || r.textContent);
        const pKey = `p:${bx?.getAttribute('data-sidebar-project-container-id') || lbl}`;
        if (!col) { put(r, 'idle', false, false, ''); return; }
        const dup = (pCnt.get(lbl) || 0) > 1 || (pRawCnt.get(lbl) || 0) > 1;
        let st = 'idle';
        if (!dup) st = higher(pMap.get(lbl) || 'idle', sPMap.get(lbl));
        if (!bx && !dup && !s.isNewChat && nm(s.folderName) === lbl) st = higher(st, aSt);
        const hasChildRows = Boolean(bx?.querySelector('[data-app-action-sidebar-thread-row]'));
        const summary = aggregate(bx, st === 'completed' && hasChildRows ? 'idle' : st, nativeUnread(r));
        folders.set(r, summary);
        put(r, summary.st, summary.unread, false, pKey, summary.errSig);
      });
      tRows.forEach(r => {
        const bx = r.closest('[data-sidebar-project-container-id]');
        const item = info.get(r);
        const rKey = `t:${item.tid || nm(r.getAttribute('data-app-action-sidebar-thread-title')) || rowText(r)}`;
        if (bx && colBox.has(bx)) {
          if (item.st !== 'error') this._sbErrFlashed.delete(rKey);
          put(r, 'idle', false, false, '');
          return;
        }
        const active = item.unread || (item.st && item.st !== 'idle');
        syncThreadRowLayout(r, item.tid, active);
        cardRows.set(r, { tid: item.tid, st: item.st });
        put(r, item.st, item.unread, false, rKey, item.errSig, true);
      });
      for (const toggle of aside.querySelectorAll('[data-app-action-sidebar-section-toggle][aria-expanded="false"]')) {
        const head = toggle.closest('[data-sidebar-archive-motion]');
        if (!head) continue;
        const box = toggle.closest('[data-app-action-sidebar-section]');
        const slot = head.querySelector('[data-sidebar-section-status]');
        if (slot?.querySelector('button')) continue;
        const nativeRun = Boolean(slot?.querySelector('[data-loading-indicator]'));
        const nativeUnr = Boolean(slot?.querySelector('.bg-unread'));
        const agg = aggregate(box, nativeRun ? 'running' : 'idle', nativeUnr);
        if (box) {
          for (const [row, summary] of folders) if (box.contains(row)) {
            agg.st = higher(agg.st, summary.st);
            agg.unread ||= summary.unread;
            if (summary.st === 'error' && summary.errSig) agg.errSig = summary.errSig;
          }
        }
        const gKey = `g:${nm(toggle.textContent)}|`;
        if (!agg.unread && (!agg.st || agg.st === 'idle')) {
          put(head, 'idle', false, true, gKey);
          continue;
        }
        head.dataset.pulseSbGroup = 'replace';
        put(head, agg.st, agg.unread, true, gKey, agg.errSig);
      }
      if (!pRows.length && !tRows.length) {
        aside.querySelectorAll('button[data-interactive-row-button="true"],button.nav-row').forEach(b => {
          if (b.id === 'codex-pulse-sidebar-entry' || b.closest('[data-app-action-sidebar-project-row],[data-app-action-sidebar-thread-row]')) return;
          const isC = !s.isNewChat && (b.getAttribute('aria-current') === 'page' || b.getAttribute('data-active') === 'true');
          put(b.hasAttribute('data-interactive-row-button') ? (b.closest('.group.relative') || b.parentElement) : b, isC ? aSt : byT.get(nm(b.textContent)) || 'idle');
        });
      }
      prev.forEach(n => { if (!next.has(n)) clr(n); });
      this._sbRows = next;
      this._sbCardRows = cardRows;
      if (this.statusCard?.side === 'left') this.statusCard.syncTelemetry(tel);
      clearTimeout(this._sbExpiry);
      if (expiry < Infinity) this._sbExpiry = setTimeout(() => {
        if (!this.destroyed) this.syncSidebarBadges(this._lastSbTel, true);
      }, Math.max(1, expiry - Date.now()));
      clearTimeout(this._sbMidnightTimer);
      const nextMid = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1, 0, 0, 0, 50).getTime();
      this._sbMidnightTimer = setTimeout(() => {
        if (!this.destroyed) this.syncSidebarBadges(this._lastSbTel, true);
      }, Math.max(1000, Math.min(86400000, nextMid - Date.now())));
    }

    focusSidebarSession({ threadId = '', title = '', folderName = '' } = {}) {
      const aside = document.querySelector('aside.app-shell-left-panel, #root aside, aside');
      if (!aside) return { ok: false, mode: 'missing' };
      const norm = s => String(s || '').replace(/\s+/g, ' ').replace(/…+$/, '').trim().toLowerCase();
      const normTid = v => String(v || '').trim().toLowerCase().replace(/^local:/, '');
      const ownIds = el => {
        const out = [];
        for (const attr of ['data-sidebar-archive-thread-id', 'data-app-action-sidebar-thread-id']) {
          if (!el?.hasAttribute?.(attr)) continue;
          const v = normTid(el.getAttribute(attr));
          if (v) out.push(v);
        }
        return out;
      };
      const isVis = (el, allowContents = false) => {
        if (!el || !el.isConnected || el.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
        let selfCs = null;
        if (typeof getComputedStyle === 'function') {
          for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
            const cs = getComputedStyle(cur);
            if (!selfCs) selfCs = cs;
            if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
          }
        }
        if (allowContents && selfCs?.display === 'contents') return true;
        return typeof el.getClientRects === 'function' ? el.getClientRects().length > 0 : true;
      };
      const isSafeNavEl = el => {
        if (!isVis(el) || el.id === 'codex-pulse-sidebar-entry') return false;
        if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('aria-haspopup')) return false;
        if (el.closest('[data-sidebar-action],[data-sidebar-actions],[data-sidebar-section-status],[role="menu"]')) return false;
        return true;
      };
      const NAV_SEL = '[role="button"][data-app-action-sidebar-thread-row], button[data-interactive-row-button="true"], button.nav-row';
      const wantTid = normTid(threadId);
      const target = norm(title);
      const hasConflict = el => {
        for (let cur = el; cur && cur !== aside; cur = cur.parentElement) {
          if (ownIds(cur).some(id => id !== wantTid)) return true;
        }
        return false;
      };
      const resolveNavTarget = node => {
        if (!isVis(node, true) || hasConflict(node)) return null;
        if (node.matches?.(NAV_SEL) && isSafeNavEl(node)) return node;
        for (const cand of node.querySelectorAll?.(NAV_SEL) || []) {
          if (isSafeNavEl(cand) && !hasConflict(cand)) return cand;
        }
        return null;
      };
      const clickNode = btn => {
        try { btn.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch {}
        btn.click();
      };
      const findBtn = () => {
        const allIdNodes = aside.querySelectorAll('[data-sidebar-archive-thread-id],[data-app-action-sidebar-thread-id]');
        const hasAnyIdDom = allIdNodes.length > 0;
        if (wantTid && hasAnyIdDom) {
          for (const node of allIdNodes) {
            const ids = ownIds(node);
            if (!ids.length || ids.some(id => id !== wantTid)) continue;
            const nav = resolveNavTarget(node);
            if (nav) return nav;
          }
          return null;
        }
        if (hasAnyIdDom || !target) return null;
        const exact = [];
        for (const btn of aside.querySelectorAll('button[data-interactive-row-button="true"], button.nav-row')) {
          if (!isSafeNavEl(btn)) continue;
          if (norm(btn.textContent) === target) exact.push(btn);
        }
        return exact.length === 1 ? exact[0] : null;
      };
      const hit = findBtn();
      if (hit) {
        clickNode(hit);
        return { ok: true, mode: 'switched' };
      }
      const projNorm = norm(folderName);
      if (projNorm) {
        for (const row of aside.querySelectorAll('[data-app-action-sidebar-project-row]')) {
          const lbl = norm(row.getAttribute('data-app-action-sidebar-project-label') || row.textContent);
          if (lbl !== projNorm) continue;
          try { row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch {}
          if (row.getAttribute('aria-expanded') === 'false') {
            row.click();
            setTimeout(() => {
              const retry = findBtn();
              if (retry) clickNode(retry);
            }, 180);
            return { ok: true, mode: 'expanded' };
          }
          break;
        }
      }
      return { ok: false, mode: 'not-found' };
    }

    notifyTelemetryPhase(phase, telemetry = null) {
      if (this.destroyed) return;
      const tel = telemetry || this.getTelemetry?.() || null;
      const uiKey = this.resolveSessionKey('', tel);
      const manualCompactHit = this.reconcileManualCompactTelemetry(tel, uiKey);
      const telMatchesUi = this.matchesLiveThread(uiKey, tel);
      if (this.unreadBadge && phase === 'completed' && this._unreadPhase !== 'completed' &&
          (document.hidden || !document.hasFocus())) {
        this.baseTitle = (document.title || 'Codex').replace(/^\(✓ 新回复\)\s*/, '');
        this.hasUnread = true;
        document.title = `(✓ 新回复) ${this.baseTitle}`;
      }
      this._unreadPhase = phase;
      if (this._autoSendSessionKey && this._autoSendSessionKey !== uiKey) {
        this.cancelAutoSend();
      }
      if (this._autoCompactThread && this._autoCompactThread !== uiKey) {
        this.cancelAutoCompact(false);
      }
      if (this._pendingSubmit && this._pendingSubmit.sessionKey !== uiKey) {
        this.cancelPendingSubmit('session-changed');
      }
      if (!telMatchesUi) {
        this._busyThreadKey = '';
        this.cancelAutoSend();
        if (this._autoCompactTimer || this._pendingSubmit?.kind === 'auto-compact') this.cancelAutoCompact(false);
        if (this._lastRenderedQueueKey !== uiKey) this.renderDraftQueue();
        return;
      }
      const wasBusy = ['thinking', 'tool', 'generating'].includes(this.lastPhase);
      const wasSameSessionBusy = wasBusy && Boolean(this._busyThreadKey) && this._busyThreadKey === uiKey && this._lastPhaseKey === uiKey;
      const isNowBusy = ['thinking', 'tool', 'generating'].includes(phase);
      const isNowDone = phase === 'completed' || phase === 'idle';
      const uiTidNorm = this._keyToNormTid(uiKey);
      if (isNowBusy) {
        this._busyThreadKey = uiKey;
        if (uiTidNorm && !this._isManualCompactBusyForKey(uiKey)) {
          const sup = this._manualCompactSuppressedTurn.get(uiTidNorm);
          if (sup) {
            const curSig = this._cloneCompactSignal(this._resolveCompactTelemetry(tel, uiTidNorm)?.compactSignal);
            const sameSupTurn = Boolean(curSig && ((sup.turnId && curSig.turnId === sup.turnId) ||
              (sup.completedAt > 0 && curSig.completedAt === sup.completedAt && sup.compactAt > 0 && curSig.compactAt === sup.compactAt)));
            if (!sameSupTurn || Date.now() - sup.settledAt > 3000) {
              this._manualCompactSuppressedTurn.delete(uiTidNorm);
            }
          }
        }
      }
      const suppressPostTurn = isNowDone && this._shouldSuppressPostTurnForManualCompact(uiKey, tel, manualCompactHit);
      const sessionQueue = this.getQueueItemsForSession(uiKey);
      if (isNowBusy) {
        this.cancelAutoSend();
        this.cancelAutoCompact(false);
        this._queueReadySessions.delete(uiKey);
        this.queueReadyHighlight = false;
        this.renderDraftQueue();
      } else if (wasSameSessionBusy && isNowDone && suppressPostTurn) {
        if (this._lastRenderedQueueKey !== uiKey) this.renderDraftQueue();
      } else if (wasSameSessionBusy && isNowDone && sessionQueue.length > 0) {
        this._queueReadySessions.add(uiKey);
        this.queueReadyHighlight = true;
        if (this.queueAutoSend && !sessionQueue[0].manualOnly) this.startAutoSendCountdown(uiKey);
        else this.renderDraftQueue();
      } else if (wasSameSessionBusy && isNowDone) {
        this.maybeStartAutoCompact(tel, uiKey);
      } else if (this._lastRenderedQueueKey !== uiKey) {
        this.renderDraftQueue();
      }
      if (isNowDone) {
        this._busyThreadKey = '';
        if (uiTidNorm && wasSameSessionBusy) this._recentAutoCompactSubmit.delete(uiTidNorm);
      }
      this.lastPhase = phase;
      this._lastPhaseKey = uiKey;
    }

    // 3s Cancellable Dual-Rail Optical Auto-Compact (strictly on live busy->done edge, never on browsing old chats)
    maybeStartAutoCompact(tel, threadKey = '') {
      if (this.destroyed || !this.autoCompactThreshold || !tel?.session) return false;
      if (this._autoCompactTimer || this._autoSendTimer || this._pendingSubmit || this._isComposing) return false;
      const s = tel.session;
      const ctxPct = Number(s.contextPercent || 0);
      if (!Number.isFinite(ctxPct) || ctxPct < this.autoCompactThreshold) return false;
      const key = threadKey || this.resolveSessionKey('', tel);
      if (this._isManualCompactBusyForKey(key)) return false;
      if (!this.canAutoSendNow(key)) return false;
      const ed = this.findVisibleComposerEditor();
      if (!ed || !this.isEditorVisible(ed) || this.getEditorText(ed).trim() || this.hasComposerAttachments()) return false;
      const prevPct = this._autoCompactHandled.get(key);
      if (Number.isFinite(prevPct) && ctxPct < prevPct + 10) return false;
      this.startAutoCompactCountdown(key, Math.round(ctxPct));
      return true;
    }

    positionAutoCompact() {
      if (!this.autoCompactEl || this.autoCompactEl.hidden) return;
      const vw = window.innerWidth || 1280;
      const safeL = vw >= 980 ? 326 : 16;
      const safeR = vw - (vw >= 980 ? 150 : 144);
      const w = this.autoCompactEl.offsetWidth || 360;
      const idealCenter = vw / 2;
      const cx = (idealCenter - w / 2 < safeL || idealCenter + w / 2 > safeR)
        ? Math.round((safeL + safeR) / 2)
        : Math.round(idealCenter);
      this.autoCompactEl.style.left = `${cx}px`;
      this.autoCompactEl.style.top = '4px';
    }

    startAutoCompactCountdown(threadKey, pct) {
      this.cancelAutoCompact(false);
      if (this.destroyed || !this.autoCompactEl || this._isManualCompactBusyForKey(threadKey)) return;
      const ed = this.findVisibleComposerEditor();
      if (!ed || !this.isEditorVisible(ed) || this.getEditorText(ed).trim() || this.hasComposerAttachments()) return;
      const TOTAL_MS = 3000;
      this._autoCompactThread = threadKey;
      this._autoCompactEditor = ed;
      this._autoCompactPct = pct;
      this._autoCompactEndAt = Date.now() + TOTAL_MS;
      const pctEl = this.autoCompactEl.querySelector('[data-ac-pct]');
      if (pctEl) pctEl.textContent = `${pct}%`;
      this.autoCompactEl.hidden = false;
      this.positionAutoCompact();
      this.onAutoCompactToggle?.(true);
      const tick = () => {
        if (this.destroyed) { this.cancelAutoCompact(false); return; }
        if (!this.canAutoSendNow(this._autoCompactThread, this._autoCompactEditor)) {
          this.cancelAutoCompact(false);
          return;
        }
        const rem = Math.max(0, this._autoCompactEndAt - Date.now());
        const secEl = this.autoCompactEl?.querySelector('[data-ac-sec]');
        const barEl = this.autoCompactEl?.querySelector('[data-ac-bar]');
        if (secEl) secEl.textContent = `${(rem / 1000).toFixed(1)}s`;
        if (barEl) barEl.style.transform = `scaleX(${(rem / TOTAL_MS).toFixed(4)})`;
        if (rem <= 0) {
          this.executeAutoCompactNow();
          return;
        }
        this._autoCompactTimer = setTimeout(tick, 60);
      };
      tick();
    }

    cancelAutoCompact(markHandled = true) {
      clearTimeout(this._autoCompactTimer);
      this._autoCompactTimer = 0;
      if (this._pendingSubmit?.kind === 'auto-compact') {
        this.cancelPendingSubmit('auto-compact-cancel');
      }
      if (markHandled && this._autoCompactThread) {
        this._autoCompactHandled.set(this._autoCompactThread, this._autoCompactPct || 100);
        while (this._autoCompactHandled.size > 32) {
          this._autoCompactHandled.delete(this._autoCompactHandled.keys().next().value);
        }
      }
      this._autoCompactThread = '';
      this._autoCompactEditor = null;
      this._autoCompactEndAt = 0;
      if (this.autoCompactEl) this.autoCompactEl.hidden = true;
      this.onAutoCompactToggle?.(false);
    }

    executeAutoCompactNow() {
      if (this.destroyed) return false;
      const expectedKey = this._autoCompactThread;
      const expectedEd = this._autoCompactEditor;
      const curKey = this.resolveSessionKey();
      const pct = this._autoCompactPct || Math.round(Number(this.getTelemetry?.()?.session?.contextPercent || 0));
      clearTimeout(this._autoCompactTimer);
      this._autoCompactTimer = 0;
      this._autoCompactThread = '';
      this._autoCompactEditor = null;
      this._autoCompactEndAt = 0;
      if (this.autoCompactEl) this.autoCompactEl.hidden = true;
      this.onAutoCompactToggle?.(false);
      if (!expectedKey || expectedKey !== curKey || !expectedEd || this._isManualCompactBusyForKey(expectedKey) || !this.canAutoSendNow(expectedKey, expectedEd)) return false;
      const key = expectedKey;
      const ed = expectedEd;
      if (key) {
        this._autoCompactHandled.set(key, pct);
        while (this._autoCompactHandled.size > 32) {
          this._autoCompactHandled.delete(this._autoCompactHandled.keys().next().value);
        }
      }
      this.setEditorText(ed, '/compact', { suppressDraftCapture: true });
      this.onTriggerSlash?.('compact');
      return this.scheduleDelayedSubmit({
        delayMs: 120,
        kind: 'auto-compact',
        isAuto: true,
        sessionKey: key,
        editor: ed,
        expectedText: '/compact',
        requireNoAttachments: true,
        onSuccess: () => {
          this._markRecentAutoCompactSubmit(key);
          this.clearSessionDraft(key);
          this.onNotify?.({ icon: 'compress', tone: 'ok', text: `上下文已达 ${pct}%，已自动发送 /compact` });
        },
        onAbort: reason => {
          if (reason === 'submit-failed' && ed.isConnected && this.getEditorText(ed).trim() === '/compact') {
            this.setEditorText(ed, '', { suppressDraftCapture: true });
          }
        }
      });
    }

    getAutoCompactState() {
      return {
        threshold: this.autoCompactThreshold,
        counting: Boolean(this._autoCompactTimer),
        visible: Boolean(this.autoCompactEl && !this.autoCompactEl.hidden),
        handledCount: this._autoCompactHandled.size
      };
    }

    // Inline Optical-Etched Per-Turn Micro-Telemetry (1:1 anchored into 736px action-bar parent row)
    syncTurnFooters(telemetry = null) {
      const clearFooters = () => document.querySelectorAll('.cp-turn-foot[data-cp-tf]').forEach(n => n.remove());
      if (!this.turnFooterStats) {
        clearFooters();
        return 0;
      }
      const tel = telemetry || this.getTelemetry?.();
      const s = tel?.session || {};
      const hasCompleted = Array.isArray(s.completedTurns) && s.completedTurns.length > 0;
      const list = hasCompleted
        ? s.completedTurns
        : (Array.isArray(s.turnHistory) ? s.turnHistory : []);
      if (!list.length) {
        clearFooters();
        return 0;
      }

      const opticsApi = window.__CodexPulseOptics || {};
      const fmtTok = opticsApi.fmtTok || (n => String(n));
      const fmtCost = opticsApi.fmtCost || (n => `$${Number(n || 0).toFixed(2)}`);
      const meta = (root, rep) => {
        const g = (el, k) => String(el?.getAttribute?.(k) || '').trim();
        const vt = g(root, 'data-virtualized-turn');
        const turnId = g(root, 'data-turn-id') || g(root, 'data-virtualized-turn-id') || g(root, 'data-conversation-turn-id') || g(rep, 'data-turn-id') || (vt && !/^(?:true|false|1|0)$/i.test(vt) ? vt : '');
        const rids = new Set();
        const add = v => { if (v) rids.add(v); };
        for (const el of [root, rep]) { add(g(el, 'data-response-id')); add(g(el, 'data-message-id')); add(g(el, 'data-item-id')); }
        root.querySelectorAll?.('[data-response-id],[data-message-id]').forEach(x => { add(g(x, 'data-response-id')); add(g(x, 'data-message-id')); });
        const idxStr = g(root.closest?.('[data-turn-index]') || root, 'data-turn-index');
        const idx = /^\d+$/.test(idxStr) ? Number(idxStr) : null;
        const virt = Boolean(root.hasAttribute?.('data-virtualized-turn') || root.closest?.('[data-virtualized],[data-virtual-list],[data-virtual-index],[data-item-index],[data-index]') || (root.style?.position === 'absolute' && /translateY/i.test(root.style?.transform || '')));
        return { turnId, responseIds: [...rids], turnIndex: idx, virtFlag: virt };
      };

      // Collect completed visible assistant targets
      const targets = [];
      const virtTurns = Array.from(document.querySelectorAll('[data-virtualized-turn]')).filter(el => {
        const r = el.getBoundingClientRect();
        return r.height >= 24 && r.width >= 140 && !el.closest('[data-pulse-composer="true"], aside, nav') && !this.isInSecondaryArea(el);
      });
      if (virtTurns.length) {
        for (const vt of virtTurns) {
          const visResps = Array.from(vt.querySelectorAll('[data-response-update-item]')).filter(x => x.getBoundingClientRect().height > 10);
          const hostReply = visResps.at(-1) || vt;
          const copyBtn = Array.from(hostReply.querySelectorAll('button[aria-label="复制"], button[aria-label="Copy"], button[aria-label*="复制" i], button[aria-label*="copy" i]'))
            .filter(b => !b.closest('pre') && b.getBoundingClientRect().height > 8)
            .at(-1);
          const bar = copyBtn?.parentElement || null;
          const rowHost = (bar && bar.parentElement && bar.parentElement.getBoundingClientRect().width >= 260 && getComputedStyle(bar.parentElement).display.includes('flex'))
            ? bar.parentElement
            : null;
          targets.push({ container: rowHost || hostReply, inline: Boolean(rowHost), ...meta(vt, hostReply) });
        }
      } else {
        const assistNodes = Array.from(document.querySelectorAll(
          'main [data-conversation-role="assistant"], main [data-message-author-role="assistant"]'
        )).filter(el => {
          const r = el.getBoundingClientRect();
          return r.height >= 16 && r.width >= 100 && !el.closest('[data-pulse-composer="true"], aside, nav, #codex-pulse-home-studio') && !this.isInSecondaryArea(el);
        });
        for (const an of assistNodes) {
          const copyBtn = Array.from(an.querySelectorAll('button[aria-label="复制"], button[aria-label="Copy"]'))
            .filter(b => !b.closest('pre') && b.getBoundingClientRect().height > 8)
            .at(-1);
          const bar = copyBtn?.parentElement || null;
          const rowHost = (bar && bar.parentElement && getComputedStyle(bar.parentElement).display.includes('flex')) ? bar.parentElement : null;
          targets.push({ container: rowHost || an, inline: Boolean(rowHost), ...meta(an, an) });
        }
      }
      if (!targets.length) {
        clearFooters();
        return 0;
      }

      const isVirt = virtTurns.length > 0 || targets.some(t => t.virtFlag);
      const hasIds = targets.some(t => t.turnId || t.responseIds.length || t.turnIndex != null) || list.some(r => r && (r.turnId || r.id || r.responseId || r.responseIds?.length));
      const strict = isVirt || hasIds || list.length > targets.length;
      const pairs = [];
      if (strict) {
        const byT = new Map(), byR = new Map(), byI = new Map(), used = new Set();
        const baseI = hasCompleted ? Math.max(0, Math.max(Number(s.totalCompletedTurns || 0), list.length) - list.length) : 0;
        list.forEach((r, i) => {
          if (!r || typeof r !== 'object') return;
          const tid = String(r.turnId || r.id || '').trim();
          if (tid) byT.set(tid, r);
          if (typeof r.responseId === 'string' && r.responseId.trim()) byR.set(r.responseId.trim(), r);
          if (Array.isArray(r.responseIds)) for (const x of r.responseIds) if (typeof x === 'string' && x.trim()) byR.set(x.trim(), r);
          if (hasCompleted) byI.set(Number.isInteger(r.turnIndex) && r.turnIndex >= 0 ? r.turnIndex : baseI + i, r);
        });
        for (const t of targets) {
          const hasDomId = Boolean(t.turnId || t.responseIds.length);
          let r = (t.turnId && byT.get(t.turnId)) || null;
          if (!r && t.responseIds.length) for (const x of t.responseIds) if (byR.has(x)) { r = byR.get(x); break; }
          if (!r && !hasDomId && t.turnIndex != null && byI.has(t.turnIndex)) r = byI.get(t.turnIndex);
          if (r && !used.has(r)) { used.add(r); pairs.push({ tgt: t, rec: r }); }
        }
      } else {
        const usable = s.activeTurn ? targets.slice(0, -1) : targets;
        const n = Math.min(usable.length, list.length);
        for (let i = 0; i < n; i++) pairs.push({ tgt: usable[usable.length - n + i], rec: list[list.length - n + i] });
      }
      const lastRec = list[list.length - 1] || {};
      const tfSig = `${s.threadId || ''}:${+Boolean(s.activeTurn)}:${list.length}:${lastRec.tokens || 0}:${lastRec.costUsd || 0}:${this.tokenBasis}:${this.unit}:${this.currency}:${targets.length}:${+strict}:${targets.map(t => `${t.turnId}|${t.responseIds[0] || ''}|${t.turnIndex ?? ''}`).join(',')}`;
      if (!isVirt && this._lastTfSig === tfSig && document.querySelectorAll('.cp-turn-foot[data-cp-tf]').length === pairs.length) return pairs.length;
      this._lastTfSig = tfSig;

      const activeNodes = new Set();
      const useBillable = this.tokenBasis === 'billable';

      for (const { tgt, rec } of pairs) {
        const tokVal = useBillable
          ? (rec.billableTokens ?? Math.max(0, (rec.tokens || 0) - (rec.cachedTokens || 0)))
          : (rec.tokens || 0);
        const modelStr = String(rec.model || s.model || 'Codex').replace(/^openai\//i, '').slice(0, 22);
        const parts = [`<span class="cpt-m">${esc(modelStr)}</span>`];
        if (rec.steps && rec.steps > 1) parts.push(`<span>${rec.steps}步</span>`);
        if (Number(rec.speed) > 0) parts.push(`<span>${Number(rec.speed).toFixed(1)} Token/秒</span>`);
        if (Number.isFinite(Number(rec.cacheRate))) parts.push(`<span>缓存 ${Math.round(Number(rec.cacheRate))}%</span>`);
        if (tokVal > 0) parts.push(`<span>${fmtTok(tokVal, this.unit)} Token${useBillable ? '（不含缓存）' : ''}</span>`);
        if (Number(rec.costUsd) >= 0) parts.push(`<span class="cpt-cost">约 ${fmtCost(rec.costUsd || 0, this.currency)}</span>`);
        const html = parts.join('<i class="cpt-dot"></i>');
        let el = tgt.container.querySelector(':scope > .cp-turn-foot[data-cp-tf="1"]');
        if (!el) {
          el = document.createElement('span');
          el.className = tgt.inline ? 'cp-turn-foot' : 'cp-turn-foot is-block';
          el.setAttribute('data-cp-tf', '1');
          el.setAttribute('role', 'button');
          el.setAttribute('tabindex', '0');
          el.style.cursor = 'pointer';
          el.addEventListener('click', ev => {
            ev.stopPropagation();
            this.onOpenTurnAudit?.();
          });
          el.addEventListener('keydown', ev => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              ev.stopPropagation();
              this.onOpenTurnAudit?.();
            }
          });
          tgt.container.appendChild(el);
        }
        el.title = `点击查看每轮用量与缓存明细（${useBillable ? '不含缓存' : '总计含缓存'} · ${rec.steps || 1} 步）`;
        if (el._html !== html) {
          el._html = html;
          el.innerHTML = html;
        }
        activeNodes.add(el);
      }
      document.querySelectorAll('.cp-turn-foot[data-cp-tf="1"]').forEach(n => {
        if (!activeNodes.has(n)) n.remove();
      });
      return pairs.length;
    }

    // Full-Workspace 4-Mode Optical Precision Context Menu
    closeContextMenu(choice) {
      this._restoreMenu?.();
      this._ctxSnap?.asset?.done?.(choice);
      this._ctxSnap?.nav?.finish(choice);
      if (this.ctxMenuEl) this.ctxMenuEl.hidden = true;
      this._ctxSnap = null;
    }

    isContextMenuOpen() {
      return Boolean(this.ctxMenuEl && !this.ctxMenuEl.hidden);
    }

    syncAssetMenuTarget() {
      if (this._ctxSnap?.nav && !this._ctxSnap.nav.el.isConnected) this.closeContextMenu();
      const asset = this._ctxSnap?.asset;
      if (asset && (!asset.el.isConnected || (asset.src && (asset.el.currentSrc || asset.el.src) !== asset.src))) this.closeContextMenu();
    }

    closeSelectionPill() {
      if (this.quotePill) this.quotePill.hidden = true;
    }

    _isNativeGhostWidget(el) {
      if (!el || el.nodeType !== 1 || el.tagName !== 'SPAN') return false;
      if (!el.hasAttribute('data-cumberbatch') || !el.classList?.contains('ProseMirror-widget') || el.getAttribute('contenteditable') !== 'false') return false;
      if (el.querySelector?.('img,video,audio,canvas,svg,[data-attachment],[data-attachment-id],[data-composer-attachment],[data-composer-attachment-pill],[data-file-attachment],[data-image-attachment],[data-file-id],[data-testid*="attachment" i]')) return false;
      return Boolean(el.querySelector?.('.cumberbatch-content') || el.closest?.('p[data-empty-paragraph][data-placeholder]'));
    }

    hasInlineAttachment(ed) {
      if (!ed?.querySelectorAll) return false;
      const nodes = ed.querySelectorAll('img,video,audio,canvas,svg,[contenteditable="false"],[data-attachment],[data-file-attachment],[data-testid*="attachment" i]');
      for (const n of nodes) {
        if (this._isNativeGhostWidget(n)) continue;
        const ghost = n.closest?.('span[data-cumberbatch].ProseMirror-widget[contenteditable="false"]');
        if (ghost && this._isNativeGhostWidget(ghost)) continue;
        return true;
      }
      return false;
    }

    localDraftContext() {
      const tel = this.getTelemetry?.();
      return [location.pathname, tel?.git?.cwd || tel?.session?.cwd || '', this.getActiveUiThread?.()?.threadId || ''].join('\n');
    }

    manualDraft(ed, key) {
      if (!this.sessionDraftGuard || !ed) return '';
      const local = this._newChatBackup;
      if (local && local.ed === ed && local.key === key && local.context === this.localDraftContext() &&
          local.anchor === document.querySelector('[data-virtualized-turn],[data-conversation-role],[data-message-author-role]')) {
        return local.text;
      }
      const tid = this.getActiveUiThread?.()?.threadId;
      if (!tid || key !== 'tid:' + tid) return '';
      const saved = this.sessionDrafts.get(key) || '';
      if (this._sendAttemptDrafts.has(key)) {
        if (!this.getEditorText(ed).trim()) this.clearSessionDraft(key);
        return '';
      }
      return saved;
    }

    clearWithBackup(ed, key, cut) {
      if (this.hasInlineAttachment(ed)) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '输入框包含附件，请手动选择要删除的文字' });
        return;
      }
      this.cancelComposerActions();
      const txt = this.getEditorText(ed);
      let saved = false;
      if (this.sessionDraftGuard && txt.trim()) {
        if (key && key === 'tid:' + this.getActiveUiThread?.()?.threadId) {
          saved = this.saveCurrentSessionDraft(key);
          if (saved) this._manualOnlyDrafts.add(key);
        } else if (key) {
          // With no stable sidebar selection only undo this explicit clear on the same page.
          this.clearSessionDraft(key);
          this._newChatBackup = { ed, key, context: this.localDraftContext(), text: txt,
            anchor: document.querySelector('[data-virtualized-turn],[data-conversation-role],[data-message-author-role]') };
          saved = true;
        }
      }
      this.setEditorText(ed, '', { suppressDraftCapture: true });
      const action = cut ? '已剪切全部输入' : '已清空输入框';
      this.onNotify?.({ icon: cut ? 'scissors' : 'trash', tone: 'ok', text: saved ? action + '（草稿已暂存）' : action });
    }

    async writeClipboardText(text) {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        return { ok: false, reason: 'unsupported' };
      }
      try {
        await navigator.clipboard.writeText(String(text));
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: 'denied', error: err };
      }
    }

    verifyEditorSnapshot(snap, requireSelection = false) {
      if (this.destroyed || !snap || snap.sessionKey !== this.resolveSessionKey()) return false;
      const ed = snap.editorEl;
      if (!ed?.isConnected || this.getEditorText(ed) !== snap.edFullText) return false;
      if (snap.isSide) {
        if (this._sideComposing || !snap.sideScope?.isConnected || this.getSideScopeKey(snap.sideScope) !== snap.sideScopeKey) return false;
        if (ed !== this.findSideEditorInScope(snap.sideScope)) return false;
      } else if (ed !== this.findVisibleComposerEditor()) {
        return false;
      }
      if (!requireSelection) return true;
      if (ed.tagName === 'TEXTAREA') return ed.selectionStart === snap.edSelStart && ed.selectionEnd === snap.edSelEnd;
      const sel = window.getSelection();
      if (!snap.edSelRange) return !sel?.rangeCount || !ed.contains(sel.anchorNode) || sel.isCollapsed;
      if (!sel?.rangeCount || sel.toString() !== snap.nativeSelectionText) return false;
      const r = sel.getRangeAt(0);
      return ed.contains(r.commonAncestorContainer) && !r.compareBoundaryPoints(Range.START_TO_START, snap.edSelRange)
        && !r.compareBoundaryPoints(Range.END_TO_END, snap.edSelRange);
    }

    // Intercept only a matching, host-handled gesture. Codex owns the actions,
    // permissions, localization and IDs. Unknown templates stay native.
    expectNativeChoices(e, asset, side, title) {
      const original = window.showNativeContextMenu;
      if (typeof original !== 'function' || !Object.getOwnPropertyDescriptor(window, 'showNativeContextMenu')?.writable) return;
      const owner = this;
      const restore = () => {
        clearTimeout(timer);
        if (window.showNativeContextMenu === show) window.showNativeContextMenu = original;
        if (owner._restoreMenu === restore) owner._restoreMenu = null;
      };
      function show(list, point) {
        restore();
        if (owner.destroyed || !asset.el.isConnected || !e.defaultPrevented ||
            !point || Math.abs(point.x - e.clientX) > 2 || Math.abs(point.y - e.clientY) > 2 ||
            !Number.isFinite(point.x + point.y) || !Array.isArray(list) || !list.length) return original.apply(this, arguments);
        if (asset.sidebar) {
          const valid = (rows, top) => Array.isArray(rows) && rows.length && rows.every(i =>
            i && i.visible !== false && (i.type === 'separator' || (!i.role && (!i.type || i.type === 'normal' || i.type === 'radio') &&
              typeof i.label === 'string' && i.label && (i.submenu ? top && valid(i.submenu, false) : typeof i.id === 'string' && i.id))));
          if (!valid(list, true)) return original.apply(this, arguments);
          return owner.showSidebarChoices(e, asset.el, list);
        }
        if (list.length > 12 || !list.every(i => i && i.visible !== false && (!i.type || i.type === 'normal') && !i.role && !i.submenu && i.checked == null &&
              typeof i.id === 'string' && i.id && typeof i.label === 'string' && i.label && !i.accelerator && !i.acceleratorLabel)) {
          return original.apply(this, arguments);
        }
        const icons = { 'copy-image': 'copy', 'copy-image-address': 'copy', 'download-a-copy': 'download',
          'open-image-in-new-tab': 'image', 'add-to-chat': 'plus', 'open-in-file-manager': 'folder' };
        const rows = list.map((item,i) => ['item-' + i, icons[item.id] || 'chevronRight', item.label, item.enabled === false]);
        return new Promise(done => {
          asset.done = key => {
            const index = rows.findIndex(([k]) => k === key);
            const choice = list[index];
            const valid = choice && choice.enabled !== false && !owner.destroyed && asset.el.isConnected &&
              (!asset.src || asset.src === (asset.el.currentSrc || asset.el.src)) &&
              owner._ctxSnap?.sessionKey === owner.resolveSessionKey() &&
              (!side || (side.isConnected && owner._ctxSnap.sideScopeKey === owner.getSideScopeKey(side)));
            done(valid ? { id: choice.id } : undefined);
          };
          owner.showAssetMenu(e, asset, side, title, rows);
        });
      }
      const timer = setTimeout(restore, 450);
      this._restoreMenu = restore;
      window.showNativeContextMenu = show;
    }

    showSidebarChoices(e, el, list) {
      this.closeContextMenu();
      this.onMenuOpen?.('ctx-menu');
      this.closeSelectionPill();
      const menu = this.ctxMenuEl;
      const icons = { 'customize-sidebar':'sliders', 'sort-sidebar':'sort', 'projects-filter-by':'filter',
        'recents-show':'filter', 'collapse-all-projects':'compress', 'organize-sidebar':'layers',
        'show-sections':'eye', 'new-section':'plus' };
      const render = rows => rows.map((item, i) => {
        if (item.type === 'separator') return '<div role="separator"></div>';
        const checked = item.checked || item.label.startsWith('✓ ');
        const icon = checked ? 'check' : icons[item.id];
        const shortcut = item.acceleratorLabel || item.accelerator;
        return `<button type="button" data-row="${i}" class="pcm-row"
          role="${item.type === 'radio' ? 'menuitemradio' : 'menuitem'}"
          ${item.type === 'radio' ? 'aria-checked="'+!!checked+'"' : ''}
          ${item.submenu ? 'aria-haspopup="menu" aria-expanded="false"' : ''}
          ${item.enabled === false ? 'disabled' : ''} title="${esc(item.toolTip || item.label)}">
          <span class="pcm-rl"><span class="pcm-symbol">${icon ? ic(icon, 14) : ''}</span><span>${esc(item.label.replace(/^✓ /,''))}</span></span>
          ${item.submenu ? ic('chevronRight', 13) : shortcut ? '<span class="pcm-kbd">'+esc(shortcut)+'</span>' : ''}</button>`;
      }).join('');
      menu.dataset.mode = 'sidebar';
      menu.innerHTML = '<div class="pcm-rows">' + render(list) + '</div>';
      this.positionContextMenu(e);
      const main = menu.firstElementChild;
      const original = document.activeElement;
      // Key events in our shadow tree are retargeted to the host. Mark the
      // boundary so Codex doesn't consume Escape as a conversation command.
      this.shadow.host.setAttribute('data-codex-escape-boundary', '');
      menu.tabIndex = -1;
      menu.focus({preventScroll:true});
      const session = this.resolveSessionKey();
      let flyout, parent, timer;
      const itemOf = b => b && (b.parentElement === main ? list : list[parent?.dataset.row]?.submenu)?.[b.dataset.row];
      const closeChild = () => {
        clearTimeout(timer);
        parent?.setAttribute('aria-expanded','false');
        flyout?.remove();
        flyout = parent = null;
      };
      const openChild = b => {
        clearTimeout(timer);
        if (b === parent) return;
        closeChild();
        const item = itemOf(b);
        if (!item?.submenu || b.disabled) return;
        parent = b;
        b.setAttribute('aria-expanded','true');
        flyout = document.createElement('div');
        flyout.className = 'pcm-rows pcm-submenu';
        flyout.setAttribute('role','menu');
        flyout.setAttribute('aria-label', item.label);
        flyout.innerHTML = render(item.submenu);
        menu.appendChild(flyout);
        const x = menu.offsetLeft, y = menu.offsetTop;
        const w = flyout.offsetWidth, right = x + menu.offsetWidth - 5;
        const dx = right + w <= innerWidth - 10 ? right : x - w + 5;
        flyout.style.left = Math.max(8, dx) - x + 'px';
        flyout.style.top = Math.max(44, Math.min(y + b.offsetTop - main.scrollTop - 6, innerHeight - flyout.offsetHeight - 12)) - y + 'px';
      };
      const select = b => {
        clearTimeout(timer);
        const item = itemOf(b);
        if (!item || item.enabled === false || b.disabled) return;
        if (item.submenu) {
          openChild(b);
          flyout.querySelector('button:enabled')?.focus();
        } else this.closeContextMenu(item);
      };
      return new Promise(done => {
        const nav = { el, select,
          finish: item => {
            closeChild();
            this.shadow.host.removeAttribute('data-codex-escape-boundary');
            menu.removeAttribute('tabindex');
            const ok = item && !this.destroyed && el.isConnected && session === this.resolveSessionKey();
            done(ok ? {id:item.id} : undefined);
          },
          hover: b => {
            clearTimeout(timer);
            if (!b || b.parentElement !== main || b === parent) return;
            timer = setTimeout(() => openChild(b), 135);
          },
          key: evt => {
            const k = evt.key;
            if (k === 'Tab') return this.closeContextMenu();
            if (!['Escape','Enter',' ','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(k)) return;
            evt.preventDefault();
            evt.stopImmediatePropagation();
            clearTimeout(timer);
            const focus = this.shadow.activeElement;
            if (k === 'Escape' || k === 'ArrowLeft') {
              if (parent) {
                const b = parent;
                closeChild();
                b.focus();
              } else if (k === 'Escape') {
                this.closeContextMenu();
                if (original?.isConnected) original.focus({preventScroll:true});
              }
              return;
            }
            if (k === 'Enter' || k === ' ' || k === 'ArrowRight') {
              const b = menu.contains(focus) ? focus : parent;
              if (b && (k !== 'ArrowRight' || itemOf(b)?.submenu)) select(b);
              return;
            }
            const buttons = [...(flyout || main).querySelectorAll('button:enabled')];
            const n = buttons.length, i = buttons.indexOf(focus);
            const next = k === 'Home' ? 0 : k === 'End' ? n-1 : k === 'ArrowUp' ? (i <= 0 ? n-1 : i-1) : (i+1)%n;
            buttons[next]?.focus();
          }
        };
        this._ctxSnap = {mode:'sidebar', nav};
      });
    }

    handleAssetMenu(e, capture = false) {
      if (!this.contextMenu || !this.ctxMenuEl || e.shiftKey || e.defaultPrevented || e.clientY < 42) return;
      const t = e.target;
      if (!t?.closest || t.closest('aside.app-shell-left-panel,nav,a,[role="link"],[role="menu"],[role="menuitem"],[role="listbox"],[aria-haspopup="menu"],[inert],[hidden],[data-pulse-img-rm],[data-pulse-native-menu],#codex-pulse-root,dialog:modal')) return;
      const side = this.getSideChatScope(t);
      if (this.isInSecondaryArea(t) && !side) return;
      const viewer = t.closest('[data-image-viewer-canvas],[data-image-preview-tile],[data-image-preview-navigation],[data-testid="image-preview-dismiss-area"],[data-image-text-stage]');
      if (!viewer && t.closest('[role="dialog"],[role="alertdialog"],[data-radix-popper-content-wrapper]')) return;
      const tile = t.closest('[data-composer-attachments-row],[data-thread-navigation-content="attachment"],[data-appshot-attachment]');
      const card = t.closest('button[data-composer-attachment-pill],[data-dot-file-card],[data-dot-file-chip]');
      const btn = t.closest('button');
      const img = !card && (t.closest('img') || (tile && btn?.querySelector('img')));
      const rows = [];
      const asset = { el: card || img };
      let title;
      if (card) {
        title = '文件附件';
        if (capture) return this.expectNativeChoices(e, asset, side, title);
        if (!tile || !card.matches('button[data-composer-attachment-pill]')) return;
        const label = card.querySelector('[data-tooltip-enablement-target]')?.textContent?.trim();
        if (!label || card.disabled || card.getAttribute('aria-disabled') === 'true') return;
        asset.label = label;
        if (card.tabIndex >= 0) rows.push(['open', 'folder', '打开附件']);
        rows.push(['name', 'copy', '复制名称']);
      } else if (img && img.complete && img.naturalWidth) {
        const gallery = img.closest('[data-virtualized-turn] [data-horizontal-scroll], [data-transcript-key] [data-horizontal-scroll]');
        if (!tile && !viewer && !gallery && !(img.closest('[data-search-markdown],.markdown,[data-conversation-role]') && !btn && img.width >= 32)) return;
        if (btn && (btn.disabled || btn.type === 'submit' || btn.getAttribute('aria-disabled') === 'true')) return;
        const src = img.currentSrc || img.src;
        title = `图片 · ${img.naturalWidth} × ${img.naturalHeight}`;
        asset.src = src;
        if (capture) return this.expectNativeChoices(e, asset, side, title);
        const mime = /^data:image\/(png|jpeg|gif|webp|avif|bmp);base64,/i.exec(src)?.[1]?.toLowerCase();
        // Never fetch external resources, guess a file type, or convert a moving image on save.
        if (!mime || !window.showSaveFilePicker || !navigator.clipboard?.write || !window.ClipboardItem) return;
        asset.mime = mime;
        if (btn && !viewer && (tile || gallery)) {
          asset.preview = btn;
          rows.push(['open', 'eye', '预览图片']);
        }
        rows.push(['copy', 'copy', '复制图片'], ['save', 'download', '图片另存为…']);
      } else return;

      e.preventDefault();
      rows.push(['all', 'check', '全选']);
      this.showAssetMenu(e, asset, side, title, rows);
    }

    showAssetMenu(e, asset, side, title, rows) {
      this.closeContextMenu();
      this.onMenuOpen?.('ctx-menu');
      this.closeSelectionPill();
      this.onTactile?.('tap');
      this._ctxSnap = { mode: 'asset', asset, activeAtMenu: document.activeElement,
        sessionKey: this.resolveSessionKey(), isSide: !!side, sideScope: side, sideScopeKey: this.getSideScopeKey(side) };
      const menu = this.ctxMenuEl;
      menu.dataset.mode = 'asset';
      menu.innerHTML = `<div class="pcm-head"><span>${title}</span><em>Shift+右键 · 原生</em></div><div class="pcm-rows">${rows.map(([act, icon, name, disabled]) =>
        `<button type="button" role="menuitem" class="pcm-row" data-cma="${act}"${disabled ? ' disabled' : ''}><span class="pcm-rl">${ic(icon, 14)}${esc(name)}</span></button>`).join('')}</div>`;
      this.positionContextMenu(e);
    }

    async runAssetAction({ el, src, mime, preview, label }, act) {
      const stale = () => !el.isConnected || (src ? (el.currentSrc || el.src) !== src || !el.complete :
        el.querySelector('[data-tooltip-enablement-target]')?.textContent?.trim() !== label);
      if (stale()) return;
      try {
        if (act === 'open') {
          const btn = preview || el;
          if (btn.contains(el) && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') btn.click();
          return;
        }
        if (act === 'all') return document.execCommand('selectAll');
        if (act === 'name' && label) {
          if (!(await this.writeClipboardText(label)).ok) throw new Error();
        } else if (act === 'copy' && src) {
          const png = new Promise((resolve, reject) => {
            const canvas = document.createElement('canvas');
            canvas.width = el.naturalWidth;
            canvas.height = el.naturalHeight;
            canvas.getContext('2d').drawImage(el, 0, 0);
            canvas.toBlob(blob => blob ? resolve(blob) : reject(), 'image/png');
          });
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        } else if (act === 'save' && src) {
          const ext = mime === 'jpeg' ? 'jpg' : mime;
          const file = await window.showSaveFilePicker({ suggestedName: `Codex-${Date.now()}.${ext}`,
            types: [{ description: '图片', accept: { ['image/' + mime]: ['.' + ext] } }] });
          const b64 = src.slice(src.indexOf(',') + 1);
          const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(b64) : Uint8Array.from(atob(b64), c => c.charCodeAt(0));
          const stream = await file.createWritable();
          try { await stream.write(bytes); await stream.close(); }
          catch (err) { await stream.abort().catch(() => {}); throw err; }
        } else return;
        this.onNotify?.({ icon: 'check', tone: 'ok', text: act === 'save' ? '图片已保存' : label ? '已复制名称' : '已复制图片' });
      } catch (err) {
        if (err?.name !== 'AbortError') this.onNotify?.({ icon: 'alert', tone: 'warn', text: '操作失败，可用 Shift + 右键打开原生菜单' });
      }
    }

    handleDocumentContextMenu(e) {
      this._restoreMenu?.();
      if (!this.contextMenu || !this.ctxMenuEl) return;
      if (e.shiftKey || e.defaultPrevented) return;
      if (e.clientY < 42) return; // Native window titlebar
      const rawTarget = e.target;
      const t = rawTarget?.nodeType === 1 ? rawTarget : rawTarget?.parentElement;
      if (!t) return;
      // Preserve Shadow DOM widgets (pet right-click, rail bookmarks, drawer)
      if (t.id === 'codex-pulse-root' || e.composedPath().some(n => n?.id === 'codex-pulse-root')) return;
      if (t.closest('aside.app-shell-left-panel,aside.left-nav,nav.sidebar-foreground') &&
          !t.closest('input,textarea,[contenteditable=true],[role=menu],[data-pulse-native-menu]')) {
        const el = t.closest('button,[role=button],[data-app-action-sidebar-thread-id]') || t;
        return this.expectNativeChoices(e, { el, sidebar: true });
      }
      // Preserve specialized media players. A plain thumbnail can still
      // use the fallback menu after the host has handled the event.
      if (t.closest('video,audio')) return;
      if (t.closest('img,[data-composer-attachments-row],[data-thread-navigation-content="attachment"],[data-composer-attachment-pill],[data-dot-file-card],[data-dot-file-chip]')) return this.handleAssetMenu(e, true);
      // Allow ONLY explicitly verified visible side chats (including sidechat-loading:); preserve native menu for all other secondary panels!
      const sideScope = this.getSideChatScope(t);
      if (this.isInSecondaryArea(t) && !sideScope) return;
      // Explicitly preserve native sidebar, links, menus, dropdowns/listboxes, dialogs/popovers & native inputs!
      if (t.closest(
        'aside.app-shell-left-panel, aside.left-nav, nav[class*="Navigation-"], nav.sidebar-foreground, [class*="sidebar-foreground"], ' +
        'a, [role="link"], ' +
        'input, select, datalist, option, button, [role="button"], [aria-haspopup]:not(.ProseMirror[contenteditable="true"]), ' +
        '[role="menu"], [role="menubar"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], ' +
        '[role="listbox"], [role="option"], [role="combobox"]:not(.ProseMirror[contenteditable="true"]), ' +
        '[role="dialog"], [role="alertdialog"], ' +
        '[data-radix-popper-content-wrapper], [data-radix-menu-content], [data-radix-menubar-content], [data-radix-select-content], [data-radix-dropdown-menu-content], [data-floating-ui-portal], [data-pulse-native-menu]'
      )) return;
      if (!sideScope && t.closest('aside')) return;

      const isSide = Boolean(sideScope);
      const sideEd = isSide ? this.findSideEditorInScope(sideScope) : null;
      const mainComp = isSide ? null : document.querySelector('[data-pulse-composer="true"]');
      const mainEd = isSide ? null : this.findVisibleComposerEditor();
      const targetEd = isSide ? sideEd : mainEd;
      const editable = t.closest('textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"]');
      if (editable) {
        const isAllowedEd = Boolean(targetEd && (editable === targetEd || targetEd.contains(editable)));
        if (!isAllowedEd) return; // Preserve non-target/ambiguous editors
      }

      const inComposer = isSide
        ? Boolean(sideEd && (sideEd === t || sideEd.contains(t) || t.closest('[data-pulse-secondary-composer="1"]')))
        : Boolean(mainComp && mainComp.contains(t));
      const preEl = t.closest('pre');
      let selStr = '';
      const rawSel = window.getSelection?.();
      if (rawSel && rawSel.rangeCount > 0) {
        const sr = rawSel.getRangeAt(0);
        const sa = sr.commonAncestorContainer.nodeType === 1 ? sr.commonAncestorContainer : sr.commonAncestorContainer.parentElement;
        if (!isSide || (sa && sideScope.contains(sa))) selStr = rawSel.toString().trim();
      }
      const inMain = isSide || inComposer || Boolean(t.closest('main, [data-virtualized-turn], [data-conversation-role], [data-thread-find-target], #codex-pulse-home-studio'));
      if (!inMain) return;

      e.preventDefault();
      e.stopPropagation();
      this.onMenuOpen?.('ctx-menu');
      this.closeSelectionPill();
      this.onTactile?.('tap');

      let mode = 'canvas';
      if (inComposer) mode = 'composer';
      else if (selStr.length >= 2) mode = 'selection';
      else if (preEl) mode = 'code';

      const turnEl = isSide ? null : t.closest('[data-virtualized-turn], [data-local-conversation-user-anchor="true"], [data-response-update-item], [data-conversation-role], [data-message-author-role]');
      const turnIdx = turnEl ? this.turnNodes.findIndex(n => n === turnEl || n.contains(turnEl) || turnEl.contains(n)) : -1;
      const editorEl = inComposer ? targetEd : (isSide ? sideEd : (mode === 'canvas' ? mainEd : null));
      let edSelStart = 0, edSelEnd = 0, edSelRange = null, edSelText = '';
      if (editorEl) {
        if (editorEl.tagName === 'TEXTAREA' || editorEl.tagName === 'INPUT') {
          const valLen = String(editorEl.value || '').length;
          if (inComposer) {
            edSelStart = Number(editorEl.selectionStart) || 0;
            edSelEnd = Number(editorEl.selectionEnd) || 0;
            edSelText = edSelEnd > edSelStart ? String(editorEl.value || '').slice(edSelStart, edSelEnd) : '';
          } else {
            edSelStart = valLen;
            edSelEnd = valLen;
          }
        } else {
          const sel = window.getSelection?.();
          if (sel && sel.rangeCount > 0) {
            const r = sel.getRangeAt(0);
            if (editorEl.contains(r.startContainer) && editorEl.contains(r.endContainer)) {
              const part = editorEl.hasAttribute('data-pulse-qhost') && this._wholeQuoteRange(editorEl, sel);
              if (part) this._applyQuoteRange(sel, part.range);
              edSelRange = sel.getRangeAt(0).cloneRange();
              edSelText = part?.text ?? (sel.isCollapsed ? '' : sel.toString());
            }
          }
        }
      }
      const sessionKey = this.resolveSessionKey();
      const sideScopeKey = isSide ? this.getSideScopeKey(sideScope) : '';
      const edFullText = editorEl ? this.getEditorText(editorEl) : '';
      const hasEditorSelection = Boolean(edSelText || (edSelRange && !edSelRange.collapsed));
      const hasEdText = Boolean(edFullText.trim());
      const hasDraft = !isSide && !hasEdText && Boolean(this.manualDraft(editorEl, sessionKey)) && !this.hasComposerAttachments();
      const isCodeFolded = Boolean(preEl && preEl.getAttribute('data-pulse-folded') === '1');
      const isCodeWrapped = Boolean(preEl && preEl.getAttribute('data-pulse-wrap') === '1');
      const isTurnBookmarked = !isSide && turnIdx >= 0 && this.getBookmarksForCurrent().has(turnIdx);
      const compactCapture = isSide ? null : this.captureManualCompactIdentity(mainEd);
      const compactLabel = (!isSide && this.getManualCompactUiState(compactCapture?.threadId || '').busy) ? '压缩中…' : '立即压缩';
      this._ctxSnap = {
        nativeSelectionText: edSelRange ? window.getSelection().toString() : '',
        mode,
        isSide,
        sideScope: sideScope || null,
        sideScopeKey,
        sessionKey,
        compactCapture,
        selectedText: selStr,
        preEl: preEl || null,
        turnIdx,
        editorEl,
        activeAtMenu: document.activeElement,
        edFullText,
        edSelStart,
        edSelEnd,
        edSelRange,
        edSelText,
        hasEditorSelection
      };

      const canWriteMain = !isSide && Boolean(mainEd && !mainEd.disabled && !mainEd.readOnly && mainEd.getAttribute?.('aria-disabled') !== 'true');
      const canWriteSide = !isSide || Boolean(sideEd);
      const topMap = isSide ? {
        selection: [
          ['copy-sel', 'copy', '复制', false],
          ['quote-sel', 'quote', '引用', !canWriteSide],
          ['explain-sel', 'sparkles', '解释', !canWriteSide]
        ],
        code: [
          ['copy-code', 'copy', '复制', false],
          ['explain-code', 'sparkles', '解释', !canWriteSide],
          ['quote-code', 'quote', '引用', !canWriteSide],
          ['fold-code', 'code', isCodeFolded ? '展开' : '折叠', false]
        ],
        composer: [
          ['cut-ed', 'scissors', '剪切', !hasEdText && !hasEditorSelection],
          ['copy-ed', 'copy', '复制', !hasEdText && !hasEditorSelection],
          ['paste-ed', 'clipboard', '粘贴', false],
          ['select-all-ed', 'check', '全选', !hasEdText]
        ],
        canvas: [
          ['open-pal', 'zap', '词库', !canWriteSide],
          ['paste-ed', 'clipboard', '粘贴', !canWriteSide],
          ['select-all-ed', 'check', '全选', !hasEdText || !canWriteSide]
        ]
      } : {
        selection: [
          ['copy-sel', 'copy', '复制', false],
          ['quote-sel', 'quote', '引用', false],
          ['queue-sel', 'layers', '入队', false],
          ['feed-sel', 'sparkles', '投喂', false]
        ],
        code: [
          ['copy-code', 'copy', '复制', false],
          ['explain-code', 'sparkles', '解释', false],
          ['quote-code', 'quote', '引用', false],
          ['fold-code', 'code', isCodeFolded ? '展开' : '折叠', false]
        ],
        composer: [
          ['cut-ed', 'scissors', '剪切', !hasEdText && !hasEditorSelection],
          ['copy-ed', 'copy', '复制', !hasEdText && !hasEditorSelection],
          ['paste-ed', 'clipboard', '粘贴', false],
          ['queue-ed', 'layers', '入队', !hasEdText]
        ],
        canvas: [
          ['open-hist', 'search', '历史搜', false],
          ['copy-handover', 'clipboard', '交接', false],
          ['review-git', 'fileCode', '审阅', false],
          ['toggle-focus', 'focus', '专注', false]
        ]
      };
      const hasGrill = Boolean(editorEl && this._parseGrillHead(editorEl));
      const rowsMap = isSide ? {
        selection: [
          ['open-pal', 'zap', '打开侧聊快捷词库', 'Alt+J', !canWriteSide]
        ],
        code: [
          ['bug-code', 'alert', '审阅此段代码的潜在缺陷', '', !canWriteSide],
          ['wrap-code', 'terminal', isCodeWrapped ? '取消代码自动换行' : '开启代码自动换行', '', false]
        ],
        composer: [
          ['grill-mode', 'compass', hasGrill ? '切换需求追问' : '需求追问', '', false],
          ['open-pal', 'zap', '打开侧聊快捷词库', 'Alt+J', false],
          ['clear-ed', 'trash', '清空侧聊输入框', '', !hasEdText]
        ],
        canvas: [
          ['open-drawer', 'pulse', '打开 Pulse 星台抽屉', 'Alt+P', false]
        ]
      } : {
        selection: [
          ['side-chat-sel', 'panelRight', '在侧边对话中追问', 'Ctrl+Alt+S', false],
          ['search-sel', 'search', '跨会话搜索此片段', 'Alt+F', false],
          ['compact', 'compress', compactLabel, '', false]
        ],
        code: [
          ['side-chat-code', 'panelRight', '在侧边对话中探讨此代码', 'Ctrl+Alt+S', false],
          ['bug-code', 'alert', '审阅此段代码的潜在缺陷', '', false],
          ['wrap-code', 'terminal', isCodeWrapped ? '取消代码自动换行' : '开启代码自动换行', '', false]
        ],
        composer: [
          ['grill-mode', 'compass', hasGrill ? '切换需求追问' : '需求追问', '', false],
          ['open-pal', 'zap', '打开快捷词库', 'Alt+J', false],
          ['compact', 'compress', compactLabel, '', false],
          ['restore-draft', 'reset', '恢复当前会话草稿', hasDraft ? '' : '无暂存', !hasDraft],
          ['clear-ed', 'trash', '清空输入框', '', !hasEdText]
        ],
        canvas: [
          ['open-side-chat', 'panelRight', '打开侧边对话', 'Ctrl+Alt+S', false],
          ...(turnIdx >= 0 ? [['toggle-bmark', 'star', isTurnBookmarked ? '取消本轮书签' : '收藏本轮书签', '', false]] : []),
          ['paste-ed', 'clipboard', '粘贴到主输入框', '', !canWriteMain],
          ['compact', 'compress', compactLabel, '', false],
          ['open-drawer', 'pulse', '打开 Pulse 星台抽屉', 'Alt+P', false]
        ]
      };
      const modeTitle = (isSide ? '侧聊' : '') + ({ selection: '选区速办', code: '代码块仪', composer: '输入框仪', canvas: '工作区仪' }[mode]);
      const topBtns = topMap[mode] || topMap.canvas;
      const rowBtns = rowsMap[mode] || rowsMap.canvas;

      this.ctxMenuEl.dataset.mode = mode;
      this.ctxMenuEl.innerHTML = `
        <div class="pcm-head">
          <span>${modeTitle}</span>
          <em>Shift+右键 · 原生</em>
        </div>
        <div class="pcm-top-strip">
          ${topBtns.map(([act, icon, lbl, dis]) => `<button type="button" class="pcm-qbtn" data-cma="${act}" title="${lbl}"${dis ? ' disabled' : ''}>${ic(icon, 13)}<span>${lbl}</span></button>`).join('')}
        </div>
        <div class="pcm-rows">
          ${rowBtns.map(([act, icon, lbl, kbd, dis]) => `<button type="button" class="pcm-row" data-cma="${act}"${dis ? ' disabled' : ''}><span class="pcm-rl">${ic(icon, 12)}<span>${lbl}</span></span>${kbd ? `<kbd class="pcm-kbd">${kbd}</kbd>` : ''}</button>`).join('')}
        </div>
      `;
      this.positionContextMenu(e);
    }

    positionContextMenu(e) {
      this.ctxMenuEl.hidden = false;
      const mw = this.ctxMenuEl.offsetWidth || 232;
      const mh = this.ctxMenuEl.offsetHeight || 180;
      const left = Math.max(10, Math.min(window.innerWidth - mw - 10, Math.round(e.clientX + 2)));
      const top = Math.max(46, Math.min(window.innerHeight - mh - 10, Math.round(e.clientY + 2)));
      this.ctxMenuEl.style.left = `${left}px`;
      this.ctxMenuEl.style.top = `${top}px`;
    }

    async runContextMenuAction(act) {
      const snap = this._ctxSnap;
      this.closeContextMenu(act);
      if (!snap || this.destroyed) return;
      if (snap.asset?.done) return this.onTactile?.('tap');
      if (act === 'paste-ed') {
        this.onTactile?.('tap');
        return this.pasteIntoEditor(snap);
      }
      if (act !== 'compact' && snap.sessionKey !== this.resolveSessionKey()) return;
      if (snap.isSide && (!snap.sideScope?.isConnected || this.getSideScopeKey(snap.sideScope) !== snap.sideScopeKey)) return;
      if (snap.mode === 'asset') {
        this.onTactile?.('tap');
        return this.runAssetAction(snap.asset, act);
      }
      if (act !== 'compact' && snap.mode === 'composer' && !this.verifyEditorSnapshot(snap)) return;
      if (snap.isSide && ['queue-sel', 'queue-ed', 'feed-sel', 'search-sel', 'open-hist', 'compact', 'restore-draft', 'copy-handover', 'review-git', 'toggle-focus', 'toggle-bmark', 'open-side-chat', 'side-chat-sel', 'side-chat-code'].includes(act)) return;
      this.onTactile?.('tap');
      const insertScoped = txt => {
        if (!snap.isSide) return this.insertIntoComposer(txt);
        const sed = this.findSideEditorInScope(snap.sideScope);
        return (sed && !this._sideComposing && this.insertIntoTargetEditor(sed, txt, true)) || null;
      };
      const getCodeRaw = () => {
        if (!snap.preEl) return '';
        return ((snap.preEl.querySelector('code') || snap.preEl).innerText || '').trim();
      };
      if (act === 'copy-sel' && snap.selectedText) {
        const wr = await this.writeClipboardText(snap.selectedText);
        if (wr.ok) this.onNotify?.({ icon: 'check', tone: 'ok', text: '已复制选中文本' });
        else this.onNotify?.({ icon: 'alert', tone: 'warn', text: wr.reason === 'unsupported' ? '当前环境不支持剪贴板写入' : '复制失败或未授予剪贴板权限' });
      } else if (act === 'quote-sel' && snap.selectedText) {
        const quoted = snap.selectedText.split('\n').map(l => `> ${l}`).join('\n');
        insertScoped(`${quoted}\n\n请基于以上片段说明：`);
      } else if (act === 'explain-sel' && snap.selectedText) {
        const quoted = snap.selectedText.split('\n').map(l => `> ${l}`).join('\n');
        insertScoped(`${quoted}\n\n请简明解释以上内容：`);
      } else if (act === 'queue-sel' && snap.selectedText) {
        this.enqueueText(snap.selectedText);
      } else if (act === 'feed-sel' && snap.selectedText) {
        if (this.onFeedPet) this.onFeedPet(snap.selectedText);
        else this.insertIntoComposer(`> ${snap.selectedText.slice(0, 600)}\n\n请重点解析这段内容：`);
      } else if (act === 'search-sel' && snap.selectedText) {
        this.openHistorySearch(snap.selectedText.slice(0, 48));
      } else if (act === 'copy-code') {
        const raw = getCodeRaw();
        if (raw) {
          const wr = await this.writeClipboardText(raw);
          if (wr.ok) this.onNotify?.({ icon: 'check', tone: 'ok', text: '已复制代码块' });
          else this.onNotify?.({ icon: 'alert', tone: 'warn', text: wr.reason === 'unsupported' ? '当前环境不支持剪贴板写入' : '复制失败或未授予剪贴板权限' });
        }
      } else if (act === 'explain-code') {
        const raw = getCodeRaw().slice(0, 2400);
        if (raw) insertScoped(`\`\`\`\n${raw}\n\`\`\`\n请简明解释这段代码的核心逻辑与关键边界：`);
      } else if (act === 'bug-code') {
        const raw = getCodeRaw().slice(0, 2400);
        if (raw) insertScoped(`\`\`\`\n${raw}\n\`\`\`\n请严格审阅这段代码，指出潜在 Bug、竞态或性能隐患：`);
      } else if (act === 'quote-code') {
        const raw = getCodeRaw().slice(0, 2400);
        if (raw) insertScoped(`\`\`\`\n${raw}\n\`\`\`\n请基于这段代码继续修改：`);
      } else if (act === 'fold-code' && snap.preEl) {
        if (snap.preEl.getAttribute('data-pulse-folded') === '1') snap.preEl.removeAttribute('data-pulse-folded');
        else snap.preEl.setAttribute('data-pulse-folded', '1');
      } else if (act === 'wrap-code' && snap.preEl) {
        if (snap.preEl.getAttribute('data-pulse-wrap') === '1') snap.preEl.removeAttribute('data-pulse-wrap');
        else snap.preEl.setAttribute('data-pulse-wrap', '1');
      } else if (act === 'cut-ed') {
        await this.cutFromEditor(snap);
      } else if (act === 'copy-ed') {
        const txt = snap.hasEditorSelection ? snap.edSelText : snap.edFullText;
        if (txt) {
          const wr = await this.writeClipboardText(txt);
          if (wr.ok) this.onNotify?.({ icon: 'check', tone: 'ok', text: '已复制输入框文本' });
          else this.onNotify?.({ icon: 'alert', tone: 'warn', text: wr.reason === 'unsupported' ? '当前环境不支持剪贴板写入' : '复制失败或未授予剪贴板权限' });
        }
      } else if (act === 'select-all-ed' && snap.editorEl?.isConnected) {
        const ed = snap.editorEl;
        try { ed.focus({ preventScroll: true }); } catch {}
        if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
          ed.setSelectionRange?.(0, String(ed.value || '').length);
        } else {
          const sel = window.getSelection?.();
          if (sel) {
            const r = document.createRange();
            r.selectNodeContents(ed);
            sel.removeAllRanges();
            sel.addRange(r);
          }
        }
      } else if (act === 'open-side-chat') {
        this.triggerOpenSideChat('', 'canvas');
      } else if (act === 'side-chat-sel' && snap.selectedText) {
        const quoted = snap.selectedText.split('\n').map(l => `> ${l}`).join('\n');
        this.triggerOpenSideChat(`${quoted}\n\n`, 'selection');
      } else if (act === 'side-chat-code') {
        const raw = getCodeRaw().slice(0, 2400);
        if (raw) this.triggerOpenSideChat(`\`\`\`\n${raw}\n\`\`\`\n`, 'code');
      } else if (act === 'grill-mode') {
        const ok = snap.isSide
          ? Boolean(snap.sideScope?.isConnected && this.getSideScopeKey(snap.sideScope) === snap.sideScopeKey && this.findSideEditorInScope(snap.sideScope) === snap.editorEl)
          : Boolean(snap.editorEl?.isConnected && snap.sessionKey === this.resolveSessionKey() && snap.editorEl === this.findVisibleComposerEditor());
        if (ok) this.toggleOrInsertGrill(snap.editorEl, snap.isSide ? snap.sideScope : null, 1);
      } else if (act === 'open-pal') {
        this.openQuickPalette({ trigger: 'hotkey', mode: 'prompts', editor: snap.editorEl, sideScope: snap.sideScope });
      } else if (act === 'queue-ed') {
        this.enqueueFromComposer();
      } else if (act === 'restore-draft') {
        if (snap.isSide || !this.sessionDraftGuard) return;
        const key = this.resolveSessionKey();
        const ed = this.findVisibleComposerEditor();
        if (!ed || !ed.isConnected || ed !== snap.editorEl || key !== snap.sessionKey) {
          this.onNotify?.({ icon: 'alert', tone: 'warn', text: '会话或输入框已切换，未恢复旧草稿' });
          return;
        }
        const saved = this.manualDraft(ed, key);
        if (saved && !this._isComposing && !this._pendingPaste && !this.getEditorText(ed).trim() && !this.hasComposerAttachments()) {
          this.setEditorText(ed, saved, { suppressDraftCapture: true });
          if (key.startsWith('tid:') && this.getActiveUiThread?.()?.threadId === key.slice(4)) {
            this._manualOnlyDrafts.delete(key);
            this._sendAttemptDrafts.delete(key);
          } else {
            this._newChatBackup = null;
          }
          this.onNotify?.({ icon: 'clipboard', tone: 'ok', text: '已恢复本会话草稿' });
        } else {
          this.onNotify?.({ icon: 'alert', tone: 'warn', text: saved ? '当前输入框非空或有附件，未覆盖内容' : '当前会话暂无已暂存草稿' });
        }
      } else if (act === 'clear-ed') {
        if (snap.edFullText?.trim()) {
          if (snap.isSide) this.setEditorText(snap.editorEl, '', { suppressDraftCapture: true });
          else this.clearWithBackup(snap.editorEl, snap.sessionKey, false);
        }
      } else if (act === 'open-hist') {
        this.openHistorySearch('');
      } else if (act === 'copy-handover') {
        const res = this.buildHandoverBrief('copy');
        this.onNotify?.({ icon: res?.ok ? 'check' : 'alert', tone: res?.ok ? 'ok' : 'warn', text: res?.ok ? '已复制上下文交接摘要' : (res?.message || '暂无对话可提炼') });
      } else if (act === 'review-git') {
        this.onReviewGit?.();
      } else if (act === 'toggle-focus') {
        this.onToggleFocus?.();
      } else if (act === 'toggle-bmark' && snap.turnIdx >= 0) {
        const added = this.toggleBookmark(snap.turnIdx);
        this.onNotify?.({ icon: 'star', tone: 'ok', text: added ? `已收藏第 #${snap.turnIdx + 1} 轮书签` : `已取消第 #${snap.turnIdx + 1} 轮书签` });
      } else if (act === 'compact') {
        void this.triggerManualCompact({ source: 'context-menu', captured: snap.compactCapture });
      } else if (act === 'open-drawer') {
        this.onOpenDrawer?.('pulse');
      }
    }

    restoreEditorSelection(snap, strict = false) {
      const ed = strict
        ? (snap?.editorEl?.isConnected ? snap.editorEl : null)
        : (snap?.editorEl?.isConnected ? snap.editorEl : this.findVisibleComposerEditor());
      if (!ed) return null;
      try { ed.focus({ preventScroll: true }); } catch { try { ed.focus(); } catch {} }
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
        if (snap && Number.isFinite(snap.edSelStart) && Number.isFinite(snap.edSelEnd)) {
          const len = String(ed.value || '').length;
          const s = Math.max(0, Math.min(len, snap.edSelStart));
          const e = Math.max(s, Math.min(len, snap.edSelEnd));
          try { ed.setSelectionRange?.(s, e); } catch {}
        }
        return ed;
      }
      const sel = window.getSelection?.();
      if (sel) {
        const r = snap?.edSelRange;
        if (r && r.startContainer?.isConnected && r.endContainer?.isConnected && ed.contains(r.startContainer) && ed.contains(r.endContainer)) {
          try {
            sel.removeAllRanges();
            sel.addRange(r.cloneRange());
            return ed;
          } catch {}
        }
        if (!sel.rangeCount || !ed.contains(sel.anchorNode)) {
          try {
            const range = document.createRange();
            range.selectNodeContents(ed);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          } catch {}
        }
      }
      return ed;
    }

    cancelPendingPaste() {
      const p = this._pendingPaste;
      if (!p) return;
      this._pendingPaste = null;
      p.finish?.('cancelled');
      p.cleanup();
    }

    canPaste(reqId) {
      const p = this._pendingPaste;
      return Boolean(reqId && p?.reqId === reqId && p.finish && performance.now() < p.deadline && p.valid());
    }

    receiveShortcutResult(res) {
      const p = this._pendingPaste;
      if (!p?.finish || !res.reqId || p.reqId !== res.reqId || res.action !== 'paste') return;
      if (performance.now() >= p.deadline) return p.finish('unknown');
      // The DOM paste event may arrive after the host acknowledges the key.
      if (res.status === 'dispatched') p.dispatched = true;
      else p.finish(!p.dispatched && res.status === 'not-dispatched' ? 'fallback' : 'unknown');
    }

    insertFallbackText(ed, snap, clip) {
      if (!ed || !clip) return false;
      clearTimeout(this._restoreTimer);
      this._restoreTimer = 0;
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
        try { ed.focus({ preventScroll: true }); } catch { try { ed.focus(); } catch {} }
        const val = String(ed.value || '');
        const s = Math.max(0, Math.min(val.length, Number.isFinite(snap?.edSelStart) ? snap.edSelStart : val.length));
        const e = Math.max(s, Math.min(val.length, Number.isFinite(snap?.edSelEnd) ? snap.edSelEnd : s));
        if (typeof ed.setRangeText === 'function') {
          ed.setRangeText(clip, s, e, 'end');
        } else {
          ed.value = val.slice(0, s) + clip + val.slice(e);
          const pos = s + clip.length;
          try { ed.setSelectionRange?.(pos, pos); } catch {}
        }
        ed.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      // Use the just-validated live caret. The menu's saved Range may have
      // moved to the start of the paragraph when ProseMirror redrew its text.
      const beforeText = this.getEditorText(ed);
      const beforeHtml = ed.innerHTML;
      let execOk = false;
      try {
        execOk = Boolean(document.execCommand?.('insertText', false, clip));
      } catch {}
      const changed = this.getEditorText(ed) !== beforeText || ed.innerHTML !== beforeHtml;
      if (changed || (execOk && snap?.hasEditorSelection && clip === snap.edSelText)) {
        return true;
      }
      // Manual Range insertion preserving exact caret position (never overwrites full textContent)
      const sel = window.getSelection?.();
      let range = null;
      if (sel && sel.rangeCount > 0) {
        const cur = sel.getRangeAt(0);
        if (ed.contains(cur.startContainer) && ed.contains(cur.endContainer)) range = cur;
      }
      if (!range && snap?.edSelRange && ed.contains(snap.edSelRange.startContainer) && ed.contains(snap.edSelRange.endContainer)) {
        range = snap.edSelRange.cloneRange();
      }
      if (!range) {
        range = document.createRange();
        range.selectNodeContents(ed);
        range.collapse(false);
      }
      range.deleteContents();
      const lines = String(clip).split(/\r?\n/);
      const frag = document.createDocumentFragment();
      let lastNode = null;
      for (let i = 0; i < lines.length; i++) {
        if (i > 0) {
          lastNode = document.createElement('br');
          frag.appendChild(lastNode);
        }
        if (lines[i] || lines.length === 1) {
          lastNode = document.createTextNode(lines[i]);
          frag.appendChild(lastNode);
        }
      }
      range.insertNode(frag);
      if (lastNode && sel) {
        const caret = document.createRange();
        caret.setStartAfter(lastNode);
        caret.collapse(true);
        sel.removeAllRanges();
        sel.addRange(caret);
      }
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: clip }));
      return true;
    }

    isEditorFocused(ed) {
      const a = document.activeElement;
      return Boolean(ed && a && (a === ed || (ed.contains?.(a) && (a.isContentEditable || a === ed))));
    }

    getComposerScope(ed, snap) {
      if (snap?.isSide) {
        return ed?.closest?.('[data-pulse-secondary-composer="1"], [class*="ComposerLayoutRoot-"], form') || snap.sideScope || null;
      }
      return ed?.closest?.('[class*="ComposerLayoutRoot-"], [data-pulse-composer="true"], form') || document.querySelector('[data-pulse-composer="true"]');
    }

    countComposerAttachments(ed, snap) {
      const scope = this.getComposerScope(ed, snap);
      if (!scope?.isConnected) return 0;
      let n = 0;
      for (const fi of scope.querySelectorAll('input[type="file"]')) n += fi.files?.length || 0;
      if (ed && ed.querySelectorAll) {
        for (const node of ed.querySelectorAll('canvas,svg,[contenteditable="false"]')) {
          if (!node.closest('#codex-pulse-root') &&
              !this._isNativeGhostWidget(node.closest('span[data-cumberbatch].ProseMirror-widget'))) n++;
        }
      }
      for (const node of scope.querySelectorAll(ATTACHMENT_NODE_SEL)) {
        if (!node.closest('#pulse-inline-optics, #pulse-composer-gitbar, #codex-pulse-root')) n++;
      }
      return n;
    }

    inspectClipboardData(dt) {
      if (!dt) return { hasFiles: false, hasFileItem: false, hasImgItem: false, hasText: false, hasHtml: false, hasRealData: false };
      const files = Array.from(dt.files || []);
      const items = Array.from(dt.items || []);
      const types = Array.from(dt.types || []);
      const hasFiles = files.length > 0;
      const hasFileItem = hasFiles || items.some(it => it?.kind === 'file' && (!it.getAsFile || Boolean(it.getAsFile())));
      const hasImgItem = files.some(f => String(f?.type || '').startsWith('image/')) ||
        items.some(it => String(it?.type || '').startsWith('image/') && (it.kind !== 'file' || !it.getAsFile || Boolean(it.getAsFile())));
      let hasText = types.includes('text/plain');
      if (!hasText && typeof dt.getData === 'function') {
        try { hasText = Boolean(dt.getData('text/plain')); } catch {}
      }
      const hasHtml = types.includes('text/html');
      const hasRealData = hasFileItem || hasText || hasHtml || items.some(it => it?.kind === 'string' && String(it.type || '').length > 0);
      return { hasFiles, hasFileItem, hasImgItem, hasText, hasHtml, hasRealData };
    }

    extractDataUrlImage(html) {
      const m = String(html || '').match(/<img\b[^>]*\bsrc=["']data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)["']/i);
      if (!m) return null;
      const type = m[1].toLowerCase();
      const b64 = m[2].replace(/\s+/g, '');
      if (!b64 || b64.length > 22 * 1024 * 1024) return null;
      try {
        const bin = atob(b64);
        if (!bin.length || bin.length > 16 * 1024 * 1024) return null;
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        const ext = (type.slice(6).replace(/[^a-z0-9]/gi, '') || 'png').replace(/^jpeg$/, 'jpg');
        return new File([buf], `pasted-image-${Date.now()}.${ext}`, { type });
      } catch { return null; }
    }

    getUniqueEmptyFileInput(ed, snap, files) {
      if (!files?.length || typeof DataTransfer !== 'function') return null;
      const scope = this.getComposerScope(ed, snap);
      if (!scope?.isConnected) return null;
      const inputs = Array.from(scope.querySelectorAll('input[type="file"]')).filter(fi =>
        !fi.disabled &&
        !fi.closest('#codex-pulse-root, #pulse-inline-optics, #pulse-composer-gitbar') &&
        (snap?.isSide ? snap.sideScope?.contains(fi) : !this.isInSecondaryArea(fi))
      );
      if (inputs.length !== 1) return null;
      const fi = inputs[0];
      // Never merge with or overwrite pre-existing files (avoids re-submitting old attachments).
      if ((fi.files?.length || 0) > 0) return null;
      if (!fi.multiple && files.length > 1) return null;
      const accept = String(fi.getAttribute('accept') || '').trim().toLowerCase();
      if (accept) {
        const rules = accept.split(',').map(s => s.trim()).filter(Boolean);
        const ok = files.every(f => {
          const mt = String(f.type || '').toLowerCase();
          const nm = String(f.name || '').toLowerCase();
          return rules.some(r => r === '*/*' || r === mt || (r.endsWith('/*') && mt.startsWith(r.slice(0, -1))) || (r.startsWith('.') && nm.endsWith(r)));
        });
        if (!ok) return null;
      }
      return fi;
    }

    attachFilesToEmptyInput(fi, files) {
      if (!fi?.isConnected || fi.disabled || (fi.files?.length || 0) > 0 || !files?.length) return false;
      try {
        const dt = new DataTransfer();
        for (const f of files) dt.items.add(f);
        fi.files = dt.files;
        if ((fi.files?.length || 0) < files.length) return false;
        fi.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      } catch { return false; }
    }

    async observePasteOutcome(ed, snap, beforeText, beforeHtml, beforeAtt, timeoutMs, isSameTarget) {
      const deadline = performance.now() + timeoutMs;
      while (true) {
        if (!isSameTarget()) return 'aborted';
        if (this.countComposerAttachments(ed, snap) > beforeAtt) return 'attached';
        if (this.getEditorText(ed) !== beforeText || ed.innerHTML !== beforeHtml) return 'changed';
        if (performance.now() >= deadline) return 'none';
        await new Promise(r => setTimeout(r, 45));
      }
    }

    // ProseMirror can redraw placeholder widgets while the host checks focus.
    // Only flatten a plain paragraph. Never equate two selections, atoms or lines.
    pasteCaretPoint(ed, range) {
      if (!range?.collapsed || !ed.contains(range.startContainer)) return null;
      const node = range.startContainer;
      const para = node === ed ? ed.firstChild : node.nodeType === 3 ? node.parentNode : node;
      if (para?.nodeName !== 'P' || para.parentNode !== ed || !para.isContentEditable) return null;
      let length = 0, offset = 0, br = false;
      for (let i = 0; i < para.childNodes.length; i++) {
        const child = para.childNodes[i];
        if (this._isNativeGhostWidget(child)) continue;
        if (child.nodeName === 'BR' && !br && child === para.lastChild) { br = true; continue; }
        if (child.nodeType !== 3) return null;
        if (node === child) offset = length + range.startOffset;
        length += child.length;
        if (node === para && i < range.startOffset) offset = length;
      }
      if (!length && ed.childNodes.length === 1) return { block: ed, offset: 0 };
      if (node === ed || br) return null;
      return { block: para, offset };
    }

    async pasteIntoEditor(snap) {
      const warn = text => this.onNotify?.({ icon: 'alert', tone: 'warn', text });
      const moved = () => {
        if (!this.destroyed && !document.hidden) warn('输入位置已变化，已取消粘贴，请重新选择输入框');
      };
      if (this._pendingPaste) return warn('正在粘贴，请稍候');
      const active = document.activeElement;
      if (document.hidden || !document.hasFocus() || !this.verifyEditorSnapshot(snap) ||
          (!snap.isSide && this._isComposing) ||
          (active !== snap.activeAtMenu && !this.isEditorFocused(snap.editorEl) &&
            (active?.isContentEditable || active?.matches('input,textarea')))) return moved();
      const ed = this.restoreEditorSelection(snap, true);
      if (!ed || !this.isEditorFocused(ed)) return moved();
      const isField = ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT';
      // A DOM Range is live. Keep the original boundaries even if a redraw
      // mutates the selection in place while the clipboard read is pending.
      const selection = isField ? null : window.getSelection();
      const initial = selection?.rangeCount ? selection.getRangeAt(0) : null;
      const start = initial?.startContainer, end = initial?.endContainer;
      const startOffset = initial?.startOffset, endOffset = initial?.endOffset;
      const caret = this.pasteCaretPoint(ed, initial);
      const beforeAtt = this.countComposerAttachments(ed, snap);
      const beforeText = this.getEditorText(ed);
      const beforeHtml = ed.innerHTML;
      const isSameTarget = () => !this.destroyed && !document.hidden && ed.isConnected &&
        snap.sessionKey === this.resolveSessionKey() &&
        (!snap.isSide || (snap.sideScope?.isConnected && this.getSideScopeKey(snap.sideScope) === snap.sideScopeKey));
      const p = { reqId: `paste_${++this._pasteSeq}_${Date.now()}`, deadline: performance.now() + 1500, pasteMeta: null };
      this._pendingPaste = p;
      const sameTarget = () => {
        if (document.hidden || !document.hasFocus() || !this.isEditorFocused(ed) ||
            !this.verifyEditorSnapshot(snap) || (!snap.isSide && this._isComposing) ||
            this.countComposerAttachments(ed, snap) !== beforeAtt) return false;
        if (isField) return ed.selectionStart === snap.edSelStart && ed.selectionEnd === snap.edSelEnd;
        const sel = window.getSelection();
        if (!initial || !sel?.rangeCount) return false;
        const cur = sel.getRangeAt(0);
        if (!ed.contains(cur.commonAncestorContainer)) return false;
        if (caret) {
          const current = this.pasteCaretPoint(ed, cur);
          return current?.block === caret.block && current.offset === caret.offset;
        }
        return cur.startContainer === start && cur.startOffset === startOffset &&
          cur.endContainer === end && cur.endOffset === endOffset;
      };
      p.valid = () => this._pendingPaste === p && sameTarget();
      const checkTarget = () => {
        if (this._pendingPaste !== p) return false;
        if (sameTarget()) return true;
        moved();
        return false;
      };
      const cancel = () => {
        if (this._pendingPaste !== p || p.pasteMeta) return;
        this.cancelPendingPaste();
        moved();
      };
      const onPaste = e => {
        if (!e.target?.nodeType || !ed.contains(e.target)) return;
        // A real paste overtaking an async clipboard read owns the delivery.
        if (!p.finish) { this.cancelPendingPaste(); return; }
        if (!p.valid()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          cancel();
          return;
        }
        const meta = this.inspectClipboardData(e.clipboardData);
        p.pasteMeta = meta;
        p.finish(meta.hasRealData ? 'pasted' : 'empty');
      };
      const events = ['blur', 'input', 'compositionstart'];
      p.cleanup = () => {
        clearTimeout(p.timer);
        window.removeEventListener('paste', onPaste, true);
        for (const name of events) ed.removeEventListener(name, cancel, true);
        document.removeEventListener('visibilitychange', cancel);
      };
      // Observe before document/editor capture handlers can consume a paste
      // and synchronously fire input (e.g. quote chips or screenshot uploads).
      window.addEventListener('paste', onPaste, true);
      for (const name of events) ed.addEventListener(name, cancel, true);
      document.addEventListener('visibilitychange', cancel);
      try {
        if (!checkTarget()) return;
        // Arm the listener and timer before calling the bridge. It may reply synchronously.
        const outcome = await new Promise(resolve => {
          p.finish = result => {
            p.finish = null;
            clearTimeout(p.timer);
            resolve(result);
          };
          p.timer = setTimeout(() => p.finish?.('unknown'), 1500);
          try {
            if (!this.onTriggerHostShortcut || this.onTriggerHostShortcut('paste', p.reqId) === false) p.finish?.('fallback');
          } catch { p.finish?.('unknown'); }
        });
        if (this._pendingPaste !== p) return;
        if (outcome === 'pasted') {
          const meta = p.pasteMeta;
          // Release active paste lock synchronously so canPaste() is immediately false and no retry happens.
          this._pendingPaste = null;
          p.cleanup();
          // Observe real attachment/content outcome regardless of defaultPrevented (never trust preventDefault alone).
          if (meta?.hasFileItem) {
            const obs = await this.observePasteOutcome(ed, snap, beforeText, beforeHtml, beforeAtt, 780, isSameTarget);
            if (obs === 'none' && isSameTarget()) {
              warn('已触发系统粘贴，但输入框未接收附件，请重试或直接按 Ctrl+V');
            }
          } else if (meta?.hasHtml && !meta?.hasText) {
            const obs = await this.observePasteOutcome(ed, snap, beforeText, beforeHtml, beforeAtt, 160, isSameTarget);
            if (obs === 'none' && isSameTarget()) {
              warn('剪贴板仅含富文本片段且输入框未接收内容，请直接按 Ctrl+V');
            }
          }
          return;
        }
        if (outcome === 'unknown') return warn('尚未确认系统粘贴结果，请先检查输入框，避免重复粘贴');
        if (outcome === 'empty') return warn('剪贴板为空');
        if (outcome !== 'fallback') return;
        if (!checkTarget()) return;

        let text = '', unsupported = false, readErr = false;
        const images = [];
        if (typeof navigator.clipboard?.read === 'function') {
          let items;
          try { items = await navigator.clipboard.read(); } catch { readErr = true; }
          if (!checkTarget()) return;
          for (const item of items || []) {
            const types = Array.isArray(item?.types) ? item.types : [];
            const imgType = IMG_MIME_ORDER.find(t => types.includes(t)) || types.find(t => t.startsWith('image/'));
            let handled = false;
            if (imgType) {
              const blob = await item.getType(imgType);
              if (!checkTarget()) return;
              if (blob && blob.size > 0) {
                const ext = (imgType.slice(6).replace(/[^a-z0-9]/gi, '') || 'png').replace(/^jpeg$/, 'jpg');
                images.push(new File([blob], `pasted-image-${Date.now()}-${images.length}.${ext}`, { type: imgType }));
                handled = true;
              }
            }
            if (types.includes('text/plain')) {
              const txtBlob = await item.getType('text/plain');
              if (!checkTarget()) return;
              text += await txtBlob.text();
              if (!checkTarget()) return;
              handled = true;
            }
            if (!imgType && types.includes('text/html')) {
              const htmlBlob = await item.getType('text/html');
              if (!checkTarget()) return;
              const htmlImg = this.extractDataUrlImage(await htmlBlob.text());
              if (!checkTarget()) return;
              if (htmlImg) { images.push(htmlImg); handled = true; }
            }
            if (!handled) unsupported = true;
          }
          if (images.length) {
            if (!checkTarget()) return;
            // Single-path delivery only (NO blind paste->fileInput retry):
            // prefer a unique empty compatible file input when there is no accompanying text;
            // otherwise dispatch exactly one synthetic ClipboardEvent('paste').
            const emptyFi = !text ? this.getUniqueEmptyFileInput(ed, snap, images) : null;
            this._pendingPaste = null;
            p.cleanup();
            if (!sameTarget()) return moved();
            if (emptyFi) {
              if (!this.attachFilesToEmptyInput(emptyFi, images)) {
                if (isSameTarget()) warn('已读取截图但未能填入附件控件，请直接按 Ctrl+V');
                return;
              }
            } else {
              const dt = new DataTransfer();
              for (const file of images) dt.items.add(file);
              if (text) dt.setData('text/plain', text);
              ed.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
            }
            const obs = await this.observePasteOutcome(ed, snap, beforeText, beforeHtml, beforeAtt, 780, isSameTarget);
            if (obs === 'none' && isSameTarget()) {
              warn('已读取截图但输入框未接收附件，请直接按 Ctrl+V');
            }
            return;
          }
        }
        if (unsupported && !text) return warn('请使用 Ctrl+V 粘贴普通文件');
        if (!text && typeof navigator.clipboard?.readText === 'function') {
          try { text = await navigator.clipboard.readText(); } catch { readErr = true; }
        }
        if (!checkTarget()) return;
        if (text) {
          // The write emits its own input event. Disarm cancellation only
          // after the last target check; keep the lock until the write returns.
          p.cleanup();
          this.insertFallbackText(ed, snap, text);
        } else if (readErr) warn('无法读取剪贴板，请使用 Ctrl+V 粘贴');
        else warn('剪贴板为空，普通文件请使用 Ctrl+V');
      } catch {
        if (checkTarget()) warn('无法读取剪贴板，请使用 Ctrl+V 粘贴');
      } finally {
        if (this._pendingPaste === p) this.cancelPendingPaste();
      }
    }

    async cutFromEditor(snap) {
      if (!this.verifyEditorSnapshot(snap, true)) return;
      this.cancelComposerActions();
      const ed = snap.editorEl;
      const active = document.activeElement;
      const text = snap.hasEditorSelection ? snap.edSelText : snap.edFullText;
      if (!text || this.hasInlineAttachment(ed)) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '选区或输入包含非文本内容，请使用原生剪切' });
        return;
      }
      const wr = await this.writeClipboardText(text);
      if (this.destroyed) return;
      if (!wr.ok) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '无法写入剪贴板，已保留原内容' });
        return;
      }
      if (!this.verifyEditorSnapshot(snap, true) || !document.hasFocus() || document.activeElement !== active || this.hasInlineAttachment(ed)) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '内容已复制，输入或会话已变化，未删除原文' });
        return;
      }
      if (!snap.hasEditorSelection || text === snap.edFullText) {
        if (snap.isSide) this.setEditorText(ed, '', { suppressDraftCapture: true });
        else this.clearWithBackup(ed, snap.sessionKey, true);
        return;
      }
      if (ed.tagName === 'TEXTAREA') {
        ed.setRangeText('', snap.edSelStart, snap.edSelEnd, 'start');
      } else {
        const before = ed.innerHTML;
        let deleted = false;
        try { deleted = document.execCommand('delete', false, null); } catch {}
        if (!deleted && before === ed.innerHTML) {
          snap.edSelRange.deleteContents();
          snap.edSelRange.collapse(true);
        } else {
          this.onNotify?.({ icon: 'scissors', tone: 'ok', text: '已剪切选中文本' });
          return;
        }
      }
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteByCut' }));
      this.onNotify?.({ icon: 'scissors', tone: 'ok', text: '已剪切选中文本' });
    }

    fillSpecificEditor(ed, text) {
      if (!ed || !text) return false;
      if (!this.getEditorText(ed).trim()) return this.setEditorText(ed, text);
      ed.focus();
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
        const prefix = ed.value.endsWith('\n') ? '' : '\n';
        ed.value += prefix + text;
        ed.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      const sel = window.getSelection?.();
      if (sel) {
        const r = document.createRange();
        r.selectNodeContents(ed);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      const payload = `\n${text}`;
      try {
        const ok = document.execCommand?.('insertText', false, payload);
        if (ok && (ed.textContent || '').includes(text.slice(0, 8))) return true;
      } catch {}
      ed.textContent = `${ed.textContent || ''}${payload}`;
      ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: payload }));
      return true;
    }

    getSideChatScope(raw) {
      const el = toEl(raw);
      if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return null;
      if (el.closest('[hidden],[inert],[aria-hidden="true"],[data-state="closed"],[data-thread-summary-card-host],[data-summary-panel-variant],[data-app-action-review-scroll],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],aside.app-shell-left-panel,aside.left-nav,nav,#codex-pulse-root')) return null;
      if (el.closest('[role="combobox"]:not(.ProseMirror[contenteditable="true"])')) return null;
      const tp = el.closest('[role="tabpanel"][data-app-shell-tab-panel-controller="right"]');
      if (tp) {
        const tid = String(tp.getAttribute('data-tab-id') || '');
        return (tid.startsWith('sidechat:') || tid.startsWith('sidechat-loading:')) ? tp : null;
      }
      const sc = el.closest(SIDE_CHAT_SEL);
      return (sc && sc !== document.body && sc !== document.documentElement) ? sc : null;
    }

    getSideScopeKey(scope) {
      if (!scope || !scope.isConnected) return '';
      return `${scope.getAttribute('data-tab-id') || scope.id || 'sc'}@${this.resolveSessionKey()}`;
    }

    findSideEditorInScope(scope) {
      if (!scope || !scope.isConnected || scope.closest('[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) return null;
      const eds = Array.from(scope.querySelectorAll('.ProseMirror[contenteditable="true"], [role="textbox"][contenteditable="true"], textarea'))
        .filter(ed => this.isEditorVisible(ed) && !ed.disabled && !ed.readOnly && ed.getAttribute('aria-disabled') !== 'true' && this.getSideChatScope(ed) === scope);
      return eds.length === 1 ? eds[0] : null;
    }

    isInSecondaryArea(raw) {
      const el = toEl(raw);
      if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return false;
      const hit = el.closest(SECONDARY_AREA_SEL);
      if (hit && hit !== document.body && hit !== document.documentElement) return true;
      return this.hasExplicitSideChatMarker(el);
    }

    hasExplicitSideChatMarker(raw) {
      const el = toEl(raw);
      if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return false;
      // 1. Depth-unlimited official scope resolution: nearest right tabpanel / summary / review / dialog decides first
      const nearestScope = el.closest('[role="tabpanel"][data-app-shell-tab-panel-controller="right"], [data-thread-summary-card-host], [data-summary-panel-variant], [data-app-action-review-scroll], [role="dialog"], [role="alertdialog"]');
      if (nearestScope && nearestScope !== document.body && nearestScope !== document.documentElement) {
        if (nearestScope.matches('[role="tabpanel"][data-app-shell-tab-panel-controller="right"]')) {
          const tid = String(nearestScope.getAttribute('data-tab-id') || '');
          return tid.startsWith('sidechat:') || tid.startsWith('sidechat-loading:');
        }
        return false;
      }
      // 2. Depth-unlimited explicit side-chat markers (ignoring body/html and ="false")
      const explicitAnc = el.closest(SIDE_CHAT_SEL);
      if (explicitAnc && explicitAnc !== document.body && explicitAnc !== document.documentElement) return true;
      // 3. Compatibility metadata fallback (bounded climb, never matching body/html)
      const sideRe = /(?:side[-_ ]?chat|side[-_ ]?conv|side[-_ ]?thread|\bbtw\b|侧边对话|侧聊|旁聊)/i;
      let cur = el;
      for (let d = 0; d < 12 && cur && cur !== document.body && cur !== document.documentElement; d++, cur = cur.parentElement) {
        const meta = [
          cur.id,
          typeof cur.className === 'string' ? cur.className : '',
          cur.getAttribute('data-testid'),
          cur.getAttribute('aria-label'),
          cur.getAttribute('placeholder'),
          cur.getAttribute('data-placeholder'),
          cur.getAttribute('data-panel')
        ].filter(Boolean).join(' ');
        if (meta && sideRe.test(meta)) return true;
      }
      return false;
    }

    isInLoadingSideChat(raw) {
      const el = toEl(raw);
      if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return false;
      const tabPanel = el.closest('[role="tabpanel"][data-app-shell-tab-panel-controller="right"]');
      return Boolean(tabPanel && String(tabPanel.getAttribute('data-tab-id') || '').startsWith('sidechat-loading:'));
    }

    canSafelyPrefillSideEditor(sideEd) {
      if (!sideEd || !sideEd.isConnected || sideEd.disabled || sideEd.readOnly || sideEd.getAttribute('aria-disabled') === 'true') return false;
      if (this.isInLoadingSideChat(sideEd)) return false;
      if (sideEd.closest('[hidden], [inert], [aria-hidden="true"], [data-state="closed"]')) return false;
      if (this._sideComposing) return false;
      if (this.getEditorText(sideEd).trim()) return false;
      if (sideEd.tagName === 'TEXTAREA' || sideEd.tagName === 'INPUT') {
        if ((Number(sideEd.selectionStart) || 0) !== (Number(sideEd.selectionEnd) || 0)) return false;
      } else {
        const sel = window.getSelection?.();
        if (sel && sel.rangeCount > 0 && !sel.isCollapsed && (sideEd.contains(sel.anchorNode) || sideEd.contains(sel.focusNode))) return false;
      }
      const scRoot = sideEd.closest('[data-codex-composer-root], [class*="ComposerLayoutRoot-"], [class*="ComposerSurface-"], [data-pulse-secondary-composer="1"], form');
      const rawScope = (scRoot && scRoot !== document.body && scRoot !== document.documentElement)
        ? (scRoot.closest('[data-thread-find-composer]') || scRoot)
        : sideEd;
      const attScope = (rawScope && rawScope !== document.body && rawScope !== document.documentElement
        && !rawScope.matches?.('main, [role="tabpanel"], [data-app-shell-focus-area="right-panel"], [data-turn-transcript], [data-app-shell-pane-content-viewport]')
        && !rawScope.querySelector?.('[data-conversation-role], [data-turn-transcript]'))
        ? rawScope
        : sideEd;
      if (attScope) {
        for (const f of attScope.querySelectorAll('input[type="file"]')) {
          if (f.files && f.files.length > 0) return false;
        }
        if (attScope.querySelector('[data-composer-attachment-pill], [data-attachment], [data-testid*="attachment"]:not(button[aria-label*="添加"]):not([data-composer-navigation-target="add-context"]), [aria-label*="移除附件"], [aria-label*="删除附件"], [aria-label*="Remove attachment" i], img:not([aria-hidden="true"])')) return false;
      }
      return true;
    }

    triggerOpenSideChat(prefillText = '', sourceKind = 'canvas') {
      if (this._sideChatTimer) { clearTimeout(this._sideChatTimer); this._sideChatTimer = 0; }
      if (this._sideChatPollTimer) { clearInterval(this._sideChatPollTimer); this._sideChatPollTimer = 0; }
      const startSessionKey = this.resolveSessionKey();
      const mainComp = document.querySelector('[data-pulse-composer="true"]');
      const mainEd = this.findVisibleComposerEditor();
      const selQ = '.ProseMirror[contenteditable="true"], [role="textbox"][contenteditable="true"], textarea';
      const isActiveSideEditor = el => {
        if (!el || !el.isConnected || el === mainEd || el.disabled || el.readOnly || el.getAttribute('aria-disabled') === 'true') return false;
        if (mainComp && mainComp.contains(el)) return false;
        if (el.closest('[hidden], [inert], [aria-hidden="true"], [data-state="closed"], aside.app-shell-left-panel, aside.left-nav, nav, #codex-pulse-root, [role="menu"], [role="listbox"], [role="combobox"]:not(.ProseMirror[contenteditable="true"]), [role="search"], [data-thread-summary-card-host], [data-summary-panel-variant], [data-app-action-review-scroll]')) return false;
        if (!this.hasExplicitSideChatMarker(el)) return false;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 40 && r.height > 12;
      };
      const listSideEditors = () => Array.from(document.querySelectorAll(selQ)).filter(isActiveSideEditor);
      const hasVisibleSideSurface = () => {
        if (listSideEditors().length > 0) return true;
        for (const el of document.querySelectorAll(SIDE_CHAT_SEL)) {
          if (el === document.body || el === document.documentElement || !el.isConnected) continue;
          if (el.closest('[hidden], [inert], [aria-hidden="true"], [data-state="closed"], #codex-pulse-root')) continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 60 && r.height > 40) return true;
        }
        return false;
      };
      const tryVerifiedPrefill = () => {
        const editors = listSideEditors();
        if (editors.length !== 1) return { state: editors.length > 1 ? 'ambiguous' : 'missing' };
        const sideEd = editors[0];
        if (this.isInLoadingSideChat(sideEd)) return { state: 'loading' };
        if (!this.canSafelyPrefillSideEditor(sideEd)) return { state: 'occupied' };
        const expectedProbe = String(prefillText).trim().slice(0, 16);
        const ok = this.setEditorText(sideEd, prefillText, { suppressDraftCapture: true });
        const actual = this.getEditorText(sideEd);
        if (ok && expectedProbe && actual.includes(expectedProbe)) {
          this.onNotify?.({ icon: 'panelRight', tone: 'ok', text: sourceKind === 'code' ? '已在侧边对话带入选中代码' : '已在侧边对话带入选中引用' });
          return { state: 'filled' };
        }
        return { state: 'verify-failed' };
      };
      const fallbackCopy = msgWhenCopied => {
        void this.writeClipboardText(prefillText).then(wr => {
          if (this.destroyed) return;
          this.onNotify?.({
            icon: 'panelRight',
            tone: 'info',
            text: wr.ok ? msgWhenCopied : '侧边对话未写入，请手动确认后粘贴'
          });
        });
      };

      const alreadyOpen = hasVisibleSideSurface();
      if (alreadyOpen) {
        if (!prefillText) {
          const eds = listSideEditors();
          if (eds.length === 1) { try { eds[0].focus({ preventScroll: true }); } catch {} }
          this.onNotify?.({ icon: 'panelRight', tone: 'info', text: '侧边对话已打开' });
          return;
        }
        const res = tryVerifiedPrefill();
        if (res.state === 'filled') return;
        fallbackCopy(res.state === 'loading'
          ? '侧边对话正在加载中，已保留原状态并将引用复制到剪贴板'
          : res.state === 'occupied'
            ? '侧边对话已有输入或附件，已保留原内容并将引用复制到剪贴板'
            : '未能唯一确认空侧边对话输入框，引用已复制到剪贴板');
        return;
      }

      const isMac = /mac/i.test(navigator.platform || '');
      const evInit = { key: 's', code: 'KeyS', keyCode: 83, which: 83, ctrlKey: !isMac, metaKey: isMac, altKey: true, bubbles: true, cancelable: true };
      const target = document.activeElement || document.body;
      const handledByDom = !target.dispatchEvent(new KeyboardEvent('keydown', evInit));
      target.dispatchEvent(new KeyboardEvent('keyup', evInit));
      this._sideChatTimer = setTimeout(() => {
        this._sideChatTimer = 0;
        if (this.destroyed || this.resolveSessionKey() !== startSessionKey) return;
        if (!handledByDom && !hasVisibleSideSurface() && typeof this.onTriggerHostShortcut === 'function') {
          this.onTriggerHostShortcut('openSideChat');
        }
      }, 140);
      if (!prefillText) {
        this.onNotify?.({ icon: 'panelRight', tone: 'info', text: '已触发官方侧边对话 (Ctrl+Alt+S)' });
        return;
      }
      let ticks = 0;
      this._sideChatPollTimer = setInterval(() => {
        if (this.destroyed || this.resolveSessionKey() !== startSessionKey) {
          clearInterval(this._sideChatPollTimer);
          this._sideChatPollTimer = 0;
          return;
        }
        ticks += 1;
        const res = tryVerifiedPrefill();
        if (res.state === 'filled') {
          clearInterval(this._sideChatPollTimer);
          this._sideChatPollTimer = 0;
          return;
        }
        if (res.state === 'occupied') {
          clearInterval(this._sideChatPollTimer);
          this._sideChatPollTimer = 0;
          fallbackCopy('侧边对话已有输入或附件，已保留原内容并将引用复制到剪贴板');
          return;
        }
        if (ticks >= 30) {
          clearInterval(this._sideChatPollTimer);
          this._sideChatPollTimer = 0;
          fallbackCopy('未检测到可用空侧边对话输入框，引用已复制到剪贴板');
        }
      }, 80);
    }

    expandPromptTemplate(rawText) {
      const src = String(rawText || '');
      if (!src.includes('{{')) return src;
      const tel = this.getTelemetry?.() || {};
      const git = tel.git || {};
      const sess = tel.session || {};
      const rawGd = this.getGitDiff?.() || null;
      const norm = v => String(v || '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
      const gCwd = norm(git.cwd || sess.cwd);
      const gdCwd = norm(rawGd?.cwd);
      const gd = (rawGd && gCwd && gdCwd && gCwd === gdCwd && (!git.branch || !rawGd.branch || rawGd.branch === git.branch) && (!git.folderName || !rawGd.folderName || rawGd.folderName === git.folderName)) ? rawGd : null;
      const gdFreshOk = Boolean(gd && gd.ok !== false && !gd.stale);
      const gitStale = Boolean((gd && gd.stale) || (!gdFreshOk && git.stale));
      const gitFailed = !gitStale && Boolean((gd && gd.ok === false) || (!gdFreshOk && git.ok === false));
      const gdClean = Boolean(gdFreshOk && (gd.clean === true || (Number(gd.dirtyCount || 0) === 0 && (!Array.isArray(gd.files) || gd.files.length === 0))));
      const branch = git.branch || gd?.branch || '未检出分支';
      const project = git.folderName || sess.folderName || gd?.folderName || '当前工作区';
      const files = (gitFailed || gitStale || gdClean)
        ? []
        : (gdFreshOk ? (Array.isArray(gd.files) ? gd.files : []) : (Array.isArray(git.changedFiles) ? git.changedFiles : []));
      const changedFiles = gitStale
        ? '（Git 状态为过期缓存，最新获取失败，未作为已确认清单输出）'
        : (gitFailed
            ? '（未能获取 Git 改动状态）'
            : (files.length ? files.map(f => `[${window.__CodexPulseOptics.gitStatus(f.status)}] ${f.path}`).join('\n') : '（当前无未提交改动）'));
      const diffStat = gitStale
        ? '（Git 改动 为过期缓存，最新获取失败，未作为已确认统计输出）'
        : (gitFailed
            ? '（未能获取 Git 改动 统计）'
            : (gdClean
                ? '（当前无未提交改动）'
                : (gdFreshOk && gd.summaryText
                    ? `${window.__CodexPulseOptics.gitSummary(gd.summaryText)}\n合计 +${gd.totalAdd || 0} / -${gd.totalDel || 0}`
                    : changedFiles)));
      const recentErrs = (Array.isArray(tel.tools?.recent) ? tel.tools.recent : [])
        .filter(rt => Boolean(rt?.isError || rt?.status === 'error' || rt?.ok === false))
        .slice(0, 5);
      const errSummary = recentErrs.length
        ? recentErrs.map(e => `- ${e.label || window.__CodexPulseOptics.shortToolName(e.name || e.tool)}${e.name ? `（${e.name}）` : ''}${Number.isFinite(e.durationMs) ? ` · ${window.__CodexPulseOptics.toolDuration(e.durationMs)}` : ''}`).join('\n')
        : '（当前会话无工具报错记录）';
      const liveSel = (window.getSelection?.()?.toString() || '').trim();
      const sel = (liveSel || this.selectedText || '').slice(0, 1200) || '（无选中片段）';
      return src
        .replace(/\{\{\s*branch\s*\}\}/gi, branch)
        .replace(/\{\{\s*project\s*\}\}/gi, project)
        .replace(/\{\{\s*changed_files\s*\}\}/gi, changedFiles)
        .replace(/\{\{\s*diff_stat\s*\}\}/gi, diffStat)
        .replace(/\{\{\s*recent_errors\s*\}\}/gi, errSummary)
        .replace(/\{\{\s*selection\s*\}\}/gi, sel);
    }

    isEditorVisible(ed) {
      if (!ed || !ed.isConnected) return false;
      const r = ed.getBoundingClientRect();
      if (!r || r.width <= 40 || r.height <= 8) return false;
      try {
        const cs = getComputedStyle(ed);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      } catch {}
      return true;
    }

    hasComposerAttachments(comp = null) {
      const base = comp || document.querySelector('[data-pulse-composer="true"]');
      if (!base || !base.isConnected) return false;
      const scope = base.closest('[data-codex-composer-root]') || base.closest('[class*="ComposerLayoutRoot-"]') || base;
      if (this.hasInlineAttachment(base.querySelector('.ProseMirror, [contenteditable="true"][role="textbox"]'))) return true;
      for (const fi of scope.querySelectorAll('input[type="file"]')) {
        if (fi.files && fi.files.length > 0) return true;
      }
      const nodes = scope.querySelectorAll(ATTACHMENT_NODE_SEL);
      for (const n of nodes) {
        if (n.closest('#pulse-inline-optics, #pulse-composer-gitbar, #codex-pulse-root')) continue;
        const r = n.getBoundingClientRect();
        if (r.width > 0 || r.height > 0 || n.tagName === 'IMG') return true;
      }
      return false;
    }

    getEditorText(ed, sentQuote = false) {
      if (!ed) return '';
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
        return String(ed.value || '').replace(/\r\n?/g, '\n');
      }
      if (!ed.firstElementChild) {
        return String(ed.textContent || '').replace(/\r\n?/g, '\n');
      }
      const walk = node => {
        if (node.nodeType === 3) return String(node.nodeValue || '').replace(/\r\n?/g, '\n');
        if (node.nodeType !== 1) return '';
        if (this._isNativeGhostWidget(node)) return '';
        if (node.tagName === 'BR') {
          if (node.classList?.contains('ProseMirror-trailingBreak')) return '';
          const p = node.parentElement;
          if (p && p !== ed && BLOCK_TAGS.has(p.tagName) && p.childNodes.length === 1) return '';
          return '\n';
        }
        const lines = [];
        let buf = '';
        let sawBlock = false;
        for (let i = 0; i < node.childNodes.length; i++) {
          const ch = node.childNodes[i];
          if (ch.nodeType === 1 && BLOCK_TAGS.has(ch.tagName)) {
            if (buf) { lines.push(buf); buf = ''; }
            sawBlock = true;
            lines.push(walk(ch));
          } else if (sentQuote && node === ed && ch.nodeName === 'SPAN' &&
              ch.hasAttribute('data-markdown-copy') && ch.textContent === '\n' &&
              ch.previousSibling?.nodeName === 'P' && ch.nextSibling?.nodeName === 'P') {
            // The copy-only LF represents the blank paragraph between the two
            // blocks. Joining the lines already supplies both line breaks.
            lines.push('');
          } else {
            buf += walk(ch);
          }
        }
        if (sawBlock) {
          if (buf) lines.push(buf);
          return lines.join('\n');
        }
        return buf;
      };
      return walk(ed);
    }

    getQueueItemsForSession(sessionKey = '') {
      const key = sessionKey || this.resolveSessionKey();
      if (!key) return [];
      return this.draftQueue.filter(it => it.sessionKey === key);
    }

    clearSessionQueue(sessionKey = '') {
      const key = sessionKey || this.resolveSessionKey();
      if (!key) return 0;
      if (this._autoSendSessionKey === key) this.cancelAutoSend();
      if (this._pendingSubmit?.kind === 'queue' && this._pendingSubmit.sessionKey === key) {
        this.cancelPendingSubmit('queue-clear');
      }
      const before = this.draftQueue.length;
      this.draftQueue = this.draftQueue.filter(it => it.sessionKey !== key);
      this._queueReadySessions.delete(key);
      this.queueReadyHighlight = false;
      this.queueExpanded = false;
      this.renderDraftQueue();
      return before - this.draftQueue.length;
    }

    removeQueuedAt(idx, expectedItemId = '') {
      const key = this.resolveSessionKey();
      const items = this.getQueueItemsForSession(key);
      let target = expectedItemId ? items.find(it => it.id === expectedItemId) : null;
      if (!expectedItemId && idx >= 0 && idx < items.length) target = items[idx];
      if (!target) return false;
      const gIdx = this.draftQueue.indexOf(target);
      if (gIdx < 0) return false;
      this.draftQueue.splice(gIdx, 1);
      if (this._autoSendItemId === target.id) this.cancelAutoSend();
      if (this._pendingSubmit?.kind === 'queue' && this._pendingSubmit.itemId === target.id) {
        this.cancelPendingSubmit('queue-delete');
      }
      const remain = this.getQueueItemsForSession(key);
      if (!remain.length) {
        this.cancelAutoSend();
        this._queueReadySessions.delete(key);
        this.queueReadyHighlight = false;
        this.queueExpanded = false;
      }
      this.renderDraftQueue();
      return true;
    }

    enqueueFromComposer() {
      if (this.destroyed) return { ok: false, count: 0 };
      const ed = this.findVisibleComposerEditor();
      if (!ed) return { ok: false, noEditor: true, count: this.getQueueItemsForSession().length };
      if (this._isComposing || this.hasComposerAttachments()) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '正在输入或含有附件，已保留原稿' });
        return { ok: false, count: this.getQueueItemsForSession().length };
      }
      const raw = this.getEditorText(ed);
      if (!raw.trim()) return { ok: false, empty: true, count: this.getQueueItemsForSession().length };
      const res = this.enqueueText(raw);
      if (res.ok) {
        this.setEditorText(ed, '', { suppressDraftCapture: true });
        this.clearSessionDraft(res.sessionKey);
      }
      return res;
    }

    enqueueText(raw, { sessionKey = '' } = {}) {
      if (this.destroyed) return { ok: false, count: 0 };
      const key = sessionKey || this.resolveSessionKey();
      const sessionItems = this.getQueueItemsForSession(key);
      if (!key.startsWith('tid:') || this.draftQueue.length >= 40) {
        const text = !key.startsWith('tid:') ? '尚未识别会话，请稍后入队' : '待发队列已满，请先处理其他会话的待发内容';
        this.onNotify?.({ icon: 'alert', tone: 'warn', text });
        return { ok: false, count: sessionItems.length };
      }
      const normalized = String(raw ?? '').replace(/\r\n?/g, '\n');
      if (!normalized.trim()) return { ok: false, empty: true, sessionKey: key, count: sessionItems.length };
      if (normalized.length > QUEUE_MAX_CHARS) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: `待发文本超过 ${QUEUE_MAX_CHARS} 字上限（当前 ${normalized.length} 字），已拒绝入队并保留原文` });
        return { ok: false, tooLong: true, maxLength: QUEUE_MAX_CHARS, length: normalized.length, sessionKey: key, count: sessionItems.length };
      }
      if (sessionItems.length >= 5) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '当前会话待发队列已达 5 条上限' });
        return { ok: false, full: true, sessionKey: key, count: sessionItems.length };
      }
      const item = {
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sessionKey: key,
        text: normalized,
        createdAt: Date.now()
      };
      this.draftQueue.push(item);
      const nextCount = this.getQueueItemsForSession(key).length;
      this.renderDraftQueue();
      this.onNotify?.({ icon: 'layers', tone: 'ok', text: `已加入本会话待发队列（${nextCount}/5）` });
      return { ok: true, id: item.id, sessionKey: key, count: nextCount };
    }

    getQueueState(sessionKey = '') {
      const key = sessionKey || this.resolveSessionKey();
      const items = this.getQueueItemsForSession(key);
      const counting = Boolean(this._autoSendTimer && this._autoSendSessionKey === key);
      const ready = Boolean(this._queueReadySessions.has(key) && items.length > 0);
      return {
        sessionKey: key,
        count: items.length,
        totalCount: this.draftQueue.length,
        autoSend: Boolean(this.queueAutoSend),
        readyHighlight: ready,
        countdownActive: counting,
        items: items.map(x => x.text)
      };
    }

    canAutoSendNow(sessionKey, expectedEd = null) {
      if (this.destroyed || !sessionKey) return false;
      if (document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus())) return false;
      if (this._isComposing || this._isManualCompactBusyForKey(sessionKey)) return false;
      if (!this.matchesLiveThread(sessionKey) || this._pendingPaste || this._restoreTimer || this.paletteOpen || this.isContextMenuOpen()) return false;
      const ed = this.findVisibleComposerEditor();
      if (!ed || !this.isEditorVisible(ed)) return false;
      if (expectedEd && (!expectedEd.isConnected || ed !== expectedEd)) return false;
      if (this.getEditorText(ed).trim()) return false;
      if (this.hasComposerAttachments()) return false;
      return true;
    }

    cancelAutoSend() {
      const hadTimer = Boolean(this._autoSendTimer);
      if (this._autoSendTimer) {
        clearInterval(this._autoSendTimer);
        this._autoSendTimer = 0;
      }
      this._autoSendEndAt = 0;
      this._autoSendSessionKey = '';
      this._autoSendEditor = null;
      this._autoSendItemId = '';
      if (this._pendingSubmit?.kind === 'queue' && this._pendingSubmit.isAuto) {
        this.cancelPendingSubmit('auto-send-cancel');
      }
      if (hadTimer) {
        this.renderDraftQueue();
        return true;
      }
      return false;
    }

    startAutoSendCountdown(sessionKey = '') {
      this.cancelAutoSend();
      if (this.destroyed || !this.queueAutoSend) return false;
      const key = sessionKey || this.resolveSessionKey();
      const items = this.getQueueItemsForSession(key);
      if (!key || !items.length) return false;
      if (!this.canAutoSendNow(key)) {
        this.renderDraftQueue();
        return false;
      }
      const ed = this.findVisibleComposerEditor();
      const targetId = items[0].id;
      this._autoSendSessionKey = key;
      this._autoSendEditor = ed;
      this._autoSendItemId = targetId;
      this._autoSendEndAt = Date.now() + 2000;
      this._autoSendTimer = setInterval(() => {
        if (this.destroyed || !this.queueAutoSend) { this.cancelAutoSend(); return; }
        const curItems = this.getQueueItemsForSession(key);
        if (!curItems.length || curItems[0].id !== targetId || !this.canAutoSendNow(key, ed)) {
          this.cancelAutoSend();
          return;
        }
        const rem = this._autoSendEndAt - Date.now();
        if (rem <= 0) {
          this.cancelAutoSend();
          this.sendQueuedAt(0, { isAuto: true, expectedSessionKey: key, expectedEditor: ed, expectedItemId: targetId });
        } else {
          const el = this.queueEl?.querySelector('[data-q-cd]');
          if (el) el.textContent = `${(rem / 1000).toFixed(1)}s 后发送`;
        }
      }, 100);
      this.renderDraftQueue();
      return true;
    }

    cancelPendingSubmit(reason = 'cancel') {
      const job = this._pendingSubmit;
      if (!job) return false;
      this._pendingSubmit = null;
      clearTimeout(job.timer);
      try { job.onAbort?.(reason, job); } catch {}
      return true;
    }

    scheduleDelayedSubmit({ delayMs, kind, isAuto = false, sessionKey, editor, expectedText, itemId, requireNoAttachments, onSuccess, onAbort }) {
      this.cancelPendingSubmit('replaced');
      if (this.destroyed || !sessionKey || !expectedText?.trim() || !this.isEditorVisible(editor)) return false;
      const job = { kind, isAuto, sessionKey, itemId, onAbort };
      this._pendingSubmit = job;
      job.timer = setTimeout(() => {
        if (this._pendingSubmit !== job) return;
        this._pendingSubmit = null;
        if (this.destroyed || this._isComposing || document.hidden || !document.hasFocus() ||
            this.resolveSessionKey() !== sessionKey || (isAuto && !this.matchesLiveThread(sessionKey)) ||
            editor !== this.findVisibleComposerEditor() || this.getEditorText(editor) !== expectedText ||
            (requireNoAttachments && this.hasComposerAttachments())) {
          onAbort?.('changed');
          return;
        }
        if (this.submitComposer(editor)) onSuccess?.();
        else onAbort?.('submit-failed');
      }, delayMs);
      return true;
    }

    sendNextQueued() {
      return this.sendQueuedAt(0);
    }

    sendQueuedAt(idx, { isAuto = false, expectedSessionKey = '', expectedEditor = null, expectedItemId = '' } = {}) {
      if (this.destroyed) return false;
      const curKey = this.resolveSessionKey();
      if (!curKey || (expectedSessionKey && curKey !== expectedSessionKey)) return false;
      const sessionItems = this.getQueueItemsForSession(curKey);
      let item = expectedItemId ? sessionItems.find(it => it.id === expectedItemId) : null;
      if (!item && !expectedItemId && idx >= 0 && idx < sessionItems.length) item = sessionItems[idx];
      if (!item || item.sessionKey !== curKey) return false;
      if (this._pendingSubmit?.kind === 'queue' && this._pendingSubmit.itemId === item.id) return false;
      this.cancelAutoSend();
      if (isAuto && !this.canAutoSendNow(curKey, expectedEditor)) return false;
      const ed = this.findVisibleComposerEditor();
      if (!ed || !this.isEditorVisible(ed) || (expectedEditor && (!expectedEditor.isConnected || ed !== expectedEditor))) {
        if (!isAuto) this.onNotify?.({ icon: 'alert', tone: 'warn', text: '未找到可用输入框，已保留待发队列' });
        this.renderDraftQueue();
        return false;
      }
      if (this._isComposing || this.getEditorText(ed).trim() || this.hasComposerAttachments()) {
        if (!isAuto) {
          const msg = this.hasComposerAttachments() ? '输入框含附件，已保留待发队列' : '输入框有未发送内容，已保留待发队列';
          this.onNotify?.({ icon: 'alert', tone: 'warn', text: msg });
        }
        this.renderDraftQueue();
        return false;
      }
      // Only expand a template against the thread the user is actually viewing.
      const expanded = this.matchesLiveThread(curKey) ? this.expandPromptTemplate(item.text) : item.text;
      this.setEditorText(ed, expanded, { suppressDraftCapture: true });
      const writtenText = this.getEditorText(ed);
      if (!writtenText.trim() || writtenText !== expanded) {
        this.renderDraftQueue();
        return false;
      }
      const confirm = () => {
        this._queueConfirmTimer = 0;
        const index = this.draftQueue.indexOf(item);
        if (this.destroyed || index < 0 || this.resolveSessionKey() !== curKey) return;
        if (this.findVisibleComposerEditor() !== ed || this.getEditorText(ed).trim()) {
          this.onNotify?.({ icon: 'alert', tone: 'warn', text: '未确认发送，已保留队列项，请核对后手动处理' });
          return;
        }
        this.draftQueue.splice(index, 1);
        this._queueReadySessions.delete(curKey);
        if (!this.getQueueItemsForSession(curKey).length) this.queueExpanded = false;
        this.renderDraftQueue();
      };
      return this.scheduleDelayedSubmit({
        delayMs: 50,
        kind: 'queue',
        isAuto,
        sessionKey: curKey,
        editor: ed,
        expectedText: writtenText,
        itemId: item.id,
        requireNoAttachments: true,
        onSuccess: () => {
          // A button click can be vetoed. Never automatically retry an ambiguous submission.
          item.manualOnly = true;
          clearTimeout(this._queueConfirmTimer);
          if (!this.getEditorText(ed).trim()) confirm();
          else this._queueConfirmTimer = setTimeout(confirm, 450);
        },
        onAbort: reason => {
          if (reason === 'submit-failed' && ed.isConnected && this.getEditorText(ed) === writtenText) {
            this.setEditorText(ed, '', { suppressDraftCapture: true });
            this.onNotify?.({ icon: 'alert', tone: 'warn', text: '发送按钮不可用，已保留待发队列' });
          }
          this.renderDraftQueue();
        }
      });
    }

    positionDraftQueue() {
      if (!this.queueEl || this.queueEl.hidden) return;
      if (this._autoSendTimer && !this.canAutoSendNow(this._autoSendSessionKey, this._autoSendEditor)) {
        this.cancelAutoSend();
      }
      const comp = document.querySelector('[data-pulse-composer="true"]');
      const cr = comp?.getBoundingClientRect();
      if (!cr || cr.width < 160) {
        this.queueEl.hidden = true;
        return;
      }
      const gitBar = document.getElementById('pulse-composer-gitbar');
      const root = comp.closest('[data-codex-composer-root]');
      const chip = root?.querySelector('[data-above-composer-portal] :is(.w-fit,[role="status"],[role="timer"])');
      const top = Math.min(cr.top, root?.getBoundingClientRect().top ?? cr.top,
        chip?.offsetHeight ? chip.getBoundingClientRect().top : cr.top,
        gitBar?.offsetHeight ? gitBar.getBoundingClientRect().top : cr.top);
      const stageEl = this.shadow?.getElementById('pulse-pixel-stage');
      const petReserve = (stageEl && !stageEl.hidden) ? 148 : 12;
      const maxW = Math.max(240, Math.min(440, Math.round(cr.width - petReserve)));
      this.queueEl.style.maxWidth = maxW + 'px';
      this.queueEl.style.left = Math.round(cr.left) + 'px';
      const qh = this.queueEl.offsetHeight || 34;
      this.queueEl.style.top = Math.max(54, Math.round(top - qh - 8)) + 'px';
    }

    renderDraftQueue() {
      if (!this.queueEl) return;
      const key = this.resolveSessionKey();
      this._lastRenderedQueueKey = key;
      const items = this.getQueueItemsForSession(key);
      const ready = Boolean(this._queueReadySessions.has(key) && items.length > 0);
      this.queueReadyHighlight = ready;
      if (!items.length) {
        this.queueEl.hidden = true;
        return;
      }
      const first = items[0];
      const counting = Boolean(this._autoSendTimer && this._autoSendSessionKey === key);
      const remSec = counting ? Math.max(0.1, (this._autoSendEndAt - Date.now()) / 1000).toFixed(1) : '';
      this.queueEl.dataset.ready = String(ready);
      this.queueEl.hidden = false;
      this.queueEl.innerHTML = `
        <div class="pdq-row">
          <span class="pdq-badge">${ic('queue', 11)}<span>待发 ${items.length}</span></span>
          <span class="pdq-preview" title="${esc(first.text)}">${esc(first.text.replace(/\s+/g, ' ').slice(0, 44))}</span>
          <div class="pdq-acts">
            ${counting
              ? `<span class="pdq-cd" data-q-cd>${remSec}s 后发送</span><button type="button" class="pdq-btn" data-qact="cancel-auto">取消</button>`
              : `<button type="button" class="pdq-btn pdq-send" data-qact="send-next">${ic('send', 11)}<span>${ready ? '立即发送' : '发送'}</span></button>`}
            <button type="button" class="pdq-btn" data-qact="toggle-auto" aria-pressed="${Boolean(this.queueAutoSend)}" title="本轮输出完工后 2s 自动发送下一条（打字可中止）">自动发</button>
            ${items.length > 1 ? `<button type="button" class="pdq-btn" data-qact="toggle-expand" aria-expanded="${Boolean(this.queueExpanded)}">${this.queueExpanded ? '收起' : '展开'}</button>` : ''}
            <button type="button" class="pdq-ic-btn" data-qact="clear" aria-label="清空队列">${ic('x', 11)}</button>
          </div>
        </div>
        ${this.queueExpanded && items.length > 1 ? `
          <div class="pdq-list">
            ${items.map((it, i) => `
              <div class="pdq-item">
                <span class="pdq-idx">#${i + 1}</span>
                <span class="pdq-itxt" title="${esc(it.text)}">${esc(it.text.replace(/\s+/g, ' ').slice(0, 62))}</span>
                <button type="button" class="pdq-btn" data-qact="send-idx" data-qidx="${i}" data-qid="${esc(it.id)}">发</button>
                <button type="button" class="pdq-ic-btn" data-qact="del-idx" data-qidx="${i}" data-qid="${esc(it.id)}" aria-label="删除">${ic('x', 11)}</button>
              </div>`).join('')}
          </div>` : ''}
      `;
      this.positionDraftQueue();
    }

    findVisibleComposerEditor() {
      const comp = document.querySelector('[data-pulse-composer="true"]');
      if (!comp || this.isInSecondaryArea(comp)) return null;
      const editors = comp.querySelectorAll(':is([contenteditable="true"][role="textbox"], .ProseMirror[contenteditable="true"], textarea)');
      const visible = Array.from(editors).filter(ed => this.isEditorVisible(ed) &&
        !this.isInSecondaryArea(ed) &&
        !ed.closest('[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"], [role="dialog"], [role="alertdialog"], [role="search"], aside') &&
        !ed.disabled && !ed.readOnly);
      return visible.length === 1 ? visible[0] : null;
    }

    insertCompactCommand() {
      const ed = this.findVisibleComposerEditor();
      if (!ed || this._isComposing || this.getEditorText(ed).trim() || this.hasComposerAttachments()) {
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '请先确认主输入框可用且为空，再填入 /compact' });
        return false;
      }
      return this.setEditorText(ed, '/compact');
    }

    _normThreadId(v) {
      return String(v || '').trim().toLowerCase().replace(/^local:/, '');
    }

    _keyToNormTid(keyOrTid) {
      const raw = String(keyOrTid || '').trim();
      if (!raw) return '';
      if (raw.startsWith('tid:')) return this._normThreadId(raw.slice(4));
      if (/^(?:ui|dom):/.test(raw)) return '';
      return this._normThreadId(raw);
    }

    _cloneCompactSignal(sig) {
      if (!sig || typeof sig !== 'object') return null;
      const ms = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);
      return {
        turnId: typeof sig.turnId === 'string' ? sig.turnId.trim() : '',
        startedAt: ms(sig.startedAt),
        completedAt: ms(sig.completedAt),
        failedAt: ms(sig.failedAt),
        stoppedAt: ms(sig.stoppedAt),
        compactAt: ms(sig.compactAt)
      };
    }

    _readComposerFiberThreadId(ed) {
      if (!ed?.isConnected) return { threadId: '', conflict: false };
      try {
        let fiber = null;
        for (let el = ed, hop = 0; el && el !== document.body && el !== document.documentElement && hop < 12; el = el.parentElement, hop++) {
          const fk = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
          if (fk && el[fk] && typeof el[fk] === 'object') { fiber = el[fk]; break; }
        }
        if (!fiber) return { threadId: '', conflict: false };
        let found = '', foundNorm = '';
        for (let f = fiber, d = 0; f && d < 96; f = f.return, d++) {
          const cid = f.memoizedProps?.conversationId;
          if (typeof cid !== 'string') continue;
          const clean = cid.trim(), n = this._normThreadId(clean);
          if (!n) continue;
          if (!foundNorm) { found = clean; foundNorm = n; }
          else if (n !== foundNorm) return { threadId: '', conflict: true };
        }
        return { threadId: found, conflict: false };
      } catch {
        return { threadId: '', conflict: false };
      }
    }

    _findLeftSidebarEl() {
      const direct = document.querySelector('aside.app-shell-left-panel, aside.left-nav, aside[data-pulse-left-nav="1"]');
      if (direct?.isConnected && !this.isInSecondaryArea(direct)) return direct;
      for (const a of document.querySelectorAll('#root aside, aside')) {
        if (a.isConnected && !this.isInSecondaryArea(a) && a.querySelector('[data-sidebar-archive-thread-id], [data-app-action-sidebar-thread-id]')) return a;
      }
      return null;
    }

    _isVisibleSidebar(aside) {
      if (!aside?.isConnected || aside.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
      try {
        const cs = getComputedStyle(aside);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) return false;
      } catch {}
      const ar = aside.getBoundingClientRect?.();
      return !(ar && (ar.width <= 20 || ar.height <= 20));
    }

    _hasAmbiguousVisibleSidebar(asideEl = null) {
      const aside = asideEl || this._findLeftSidebarEl();
      if (!this._isVisibleSidebar(aside) || !aside.querySelector('[data-sidebar-archive-thread-id], [data-app-action-sidebar-thread-id]')) return false;
      const rows = aside.querySelectorAll('[data-app-action-sidebar-thread-active="true"], [data-app-action-sidebar-thread-selected="true"], [aria-current="page"][data-sidebar-archive-thread-id], [aria-current="page"][data-app-action-sidebar-thread-id]');
      if (rows.length <= 1) return false;
      const visIds = new Set();
      for (const r of rows) {
        if (r.closest('[aria-hidden="true"],[hidden],[inert]') || !r.getClientRects?.().length) continue;
        const id = this._normThreadId(r.getAttribute('data-sidebar-archive-thread-id') || r.getAttribute('data-app-action-sidebar-thread-id'));
        if (id) visIds.add(id);
      }
      return visIds.size !== 1;
    }

    captureManualCompactIdentity(edOverride = null) {
      const domAside = this._findLeftSidebarEl();
      const visAside = domAside && this._isVisibleSidebar(domAside) ? domAside : null;
      const ui = (!domAside || visAside) ? (this.getActiveUiThread?.() || null) : null;
      const fiber = this._readComposerFiberThreadId(edOverride || this.findVisibleComposerEditor());
      if (fiber.conflict) return { threadId: '', isNewChat: false, conflict: true, reason: 'fiber-conflict' };
      const uiTid = typeof ui?.threadId === 'string' ? ui.threadId.trim() : '';
      const uiNorm = this._normThreadId(uiTid), fibNorm = this._normThreadId(fiber.threadId);
      if (ui?.isNewChat) return { threadId: '', isNewChat: true, conflict: Boolean(fibNorm), reason: fibNorm ? 'newchat-conflict' : 'new-chat' };
      if (uiNorm && fibNorm) return uiNorm !== fibNorm ? { threadId: '', isNewChat: false, conflict: true, reason: 'sidebar-fiber-mismatch' } : { threadId: uiTid, isNewChat: false, conflict: false, source: 'both' };
      if (uiNorm) return { threadId: uiTid, isNewChat: false, conflict: false, source: 'sidebar' };
      if (visAside && this._hasAmbiguousVisibleSidebar(visAside)) return { threadId: '', isNewChat: false, conflict: true, reason: 'sidebar-ambiguous' };
      if (fibNorm) return { threadId: fiber.threadId, isNewChat: false, conflict: false, source: 'fiber' };
      return { threadId: '', isNewChat: false, conflict: false, reason: 'missing' };
    }

    _resolveCompactTelemetry(tel, tid) {
      if (!tel || typeof tel !== 'object' || !tid) return null;
      if (tel.uiContext && typeof tel.uiContext === 'object') {
        return !tel.uiContext.isNewChat && this._normThreadId(tel.uiContext.threadId) === tid ? tel.uiContext : null;
      }
      const locked = this._normThreadId(tel.lockedThreadId || tel.subagents?.lockedSubagentId || '');
      const s = tel.session;
      if (!s || typeof s !== 'object' || s.isNewChat || this._normThreadId(s.threadId) !== tid) return null;
      return locked && (locked !== tid || s.isSubagent) ? null : s;
    }

    _isTelemetryThreadBusy(tel, tid, src = null) {
      if (!tel || typeof tel !== 'object' || !tid) return { busy: false, waiting: false };
      const s = src || this._resolveCompactTelemetry(tel, tid);
      if (s) {
        if (s.waitingForInput || s.status === 'waiting') return { busy: true, waiting: true };
        if (s.activeTurn || s.status === 'running' || ['thinking', 'tool', 'generating'].includes(s.activePhase)) return { busy: true, waiting: false };
      }
      const item = Array.isArray(tel.sessionsList) ? tel.sessionsList.find(it => it && this._normThreadId(it.threadId) === tid) : null;
      if (item) {
        const st = item.ownStatus || item.status || '';
        if (st === 'waiting') return { busy: true, waiting: true };
        if (st === 'running' || ['thinking', 'tool', 'generating'].includes(item.activePhase)) return { busy: true, waiting: false };
      }
      return { busy: false, waiting: false };
    }

    _resolveNativeCompactEntry(tid) {
      const root = window.__codexRoot?._internalRoot?.current;
      if (!root || typeof root !== 'object' || !tid) return { ok: false, reason: 'unsupported' };
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const stack = [root], matches = [];
      let visited = 0, targetBusy = false, badShape = false;
      const scanSlot = (arr, depth, seen) => {
        if (!Array.isArray(arr) || depth > 2) return;
        for (let i = 0, len = Math.min(arr.length, 2048); i < len; i++) {
          const item = arr[i];
          if (!item || typeof item !== 'object') continue;
          if (Array.isArray(item)) { if (depth < 2) scanSlot(item, depth + 1, seen); continue; }
          if (seen.has(item) || item.id !== 'compact' || !Array.isArray(item.dependencies)) continue;
          let depHit = false, depForeign = false;
          for (const d of item.dependencies) {
            if (typeof d !== 'string') continue;
            const dn = this._normThreadId(d);
            if (!dn) continue;
            if (dn === tid) depHit = true;
            else if (UUID_RE.test(dn)) depForeign = true;
          }
          if (!depHit || depForeign) continue;
          seen.add(item);
          if (typeof item.enabled !== 'boolean' || typeof item.onSelect !== 'function' || item.requiresEmptyComposer !== true) {
            badShape = true;
            continue;
          }
          if (item.dependencies.length >= 4) {
            if (item.dependencies[3] === true) { targetBusy = true; continue; }
            if (item.dependencies[3] !== false) { badShape = true; continue; }
          }
          matches.push({ enabled: item.enabled, onSelect: item.onSelect });
        }
      };
      try {
        while (stack.length && visited < 70000) {
          const node = stack.pop();
          visited += 1;
          if (node.sibling && typeof node.sibling === 'object') stack.push(node.sibling);
          if (node.child && typeof node.child === 'object') stack.push(node.child);
          const props = node.memoizedProps;
          if (!props || typeof props !== 'object' || typeof props.conversationId !== 'string' || typeof props.isResponseInProgress !== 'boolean') continue;
          if (this._normThreadId(props.conversationId) !== tid) continue;
          if (props.isResponseInProgress) targetBusy = true;
          const data = node.updateQueue?.memoCache?.data;
          if (Array.isArray(data)) scanSlot(data, 0, new Set());
        }
      } catch {
        return { ok: false, reason: 'unsupported' };
      }
      if (stack.length) return { ok: false, reason: 'scan-limit' };
      if (targetBusy) return { ok: false, reason: 'busy' };
      if (badShape || !matches.length) return { ok: false, reason: 'unsupported' };
      if (matches.length > 1) return { ok: false, reason: 'ambiguous' };
      return !matches[0].enabled ? { ok: false, reason: 'disabled' } : { ok: true, onSelect: matches[0].onSelect };
    }

    _isManualCompactBusyForKey(keyOrTid) {
      const tid = this._keyToNormTid(keyOrTid);
      return Boolean(tid && (this._manualCompactAcquiring.has(tid) || this._manualCompactJobs.has(tid)));
    }

    _markRecentAutoCompactSubmit(keyOrTid) {
      const tid = this._keyToNormTid(keyOrTid);
      if (!tid) return;
      this._recentAutoCompactSubmit.set(tid, Date.now());
      while (this._recentAutoCompactSubmit.size > 16) this._recentAutoCompactSubmit.delete(this._recentAutoCompactSubmit.keys().next().value);
    }

    _isInRecentAutoCompactWindow(tid) {
      const ts = tid && this._recentAutoCompactSubmit.get(tid);
      if (!ts) return false;
      if (Date.now() - ts < 8000) return true;
      this._recentAutoCompactSubmit.delete(tid);
      return false;
    }

    _isViewingThread(tid) {
      if (!tid || this.destroyed) return false;
      const live = this.captureManualCompactIdentity();
      return !live.conflict && !live.isNewChat && this._normThreadId(live.threadId) === tid;
    }

    _notifyIfViewing(tid, payload) {
      if (!this.destroyed && (!tid || this._isViewingThread(tid))) this.onNotify?.(payload);
    }

    getManualCompactUiState(threadId = '') {
      const tid = threadId ? this._keyToNormTid(threadId) : this._normThreadId(this.captureManualCompactIdentity().threadId);
      if (!tid) return { threadId: '', status: 'idle', label: '立即压缩', busy: false };
      const job = this._manualCompactJobs.get(tid);
      if (job?.slow) return { threadId: tid, status: 'waiting', label: '仍在压缩中…', busy: true };
      if (this._manualCompactAcquiring.has(tid) || job) return { threadId: tid, status: 'running', label: '压缩中…', busy: true };
      const f = this._manualCompactFlash.get(tid);
      return f && f.until > Date.now() ? { threadId: tid, status: f.status, label: f.label, busy: false } : { threadId: tid, status: 'idle', label: '立即压缩', busy: false };
    }

    _emitManualCompactState() {
      if (this.destroyed) return;
      const st = this.getManualCompactUiState();
      this.onManualCompactStateChange?.(st);
      if (this.ctxMenuEl && !this.ctxMenuEl.hidden && !this._ctxSnap?.isSide) {
        const lbl = this.ctxMenuEl.querySelector('button[data-cma="compact"] .pcm-rl > span');
        if (lbl) lbl.textContent = st.busy ? st.label : '立即压缩';
      }
    }

    _flashManualCompact(tid, status, label, ms = 2200) {
      if (!tid || this.destroyed) return;
      const prev = this._manualCompactFlash.get(tid);
      if (prev?.timer) clearTimeout(prev.timer);
      const entry = { status, label, until: Date.now() + ms, timer: 0 };
      entry.timer = setTimeout(() => {
        if (this._manualCompactFlash.get(tid) === entry) {
          this._manualCompactFlash.delete(tid);
          this._emitManualCompactState();
        }
      }, ms);
      this._manualCompactFlash.set(tid, entry);
    }

    _settleManualCompact(tid, outcome, sig = null) {
      const job = this._manualCompactJobs.get(tid);
      if (!job || job.settled) return false;
      job.settled = true;
      clearTimeout(job.timer);
      clearTimeout(job.slowTimer);
      this._manualCompactJobs.delete(tid);
      this._manualCompactAcquiring.delete(tid);
      if (outcome !== 'destroy') {
        this._manualCompactSuppressedTurn.set(tid, {
          turnId: sig?.turnId || '',
          completedAt: Number(sig?.completedAt || 0),
          compactAt: Number(sig?.compactAt || 0),
          settledAt: Date.now()
        });
        while (this._manualCompactSuppressedTurn.size > 16) this._manualCompactSuppressedTurn.delete(this._manualCompactSuppressedTurn.keys().next().value);
      }
      try { job.releaseLock?.(); } catch {}
      if (outcome === 'destroy' || this.destroyed) return true;
      const meta = {
        completed: ['completed', '压缩完成', 2200, 'compress', 'ok', '压缩完成'],
        failed: ['failed', '压缩失败 · 重试', 2600, 'alert', 'warn', '压缩失败，请重试'],
        stopped: ['stopped', '已中断 · 重试', 2600, 'alert', 'warn', '压缩已中断，可重试'],
        timeout: ['timeout', '状态待确认', 3000, 'alert', 'warn', '暂时无法确认压缩结果，请先查看对话状态'],
        'invoke-error': ['failed', '触发失败 · 重试', 2400, 'alert', 'warn', '触发压缩失败，请重试']
      }[outcome];
      if (meta) {
        this._flashManualCompact(tid, meta[0], meta[1], meta[2]);
        this._notifyIfViewing(tid, { icon: meta[3], tone: meta[4], text: meta[5] });
      }
      this._emitManualCompactState();
      return true;
    }

    _releaseAllManualCompactJobs() {
      for (const tid of [...this._manualCompactJobs.keys()]) this._settleManualCompact(tid, 'destroy');
      this._manualCompactJobs.clear();
      this._manualCompactAcquiring.clear();
      for (const f of this._manualCompactFlash.values()) clearTimeout(f?.timer);
      this._manualCompactFlash.clear();
    }

    reconcileManualCompactTelemetry(tel, uiKey = '') {
      if (!tel || !this._manualCompactJobs.size) return false;
      const uiTid = this._keyToNormTid(uiKey);
      let matchedUi = false;
      for (const [tid, job] of [...this._manualCompactJobs]) {
        if (!job || job.settled) continue;
        const sig = this._cloneCompactSignal(this._resolveCompactTelemetry(tel, tid)?.compactSignal);
        if (!sig) continue;
        const b = job.baseSig || {};
        if (b.turnId && sig.turnId && sig.turnId === b.turnId) continue;
        if (sig.startedAt > 0 && (sig.startedAt < job.requestedAt || (b.startedAt > 0 && sig.startedAt < b.startedAt))) continue;
        const newTurn = Boolean(sig.turnId && sig.turnId !== b.turnId);
        const afterStart = ts => sig.startedAt === 0 || ts >= sig.startedAt;
        const done = kind => { this._settleManualCompact(tid, kind, sig); if (tid === uiTid) matchedUi = true; };
        if (sig.failedAt >= job.requestedAt && (newTurn || sig.failedAt > (b.failedAt || 0)) && afterStart(sig.failedAt)) { done('failed'); continue; }
        if (sig.stoppedAt >= job.requestedAt && (newTurn || sig.stoppedAt > (b.stoppedAt || 0)) && afterStart(sig.stoppedAt)) { done('stopped'); continue; }
        if (sig.compactAt >= job.requestedAt && sig.completedAt >= job.requestedAt && !sig.failedAt && !sig.stoppedAt &&
            (newTurn || (sig.compactAt > (b.compactAt || 0) && sig.completedAt > (b.completedAt || 0))) &&
            afterStart(sig.compactAt) && afterStart(sig.completedAt)) {
          done('completed');
        }
      }
      return matchedUi;
    }

    _shouldSuppressPostTurnForManualCompact(uiKey, tel, matchedThisTick = false) {
      if (matchedThisTick) return true;
      const tid = this._keyToNormTid(uiKey);
      if (!tid) return false;
      if (this._manualCompactAcquiring.has(tid) || this._manualCompactJobs.has(tid)) return true;
      const sup = this._manualCompactSuppressedTurn.get(tid);
      if (!sup) return false;
      const sig = this._cloneCompactSignal(this._resolveCompactTelemetry(tel, tid)?.compactSignal);
      if (sig) {
        if ((sup.turnId && sig.turnId === sup.turnId) ||
            (sup.completedAt > 0 && sig.completedAt === sup.completedAt && sup.compactAt > 0 && sig.compactAt === sup.compactAt)) return true;
        if ((sup.turnId && sig.turnId && sig.turnId !== sup.turnId) || sig.startedAt > sup.settledAt) {
          this._manualCompactSuppressedTurn.delete(tid);
          return false;
        }
      }
      if (Date.now() - sup.settledAt < 2500) return true;
      this._manualCompactSuppressedTurn.delete(tid);
      return false;
    }

    async _withManualCompactLock(tid, fn) {
      if (typeof navigator?.locks?.request !== 'function') return { unsupported: true };
      let res = { acquired: false };
      await navigator.locks.request(`codex-pulse:manual-compact:${tid}`, { ifAvailable: true }, async lock => {
        if (lock) res = await fn();
      });
      return res;
    }

    triggerManualCompact({ captured = null } = {}) {
      if (this.destroyed) return Promise.resolve({ ok: false, reason: 'destroyed' });
      const fail = (reason, text, icon = 'alert', tone = 'warn') => {
        if (text) this.onNotify?.({ icon, tone, text });
        return Promise.resolve({ ok: false, reason });
      };
      const checkSafety = (cap, checkLockFocus = false) => {
        if (this.destroyed) return { ok: false, reason: 'destroyed', msg: '' };
        if (checkLockFocus && (document.hidden || (typeof document.hasFocus === 'function' && !document.hasFocus()))) {
          return { ok: false, reason: 'unfocused', msg: '窗口已失去焦点，已取消压缩' };
        }
        if (this._isComposing) return { ok: false, reason: 'composing', msg: '正在输入法组字，请先完成输入后再压缩' };
        if (this._pendingPaste) return { ok: false, reason: 'pending-paste', msg: '正在粘贴内容，请稍后再压缩' };
        const ed = this.findVisibleComposerEditor();
        if (!ed || !this.isEditorVisible(ed)) return { ok: false, reason: 'no-editor', msg: '主输入框当前不可用，暂无法执行压缩' };
        const live = this.captureManualCompactIdentity(ed);
        if (live.conflict) {
          return {
            ok: false, reason: 'identity-conflict',
            msg: live.reason === 'sidebar-fiber-mismatch' ? '侧栏选中会话与输入框绑定不一致，已取消压缩'
              : live.reason === 'sidebar-ambiguous' ? '侧栏会话选中状态不明确，已取消压缩'
              : '当前会话身份存在冲突，已取消压缩'
          };
        }
        if (live.isNewChat) return { ok: false, reason: 'new-chat', msg: '当前为新对话，无需压缩' };
        const tidNorm = this._normThreadId(live.threadId);
        if (!tidNorm) return { ok: false, reason: 'no-thread', msg: '未识别到当前会话，暂无法执行压缩' };
        if (cap) {
          if (cap.conflict) return { ok: false, reason: 'identity-conflict', msg: '打开入口时会话状态冲突，已取消压缩' };
          if (cap.isNewChat) return { ok: false, reason: 'new-chat', msg: '当前为新对话，无需压缩' };
          const capNorm = this._normThreadId(cap.threadId);
          if (capNorm && capNorm !== tidNorm) return { ok: false, reason: 'session-switched', msg: '当前会话已切换，已取消压缩' };
          if (!capNorm) return { ok: false, reason: 'session-switched', msg: '打开入口时未识别有效会话，请重新打开后再试' };
        }
        if (this._pendingSubmit?.kind === 'auto-compact') return { ok: false, reason: 'auto-compact-pending', msg: '自动压缩已启动，请勿重复触发' };
        if (this._isInRecentAutoCompactWindow(tidNorm)) return { ok: false, reason: 'auto-compact-recent', msg: '自动压缩刚已提交，请稍候' };
        if (this._autoSendTimer || this._pendingSubmit || this._queueConfirmTimer) return { ok: false, reason: 'queue-sending', msg: '待发队列或自动发送已启动，请稍后再压缩' };
        const tel = this.getTelemetry?.();
        const telSrc = this._resolveCompactTelemetry(tel, tidNorm);
        if (!telSrc) return { ok: false, reason: 'telemetry-mismatch', msg: '会话正在切换，请稍后重试' };
        const telBusy = this._isTelemetryThreadBusy(tel, tidNorm, telSrc);
        if (telBusy.busy) return { ok: false, reason: 'busy', msg: telBusy.waiting ? '当前会话正在等待确认，请先处理后再压缩' : '当前会话正在执行中，请等本轮完成后再压缩' };
        if (typeof navigator?.locks?.request !== 'function') return { ok: false, reason: 'lock-unsupported', msg: '当前环境不支持跨窗互斥锁，暂无法执行一键压缩' };
        const native = this._resolveNativeCompactEntry(tidNorm);
        if (!native.ok) {
          return {
            ok: false, reason: native.reason,
            msg: native.reason === 'busy' ? '当前会话正在生成回复，请等完成后再压缩'
              : native.reason === 'disabled' ? '当前会话暂不可压缩'
              : native.reason === 'ambiguous' ? '检测到多个候选压缩入口，为保安全未执行'
              : '当前版本暂不支持一键压缩，可使用 Alt+K 填入 /compact'
          };
        }
        return { ok: true, threadId: live.threadId, tidNorm, telSrc, native };
      };

      const pre = checkSafety(captured, false);
      if (!pre.ok) return fail(pre.reason, pre.msg);
      const { tidNorm } = pre;
      if (this._manualCompactAcquiring.has(tidNorm) || this._manualCompactJobs.has(tidNorm)) {
        return fail('in-progress', '当前会话正在压缩中，请勿重复触发', 'compress', 'info');
      }
      this._manualCompactAcquiring.add(tidNorm);
      this._emitManualCompactState();

      return new Promise(resolveStart => {
        let settledStart = false;
        const finish = res => { if (!settledStart) { settledStart = true; resolveStart(res); } };
        void this._withManualCompactLock(tidNorm, async () => {
          if (this.destroyed) { this._manualCompactAcquiring.delete(tidNorm); finish({ ok: false, reason: 'destroyed' }); return { acquired: true }; }
          if (this._manualCompactJobs.has(tidNorm)) {
            this._manualCompactAcquiring.delete(tidNorm);
            this._notifyIfViewing(tidNorm, { icon: 'compress', tone: 'info', text: '当前会话正在压缩中，请勿重复触发' });
            finish({ ok: false, reason: 'in-progress' });
            return { acquired: true };
          }
          const inLock = checkSafety({ threadId: pre.threadId, isNewChat: false, conflict: false }, true);
          if (!inLock.ok) {
            this._manualCompactAcquiring.delete(tidNorm);
            this._emitManualCompactState();
            if (inLock.msg && inLock.reason !== 'destroyed') this.onNotify?.({ icon: 'alert', tone: 'warn', text: inLock.msg });
            finish({ ok: false, reason: inLock.reason });
            return { acquired: true };
          }
          if (this._autoCompactTimer && this._keyToNormTid(this._autoCompactThread) === tidNorm) this.cancelAutoCompact(true);
          clearTimeout(this._manualCompactFlash.get(tidNorm)?.timer);
          this._manualCompactFlash.delete(tidNorm);

          let releaseLock = null;
          const holdPromise = new Promise(r => { releaseLock = r; });
          const job = {
            threadId: inLock.threadId,
            tidNorm,
            requestedAt: Date.now(),
            baseSig: this._cloneCompactSignal(inLock.telSrc.compactSignal),
            timer: 0,
            releaseLock,
            settled: false
          };
          const pending = () => !this.destroyed && this._manualCompactJobs.get(tidNorm) === job && !job.settled;
          // A slow request still owns the cross-window lock. Only abandon it
          // after a prolonged loss of telemetry, never on a running turn.
          job.slowTimer = setTimeout(() => {
            if (!pending()) return;
            job.slow = true;
            this._emitManualCompactState();
            this._notifyIfViewing(tidNorm, { icon: 'compress', tone: 'info', text: '仍在压缩中，请稍候，无需重复操作' });
          }, this._manualCompactSlowMs);
          const checkReceipt = () => {
            if (!pending()) return;
            const tel = this.getTelemetry?.();
            this.reconcileManualCompactTelemetry(tel, this.resolveSessionKey('', tel));
            if (!pending()) return;
            const src = this._resolveCompactTelemetry(tel, tidNorm);
            if (src?.compactSignal?.startedAt >= job.requestedAt && this._isTelemetryThreadBusy(tel, tidNorm, src).busy) {
              job.timer = setTimeout(checkReceipt, this._manualCompactSlowMs);
              return;
            }
            this._settleManualCompact(tidNorm, 'timeout');
          };
          job.timer = setTimeout(checkReceipt, this._manualCompactTimeoutMs);
          this._manualCompactJobs.set(tidNorm, job);
          this._manualCompactAcquiring.delete(tidNorm);
          this._emitManualCompactState();

          let ret;
          try {
            ret = inLock.native.onSelect();
          } catch {
            this._settleManualCompact(tidNorm, 'invoke-error');
            finish({ ok: false, reason: 'invoke-error' });
            return { acquired: true };
          }
          if (ret && typeof ret.then === 'function') {
            ret.then(null, () => {
              if (!this.destroyed && this._manualCompactJobs.get(tidNorm) === job && !job.settled) this._settleManualCompact(tidNorm, 'invoke-error');
            });
          }
          if (!job.settled) {
            this.onTriggerSlash?.('compact');
            this._notifyIfViewing(tidNorm, { icon: 'compress', tone: 'info', text: '已发起压缩，正在精简上下文…' });
          }
          finish({ ok: true, status: 'requested', threadId: inLock.threadId });
          await holdPromise;
          return { acquired: true };
        }).then(res => {
          this._manualCompactAcquiring.delete(tidNorm);
          if (settledStart) return;
          this._emitManualCompactState();
          if (res?.unsupported) {
            this._notifyIfViewing(tidNorm, { icon: 'alert', tone: 'warn', text: '当前环境不支持跨窗互斥锁，暂无法执行一键压缩' });
            finish({ ok: false, reason: 'lock-unsupported' });
          } else if (res?.acquired === false) {
            this._notifyIfViewing(tidNorm, { icon: 'compress', tone: 'info', text: '当前会话正在另一窗口压缩中，请勿重复触发' });
            finish({ ok: false, reason: 'locked' });
          } else {
            finish({ ok: false, reason: 'aborted' });
          }
        }, () => {
          this._manualCompactAcquiring.delete(tidNorm);
          this._emitManualCompactState();
          finish({ ok: false, reason: 'lock-error' });
        });
      });
    }

    setEditorText(ed, text, { suppressDraftCapture = false } = {}) {
      if (!ed) return false;
      this.cancelDraftRestore();
      this._suppressGrill = true;
      setTimeout(() => { this._suppressGrill = false; }, 0);
      const norm = String(text ?? '').replace(/\r\n?/g, '\n');
      const write = () => {
        try { ed.focus({ preventScroll: true }); } catch { try { ed.focus(); } catch {} }
        if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
          const proto = ed.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          if (setter) setter.call(ed, norm);
          else ed.value = norm;
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: norm }));
          return true;
        }
        const selectEdContents = () => {
          const sel = window.getSelection?.();
          if (!sel) return false;
          const r = document.createRange();
          r.selectNodeContents(ed);
          sel.removeAllRanges();
          sel.addRange(r);
          return true;
        };
        if (!norm) {
          try {
            if (selectEdContents()) document.execCommand?.('delete', false, null);
            if (!this.getEditorText(ed).trim()) return true;
          } catch {}
          ed.textContent = '';
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward', data: '' }));
          return true;
        }
        try {
          if (selectEdContents()) {
            const ok = document.execCommand?.('insertText', false, norm);
            if (ok && this.getEditorText(ed) === norm) return true;
          }
        } catch {}
        ed.textContent = norm;
        ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: norm }));
        return true;
      };
      return suppressDraftCapture ? this.runWithDraftInputSuppressed(write) : write();
    }

    insertIntoTargetEditor(ed, text, suppressDraft = false) {
      if (!ed || !ed.isConnected || !text) return null;
      const norm = String(text ?? '').replace(/\r\n?/g, '\n');
      const isQuoteIns = /^>(?:[ \t\u00a0]|$)/.test(norm);
      const write = () => {
        try { ed.focus({ preventScroll: true }); } catch { try { ed.focus(); } catch {} }
        if (ed.tagName === 'TEXTAREA') {
          ed.value = norm + (ed.value || '');
          ed.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          const before = this.getEditorText(ed);
          let payload = norm;
          const sel = window.getSelection?.();
          // Focusing an already active editor does not move a selection from the transcript.
          if (isQuoteIns && sel) {
            const r = document.createRange();
            r.selectNodeContents(ed);
            r.collapse(false);
            sel.removeAllRanges();
            sel.addRange(r);
          }
          if (isQuoteIns && before.trim()) {
            // Complete a previous quote's separator, but never pad normal body text twice.
            if (!before.endsWith('\n') || /(?:^|\n)>[^\n]*\n$/.test(before)) payload = '\n' + norm;
          }
          try { document.execCommand?.('insertText', false, payload); } catch {}
          // Never double-insert if execCommand already mutated the editor, and never directly mutate real PM DOM for quotes
          if (payload && this.getEditorText(ed) === before) {
            if (!isQuoteIns) {
              ed.textContent = payload + before;
              ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: payload }));
            } else {
              this.onNotify?.({ icon: 'alert', tone: 'warn', text: '未能安全插入引用，请重试或手动粘贴' });
              return null;
            }
          }
        }
        return ed;
      };
      const res = suppressDraft ? this.runWithDraftInputSuppressed(write) : write();
      if (res) {
        if (isQuoteIns) this.syncQuoteCapsules();
        this.scheduleQuoteSync();
      }
      return res;
    }

    insertIntoComposer(text) {
      this.cancelDraftRestore();
      return this.insertIntoTargetEditor(this.findVisibleComposerEditor(), text, false);
    }

    submitComposer(expectedEd = null) {
      if (this.destroyed) return false;
      const ed = expectedEd || this.findVisibleComposerEditor();
      if (!ed || !ed.isConnected || !this.isEditorVisible(ed)) return false;
      const comp = ed.closest('[data-pulse-composer="true"]') || document.querySelector('[data-pulse-composer="true"]');
      if (!comp || !comp.contains(ed)) return false;
      const isSendBtn = b => {
        if (!b || b.closest('#pulse-inline-optics, #pulse-composer-gitbar')) return false;
        const meta = `${b.getAttribute('aria-label') || ''} ${b.getAttribute('data-testid') || ''} ${b.title || ''}`.toLowerCase();
        if (/stop|cancel|abort|停止|取消|中止|语音|录音|mic|attach|upload|附件|上传/.test(meta)) return false;
        const type = (b.getAttribute('type') || '').toLowerCase();
        return type === 'submit' || /\bsend\b|\bsubmit\b|发送|提交/.test(meta);
      };
      const candidates = Array.from(comp.querySelectorAll('button')).filter(isSendBtn);
      if (!candidates.length) return false;
      const visible = candidates.filter(b => {
        if (!b.isConnected) return false;
        const r = b.getBoundingClientRect();
        if (r.width < 16 || r.height < 16) return false;
        try {
          const cs = getComputedStyle(b);
          if (cs.display === 'none' || cs.visibility === 'hidden') return false;
        } catch {}
        return true;
      });
      const targetBtn = visible.length === 1 ? visible[0] : null;
      if (!targetBtn || targetBtn.disabled || targetBtn.getAttribute('aria-disabled') === 'true') return false;
      targetBtn.click();
      return true;
    }

    getPaletteCatalog() {
      const tel = this.getTelemetry?.() || {};
      const curProj = String(tel.git?.folderName || tel.session?.folderName || '').trim().toLowerCase();
      const custom = (this.getPrompts?.() || []).map((p, idx) => {
        const proj = String(p.project || '').trim();
        const isCurrentProject = Boolean(proj && curProj && proj.toLowerCase() === curProj);
        return {
          id: p.id, icon: p.icon || 'sparkles', label: p.label, text: p.text, slash: p.slash || '',
          project: proj, isCurrentProject, _idx: idx, kind: 'prompt'
        };
      });
      custom.sort((a, b) => (Number(b.isCurrentProject) - Number(a.isCurrentProject)) || (a._idx - b._idx));
      const extras = [{ id: '_grill_me', icon: 'compass', label: '需求追问 (/g)', text: GRILL_MODES[1].text, slash: 'grill-me', project: '', isCurrentProject: false, kind: 'prompt', noAutoSend: true }];
      if (!custom.some(p => p.text === '__HANDOVER__')) {
        extras.push({ id: '_handover', icon: 'clipboard', label: '提炼并复制交接摘要', text: '__HANDOVER__', slash: '', project: '', isCurrentProject: false, kind: 'action' });
      }
      if (!custom.some(p => p.text.trim() === '/compact')) {
        extras.push({ id: '_compact', icon: 'compress', label: '精简上下文 (/compact)', text: '/compact', slash: 'compact', project: '', isCurrentProject: false, kind: 'action' });
      }
      extras.push({ id: '_export_md', icon: 'download', label: '导出当前对话 Markdown', text: '__EXPORT_MD__', slash: '', project: '', isCurrentProject: false, kind: 'action' });
      return [...custom, ...extras];
    }

    invalidateHistorySearch({ clearHits = true } = {}) {
      clearTimeout(this._searchTimer);
      this._searchTimer = 0;
      this._searchSeq += 1;
      this._activeSearchReqId = '';
      if (clearHits) this.historyHits = [];
      this.historyMeta = { scannedCount: 0, elapsedMs: 0, loading: false, notice: '' };
      this.paletteIdx = 0;
    }

    openQuickPalette({ trigger = 'hotkey', query = '', editor = null, mode = 'prompts', sideScope = null } = {}) {
      if (!this.paletteEl) return;
      const resolvedSide = sideScope || (editor ? this.getSideChatScope(editor) : null);
      this.onMenuOpen?.('palette');
      this.onTactile?.('tap');
      this.invalidateHistorySearch({ clearHits: true });
      this._palComposing = false;
      this.paletteOpen = true;
      this.paletteSideScope = resolvedSide || null;
      this.paletteSideScopeKey = resolvedSide ? this.getSideScopeKey(resolvedSide) : '';
      this.paletteMode = (!resolvedSide && mode === 'history') ? 'history' : 'prompts';
      this.paletteTrigger = trigger;
      this.paletteQuery = String(query || '');
      this.paletteIdx = 0;
      this.paletteTargetEd = resolvedSide ? (editor && this.getSideChatScope(editor) === resolvedSide ? editor : this.findSideEditorInScope(resolvedSide)) : (editor || this.findVisibleComposerEditor());
      this.paletteSessionKey = this.resolveSessionKey();
      this._paletteSelSnap = this.paletteTargetEd ? { ...this._snapBodySel(this.paletteTargetEd), ed: this.paletteTargetEd, key: resolvedSide ? this.paletteSideScopeKey : this.paletteSessionKey } : null;
      if (!this._paletteSelSnap?.anchorNode) this._paletteSelSnap = null;
      this.paletteSearch.value = this.paletteQuery;
      this.paletteEl.hidden = false;
      this.syncPaletteModeUi();
      if (this.paletteMode === 'history') {
        this.renderHistoryList();
        if (this.paletteQuery.trim()) this.scheduleHistorySearch(true);
      } else {
        this.renderQuickPaletteList();
      }
      this.positionQuickPalette();
      cancelAnimationFrame(this._paletteFocusFrame);
      if (trigger === 'hotkey') {
        this._paletteFocusFrame = requestAnimationFrame(() => {
          if (!this.destroyed && this.paletteOpen) { this.paletteSearch.focus(); this.paletteSearch.select(); }
        });
      }
    }

    openHistorySearch(query = '') {
      if (this.paletteSideScope || this.getSideChatScope?.(document.activeElement)) return;
      this.openQuickPalette({ trigger: 'hotkey', query, mode: 'history' });
    }

    setPaletteMode(mode) {
      if (this.paletteSideScope) return;
      const next = mode === 'history' ? 'history' : 'prompts';
      if (this.paletteMode === next) return;
      this.invalidateHistorySearch({ clearHits: true });
      this.paletteMode = next;
      this.paletteIdx = 0;
      this.syncPaletteModeUi();
      if (next === 'history') {
        this.renderHistoryList();
        if (this.paletteQuery.trim()) this.scheduleHistorySearch(true);
      } else {
        this.renderQuickPaletteList();
      }
      this.paletteSearch?.focus();
    }

    syncPaletteModeUi() {
      if (!this.paletteEl) return;
      this.paletteEl.querySelectorAll('[data-pqp-mode]').forEach(b => {
        b.setAttribute('aria-selected', String(b.dataset.pqpMode === this.paletteMode));
      });
      const histTab = this.paletteEl.querySelector('[data-pqp-mode="history"]');
      if (histTab) histTab.hidden = Boolean(this.paletteSideScope);
      if (this.paletteSearch) {
        this.paletteSearch.placeholder = this.paletteSideScope
          ? '侧聊快捷提示词（仅填入当前侧聊输入框）…'
          : (this.paletteMode === 'history'
            ? '纯内存跨会话检索关键词（如：报错、接口、路径）…'
            : '筛选快捷提示词或动作（支持 {{branch}} / {{changed_files}}）…');
      }
      this.syncPaletteFootHint();
    }

    syncPaletteFootHint() {
      if (!this.paletteFoot) return;
      const curItem = this.paletteMode === 'prompts' ? this.paletteItems?.[this.paletteIdx] : null;
      const action = curItem?.text === '__HANDOVER__' ? '复制摘要' : curItem?.text === '__EXPORT_MD__' ? '导出' : '';
      const send = Boolean(curItem && this.promptDirectSend && !curItem.noAutoSend && curItem.text !== '__EXPORT_MD__');
      if (this.paletteMode === 'history') {
        this.paletteFoot.innerHTML = `<span><kbd>Tab</kbd>切提示词</span><span><kbd>Enter</kbd>插入摘录</span><span><kbd>Shift+Enter</kbd>复制</span><span><kbd>Esc</kbd>关闭</span>`;
      } else if (this.paletteSideScope) {
        this.paletteFoot.innerHTML = `<span><kbd>↑↓</kbd>选择</span><span><kbd>Enter</kbd>填入侧聊</span><span><kbd>Esc</kbd>关闭</span>`;
      } else {
        const hint = send
          ? `<span><kbd>Enter</kbd>${action || '填入'}</span><span><kbd>Shift+Enter</kbd>发送</span>`
          : `<span><kbd>Enter</kbd> / <kbd>Shift+Enter</kbd>${action || '仅填入'}</span>`;
        this.paletteFoot.innerHTML = `<span><kbd>Tab</kbd>搜历史</span>${hint}<span><kbd>Esc</kbd>关闭</span>`;
      }
    }

    scheduleHistorySearch(immediate = false) {
      this.invalidateHistorySearch({ clearHits: true });
      const q = this.paletteQuery.trim();
      if (!q) {
        this.renderHistoryList();
        return;
      }
      this.historyMeta.loading = true;
      this.historyMeta.notice = '';
      this.renderHistoryList();
      const fire = () => {
        this._searchTimer = 0;
        if (this.destroyed || !this.paletteOpen || this.paletteMode !== 'history') return;
        const curQ = this.paletteQuery.trim();
        if (!curQ || curQ !== q) return;
        const reqId = `sr_${++this._searchSeq}_${Date.now()}`;
        this._activeSearchReqId = reqId;
        if (typeof this.onSearchSessions === 'function') {
          this.onSearchSessions(reqId, curQ);
        } else {
          this.receiveSearchResult({ reqId, query: curQ, items: [], scannedCount: 0, elapsedMs: 0 });
        }
      };
      if (immediate) fire();
      else this._searchTimer = setTimeout(fire, 180);
    }

    receiveSearchResult(res) {
      if (
        this.destroyed ||
        !res ||
        !this.paletteOpen ||
        this.paletteMode !== 'history' ||
        !this._activeSearchReqId ||
        !res.reqId ||
        res.reqId !== this._activeSearchReqId
      ) return;
      this.historyHits = Array.isArray(res.items) ? res.items : [];
      this.historyMeta = {
        scannedCount: Number(res.scannedCount) || 0,
        totalCandidates: Number(res.totalCandidates) || Number(res.scannedCount) || 0,
        truncated: Boolean(res.truncated),
        budgetHit: Boolean(res.budgetHit),
        cappedByFiles: Boolean(res.cappedByFiles),
        elapsedMs: Number(res.elapsedMs) || 0,
        loading: false,
        notice: ''
      };
      this.paletteIdx = 0;
      this.renderHistoryList();
    }

    renderHistoryList() {
      if (!this.paletteList) return;
      const q = this.paletteQuery.trim();
      if (!q) {
        this.paletteList.innerHTML = `<div class="pqp-empty">输入关键词即刻检索本地已发现会话标题与正文（纯内存按需扫描，受耗时预算保护，不落盘不留痕）</div>`;
        this.positionQuickPalette();
        return;
      }
      if (this.historyMeta.loading) {
        this.paletteList.innerHTML = `<div class="pqp-empty">正在纯内存检索「${esc(q)}」…</div>`;
        this.positionQuickPalette();
        return;
      }
      if (!this.historyHits.length) {
        const sc = this.historyMeta.scannedCount || 0;
        const tot = this.historyMeta.totalCandidates || sc;
        const capHint = this.historyMeta.budgetHit ? '（已达耗时上限）' : (this.historyMeta.cappedByFiles ? '（已达单次扫描上限）' : '');
        this.paletteList.innerHTML = `<div class="pqp-empty">未在已扫描 ${sc}${tot > sc ? `/${tot}` : ''} 个会话中命中「${esc(q)}」${capHint}</div>`;
        this.positionQuickPalette();
        return;
      }
      const roleLabel = r => r === 'user' ? '提问' : r === 'assistant' ? '回复' : r === 'error' ? '异常' : '标题';
      const fmtRel = ts => {
        if (!ts) return '';
        const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
        if (diffMin < 60) return `${diffMin}m前`;
        const diffH = Math.round(diffMin / 60);
        if (diffH < 48) return `${diffH}h前`;
        return `${Math.round(diffH / 24)}d前`;
      };
      const highlight = str => {
        const safe = esc(str);
        const toks = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 4);
        if (!toks.length) return safe;
        const re = new RegExp(`(${toks.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
        return safe.replace(re, '<mark>$1</mark>');
      };
      const sc = this.historyMeta.scannedCount;
      const tot = this.historyMeta.totalCandidates || sc;
      const scopeNote = this.historyMeta.budgetHit
        ? ' · 达耗时上限'
        : (this.historyMeta.cappedByFiles
          ? ' · 已达单次上限'
          : (this.historyMeta.truncated ? ' · 结果已截断' : ''));
      this.paletteList.innerHTML = `
        <div class="pqp-hmeta">命中 ${this.historyHits.length} 条 · 扫描 ${sc}${tot > sc ? `/${tot}` : ''} 会话${scopeNote} · ${this.historyMeta.elapsedMs}ms</div>
        ${this.historyHits.map((h, i) => `
          <button type="button" class="pqp-item pqp-hitem" role="option" data-pqp-idx="${i}" aria-selected="${i === this.paletteIdx}">
            <span class="pqp-main">
              <span class="pqp-htop">
                <em class="pqp-role" data-role="${esc(h.role || 'title')}">${roleLabel(h.role)}</em>
                <b>${esc((h.title || 'Codex 会话').slice(0, 32))}</b>
                ${h.folderName ? `<code class="pqp-tag">${esc(h.folderName)}</code>` : ''}
                <i class="pqp-time">${fmtRel(h.updatedAt)}</i>
              </span>
              <small class="pqp-hsnip">${highlight(h.snippet || '')}</small>
            </span>
          </button>`).join('')}
      `;
      this.positionQuickPalette();
    }

    async executeHistoryHit(hit, { copyOnly = false } = {}) {
      if (!hit || this.historyMeta.loading || this._palComposing) return;
      if (this.paletteSideScope || this.paletteSessionKey !== this.resolveSessionKey() || this.paletteTargetEd !== this.findVisibleComposerEditor()) {
        this.closeQuickPalette();
        return;
      }
      const head = hit.folderName ? `${hit.folderName} / ${hit.title || '历史会话'}` : (hit.title || '历史会话');
      const block = `> [历史摘录 · ${head}]\n> ${String(hit.snippet || '').trim()}\n\n`;
      this.closeQuickPalette();
      if (copyOnly) {
        const result = await this.writeClipboardText(block);
        if (!this.destroyed) this.onNotify?.(result.ok
          ? { icon: 'check', tone: 'ok', text: '已复制历史会话摘录' }
          : { icon: 'alert', tone: 'warn', text: '无法写入剪贴板' });
        return;
      }
      this.insertIntoComposer(block);
      this.onNotify?.({ icon: 'search', tone: 'ok', text: '已插入历史会话摘录' });
    }

    closeQuickPalette() {
      if (!this.paletteEl) return;
      cancelAnimationFrame(this._paletteFocusFrame);
      this.invalidateHistorySearch({ clearHits: true });
      this._palComposing = false;
      this.paletteOpen = false;
      this.paletteEl.hidden = true;
      this.paletteQuery = '';
      this.paletteTargetEd = null;
      this.paletteSideScope = null;
      this.paletteSideScopeKey = '';
      this._paletteSelSnap = null;
      this.paletteSearch.value = '';
      this.paletteList.replaceChildren();
      this.shadow?.host?.removeAttribute('data-palette-over-pets');
    }

    positionQuickPalette() {
      if (!this.paletteEl || !this.paletteOpen) return;
      const comp = this.paletteSideScope && this.paletteTargetEd
        ? (this.paletteTargetEd.closest('[data-pulse-secondary-composer="1"]') || this.paletteTargetEd)
        : document.querySelector('[data-pulse-composer="true"]');
      const cr = comp?.getBoundingClientRect();
      const pw = Math.min(440, window.innerWidth - 24);
      this.paletteEl.style.width = pw + 'px';
      const ph = this.paletteEl.offsetHeight || 280;
      if (cr && cr.width > 160) {
        const left = Math.max(12, Math.min(window.innerWidth - pw - 12, Math.round(cr.left + (cr.width - pw) / 2)));
        const stageEl = this.shadow?.getElementById('pulse-pixel-stage');
        const petVisible = Boolean(stageEl && !stageEl.hidden);
        const petClear = petVisible
          ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cp-pet-clearance')) || 114) + 16
          : 14;
        const abovePetsTop = Math.round(cr.top - ph - petClear);
        if (abovePetsTop >= 98) {
          this.shadow?.host?.removeAttribute('data-palette-over-pets');
          this.paletteEl.style.left = left + 'px';
          this.paletteEl.style.top = abovePetsTop + 'px';
        } else {
          if (petVisible) this.shadow?.host?.setAttribute('data-palette-over-pets', 'true');
          this.paletteEl.style.left = left + 'px';
          this.paletteEl.style.top = Math.max(96, Math.round(cr.top - ph - 14)) + 'px';
        }
      } else {
        this.shadow?.host?.removeAttribute('data-palette-over-pets');
        this.paletteEl.style.left = Math.round((window.innerWidth - pw) / 2) + 'px';
        this.paletteEl.style.top = Math.max(96, Math.round(window.innerHeight * 0.24)) + 'px';
      }
    }

    renderQuickPaletteList() {
      const q = this.paletteQuery.trim().toLowerCase();
      const rawAll = this.getPaletteCatalog();
      const all = this.paletteSideScope ? rawAll.filter(it => it.kind === 'prompt' && it.text !== '__HANDOVER__' && it.text !== '__EXPORT_MD__' && it.text.trim() !== '/compact') : rawAll;
      const filtered = q
        ? all.filter(it => (it.label || '').toLowerCase().includes(q) || (it.text || '').toLowerCase().includes(q) || (it.slash || '').toLowerCase().includes(q))
        : all;
      this.paletteItems = filtered;
      if (this.paletteIdx >= filtered.length) this.paletteIdx = Math.max(0, filtered.length - 1);
      if (!filtered.length) {
        this.paletteList.innerHTML = `<div class="pqp-empty">没有匹配「${esc(this.paletteQuery)}」的提示词胶囊</div>`;
        this.positionQuickPalette();
        return;
      }
      this.paletteList.innerHTML = filtered.map((it, i) => {
        const sub = it.text === '__HANDOVER__' ? '自动提炼当前多轮对话交接摘要' : (it.text === '__EXPORT_MD__' ? '保存为本地 .md（含 ★ 书签标注）' : it.text.slice(0, 56));
        return `
          <button type="button" class="pqp-item${it.isCurrentProject ? ' is-proj-pin' : ''}" role="option" data-pqp-idx="${i}" aria-selected="${i === this.paletteIdx}">
            <span class="pqp-ic">${palIconSvg(it.icon)}</span>
            <span class="pqp-main"><b>${esc(it.label)}</b><small>${esc(sub)}</small></span>
            ${it.project ? `<code class="pqp-tag${it.isCurrentProject ? ' is-proj' : ''}">${esc(it.project)}</code>` : ''}
            ${it.slash ? `<code class="pqp-tag">/${esc(it.slash)}</code>` : ''}
          </button>`;
      }).join('');
      this.syncPaletteFootHint();
      this.positionQuickPalette();
    }

    movePaletteSelection(delta) {
      const len = this.paletteMode === 'history' ? this.historyHits.length : this.paletteItems.length;
      if (!len) return;
      this.paletteIdx = (this.paletteIdx + delta + len) % len;
      this.paletteList.querySelectorAll('.pqp-item').forEach((el, i) => {
        el.setAttribute('aria-selected', String(i === this.paletteIdx));
        if (i === this.paletteIdx) el.scrollIntoView({ block: 'nearest' });
      });
      this.syncPaletteFootHint();
    }

    isGrillPopoverOpen() {
      return Boolean(this.grillPopEl && !this.grillPopEl.hidden);
    }

    closeGrillPopover(restoreFocus = false) {
      if (!this.grillPopEl || this.grillPopEl.hidden) return;
      const st = this._grillPopState;
      const trig = this._quoteCapEls[st?.kind]?.querySelector('[data-grill-act="menu"]');
      this.grillPopEl.hidden = true;
      this._grillPopState = null;
      if (trig?.isConnected) trig.setAttribute('aria-expanded', 'false');
      if (restoreFocus && st && this._verifyGrillTarget(st)) st.ed.focus({ preventScroll: true });
      this.scheduleQuoteSync();
    }

    _charOffsetIn(root, node, off) {
      try { const r = document.createRange(); r.setStart(root, 0); r.setEnd(node, off); return r.toString().length; } catch { return 0; }
    }

    _charPointIn(root, target) {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let pos = 0, cur, last = null;
      while ((cur = tw.nextNode())) {
        const len = cur.nodeValue.length;
        if (pos + len >= target) return [cur, Math.max(0, target - pos)];
        pos += len; last = cur;
      }
      return last ? [last, last.nodeValue.length] : [root, 0];
    }

    _snapBodySel(ed) {
      const sel = window.getSelection?.();
      if (!sel || !sel.rangeCount || !ed.contains(sel.anchorNode) || !ed.contains(sel.focusNode)) return null;
      const p0 = ed.firstElementChild, p1 = ed.children[1] || null;
      const aInP0 = Boolean(p0 && p0.contains(sel.anchorNode));
      const fInP0 = Boolean(p0 && p0.contains(sel.focusNode));
      const aInP1 = Boolean(!aInP0 && p1 && p1.contains(sel.anchorNode));
      const fInP1 = Boolean(!fInP0 && p1 && p1.contains(sel.focusNode));
      return {
        inP0: aInP0 || fInP0, aInP0, fInP0, aInP1, fInP1,
        aChar: aInP0 ? this._charOffsetIn(p0, sel.anchorNode, sel.anchorOffset) : (aInP1 ? this._charOffsetIn(p1, sel.anchorNode, sel.anchorOffset) : 0),
        fChar: fInP0 ? this._charOffsetIn(p0, sel.focusNode, sel.focusOffset) : (fInP1 ? this._charOffsetIn(p1, sel.focusNode, sel.focusOffset) : 0),
        anchorNode: sel.anchorNode, anchorOffset: sel.anchorOffset,
        focusNode: sel.focusNode, focusOffset: sel.focusOffset
      };
    }

    _restoreBodySel(ed, snap, shiftMode = 0) {
      if (!snap || (snap.inP0 && shiftMode !== 1)) return false;
      const sel = window.getSelection?.();
      if (!sel) return false;
      const mapEl = shiftMode === 1 ? ed.children[1] : (shiftMode === -1 ? ed.children[0] : null);
      const useA = (shiftMode === 1 && snap.aInP0) || (shiftMode === -1 && snap.aInP1);
      const useF = (shiftMode === 1 && snap.fInP0) || (shiftMode === -1 && snap.fInP1);
      if ((useA || useF) && !mapEl) return false;
      const [an, ao] = useA ? this._charPointIn(mapEl, snap.aChar) : [snap.anchorNode, snap.anchorOffset];
      const [fn, fo] = useF ? this._charPointIn(mapEl, snap.fChar) : [snap.focusNode, snap.focusOffset];
      if (!an?.isConnected || !fn?.isConnected || !ed.contains(an) || !ed.contains(fn)) return false;
      try { sel.setBaseAndExtent(an, ao, fn, fo); return true; } catch { return false; }
    }

    _applyGrillEdit(ed, snap, shiftMode, text) {
      // The native edit can replace the first quote node. Carry its existing
      // fold across that edit only when the shifted position and text match.
      const first = this.parseQuoteBlocks(ed)[0];
      const restore = first?.bodyInSep
        ? { bodyInSep: true, startIdx: first.startIdx + shiftMode, sig: shortHash(first.rawQuote) }
        : null;
      const ok = shiftMode < 0 ? document.execCommand?.('delete', false)
        : document.execCommand?.('insertText', false, text);
      if (!ok) return false;

      // Focus may have moved to another editor or a quote dialog.
      const covered = this._foldedDraftEls(ed, this.parseQuoteBlocks(ed, restore));
      const sel = window.getSelection();
      if (sel && !(this._restoreBodySel(ed, snap, shiftMode) && sel.anchorNode !== ed &&
          sel.focusNode !== ed && !this._selectionOverlapsEls(ed, covered))) {
        const body = Array.from(ed.children).find(el => !covered.has(el));
        if (body) sel.collapse(body, 0);
      }
      return true;
    }

    _parseGrillHead(ed) {
      if (!ed || !ed.isConnected || ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return null;
      const kids = ed.children;
      if (!kids.length) return null;
      const txt = this._readPMParagraphText(kids[0]);
      if (txt === null) return null;
      const modeIdx = GRILL_MODES.findIndex(m => txt === m.text);
      if (modeIdx < 0) return null;
      // Mode owns ONLY paragraph 0; never absorb user's own blank paragraph 1 as sepEl
      return { modeIdx, name: GRILL_MODES[modeIdx].name, text: GRILL_MODES[modeIdx].text, startIdx: 0, endIdx: 0, quoteEls: [kids[0]], sepEl: null, hasFollow: false };
    }

    _syncGrillPopUi(modeIdx) {
      if (!this.grillPopEl) return;
      this.grillPopEl.querySelectorAll('button[data-gpick]').forEach(b => {
        b.setAttribute('aria-pressed', String(Number(b.dataset.gpick) === modeIdx));
      });
      if (this.grillPopPrev) this.grillPopPrev.textContent = GRILL_MODES[modeIdx]?.text || '';
    }

    openGrillPopover(kind = 'main', trigBtn = null) {
      const { sideScope, ed: sideEd } = this._resolveActiveSideEditor();
      const ed = kind === 'side' ? sideEd : this.findVisibleComposerEditor();
      const g = this._parseGrillHead(ed);
      if (!ed || !g || !this.grillPopEl) return false;
      const key = this._grillScopeKey(kind === 'side' ? sideScope : null);
      if (trigBtn?.dataset?.gkey && trigBtn.dataset.gkey !== key) { this.scheduleQuoteSync(); return false; }
      this.closeQuotePopover(false);
      this.onMenuOpen?.('grill');
      this._grillPopState = { kind, ed, sideScope: kind === 'side' ? sideScope : null, key, modeIdx: g.modeIdx, trig: trigBtn };
      this._syncGrillPopUi(g.modeIdx);
      const pw = Math.min(340, window.innerWidth - 24);
      this.grillPopEl.style.width = pw + 'px';
      this.grillPopEl.hidden = false;
      const ar = (trigBtn || ed).getBoundingClientRect();
      const room = Math.max(ar.top, window.innerHeight - ar.bottom) - 20;
      this.grillPopEl.style.maxHeight = Math.min(innerHeight - 24, Math.max(220, room)) + 'px';
      const ph = this.grillPopEl.offsetHeight || 220;
      const left = Math.max(12, Math.min(window.innerWidth - pw - 12, Math.round(ar.left)));
      const top = ar.top - ph - 8 >= 11 ? Math.round(ar.top - ph - 8) : Math.min(window.innerHeight - ph - 12, Math.round(ar.bottom + 8));
      this.grillPopEl.style.left = left + 'px';
      this.grillPopEl.style.top = Math.max(12, top) + 'px';
      if (trigBtn) trigBtn.setAttribute('aria-expanded', 'true');
      this.grillPopEl.querySelector(`button[data-gpick="${g.modeIdx}"]`)?.focus({ preventScroll: true });
      return true;
    }

    _stripTrailingSemiTrigger(ed, query = '') {
      if (!ed?.isConnected) return false;
      const needle = ';;' + String(query || '');
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
        const v = String(ed.value || ''), m = v.match(/(?:^|\s)(;;[^\s]{0,24})$/);
        if (!m || (query && m[1] !== needle)) return false;
        const start = v.length - m[0].length;
        ed.focus({ preventScroll: true });
        ed.setRangeText('', start, v.length, 'end');
        ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
        return true;
      }
      const lastBlock = ed.lastElementChild || ed;
      if (lastBlock.querySelector?.('[contenteditable="false"],img,video,audio')) return false;
      const txt = String(lastBlock.textContent || '');
      const m = txt.match(/(?:^|\s)(;;[^\s]{0,24})$/);
      if (!m || (query && m[1] !== needle)) return false;
      const from = txt.length - m[0].length, to = txt.length;
      const [sn, so] = this._charPointIn(lastBlock, from);
      const [en, eo] = this._charPointIn(lastBlock, to);
      const sel = window.getSelection?.();
      if (!sel || !sn || !en) return false;
      ed.focus({ preventScroll: true });
      const r = document.createRange();
      r.setStart(sn, so); r.setEnd(en, eo);
      sel.removeAllRanges(); sel.addRange(r);
      return Boolean(document.execCommand?.('delete', false));
    }

    _verifyGrillTarget(st) {
      if (!st?.ed?.isConnected) return false;
      if (st.kind === 'side') return Boolean(st.sideScope?.isConnected && this.getSideScopeKey(st.sideScope) === st.key && this.findSideEditorInScope(st.sideScope) === st.ed && !this._sideComposing);
      return Boolean(this.resolveSessionKey() === st.key && st.ed === this.findVisibleComposerEditor() && !this._isComposing);
    }

    setGrillMode(kind, modeIdx) {
      const st = this._grillPopState;
      const m = GRILL_MODES[modeIdx];
      if (!st || st.kind !== kind || !m || !this._verifyGrillTarget(st)) { this.closeGrillPopover(false); return false; }
      const ed = st.ed, g = this._parseGrillHead(ed);
      if (!g || g.modeIdx !== st.modeIdx) { this.closeGrillPopover(false); return false; }
      if (g.modeIdx === modeIdx) { st.modeIdx = modeIdx; this._syncGrillPopUi(modeIdx); return true; }
      const prevSel = this._snapBodySel(ed);
      this._suppressGrill = true;
      try {
        const p0 = g.quoteEls[0], sel = window.getSelection?.();
        if (!sel) return false;
        ed.focus({ preventScroll: true });
        const r = document.createRange();
        r.selectNodeContents(p0);
        sel.removeAllRanges(); sel.addRange(r);
        const ok = this._applyGrillEdit(ed, prevSel, 0, m.text);
        if (ok) {
          st.modeIdx = modeIdx;
          this._syncGrillPopUi(modeIdx);
          this.syncQuoteCapsules();
          this.grillPopEl.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
        }
        return ok;
      } finally { this._suppressGrill = false; }
    }

    removeGrillHead(kind, btn = null) {
      const st = btn ? null : this._grillPopState;
      if (!btn && (!st || st.kind !== kind || !this._verifyGrillTarget(st))) { this.closeGrillPopover(false); this.scheduleQuoteSync(); return false; }
      if (this._isComposing || this._sideComposing) return false;
      const { sideScope, ed: sideEd } = this._resolveActiveSideEditor();
      const ed = st ? st.ed : (kind === 'side' ? sideEd : this.findVisibleComposerEditor());
      const g = this._parseGrillHead(ed);
      if (!ed || !g) { this.closeGrillPopover(false); return false; }
      const key = this._grillScopeKey(kind === 'side' ? (st?.sideScope || sideScope) : null);
      if (btn?.dataset?.gkey && btn.dataset.gkey !== key) { this.scheduleQuoteSync(); return false; }
      if (btn?.dataset?.gmode != null && Number(btn.dataset.gmode) !== g.modeIdx) { this.scheduleQuoteSync(); return false; }
      if (st && st.modeIdx != null && st.modeIdx !== g.modeIdx) { this.closeGrillPopover(false); this.scheduleQuoteSync(); return false; }
      const prevSel = this._snapBodySel(ed);
      this.closeGrillPopover(false);
      this._suppressGrill = true;
      try {
        const sel = window.getSelection?.();
        if (!sel) return false;
        ed.focus({ preventScroll: true });
        const kids = ed.children, r = document.createRange();
        const afterEl = kids[1] || null;
        if (afterEl) { r.setStart(kids[0], 0); r.setEnd(afterEl, 0); }
        else r.selectNodeContents(kids[0]);
        sel.removeAllRanges(); sel.addRange(r);
        const ok = this._applyGrillEdit(ed, prevSel, -1);
        this.syncQuoteCapsules();
        return ok;
      } finally { this._suppressGrill = false; }
    }

    toggleOrInsertGrill(ed, sideScope = null, modeIdx = 1, selOverride = null) {
      if (this.destroyed || !ed?.isConnected || this._isComposing || this._sideComposing) return false;
      if (sideScope ? (!sideScope.isConnected || this.findSideEditorInScope(sideScope) !== ed) : (this.getSideChatScope(ed) !== null)) return false;
      const g = this._parseGrillHead(ed);
      if (g) return this.openGrillPopover(sideScope ? 'side' : 'main', this._quoteCapEls[sideScope ? 'side' : 'main']?.querySelector('button[data-grill-act="menu"]') || null);
      const m = GRILL_MODES[modeIdx] || GRILL_MODES[1];
      this.hideGrillTip();
      const curKey = this._grillScopeKey(sideScope);
      const prevSel = (selOverride && selOverride.ed === ed && selOverride.key === curKey) ? selOverride : this._snapBodySel(ed);
      this._suppressGrill = true;
      try {
        if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') {
          ed.focus({ preventScroll: true });
          ed.setRangeText(m.text + '\n', 0, 0, 'end');
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
          return true;
        }
        const sel = window.getSelection?.();
        if (!sel) return false;
        ed.focus({ preventScroll: true });
        const first = ed.firstElementChild || ed;
        const r = document.createRange();
        r.setStart(first, 0); r.collapse(true);
        sel.removeAllRanges(); sel.addRange(r);
        const ok = this._applyGrillEdit(ed, prevSel, 1, m.text + '\n');
        if (ok) this.syncQuoteCapsules();
        return ok;
      } finally { this._suppressGrill = false; }
    }

    hideGrillTip() {
      clearTimeout(this._grillAutoTimer);
      this._grillAutoTimer = 0;
      if (this.grillTipEl) this.grillTipEl.hidden = true;
      this._grillEd = null;
      this._grillSide = null;
      this._grillKey = '';
    }

    _grillScopeKey(sideScope) {
      return sideScope ? this.getSideScopeKey(sideScope) : this.resolveSessionKey();
    }

    _firstGrillScope(ed) {
      if (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return ed;
      const fe = ed.firstElementChild;
      return (fe && BLOCK_TAGS.has(fe.tagName)) ? fe : ed;
    }

    _grillText(line) {
      if (line.tagName === 'TEXTAREA' || line.tagName === 'INPUT') return line.value;
      return line.querySelector('[data-cumberbatch]') ? this.getEditorText(line) : line.textContent;
    }

    handleGrillInput(e, ed, sideScope = null) {
      clearTimeout(this._grillAutoTimer);
      this._grillAutoTimer = 0;
      if (this.destroyed || !ed || this._suppressGrill || this._isComposing || this._sideComposing || e?.isComposing || e?.keyCode === 229) return false;
      if (e?.inputType === 'historyUndo' || e?.inputType === 'historyRedo') { this.hideGrillTip(); return false; }
      if (document.activeElement !== ed && !ed.contains(document.activeElement)) { this.hideGrillTip(); return false; }
      const isTa = ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT';
      const scope = this._firstGrillScope(ed);
      const txt = this._grillText(scope);
      const isHint = GRILL_HINT_RE.test(txt);
      if (!isHint && !GRILL_RE.test(txt) && !GRILL_SP_RE.test(txt)) { this.hideGrillTip(); return false; }
      if (ed !== (sideScope ? this.findSideEditorInScope(sideScope) : this.findVisibleComposerEditor())) { this.hideGrillTip(); return false; }
      const gKey = this._grillScopeKey(sideScope);
      const pasted = e?.inputType === 'insertFromPaste' || (this._grillPasteEd === ed && (performance.now() - (this._grillPasteAt || 0)) < 350);
      let caretAt = -1;
      let isCollapsed = true;
      if (isTa) { caretAt = ed.selectionStart; isCollapsed = ed.selectionStart === ed.selectionEnd; }
      else {
        const sel = window.getSelection?.();
        isCollapsed = Boolean(sel?.isCollapsed);
        if (isCollapsed && scope.contains(sel.anchorNode)) caretAt = this._charOffsetIn(scope, sel.anchorNode, sel.anchorOffset);
      }
      if (!pasted && isCollapsed && e?.inputType === 'insertText' && (e.data === ' ' || e.data === '\u00a0')) {
        const m = txt.match(GRILL_SP_RE);
        if (m && caretAt === m[0].length) {
          this._grillKey = gKey;
          queueMicrotask(() => {
            if (!this.destroyed && !this._isComposing && !this._sideComposing && ed.isConnected && this._grillScopeKey(sideScope) === gKey) {
              this.expandGrillCommand(ed, sideScope, gKey, 1);
            }
          });
          return true;
        }
      }
      if (!this.grillTipEl) return false;
      this._grillEd = ed;
      this._grillSide = sideScope || null;
      this._grillKey = gKey;
      this.grillTipEl.textContent = isHint ? (pasted ? '/g · 点击开启需求追问' : '/g · 即将开启深度追问') : '需求追问 · 点击开启';
      if (isHint && !pasted && isCollapsed && caretAt === txt.length && e?.inputType === 'insertText') {
        this._grillAutoTimer = setTimeout(() => {
          this._grillAutoTimer = 0;
          if (this.destroyed || this.paletteOpen || this._isComposing || this._sideComposing || !ed.isConnected) return;
          if ((document.activeElement !== ed && !ed.contains(document.activeElement)) || this._grillScopeKey(sideScope) !== gKey) return;
          const scNow = this._firstGrillScope(ed);
          const curTxt = this._grillText(scNow);
          if (!GRILL_HINT_RE.test(curTxt)) return;
          if (isTa) { if (ed.selectionStart !== ed.selectionEnd || ed.selectionEnd !== curTxt.length) return; }
          else {
            const sel = window.getSelection?.();
            if (!sel?.isCollapsed || !scNow.contains(sel.anchorNode) || this._charOffsetIn(scNow, sel.anchorNode, sel.anchorOffset) !== curTxt.length) return;
          }
          this.expandGrillCommand(ed, sideScope, gKey, 1);
        }, 300);
      }
      const er = (ed.closest('[data-pulse-secondary-composer="1"],[data-pulse-composer="true"]') || ed).getBoundingClientRect();
      const bar = !sideScope && document.getElementById('pulse-composer-gitbar')?.getBoundingClientRect();
      const near = bar?.width && bar.bottom > er.top - 36 && bar.left < er.left + 150 && bar.right > er.left;
      const chip = !sideScope && ed.closest('[data-codex-composer-root]')?.querySelector('[data-above-composer-portal] :is(.w-fit,[role="status"],[role="timer"])')?.getBoundingClientRect();
      const beside = near && !chip?.height && er.right - bar.right >= 300;
      const top = Math.min(near && !beside ? bar.top : er.top, chip?.height ? chip.top : er.top);
      this.grillTipEl.style.left = Math.max(12, Math.round(beside ? bar.right + 8 : er.left + 8)) + 'px';
      this.grillTipEl.style.top = Math.max(12, Math.round(top - 30)) + 'px';
      this.grillTipEl.hidden = false;
      return false;
    }

    expandGrillCommand(ed, sideScope = null, expectedKey = this._grillKey, modeIdx = 1) {
      if (this.destroyed || !ed || !ed.isConnected || this._isComposing || this._sideComposing) return false;
      if (sideScope ? (!sideScope.isConnected || this.findSideEditorInScope(sideScope) !== ed) : (this.getSideChatScope(ed) !== null || ed !== this.findVisibleComposerEditor())) return false;
      if (expectedKey && this._grillScopeKey(sideScope) !== expectedKey) { this.hideGrillTip(); return false; }
      if (document.activeElement !== ed && !ed.contains(document.activeElement)) return false;
      const isTa = ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT';
      const scope = this._firstGrillScope(ed);
      if (!isTa && this.hasInlineAttachment(scope)) return false;
      const txt = this._grillText(scope);
      const m = txt.match(/^(\s*)(?:\/g(?:r)?ill[\s-]me(?=\s|$)[ \t\u00a0]*|\/g(?=[ \t\u00a0]|$)[ \t\u00a0]*)/i);
      if (!m || (!GRILL_TAB_RE.test(m[0].trimEnd()) && !GRILL_RE.test(txt) && !GRILL_SP_RE.test(txt))) { this.hideGrillTip(); return false; }
      // A just-replaced draft can still have the previous first line hidden by CSS.
      // Chromium cannot replace text in that line until the fold is released.
      if (ed.dataset.pulseQhost === '1') this.syncQuoteCapsules();
      const rep = (GRILL_MODES[modeIdx] || GRILL_MODES[1]).text + '\n';
      this.hideGrillTip();
      this._suppressGrill = true;
      try {
        if (isTa) {
          ed.focus({ preventScroll: true });
          ed.setRangeText(rep, m[1].length, m[0].length, 'end');
          ed.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' }));
          return true;
        }
        const tw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
        let pos = 0, sn = null, so = 0, en = null, eo = 0, cur;
        const from = m[1].length, to = m[0].length;
        while ((cur = tw.nextNode())) {
          if (this._isNativeGhostWidget(cur.parentElement.closest('[data-cumberbatch]'))) continue;
          const len = cur.nodeValue.length;
          if (!sn && pos + len >= from) { sn = cur; so = from - pos; }
          if (pos + len >= to) { en = cur; eo = to - pos; break; }
          pos += len;
        }
        if (!sn || !en) return false;
        const sel = window.getSelection?.();
        if (!sel) return false;
        ed.focus({ preventScroll: true });
        const r = document.createRange();
        r.setStart(sn, so); r.setEnd(en, eo);
        sel.removeAllRanges(); sel.addRange(r);
        const ok = Boolean(document.execCommand?.('insertText', false, rep));
        if (ok) {
          if (ed.children[1]) {
            const cr = document.createRange(); cr.setStart(ed.children[1], 0); cr.collapse(true);
            sel.removeAllRanges(); sel.addRange(cr);
          } else {
            sel.collapseToEnd?.();
          }
          this.syncQuoteCapsules();
        }
        return ok;
      } finally {
        this._suppressGrill = false;
      }
    }

    handleComposerTextForPalette(rawText, editorEl, sideScope = null) {
      const str = String(rawText || '');
      const m = str.match(/(?:^|\s);;([^\s]{0,24})$/);
      if (m) {
        const q = m[1] || '';
        if (!this.paletteOpen || this.paletteTrigger !== 'semicolon' || this.paletteSideScope !== (sideScope || null)) {
          this.openQuickPalette({ trigger: 'semicolon', query: q, editor: editorEl, sideScope });
        } else if (this.paletteQuery !== q) {
          this.paletteQuery = q;
          this.paletteSearch.value = q;
          this.paletteIdx = 0;
          this.renderQuickPaletteList();
        }
      } else if (this.paletteOpen && this.paletteTrigger === 'semicolon') {
        this.closeQuickPalette();
      }
    }

    executePaletteItem(item, { autoSend = false } = {}) {
      if (this.destroyed) return;
      if (!this.promptDirectSend || item?.noAutoSend) autoSend = false;
      const sideScope = this.paletteSideScope;
      if (sideScope) {
        if (!sideScope.isConnected || this.getSideScopeKey(sideScope) !== this.paletteSideScopeKey || this.paletteTargetEd !== this.findSideEditorInScope(sideScope) || this._sideComposing) {
          this.closeQuickPalette();
          return;
        }
        if (item.kind !== 'prompt' || item.text === '__HANDOVER__' || item.text === '__EXPORT_MD__' || item.text.trim() === '/compact') return;
        const wasSemicolon = this.paletteTrigger === 'semicolon';
        const semiQ = wasSemicolon ? this.paletteQuery : '';
        const ed = this.paletteTargetEd;
        const savedSel = this._paletteSelSnap;
        this.closeQuickPalette();
        if (item.id === '_grill_me') {
          if (wasSemicolon) this._stripTrailingSemiTrigger(ed, semiQ);
          this.toggleOrInsertGrill(ed, sideScope, 1, wasSemicolon ? null : savedSel);
          return;
        }
        const resolved = this.expandPromptTemplate(item.text);
        if (wasSemicolon) {
          const raw = this.getEditorText(ed);
          const cleaned = raw.replace(/(?:^|\s);;[^\s]{0,24}$/, '');
          this.setEditorText(ed, cleaned ? `${cleaned.trimEnd()}\n${resolved}` : resolved, { suppressDraftCapture: true });
        } else {
          this.insertIntoTargetEditor(ed, resolved, true);
        }
        return;
      }
      if (this.paletteSessionKey !== this.resolveSessionKey() || this.paletteTargetEd !== this.findVisibleComposerEditor()) {
        this.closeQuickPalette();
        return;
      }
      const wasSemicolon = this.paletteTrigger === 'semicolon';
      const semiQ = wasSemicolon ? this.paletteQuery : '';
      const curKey = this.resolveSessionKey();
      const ed = (this.paletteTargetEd && this.paletteTargetEd.isConnected && this.isEditorVisible(this.paletteTargetEd))
        ? this.paletteTargetEd
        : this.findVisibleComposerEditor();
      const savedSel = this._paletteSelSnap;
      this.closeQuickPalette();
      if (item.text === '__EXPORT_MD__') {
        if (wasSemicolon && ed) {
          const raw = this.getEditorText(ed);
          this.setEditorText(ed, raw.replace(/(?:^|\s);;[^\s]{0,24}$/, '').trimEnd());
        }
        this.exportConversationMarkdown();
        return;
      }
      if (item.text === '__HANDOVER__') {
        if (wasSemicolon && ed) {
          const raw = this.getEditorText(ed);
          this.setEditorText(ed, raw.replace(/(?:^|\s);;[^\s]{0,24}$/, '').trimEnd());
        }
        const res = this.buildHandoverBrief(autoSend ? 'insert' : 'copy');
        if (autoSend && res.ok) {
          const targetEd = (ed && ed.isConnected && this.isEditorVisible(ed)) ? ed : this.findVisibleComposerEditor();
          if (targetEd) {
            this.scheduleDelayedSubmit({
              delayMs: 60,
              kind: 'palette-handover',
              isAuto: false,
              sessionKey: curKey,
              editor: targetEd,
              expectedText: this.getEditorText(targetEd)
            });
          }
        }
        return;
      }
      if (item.id === '_grill_me') {
        if (ed) {
          if (wasSemicolon) this._stripTrailingSemiTrigger(ed, semiQ);
          this.toggleOrInsertGrill(ed, null, 1, wasSemicolon ? null : savedSel);
        }
        return;
      }
      const resolvedText = this.expandPromptTemplate(item.text);
      let targetEd = ed;
      if (wasSemicolon && ed) {
        const raw = this.getEditorText(ed);
        const cleaned = raw.replace(/(?:^|\s);;[^\s]{0,24}$/, '');
        const joined = cleaned ? `${cleaned.trimEnd()}\n${resolvedText}` : resolvedText;
        this.setEditorText(ed, joined);
      } else {
        targetEd = this.insertIntoComposer(resolvedText);
      }
      if (item.id !== '_grill_me') this.onTriggerSlash?.(item.slash || '');
      if (autoSend && targetEd && targetEd.isConnected) {
        this.scheduleDelayedSubmit({
          delayMs: 60,
          kind: 'palette-prompt',
          isAuto: false,
          sessionKey: curKey,
          editor: targetEd,
          expectedText: this.getEditorText(targetEd)
        });
      }
    }

    getVisibleTranscript() {
      const list = Array.from(document.querySelectorAll('[data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [data-thread-user-message-navigation-content="true"], [class*="transcriptContent-"]'));
      return list.find(el => el.getBoundingClientRect().height > 60) || null;
    }

    scanDom(force = false, opts = null) {
      const nowScan = performance.now();
      if (!force && this._lastScanAt && (nowScan - this._lastScanAt) < 220) return;
      this._lastScanAt = nowScan;
      this._qRender();
      if (!opts?.skipComposerPre) {
        this.syncQuoteCapsules();
        this.scanComposerImageThumbs();
      }
      const visTranscript = this.getVisibleTranscript();

      // 1. Instrument <pre> code blocks inside visible transcript or main workspace (excluding composer/sidebar)
      if (this.codeFold) {
        const mainPres = visTranscript
          ? Array.from(visTranscript.querySelectorAll('pre:not([data-pulse-code])'))
          : Array.from(document.querySelectorAll('main pre:not([data-pulse-code]), #root pre:not([data-pulse-code])'));
        const sidePres = Array.from(document.querySelectorAll('[data-pulse-side-chat="1"] pre:not([data-pulse-code])'));
        const pres = [...new Set([...mainPres, ...sidePres])].filter(pre => !pre.closest('[data-pulse-composer="true"], [data-pulse-secondary-composer="1"], aside.left-nav, aside.app-shell-left-panel, nav'));
        for (const pre of pres) {
          const codeEl = pre.querySelector('code') || pre;
          const text = codeEl.textContent || '';
          const lineCount = text ? text.split('\n').length : 0;
          if (lineCount < 4) { pre.setAttribute('data-pulse-code', 'skip'); continue; }
          pre.setAttribute('data-pulse-code', '1');
          const langMatch = String(codeEl.className || '').match(/\blang(?:uage)?-([a-z0-9+#_-]{1,14})\b/i);
          const langId = langMatch ? langMatch[1] : '';
          const langTag = langId ? `<em class="pcb-lang" style="font-style:normal">${esc(langId)}</em>` : '';
          const bar = document.createElement('div');
          bar.className = 'pulse-code-bar';
          const isLong = lineCount >= 28;
          bar.innerHTML = `
            <span class="pcb-lines">${langTag}<span>${lineCount} 行代码</span></span>
            ${isLong ? `<button type="button" data-pcb="fold">折叠代码</button>` : ''}
            <button type="button" data-pcb="wrap">自动换行</button>
            <button type="button" data-pcb="ask">${ic('quote', 11)}<span>追问</span></button>
            <button type="button" data-pcb="copy">${ic('copy', 11)}<span>复制</span></button>
          `;
          bar.addEventListener('click', e => {
            const b = e.target.closest('button[data-pcb]');
            if (!b) return;
            e.preventDefault();
            e.stopPropagation();
            if (b.dataset.pcb === 'fold') {
              const folded = pre.getAttribute('data-pulse-folded') === '1';
              if (folded) { pre.removeAttribute('data-pulse-folded'); b.textContent = '折叠代码'; }
              else { pre.setAttribute('data-pulse-folded', '1'); b.textContent = `展开全部 (${lineCount} 行)`; }
            } else if (b.dataset.pcb === 'wrap') {
              const w = pre.getAttribute('data-pulse-wrap') === '1';
              if (w) { pre.removeAttribute('data-pulse-wrap'); b.textContent = '自动换行'; }
              else { pre.setAttribute('data-pulse-wrap', '1'); b.textContent = '取消换行'; }
            } else if (b.dataset.pcb === 'ask') {
              const raw = ((pre.querySelector('code') || pre).innerText || '').trim();
              const snippet = raw.length > 2400 ? raw.slice(0, 2400) + '\n// ...' : raw;
              const txt = `\`\`\`${langId}\n${snippet}\n\`\`\`\n请基于这段代码说明：`;
              const sc = this.getSideChatScope(pre);
              if (sc) {
                const sed = this.findSideEditorInScope(sc);
                if (sed && !this._sideComposing && this.insertIntoTargetEditor(sed, txt, true)) {
                  this.onNotify?.({ icon: 'quote', tone: 'ok', text: `已引用 ${lineCount} 行代码到侧聊输入框` });
                } else this.onNotify?.({ icon: 'alert', tone: 'warn', text: '侧聊输入框当前不可写入' });
              } else {
                this.insertIntoComposer(txt);
                this.onNotify?.({ icon: 'quote', tone: 'ok', text: `已引用 ${lineCount} 行代码到输入框` });
              }
            } else if (b.dataset.pcb === 'copy') {
              const raw = (pre.querySelector('code') || pre).innerText || '';
              try { navigator.clipboard?.writeText(raw); } catch {}
              b.dataset.copied = '1';
              b.innerHTML = `${ic('check', 11)}<span>已复制</span>`;
              this.onNotify?.({ icon: 'check', tone: 'ok', text: `已复制 ${lineCount} 行代码` });
              setTimeout(() => {
                if (b.isConnected) {
                  delete b.dataset.copied;
                  b.innerHTML = `${ic('copy', 11)}<span>复制</span>`;
                }
              }, 1400);
            }
          });
          pre.prepend(bar);
        }
      }

      // 2. Index conversation turns for Right-Edge Turn Minimap Outline Rail
      //    Prefer official Codex Desktop 26.1209+ [data-rail-chat-transcript="true"]:
      //    user turns = [data-local-conversation-user-anchor="true"], assistant replies = visible [data-response-update-item] (fallback [data-virtualized-turn])
      let rawTurns = [];
      if (visTranscript) {
        const codexTurns = Array.from(visTranscript.querySelectorAll(
          '[data-local-conversation-user-anchor="true"], [data-response-update-item]'
        ));
        if (codexTurns.length) {
          rawTurns = codexTurns;
        } else {
          rawTurns = Array.from(visTranscript.querySelectorAll(
            '[data-virtualized-turn], [data-conversation-role="user"], [data-conversation-role="assistant"]'
          ));
        }
      }
      if (!rawTurns.length) {
        rawTurns = Array.from(document.querySelectorAll(
          'main [data-conversation-role], main [data-message-author-role], main [data-testid*="conversation-turn"], main [data-testid*="message"], main article'
        ));
      }
      const candidates = rawTurns.filter(el => {
        if (el.closest('[data-pulse-composer="true"], aside, nav, #codex-pulse-home-studio')) return false;
        const r = el.getBoundingClientRect();
        return r.height >= 16 && r.width >= 100;
      });
      const candSet = new Set(candidates);
      const turns = candidates.filter(el => {
        let p = el.parentElement;
        while (p && p !== visTranscript && p !== document.body) {
          if (candSet.has(p)) return false;
          p = p.parentElement;
        }
        return true;
      });
      this.turnNodes = turns;
      const listHost = visTranscript || (turns.length >= 1 ? turns[0].parentElement : null);
      if (listHost && listHost.getAttribute('data-pulse-turn-list') !== '1') listHost.setAttribute('data-pulse-turn-list', '1');
      if (!this.turnRail || turns.length < 2) {
        if (!this.rail.hidden) this.rail.hidden = true;
        return;
      }
      if (this.rail.hidden) this.rail.hidden = false;
      const bms = this.getBookmarksForCurrent();
      const bmSig = [...bms].sort((a, b) => a - b).join(',');
      const sig = turns.length + ':' + bmSig + ':' + (turns[0]?.textContent || '').trim().slice(0, 16) + ':' + (turns.at(-1)?.textContent || '').trim().slice(0, 16);
      if (this.rail._sig !== sig) {
        this.rail._sig = sig;
        this.rail.innerHTML = `
          <button type="button" class="ptr-act" data-ract="top" title="回到顶部">${ic('up', 12)}</button>
          ${bms.size ? `<button type="button" class="ptr-act ptr-bm-jump" data-ract="bmark" title="跳转到下一个书签（已藏 ${bms.size} 轮）">${ic('starFill', 11)}</button>` : ''}
          <div class="ptr-dots">
            ${turns.slice(0, 36).map((el, i) => {
              const role = this.detectTurnRole(el, i);
              const txt = this.cleanTurnText(el).slice(0, 48);
              return `<button type="button" class="ptr-dot" data-role="${esc(role)}" data-rturn="${i}" data-bookmarked="${bms.has(i)}" data-preview="${esc(`#${i + 1} ${txt || '消息轮次'}`)}"></button>`;
            }).join('')}
          </div>
          <button type="button" class="ptr-act" data-ract="bottom" title="滚到底部">${ic('down', 12)}</button>
          <button type="button" class="ptr-act" data-ract="export" title="导出当前对话为 Markdown">${ic('download', 12)}</button>
        `;
      }
    }

    buildHandoverBrief(mode = 'copy') {
      this.scanDom(true);
      if (!this.turnNodes.length) {
        return { ok: false, text: '', message: '当前页面未检测到多轮对话（请先切进历史对话）' };
      }
      const userMsgs = [];
      const assistMsgs = [];
      const files = new Set();
      const fileRe = /\b[\w./\\-]+\.(?:js|cjs|mjs|ts|tsx|jsx|py|ps1|cmd|vbs|json|md|css|html|rs|go|vue|svelte)\b/gi;
      this.turnNodes.forEach((el, idx) => {
        const role = this.detectTurnRole(el, idx);
        const txt = this.cleanTurnText(el);
        if (!txt) return;
        for (const m of txt.match(fileRe) || []) {
          if (files.size < 12) files.add(m.replace(/^.*[\\/]/, ''));
        }
        if (role === 'user') userMsgs.push(txt.slice(0, 140));
        else assistMsgs.push(txt.slice(0, 180));
      });
      const title = (document.title || '当前会话').replace(/^\(✓ 新回复\)\s*/, '');
      const pickedUsers = userMsgs.length <= 3 ? userMsgs : [userMsgs[0], ...userMsgs.slice(-2)];
      const pickedAssist = assistMsgs.slice(-2);
      const lines = [
        `【上下文交接简报 · Codex Pulse】`,
        `主题：${title}（已提炼自 ${this.turnNodes.length} 轮对话）`,
        '',
        '## 核心目标与近期诉求',
        ...(pickedUsers.length ? pickedUsers.map(u => `- ${u}`) : ['- （暂无）']),
        '',
        '## 最近进展与关键结论',
        ...(pickedAssist.length ? pickedAssist.map(a => `- ${a}`) : ['- （暂无）'])
      ];
      if (files.size) {
        lines.push('', '## 涉及关键文件', `- ${[...files].map(f => '`' + f + '`').join('、')}`);
      }
      lines.push('', '请基于以上已确认上下文直接继续推进，不要重复已完成的工作。');
      const brief = lines.join('\n');
      try { navigator.clipboard?.writeText(brief); } catch {}
      if (mode === 'insert') {
        this.insertIntoComposer(brief + '\n');
        return { ok: true, text: brief, message: '✓ 已提炼结构化交接提示词并填入输入框（同时已复制）' };
      }
      return { ok: true, text: brief, message: '✓ 已提炼结构化交接提示词并复制到剪贴板，开新会话粘贴即可无缝续接' };
    }

    jumpToTurn(idx) {
      if (!this.turnNodes.length) return false;
      const clamped = Math.max(0, Math.min(this.turnNodes.length - 1, idx));
      this.activeTurnIdx = clamped;
      const node = this.turnNodes[clamped];
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (node && node.classList) {
        node.classList.remove('pulse-turn-land');
        void node.offsetWidth;
        node.classList.add('pulse-turn-land');
        setTimeout(() => node.classList.remove('pulse-turn-land'), 920);
      }
      this.rail.querySelectorAll('.ptr-dot').forEach((d, i) => d.setAttribute('aria-current', String(i === clamped)));
      return true;
    }

    stepTurn(delta) {
      if (!this.turnNodes.length) this.scanDom(true);
      if (!this.turnNodes.length) return false;
      const next = this.activeTurnIdx < 0 ? (delta > 0 ? 0 : this.turnNodes.length - 1) : this.activeTurnIdx + delta;
      return this.jumpToTurn(next);
    }

    scrollMain(where) {
      const scroller = this.turnNodes[0]?.closest('[style*="overflow"], main') || document.querySelector('main');
      if (!scroller) return;
      if (where === 'top') this.turnNodes[0]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else this.turnNodes.at(-1)?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }

    exportConversationMarkdown() {
      this.scanDom();
      const blocks = this.turnNodes.length
        ? this.turnNodes
        : Array.from(document.querySelectorAll('main p, main pre'));
      const bms = this.getBookmarksForCurrent();
      const title = (document.title || 'Codex 会话').replace(/^\(✓ 新回复\)\s*/, '');
      const lines = [
        `# ${title} — Codex 会话导出 (${new Date().toLocaleString('zh-CN')})`,
        ''
      ];
      if (bms.size) {
        const list = [...bms].sort((a, b) => a - b).map(i => `#${i + 1}`).join('、');
        lines.push(`> ★ 已收藏关键轮次：${list}`, '');
      }
      blocks.forEach((el, idx) => {
        const role = this.detectTurnRole(el, idx);
        const roleLabel = role === 'user' ? 'USER' : 'CODEX';
        const star = bms.has(idx) ? '★ ' : '';
        const txt = this.cleanTurnText(el, true);
        if (!txt) return;
        lines.push(`## ${idx + 1}. ${star}${roleLabel}`, '', txt, '');
      });
      const md = lines.join('\n') + '\n';
      const now = new Date();
      const stamp = `${window.__CodexPulseOptics.localDateStr(now)}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const safeTitle = title.replace(/[<>:"/\\|?*\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
      const fileName = `${safeTitle ? `codex-${safeTitle}` : 'codex-chat'}-${stamp}.md`;
      if (this.onSaveExportFile?.({ fileName, content: md, kind: 'conversation' })?.handledByHost) {
        return md;
      }
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      this.onNotify?.({ icon: 'download', tone: 'ok', text: `已导出 ${fileName}` });
      return md;
    }

    // Identify native upload tiles only. Context chips and appshot capture controls share the same strip.
    attachmentName(tile) {
      const remove = [...tile.children].find(el=>el.matches('button[aria-label]') && !el.querySelector('img'))?.getAttribute('aria-label') || '';
      const label = remove.replace(/^(?:remove\s+|移除\s*|删除\s*)/i,'').replace(/^[“「](.+)[”」]$/,'$1');
      const raw = tile.dataset.fileName || tile.querySelector('[data-file-name]')?.dataset.fileName ||
        (label !== remove && label) || tile.querySelector('.truncate,[title]')?.getAttribute('title') ||
        tile.querySelector('.truncate')?.textContent || tile.querySelector('img')?.closest('button')?.getAttribute('aria-label') ||
        tile.querySelector('img')?.alt || tile.getAttribute('title') || tile.querySelector(':scope>.composer-attachment-surface')?.textContent ||
        tile.firstElementChild?.textContent || tile.textContent || '';
      return raw.trim().split(/[\\/]/).pop().trim();
    }
    _tagSingleImgTile(tile) {
      if (!tile || tile.nodeType !== 1 || tile.closest('#codex-pulse-root')) return false;
      const img = tile.querySelector('img');
      const fileSurface = tile.querySelector(':scope>span.composer-attachment-surface.flex-col');
      const upload = tile.classList.contains('size-30.5') || fileSurface || tile.hasAttribute('data-file-name') || tile.hasAttribute('data-file-attachment')
        || (!img && !tile.childElementCount && tile.matches('div,span') && /\.[a-z0-9]{1,10}$/i.test(tile.textContent.trim()));
      const name = this.attachmentName(tile);
      const ext = name.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toUpperCase();
      const looksLikeShot = !!img && !fileSurface && (tile.hasAttribute('data-attachment-transition-target') ||
        (!ext || /^(PNG|JPE?G|WEBP|GIF|BMP|SVG|AVIF|HEIC|TIFF?)$/.test(ext)) &&
        (upload || tile.querySelector('button>span>img') || img.width>=30 || tile.offsetWidth>=48));
      const file = !looksLikeShot && upload && !tile.hasAttribute('data-appshot-capture-request-id') &&
        (fileSurface || name || tile.hasAttribute('data-file-attachment'));
      let changed = false;
      const suffix = ext?.length<=4 ? ext : '';
      if (file && tile.getAttribute('data-pulse-file-thumb') !== suffix) {
        tile.setAttribute('data-pulse-file-thumb',suffix); changed=true;
      } else if (!file && tile.hasAttribute('data-pulse-file-thumb')) {
        tile.removeAttribute('data-pulse-file-thumb'); changed=true;
      }
      if (file || looksLikeShot) {
        for (const ch of tile.children) {
          if (ch.tagName !== 'BUTTON' || ch.contains(img) || (file && !fileSurface && ch===tile.firstElementChild)) continue;
          if (ch.getAttribute('data-pulse-img-rm')!=='1') { ch.setAttribute('data-pulse-img-rm','1'); changed=true; }
        }
      }
      if (!looksLikeShot) {
        if (tile.hasAttribute('data-pulse-img-thumb')) { tile.removeAttribute('data-pulse-img-thumb'); changed = true; }
        tile.querySelectorAll('[data-pulse-img-surf]').forEach(n => { n.removeAttribute('data-pulse-img-surf'); changed = true; });
        if (!file) tile.querySelectorAll('[data-pulse-img-rm]').forEach(n => { n.removeAttribute('data-pulse-img-rm'); changed = true; });
        return changed;
      }
      if (tile.getAttribute('data-pulse-img-thumb') !== '1') { tile.setAttribute('data-pulse-img-thumb', '1'); changed = true; }
      const surf = img.closest('span');
      if (surf && tile.contains(surf) && surf.getAttribute('data-pulse-img-surf') !== '1') { surf.setAttribute('data-pulse-img-surf', '1'); changed = true; }
      return changed;
    }

    tagComposerThumbsInScope(scopeEl) {
      if (!scopeEl || scopeEl.nodeType !== 1) return false;
      let changed = false;
      const row = scopeEl.matches?.('[data-composer-attachments-row]') ? scopeEl : scopeEl.closest?.('[data-composer-attachments-row]');
      if (row && row.closest?.('[data-codex-composer-root]')) {
        for (const tile of row.children) { if (this._tagSingleImgTile(tile)) changed = true; }
        return changed;
      }
      const rows = scopeEl.querySelectorAll?.('[data-composer-attachments-row]') || [];
      for (const r of rows) {
        if (!r.closest?.('[data-codex-composer-root]')) continue;
        for (const tile of r.children) { if (this._tagSingleImgTile(tile)) changed = true; }
      }
      return changed;
    }

    scanComposerImageThumbs() {
      let changed = false;
      const seen = new Set();
      document.querySelectorAll('[data-codex-composer-root] [data-composer-attachments] [data-composer-attachments-row] > *').forEach(tile => {
        if (this._tagSingleImgTile(tile)) changed = true;
        if (tile.matches('[data-pulse-img-thumb],[data-pulse-file-thumb]')) seen.add(tile);
      });
      document.querySelectorAll('[data-pulse-img-thumb],[data-pulse-file-thumb]').forEach(n => {
        if (!seen.has(n)) {
          n.removeAttribute('data-pulse-file-thumb');
          n.removeAttribute('data-pulse-img-thumb');
          n.querySelectorAll('[data-pulse-img-surf]').forEach(c => c.removeAttribute('data-pulse-img-surf'));
          n.querySelectorAll('[data-pulse-img-rm]').forEach(c => c.removeAttribute('data-pulse-img-rm'));
          changed = true;
        }
      });
      return changed;
    }


    _qKey(ed) {
      const side = this.getSideChatScope(ed);
      return side ? 's:' + this.getSideScopeKey(side) : 'm:' + this.resolveSessionKey();
    }
    _qSig(text) {
      const clean = text.replace(/\u00a0/g,' ').replace(/\r/g,'').trim();
      return clean.length + ':' + shortHash(clean);
    }
    _qRemember(ed, raw) {
      const key = this._qKey(ed);
      const book = this._qDrafts;
      const sig = this._qSig(raw);
      if (!book.has(key)) {
        if (book.size >= 60) book.delete(book.keys().next().value);
        book.set(key,new Map());
      }
      const counts=book.get(key);
      counts.set(sig,1+(counts.get(sig)||0));
    }
    async _qCopy(text) {
      const clip = navigator.clipboard;
      let ok = false;
      try {
        const html = '<pre data-pulse-quote="1">' + esc(text) + '</pre>';
        await clip.write([new ClipboardItem({
          'text/plain': new Blob([text],{type:'text/plain'}),
          'text/html': new Blob([html],{type:'text/html'})
        })]);
        ok = true;
      } catch {
        try { await clip.writeText(text); }
        catch { this.onNotify?.({icon:'alert',tone:'warn',text:'复制失败'}); return; }
      }
      this.onNotify?.({icon:'check',tone:'ok',text:ok ? '已复制引用' : '剪贴板仅支持纯文本，粘贴时将保留原文'});
    }
    _qPaste(e,ed) {
      const data = e.clipboardData;
      if (!data || e.defaultPrevented || data.files?.length) return;
      const side = this.getSideChatScope(ed);
      if (ed !== (side ? this.findSideEditorInScope(side) : this.findVisibleComposerEditor())) return;
      const raw = (data.getData('text/plain')||'').replace(/\r\n?/g,'\n');
      if (!raw.startsWith('>')) return;
      if (!this.parseQuoteBlocks(ed).length) this._qDrafts.delete(this._qKey(ed));
      if (!/<pre\b[^>]*\bdata-pulse-quote=["']1["']/i.test(data.getData('text/html')) ||
          !raw.trimEnd().split('\n').every(s=>/^>(?: |$)/.test(s)) ||
          !ed.isContentEditable || this._isComposing || this._sideComposing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this._qInsert(ed, raw.trimEnd()+'\n\n', !!side);
      return true;
    }
    _qInsert(ed, text, side) {
      if (!ed || (side ? this._sideComposing : this._isComposing)) return false;
      this.cancelDraftRestore();
      if (!ed.isContentEditable) return this.insertIntoTargetEditor(ed,text,side);
      // The host owns the complete draft, undo and send. Insert one native edit at
      // the head, after the optional mode and any preceding Pulse quotations.
      const blocks = this.parseQuoteBlocks(ed);
      let index = this._parseGrillHead(ed) ? 1 : 0;
      for (const b of blocks) if (b.startIdx === index) index = b.sepIdx + (b.bodyInSep ? 0 : 1);
      const before = this.getEditorText(ed);
      if (!blocks.length) this._qDrafts.delete(this._qKey(ed));
      const add = () => {
        ed.focus({preventScroll:true});
        const start = ed.children[index];
        const sel = getSelection();
        const range = document.createRange();
        if (start) range.setStart(start,0);
        else { range.selectNodeContents(ed); range.collapse(!index); }
        range.collapse(true); sel.removeAllRanges();sel.addRange(range);
        document.execCommand('insertText',false,(index && !start ? '\n' : '') + text);
      };
      try { if (side) this.runWithDraftInputSuppressed(add); else add(); } catch {}
      if (this.getEditorText(ed) === before) {
        this.onNotify?.({icon:'alert',tone:'warn',text:'未能插入引用，请重试'});
        return false;
      }
      this._qRemember(ed,text);
      this.scheduleQuoteSync();
      return true;
    }
    // Keep the host buttons in their own tree. The host row paints the whole
    // capsule, with space for the transparent pair of Pulse actions.
    _qFollow() {
      if(this._qStop)return;
      const pill=this.quotePill,dock=this.shadow.getElementById('pulse-right-dock');
      const handle=this.shadow.getElementById('cp-handle');
      const tag='button,[role=button],[role=menuitem]';
      const buttons=new Set();
      const take=n=>{
        if(n?.nodeType!==1)return;
        if([n.getAttribute('aria-label'),n.getAttribute('title'),n.textContent].some(t=>/^(添加到对话|在侧边聊天中提问|Add to (?:chat|conversation)|Ask in (?:a )?side chat)$/i.test(t?.trim())))
          buttons.add(n.closest(tag)||n);
      };
      const scan=n=>{
        if(n.nodeType===3){take(n.parentElement);return}
        if(!n.querySelectorAll)return;
        if(n!==document)take(n);
        for(const b of n.querySelectorAll(tag))take(b);
        if(n!==document&&n.childElementCount<8&&/添加到对话|在侧边聊天中提问|Add to chat|Ask in side chat/i.test(n.textContent))
          for(const el of n.querySelectorAll('span,div'))if(!el.childElementCount)take(el);
      };
      scan(document);
      for(const n of document.querySelectorAll('[role=toolbar] span,body>div[style*="position: fixed"] span'))take(n);
      const obs=new MutationObserver(list=>{
        const count=buttons.size;
        for(const m of list){
          if(m.type!=='childList')take(m.target.nodeType===1?m.target:m.target.parentElement);
          for(const n of m.addedNodes)scan(n);
        }
        // Process a new portal before its first paint, even if mounted in a frame callback.
        if(count!==buttons.size||host&&!host.isConnected){cancelAnimationFrame(frame);follow()}
      });
      obs.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title']});
      let frame,row,host,shell,arrived,dx=0,dy=0,deadline,opened=false,pairOnly=false;
      const effects=[];
      const initialRelease=this._qHeld;
      const compact=()=>innerWidth<396;
      const stopEffects=()=>{for(const fx of effects.splice(0))fx.cancel()};
      const reveal=()=>{
        if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
        // Reveal the surface by clipping; never animate a button's coordinates.
        const bar=row||pill;
        effects.push(bar.animate({clipPath:['inset(0 calc(50% - 16px) round 18px)','inset(-18px round 26px)']},
          {duration:220,easing:'cubic-bezier(.2,.76,.24,1)'}));
        for(const b of [row?pill:null,...bar.children]){
          if(b)effects.push(b.animate({opacity:[0,1]},{duration:105,delay:95,fill:'backwards'}));
        }
      };
      const reset=()=>{
        stopEffects();
        shell?.removeAttribute('data-cp-shell');
        shell=host=null;
        if(row){
          row.removeAttribute('data-cp-join');
          for(const k of ['x','y','pad','ink','bg'])row.style.removeProperty('--cp-j'+k);
        }
        row=null;dx=dy=0;
        pill.removeAttribute('data-joint');
        dock?.removeAttribute('data-quote-yield');
      };
      this._qStop=()=>{
        obs.disconnect();
        cancelAnimationFrame(frame);
        pill.hidden=true;
        pill.removeAttribute('data-hold');
        reset();
        this._qStop=null;
      };
      const css=(key,value)=>{
        const k='--cp-j'+key;
        if(row.style.getPropertyValue(k)!==value)row.style.setProperty(k,value);
      };
      const follow=()=>{
        const sel=getSelection();
        if(pill.hidden||!pill.isConnected||this.destroyed||!sel?.rangeCount||sel.isCollapsed){
          pill.hidden=true;this._qStop();return;
        }
        const rect=sel.getRangeAt(0).getBoundingClientRect();
        let first,group;
        for(const b of buttons){
          if(!b.isConnected){buttons.delete(b);continue}
          if(!b.offsetWidth||b.closest('[hidden],[inert]')||(!host?.contains(b)&&getComputedStyle(b).visibility==='hidden'))continue;
          if(!first){first=b;continue}
          if(first.contains(b)||b.contains(first))continue;
          let n=first.parentElement;
          while(n&&n!==document.body&&!n.contains(b))n=n.parentElement;
          if(!n||n===document.body||n.offsetHeight>78||n.offsetWidth>600||n.closest('[contenteditable=true]'))continue;
          group=n;
          break;
        }
        if((group||null)!==host){
          reset();
          host=group||null;
          if(host){
            arrived=performance.now();
            // Limit this to the selection popup. Its glass sibling can stay behind at the original anchor.
            shell=host.closest('.z-floating-chat-annotation')||host;
            shell.setAttribute('data-cp-shell','');
          }
        }
        const now=performance.now();
        if(!this._qHeld)deadline??=(initialRelease&&this._qReleased||now)+350;
        const holding=!opened&&(this._qHeld||!host&&now<deadline);
        if(!holding&&!opened)pairOnly=!host||arrived>deadline;
        if(!holding&&!pairOnly&&host&&!row){
          row=host;
          pill.dataset.joint=row.dataset.cpJoin='row';
          const style=getComputedStyle(pill);
          css('ink',style.color);
          css('bg',style.getPropertyValue('--card').trim());
        }
        pill.toggleAttribute('data-hold',holding);
        const pw=pill.offsetWidth;
        let w=pw,h=pill.offsetHeight,wrap=false;
        if(row){
          const was=row.dataset.cpJoin==='wrap';
          const natural=row.offsetWidth-(was?0:parseFloat(row.style.getPropertyValue('--cp-jpad'))||0);
          wrap=compact()||natural+pw>innerWidth-12;
          if(wrap!==was)row.dataset.cpJoin=pill.dataset.joint=wrap?'wrap':'row';
          css('pad',wrap?'0px':pw+'px');
          w=row.offsetWidth;h=row.offsetHeight;
        }
        // Reserve space at viewport edges before the native popup has a size.
        const rx=Math.min(innerWidth/2,Math.max(w/2,compact()?116:196)+6);
        const ry=compact()?34:18;
        const cx=Math.max(rx,Math.min(innerWidth-rx,rect.left+rect.width/2));
        const below=rect.bottom+8+ry;
        const cy=Math.max(6+ry,Math.min(innerHeight-ry-6,below+ry+6<=innerHeight||rect.top<2*ry+14?below:rect.top-8-ry));
        const x=Math.round(cx-w/2),y=Math.round(cy-h/2);
        if(row){
          const r=row.getBoundingClientRect();
          if(Math.abs(x-r.left)>.35)css('x',(dx+=x-r.left)+'px');
          if(Math.abs(y-r.top)>.35)css('y',(dy+=y-r.top)+'px');
        }
        if(holding){
          handle.style.left=Math.round(cx-16)+'px';
          handle.style.top=Math.round(cy-16)+'px';
        }else if(!opened){
          opened=true;
          reveal();
        }
        const dr=dock?.getBoundingClientRect();
        dock?.toggleAttribute('data-quote-yield',!!(!holding&&dr?.width&&x+w>dr.left&&x<dr.right&&y+h>dr.top&&y<dr.bottom));
        const left=(x+(row?wrap?(w-pw)/2:w-pw-4:0))+'px',top=(y+(row?h-32:0))+'px';
        if(pill.style.left!==left)pill.style.left=left;
        if(pill.style.top!==top)pill.style.top=top;
        frame=requestAnimationFrame(follow);
      };
      follow();
    }
    _qRows(strip, width) {
      if (strip._width===width && strip._layout===strip._lastHtml && strip._shown===strip._more) return;
      strip._width=width; strip._layout=strip._lastHtml;strip._shown=strip._more;
      strip.querySelector('[data-fold-quotes]')?.remove();
      const items=Array.from(strip.children);
      for(const el of items) el.hidden=false;
      strip.style.width=width+'px';
      strip.toggleAttribute('data-open',!!strip._more);
      if(strip.scrollHeight<=60) return;
      const more=document.createElement('button');
      more.type='button';more.dataset.foldQuotes='';more.className='pqc-main';
      strip.append(more);
      more.textContent='收起';
      if(!strip._more){
        for(let i=items.length-1;i>=0 && strip.scrollHeight>60;i--){
          items[i].hidden=true;
          more.textContent='另有 '+(items.length-i)+' 条';
        }
      }
    }

    _qMessages(){
      return document.querySelectorAll('[data-history-message-id] [data-user-message-bubble], [data-history-message-id][data-user-message-bubble]');
    }
    _qId(el){
      const id=el.closest('[data-history-message-id]')?.dataset.historyMessageId;
      return id && shortHash(id);
    }
    // Only a complete mode followed by Pulse's leading quote lines qualifies.
    // The desktop renderer can turn the literal skill name into a labelled icon.
    _qMessage(raw){
      const head=grillHead(raw);
      const rest=head && raw.slice(head.n);
      if(!head || !/^[ \t]*\n\s*>/.test(rest))return {sig:this._qSig(raw),body:raw};
      const body=rest.trimStart();
      return {sig:this._qSig(head.text+'\n'+body),body,header:raw.slice(0,head.n)};
    }
    _qSending(e){
      const el=toEl(e.target);
      if(!el || e.isComposing || e.keyCode===229 || e.shiftKey || e.altKey || this.paletteOpen) return;
      if(e.type==='keydown' && e.key!=='Enter')return;
      let scopeTarget=el;
      if(e.type==='click'){
        const btn=el.closest('button');
        if(!btn||btn.disabled||btn.matches('[aria-disabled=true],[aria-hidden=true],[hidden],[inert]')||
          /stop|cancel|停止|取消/i.test(btn.ariaLabel||'')||
          !(btn.matches('[type=submit],.bg-composer-primary,[data-testid=send-button]')||/^(发送|提交|send|submit)/i.test(btn.ariaLabel||'')))return;
        // A visible send button can carry its tooltip's closed state. Keep
        // the visibility checks on its enclosing panel and composer.
        if(btn.dataset.state==='closed'){
          if(!btn.getClientRects().length)return;
          scopeTarget=btn.parentElement;
        }
      }
      const side=this.getSideChatScope(scopeTarget);
      // Never attribute a rejected side-panel event to the main draft.
      if(!side&&el.closest(SECONDARY_AREA_SEL))return;
      const ed=side?this.findSideEditorInScope(side):this.findVisibleComposerEditor();
      if(!ed || (e.type==='keydown'?!ed.contains(el):!side&&!el.closest('[data-pulse-composer=true],[data-codex-composer-root]')&&!el.contains(ed)))return;
      const blocks=this.parseQuoteBlocks(ed);
      const key=this._qKey(ed);
      if(!blocks.length){
        if(this.getEditorText(ed).trim())this._qPending.delete(key);
        return;
      }
      // A main message and a side message can have the same history ID.
      const old=new Set();
      for(const m of this._qMessages()){
        if(side?side.contains(m):!m.closest(SECONDARY_AREA_SEL))old.add(this._qId(m));
      }
      this._qPending.set(key,{ed,at:Date.now(),side:!!side,old,
        parts:blocks.map(b=>this._qSig(b.bodyText)),full:this._qMessage(this.getEditorText(ed)).sig});
      // Bubble insertion and clearing the editor can happen in either order.
      // Recover the latter without waiting for a telemetry refresh.
      const pending=this._qPending.get(key);
      const retry=i=>{
        if(this.destroyed || this._qPending.get(key)!==pending)return;
        this._qRender();
        if(i<3 && this._qPending.get(key)===pending)
          pending.timer=setTimeout(()=>retry(i+1),[140,400,900][i]);
      };
      pending.timer=setTimeout(()=>retry(0),60);
    }
    _qRead(){
      try{return new Map(JSON.parse(localStorage.getItem('pulse.quote.locations.v1')||'[]'))}catch{return new Map()}
    }
    _qRender(only){
      const now=Date.now();
      for(const [key,att] of this._qPending) if(now-att.at>90000)this._qPending.delete(key);
      if(!this._qLocations.size&&!this._qPending.size&&!this._qViews.size)return;
      for(const [host,v] of this._qViews){
        if(only && host!==only)continue;
        if(host.isConnected && this._qKey(host)===v.key && this._qId(host)===v.id && v.source.isConnected && v.sig===this._qSig(v.source.textContent) && v.wrap.isConnected && v.view.isConnected)continue;
        v.remove(); this._qViews.delete(host);
      }
      for(const host of only?[only]:this._qMessages()){
        if(this._qViews.has(host))continue;
        const id=this._qId(host);
        if(!id)continue;
        const sc=this.getSideChatScope(host);
        if(!sc&&host.closest(SECONDARY_AREA_SEL))continue;
        const key=sc?'s:'+this.getSideScopeKey(sc):'m:'+this.resolveSessionKey();
        const att=this._qPending.get(key)||(!sc&&this._qPending.get('m:ui:new'));
        const loc=shortHash(key)+'/'+id;
        let meta=this._qLocations.get(loc);
        const can=att&&!att.old.has(id)&&(!att.ed.isConnected||!this.getEditorText(att.ed).trim());
        if(!meta&&!can)continue;
        // A first message can mount before the project gets its thread ID.
        // Keep the pending receipt until it can be saved against that thread.
        if(!meta&&key==='m:ui:new')continue;
        const parts=meta?.parts||att.parts;
        if(!Array.isArray(parts)||!parts.length)continue;
        const source=host.querySelector('[data-selected-text-overlay-target],.markdown')||host.querySelector('.whitespace-pre-wrap')||host;
        // Some Codex versions render user markdown literally in p/span/br.
        // Keep hard breaks when matching those messages and leave rich media intact.
        const raw=this.getEditorText(source);
        const quotes=[...source.querySelectorAll('blockquote')].filter(n=>!n.parentElement.closest('blockquote'));
        let message=quotes.length?{sig:this._qSig(raw)}:this._qMessage(raw);
        // Preserve exact matches, including older receipts. Retry only for
        // Pulse quotes with a native copy separator, never trim user newlines.
        if(!quotes.length&&message.sig!==(meta?meta.sig:att.full)&&source.querySelector('span[data-markdown-copy]')){
          message=this._qMessage(this.getEditorText(source,true));
        }
        const {sig,body,header}=message;
        if(meta&&meta.sig!==sig)continue;
        const texts=[];
        let plain='';
        if(quotes.length){
          for(const q of quotes.slice(0,parts.length)){
            const s=q.innerText||q.textContent;
            texts.push(s.trim());
          }
        }else{
          if(!meta&&sig!==att.full)continue;
          // Keep rich messages intact. The single exception is the host's skill icon.
          const rich=[...source.querySelectorAll(':not(p,span,br)')];
          if(rich.some(el=>{
            if(header){
              for(let n=el.closest('svg')?.parentElement;n?.tagName==='SPAN'&&n!==source;n=n.parentElement){
                if(/^(?:Pulse\s*)?需求追问$/.test(n.textContent.trim()))return false;
              }
            }
            return true;
          }))continue;
          plain=body;
          for(const line of parts){
            const m=plain.match(/^(?:>[^\n]*(?:\n|$))+/);
            if(!m)break;
            texts.push(m[0].replace(/^> ?/gm,'').trim());
            plain=plain.slice(m[0].length).trimStart();
          }
        }
        if(texts.length!==parts.length||texts.some((t,i)=>this._qSig(t)!==parts[i]))continue;
        if(!meta){
          const submittedKey=this._qPending.get(key)===att?key:'m:ui:new';
          this._qPending.delete(submittedKey);
          this._qDrafts.delete(submittedKey);
          this._qLocations=this._qRead();
          this._qLocations.set(loc,{sig,parts});
          if(this._qLocations.size>400)this._qLocations.delete(this._qLocations.keys().next().value);
          try{localStorage.setItem('pulse.quote.locations.v1',JSON.stringify([...this._qLocations].slice(-400)))}catch{}
        }
        const wrap=document.createElement('div');
        wrap.className='cp-sent-refs';
        const targets=quotes.length?quotes.slice(0,parts.length):[source];
        for(const [i,t] of texts.entries()){
          const btn=document.createElement('button');
          btn.type='button';
          btn.textContent='❝ '+t.replace(/\s+/g,' ').slice(0,36)+(t.length>36?'…':'');
          btn.setAttribute('aria-expanded','false');
          const ref=quotes[i]||document.createElement('div');
          if(!quotes.length)ref.textContent=t;
          ref.setAttribute('data-cp-fold','');
          btn.onclick=()=>btn.setAttribute('aria-expanded',String(!ref.toggleAttribute('data-cp-fold')));
          wrap.append(btn);
          if(!quotes.length)wrap.append(ref);
        }
        let view=wrap;
        if(header){
          // A sibling of the reference strip keeps each toggle independent.
          // Preserve the native Markdown nodes for copy, search and teardown.
          view=document.createElement('div');
          const label=document.createElement('div');
          label.setAttribute('data-cp-grill-source','');
          label.textContent=header;
          view.append(label,wrap);
          if(plain){
            const task=document.createElement('div');
            task.textContent=plain;
            wrap.append(task);
          }
        }else if(plain)wrap.append(document.createTextNode(plain));
        targets[0].before(view);
        if(!quotes.length)source.setAttribute('data-cp-fold','');
        this._qViews.set(host,{key,id,sig:this._qSig(source.textContent),source,wrap,view,remove:()=>{view.remove();for(const n of targets)n.removeAttribute('data-cp-fold')}});
      }
    }

    // Batch 16b: Non-invasive leading Markdown quote capsule (ProseMirror multi-<p>, external Shadow pill & popover)
    isQuotePopoverOpen() {
      return Boolean(this.quotePopEl && !this.quotePopEl.hidden);
    }

    scheduleQuoteSync() {
      if (this.destroyed || this._quoteRaf) return;
      this._quoteRaf = requestAnimationFrame(() => {
        this._quoteRaf = 0;
        if (!this.destroyed) this.syncQuoteCapsules();
      });
    }

    _readPMParagraphText(p) {
      if (!p || p.tagName !== 'P') return null;
      let out = '';
      const kids = p.childNodes;
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (ch.nodeType === 3) { out += ch.nodeValue || ''; continue; }
        // Chromium may wrap the paragraph following a deleted range in a style-only span.
        if (ch.nodeName === 'SPAN' && ch.childElementCount === 0 &&
            ch.getAttributeNames().every(k => k === 'style')) {
          out += ch.textContent;
          continue;
        }
        if (ch.nodeType === 1 && ch.tagName === 'BR') {
          const isTrailing = ch.classList?.contains('ProseMirror-trailingBreak') || (i === kids.length - 1 && !out);
          if (!isTrailing) out += '\n';
          continue;
        }
        return null; // Reject inline images/attachments/widgets inside quote lines
      }
      return out.replace(/\r\n?/g, '\n');
    }

    parseQuoteBlocks(ed, restore) {
      if (!ed || !ed.isConnected || ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return [];
      const kids = Array.from(ed.children);
      if (kids.length < 2) return [];
      const receipts = new Map(this._qDrafts.get(this._qKey(ed)));
      if (!receipts.size) return [];
      const blocks = [];
      let i = 0;
      let inFence = false;
      while (i < kids.length) {
        const line0 = this._readPMParagraphText(kids[i]);
        if (line0 === null) { i++; continue; }
        // Chromium preserves a space on a blank quoted line as NBSP. Fences
        // inside a quote belong to the quote, not to the surrounding draft.
        if (line0.includes('```') && !line0.startsWith('>')) { inFence = !inFence; i++; continue; }
        if (inFence || !/^>(?:[ \t\u00a0]|$)/.test(line0)) { i++; continue; }
        const startIdx = i;
        const quoteEls = [];
        const rawLines = [];
        const bodyLines = [];
        while (i < kids.length) {
          const line = this._readPMParagraphText(kids[i]);
          if (line === null || !/^>(?:[ \t\u00a0]|$)/.test(line)) break;
          quoteEls.push(kids[i]);
          rawLines.push(line);
          bodyLines.push(line.replace(/^>[ \t\u00a0]?/, ''));
          i++;
        }
        if (!quoteEls.length) continue;
        // A completed quote must have a separator. When the final empty paragraph
        // becomes the body, keep only the fold previously established on these nodes.
        const sepEl = kids[i];
        if (!sepEl) continue;
        const bodyInSep = this._readPMParagraphText(sepEl) !== '';
        const rawQuote = rawLines.join('\n');
        const sig = this._qSig(rawQuote);
        if (!receipts.get(sig)) continue;
        const prev = this._quoteEnds.get(quoteEls[0]);
        if (bodyInSep && !(prev?.sepEl === sepEl && prev.rawQuote === rawQuote) &&
            !(restore?.bodyInSep && restore.startIdx === startIdx && restore.sig === shortHash(rawQuote))) continue;
        const endIdx = startIdx + quoteEls.length - 1;
        const bodyText = bodyLines.join('\n');
        const compactBody = bodyLines.map(s => s.trim()).filter(Boolean).join(' ');
        if (!compactBody) continue;
        receipts.set(sig,receipts.get(sig)-1);
        // A blank body still needs one typing line. Only collapse its Markdown separator.
        const hasFollow = i + 1 < kids.length;
        if (bodyInSep || !hasFollow || this._readPMParagraphText(kids[i + 1]) === '') this._quoteEnds.set(quoteEls[0], { sepEl, rawQuote });
        else this._quoteEnds.delete(quoteEls[0]);
        blocks.push({
          idx: blocks.length,
          startIdx,
          endIdx,
          sepIdx: i,
          quoteEls,
          sepEl,
          bodyInSep,
          hasFollow: !bodyInSep && hasFollow,
          rawQuote,
          bodyText,
          compactBody,
          preview: compactBody,
          lineCount: quoteEls.length
        });
        i++; // Step past blank separator
      }
      return blocks;
    }

    // Work with paragraph boundaries in the editor. A chip is only the visual
    // representation. The clipboard still gets the original Markdown lines.
    _wholeQuoteRange(ed, sel, blocks = null) {
      if (!sel?.rangeCount || sel.isCollapsed || !ed.contains(sel.anchorNode) || !ed.contains(sel.focusNode)) return null;
      const r = sel.getRangeAt(0).cloneRange();
      const selected = (blocks || this.parseQuoteBlocks(ed)).filter(b => b.quoteEls.some(p => r.intersectsNode(p)));
      if (!selected.length) return null;
      const first = selected[0], last = selected.at(-1);
      const left = first.quoteEls[0], right = last.quoteEls.at(-1);
      if (first.quoteEls.some(p => p.contains(r.startContainer)) ||
          (r.startContainer === ed && r.startOffset > first.startIdx)) r.setStart(...this._charPointIn(left, 0));
      const tail = last.quoteEls.some(p => p.contains(r.endContainer)) || last.sepEl === r.endContainer && !r.endOffset ||
        (r.endContainer === ed && r.endOffset <= last.sepIdx + (last.bodyInSep ? 0 : 1));
      if (tail) r.setEnd(...this._charPointIn(right, right.textContent.length));
      const frag = r.cloneContents();
      const rich = frag.querySelector('[contenteditable="false"],img,video,audio');
      const text = rich ? null : Array.from(frag.childNodes, n => n.nodeName === 'P'
        ? this._readPMParagraphText(n) ?? n.textContent : n.textContent).join(frag.querySelector('p') ? '\n' : '');
      // Consume the separator with a trailing quote, but never the next body.
      if (tail) {
        const next = last.bodyInSep ? last.sepEl : last.sepEl.nextElementSibling;
        const end = next || last.sepEl;
        r.setEnd(end.firstChild?.nodeType === 3 ? end.firstChild : end, 0);
      }
      return { range: r, text };
    }

    _applyQuoteRange(sel, r) {
      const current = sel.getRangeAt(0);
      if (!r.compareBoundaryPoints(Range.START_TO_START, current) && !r.compareBoundaryPoints(Range.END_TO_END, current)) return true;
      const reverse = current.endContainer === sel.anchorNode && current.endOffset === sel.anchorOffset;
      const a = [r.startContainer, r.startOffset], z = [r.endContainer, r.endOffset];
      try {
        sel.setBaseAndExtent(...(reverse ? z : a), ...(reverse ? a : z));
        return !sel.isCollapsed;
      } catch { return false; }
    }

    _selectionOverlapsEls(ed, els) {
      const sel = window.getSelection?.();
      if (!sel || sel.rangeCount === 0) return false;
      const r = sel.getRangeAt(0);
      if (!ed.contains(r.startContainer) && !ed.contains(r.endContainer)) return false;
      for (const el of els) {
        try { if (r.intersectsNode(el)) return true; } catch {}
      }
      return false;
    }

    _setQuoteSlotRule(kind, blocks) {
      // Native keyboard navigation can place a caret in a separator. Only
      // that paragraph needs a caret box, never one spacer per capsule.
      const sel = window.getSelection();
      const caretGap = sel?.isCollapsed && blocks.find(b => b.hasFollow && b.sepEl.contains(sel.anchorNode));
      const sig = blocks.length
        ? blocks.map(b => `${b.startIdx}-${b.endIdx}:${b === caretGap ? 2 : b.hasFollow ? 1 : 0}`).join(',')
        : '';
      if (this._quoteRuleSigs[kind] === sig) return false;
      this._quoteRuleSigs[kind] = sig;
      let st = this._quoteStyleEls[kind];
      if (!blocks.length) {
        if (st) st.textContent = '';
        return true;
      }
      if (!st || !st.isConnected) {
        const id = `codex-pulse-qrule-${kind}`;
        document.getElementById(id)?.remove();
        st = document.createElement('style');
        st.id = id;
        document.head.appendChild(st);
        this._quoteStyleEls[kind] = st;
      }
      const baseSel = `[data-pulse-qhost="1"][data-pulse-qslot="${kind}"]>p`;
      const parts = [];
      for (const b of blocks) {
        const last = b.endIdx + (b.hasFollow && b !== caretGap ? 2 : 1);
        parts.push(`${baseSel}:nth-child(n+${b.startIdx + 1}):nth-child(-n+${last}){height:0!important;max-height:0!important;min-height:0!important;overflow:hidden!important;margin:0!important;padding:0!important;opacity:0!important;pointer-events:none!important;border:0!important}`);
      }
      if (caretGap) {
        parts.push(`${baseSel}:nth-child(${caretGap.sepIdx + 1}){height:3px!important;min-height:0!important;line-height:3px!important;overflow:hidden!important;margin:0!important;padding:0!important}`);
      }
      st.textContent = parts.join('');
      return true;
    }

    _clearQuoteAttrs(ed, kind = '') {
      if (!ed) return;
      const slot = kind || ed.getAttribute?.('data-pulse-qslot') || '';
      if (ed.hasAttribute?.('data-pulse-qhost')) ed.removeAttribute('data-pulse-qhost');
      if (ed.hasAttribute?.('data-pulse-qslot')) ed.removeAttribute('data-pulse-qslot');
      ed.style?.removeProperty?.('--cp-qstrip-h');
      if (slot && this._quoteStyleEls[slot]) this._setQuoteSlotRule(slot, []);
    }

    _resolveActiveSideEditor() {
      const vw = window.innerWidth || 1920;
      for (const sc of document.querySelectorAll('[data-pulse-side-chat="1"]')) {
        if (sc.hasAttribute('hidden') || sc.hasAttribute('inert') || sc.hasAttribute('data-closing')) continue;
        if (sc.getAttribute('aria-hidden') === 'true' || sc.getAttribute('data-state') === 'closed') continue;
        const sr = sc.getBoundingClientRect();
        if (sr.width < 80 || sr.height < 40 || sr.left >= vw - 16 || sr.right <= 16) continue;
        const cs = getComputedStyle(sc);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) continue;
        const ed = this.findSideEditorInScope(sc);
        if (ed && this.isEditorVisible(ed)) return { sideScope: sc, ed };
      }
      return { sideScope: null, ed: null };
    }

    syncQuoteCapsules() {
      if (this.destroyed || !this.quoteLayer) return;
      const mainEd = this.findVisibleComposerEditor();
      const { sideScope, ed: sideEd } = this._resolveActiveSideEditor();
      const slots = [
        { kind: 'main', ed: mainEd, sideScope: null, composing: this._isComposing },
        { kind: 'side', ed: sideEd, sideScope, composing: this._sideComposing }
      ];
      document.querySelectorAll('[data-pulse-qhost="1"]').forEach(n => {
        if (n !== mainEd && n !== sideEd) this._clearQuoteAttrs(n);
      });
      if (this._grillPopState && !this._verifyGrillTarget(this._grillPopState)) this.closeGrillPopover(false);
      if (this._quoteState && this.isQuotePopoverOpen()) {
        const st = this._quoteState;
        const ok = st.kind === 'side'
          ? Boolean(st.sideScope?.isConnected && this.getSideScopeKey(st.sideScope) === st.sideScopeKey && st.ed === sideEd)
          : Boolean(st.ed?.isConnected && this.resolveSessionKey() === st.sessionKey && st.ed === mainEd);
        if (!ok) this.closeQuotePopover(false);
      }
      for (const s of slots) {
        const strip = this._quoteCapEls[s.kind];
        if (!strip) continue;
        const ed = s.ed;
        if (!ed || !ed.isConnected) {
          this._clearQuoteAttrs(ed, s.kind);
          strip.hidden = true;
          if (strip._lastHtml) { strip._lastHtml = ''; strip.innerHTML = ''; }
          continue;
        }
        // IME selections are transient. Retain existing folds while the text still
        // matches, but keep the usual clipping, scroll and attachment measurements.
        const hold = s.composing && strip._editor === ed && ed.hasAttribute('data-pulse-qhost');
        const grillHead = this._parseGrillHead(ed);
        const allBlocks = this.parseQuoteBlocks(ed);
        const isGrillPopHere = Boolean(this.isGrillPopoverOpen() && this._grillPopState?.ed === ed && this._grillPopState?.kind === s.kind);
        if (isGrillPopHere && (!grillHead || this._grillPopState.modeIdx !== grillHead.modeIdx)) this.closeGrillPopover(false);
        const grillActive = Boolean(grillHead && (isGrillPopHere || (hold && strip.querySelector('[data-grill-chip]')) || !this._selectionOverlapsEls(ed, grillHead.quoteEls)));
        const editSt = this.isQuotePopoverOpen() && this._quoteState?.ed === ed ? this._quoteState : null;
        const selection = window.getSelection();
        const picked = !s.composing && !selection?.isCollapsed && ed.contains(selection?.anchorNode) && ed.contains(selection?.focusNode)
          ? new Set(allBlocks.filter(b => this._selectionOverlapsEls(ed, b.quoteEls))) : null;
        const activeQuotes = allBlocks.filter(b => {
          const isEditingThis = editSt && editSt.startIdx === b.startIdx && editSt.endIdx === b.endIdx;
          return picked?.has(b) || isEditingThis || (hold && strip.querySelector('[data-qsig="' + shortHash(b.rawQuote) + '"]')) || !this._selectionOverlapsEls(ed, b.quoteEls);
        });
        const activeBlocks = grillActive ? [grillHead, ...activeQuotes] : activeQuotes;
        if (!allBlocks.length && !grillHead) {
          this._clearQuoteAttrs(ed, s.kind);
          strip.hidden = true;
          if (strip._lastHtml) { strip._lastHtml = ''; strip.innerHTML = ''; }
          continue;
        }
        // A long insertion can move the editor above the scroll viewport before
        // the first sync. Fold the paragraphs before measuring the floating strip.
        if (!activeBlocks.length) {
          this._clearQuoteAttrs(ed, s.kind);
          strip.hidden = true;
          continue;
        }
        this._setQuoteSlotRule(s.kind, activeBlocks);
        if (ed.dataset.pulseQslot !== s.kind) ed.dataset.pulseQslot = s.kind;
        if (ed.dataset.pulseQhost !== '1') ed.dataset.pulseQhost = '1';
        const compRoot = ed.closest('[data-codex-composer-root]');
        const clipEl = compRoot || ed;
        const er = ed.getBoundingClientRect(), cr = clipEl.getBoundingClientRect();
        let cut = ed.scrollTop;
        for (let n = ed.parentElement; compRoot && n; n = n.parentElement) {
          if (n.scrollTop > 0) cut += n.scrollTop;
          if (n === compRoot) break;
        }
        if (er.width < 80 || er.height < 16 || er.bottom < 0 || er.top > window.innerHeight ||
            er.top > cr.bottom - 12 || er.top < cr.top - 64 || cut >= 58) {
          strip.hidden = true;
          continue;
        }
        const maxLen = allBlocks.length > 1 ? 18 : 34;
        const curKey = s.kind === 'side' ? (s.sideScope ? this.getSideScopeKey(s.sideScope) : '') : this.resolveSessionKey();
        const grillHtml = grillActive
          ? `<div class="pqc-chip is-grill" data-grill-chip="1"><button type="button" class="pqc-main" data-grill-act="menu" data-gslot="${s.kind}" data-gkey="${esc(curKey)}" data-gmode="${grillHead.modeIdx}" aria-expanded="${isGrillPopHere}" aria-haspopup="dialog" title="${esc(grillHead.text)}" aria-label="切换需求追问档位：${grillHead.name}">${ic(GRILL_MODES[grillHead.modeIdx].icon, 13)}<span class="pqc-txt">${grillHead.name}</span>${ic('chevronDown', 11)}</button><button type="button" class="pqc-del" data-grill-act="rm" data-gslot="${s.kind}" data-gkey="${esc(curKey)}" data-gmode="${grillHead.modeIdx}" title="移除需求追问（保留正文，可 Ctrl+Z 撤销）" aria-label="移除需求追问">${ic('x', 10)}</button></div>`
          : '';
        const html = grillHtml + activeQuotes.map(b => {
          const pv = b.compactBody.slice(0, maxLen) + (b.compactBody.length > maxLen ? '…' : '');
          const meta = `${b.lineCount}行`;
          const qsig = shortHash(b.rawQuote);
          const qmeta = `data-qidx="${b.idx}" data-qsig="${qsig}" data-qkey="${esc(curKey)}" data-qspan="${b.startIdx}-${b.endIdx}"`;
          return `<div class="pqc-chip"><button type="button" class="pqc-main" ${qmeta} title="${esc(b.compactBody.slice(0, 120))}（${b.lineCount} 行 · 点击编辑）" aria-label="编辑第 ${b.idx + 1} 段引用，共 ${b.lineCount} 行">${ic('quote', 11)}<span class="pqc-txt">${esc(pv)}</span><em class="pqc-meta">${meta}</em></button><button type="button" class="pqc-del" ${qmeta} title="删除此段引用（可 Ctrl+Z 撤销）" aria-label="删除第 ${b.idx + 1} 段引用">${ic('x', 10)}</button></div>`;
        }).join('');
        if (strip._editor !== ed || strip._lastHtml !== html) {
          strip._editor = ed;
          strip._more = false;
          strip._layout = null;
          strip._lastHtml = html;
          strip.innerHTML = html;
        }
        for (const chip of strip.querySelectorAll('button.pqc-main[data-qidx]')) {
          chip.parentElement.toggleAttribute('data-picked', !!picked?.has(allBlocks[Number(chip.dataset.qidx)]));
        }
        const maxW = Math.max(120, Math.min(er.width - 4, window.innerWidth - 24));
        strip.style.left = `${Math.max(8, Math.round(er.left))}px`;
        strip.style.maxWidth = `${maxW}px`;
        const measureAttachBottom = () => {
          if (!compRoot) return 0;
          const attEl = compRoot.querySelector('[data-composer-attachments]');
          if (!attEl || !attEl.querySelector('[data-pulse-img-thumb="1"],[data-pulse-file-thumb]')) return 0;
          let maxB = 0;
          const items = attEl.querySelectorAll('[data-composer-attachments-row] > *, [data-pulse-img-rm="1"]');
          for (let i = 0; i < items.length; i++) {
            const ir = items[i].getBoundingClientRect();
            if (ir.height > 0 && ir.bottom <= er.top + 4 && ir.bottom > maxB) maxB = ir.bottom;
          }
          // Respect any visible native control bar sitting between attachments and editor
          let cur = ed;
          while (cur && cur !== compRoot) {
            let prev = cur.previousElementSibling;
            while (prev) {
              if (prev !== attEl && !prev.contains(attEl)) {
                const pr = prev.getBoundingClientRect();
                if (pr.height > 0 && pr.bottom <= er.top + 4 && pr.bottom > maxB) maxB = pr.bottom;
              }
              prev = prev.previousElementSibling;
            }
            cur = cur.parentElement;
          }
          return maxB;
        };
        const thumbBottom = measureAttachBottom();
        const baseTop = er.top + 2;
        const rawGap = thumbBottom > 0 ? (baseTop - thumbBottom) : 0;
        const targetGap = 8;
        const maxPull = Math.max(0, baseTop - (cr.top + 4));
        const pullUp = (thumbBottom > 0 && rawGap > targetGap)
          ? Math.max(0, Math.min(Math.round(rawGap - targetGap), Math.round(maxPull)))
          : 0;
        strip.hidden = false;
        this._qRows(strip,maxW);
        const stripRealH = Math.ceil(strip.offsetHeight || 24);
        const nextPad = Math.max(pullUp ? 4 : 32, Math.min(strip._more ? 152 : 66, stripRealH + 8 - pullUp)) + 'px';
        if (ed.style.getPropertyValue('--cp-qstrip-h') !== nextPad) ed.style.setProperty('--cp-qstrip-h', nextPad);
        const top = ed.getBoundingClientRect().top + 2 - ed.scrollTop;
        const minTop = Math.max(8, clipEl.getBoundingClientRect().top + 4);
        const y = Math.round(top - Math.min(pullUp, Math.max(0, top - minTop)));
        // Move with a partially scrolled editor. The rest of the strip must not
        // float above the composer or cover an attachment.
        const crop = Math.max(0, cut, minTop - 4 - y);
        strip.hidden = crop >= stripRealH;
        strip.style.clipPath = crop ? `inset(${crop}px 0 0)` : '';
        strip.style.top = `${y}px`;
      }
    }

    _quoteSliceSnap(ed, b) {
      const kids = Array.from(ed.children);
      return {
        before: kids.slice(0, b.startIdx).map(el => el.textContent || '').join('\n'),
        after: kids.slice(b.endIdx + 1).map(el => el.textContent || '').join('\n')
      };
    }

    openQuotePopover(kind = 'main', qIdx = 0, trigBtn = null) {
      const strip = this._quoteCapEls[kind];
      const { sideScope, ed: sideEd } = this._resolveActiveSideEditor();
      const ed = kind === 'side' ? sideEd : this.findVisibleComposerEditor();
      if (!ed || !this.quotePopEl || !strip || (trigBtn && strip._editor !== ed)) return false;
      const blocks = this.parseQuoteBlocks(ed);
      const info = blocks[qIdx];
      const curKey = kind === 'side' ? (sideScope ? this.getSideScopeKey(sideScope) : '') : this.resolveSessionKey();
      if (!info || (trigBtn?.dataset?.qsig && (trigBtn.dataset.qkey !== curKey || trigBtn.dataset.qsig !== shortHash(info.rawQuote) || trigBtn.dataset.qspan !== `${info.startIdx}-${info.endIdx}`))) {
        this.syncQuoteCapsules();
        return false;
      }
      this.onMenuOpen?.('quote');
      const sl = this._quoteSliceSnap(ed, info);
      this._quoteTriggerBtn = trigBtn || strip.querySelector(`button.pqc-main[data-qidx="${qIdx}"]`) || null;
      this._quoteState = {
        kind,
        ed,
        qIdx,
        startIdx: info.startIdx,
        endIdx: info.endIdx,
        beforeText: sl.before,
        afterText: sl.after,
        sideScope: kind === 'side' ? sideScope : null,
        sideScopeKey: kind === 'side' && sideScope ? this.getSideScopeKey(sideScope) : '',
        sessionKey: this.resolveSessionKey(),
        rawQuote: info.rawQuote,
        fullText: this.getEditorText(ed)
      };
      this.quotePopTa.value = info.bodyText;
      this.quotePopErr.className = 'pqe-hint';
      this.quotePopErr.innerHTML = '<kbd>Ctrl+Enter</kbd> 保存 · <kbd>Esc</kbd> 取消';
      this.quotePopLines.textContent = `${blocks.length > 1 ? `#${qIdx + 1} · ` : ''}${info.lineCount} 行`;
      this.quotePopEl.hidden = false;
      const anchor = this._quoteTriggerBtn || strip;
      const br = anchor.getBoundingClientRect();
      const pw = Math.min(440, window.innerWidth - 24);
      this.quotePopEl.style.width = `${pw}px`;
      const ph = this.quotePopEl.offsetHeight || 210;
      const left = Math.max(12, Math.min(window.innerWidth - pw - 12, Math.round(br.left)));
      const upTop = Math.round(br.top - ph - 8);
      const top = upTop >= 12 ? upTop : Math.max(12, Math.min(window.innerHeight - ph - 12, Math.round(br.bottom + 8)));
      this.quotePopEl.style.left = `${left}px`;
      this.quotePopEl.style.top = `${top}px`;
      try { this.quotePopTa.focus({ preventScroll: true }); } catch {}
      return true;
    }

    closeQuotePopover(restoreFocus = false) {
      if (!this.quotePopEl) return;
      this.quotePopEl.hidden = true;
      this.quotePopTa.value = '';
      this.quotePopErr.className = 'pqe-hint';
      this.quotePopErr.innerHTML = '<kbd>Ctrl+Enter</kbd> 保存 · <kbd>Esc</kbd> 取消';
      const trig = this._quoteTriggerBtn;
      const prevEd = this._quoteState?.ed || null;
      this._quoteState = null;
      this._quoteTriggerBtn = null;
      this.syncQuoteCapsules();
      if (restoreFocus) {
        const tgt = (trig && trig.isConnected && !trig.closest('[hidden]')) ? trig : (prevEd && prevEd.isConnected ? prevEd : null);
        try { tgt?.focus?.({ preventScroll: true }); } catch {}
      }
    }

    _matchQuoteBlock(ed, st) {
      const blocks = this.parseQuoteBlocks(ed);
      return blocks.find(b => b.startIdx === st.startIdx && b.endIdx === st.endIdx && b.rawQuote === st.rawQuote) || null;
    }

    _foldedDraftEls(ed, blocks) {
      // Match _setQuoteSlotRule. A final empty separator doubles as the typing line.
      const covered = new Set(blocks.flatMap(b => b.hasFollow ? [...b.quoteEls, b.sepEl] : b.quoteEls));
      if (this._parseGrillHead(ed)) covered.add(ed.firstElementChild);
      return covered;
    }

    _quoteCaretTarget(ed, blocks, prefer) {
      const covered = this._foldedDraftEls(ed, blocks);
      if (prefer && !covered.has(prefer)) return prefer;
      const body = Array.from(ed.children).filter(el => !covered.has(el));
      return body.find(el => el.textContent.trim()) || body[0] || blocks.at(-1)?.sepEl;
    }

    _handleQuoteUndoFold(rawTarget) {
      const u = this._lastQuoteDelUndo;
      if (!u || this.destroyed || !u.ed?.isConnected) { this._lastQuoteDelUndo = null; return false; }
      const t = toEl(rawTarget);
      if (t && !(t === u.ed || u.ed.contains(t))) return false;
      const { sideScope, ed: sideEd } = this._resolveActiveSideEditor();
      const ed = u.kind === 'side' ? sideEd : this.findVisibleComposerEditor();
      const curKey = u.kind === 'side' ? (sideScope ? this.getSideScopeKey(sideScope) : '') : this.resolveSessionKey();
      if (ed !== u.ed || curKey !== u.key || (u.kind === 'side' ? this._sideComposing : this._isComposing)) { this._lastQuoteDelUndo = null; return false; }
      const blocks = this.parseQuoteBlocks(ed, u);
      const r = blocks.find(b => b.startIdx === u.startIdx && b.endIdx === u.endIdx && shortHash(b.rawQuote) === u.sig);
      if (!r || !this._selectionOverlapsEls(ed, r.quoteEls)) { this._lastQuoteDelUndo = null; return false; }
      const next = !r.bodyInSep && ed.children[r.sepIdx + 1];
      const dest = next && !blocks.some(b => b.quoteEls.includes(next)) ? next : r.sepEl;
      this._lastQuoteDelUndo = null;
      if (!dest) return false;
      const sel = window.getSelection?.();
      if (sel) {
        const cr = document.createRange(); cr.setStart(dest.firstChild || dest, 0); cr.collapse(true);
        sel.removeAllRanges(); sel.addRange(cr);
      }
      this.syncQuoteCapsules();
      return true;
    }

    _handleQuoteBackspace(e) {
      if (this.destroyed) return;
      if (e.key !== 'Backspace') {
        this._bsHoldLock = false;
        const k = String(e.key || '').toLowerCase();
        if (this._lastQuoteDelUndo && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === 'z') {
          const tgt = e.target;
          requestAnimationFrame(() => { if (this._lastQuoteDelUndo) this._handleQuoteUndoFold(tgt); });
        }
        return;
      }
      if (!e.repeat) this._bsHoldLock = false;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (this.paletteOpen || this.isQuotePopoverOpen() || this.isGrillPopoverOpen() || e.isComposing || e.keyCode === 229 || this._isComposing || this._sideComposing) return;
      const el = toEl(e.target);
      if (!el || (!this._bsHoldLock && !el.closest?.('[data-pulse-qhost]')) || el.closest?.('button,[role="button"],[data-composer-attachments],a,#codex-pulse-root')) return;
      const sideScope = this.getSideChatScope(el);
      const kind = sideScope ? 'side' : 'main';
      const ed = sideScope ? this.findSideEditorInScope(sideScope) : this.findVisibleComposerEditor();
      if (!ed || !ed.isConnected || !(el === ed || ed.contains(el)) || ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') return;
      if (this._bsHoldLock && e.repeat) { e.preventDefault(); e.stopPropagation(); return; }
      const sel = window.getSelection?.();
      if (!sel || !sel.isCollapsed || !ed.contains(sel.anchorNode)) return;
      if (ed.getAttribute('data-pulse-qhost') !== '1') return;
      const kids = Array.from(ed.children);
      let curIdx = -1;
      for (let i = 0; i < kids.length; i++) { if (kids[i].contains(sel.anchorNode) || kids[i] === sel.anchorNode) { curIdx = i; break; } }
      if (curIdx <= 0) return;
      const curP = kids[curIdx];
      const pre = document.createRange(); pre.setStart(curP, 0); pre.setEnd(sel.anchorNode, sel.anchorOffset);
      if (pre.toString() || (curP.childElementCount && pre.cloneContents().querySelector('br:not(.ProseMirror-trailingBreak),img,video,audio,[contenteditable="false"]'))) return;
      const blocks = this.parseQuoteBlocks(ed);
      const target = blocks.find(b => (curIdx === b.sepIdx || (!b.bodyInSep && curIdx === b.sepIdx + 1)) && !this._selectionOverlapsEls(ed, b.quoteEls));
      if (!target) return;
      e.preventDefault(); e.stopPropagation();
      this._bsHoldLock = true;
      if (e.repeat) return;
      this.deleteQuoteBlock(kind, target.idx, null, curIdx === target.sepIdx + 1 ? curP : null, target.startIdx);
    }

    deleteQuoteBlock(kind = 'main', qIdx = 0, trigBtn = null, preferEl = null, preferIdx = -1) {
      const { sideScope, ed: sideEd } = this._resolveActiveSideEditor();
      const ed = kind === 'side' ? sideEd : this.findVisibleComposerEditor();
      if (!ed || (trigBtn && this._quoteCapEls[kind]?._editor !== ed) ||
          (kind === 'side' ? this._sideComposing : this._isComposing)) return false;
      const blocks = this.parseQuoteBlocks(ed);
      const cur = blocks[qIdx];
      const curKey = kind === 'side' ? (sideScope ? this.getSideScopeKey(sideScope) : '') : this.resolveSessionKey();
      if (!cur || (trigBtn?.dataset?.qsig && (trigBtn.dataset.qkey !== curKey || trigBtn.dataset.qsig !== shortHash(cur.rawQuote) || trigBtn.dataset.qspan !== `${cur.startIdx}-${cur.endIdx}`))) {
        this.syncQuoteCapsules();
        return false;
      }
      const fullBefore = this.getEditorText(ed);
      const slBefore = this._quoteSliceSnap(ed, cur);
      if (this.isQuotePopoverOpen() && this._quoteState?.ed === ed) this.closeQuotePopover(false);
      let ok = false;
      const doDelete = () => {
        this._clearQuoteAttrs(ed, kind);
        try { ed.focus({ preventScroll: true }); } catch {}
        try {
          const sel = window.getSelection?.();
          if (sel) {
            const r = document.createRange();
            const firstP = cur.quoteEls[0];
            r.setStart(firstP.firstChild || firstP, 0);
            const nextAfterSep = cur.bodyInSep ? cur.sepEl : cur.sepEl.nextElementSibling;
            if (nextAfterSep) {
              // Remove quote lines + blank separator cleanly in one undo step
              r.setEnd(nextAfterSep.firstChild || nextAfterSep, 0);
            } else {
              // Collapse a trailing quote into the single remaining editable paragraph.
              r.setEnd(cur.sepEl, 0);
            }
            sel.removeAllRanges();
            sel.addRange(r);
            ok = Boolean(document.execCommand?.('delete', false, null));
          }
        } catch {}
      };
      if (kind === 'side') this.runWithDraftInputSuppressed(doDelete);
      else doDelete();
      const afterFull = this.getEditorText(ed);
      const normTrim = s => String(s || '').replace(/^\n+|\n+$/g, '');
      const bExp = normTrim(slBefore.before), aExp = normTrim(slBefore.after);
      const lostContent = (bExp && !afterFull.includes(bExp)) || (aExp && !afterFull.includes(aExp));
      if (!ok || afterFull === fullBefore || lostContent) {
        this.syncQuoteCapsules();
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '未能安全删除引用，请在输入框内删除' });
        return false;
      }
      // Keep caret on the exact target body paragraph (fallback by index if execCommand rebuilt it) without entering folded quote or hidden grill head
      try {
        const remBlocks = this.parseQuoteBlocks(ed);
        const prefNode = (preferEl?.isConnected && ed.contains(preferEl))
          ? preferEl
          : (preferIdx >= 0 && ed.children[preferIdx] ? ed.children[preferIdx] : null);
        const safeP = this._quoteCaretTarget(ed, remBlocks, prefNode);
        const sel = window.getSelection?.();
        if (sel && safeP) {
          const cr = document.createRange();
          cr.setStart(safeP.firstChild || safeP, 0);
          cr.collapse(true);
          sel.removeAllRanges();
          sel.addRange(cr);
        }
      } catch {}
      this._lastQuoteDelUndo = {
        kind, ed, key: curKey, sig: shortHash(cur.rawQuote),
        startIdx: cur.startIdx, endIdx: cur.endIdx, bodyInSep: cur.bodyInSep
      };
      this.syncQuoteCapsules();
      this.onNotify?.({ icon: 'trash', tone: 'ok', text: '已删除引用（可 Ctrl+Z 撤销）' });
      return true;
    }

    saveQuotePopover() {
      const st = this._quoteState;
      if (!st || !this.quotePopEl || this.quotePopEl.hidden) return false;
      const body = String(this.quotePopTa.value || '').replace(/\r\n?/g, '\n');
      if (!body.trim()) {
        this.quotePopErr.className = 'pqe-err';
        this.quotePopErr.textContent = '引用为空，可用胶囊 × 按钮删除';
        return false;
      }
      const ed = st.ed;
      const scopeOk = st.kind === 'side'
        ? Boolean(st.sideScope?.isConnected && this.getSideScopeKey(st.sideScope) === st.sideScopeKey && ed?.isConnected && !this._sideComposing)
        : Boolean(ed?.isConnected && this.resolveSessionKey() === st.sessionKey && ed === this.findVisibleComposerEditor() && !this._isComposing);
      const cur = ed?.isConnected ? this._matchQuoteBlock(ed, st) : null;
      if (!scopeOk || !cur || this.getEditorText(ed) !== st.fullText) {
        this.closeQuotePopover(false);
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '引用或输入框内容已变化，未覆盖原内容' });
        return false;
      }
      const formattedLines = body.split('\n').map(l => l ? `> ${l}` : '>');
      const formatted = formattedLines.join('\n');
      if (formatted === st.rawQuote) {
        this.closeQuotePopover(true);
        return true;
      }
      let ok = false;
      const replaceScoped = () => {
        this._clearQuoteAttrs(ed, st.kind);
        try { ed.focus({ preventScroll: true }); } catch {}
        try {
          const sel = window.getSelection?.();
          if (sel) {
            const firstP = cur.quoteEls[0];
            const lastP = cur.quoteEls[cur.quoteEls.length - 1];
            const r = document.createRange();
            r.setStart(firstP.firstChild || firstP, 0);
            const lastN = lastP.lastChild;
            if (lastN && lastN.nodeType === 3) r.setEnd(lastN, lastN.nodeValue.length);
            else r.setEnd(lastP, lastP.childNodes.length);
            sel.removeAllRanges();
            sel.addRange(r);
            ok = Boolean(document.execCommand?.('insertText', false, formatted));
            if (ok) {
              this._qRemember(ed,formatted);
              const afterBlocks = this.parseQuoteBlocks(ed, { bodyInSep: cur.bodyInSep, startIdx: cur.startIdx, sig: shortHash(formatted) });
              const moved = afterBlocks.find(b => b.startIdx === st.startIdx) || null;
              const focusTgt = this._quoteCaretTarget(ed, afterBlocks, moved?.bodyInSep ? moved.sepEl : moved?.sepEl?.nextElementSibling);
              if (focusTgt) {
                const cr = document.createRange();
                cr.setStart(focusTgt.firstChild || focusTgt, 0);
                cr.collapse(true);
                sel.removeAllRanges();
                sel.addRange(cr);
              }
            }
          }
        } catch {}
      };
      if (st.kind === 'side') this.runWithDraftInputSuppressed(replaceScoped);
      else replaceScoped();
      const afterFull = this.getEditorText(ed);
      const afterMatched = this.parseQuoteBlocks(ed).find(b => b.startIdx === st.startIdx);
      const afterSl = afterMatched ? this._quoteSliceSnap(ed, afterMatched) : null;
      const intact = Boolean(ok && afterMatched && afterSl && afterSl.before === st.beforeText && afterSl.after === st.afterText);
      if (!intact && afterFull !== st.fullText) {
        // Check leniently if execCommand normalized whitespace inside non-quote siblings
        const looseOk = Boolean(ok && afterMatched && (!st.beforeText || afterFull.includes(st.beforeText)) && (!st.afterText || afterFull.includes(st.afterText)));
        if (!looseOk) {
          this.closeQuotePopover(false);
          this.onNotify?.({ icon: 'alert', tone: 'warn', text: '未能安全更新引用，请直接在输入框内编辑' });
          return false;
        }
      } else if (!intact) {
        this.closeQuotePopover(false);
        this.onNotify?.({ icon: 'alert', tone: 'warn', text: '未能安全更新引用，请直接在输入框内编辑' });
        return false;
      }
      this.closeQuotePopover(true);
      this.onNotify?.({ icon: 'check', tone: 'ok', text: '已更新引用内容' });
      return true;
    }

    destroyQuoteCapsules() {
      this._qStop?.();
      for(const type of ['click','keydown','submit']) document.removeEventListener(type,this._qAttempt,true);
      for(const v of this._qViews.values()) v.remove();
      this._qViews.clear();
      for(const a of this._qPending.values())clearTimeout(a.timer);
      this._qPending.clear();
      cancelAnimationFrame(this._quoteRaf);
      this._quoteRaf = 0;
      document.removeEventListener('pointerdown', this._onQuoteDocDown);
      document.removeEventListener('selectionchange', this._onQuoteSel);
      for (const type of ['mousedown','mousemove','mouseup','blur']) window.removeEventListener(type, this._quoteDrag, type !== 'blur');
      for (const event of ['copy','cut','keydown','beforeinput']) document.removeEventListener(event, this._quoteAction, true);
      document.removeEventListener('keydown', this._onQuoteBackspace, true);
      document.removeEventListener('keyup', this._onQuoteBsKeyUp, true);
      document.removeEventListener('input', this._onQuoteBsInput, true);
      window.removeEventListener('blur', this._onQuoteBsReset);
      this._onQuoteBsReset();
      window.removeEventListener('resize', this._onQuoteResize);
      window.removeEventListener('scroll', this._onQuoteResize, true);
      document.querySelectorAll('[data-pulse-qhost]').forEach(n => this._clearQuoteAttrs(n));
      for (const k of ['main', 'side']) {
        this._quoteStyleEls[k]?.remove();
        this._quoteStyleEls[k] = null;
        this._quoteRuleSigs[k] = '';
      }
      this.quoteLayer?.remove();
      this.quotePopEl?.remove();
      this.grillPopEl?.remove();
      this._quoteState = null;
      this._quoteTriggerBtn = null;
      this._grillPopState = null;
    }

    destroy() {
      this.destroyed = true;
      window.removeEventListener('pagehide', this._onManualCompactPageHide);
      this._releaseAllManualCompactJobs();
      this._manualCompactSuppressedTurn.clear();
      this._recentAutoCompactSubmit.clear();
      this.cancelDraftRestore();
      this.cancelPendingSubmit('destroy');
      this.cancelPendingPaste();
      this.closeQuickPalette();
      clearTimeout(this._queueConfirmTimer);
      this.draftQueue.length = 0;
      this.sessionDrafts.clear();
      this._manualOnlyDrafts.clear();
      this._sendAttemptDrafts.clear();
      this._newChatBackup = null;
      this._lastMainEd = null;
      this._queueReadySessions.clear();
      clearTimeout(this._sideChatTimer);
      clearInterval(this._sideChatPollTimer);
      this.cancelAutoSend();
      this.cancelAutoCompact(false);
      this.closeContextMenu();
      this._isComposing = false;
      this._palComposing = false;
      this._sideComposing = false;
      this._draftInputSuppressed = 0;
      document.removeEventListener('selectionchange', this._onSel);
      window.removeEventListener('focus', this._onFocus);
      this.stopDraftWatch();
      for (const type of this._composerEvents) document.removeEventListener(type, this._onComposerGuardActivity, true);
      for (const type of (this._sideCompEvents || [])) document.removeEventListener(type, this._onSideCompGuard, true);
      document.removeEventListener('focusout', this._onComposerFocusOut, true);
      document.removeEventListener('change', this._onComposerFileChange, true);
      document.removeEventListener('visibilitychange', this._onVisibilityGuard);
      window.removeEventListener('blur', this._onWindowBlurGuard);
      document.removeEventListener('keydown', this._onDraftSendKey, true);
      document.removeEventListener('keydown', this._onDraftUndoKey, true);
      this.cancelUndoSync();
      document.removeEventListener('click', this._onDraftSendClick, true);
      document.removeEventListener('submit', this._onDraftSendSubmit, true);
      document.removeEventListener('contextmenu', this._onDocContextMenu, true);
      window.removeEventListener('contextmenu', this._onAssetMenu);
      document.removeEventListener('pointerdown', this._onCtxCloseDown, true);
      window.removeEventListener('keydown', this._onCtxCloseKey, true);
      window.removeEventListener('blur', this._onCtxBlur);
      window.removeEventListener('resize', this._onCtxCloseScroll);
      document.removeEventListener('pointerdown', this._onPalDocDown);
      document.removeEventListener('keydown', this._onPalKeyCapture, true);
      document.removeEventListener('paste', this._onGrillPaste, true);
      document.removeEventListener('keydown', this._onGrillKey, true);
      document.removeEventListener('focusout', this._onGrillBlur, true);
      document.removeEventListener('pointerover', this._onSbEnter, true);
      document.removeEventListener('pointerout', this._onSbLeave, true);
      document.removeEventListener('focusin', this._onSbEnter, true);
      document.removeEventListener('focusout', this._onSbLeave, true);
      document.removeEventListener('pointerdown', this._onSbPointerDown, true);
      if (this.statusCard?.side === 'left') this.statusCard.hide();
      this.hideGrillTip();
      this.destroyQuoteCapsules?.();
      document.querySelectorAll('[data-pulse-file-thumb]').forEach(n=>n.removeAttribute('data-pulse-file-thumb'));
      document.querySelectorAll('[data-pulse-img-thumb]').forEach(n => n.removeAttribute('data-pulse-img-thumb'));
      document.querySelectorAll('[data-pulse-img-surf]').forEach(n => n.removeAttribute('data-pulse-img-surf'));
      document.querySelectorAll('[data-pulse-img-rm]').forEach(n => n.removeAttribute('data-pulse-img-rm'));
      this.syncSidebarBadges(null);
      document.querySelectorAll('.pulse-code-bar,.cp-turn-foot').forEach(n => n.remove());
      document.querySelectorAll('[data-pulse-turn-list]').forEach(p => p.removeAttribute('data-pulse-turn-list'));
      document.querySelectorAll('pre[data-pulse-code]').forEach(p => {
        p.removeAttribute('data-pulse-code');
        p.removeAttribute('data-pulse-folded');
        p.removeAttribute('data-pulse-wrap');
      });
      this.syncBadgeMotion(0, 0);
      this.hostStyle?.remove();
      this.rail?.remove();
      this.railTip?.remove();
      this.shadow.getElementById('cp-handle')?.remove();
      this.quotePill?.remove();
      this.paletteEl?.remove();
      this.queueEl?.remove();
      this.autoCompactEl?.remove();
      this.ctxMenuEl?.remove();
    }
  }

  window.__CodexPulseEnhancer = { WorkbenchEnhancerController, grillHead, grillHeads: GRILL_MODES.map(m=>[m.name,m.text,m.icon]) };
})();
