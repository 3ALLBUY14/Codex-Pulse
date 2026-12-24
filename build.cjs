'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { AVATAR_OVERLAY_CHECK } = require('./host/cdp-injector.cjs');

const { version: releaseVersion, displayVersion } = require('./package.json');
if (!/^\d+\.\d+\.\d+$/.test(releaseVersion)) throw new Error('Expected a numeric release version in package.json');
if (![`V${releaseVersion}`, `V${releaseVersion.replace(/\.0$/, '')}`].includes(displayVersion)) throw new Error('Unexpected display version in package.json');
const file = (...parts) => path.join(__dirname, ...parts);
const src = name => fs.readFileSync(file('src', name), 'utf8').replace(/^\uFEFF/, '');
const isIdChar = c => /[A-Za-z0-9_$\u0080-\uffff]/.test(c);
const canStartRegex = t => !t || /[(\[{,;:=!&|?+\-~*^%<>\/]$/.test(t) || /^(return|case|throw|typeof|void|delete|in|of|new|else|do|yield|await)$/.test(t);

const HARD_MAX_BUNDLE_BYTES = 900 * 1024;
const PACK_PREFIXES = ['^', '~', '`', '|', '$', '?', '@', '&', '!', '*', '+', '=', 'Q', 'J', 'Z', 'K', 'X', 'Y', 'E', 'W', 'O', 'N', 'G', 'V', 'H', 'F'];
const PACK_PREFIX_CLASS = PACK_PREFIXES.map(c => /[A-Z]/.test(c) ? c : '\\' + c).join('');
const PACK_PREFIX_RE = new RegExp(`[${PACK_PREFIX_CLASS}]`, 'g');
const PACK_DECODE_RE = new RegExp(`([${PACK_PREFIX_CLASS}])([\\s\\S])`, 'g');
const PACK_SAFE_CHARS = (() => {
  let out = '';
  for (let c = 33; c <= 126; c++) {
    const ch = String.fromCharCode(c);
    if (ch !== '"' && ch !== '\\' && !PACK_PREFIXES.includes(ch)) out += ch;
  }
  return out;
})(); // 26 prefixes × 66 JSON-safe suffixes = 1716 two-byte slots

function compactCssChunk(text, keepHostE2eTokens = false) {
  let out = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\r/g, '')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n+/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s*\{\s*/g, '{')
    .replace(/\s*\}\s*/g, '}')
    .replace(/\s*;\s*/g, ';')
    .replace(/;\}/g, '}')
    .replace(/\s*,\s*/g, ',')
    .replace(/([a-z-])\s*:\s+/gi, '$1:');
  if (keepHostE2eTokens) {
    out = out.replace(/height:16px/g, 'height: 16px').replace(/\bhr\{/g, 'hr {');
  }
  return out;
}

function compactGlslBody(raw) {
  const lines = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .split('\n')
    .map(line => {
      const s = line.trim();
      if (!s) return '';
      if (s.startsWith('#')) return s;
      return s
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s*([,;(){}])\s*/g, '$1')
        .replace(/(?<!\b(?:return|case|in|out|inout|const|uniform))\s*([=+\-*/<>!&|?:]+)\s*/g, '$1');
    })
    .filter(Boolean);
  let out = '';
  for (let k = 0; k < lines.length; k++) {
    const cur = lines[k];
    const prev = k > 0 ? lines[k - 1] : '';
    if (k === 0) { out = cur; continue; }
    if (cur.startsWith('#') || prev.startsWith('#')) out += '\n' + cur;
    else if (/[;{}]$/.test(prev) || cur.startsWith('}')) out += cur;
    else out += ' ' + cur;
  }
  return out;
}

function unpackSharedStaticCss(packed, dict) {
  const base = PACK_SAFE_CHARS.length;
  const memo = new Array(dict.length);
  const decode = s => s.replace(PACK_DECODE_RE, (_, p, c) => {
    if (p === '^' && PACK_PREFIXES.includes(c)) return c;
    const pSlot = PACK_PREFIXES.indexOf(p);
    const ci = PACK_SAFE_CHARS.indexOf(c);
    const idx = pSlot * base + ci;
    if (pSlot < 0 || ci < 0 || idx < 0 || idx >= dict.length) throw new Error(`Invalid CSS pack token: ${p}${c}`);
    if (memo[idx] === undefined) memo[idx] = decode(dict[idx]);
    return memo[idx];
  });
  return decode(packed);
}

/**
 * Lossless cross-block shared nested CSS dictionary packer.
 * Reserve only printable ASCII punctuation for the first byte of a token.
 * Dictionary entries form a strict DAG (entry k only references entries < k) and literal
 * prefixes are escaped (^ -> ^^, p -> ^p) before tokenizing, guaranteeing exact
 * byte-for-byte lossless round-trip decoding without eval/Function/dependencies.
 */
