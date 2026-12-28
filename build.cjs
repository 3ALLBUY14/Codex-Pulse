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
const PACK_ESCAPE = '^';
const PACK_SEP = '|';
const PACK_SEP_ESC = '0';
const PACK_PREFIXES = ['~', '`', '$', '?', 'Q', 'J', 'Z', 'K', 'X', 'Y', 'W', 'V', 'U', 'H', 'O', 'B', 'G', 'D'];
const PACK_PREFIX_CLASS = PACK_PREFIXES.map(c => /[A-Z]/.test(c) ? c : '\\' + c).join('');
const PACK_ESCAPE_RE = new RegExp(`[\\^\\|${PACK_PREFIX_CLASS}]`, 'g');
const PACK_DECODE_RE = new RegExp(`(\\^|[${PACK_PREFIX_CLASS}])([\\s\\S])`, 'g');
const PACK_SAFE_CHARS = (() => {
  let out = '';
  for (let c = 32; c <= 126; c++) {
    const ch = String.fromCharCode(c);
    if (ch !== "'" && ch !== '\\' && ch !== PACK_SEP) out += ch;
  }
  return out;
})(); // 18 low-frequency prefixes × 92 single-quote-safe ASCII suffixes = 1656 two-byte slots

function jsSingleQuote(str) {
  return "'" + String(str).replace(/[\\'\n\r\u2028\u2029]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, ch => {
    if (ch === '\\') return '\\\\';
    if (ch === "'") return "\\'";
    if (ch === '\n') return '\\n';
    if (ch === '\r') return '\\r';
    return '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0');
  }) + "'";
}

function quotedByteLen(str) {
  return Buffer.byteLength(jsSingleQuote(str), 'utf8') - 2;
}

