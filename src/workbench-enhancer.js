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
  const ATTACHMENT_NODE_SEL = 'img, video, audio, [data-attachment], [data-attachment-id], [data-composer-attachment], [data-file-attachment], [data-image-attachment], [data-file-id], [data-testid*="attachment" i], [data-testid*="file-chip" i], [data-testid*="image-preview" i], [aria-label*="移除附件" i], [aria-label*="删除附件" i], [aria-label*="remove attachment" i], [aria-label*="remove file" i], [aria-label*="remove image" i]';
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
    constructor({ shadowRoot, getPrompts, getTelemetry, getActiveUiThread, getGitDiff, onTriggerSlash, onSearchSessions, onQueueAutoSendChange, onBookmarksChange, onNotify, onSaveExportFile, onFeedPet, onOpenDrawer, onOpenTurnAudit, onReviewGit, onToggleFocus, onMenuOpen, onTactile, onAutoCompactToggle, onTriggerHostShortcut } = {}) {
      this.destroyed = false;
      this.shadow = shadowRoot;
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
      this._quoteRaf = 0;
      this._lastRenderedQueueKey = '';
      this.baseTitle = document.title || 'Codex';
      this.hasUnread = false;
      this.lastPhase = 'idle';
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
      st.textContent = `
        [data-pulse-turn-list="1"]{padding-bottom:var(--cp-pet-clearance,88px)!important}
        [data-pulse-turn-list="1"][data-pulse-has-turn-card="1"]{padding-bottom:0!important}
        [data-pulse-qhost="1"]{padding-top:var(--cp-qstrip-h,32px)!important;position:relative!important}
        [data-codex-composer-root] [data-composer-attachments-scroll-container]{padding:4px 12px!important}
        [data-codex-composer-root] [data-composer-attachments-row]{gap:4px!important;align-items:center!important}
        [data-codex-composer-root] [data-composer-attachments-row]>[data-pulse-img-thumb="1"]{width:34px!important;height:34px!important;min-width:34px!important;min-height:34px!important;border-radius:6px!important;flex:none!important;overflow:visible!important}
        [data-codex-composer-root] [data-composer-attachments-row]>[data-pulse-img-thumb="1"]>button:not([data-pulse-img-rm="1"]){width:100%!important;height:100%!important;border-radius:6px!important;overflow:hidden!important;display:block!important}
        [data-codex-composer-root] [data-pulse-img-surf="1"]{border-radius:6px!important;overflow:hidden!important}
        [data-codex-composer-root] [data-pulse-img-thumb="1"] [data-pulse-img-rm="1"]{top:-4px!important;right:-4px!important;width:16px!important;height:16px!important;min-width:16px!important;min-height:16px!important;z-index:3!important;border-radius:99px!important;box-shadow:0 1px 4px rgba(0,0,0,0.45)!important}
        [data-codex-composer-root] [data-pulse-img-thumb="1"]:hover [data-pulse-img-rm="1"],
        [data-codex-composer-root] [data-pulse-img-thumb="1"]:focus-within [data-pulse-img-rm="1"],
        [data-codex-composer-root] [data-pulse-img-thumb="1"] [data-pulse-img-rm="1"]:focus-visible{opacity:1!important;pointer-events:auto!important}
        [data-codex-composer-root] [data-pulse-img-thumb="1"] [data-pulse-img-rm="1"]:focus-visible{outline:2px solid var(--cp-accent,#9aa6cc)!important;outline-offset:1px!important}
        html[data-pulse-light] [data-codex-composer-root] [data-pulse-img-thumb="1"] [data-pulse-img-rm="1"]{box-shadow:0 1px 3px rgba(24,24,27,0.22)!important}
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
        form[data-pulse-edit]{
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
        /* Keep the host's status and its hover/focus hand-off intact. The two
           pseudo-elements and the loader itself stay in the original slot. */
        @keyframes cpSbWave{
          0%,100%{
            background:color-mix(in srgb,var(--sb-lit) min(100%,calc(40% + 100% * var(--cp-dots))),var(--sb-base));
            box-shadow:0 0 calc(7px * var(--cp-dots)) color-mix(in srgb,var(--cp-accent) calc(80% * var(--cp-dots)),transparent);
            scale:calc(.74 + .34 * var(--cp-dots))
          }
          50%,74%{background:var(--sb-base);box-shadow:0 0 0 transparent;scale:.74}
        }
        @media (forced-colors:none){
          html[data-pulse-sb] aside [data-sidebar-section-status]>[role="status"][data-pulse-group-dots]{
            --sb-lit:color-mix(in srgb,var(--cp-accent) 60%,white);
            --sb-base:color-mix(in srgb,var(--cp-accent) 63%,#414145);
            position:relative;pointer-events:none;
            html[data-pulse-light] &{
              --sb-lit:color-mix(in srgb,var(--cp-accent) 90%,#17171a);
              --sb-base:color-mix(in srgb,var(--cp-accent) 46%,#cacace)
            }
            &>svg,&>[data-loading-indicator]>svg{display:none!important}
            &::before,&::after,&>[data-loading-indicator]{
              content:"";display:block!important;position:absolute;left:50%;top:50%;margin:-2px;
              width:4px;height:4px;border-radius:50%;contain:none;pointer-events:none;
              background:color-mix(in srgb,var(--sb-lit) 49%,var(--sb-base));scale:.78;
              animation:none!important
            }
            &::before{translate:-5.333px 0;--sb-delay:0s}
            &::after{translate:5.333px 0;--sb-delay:-1s}
            @media (prefers-reduced-motion:no-preference){
              html[data-pulse-sb~="dots"] &::before,html[data-pulse-sb~="dots"] &::after,html[data-pulse-sb~="dots"] &>[data-loading-indicator]{
                animation:cpSbWave 2s ease-in-out var(--sb-delay,-1.5s) infinite var(--cp-playback,running)!important
              }
            }
          }
        }
        @keyframes cpSbOrbit{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
        @keyframes cpSbBreath{0%,100%{opacity:calc(1 - .32 * var(--cp-ring));transform:scale(calc(1 - .08 * var(--cp-ring)))}50%{opacity:1;transform:scale(calc(1 + .1 * var(--cp-ring)))}}
        .pulse-sb-badge{
          position:absolute;right:10px;top:50%;transform:translateY(-50%);pointer-events:none;z-index:5;
          width:15px;height:15px;display:grid;place-items:center;transition:opacity .14s ease;
        }
        .pulse-sb-badge svg{display:block}
        .pulse-sb-badge[data-group]{
          position:static;transform:none;flex:none;margin-inline-end:4px;opacity:1!important;
        }
        .pulse-sb-badge[data-pair]{width:28px;grid-template-columns:15px 8px;gap:5px}
        [data-pulse-sb-pair]:not(:hover):not(:focus-within) .ms-2{min-width:32px}
        [data-pulse-sb-group="replace"] [data-sidebar-section-status]{display:none}
        [data-pulse-sb-group="wave"]>.pulse-sb-badge[data-group]{width:8px;grid-template-columns:8px}
        [data-pulse-sb-group="wave"]>.pulse-sb-badge[data-group]::before{display:none}
        .psb-unread{
          display:block;width:7px;height:7px;box-sizing:border-box;border-radius:50%;
          background:radial-gradient(circle at 43% 38%,#f2fbff 4%,#99dcff 35%,#56adff 90%);
          border:1px solid #b9e6ff;box-shadow:0 0 5px #63baff80,0 0 9px #4998ff36;
        }
        html[data-pulse-light] .psb-unread{
          background:radial-gradient(circle at 43% 38%,#e5faff,#58b5ff 42%,#1475df);
          border-color:#236fcb;box-shadow:0 0 4px #2089e659;
        }
        .pulse-sb-badge[data-group][data-st="running"]::before{
          content:"";width:4px;height:4px;border-radius:50%;background:currentColor;
          --cp-ring:var(--cp-dots);
          box-shadow:-5px 0 currentColor,5px 0 currentColor
        }
        @media(prefers-reduced-motion:no-preference){
          html[data-pulse-sb~="dots"] .pulse-sb-badge[data-group][data-st="running"]::before{
            animation:cpSbBreath 2s ease-in-out infinite var(--cp-playback,running)
          }
        }
        .pulse-sb-badge[data-st="running"]{color:var(--cp-accent)}
        html[data-pulse-light] .pulse-sb-badge[data-st="running"] svg{filter:brightness(.75)}
        html[data-pulse-light] .pulse-sb-badge[data-st="running"] circle:first-child{stroke-opacity:.48}
        @media (prefers-reduced-motion:no-preference){
          html[data-pulse-sb~="ring"] .pulse-sb-badge[data-st="running"] .psb-arc{
            transform-origin:8px 8px;animation:cpSbOrbit calc(2.6s - 1.5s * var(--cp-ring)) linear infinite;
            opacity:calc(.55 + .45 * var(--cp-ring));stroke-width:calc(1px + .75px * var(--cp-ring))
          }
          html[data-pulse-sb~="ring"] .pulse-sb-badge[data-st="waiting"] svg{animation:cpSbBreath 2.2s ease-in-out infinite}
        }
        .pulse-sb-badge[data-st="waiting"]{color:#e5b567}
        .pulse-sb-badge[data-st="error"]{color:#ff727d}
        .pulse-sb-badge[data-st="completed"]{color:rgba(110,231,183,0.78)}
        html[data-pulse-light] .pulse-sb-badge[data-st="waiting"]{color:#b45309}
        html[data-pulse-light] .pulse-sb-badge[data-st="error"]{color:#be123c}
        html[data-pulse-light] .pulse-sb-badge[data-st="completed"]{color:#15803d}
        [data-pulse-sb-active="1"]:not(:hover):not(:focus-within) .ms-2 > div:first-child,
        [data-pulse-sb-active="1"]:not(:hover):not(:focus-within) [class*="animate-spin"]{opacity:0!important}
        [data-pulse-sb-active="1"]:hover > .pulse-sb-badge:not([data-group]),
        [data-pulse-sb-active="1"]:focus-within > .pulse-sb-badge:not([data-group]){opacity:0!important}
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
        if (edHit) { clearTimeout(this._grillAutoTimer); this._grillAutoTimer = 0; this._grillPasteAt = performance.now(); this._grillPasteEd = edHit; }
      };
      this._onGrillKey = e => {
        if (this.destroyed || this.paletteOpen || e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Escape' && this.isGrillPopoverOpen()) { e.preventDefault(); e.stopPropagation(); this.closeGrillPopover(true); return; }
        if (this._grillAutoTimer && /^(Enter|Arrow|Home|End|Page)/.test(e.key)) this.hideGrillTip();
        if (!this.grillTipEl || this.grillTipEl.hidden || !this._grillEd) return;
        if (e.key === 'Escape') { this.hideGrillTip(); return; }
        if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        const ed = this._grillEd;
        if (!ed.isConnected || (document.activeElement !== ed && !ed.contains(document.activeElement))) { this.hideGrillTip(); return; }
        if (this.expandGrillCommand(ed, this._grillSide, this._grillKey, 1)) {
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
            atEnd = Boolean(sel?.isCollapsed && sc.contains(sel.anchorNode) && this._charOffsetIn(sc, sel.anchorNode, sel.anchorOffset) === String(sc.textContent || '').length);
          }
          if (!atEnd) this.hideGrillTip();
        }
        this.scheduleQuoteSync();
      };
      document.addEventListener('selectionchange', this._onQuoteSel);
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
        // Prevent selection collapse before click handler runs
        e.preventDefault();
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
          try { navigator.clipboard?.writeText(quoted); } catch {}
          this.onNotify?.({ icon: 'check', tone: 'ok', text: '已复制引用文本' });
        } else if (this._selSideScope) {
          if (this._selSideScope.isConnected && this.getSideScopeKey(this._selSideScope) === this._selSideScopeKey) {
            const sed = this.findSideEditorInScope(this._selSideScope);
            if (sed && !this._sideComposing && this.insertIntoTargetEditor(sed, quoted, true)) {
              this.onNotify?.({ icon: 'quote', tone: 'ok', text: '已引用到侧聊输入框' });
            } else this.onNotify?.({ icon: 'alert', tone: 'warn', text: '侧聊输入框当前不可写入' });
          }
        } else {
          this.insertIntoComposer(quoted);
          this.onNotify?.({ icon: 'quote', tone: 'ok', text: '已将选中引用填入输入框' });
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
        const hasNativeOverlay = Boolean(container.closest('[data-selected-text-overlay-target]'));
        const placeBelow = hasNativeOverlay || rect.top < 54;
        this.quotePill.style.left = Math.max(12, Math.min(window.innerWidth - 196, Math.round(rect.left + rect.width / 2 - 88))) + 'px';
        this.quotePill.style.top = placeBelow
          ? Math.min(window.innerHeight - 44, Math.round(rect.bottom + 8)) + 'px'
          : Math.max(10, Math.round(rect.top - 36)) + 'px';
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

    syncGroupDots(aside) {
      const next = new Set();
      if (aside) {
        for (const status of aside.querySelectorAll('[data-sidebar-section-status]>[role="status"]')) {
          const group = status.closest('[data-sidebar-archive-motion]');
          if (!group?.querySelector('[data-app-action-sidebar-section-toggle][aria-expanded="false"]') ||
              !status.querySelector(':scope>[data-loading-indicator]') || status.querySelector('button')) continue;
          next.add(status);
          status.toggleAttribute('data-pulse-group-dots', true);
        }
      }
      this._groupDots?.forEach(el => { if (!next.has(el)) el.removeAttribute('data-pulse-group-dots'); });
      this._groupDots = next;
    }

    syncSidebarBadges(tel, force = false) {
      const aside = document.querySelector('aside.app-shell-left-panel,aside.left-nav,aside[data-pulse-left-nav="1"]') || document.querySelector('#root aside,aside');
      if (force || !this.sidebarBadges || this._sbDirty || aside !== this._lastSbAside) this.syncGroupDots(this.sidebarBadges && aside);
      const clr = n => {
        if (!n) return;
        n.querySelectorAll?.(':scope>.pulse-sb-badge').forEach(b => b.remove());
        n.removeAttribute?.('data-pulse-sb-active');
        n.removeAttribute?.('data-pulse-sb-pair');
        n.removeAttribute?.('data-pulse-sb-group');
        if (n.dataset?.cpPosSet === '1') { n.style.removeProperty('position'); delete n.dataset.cpPosSet; }
      };
      if (!this.sidebarBadges || !aside || !tel) {
        clearTimeout(this._sbExpiry);
        this._sbUnread = null;
        this._lastSbTel = null; this._lastSbAside = null; this._sbDirty = true;
        this._sbRows?.forEach(clr); this._sbRows?.clear();
        document.querySelectorAll('.pulse-sb-badge').forEach(n => n.remove());
        document.querySelectorAll('[data-pulse-sb-active],[data-cp-pos-set]').forEach(clr);
        return;
      }
      if (!force && this._lastSbTel === tel && this._lastSbAside === aside && !this._sbDirty) return;
      this._lastSbTel = tel; this._lastSbAside = aside; this._sbDirty = false;
      const s = tel.session || {}, ph = s.activePhase || 'idle', prio = { waiting: 4, error: 3, running: 2, completed: 1, idle: 0 };
      const higher = (a, b) => (prio[b] || 0) > (prio[a] || 0) ? b : a;
      const now = Date.now();
      let expiry = Infinity;
      const recent = time => {
        const end = Number(time) + 10000;
        if (!(end > now && end <= now + 10000)) return 'idle';
        expiry = Math.min(end, expiry);
        return 'completed';
      };
      const aSt = s.waitingForInput ? 'waiting' : ['thinking', 'tool', 'generating'].includes(ph) ? 'running'
        : ph === 'completed' ? recent(s.completedTurns?.at(-1)?.completedAt) : 'idle';
      const nm = v => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const normId = v => nm(v).replace(/^local:/, '');
      const pMap = new Map(), pRawCnt = new Map(), sPMap = new Map(), byId = new Map(), byT = new Map(), tCnt = new Map(), aId = normId(s.threadId);
      const projs = tel.projects || [];
      for (const p of projs) { const k = nm(p?.name); if (k) pRawCnt.set(k, (pRawCnt.get(k) || 0) + 1); }
      for (const p of projs) { const k = nm(p?.name); if (k && pRawCnt.get(k) === 1 && p.status !== 'completed') pMap.set(k, p.status || 'idle'); }
      const list = tel.sessionsList || [];
      for (const it of list) { const tk = nm(it?.title); if (tk) tCnt.set(tk, (tCnt.get(tk) || 0) + 1); }
      for (const it of list) {
        if (!it) continue;
        const st = it.waitingForInput ? 'waiting' : it.status === 'completed' ? recent(it.completedAt ?? it.updatedAt) : (it.status || 'idle');
        const ik = normId(it.threadId || it.id), tk = nm(it.title), fk = nm(it.folderName);
        if (ik) byId.set(ik, st);
        if (tk && (tCnt.get(tk) || 0) <= 1 && st !== 'idle') byT.set(tk, st);
        if (fk && (!sPMap.has(fk) || (prio[st] || 0) > (prio[sPMap.get(fk)] || 0))) sPMap.set(fk, st);
      }
      if (!s.isNewChat && aId && !byId.has(aId) && aSt !== 'idle') byId.set(aId, aSt);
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
      const TIP = { running: '运行中', waiting: '等待操作确认 / 提问', error: '任务异常，需要处理', completed: '本轮已完成', unread: '有未读回复' };
      const SVG = {
        running: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="5.6" stroke="currentColor" stroke-width="1.2" stroke-opacity=".22"/><path class="psb-arc" d="M8 2.4a5.6 5.6 0 0 1 4.85 2.8" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/><circle cx="8" cy="8" r="1.9" fill="currentColor"/></svg>',
        waiting: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><polygon points="8,2.2 13.8,8 8,13.8 2.2,8" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/></svg>',
        error: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M8 3.6v5.2" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><circle cx="8" cy="11.8" r="1" fill="currentColor"/></svg>',
        completed: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3.5 8.6 6.6 11.6 12.6 5.2" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      };
      const prev = this._sbRows || new Set(), next = new Set(), colBox = new Set();
      const put = (el, st, unread = false, flash = false, group = false) => {
        if (!el) return;
        let b = el.querySelector(':scope>.pulse-sb-badge');
        if (unread && (!st || st === 'idle')) st = 'unread';
        if (!st || st === 'idle') { clr(el); return; }
        next.add(el);
        if (el.getAttribute('data-pulse-sb-active') !== '1') el.setAttribute('data-pulse-sb-active', '1');
        if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; el.dataset.cpPosSet = '1'; }
        if (!b) { b = document.createElement('span'); b.className = 'pulse-sb-badge'; el.appendChild(b); }
        const pair = unread && st !== 'unread';
        el.toggleAttribute('data-pulse-sb-pair', pair && !group);
        if (b.dataset.st !== st || b.hasAttribute('data-pair') !== pair) {
          b.dataset.st = st;
          b.toggleAttribute('data-group', group);
          b.toggleAttribute('data-pair', pair);
          b.title = TIP[st] + (pair ? '，有未读回复' : '');
          b.setAttribute('role','img');
          b.setAttribute('aria-label', b.title);
          b.innerHTML = (group && st === 'running' ? '' : SVG[st] || '') + (unread ? '<i class="psb-unread"></i>' : '');
        }
        if (flash && document.documentElement.matches(group ? '[data-pulse-sb~="dots"]' : '[data-pulse-sb~="ring"]')
          && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
          b.querySelector('.psb-unread')?.animate({scale:[1,1.25,1],filter:['none','brightness(1.45)','none']},650);
        }
      };
      const resolveThreadSt = r => {
        const tid = normId(r.getAttribute('data-sidebar-archive-thread-id') || r.getAttribute('data-app-action-sidebar-thread-id'));
        const isC = !s.isNewChat && (r.getAttribute('aria-current') === 'page' || r.getAttribute('data-app-action-sidebar-thread-active') === 'true' || r.getAttribute('data-app-action-sidebar-thread-selected') === 'true');
        if (tid) return byId.has(tid) ? byId.get(tid) : (isC && (!aId || tid === aId) ? aSt : 'idle');
        return isC ? aSt : (byT.get(nm(r.getAttribute('data-app-action-sidebar-thread-title') || r.textContent)) || 'idle');
      };
      const wasUnread = this._sbUnread;
      const unreadIds = this._sbUnread = new Map();
      const nativeUnread = r => r.dataset.sidebarIndicator === 'unread' ||
        (!r.dataset.sidebarIndicator && Boolean(r.querySelector('.bg-unread')));
      const info = new Map();
      for (const r of tRows) {
        const key = normId(r.dataset.sidebarArchiveThreadId || r.dataset.appActionSidebarThreadId) || r;
        const unread = nativeUnread(r);
        unreadIds.set(key, unread);
        let st = resolveThreadSt(r);
        const native = r.dataset.sidebarIndicator;
        if (native === 'working') st = higher('running', st);
        if (native === 'error' || native === 'failed') st = 'error';
        if (native === 'waiting' || native === 'approval') st = 'waiting';
        if (unread && st === 'completed') st = 'idle';
        info.set(r, {st, unread, flash: unread && wasUnread?.get(key) === false});
      }
      const aggregate = (box, st, unread = false) => {
        let flash = false;
        for (const r of box?.querySelectorAll('[data-app-action-sidebar-thread-row]') || []) {
          const row = info.get(r);
          if (!row) continue;
          st = higher(st, row.st);
          unread ||= row.unread;
          flash ||= row.flash;
        }
        return {st, unread, flash};
      };
      const folders = new Map();
      pRows.forEach(r => {
        const col = isCol(r), bx = r.closest('[data-sidebar-project-container-id]');
        if (col && bx) colBox.add(bx);
        if (!col) { put(r, 'idle'); return; }
        const lbl = nm(r.getAttribute('data-app-action-sidebar-project-label') || r.textContent);
        const dup = (pCnt.get(lbl) || 0) > 1 || (pRawCnt.get(lbl) || 0) > 1;
        let st = 'idle';
        if (!dup) st = higher(pMap.get(lbl) || 'idle', sPMap.get(lbl));
        if (!bx && !dup && !s.isNewChat && nm(s.folderName) === lbl) st = higher(st, aSt);
        const summary = aggregate(bx, st === 'completed' && bx?.querySelector('[data-app-action-sidebar-thread-row]') ? 'idle' : st, nativeUnread(r));
        if (summary.unread && !bx?.querySelector('[data-app-action-sidebar-thread-row]') && st === 'completed') summary.st = 'idle';
        folders.set(r, summary);
        put(r, summary.st, summary.unread, summary.flash);
      });
      tRows.forEach(r => {
        const bx = r.closest('[data-sidebar-project-container-id]');
        if (bx && colBox.has(bx)) { put(r, 'idle'); return; }
        const item = info.get(r);
        put(r, item.st, item.unread, item.flash);
      });
      for (const toggle of aside.querySelectorAll('[data-app-action-sidebar-section-toggle][aria-expanded="false"]')) {
        const head = toggle.closest('[data-sidebar-archive-motion]');
        const box = toggle.closest('[data-app-action-sidebar-section]');
        if (!head || !box) continue;
        const slot = head.querySelector('[data-sidebar-section-status]');
        const dots = slot?.querySelector('[data-pulse-group-dots]');
        const agg = aggregate(box, dots ? 'running' : 'idle', !!slot?.querySelector('.bg-unread'));
        for (const [row, summary] of folders) if (box.contains(row)) {
          agg.st = higher(agg.st, summary.st);
          agg.unread ||= summary.unread;
          agg.flash ||= summary.flash;
        }
        if (dots && agg.st === 'running' && !agg.unread) continue;
        if (slot?.querySelector('button')) continue;
        head.dataset.pulseSbGroup = dots && agg.st === 'running' ? 'wave' : 'replace';
        put(head, agg.st, agg.unread, agg.flash, true);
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
      clearTimeout(this._sbExpiry);
      if (expiry < Infinity) this._sbExpiry = setTimeout(() => {
        if (!this.destroyed) this.syncSidebarBadges(this._lastSbTel, true);
      }, Math.max(1, expiry - Date.now()));
    }

    focusSidebarSession({ title = '', folderName = '' } = {}) {
      const aside = document.querySelector('aside.app-shell-left-panel, #root aside, aside');
      if (!aside) return { ok: false, mode: 'missing' };
      const norm = s => String(s || '').replace(/\s+/g, ' ').replace(/…+$/, '').trim().toLowerCase();
      const target = norm(title);
      const findBtn = () => {
        if (!target) return null;
        let fallback = null;
        for (const btn of aside.querySelectorAll('button[data-interactive-row-button="true"], button.nav-row')) {
          if (btn.id === 'codex-pulse-sidebar-entry') continue;
          const txt = norm(btn.textContent);
          if (!txt) continue;
          if (txt === target) return btn;
          if (!fallback && target.length >= 4 && (txt.startsWith(target) || target.startsWith(txt))) fallback = btn;
        }
        return fallback;
      };
      const hit = findBtn();
      if (hit) {
        try { hit.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch {}
        hit.click();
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
              if (retry) { try { retry.scrollIntoView({ block: 'nearest' }); } catch {} retry.click(); }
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
      if (isNowBusy) {
        this._busyThreadKey = uiKey;
      }
      const sessionQueue = this.getQueueItemsForSession(uiKey);
      if (isNowBusy) {
        this.cancelAutoSend();
        this.cancelAutoCompact(false);
        this._queueReadySessions.delete(uiKey);
        this.queueReadyHighlight = false;
        this.renderDraftQueue();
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
      if (isNowDone) this._busyThreadKey = '';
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
      if (this.destroyed || !this.autoCompactEl) return;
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
      if (!expectedKey || expectedKey !== curKey || !expectedEd || !this.canAutoSendNow(expectedKey, expectedEd)) return false;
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

    hasInlineAttachment(ed) {
      return Boolean(ed?.querySelector('img,video,audio,canvas,svg,[contenteditable="false"],[data-attachment],[data-file-attachment],[data-testid*="attachment" i]'));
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
      if (!sel?.rangeCount || sel.toString() !== snap.edSelText) return false;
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
              edSelRange = r.cloneRange();
              edSelText = !sel.isCollapsed ? sel.toString() : '';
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
      this._ctxSnap = {
        mode,
        isSide,
        sideScope: sideScope || null,
        sideScopeKey,
        sessionKey,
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
          ['compact', 'compress', '填入精简指令 /compact', 'Alt+K', false]
        ],
        code: [
          ['side-chat-code', 'panelRight', '在侧边对话中探讨此代码', 'Ctrl+Alt+S', false],
          ['bug-code', 'alert', '审阅此段代码的潜在缺陷', '', false],
          ['wrap-code', 'terminal', isCodeWrapped ? '取消代码自动换行' : '开启代码自动换行', '', false]
        ],
        composer: [
          ['grill-mode', 'compass', hasGrill ? '切换需求追问' : '需求追问', '', false],
          ['open-pal', 'zap', '打开快捷词库', 'Alt+J', false],
          ['compact', 'compress', '填入精简指令 /compact', 'Alt+K', false],
          ['restore-draft', 'reset', '恢复当前会话草稿', hasDraft ? '' : '无暂存', !hasDraft],
          ['clear-ed', 'trash', '清空输入框', '', !hasEdText]
        ],
        canvas: [
          ['open-side-chat', 'panelRight', '打开侧边对话', 'Ctrl+Alt+S', false],
          ...(turnIdx >= 0 ? [['toggle-bmark', 'star', isTurnBookmarked ? '取消本轮书签' : '收藏本轮书签', '', false]] : []),
          ['paste-ed', 'clipboard', '粘贴到主输入框', '', !canWriteMain],
          ['compact', 'compress', '填入精简指令 /compact', 'Alt+K', false],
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
      if (snap.sessionKey !== this.resolveSessionKey()) return;
      if (snap.isSide && (!snap.sideScope?.isConnected || this.getSideScopeKey(snap.sideScope) !== snap.sideScopeKey)) return;
      if (snap.mode === 'asset') {
        this.onTactile?.('tap');
        return this.runAssetAction(snap.asset, act);
      }
      if (snap.mode === 'composer' && !this.verifyEditorSnapshot(snap)) return;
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
        if (this.insertCompactCommand()) this.onTriggerSlash?.('compact');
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
      this.restoreEditorSelection(snap, true);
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
          if (!node.closest('#codex-pulse-root')) n++;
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
      const range = !isField && window.getSelection()?.rangeCount ? window.getSelection().getRangeAt(0).cloneRange() : null;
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
        if (!range || !sel?.rangeCount || !ed.contains(range.commonAncestorContainer)) return false;
        const cur = sel.getRangeAt(0);
        if (cur.startContainer === range.startContainer && cur.startOffset === range.startOffset &&
            cur.endContainer === range.endContainer && cur.endOffset === range.endOffset) return true;
        // ProseMirror can move a collapsed caret between the editor and its sole
        // empty paragraph while the native shortcut is in flight. There is only
        // one insertion point here. Never relax this for selections or inline atoms.
        const para = ed.firstChild;
        return !beforeText && range.collapsed && cur.collapsed && ed.contains(cur.startContainer) &&
          ed.childNodes.length === 1 && para?.nodeName === 'P' && para.isContentEditable &&
          (!para.childNodes.length || (para.childNodes.length === 1 && para.firstChild.nodeName === 'BR'));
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
        if (!p.finish) { cancel(); return; }
        if (!p.valid()) { cancel(); return; }
        const meta = this.inspectClipboardData(e.clipboardData);
        p.pasteMeta = meta;
        p.finish(meta.hasRealData ? 'pasted' : 'empty');
      };
      const events = ['blur', 'input', 'compositionstart'];
      p.cleanup = () => {
        clearTimeout(p.timer);
        ed.removeEventListener('paste', onPaste, true);
        for (const name of events) ed.removeEventListener(name, cancel, true);
        document.removeEventListener('visibilitychange', cancel);
      };
      ed.addEventListener('paste', onPaste, true);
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
        if (text) this.insertFallbackText(ed, snap, text);
        else if (readErr) warn('无法读取剪贴板，请使用 Ctrl+V 粘贴');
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

    getEditorText(ed) {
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
      if (this._isComposing) return false;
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
        const ok = Boolean(document.execCommand?.('insertText', false, m.text));
        if (ok) {
          st.modeIdx = modeIdx;
          if (!this._restoreBodySel(ed, prevSel)) {
            const nextP = ed.children[1];
            if (nextP) { const cr = document.createRange(); cr.setStart(nextP, 0); cr.collapse(true); sel.removeAllRanges(); sel.addRange(cr); }
          }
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
        const ok = Boolean(document.execCommand?.('delete', false));
        if (ok && !this._restoreBodySel(ed, prevSel, -1) && ed.firstElementChild) {
          const cr = document.createRange(); cr.setStart(ed.firstElementChild, 0); cr.collapse(true);
          sel.removeAllRanges(); sel.addRange(cr);
        }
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
        const ok = Boolean(document.execCommand?.('insertText', false, m.text + '\n'));
        if (ok) {
          if (!this._restoreBodySel(ed, prevSel, 1) && ed.children[1]) {
            const cr = document.createRange(); cr.setStart(ed.children[1], 0); cr.collapse(true);
            sel.removeAllRanges(); sel.addRange(cr);
          }
          this.syncQuoteCapsules();
        }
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

    handleGrillInput(e, ed, sideScope = null) {
      clearTimeout(this._grillAutoTimer);
      this._grillAutoTimer = 0;
      if (this.destroyed || !ed || this._suppressGrill || this._isComposing || this._sideComposing || e?.isComposing || e?.keyCode === 229) return false;
      if (e?.inputType === 'historyUndo' || e?.inputType === 'historyRedo') { this.hideGrillTip(); return false; }
      if (document.activeElement !== ed && !ed.contains(document.activeElement)) { this.hideGrillTip(); return false; }
      const isTa = ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT';
      const scope = this._firstGrillScope(ed);
      const txt = isTa ? String(ed.value || '') : String(scope.textContent || '');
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
          const curTxt = isTa ? String(ed.value || '') : String(scNow.textContent || '');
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
      if (!isTa && scope.querySelector?.('[contenteditable="false"],img,video,audio')) return false;
      const txt = isTa ? String(ed.value || '') : String(scope.textContent || '');
      const m = txt.match(/^(\s*)(?:\/g(?:r)?ill[\s-]me(?=\s|$)[ \t\u00a0]*|\/g(?=[ \t\u00a0]|$)[ \t\u00a0]*)/i);
      if (!m || (!GRILL_TAB_RE.test(m[0].trimEnd()) && !GRILL_RE.test(txt) && !GRILL_SP_RE.test(txt))) { this.hideGrillTip(); return false; }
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

    // Batch 16c/18a/18b: Tag strictly pure image screenshot tiles (34x34px); supports local row/tile scope for synchronous mutation tagging
    _tagSingleImgTile(tile) {
      if (!tile || tile.nodeType !== 1 || tile.closest('#codex-pulse-root')) return false;
      const img = tile.querySelector('img');
      let looksLikeShot = false;
      if (img) {
        const labelTxt = (tile.textContent || '').replace(/[×x✕✖\s]/g, '');
        if (!labelTxt) {
          looksLikeShot = Boolean(
            tile.classList?.contains('size-30.5')
            || tile.hasAttribute('data-pulse-img-thumb')
            || tile.querySelector('button > span > img')
          );
          if (!looksLikeShot) {
            const tr = tile.getBoundingClientRect();
            const ir = (tr.width >= 48 || tr.height >= 48) ? null : img.getBoundingClientRect();
            looksLikeShot = Boolean(tr.width >= 48 || tr.height >= 48 || (ir && ir.width >= 30 && ir.height >= 30));
          }
        }
      }
      let changed = false;
      if (!looksLikeShot) {
        if (tile.hasAttribute('data-pulse-img-thumb')) { tile.removeAttribute('data-pulse-img-thumb'); changed = true; }
        tile.querySelectorAll('[data-pulse-img-surf]').forEach(n => { n.removeAttribute('data-pulse-img-surf'); changed = true; });
        tile.querySelectorAll('[data-pulse-img-rm]').forEach(n => { n.removeAttribute('data-pulse-img-rm'); changed = true; });
        return changed;
      }
      if (tile.getAttribute('data-pulse-img-thumb') !== '1') { tile.setAttribute('data-pulse-img-thumb', '1'); changed = true; }
      const surf = img.closest('span');
      if (surf && tile.contains(surf) && surf.getAttribute('data-pulse-img-surf') !== '1') { surf.setAttribute('data-pulse-img-surf', '1'); changed = true; }
      Array.from(tile.children).forEach(ch => {
        if (ch.tagName === 'BUTTON' && !ch.contains(img) && ch.getAttribute('data-pulse-img-rm') !== '1') {
          ch.setAttribute('data-pulse-img-rm', '1');
          changed = true;
        }
      });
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
        if (tile.getAttribute('data-pulse-img-thumb') === '1') seen.add(tile);
      });
      document.querySelectorAll('[data-pulse-img-thumb]').forEach(n => {
        if (!seen.has(n)) {
          n.removeAttribute('data-pulse-img-thumb');
          n.querySelectorAll('[data-pulse-img-surf]').forEach(c => c.removeAttribute('data-pulse-img-surf'));
          n.querySelectorAll('[data-pulse-img-rm]').forEach(c => c.removeAttribute('data-pulse-img-rm'));
          changed = true;
        }
      });
      return changed;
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
        const prev = this._quoteEnds.get(quoteEls[0]);
        if (bodyInSep && !(prev?.sepEl === sepEl && prev.rawQuote === rawQuote) &&
            !(restore?.bodyInSep && restore.startIdx === startIdx && restore.sig === shortHash(rawQuote))) continue;
        const endIdx = startIdx + quoteEls.length - 1;
        const bodyText = bodyLines.join('\n');
        const compactBody = bodyLines.map(s => s.trim()).filter(Boolean).join(' ');
        if (!compactBody) continue;
        if (quoteEls.length === 1 && (/^\d+(?:\.\d+)?$/.test(compactBody) || /^[=<>]/.test(compactBody))) continue;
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
        const activeQuotes = allBlocks.filter(b => {
          const isEditingThis = editSt && editSt.startIdx === b.startIdx && editSt.endIdx === b.endIdx;
          return isEditingThis || (hold && strip.querySelector('[data-qsig="' + shortHash(b.rawQuote) + '"]')) || !this._selectionOverlapsEls(ed, b.quoteEls);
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
          strip._lastHtml = html;
          strip.innerHTML = html;
        }
        const maxW = Math.max(120, Math.min(er.width - 4, window.innerWidth - 24));
        strip.style.left = `${Math.max(8, Math.round(er.left))}px`;
        strip.style.maxWidth = `${maxW}px`;
        const measureAttachBottom = () => {
          if (!compRoot) return 0;
          const attEl = compRoot.querySelector('[data-composer-attachments]');
          if (!attEl || !attEl.querySelector('[data-pulse-img-thumb="1"]')) return 0;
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
        const stripRealH = Math.ceil(strip.offsetHeight || 24);
        const nextPad = Math.max(pullUp ? 4 : 32, Math.min(64, stripRealH + 8 - pullUp)) + 'px';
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

    _quoteCaretTarget(ed, blocks, prefer) {
      const covered = new Set(blocks.flatMap(b => b.bodyInSep ? b.quoteEls : [...b.quoteEls, b.sepEl]));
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
        const gh = this._parseGrillHead(ed);
        const prefNode = (preferEl?.isConnected && ed.contains(preferEl))
          ? preferEl
          : (preferIdx >= 0 && ed.children[preferIdx] ? ed.children[preferIdx] : null);
        let safeP = this._quoteCaretTarget(ed, remBlocks, prefNode);
        if (safeP && gh && safeP === gh.quoteEls[0]) safeP = ed.children[1] || safeP;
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
      cancelAnimationFrame(this._quoteRaf);
      this._quoteRaf = 0;
      document.removeEventListener('pointerdown', this._onQuoteDocDown);
      document.removeEventListener('selectionchange', this._onQuoteSel);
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
      this.hideGrillTip();
      this.destroyQuoteCapsules?.();
      document.querySelectorAll('[data-pulse-img-thumb]').forEach(n => n.removeAttribute('data-pulse-img-thumb'));
      document.querySelectorAll('[data-pulse-img-surf]').forEach(n => n.removeAttribute('data-pulse-img-surf'));
      document.querySelectorAll('[data-pulse-img-rm]').forEach(n => n.removeAttribute('data-pulse-img-rm'));
      document.querySelectorAll('.pulse-code-bar, .pulse-sb-badge, .cp-turn-foot').forEach(n => n.remove());
      document.querySelectorAll('[data-pulse-sb-active],[data-cp-pos-set]').forEach(n => {
        n.removeAttribute('data-pulse-sb-active');
        n.removeAttribute('data-pulse-sb-pair');
        n.removeAttribute('data-pulse-sb-group');
        if (n.dataset?.cpPosSet === '1') { n.style.removeProperty('position'); delete n.dataset.cpPosSet; }
      });
      document.querySelectorAll('[data-pulse-turn-list]').forEach(p => p.removeAttribute('data-pulse-turn-list'));
      document.querySelectorAll('pre[data-pulse-code]').forEach(p => {
        p.removeAttribute('data-pulse-code');
        p.removeAttribute('data-pulse-folded');
        p.removeAttribute('data-pulse-wrap');
      });
      this.syncBadgeMotion(0, 0);
      this.syncGroupDots(null);
      clearTimeout(this._sbExpiry);
      this.hostStyle?.remove();
      this.rail?.remove();
      this.railTip?.remove();
      this.quotePill?.remove();
      this.paletteEl?.remove();
      this.queueEl?.remove();
      this.autoCompactEl?.remove();
      this.ctxMenuEl?.remove();
    }
  }

  window.__CodexPulseEnhancer = { WorkbenchEnhancerController };
})();