function packSharedStaticCss(blocks, maxSlots = PACK_PREFIXES.length * PACK_SAFE_CHARS.length, onProgress = null) {
  if (!Array.isArray(blocks) || !blocks.length) return { dict: [], encoded: [] };
  const base = PACK_SAFE_CHARS.length;
  const limit = Math.min(maxSlots, PACK_PREFIXES.length * base);
  const symFor = idx => PACK_PREFIXES[Math.floor(idx / base)] + PACK_SAFE_CHARS[idx % base];
  const escRaw = s => s.replace(PACK_PREFIX_RE, ch => '^' + ch);

  const strToId = new Map();
  const idToStr = [];
  const idToBytes = [];
  const intern = s => {
    let id = strToId.get(s);
    if (id === undefined) {
      id = idToStr.length;
      strToId.set(s, id);
      idToStr.push(s);
      idToBytes.push(Buffer.byteLength(s, 'utf8'));
    }
    return id;
  };

  const tokRe = /--[a-zA-Z0-9-]+|[a-zA-Z_][a-zA-Z0-9_-]*|#[0-9a-fA-F]{3,8}|\d+(?:\.\d+)?(?:px|%|em|rem|vh|vw|s|ms|deg|fr)?|[\s\S]/g;
  const streams = blocks.map(raw => {
    const arr = [];
    let m;
    tokRe.lastIndex = 0;
    while ((m = tokRe.exec(raw))) arr.push(intern(escRaw(m[0])));
    return arr;
  });

  const dict = [];
  const symIds = new Set();
  let lastProgAt = 0;

  for (let k = 0; k < limit; k++) {
    if (onProgress) {
      const nowMs = Date.now();
      if (k === 0 || k % 48 === 0 || nowMs - lastProgAt >= 350) {
        lastProgAt = nowMs;
        onProgress(k, limit);
      }
    }
    // Count 1-grams (non-symbol tokens >= 4 bytes) and 2..4-grams via compact numeric/string keys
    const counts = new Map();
    for (let sIdx = 0; sIdx < streams.length; sIdx++) {
      const st = streams[sIdx];
      const len = st.length;
      for (let i = 0; i < len; i++) {
        const t0 = st[i];
        if (idToBytes[t0] >= 4 && !symIds.has(t0)) {
          const k1 = `${t0}`;
          counts.set(k1, (counts.get(k1) || 0) + 1);
        }
        if (i + 1 < len) {
          const t1 = st[i + 1];
          const k2 = `${t0},${t1}`;
          counts.set(k2, (counts.get(k2) || 0) + 1);
          if (i + 2 < len) {
            const t2 = st[i + 2];
            const k3 = `${t0},${t1},${t2}`;
            counts.set(k3, (counts.get(k3) || 0) + 1);
            if (i + 3 < len) {
              const t3 = st[i + 3];
              const k4 = `${t0},${t1},${t2},${t3}`;
              counts.set(k4, (counts.get(k4) || 0) + 1);
            }
          }
        }
      }
    }

    let bestGain = 0;
    let bestIds = null;
    for (const [key, cnt] of counts) {
      if (cnt < 2) continue;
      const parts = key.split(',').map(Number);
      let bLen = 0;
      for (let j = 0; j < parts.length; j++) bLen += idToBytes[parts[j]];
      if (bLen <= 3) continue;
      const gain = cnt * (bLen - 2) - (bLen + 3);
      if (gain > bestGain) {
        bestGain = gain;
        bestIds = parts;
      }
    }
    if (bestGain < 6 || !bestIds) break;

    const sym = symFor(k);
    const symId = intern(sym);
    symIds.add(symId);
    let entryStr = '';
    for (let j = 0; j < bestIds.length; j++) entryStr += idToStr[bestIds[j]];
    dict.push(entryStr);

    const pLen = bestIds.length;
    const p0 = bestIds[0];
    for (let sIdx = 0; sIdx < streams.length; sIdx++) {
      const st = streams[sIdx];
      const len = st.length;
      const next = [];
      for (let i = 0; i < len; i++) {
        if (st[i] === p0 && i + pLen <= len) {
          let hit = true;
          for (let j = 1; j < pLen; j++) {
            if (st[i + j] !== bestIds[j]) { hit = false; break; }
          }
          if (hit) {
            next.push(symId);
            i += pLen - 1;
            continue;
          }
        }
        next.push(st[i]);
      }
      streams[sIdx] = next;
    }
  }

  if (onProgress) onProgress(limit, limit);
  const encoded = streams.map(st => st.map(id => idToStr[id]).join(''));
  // Mandatory exact byte-for-byte round-trip verification for every packed CSS block
  for (let i = 0; i < blocks.length; i++) {
    const decoded = unpackSharedStaticCss(encoded[i], dict);
    if (decoded !== blocks[i] || Buffer.compare(Buffer.from(decoded, 'utf8'), Buffer.from(blocks[i], 'utf8')) !== 0) {
      throw new Error(`packSharedStaticCss round-trip verification failed at block #${i}`);
    }
  }
  return { dict, encoded };
}