function nextNonWs(code, pos) {
  while (pos < code.length && (code[pos] === ' ' || code[pos] === '\t' || code[pos] === '\r' || code[pos] === '\n')) pos++;
  return code[pos] || '';
}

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
    if (p === PACK_ESCAPE) return c === PACK_SEP_ESC ? PACK_SEP : c;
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
 * Lossless cross-block shared nested dictionary packer.
 * '^' is reserved exclusively for escaping ('^' -> '^^', '|' -> '^0', prefix p -> '^p'),
 * '|' is reserved exclusively as the single-line dictionary entry delimiter, and
 * 18 low-frequency prefixes × 92 single-quote-safe printable ASCII suffixes provide 1656
 * two-byte DAG tokens without inflating high-frequency CSS/HTML/GLSL punctuation (= ! * + @ & ").
 * Guarantees exact byte-for-byte lossless round-trip decoding without eval/Function/dependencies.
 */
function packSharedStaticCss(blocks, maxSlots = PACK_PREFIXES.length * PACK_SAFE_CHARS.length, onProgress = null) {
  if (!Array.isArray(blocks) || !blocks.length) return { dict: [], encoded: [] };
  const base = PACK_SAFE_CHARS.length;
  const limit = Math.min(maxSlots, PACK_PREFIXES.length * base);
  const symFor = idx => PACK_PREFIXES[Math.floor(idx / base)] + PACK_SAFE_CHARS[idx % base];
  const escRaw = s => s.replace(PACK_ESCAPE_RE, ch => ch === PACK_SEP ? PACK_ESCAPE + PACK_SEP_ESC : PACK_ESCAPE + ch);
  const KEY_BASE = 65536;

  const strToId = new Map();
  const idToStr = [];
  const idToBytes = [];
  const intern = s => {
    let id = strToId.get(s);
    if (id === undefined) {
      id = idToStr.length;
      strToId.set(s, id);
      idToStr.push(s);
      idToBytes.push(quotedByteLen(s));
    }
    return id;
  };

  const tokRe = /--[a-zA-Z0-9-]+|[a-zA-Z_][a-zA-Z0-9_-]*|#[0-9a-fA-F]{3,8}|\d+(?:\.\d+)?(?:px|%|em|rem|vh|vw|s|ms|deg|fr)?|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g;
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
    const useIntKeys = idToStr.length < KEY_BASE;
    const counts1 = new Int32Array(idToStr.length);
    const counts2 = new Map();
    const last2 = new Map();
    const counts3 = new Map();
    const last3 = new Map();
    const counts4 = new Map();
    const last4 = new Map();

    let posBase = 0;
    for (let sIdx = 0; sIdx < streams.length; sIdx++) {
      const st = streams[sIdx];
      const len = st.length;
      for (let i = 0; i < len; i++) {
        const curPos = posBase + i;
        const t0 = st[i];
        if (idToBytes[t0] >= 3 && !symIds.has(t0)) counts1[t0]++;
        if (i + 1 < len) {
          const t1 = st[i + 1];
          const k2 = useIntKeys ? (t0 * KEY_BASE + t1) : `${t0},${t1}`;
          if ((last2.get(k2) || 0) <= curPos) {
            counts2.set(k2, (counts2.get(k2) || 0) + 1);
            last2.set(k2, curPos + 2);
          }
          if (i + 2 < len) {
            const t2 = st[i + 2];
            const k3 = useIntKeys ? ((t0 * KEY_BASE + t1) * KEY_BASE + t2) : `${t0},${t1},${t2}`;
            if ((last3.get(k3) || 0) <= curPos) {
              counts3.set(k3, (counts3.get(k3) || 0) + 1);
              last3.set(k3, curPos + 3);
            }
            if (i + 3 < len) {
              const t3 = st[i + 3];
              const k4 = `${t0},${t1},${t2},${t3}`;
              if ((last4.get(k4) || 0) <= curPos) {
                counts4.set(k4, (counts4.get(k4) || 0) + 1);
                last4.set(k4, curPos + 4);
              }
            }
          }
        }
      }
      posBase += len + 8;
    }

    let bestGain = 0;
    let bestIds = null;
    for (let t0 = 0; t0 < counts1.length; t0++) {
      const cnt = counts1[t0];
      if (cnt < 2) continue;
      const bLen = idToBytes[t0];
      if (bLen <= 2) continue;
      const gain = cnt * (bLen - 2) - (bLen + 1);
      if (gain > bestGain) { bestGain = gain; bestIds = [t0]; }
    }
    for (const [k2, cnt] of counts2) {
      if (cnt < 2) continue;
      let t0, t1;
      if (useIntKeys) { t1 = k2 % KEY_BASE; t0 = (k2 - t1) / KEY_BASE; }
      else { [t0, t1] = k2.split(',').map(Number); }
      const bLen = idToBytes[t0] + idToBytes[t1];
      if (bLen <= 2) continue;
      const gain = cnt * (bLen - 2) - (bLen + 1);
      if (gain > bestGain) { bestGain = gain; bestIds = [t0, t1]; }
    }
    for (const [k3, cnt] of counts3) {
      if (cnt < 2) continue;
      let t0, t1, t2;
      if (useIntKeys) {
        t2 = k3 % KEY_BASE;
        const rem = (k3 - t2) / KEY_BASE;
        t1 = rem % KEY_BASE;
        t0 = (rem - t1) / KEY_BASE;
      } else { [t0, t1, t2] = k3.split(',').map(Number); }
      const bLen = idToBytes[t0] + idToBytes[t1] + idToBytes[t2];
      if (bLen <= 2) continue;
      const gain = cnt * (bLen - 2) - (bLen + 1);
      if (gain > bestGain) { bestGain = gain; bestIds = [t0, t1, t2]; }
    }
    for (const [k4, cnt] of counts4) {
      if (cnt < 2) continue;
      const parts = k4.split(',').map(Number);
      const bLen = idToBytes[parts[0]] + idToBytes[parts[1]] + idToBytes[parts[2]] + idToBytes[parts[3]];
      if (bLen <= 2) continue;
      const gain = cnt * (bLen - 2) - (bLen + 1);
      if (gain > bestGain) { bestGain = gain; bestIds = parts; }
    }
    if (bestGain < 2 || !bestIds) break;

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

  let encoded = streams.map(st => st.map(id => idToStr[id]).join(''));

  // Lossless post-pass: inline any dictionary entry that became unused or unprofitable
  // after later entries absorbed its occurrences, then compactly renumber surviving slots.
  let finalDict = dict;
  if (dict.length > 0) {
    const refs = new Int32Array(dict.length);
    const alive = new Uint8Array(dict.length).fill(1);
    const addRefs = (str, delta) => {
      PACK_DECODE_RE.lastIndex = 0;
      let m;
      while ((m = PACK_DECODE_RE.exec(str))) {
        if (m[1] === PACK_ESCAPE) continue;
        const idx = PACK_PREFIXES.indexOf(m[1]) * base + PACK_SAFE_CHARS.indexOf(m[2]);
        if (idx >= 0 && idx < dict.length) refs[idx] += delta;
      }
    };
    for (let i = 0; i < encoded.length; i++) addRefs(encoded[i], 1);
    for (let i = 0; i < dict.length; i++) addRefs(dict[i], 1);

    const inlineSym = (str, targetSym, rep) => str.includes(targetSym)
      ? str.replace(PACK_DECODE_RE, (m, p) => (p !== PACK_ESCAPE && m === targetSym) ? rep : m)
      : str;

    let pruned = false;
    for (let k = dict.length - 1; k >= 0; k--) {
      const r = refs[k];
      const bLen = quotedByteLen(dict[k]);
      if (r <= 0 || r * (bLen - 2) <= bLen + 1) {
        alive[k] = 0;
        pruned = true;
        if (r !== 1) addRefs(dict[k], r - 1);
        if (r > 0) {
          const targetSym = symFor(k);
          const rep = dict[k];
          for (let j = k + 1; j < dict.length; j++) {
            if (alive[j]) dict[j] = inlineSym(dict[j], targetSym, rep);
          }
          for (let i = 0; i < encoded.length; i++) {
            encoded[i] = inlineSym(encoded[i], targetSym, rep);
          }
        }
      }
    }

    if (pruned) {
      const remap = new Int32Array(dict.length).fill(-1);
      const nextDict = [];
      for (let k = 0; k < dict.length; k++) {
        if (!alive[k]) continue;
        remap[k] = nextDict.length;
        nextDict.push(dict[k]);
      }
      const renumber = str => str.replace(PACK_DECODE_RE, (m, p, c) => {
        if (p === PACK_ESCAPE) return m;
        const oldIdx = PACK_PREFIXES.indexOf(p) * base + PACK_SAFE_CHARS.indexOf(c);
        const newIdx = remap[oldIdx];
        if (newIdx < 0) throw new Error(`Prune remap missed slot #${oldIdx}`);
        return symFor(newIdx);
      });
      for (let i = 0; i < nextDict.length; i++) nextDict[i] = renumber(nextDict[i]);
      encoded = encoded.map(renumber);
      finalDict = nextDict;
    }
  }

  if (onProgress) onProgress(limit, limit);
  if (finalDict.some(e => e.includes(PACK_SEP))) {
    throw new Error('packSharedStaticCss generated entry containing separator');
  }
  // Mandatory exact byte-for-byte round-trip verification for every packed block
  for (let i = 0; i < blocks.length; i++) {
    const decoded = unpackSharedStaticCss(encoded[i], finalDict);
    if (decoded !== blocks[i] || Buffer.compare(Buffer.from(decoded, 'utf8'), Buffer.from(blocks[i], 'utf8')) !== 0) {
      throw new Error(`packSharedStaticCss round-trip verification failed at block #${i}`);
    }
  }
  return { dict: finalDict, encoded };
}

function buildPackerHeader(dict) {
  const base = PACK_SAFE_CHARS.length;
  const pStr = PACK_PREFIXES.join('');
  return `const __cpD=${jsSingleQuote(dict.join(PACK_SEP))}.split('|'),__cpK=${jsSingleQuote(PACK_SAFE_CHARS)},__cpP=${jsSingleQuote(pStr)},__cpM=[],__cpU=(s,d=__cpD,m=__cpM)=>s.replace(/(\\^|[${PACK_PREFIX_CLASS}])([\\s\\S])/g,(_,p,c)=>{if(p==='^')return c==='0'?'|':c;const i=__cpP.indexOf(p)*${base}+__cpK.indexOf(c);return i in m?m[i]:(m[i]=__cpU(d[i],d,m));});\n`;
}

// Share frequent member keys without changing the receiver or renaming public APIs.
// Only the JS token pass may emit these aliases. CSS, strings and regexes stay literal.
// Keep the 51 highest-frequency properties in two-byte slots ($A..$y); remaining
// properties (>=5 chars) compete dynamically in collectAliases by actual UTF-8 savings.
const MEMBER_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxy';
const MEMBER_KEYS = new Map([
  'length', 'style', 'querySelector', 'querySelectorAll', 'dataset', 'classList',
  'addEventListener', 'removeEventListener', 'createElement', 'getBoundingClientRect',
  'setAttribute', 'removeAttribute', 'getAttribute', 'hasAttribute', 'appendChild',
  'textContent', 'innerHTML', 'hidden', 'closest', 'parentElement', 'isConnected',
  'fillStyle', 'fillRect', 'strokeStyle', 'beginPath', 'addColorStop', 'lineWidth',
  'restore', 'stroke', 'round', 'floor', 'toFixed', 'includes', 'replace', 'slice',
  'split', 'forEach', 'filter', 'startsWith', 'toLowerCase', 'preventDefault',
  'stopPropagation', 'documentElement', 'setProperty', 'removeProperty', 'width',
  'height', 'value', 'target', 'className', 'render'
].map((key, i) => {
  const page = Math.floor(i / MEMBER_LETTERS.length);
  return [key, '$' + MEMBER_LETTERS[i % MEMBER_LETTERS.length] + (page ? (page - 1).toString(36) : '')];
}));
const MEMBER_COLLISION = new RegExp('\\$(?:' + [...MEMBER_KEYS.values()].map(v => v.slice(1)).join('|') + ')\\b');

const ALIAS_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_';
const EXTRA_TWO_BYTE_IDS = ['$0', '$1', '$2', '$3', '$4', '$5', '$6', '$7', '$8', '$9', '$_', '$z'];

// Only pool global reads in call/member positions, never property names or bindings.
const GLOBAL_READS = new Set(['Math', 'Number', 'Boolean', 'String', 'Array', 'Object', 'window', 'document', 'JSON', 'parseFloat']);
const NON_METHOD_KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'with', 'return', 'throw', 'typeof', 'void',
  'delete', 'new', 'in', 'of', 'case', 'else', 'do', 'yield', 'await', 'function', 'catch'
]);

// Single-pass O(n) lexical scan for local bindings (declarations, function/method/
// catch/arrow parameters, destructured/rest bindings) that shadow any global in globalSet.
function collectShadowedGlobals(code, globalSet, shadowed) {
  const n = code.length;
  let i = 0, prev = '', prevPrev = '';
  const parenStack = [];
  const tplBraces = [];
  let declNest = -1, declInit = false, declParen = 0, declBraceDepth = 0;

  const isWs = c => c === ' ' || c === '\t' || c === '\r' || c === '\n';
  const nextNonWsIdx = pos => { while (pos < n && isWs(code[pos])) pos++; return pos; };
  const pushTok = t => { prevPrev = prev; prev = t; };

  while (i < n) {
    const ch = code[i], nx = code[i + 1];
    if (isWs(ch)) {
      if (ch === '\n' && declNest >= 0 && declInit && declBraceDepth === 0 && parenStack.length === declParen) {
        declNest = -1; declInit = false;
      }
      i++; continue;
    }
    if (ch === '/' && nx === '/') {
      i += 2; while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && nx === '*') {
      i += 2; while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2; continue;
    }
    if (ch === "'" || ch === '"') {
      const q = ch; i++;
      while (i < n && code[i] !== q) { if (code[i] === '\\') i++; i++; }
      i++; pushTok(q); continue;
    }
    if (ch === '`') {
      i++;
      while (i < n) {
        if (code[i] === '\\') { i += 2; continue; }
        if (code[i] === '`') { i++; break; }
        if (code[i] === '$' && code[i + 1] === '{') { tplBraces.push(1); i += 2; break; }
        i++;
      }
      pushTok('`'); continue;
    }
    if (ch === '/' && canStartRegex(prev)) {
      let inCls = false; i++;
      while (i < n) {
        if (code[i] === '\\') { i += 2; continue; }
        if (code[i] === '[') inCls = true;
        else if (code[i] === ']') inCls = false;
        else if (code[i] === '/' && !inCls) { i++; break; }
        i++;
      }
      while (i < n && /[a-z]/i.test(code[i])) i++;
      pushTok('/'); continue;
    }
    if (ch === '.' && nx === '.' && code[i + 2] === '.') {
      i += 3; pushTok('...'); continue;
    }
    if (ch === '{') {
      if (tplBraces.length) tplBraces[tplBraces.length - 1]++;
      if (parenStack.length) parenStack[parenStack.length - 1].nest++;
      if (declNest >= 0 && parenStack.length === declParen) {
        if (declInit) declBraceDepth++; else declNest++;
      }
      i++; pushTok('{'); continue;
    }
    if (ch === '}') {
      if (tplBraces.length) {
        tplBraces[tplBraces.length - 1]--;
        if (tplBraces[tplBraces.length - 1] === 0) {
          tplBraces.pop();
          i++;
          while (i < n) {
            if (code[i] === '\\') { i += 2; continue; }
            if (code[i] === '`') { i++; break; }
            if (code[i] === '$' && code[i + 1] === '{') { tplBraces.push(1); i += 2; break; }
            i++;
          }
          pushTok('`'); continue;
        }
      }
      if (parenStack.length) {
        const top = parenStack[parenStack.length - 1];
        if (top.nest > 0) top.nest--;
        if (top.inDefault && top.nest < top.defNest) top.inDefault = false;
      }
      if (declNest >= 0 && parenStack.length === declParen) {
        if (declInit) { if (declBraceDepth > 0) declBraceDepth--; }
        else if (declNest > 0) declNest--;
      }
      i++; pushTok('}'); continue;
    }
    if (ch === '[') {
      if (parenStack.length) parenStack[parenStack.length - 1].nest++;
      if (declNest >= 0 && parenStack.length === declParen) {
        if (declInit) declBraceDepth++; else declNest++;
      }
      i++; pushTok('['); continue;
    }
    if (ch === ']') {
      if (parenStack.length) {
        const top = parenStack[parenStack.length - 1];
        if (top.nest > 0) top.nest--;
        if (top.inDefault && top.nest < top.defNest) top.inDefault = false;
      }
      if (declNest >= 0 && parenStack.length === declParen) {
        if (declInit) { if (declBraceDepth > 0) declBraceDepth--; }
        else if (declNest > 0) declNest--;
      }
      i++; pushTok(']'); continue;
    }
    if (ch === '(') {
      const isFn = prev === 'function' || prev === 'catch' || prevPrev === 'function' || (prev === '*' && prevPrev === 'function');
      const isMethod = !isFn && isIdChar(prev[0] || '') && !/^\d/.test(prev) && !NON_METHOD_KEYWORDS.has(prev)
        && (prevPrev === '' || prevPrev === '{' || prevPrev === ';' || prevPrev === '}' || prevPrev === 'async' || prevPrev === 'static' || prevPrev === 'get' || prevPrev === 'set');
      parenStack.push({ isFn, isMethod, candidates: [], nest: 0, inDefault: false, defNest: 0 });
      i++; pushTok('('); continue;
    }
    if (ch === ')') {
      const frame = parenStack.pop();
      if (declNest >= 0 && parenStack.length < declParen) {
        declNest = -1; declInit = false; declBraceDepth = 0;
      }
      const afterIdx = nextNonWsIdx(i + 1);
      const isArrow = code[afterIdx] === '=' && code[afterIdx + 1] === '>';
      if (frame && frame.candidates.length && (isArrow || frame.isFn || (frame.isMethod && code[afterIdx] === '{'))) {
        for (const name of frame.candidates) shadowed.add(name);
      }
      i++; pushTok(')'); continue;
    }
    if (ch === ',') {
      if (parenStack.length) {
        const top = parenStack[parenStack.length - 1];
        if (top.inDefault && top.nest === top.defNest) top.inDefault = false;
      }
      if (declNest === 0 && declInit && declBraceDepth === 0 && parenStack.length === declParen) declInit = false;
      i++; pushTok(','); continue;
    }
    if (ch === ';') {
      if (declNest >= 0 && parenStack.length === declParen) {
        declNest = -1; declInit = false; declBraceDepth = 0;
      }
      i++; pushTok(';'); continue;
    }
    if (ch === '=' && nx === '>') {
      i += 2; pushTok('=>'); continue;
    }
    if (ch === '=' && nx !== '=' && prev !== '!' && prev !== '=' && prev !== '<' && prev !== '>') {
      if (declNest === 0 && !declInit && parenStack.length === declParen) {
        declInit = true; declBraceDepth = 0;
      } else if (parenStack.length) {
        const top = parenStack[parenStack.length - 1];
        if (!top.inDefault) { top.inDefault = true; top.defNest = top.nest; }
      }
      i++; pushTok('='); continue;
    }
    if (isIdChar(ch)) {
      let j = i + 1; while (j < n && isIdChar(code[j])) j++;
      const w = code.slice(i, j);
      const afterIdx = nextNonWsIdx(j);
      const afterCh = code[afterIdx] || '';
      const afterArrow = afterCh === '=' && code[afterIdx + 1] === '>';
      if ((w === 'const' || w === 'let' || w === 'var') && prev !== '.') {
        declNest = 0; declInit = false; declParen = parenStack.length; declBraceDepth = 0;
      } else if ((w === 'in' || w === 'of') && declNest === 0 && !declInit && parenStack.length === declParen) {
        declInit = true; declBraceDepth = 0;
      } else if (globalSet.has(w) && prev !== '.') {
        const isNotPropOrCall = afterCh !== ':' && afterCh !== '.' && afterCh !== '(';
        if (prev === 'function' || prev === 'class' || afterArrow) {
          shadowed.add(w);
        } else if (declNest >= 0 && !declInit && parenStack.length === declParen && isNotPropOrCall) {
          shadowed.add(w);
        } else if (parenStack.length) {
          const top = parenStack[parenStack.length - 1];
          if (!top.inDefault && isNotPropOrCall) top.candidates.push(w);
        }
      }
      i = j; pushTok(w); continue;
    }
    i++; pushTok(ch);
  }
}