function buildPackerHeader(dict) {
  const base = PACK_SAFE_CHARS.length;
  const pStr = PACK_PREFIXES.join('');
  return `const __cpD=${JSON.stringify(dict)},__cpK=${JSON.stringify(PACK_SAFE_CHARS)},__cpP=${JSON.stringify(pStr)},__cpM=[],__cpU=(s,d=__cpD,m=__cpM)=>s.replace(/([${PACK_PREFIX_CLASS}])([\\s\\S])/g,(_,p,c)=>{if(p==='^'&&__cpP.includes(c))return c;const i=__cpP.indexOf(p)*${base}+__cpK.indexOf(c);return i in m?m[i]:(m[i]=__cpU(d[i],d,m));});\n`;
}

// Share frequent member keys without changing the receiver or renaming public APIs.
// Only the JS token pass may emit these aliases. CSS, strings and regexes stay literal.
// Reserve $z… for the literal pool. The most frequent keys need only two bytes.
const MEMBER_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxy';
const MEMBER_KEYS = new Map([
  'querySelector', 'querySelectorAll', 'addEventListener', 'removeEventListener',
  'getBoundingClientRect', 'removeAttribute', 'getAttribute', 'setAttribute',
  'hasAttribute', 'createElement', 'addColorStop', 'preventDefault', 'stopPropagation',
  'getElementById', 'setProperty', 'removeProperty', 'appendChild', 'createLinearGradient',
  'fillRect', 'fillStyle', 'documentElement', 'findVisibleComposerEditor', 'dataset',
  'textContent', 'isConnected', 'parentElement', 'closest', 'toFixed', 'hidden',
  'destroyed', 'innerHTML', 'isFinite', 'scaleFactor', 'includes', 'beginPath', 'length',
  'resolveSessionKey', 'windowFocused', 'getActorPalette', 'getPomodoroState',
  'contextPercent', 'innerWidth', 'innerHeight', 'toLowerCase', 'getSelection',
  'spawnSparks', 'threadId', 'createRadialGradient', 'firstElementChild',
  'getEditorText', 'telemetry', 'wallpaper', 'updatePrefs', 'isLight', 'strokeStyle',
  '_sendAttemptDrafts', 'getQueueItemsForSession', 'currency', 'renderDraftQueue',
  'useThemeChroma', 'findSideEditorInScope', 'sessionDraftGuard', 'closeQuickPalette',
  '_isComposing', 'onNotify', 'activeSessionKey', 'hasComposerAttachments', 'pauseOnBlur',
  'activeNav', 'autoCompactThreshold', 'startsWith', 'contains', 'cancelAutoSend', 'chromaSync',
  'getUniformLocation', '_sideChatPollTimer', '_sideComposing', '_pendingSubmit',
  'getSideScopeKey', 'lineWidth', 'uniform1f', 'isInSecondaryArea', 'telemetryPhase',
  'activeDiffPath', 'removeAllRanges', 'autoCompactEl', 'scheduleQuoteSync',
  'commonAncestorContainer', 'refreshRightDock', 'paletteSideScope', 'replace', 'quotaWarnPct',
  '_autoCompactHandled', 'paletteOpen', '_flightActive', '_dockTempPeek', 'sessionDrafts',
  'notifyComposerActivity', 'petFxLevel', 'forEach', 'selectedText', 'closeQuotePopover',
  'paletteTargetEd', 'rightDockCollapsed', 'insertIntoComposer', '_sceneRaf', 'attributeName',
  'paletteSearch', 'activeElement', 'setEditorText', 'resolveEffectiveTheme',
  'cancelComposerActions', 'promptFormOpen', '_autoSendSessionKey', 'height', 'render',
  'getSideChatScope', 'padStart', 'resetsAt', 'folderName', 'usedPercent', 'paletteMode',
  '_pendingPaste', 'dispatchEvent', 'editingPromptId', '__CodexPulseIcons', '_manualOnlyDrafts',
  'triggerKeystrokeBeat', 'composerRect', '__CodexPulsePixelStage', '_grillPopState',
  '__CodexPulseOptics', '_autoCompactThread', 'accessory', 'turnCardEl', 'setOverride',
  'openDropdown', 'showInlineBar', '_waterRipples',
  'createRange', 'syncQuoteCapsules', 'closeGrillPopover', '_lastHtml', 'paletteQuery',
  '_queueReadySessions', 'wallTintByAccent', 'isEditorVisible', '_taggedGreeting', 'tagName',
  '_autoCompactTimer', 'historyMeta', 'cancelAutoCompact', 'isArray', 'offsetHeight', 'inlineHost',
  'insertCompactCommand', 'closePopover', 'wallInteract', 'positionQuickPalette', 'companions',
  'cacheSavedUsd', 'selectNodeContents', '_palComposing', 'queueAutoSend', 'spawnRipple',
  '_stageOriginLeft', '_focusedComposer', 'completedTurns', '__CodexPulseSurface',
  'cancelPendingSubmit', 'refreshNativePopovers', 'wallQuality', 'wallSlotLight',
  'getActiveUiThread', '_lastRenderedQueueKey', 'subagentsCardOpen', 'petOutfits', 'bubbleMode',
  'paletteIdx', 'sideScope', 'cancelDraftRestore', 'globalAlpha', '_stageOriginTop', 'offsetWidth',
  'onOpenDashboard', 'ctxGuardEl', 'syncTurnProgressCard', 'durationMs', 'renderPopoverContent',
  '_iridSwirls', '_autoSendTimer', 'grillPopEl', 'invalidateHistorySearch', '_suppressGrill',
  'hideGrillTip', '_grillAutoTimer', 'grillTipEl', '_grillScopeKey', 'expandGrillCommand',
  'devicePixelRatio', 'overrideUntil', 'costUsd', '_sceneGlProgs', 'turnNodes', 'bookmarkStore',
  'closeContextMenu', 'nodeType', '_turnCardUserCollapsed', 'getBookmarksForCurrent', 'terminalHud',
  'showBubbles', 'wallSlotDark', 'turnAuditExpanded', 'sayEmote', 'children', 'restore',
  '_newChatBackup', 'contextHealth', 'wallVideoPaused', 'refreshWallpaperSlots',
  '_draftInputSuppressed', 'quotePopEl', 'syncNativeContextRingVisibility', 'homeCard',
  'composedPath', 'fileDiffData', 'sessionsList', '_resolveActiveSideEditor', 'matchMedia',
  'verifyEditorSnapshot', 'landedClientX', 'activeToolName', '_inlineAutoHidden', 'subagentCount',
  'rimBrightness', 'paletteEl', 'ctxMenuEl', 'clearSessionDraft', 'billableTokens',
  'startContainer', 'execCommand', 'getPrefs', 'healthCardOpen', 'onBuildHandover', 'rightReserve',
  'anchorNode', 'minutes', 'activeTurnStartedAt', 'revokeObjectURL', 'getTelemetry',
  'queueReadyHighlight', 'sessionKey', 'expandedSessionTree', 'sidebarBtn', '_sceneGl',
  '_autoScaleLastResizeAt', 'renderQuickPaletteList', 'insertIntoTargetEditor', 'sessionCacheRate',
  'runWithDraftInputSuppressed', 'parseQuoteBlocks', 'visibility', '_guardDismissedMap',
  '_dockAutoCollapsed', '_autoCompactEditor', 'draftQueue', 'cancelPendingPaste',
  'selectionStart', 'selectionEnd', 'previousElementSibling', 'writeClipboardText',
  'buildHandoverBrief', 'stageRect', 'overrideState', 'classList', 'focusMode', 'wallSlotsMeta',
  'activateWallpaperSlot', 'onTriggerHostShortcut', '_restoreTimer', '_selSideScope', 'queueExpanded',
  'pomoStats', 'subagents', '_dockFilesOpen', 'floatPos', 'openKind', '_origHostTheme',
  'exportConversationMarkdown', 'canAutoSendNow', 'showCompanions', 'renderSlider', 'composer',
  'totalCount', 'stageWidth', 'anchorMode', 'idleSince', 'activeDiffLoading', 'floatBar',
  'refreshInlineNumbers', 'orbSpinner', 'pacePercent', 'wallSlot', 'completePulseAt',
  'composerFocused', 'syncVideoPlayback', 'tokenBasis', '_quoteState', 'renderHistoryList',
  'openHistorySearch', 'expandPromptTemplate', 'getWallpaperSlots', '_lastQuoteDelUndo'
].map((key, i) => {
  const page = Math.floor(i / MEMBER_LETTERS.length);
  return [key, '$' + MEMBER_LETTERS[i % MEMBER_LETTERS.length] + (page ? (page - 1).toString(36) : '')];
}));
const MEMBER_COLLISION = new RegExp('\\$(' + [...MEMBER_KEYS.values()].map(v => v.slice(1)).join('|') + ')\\b');