// Factor repeated quoted values and property reads only at JS token boundaries.
// Select symbols by their actual UTF-8 savings, including the declaration. Do
// not rewrite object keys, directives, templates, comments or regular expressions.
function collectAliases(sources) {
  const shadowedGlobals = new Set();
  for (const [s] of sources) collectShadowedGlobals(s, GLOBAL_READS, shadowedGlobals);
  const usage = new Map();
  const count = token => {
    usage.set(token, (usage.get(token) || 0) + 1);
    return token;
  };
  const scan = createBuildContext(true, true, count);
  for (const args of sources) scan.minifySafe(...args);
  const map = new Map(), declarations = [];
  // Keep the extra dictionary compact without changing any property names.
  const used = new Set([...MEMBER_KEYS.values(), ...sources.flatMap(([s]) => s.match(/\$\w+/g) || [])]);
  const twoBytePool = EXTRA_TWO_BYTE_IDS.filter(id => !used.has(id));
  const candidates = [];
  for (const [token, n] of usage) {
    if (n < 2) continue;
    if (shadowedGlobals.has(token) || token.includes('__PULSE_')) continue;
    const prop = token[0] === '.';
    const rhs = prop ? JSON.stringify(token.slice(1)) : GLOBAL_READS.has(token) ? 'globalThis.' + token : token;
    const tokBytes = Buffer.byteLength(token, 'utf8');
    const rhsBytes = Buffer.byteLength(rhs, 'utf8');
    const gain2 = (tokBytes - (prop ? 4 : 2)) * n - (4 + rhsBytes);
    const gain3 = (tokBytes - (prop ? 5 : 3)) * n - (5 + rhsBytes);
    if (gain2 <= 0 && gain3 <= 0) continue;
    candidates.push({ token, n, prop, rhs, tokBytes, rhsBytes, gain2, gain3, upgradeGain: gain2 - Math.max(0, gain3) });
  }

  // Assign the 12 extra two-byte IDs ($0..$9, $_, $z) to highest marginal gain tokens first.
  const assigned = new Set();
  if (twoBytePool.length) {
    const byUpgrade = candidates.filter(c => c.gain2 > 0).sort((a, b) => b.upgradeGain - a.upgradeGain || b.gain2 - a.gain2);
    for (const c of byUpgrade) {
      if (!twoBytePool.length) break;
      const id = twoBytePool.shift();
      used.add(id);
      const ref = c.prop ? '[' + id + ']' : id;
      const decl = ',' + id + '=' + c.rhs;
      if ((c.tokBytes - ref.length) * c.n <= Buffer.byteLength(decl, 'utf8')) continue;
      map.set(c.token, ref);
      declarations.push(decl);
      assigned.add(c.token);
    }
  }

  let next = 0;
  const shortId3 = i => i < ALIAS_CHARS.length ** 2
    ? '$' + ALIAS_CHARS[Math.floor(i / ALIAS_CHARS.length)] + ALIAS_CHARS[i % ALIAS_CHARS.length]
    : '$z' + i.toString(36);
  const remaining = candidates.filter(c => !assigned.has(c.token) && c.gain3 > 0).sort((a, b) => b.gain3 - a.gain3);
  for (const c of remaining) {
    let id = shortId3(next);
    while (used.has(id)) id = shortId3(++next);
    const ref = c.prop ? '[' + id + ']' : id;
    const decl = ',' + id + '=' + c.rhs;
    if ((c.tokBytes - ref.length) * c.n <= Buffer.byteLength(decl, 'utf8')) continue;
    used.add(id);
    map.set(c.token, ref);
    declarations.push(decl);
    next++;
  }
  return { entries: map, replace: token => map.get(token) || token, header: declarations.join('') };
}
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
        if (packCss && allowCssPack && parts.length > 1 && out.length >= 24 && !out.includes('\\')) {
          const eid = glslSlots.length;
          glslSlots.push(out);
          return '${__CP_GLSL_SLOT_' + eid + '__}';
        }
        return out;
      }).join('');
      if (packCss && allowCssPack && parts.length === 1 && !parts[0].expr && glslRebuilt.length >= 64 && !glslRebuilt.includes('\\')) {
        const eid = glslSlots.length;
        glslSlots.push({ text: glslRebuilt, orig: '`' + glslRebuilt + '`' });
        return { packed: true, code: `__CP_GLSL_SLOT_RAW_${eid}__` };
      }
      return '`' + glslRebuilt + '`';
    }
    const looksLikeCss = staticAll.includes('{') && staticAll.includes('}') && staticAll.includes(':')
      && !/<[a-z!/]/i.test(staticAll) && !staticAll.includes('## ') && !staticAll.includes('Codex Pulse V');
    const looksLikeHtml = !looksLikeCss
      && /<(?:div|span|button|section|header|footer|table|tr|td|th|svg|path|circle|rect|polygon|polyline|line|article|aside|nav|form|ul|ol|li|p|h[1-6]|label|input|select|option|textarea|canvas|strong|small|code|kbd|img|em)\b|<(?:a\s|b>|i[\s>])/i.test(staticAll)
      && staticAll.includes('>')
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
        if (packCss && allowCssPack && parts.length > 1 && c.length >= 16 && !c.includes('\\')) {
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
        if (packCss && allowCssPack && parts.length > 1 && t.length >= 16 && !t.includes('\\') && !t.includes('__PULSE_')) {
          const eid = htmlSlots.length;
          htmlSlots.push(t);
          return '${__CP_HTML_SLOT_' + eid + '__}';
        }
        return t;
      }
      t = t.replace(/\n[ \t]+/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n');
      if (packCss && allowCssPack && parts.length > 1 && Buffer.byteLength(t, 'utf8') >= 28 && !t.includes('\\') && !t.includes('__PULSE_')) {
        const eid = htmlSlots.length;
        htmlSlots.push(t);
        return '${__CP_HTML_SLOT_' + eid + '__}';
      }
      return t;
    }).join('');

    if (packCss && allowCssPack && parts.length === 1 && !parts[0].expr && looksLikeCss && rebuilt.length >= 80 && !rebuilt.includes('\\')) {
      const slotId = cssSlots.length;
      cssSlots.push(rebuilt);
      return { packed: true, code: `__CP_CSS_SLOT_${slotId}__` };
    }
    if (packCss && allowCssPack && parts.length === 1 && !parts[0].expr && !looksLikeCss && !rebuilt.includes('\\') && !rebuilt.includes('__PULSE_')
      && ((looksLikeHtml && rebuilt.length >= 36) || Buffer.byteLength(rebuilt, 'utf8') >= 48)) {
      const eid = htmlSlots.length;
      htmlSlots.push({ text: rebuilt, orig: '`' + rebuilt + '`' });
      return { packed: true, code: `__CP_HTML_SLOT_RAW_${eid}__` };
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
        // Only a comma or opening brace before a string can introduce an object key;
        // ternary true-branches (? 'a' : 'b') and expressions remain safe to pool.
        const mayBeObjKey = (prevTok === ',' || prevTok === '{') && nextNonWs(code, j + 1) === ':';
        const safeExprPos = /^[([,=:+&|?!><]$/.test(prevTok) && !mayBeObjKey;
        if (packCss && safeExprPos && !s.includes('\\') && !s.includes('__PULSE_') && Buffer.byteLength(s, 'utf8') >= 52) {
          const eid = htmlSlots.length;
          htmlSlots.push({ text: s.slice(1, -1), orig: s });
          out += `__CP_HTML_SLOT_RAW_${eid}__`;
          prevTok = ')'; i = j + 1; continue;
        }
        const eligible = intern && s.length >= 4 && !s.includes('\\') && !s.includes('__PULSE_') && safeExprPos;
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
        const canPack = /^[=(,:+?\[|&>]$/.test(prevTok) || prevTok === 'return';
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
        const nextWord = (p === '}' && /[a-z]/.test(q)) ? code.slice(j, j + 8) : '';
        const isBlockCont = /^(?:else|catch|finally)(?![A-Za-z0-9_$])/.test(nextWord);
        if (p && p !== '\n' && !isBlockCont && !/[{;,(?:\[=&|!~>*%^<]/.test(p) && !/[}\]),;?:.&|]/.test(q) && q !== '') out += '\n';
        i = j; continue;
      }
      if (isIdChar(ch)) {
        let j = i + 1; while (j < n && isIdChar(code[j])) j++;
        const w = code.slice(i, j);
        const optional = code[i - 2] === '?';
        const isPropIdent = !/^\d/.test(w);
        const kwMayBeObjKey = (prevTok === ',' || prevTok === '{') && nextNonWs(code, j) === ':';
        const noDeclPrev = prevTok !== '.' && !/^(?:const|let|var|function|class|catch|get|set|static|async)$/.test(prevTok);
        const nextDotOrOpt = code[j] === '.' || (code[j] === '?' && code[j + 1] === '.');
        if (aliasMembers && isPropIdent && code[i - 1] === '.' && code[i - 2] !== '.' && (!optional || w.length > 6) && (MEMBER_KEYS.has(w) || (intern && w.length > 4))) {
          const ref = MEMBER_KEYS.has(w) ? '[' + MEMBER_KEYS.get(w) + ']' : intern('.' + w);
          // Keep ?. before a computed access; plain .name includes its own dot.
          out = (optional && ref[0] === '[' ? out : out.slice(0, -1)) + ref;
        } else if (intern && noDeclPrev && (
          (GLOBAL_READS.has(w) && (nextDotOrOpt || code[j] === '(')) ||
          (['true', 'false', 'null'].includes(w) && !kwMayBeObjKey)
        )) {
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

// Build-time pass only. Node ships Acorn, so a source checkout can still be
// built offline. Parse in a separate Node process without loading any app code.
function shortenLocals(source) {
  const { execFileSync } = require('node:child_process');
  const worker = 'const parser=require("internal/deps/acorn/acorn/dist/acorn");' +
    'process.stdout.write((' + renameBoundNames.toString() + ')(parser,require("node:fs").readFileSync(0,"utf8")))';
  return execFileSync(process.execPath, ['--expose-internals', '-e', worker], {
    input: source, encoding: 'utf8', maxBuffer: 8 << 20, windowsHide: true
  });
}

function renameBoundNames(parser, source) {
  const tree = parser.parse(source, { ecmaVersion: 'latest' });
  const used = new Set(), skip = new Set(), counts = new Map(), refs = [];
  // Preserve the public keys of shorthand properties. Defaults, __proto__
  // and free references still reserve their spelling across all scopes.
  const shorthand = new Set(), keyUses = new Map();
  const scopes = [];
  const bind = id => {
    if (id?.type === 'Identifier') scopes.at(-1).add(id.name);
  };
  function walk(node, parent, field) {
    if (!node?.type) return;
    if (node.type === 'Identifier') {
      const name = node.name;
      used.add(name);
      if (name.length < 3 || !/^[a-zA-Z]\w+$/.test(name)) return;
      if (parent.shorthand && field === 'value') {
        shorthand.add(node);
        keyUses.set(name, (keyUses.get(name) || 0) + 1);
      }
      if (field === 'label' || (!parent.computed && (field === 'key' || field === 'property'))) return;
      if (source.slice(node.start, node.end) !== name || !scopes.some(scope => scope.has(name))) skip.add(name);
      refs.push(node);
      counts.set(name, (counts.get(name) || 0) + 1);
      return;
    }
    const fn = ['FunctionExpression','FunctionDeclaration','ArrowFunctionExpression'].includes(node.type);
    const block = node.type === 'BlockStatement';
    if (fn || block) {
      scopes.push(new Set());
      if (fn) {
        if (node.id) skip.add(node.id.name);
        for (const arg of node.params) bind(arg.type === 'AssignmentPattern' ? arg.left : arg);
      } else {
        for (const stmt of node.body) {
          if (stmt.type !== 'VariableDeclaration' || stmt.kind === 'var') continue;
          for (const decl of stmt.declarations) bind(decl.id);
        }
      }
    }
    if (node.type === 'Property' && node.shorthand && (node.value.type !== 'Identifier' || node.key.name === '__proto__')) skip.add(node.key.name);
    if (node.type === 'CallExpression' && node.callee.name === 'eval') throw Error('Direct eval cannot be shortened');
    for (const [key, value] of Object.entries(node)) {
      if (Array.isArray(value)) for (const item of value) walk(item, node, key);
      else if (value && typeof value === 'object') walk(value, node, key);
    }
    if (fn || block) scopes.pop();
  }
  walk(tree);
  const names = new Map();
  // Two characters cover most bindings. A capital suffix rules out JS keywords.
  const short = Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', c =>
    Array.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', d => c + d)).flat().reverse();
  let id = 0;
  for (const [key] of [...counts].sort((a, b) => b[1] - a[1])) {
    const overhead = (key.length + 1) * (keyUses.get(key) || 0);
    if (skip.has(key) || counts.get(key) * (key.length - 2) <= overhead) continue;
    let alias;
    do { alias = id >= 36 && short.length ? short.pop() : '_' + (id++).toString(36); } while (used.has(alias));
    if (counts.get(key) * (key.length - alias.length) > overhead) names.set(key, alias);
  }
  let pos = 0, out = '';
  for (const node of refs.sort((a, b) => a.start - b.start)) {
    const { name, start, end } = node;
    if (!names.has(name)) continue;
    if (start < pos) throw Error('Overlapping name spans');
    out += source.slice(pos, start) + (shorthand.has(node) ? name + ':' : '') + names.get(name);
    pos = end;
  }
  return out + source.slice(pos);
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
  if (packCss && (ctx.cssSlots.length || ctx.cssSubSlots.length)) {
    const cssAll = ctx.cssSlots.concat(ctx.cssSubSlots);
    const { dict, encoded } = packSharedStaticCss(cssAll, PACK_PREFIXES.length * PACK_SAFE_CHARS.length, (cur, tot) => {
      emitProg(12 + (cur / Math.max(1, tot)) * 40, `压缩样式字典 ${cur}/${tot}`);
    });
    const candidateHeader = buildPackerHeader(dict);
    const rawCssTotal = ctx.cssSlots.reduce((acc, s) => acc + Buffer.byteLength(s, 'utf8') + 2, 0)
      + ctx.cssSubSlots.reduce((acc, s) => acc + Buffer.byteLength(s, 'utf8'), 0);
    const subCalls = ctx.cssSubSlots.map((_, i) => `__cpU(${jsSingleQuote(encoded[ctx.cssSlots.length + i])})`);
    const packedCssTotal = Buffer.byteLength(candidateHeader, 'utf8')
      + ctx.cssSlots.reduce((acc, _, i) => acc + Buffer.byteLength(`__cpU(${jsSingleQuote(encoded[i])})`, 'utf8'), 0)
      + ctx.cssSubSlots.reduce((acc, rawE, i) => {
        const rawB = Buffer.byteLength(rawE, 'utf8');
        const packB = Buffer.byteLength(subCalls[i], 'utf8') + 3;
        return acc + (packB < rawB ? packB : rawB);
      }, 0);
    if (dict.length > 0 && packedCssTotal < rawCssTotal) {
      packerHeader = candidateHeader;
      cssDict = dict;
      packedCssBlocks = encoded.slice(0, ctx.cssSlots.length);
      for (let i = 0; i < ctx.cssSlots.length; i++) {
        body = body.replace(`__CP_CSS_SLOT_${i}__`, () => `__cpU(${jsSingleQuote(encoded[i])})`);
      }
      for (let i = 0; i < ctx.cssSubSlots.length; i++) {
        const rawE = ctx.cssSubSlots[i];
        const callE = subCalls[i];
        const useP = Buffer.byteLength(callE, 'utf8') + 3 < Buffer.byteLength(rawE, 'utf8');
        body = body.replace(`\${__CP_SUB_SLOT_${i}__}`, () => useP ? `\${${callE}}` : rawE);
      }
    } else {
      for (let i = 0; i < ctx.cssSlots.length; i++) {
        body = body.replace(`__CP_CSS_SLOT_${i}__`, () => '`' + ctx.cssSlots[i] + '`');
      }
      for (let i = 0; i < ctx.cssSubSlots.length; i++) {
        body = body.replace(`\${__CP_SUB_SLOT_${i}__}`, () => ctx.cssSubSlots[i]);
      }
    }
  }

  const packExtraPool = (slots, dictVar, memoVar, fnVar, rawTok, subTok, progBase, progSpan, progLabel) => {
    if (!packCss || !slots.length) return;
    const rawTexts = slots.map(item => typeof item === 'string' ? item : item.text);
    const { dict: eDict, encoded: eEnc } = packSharedStaticCss(rawTexts, PACK_PREFIXES.length * PACK_SAFE_CHARS.length, (cur, tot) => {
      emitProg(progBase + (cur / Math.max(1, tot)) * progSpan, `${progLabel} ${cur}/${tot}`);
    });
    const eHdr = `const ${dictVar}=${jsSingleQuote(eDict.join(PACK_SEP))}.split('|'),${memoVar}=[],${fnVar}=s=>__cpU(s,${dictVar},${memoVar});\n`;
    let rawTotal = 0;
    let packedTotal = Buffer.byteLength(eHdr, 'utf8');
    const calls = new Array(slots.length);
    const usePacked = new Array(slots.length);
    for (let i = 0; i < slots.length; i++) {
      const item = slots[i];
      const isRawObj = typeof item !== 'string';
      const callE = `${fnVar}(${jsSingleQuote(eEnc[i])})`;
      calls[i] = callE;
      const callB = Buffer.byteLength(callE, 'utf8');
      if (isRawObj) {
        const origB = Buffer.byteLength(item.orig, 'utf8');
        rawTotal += origB;
        usePacked[i] = callB < origB;
        packedTotal += usePacked[i] ? callB : origB;
      } else {
        const subB = Buffer.byteLength(item, 'utf8');
        rawTotal += subB;
        usePacked[i] = callB + 3 < subB;
        packedTotal += usePacked[i] ? (callB + 3) : subB;
      }
    }
    if (packerHeader && eDict.length > 0 && packedTotal < rawTotal) {
      packerHeader += eHdr;
      for (let i = 0; i < slots.length; i++) {
        const item = slots[i];
        const isRawObj = typeof item !== 'string';
        const callE = calls[i];
        if (isRawObj) {
          body = body.replace(`${rawTok}${i}__`, () => usePacked[i] ? callE : item.orig);
        } else {
          body = body.replace(`\${${subTok}${i}__}`, () => usePacked[i] ? `\${${callE}}` : item);
        }
      }
    } else {
      for (let i = 0; i < slots.length; i++) {
        const item = slots[i];
        if (typeof item !== 'string') {
          body = body.replace(`${rawTok}${i}__`, () => item.orig);
        } else {
          body = body.replace(`\${${subTok}${i}__}`, () => item);
        }
      }
    }
  };
  packExtraPool(ctx.htmlSlots, '__cpE', '__cpN', '__cpV', '__CP_HTML_SLOT_RAW_', '__CP_HTML_SLOT_', 52, 24, '压缩模板字典');
  packExtraPool(ctx.glslSlots, '__cpG', '__cpH', '__cpW', '__CP_GLSL_SLOT_RAW_', '__CP_GLSL_SLOT_', 76, 18, '压缩着色器字典');

  emitProg(96, '校验注入包语法');
  const keys = packCss ? 'const ' + Array.from(MEMBER_KEYS, ([key, id]) => id + '=' + JSON.stringify(key)).join(',') + aliases.header + ';\n' : '';
  if (packCss) body = shortenLocals(body);
  const bundle = `(() => {\n'use strict';\nif (${AVATAR_OVERLAY_CHECK}) return;\n${keys}${packerHeader}${body}\n})();\n`;
  if (/__CP_(?:CSS|SUB|HTML|GLSL)_SLOT_(?:RAW_)?\d+__/.test(bundle)) {
    throw new Error('Unresolved pack placeholder left in bundle');
  }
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
    shortenLocals,
    HARD_MAX_BUNDLE_BYTES,
    PACK_PREFIXES,
    PACK_SAFE_CHARS,
    jsSingleQuote,
    compactCssChunk,
    packSharedStaticCss,
    unpackSharedStaticCss,
    createBuildContext,
    collectAliases,
    buildBundle
  };
}