// Factor repeated quoted values and property reads only at JS token boundaries.
// Select symbols by their actual UTF-8 savings, including the declaration. Do
// not rewrite object keys, directives, templates, comments or regular expressions.
function collectAliases(sources) {
  const usage = new Map();
  const count = token => {
    usage.set(token, (usage.get(token) || 0) + 1);
    return token;
  };
  const scan = createBuildContext(true, true, count);
  for (const args of sources) scan.minifySafe(...args);
  const map = new Map(), declarations = [];
  let next = 0;
  // Keep the extra dictionary compact without changing any property names.
  const used = new Set([...MEMBER_KEYS.values(), ...sources.flatMap(([s]) => s.match(/\$\w+/g) || [])]);
  const shortId = i => i < MEMBER_LETTERS.length ** 2
    ? '$' + MEMBER_LETTERS[Math.floor(i / MEMBER_LETTERS.length)] + MEMBER_LETTERS[i % MEMBER_LETTERS.length]
    : '$z' + i.toString(36);
  for (const [token, n] of usage) {
    if (n < 2) continue;
    const prop = token[0] === '.';
    let id = shortId(next);
    while (used.has(id)) id = shortId(++next);
    const ref = prop ? '[' + id + ']' : id;
    const decl = ',' + id + '=' + (prop ? JSON.stringify(token.slice(1)) : GLOBAL_READS.has(token) ? 'globalThis.' + token : token);
    if ((Buffer.byteLength(token) - ref.length) * n <= Buffer.byteLength(decl)) continue;
    map.set(token, ref);
    declarations.push(decl);
    next++;
  }
  return { entries: map, replace: token => map.get(token) || token, header: declarations.join('') };
}

// Only pool global reads in call/member positions, never property names or bindings.
const GLOBAL_READS = new Set(['Math','Number','Boolean','String','Array','Object','window','document','JSON','parseFloat']);
function createBuildContext(packCss = true, aliasMembers = packCss, intern = null) {
  const cssSlots = [];
  const cssSubSlots = [];
  const htmlSlots = [];
  const glslSlots = [];

  function compactTemplateLiteral(rawTpl, isCssPreservingHost = false, isGlslFile = false, allowCssPack = false) {
    const inner = rawTpl.slice(1, -1);
    const parts = [];
    let i = 0, n = inner.length, segStart = 0;
    while (i < n) {
      const c = inner[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '$' && inner[i + 1] === '{') {
        parts.push({ expr: false, text: inner.slice(segStart, i) });
        let j = i + 2, depth = 1;
        while (j < n && depth > 0) {
          const ch = inner[j];
          if (ch === '\\') { j += 2; continue; }
          if (ch === "'" || ch === '"') {
            const q = ch; j++;
            while (j < n && inner[j] !== q) { if (inner[j] === '\\') j++; j++; }
            j++; continue;
          }
          if (ch === '`') {
            let td = 0; j++;
            while (j < n) {
              const tc = inner[j];
              if (tc === '\\') { j += 2; continue; }
              if (td === 0 && tc === '`') break;
              if (td === 0 && tc === '$' && inner[j + 1] === '{') { td = 1; j += 2; continue; }
              if (td > 0) {
                if (tc === "'" || tc === '"') {
                  const q2 = tc; j++;
                  while (j < n && inner[j] !== q2) { if (inner[j] === '\\') j++; j++; }
                  j++; continue;
                }
                if (tc === '{') td++;
                else if (tc === '}') td--;
              }
              j++;
            }
            j++; continue;
          }
          if (ch === '{') depth++;
          else if (ch === '}') depth--;
          j++;
        }
        parts.push({ expr: true, text: inner.slice(i + 2, j - 1) });
        i = j;
        segStart = i;
        continue;
      }
      i++;
    }
    parts.push({ expr: false, text: inner.slice(segStart) });

    const staticAll = parts.filter(p => !p.expr).map(p => p.text).join('');
    const isGlslTpl = isGlslFile && (staticAll.includes('#version') || staticAll.includes('void main') || staticAll.includes('uniform '));
    if (isGlslTpl) {
      const glslRebuilt = parts.map((p, idx) => {
        if (p.expr) return '${' + minifySafe(p.text, false, false) + '}';
        const body = compactGlslBody(p.text);
        const leadNl = (idx > 0 && /^\s*\n/.test(p.text)) || (idx === 0 && body.startsWith('#') && !body.startsWith('#version'));
        const trailNl = /\n\s*$/.test(p.text);
        const out = (leadNl ? '\n' : '') + body + (trailNl ? '\n' : '');
        if (packCss && parts.length > 1 && out.length >= 96 && !out.includes('\\')) {
          const eid = glslSlots.length;
          glslSlots.push(out);
          return '${__CP_GLSL_SLOT_' + eid + '__}';
        }
        return out;
      }).join('');
      if (packCss && parts.length === 1 && !parts[0].expr && glslRebuilt.length >= 200 && !glslRebuilt.includes('\\')) {
        const eid = glslSlots.length;
        glslSlots.push(glslRebuilt);
        return { packed: true, code: `__CP_GLSL_SLOT_RAW_${eid}__` };
      }
      return '`' + glslRebuilt + '`';
    }
    const looksLikeCss = staticAll.includes('{') && staticAll.includes('}') && staticAll.includes(':')
      && !/<[a-z!/]/i.test(staticAll) && !staticAll.includes('## ') && !staticAll.includes('Codex Pulse V');
    const looksLikeHtml = !looksLikeCss
      && /<(?:div|span|button|section|header|footer|table|tr|td|th|svg|path|article|aside|ul|li|p|h[1-6]|label|input|canvas)\b/i.test(staticAll)
      && !staticAll.includes('<pre');

    const rebuilt = parts.map((p, idx) => {
      if (p.expr) return '${' + minifySafe(p.text, isCssPreservingHost, isGlslFile) + '}';
      let t = p.text.replace(/\r/g, '');
      if (looksLikeCss) {
        const hasSp = /[ \t\n]/.test(t);
        const leadSp = idx > 0 && /^[ \t\n]/.test(t);
        const trailSp = idx < parts.length - 1 && /[ \t\n]$/.test(t);
        let c = compactCssChunk(t, isCssPreservingHost);
        if (!c) {
          return (idx > 0 && idx < parts.length - 1 && hasSp) ? ' ' : '';
        }
        if (leadSp && !/^[,;})]/.test(c)) c = ' ' + c;
        if (trailSp && !/[({,:;]$/.test(c)) c = c + ' ';
        if (packCss && parts.length > 1 && c.length >= 28 && !c.includes('\\')) {
          const sid = cssSubSlots.length;
          cssSubSlots.push(c);
          return '${__CP_SUB_SLOT_' + sid + '__}';
        }
        return c;
      }
      if (looksLikeHtml) {
        t = t.replace(/\n[ \t]*/g, '\n').replace(/[ \t]*\n/g, '\n').replace(/>\n+</g, '><').replace(/>\s+</g, '><');
        t = t.replace(/\n+/g, ' ').replace(/[ \t]{2,}/g, ' ');
        if (idx === 0) t = t.replace(/^[ \t]+/, '');
        if (idx === parts.length - 1) t = t.replace(/[ \t]+$/, '');
        if (packCss && parts.length > 1 && t.length >= 32 && !t.includes('\\')) {
          const eid = htmlSlots.length;
          htmlSlots.push(t);
          return '${__CP_HTML_SLOT_' + eid + '__}';
        }
        return t;
      }
      t = t.replace(/\n[ \t]+/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n');
      return t;
    }).join('');

    if (packCss && allowCssPack && parts.length === 1 && !parts[0].expr && looksLikeCss && rebuilt.length >= 400 && !rebuilt.includes('\\')) {
      const slotId = cssSlots.length;
      cssSlots.push(rebuilt);
      return { packed: true, code: `__CP_CSS_SLOT_${slotId}__` };
    }
    return '`' + rebuilt + '`';
  }

  function minifySafe(code, isCssPreservingHost = false, isGlslFile = false) {
    let out = '', i = 0, n = code.length, prevTok = '';
    while (i < n) {
      const ch = code[i], nx = code[i + 1];
      if (ch === "'" || ch === '"') {
        const q = ch; let j = i + 1;
        while (j < n && code[j] !== q) { if (code[j] === '\\') j++; j++; }
        const s = code.slice(i, j + 1);
        // A colon following a literal may introduce a property, not an expression.
        const eligible = intern && s.length >= 5 && !s.includes('\\') && /^[([,=:+&|?!>]$/.test(prevTok)
          && !/^\s*:/.test(code.slice(j + 1));
        out += eligible ? intern(s) : s;
        prevTok = s; i = j + 1; continue;
      }
      if (ch === '`') {
        let j = i + 1, braceStack = [];
        while (j < n) {
          const c = code[j];
          if (c === '\\') { j += 2; continue; }
          if (braceStack.length === 0) {
            if (c === '`') break;
            if (c === '$' && code[j + 1] === '{') { braceStack.push(1); j += 2; continue; }
            j++; continue;
          }
          if (c === "'" || c === '"') {
            const q2 = c; j++;
            while (j < n && code[j] !== q2) { if (code[j] === '\\') j++; j++; }
            j++; continue;
          }
          if (c === '`') {
            j++;
            while (j < n && code[j] !== '`') { if (code[j] === '\\') j++; j++; }
            j++; continue;
          }
          if (c === '{') { braceStack[braceStack.length - 1]++; j++; continue; }
          if (c === '}') {
            braceStack[braceStack.length - 1]--;
            if (braceStack[braceStack.length - 1] === 0) braceStack.pop();
            j++; continue;
          }
          j++;
        }
        const canPack = prevTok === '=' || prevTok === '(' || prevTok === ',' || prevTok === ':' || prevTok === '+' || prevTok === '?' || prevTok === '[' || prevTok === 'return';
        const res = compactTemplateLiteral(code.slice(i, j + 1), isCssPreservingHost, isGlslFile, canPack);
        if (res && typeof res === 'object' && res.packed) {
          if (out.length > 0 && isIdChar(out[out.length - 1])) out += ' ';
          out += res.code;
          prevTok = ')';
        } else {
          out += res;
          prevTok = '`';
        }
        i = j + 1;
        continue;
      }
      if (ch === '/' && nx === '/') {
        let j = i + 2; while (j < n && code[j] !== '\n') j++;
        i = j; continue;
      }
      if (ch === '/' && nx === '*') {
        let j = i + 2; while (j < n && !(code[j] === '*' && code[j + 1] === '/')) j++;
        i = j + 2; continue;
      }
      if (ch === '/' && canStartRegex(prevTok)) {
        let j = i + 1, inCls = false;
        while (j < n) {
          if (code[j] === '\\') { j += 2; continue; }
          if (code[j] === '[') inCls = true;
          else if (code[j] === ']') inCls = false;
          else if (code[j] === '/' && !inCls) break;
          j++;
        }
        j++;
        while (j < n && /[a-z]/i.test(code[j])) j++;
        const s = code.slice(i, j);
        out += s; prevTok = s; i = j; continue;
      }
      if (ch === ' ' || ch === '\t' || ch === '\r') {
        let j = i + 1; while (j < n && (code[j] === ' ' || code[j] === '\t' || code[j] === '\r')) j++;
        const p = out[out.length - 1] || '', q = code[j] || '';
        if ((isIdChar(p) && isIdChar(q)) || (p === '+' && q === '+') || (p === '-' && q === '-') || (p === '/' && q === '/')) out += ' ';
        i = j; continue;
      }
      if (ch === '\n') {
        let j = i + 1; while (j < n && (code[j] === '\n' || code[j] === '\r' || code[j] === ' ' || code[j] === '\t')) j++;
        const p = out[out.length - 1] || '', q = code[j] || '';
        if (p && p !== '\n' && !/[{;,(?:\[=&|!~>]/.test(p) && !/[}\]),;?:.&|]/.test(q) && q !== '') out += '\n';
        i = j; continue;
      }
      if (isIdChar(ch)) {
        let j = i + 1; while (j < n && isIdChar(code[j])) j++;
        const w = code.slice(i, j);
        const optional = code[i - 2] === '?';
        if (aliasMembers && code[i - 1] === '.' && code[i - 2] !== '.' && (!optional || w.length > 6) && (MEMBER_KEYS.has(w) || (intern && w.length > 4))) {
          const ref = MEMBER_KEYS.has(w) ? '[' + MEMBER_KEYS.get(w) + ']' : intern('.' + w);
          // Keep ?. before a computed access; plain .name includes its own dot.
          out = (optional && ref[0] === '[' ? out : out.slice(0, -1)) + ref;
        } else if (intern && prevTok !== '.' && ((GLOBAL_READS.has(w) && /[.(]/.test(code[j] || '')) ||
          (['true','false','null'].includes(w) && !/^\s*:/.test(code.slice(j))))) {
          out += intern(w);
        } else out += w;
        prevTok = w; i = j; continue;
      }
      out += ch; prevTok = ch; i++;
    }
    return out;
  }

  return { minifySafe, cssSlots, cssSubSlots, htmlSlots, glslSlots };
}

const UNITS = [
  'pulse-icons.js',
  'atelier-shaders.js',
  'pixel-aichans.js',
  'optics-vial.js',
  'prism-surface.js',
  'workbench-enhancer.js',
  'workbench-modal.js',
  'pulse-plugin.js'
];

function buildBundle({ packCss = true, onProgress = null } = {}) {
  const sources = UNITS.map(u => {
    const code = src(u);
    const source = code.replaceAll('__PULSE_RELEASE_VERSION__', releaseVersion)
      .replaceAll('__PULSE_DISPLAY_VERSION__', displayVersion);
    return [source, u === 'prism-surface.js', u === 'atelier-shaders.js'];
  });
  const aliases = packCss ? collectAliases(sources) : null;
  const ctx = createBuildContext(packCss, packCss, aliases?.replace);
  let rawBytes = 0;
  const emitProg = (pct, label) => { if (onProgress) onProgress(Math.max(0, Math.min(100, Math.round(pct))), label); };
  emitProg(0, '读取并整理模块');
  let body = UNITS.map((u, idx) => {
    const [s] = sources[idx];
    if (packCss && MEMBER_COLLISION.test(s)) throw new Error('Member alias collision in ' + u);
    rawBytes += Buffer.byteLength(s, 'utf8');
    const out = ctx.minifySafe(...sources[idx]);
    emitProg(((idx + 1) / UNITS.length) * 12, `整理模块 ${idx + 1}/${UNITS.length}`);
    return out;
  }).join('\n;\n').replace(/\n{2,}/g, '\n');

  let packerHeader = '';
  let cssDict = [];
  let packedCssBlocks = [];
  if (packCss && ctx.cssSlots.length) {
    const cssAll = ctx.cssSlots;
    const { dict, encoded } = packSharedStaticCss(cssAll, PACK_PREFIXES.length * PACK_SAFE_CHARS.length, (cur, tot) => {
      emitProg(12 + (cur / Math.max(1, tot)) * 30, `压缩样式字典 ${cur}/${tot}`);
    });
    const candidateHeader = buildPackerHeader(dict);
    const rawCssTotal = cssAll.reduce((acc, s) => acc + Buffer.byteLength(s, 'utf8') + 2, 0);
    const packedCssTotal = Buffer.byteLength(candidateHeader, 'utf8')
      + encoded.reduce((acc, s) => acc + Buffer.byteLength(`__cpU(${JSON.stringify(s)})`, 'utf8'), 0);
    if (dict.length > 0 && packedCssTotal < rawCssTotal) {
      packerHeader = candidateHeader;
      cssDict = dict;
      packedCssBlocks = encoded.slice(0, ctx.cssSlots.length);
      for (let i = 0; i < ctx.cssSlots.length; i++) {
        body = body.replace(`__CP_CSS_SLOT_${i}__`, () => `__cpU(${JSON.stringify(encoded[i])})`);
      }
    } else {
      for (let i = 0; i < ctx.cssSlots.length; i++) {
        body = body.replace(`__CP_CSS_SLOT_${i}__`, () => '`' + ctx.cssSlots[i] + '`');
      }
    }
  }

  const packExtraPool = (slots, dictVar, memoVar, fnVar, rawTok, subTok, progBase, progSpan, progLabel) => {
    if (!packCss || !slots.length) return;
    const { dict: eDict, encoded: eEnc } = packSharedStaticCss(slots, PACK_PREFIXES.length * PACK_SAFE_CHARS.length, (cur, tot) => {
      emitProg(progBase + (cur / Math.max(1, tot)) * progSpan, `${progLabel} ${cur}/${tot}`);
    });
    const eHdr = `const ${dictVar}=${JSON.stringify(eDict)},${memoVar}=[],${fnVar}=s=>__cpU(s,${dictVar},${memoVar});\n`;
    const rawTotal = slots.reduce((acc, s) => acc + Buffer.byteLength(s, 'utf8') + 2, 0);
    const packedTotal = Buffer.byteLength(eHdr, 'utf8') + eEnc.reduce((acc, s) => acc + Buffer.byteLength(`${fnVar}(${JSON.stringify(s)})`, 'utf8'), 0);
    if (packerHeader && eDict.length > 0 && packedTotal < rawTotal) {
      packerHeader += eHdr;
      for (let i = 0; i < slots.length; i++) {
        const rawE = slots[i];
        const callE = `${fnVar}(${JSON.stringify(eEnc[i])})`;
        const useP = Buffer.byteLength(callE, 'utf8') + 3 < Buffer.byteLength(rawE, 'utf8');
        body = body.replace(`${rawTok}${i}__`, () => callE);
        body = body.replace(`\${${subTok}${i}__}`, () => useP ? `\${${callE}}` : rawE);
      }
    } else {
      for (let i = 0; i < slots.length; i++) {
        body = body.replace(`${rawTok}${i}__`, () => '`' + slots[i] + '`');
        body = body.replace(`\${${subTok}${i}__}`, () => slots[i]);
      }
    }
  };
  packExtraPool(ctx.cssSubSlots, '__cpQ', '__cpR', '__cpS', '__CP_SUB_RAW_', '__CP_SUB_SLOT_', 42, 18, '压缩子样式字典');
  packExtraPool(ctx.htmlSlots, '__cpE', '__cpN', '__cpV', '__CP_HTML_SLOT_RAW_', '__CP_HTML_SLOT_', 60, 18, '压缩模板字典');
  packExtraPool(ctx.glslSlots, '__cpG', '__cpH', '__cpW', '__CP_GLSL_SLOT_RAW_', '__CP_GLSL_SLOT_', 78, 16, '压缩着色器字典');

  emitProg(96, '校验注入包语法');
  const keys = packCss ? 'const ' + Array.from(MEMBER_KEYS, ([key, id]) => id + '=' + JSON.stringify(key)).join(',') + aliases.header + ';\n' : '';
  const bundle = `(() => {\n'use strict';\nif (${AVATAR_OVERLAY_CHECK}) return;\n${keys}${packerHeader}${body}\n})();\n`;
  new vm.Script(bundle, { filename: 'codex-pulse-inject.js' });
  emitProg(100, '构建完成');
  return {
    bundle,
    rawBytes,
    outBytes: Buffer.byteLength(bundle, 'utf8'),
    cssSlots: ctx.cssSlots,
    cssDict,
    packedCssBlocks,
    units: UNITS
  };
}

if (require.main === module) {
  const installProgress = process.argv.includes('--install-progress');
  let lastEmitPct = -1;
  let lastEmitLabel = '';
  const onProgress = installProgress ? (pct, label) => {
    if (pct === lastEmitPct && label === lastEmitLabel) return;
    lastEmitPct = pct;
    lastEmitLabel = label;
    process.stdout.write(`PROGRESS|${pct}|${label}\n`);
  } : null;
  const res = buildBundle({ packCss: true, onProgress });
  const envMaxBytes = Number(process.env.PULSE_MAX_BUNDLE_BYTES);
  const MAX_BUNDLE_BYTES = (Number.isFinite(envMaxBytes) && envMaxBytes > 0)
    ? Math.min(HARD_MAX_BUNDLE_BYTES, Math.floor(envMaxBytes))
    : HARD_MAX_BUNDLE_BYTES;
  const rawKib = (res.rawBytes / 1024).toFixed(1);
  const kib = (res.outBytes / 1024).toFixed(1);
  const maxKib = (MAX_BUNDLE_BYTES / 1024).toFixed(1);
  if (res.outBytes >= MAX_BUNDLE_BYTES) {
    console.error(`ERROR: bundle size ${kib} KiB (${res.outBytes} B) exceeds hard limit < ${maxKib} KiB (${MAX_BUNDLE_BYTES} B); refusing to write.`);
    process.exit(1);
  }

  const out = process.env.PULSE_BUNDLE_OUT ? path.resolve(process.env.PULSE_BUNDLE_OUT) : file('成品', 'codex-pulse-inject.js');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, res.bundle, 'utf8');

  const headroomKib = ((MAX_BUNDLE_BYTES - res.outBytes) / 1024).toFixed(1);
  console.log(`Codex Pulse ${displayVersion} · ${rawKib} -> ${kib} KiB (${res.units.length} modules · ${res.cssSlots.length} CSS blocks / ${res.cssDict.length} dict · headroom ${headroomKib} KiB vs ${maxKib} KiB)`);
} else {
  module.exports = {
    HARD_MAX_BUNDLE_BYTES,
    PACK_PREFIXES,
    PACK_SAFE_CHARS,
    compactCssChunk,
    packSharedStaticCss,
    unpackSharedStaticCss,
    createBuildContext,
    collectAliases,
    buildBundle
  };
}
