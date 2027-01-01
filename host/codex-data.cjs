'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { randomUUID } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { execFile, spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { promisify } = require('node:util');
const { StringDecoder } = require('node:string_decoder');
const zlib = require('node:zlib');
const gzipAsync = promisify(zlib.gzip);

const UUID_RE = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const ROLLOUT_FILENAME_UUID_RE = /(?:^|[-_.])([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})(?:$|[-_.])/i;
const TOKEN_FIELDS = ['input_tokens', 'cached_input_tokens', 'output_tokens', 'reasoning_output_tokens'];
const SESSION_CACHE_VERSION = 8;

function defaultSessionCachePath() {
  const base = process.env.LOCALAPPDATA || process.env.XDG_CACHE_HOME || os.tmpdir();
  return path.join(base, 'CodexPulse', 'session-cache.json.gz');
}

function codexHome() {
  return path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'));
}

function localDay(ts) {
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function emptyUsage() {
  return { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0, reasoning_output_tokens: 0, total_tokens: 0 };
}

function parseUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const u = emptyUsage();
  for (const key of TOKEN_FIELDS) {
    const v = raw[key] ?? 0;
    if (!Number.isSafeInteger(v) || v < 0) return null;
    u[key] = v;
  }
  if (u.cached_input_tokens > u.input_tokens || u.reasoning_output_tokens > u.output_tokens) return null;
  u.total_tokens = u.input_tokens + u.output_tokens;
  return Number.isSafeInteger(u.total_tokens) ? u : null;
}

function addUsage(dst, src) {
  dst.input_tokens += src.input_tokens;
  dst.cached_input_tokens += src.cached_input_tokens;
  dst.output_tokens += src.output_tokens;
  dst.reasoning_output_tokens += src.reasoning_output_tokens;
  dst.total_tokens += src.total_tokens;
}

function modelPricing(model) {
  const m = String(model || '').toLowerCase();
  if (/pro|ultra/.test(m) && !/mini|nano|lite/.test(m)) return { inUsd: 15.0, cachedUsd: 1.5, outUsd: 60.0 };
  if (/nano|spark/.test(m)) return { inUsd: 0.2, cachedUsd: 0.05, outUsd: 0.8 };
  if (/mini|o4-mini|o3-mini/.test(m)) return { inUsd: 1.1, cachedUsd: 0.275, outUsd: 4.4 };
  if (/claude-.*opus/.test(m)) return { inUsd: 15.0, cachedUsd: 1.5, outUsd: 75.0 };
  if (/claude/.test(m)) return { inUsd: 3.0, cachedUsd: 0.3, outUsd: 15.0 };
  if (/gpt-6|gpt-5\.[4-9]|o3\b/.test(m)) return { inUsd: 2.5, cachedUsd: 0.25, outUsd: 15.0 };
  if (/codex|gpt-5/.test(m)) return { inUsd: 1.75, cachedUsd: 0.175, outUsd: 10.0 };
  return { inUsd: 2.5, cachedUsd: 0.25, outUsd: 10.0 };
}

function estimateUsageCost(usage, model) {
  if (!usage) return { costUsd: 0, cacheSavedUsd: 0 };
  const p = modelPricing(model);
  const uncached = Math.max(0, (usage.input_tokens || 0) - (usage.cached_input_tokens || 0));
  const cached = Math.max(0, usage.cached_input_tokens || 0);
  const out = Math.max(0, usage.output_tokens || 0);
  const costUsd = (uncached * p.inUsd + cached * p.cachedUsd + out * p.outUsd) / 1e6;
  const cacheSavedUsd = (cached * Math.max(0, p.inUsd - p.cachedUsd)) / 1e6;
  return {
    costUsd: Math.round(costUsd * 10000) / 10000,
    cacheSavedUsd: Math.round(cacheSavedUsd * 10000) / 10000
  };
}

function percentileFromSorted(sorted, q) {
  if (!sorted || !sorted.length) return null;
  const pos = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * q)));
  return Math.round(sorted[pos]);
}

function percentile(arr, q) {
  if (!arr || !arr.length) return null;
  const sorted = arr.slice().sort((a, b) => a - b);
  return percentileFromSorted(sorted, q);
}

function isValidUsageObj(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Number.isFinite(v.total_tokens) && v.total_tokens >= 0
    && Number.isFinite(v.input_tokens) && v.input_tokens >= 0
    && Number.isFinite(v.cached_input_tokens) && v.cached_input_tokens >= 0
    && Number.isFinite(v.output_tokens) && v.output_tokens >= 0;
}

function safeEntriesMap(rawEntries, valueValidator = null, keyValidator = null) {
  if (rawEntries == null) return new Map();
  if (!Array.isArray(rawEntries)) return null;
  const m = new Map();
  for (const item of rawEntries) {
    if (!Array.isArray(item) || item.length !== 2) return null;
    const [k, v] = item;
    if (keyValidator) {
      if (!keyValidator(k)) return null;
    } else if (typeof k !== 'string') {
      return null;
    }
    if (valueValidator && !valueValidator(v)) return null;
    m.set(k, v);
  }
  return m;
}

function speedStatus(tps) {
  if (!Number.isFinite(tps) || tps <= 0) return 'normal';
  if (tps >= 60) return 'fast';
  if (tps >= 25) return 'normal';
  if (tps >= 10) return 'slow';
  return 'stalled';
}

function contextStatus(pct, capacity) {
  if (!Number.isFinite(pct) || !Number.isFinite(capacity) || capacity <= 0) return 'normal';
  const large = capacity >= 1000000;
  const warn = large ? 40 : 70;
  const crit = large ? 60 : 85;
  return pct >= crit ? 'critical' : pct >= warn ? 'warning' : 'normal';
}

function formatLocalClock(ts, nowMs = Date.now()) {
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

function formatCountdownShort(ms) {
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

function normalizeEpochMs(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'string' && !/^\s*\d+(\.\d+)?\s*$/.test(raw)) {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n < 100000000000 ? Math.round(n * 1000) : Math.round(n);
}

function describeQuotaWindow(minutes) {
  const eff = (Number.isSafeInteger(minutes) && minutes > 0) ? minutes : 10080;
  if (eff <= 360) {
    const hrs = Math.max(1, Math.round(eff / 60));
    return { kind: '5h', shortTag: `${hrs}h`, label: `${hrs} 小时额度`, fullLabel: `${hrs} 小时滚动窗口`, isShort: true };
  }
  if (eff <= 1440) {
    return { kind: 'daily', shortTag: '日', label: '日额度', fullLabel: '24 小时日限额', isShort: false };
  }
  if (eff <= 11520) {
    return { kind: 'weekly', shortTag: '周', label: '周额度', fullLabel: '7 天周限额池', isShort: false };
  }
  const days = Math.max(14, Math.round(eff / 1440));
  return { kind: 'monthly', shortTag: '月', label: `${days}天额度`, fullLabel: `${days} 天周期限额池`, isShort: false };
}

function normalizeQuotaWindows(samples, plan, recordedAt, source = 'session', extras = null, nowMs = Date.now()) {
  if (!Number.isFinite(recordedAt)) return null;
  const windows = [];
  const rawSamples = [];
  for (const w of samples || []) {
    if (!w) continue;
    const used = Number(w.percent ?? w.usedPercent ?? w.used_percent);
    if (!Number.isFinite(used) || used < 0 || used > 100) continue;
    const rawMin = w.minutes ?? w.windowDurationMins ?? w.window_minutes;
    const minutes = (Number.isSafeInteger(rawMin) && rawMin > 0) ? rawMin : null;
    const rawReset = w.reset ?? w.resetsAt ?? w.resets_at;
    const resetsAt = normalizeEpochMs(rawReset);
    rawSamples.push({ percent: used, minutes, reset: resetsAt });
    const meta = describeQuotaWindow(minutes);
    const expired = Boolean(resetsAt && resetsAt <= nowMs);
    if (source === 'session' && expired) continue;
    let pacePercent = null;
    let paceDelta = null;
    let dailyAllowance = null;
    let etaText = null;
    let burnPerDay = null;
    let depleteAt = null;
    let depleteLabel = null;
    let gapHours = 0;
    let resetPrediction = null;
    const remPct = Math.max(0, Math.round((100 - used) * 10) / 10);
    const effMinutes = minutes || 10080;
    const isShort = meta.isShort;
    if (resetsAt && !expired) {
      const windowMs = effMinutes * 60 * 1000;
      const remainingMs = Math.max(0, Math.min(windowMs, resetsAt - nowMs));
      const elapsedMs = Math.max(60000, windowMs - remainingMs);
      const unitMs = isShort ? 3600000 : 86400000;
      const unitLabel = isShort ? '%/h' : '%/天';
      const elapsedUnits = Math.max(1, elapsedMs / unitMs);
      const realRemUnits = remainingMs / unitMs;
      const safeRemUnits = Math.max(0.1, realRemUnits);
      const samplingWindowMs = effMinutes <= 360 ? 30 * 60 * 1000 : (effMinutes <= 1440 ? 3 * 3600 * 1000 : (effMinutes <= 11520 ? 12 * 3600 * 1000 : 24 * 3600 * 1000));
      const samplingUsedLimit = effMinutes <= 360 ? 15 : (effMinutes <= 1440 ? 12 : 10);
      const isSampling = elapsedMs < samplingWindowMs && used < samplingUsedLimit;
      pacePercent = Math.round((remainingMs / windowMs) * 1000) / 10;
      paceDelta = Math.round((remPct - pacePercent) * 10) / 10;
      const safeRate = Math.round((remPct / safeRemUnits) * 10) / 10;
      const burnRate = used <= 0.5 ? 0 : Math.round((used / elapsedUnits) * 10) / 10;
      const resetClock = formatLocalClock(resetsAt, nowMs);
      const countdown = formatCountdownShort(remainingMs);
      let status = 'abundant';
      let projectedRemainAtReset = remPct;
      let depleteClock = null;
      let gapMinutes = 0;
      let headline = '';
      let advice = '';

      if (isSampling) {
        status = 'sampling';
        projectedRemainAtReset = remPct;
        headline = '新周期采样中 · 余量充裕';
        advice = `建议用量 ${safeRate}${unitLabel}`;
      } else if (burnRate <= 0.1) {
        status = 'abundant';
        projectedRemainAtReset = remPct;
        headline = `重置时预计余 ${Math.round(remPct)}%`;
        advice = `余量极充裕 · 建议用量 ${safeRate}${unitLabel}`;
      } else {
        const projectedUseLeft = burnRate * realRemUnits;
        const applySustainable = () => {
          projectedRemainAtReset = Math.max(0, Math.round((remPct - projectedUseLeft) * 10) / 10);
          status = projectedRemainAtReset >= 25 ? 'abundant' : (projectedRemainAtReset >= 8 ? 'steady' : 'tight');
          headline = `重置时预计余 ${Math.round(projectedRemainAtReset)}%`;
          advice = projectedRemainAtReset >= 25
            ? `可放心提速 · 建议用量 ${safeRate}${unitLabel}`
            : `保持当前节奏 · 建议用量 ${safeRate}${unitLabel}`;
        };
        if (projectedUseLeft <= remPct) {
          applySustainable();
        } else {
          const unitsLeft = remPct / burnRate;
          const depAt = nowMs + Math.round(unitsLeft * unitMs);
          if (depAt < resetsAt && (resetsAt - depAt) >= 60000) {
            depleteAt = depAt;
            gapMinutes = Math.max(1, Math.round((resetsAt - depAt) / 60000));
            gapHours = Math.max(1, Math.round(gapMinutes / 60));
            depleteClock = formatLocalClock(depAt, nowMs);
            const gapTxt = gapMinutes < 90 ? `${gapMinutes}m` : `${gapHours}h`;
            status = 'depleting';
            projectedRemainAtReset = 0;
            headline = `预计 ${depleteClock} 见底（早于重置 ${gapTxt}）`;
            advice = `降速至 ≤${safeRate}${unitLabel} 可稳撑至重置`;
          } else {
            applySustainable();
          }
        }
      }

      resetPrediction = {
        windowKind: meta.kind,
        shortTag: meta.shortTag,
        resetAt: resetsAt,
        resetClock,
        countdown,
        unitLabel,
        burnRate,
        safeRate,
        sampling: isSampling,
        status,
        projectedRemainAtReset,
        depleteAt,
        depleteClock,
        gapMinutes,
        headline,
        advice
      };

      if (!isShort) {
        dailyAllowance = safeRate;
        burnPerDay = burnRate;
        if (status === 'sampling') {
          etaText = '新周期采样中 · 余量充裕';
          depleteLabel = '新周期采样中 · 余量充裕';
        } else if (status === 'depleting') {
          const daysLeft = burnRate > 0.1 ? remPct / burnRate : 99;
          etaText = `按当前流速约剩 ${daysLeft.toFixed(1)} 天`;
          depleteLabel = headline;
        } else if (used <= 1) {
          etaText = '余量充裕 · 可持续至重置';
          depleteLabel = '余量充裕 · 可持续至重置';
        } else {
          etaText = `重置时预计余 ${Math.round(projectedRemainAtReset)}%`;
          depleteLabel = `按当前节奏可持续至重置（预计余 ${Math.round(projectedRemainAtReset)}%）`;
        }
      } else {
        etaText = headline;
        depleteLabel = headline;
      }
    } else if (expired) {
      etaText = '周期已重置 · 待同步';
      depleteLabel = '周期已重置 · 待同步';
    }
    windows.push({
      kind: meta.kind,
      shortTag: meta.shortTag,
      label: meta.label,
      fullLabel: meta.fullLabel,
      usedPercent: used,
      remainingPercent: remPct,
      minutes,
      resetsAt,
      expired,
      pacePercent,
      paceDelta,
      dailyAllowance,
      etaText,
      burnPerDay,
      depleteAt,
      depleteLabel,
      gapHours,
      resetPrediction
    });
  }
  const out = {
    recordedAt,
    plan: typeof plan === 'string' ? plan : null,
    source,
    windows,
    _rawSamples: rawSamples
  };
  if (extras && typeof extras === 'object') {
    if (extras.resetCredits) out.resetCredits = extras.resetCredits;
    if (Array.isArray(extras.extraPools) && extras.extraPools.length) out.extraPools = extras.extraPools;
    if (extras.credits) out.credits = extras.credits;
    out._extras = extras;
  }
  return out;
}

function recomputeQuotaSnapshot(q, nowMs = Date.now()) {
  if (!q || !Array.isArray(q._rawSamples)) return q;
  const freshExtras = q._extras ? { ...q._extras } : null;
  if (freshExtras && freshExtras.resetCredits) {
    const rawCreds = Array.isArray(freshExtras.resetCredits.credits) ? freshExtras.resetCredits.credits : [];
    const liveCreds = rawCreds.filter(c => !c?.expiresAt || c.expiresAt > nowMs);
    const cnt = rawCreds.length ? liveCreds.length : Number(freshExtras.resetCredits.availableCount || 0);
    freshExtras.resetCredits = cnt > 0 ? { availableCount: cnt, credits: liveCreds } : null;
  }
  if (freshExtras && Array.isArray(freshExtras.extraPools)) {
    freshExtras.extraPools = freshExtras.extraPools.map(ep => {
      if (!Array.isArray(ep._rawSamples)) {
        const liveWins = Array.isArray(ep.windows) ? ep.windows.filter(w => !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > nowMs)) : [];
        return { ...ep, windows: liveWins };
      }
      const re = normalizeQuotaWindows(ep._rawSamples, q.plan, q.recordedAt, q.source, null, nowMs);
      const liveWins = (re ? re.windows : ep.windows || []).filter(w => !w.expired);
      return {
        limitId: ep.limitId,
        limitName: ep.limitName,
        windows: liveWins
      };
    }).filter(ep => ep.windows && ep.windows.length);
  }
  const fresh = normalizeQuotaWindows(q._rawSamples, q.plan, q.recordedAt, q.source, freshExtras, nowMs);
  if (!fresh) return q;
  // Strip private raw scratch fields before emitting snapshot
  const clean = {
    recordedAt: fresh.recordedAt,
    plan: fresh.plan,
    source: fresh.source,
    windows: fresh.windows
  };
  if (fresh.resetCredits) clean.resetCredits = fresh.resetCredits;
  if (fresh.extraPools) clean.extraPools = fresh.extraPools;
  if (fresh.credits) clean.credits = fresh.credits;
  return clean;
}

function isQuotaSampleNewer(next, prev) {
  if (!prev) return true;
  const nRst = Number.isFinite(next.reset) ? next.reset : 0;
  const pRst = Number.isFinite(prev.reset) ? prev.reset : 0;
  if (nRst && pRst && Math.abs(nRst - pRst) > 120000) return nRst > pRst;
  return (Number(next.recordedAt) || 0) >= (Number(prev.recordedAt) || 0);
}

function collectSessionQuotaBundle(parsers, nowMs = Date.now()) {
  const byPool = new Map(); // poolKey(lower limitId) -> { limitId, limitName, samples: Map(plan\u001fwinKey -> sample) }
  let latestPlan = null;
  let latestPlanAt = 0;
  let maxRecordedAt = 0;

  const ingestSample = (raw) => {
    if (!raw || typeof raw !== 'object') return;
    const used = Number(raw.percent ?? raw.usedPercent);
    if (!Number.isFinite(used) || used < 0 || used > 100) return;
    const rawMin = raw.minutes;
    const minutes = (Number.isSafeInteger(rawMin) && rawMin > 0) ? rawMin : null;
    const reset = normalizeEpochMs(raw.reset ?? raw.resetsAt);
    const recordedAt = Number.isFinite(raw.recordedAt) ? raw.recordedAt : 0;
    const limitId = (typeof raw.limitId === 'string' && raw.limitId.trim()) ? raw.limitId.trim().slice(0, 48) : 'codex';
    const limitName = (typeof raw.limitName === 'string' && raw.limitName.trim()) ? raw.limitName.trim().slice(0, 48) : limitId;
    const plan = (typeof raw.plan === 'string' && raw.plan.trim()) ? raw.plan.trim() : null;
    if (recordedAt > maxRecordedAt) maxRecordedAt = recordedAt;
    if (plan && recordedAt >= latestPlanAt) {
      latestPlanAt = recordedAt;
      latestPlan = plan;
    }
    const poolKey = limitId.toLowerCase();
    let pool = byPool.get(poolKey);
    if (!pool) {
      pool = { limitId, limitName, samples: new Map() };
      byPool.set(poolKey, pool);
    } else if (limitName && limitName !== limitId && pool.limitName === pool.limitId) {
      pool.limitName = limitName;
    }
    const meta = describeQuotaWindow(minutes);
    const winKey = minutes ? `m:${minutes}` : `k:${meta.kind}`;
    const planNorm = plan ? plan.toLowerCase() : '';
    const sKey = `${planNorm}\u001f${winKey}`;
    const cand = { limitId, limitName, plan, percent: used, minutes, reset, recordedAt };
    if (isQuotaSampleNewer(cand, pool.samples.get(sKey))) {
      pool.samples.set(sKey, cand);
    }
  };

  for (const p of parsers || []) {
    if (p?.quotaSamples instanceof Map && p.quotaSamples.size > 0) {
      for (const s of p.quotaSamples.values()) ingestSample(s);
    } else if (p?.quota && typeof p.quota === 'object') {
      const recAt = Number(p.quota.recordedAt || 0);
      const list = Array.isArray(p.quota._rawSamples) ? p.quota._rawSamples : (Array.isArray(p.quota.windows) ? p.quota.windows : []);
      for (const w of list) {
        ingestSample({
          limitId: w.limitId || p.quota.limitId || 'codex',
          limitName: w.limitName || p.quota.limitName || 'codex',
          plan: p.quota.plan || null,
          percent: w.percent ?? w.usedPercent,
          minutes: w.minutes,
          reset: w.reset ?? w.resetsAt,
          recordedAt: recAt
        });
      }
      if (Array.isArray(p.quota.extraPools)) {
        for (const ep of p.quota.extraPools) {
          const epList = Array.isArray(ep?._rawSamples) ? ep._rawSamples : (Array.isArray(ep?.windows) ? ep.windows : []);
          for (const ew of epList) {
            ingestSample({
              limitId: ep.limitId || 'extra',
              limitName: ep.limitName || ep.limitId || 'extra',
              plan: p.quota.plan || null,
              percent: ew.percent ?? ew.usedPercent,
              minutes: ew.minutes,
              reset: ew.reset ?? ew.resetsAt,
              recordedAt: recAt
            });
          }
        }
      }
    }
  }
  if (!byPool.size) return null;
  return { byPool, latestPlan, latestPlanAt, recordedAt: maxRecordedAt, nowMs };
}

function mergeQuotaSnapshots(officialRaw, sessionRaw, nowMs = Date.now()) {
  const off = officialRaw ? recomputeQuotaSnapshot(officialRaw, nowMs) : null;
  const sessBundle = (sessionRaw && sessionRaw.byPool instanceof Map)
    ? sessionRaw
    : (sessionRaw ? collectSessionQuotaBundle([{ quota: sessionRaw }], nowMs) : null);

  const isLiveWin = w => Boolean(w && !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > nowMs));
  const winKey = w => (Number.isSafeInteger(w?.minutes) && w.minutes > 0) ? `m:${w.minutes}` : `k:${w?.kind || 'weekly'}`;

  const offPlan = off?.plan ? String(off.plan).trim() : null;
  const offPlanNorm = offPlan ? offPlan.toLowerCase() : null;
  const offRecAt = Number(off?.recordedAt || 0);
  const sessPlan = sessBundle?.latestPlan ? String(sessBundle.latestPlan).trim() : null;
  const sessPlanNorm = sessPlan ? sessPlan.toLowerCase() : null;
  const sessPlanAt = Number(sessBundle?.latestPlanAt || 0);

  // 1. Determine current active plan FIRST (strictly by latest recordedAt; never fall back to older mismatched plan)
  let activePlan = offPlan || sessPlan || null;
  if (offPlanNorm && sessPlanNorm && offPlanNorm !== sessPlanNorm) {
    activePlan = sessPlanAt > offRecAt ? sessPlan : offPlan;
  } else if (!offPlanNorm && sessPlanNorm) {
    activePlan = sessPlan;
  }
  const activePlanNorm = activePlan ? activePlan.toLowerCase() : null;
  const officialMatchesPlan = Boolean(off && (!activePlanNorm || !offPlanNorm || offPlanNorm === activePlanNorm));

  const buildSessionPoolWindows = (poolKey) => {
    const pool = sessBundle?.byPool?.get(poolKey);
    if (!pool) return [];
    const byWin = new Map();
    for (const s of pool.samples.values()) {
      const sPlanNorm = s.plan ? s.plan.toLowerCase() : null;
      if (activePlanNorm && sPlanNorm && sPlanNorm !== activePlanNorm) continue;
      if (Number.isFinite(s.reset) && s.reset <= nowMs) continue;
      const meta = describeQuotaWindow(s.minutes);
      const wk = s.minutes ? `m:${s.minutes}` : `k:${meta.kind}`;
      if (isQuotaSampleNewer(s, byWin.get(wk))) byWin.set(wk, s);
    }
    const out = [];
    for (const s of byWin.values()) {
      const norm = normalizeQuotaWindows([s], activePlan || s.plan, s.recordedAt || nowMs, 'session', null, nowMs);
      if (norm && norm.windows.length && isLiveWin(norm.windows[0])) {
        out.push({ win: norm.windows[0], recordedAt: s.recordedAt || 0 });
      }
    }
    return out;
  };

  const mergeWindowSets = (offWins, sessPairs) => {
    const offMap = new Map();
    const sessMap = new Map();
    for (const w of offWins || []) offMap.set(winKey(w), w);
    for (const sp of sessPairs || []) sessMap.set(winKey(sp.win), sp);
    const keys = [];
    const seen = new Set();
    for (const k of [...offMap.keys(), ...sessMap.keys()]) {
      if (!seen.has(k)) { seen.add(k); keys.push(k); }
    }
    const merged = [];
    let usedOff = false;
    let usedSess = false;
    for (const k of keys) {
      const ow = offMap.get(k) || null;
      const sp = sessMap.get(k) || null;
      const sw = sp ? sp.win : null;
      const oLive = isLiveWin(ow);
      const sLive = isLiveWin(sw);
      if (oLive && !sLive) {
        merged.push(ow);
        usedOff = true;
      } else if (!oLive && sLive) {
        merged.push(sw);
        usedSess = true;
      } else if (oLive && sLive) {
        const oRst = Number.isFinite(ow.resetsAt) ? ow.resetsAt : 0;
        const sRst = Number.isFinite(sw.resetsAt) ? sw.resetsAt : 0;
        let pickSess = false;
        if (oRst && sRst && Math.abs(sRst - oRst) > 120000) {
          pickSess = sRst > oRst;
        } else {
          pickSess = (sp.recordedAt || 0) > offRecAt;
        }
        if (pickSess) { merged.push(sw); usedSess = true; }
        else { merged.push(ow); usedOff = true; }
      }
    }
    merged.sort((a, b) => (Number(a.minutes) || 10080) - (Number(b.minutes) || 10080));
    return { windows: merged, usedOff, usedSess };
  };

  // 2. Merge main 'codex' pool strictly isolated from non-codex pools (e.g. spark)
  const offMainWins = officialMatchesPlan && Array.isArray(off?.windows) ? off.windows : [];
  const sessMainPairs = buildSessionPoolWindows('codex');
  const mainRes = mergeWindowSets(offMainWins, sessMainPairs);
  let usedOfficial = mainRes.usedOff;
  let usedSession = mainRes.usedSess;

  // 3. Merge non-codex extraPools by limitId (preserving official extraPools ONLY when plan matches)
  const extraPoolMap = new Map();
  if (officialMatchesPlan && Array.isArray(off?.extraPools)) {
    for (const ep of off.extraPools) {
      if (!ep?.limitId) continue;
      const pk = String(ep.limitId).toLowerCase();
      extraPoolMap.set(pk, { limitId: ep.limitId, limitName: ep.limitName || ep.limitId, offWins: ep.windows || [] });
    }
  }
  if (sessBundle?.byPool) {
    for (const [pk, pool] of sessBundle.byPool.entries()) {
      if (pk === 'codex') continue;
      if (!extraPoolMap.has(pk)) {
        extraPoolMap.set(pk, { limitId: pool.limitId, limitName: pool.limitName || pool.limitId, offWins: [] });
      }
    }
  }
  const mergedExtraPools = [];
  for (const [pk, ep] of extraPoolMap.entries()) {
    const sessEpPairs = buildSessionPoolWindows(pk);
    const epRes = mergeWindowSets(ep.offWins, sessEpPairs);
    if (epRes.windows.length) {
      if (epRes.usedOff) usedOfficial = true;
      if (epRes.usedSess) usedSession = true;
      mergedExtraPools.push({ limitId: ep.limitId, limitName: ep.limitName, windows: epRes.windows });
    }
  }

  const hasAnyWindow = mainRes.windows.length > 0 || mergedExtraPools.length > 0;
  const source = !hasAnyWindow
    ? 'none'
    : (usedOfficial && usedSession ? 'mixed' : (usedOfficial ? 'official' : 'session'));

  const out = {
    source,
    recordedAt: Math.max(officialMatchesPlan ? offRecAt : 0, Number(sessBundle?.recordedAt || 0)) || nowMs,
    plan: activePlan,
    windows: mainRes.windows
  };
  // Only carry official entitlements (resetCredits, credits) when official plan matches current active plan
  if (officialMatchesPlan) {
    if (off?.resetCredits && Number(off.resetCredits.availableCount || 0) > 0) out.resetCredits = off.resetCredits;
    if (off?.credits) out.credits = off.credits;
  }
  if (mergedExtraPools.length) out.extraPools = mergedExtraPools;
  return out;
}

// Only return known actions and short, non-sensitive source basenames. Never store
// arguments, URLs, search terms, tool output or a copy of the command in telemetry.
function describeToolStep(name, p = {}) {
  if (/^(pytest|run_tests|test|jest|vitest)$/.test(name)) return '运行测试';
  if (/^(lint|typecheck|check)$/.test(name)) return '检查代码';
  if (/^(read_file|read_text_file|open_file)$/.test(name)) return '读取文件';
  if (/^(list_dir|list_directory|list_files)$/.test(name)) return '查看目录';
  if (/^(grep|grep_files|rg|search_code)$/.test(name)) return '搜索代码';
  if (name === 'update_plan') return '更新计划';
  if (name === 'list_agents') return '查看子任务';
  if (name === 'interrupt_agent') return '暂停子任务';
  if (name === 'list_agent_models') return '查看可用模型';
  if (name === 'curr_time') return '查看时间';
  if (/^(list_mcp_resources|list_mcp_resource_templates)$/.test(name)) return '查看可用资源';
  if (name === 'read_mcp_resource') return '读取资源';
  if (/^mcp__node_repl__js$/.test(name)) return '运行 JavaScript';
  if (/^(imagegen|generate_image)$/.test(name)) return '生成图片';
  if (/^mcp__/.test(name)) return '调用扩展';
  if (name === 'sleep') return '定时等待';
  if (/^(ask_user|request_user_input(_async)?|ask_question)$/.test(name)) return '向你提问';
  if (name === 'send_message_to_user_async') return '发送进度提醒';
  if (/^(wait|write_stdin|wait_agent)$/.test(name)) return '等待执行结果';
  if (/^(spawn_agent|send_message|followup_task)$/.test(name)) return '协调子任务';
  if (/^(web_search|web_search_preview)$/.test(name)) return '搜索网页';
  if (!/^(exec|exec_command|shell|run_shell|shell_command|apply_patch|view_image|command_execution)$/.test(name)) return '';
  let args = p.arguments;
  if (typeof args === 'string' && args.length <= 65536) {
    try { args = JSON.parse(args); } catch { args = null; }
  }
  const raw = p.input ?? args?.cmd ?? args?.command ?? p.command ?? '';
  const text = (Array.isArray(raw) ? raw.slice(-16).join(' ') : String(raw)).slice(0, 8192);
  const target = (action, value) => {
    const file = path.win32.basename(value || '');
    if (!/^[\w\u4e00-\u9fff][\w.\u4e00-\u9fff-]{0,53}\.(?:[cm]?[jt]sx?|py|ps1|sh|css|html|md|rs|go|java|cpp|cs|vue|svelte|json|toml|ya?ml)$/i.test(file)
      || /secret|password|passwd|credential|token|private|auth|api.?key|session|^[\da-f-]{20}/i.test(file)) return action;
    return action + ' · ' + file;
  };
  const patch = text.match(/^\*\*\* (Update|Add|Delete) File: ([^\r\n]+)/m);
  if (patch || name === 'apply_patch' || /\btools\.apply_patch\(/.test(text)) {
    const action = patch?.[1] === 'Add' ? '新增文件' : patch?.[1] === 'Delete' ? '删除文件' : '修改文件';
    return target(action, patch?.[2] || Object.keys(p.changes || {})[0]);
  }
  if (name === 'view_image' || /\btools\.view_image\(/.test(text)) return '查看图片';
  if (/\btools\.web__run\(/.test(text)) return '查阅网页';
  if (/\btools\.write_stdin\(/.test(text) && !/\btools\.exec_command\(/.test(text)) return '等待执行结果';
  const test = text.match(/\b(?:node|python3?|pytest)\s+(?:-[\w-]+\s+)*["']?((?:\.?[\\/]+)?tests?[\\/]+[\w./\\-]+)/i);
  if (test) return target('运行测试', test[1]);
  if (/\b(?:(?:npm|pnpm|yarn)\s+(?:run\s+)?test|pytest|node --test|cargo test)\b/i.test(text)) return '运行测试';
  if (/\b(?:node\s+build\.[cm]?js|(?:npm|pnpm|yarn)\s+(?:run\s+)?build|cargo build)\b/i.test(text)) return '构建项目';
  if (/\bgit\s+diff\b/i.test(text)) return '检查代码差异';
  if (/\bgit\s+status\b/i.test(text)) return '查看工作区状态';
  if (/\bgit\s+log\b/i.test(text)) return '查看提交记录';
  const read = text.match(/\b(?:Get-Content|cat|type|head|tail|readFileSync|readFile)\b[\s(]+(?:-[-\w]+\s+(?:utf8\s+)?)*["']?([^\s"'|;,()]+)/i);
  if (read) return target('读取文件', read[1]);
  const search = text.match(/\b(?:rg|grep|Select-String)\s+([^;|\r\n]{1,512})/i);
  if (search) {
    // Require a separate search pattern and path, never use a lone query as a filename.
    const parts = search[1].match(/"[^"]*"|'[^']*'|[^\s"'()`{}]+/g)?.filter(x => !x.startsWith('-')) || [];
    return target('搜索代码', parts.length > 1 ? parts.at(-1).replace(/^["']|["']$/g, '') : '');
  }
  if (/\b(?:Get-ChildItem|ls|dir)\s/i.test(text)) return '查看目录';
  if (/\b(?:Get-Process|Get-CimInstance)\b/i.test(text)) return '检查运行进程';
  if (/\bGet-FileHash\b/i.test(text)) return '校验文件';
  if (/\bnode\s+--check\b/.test(text)) return '检查脚本语法';
  if (/\bpython3?\b/i.test(text)) return '运行 Python 脚本';
  if (/\bnode\b/i.test(text)) return '运行 Node.js 脚本';
  return name === 'exec' ? '执行脚本' : '执行终端命令';
}

function toolLabel(name, kind, payload) {
  return describeToolStep(name, payload) || (kind === 'FileChange' ? '修改文件'
    : kind === 'ImageView' ? '查看图片' : kind === 'Extension' || /^mcp__/.test(name) ? '调用扩展'
    : /confirm/.test(name) ? '请求确认' : '调用其他工具');
}

const VALID_EXEC_KINDS = new Set(['none', 'running', 'waiting', 'completed', 'stopped', 'error']);
const SAME_TS_EXEC_RANK = { completed: 5, error: 4, stopped: 3, waiting: 2, running: 1, none: 0 };
const DISPLAY_STATUS_PRIO = { waiting: 5, running: 4, error: 3, completed: 2, stopped: 1, idle: 0 };
const STOP_REASON_RE = /^(?:interrupted|turn[_\s-]?interrupted|task[_\s-]?interrupted|user[_\s-]?cancell?ed|cancell?ed|cancell?ation|user[_\s-]?stopped|stopped|manual[_\s-]?stop|aborted|turn[_\s-]?aborted|task[_\s-]?aborted|user[_\s-]?aborted|user[_\s-]?interrupted|replaced|superseded|review[_\s-]?ended|shutdown|client[_\s-]?closed)$/i;
const STOP_ONLY_TEXT_RE = /^(?:interrupted|turn[_\s-]?interrupted|task[_\s-]?interrupted|user[_\s-]?cancell?ed|cancell?ed|cancell?ation|user[_\s-]?stopped|stopped|manual[_\s-]?stop|aborted|turn[_\s-]?aborted|task[_\s-]?aborted|user[_\s-]?aborted|user[_\s-]?interrupted|replaced|superseded|review[_\s-]?ended|shutdown|client[_\s-]?closed|none|null|false|ok|已停止|已中断|用户取消|手动停止|手动中断)$/i;
const ERROR_REASON_RE = /^(?:error|failed|failure|timeout|timed_?out|turn_failed|task_failed|fatal|crash|crashed|panic|oom|api_error|stream_error|network_error|server_error|internal_error|rate_limit(?:ed)?|rate_limit_exceeded|usage_limit(?:_exceeded)?|quota_exceeded|context_length_exceeded|context_window_exceeded|auth_error|unauthorized|permission_denied|forbidden|transport_error|model_error|upstream_error|bad_request|invalid_request|sandbox_error|disconnected)$/i;
const ERROR_REASON_SUFFIX_RE = /(?:^|[_-])(?:error|failed|failure|timeout|timed_out|crash|panic|exceeded|denied|refused|reset)$/i;
const SENSITIVE_TEXT_RE = /(?:(?:^|[\s"'=:])(?:sk-[a-zA-Z0-9_-]{8,}|gh[pousr]_[a-zA-Z0-9]{8,}|AKIA[0-9A-Z]{8,}|AIza[0-9A-Za-z_-]{16,}|xox[baprs]-[0-9A-Za-z-]{8,}|eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,})|bearer\s+\S+|https?:\/\/|[a-zA-Z]:\\|\\\\[^\s\\]+\\|\/(?:Users|home|var|etc|tmp|opt|usr|root|Windows|Program Files)\/|\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|private[_-]?key)\s*[:=])/i;
const ALLOWED_STEP_ACTIONS = new Set([
  '运行测试', '检查代码', '读取文件', '查看目录', '搜索代码', '更新计划',
  '查看子任务', '暂停子任务', '查看可用模型', '查看时间', '查看可用资源',
  '读取资源', '运行 JavaScript', '生成图片', '调用扩展', '定时等待',
  '向你提问', '发送进度提醒', '等待执行结果', '协调子任务', '搜索网页',
  '新增文件', '删除文件', '修改文件', '查看图片', '查阅网页', '构建项目',
  '检查代码差异', '查看工作区状态', '查看提交记录', '检查运行进程',
  '校验文件', '检查脚本语法', '运行 Python 脚本', '运行 Node.js 脚本',
  '执行脚本', '执行终端命令', '请求确认', '调用其他工具',
  '模型请求', '流式生成', '沙箱执行', '审批确认', '工具调用'
]);
const ALLOWED_CANONICAL_REASONS = new Set([
  '执行超时',
  '上下文超出长度上限',
  '触发频率或额度限制',
  '鉴权失败或权限不足',
  '沙箱执行受限',
  '服务端响应异常',
  '网络或流式连接中断',
  '请求参数无效',
  '模型服务不可用',
  '运行进程异常退出'
]);
const ALLOWED_HTTP_REASON_RE = /^(?:服务端响应异常|网络连接中断|请求异常) \(HTTP [45]\d{2}\)$/;
const SPAWN_AGENT_TOOL_RE = /^(?:spawn_agent|spawn_subagent|create_agent)$/i;
const FOLLOWUP_DISPATCH_TOOL_RE = /^(?:followup_task|assign_task|dispatch_task|delegate_task|reassign_task)$/i;
const COORD_AGENT_TOOL_RE = /^(?:send_message|send_input|message_agent|resume_agent)$/i;
const AGENT_PATH_TARGET_RE = /^\/root\/[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/;
const MAX_SUBAGENT_TASKS = 48;
const MAX_PENDING_AGENT_CALLS = 32;
const MAX_COMPACT_MARKERS = 48;
const MAX_COMPACT_TS_PER_TURN = 16;
const MAX_PENDING_COMPACTED_TS = 8;
const TASK_GOAL_MAX_LEN = 32;
const TASK_GOAL_FIELDS = ['task_summary', 'goal', 'objective', 'task', 'summary', 'prompt', 'message', 'instructions', 'description', 'input'];
const EXPLICIT_GOAL_ONLY_FIELDS = ['task_summary', 'goal', 'objective', 'task', 'summary'];
const AGENT_TARGET_FIELDS = ['agent_id', 'agentId', 'thread_id', 'threadId', 'subagent_id', 'subagentId', 'target', 'recipient', 'id'];

function sanitizeAgentCallId(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s || s.length > 96 || !/^[a-zA-Z0-9_.:-]+$/.test(s)) return '';
  if (/^(?:sk-|gh[pousr]_|AKIA|AIza|xox[baprs]-|eyJ)/i.test(s)) return '';
  return s;
}

function isNewerTaskOrder(candTs, candSeq, prevTs, prevSeq) {
  if (candTs > 0 && prevTs > 0 && candTs !== prevTs) return candTs > prevTs;
  return candSeq >= prevSeq;
}

function parseStructuredToolObj(raw) {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 32768 || trimmed[0] !== '{') return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeAgentTargetKey(raw, allowPath = false) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s || s.length > 96) return '';
  if (UUID_RE.test(s)) return s;
  if (allowPath && AGENT_PATH_TARGET_RE.test(s)) return `path:${s}`;
  return '';
}

function extractExplicitAgentTarget(raw, { allowPath = false, depth = 0 } = {}) {
  if (depth > 2 || !raw) return '';
  const obj = parseStructuredToolObj(raw);
  if (!obj) return '';
  for (const k of AGENT_TARGET_FIELDS) {
    const hit = normalizeAgentTargetKey(obj[k], allowPath);
    if (hit) return hit;
  }
  for (const nest of ['response', 'result', 'data', 'output']) {
    if (obj[nest] != null) {
      const hit = extractExplicitAgentTarget(obj[nest], { allowPath, depth: depth + 1 });
      if (hit) return hit;
    }
  }
  return '';
}

function sanitizeTaskGoal(raw) {
  if (typeof raw !== 'string') return '';
  const lines = raw.slice(0, 2048).split(/\r?\n/);
  for (const rawLine of lines) {
    let s = rawLine.replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s || /^```/.test(s) || /^<[^>]+>$/.test(s)) continue;
    s = s.replace(/^(?:[#>*•·]+\s*|\d+[.)、]\s*|-\s+|\*\s+)+/, '').trim();
    s = s.replace(/^(?:task|goal|objective|summary|prompt|instructions|任务|目标|说明)\s*[:：-]\s*/i, '').trim();
    s = s.replace(/`+/g, '').replace(/\s+/g, ' ').trim();
    if (!s) continue;
    if (SENSITIVE_TEXT_RE.test(s)) return '';
    if (/\b[a-f0-9]{20,}\b/i.test(s) || /[\w.+-]+@[\w-]+\.[\w.-]+/.test(s)) return '';
    if (/(?:[a-zA-Z]:\\|\\\\[^\s\\]+\\|\/(?:Users|home|var|etc|tmp|opt|usr|root|Windows|Program Files)\/)/i.test(s)) return '';
    if (s.length > TASK_GOAL_MAX_LEN) s = `${s.slice(0, TASK_GOAL_MAX_LEN - 1).trimEnd()}…`;
    return s;
  }
  return '';
}

function extractExplicitTaskGoalFromArgs(args, explicitOnly = false) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) return '';
  const fields = explicitOnly ? EXPLICIT_GOAL_ONLY_FIELDS : TASK_GOAL_FIELDS;
  for (const k of fields) {
    if (typeof args[k] === 'string' && args[k].trim()) {
      return sanitizeTaskGoal(args[k]);
    }
  }
  return '';
}

function sanitizeTurnId(raw) {
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0) return String(raw);
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s || s.length > 64) return '';
  if (!/^[a-zA-Z0-9_.:-]+$/.test(s)) return '';
  if (/^(?:sk-|gh[pousr]_|AKIA|AIza|xox[baprs]-|eyJ)/i.test(s)) return '';
  return s;
}

function sanitizePlanStep(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || SENSITIVE_TEXT_RE.test(s) || /(?:[a-zA-Z]:[\\/]|\/(?:Users|home)\/|\bhttps?:\/\/|\S+@\S+|\b[a-f0-9]{24,}\b)/i.test(s)) return '';
  return s.length > 96 ? s.slice(0, 95) + '…' : s;
}

function parsePlanItems(rawPlan) {
  if (!Array.isArray(rawPlan)) return null;
  const out = [];
  for (const it of rawPlan) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
    const label = sanitizePlanStep(it.step ?? it.label ?? '');
    if (!label) continue;
    const st = String(it.status || '').toLowerCase();
    const status = (st === 'completed' || st === 'done') ? 'done'
      : (st === 'in_progress' || st === 'active') ? 'active'
      : (st === 'error' || st === 'failed') ? 'error'
      : (st === 'stopped' || st === 'aborted') ? 'stopped'
      : 'pending';
    out.push({ label, name: 'plan', kind: 'Plan', status, durationMs: null });
    if (out.length >= 24) break;
  }
  return out.length ? out : null;
}

function sanitizeStepLabel(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.length > 64) return '';
  if (/[\\/]/.test(trimmed) || /[a-zA-Z]:/.test(trimmed) || SENSITIVE_TEXT_RE.test(trimmed)) return '';
  if (/\b[a-f0-9]{20,}\b/i.test(trimmed)) return '';
  const hasSep = trimmed.includes(' · ');
  const actionPart = hasSep ? trimmed.split(' · ', 1)[0].trim() : trimmed;
  if (ALLOWED_STEP_ACTIONS.has(actionPart)) {
    if (!hasSep) return actionPart;
    const filePart = trimmed.slice(trimmed.indexOf(' · ') + 3).trim();
    if (/^[\w\u4e00-\u9fff][\w.\u4e00-\u9fff-]{0,36}\.(?:[cm]?[jt]sx?|py|ps1|sh|css|html|md|rs|go|java|cpp|cs|vue|svelte|json|toml|ya?ml)$/i.test(filePart)
      && !/secret|password|passwd|credential|token|private|auth|api.?key|session|^[\da-f-]{20}/i.test(filePart)) {
      const combined = `${actionPart} · ${filePart}`;
      return combined.length <= 48 ? combined : actionPart;
    }
    return actionPart;
  }
  if (/^[a-zA-Z][a-zA-Z0-9_.-]{0,47}$/.test(trimmed)) {
    const described = describeToolStep(trimmed, {});
    if (described) return sanitizeStepLabel(described);
    const low = trimmed.toLowerCase();
    if (/^(?:model|llm|inference|api|request|response)$/.test(low)) return '模型请求';
    if (/^(?:stream|streaming|generating|generation)$/.test(low)) return '流式生成';
    if (/^(?:sandbox|sandbox_exec)$/.test(low)) return '沙箱执行';
    if (/^(?:approval|confirm|confirmation)$/.test(low)) return '审批确认';
    if (/^(?:tool|tool_call|function_call)$/.test(low)) return '工具调用';
    if (/^(?:patch|edit|write|file_change|apply_patch)$/.test(low)) return '修改文件';
    if (/^(?:shell|command|command_execution|exec|exec_command)$/.test(low)) return '执行终端命令';
    if (/^(?:mcp|extension)$/.test(low)) return '调用扩展';
  }
  return '';
}

function isSafeErrorCodeSlug(cand) {
  if (typeof cand !== 'string') return false;
  const s = cand.trim();
  if (!s || s.length < 2 || s.length > 48) return false;
  if (/^(?:error|failed|failure|turn_failed|task_failed|other|unknown)$/i.test(s)) return false;
  if (STOP_ONLY_TEXT_RE.test(s)) return false;
  if (!/^[a-zA-Z][a-zA-Z0-9_.:-]{1,47}$/.test(s)) return false;
  if (/(?:secret|token|password|passwd|apikey|api_key|bearer|cookie|session|sk-|gh[pousr]_|akia|aiza|eyj)/i.test(s)) return false;
  if (/^[a-f0-9]{16,}$/i.test(s)) return false;
  return true;
}

function isAllowedFailureReason(raw) {
  if (raw === '') return true;
  if (typeof raw !== 'string' || raw.length > 72) return false;
  if (SENSITIVE_TEXT_RE.test(raw)) return false;
  if (ALLOWED_CANONICAL_REASONS.has(raw)) return true;
  if (ALLOWED_HTTP_REASON_RE.test(raw)) return true;
  return isSafeErrorCodeSlug(raw);
}

function extractReasonToken(raw) {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const cand = raw.type ?? raw.code ?? raw.reason ?? '';
    if (typeof cand === 'string') return cand.trim();
  }
  return '';
}

function isConcreteErrorValue(val, depth = 0) {
  if (val == null || val === false || val === '' || depth > 3) return false;
  if (typeof val === 'number') return Number.isInteger(val) && val >= 400 && val <= 599;
  if (typeof val === 'string') {
    const s = val.trim();
    return Boolean(s && !STOP_ONLY_TEXT_RE.test(s));
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    return Object.values(val).some(v => isConcreteErrorValue(v, depth + 1));
  }
  return false;
}

function isConcreteCodexErrorInfo(raw) {
  if (isConcreteErrorValue(raw)) return true;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return Object.keys(raw).some(k => {
      const s = String(k || '').trim();
      return Boolean(
        s
        && !STOP_ONLY_TEXT_RE.test(s)
        && !/^(?:message|code|type|reason|status|status_code|http_status_code|error|codex_error_info)$/i.test(s)
      );
    });
  }
  return false;
}

function hasExplicitErrorPayload(p) {
  if (!p || typeof p !== 'object') return false;
  if (isConcreteErrorValue(p.error)) return true;
  const errObj = (p.error && typeof p.error === 'object' && !Array.isArray(p.error)) ? p.error : null;
  if (isConcreteCodexErrorInfo(p.codex_error_info)) return true;
  if (errObj && isConcreteCodexErrorInfo(errObj.codex_error_info)) return true;
  if (isConcreteErrorValue(p.error_code)) return true;
  if (isConcreteErrorValue(p.error_message)) return true;
  if (isConcreteErrorValue(p.failure_reason)) return true;
  return false;
}

function classifyExecAbortOrError(p) {
  if (!p || typeof p !== 'object') return 'ignore';
  const type = typeof p.type === 'string' ? p.type : '';
  if (type === 'task_complete') {
    return hasExplicitErrorPayload(p) ? 'error' : 'ignore';
  }
  if (type === 'turn_failed' || type === 'task_failed') return 'error';
  if (type === 'error') {
    if (p.will_retry === true || p.recoverable === true || p.fatal === false) return 'ignore';
    return 'error';
  }
  if (type === 'stream_error') {
    return p.will_retry === false ? 'error' : 'ignore';
  }
  if (type === 'turn_aborted') {
    if (hasExplicitErrorPayload(p)) return 'error';
    const reason = extractReasonToken(p.reason);
    if (reason && !STOP_REASON_RE.test(reason) && (ERROR_REASON_RE.test(reason) || ERROR_REASON_SUFFIX_RE.test(reason))) {
      return 'error';
    }
    return 'stopped';
  }
  return 'ignore';
}

function sanitizeFailureReason(p) {
  if (!p || typeof p !== 'object') return '';
  let codexErrKey = '';
  let codexHttpStatus = null;
  const errObj = (p.error && typeof p.error === 'object' && !Array.isArray(p.error)) ? p.error : null;
  const rawCodexErrInfo = p.codex_error_info ?? errObj?.codex_error_info;
  if (typeof rawCodexErrInfo === 'string') {
    codexErrKey = rawCodexErrInfo.trim();
  } else if (rawCodexErrInfo && typeof rawCodexErrInfo === 'object' && !Array.isArray(rawCodexErrInfo)) {
    const keys = Object.keys(rawCodexErrInfo);
    if (keys.length) {
      codexErrKey = String(keys[0] || '').trim();
      const nested = rawCodexErrInfo[codexErrKey];
      if (nested && typeof nested === 'object') {
        const hs = Number(nested.http_status_code ?? nested.status_code ?? nested.status);
        if (Number.isInteger(hs) && hs >= 400 && hs <= 599) codexHttpStatus = hs;
      }
    }
  }
  const codeRaw = typeof p.code === 'string' ? p.code.trim()
    : (typeof p.error_code === 'string' ? p.error_code.trim()
    : (typeof errObj?.code === 'string' ? errObj.code.trim()
    : (typeof errObj?.type === 'string' ? errObj.type.trim() : '')));
  const reasonRaw = extractReasonToken(p.reason);
  const failReasonRaw = typeof p.failure_reason === 'string' ? p.failure_reason.trim() : '';
  const msgRaw = typeof p.error_message === 'string' ? p.error_message.trim()
    : (typeof p.error === 'string' ? p.error.trim()
    : (typeof errObj?.message === 'string' ? errObj.message.trim()
    : (typeof p.message === 'string' ? p.message.trim() : '')));
  const statusCand = Number(
    p.http_status_code ?? p.status_code ?? p.status
    ?? errObj?.http_status_code ?? errObj?.status_code ?? errObj?.status
    ?? codexHttpStatus
  );
  let httpStatus = (Number.isInteger(statusCand) && statusCand >= 400 && statusCand <= 599) ? statusCand : null;
  const probe = [codexErrKey, codeRaw, reasonRaw, failReasonRaw, msgRaw.slice(0, 240)].filter(Boolean).join(' ');
  if (!httpStatus && probe) {
    const hm = probe.match(/\b(?:http|status(?:[_\s-]?code)?)\s*[:=]?\s*(4\d{2}|5\d{2})\b/i);
    if (hm) {
      const parsed = Number(hm[1]);
      if (parsed >= 400 && parsed <= 599) httpStatus = parsed;
    }
  }
  if (!probe && !httpStatus) return '';

  if (/(?:timeout|timed[_\s-]?out|etimedout|deadline[_\s-]?exceeded)/i.test(probe)) return '执行超时';
  if (/context[_\s-]?(?:window|length)[_\s-]?exceeded|maximum context length|too many tokens/i.test(probe)) return '上下文超出长度上限';
  if (httpStatus === 429 || /(?:rate[_\s-]?limit(?:ed|[_\s-]?exceeded)?|usage[_\s-]?limit(?:[_\s-]?exceeded)?|quota[_\s-]?exceeded|too many requests)/i.test(probe)) return '触发频率或额度限制';
  if (httpStatus === 401 || httpStatus === 403 || /(?:unauthorized|unauthenticated|auth[_\s-]?error|invalid[_\s-]?api[_\s-]?key|forbidden|permission[_\s-]?denied)/i.test(probe)) return '鉴权失败或权限不足';
  if (/sandbox(?:[_\s-]?error|[_\s-]?denied)?/i.test(probe)) return '沙箱执行受限';
  if ((httpStatus >= 500 && httpStatus <= 599) || /(?:internal[_\s-]?server[_\s-]?error|bad[_\s-]?gateway|service[_\s-]?unavailable|gateway[_\s-]?timeout|upstream[_\s-]?error|server[_\s-]?error|overloaded)/i.test(probe)) {
    return httpStatus ? `服务端响应异常 (HTTP ${httpStatus})` : '服务端响应异常';
  }
  if (/(?:network[_\s-]?error|stream[_\s-]?(?:error|disconnected|closed)|response[_\s-]?stream[_\s-]?disconnected|http[_\s-]?connection[_\s-]?failed|connection[_\s-]?(?:failed|refused|reset|closed)|econnrefused|econnreset|enotfound|ehostunreach|socket hang up|transport[_\s-]?error|\bdisconnected\b)/i.test(probe)) {
    return httpStatus ? `网络连接中断 (HTTP ${httpStatus})` : '网络或流式连接中断';
  }
  if (httpStatus === 400 || /(?:bad[_\s-]?request|invalid[_\s-]?request)/i.test(probe)) return '请求参数无效';
  if (/model[_\s-]?(?:error|not[_\s-]?found|unavailable)/i.test(probe)) return '模型服务不可用';
  if (/\b(?:oom|out[_\s-]?of[_\s-]?memory|crash(?:ed)?|panic|segfault)\b/i.test(probe)) return '运行进程异常退出';

  const slugCandidates = [codeRaw, codexErrKey, failReasonRaw, reasonRaw];
  for (const cand of slugCandidates) {
    if (isSafeErrorCodeSlug(cand)) return cand.trim().slice(0, 48);
  }
  if (httpStatus) return `请求异常 (HTTP ${httpStatus})`;
  return '';
}

function sanitizeFailureDetailObj(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const eventAt = raw.eventAt == null ? null : (Number.isFinite(raw.eventAt) && raw.eventAt > 0 ? Math.round(raw.eventAt) : undefined);
  if (eventAt === undefined) return undefined;
  if (raw.turnId != null && typeof raw.turnId !== 'string') return undefined;
  const turnId = raw.turnId ? sanitizeTurnId(raw.turnId) : '';
  if (raw.turnId && !turnId) return undefined;
  const turnSeq = raw.turnSeq == null ? null : (Number.isSafeInteger(raw.turnSeq) && raw.turnSeq > 0 ? raw.turnSeq : undefined);
  if (turnSeq === undefined) return undefined;
  if (raw.step != null && typeof raw.step !== 'string') return undefined;
  const step = raw.step ? sanitizeStepLabel(raw.step) : '';
  if (raw.step && !step) return undefined;
  if (raw.reason != null && typeof raw.reason !== 'string') return undefined;
  const rawReason = typeof raw.reason === 'string' ? raw.reason.replace(/[\r\n\t\x00-\x1f]+/g, ' ').trim() : '';
  if (!isAllowedFailureReason(rawReason)) return undefined;
  if (raw.eventType != null && typeof raw.eventType !== 'string') return undefined;
  const eventType = typeof raw.eventType === 'string' ? raw.eventType.trim().slice(0, 24) : '';
  if (eventType && !/^[a-zA-Z0-9_.-]+$/.test(eventType)) return undefined;
  return { eventAt, turnId, turnSeq, step, reason: rawReason, eventType };
}

function isContextCompactionItemType(raw) {
  if (typeof raw !== 'string') return false;
  return raw.trim().toLowerCase().replace(/[_-\s]+/g, '') === 'contextcompaction';
}

function pushUniqueSortedTs(arr, ts, limit = MAX_COMPACT_TS_PER_TURN) {
  if (!Number.isSafeInteger(ts) || ts <= 0) return;
  if (arr.includes(ts)) return;
  arr.push(ts);
  arr.sort((a, b) => a - b);
  if (arr.length > limit) arr.length = limit;
}

function isValidCompactMarkerKey(k) {
  if (typeof k !== 'string' || !k || k.length > 72) return false;
  if (k.startsWith('id:')) {
    const tid = k.slice(3);
    return Boolean(tid && sanitizeTurnId(tid) === tid);
  }
  return /^anon:[1-9]\d{0,9}$/.test(k);
}

function sanitizeCompactMarkerObj(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const normList = (arr, limit) => {
    if (arr == null) return [];
    if (!Array.isArray(arr) || arr.length > limit) return null;
    const out = [];
    for (const v of arr) {
      if (!Number.isSafeInteger(v) || v <= 0) return null;
      if (!out.includes(v)) out.push(v);
    }
    out.sort((a, b) => a - b);
    return out;
  };
  const itemTs = normList(raw.itemTs, MAX_COMPACT_TS_PER_TURN);
  const nativeTs = normList(raw.nativeTs, MAX_COMPACT_TS_PER_TURN);
  if (!itemTs || !nativeTs) return null;
  return { itemTs, nativeTs };
}

function cloneCompactSignal(sig) {
  if (!sig || typeof sig !== 'object') return null;
  return {
    turnId: typeof sig.turnId === 'string' ? sig.turnId : '',
    startedAt: Number.isFinite(sig.startedAt) && sig.startedAt > 0 ? Math.round(sig.startedAt) : 0,
    completedAt: Number.isFinite(sig.completedAt) && sig.completedAt > 0 ? Math.round(sig.completedAt) : 0,
    failedAt: Number.isFinite(sig.failedAt) && sig.failedAt > 0 ? Math.round(sig.failedAt) : 0,
    stoppedAt: Number.isFinite(sig.stoppedAt) && sig.stoppedAt > 0 ? Math.round(sig.stoppedAt) : 0,
    compactAt: Number.isFinite(sig.compactAt) && sig.compactAt > 0 ? Math.round(sig.compactAt) : 0
  };
}

function sanitizeTurnRecordObj(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const key = typeof raw.key === 'string' && raw.key.length > 0 && raw.key.length <= 72 ? raw.key : '';
  if (!key) return null;
  if (raw.turnId != null && typeof raw.turnId !== 'string') return null;
  const turnId = raw.turnId ? sanitizeTurnId(raw.turnId) : '';
  if (raw.turnId && !turnId) return null;
  const term = typeof raw.terminalKind === 'string' ? raw.terminalKind : '';
  if (term && term !== 'completed' && term !== 'stopped' && term !== 'error') return null;
  const fd = sanitizeFailureDetailObj(raw.failureDetail);
  if (fd === undefined) return null;
  const numNonNeg = v => (Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
  const startedAt = numNonNeg(raw.startedAt ?? 0);
  const firstExecAt = numNonNeg(raw.firstExecAt ?? 0);
  const lastExecAt = numNonNeg(raw.lastExecAt ?? 0);
  const terminalAt = numNonNeg(raw.terminalAt ?? 0);
  const completedAt = numNonNeg(raw.completedAt ?? 0);
  const stoppedAt = numNonNeg(raw.stoppedAt ?? 0);
  const failedAt = numNonNeg(raw.failedAt ?? 0);
  if (raw.compactAt != null && numNonNeg(raw.compactAt) === null) return null;
  if (startedAt === null || firstExecAt === null || lastExecAt === null || terminalAt === null
    || completedAt === null || stoppedAt === null || failedAt === null) return null;
  if (term === 'completed' && (failedAt > 0 || stoppedAt > 0 || raw.failureDetail != null)) return null;
  if (term === 'error' && (completedAt > 0 || stoppedAt > 0)) return null;
  if (term === 'stopped' && (completedAt > 0 || failedAt > 0 || raw.failureDetail != null)) return null;
  if (!term && (completedAt > 0 || failedAt > 0 || stoppedAt > 0 || terminalAt > 0 || raw.failureDetail != null)) return null;
  const turnSeq = raw.turnSeq == null ? null : (Number.isSafeInteger(raw.turnSeq) && raw.turnSeq >= 0 ? raw.turnSeq : undefined);
  if (turnSeq === undefined) return null;
  const order = Number.isSafeInteger(raw.order) && raw.order >= 0 ? raw.order : 0;
  const activePhase = typeof raw.activePhase === 'string' && raw.activePhase.length <= 24 ? raw.activePhase : 'idle';
  if (!term && startedAt === 0 && firstExecAt === 0 && lastExecAt === 0 && activePhase === 'idle' && !raw.waitingForInput) return null;
  const lastToolName = typeof raw.lastToolName === 'string' ? raw.lastToolName.slice(0, 64) : null;
  const lastToolKind = typeof raw.lastToolKind === 'string' ? raw.lastToolKind.slice(0, 32) : null;
  return {
    key,
    turnId,
    turnSeq,
    startedAt,
    firstExecAt,
    lastExecAt,
    terminalKind: term,
    terminalAt,
    completedAt,
    stoppedAt,
    failedAt,
    failureDetail: term === 'error' ? fd : null,
    activePhase,
    waitingForInput: Boolean(raw.waitingForInput),
    lastToolName,
    lastToolKind,
    order
  };
}

// Desktop auto-titles may end halfway through the first Pulse instruction.
// Keep only a bounded display title, never substitute it into the stored session or native title.
const grillStart = /^【需求追问·(快速确认|深度追问|方案评审)】有 \$pulse-grill 时请使用。先查上下文，跳过已知信息。/;
function firstGrillRequest(p) {
  const parts = typeof p.message === 'string' ? [p.message] : typeof p.content === 'string' ? [p.content] :
    Array.isArray(p.content) ? p.content.filter(x=>x?.type==='input_text').map(x=>x.text) : [];
  for (let raw of parts) {
    if (typeof raw !== 'string') continue;
    raw = raw.trimStart();
    if (/^# Files mentioned by the user:/.test(raw)) raw = raw.split(/^## My request:\s*/m,2)[1] || '';
    if (!raw || /^(?:# AGENTS\.md instructions|<environment_context>|<permissions instructions>|<send_user_message_question_reply>)/.test(raw)) continue;
    const mode = grillStart.exec(raw);
    if (!mode) return null;
    const head = raw.slice(0,260).match(/^.+?发问后立即等待我的实际回复，不代答、不提前总结。发卡成功、预选和超时都不算回答。答完再汇总方案和验收标准，等我明确确认才动手。补充意见不算确认。(?=\s|$)/);
    const body = head && raw.slice(head[0].length).trimStart().split(/\r?\n/,1)[0].trim().slice(0,100);
    return body ? { mode:mode[1], body } : null;
  }
}
// A screenshot can take the first user row over the parser's 4 MiB limit.
// Recover only a complete JSON input_text value from its bounded leading portion.
function grillFromHeader(text) {
  for (const line of text.split('\n')) {
    const start = line.slice(0,32768);
    if (!start.includes('【需求追问') || !/^.{0,140}"type":"response_item","payload":\{"type":"message".{0,256}"role":"user"/.test(start)) continue;
    const part = /"type":"input_text","text":("(?:[^"\\]|\\.)*")/.exec(start);
    if (part) {
      try { return firstGrillRequest({message:JSON.parse(part[1])}) || null; } catch { return null; }
    }
  }
  return null;
}
function grillDisplay(g) {
  const label = g?.parsers?.find(x=>x.grillTitle)?.grillTitle || g?.primary?.grillTitle;
  return label ? {grillTitle:label} : {};
}

class SessionFileParser {
  constructor(filename) {
    this.filename = filename;
    this._refreshPromise = null;
    this._refreshQueued = false;
    this.reset();
  }
  reset() {
    this.offset = 0;
    this.mtimeMs = 0;
    this.size = 0;
    this.ino = 0;
    this.birthtimeMs = 0;
    this.headSig = '';
    this.headSigLen = 0;
    this.decoder = new StringDecoder('utf8');
    this.pending = '';
    this.primaryMetaSeen = false;
    this.threadId = null;
    this.parentThreadId = null;
    this.isSubagent = false;
    this.agentNickname = '';
    this.agentRole = '';
    this.agentPath = '';
    this.depth = 0;
    this.startedAt = 0;
    this.title = '';
    this.grillTitle = undefined;
    this.checkGrillHeader = false;
    this.cwd = '';
    this.folderName = '';
    this.model = null;
    this.updatedAt = 0;
    this.totals = emptyUsage();
    this.contextUsed = 0;
    this.contextWindow = 258400;
    this.contextBreakdown = null;
    this.compactions = 0;
    this.pendingCompactUsage = null;
    this.cacheHitRate = 0;
    this.hasCacheSample = false;
    this.lastSpeed = 0;
    this.lastFirstTokenMs = null;
    this.lastDurationMs = null;
    this.activeTurn = false;
    this.activePhase = 'idle';
    this.runningTools = new Map();
    this.toolHistory = [];
    this.lastToolKind = null;
    this.lastToolName = null;
    this.quota = null;
    this.quotaSamples = new Map(); // limitId\u001fplan\u001fwinKey -> { limitId, limitName, plan, percent, minutes, reset, recordedAt }
    this.responses = new Map(); // thread:responseId -> record
    this.legacyTotals = emptyUsage();
    this.dailyLegacy = new Map(); // yyyy-mm-dd -> usage
    this.dailyLegacyModels = new Map(); // yyyy-mm-dd\u001fmodel -> usage
    this.legacyRequestCount = 0;
    this.legacyDailyRequests = new Map(); // yyyy-mm-dd -> count
    this.legacyDailyModelRequests = new Map(); // yyyy-mm-dd\u001fmodel -> count
    this.legacyHourly = new Map(); // hour(0..23) -> { tokens, billable, requests, costUsd }
    this.legacyModelStats = new Map(); // model -> { requests, speedSum, speedCount, peakSpeed, ttftSum, ttftCount, ttfts }
    this.legacyNightRequests = 0;
    this.legacyPeakSpeed = 0;
    this.prevLegacyTotal = null;
    this.pendingLegacySteps = [];
    this.turnSeq = 0;
    this.turnHistory = [];
    this.completedTurns = [];
    this.completedTurnCount = 0;
    this.currentTurnAgg = null;
    this.turnStartAt = 0;
    this.turnFirstTokenAt = 0;
    this.turnTtftRecorded = false;
    this.lastGenAnchorAt = 0;
    this.turnTools = [];
    this.turnPlan = null;
    this.waitingForInput = false;
    this.lastErrorAt = 0;
    this.turnFailed = false;
    this.turnStopped = false;
    this.completedAt = 0;
    this.stoppedAt = 0;
    this.failedAt = 0;
    this.failureDetail = null;
    this.currentTurnId = null;
    this.latestTurnId = null;
    this.latestTurnStartAt = 0;
    this.activeTurnKey = null;
    this.latestTurnKey = null;
    this.anonTurnSeq = 0;
    this.turns = new Map();
    this.compactMarkers = new Map();
    this.pendingCompactedTs = [];
    this.lastExecEventAt = 0;
    this.lastTurnEventAt = 0;
    this.lastExecOrder = 0;
    this.lastExecKind = 'none';
    this.subagentTasks = new Map();
    this.pendingAgentCalls = new Map();
    this.agentCallSeq = 0;
  }

  recordSubagentTask(targetKey, goal, ts = 0, seq = 0) {
    const isUuid = UUID_RE.test(targetKey || '');
    const isPath = typeof targetKey === 'string' && targetKey.startsWith('path:') && AGENT_PATH_TARGET_RE.test(targetKey.slice(5));
    if (!isUuid && !isPath) return false;
    const cleanGoal = sanitizeTaskGoal(goal);
    if (!cleanGoal) return false;
    const effTs = Number.isFinite(ts) && ts > 0 ? Math.round(ts) : 0;
    const effSeq = Number.isSafeInteger(seq) && seq > 0 ? seq : ++this.agentCallSeq;
    const prev = this.subagentTasks.get(targetKey);
    if (prev && !isNewerTaskOrder(effTs, effSeq, prev.updatedAt || 0, prev.seq || 0)) return false;
    if (prev) this.subagentTasks.delete(targetKey);
    this.subagentTasks.set(targetKey, { goal: cleanGoal, updatedAt: effTs || prev?.updatedAt || 0, seq: effSeq });
    while (this.subagentTasks.size > MAX_SUBAGENT_TASKS) {
      const oldest = this.subagentTasks.keys().next().value;
      if (oldest === undefined) break;
      this.subagentTasks.delete(oldest);
    }
    return true;
  }

  async refresh() {
    if (this._refreshPromise) {
      this._refreshQueued = true;
      return this._refreshPromise;
    }
    const run = async () => {
      let anyChanged = false;
      try {
        do {
          this._refreshQueued = false;
          const ch = await this._refreshOnce();
          if (ch) anyChanged = true;
        } while (this._refreshQueued);
      } finally {
        this._refreshPromise = null;
      }
      return anyChanged;
    };
    this._refreshPromise = run();
    return this._refreshPromise;
  }

  async _refreshOnce() {
    let handle;
    try {
      const preStat = await fsp.stat(this.filename);
      const sameIdentity = (!this.ino || !preStat.ino || preStat.ino === this.ino)
        && (!this.birthtimeMs || !preStat.birthtimeMs || Math.abs(preStat.birthtimeMs - this.birthtimeMs) <= 1);
      let titleRecovered = false;
      if (this.checkGrillHeader && sameIdentity && this.offset && !this.grillTitle) {
        this.checkGrillHeader = false;
        const file = await fsp.open(this.filename,'r');
        try {
          const buf = Buffer.alloc(Math.min(this.offset,512*1024));
          const read = await file.read(buf,0,buf.length,0);
          const label = grillFromHeader(buf.toString('utf8',0,read.bytesRead));
          if (label) { this.grillTitle = label; titleRecovered = true; }
        } finally { await file.close(); }
      }
      if (preStat.size === this.offset && preStat.mtimeMs === this.mtimeMs && sameIdentity) return titleRecovered;
      handle = await fsp.open(this.filename, 'r');
      const stat = await handle.stat();
      const replacedByMeta = (this.ino && stat.ino && stat.ino !== this.ino)
        || (this.birthtimeMs && stat.birthtimeMs && Math.abs(stat.birthtimeMs - this.birthtimeMs) > 1);
      const shrunk = stat.size < this.offset;
      const sameSizeRewritten = this.offset > 0 && stat.size === this.offset && stat.mtimeMs !== this.mtimeMs;
      let headMismatch = false;
      if (!replacedByMeta && !shrunk && !sameSizeRewritten && this.offset > 0 && this.headSig && stat.size > 0) {
        const sigLen = this.headSigLen > 0 ? this.headSigLen : Buffer.from(this.headSig, 'base64').length;
        if (sigLen > 0) {
          if (stat.size < sigLen) {
            headMismatch = true;
          } else {
            const probeBuf = Buffer.alloc(sigLen);
            const { bytesRead: probeRead } = await handle.read(probeBuf, 0, sigLen, 0);
            if (probeRead !== sigLen || probeBuf.toString('base64') !== this.headSig) {
              headMismatch = true;
            }
          }
        }
      }
      if (replacedByMeta || shrunk || sameSizeRewritten || headMismatch) {
        this.reset();
      }
      if (stat.size === this.offset && stat.mtimeMs === this.mtimeMs && (!this.ino || stat.ino === this.ino)) return titleRecovered;
      this.mtimeMs = stat.mtimeMs;
      this.size = stat.size;
      this.ino = Number(stat.ino || 0);
      this.birthtimeMs = Number(stat.birthtimeMs || 0);
      const chunk = Buffer.alloc(256 * 1024);
      let changed = false;
      while (this.offset < stat.size) {
        const startOffset = this.offset;
        const len = Math.min(chunk.length, stat.size - this.offset);
        const { bytesRead } = await handle.read(chunk, 0, len, this.offset);
        if (!bytesRead) break;
        if (startOffset === 0) {
          const sigSliceLen = Math.min(256, bytesRead);
          this.headSig = chunk.subarray(0, sigSliceLen).toString('base64');
          this.headSigLen = sigSliceLen;
        }
        this.offset += bytesRead;
        changed = true;
        const decoded = this.decoder.write(chunk.subarray(0, bytesRead));
        const text = this.pending + decoded;
        const lines = text.split('\n');
        this.pending = lines.pop() || '';
        for (const line of lines) this.processLine(line);
        if (this.pending.length > 4 * 1024 * 1024) {
          if (!this.isSubagent && this.grillTitle === undefined) this.grillTitle = grillFromHeader(this.pending.slice(0,32768)) || undefined;
          this.pending = '';
        }
      }
      return changed;
    } catch {
      return false;
    } finally {
      await handle?.close();
    }
  }

  processLine(line) {
    if (!line || !line.trim()) return;
    let row;
    try { row = JSON.parse(line); } catch { return; }
    const p = (row?.payload && typeof row.payload === 'object') ? row.payload : null;
    if (!p && row?.type !== 'compacted') return;
    const ts = typeof row.timestamp === 'string'
      ? Date.parse(row.timestamp)
      : (typeof row.timestamp === 'number' ? normalizeEpochMs(row.timestamp) : NaN);
    const evTs = Number.isFinite(ts) && ts > 0 ? Math.round(ts) : 0;
    if (evTs > this.updatedAt) this.updatedAt = evTs;
    const day = evTs > 0 ? localDay(evTs) : null;

    if (row.type === 'session_meta') {
      // Only the first session_meta defines this file's own identity; forked subagents replay their parent's session_meta later.
      if (!this.primaryMetaSeen) {
        this.primaryMetaSeen = true;
        if (UUID_RE.test(p.id || '')) this.threadId = p.id;
        const spawnMeta = p.source && typeof p.source === 'object' ? (p.source.subagent?.thread_spawn || null) : null;
        const pid = UUID_RE.test(p.parent_thread_id || '') ? p.parent_thread_id : (UUID_RE.test(spawnMeta?.parent_thread_id || '') ? spawnMeta.parent_thread_id : null);
        if (pid) this.parentThreadId = pid;
        this.isSubagent = Boolean(pid || (p.source && typeof p.source === 'object' && 'subagent' in p.source));
        const nick = typeof p.agent_nickname === 'string' && p.agent_nickname.trim()
          ? p.agent_nickname.trim()
          : (typeof spawnMeta?.agent_nickname === 'string' ? spawnMeta.agent_nickname.trim() : '');
        if (nick) this.agentNickname = nick.slice(0, 40);
        const role = typeof p.agent_role === 'string' && p.agent_role.trim()
          ? p.agent_role.trim()
          : (typeof spawnMeta?.agent_role === 'string' ? spawnMeta.agent_role.trim() : '');
        if (role) this.agentRole = role.slice(0, 40);
        if (typeof spawnMeta?.agent_path === 'string' && spawnMeta.agent_path.trim()) {
          this.agentPath = spawnMeta.agent_path.trim().slice(0, 96);
        }
        this.depth = Number.isInteger(spawnMeta?.depth) ? spawnMeta.depth : (pid ? 1 : 0);
        const metaTs = typeof p.timestamp === 'string' ? Date.parse(p.timestamp) : ts;
        if (Number.isFinite(metaTs)) this.startedAt = metaTs;
        if (Number.isSafeInteger(p.context_window) && p.context_window > 0) this.contextWindow = p.context_window;
      } else {
        // Fill missing metadata without ever overwriting identity
        if (!this.threadId && UUID_RE.test(p.id || '')) this.threadId = p.id;
      }
      if (!this.isSubagent && !this.title && typeof p.title === 'string' && p.title.trim()) this.title = p.title.trim().slice(0, 60);
      if (!this.cwd && typeof p.cwd === 'string' && p.cwd.trim()) {
        this.cwd = p.cwd.trim();
        this.folderName = path.basename(this.cwd) || '';
      }
      return;
    }
    if (row.type === 'turn_context') {
      if (typeof p.model === 'string' && p.model.trim()) this.model = p.model.trim();
      if (Number.isSafeInteger(p.model_context_window) && p.model_context_window > 0) this.contextWindow = p.model_context_window;
      if (typeof p.cwd === 'string' && p.cwd.trim()) {
        this.cwd = p.cwd.trim();
        this.folderName = path.basename(this.cwd) || '';
      }
      return;
    }
    if (row.type === 'compacted') {
      const cp = p || {};
      const rawTid = typeof cp.thread_id === 'string' ? cp.thread_id.trim()
        : (typeof cp.threadId === 'string' ? cp.threadId.trim()
        : (typeof row.thread_id === 'string' ? row.thread_id.trim()
        : (typeof row.threadId === 'string' ? row.threadId.trim() : '')));
      if (rawTid && this.threadId && rawTid.toLowerCase() !== this.threadId.toLowerCase()) return;
      const compactTs = evTs || normalizeEpochMs(cp.timestamp ?? cp.compacted_at) || 0;
      if (compactTs <= 0) return;
      const evTurnId = sanitizeTurnId(cp.turn_id ?? cp.turnId ?? row.turn_id ?? row.turnId ?? '');
      this._recordCompactionEvent(evTurnId, compactTs, false, true);
      return;
    }
    if (row.type === 'token_usage_record') {
      const usage = parseUsage(p.usage);
      const pTid = UUID_RE.test(p.thread_id || '') ? p.thread_id : null;
      // Ignore parent thread token_usage_record replayed inside a forked subagent rollout
      if (this.isSubagent && pTid && this.threadId && pTid !== this.threadId) return;
      const tid = pTid || this.threadId;
      const rid = typeof p.response_id === 'string' && p.response_id ? p.response_id : null;
      if (!usage || !rid) return;
      if (!this.threadId && tid) this.threadId = tid;
      const model = (typeof p.model === 'string' && p.model) || (typeof p.model_name === 'string' && p.model_name) || this.model || '未知模型';
      const key = `${tid || 'local'}:${rid}`;
      const isDup = this.responses.has(key);
      const reconciled = !isDup ? this.reconcilePendingLegacyStep(usage, rid, Number.isFinite(ts) ? ts : null) : null;
      let durationMs = Number.isFinite(p.duration_ms) && p.duration_ms > 0 ? p.duration_ms : null;
      let firstTokenMs = Number.isFinite(p.time_to_first_token_ms) && p.time_to_first_token_ms >= 0 ? p.time_to_first_token_ms : null;
      if (durationMs == null && Number.isFinite(ts)) {
        const anchor = this.lastGenAnchorAt || this.turnStartAt;
        if (anchor && ts > anchor && ts - anchor < 180000) durationMs = ts - anchor;
      }
      if (durationMs == null && reconciled && Number.isFinite(reconciled.durationMs) && reconciled.durationMs > 0) {
        durationMs = reconciled.durationMs;
      }
      if (firstTokenMs == null && !this.turnTtftRecorded && this.turnStartAt && this.turnFirstTokenAt > this.turnStartAt && this.turnFirstTokenAt - this.turnStartAt < 120000) {
        firstTokenMs = this.turnFirstTokenAt - this.turnStartAt;
        this.turnTtftRecorded = true;
      }
      if (firstTokenMs == null && reconciled && Number.isFinite(reconciled.firstTokenMs) && reconciled.firstTokenMs >= 0) {
        firstTokenMs = reconciled.firstTokenMs;
      }
      const denomMs = durationMs && firstTokenMs != null && firstTokenMs < durationMs ? durationMs - firstTokenMs : durationMs;
      const rawSpeed = denomMs && denomMs >= 350 && usage.output_tokens >= 12 ? Math.min(260, (usage.output_tokens * 1000) / denomMs) : 0;
      let speed = rawSpeed >= 1.2 ? rawSpeed : 0;
      if (speed === 0 && reconciled && Number.isFinite(reconciled.speed) && reconciled.speed >= 1.2) {
        speed = reconciled.speed;
      }
      const cacheRate = usage.input_tokens > 0 ? (usage.cached_input_tokens / usage.input_tokens) * 100 : 0;
      const compacted = this.contextUsed > 40000 && usage.total_tokens < this.contextUsed * 0.62;
      this.responses.set(key, {
        key, threadId: tid, responseId: rid, model, usage, day,
        timestamp: typeof row.timestamp === 'string' ? row.timestamp : null,
        tsMs: Number.isFinite(ts) ? ts : null,
        durationMs, firstTokenMs, speed, cacheRate, compacted
      });
      if (!isDup) {
        const lateFromPriorTurn = Boolean(reconciled && reconciled.turnSeq !== this.turnSeq);
        const skipTurnAgg = Boolean(reconciled && (reconciled.finalized || reconciled.turnSeq !== this.turnSeq));
        if (!lateFromPriorTurn) {
          this.applyLatestTurnMetrics(usage, speed, firstTokenMs, durationMs, cacheRate, model, row.timestamp, { skipTurnAgg, responseId: rid });
        }
      }
      if (Number.isFinite(ts)) this.lastGenAnchorAt = ts;
      const cum = parseUsage(p.thread_token_usage);
      if (cum && cum.total_tokens > this.totals.total_tokens) this.totals = cum;
      return;
    }
    if (this.grillTitle === undefined && !this.isSubagent &&
        ((row.type === 'response_item' && p.type === 'message' && p.role === 'user') ||
         (row.type === 'event_msg' && p.type === 'user_message'))) this.grillTitle = firstGrillRequest(p);
    if (row.type === 'response_item') {
      if (p.type === 'function_call' || p.type === 'custom_tool_call') {
        const rawCallId = p.call_id || p.id ? String(p.call_id || p.id) : '';
        const name = typeof p.name === 'string' ? p.name.slice(0, 64) : 'tool';
        const isSpawnCall = SPAWN_AGENT_TOOL_RE.test(name);
        const isDispatchFollowup = !isSpawnCall && FOLLOWUP_DISPATCH_TOOL_RE.test(name);
        const isCoordCall = !isSpawnCall && !isDispatchFollowup && COORD_AGENT_TOOL_RE.test(name);
        if (isSpawnCall || isDispatchFollowup || isCoordCall) {
          const argsObj = parseStructuredToolObj(p.arguments ?? p.input);
          const goal = extractExplicitTaskGoalFromArgs(argsObj, isCoordCall);
          const isFollowupLike = isDispatchFollowup || isCoordCall;
          const directTarget = isFollowupLike ? extractExplicitAgentTarget(argsObj, { allowPath: true }) : '';
          if (goal) {
            const seq = ++this.agentCallSeq;
            const safeCid = sanitizeAgentCallId(rawCallId);
            if (safeCid) {
              this.pendingAgentCalls.set(safeCid, {
                goal,
                targetKey: directTarget,
                isFollowup: isFollowupLike,
                callTs: evTs,
                seq
              });
              while (this.pendingAgentCalls.size > MAX_PENDING_AGENT_CALLS) {
                const oldest = this.pendingAgentCalls.keys().next().value;
                if (oldest === undefined) break;
                this.pendingAgentCalls.delete(oldest);
              }
            } else if (isFollowupLike && directTarget) {
              this.recordSubagentTask(directTarget, goal, evTs, seq);
            }
          }
        }
        if (this._isStaleInTurnEvent(p, evTs)) return;
        if (name === 'update_plan') {
          const parsedPlan = parsePlanItems(parseStructuredToolObj(p.arguments ?? p.input)?.plan);
          if (parsedPlan) this.turnPlan = parsedPlan;
        }
        const callId = rawCallId || String(Math.random());
        const kind = /image|view/i.test(name) ? 'ImageView' : /patch|edit|write/i.test(name) ? 'FileChange' : 'CommandExecution';
        this.clearTerminalExecState();
        this.recordTurnStepStart(callId, name, kind, p, ts);
        if (/ask_user|request_user_input|ask_question|confirm/i.test(name)) this.waitingForInput = true;
        this.lastToolName = name;
        this.lastToolKind = kind;
        this.activeTurn = true;
        this.activePhase = 'tool';
        const turnRec = this._ensureActiveTurnRecord(sanitizeTurnId(p.turn_id ?? ''), evTs);
        turnRec.activePhase = 'tool';
        turnRec.waitingForInput = this.waitingForInput;
        turnRec.lastToolName = name;
        turnRec.lastToolKind = kind;
        this.markExecEvent(this.waitingForInput ? 'waiting' : 'running', evTs);
        turnRec.order = this.lastExecOrder;
      } else if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        const cid = p.call_id ? String(p.call_id) : '';
        const safeCid = sanitizeAgentCallId(cid);
        const pendingAgent = safeCid ? this.pendingAgentCalls.get(safeCid) : null;
        if (safeCid && pendingAgent) this.pendingAgentCalls.delete(safeCid);
        const started = cid ? this.runningTools.get(cid) : null;
        if (cid) this.runningTools.delete(cid);
        const outStr = typeof p.output === 'string' ? p.output.slice(0, 120) : '';
        const isErr = Boolean(p.is_error || p.error || /^error\b|failed|exit code [1-9]/i.test(outStr));
        if (pendingAgent && !isErr && pendingAgent.goal) {
          const outTarget = extractExplicitAgentTarget(p.output, { allowPath: pendingAgent.isFollowup })
            || extractExplicitAgentTarget(p.response, { allowPath: pendingAgent.isFollowup })
            || pendingAgent.targetKey;
          if (outTarget) this.recordSubagentTask(outTarget, pendingAgent.goal, pendingAgent.callTs || evTs, pendingAgent.seq);
        }
        if (started) {
          const dur = Number.isFinite(ts) && started.startedAt ? Math.max(0, ts - started.startedAt) : null;
          this.recordToolCall(started.name, started.kind, row.timestamp, dur, !isErr, started.label);
          this.recordTurnStepEnd(cid, dur, !isErr, ts);
          if (/ask_user|request_user_input|ask_question|confirm/i.test(started.name)) this.waitingForInput = false;
        }
        if (Number.isFinite(ts) && (!this.latestTurnStartAt || ts >= this.latestTurnStartAt)) this.lastGenAnchorAt = ts;
        if (this.activeTurn && !this._isStaleInTurnEvent(p, evTs)) {
          this.activePhase = this.runningTools.size > 0 ? 'tool' : 'generating';
          const turnRec = this._ensureActiveTurnRecord(sanitizeTurnId(p.turn_id ?? ''), evTs);
          turnRec.activePhase = this.activePhase;
          turnRec.waitingForInput = this.waitingForInput;
          this.markExecEvent(this.waitingForInput ? 'waiting' : 'running', evTs);
          turnRec.order = this.lastExecOrder;
        }
      } else if (p.type === 'reasoning') {
        if (this._isStaleInTurnEvent(p, evTs)) return;
        this.clearTerminalExecState();
        this.activeTurn = true;
        this.activePhase = 'thinking';
        const turnRec = this._ensureActiveTurnRecord(sanitizeTurnId(p.turn_id ?? ''), evTs);
        turnRec.activePhase = 'thinking';
        turnRec.waitingForInput = this.waitingForInput;
        this.markExecEvent(this.waitingForInput ? 'waiting' : 'running', evTs);
        turnRec.order = this.lastExecOrder;
      } else if (p.type === 'message' && p.role === 'assistant') {
        if (!this.turnFirstTokenAt && Number.isFinite(ts)) this.turnFirstTokenAt = ts;
        if (this.activeTurn && !this._isStaleInTurnEvent(p, evTs)) {
          this.activePhase = 'generating';
          const turnRec = this._ensureActiveTurnRecord(sanitizeTurnId(p.turn_id ?? ''), evTs);
          turnRec.activePhase = 'generating';
          turnRec.waitingForInput = this.waitingForInput;
          this.markExecEvent(this.waitingForInput ? 'waiting' : 'running', evTs);
          turnRec.order = this.lastExecOrder;
        }
      }
      return;
    }
    if (row.type === 'event_msg') {
      if (p.type === 'task_started') {
        const rawTurnId = (typeof p.turn_id === 'string' && p.turn_id.trim()) ? p.turn_id.trim().slice(0, 96)
          : (typeof p.turn_id === 'number' && Number.isSafeInteger(p.turn_id) && p.turn_id >= 0 ? String(p.turn_id)
          : ((typeof p.id === 'string' && p.id.trim()) ? p.id.trim().slice(0, 96)
          : (typeof p.id === 'number' && Number.isSafeInteger(p.id) && p.id >= 0 ? String(p.id) : null)));
        const safeTid = sanitizeTurnId(p.turn_id ?? p.id ?? '');
        if (this._isStaleTaskStarted(safeTid, evTs)) {
          if (safeTid && evTs > 0) {
            const staleRec = this._upsertTurn(`id:${safeTid}`, safeTid);
            if (!staleRec.startedAt || evTs < staleRec.startedAt) staleRec.startedAt = evTs;
            if (!staleRec.firstExecAt || evTs < staleRec.firstExecAt) staleRec.firstExecAt = evTs;
            if (evTs > staleRec.lastExecAt) staleRec.lastExecAt = evTs;
          }
          return;
        }
        this.clearTerminalExecState();
        this.pendingCompactUsage = null;
        this.turnSeq += 1;
        this.pendingLegacySteps = this.pendingLegacySteps.filter(it => Boolean(it && it.responseId));
        for (const it of this.pendingLegacySteps) {
          it.finalized = true;
          it.turnAggRef = null;
        }
        this.activeTurn = true;
        this.activePhase = 'thinking';
        this.runningTools.clear();
        this.turnTools = [];
        this.turnPlan = null;
        this.waitingForInput = false;
        this.turnStartAt = evTs;
        this.lastGenAnchorAt = evTs || Date.now();
        this.turnFirstTokenAt = 0;
        this.turnTtftRecorded = false;
        this.currentTurnId = safeTid || null;
        this.latestTurnId = safeTid || null;
        if (evTs > this.latestTurnStartAt) this.latestTurnStartAt = evTs;
        if (evTs > this.lastTurnEventAt) this.lastTurnEventAt = evTs;
        const turnKey = safeTid ? `id:${safeTid}` : `anon:${++this.anonTurnSeq}`;
        this.activeTurnKey = turnKey;
        this.latestTurnKey = turnKey;
        const turnRec = this._upsertTurn(turnKey, safeTid);
        turnRec.turnSeq = this.turnSeq;
        if (evTs > 0) {
          turnRec.startedAt = turnRec.startedAt ? Math.min(turnRec.startedAt, evTs) : evTs;
          turnRec.firstExecAt = turnRec.firstExecAt ? Math.min(turnRec.firstExecAt, evTs) : evTs;
          if (evTs > turnRec.lastExecAt) turnRec.lastExecAt = evTs;
        }
        this.pendingCompactedTs = [];
        turnRec.terminalKind = '';
        turnRec.terminalAt = 0;
        turnRec.completedAt = 0;
        turnRec.stoppedAt = 0;
        turnRec.failedAt = 0;
        turnRec.failureDetail = null;
        turnRec.activePhase = 'thinking';
        turnRec.waitingForInput = false;
        this.markExecEvent('running', evTs);
        turnRec.order = this.lastExecOrder;
        this.currentTurnAgg = {
          startedAt: evTs || Date.now(),
          turnId: rawTurnId,
          responseIds: [],
          lastResponseId: null,
          model: this.model || 'Codex',
          usage: emptyUsage(),
          steps: 0,
          speedSum: 0,
          speedCount: 0,
          costUsd: 0,
          cacheSavedUsd: 0
        };
      } else if (p.type === 'task_complete') {
        const outcome = hasExplicitErrorPayload(p) ? 'error' : 'completed';
        this._handleTerminalExecEvent(outcome, p, evTs);
      } else if (p.type === 'item_completed') {
        const item = (p.item && typeof p.item === 'object' && !Array.isArray(p.item)) ? p.item : null;
        if (!item || !isContextCompactionItemType(item.type)) return;
        const rawTid = typeof p.thread_id === 'string' ? p.thread_id.trim()
          : (typeof p.threadId === 'string' ? p.threadId.trim()
          : (typeof item.thread_id === 'string' ? item.thread_id.trim()
          : (typeof item.threadId === 'string' ? item.threadId.trim() : '')));
        if (rawTid && this.threadId && rawTid.toLowerCase() !== this.threadId.toLowerCase()) return;
        const compactTs = evTs || normalizeEpochMs(p.timestamp ?? p.completed_at ?? item.completed_at) || 0;
        if (compactTs <= 0) return;
        const evTurnId = sanitizeTurnId(p.turn_id ?? p.turnId ?? item.turn_id ?? item.turnId ?? '');
        this._recordCompactionEvent(evTurnId, compactTs, true, false);
      } else if (['turn_aborted', 'turn_failed', 'task_failed', 'error', 'stream_error'].includes(p.type)) {
        const outcome = classifyExecAbortOrError(p);
        if (outcome === 'error' || outcome === 'stopped') {
          this._handleTerminalExecEvent(outcome, p, evTs);
        }
      } else if (p.type === 'plan_update') {
        if (!this._isStaleInTurnEvent(p, evTs)) {
          const parsedPlan = parsePlanItems(p.plan);
          if (parsedPlan) this.turnPlan = parsedPlan;
        }
      } else if (p.type === 'exec_command_begin' || p.type === 'patch_apply_begin' || p.type === 'mcp_tool_call_begin') {
        if (this._isStaleInTurnEvent(p, evTs)) return;
        const id = String(p.call_id || p.id || p.type);
        const kind = p.type === 'patch_apply_begin' ? 'FileChange' : p.type === 'mcp_tool_call_begin' ? 'Extension' : 'CommandExecution';
        const name = typeof p.tool_name === 'string' ? p.tool_name : (p.type === 'patch_apply_begin' ? 'apply_patch' : p.type === 'mcp_tool_call_begin' ? 'mcp_tool' : 'shell');
        this.clearTerminalExecState();
        this.recordTurnStepStart(id, name, kind, p, ts);
        if (/ask_user|request_user_input|ask_question|confirm/i.test(name)) this.waitingForInput = true;
        this.lastToolKind = kind;
        this.lastToolName = name;
        this.activeTurn = true;
        this.activePhase = 'tool';
        const turnRec = this._ensureActiveTurnRecord(sanitizeTurnId(p.turn_id ?? ''), evTs);
        turnRec.activePhase = 'tool';
        turnRec.waitingForInput = this.waitingForInput;
        turnRec.lastToolName = name;
        turnRec.lastToolKind = kind;
        this.markExecEvent(this.waitingForInput ? 'waiting' : 'running', evTs);
        turnRec.order = this.lastExecOrder;
      } else if (p.type === 'exec_command_end' || p.type === 'patch_apply_end' || p.type === 'mcp_tool_call_end') {
        const cid = String(p.call_id || p.id || p.type);
        const started = this.runningTools.get(cid);
        this.runningTools.delete(cid);
        if (started) {
          const dur = Number.isFinite(ts) && started.startedAt ? Math.max(0, ts - started.startedAt) : null;
          const ok = !(Number.isInteger(p.exit_code) && p.exit_code !== 0) && !p.error && p.success !== false;
          this.recordToolCall(started.name, started.kind, row.timestamp, dur, ok, started.label);
          this.recordTurnStepEnd(cid, dur, ok, ts);
          if (/ask_user|request_user_input|ask_question|confirm/i.test(started.name)) this.waitingForInput = false;
        }
        if (Number.isFinite(ts) && (!this.latestTurnStartAt || ts >= this.latestTurnStartAt)) this.lastGenAnchorAt = ts;
        if (this.activeTurn && !this._isStaleInTurnEvent(p, evTs)) {
          this.activePhase = this.runningTools.size > 0 ? 'tool' : 'generating';
          const turnRec = this._ensureActiveTurnRecord(sanitizeTurnId(p.turn_id ?? ''), evTs);
          turnRec.activePhase = this.activePhase;
          turnRec.waitingForInput = this.waitingForInput;
          this.markExecEvent(this.waitingForInput ? 'waiting' : 'running', evTs);
          turnRec.order = this.lastExecOrder;
        }
      } else if (p.type === 'token_count') {
        const info = p.info;
        if (info && typeof info === 'object') {
          if (Number.isSafeInteger(info.model_context_window) && info.model_context_window > 0) {
            this.contextWindow = info.model_context_window;
          }
          // After compaction Codex reports only the retained total. It is a
          // context snapshot, never a billable request or a cache breakdown.
          const retained = info.last_token_usage;
          if (retained && Number.isSafeInteger(retained.total_tokens) && retained.total_tokens > 0 &&
              TOKEN_FIELDS.every(field => retained[field] === 0)) {
            if (this.activeTurn && this.activeTurnKey && evTs > 0 && evTs >= this.turnStartAt &&
                retained.total_tokens <= this.contextWindow && !this._isStaleInTurnEvent(p, evTs) &&
                (!p.thread_id || p.thread_id === this.threadId)) {
              this.pendingCompactUsage = { at: evTs, used: retained.total_tokens };
              this._applyCompactUsage();
            }
            return;
          }
          const last = parseUsage(info.last_token_usage);
          const total = parseUsage(info.total_token_usage);
          const isNewTotal = Boolean(total && (!this.prevLegacyTotal || total.total_tokens > this.prevLegacyTotal.total_tokens));
          const legacyStepEvent = this.responses.size === 0 && (isNewTotal || (!total && Boolean(last)));
          let stepSpeed = 0;
          let stepTtft = null;
          let stepElapsed = null;
          let stepDelta = null;
          const mName = this.model || 'Codex';

          if (total && total.total_tokens >= this.totals.total_tokens) {
            if (isNewTotal) {
              const prev = this.prevLegacyTotal || emptyUsage();
              stepDelta = {
                input_tokens: Math.max(0, total.input_tokens - prev.input_tokens),
                cached_input_tokens: Math.max(0, total.cached_input_tokens - prev.cached_input_tokens),
                output_tokens: Math.max(0, total.output_tokens - prev.output_tokens),
                reasoning_output_tokens: Math.max(0, total.reasoning_output_tokens - prev.reasoning_output_tokens),
                total_tokens: Math.max(0, total.total_tokens - prev.total_tokens)
              };
            }
            this.prevLegacyTotal = total;
            this.totals = total;
          }

          if (legacyStepEvent) {
            const metricUsage = last || stepDelta;
            const anchor = this.lastGenAnchorAt || this.turnStartAt;
            stepElapsed = anchor && Number.isFinite(ts) && ts > anchor ? ts - anchor : null;
            stepTtft = this.turnStartAt && this.turnFirstTokenAt && this.turnFirstTokenAt > this.turnStartAt ? this.turnFirstTokenAt - this.turnStartAt : null;
            const denom = stepElapsed && stepElapsed < 120000 ? stepElapsed : null;
            stepSpeed = denom && denom >= 350 && metricUsage && metricUsage.output_tokens >= 12
              ? Math.min(260, (metricUsage.output_tokens * 1000) / denom)
              : this.lastSpeed;
            const cacheRate = metricUsage && metricUsage.input_tokens > 0 ? (metricUsage.cached_input_tokens / metricUsage.input_tokens) * 100 : 0;

            // Unbounded legacy aggregate counters (covers both total_token_usage and last_token_usage-only turns)
            const aggUsage = stepDelta || last;
            const hr = Number.isFinite(ts) ? new Date(ts).getHours() : -1;
            let stepCostUsd = 0;
            let recordedSpeed = 0;
            if (aggUsage) {
              const est = estimateUsageCost(aggUsage, mName);
              stepCostUsd = est.costUsd;
              const bill = Math.max(0, (aggUsage.total_tokens || 0) - (aggUsage.cached_input_tokens || 0));
              addUsage(this.legacyTotals, aggUsage);
              if (!total) addUsage(this.totals, aggUsage);
              this.legacyRequestCount += 1;
              if (day) {
                const bucket = this.dailyLegacy.get(day) || emptyUsage();
                addUsage(bucket, aggUsage);
                this.dailyLegacy.set(day, bucket);
                const dmKey = day + '\u001f' + mName;
                const dmBucket = this.dailyLegacyModels.get(dmKey) || emptyUsage();
                addUsage(dmBucket, aggUsage);
                this.dailyLegacyModels.set(dmKey, dmBucket);
                this.legacyDailyRequests.set(day, (this.legacyDailyRequests.get(day) || 0) + 1);
                this.legacyDailyModelRequests.set(dmKey, (this.legacyDailyModelRequests.get(dmKey) || 0) + 1);
              }
              if (hr >= 0 && hr <= 23) {
                let hb = this.legacyHourly.get(hr);
                if (!hb) {
                  hb = { tokens: 0, billable: 0, requests: 0, costUsd: 0 };
                  this.legacyHourly.set(hr, hb);
                }
                hb.tokens += aggUsage.total_tokens || 0;
                hb.billable += bill;
                hb.requests += 1;
                hb.costUsd += est.costUsd;
                if (hr < 5) this.legacyNightRequests += 1;
              }
              let lm = this.legacyModelStats.get(mName);
              if (!lm) {
                lm = { requests: 0, speedSum: 0, speedCount: 0, peakSpeed: 0, ttftSum: 0, ttftCount: 0, ttfts: [] };
                this.legacyModelStats.set(mName, lm);
              }
              lm.requests += 1;
              if (Number.isFinite(stepSpeed) && stepSpeed >= 1.2 && stepSpeed < 500) {
                recordedSpeed = stepSpeed;
                lm.speedSum += stepSpeed;
                lm.speedCount += 1;
                if (stepSpeed > lm.peakSpeed) lm.peakSpeed = stepSpeed;
                if (stepSpeed > this.legacyPeakSpeed) this.legacyPeakSpeed = stepSpeed;
              }
              if (Number.isFinite(stepTtft) && stepTtft >= 0 && stepTtft < 120000) {
                lm.ttftSum += stepTtft;
                lm.ttftCount += 1;
                if (lm.ttfts.length < 512) lm.ttfts.push(stepTtft);
              }
            }

            if (last) {
              const reqRid = typeof p.response_id === 'string' && p.response_id ? p.response_id : (typeof info.response_id === 'string' && info.response_id ? info.response_id : null);
              const applied = this.applyLatestTurnMetrics(last, stepSpeed, stepTtft, stepElapsed, cacheRate, mName, row.timestamp, { responseId: reqRid });
              this.pendingLegacySteps.push({
                usage: { ...last },
                aggUsage: aggUsage ? { ...aggUsage } : { ...last },
                day: day || null,
                model: mName,
                hour: hr,
                stepCostUsd,
                durationMs: stepElapsed,
                firstTokenMs: stepTtft,
                speed: recordedSpeed,
                costUsd: applied.costUsd,
                cacheSavedUsd: applied.cacheSavedUsd,
                effSpeed: applied.effSpeed,
                turnSeq: this.turnSeq,
                finalized: false,
                tsMs: Number.isFinite(ts) ? ts : null,
                responseId: reqRid,
                turnHistoryItem: applied.turnHistoryItem,
                turnAggRef: this.currentTurnAgg || null
              });
              if (this.pendingLegacySteps.length > 32) this.pendingLegacySteps.shift();
              if (Number.isFinite(ts)) this.lastGenAnchorAt = ts;
            }
          }
        }
        if (p.rate_limits && typeof p.rate_limits === 'object') {
          const rl = p.rate_limits;
          const recAt = Number.isFinite(ts) ? ts : Date.now();
          const rawLid = rl.limit_id ?? rl.limitId ?? null;
          const limitId = (typeof rawLid === 'string' && rawLid.trim()) ? rawLid.trim().slice(0, 48) : 'codex';
          const rawLname = rl.limit_name ?? rl.limitName ?? null;
          const limitName = (typeof rawLname === 'string' && rawLname.trim()) ? rawLname.trim().slice(0, 48) : limitId;
          const plan = (typeof rl.plan_type === 'string' && rl.plan_type.trim()) ? rl.plan_type.trim() : null;
          const planNorm = plan ? plan.toLowerCase() : '';
          for (const rawW of [rl.primary, rl.secondary]) {
            if (!rawW || typeof rawW !== 'object') continue;
            const used = Number(rawW.percent ?? rawW.usedPercent ?? rawW.used_percent);
            if (!Number.isFinite(used) || used < 0 || used > 100) continue;
            const rawMin = rawW.minutes ?? rawW.windowDurationMins ?? rawW.window_minutes;
            const minutes = (Number.isSafeInteger(rawMin) && rawMin > 0) ? rawMin : null;
            const reset = normalizeEpochMs(rawW.reset ?? rawW.resetsAt ?? rawW.resets_at);
            const meta = describeQuotaWindow(minutes);
            const wk = minutes ? `m:${minutes}` : `k:${meta.kind}`;
            const sKey = `${limitId.toLowerCase()}\u001f${planNorm}\u001f${wk}`;
            const cand = { limitId, limitName, plan, percent: used, minutes, reset, recordedAt: recAt };
            if (isQuotaSampleNewer(cand, this.quotaSamples.get(sKey))) {
              this.quotaSamples.set(sKey, cand);
            }
          }
          if (limitId.toLowerCase() === 'codex') {
            const codexSamples = [...this.quotaSamples.values()].filter(s => s.limitId.toLowerCase() === 'codex' && (!planNorm || !s.plan || s.plan.toLowerCase() === planNorm));
            const q = normalizeQuotaWindows(codexSamples, plan, recAt, 'session', null, recAt);
            if (q && q.windows.length) this.quota = q;
          }
        }
      }
    }
  }

  clearTerminalExecState() {
    this.turnFailed = false;
    this.turnStopped = false;
    this.completedAt = 0;
    this.stoppedAt = 0;
    this.failedAt = 0;
    this.failureDetail = null;
  }

  markExecEvent(kind, evTs) {
    this.lastExecOrder += 1;
    if (evTs > this.lastExecEventAt) this.lastExecEventAt = evTs;
    this.lastExecKind = VALID_EXEC_KINDS.has(kind) ? kind : 'none';
  }

  _pruneTurns() {
    if (this.turns.size <= 32) return;
    for (const k of this.turns.keys()) {
      if (this.turns.size <= 32) break;
      if (k === this.activeTurnKey || k === this.latestTurnKey) continue;
      this.turns.delete(k);
    }
  }

  _upsertTurn(key, turnId = '') {
    let rec = this.turns.get(key);
    if (!rec) {
      rec = {
        key,
        turnId: turnId || '',
        turnSeq: null,
        startedAt: 0,
        firstExecAt: 0,
        lastExecAt: 0,
        terminalKind: '',
        terminalAt: 0,
        completedAt: 0,
        stoppedAt: 0,
        failedAt: 0,
        failureDetail: null,
        activePhase: 'idle',
        waitingForInput: false,
        lastToolName: null,
        lastToolKind: null,
        order: 0
      };
      this.turns.set(key, rec);
      this._pruneTurns();
    } else if (turnId && !rec.turnId) {
      rec.turnId = turnId;
    }
    return rec;
  }

  _pruneCompactMarkers() {
    if (this.compactMarkers.size <= MAX_COMPACT_MARKERS) return;
    for (const k of this.compactMarkers.keys()) {
      if (this.compactMarkers.size <= MAX_COMPACT_MARKERS) break;
      if (k === this.activeTurnKey || k === this.latestTurnKey) continue;
      this.compactMarkers.delete(k);
    }
  }

  _addCompactMarker(key, ts, isExplicitItem) {
    if (!isValidCompactMarkerKey(key) || !Number.isSafeInteger(ts) || ts <= 0) return;
    let entry = this.compactMarkers.get(key);
    if (!entry) {
      entry = { itemTs: [], nativeTs: [] };
      this.compactMarkers.set(key, entry);
      this._pruneCompactMarkers();
    }
    pushUniqueSortedTs(isExplicitItem ? entry.itemTs : entry.nativeTs, ts, MAX_COMPACT_TS_PER_TURN);
    if (key === this.activeTurnKey) this._applyCompactUsage();
  }

  _applyCompactUsage() {
    // A large native compacted row may be skipped by the bounded reader.
    // The small ContextCompaction receipt can arrive just after token_count.
    const pending = this.pendingCompactUsage;
    if (!pending || !this.activeTurn) return;
    const markers = this.compactMarkers.get(this.activeTurnKey);
    if (!markers || ![...markers.itemTs, ...markers.nativeTs].some(t =>
      t >= this.turnStartAt && Math.abs(t - pending.at) <= 10000)) return;
    this.pendingCompactUsage = null;
    const { used, at } = pending;
    const prev = this.contextBreakdown;
    if (prev?.retainedAt && at <= prev.retainedAt) return;
    const last = this.turnHistory.at(-1);
    const lastAt = Date.parse(last?.timestamp);
    if (lastAt > at) return;
    const sameRequest = lastAt >= this.turnStartAt && at - lastAt <= 10000;
    if (!prev?.retainedAt && !(sameRequest && last.compacted)) this.compactions++;
    if (sameRequest) {
      last.compacted = true;
      last.contextAfter = used;
    }
    this.contextUsed = used;
    this.contextBreakdown = { retained: used, retainedAt: at, remaining: this.contextWindow - used,
      uncached: 0, cached: 0, output: 0, reasoning: 0 };
  }

  _mergeCompactMarkerKey(fromKey, toKey) {
    if (!fromKey || !toKey || fromKey === toKey) return;
    const src = this.compactMarkers.get(fromKey);
    if (!src) return;
    this.compactMarkers.delete(fromKey);
    for (const t of src.itemTs) this._addCompactMarker(toKey, t, true);
    for (const t of src.nativeTs) this._addCompactMarker(toKey, t, false);
  }

  _recordCompactionEvent(evTurnId, compactTs, isExplicitItem = false, allowSegmentPending = false) {
    const ts = Number.isFinite(compactTs) && compactTs > 0 ? Math.round(compactTs) : 0;
    if (!(ts > 0)) return;
    if (evTurnId) {
      const key = `id:${evTurnId}`;
      const existing = this.turns.get(key);
      if (existing) {
        if (existing.startedAt > 0 && ts < existing.startedAt) return;
        if (existing.terminalKind && existing.terminalAt > 0 && ts > existing.terminalAt) return;
      }
      this._addCompactMarker(key, ts, isExplicitItem);
      return;
    }
    if (this.activeTurn && this.activeTurnKey) {
      const rec = this.turns.get(this.activeTurnKey);
      if (!rec) return;
      if (rec.startedAt > 0 && ts < rec.startedAt) return;
      if (this.latestTurnStartAt > 0 && ts < this.latestTurnStartAt) return;
      this._addCompactMarker(this.activeTurnKey, ts, isExplicitItem);
      return;
    }
    if (allowSegmentPending && this.turns.size === 0) {
      pushUniqueSortedTs(this.pendingCompactedTs, ts, MAX_PENDING_COMPACTED_TS);
    }
  }

  _ensureActiveTurnRecord(evTid, evTs) {
    let key = this.activeTurnKey;
    if (!key) {
      key = evTid ? `id:${evTid}` : `anon:${++this.anonTurnSeq}`;
      this.activeTurnKey = key;
      this.latestTurnKey = key;
      if (evTid) {
        this.currentTurnId = evTid;
        this.latestTurnId = evTid;
      }
    } else if (evTid && !this.currentTurnId && key.startsWith('anon:')) {
      const existing = this.turns.get(key);
      const nextKey = `id:${evTid}`;
      if (existing && !this.turns.has(nextKey)) {
        this.turns.delete(key);
        existing.key = nextKey;
        existing.turnId = evTid;
        this.turns.set(nextKey, existing);
        this._mergeCompactMarkerKey(key, nextKey);
        key = nextKey;
        this.activeTurnKey = nextKey;
        this.latestTurnKey = nextKey;
        this.currentTurnId = evTid;
        this.latestTurnId = evTid;
      }
    }
    const rec = this._upsertTurn(key, evTid || this.currentTurnId || '');
    if (evTs > 0) {
      if (!rec.firstExecAt || evTs < rec.firstExecAt) rec.firstExecAt = evTs;
      if (evTs > rec.lastExecAt) rec.lastExecAt = evTs;
    }
    return rec;
  }

  _isStaleTaskStarted(tid, evTs) {
    if (tid) {
      const existing = this.turns.get(`id:${tid}`);
      if (existing && (existing.terminalKind || existing.startedAt > 0)) return true;
    }
    if (evTs > 0 && this.latestTurnStartAt > 0 && evTs < this.latestTurnStartAt) return true;
    if (evTs > 0 && this.lastTurnEventAt > 0 && evTs < this.lastTurnEventAt) return true;
    return false;
  }

  _isStaleInTurnEvent(p, evTs) {
    const evTid = sanitizeTurnId(p?.turn_id ?? '');
    if (evTid) {
      const existing = this.turns.get(`id:${evTid}`);
      if (existing && existing.terminalKind) return true;
      if (existing && this.latestTurnKey && `id:${evTid}` !== this.latestTurnKey) return true;
      if (this.activeTurn && this.currentTurnId && evTid !== this.currentTurnId) return true;
    }
    if (!this.activeTurn) {
      if (this.lastExecKind === 'completed' || this.lastExecKind === 'stopped' || this.lastExecKind === 'error') {
        return true;
      }
      if (evTs > 0 && this.lastTurnEventAt > 0 && evTs <= this.lastTurnEventAt) return true;
      if (evTs > 0 && this.lastExecEventAt > 0 && evTs < this.lastExecEventAt) return true;
    } else {
      if (evTs > 0 && this.latestTurnStartAt > 0 && evTs < this.latestTurnStartAt) return true;
    }
    return false;
  }

  _handleTerminalExecEvent(outcome, p, evTs) {
    const canUseIdAsTurn = ['task_complete', 'turn_aborted', 'turn_failed', 'task_failed'].includes(p.type);
    const eventTurnId = sanitizeTurnId(p.turn_id ?? (canUseIdAsTurn ? p.id : ''));
    const existingForEvent = eventTurnId ? this.turns.get(`id:${eventTurnId}`) : null;
    const differsFromActive = Boolean(this.activeTurn && eventTurnId && this.currentTurnId && eventTurnId !== this.currentTurnId);
    const isKnownOlderTurn = Boolean(
      existingForEvent && (
        (this.latestTurnKey && `id:${eventTurnId}` !== this.latestTurnKey)
        || (existingForEvent.startedAt > 0 && this.latestTurnStartAt > 0 && existingForEvent.startedAt < this.latestTurnStartAt)
      )
    );
    const isOlderTimestamp = Boolean(evTs > 0 && ((this.latestTurnStartAt > 0 && evTs < this.latestTurnStartAt) || (this.lastTurnEventAt > 0 && evTs < this.lastTurnEventAt)));

    if (differsFromActive || isKnownOlderTurn || isOlderTimestamp) {
      // Preserve an unknown foreign turn_id in the turn ledger (with startedAt: 0) so cross-segment merge can join it with its real start segment.
      if (eventTurnId && !existingForEvent) {
        const foreignRec = this._upsertTurn(`id:${eventTurnId}`, eventTurnId);
        foreignRec.terminalKind = outcome;
        foreignRec.terminalAt = evTs || 0;
        if (evTs > 0) {
          foreignRec.firstExecAt = evTs;
          foreignRec.lastExecAt = evTs;
        }
        if (outcome === 'completed') foreignRec.completedAt = evTs || 0;
        else if (outcome === 'stopped') foreignRec.stoppedAt = evTs || 0;
        else if (outcome === 'error') {
          foreignRec.failedAt = evTs || 0;
          foreignRec.failureDetail = {
            eventAt: evTs || null,
            turnId: eventTurnId,
            turnSeq: null,
            step: this.resolveExplicitFailedStep(p, false),
            reason: sanitizeFailureReason(p),
            eventType: String(p.type || 'error').slice(0, 24)
          };
        }
        foreignRec.order = this.lastExecOrder;
      }
      return;
    }

    const explicitStep = outcome === 'error' ? this.resolveExplicitFailedStep(p, true) : '';
    const activeTurnId = this.activeTurn ? (this.currentTurnId || '') : '';
    const activeTurnSeq = this.activeTurn && this.turnSeq > 0 ? this.turnSeq : null;

    let targetKey = null;
    if (eventTurnId) {
      if (this.activeTurn && this.activeTurnKey && !this.currentTurnId && this.activeTurnKey.startsWith('anon:')) {
        const activeRec = this.turns.get(this.activeTurnKey);
        const nextKey = `id:${eventTurnId}`;
        if (activeRec && !this.turns.has(nextKey)) {
          const prevKey = this.activeTurnKey;
          this.turns.delete(prevKey);
          activeRec.key = nextKey;
          activeRec.turnId = eventTurnId;
          this.turns.set(nextKey, activeRec);
          this._mergeCompactMarkerKey(prevKey, nextKey);
          this.activeTurnKey = nextKey;
        }
      }
      targetKey = `id:${eventTurnId}`;
    } else if (this.activeTurn && this.activeTurnKey) {
      targetKey = this.activeTurnKey;
    } else {
      targetKey = `anon:${++this.anonTurnSeq}`;
    }

    const turnRec = this._upsertTurn(targetKey, eventTurnId || activeTurnId);
    if (turnRec.turnSeq == null && activeTurnSeq != null) turnRec.turnSeq = activeTurnSeq;
    if (this.pendingCompactedTs.length > 0 && turnRec.startedAt === 0) {
      for (const pct of this.pendingCompactedTs) {
        if (evTs <= 0 || pct <= evTs) this._addCompactMarker(targetKey, pct, false);
      }
    }
    this.pendingCompactedTs = [];
    if (evTs > 0) {
      if (!turnRec.firstExecAt || evTs < turnRec.firstExecAt) turnRec.firstExecAt = evTs;
      if (evTs > turnRec.lastExecAt) turnRec.lastExecAt = evTs;
    }
    turnRec.terminalKind = outcome;
    turnRec.terminalAt = evTs || turnRec.terminalAt;
    turnRec.waitingForInput = false;

    this.activeTurn = false;
    this.activeTurnKey = null;
    this.waitingForInput = false;
    this.runningTools.clear();
    this.currentTurnId = null;
    this.latestTurnKey = targetKey;
    if (turnRec.turnId) this.latestTurnId = turnRec.turnId;

    if (outcome === 'completed') {
      this.turnFailed = false;
      this.turnStopped = false;
      this.stoppedAt = 0;
      this.failedAt = 0;
      this.failureDetail = null;
      if (evTs > 0) this.completedAt = evTs;
      turnRec.completedAt = evTs > 0 ? evTs : this.completedAt;
      turnRec.stoppedAt = 0;
      turnRec.failedAt = 0;
      turnRec.failureDetail = null;
      for (const st of this.turnTools) if (st.status === 'active') st.status = 'done';
      if (Array.isArray(this.turnPlan)) for (const st of this.turnPlan) if (st.status === 'active') st.status = 'done';
      this.activePhase = evTs > 0 && Date.now() - evTs < 6000 ? 'completed' : 'idle';
      turnRec.activePhase = this.activePhase;
    } else if (outcome === 'error') {
      this.completedAt = 0;
      this.turnFailed = true;
      this.turnStopped = false;
      this.stoppedAt = 0;
      this.failedAt = evTs || 0;
      const fd = {
        eventAt: evTs || null,
        turnId: eventTurnId || activeTurnId,
        turnSeq: activeTurnSeq,
        step: explicitStep,
        reason: sanitizeFailureReason(p),
        eventType: String(p.type || 'error').slice(0, 24)
      };
      this.failureDetail = fd;
      turnRec.completedAt = 0;
      turnRec.stoppedAt = 0;
      turnRec.failedAt = this.failedAt;
      turnRec.failureDetail = { ...fd };
      for (const st of this.turnTools) if (st.status === 'active') st.status = 'error';
      if (Array.isArray(this.turnPlan)) for (const st of this.turnPlan) if (st.status === 'active') st.status = 'error';
      this.activePhase = 'idle';
      turnRec.activePhase = 'idle';
    } else {
      this.completedAt = 0;
      this.turnFailed = false;
      this.turnStopped = true;
      this.failedAt = 0;
      this.failureDetail = null;
      this.stoppedAt = evTs || 0;
      turnRec.completedAt = 0;
      turnRec.failedAt = 0;
      turnRec.failureDetail = null;
      turnRec.stoppedAt = this.stoppedAt;
      for (const st of this.turnTools) if (st.status === 'active') st.status = 'stopped';
      if (Array.isArray(this.turnPlan)) for (const st of this.turnPlan) if (st.status === 'active') st.status = 'stopped';
      this.activePhase = 'idle';
      turnRec.activePhase = 'idle';
    }
    if (evTs > this.lastTurnEventAt) this.lastTurnEventAt = evTs;
    this.markExecEvent(outcome, evTs);
    turnRec.order = this.lastExecOrder;
    this.finalizeTurnAgg(evTs || Date.now());
  }

  resolveExplicitFailedStep(p = {}, allowCurrentTurn = true) {
    if (p && typeof p === 'object') {
      if (allowCurrentTurn && p.call_id) {
        const cid = String(p.call_id);
        const activeHit = this.runningTools.get(cid);
        if (activeHit) return sanitizeStepLabel(activeHit.label || toolLabel(activeHit.name, activeHit.kind));
        const stepHit = [...this.turnTools].reverse().find(x => x && x.id === cid && (x.status === 'error' || x.status === 'active'));
        if (stepHit) return sanitizeStepLabel(stepHit.label || toolLabel(stepHit.name, stepHit.kind));
      }
      const explicitTool = typeof p.tool_name === 'string' && p.tool_name.trim()
        ? p.tool_name.trim()
        : (typeof p.tool === 'string' && p.tool.trim() ? p.tool.trim() : '');
      if (explicitTool) {
        const normTool = sanitizeStepLabel(explicitTool);
        if (normTool) return normTool;
      }
      const explicitStepRaw = typeof p.failed_step === 'string' && p.failed_step.trim()
        ? p.failed_step.trim()
        : (typeof p.step === 'string' && p.step.trim() ? p.step.trim() : '');
      if (explicitStepRaw) {
        const normStep = sanitizeStepLabel(explicitStepRaw);
        if (normStep) return normStep;
      }
    }
    if (allowCurrentTurn && this.activeTurn && this.runningTools.size > 0) {
      const live = [...this.runningTools.values()].at(-1);
      if (live) return sanitizeStepLabel(live.label || toolLabel(live.name, live.kind));
    }
    // Only blame the very last step of the current active turn if it explicitly failed; never guess a prior successful step.
    if (allowCurrentTurn && this.activeTurn && this.turnTools.length > 0) {
      const lastStep = this.turnTools[this.turnTools.length - 1];
      if (lastStep && lastStep.status === 'error') {
        return sanitizeStepLabel(lastStep.label || toolLabel(lastStep.name, lastStep.kind));
      }
    }
    return '';
  }

  recordTurnStepStart(id, name, kind, payload = {}, ts) {
    const clean = String(name || 'tool').slice(0, 48);
    const label = toolLabel(clean, kind, payload);
    this.runningTools.set(id, { name, kind, label, startedAt: Number.isFinite(ts) ? ts : Date.now() });
    this.turnTools.push({ id, name: clean, kind, label, status: 'active', durationMs: null });
    if (this.turnTools.length > 16) this.turnTools.shift();
  }

  recordTurnStepEnd(id, durationMs, ok, ts) {
    const hit = [...this.turnTools].reverse().find(x => x.id === id && x.status === 'active');
    if (hit) {
      hit.status = ok ? 'done' : 'error';
      hit.durationMs = Number.isFinite(durationMs) ? Math.round(durationMs) : null;
    }
    if (!ok) this.lastErrorAt = Number.isFinite(ts) ? ts : Date.now();
  }

  recordToolCall(name, kind, timestamp, durationMs, ok = true, label = toolLabel(name, kind)) {
    this.toolHistory.push({
      name: String(name || 'tool').slice(0, 64),
      label,
      kind: kind || 'CommandExecution',
      timestamp: typeof timestamp === 'string' ? timestamp : null,
      durationMs: Number.isFinite(durationMs) ? Math.round(durationMs) : null,
      ok: Boolean(ok),
      model: this.model || 'Codex'
    });
    if (this.toolHistory.length > 120) this.toolHistory.shift();
  }

  reconcilePendingLegacyStep(usage, responseId = null, tsMs = null) {
    if (!this.pendingLegacySteps.length || !usage) return null;
    let idx = -1;
    if (responseId) {
      for (let i = this.pendingLegacySteps.length - 1; i >= 0; i--) {
        const item = this.pendingLegacySteps[i];
        if (item && item.responseId && item.responseId === responseId) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      for (let i = this.pendingLegacySteps.length - 1; i >= 0; i--) {
        const item = this.pendingLegacySteps[i];
        if (!item || item.responseId || item.turnSeq !== this.turnSeq) continue;
        if (item.finalized) {
          if (!Number.isFinite(tsMs) || !Number.isFinite(item.tsMs) || Math.abs(tsMs - item.tsMs) > 5000) continue;
        } else if (this.currentTurnAgg && item.turnAggRef && item.turnAggRef !== this.currentTurnAgg) {
          continue;
        }
        if (item.usage.total_tokens === usage.total_tokens
          && item.usage.input_tokens === usage.input_tokens
          && item.usage.cached_input_tokens === usage.cached_input_tokens
          && item.usage.output_tokens === usage.output_tokens
          && item.usage.reasoning_output_tokens === usage.reasoning_output_tokens) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) {
      if (this.pendingLegacySteps.some(it => it && it.finalized && !it.responseId)) {
        this.pendingLegacySteps = this.pendingLegacySteps.filter(it => !(it && it.finalized && !it.responseId));
      }
      return null;
    }
    const [matched] = this.pendingLegacySteps.splice(idx, 1);
    // Roll back speculative contribution from legacy cumulative ledger so mixed legacy+modern sessions neither double-count nor erase prior legacy turns
    const subU = (dst, src) => {
      if (!dst || !src) return;
      dst.input_tokens = Math.max(0, (dst.input_tokens || 0) - (src.input_tokens || 0));
      dst.cached_input_tokens = Math.max(0, (dst.cached_input_tokens || 0) - (src.cached_input_tokens || 0));
      dst.output_tokens = Math.max(0, (dst.output_tokens || 0) - (src.output_tokens || 0));
      dst.reasoning_output_tokens = Math.max(0, (dst.reasoning_output_tokens || 0) - (src.reasoning_output_tokens || 0));
      dst.total_tokens = Math.max(0, (dst.total_tokens || 0) - (src.total_tokens || 0));
    };
    const au = matched.aggUsage || matched.usage;
    subU(this.legacyTotals, au);
    this.legacyRequestCount = Math.max(0, this.legacyRequestCount - 1);
    if (matched.day) {
      const dl = this.dailyLegacy.get(matched.day);
      if (dl) {
        subU(dl, au);
        if (dl.total_tokens <= 0) this.dailyLegacy.delete(matched.day);
      }
      const dmKey = matched.day + '\u001f' + (matched.model || 'Codex');
      const dlm = this.dailyLegacyModels.get(dmKey);
      if (dlm) {
        subU(dlm, au);
        if (dlm.total_tokens <= 0) this.dailyLegacyModels.delete(dmKey);
      }
      const dr = (this.legacyDailyRequests.get(matched.day) || 0) - 1;
      if (dr <= 0) this.legacyDailyRequests.delete(matched.day);
      else this.legacyDailyRequests.set(matched.day, dr);
      const dmr = (this.legacyDailyModelRequests.get(dmKey) || 0) - 1;
      if (dmr <= 0) this.legacyDailyModelRequests.delete(dmKey);
      else this.legacyDailyModelRequests.set(dmKey, dmr);
    }
    if (Number.isInteger(matched.hour) && matched.hour >= 0 && matched.hour <= 23) {
      const hb = this.legacyHourly.get(matched.hour);
      if (hb) {
        const bill = Math.max(0, (au.total_tokens || 0) - (au.cached_input_tokens || 0));
        hb.tokens = Math.max(0, (hb.tokens || 0) - (au.total_tokens || 0));
        hb.billable = Math.max(0, (hb.billable || 0) - bill);
        hb.requests = Math.max(0, (hb.requests || 0) - 1);
        hb.costUsd = Math.max(0, (hb.costUsd || 0) - (matched.stepCostUsd || 0));
        if (hb.requests <= 0 && hb.tokens <= 0) this.legacyHourly.delete(matched.hour);
      }
      if (matched.hour < 5) this.legacyNightRequests = Math.max(0, this.legacyNightRequests - 1);
    }
    const lm = this.legacyModelStats.get(matched.model || 'Codex');
    if (lm) {
      lm.requests = Math.max(0, lm.requests - 1);
      if (Number.isFinite(matched.speed) && matched.speed >= 1.2 && lm.speedCount > 0) {
        lm.speedSum = Math.max(0, lm.speedSum - matched.speed);
        lm.speedCount = Math.max(0, lm.speedCount - 1);
        if (lm.speedCount === 0) lm.peakSpeed = 0;
      }
      if (Number.isFinite(matched.firstTokenMs) && matched.firstTokenMs >= 0 && lm.ttftCount > 0) {
        lm.ttftSum = Math.max(0, lm.ttftSum - matched.firstTokenMs);
        lm.ttftCount = Math.max(0, lm.ttftCount - 1);
        const ti = lm.ttfts.lastIndexOf(matched.firstTokenMs);
        if (ti >= 0) lm.ttfts.splice(ti, 1);
      }
      if (lm.requests <= 0) this.legacyModelStats.delete(matched.model || 'Codex');
    }
    if (this.legacyRequestCount === 0) this.legacyPeakSpeed = 0;

    const fromPriorTurn = matched.turnSeq !== this.turnSeq;
    if (!fromPriorTurn) {
      let thIdx = matched.turnHistoryItem ? this.turnHistory.lastIndexOf(matched.turnHistoryItem) : -1;
      if (thIdx < 0 && matched.responseId) {
        for (let i = this.turnHistory.length - 1; i >= 0; i--) {
          if (this.turnHistory[i] && this.turnHistory[i].responseId === matched.responseId) {
            thIdx = i;
            break;
          }
        }
      }
      if (thIdx >= 0) this.turnHistory.splice(thIdx, 1);
    }
    if (!matched.finalized && !fromPriorTurn && this.currentTurnAgg && (!matched.turnAggRef || this.currentTurnAgg === matched.turnAggRef) && this.currentTurnAgg.steps > 0) {
      const agg = this.currentTurnAgg;
      subU(agg.usage, matched.usage);
      agg.steps = Math.max(0, agg.steps - 1);
      agg.costUsd = Math.max(0, agg.costUsd - (matched.costUsd || 0));
      agg.cacheSavedUsd = Math.max(0, agg.cacheSavedUsd - (matched.cacheSavedUsd || 0));
      if (matched.effSpeed > 0 && agg.speedCount > 0) {
        agg.speedSum = Math.max(0, agg.speedSum - matched.effSpeed);
        agg.speedCount = Math.max(0, agg.speedCount - 1);
      }
    }
    return matched;
  }

  applyLatestTurnMetrics(usage, speed, firstTokenMs, durationMs, cacheRate, model, timestamp, opts = null) {
    this.pendingCompactUsage = null;
    const cap = this.contextWindow || 258400;
    const compacted = this.contextUsed > 40000 && usage.total_tokens < this.contextUsed * 0.62;
    if (compacted) this.compactions += 1;
    this.contextUsed = usage.total_tokens;
    let uncached = Math.max(0, usage.input_tokens - usage.cached_input_tokens);
    let cached = usage.cached_input_tokens;
    let reasoning = usage.reasoning_output_tokens;
    let output = Math.max(0, usage.output_tokens - reasoning);
    const sum = uncached + cached + output + reasoning;
    if (sum > cap) {
      const scale = cap / sum;
      uncached = Math.floor(uncached * scale);
      cached = Math.floor(cached * scale);
      output = Math.floor(output * scale);
      reasoning = Math.max(0, cap - uncached - cached - output);
    }
    this.contextBreakdown = {
      uncached, cached, output, reasoning,
      remaining: Math.max(0, cap - (uncached + cached + output + reasoning))
    };
    this.cacheHitRate = Math.round(cacheRate * 10) / 10;
    if (usage.input_tokens > 0) this.hasCacheSample = true;
    if (Number.isFinite(speed) && speed >= 1.2) this.lastSpeed = Math.round(speed * 10) / 10;
    if (firstTokenMs != null) this.lastFirstTokenMs = Math.round(firstTokenMs);
    if (durationMs != null) this.lastDurationMs = Math.round(durationMs);
    const { costUsd, cacheSavedUsd } = estimateUsageCost(usage, model || this.model);
    const cachedTokens = usage.cached_input_tokens || 0;
    const billableTokens = Math.max(0, (usage.total_tokens || 0) - cachedTokens);
    const rid = (opts && typeof opts.responseId === 'string' && opts.responseId) ? opts.responseId : null;
    const turnHistoryItem = {
      speed: this.lastSpeed,
      cacheRate: this.cacheHitRate,
      tokens: usage.total_tokens,
      cachedTokens,
      billableTokens,
      outputTokens: usage.output_tokens,
      costUsd,
      cacheSavedUsd,
      compacted,
      model: model || this.model || 'Codex',
      firstTokenMs: this.lastFirstTokenMs,
      durationMs: this.lastDurationMs,
      timestamp: timestamp || null,
      ...(rid ? { responseId: rid } : {})
    };
    this.turnHistory.push(turnHistoryItem);
    if (this.turnHistory.length > 32) this.turnHistory.shift();
    const effSpeed = Number.isFinite(speed) && speed >= 1.2 ? speed : (this.lastSpeed >= 1.2 ? this.lastSpeed : 0);
    if (this.currentTurnAgg && !(opts && opts.skipTurnAgg)) {
      addUsage(this.currentTurnAgg.usage, usage);
      this.currentTurnAgg.steps += 1;
      this.currentTurnAgg.costUsd += costUsd;
      this.currentTurnAgg.cacheSavedUsd += cacheSavedUsd;
      if (model) this.currentTurnAgg.model = model;
      if (rid) {
        if (!Array.isArray(this.currentTurnAgg.responseIds)) this.currentTurnAgg.responseIds = [];
        if (!this.currentTurnAgg.responseIds.includes(rid)) {
          this.currentTurnAgg.responseIds.push(rid);
          if (this.currentTurnAgg.responseIds.length > 8) this.currentTurnAgg.responseIds.shift();
        }
        this.currentTurnAgg.lastResponseId = rid;
      }
      if (effSpeed > 0) {
        this.currentTurnAgg.speedSum += effSpeed;
        this.currentTurnAgg.speedCount += 1;
      }
    }
    return { costUsd, cacheSavedUsd, effSpeed, turnHistoryItem };
  }

  finalizeTurnAgg(endTs) {
    const agg = this.currentTurnAgg;
    this.currentTurnAgg = null;
    for (const it of this.pendingLegacySteps) {
      if (!it) continue;
      it.finalized = true;
      it.turnAggRef = null;
    }
    if (!agg || agg.steps <= 0 || !agg.usage.total_tokens) return;
    const u = agg.usage;
    const cachedTokens = u.cached_input_tokens || 0;
    const billableTokens = Math.max(0, u.total_tokens - cachedTokens);
    const cacheRate = u.input_tokens > 0 ? Math.round((cachedTokens / u.input_tokens) * 1000) / 10 : 0;
    const avgSpeed = agg.speedCount > 0 ? Math.round((agg.speedSum / agg.speedCount) * 10) / 10 : (this.lastSpeed || 0);
    const dur = agg.startedAt && endTs > agg.startedAt ? Math.min(3600000, endTs - agg.startedAt) : (this.lastDurationMs || null);
    const turnIndex = this.completedTurnCount;
    this.completedTurnCount += 1;
    this.completedTurns.push({
      turnIndex,
      ...(agg.turnId ? { turnId: agg.turnId } : {}),
      ...(agg.lastResponseId ? { responseId: agg.lastResponseId } : {}),
      ...(Array.isArray(agg.responseIds) && agg.responseIds.length ? { responseIds: agg.responseIds.slice(-8) } : {}),
      model: agg.model || this.model || 'Codex',
      tokens: u.total_tokens,
      cachedTokens,
      billableTokens,
      outputTokens: u.output_tokens || 0,
      cacheRate,
      speed: avgSpeed,
      costUsd: Math.round(agg.costUsd * 10000) / 10000,
      cacheSavedUsd: Math.round(agg.cacheSavedUsd * 10000) / 10000,
      steps: agg.steps,
      durationMs: dur,
      completedAt: endTs || Date.now()
    });
    if (this.completedTurns.length > 32) this.completedTurns.shift();
  }

  // Serialize aggregate numeric counters & metadata ONLY (zero chat/prompt text) for sub-second cold restarts
  toCache() {
    if (!this.offset || this.pending || (this.decoder && this.decoder.lastNeed > 0)) return null;
    return {
      schema: SESSION_CACHE_VERSION,
      offset: this.offset,
      mtimeMs: this.mtimeMs,
      size: this.size,
      ino: this.ino,
      birthtimeMs: this.birthtimeMs,
      headSig: this.headSig,
      headSigLen: this.headSigLen,
      primaryMetaSeen: this.primaryMetaSeen,
      threadId: this.threadId,
      parentThreadId: this.parentThreadId,
      isSubagent: this.isSubagent,
      agentNickname: this.agentNickname,
      agentRole: this.agentRole,
      agentPath: this.agentPath,
      depth: this.depth,
      startedAt: this.startedAt,
      title: this.title,
      grillTitle: this.grillTitle,
      cwd: this.cwd,
      folderName: this.folderName,
      model: this.model,
      updatedAt: this.updatedAt,
      totals: this.totals,
      contextUsed: this.contextUsed,
      contextWindow: this.contextWindow,
      contextBreakdown: this.contextBreakdown,
      compactions: this.compactions,
      cacheHitRate: this.cacheHitRate,
      hasCacheSample: this.hasCacheSample,
      lastSpeed: this.lastSpeed,
      lastFirstTokenMs: this.lastFirstTokenMs,
      lastDurationMs: this.lastDurationMs,
      activeTurn: this.activeTurn,
      activePhase: this.activePhase,
      runningTools: [...this.runningTools.entries()],
      toolHistory: this.toolHistory,
      lastToolKind: this.lastToolKind,
      lastToolName: this.lastToolName,
      quota: this.quota,
      quotaSamples: [...this.quotaSamples.entries()],
      responses: [...this.responses.entries()],
      legacyTotals: this.legacyTotals,
      dailyLegacy: [...this.dailyLegacy.entries()],
      dailyLegacyModels: [...this.dailyLegacyModels.entries()],
      legacyRequestCount: this.legacyRequestCount,
      legacyDailyRequests: [...this.legacyDailyRequests.entries()],
      legacyDailyModelRequests: [...this.legacyDailyModelRequests.entries()],
      legacyHourly: [...this.legacyHourly.entries()],
      legacyModelStats: [...this.legacyModelStats.entries()],
      legacyNightRequests: this.legacyNightRequests,
      legacyPeakSpeed: this.legacyPeakSpeed,
      prevLegacyTotal: this.prevLegacyTotal,
      turnSeq: this.turnSeq,
      pendingLegacySteps: this.pendingLegacySteps.map(it => ({
        usage: it.usage,
        aggUsage: it.aggUsage || it.usage,
        day: it.day || null,
        model: it.model || 'Codex',
        hour: Number.isInteger(it.hour) ? it.hour : -1,
        stepCostUsd: Number(it.stepCostUsd || 0),
        durationMs: it.durationMs ?? null,
        firstTokenMs: it.firstTokenMs ?? null,
        speed: Number(it.speed || 0),
        costUsd: it.costUsd,
        cacheSavedUsd: it.cacheSavedUsd,
        effSpeed: it.effSpeed,
        turnSeq: it.turnSeq,
        finalized: Boolean(it.finalized),
        tsMs: Number.isFinite(it.tsMs) ? it.tsMs : null,
        responseId: it.responseId || null,
        thIdx: it.turnHistoryItem ? this.turnHistory.lastIndexOf(it.turnHistoryItem) : -1,
        inCurrentTurn: Boolean(this.currentTurnAgg && (!it.turnAggRef || it.turnAggRef === this.currentTurnAgg))
      })),
      turnHistory: this.turnHistory,
      completedTurns: this.completedTurns,
      completedTurnCount: this.completedTurnCount,
      currentTurnAgg: this.currentTurnAgg,
      turnStartAt: this.turnStartAt,
      turnFirstTokenAt: this.turnFirstTokenAt,
      turnTtftRecorded: this.turnTtftRecorded,
      lastGenAnchorAt: this.lastGenAnchorAt,
      turnTools: this.turnTools,
      turnPlan: this.turnPlan,
      waitingForInput: this.waitingForInput,
      lastErrorAt: this.lastErrorAt,
      turnFailed: this.turnFailed,
      turnStopped: this.turnStopped,
      completedAt: this.completedAt,
      stoppedAt: this.stoppedAt,
      failedAt: this.failedAt,
      failureDetail: this.failureDetail,
      currentTurnId: this.currentTurnId,
      latestTurnId: this.latestTurnId,
      latestTurnStartAt: this.latestTurnStartAt,
      activeTurnKey: this.activeTurnKey,
      latestTurnKey: this.latestTurnKey,
      anonTurnSeq: this.anonTurnSeq,
      turns: [...this.turns.entries()],
      compactMarkers: [...this.compactMarkers.entries()],
      pendingCompactedTs: this.pendingCompactedTs,
      pendingCompactUsage: this.pendingCompactUsage,
      lastExecEventAt: this.lastExecEventAt,
      lastTurnEventAt: this.lastTurnEventAt,
      lastExecOrder: this.lastExecOrder,
      lastExecKind: this.lastExecKind,
      agentCallSeq: this.agentCallSeq,
      subagentTasks: [...this.subagentTasks.entries()],
      pendingAgentCalls: [...this.pendingAgentCalls.entries()]
    };
  }

  hydrateCache(rec) {
    try {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return false;
      if (!Number.isFinite(rec.offset) || rec.offset <= 0) return false;
      if (Number(rec.schema || 0) < SESSION_CACHE_VERSION) return false;
      const execKind = typeof rec.lastExecKind === 'string' ? rec.lastExecKind : null;
      if (!execKind || !VALID_EXEC_KINDS.has(execKind)) return false;
      const sanitizedFailureDetail = sanitizeFailureDetailObj(rec.failureDetail);
      if (sanitizedFailureDetail === undefined) return false;
      if (rec.turnFailed === true && rec.turnStopped === true) return false;
      if (rec.turnFailed === true && (rec.activeTurn === true || Number(rec.completedAt || 0) > 0 || execKind === 'completed')) return false;
      if (rec.turnStopped === true && (rec.activeTurn === true || Number(rec.completedAt || 0) > 0 || execKind === 'completed')) return false;
      if (rec.turnFailed !== true && (Number(rec.failedAt || 0) > 0 || sanitizedFailureDetail !== null)) return false;
      if (rec.turnStopped !== true && Number(rec.stoppedAt || 0) > 0) return false;
      if (execKind === 'error' && rec.turnFailed !== true) return false;
      if (execKind === 'stopped' && rec.turnStopped !== true) return false;
      if (rec.pendingCompactAt != null && (!Number.isFinite(rec.pendingCompactAt) || rec.pendingCompactAt < 0)) return false;
      const hydratedPendingCompactedTs = [];
      if (rec.pendingCompactedTs != null) {
        if (!Array.isArray(rec.pendingCompactedTs) || rec.pendingCompactedTs.length > MAX_PENDING_COMPACTED_TS) return false;
        for (const v of rec.pendingCompactedTs) {
          if (!Number.isSafeInteger(v) || v <= 0) return false;
          pushUniqueSortedTs(hydratedPendingCompactedTs, v, MAX_PENDING_COMPACTED_TS);
        }
      }
      const hydratedCompactMarkers = new Map();
      if (rec.compactMarkers != null) {
        if (!Array.isArray(rec.compactMarkers) || rec.compactMarkers.length > MAX_COMPACT_MARKERS) return false;
        for (const item of rec.compactMarkers) {
          if (!Array.isArray(item) || item.length !== 2) return false;
          const [mk, mv] = item;
          if (!isValidCompactMarkerKey(mk)) return false;
          const cleanM = sanitizeCompactMarkerObj(mv);
          if (!cleanM) return false;
          hydratedCompactMarkers.set(mk, cleanM);
        }
      }
      if (rec.lastExecEventAt != null && (!Number.isFinite(rec.lastExecEventAt) || rec.lastExecEventAt < 0)) return false;
      if (rec.lastTurnEventAt != null && (!Number.isFinite(rec.lastTurnEventAt) || rec.lastTurnEventAt < 0)) return false;
      if (rec.latestTurnStartAt != null && (!Number.isFinite(rec.latestTurnStartAt) || rec.latestTurnStartAt < 0)) return false;
      if (rec.stoppedAt != null && (!Number.isFinite(rec.stoppedAt) || rec.stoppedAt < 0)) return false;
      if (rec.failedAt != null && (!Number.isFinite(rec.failedAt) || rec.failedAt < 0)) return false;
      if (rec.completedAt != null && (!Number.isFinite(rec.completedAt) || rec.completedAt < 0)) return false;
      if (rec.currentTurnId != null && rec.currentTurnId !== '' && !sanitizeTurnId(rec.currentTurnId)) return false;
      if (rec.latestTurnId != null && rec.latestTurnId !== '' && !sanitizeTurnId(rec.latestTurnId)) return false;
      if (rec.turns != null && !Array.isArray(rec.turns)) return false;
      const hydratedSubagentTasks = new Map();
      if (rec.subagentTasks != null) {
        if (!Array.isArray(rec.subagentTasks) || rec.subagentTasks.length > MAX_SUBAGENT_TASKS) return false;
        for (const item of rec.subagentTasks) {
          if (!Array.isArray(item) || item.length !== 2) return false;
          const [tk, tv] = item;
          const okKey = UUID_RE.test(tk || '') || (typeof tk === 'string' && tk.startsWith('path:') && AGENT_PATH_TARGET_RE.test(tk.slice(5)));
          if (!okKey || !tv || typeof tv !== 'object' || Array.isArray(tv)) return false;
          const cleanGoal = sanitizeTaskGoal(tv.goal);
          if (!cleanGoal || cleanGoal !== tv.goal) return false;
          if (tv.updatedAt != null && (!Number.isFinite(tv.updatedAt) || tv.updatedAt < 0)) return false;
          if (tv.seq != null && (!Number.isSafeInteger(tv.seq) || tv.seq < 0)) return false;
          hydratedSubagentTasks.set(tk, { goal: cleanGoal, updatedAt: Number(tv.updatedAt || 0), seq: Number(tv.seq || 0) });
        }
      }
      const hydratedPendingAgentCalls = new Map();
      if (rec.pendingAgentCalls != null) {
        if (!Array.isArray(rec.pendingAgentCalls) || rec.pendingAgentCalls.length > MAX_PENDING_AGENT_CALLS) return false;
        for (const item of rec.pendingAgentCalls) {
          if (!Array.isArray(item) || item.length !== 2) return false;
          const [ck, cv] = item;
          const safeCk = sanitizeAgentCallId(ck);
          if (!safeCk || safeCk !== ck || !cv || typeof cv !== 'object' || Array.isArray(cv)) return false;
          const cleanGoal = sanitizeTaskGoal(cv.goal);
          if (!cleanGoal || cleanGoal !== cv.goal) return false;
          const tKey = typeof cv.targetKey === 'string' ? cv.targetKey : '';
          const okTKey = !tKey || UUID_RE.test(tKey) || (tKey.startsWith('path:') && AGENT_PATH_TARGET_RE.test(tKey.slice(5)));
          if (!okTKey) return false;
          if (cv.callTs != null && (!Number.isFinite(cv.callTs) || cv.callTs < 0)) return false;
          if (cv.seq != null && (!Number.isSafeInteger(cv.seq) || cv.seq < 0)) return false;
          hydratedPendingAgentCalls.set(safeCk, {
            goal: cleanGoal,
            targetKey: tKey,
            isFollowup: Boolean(cv.isFollowup),
            callTs: Number(cv.callTs || 0),
            seq: Number(cv.seq || 0)
          });
        }
      }
      const hydratedTurns = new Map();
      if (Array.isArray(rec.turns)) {
        if (rec.turns.length > 64) return false;
        for (const item of rec.turns) {
          if (!Array.isArray(item) || item.length !== 2) return false;
          const [tk, tv] = item;
          if (typeof tk !== 'string' || !tk || tk.length > 72) return false;
          const cleanT = sanitizeTurnRecordObj(tv);
          if (!cleanT || cleanT.key !== tk) return false;
          hydratedTurns.set(tk, cleanT);
        }
      }
      if (typeof rec.latestTurnKey === 'string' && hydratedTurns.has(rec.latestTurnKey)) {
        const lt = hydratedTurns.get(rec.latestTurnKey);
        if (lt.terminalKind === 'completed' && (rec.turnFailed === true || rec.turnStopped === true)) return false;
        if (lt.terminalKind === 'error' && rec.turnFailed !== true) return false;
        if (lt.terminalKind === 'stopped' && rec.turnStopped !== true) return false;
      }
      const isStr = k => typeof k === 'string' && k.length > 0;
      const isHourKey = k => { const n = Number(k); return Number.isInteger(n) && n >= 0 && n <= 23; };
      const runningTools = safeEntriesMap(rec.runningTools, v => v && typeof v === 'object' && !Array.isArray(v) && typeof v.name === 'string', isStr);
      const responses = safeEntriesMap(rec.responses, v => v && typeof v === 'object' && !Array.isArray(v) && isValidUsageObj(v.usage) && typeof v.model === 'string', isStr);
      const dailyLegacy = safeEntriesMap(rec.dailyLegacy, isValidUsageObj, isStr);
      const dailyLegacyModels = safeEntriesMap(rec.dailyLegacyModels, isValidUsageObj, k => isStr(k) && k.includes('\u001f'));
      const legacyDailyRequests = safeEntriesMap(rec.legacyDailyRequests, v => Number.isFinite(v) && v >= 0, isStr);
      const legacyDailyModelRequests = safeEntriesMap(rec.legacyDailyModelRequests, v => Number.isFinite(v) && v >= 0, k => isStr(k) && k.includes('\u001f'));
      const legacyHourly = safeEntriesMap(rec.legacyHourly, v => v && typeof v === 'object' && !Array.isArray(v) && Number.isFinite(v.tokens) && Number.isFinite(v.requests), isHourKey);
      const legacyModelStats = safeEntriesMap(rec.legacyModelStats, v => v && typeof v === 'object' && !Array.isArray(v) && Number.isFinite(v.requests) && (v.ttfts == null || (Array.isArray(v.ttfts) && v.ttfts.every(x => Number.isFinite(x)))), isStr);
      const quotaSamples = safeEntriesMap(rec.quotaSamples, v => v && typeof v === 'object' && !Array.isArray(v) && Number.isFinite(v.percent), isStr);
      if (!runningTools || !responses || !dailyLegacy || !dailyLegacyModels
        || !legacyDailyRequests || !legacyDailyModelRequests || !legacyHourly || !legacyModelStats || !quotaSamples) {
        return false;
      }
      if (rec.legacyTotals != null && !isValidUsageObj(rec.legacyTotals)) return false;
      if (rec.totals != null && !isValidUsageObj(rec.totals)) return false;
      if (rec.contextBreakdown != null && (typeof rec.contextBreakdown !== 'object' || Array.isArray(rec.contextBreakdown))) return false;
      if (rec.quota != null && (typeof rec.quota !== 'object' || Array.isArray(rec.quota) || !Array.isArray(rec.quota.windows))) return false;
      if (rec.toolHistory != null) {
        if (!Array.isArray(rec.toolHistory) || !rec.toolHistory.every(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.name === 'string')) return false;
      }
      if (rec.turnTools != null) {
        if (!Array.isArray(rec.turnTools) || !rec.turnTools.every(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.label === 'string' && typeof x.status === 'string')) return false;
      }
      if (rec.turnPlan != null) {
        const VALID_PLAN_ST = new Set(['done', 'active', 'pending', 'error', 'stopped']);
        if (!Array.isArray(rec.turnPlan) || rec.turnPlan.length > 24 || !rec.turnPlan.every(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.label === 'string' && x.label.length > 0 && sanitizePlanStep(x.label) === x.label && VALID_PLAN_ST.has(x.status))) return false;
      }
      if (rec.turnHistory != null) {
        if (!Array.isArray(rec.turnHistory) || !rec.turnHistory.every(x => x && typeof x === 'object' && !Array.isArray(x) && Number.isFinite(x.tokens))) return false;
      }
      if (rec.completedTurns != null) {
        if (!Array.isArray(rec.completedTurns) || !rec.completedTurns.every(x => x && typeof x === 'object' && !Array.isArray(x) && Number.isFinite(x.tokens))) return false;
      }
      if (rec.currentTurnAgg != null) {
        if (typeof rec.currentTurnAgg !== 'object' || Array.isArray(rec.currentTurnAgg) || !isValidUsageObj(rec.currentTurnAgg.usage) || !Number.isFinite(rec.currentTurnAgg.steps)) return false;
      }
      if (rec.pendingLegacySteps != null) {
        if (!Array.isArray(rec.pendingLegacySteps) || !rec.pendingLegacySteps.every(x => x && typeof x === 'object' && !Array.isArray(x) && isValidUsageObj(x.usage))) return false;
      }
      const isLegacyFile = responses.size === 0 && (dailyLegacy.size > 0 || (Array.isArray(rec.turnHistory) && rec.turnHistory.length > 0));
      if (isLegacyFile && (!Number.isFinite(rec.legacyRequestCount) || Number(rec.schema || 0) < SESSION_CACHE_VERSION)) {
        return false;
      }
      if (responses.size === 0 && rec.activeTurn && rec.currentTurnAgg && rec.currentTurnAgg.steps > 0 && !Array.isArray(rec.pendingLegacySteps)) {
        return false;
      }
      this.reset();
      this.offset = rec.offset;
      this.mtimeMs = Number(rec.mtimeMs || 0);
      this.size = Number(rec.size || rec.offset);
      this.ino = Number(rec.ino || 0);
      this.birthtimeMs = Number(rec.birthtimeMs || 0);
      this.headSig = typeof rec.headSig === 'string' ? rec.headSig : '';
      this.headSigLen = Number.isInteger(rec.headSigLen) && rec.headSigLen > 0
        ? rec.headSigLen
        : (this.headSig ? Buffer.from(this.headSig, 'base64').length : 0);
      this.primaryMetaSeen = Boolean(rec.primaryMetaSeen);
      this.threadId = rec.threadId || null;
      this.parentThreadId = rec.parentThreadId || null;
      this.isSubagent = Boolean(rec.isSubagent);
      this.agentNickname = String(rec.agentNickname || '');
      this.agentRole = String(rec.agentRole || '');
      this.agentPath = String(rec.agentPath || '');
      this.depth = Number(rec.depth || 0);
      this.startedAt = Number(rec.startedAt || 0);
      this.title = String(rec.title || '');
      this.grillTitle = rec.grillTitle?.mode && typeof rec.grillTitle.body === 'string'
        ? {mode:rec.grillTitle.mode,body:rec.grillTitle.body.slice(0,100)} : rec.grillTitle === null ? null : undefined;
      this.cwd = String(rec.cwd || '');
      this.folderName = String(rec.folderName || '');
      this.model = rec.model || null;
      this.updatedAt = Number(rec.updatedAt || 0);
      this.totals = rec.totals ? { ...emptyUsage(), ...rec.totals } : emptyUsage();
      this.contextUsed = Number(rec.contextUsed || 0);
      this.contextWindow = Number(rec.contextWindow || 258400);
      this.contextBreakdown = rec.contextBreakdown || null;
      this.compactions = Number(rec.compactions || 0);
      this.cacheHitRate = Number(rec.cacheHitRate || 0);
      this.hasCacheSample = Boolean(rec.hasCacheSample || (this.totals.input_tokens > 0 && Array.isArray(rec.turnHistory) && rec.turnHistory.length > 0));
      this.lastSpeed = Number(rec.lastSpeed || 0);
      this.lastFirstTokenMs = rec.lastFirstTokenMs ?? null;
      this.lastDurationMs = rec.lastDurationMs ?? null;
      this.activeTurn = Boolean(rec.activeTurn);
      this.activePhase = String(rec.activePhase || 'idle');
      this.runningTools = runningTools;
      this.toolHistory = (rec.toolHistory || []).map(t => typeof t.label === 'string' && t.label
        ? t : { ...t, label: toolLabel(t.name, t.kind) });
      this.lastToolKind = rec.lastToolKind || null;
      this.lastToolName = rec.lastToolName || null;
      this.quota = rec.quota || null;
      this.quotaSamples = quotaSamples;
      this.responses = responses;
      this.legacyTotals = rec.legacyTotals ? { ...emptyUsage(), ...rec.legacyTotals } : (responses.size === 0 ? { ...this.totals } : emptyUsage());
      this.dailyLegacy = dailyLegacy;
      this.dailyLegacyModels = dailyLegacyModels;
      this.legacyRequestCount = Number(rec.legacyRequestCount || 0);
      this.legacyDailyRequests = legacyDailyRequests;
      this.legacyDailyModelRequests = legacyDailyModelRequests;
      this.legacyHourly = legacyHourly;
      this.legacyModelStats = legacyModelStats;
      this.legacyNightRequests = Number(rec.legacyNightRequests || 0);
      this.legacyPeakSpeed = Number(rec.legacyPeakSpeed || 0);
      this.prevLegacyTotal = rec.prevLegacyTotal || null;
      this.turnSeq = Number.isInteger(rec.turnSeq) && rec.turnSeq >= 0 ? rec.turnSeq : 0;
      this.turnHistory = Array.isArray(rec.turnHistory) ? rec.turnHistory : [];
      this.completedTurns = Array.isArray(rec.completedTurns) ? rec.completedTurns : [];
      this.completedTurnCount = Number.isInteger(rec.completedTurnCount) && rec.completedTurnCount >= this.completedTurns.length
        ? rec.completedTurnCount
        : this.completedTurns.length;
      this.currentTurnAgg = rec.currentTurnAgg || null;
      this.pendingLegacySteps = Array.isArray(rec.pendingLegacySteps)
        ? rec.pendingLegacySteps.map(it => ({
            usage: { ...emptyUsage(), ...it.usage },
            aggUsage: it.aggUsage && isValidUsageObj(it.aggUsage) ? { ...emptyUsage(), ...it.aggUsage } : { ...emptyUsage(), ...it.usage },
            day: typeof it.day === 'string' ? it.day : null,
            model: typeof it.model === 'string' && it.model ? it.model : 'Codex',
            hour: Number.isInteger(it.hour) ? it.hour : -1,
            stepCostUsd: Number(it.stepCostUsd || 0),
            durationMs: it.durationMs ?? null,
            firstTokenMs: it.firstTokenMs ?? null,
            speed: Number(it.speed || 0),
            costUsd: Number(it.costUsd || 0),
            cacheSavedUsd: Number(it.cacheSavedUsd || 0),
            effSpeed: Number(it.effSpeed || 0),
            turnSeq: Number.isInteger(it.turnSeq) ? it.turnSeq : this.turnSeq,
            finalized: Boolean(it.finalized),
            tsMs: Number.isFinite(it.tsMs) ? it.tsMs : null,
            responseId: typeof it.responseId === 'string' && it.responseId ? it.responseId : null,
            turnHistoryItem: (Number.isInteger(it.thIdx) && it.thIdx >= 0 && it.thIdx < this.turnHistory.length) ? this.turnHistory[it.thIdx] : null,
            turnAggRef: (!it.finalized && it.inCurrentTurn && this.currentTurnAgg) ? this.currentTurnAgg : null
          }))
        : [];
      this.turnStartAt = Number(rec.turnStartAt || 0);
      this.turnFirstTokenAt = Number(rec.turnFirstTokenAt || 0);
      this.turnTtftRecorded = Boolean(rec.turnTtftRecorded);
      this.lastGenAnchorAt = Number(rec.lastGenAnchorAt || 0);
      this.turnTools = Array.isArray(rec.turnTools) ? rec.turnTools : [];
      this.turnPlan = Array.isArray(rec.turnPlan) && rec.turnPlan.length
        ? rec.turnPlan.map(x => ({ label: x.label, name: 'plan', kind: 'Plan', status: x.status, durationMs: null }))
        : null;
      this.waitingForInput = Boolean(rec.waitingForInput);
      this.lastErrorAt = Number(rec.lastErrorAt || 0);
      this.turnFailed = rec.turnFailed === true;
      this.turnStopped = !this.turnFailed && rec.turnStopped === true;
      this.completedAt = Number(rec.completedAt || 0);
      this.stoppedAt = this.turnStopped ? Number(rec.stoppedAt || 0) : 0;
      this.failedAt = this.turnFailed ? Number(rec.failedAt || 0) : 0;
      this.failureDetail = this.turnFailed ? sanitizedFailureDetail : null;
      this.currentTurnId = sanitizeTurnId(rec.currentTurnId || '') || null;
      this.latestTurnId = sanitizeTurnId(rec.latestTurnId || '') || null;
      this.latestTurnStartAt = Number(rec.latestTurnStartAt || 0);
      this.activeTurnKey = typeof rec.activeTurnKey === 'string' && hydratedTurns.has(rec.activeTurnKey) ? rec.activeTurnKey : null;
      this.latestTurnKey = typeof rec.latestTurnKey === 'string' && hydratedTurns.has(rec.latestTurnKey) ? rec.latestTurnKey : null;
      this.anonTurnSeq = Number.isInteger(rec.anonTurnSeq) && rec.anonTurnSeq >= 0 ? rec.anonTurnSeq : 0;
      this.turns = hydratedTurns;
      this.compactMarkers = hydratedCompactMarkers;
      this.pendingCompactedTs = hydratedPendingCompactedTs;
      const pending = rec.pendingCompactUsage;
      this.pendingCompactUsage = this.activeTurn && Number.isSafeInteger(pending?.at) && pending.at >= this.turnStartAt &&
        Number.isSafeInteger(pending.used) && pending.used > 0 && pending.used <= this.contextWindow
        ? { at: pending.at, used: pending.used } : null;
      this.lastExecEventAt = Number(rec.lastExecEventAt || 0);
      this.lastTurnEventAt = Number(rec.lastTurnEventAt || 0);
      this.lastExecOrder = Number.isInteger(rec.lastExecOrder) && rec.lastExecOrder >= 0 ? rec.lastExecOrder : 0;
      this.lastExecKind = execKind;
      this.agentCallSeq = Number.isSafeInteger(rec.agentCallSeq) && rec.agentCallSeq >= 0 ? rec.agentCallSeq : 0;
      this.subagentTasks = hydratedSubagentTasks;
      this.pendingAgentCalls = hydratedPendingAgentCalls;
      return true;
    } catch {
      this.reset();
      return false;
    }
  }
}

async function discoverJsonl(roots, maxFiles = 2048) {
  const allFiles = [];
  const queue = [...roots];
  while (queue.length) {
    const dir = queue.shift();
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) queue.push(full);
      else if (e.isFile() && e.name.endsWith('.jsonl')) {
        allFiles.push(full);
      }
    }
  }
  if (allFiles.length <= maxFiles) return allFiles;
  // Sort newest-first BEFORE applying maxFiles cap so latest sessions are never dropped by directory order
  const withMtime = [];
  const BATCH = 64;
  for (let i = 0; i < allFiles.length; i += BATCH) {
    const slice = allFiles.slice(i, i + BATCH);
    const stats = await Promise.all(slice.map(async f => {
      try { const st = await fsp.stat(f); return { f, m: st.mtimeMs || 0 }; }
      catch { return { f, m: 0 }; }
    }));
    for (const item of stats) withMtime.push(item);
  }
  withMtime.sort((a, b) => (b.m - a.m) || a.f.localeCompare(b.f));
  return withMtime.slice(0, maxFiles).map(x => x.f);
}

function quotaAccessDenied(error) {
  return error?.code === 'EPERM' || error?.code === 'EACCES';
}

const quotaShell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
async function findBundledCli() {
  if (process.platform !== 'win32') return null;
  try {
    // Store and offline MSIX installations have the same package identity.
    const { stdout } = await promisify(execFile)(quotaShell,
      ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1 -ExpandProperty InstallLocation'],
      { windowsHide: true, timeout: 5000, maxBuffer: 8192 });
    const dir = stdout.trim();
    if (path.isAbsolute(dir)) {
      const exe = path.join(dir, 'app', 'resources', 'codex.exe');
      if (fs.statSync(exe, { throwIfNoEntry: false })?.isFile()) return exe;
    }
  } catch (error) {
    if (quotaAccessDenied(error)) throw error;
  }
  return null;
}

async function findStandaloneCli() {
  if (process.platform === 'win32') {
    const { stdout } = await promisify(execFile)(quotaShell,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'desktop-shortcut.ps1'), '-ResolveQuotaCli'],
      { windowsHide: true, timeout: 8000, maxBuffer: 8192 });
    const file = stdout.trim();
    return /^[a-z]:\\/i.test(file) && !/[\r\n]/.test(file) && path.basename(file).toLowerCase() === 'codex.exe' &&
      fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
  }
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir)) continue;
    const file = path.join(dir, 'codex.exe');
    if (fs.existsSync(file)) return file;
  }
  return null;
}

// The standalone reader keeps its null-on-failure contract. The engine also
// needs the error code to distinguish blocked launches from missing samples.
async function readOfficialQuota(timeoutMs) {
  try { return await queryOfficialQuota(timeoutMs); } catch { return null; }
}

async function queryOfficialQuota(timeoutMs = 15000, engine = null) {
  let bundled, denied;
  try {
    bundled = await findBundledCli();
  } catch (error) {
    if (!quotaAccessDenied(error)) throw error;
    denied = error;
  }
  for (const source of ['bundled', 'standalone']) {
    if (engine?.stopped) return null;
    let exe;
    try {
      exe = source === 'bundled' ? bundled : await findStandaloneCli();
    } catch (error) {
      throw denied || error;
    }
    if (!exe || (source === 'standalone' && exe.toLowerCase() === bundled?.toLowerCase())) continue;
    // A missing balance or a request timeout is not a launch failure. Never
    // switch tools in response to an account error or a real zero balance.
    for (let attempt = 0; ; attempt++) {
      if (engine?.stopped) return null;
      try {
        return await requestQuota(exe, timeoutMs);
      } catch (error) {
        if (!quotaAccessDenied(error)) throw error;
        const retry = !denied && !attempt && engine && engine.quotaError !== 'denied';
        denied = error;
        if (!retry) break;
        await new Promise(resolve => setTimeout(resolve, 700));
      }
    }
  }
  if (denied) throw denied;
  return null;
}

function requestQuota(exe, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false, rl;
    const child = spawn(exe, ['app-server'], { cwd: os.homedir(), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const timer = setTimeout(() => done(null), timeoutMs);
    function done(result, error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rl?.close();
      child.stdin?.destroy();
      try { child.kill(); } catch {}
      if (error) reject(error);
      else resolve(result);
    }
    const fail = error => done(null, error);
    // A failed launch may emit error without ever creating either pipe.
    child.on('error', fail);
    child.once('close', () => done(null));
    child.stdin?.on('error', fail);
    child.stdout?.on('error', fail);
    if (!child.stdin || !child.stdout) return;
    rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
    rl.on('error', fail);
    const send = obj => {
      if (settled) return;
      try { child.stdin.write(JSON.stringify(obj) + '\n', err => { if (err) fail(err); }); }
      catch (err) { fail(err); }
    };
    child.once('spawn', () => send({
      id: 0, method: 'initialize',
      params: { clientInfo: { name: 'codex_pulse', title: 'Codex Pulse', version: '0.5.0' } }
    }));
    rl.on('line', line => {
      if (settled) return;
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      if (msg?.id === 0) {
        if (!msg.result) { done(null); return; }
        send({ method: 'initialized', params: {} });
        send({ id: 1, method: 'account/rateLimits/read' });
      } else if (msg?.id === 1) {
        const res = msg.result;
        const single = res?.rateLimits;
        const bucket = res?.rateLimitsByLimitId?.codex ?? (single?.limitId == null || single.limitId === 'codex' ? single : null);
        if (!bucket) { done(null); return; }
        const nowMs = Date.now();
        const rawRc = res?.rateLimitResetCredits;
        const availRc = Array.isArray(rawRc?.credits)
          ? rawRc.credits
              .filter(c => c && (!c.status || String(c.status).toLowerCase() === 'available'))
              .map(c => ({
                id: String(c.id || '').slice(0, 80),
                title: String(c.title || 'Full reset').slice(0, 48),
                description: String(c.description || '').slice(0, 140),
                resetType: String(c.resetType || 'codexRateLimits').slice(0, 48),
                grantedAt: normalizeEpochMs(c.grantedAt),
                expiresAt: normalizeEpochMs(c.expiresAt)
              }))
              .filter(c => !c.expiresAt || c.expiresAt > nowMs)
          : [];
        const rcCount = Math.max(availRc.length, Number.isFinite(Number(rawRc?.availableCount)) ? Math.max(0, Number(rawRc.availableCount)) : 0);
        const resetCredits = rcCount > 0 ? { availableCount: rcCount, credits: availRc } : null;

        const extraPools = [];
        if (res?.rateLimitsByLimitId && typeof res.rateLimitsByLimitId === 'object') {
          for (const [lid, b] of Object.entries(res.rateLimitsByLimitId)) {
            if (!b || lid === 'codex') continue;
            const norm = normalizeQuotaWindows([b.primary, b.secondary], b.planType || bucket.planType, nowMs, 'official', null, nowMs);
            if (norm && norm.windows.length) {
              extraPools.push({
                limitId: String(lid).slice(0, 48),
                limitName: String(b.limitName || b.normalModelSlug || lid).slice(0, 48),
                windows: norm.windows,
                _rawSamples: norm._rawSamples
              });
            }
          }
        }
        const rawCred = bucket.credits;
        const credits = (rawCred && (rawCred.hasCredits || rawCred.unlimited || Number(rawCred.balance || 0) > 0))
          ? { hasCredits: Boolean(rawCred.hasCredits), unlimited: Boolean(rawCred.unlimited), balance: String(rawCred.balance ?? '0').slice(0, 32) }
          : null;
        done(normalizeQuotaWindows([bucket.primary, bucket.secondary], bucket.planType, nowMs, 'official', { resetCredits, extraPools, credits }, nowMs));
      }
    });
  });
}

class CodexIpcWatcher extends EventEmitter {
  constructor(endpoint = '\\\\.\\pipe\\codex-ipc') {
    super();
    this.endpoint = endpoint;
    this.socket = null;
    this.stopped = false;
    this.routes = new Map();
    this.selectedThreadId = null;
    this.retryTimer = null;
  }
  start() {
    if (this.stopped || this.socket) return;
    const socket = this.socket = net.createConnection(this.endpoint);
    let buf = Buffer.alloc(0);
    const send = obj => {
      if (!socket.writable || socket.destroyed) return;
      const body = Buffer.from(JSON.stringify(obj), 'utf8');
      const hdr = Buffer.alloc(4);
      hdr.writeUInt32LE(body.length, 0);
      socket.write(Buffer.concat([hdr, body]));
    };
    socket.on('connect', () => {
      send({ type: 'request', requestId: randomUUID(), sourceClientId: 'initializing-client', version: 0, method: 'initialize', params: { clientType: 'codex-pulse' } });
    });
    socket.on('data', chunk => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 4) {
        const len = buf.readUInt32LE(0);
        if (len === 0 || len > 16 * 1024 * 1024) { socket.destroy(); return; }
        if (buf.length < 4 + len) break;
        const raw = buf.subarray(4, 4 + len);
        buf = buf.subarray(4 + len);
        let msg;
        try { msg = JSON.parse(raw.toString('utf8')); } catch { continue; }
        if (msg?.type === 'client-discovery-request' && typeof msg.requestId === 'string') {
          send({ type: 'client-discovery-response', requestId: msg.requestId, response: { canHandle: false } });
        } else if (msg?.type === 'broadcast' && msg.method === 'thread-stream-following-changed' && msg.params) {
          const p = msg.params;
          if (UUID_RE.test(p.conversationId || '') && typeof p.following === 'boolean') {
            const key = `${msg.sourceClientId || ''}:${p.hostId || ''}:${p.conversationId}`;
            if (p.following) this.routes.set(key, p.conversationId);
            else this.routes.delete(key);
            const ids = [...new Set(this.routes.values())];
            this.selectedThreadId = ids.length === 1 ? ids[0] : (ids.at(-1) || null);
            this.emit('thread', this.selectedThreadId);
          }
        }
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      this.socket = null;
      this.routes.clear();
      if (!this.stopped) this.retryTimer = setTimeout(() => this.start(), 3000);
    });
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    try { this.socket?.destroy(); } catch {}
  }
}

async function readLatestDesktopRouteThread() {
  const local = process.env.LOCALAPPDATA;
  if (!local) return null;
  const roots = [path.join(local, 'Codex', 'Logs'), path.join(local, 'OpenAI', 'Codex', 'Logs')];
  try {
    const pkgs = path.join(local, 'Packages');
    if (fs.existsSync(pkgs)) {
      for (const d of fs.readdirSync(pkgs, { withFileTypes: true })) {
        if (d.isDirectory() && /^OpenAI\.Codex_/i.test(d.name)) {
          roots.push(path.join(pkgs, d.name, 'LocalCache', 'Local', 'Codex', 'Logs'));
        }
      }
    }
  } catch {}
  let latest = null;
  const now = new Date();
  for (const root of roots) {
    for (let offset = 0; offset < 2; offset++) {
      const dt = new Date(now); dt.setDate(dt.getDate() - offset);
      const dir = path.join(root, String(dt.getFullYear()), String(dt.getMonth() + 1).padStart(2, '0'), String(dt.getDate()).padStart(2, '0'));
      let items;
      try { items = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const item of items) {
        if (!item.isFile() || !item.name.endsWith('.log')) continue;
        const full = path.join(dir, item.name);
        let h;
        try {
          h = await fsp.open(full, 'r');
          const st = await h.stat();
          const len = Math.min(st.size, 256 * 1024);
          if (!len) continue;
          const buf = Buffer.alloc(len);
          await h.read(buf, 0, len, st.size - len);
          const lines = buf.toString('utf8').split('\n');
          for (let i = lines.length - 1; i >= 0; i--) {
            const line = lines[i];
            if (!line.includes('IAB_LIFECYCLE received browser sidebar owner sync')) continue;
            const route = /(?:^|\s)ownerRoutePath=(\S+)/.exec(line)?.[1];
            const id = /^\/local\/([^/?#]+)(?:[/?#]|$)/.exec(route || '')?.[1];
            const t = Date.parse(line.slice(0, 24));
            if (UUID_RE.test(id || '') && Number.isFinite(t) && (!latest || t > latest.time)) {
              latest = { threadId: id, time: t };
            }
            break;
          }
        } catch {}
        finally { await h?.close(); }
      }
    }
  }
  return latest?.threadId || null;
}

const execFileAsync = promisify(execFile);

function parsePorcelainZ(st) {
  const files = [];
  const tokens = String(st || '').split('\0');
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    if (!raw || raw.length < 4) continue;
    const code = raw.slice(0, 2);
    const rel = raw.slice(3).replace(/\\/g, '/');
    const isRenameOrCopy = code[0] === 'R' || code[1] === 'R' || code[0] === 'C' || code[1] === 'C';
    if (isRenameOrCopy && i + 1 < tokens.length) i += 1;
    if (!rel) continue;
    const status = /^(DD|AU|UD|UA|DU|AA|UU)$/.test(code) ? 'U'
      : code === '??' ? '?'
      : code.includes('C') ? 'C'
      : code.includes('R') ? 'R'
      : code.includes('A') ? 'A'
      : code.includes('D') ? 'D'
      : code.includes('T') ? 'T'
      : 'M';
    files.push({ status, path: rel });
  }
  return files;
}

function parseNumstatZ(out, statMap = new Map()) {
  const tokens = String(out || '').split('\0');
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) continue;
    const parts = tok.split('\t');
    if (parts.length < 3) continue;
    const add = parts[0] === '-' ? 0 : (Number(parts[0]) || 0);
    const del = parts[1] === '-' ? 0 : (Number(parts[1]) || 0);
    let p = parts.slice(2).join('\t');
    if (!p && i + 2 < tokens.length) {
      // Rename/copy format in git diff --numstat -z: "add\tdel\t\0old\0new\0"
      p = tokens[i + 2];
      i += 2;
    }
    p = String(p || '').replace(/\\/g, '/');
    if (!p) continue;
    const prev = statMap.get(p) || { add: 0, del: 0 };
    statMap.set(p, { add: prev.add + add, del: prev.del + del });
  }
  return statMap;
}

function canonicalRepoKey(cwd) {
  if (!cwd || typeof cwd !== 'string') return '';
  let resolved = '';
  try { resolved = fs.realpathSync(cwd); } catch {
    try { resolved = path.resolve(cwd); } catch { resolved = cwd; }
  }
  return String(resolved).replace(/\\/g, '/').replace(/\/+$/, '');
}

function gitStatusSig(info) {
  if (!info) return '';
  const files = Array.isArray(info.changedFiles)
    ? info.changedFiles.map(f => `${f.status || ''}:${f.path || ''}`).join('|')
    : '';
  return `${info.ok === false ? '0' : '1'}:${info.stale ? 'S' : 'F'}:${info.branch || ''}:${info.dirtyCount || 0}:${files}`;
}

async function resolveGitBranchAsync(cwd, execOpts, execFn = execFileAsync) {
  let firstErr = '';
  try {
    const brRes = await execFn('git', ['rev-parse', '--abbrev-ref', 'HEAD'], execOpts);
    const br = String(brRes?.stdout || '').trim();
    if (br) return { ok: true, branch: br, unborn: false };
  } catch (err) {
    firstErr = String(err?.code || err?.message || 'git-rev-parse-failed').slice(0, 64);
    if (err && (err.killed || err.code === 'ETIMEDOUT' || /timed?\s*out/i.test(String(err.message || '')))) {
      return { ok: false, branch: null, unborn: false, error: firstErr };
    }
  }
  try {
    const wtRes = await execFn('git', ['rev-parse', '--is-inside-work-tree'], execOpts);
    if (String(wtRes?.stdout || '').trim() !== 'true') {
      return { ok: false, branch: null, unborn: false, error: firstErr || 'not-git-repo' };
    }
    const symRes = await execFn('git', ['symbolic-ref', '--short', 'HEAD'], execOpts);
    const sym = String(symRes?.stdout || '').trim();
    if (!sym || sym === 'HEAD') {
      return { ok: false, branch: null, unborn: false, error: firstErr || 'unborn-branch-unresolved' };
    }
    return { ok: true, branch: sym, unborn: true };
  } catch (err) {
    return { ok: false, branch: null, unborn: false, error: String(err?.code || err?.message || firstErr || 'not-git-repo').slice(0, 64) };
  }
}

function readGitStatusAsync(cwd, cacheMap, inFlightMap = null, execFn = execFileAsync) {
  if (!cwd || typeof cwd !== 'string' || !fs.existsSync(cwd)) return Promise.resolve(null);
  const key = canonicalRepoKey(cwd);
  const now = Date.now();
  const hit = cacheMap?.get(key);
  if (hit && hit.ok && now - hit.at < 10000) return Promise.resolve(hit.info);
  if (hit && !hit.ok && hit.retryAfter && now < hit.retryAfter) return Promise.resolve(hit.info);
  if (inFlightMap && inFlightMap.has(key)) return inFlightMap.get(key);
  const task = (async () => {
    const execOpts = { cwd, encoding: 'utf8', windowsHide: true, timeout: 3000, maxBuffer: 8 * 1024 * 1024 };
    let info = null;
    let errCode = '';
    try {
      const brInfo = await resolveGitBranchAsync(cwd, execOpts, execFn);
      if (brInfo.ok && brInfo.branch) {
        const stRes = await execFn('git', ['status', '--porcelain', '-z'], execOpts);
        const parsed = parsePorcelainZ(stRes?.stdout || '');
        info = {
          ok: true,
          stale: false,
          unborn: Boolean(brInfo.unborn),
          cwd: key,
          folderName: path.basename(cwd) || 'workspace',
          branch: brInfo.branch,
          dirtyCount: parsed.length,
          changedFiles: parsed.slice(0, 20)
        };
      } else {
        errCode = brInfo.error || 'not-git-repo';
      }
    } catch (err) {
      errCode = String(err?.code || err?.message || 'git-status-failed').slice(0, 64);
    }
    if (info) {
      cacheMap?.set(key, { at: Date.now(), ok: true, info });
      return info;
    }
    const prevValid = hit?.lastValid || (hit?.ok ? hit.info : null);
    const failedInfo = prevValid
      ? { ...prevValid, ok: false, stale: true, error: errCode || 'git-status-failed' }
      : { ok: false, stale: false, cwd: key, folderName: path.basename(cwd) || 'workspace', branch: null, dirtyCount: 0, changedFiles: [], error: errCode || 'git-status-failed' };
    cacheMap?.set(key, { at: hit?.at || 0, ok: false, retryAfter: Date.now() + 2000, lastValid: prevValid, info: failedInfo });
    return failedInfo;
  })();
  if (inFlightMap) {
    inFlightMap.set(key, task);
    task.finally(() => { if (inFlightMap.get(key) === task) inFlightMap.delete(key); });
  }
  return task;
}

function readGitStatusCached(cwd, cacheMap, inFlightMap = null, onUpdated = null, execFn = execFileAsync) {
  if (!cwd || typeof cwd !== 'string' || !fs.existsSync(cwd)) return null;
  const key = canonicalRepoKey(cwd);
  const now = Date.now();
  const hit = cacheMap?.get(key);
  if (hit && hit.ok && now - hit.at < 10000) return hit.info;
  if (hit && !hit.ok && hit.retryAfter && now < hit.retryAfter) return hit.info;
  const prevSig = gitStatusSig(hit?.info);
  void readGitStatusAsync(cwd, cacheMap, inFlightMap, execFn).then(next => {
    if (!onUpdated || !next) return;
    if (gitStatusSig(next) !== prevSig) onUpdated(next);
  }).catch(() => {});
  return hit?.info || { ok: false, stale: false, cwd: key, folderName: path.basename(cwd) || 'workspace', branch: null, dirtyCount: 0, changedFiles: [] };
}

function readGitDiffStatAsync(cwd, cacheMap, inFlightMap = null, execFn = execFileAsync) {
  const empty = { ok: false, stale: false, cwd: '', folderName: '', branch: null, clean: false, files: [], totalAdd: 0, totalDel: 0, summaryText: '' };
  if (!cwd || typeof cwd !== 'string' || !fs.existsSync(cwd)) return Promise.resolve(empty);
  const key = canonicalRepoKey(cwd);
  const now = Date.now();
  const hit = cacheMap?.get(key);
  if (hit && hit.ok && now - hit.at < 5000) return Promise.resolve(hit.info);
  if (hit && !hit.ok && hit.retryAfter && now < hit.retryAfter) return Promise.resolve(hit.info);
  if (inFlightMap && inFlightMap.has(key)) return inFlightMap.get(key);
  const task = (async () => {
    const folderName = path.basename(cwd) || 'workspace';
    let result = null;
    let errCode = '';
    try {
      const execOpts = { cwd, encoding: 'utf8', windowsHide: true, timeout: 3000, maxBuffer: 8 * 1024 * 1024 };
      const brInfo = await resolveGitBranchAsync(cwd, execOpts, execFn);
      if (brInfo.ok && brInfo.branch) {
        const branch = brInfo.branch;
        const stRes = await execFn('git', ['status', '--porcelain', '-z'], execOpts);
        const statusFiles = parsePorcelainZ(stRes?.stdout || '');
        const statMap = new Map();
        if (!brInfo.unborn) {
          const nsHead = await execFn('git', ['diff', '--numstat', '-z', 'HEAD'], execOpts);
          parseNumstatZ(nsHead?.stdout || '', statMap);
        } else {
          const nsWork = await execFn('git', ['diff', '--numstat', '-z'], execOpts);
          parseNumstatZ(nsWork?.stdout || '', statMap);
          const nsIdx = await execFn('git', ['diff', '--cached', '--numstat', '-z'], execOpts);
          parseNumstatZ(nsIdx?.stdout || '', statMap);
        }
        const files = statusFiles.slice(0, 32).map(f => {
          const ns = statMap.get(f.path) || { add: 0, del: 0 };
          return { status: f.status, path: f.path, add: ns.add, del: ns.del };
        });
        let totalAdd = 0, totalDel = 0;
        for (const ns of statMap.values()) {
          totalAdd += ns.add;
          totalDel += ns.del;
        }
        const summaryText = files.length
          ? files.map(f => `- [${f.status}] ${f.path}${f.add || f.del ? ` (+${f.add} / -${f.del})` : ''}`).join('\n')
          : '';
        result = { ok: true, stale: false, unborn: Boolean(brInfo.unborn), cwd: key, folderName, branch, clean: statusFiles.length === 0, dirtyCount: statusFiles.length, files, totalAdd, totalDel, summaryText };
      } else {
        errCode = brInfo.error || 'not-git-repo';
      }
    } catch (err) {
      errCode = String(err?.code || err?.message || 'git-diff-failed').slice(0, 64);
    }
    if (result) {
      cacheMap?.set(key, { at: Date.now(), ok: true, info: result });
      return result;
    }
    const prevValid = hit?.lastValid || (hit?.ok ? hit.info : null);
    const failedInfo = prevValid
      ? { ...prevValid, ok: false, stale: true, error: errCode || 'git-diff-failed' }
      : { ok: false, stale: false, cwd: key, folderName, branch: null, clean: false, files: [], totalAdd: 0, totalDel: 0, summaryText: '', error: errCode || 'git-diff-failed' };
    cacheMap?.set(key, { at: hit?.at || 0, ok: false, retryAfter: Date.now() + 1500, lastValid: prevValid, info: failedInfo });
    return failedInfo;
  })();
  if (inFlightMap) {
    inFlightMap.set(key, task);
    task.finally(() => { if (inFlightMap.get(key) === task) inFlightMap.delete(key); });
  }
  return task;
}

function readGitDiffStatCached(cwd, cacheMap, inFlightMap = null, execFn = execFileAsync) {
  if (!cwd || typeof cwd !== 'string' || !fs.existsSync(cwd)) {
    return { ok: false, stale: false, cwd: '', folderName: '', branch: null, clean: false, files: [], totalAdd: 0, totalDel: 0, summaryText: '' };
  }
  const key = canonicalRepoKey(cwd);
  const now = Date.now();
  const hit = cacheMap?.get(key);
  if (hit && hit.ok && now - hit.at < 5000) return hit.info;
  if (hit && !hit.ok && hit.retryAfter && now < hit.retryAfter) return hit.info;
  void readGitDiffStatAsync(cwd, cacheMap, inFlightMap, execFn).catch(() => {});
  return hit?.info || { ok: false, stale: false, cwd: key, folderName: path.basename(cwd) || 'workspace', branch: null, clean: false, files: [], totalAdd: 0, totalDel: 0, summaryText: '' };
}

async function readGitFileDiffAsync(cwd, rawRelPath, execFn = execFileAsync) {
  const emptyRes = (err, p = '', repo = '') => ({
    ok: false, cwd: repo, path: p, branch: null, status: 'M', binary: false,
    truncated: false, totalLines: 0, add: 0, del: 0, diffText: '', error: err
  });
  if (!cwd || typeof cwd !== 'string' || !fs.existsSync(cwd)) return emptyRes('invalid-cwd');
  let repoRoot = '';
  try { repoRoot = fs.realpathSync(cwd); } catch { return emptyRes('invalid-cwd'); }
  const repoKey = canonicalRepoKey(repoRoot);

  let rel = String(rawRelPath || '').trim();
  if (rel.includes(' -> ')) rel = rel.split(' -> ').pop().trim();
  rel = rel.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!rel || rel.length > 360 || path.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel) || rel.split('/').some(seg => seg === '..' || seg === '')) {
    return emptyRes('invalid-path', rel, repoKey);
  }
  const targetAbs = path.resolve(repoRoot, rel);
  const rootPrefix = repoRoot.endsWith(path.sep) ? repoRoot : (repoRoot + path.sep);
  if (targetAbs !== repoRoot && !targetAbs.startsWith(rootPrefix)) return emptyRes('path-escape', rel, repoKey);
  try {
    if (fs.existsSync(targetAbs)) {
      const realTarget = fs.realpathSync(targetAbs);
      if (realTarget !== repoRoot && !realTarget.startsWith(rootPrefix)) return emptyRes('symlink-escape', rel, repoKey);
    } else {
      let parent = path.dirname(targetAbs);
      while (parent && !fs.existsSync(parent) && parent !== path.dirname(parent)) parent = path.dirname(parent);
      if (parent && fs.existsSync(parent)) {
        const realParent = fs.realpathSync(parent);
        if (realParent !== repoRoot && !realParent.startsWith(rootPrefix)) return emptyRes('path-escape', rel, repoKey);
      }
    }
  } catch {
    return emptyRes('path-check-failed', rel, repoKey);
  }

  const execOpts = { cwd: repoRoot, encoding: 'utf8', windowsHide: true, timeout: 2500, maxBuffer: 2 * 1024 * 1024 };
  const brInfo = await resolveGitBranchAsync(repoRoot, execOpts, execFn);
  if (!brInfo.ok) return emptyRes('not-git-repo', rel, repoKey);
  const branch = brInfo.branch || null;
  let gitStatusFiles = null;
  try {
    const stOut = await execFn('git', ['status', '--porcelain', '-z', '-uall', '--', rel], execOpts);
    gitStatusFiles = parsePorcelainZ(stOut.stdout);
  } catch {
    return emptyRes('git-status-failed', rel, repoKey);
  }
  const stMatch = gitStatusFiles.find(f => f.path === rel) || null;
  const isUntracked = Boolean(stMatch && stMatch.status === '?');

  let rawDiff = '';
  let status = stMatch ? stMatch.status : 'M';
  let hitMaxBuffer = false;
  const runDiff = async args => {
    try {
      const r = await execFn('git', args, execOpts);
      return String(r.stdout || '');
    } catch (err) {
      if (err && /maxBuffer/i.test(String(err.message || err.code || ''))) {
        hitMaxBuffer = true;
        return String(err.stdout || '');
      }
      return null;
    }
  };

  let diffFailed = false;
  if (!isUntracked) {
    if (!brInfo.unborn) {
      const dHead = await runDiff(['diff', 'HEAD', '--unified=3', '--no-color', '--no-ext-diff', '--', rel]);
      if (dHead === null) diffFailed = true;
      else rawDiff = dHead;
    } else {
      const dCached = await runDiff(['diff', '--cached', '--unified=3', '--no-color', '--no-ext-diff', '--', rel]);
      const dWork = await runDiff(['diff', '--unified=3', '--no-color', '--no-ext-diff', '--', rel]);
      if (dCached === null || dWork === null) diffFailed = true;
      else rawDiff = [dCached, dWork].filter(Boolean).join('\n');
    }
  }
  if (diffFailed) return emptyRes('git-diff-failed', rel, repoKey);

  // Only read local file preview when Git explicitly confirms the file is untracked ('?')
  if (!rawDiff.trim() && isUntracked && fs.existsSync(targetAbs)) {
    try {
      const st = fs.statSync(targetAbs);
      if (st.isFile()) {
        if (st.size > 512 * 1024) {
          return { ok: true, cwd: repoKey, path: rel, branch, status: '?', binary: false, truncated: true, totalLines: 0, add: 0, del: 0, diffText: '', note: `文件体积过大 (${Math.round(st.size / 1024)} KiB)，跳过站内全文预览` };
        }
        const fd = fs.openSync(targetAbs, 'r');
        const cap = Math.min(st.size, 24 * 1024);
        const buf = Buffer.alloc(cap);
        const readN = fs.readSync(fd, buf, 0, cap, 0);
        fs.closeSync(fd);
        const slice = buf.subarray(0, readN);
        if (slice.includes(0)) {
          return { ok: true, cwd: repoKey, path: rel, branch, status: '?', binary: true, truncated: false, totalLines: 0, add: 0, del: 0, diffText: '' };
        }
        const txtLines = slice.toString('utf8').split(/\r?\n/);
        const maxNew = 200;
        const shown = txtLines.slice(0, maxNew);
        status = '?';
        rawDiff = `@@ -0,0 +1,${shown.length} @@ 新建/未跟踪文件预览\n` + shown.map(l => '+' + l).join('\n');
        if (txtLines.length > maxNew || st.size > cap) hitMaxBuffer = true;
      }
    } catch {
      return emptyRes('untracked-read-failed', rel, repoKey);
    }
  }

  if (/^Binary files .* differ$/m.test(rawDiff) || /^GIT binary patch$/m.test(rawDiff)) {
    return { ok: true, cwd: repoKey, path: rel, branch, status, binary: true, truncated: false, totalLines: 0, add: 0, del: 0, diffText: '' };
  }

  const allLines = rawDiff ? rawDiff.split(/\r?\n/) : [];
  let add = 0;
  let del = 0;
  for (const l of allLines) {
    if (l.startsWith('+') && !l.startsWith('+++')) add += 1;
    else if (l.startsWith('-') && !l.startsWith('---')) del += 1;
  }
  const MAX_LINES = 250;
  const MAX_BYTES = 24 * 1024;
  let truncated = hitMaxBuffer || allLines.length > MAX_LINES;
  const outLines = [];
  let bytes = 0;
  for (let i = 0; i < Math.min(allLines.length, MAX_LINES); i++) {
    const ln = allLines[i];
    const b = Buffer.byteLength(ln, 'utf8') + 1;
    if (bytes + b > MAX_BYTES) { truncated = true; break; }
    outLines.push(ln);
    bytes += b;
  }
  return {
    ok: true,
    cwd: repoKey,
    path: rel,
    branch,
    status,
    binary: false,
    truncated,
    totalLines: allLines.length,
    add,
    del,
    diffText: outLines.join('\n')
  };
}

function getDefaultExportDir() {
  const docs = path.join(os.homedir(), 'Documents');
  if (fs.existsSync(docs)) return path.join(docs, 'CodexPulse', 'exports');
  const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localApp, 'CodexPulse', 'exports');
}

function saveExportFileAtomic(cmd, baseDir = null) {
  try {
    if (!cmd || typeof cmd.content !== 'string') return { ok: false, error: 'empty-content' };
    const bytes = Buffer.byteLength(cmd.content, 'utf8');
    if (bytes <= 0 || bytes > 4 * 1024 * 1024) return { ok: false, error: 'size-out-of-range' };
    const dir = path.resolve(baseDir || getDefaultExportDir());
    fs.mkdirSync(dir, { recursive: true });
    let rawName = String(cmd.fileName || '').trim();
    rawName = path.basename(rawName).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '');
    const ext = /\.json$/i.test(rawName) ? '.json' : '.md';
    let stem = rawName.replace(/\.(md|json)$/i, '').replace(/[\s._-]+$/g, '').slice(0, 72);
    if (!stem) stem = `codex-export-${new Date().toISOString().slice(0, 10)}`;
    const payload = Buffer.from(cmd.content, 'utf8');
    let finalName = '';
    let fullPath = '';
    let fd = -1;
    for (let seq = 1; seq <= 99; seq++) {
      const candName = seq === 1 ? `${stem}${ext}` : `${stem}-${seq}${ext}`;
      const candPath = path.join(dir, candName);
      try {
        fd = fs.openSync(candPath, 'wx');
        finalName = candName;
        fullPath = candPath;
        break;
      } catch (openErr) {
        if (openErr && openErr.code === 'EEXIST') continue;
        throw openErr;
      }
    }
    if (fd < 0) return { ok: false, error: 'export-name-conflict' };
    try {
      let off = 0;
      while (off < payload.length) {
        off += fs.writeSync(fd, payload, off, payload.length - off);
      }
    } catch (writeErr) {
      try { fs.closeSync(fd); } catch {}
      try { fs.unlinkSync(fullPath); } catch {}
      throw writeErr;
    }
    fs.closeSync(fd);
    return {
      ok: true,
      path: fullPath,
      fileName: finalName,
      dir,
      bytes,
      kind: String(cmd.kind || 'export')
    };
  } catch (err) {
    return { ok: false, error: String(err?.code || err?.message || 'write-failed').slice(0, 80) };
  }
}

function resolveSafeExportPath(rawPath, baseDir = null) {
  try {
    if (!rawPath || typeof rawPath !== 'string') return null;
    const dir = path.resolve(baseDir || getDefaultExportDir());
    if (!fs.existsSync(dir) || !fs.existsSync(rawPath)) return null;
    const realDir = fs.realpathSync(dir);
    const realTarget = fs.realpathSync(rawPath);
    const prefix = realDir.endsWith(path.sep) ? realDir : (realDir + path.sep);
    if (realTarget === realDir || realTarget.startsWith(prefix)) return realTarget;
  } catch {}
  return null;
}

function computeContextHealth(active, ctxPct, ctxWin) {
  const hist = Array.isArray(active?.turnHistory) ? active.turnHistory : [];
  const cap = ctxWin || 258400;
  const used = active?.contextUsed || 0;
  if (!hist.length) {
    return {
      status: ctxPct >= 85 ? 'critical' : ctxPct >= 75 ? 'warning' : 'healthy',
      avgGrowthPerTurn: 0,
      estTurnsLeft: null,
      peakJump: null,
      advice: `上下文平稳 · 缓存命中 ${(active?.cacheHitRate || 0).toFixed(0)}%`
    };
  }
  let startIdx = 0;
  for (let i = hist.length - 1; i >= 0; i--) {
    if (hist[i]?.compacted) { startIdx = i; break; }
  }
  const seg = hist.slice(startIdx);
  const deltas = [];
  let peakJump = null;
  for (let i = 1; i < seg.length; i++) {
    const prev = Number(seg[i - 1]?.contextAfter ?? seg[i - 1]?.tokens ?? 0);
    const cur = Number(seg[i]?.contextAfter ?? seg[i]?.tokens ?? 0);
    const d = cur - prev;
    if (d > 0) {
      deltas.push(d);
      if (d >= 12000 && (!peakJump || d > peakJump.deltaTokens)) {
        peakJump = {
          turnIndex: startIdx + i + 1,
          deltaTokens: d,
          timestamp: seg[i]?.timestamp || null
        };
      }
    }
  }
  let avgGrowth = deltas.length
    ? Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length)
    : (seg.length >= 2 && used > 0 ? Math.round(used / seg.length) : 0);
  if (avgGrowth < 0) avgGrowth = 0;
  const remainToWarn = Math.max(0, Math.round(cap * 0.85) - used);
  const estTurnsLeft = avgGrowth >= 800 ? Math.max(0, Math.floor(remainToWarn / avgGrowth)) : null;

  let status = 'healthy';
  let advice = `结构健康 · 缓存命中 ${(active?.cacheHitRate || 0).toFixed(0)}%`;
  if (ctxPct >= 85) {
    status = 'critical';
    advice = '上下文已高危，建议立即 /compact 或交接';
  } else if (peakJump && peakJump.deltaTokens >= 35000) {
    status = ctxPct >= 65 ? 'warning' : 'healthy';
    advice = `第 ${peakJump.turnIndex} 轮陡增 +${Math.round(peakJump.deltaTokens / 1000)}K${estTurnsLeft != null ? ` · 距 85% 约剩 ${estTurnsLeft} 轮` : ''}`;
  } else if (estTurnsLeft != null && estTurnsLeft <= 6) {
    status = 'warning';
    advice = `增长偏快 · 距 85% 约还可聊 ${estTurnsLeft} 轮`;
  } else if (estTurnsLeft != null) {
    advice = `结构健康 · 距 85% 约还可聊 ${estTurnsLeft} 轮`;
  }
  return { status, avgGrowthPerTurn: avgGrowth, estTurnsLeft, peakJump, advice };
}

function extractSearchSnippet(rawText, tokens) {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  const low = clean.toLowerCase();
  let firstPos = -1;
  for (const tk of tokens) {
    const idx = low.indexOf(tk);
    if (idx < 0) return null;
    if (firstPos < 0 || idx < firstPos) firstPos = idx;
  }
  const maxLen = 200;
  let start = Math.max(0, firstPos - 52);
  let end = Math.min(clean.length, start + maxLen);
  if (end - start < maxLen && start > 0) start = Math.max(0, end - maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return prefix + clean.slice(start, end).trim() + suffix;
}

let _titleIndexCache = { path: '', mtimeMs: -1, size: -1, map: new Map() };
async function readSessionTitleIndex(homeDir) {
  const idxPath = path.join(homeDir, 'session_index.jsonl');
  try {
    const st = await fsp.stat(idxPath);
    if (_titleIndexCache.path === idxPath && _titleIndexCache.mtimeMs === st.mtimeMs && _titleIndexCache.size === st.size) {
      return _titleIndexCache.map;
    }
    const map = new Map();
    const raw = await fsp.readFile(idxPath, 'utf8');
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (UUID_RE.test(row?.id || '') && typeof row?.thread_name === 'string' && row.thread_name.trim()) {
          map.set(row.id, row.thread_name.trim().slice(0, 72));
        }
      } catch {}
    }
    _titleIndexCache = { path: idxPath, mtimeMs: st.mtimeMs, size: st.size, map };
    return map;
  } catch {
    return new Map();
  }
}

function normalizeTiboReset(forecast, stats, resets, source = 'lunarwerx', nowMs = Date.now()) {
  const parseTs = v => {
    const n = Date.parse(String(v || ''));
    return Number.isFinite(n) ? n : null;
  };
  const pct = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 1000) / 10 : null);
  const lastResetAt = parseTs(forecast?.lastResetAt || stats?.lastResetAt || resets?.[0]?.at || resets?.[0]?.announced_at);
  const hoursSinceLastReset = Number.isFinite(Number(stats?.hoursSinceLastReset))
    ? Math.round(Number(stats.hoursSinceLastReset) * 10) / 10
    : (lastResetAt ? Math.max(0, Math.round(((nowMs - lastResetAt) / 3600000) * 10) / 10) : null);
  const prob24h = pct(forecast?.next24Hours?.probability);
  const prob24hLow = pct(forecast?.next24Hours?.low);
  const prob24hHigh = pct(forecast?.next24Hours?.high);
  const prob6h = pct(forecast?.nearTerm?.probability);
  const recentMeanDays = Number.isFinite(Number(stats?.gaps?.recentMeanDays)) ? Math.round(Number(stats.gaps.recentMeanDays) * 10) / 10 : null;
  const recentMedianDays = Number.isFinite(Number(stats?.gaps?.recentMedianDays)) ? Math.round(Number(stats.gaps.recentMedianDays) * 10) / 10 : null;
  const meanDays = Number.isFinite(Number(stats?.gaps?.meanDays)) ? Math.round(Number(stats.gaps.meanDays) * 10) / 10 : null;
  const totalResets = Number.isFinite(Number(stats?.totalResets)) ? Number(stats.totalResets) : null;
  const resetsLast30Days = Number.isFinite(Number(stats?.resetsLast30Days)) ? Number(stats.resetsLast30Days) : null;
  const bankedCount = Number.isFinite(Number(stats?.banked?.count)) ? Number(stats.banked.count) : null;
  const bankedLastAt = parseTs(stats?.banked?.lastAt);
  const cm24 = forecast?.liveAccuracy?.currentModel?.twentyFourHours || forecast?.liveAccuracy?.twentyFourHours || null;
  const acc = forecast?.accuracy || null;
  const modelAccuracy = (cm24 || acc) ? {
    version: String(forecast?.liveAccuracy?.currentModel?.version || forecast?.comparisons?.modelVersion || '').slice(0, 40),
    observed24hPct: pct(cm24?.observedRate ?? acc?.observedRate),
    forecast24hPct: pct(cm24?.meanForecast ?? acc?.meanForecast),
    bandHits: Number.isFinite(Number(acc?.bandHits)) ? Number(acc.bandHits) : null,
    bandCounted: Number.isFinite(Number(acc?.bandCounted)) ? Number(acc.bandCounted) : null
  } : null;

  const p24 = prob24h ?? 0;
  let level = 'low';
  let levelLabel = '偏低';
  if (p24 >= 55) { level = 'hot'; levelLabel = '高热'; }
  else if (p24 >= 35) { level = 'warm'; levelLabel = '升温'; }
  else if (p24 >= 15) { level = 'watch'; levelLabel = '观望'; }

  const daysSince = hoursSinceLastReset != null ? Math.round((hoursSinceLastReset / 24) * 10) / 10 : null;
  let summaryZh = '统计模型推算（非固定排期）';
  if (daysSince != null && recentMeanDays != null) {
    if (level === 'hot') summaryZh = `已等待 ${daysSince} 天（超过近均 ${recentMeanDays} 天），进入高热触发窗口`;
    else if (level === 'warm') summaryZh = `已等待 ${daysSince} 天（逼近近均 ${recentMeanDays} 天），留意 @thsottiaux 动态`;
    else if (level === 'watch') summaryZh = `距上次全员重置 ${daysSince} 天（近均 ${recentMeanDays} 天），存在触发可能`;
    else summaryZh = `距上次全员重置仅 ${daysSince} 天（近均 ${recentMeanDays} 天），暂未到高频窗口`;
  } else if (daysSince != null) {
    summaryZh = `距上次 @thsottiaux 官宣全员重置已 ${daysSince} 天`;
  }

  const recent = (Array.isArray(resets) ? resets : []).slice(0, 6).map(it => {
    const at = parseTs(it?.at || it?.announced_at);
    const rawTxt = String(it?.announcement?.text || it?.display_text || it?.text || '').replace(/https?:\/\/t\.co\/\S+/g, '').replace(/\s+/g, ' ').trim();
    const url = String(it?.announcement?.url || it?.tweet_url || '');
    return {
      at,
      gapDays: Number.isFinite(Number(it?.gapDays)) ? Math.round(Number(it.gapDays) * 10) / 10 : null,
      text: rawTxt.slice(0, 110) || 'Global Codex usage limits reset',
      url: /^https:\/\/(x|twitter)\.com\//i.test(url) ? url : ''
    };
  }).filter(x => x.at);

  if (!lastResetAt && prob24h == null && !recent.length) return null;
  return {
    ok: true,
    source,
    fetchedAt: nowMs,
    lastResetAt,
    hoursSinceLastReset,
    daysSince,
    prob24h,
    prob24hLow,
    prob24hHigh,
    prob6h,
    level,
    levelLabel,
    summaryZh,
    totalResets,
    resetsLast30Days,
    bankedCount,
    bankedLastAt,
    recentMeanDays,
    recentMedianDays,
    meanDays,
    modelAccuracy,
    recent
  };
}

async function fetchTiboResetForecast({ signal = null, isCancelled = null } = {}) {
  const aborted = () => Boolean(signal?.aborted || isCancelled?.());
  const getJson = async url => {
    if (aborted()) throw new Error('aborted');
    const tSig = AbortSignal.timeout(4500);
    const sig = signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, tSig]) : tSig;
    const r = await fetch(url, { signal: sig, headers: { 'User-Agent': 'CodexPulse/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  if (aborted()) return null;
  try {
    const [forecast, stats, resetsRes] = await Promise.all([
      getJson('https://codex.lunarwerx.com/api/v1/forecast'),
      getJson('https://codex.lunarwerx.com/api/v1/stats').catch(() => null),
      getJson('https://codex.lunarwerx.com/api/v1/resets?limit=6').catch(() => null)
    ]);
    if (aborted()) return null;
    const norm = normalizeTiboReset(forecast, stats, resetsRes?.resets || [], 'lunarwerx');
    if (norm) return norm;
  } catch {}
  if (aborted()) return null;
  try {
    const fb = await getJson('https://codex-resets.com/api/resets');
    if (aborted()) return null;
    const norm = normalizeTiboReset(null, null, fb?.events || [], 'codex-resets');
    if (norm) return norm;
  } catch {}
  return null;
}

class CodexDataEngine extends EventEmitter {
  constructor(home = codexHome(), opts = {}) {
    super();
    this.home = path.resolve(home);
    const isDefaultHome = this.home.toLowerCase() === codexHome().toLowerCase();
    this.cachePath = opts.cachePath === false ? null : (typeof opts.cachePath === 'string' ? opts.cachePath : (isDefaultHome ? defaultSessionCachePath() : null));
    this._cacheLoaded = false;
    this._cacheMap = new Map();
    this._cacheSaveTimer = null;
    this._cacheDirty = false;
    this._cacheDirtySince = 0;
    this._cacheWriting = false;
    this.cacheHits = 0;
    this.roots = [path.join(this.home, 'sessions'), path.join(this.home, 'archived_sessions')];
    this.parsers = new Map();
    this.titleIndex = new Map();
    this.ipc = new CodexIpcWatcher();
    this.officialQuota = null;
    this.tiboReset = null;
    this.selectedThreadId = null;
    this.uiThreadId = null;
    this.uiIsNewChat = false;
    this.uiThreadAt = 0;
    this.lockedThreadId = null;
    this.gitCache = new Map();
    this.gitInFlight = new Map();
    this.gitDiffCache = new Map();
    this.gitDiffInFlight = new Map();
    this.scope = 'current';
    this.passiveQuotaOnly = false;
    this.communityForecastEnabled = opts.communityForecastEnabled === true;
    this._quotaReader = typeof opts.quotaReader === 'function' ? opts.quotaReader
      : () => queryOfficialQuota(15000, this);
    this._quotaInFlight = null;
    this.quotaError = null;
    this._autoFetchQuota = opts.fetchQuota !== false;
    this._started = false;
    this._watchEnabled = false;
    this._tiboGen = 0;
    this._tiboAbort = null;
    this._lastPassiveQuotaAt = 0;
    this._wasActiveTurn = false;
    this.watchers = [];
    this.scanTimer = null;
    this.quotaTimer = null;
    this.tiboTimer = null;
    this.debounce = null;
    this._scanPromise = null;
    this._scanQueued = false;
    this._scanGen = 0;
    this._pendingByTid = new Map();
    this._pendingUnknownFiles = new Set();
    this._pendingScanGen = 0;
    this.stopped = false;
  }

  _clearProgressivePending() {
    this._pendingByTid.clear();
    this._pendingUnknownFiles.clear();
    this._pendingScanGen = 0;
  }

  _hasProgressivePending() {
    return this._pendingUnknownFiles.size > 0 || this._pendingByTid.size > 0;
  }

  _inferFileThreadHint(filePath) {
    const existing = this.parsers.get(filePath);
    if (existing?.threadId && UUID_RE.test(existing.threadId)) return existing.threadId.toLowerCase();
    const cached = this._cacheMap.get(filePath);
    if (cached?.threadId && UUID_RE.test(cached.threadId)) return cached.threadId.toLowerCase();
    const base = path.basename(String(filePath || ''), '.jsonl');
    const m = ROLLOUT_FILENAME_UUID_RE.exec(base);
    return m ? m[1].toLowerCase() : null;
  }

  setScope(scope) {
    if ((scope === 'current' || scope === 'all') && this.scope !== scope) {
      this.scope = scope;
      this.emit('update', this.snapshot());
    }
  }

  setLockedThread(threadId) {
    this.lockedThreadId = (typeof threadId === 'string' && UUID_RE.test(threadId)) ? threadId : null;
    if (this.lockedThreadId) {
      this.uiThreadId = null;
      this.uiIsNewChat = false;
    }
    this.emit('update', this.snapshot());
  }

  setUiThread(threadId, isNewChat = false, { releaseLock = true } = {}) {
    const tid = (typeof threadId === 'string' && UUID_RE.test(threadId)) ? threadId : null;
    if (releaseLock) this.lockedThreadId = null;
    this.uiIsNewChat = Boolean(isNewChat && !tid);
    this.uiThreadId = tid;
    this.uiThreadAt = Date.now();
    this.selectedThreadId = tid;
    let hasParser = false;
    if (tid) {
      for (const p of this.parsers.values()) {
        if (p.threadId === tid) { hasParser = true; break; }
      }
    }
    return { threadId: tid, isNewChat: this.uiIsNewChat, hasParser };
  }

  setPassiveQuotaOnly(enabled) {
    this.passiveQuotaOnly = Boolean(enabled);
  }

  _syncTiboPolling(fetchNow = false) {
    if (!this.communityForecastEnabled || this.stopped || !this._autoFetchQuota) {
      if (this.tiboTimer) { clearInterval(this.tiboTimer); this.tiboTimer = null; }
      return;
    }
    if (this._watchEnabled && !this.tiboTimer) {
      this.tiboTimer = setInterval(() => { void this.refreshTiboReset(); }, 10 * 60 * 1000);
    }
    if (fetchNow) void this.refreshTiboReset();
  }

  setCommunityForecastEnabled(enabled) {
    const next = Boolean(enabled);
    const changed = this.communityForecastEnabled !== next;
    this.communityForecastEnabled = next;
    if (!next) {
      this._tiboGen += 1;
      try { this._tiboAbort?.abort(); } catch {}
      this._tiboAbort = null;
      if (this.tiboTimer) { clearInterval(this.tiboTimer); this.tiboTimer = null; }
      if (this.tiboReset !== null) {
        this.tiboReset = null;
        if (!this.stopped) this.emit('update', this.snapshot());
      }
      return;
    }
    if (changed && this._started && !this.stopped) {
      this._syncTiboPolling(true);
    }
  }

  async start({ watch = true, fetchQuota = true, progressive = false } = {}) {
    this._watchEnabled = Boolean(watch);
    this._autoFetchQuota = Boolean(fetchQuota);
    await this.scan(true, progressive);
    if (this.stopped) return;
    this._started = true;
    if (this._autoFetchQuota) {
      if (!this.passiveQuotaOnly) void this.refreshQuota();
      if (watch && !this.quotaTimer) {
        this.quotaTimer = setInterval(() => {
          if (this._autoFetchQuota && !this.passiveQuotaOnly && !this.stopped) void this.refreshQuota();
        }, 5 * 60 * 1000);
      }
      if (this.communityForecastEnabled) this._syncTiboPolling(true);
    }
    if (!watch || this.stopped) return;
    this.ipc.on('thread', tid => {
      if (this.uiThreadId || this.uiIsNewChat) return;
      if (tid && tid !== this.selectedThreadId) {
        this.selectedThreadId = tid;
        this.emit('update', this.snapshot());
      }
    });
    this.ipc.start();
    for (const root of this.roots) {
      try {
        if (!fs.existsSync(root)) continue;
        const w = fs.watch(root, { recursive: true }, (_, name) => {
          if (name && !String(name).endsWith('.jsonl')) return;
          clearTimeout(this.debounce);
          this.debounce = setTimeout(() => { void this.scan(false); }, 260);
        });
        w.on('error', () => {});
        this.watchers.push(w);
      } catch {}
    }
    this.scanTimer = setInterval(() => { void this.scan(false); }, 6000);
  }

  stop() {
    this.stopped = true;
    this._scanGen += 1;
    this._clearProgressivePending();
    this._tiboGen += 1;
    try { this._tiboAbort?.abort(); } catch {}
    this._tiboAbort = null;
    clearTimeout(this.debounce);
    this.debounce = null;
    if (this._cacheSaveTimer) {
      clearTimeout(this._cacheSaveTimer);
      this._cacheSaveTimer = null;
    }
    if (this._cacheDirty) {
      this.saveDiskCacheSync();
    }
    if (this.scanTimer) { clearInterval(this.scanTimer); this.scanTimer = null; }
    if (this.quotaTimer) { clearInterval(this.quotaTimer); this.quotaTimer = null; }
    if (this.tiboTimer) { clearInterval(this.tiboTimer); this.tiboTimer = null; }
    this.ipc.stop();
    for (const w of this.watchers) { try { w.close(); } catch {} }
    this.watchers = [];
  }

  refreshQuota() {
    if (this.stopped) return Promise.resolve(null);
    if (!this._quotaInFlight) {
      this._quotaInFlight = this._refreshQuotaOnce().finally(() => { this._quotaInFlight = null; });
    }
    return this._quotaInFlight;
  }

  async _refreshQuotaOnce() {
    let quota = null;
    let failure = 'unavailable';
    try {
      const q = await this._quotaReader();
      if (Array.isArray(q?.windows) && q.windows.length) quota = q;
    } catch (error) {
      // spawn can throw synchronously, before a ChildProcess exists.
      if (quotaAccessDenied(error)) failure = 'denied';
    }
    if (this.stopped) return null;
    if (quota) this.officialQuota = quota;
    this.quotaError = quota ? null : failure;
    this.emit('update', this.snapshot());
    return quota;
  }

  async refreshTiboReset({ force = false } = {}) {
    if (this.stopped || (!this.communityForecastEnabled && !force)) return null;
    const gen = ++this._tiboGen;
    try { this._tiboAbort?.abort(); } catch {}
    const ac = new AbortController();
    this._tiboAbort = ac;
    const isCancelled = () => this.stopped || gen !== this._tiboGen || (!force && !this.communityForecastEnabled);
    try {
      const t = await fetchTiboResetForecast({ signal: ac.signal, isCancelled });
      if (!isCancelled() && t && t.ok) {
        this.tiboReset = t;
        this.emit('update', this.snapshot());
        return t;
      }
      return null;
    } finally {
      if (this._tiboAbort === ac) this._tiboAbort = null;
    }
  }

  loadDiskCacheOnce() {
    if (this._cacheLoaded) return;
    this._cacheLoaded = true;
    if (!this.cachePath) return;
    try {
      let target = this.cachePath;
      if (!fs.existsSync(target) && target.endsWith('.gz')) {
        const legacy = target.slice(0, -3);
        if (fs.existsSync(legacy)) {
          target = legacy;
          this._cacheDirty = true; // migrate legacy plain JSON to gzip on next save
        }
      }
      if (!fs.existsSync(target)) return;
      const buf = fs.readFileSync(target);
      const text = (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b)
        ? zlib.gunzipSync(buf).toString('utf8')
        : buf.toString('utf8');
      const raw = JSON.parse(text);
      if (!raw || raw.version !== SESSION_CACHE_VERSION || !raw.files || typeof raw.files !== 'object') return;
      for (const [k, v] of Object.entries(raw.files)) {
        if (v && typeof v === 'object') this._cacheMap.set(k, v);
      }
    } catch {}
  }

  getOrCreateParser(filePath) {
    let parser = this.parsers.get(filePath);
    if (parser) return parser;
    parser = new SessionFileParser(filePath);
    const cached = this._cacheMap.get(filePath);
    // Recover detailed labels once for recent logs without rescanning the entire archive.
    const needsLabels = cached?.updatedAt > Date.now() - 86400000 &&
      Array.isArray(cached.toolHistory) && cached.toolHistory.some(t => !t?.label);
    if (cached && !needsLabels) {
      let ok = false;
      try { ok = parser.hydrateCache(cached); } catch { ok = false; }
      if (ok) {
        parser.checkGrillHeader = !parser.isSubagent && !parser.grillTitle && grillStart.test(this.titleIndex.get(parser.threadId) || parser.title || '');
        this.cacheHits++;
      } else {
        this._cacheMap.delete(filePath);
        parser.reset();
      }
    }
    this.parsers.set(filePath, parser);
    return parser;
  }

  buildDiskCachePayload() {
    const filesObj = {};
    for (const [f, parser] of this.parsers.entries()) {
      const rec = parser.toCache();
      if (rec) filesObj[f] = rec;
    }
    return JSON.stringify({ version: SESSION_CACHE_VERSION, savedAt: Date.now(), files: filesObj });
  }

  cleanupLegacyPlainCache() {
    if (!this.cachePath || !this.cachePath.endsWith('.gz')) return;
    const legacy = this.cachePath.slice(0, -3);
    try { if (fs.existsSync(legacy)) fs.unlinkSync(legacy); } catch {}
  }

  saveDiskCacheSync() {
    if (!this.cachePath) return false;
    try {
      const jsonStr = this.buildDiskCachePayload();
      const outBuf = this.cachePath.endsWith('.gz')
        ? zlib.gzipSync(Buffer.from(jsonStr, 'utf8'), { level: 1 })
        : Buffer.from(jsonStr, 'utf8');
      fs.mkdirSync(path.dirname(this.cachePath), { recursive: true });
      const tmpPath = `${this.cachePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, outBuf);
      fs.renameSync(tmpPath, this.cachePath);
      this._cacheDirty = false;
      this._cacheDirtySince = 0;
      this.cleanupLegacyPlainCache();
      return true;
    } catch {
      return false;
    }
  }

  async saveDiskCacheAsync() {
    if (!this.cachePath || this._cacheWriting) return false;
    this._cacheWriting = true;
    try {
      const jsonStr = this.buildDiskCachePayload();
      const rawBuf = Buffer.from(jsonStr, 'utf8');
      const outBuf = this.cachePath.endsWith('.gz')
        ? await gzipAsync(rawBuf, { level: 1 })
        : rawBuf;
      await fsp.mkdir(path.dirname(this.cachePath), { recursive: true });
      const tmpPath = `${this.cachePath}.${process.pid}.${Date.now()}.tmp`;
      await fsp.writeFile(tmpPath, outBuf);
      await fsp.rename(tmpPath, this.cachePath);
      this._cacheDirty = false;
      this._cacheDirtySince = 0;
      this.cleanupLegacyPlainCache();
      return true;
    } catch {
      return false;
    } finally {
      this._cacheWriting = false;
      if (this._cacheDirty && !this.stopped && !this._cacheSaveTimer) {
        this.scheduleDiskCacheSave();
      }
    }
  }

  scheduleDiskCacheSave() {
    if (!this.cachePath || this.stopped) return;
    const now = Date.now();
    this._cacheDirty = true;
    if (!this._cacheDirtySince) this._cacheDirtySince = now;
    const age = now - this._cacheDirtySince;
    // Low-wear SSD policy: 25s quiet debounce, capped at 60s max delay during continuous streaming
    const delay = age >= 60000 ? 500 : Math.min(25000, Math.max(1000, 60000 - age));
    clearTimeout(this._cacheSaveTimer);
    this._cacheSaveTimer = setTimeout(() => {
      this._cacheSaveTimer = null;
      if (!this.stopped) void this.saveDiskCacheAsync();
    }, delay);
  }

  async scan(initial = false, progressive = false) {
    if (this.stopped) return;
    if (this._scanPromise) {
      this._scanQueued = true;
      return this._scanPromise;
    }
    const run = async () => {
      try {
        await this._scanOnce(initial, progressive);
        while (this._scanQueued && !this.stopped) {
          this._scanQueued = false;
          await this._scanOnce(false, false);
        }
      } catch {
        // Isolate scan errors so background watchers/timers never crash the daemon
      } finally {
        this._scanPromise = null;
      }
    };
    this._scanPromise = run();
    return this._scanPromise;
  }

  async _scanOnce(initial = false, progressive = false) {
    this.loadDiskCacheOnce();
    const myGen = ++this._scanGen;
    this._clearProgressivePending();
    const files = await discoverJsonl(this.roots);
    if (this.stopped || myGen !== this._scanGen) return;
    this.titleIndex = await readSessionTitleIndex(this.home);
    if (this.stopped || myGen !== this._scanGen) return;
    const seen = new Set(files);
    let removedAny = false;
    for (const f of this.parsers.keys()) {
      if (!seen.has(f)) {
        this.parsers.delete(f);
        removedAny = true;
      }
    }
    for (const f of this._cacheMap.keys()) {
      if (!seen.has(f)) this._cacheMap.delete(f);
    }

    if (initial && progressive && files.length > 4) {
      const withMtime = await Promise.all(files.map(async f => {
        try { const st = await fsp.stat(f); return { f, m: st.mtimeMs }; }
        catch { return { f, m: 0 }; }
      }));
      if (this.stopped || myGen !== this._scanGen) return;
      withMtime.sort((a, b) => (b.m - a.m) || a.f.localeCompare(b.f));
      const hotQueue = withMtime.slice(0, 3).map(x => x.f);
      const hotQueued = new Set(hotQueue);
      const restSet = new Set(withMtime.slice(3).map(x => x.f));
      const restByHintTid = new Map();
      const restByParentHint = new Map();
      const fileHintMap = new Map();
      const pendingByTid = new Map();
      const pendingUnknown = new Set();
      const addMapSet = (map, key, val) => {
        let s = map.get(key);
        if (!s) { s = new Set(); map.set(key, s); }
        s.add(val);
      };
      for (const item of withMtime) {
        const f = item.f;
        const hint = this._inferFileThreadHint(f);
        if (hint) {
          fileHintMap.set(f, hint);
          addMapSet(pendingByTid, hint, f);
          if (restSet.has(f)) addMapSet(restByHintTid, hint, f);
        } else {
          pendingUnknown.add(f);
        }
        if (restSet.has(f)) {
          const cachedParent = this._cacheMap.get(f)?.parentThreadId;
          if (cachedParent && UUID_RE.test(cachedParent)) {
            addMapSet(restByParentHint, cachedParent.toLowerCase(), f);
          }
        }
      }
      const markPendingFileDone = (f, hintTid, actualTid = null) => {
        if (myGen !== this._scanGen) return;
        this._pendingUnknownFiles.delete(f);
        for (const lid of [hintTid, actualTid ? actualTid.toLowerCase() : null]) {
          if (!lid) continue;
          const set = this._pendingByTid.get(lid);
          if (set) {
            set.delete(f);
            if (set.size === 0) this._pendingByTid.delete(lid);
          }
        }
      };
      this._pendingByTid = pendingByTid;
      this._pendingUnknownFiles = pendingUnknown;
      this._pendingScanGen = myGen;

      const pullRestFile = f => {
        if (!restSet.delete(f)) return;
        const h = fileHintMap.get(f);
        if (h) {
          const rs = restByHintTid.get(h);
          if (rs) {
            rs.delete(f);
            if (rs.size === 0) restByHintTid.delete(h);
          }
        }
        const cp = this._cacheMap.get(f)?.parentThreadId;
        if (cp && UUID_RE.test(cp)) {
          const ps = restByParentHint.get(cp.toLowerCase());
          if (ps) {
            ps.delete(f);
            if (ps.size === 0) restByParentHint.delete(cp.toLowerCase());
          }
        }
        if (!hotQueued.has(f)) {
          hotQueued.add(f);
          hotQueue.push(f);
        }
      };
      const pullSiblingsForId = rawId => {
        if (!rawId || !UUID_RE.test(rawId)) return;
        const lid = rawId.toLowerCase();
        const sibs = restByHintTid.get(lid);
        if (sibs) {
          for (const sf of [...sibs]) pullRestFile(sf);
        }
        const kids = restByParentHint.get(lid);
        if (kids) {
          for (const kf of [...kids]) pullRestFile(kf);
        }
      };

      let hotDirty = false;
      let phase2Launched = false;
      try {
        while (hotQueue.length) {
          if (this.stopped || myGen !== this._scanGen) return;
          const f = hotQueue.shift();
          const hintBefore = fileHintMap.get(f) || this._inferFileThreadHint(f);
          const parser = this.getOrCreateParser(f);
          if (await parser.refresh()) hotDirty = true;
          if (this.stopped || myGen !== this._scanGen) return;
          markPendingFileDone(f, hintBefore, parser.threadId);
          if (parser.threadId) pullSiblingsForId(parser.threadId);
          if (parser.parentThreadId) pullSiblingsForId(parser.parentThreadId);
          if (hintBefore && (!parser.threadId || hintBefore !== parser.threadId.toLowerCase())) {
            pullSiblingsForId(hintBefore);
          }
        }

        // Group remaining files so same-thread hinted segments are parsed adjacently in Phase 2.
        const rest = [];
        const restAdded = new Set();
        for (const f of restSet) {
          if (restAdded.has(f)) continue;
          const h = fileHintMap.get(f);
          if (h && restByHintTid.has(h)) {
            for (const sf of restByHintTid.get(h)) {
              if (restSet.has(sf) && !restAdded.has(sf)) { restAdded.add(sf); rest.push(sf); }
            }
          } else {
            restAdded.add(f);
            rest.push(f);
          }
        }

        if (!this.ipc.selectedThreadId && !this.uiThreadId && !this.uiIsNewChat) {
          const routeTid = await readLatestDesktopRouteThread();
          if (routeTid) this.selectedThreadId = routeTid;
        }
        if (!this.stopped && myGen === this._scanGen) {
          try { this.emit('update', this.snapshot()); } catch {}
        }

        const hadPendingBeforePhase2 = this._hasProgressivePending();
        if (!rest.length) {
          if (myGen === this._scanGen) this._clearProgressivePending();
          if (hotDirty) this.scheduleDiskCacheSave();
          return;
        }

        phase2Launched = true;
        void (async () => {
          try {
            let changed = false;
            let parsedAny = hotDirty;
            for (let i = 0; i < rest.length; i++) {
              if (this.stopped || myGen !== this._scanGen) return;
              const f = rest[i];
              const h = fileHintMap.get(f) || null;
              if (!fs.existsSync(f)) {
                markPendingFileDone(f, h);
                continue;
              }
              const hadCache = this._cacheMap.has(f);
              const parser = this.getOrCreateParser(f);
              const refreshed = await parser.refresh();
              if (this.stopped || myGen !== this._scanGen) {
                if (!fs.existsSync(f)) this.parsers.delete(f);
                return;
              }
              markPendingFileDone(f, h, parser.threadId);
              if (refreshed || hadCache) changed = true;
              if (refreshed) parsedAny = true;
              if ((i + 1) % 12 === 0) {
                await new Promise(r => setImmediate(r));
              }
            }
            if (this.stopped || myGen !== this._scanGen) return;
            this._clearProgressivePending();
            if (parsedAny) this.scheduleDiskCacheSave();
            if ((changed || hadPendingBeforePhase2) && !this.stopped && myGen === this._scanGen) {
              try { this.emit('update', this.snapshot()); } catch {}
            }
          } catch {}
          finally {
            if (myGen === this._scanGen) this._clearProgressivePending();
          }
        })();
      } finally {
        if (myGen === this._scanGen && (this.stopped || !phase2Launched)) {
          this._clearProgressivePending();
        }
      }
      return;
    }

    let anyChanged = initial || removedAny;
    let parsedAny = false;
    for (const f of files) {
      if (this.stopped || myGen !== this._scanGen) return;
      const parser = this.getOrCreateParser(f);
      if (await parser.refresh()) { anyChanged = true; parsedAny = true; }
    }
    if (this.stopped || myGen !== this._scanGen) return;
    if (parsedAny || removedAny) this.scheduleDiskCacheSave();
    if (anyChanged && !this.stopped) {
      try {
        const snap = this.snapshot();
        const curBusy = Boolean(snap.session?.activeTurn);
        if (this._autoFetchQuota && this._wasActiveTurn && !curBusy && this.passiveQuotaOnly && (Date.now() - this._lastPassiveQuotaAt >= 15000)) {
          this._lastPassiveQuotaAt = Date.now();
          void this.refreshQuota();
        }
        this._wasActiveTurn = curBusy;
        this.emit('update', snap);
      } catch {}
    }
    if (!this.ipc.selectedThreadId && !this.uiThreadId && !this.uiIsNewChat) {
      const routeTid = await readLatestDesktopRouteThread();
      if (routeTid && routeTid !== this.selectedThreadId) {
        this.selectedThreadId = routeTid;
        if (!this.stopped) {
          try { this.emit('update', this.snapshot()); } catch {}
        }
      }
    }
  }

  snapshot(override = null) {
    const allParsers = [...this.parsers.values()];
    allParsers.sort((a, b) => (b.updatedAt || b.mtimeMs) - (a.updatedAt || a.mtimeMs));
    const nowMs = Date.now();
    // No new log entry is guaranteed after task_complete. Expire the transient
    // phase when reading snapshots, leaving history and sidebar status intact.
    const phaseOf = p => {
      if (!p) return 'idle';
      if (p.activePhase === 'completed') {
        return (p.completedAt > 0 && nowMs - p.completedAt < 6000) ? 'completed' : 'idle';
      }
      if (!p.activeTurn && p.lastExecKind === 'completed' && p.completedAt > 0 && nowMs - p.completedAt >= -1000 && nowMs - p.completedAt < 6000) {
        return 'completed';
      }
      return p.activePhase || 'idle';
    };
    const isWaitingEffective = p => {
      if (!p || !p.waitingForInput) return false;
      const lastActAt = p.lastExecEventAt || p.updatedAt || p.mtimeMs || 0;
      return !(lastActAt > 0 && (nowMs - lastActAt > 60 * 60 * 1000));
    };
    const computeSessionStatus = p => {
      if (!p) return 'idle';
      const lastActAt = p.lastExecEventAt || p.updatedAt || p.mtimeMs || 0;
      const staleRun = lastActAt > 0 && (nowMs - lastActAt > 20 * 60 * 1000);
      if (isWaitingEffective(p)) return 'waiting';
      if (p.activeTurn && !staleRun && ['thinking', 'tool', 'generating'].includes(p.activePhase)) return 'running';
      // Only an explicit current-turn failure is 'error'; tool retries/non-zero exits never mark a turn failed.
      if (p.turnFailed) return 'error';
      // Non-error interruption / manual stop is 'stopped', never 'error'.
      if (p.turnStopped) return 'stopped';
      if (p.completedAt && nowMs - p.completedAt < 600000) return 'completed';
      return 'idle';
    };
    const statusUpdatedAtOf = (st, p) => {
      if (!p) return 0;
      if (st === 'error') return p.failedAt || p.lastExecEventAt || 0;
      if (st === 'stopped') return p.stoppedAt || p.lastExecEventAt || 0;
      if (st === 'completed') return p.completedAt || p.lastExecEventAt || 0;
      if (st === 'running' || st === 'waiting') return p.lastExecEventAt || p.turnStartAt || 0;
      return p.completedAt || p.lastExecEventAt || 0;
    };
    const turnKindOf = t => {
      if (!t) return 'none';
      if (t.terminalKind) return t.terminalKind;
      if (t.waitingForInput) return 'waiting';
      if (['thinking', 'tool', 'generating'].includes(t.activePhase)) return 'running';
      return 'none';
    };
    const compareTurnCandidates = (a, b) => {
      if (a.lastExecAt !== b.lastExecAt) return a.lastExecAt - b.lastExecAt;
      const aRank = SAME_TS_EXEC_RANK[turnKindOf(a)] || 0;
      const bRank = SAME_TS_EXEC_RANK[turnKindOf(b)] || 0;
      if (aRank !== bRank) return aRank - bRank;
      if (a.startedAt !== b.startedAt) return a.startedAt - b.startedAt;
      const aSeq = Number(a.turnSeq || 0);
      const bSeq = Number(b.turnSeq || 0);
      if (aSeq !== bSeq) return aSeq - bSeq;
      const aOrd = Number(a.order || 0);
      const bOrd = Number(b.order || 0);
      if (aOrd !== bOrd) return aOrd - bOrd;
      return String(a.canonicalId || '').localeCompare(String(b.canonicalId || ''));
    };
    const resolveGroupExecState = (parsers, fallbackPrimary) => {
      const mergedTurns = new Map();
      for (const p of parsers) {
        const pBase = path.basename(String(p.filename || ''));
        if (p.turns instanceof Map && p.turns.size > 0) {
          for (const rawRec of p.turns.values()) {
            const isLatestInParser = rawRec.key === p.latestTurnKey;
            const effCompletedAt = (isLatestInParser && rawRec.terminalKind === 'completed')
              ? (p.completedAt || 0)
              : (rawRec.completedAt || 0);
            const effActivePhase = (isLatestInParser && !rawRec.terminalKind && p.activeTurn)
              ? (p.activePhase || rawRec.activePhase || 'idle')
              : (rawRec.activePhase || 'idle');
            const effWaiting = (isLatestInParser && !rawRec.terminalKind && p.activeTurn)
              ? Boolean(p.waitingForInput)
              : Boolean(rawRec.waitingForInput);
            const cand = {
              canonicalId: rawRec.turnId ? `id:${rawRec.turnId}` : `anon:${pBase}:${rawRec.key}`,
              rawKey: rawRec.key,
              turnId: rawRec.turnId || '',
              turnSeq: rawRec.turnSeq ?? null,
              startedAt: Number(rawRec.startedAt || 0),
              firstExecAt: Number(rawRec.firstExecAt || 0),
              lastExecAt: Number(rawRec.lastExecAt || 0),
              terminalKind: rawRec.terminalKind || '',
              terminalAt: Number(rawRec.terminalAt || 0),
              completedAt: Number(effCompletedAt || 0),
              stoppedAt: Number(rawRec.stoppedAt || 0),
              failedAt: Number(rawRec.failedAt || 0),
              failureDetail: rawRec.terminalKind === 'error' && rawRec.failureDetail ? { ...rawRec.failureDetail } : null,
              activePhase: effActivePhase,
              waitingForInput: effWaiting,
              lastToolName: rawRec.lastToolName || null,
              lastToolKind: rawRec.lastToolKind || null,
              order: Number(rawRec.order || 0),
              sourceParser: p,
              singleParser: p,
              sourceBase: pBase
            };
            const prev = mergedTurns.get(cand.canonicalId);
            if (!prev) {
              mergedTurns.set(cand.canonicalId, cand);
            } else {
              prev.singleParser = prev.singleParser === p ? p : null;
              const prevLastExecAt = prev.lastExecAt;
              const prevOrder = prev.order;
              if (cand.startedAt > 0) {
                prev.startedAt = prev.startedAt > 0 ? Math.min(prev.startedAt, cand.startedAt) : cand.startedAt;
              }
              if (cand.firstExecAt > 0) {
                prev.firstExecAt = prev.firstExecAt > 0 ? Math.min(prev.firstExecAt, cand.firstExecAt) : cand.firstExecAt;
              }
              if ((cand.turnSeq || 0) > (prev.turnSeq || 0)) prev.turnSeq = cand.turnSeq;
              if (cand.terminalKind && !prev.terminalKind) {
                prev.terminalKind = cand.terminalKind;
                prev.terminalAt = cand.terminalAt;
                prev.completedAt = cand.completedAt;
                prev.stoppedAt = cand.stoppedAt;
                prev.failedAt = cand.failedAt;
                prev.failureDetail = cand.failureDetail;
                prev.activePhase = cand.activePhase;
                prev.waitingForInput = false;
                prev.lastToolName = cand.lastToolName;
                prev.lastToolKind = cand.lastToolKind;
                prev.sourceParser = p;
                prev.sourceBase = pBase;
              } else if (cand.terminalKind && prev.terminalKind) {
                const pickCand = (cand.terminalAt !== prev.terminalAt)
                  ? cand.terminalAt > prev.terminalAt
                  : ((SAME_TS_EXEC_RANK[cand.terminalKind] || 0) !== (SAME_TS_EXEC_RANK[prev.terminalKind] || 0)
                      ? (SAME_TS_EXEC_RANK[cand.terminalKind] || 0) > (SAME_TS_EXEC_RANK[prev.terminalKind] || 0)
                      : cand.sourceBase.localeCompare(prev.sourceBase) > 0);
                if (pickCand) {
                  prev.terminalKind = cand.terminalKind;
                  prev.terminalAt = cand.terminalAt;
                  prev.completedAt = cand.completedAt;
                  prev.stoppedAt = cand.stoppedAt;
                  prev.failedAt = cand.failedAt;
                  prev.failureDetail = cand.failureDetail;
                  prev.activePhase = cand.activePhase;
                  prev.waitingForInput = false;
                  prev.lastToolName = cand.lastToolName;
                  prev.lastToolKind = cand.lastToolKind;
                  prev.sourceParser = p;
                  prev.sourceBase = pBase;
                }
              } else if (!cand.terminalKind && !prev.terminalKind) {
                const pickCand = (cand.lastExecAt !== prevLastExecAt)
                  ? cand.lastExecAt > prevLastExecAt
                  : ((SAME_TS_EXEC_RANK[turnKindOf(cand)] || 0) !== (SAME_TS_EXEC_RANK[turnKindOf(prev)] || 0)
                      ? (SAME_TS_EXEC_RANK[turnKindOf(cand)] || 0) > (SAME_TS_EXEC_RANK[turnKindOf(prev)] || 0)
                      : (cand.order !== prevOrder
                          ? cand.order > prevOrder
                          : cand.sourceBase.localeCompare(prev.sourceBase) > 0));
                if (pickCand) {
                  if (cand.activePhase && cand.activePhase !== 'idle') prev.activePhase = cand.activePhase;
                  else if (!prev.activePhase) prev.activePhase = 'idle';
                  prev.waitingForInput = cand.waitingForInput || (cand.activePhase === 'idle' ? prev.waitingForInput : false);
                  if (cand.lastToolName) prev.lastToolName = cand.lastToolName;
                  if (cand.lastToolKind) prev.lastToolKind = cand.lastToolKind;
                  if (cand.activePhase !== 'idle' || cand.waitingForInput) {
                    prev.sourceParser = p;
                    prev.sourceBase = pBase;
                  }
                } else if (prev.activePhase === 'idle' && !prev.waitingForInput && (cand.activePhase !== 'idle' || cand.waitingForInput)) {
                  prev.activePhase = cand.activePhase;
                  prev.waitingForInput = cand.waitingForInput;
                  if (cand.lastToolName) prev.lastToolName = cand.lastToolName;
                  if (cand.lastToolKind) prev.lastToolKind = cand.lastToolKind;
                  prev.sourceParser = p;
                  prev.sourceBase = pBase;
                }
              }
              if (cand.lastExecAt > prev.lastExecAt) prev.lastExecAt = cand.lastExecAt;
              if (cand.order > prev.order) prev.order = cand.order;
            }
          }
        } else if (p.lastExecKind && p.lastExecKind !== 'none') {
          const cid = `legacy:${pBase}`;
          mergedTurns.set(cid, {
            canonicalId: cid,
            turnId: p.latestTurnId || p.currentTurnId || '',
            turnSeq: p.turnSeq || null,
            startedAt: Number(p.turnStartAt || 0),
            firstExecAt: Number(p.turnStartAt || p.lastExecEventAt || 0),
            lastExecAt: Number(p.lastExecEventAt || 0),
            terminalKind: ['completed', 'stopped', 'error'].includes(p.lastExecKind) ? p.lastExecKind : '',
            terminalAt: Number(p.failedAt || p.stoppedAt || p.completedAt || p.lastExecEventAt || 0),
            completedAt: Number(p.completedAt || 0),
            stoppedAt: Number(p.stoppedAt || 0),
            failedAt: Number(p.failedAt || 0),
            failureDetail: p.turnFailed && p.failureDetail ? { ...p.failureDetail } : null,
            activePhase: p.activePhase || 'idle',
            waitingForInput: Boolean(p.waitingForInput),
            lastToolName: p.lastToolName || null,
            lastToolKind: p.lastToolKind || null,
            order: Number(p.lastExecOrder || 0),
            sourceParser: p,
            singleParser: p,
            sourceBase: pBase
          });
        }
      }

      if (mergedTurns.size === 0) {
        const ep = fallbackPrimary;
        const st = computeSessionStatus(ep);
        return {
          execPrimary: ep,
          status: st,
          activeTurn: Boolean(ep?.activeTurn && (st === 'running' || st === 'waiting')),
          activePhase: phaseOf(ep),
          waitingForInput: st === 'waiting',
          turnStartedAt: ep?.turnStartAt > 0 ? ep.turnStartAt : null,
          completedAt: ep?.completedAt || 0,
          stoppedAt: st === 'stopped' ? (ep?.stoppedAt || ep?.lastExecEventAt || 0) : 0,
          failedAt: st === 'error' ? (ep?.failedAt || ep?.lastExecEventAt || 0) : 0,
          lastExecEventAt: ep?.lastExecEventAt || 0,
          statusUpdatedAt: statusUpdatedAtOf(st, ep),
          failureDetail: st === 'error' && ep?.failureDetail ? { ...ep.failureDetail } : null,
          compactSignal: null
        };
      }

      let maxKnownStartAt = 0;
      const maxSeqAtStartByParser = new Map();
      for (const t of mergedTurns.values()) {
        if (t.startedAt > maxKnownStartAt) maxKnownStartAt = t.startedAt;
      }
      if (maxKnownStartAt > 0) {
        for (const t of mergedTurns.values()) {
          if (t.singleParser && t.startedAt === maxKnownStartAt) {
            const curMax = maxSeqAtStartByParser.get(t.singleParser) || 0;
            const seq = Number(t.turnSeq || 0);
            if (seq > curMax) maxSeqAtStartByParser.set(t.singleParser, seq);
          }
        }
      }

      const candidates = [];
      for (const t of mergedTurns.values()) {
        // Any turn that started strictly earlier than the newest known task_started is superseded (even if its terminal event arrived late).
        if (maxKnownStartAt > 0 && t.startedAt > 0 && t.startedAt < maxKnownStartAt) continue;
        // Within a single file at the exact same millisecond, a strictly older turnSeq is superseded by the newer turnSeq.
        if (maxKnownStartAt > 0 && t.singleParser && t.startedAt === maxKnownStartAt) {
          const maxSeq = maxSeqAtStartByParser.get(t.singleParser) || 0;
          if (maxSeq > 0 && Number(t.turnSeq || 0) < maxSeq) continue;
        }
        candidates.push(t);
      }

      let winner = candidates[0] || [...mergedTurns.values()][0];
      for (let i = 1; i < candidates.length; i++) {
        if (compareTurnCandidates(candidates[i], winner) > 0) winner = candidates[i];
      }

      const ep = winner.sourceParser || fallbackPrimary;
      const lastActAt = winner.lastExecAt || ep?.updatedAt || ep?.mtimeMs || 0;
      let status = 'idle';
      if (!winner.terminalKind) {
        const waitEff = winner.waitingForInput && !(lastActAt > 0 && (nowMs - lastActAt > 60 * 60 * 1000));
        const staleRun = lastActAt > 0 && (nowMs - lastActAt > 20 * 60 * 1000);
        if (waitEff) status = 'waiting';
        else if (!staleRun && ['thinking', 'tool', 'generating'].includes(winner.activePhase)) status = 'running';
      } else if (winner.terminalKind === 'error') {
        status = 'error';
      } else if (winner.terminalKind === 'stopped') {
        status = 'stopped';
      } else if (winner.terminalKind === 'completed') {
        status = (winner.completedAt > 0 && nowMs - winner.completedAt < 600000) ? 'completed' : 'idle';
      }

      const completedAt = winner.terminalKind === 'completed' ? (winner.completedAt || 0) : 0;
      const stoppedAt = status === 'stopped' ? (winner.stoppedAt || winner.terminalAt || winner.lastExecAt || 0) : 0;
      const failedAt = status === 'error' ? (winner.failedAt || winner.terminalAt || winner.lastExecAt || 0) : 0;
      const lastExecEventAt = winner.lastExecAt || 0;
      const turnStartedAt = winner.startedAt > 0 ? winner.startedAt : null;
      let statusUpdatedAt = 0;
      if (status === 'error') statusUpdatedAt = failedAt || lastExecEventAt || 0;
      else if (status === 'stopped') statusUpdatedAt = stoppedAt || lastExecEventAt || 0;
      else if (status === 'completed') statusUpdatedAt = completedAt || lastExecEventAt || 0;
      else if (status === 'running' || status === 'waiting') statusUpdatedAt = lastExecEventAt || winner.startedAt || 0;
      else statusUpdatedAt = completedAt || lastExecEventAt || 0;

      let activePhase = 'idle';
      if (winner.terminalKind === 'completed') {
        activePhase = (completedAt > 0 && nowMs - completedAt >= -1000 && nowMs - completedAt < 6000) ? 'completed' : 'idle';
      } else if (!winner.terminalKind) {
        activePhase = winner.activePhase || 'idle';
      }

      const lowerBound = winner.startedAt > 0 ? winner.startedAt : 0;
      const terminalBound = winner.terminalKind
        ? (winner.terminalAt > 0
            ? winner.terminalAt
            : (winner.terminalKind === 'completed' ? (winner.completedAt || 0)
              : (winner.terminalKind === 'error' ? (winner.failedAt || 0) : (winner.stoppedAt || 0))))
        : 0;
      const isValidCompactTs = t => {
        if (!(Number.isFinite(t) && t > 0)) return false;
        if (lowerBound > 0 && t < lowerBound) return false;
        if (terminalBound > 0 && t > terminalBound) return false;
        return true;
      };
      let bestItemCompactAt = 0;
      let bestNativeCompactAt = 0;
      const markerKey = winner.turnId ? `id:${winner.turnId}` : (winner.rawKey || '');
      const markerParsers = winner.turnId ? parsers : (winner.singleParser ? [winner.singleParser] : []);
      if (markerKey) {
        for (const p of markerParsers) {
          const entry = p.compactMarkers instanceof Map ? p.compactMarkers.get(markerKey) : null;
          if (!entry) continue;
          for (const t of (entry.itemTs || [])) {
            if (isValidCompactTs(t) && t > bestItemCompactAt) bestItemCompactAt = t;
          }
          for (const t of (entry.nativeTs || [])) {
            if (isValidCompactTs(t) && t > bestNativeCompactAt) bestNativeCompactAt = t;
          }
        }
      }
      let winnerCompactAt = bestItemCompactAt || bestNativeCompactAt;
      if (!winnerCompactAt && lowerBound > 0) {
        for (const p of parsers) {
          const pList = Array.isArray(p.pendingCompactedTs) ? p.pendingCompactedTs : [];
          for (const t of pList) {
            if (isValidCompactTs(t) && t > winnerCompactAt) winnerCompactAt = t;
          }
        }
      }
      const compactTurnId = typeof winner.turnId === 'string' ? winner.turnId : '';
      const compactStartedAt = winner.startedAt > 0 ? Math.round(winner.startedAt) : 0;
      const compactCompletedAt = completedAt > 0 ? Math.round(completedAt) : 0;
      const compactFailedAt = failedAt > 0 ? Math.round(failedAt) : 0;
      const compactStoppedAt = stoppedAt > 0 ? Math.round(stoppedAt) : 0;
      const compactEventAt = winnerCompactAt > 0 ? Math.round(winnerCompactAt) : 0;
      const compactSignal = (compactTurnId || compactStartedAt || compactCompletedAt || compactFailedAt || compactStoppedAt || compactEventAt)
        ? {
            turnId: compactTurnId,
            startedAt: compactStartedAt,
            completedAt: compactCompletedAt,
            failedAt: compactFailedAt,
            stoppedAt: compactStoppedAt,
            compactAt: compactEventAt
          }
        : null;

      return {
        execPrimary: ep,
        status,
        activeTurn: status === 'running' || status === 'waiting',
        activePhase,
        waitingForInput: status === 'waiting',
        turnStartedAt,
        completedAt,
        stoppedAt,
        failedAt,
        lastExecEventAt,
        statusUpdatedAt,
        failureDetail: status === 'error' && winner.failureDetail ? { ...winner.failureDetail } : null,
        compactSignal
      };
    };

    // Group paginated rollout files sharing the same canonical threadId into logical threads
    const groupMap = new Map();
    for (const p of allParsers) {
      const key = p.threadId || p.filename;
      let g = groupMap.get(key);
      if (!g) {
        g = {
          key,
          threadId: p.threadId || null,
          primary: p,
          parsers: [],
          isSubagent: false,
          parentThreadId: null,
          agentNickname: '',
          agentRole: '',
          agentPath: '',
          depth: 0,
          startedAt: 0,
          updatedAt: 0
        };
        groupMap.set(key, g);
      }
      g.parsers.push(p);
      const upd = p.updatedAt || Math.round(p.mtimeMs || 0);
      if (upd > g.updatedAt) { g.updatedAt = upd; g.primary = p; }
      if (p.startedAt && (!g.startedAt || p.startedAt < g.startedAt)) g.startedAt = p.startedAt;
      if (p.isSubagent || p.parentThreadId) g.isSubagent = true;
      if (!g.parentThreadId && p.parentThreadId) g.parentThreadId = p.parentThreadId;
      if (!g.agentNickname && p.agentNickname) g.agentNickname = p.agentNickname;
      if (!g.agentRole && p.agentRole) g.agentRole = p.agentRole;
      if (!g.agentPath && p.agentPath) g.agentPath = p.agentPath;
      if (p.depth > g.depth) g.depth = p.depth;
    }

    // Deduplicate per-thread token & cost metrics across paginated rollout files (exact multi-model pricing)
    const hasPendingUnknown = this._pendingScanGen === this._scanGen && this._pendingUnknownFiles.size > 0;
    const isThreadStatusDeferred = tid => {
      if (this._pendingScanGen !== this._scanGen) return false;
      if (hasPendingUnknown) return true;
      if (!tid || this._pendingByTid.size === 0) return false;
      return this._pendingByTid.has(String(tid).toLowerCase());
    };
    const threadGroups = [...groupMap.values()];
    for (const g of threadGroups) {
      const respMap = new Map();
      let maxLegacyTotals = emptyUsage();
      let canonicalLegacyParser = g.primary;
      let bestModel = g.primary.model || '';
      const toolEvents = [];
      let errorCalls = 0;
      let compactions = 0;
      for (const p of g.parsers) {
        if (!bestModel && p.model) bestModel = p.model;
        const pLegTot = (p.legacyTotals && p.legacyTotals.total_tokens > 0)
          ? p.legacyTotals
          : (p.responses.size === 0 ? p.totals : emptyUsage());
        if (pLegTot.total_tokens > maxLegacyTotals.total_tokens) {
          maxLegacyTotals = pLegTot;
          canonicalLegacyParser = p;
        }
        compactions += p.compactions || 0;
        for (const [k, r] of p.responses) respMap.set(k, r);
        for (const tc of p.toolHistory) {
          toolEvents.push(tc);
          if (!tc.ok) errorCalls += 1;
        }
      }
      const statusDeferred = isThreadStatusDeferred(g.threadId);
      const execState = statusDeferred
        ? {
            execPrimary: g.primary,
            status: 'idle',
            activeTurn: false,
            activePhase: 'idle',
            waitingForInput: false,
            turnStartedAt: null,
            completedAt: 0,
            stoppedAt: 0,
            failedAt: 0,
            lastExecEventAt: 0,
            statusUpdatedAt: 0,
            failureDetail: null,
            compactSignal: null
          }
        : resolveGroupExecState(g.parsers, g.primary);
      g.statusDeferred = statusDeferred;
      const execPrimary = execState.execPrimary;
      const status = execState.status;
      const completedAt = execState.completedAt;
      const stoppedAt = execState.stoppedAt;
      const failedAt = execState.failedAt;
      const lastExecEventAt = execState.lastExecEventAt;
      const statusUpdatedAt = execState.statusUpdatedAt;
      const failureDetail = execState.failureDetail;
      bestModel = bestModel || 'Codex';
      g.model = bestModel;
      g.canonicalLegacyParser = canonicalLegacyParser;
      const hasUnreconciledLegacy = Boolean(
        maxLegacyTotals.total_tokens > 0 || (canonicalLegacyParser?.legacyRequestCount || 0) > 0
      );
      g.hasUnreconciledLegacy = hasUnreconciledLegacy;
      let tokens = 0, inputTokens = 0, cachedTokens = 0, outputTokens = 0, costUsd = 0, cacheSavedUsd = 0;
      if (respMap.size > 0) {
        for (const r of respMap.values()) {
          const est = estimateUsageCost(r.usage, r.model);
          tokens += r.usage.total_tokens || 0;
          inputTokens += r.usage.input_tokens || 0;
          cachedTokens += r.usage.cached_input_tokens || 0;
          outputTokens += r.usage.output_tokens || 0;
          costUsd += est.costUsd;
          cacheSavedUsd += est.cacheSavedUsd;
        }
      }
      if (hasUnreconciledLegacy) {
        const est = estimateUsageCost(maxLegacyTotals, bestModel);
        tokens += maxLegacyTotals.total_tokens || 0;
        inputTokens += maxLegacyTotals.input_tokens || 0;
        cachedTokens += maxLegacyTotals.cached_input_tokens || 0;
        outputTokens += maxLegacyTotals.output_tokens || 0;
        costUsd += est.costUsd;
        cacheSavedUsd += est.cacheSavedUsd;
      }
      const billableTokens = Math.max(0, tokens - cachedTokens);
      const cumulativeCacheRate = inputTokens > 0 ? Math.round((cachedTokens / inputTokens) * 1000) / 10 : 0;
      // Resolve latest cache rate from the most recent response/parser that actually has an input sample (do not fall back to cumulative 90% when tail page only has session_meta!)
      let latestCacheRate = null;
      if (respMap.size > 0) {
        let latestTs = -Infinity;
        for (const r of respMap.values()) {
          if (!r?.usage || !(r.usage.input_tokens > 0)) continue;
          const rTs = Number.isFinite(r.tsMs) ? r.tsMs : (r.timestamp ? Date.parse(r.timestamp) : 0);
          if (rTs >= latestTs) {
            latestTs = rTs;
            latestCacheRate = Math.round((r.cacheRate || 0) * 10) / 10;
          }
        }
      }
      if (latestCacheRate == null) {
        const sortedP = g.parsers.slice().sort((a, b) => (b.updatedAt || b.mtimeMs || 0) - (a.updatedAt || a.mtimeMs || 0));
        const sampledP = sortedP.find(p => p.hasCacheSample);
        if (sampledP) latestCacheRate = Number(sampledP.cacheHitRate || 0);
      }
      if (latestCacheRate == null) latestCacheRate = cumulativeCacheRate;
      const ctxWin = g.primary.contextWindow || 258400;
      const ctxUsed = g.primary.contextUsed || 0;
      g.responses = respMap;
      g.tokens = tokens;
      g.inputTokens = inputTokens;
      g.cachedTokens = cachedTokens;
      g.outputTokens = outputTokens;
      g.billableTokens = billableTokens;
      g.costUsd = Math.round(costUsd * 10000) / 10000;
      g.cacheSavedUsd = Math.round(cacheSavedUsd * 10000) / 10000;
      g.cacheHitRate = cumulativeCacheRate;
      g.latestCacheRate = latestCacheRate;
      g.turnCount = respMap.size + (hasUnreconciledLegacy ? (canonicalLegacyParser.legacyRequestCount || g.primary.turnHistory.length || 0) : 0);
      g.execPrimary = execPrimary;
      g.compactions = compactions;
      g.status = status;
      g.activeTurn = execState.activeTurn;
      g.activePhase = execState.activePhase;
      g.turnStartedAt = execState.turnStartedAt;
      g.completedAt = completedAt;
      g.stoppedAt = stoppedAt;
      g.failedAt = failedAt;
      g.lastExecEventAt = lastExecEventAt;
      g.statusUpdatedAt = statusUpdatedAt;
      g.failureDetail = failureDetail;
      g.compactSignal = execState.compactSignal || null;
      g.toolCalls = toolEvents.length;
      g.errorCalls = errorCalls;
      g.recentTools = toolEvents
        .slice()
        .sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0))
        .slice(0, 4)
        .map(t => ({ name: t.name, label: t.label, kind: t.kind, durationMs: t.durationMs, ok: t.ok }));
      g.contextPercent = Math.min(100, Math.round((ctxUsed / ctxWin) * 1000) / 10);
      g.folderName = g.primary.folderName || g.parsers.find(x => x.folderName)?.folderName || '';
      g.cwd = g.primary.cwd || g.parsers.find(x => x.cwd)?.cwd || '';
      g.title = g.primary.title || g.parsers.find(x => x.title)?.title || '';
    }
    threadGroups.sort((a, b) => b.updatedAt - a.updatedAt);

    const groupById = new Map();
    for (const g of threadGroups) {
      if (g.threadId) groupById.set(g.threadId, g);
    }
    const resolveRootMain = g => {
      let cur = g;
      const seen = new Set();
      while (cur && cur.isSubagent && cur.parentThreadId && !seen.has(cur.threadId)) {
        seen.add(cur.threadId);
        const parent = groupById.get(cur.parentThreadId);
        if (!parent) break;
        cur = parent;
      }
      return cur;
    };

    const mainGroups = threadGroups.filter(g => !g.isSubagent);
    const subagentGroupsAll = threadGroups.filter(g => g.isSubagent);
    const childrenByRoot = new Map();
    for (const sg of subagentGroupsAll) {
      const root = resolveRootMain(sg);
      const rootId = (root && !root.isSubagent && root.threadId) ? root.threadId : sg.parentThreadId;
      if (!rootId) continue;
      let arr = childrenByRoot.get(rootId);
      if (!arr) { arr = []; childrenByRoot.set(rootId, arr); }
      arr.push(sg);
    }

    const hasOverride = Boolean(override && typeof override === 'object');
    const overrideIsolated = Boolean(hasOverride && (override.isolated || 'lockedThreadId' in override));
    const effectiveLockedId = overrideIsolated
      ? (typeof override.lockedThreadId === 'string' && UUID_RE.test(override.lockedThreadId) ? override.lockedThreadId : null)
      : this.lockedThreadId;
    const overrideTid = hasOverride && typeof override.threadId === 'string' && UUID_RE.test(override.threadId)
      ? override.threadId
      : null;
    const isNewChat = hasOverride
      ? Boolean(!effectiveLockedId && override.isNewChat && !overrideTid)
      : Boolean(!effectiveLockedId && this.uiIsNewChat);
    const overrideTitle = hasOverride && typeof override.title === 'string' ? override.title.trim() : '';

    let activeGroup = null;
    if (!isNewChat) {
      if (effectiveLockedId) {
        activeGroup = groupById.get(effectiveLockedId) || null;
      } else if (overrideTid) {
        activeGroup = mainGroups.find(g => g.threadId === overrideTid) || groupById.get(overrideTid) || null;
      } else if (!overrideIsolated) {
        if (this.uiThreadId) {
          activeGroup = mainGroups.find(g => g.threadId === this.uiThreadId) || groupById.get(this.uiThreadId) || null;
        }
        if (!activeGroup && !this.uiThreadId && this.selectedThreadId) {
          activeGroup = mainGroups.find(g => g.threadId === this.selectedThreadId) || groupById.get(this.selectedThreadId) || null;
        }
        if (!activeGroup && !this.uiThreadId) activeGroup = mainGroups[0] || threadGroups[0] || null;
      } else {
        activeGroup = mainGroups[0] || threadGroups[0] || null;
      }
      // Never silently land on a subagent when not explicitly locked — promote to its parent main session
      if (!effectiveLockedId && activeGroup?.isSubagent) {
        const promoted = resolveRootMain(activeGroup);
        if (promoted && !promoted.isSubagent) activeGroup = promoted;
      }
    }
    const pendingSelectedTid = !isNewChat
      ? (effectiveLockedId || overrideTid || (!overrideIsolated && this.uiThreadId && !activeGroup ? this.uiThreadId : null))
      : null;
    const blankUiSession = Boolean(isNewChat || (pendingSelectedTid && !activeGroup));

    const active = activeGroup?.primary || null;
    const activeExec = activeGroup?.execPrimary || active;
    const soloSubagent = Boolean(activeGroup?.isSubagent);
    const orderSubagentTree = (rootId, rawList) => {
      if (!rawList?.length || !rootId) return [];
      const famIds = new Set(rawList.map(x => x.threadId).filter(Boolean));
      const byParent = new Map();
      const pushKid = (pid, sg) => {
        if (!byParent.has(pid)) byParent.set(pid, []);
        byParent.get(pid).push(sg);
      };
      for (const sg of rawList) {
        const directPid = (sg.parentThreadId && famIds.has(sg.parentThreadId) && sg.parentThreadId !== sg.threadId)
          ? sg.parentThreadId
          : rootId;
        pushKid(directPid, sg);
      }
      const sortKids = arr => arr.sort((a, b) =>
        ((DISPLAY_STATUS_PRIO[b.status] || 0) - (DISPLAY_STATUS_PRIO[a.status] || 0))
        || ((b.updatedAt || 0) - (a.updatedAt || 0))
        || String(a.threadId || '').localeCompare(String(b.threadId || ''))
      );
      for (const arr of byParent.values()) sortKids(arr);
      const ordered = [];
      const visited = new Set();
      const walk = (pid, depth) => {
        for (const sg of (byParent.get(pid) || [])) {
          if (visited.has(sg)) continue;
          visited.add(sg);
          sg._treeDepth = Math.min(6, Math.max(1, depth));
          ordered.push(sg);
          if (sg.threadId && byParent.has(sg.threadId)) walk(sg.threadId, depth + 1);
        }
      };
      walk(rootId, 1);
      for (const sg of sortKids(rawList.filter(x => !visited.has(x)))) {
        sg._treeDepth = Math.min(6, Math.max(1, sg.depth || 1));
        ordered.push(sg);
      }
      return ordered;
    };
    const activeMainGroup = activeGroup ? (activeGroup.isSubagent ? resolveRootMain(activeGroup) : activeGroup) : null;
    const rawSubFamily = (activeMainGroup?.threadId ? (childrenByRoot.get(activeMainGroup.threadId) || []) : []).slice();
    const activeSubagentsRaw = orderSubagentTree(activeMainGroup?.threadId, rawSubFamily);

    const resolveGroupTitle = g => {
      if (!g) return '本地会话';
      if (g.title) return g.title;
      if (g.threadId && this.titleIndex.has(g.threadId)) return this.titleIndex.get(g.threadId);
      if (g.isSubagent) {
        const shortPath = (g.agentPath || '').replace(/^\/root\//, '');
        const label = [g.agentNickname, shortPath].filter(Boolean).join(' · ');
        if (label) return label;
      }
      if (g.parentThreadId && this.titleIndex.has(g.parentThreadId)) {
        const pTitle = this.titleIndex.get(g.parentThreadId);
        return g.agentNickname ? `${g.agentNickname} · ${pTitle}` : pTitle;
      }
      if (g.folderName) return `${g.folderName} · ${(g.threadId || '').slice(0, 6) || '会话'}`;
      return g.threadId ? g.threadId.slice(0, 8) : path.basename(g.primary.filename, '.jsonl').slice(-12);
    };

    const dedupResponses = new Map();
    const globalDailyMap = new Map(); // date -> { tokens, billable, requests, costUsd, cacheSavedUsd }
    const dailyMap = new Map(); // date -> { tokens, billable, requests, costUsd, cacheSavedUsd, byModel: Map }
    const modelMap = new Map(); // model -> usage + requests + cost + ttfts + speeds
    let latestSessionQuota = null;
    let todayCostUsd = 0, todayCacheSavedUsd = 0, todayRequests = 0;

    // Scope 'current' covers active main session + all its spawned subagents (or solo subagent if locked/orphan)
    const targetGroups = this.scope === 'current'
      ? (blankUiSession
          ? []
          : (activeGroup
              ? (soloSubagent ? [activeGroup] : [...(activeMainGroup ? [activeMainGroup] : [activeGroup]), ...activeSubagentsRaw])
              : []))
      : threadGroups;
    const todayKey = localDay(nowMs);
    const todayUsage = emptyUsage();
    const ensureGlobalDay = day => {
      let gb = globalDailyMap.get(day);
      if (!gb) {
        gb = { tokens: 0, billable: 0, input: 0, cached: 0, requests: 0, costUsd: 0, cacheSavedUsd: 0 };
        globalDailyMap.set(day, gb);
      }
      return gb;
    };

    const sessionQuotaBundle = collectSessionQuotaBundle(allParsers, nowMs);
    for (const g of threadGroups) {
      if (g.responses.size > 0) {
        for (const [k, r] of g.responses) dedupResponses.set(k, r);
      }
      if (g.hasUnreconciledLegacy) {
        // Unreconciled legacy ledger adds cleanly alongside any subsequent modern responses without erasing prior legacy turns
        const lp = g.canonicalLegacyParser || g.primary;
        const useModelMap = lp.dailyLegacyModels.size > 0;
        const dayEntries = useModelMap
          ? [...lp.dailyLegacyModels.entries()].map(([dmKey, u]) => { const [d, m] = dmKey.split('\u001f'); return [d, m, u, dmKey]; })
          : [...lp.dailyLegacy.entries()].map(([d, u]) => [d, g.model || lp.model || 'Codex', u, d]);
        const fallbackShare = dayEntries.length ? Math.max(1, Math.round((lp.legacyRequestCount || lp.turnHistory.length || 1) / dayEntries.length)) : 1;
        for (const [d, mName, u, reqKey] of dayEntries) {
          const reqCount = useModelMap
            ? (lp.legacyDailyModelRequests.get(reqKey) || fallbackShare)
            : (lp.legacyDailyRequests.get(d) || fallbackShare);
          const est = estimateUsageCost(u, mName);
          const gb = ensureGlobalDay(d);
          gb.tokens += u.total_tokens;
          gb.billable += Math.max(0, u.total_tokens - (u.cached_input_tokens || 0));
          gb.input += u.input_tokens || 0;
          gb.cached += u.cached_input_tokens || 0;
          gb.requests += reqCount;
          gb.costUsd += est.costUsd;
          gb.cacheSavedUsd += est.cacheSavedUsd;
          if (d === todayKey) {
            addUsage(todayUsage, u);
            todayCostUsd += est.costUsd;
            todayCacheSavedUsd += est.cacheSavedUsd;
            todayRequests += reqCount;
          }
        }
      }
    }
    for (const r of dedupResponses.values()) {
      const est = estimateUsageCost(r.usage, r.model);
      if (r.day) {
        const gb = ensureGlobalDay(r.day);
        gb.tokens += r.usage.total_tokens;
        gb.billable += Math.max(0, r.usage.total_tokens - (r.usage.cached_input_tokens || 0));
        gb.input += r.usage.input_tokens || 0;
        gb.cached += r.usage.cached_input_tokens || 0;
        gb.requests += 1;
        gb.costUsd += est.costUsd;
        gb.cacheSavedUsd += est.cacheSavedUsd;
      }
      if (r.day === todayKey) {
        addUsage(todayUsage, r.usage);
        todayCostUsd += est.costUsd;
        todayCacheSavedUsd += est.cacheSavedUsd;
        todayRequests += 1;
      }
    }

    const ensureModelBucket = name => {
      let mb = modelMap.get(name);
      if (!mb) {
        mb = {
          model: name,
          ...emptyUsage(),
          requests: 0,
          costUsd: 0,
          cacheSavedUsd: 0,
          _ttfts: [],
          _ttftSum: 0,
          _ttftCount: 0,
          _speedSum: 0,
          _speedCount: 0,
          _peakSpeed: 0
        };
        modelMap.set(name, mb);
      }
      return mb;
    };
    const ensureDayBucket = day => {
      let db = dailyMap.get(day);
      if (!db) {
        db = { tokens: 0, billable: 0, input: 0, cached: 0, requests: 0, costUsd: 0, cacheSavedUsd: 0, byModel: new Map() };
        dailyMap.set(day, db);
      }
      return db;
    };

    const scopedResponses = new Map();
    const allToolEvents = [];
    const hourlyBuckets = Array.from({ length: 24 }, (_, hour) => ({ hour, tokens: 0, billable: 0, requests: 0, costUsd: 0 }));
    for (const g of targetGroups) {
      for (const p of g.parsers) {
        for (const tc of p.toolHistory) allToolEvents.push(tc);
      }
      if (g.responses.size > 0) {
        // Modern sessions aggregate speed & TTFT strictly ONCE from deduplicated scopedResponses (never double-weight turnHistory)
        for (const [k, r] of g.responses) scopedResponses.set(k, r);
      }
      if (g.hasUnreconciledLegacy) {
        const lp = g.canonicalLegacyParser || g.primary;
        const useModelMap = lp.dailyLegacyModels.size > 0;
        const dayEntries = useModelMap
          ? [...lp.dailyLegacyModels.entries()].map(([dmKey, u]) => { const [d, m] = dmKey.split('\u001f'); return [d, m, u, dmKey]; })
          : [...lp.dailyLegacy.entries()].map(([d, u]) => [d, g.model || lp.model || 'Codex', u, d]);
        const fallbackShare = dayEntries.length ? Math.max(1, Math.round((lp.legacyRequestCount || lp.turnHistory.length || 1) / dayEntries.length)) : 1;
        for (const [d, mName, u, reqKey] of dayEntries) {
          const reqCount = useModelMap
            ? (lp.legacyDailyModelRequests.get(reqKey) || fallbackShare)
            : (lp.legacyDailyRequests.get(d) || fallbackShare);
          const est = estimateUsageCost(u, mName);
          const entry = ensureDayBucket(d);
          entry.tokens += u.total_tokens;
          entry.billable += Math.max(0, u.total_tokens - (u.cached_input_tokens || 0));
          entry.input += u.input_tokens || 0;
          entry.cached += u.cached_input_tokens || 0;
          entry.requests += reqCount;
          entry.costUsd += est.costUsd;
          entry.cacheSavedUsd += est.cacheSavedUsd;
          entry.byModel.set(mName, (entry.byModel.get(mName) || 0) + u.total_tokens);
          const mb = ensureModelBucket(mName);
          addUsage(mb, u);
          mb.costUsd += est.costUsd;
          mb.cacheSavedUsd += est.cacheSavedUsd;
        }
        if (lp.legacyHourly.size > 0 || lp.legacyModelStats.size > 0) {
          for (const [hr, lhb] of lp.legacyHourly.entries()) {
            const idx = Number(hr);
            if (!Number.isInteger(idx) || idx < 0 || idx > 23) continue;
            const hb = hourlyBuckets[idx];
            hb.tokens += lhb.tokens || 0;
            hb.billable += lhb.billable || 0;
            hb.requests += lhb.requests || 0;
            hb.costUsd += lhb.costUsd || 0;
          }
          for (const [mName, lms] of lp.legacyModelStats.entries()) {
            const mb = ensureModelBucket(mName);
            mb.requests += lms.requests || 0;
            mb._speedSum += lms.speedSum || 0;
            mb._speedCount += lms.speedCount || 0;
            if ((lms.peakSpeed || 0) > mb._peakSpeed) mb._peakSpeed = lms.peakSpeed;
            mb._ttftSum += lms.ttftSum || 0;
            mb._ttftCount += lms.ttftCount || 0;
            if (Array.isArray(lms.ttfts)) {
              for (const tv of lms.ttfts) mb._ttfts.push(tv);
            }
          }
        } else {
          const fallbackModel = g.model || lp.model || 'Codex';
          for (const th of lp.turnHistory) {
            const mb = ensureModelBucket(th.model || fallbackModel);
            mb.requests += 1;
            const tsMs = th.timestamp ? Date.parse(th.timestamp) : NaN;
            if (Number.isFinite(tsMs)) {
              const hb = hourlyBuckets[new Date(tsMs).getHours()];
              hb.tokens += th.tokens || 0;
              hb.billable += th.billableTokens ?? Math.max(0, (th.tokens || 0) - (th.cachedTokens || 0));
              hb.requests += 1;
              hb.costUsd += th.costUsd || 0;
            }
            if (Number.isFinite(th.firstTokenMs) && th.firstTokenMs >= 0 && th.firstTokenMs < 120000) {
              mb._ttftSum += th.firstTokenMs;
              mb._ttftCount += 1;
              mb._ttfts.push(th.firstTokenMs);
            }
            if (Number.isFinite(th.speed) && th.speed >= 1.2) {
              mb._speedSum += th.speed;
              mb._speedCount += 1;
              if (th.speed > mb._peakSpeed) mb._peakSpeed = th.speed;
            }
          }
        }
      }
    }
    for (const r of scopedResponses.values()) {
      const est = estimateUsageCost(r.usage, r.model);
      const rBill = Math.max(0, r.usage.total_tokens - (r.usage.cached_input_tokens || 0));
      if (r.day) {
        const entry = ensureDayBucket(r.day);
        entry.tokens += r.usage.total_tokens;
        entry.billable += rBill;
        entry.input += r.usage.input_tokens || 0;
        entry.cached += r.usage.cached_input_tokens || 0;
        entry.requests += 1;
        entry.costUsd += est.costUsd;
        entry.cacheSavedUsd += est.cacheSavedUsd;
        entry.byModel.set(r.model, (entry.byModel.get(r.model) || 0) + r.usage.total_tokens);
      }
      const tsMs = Number.isFinite(r.tsMs) ? r.tsMs : (r.timestamp ? Date.parse(r.timestamp) : NaN);
      if (Number.isFinite(tsMs)) {
        const hb = hourlyBuckets[new Date(tsMs).getHours()];
        hb.tokens += r.usage.total_tokens;
        hb.billable += rBill;
        hb.requests += 1;
        hb.costUsd += est.costUsd;
      }
      const mb = ensureModelBucket(r.model);
      addUsage(mb, r.usage);
      mb.requests += 1;
      mb.costUsd += est.costUsd;
      mb.cacheSavedUsd += est.cacheSavedUsd;
      if (Number.isFinite(r.firstTokenMs) && r.firstTokenMs >= 0) {
        mb._ttftSum += r.firstTokenMs;
        mb._ttftCount += 1;
        mb._ttfts.push(r.firstTokenMs);
      }
      if (Number.isFinite(r.speed) && r.speed > 0.5) {
        mb._speedSum += r.speed;
        mb._speedCount += 1;
        if (r.speed > mb._peakSpeed) mb._peakSpeed = r.speed;
      }
    }

    let maxHourTok = 0;
    for (const h of hourlyBuckets) {
      if (h.tokens > maxHourTok) maxHourTok = h.tokens;
    }
    let peakHour = -1;
    const hourly24 = hourlyBuckets.map(h => {
      if (h.tokens > 0 && (peakHour < 0 || h.tokens > hourlyBuckets[peakHour].tokens)) peakHour = h.hour;
      return {
        hour: h.hour,
        tokens: h.tokens,
        billableTokens: h.billable,
        requests: h.requests,
        costUsd: Math.round(h.costUsd * 1000) / 1000,
        level: h.tokens > 0 && maxHourTok > 0 ? Math.min(4, Math.ceil((h.tokens / maxHourTok) * 4)) : 0
      };
    });

    // Aggregate Workspace / Project Compute Distribution keyed by normalized full cwd (never merge distinct paths with same folder basename)
    const projectMap = new Map();
    for (const g of threadGroups) {
      const name = g.folderName || (g.cwd ? path.basename(g.cwd) : '') || '默认工作区';
      const normCwd = g.cwd ? path.resolve(g.cwd).replace(/[\\/]+$/, '').replace(/\//g, '\\').toLowerCase() : '';
      const key = normCwd ? `cwd:${normCwd}` : `name:${name.toLowerCase()}`;
      let pb = projectMap.get(key);
      if (!pb) {
        pb = { name, cwd: g.cwd || '', sessions: 0, subagents: 0, tokens: 0, costUsd: 0, cacheSavedUsd: 0, updatedAt: 0, status: 'idle' };
        projectMap.set(key, pb);
      }
      if (g.isSubagent) pb.subagents += 1;
      else pb.sessions += 1;
      pb.tokens += g.tokens || 0;
      pb.costUsd += g.costUsd || 0;
      pb.cacheSavedUsd += g.cacheSavedUsd || 0;
      if ((DISPLAY_STATUS_PRIO[g.status] || 0) > (DISPLAY_STATUS_PRIO[pb.status] || 0)) pb.status = g.status;
      if (g.updatedAt > pb.updatedAt) {
        pb.updatedAt = g.updatedAt;
        if (g.cwd) pb.cwd = g.cwd;
      }
    }
    const projectArr = [...projectMap.values()].sort((a, b) => (b.tokens - a.tokens) || (b.updatedAt - a.updatedAt));
    const totalProjTok = projectArr.reduce((s, x) => s + x.tokens, 0) || 1;
    const projects = projectArr.slice(0, 12).map(pr => ({
      name: pr.name,
      cwd: pr.cwd,
      sessions: pr.sessions || (pr.subagents > 0 ? 1 : 0),
      subagents: pr.subagents,
      tokens: pr.tokens,
      costUsd: Math.round(pr.costUsd * 1000) / 1000,
      cacheSavedUsd: Math.round(pr.cacheSavedUsd * 1000) / 1000,
      sharePercent: Math.round((pr.tokens / totalProjTok) * 1000) / 10,
      updatedAt: pr.updatedAt,
      status: pr.status
    }));

    const buildDays = len => {
      const end = new Date(nowMs); end.setHours(12, 0, 0, 0);
      const rows = [];
      let maxVal = 0;
      for (let i = len - 1; i >= 0; i--) {
        const d = new Date(end); d.setDate(d.getDate() - i);
        const iso = localDay(d.getTime());
        const hit = dailyMap.get(iso);
        const tokens = hit ? hit.tokens : 0;
        const billableTokens = hit ? hit.billable : 0;
        const inputTokensDay = hit ? (hit.input || 0) : 0;
        const cachedTokensDay = hit ? (hit.cached || 0) : 0;
        const cacheRate = inputTokensDay > 0 ? Math.round((cachedTokensDay / inputTokensDay) * 1000) / 10 : 0;
        const requests = hit ? hit.requests : 0;
        const costUsd = hit ? Math.round(hit.costUsd * 1000) / 1000 : 0;
        if (tokens > maxVal) maxVal = tokens;
        const byModel = hit ? [...hit.byModel.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([model, t]) => ({ model, tokens: t })) : [];
        rows.push({ date: iso, tokens, billableTokens, cacheRate, requests, costUsd, byModel });
      }
      return rows.map(r => ({ ...r, level: r.tokens > 0 && maxVal > 0 ? Math.min(4, Math.ceil((r.tokens / maxVal) * 4)) : 0 }));
    };

    const buildWeeklyCycles = (quotaObj, count = 6) => {
      // Only an explicit unexpired 7-day (10080min) weekly window anchors 6-week cycles on [resetDay - 7, resetDay);
      // otherwise use fixed Monday-Sunday calendar natural weeks.
      const ww = quotaObj?.windows?.find(w => !w.expired && w.minutes === 10080 && Number.isFinite(w.resetsAt) && w.resetsAt > nowMs) || null;
      const anchorEnd = new Date(nowMs);
      anchorEnd.setHours(12, 0, 0, 0);
      if (ww) {
        const resetDay = new Date(ww.resetsAt);
        resetDay.setHours(12, 0, 0, 0);
        // Half-open [resetDay - 7, resetDay) -> inclusive end day is resetDay - 1
        anchorEnd.setTime(resetDay.getTime());
        anchorEnd.setDate(anchorEnd.getDate() - 1);
      } else {
        // Calendar natural week: Monday..Sunday
        const dow = anchorEnd.getDay();
        const daysToSunday = dow === 0 ? 0 : (7 - dow);
        anchorEnd.setDate(anchorEnd.getDate() + daysToSunday);
      }
      const cycles = [];
      const fmtMD = dt => `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`;
      for (let c = count - 1; c >= 0; c--) {
        const endD = new Date(anchorEnd);
        endD.setDate(endD.getDate() - c * 7);
        const startD = new Date(endD);
        startD.setDate(startD.getDate() - 6);
        let tokens = 0, billableTokens = 0, inputSum = 0, cachedSum = 0, requests = 0, costUsd = 0, cacheSavedUsd = 0;
        for (let k = 0; k < 7; k++) {
          const cur = new Date(startD);
          cur.setDate(startD.getDate() + k);
          const gb = globalDailyMap.get(localDay(cur.getTime()));
          if (gb) {
            tokens += gb.tokens;
            billableTokens += gb.billable;
            inputSum += gb.input || 0;
            cachedSum += gb.cached || 0;
            requests += gb.requests;
            costUsd += gb.costUsd;
            cacheSavedUsd += gb.cacheSavedUsd;
          }
        }
        cycles.push({
          label: c === 0 ? '本周' : (c === 1 ? '上周' : `-${c}周`),
          rangeLabel: `${fmtMD(startD)}–${fmtMD(endD)}`,
          tokens,
          billableTokens,
          cacheRate: inputSum > 0 ? Math.round((cachedSum / inputSum) * 1000) / 10 : 0,
          requests,
          costUsd: Math.round(costUsd * 1000) / 1000,
          cacheSavedUsd: Math.round(cacheSavedUsd * 1000) / 1000,
          isCurrent: c === 0
        });
      }
      return cycles;
    };

    const models = [...modelMap.values()].sort((a, b) => b.total_tokens - a.total_tokens);
    const totalScoped = models.reduce((s, m) => s + m.total_tokens, 0) || 1;
    const modelRows = models.map(({ _ttfts, _ttftSum, _ttftCount, _speedSum, _speedCount, _peakSpeed, ...m }) => {
      const sortedTtfts = _ttfts.length ? _ttfts.slice().sort((a, b) => a - b) : null;
      return {
        ...m,
        costUsd: Math.round(m.costUsd * 1000) / 1000,
        cacheSavedUsd: Math.round(m.cacheSavedUsd * 1000) / 1000,
        cacheRate: m.input_tokens > 0 ? Math.round((m.cached_input_tokens / m.input_tokens) * 1000) / 10 : 0,
        sharePercent: Math.round((m.total_tokens / totalScoped) * 1000) / 10,
        avgTtftMs: _ttftCount > 0 ? Math.round(_ttftSum / _ttftCount) : null,
        p50TtftMs: sortedTtfts ? percentileFromSorted(sortedTtfts, 0.5) : null,
        p90TtftMs: sortedTtfts ? percentileFromSorted(sortedTtfts, 0.9) : null,
        avgSpeed: _speedCount > 0 ? Math.round((_speedSum / _speedCount) * 10) / 10 : 0,
        peakSpeed: _speedCount > 0 ? Math.round(_peakSpeed * 10) / 10 : 0
      };
    });

    const reqRows = [...scopedResponses.values()]
      .sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0))
      .slice(0, 80)
      .map(r => {
        const est = estimateUsageCost(r.usage, r.model);
        return {
          timestamp: r.timestamp,
          model: r.model,
          total: r.usage.total_tokens,
          input: r.usage.input_tokens,
          cached: r.usage.cached_input_tokens,
          output: r.usage.output_tokens,
          reasoning: r.usage.reasoning_output_tokens,
          cacheRate: Math.round(r.cacheRate * 10) / 10,
          firstTokenMs: r.firstTokenMs,
          durationMs: r.durationMs,
          speed: Math.round(r.speed * 10) / 10,
          costUsd: est.costUsd,
          cacheSavedUsd: est.cacheSavedUsd,
          compacted: Boolean(r.compacted)
        };
      });

    // Aggregate Tool Call Ledger
    const toolBuckets = new Map();
    const actionBuckets = new Map();
    function addCall(buckets, name, tc) {
      let tb = buckets.get(name);
      if (!tb) {
        tb = { name, kind: tc.kind, count: 0, errors: 0, totalMs: 0, timedCount: 0 };
        buckets.set(name, tb);
      }
      tb.count++;
      if (!tc.ok) tb.errors++;
      if (Number.isFinite(tc.durationMs)) { tb.totalMs += tc.durationMs; tb.timedCount++; }
      return tb;
    }
    let errorToolCalls = 0;
    for (const tc of allToolEvents) {
      if (!tc.ok) errorToolCalls += 1;
      addCall(toolBuckets, tc.name, tc);
      const action = (tc.label || toolLabel(tc.name, tc.kind)).split(' · ', 1)[0];
      const bucket = addCall(actionBuckets, action, tc);
      (bucket.names ??= new Set()).add(tc.name);
    }
    const toolsByAction = [...actionBuckets.values()]
      .sort((a, b) => b.count - a.count)
      .map(t => ({ name: t.name, names: [...t.names].slice(0, 6), count: t.count, errors: t.errors,
        avgMs: t.timedCount ? Math.round(t.totalMs / t.timedCount) : null }));
    const toolsByName = [...toolBuckets.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 24)
      .map(t => ({
        name: t.name,
        kind: t.kind,
        count: t.count,
        errors: t.errors,
        avgMs: t.timedCount > 0 ? Math.round(t.totalMs / t.timedCount) : null,
        totalMs: t.totalMs
      }));
    const recentTools = allToolEvents
      .slice()
      .sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0))
      .slice(0, 60);
    const errorHotspots = toolsByName
      .filter(t => t.errors > 0)
      .sort((a, b) => (b.errors - a.errors) || (b.count - a.count))
      .slice(0, 5)
      .map(t => ({
        name: t.name,
        count: t.count,
        errors: t.errors,
        errorRate: Math.round((t.errors / Math.max(1, t.count)) * 100),
        avgMs: t.avgMs
      }));
    const slowHotspots = toolsByName
      .filter(t => Number.isFinite(t.avgMs) && t.avgMs > 0)
      .sort((a, b) => b.avgMs - a.avgMs)
      .slice(0, 5)
      .map(t => ({
        name: t.name,
        count: t.count,
        errors: t.errors,
        avgMs: t.avgMs
      }));

    // lastToolName can outlive a call or refer to a parallel call that finished first.
    const liveToolLabel = parser => {
      if (!parser?.activeTurn || !parser.runningTools?.size) return '';
      const t = [...parser.runningTools.values()].at(-1);
      return t.label || toolLabel(t.name, t.kind);
    };
    const resolveSubagentTaskGoal = sg => {
      if (!sg?.threadId) return '';
      const candidateParents = [];
      if (sg.parentThreadId && groupById.has(sg.parentThreadId)) candidateParents.push(groupById.get(sg.parentThreadId));
      const rootMain = resolveRootMain(sg);
      if (rootMain && !candidateParents.includes(rootMain)) candidateParents.push(rootMain);
      const pathKey = sg.agentPath && AGENT_PATH_TARGET_RE.test(sg.agentPath) ? `path:${sg.agentPath}` : '';
      const targetKeys = pathKey ? [sg.threadId, pathKey] : [sg.threadId];
      let best = null;
      const consider = (goal, ts, seq) => {
        if (!goal) return;
        if (!best || isNewerTaskOrder(ts || 0, seq || 0, best.updatedAt || 0, best.seq || 0)) {
          best = { goal, updatedAt: ts || 0, seq: seq || 0 };
        }
      };
      for (const pg of candidateParents) {
        for (const p of (pg.parsers || [])) {
          if (p.subagentTasks && p.subagentTasks.size > 0) {
            for (const k of targetKeys) {
              const rec = p.subagentTasks.get(k);
              if (rec?.goal) consider(rec.goal, rec.updatedAt || 0, rec.seq || 0);
            }
          }
          if (p.pendingAgentCalls && p.pendingAgentCalls.size > 0) {
            for (const rec of p.pendingAgentCalls.values()) {
              if (rec?.isFollowup && rec.goal && targetKeys.includes(rec.targetKey)) {
                consider(rec.goal, rec.callTs || 0, rec.seq || 0);
              }
            }
          }
        }
      }
      return best?.goal || '';
    };
    const serializeSubagentItem = sg => {
      const ep = sg.execPrimary || sg.primary;
      const startAnchor = sg.turnStartedAt || sg.startedAt || 0;
      const endAnchor = sg.status === 'completed'
        ? (sg.completedAt || sg.lastExecEventAt || 0)
        : sg.status === 'error'
          ? (sg.failedAt || sg.failureDetail?.eventAt || sg.lastExecEventAt || 0)
          : sg.status === 'stopped'
            ? (sg.stoppedAt || sg.lastExecEventAt || 0)
            : 0;
      const durationMs = (startAnchor > 0 && endAnchor >= startAnchor)
        ? (endAnchor - startAnchor)
        : ((sg.startedAt && sg.updatedAt > sg.startedAt) ? (sg.updatedAt - sg.startedAt) : null);
      return {
        threadId: sg.threadId,
        parentThreadId: sg.parentThreadId,
        nickname: sg.agentNickname || (sg.threadId ? sg.threadId.slice(0, 8) : 'Agent'),
        agentPath: sg.agentPath || '',
        shortPath: (sg.agentPath || '').replace(/^\/root\//, '') || sg.agentNickname || 'subagent',
        agentRole: sg.agentRole || '',
        taskGoal: resolveSubagentTaskGoal(sg),
        depth: sg._treeDepth || sg.depth || 1,
        model: sg.model || sg.primary.model || 'Codex',
        status: sg.status,
        activePhase: sg.activePhase || phaseOf(ep),
        activeToolName: sg.activeTurn ? (ep?.lastToolName || '') : '',
        activeToolLabel: sg.activeTurn ? liveToolLabel(ep) : '',
        waitingForInput: sg.status === 'waiting',
        turnStartedAt: sg.turnStartedAt ?? null,
        completedAt: sg.completedAt || 0,
        stoppedAt: sg.stoppedAt || 0,
        failedAt: sg.failedAt || 0,
        statusUpdatedAt: sg.statusUpdatedAt || 0,
        lastExecEventAt: sg.lastExecEventAt || 0,
        hasError: sg.status === 'error',
        isStopped: sg.status === 'stopped',
        failureDetail: sg.failureDetail ? { ...sg.failureDetail } : null,
        contextPercent: sg.contextPercent,
        contextUsed: sg.primary.contextUsed || 0,
        contextWindow: sg.primary.contextWindow || 258400,
        tokens: sg.tokens,
        billableTokens: sg.billableTokens,
        cachedTokens: sg.cachedTokens,
        costUsd: Math.round(sg.costUsd * 1000) / 1000,
        cacheSavedUsd: Math.round(sg.cacheSavedUsd * 1000) / 1000,
        cacheHitRate: sg.cacheHitRate || 0,
        latestCacheRate: sg.latestCacheRate ?? (sg.cacheHitRate || 0),
        toolCalls: sg.toolCalls,
        errorCalls: sg.errorCalls,
        recentTools: sg.recentTools,
        startedAt: sg.startedAt || 0,
        updatedAt: sg.updatedAt,
        durationMs
      };
    };

    const resolveMainRollup = (g, kids) => {
      if (g.statusDeferred) {
        return {
          effStatus: 'idle',
          effWaiting: false,
          statusSource: g,
          turnStartedAt: null,
          completedAt: 0,
          stoppedAt: 0,
          failedAt: 0,
          statusUpdatedAt: 0,
          lastExecEventAt: 0,
          failureDetail: null,
          activeSubCount: 0,
          errSubCount: 0,
          stoppedSubCount: 0,
          liveKid: null
        };
      }
      const waitingKids = kids.filter(c => c.status === 'waiting');
      const runningKids = kids.filter(c => c.status === 'running');
      const parentExecAt = g.lastExecEventAt || 0;
      const freshTerminalKids = kids.filter(c =>
        (c.status === 'error' || c.status === 'stopped' || c.status === 'completed')
        && (parentExecAt === 0 || (c.lastExecEventAt || 0) > parentExecAt)
      );
      const terminalPrio = { error: 3, stopped: 2, completed: 1 };
      let effStatus = g.status;
      let statusSource = g;
      if (g.status === 'waiting' || waitingKids.length > 0) {
        effStatus = 'waiting';
        statusSource = g.status === 'waiting' ? g : waitingKids[0];
      } else if (g.status === 'running' || runningKids.length > 0) {
        effStatus = 'running';
        statusSource = g.status === 'running' ? g : runningKids[0];
      } else if (freshTerminalKids.length > 0) {
        const picked = freshTerminalKids.slice().sort((a, b) =>
          ((terminalPrio[b.status] || 0) - (terminalPrio[a.status] || 0))
          || ((b.lastExecEventAt || 0) - (a.lastExecEventAt || 0))
          || String(a.threadId || '').localeCompare(String(b.threadId || ''))
        )[0];
        effStatus = picked.status;
        statusSource = picked;
      }
      const effWaiting = effStatus === 'waiting';
      const turnStartedAt = statusSource.turnStartedAt ?? null;
      const completedAt = effStatus === 'completed'
        ? (statusSource.completedAt || g.completedAt || 0)
        : (g.completedAt || 0);
      const stoppedAt = effStatus === 'stopped'
        ? (statusSource.stoppedAt || statusSource.lastExecEventAt || 0)
        : 0;
      const failedAt = effStatus === 'error'
        ? (statusSource.failedAt || statusSource.lastExecEventAt || 0)
        : 0;
      const statusUpdatedAt = statusSource.statusUpdatedAt || g.statusUpdatedAt || 0;
      const lastExecEventAt = Math.max(g.lastExecEventAt || 0, statusSource.lastExecEventAt || 0);
      const failureDetail = effStatus === 'error' && statusSource.failureDetail
        ? { ...statusSource.failureDetail }
        : null;
      return {
        effStatus,
        effWaiting,
        statusSource,
        turnStartedAt,
        completedAt,
        stoppedAt,
        failedAt,
        statusUpdatedAt,
        lastExecEventAt,
        failureDetail,
        activeSubCount: waitingKids.length + runningKids.length,
        errSubCount: kids.filter(c => c.status === 'error').length,
        stoppedSubCount: kids.filter(c => c.status === 'stopped').length,
        liveKid: waitingKids[0] || runningKids[0] || null
      };
    };

    // Build Hierarchical Main Sessions Directory (subagents grouped cleanly under their parent thread)
    const sessionsList = mainGroups.slice(0, 60).map(g => {
      const kids = (g.threadId ? (childrenByRoot.get(g.threadId) || []) : []).slice()
        .sort((a, b) => ((DISPLAY_STATUS_PRIO[b.status] || 0) - (DISPLAY_STATUS_PRIO[a.status] || 0)) || (b.updatedAt - a.updatedAt));
      const subTokens = kids.reduce((s, c) => s + c.tokens, 0);
      const subInput = kids.reduce((s, c) => s + (c.inputTokens || 0), 0);
      const subCached = kids.reduce((s, c) => s + (c.cachedTokens || 0), 0);
      const combInput = (g.inputTokens || 0) + subInput;
      const combCached = (g.cachedTokens || 0) + subCached;
      const combCacheRate = combInput > 0 ? Math.round((combCached / combInput) * 1000) / 10 : 0;
      const subCost = kids.reduce((s, c) => s + c.costUsd, 0);
      const subSaved = kids.reduce((s, c) => s + c.cacheSavedUsd, 0);
      const rollup = resolveMainRollup(g, kids);
      const mainExec = g.execPrimary || g.primary;
      const liveKidExec = rollup.liveKid ? (rollup.liveKid.execPrimary || rollup.liveKid.primary) : null;
      return {
        threadId: g.threadId,
        title: resolveGroupTitle(g),
        ...grillDisplay(g),
        folderName: g.folderName || '',
        model: g.model || g.primary.model || 'Codex',
        updatedAt: kids.reduce((mx, c) => Math.max(mx, c.updatedAt || 0), g.updatedAt),
        totalTokens: g.tokens + subTokens,
        mainTokens: g.tokens,
        subagentTokens: subTokens,
        costUsd: Math.round((g.costUsd + subCost) * 1000) / 1000,
        mainCostUsd: Math.round(g.costUsd * 1000) / 1000,
        subagentCostUsd: Math.round(subCost * 1000) / 1000,
        cacheSavedUsd: Math.round((g.cacheSavedUsd + subSaved) * 1000) / 1000,
        cacheHitRate: combCacheRate,
        mainCacheRate: g.cacheHitRate || 0,
        latestCacheRate: g.latestCacheRate ?? (g.cacheHitRate || 0),
        turnCount: g.turnCount,
        toolCalls: g.toolCalls,
        subagentCount: kids.length,
        activeSubagentCount: rollup.activeSubCount,
        errorSubagentCount: rollup.errSubCount,
        stoppedSubagentCount: rollup.stoppedSubCount,
        subagents: kids.slice(0, 20).map(serializeSubagentItem),
        status: rollup.effStatus,
        ownStatus: g.status,
        turnStartedAt: rollup.turnStartedAt,
        completedAt: rollup.completedAt,
        stoppedAt: rollup.stoppedAt,
        failedAt: rollup.failedAt,
        statusUpdatedAt: rollup.statusUpdatedAt,
        lastExecEventAt: rollup.lastExecEventAt,
        activePhase: g.activePhase || phaseOf(mainExec),
        activeToolName: g.activeTurn ? (mainExec?.lastToolName || '') : (liveKidExec?.lastToolName || ''),
        activeToolLabel: (g.activeTurn ? liveToolLabel(mainExec) : '') || (rollup.liveKid?.activeTurn ? liveToolLabel(liveKidExec) : ''),
        activeTurnStartedAt: g.activeTurn ? (g.turnStartedAt || mainExec?.turnStartAt || g.startedAt || null) : (rollup.liveKid ? (rollup.liveKid.turnStartedAt || liveKidExec?.turnStartAt || rollup.liveKid.startedAt || null) : null),
        waitingForInput: rollup.effWaiting,
        hasError: rollup.effStatus === 'error',
        isStopped: rollup.effStatus === 'stopped',
        failureDetail: rollup.failureDetail
      };
    });

    const sessionUpdatedAt = {};
    for (const g of mainGroups) {
      if (!g.threadId || !UUID_RE.test(g.threadId)) continue;
      const kids = childrenByRoot.get(g.threadId) || [];
      let mx = Number(g.updatedAt) || 0;
      for (const c of kids) {
        const cu = Number(c.updatedAt) || 0;
        if (cu > mx) mx = cu;
      }
      if (mx > 0) sessionUpdatedAt[g.threadId] = Math.round(mx);
    }

    const activeEffectiveState = (() => {
      if (blankUiSession || !activeGroup) {
        return {
          status: 'idle',
          turnStartedAt: null,
          completedAt: 0,
          stoppedAt: 0,
          failedAt: 0,
          statusUpdatedAt: 0,
          lastExecEventAt: 0,
          hasError: false,
          isStopped: false,
          failureDetail: null
        };
      }
      if (soloSubagent) {
        return {
          status: activeGroup.status,
          turnStartedAt: activeGroup.turnStartedAt ?? null,
          completedAt: activeGroup.completedAt || 0,
          stoppedAt: activeGroup.stoppedAt || 0,
          failedAt: activeGroup.failedAt || 0,
          statusUpdatedAt: activeGroup.statusUpdatedAt || 0,
          lastExecEventAt: activeGroup.lastExecEventAt || 0,
          hasError: activeGroup.status === 'error',
          isStopped: activeGroup.status === 'stopped',
          failureDetail: activeGroup.failureDetail ? { ...activeGroup.failureDetail } : null
        };
      }
      const r = resolveMainRollup(activeGroup, activeSubagentsRaw);
      return {
        status: r.effStatus,
        turnStartedAt: r.turnStartedAt,
        completedAt: r.completedAt,
        stoppedAt: r.stoppedAt,
        failedAt: r.failedAt,
        statusUpdatedAt: r.statusUpdatedAt,
        lastExecEventAt: r.lastExecEventAt,
        hasError: r.effStatus === 'error',
        isStopped: r.effStatus === 'stopped',
        failureDetail: r.failureDetail
      };
    })();

    // Build Current Turn Live Steps / Explicit Plan Checklist for In-Conversation & Right Floating Card
    const activeTurnLive = Boolean(activeGroup?.activeTurn);
    const activeWaiting = Boolean(activeGroup?.status === 'waiting' || (activeTurnLive && isWaitingEffective(activeExec)));
    const rawTurnSteps = Array.isArray(activeExec?.turnTools) ? activeExec.turnTools.map(x => ({
      label: x.label, name: x.name, kind: x.kind, status: x.status, durationMs: x.durationMs
    })) : [];
    const ph = activeGroup?.activePhase || activeExec?.activePhase || 'thinking';
    const phaseAct = activeWaiting ? '等待操作确认…' : ph === 'generating' ? '正在流式生成回复' : '深度分析与推理规划';
    const liveTool = [...rawTurnSteps].reverse().find(x => x.status === 'active' && x.name !== 'update_plan')
      || [...rawTurnSteps].reverse().find(x => x.name !== 'update_plan') || null;
    const liveAction = activeTurnLive ? (liveTool?.status === 'active' ? liveTool.label : phaseAct) : (liveTool?.label || '');
    const planList = Array.isArray(activeExec?.turnPlan) && activeExec.turnPlan.length
      ? activeExec.turnPlan.map(x => ({
        label: x.label, name: 'plan', kind: 'Plan',
        status: (activeWaiting && x.status === 'active') ? 'waiting' : x.status,
        durationMs: null
      }))
      : null;
    let stepSource = 'tools';
    let stepItems = [];
    if (planList) {
      stepSource = 'plan';
      stepItems = planList;
    } else {
      const hasActiveToolStep = rawTurnSteps.some(x => x.status === 'active');
      if (activeTurnLive && !hasActiveToolStep) {
        rawTurnSteps.push({ label: phaseAct, name: ph, kind: 'Phase', status: activeWaiting ? 'waiting' : 'active', durationMs: null });
      }
      stepItems = rawTurnSteps.slice(-6);
    }
    const doneSteps = stepItems.filter(x => x.status === 'done').length;
    const totalSteps = stepItems.length;
    const hasInFlight = stepItems.some(x => x.status === 'active' || x.status === 'waiting');
    const stepPct = totalSteps > 0
      ? (activeTurnLive
        ? Math.min(95, Math.max(stepSource === 'plan' ? 8 : 15, Math.round(((doneSteps + (hasInFlight ? 0.5 : 0)) / totalSteps) * 100)))
        : (stepSource === 'plan' ? Math.round((doneSteps / totalSteps) * 100) : 100))
      : (activeTurnLive ? 28 : 0);
    const turnSteps = {
      source: stepSource,
      liveAction,
      items: stepItems,
      doneCount: doneSteps,
      totalCount: totalSteps,
      progressPercent: stepPct,
      waitingForInput: activeWaiting,
      status: activeEffectiveState.status,
      startedAt: activeEffectiveState.turnStartedAt || 0,
      turnStartedAt: activeEffectiveState.turnStartedAt,
      completedAt: activeEffectiveState.completedAt,
      stoppedAt: activeEffectiveState.stoppedAt,
      failedAt: activeEffectiveState.failedAt,
      statusUpdatedAt: activeEffectiveState.statusUpdatedAt,
      failureDetail: activeEffectiveState.failureDetail ? { ...activeEffectiveState.failureDetail } : null
    };

    const ctxWin = active?.contextWindow || 258400;
    const ctxUsed = active?.contextUsed || 0;
    const ctxPct = Math.min(100, Math.round((ctxUsed / ctxWin) * 1000) / 10);
    const ctxHealth = computeContextHealth(active, ctxPct, ctxWin);

    // Per-window freshness merge by plan/pool/window/reset cycle; preserve unexpired official windows & entitlements on matching plan
    const activeQuota = mergeQuotaSnapshots(this.officialQuota, sessionQuotaBundle, nowMs);

    // Combine active main session + its subagents cleanly (unless solo subagent)
    const activeSubItems = activeSubagentsRaw.map(serializeSubagentItem);
    const subRunning = activeSubagentsRaw.filter(g => g.status === 'running').length;
    const subWaiting = activeSubagentsRaw.filter(g => g.status === 'waiting').length;
    const subErrors = activeSubagentsRaw.filter(g => g.status === 'error').length;
    const subStopped = activeSubagentsRaw.filter(g => g.status === 'stopped').length;
    const subDone = Math.max(0, activeSubagentsRaw.length - subRunning - subWaiting - subErrors - subStopped);
    const subTokSum = activeSubagentsRaw.reduce((s, g) => s + g.tokens, 0);
    const subBillSum = activeSubagentsRaw.reduce((s, g) => s + g.billableTokens, 0);
    const subInputSum = activeSubagentsRaw.reduce((s, g) => s + (g.inputTokens || 0), 0);
    const subCachedSum = activeSubagentsRaw.reduce((s, g) => s + (g.cachedTokens || 0), 0);
    const subCostSum = activeSubagentsRaw.reduce((s, g) => s + g.costUsd, 0);
    const subSavedSum = activeSubagentsRaw.reduce((s, g) => s + g.cacheSavedUsd, 0);
    const subReqSum = activeSubagentsRaw.reduce((s, g) => s + g.turnCount, 0);

    const mainTokens = activeGroup?.tokens || 0;
    const mainBillable = activeGroup?.billableTokens || 0;
    const mainInputTokens = activeGroup?.inputTokens || 0;
    const mainCachedTokens = activeGroup?.cachedTokens || 0;
    const mainCostUsd = activeGroup?.costUsd || 0;
    const mainSavedUsd = activeGroup?.cacheSavedUsd || 0;
    const mainReqs = activeGroup?.turnCount || 0;
    const includeSubs = Boolean(activeGroup && !soloSubagent);
    const sessTotalTokens = mainTokens + (includeSubs ? subTokSum : 0);
    const sessBillableTokens = mainBillable + (includeSubs ? subBillSum : 0);
    const sessInputTokens = mainInputTokens + (includeSubs ? subInputSum : 0);
    const sessCachedTokens = mainCachedTokens + (includeSubs ? subCachedSum : 0);
    const sessCostUsd = mainCostUsd + (includeSubs ? subCostSum : 0);
    const sessSavedUsd = mainSavedUsd + (includeSubs ? subSavedSum : 0);
    const sessRequests = mainReqs + (includeSubs ? subReqSum : 0);
    const mainCacheRate = mainInputTokens > 0 ? Math.round((mainCachedTokens / mainInputTokens) * 1000) / 10 : 0;
    const subagentCacheRate = subInputSum > 0 ? Math.round((subCachedSum / subInputSum) * 1000) / 10 : 0;
    const sessionCacheRate = sessInputTokens > 0 ? Math.round((sessCachedTokens / sessInputTokens) * 1000) / 10 : 0;
    const latestCacheRate = activeGroup ? (activeGroup.latestCacheRate ?? mainCacheRate) : 0;

    const gitCwd = isNewChat ? this.newProjectCwd(override?.project) : (!blankUiSession && activeGroup?.cwd);
    const gitInfo = gitCwd
      ? readGitStatusCached(gitCwd, this.gitCache, this.gitInFlight, () => {
          if (!this.stopped) this.emit('update', this.snapshot());
        })
      : null;

    // Cross-session parallel background tasks (other main sessions running/waiting/errored/stopped/recently completed)
    const activeMainId = activeMainGroup?.threadId || activeGroup?.threadId || null;
    const bgPrio = { waiting: 5, running: 4, error: 3, completed: 2, stopped: 1, idle: 0 };
    const buildBackgroundTasksFor = excludeMainId => {
      const items = sessionsList
        .filter(it => it.threadId && it.threadId !== excludeMainId && (it.status === 'waiting' || it.status === 'running' || it.status === 'error' || it.status === 'stopped' || it.status === 'completed'))
        .sort((a, b) => (bgPrio[b.status] - bgPrio[a.status]) || ((b.updatedAt || 0) - (a.updatedAt || 0)))
        .slice(0, 8)
        .map(it => ({
          threadId: it.threadId,
          title: it.title,
          folderName: it.folderName || '',
          status: it.status,
          turnStartedAt: it.turnStartedAt ?? null,
          completedAt: it.completedAt || 0,
          stoppedAt: it.stoppedAt || 0,
          failedAt: it.failedAt || 0,
          statusUpdatedAt: it.statusUpdatedAt || 0,
          lastExecEventAt: it.lastExecEventAt || 0,
          hasError: it.status === 'error',
          isStopped: it.status === 'stopped',
          failureDetail: it.failureDetail ? { ...it.failureDetail } : null,
          activePhase: it.activePhase || 'idle',
          activeToolName: it.activeToolName || '',
          activeToolLabel: it.activeToolLabel || '',
          waitingForInput: Boolean(it.waitingForInput),
          activeSubagentCount: it.activeSubagentCount || 0,
          activeTurnStartedAt: it.activeTurnStartedAt || null,
          updatedAt: it.updatedAt || 0
        }));
      return {
        runningCount: items.filter(x => x.status === 'running').length,
        waitingCount: items.filter(x => x.status === 'waiting').length,
        errorCount: items.filter(x => x.status === 'error').length,
        stoppedCount: items.filter(x => x.status === 'stopped').length,
        completedCount: items.filter(x => x.status === 'completed').length,
        liveCount: items.filter(x => x.status === 'running' || x.status === 'waiting').length,
        items
      };
    };
    const backgroundTasks = buildBackgroundTasksFor(activeMainId);

    // Lightweight visible-UI context emitted ONLY when stats lock targets a different conversation than the visible window (no recursive snapshot)
    const uiContext = (() => {
      if (!effectiveLockedId) return null;
      const hasExplicitUi = hasOverride && ('uiThreadId' in override || 'uiIsNewChat' in override);
      const uiTidRaw = hasExplicitUi
        ? (typeof override.uiThreadId === 'string' && UUID_RE.test(override.uiThreadId) ? override.uiThreadId : null)
        : (!overrideIsolated && this.uiThreadId && UUID_RE.test(this.uiThreadId) ? this.uiThreadId : null);
      const uiNew = hasExplicitUi
        ? Boolean(override.uiIsNewChat && !uiTidRaw)
        : (!overrideIsolated && Boolean(this.uiIsNewChat && !uiTidRaw));
      if (!uiNew && !uiTidRaw) return null;
      const uiTitleOverride = hasExplicitUi && typeof override.uiTitle === 'string' ? override.uiTitle.trim() : '';
      let uiMainGrp = null;
      if (!uiNew && uiTidRaw) {
        const hit = mainGroups.find(g => g.threadId === uiTidRaw) || groupById.get(uiTidRaw) || null;
        uiMainGrp = hit ? (hit.isSubagent ? resolveRootMain(hit) : hit) : null;
      }
      const uiMainId = uiNew ? null : (uiMainGrp?.threadId || uiTidRaw || null);
      if (!uiNew && ((uiTidRaw && uiTidRaw === effectiveLockedId) || (uiMainId && uiMainId === (activeGroup?.threadId || activeMainId)))) return null;
      const uiBlank = Boolean(uiNew || !uiMainGrp);
      const uiTitle = uiBlank ? (uiTitleOverride || (uiNew ? '新对话' : '同步当前对话')) : resolveGroupTitle(uiMainGrp);
      const uiSubsRaw = (!uiBlank && uiMainGrp?.threadId)
        ? orderSubagentTree(uiMainGrp.threadId, (childrenByRoot.get(uiMainGrp.threadId) || []).slice())
        : [];
      const uiSubItems = uiBlank ? [] : uiSubsRaw.map(serializeSubagentItem);
      const uRun = uiSubsRaw.filter(g => g.status === 'running').length;
      const uWait = uiSubsRaw.filter(g => g.status === 'waiting').length;
      const uErr = uiSubsRaw.filter(g => g.status === 'error').length;
      const uStop = uiSubsRaw.filter(g => g.status === 'stopped').length;
      const uDone = Math.max(0, uiSubsRaw.length - uRun - uWait - uErr - uStop);
      const uTok = uiSubsRaw.reduce((a, g) => a + g.tokens, 0);
      const uBill = uiSubsRaw.reduce((a, g) => a + g.billableTokens, 0);
      const uIn = uiSubsRaw.reduce((a, g) => a + (g.inputTokens || 0), 0);
      const uCch = uiSubsRaw.reduce((a, g) => a + (g.cachedTokens || 0), 0);
      const uCost = uiSubsRaw.reduce((a, g) => a + g.costUsd, 0);
      const uSav = uiSubsRaw.reduce((a, g) => a + g.cacheSavedUsd, 0);
      return {
        threadId: uiMainId,
        isNewChat: uiNew,
        title: uiTitle,
        compactSignal: uiBlank ? null : cloneCompactSignal(uiMainGrp?.compactSignal),
        subagents: {
          parentThreadId: uiMainId,
          parentTitle: uiTitle,
          lockedSubagentId: null,
          totalCount: uiBlank ? 0 : uiSubsRaw.length,
          runningCount: uiBlank ? 0 : uRun,
          waitingCount: uiBlank ? 0 : uWait,
          errorCount: uiBlank ? 0 : uErr,
          stoppedCount: uiBlank ? 0 : uStop,
          doneCount: uiBlank ? 0 : uDone,
          mainTokens: uiBlank ? 0 : (uiMainGrp?.tokens || 0),
          mainCostUsd: uiBlank ? 0 : Math.round((uiMainGrp?.costUsd || 0) * 1000) / 1000,
          totalTokens: uiBlank ? 0 : uTok,
          billableTokens: uiBlank ? 0 : uBill,
          totalCostUsd: uiBlank ? 0 : Math.round(uCost * 1000) / 1000,
          cacheSavedUsd: uiBlank ? 0 : Math.round(uSav * 1000) / 1000,
          cacheHitRate: (!uiBlank && uIn > 0) ? Math.round((uCch / uIn) * 1000) / 10 : 0,
          items: uiSubItems.slice(0, 48)
        },
        backgroundTasks: buildBackgroundTasksFor(uiMainId)
      };
    })();

    // Scope-invariant global career telemetry for companion progression & monotonic honors
    let careerActiveDays = 0;
    for (const gb of globalDailyMap.values()) {
      if ((gb.tokens || 0) > 0 || (gb.requests || 0) > 0) careerActiveDays += 1;
    }
    let careerStreak = 0;
    for (let i = 0; i < 365; i++) {
      const k = localDay(nowMs - i * 86400000);
      const gb = globalDailyMap.get(k);
      const has = Boolean(gb && ((gb.tokens || 0) > 0 || (gb.requests || 0) > 0));
      if (has) careerStreak += 1;
      else if (i === 0) continue;
      else break;
    }
    let careerSavedUsd = 0, careerToolCalls = 0, careerCompactions = 0, careerNightReqs = 0, careerPeakSpeed = 0, careerBestCache = 0;
    for (const g of threadGroups) {
      careerSavedUsd += g.cacheSavedUsd || 0;
      careerToolCalls += g.toolCalls || 0;
      careerCompactions += g.compactions || 0;
      if ((g.inputTokens || 0) >= 20000 && (g.cacheHitRate || 0) > careerBestCache) careerBestCache = g.cacheHitRate;
      if (g.responses.size > 0) {
        for (const r of g.responses.values()) {
          const tsMs = Number.isFinite(r.tsMs) ? r.tsMs : (r.timestamp ? Date.parse(r.timestamp) : NaN);
          if (Number.isFinite(tsMs)) {
            const h = new Date(tsMs).getHours();
            if (h >= 0 && h < 5) careerNightReqs += 1;
          }
          if (Number.isFinite(r.speed) && r.speed >= 1.2 && r.speed < 500 && r.speed > careerPeakSpeed) {
            careerPeakSpeed = r.speed;
          }
        }
      }
      if (g.hasUnreconciledLegacy) {
        const lp = g.canonicalLegacyParser || g.primary;
        if (lp.legacyNightRequests > 0) {
          careerNightReqs += lp.legacyNightRequests;
        } else if (g.responses.size === 0) {
          for (const th of lp.turnHistory) {
            if (th.timestamp) {
              const tsMs = Date.parse(th.timestamp);
              if (Number.isFinite(tsMs)) {
                const h = new Date(tsMs).getHours();
                if (h >= 0 && h < 5) careerNightReqs += 1;
              }
            }
          }
        }
        if (Number.isFinite(lp.legacyPeakSpeed) && lp.legacyPeakSpeed >= 1.2 && lp.legacyPeakSpeed < 500 && lp.legacyPeakSpeed > careerPeakSpeed) {
          careerPeakSpeed = lp.legacyPeakSpeed;
        }
        if (g.responses.size === 0) {
          for (const th of lp.turnHistory) {
            if (Number.isFinite(th.speed) && th.speed >= 1.2 && th.speed < 500 && th.speed > careerPeakSpeed) {
              careerPeakSpeed = th.speed;
            }
          }
        }
      }
    }
    const career = {
      activeDays: careerActiveDays,
      streakDays: careerStreak,
      totalCacheSavedUsd: Math.round(careerSavedUsd * 100) / 100,
      totalSessions: mainGroups.length,
      totalSubagents: subagentGroupsAll.length,
      totalToolCalls: careerToolCalls,
      totalCompactions: careerCompactions,
      nightRequests: careerNightReqs,
      peakSpeed: Math.round(careerPeakSpeed * 10) / 10,
      bestCacheRate: Math.round(careerBestCache * 10) / 10
    };

    const sessionTitle = blankUiSession
      ? (overrideTitle || (isNewChat ? '新对话' : '同步当前对话'))
      : resolveGroupTitle(activeGroup);
    const fallbackModel = active?.model || modelRows[0]?.model || allParsers.find(p => p.model)?.model || 'Codex';

    const sideTidRaw = (hasOverride && typeof override.sideThreadId === 'string' && UUID_RE.test(override.sideThreadId))
      ? override.sideThreadId
      : null;
    let sideSession = null;
    if (sideTidRaw && sideTidRaw !== activeMainId && sideTidRaw !== (activeGroup?.threadId || null)) {
      const sg = groupById.get(sideTidRaw) || null;
      if (sg && sg.primary) {
        const sp = sg.primary;
        const sExec = sg.execPrimary || sp;
        const sKids = (!sg.isSubagent && sg.threadId) ? (childrenByRoot.get(sg.threadId) || []) : [];
        const sRollup = !sg.isSubagent ? resolveMainRollup(sg, sKids) : null;
        const sStatus = sRollup ? sRollup.effStatus : sg.status;
        const sTurnStartedAt = sRollup ? sRollup.turnStartedAt : (sg.turnStartedAt ?? null);
        const sCompletedAt = sRollup ? sRollup.completedAt : (sg.completedAt || 0);
        const sStoppedAt = sRollup ? sRollup.stoppedAt : (sg.stoppedAt || 0);
        const sFailedAt = sRollup ? sRollup.failedAt : (sg.failedAt || 0);
        const sStatusUpdatedAt = sRollup ? sRollup.statusUpdatedAt : (sg.statusUpdatedAt || 0);
        const sFailureDetail = sRollup ? sRollup.failureDetail : (sg.failureDetail ? { ...sg.failureDetail } : null);
        const sCtxWin = sp.contextWindow || 258400;
        const sCtxUsed = sp.contextUsed || 0;
        const sCtxPct = sCtxWin > 0 ? Math.min(100, Math.round((sCtxUsed / sCtxWin) * 1000) / 10) : 0;
        const sIn = sg.inputTokens || 0;
        const sCached = sg.cachedTokens || 0;
        const sCacheRate = sIn > 0 ? Math.round((sCached / sIn) * 1000) / 10 : null;
        const sSpeed = Number.isFinite(sp.lastSpeed) && sp.lastSpeed > 0 ? sp.lastSpeed : 0;
        const sHasContext = Boolean(sCtxUsed > 0 || sIn > 0 || (sg.turnCount || 0) > 0 || (sg.responses?.size || 0) > 0);
        sideSession = {
          threadId: sg.threadId,
          hasContext: sHasContext,
          contextUsed: sCtxUsed,
          contextWindow: sCtxWin,
          contextPercent: sCtxPct,
          contextStatus: contextStatus(sCtxPct, sCtxWin),
          sessionCacheRate: sCacheRate,
          cacheHitRate: sCacheRate,
          speed: sSpeed,
          speedStatus: speedStatus(sSpeed),
          status: sStatus,
          turnStartedAt: sTurnStartedAt,
          completedAt: sCompletedAt,
          stoppedAt: sStoppedAt,
          failedAt: sFailedAt,
          statusUpdatedAt: sStatusUpdatedAt,
          hasError: sStatus === 'error',
          isStopped: sStatus === 'stopped',
          failureDetail: sFailureDetail,
          activePhase: sg.activePhase || phaseOf(sExec),
          activeTurn: Boolean(sg.activeTurn),
          waitingForInput: Boolean(sStatus === 'waiting' || (sg.activeTurn && isWaitingEffective(sExec))),
          errorCount: sg.errorCalls || 0,
          updatedAt: sg.updatedAt || 0
        };
      }
    }

    return {
      mode: 'live',
      source: (overrideTid || effectiveLockedId || isNewChat || this.uiThreadId || this.uiIsNewChat || this.selectedThreadId) ? 'codex-desktop' : 'codex-local',
      generatedAt: nowMs,
      sessionCount: mainGroups.length,
      subagentTotalCount: subagentGroupsAll.length,
      lockedThreadId: effectiveLockedId,
      sideSession,
      git: gitInfo,
      today: {
        total: todayUsage.total_tokens,
        billable: Math.max(0, todayUsage.total_tokens - (todayUsage.cached_input_tokens || 0)),
        input: todayUsage.input_tokens,
        cached: todayUsage.cached_input_tokens,
        output: todayUsage.output_tokens,
        reasoning: todayUsage.reasoning_output_tokens,
        requests: todayRequests,
        cacheHitRate: todayUsage.input_tokens > 0 ? Math.round((todayUsage.cached_input_tokens / todayUsage.input_tokens) * 1000) / 10 : 0,
        costUsd: Math.round(todayCostUsd * 1000) / 1000,
        cacheSavedUsd: Math.round(todayCacheSavedUsd * 1000) / 1000
      },
      session: {
        threadId: blankUiSession ? (pendingSelectedTid || null) : (activeGroup?.threadId || null),
        isNewChat: Boolean(isNewChat),
        parentThreadId: blankUiSession ? null : (activeGroup?.parentThreadId || null),
        parentTitle: !blankUiSession && activeMainGroup && activeMainGroup !== activeGroup ? resolveGroupTitle(activeMainGroup) : '',
        isSubagent: blankUiSession ? false : Boolean(activeGroup?.isSubagent),
        agentNickname: blankUiSession ? '' : (activeGroup?.agentNickname || ''),
        agentPath: blankUiSession ? '' : (activeGroup?.agentPath || ''),
        title: sessionTitle,
        ...(!blankUiSession && grillDisplay(activeGroup)),
        folderName: blankUiSession ? '' : (activeGroup?.folderName || ''),
        model: fallbackModel,
        totalTokens: blankUiSession ? 0 : sessTotalTokens,
        billableTokens: blankUiSession ? 0 : sessBillableTokens,
        mainTokens: blankUiSession ? 0 : mainTokens,
        subagentTokens: (!blankUiSession && includeSubs) ? subTokSum : 0,
        requests: blankUiSession ? 0 : sessRequests,
        costUsd: blankUiSession ? 0 : Math.round(sessCostUsd * 1000) / 1000,
        mainCostUsd: blankUiSession ? 0 : Math.round(mainCostUsd * 1000) / 1000,
        subagentCostUsd: blankUiSession ? 0 : Math.round((includeSubs ? subCostSum : 0) * 1000) / 1000,
        cacheSavedUsd: blankUiSession ? 0 : Math.round(sessSavedUsd * 1000) / 1000,
        subagentCount: (!blankUiSession && includeSubs) ? activeSubagentsRaw.length : 0,
        activeSubagentCount: (!blankUiSession && includeSubs) ? (subRunning + subWaiting) : 0,
        compactions: blankUiSession ? 0 : (activeGroup?.compactions || 0),
        compactSignal: blankUiSession ? null : cloneCompactSignal(activeGroup?.compactSignal),
        status: activeEffectiveState.status,
        turnStartedAt: activeEffectiveState.turnStartedAt,
        completedAt: activeEffectiveState.completedAt,
        stoppedAt: activeEffectiveState.stoppedAt,
        failedAt: activeEffectiveState.failedAt,
        statusUpdatedAt: activeEffectiveState.statusUpdatedAt,
        lastExecEventAt: activeEffectiveState.lastExecEventAt,
        hasError: activeEffectiveState.hasError,
        isStopped: activeEffectiveState.isStopped,
        failureDetail: activeEffectiveState.failureDetail,
        activeTurn: blankUiSession ? false : activeTurnLive,
        activeTurnStartedAt: blankUiSession ? null : (activeEffectiveState.turnStartedAt || activeExec?.turnStartAt || null),
        activePhase: blankUiSession ? 'idle' : (activeGroup?.activePhase || phaseOf(activeExec)),
        waitingForInput: blankUiSession ? false : activeWaiting,
        turnSteps: blankUiSession ? { items: [], doneCount: 0, totalCount: 0, progressPercent: 0, waitingForInput: false, status: 'idle', startedAt: 0, turnStartedAt: null, completedAt: 0, stoppedAt: 0, failedAt: 0, statusUpdatedAt: 0, failureDetail: null } : turnSteps,
        runningToolsCount: blankUiSession ? 0 : (activeTurnLive ? (activeExec?.runningTools?.size || 0) : 0),
        toolKind: blankUiSession ? null : (activeExec?.lastToolKind || null),
        activeToolName: blankUiSession ? null : (activeTurnLive ? (activeExec?.lastToolName || null) : null),
        activeToolLabel: blankUiSession ? '' : (activeTurnLive ? liveToolLabel(activeExec) : ''),
        contextUsed: blankUiSession ? 0 : ctxUsed,
        contextWindow: blankUiSession ? 258400 : ctxWin,
        contextPercent: blankUiSession ? 0 : ctxPct,
        contextStatus: blankUiSession ? 'normal' : contextStatus(ctxPct, ctxWin),
        contextHealth: blankUiSession ? { status: 'healthy', advice: '待命就绪 · 新对话', alerts: [] } : ctxHealth,
        contextBreakdown: blankUiSession ? { uncached: 0, cached: 0, output: 0, reasoning: 0, remaining: 258400 } : (active?.contextBreakdown || { uncached: 0, cached: 0, output: 0, reasoning: 0, remaining: Math.max(0, ctxWin - ctxUsed) }),
        cacheHitRate: blankUiSession ? 0 : sessionCacheRate,
        sessionCacheRate: blankUiSession ? 0 : sessionCacheRate,
        mainCacheRate: blankUiSession ? 0 : mainCacheRate,
        subagentCacheRate: blankUiSession ? 0 : (includeSubs ? subagentCacheRate : 0),
        latestCacheRate: blankUiSession ? 0 : latestCacheRate,
        speed: blankUiSession ? 0 : (active?.lastSpeed || 0),
        speedStatus: blankUiSession ? 'idle' : speedStatus(active?.lastSpeed || 0),
        firstTokenMs: blankUiSession ? null : (active?.lastFirstTokenMs ?? null),
        durationMs: blankUiSession ? null : (active?.lastDurationMs ?? null),
        turnHistory: blankUiSession ? [] : (active?.turnHistory || []),
        completedTurns: blankUiSession ? [] : (active?.completedTurns || []),
        totalCompletedTurns: blankUiSession ? 0 : Math.max(active?.completedTurnCount || 0, (active?.completedTurns || []).length)
      },
      subagents: {
        parentThreadId: blankUiSession ? (pendingSelectedTid || null) : (activeMainGroup?.threadId || null),
        parentTitle: blankUiSession ? sessionTitle : resolveGroupTitle(activeMainGroup),
        lockedSubagentId: (!blankUiSession && effectiveLockedId && soloSubagent) ? activeGroup.threadId : null,
        totalCount: blankUiSession ? 0 : activeSubagentsRaw.length,
        runningCount: blankUiSession ? 0 : subRunning,
        waitingCount: blankUiSession ? 0 : subWaiting,
        errorCount: blankUiSession ? 0 : subErrors,
        stoppedCount: blankUiSession ? 0 : subStopped,
        doneCount: blankUiSession ? 0 : subDone,
        mainTokens: blankUiSession ? 0 : (activeMainGroup?.tokens || 0),
        mainCostUsd: blankUiSession ? 0 : Math.round((activeMainGroup?.costUsd || 0) * 1000) / 1000,
        totalTokens: blankUiSession ? 0 : subTokSum,
        billableTokens: blankUiSession ? 0 : subBillSum,
        totalCostUsd: blankUiSession ? 0 : Math.round(subCostSum * 1000) / 1000,
        cacheSavedUsd: blankUiSession ? 0 : Math.round(subSavedSum * 1000) / 1000,
        cacheHitRate: blankUiSession ? 0 : subagentCacheRate,
        items: blankUiSession ? [] : activeSubItems.slice(0, 48)
      },
      backgroundTasks,
      ...(uiContext ? { uiContext } : {}),
      career,
      quota: activeQuota,
      quotaError: this.quotaError,
      tiboReset: this.tiboReset,
      trend: {
        days7: buildDays(7),
        days30: buildDays(30),
        heatmap365: buildDays(365),
        weeklyCycles: buildWeeklyCycles(activeQuota, 6),
        hourly24,
        peakHour
      },
      projects,
      models: modelRows,
      requests: reqRows,
      tools: {
        totalCalls: allToolEvents.length,
        errorCalls: errorToolCalls,
        byName: toolsByName,
        byAction: toolsByAction,
        recent: recentTools,
        hotspots: {
          errors: errorHotspots,
          slow: slowHotspots
        }
      },
      sessionsList,
      sessionUpdatedAt
    };
  }

  hasParserForThread(threadId) {
    if (typeof threadId !== 'string' || !UUID_RE.test(threadId)) return false;
    for (const p of this.parsers.values()) {
      if (p.threadId === threadId) return true;
    }
    return false;
  }

  // Only resolve unique names among known main workspaces. Never accept a path
  // supplied by a webview or guess from the most recently opened conversation.
  newProjectCwd(project) {
    if (!project || typeof project !== 'string') return '';
    const matches = new Set();
    for (const p of this.parsers.values()) {
      if (p.cwd && !p.isSubagent && !p.parentThreadId && path.basename(p.cwd) === project) matches.add(p.cwd);
    }
    return matches.size === 1 ? [...matches][0] : '';
  }

  resolveActiveCwd(overrideThreadId = null) {
    if (overrideThreadId && typeof overrideThreadId === 'object') {
      const lockTid = typeof overrideThreadId.lockedThreadId === 'string' && UUID_RE.test(overrideThreadId.lockedThreadId)
        ? overrideThreadId.lockedThreadId
        : null;
      if (lockTid) {
        const allP = [...this.parsers.values()].sort((a, b) => (b.updatedAt || b.mtimeMs) - (a.updatedAt || a.mtimeMs));
        const hit = allP.find(p => p.threadId === lockTid && p.cwd);
        return hit?.cwd || '';
      }
      if (overrideThreadId.isNewChat) return this.newProjectCwd(overrideThreadId.project);
      if (typeof overrideThreadId.threadId === 'string' && UUID_RE.test(overrideThreadId.threadId)) {
        const tid = overrideThreadId.threadId;
        const allP = [...this.parsers.values()].sort((a, b) => (b.updatedAt || b.mtimeMs) - (a.updatedAt || a.mtimeMs));
        const mainHit = allP.find(p => p.threadId === tid && !p.isSubagent && p.cwd);
        if (mainHit?.cwd) return mainHit.cwd;
        const anyHit = allP.find(p => p.threadId === tid && p.cwd);
        return anyHit?.cwd || '';
      }
      if (overrideThreadId.isolated) return '';
      overrideThreadId = null;
    }
    if (overrideThreadId === '__new_chat__' || (!overrideThreadId && !this.lockedThreadId && this.uiIsNewChat)) {
      return '';
    }
    const allParsers = [...this.parsers.values()].sort((a, b) => (b.updatedAt || b.mtimeMs) - (a.updatedAt || a.mtimeMs));
    const findCwdForTid = tid => {
      if (!tid) return '';
      const hit = allParsers.find(p => p.threadId === tid && p.cwd);
      return hit?.cwd || '';
    };
    if (overrideThreadId && UUID_RE.test(overrideThreadId)) {
      const mainHit = allParsers.find(p => p.threadId === overrideThreadId && !p.isSubagent && p.cwd);
      if (mainHit?.cwd) return mainHit.cwd;
      return findCwdForTid(overrideThreadId);
    }
    if (this.lockedThreadId) {
      const c = findCwdForTid(this.lockedThreadId);
      if (c) return c;
    }
    const targetTid = this.uiThreadId || this.selectedThreadId;
    if (targetTid) {
      const mainHit = allParsers.find(p => p.threadId === targetTid && !p.isSubagent && p.cwd);
      if (mainHit?.cwd) return mainHit.cwd;
      const anyHit = findCwdForTid(targetTid);
      if (anyHit) return anyHit;
      if (this.uiThreadId) return '';
    }
    const mainWithCwd = allParsers.find(p => !p.isSubagent && !p.parentThreadId && p.cwd);
    if (mainWithCwd?.cwd) return mainWithCwd.cwd;
    return allParsers.find(p => p.cwd)?.cwd || '';
  }

  async getActiveGitDiff(overrideThreadId = null) {
    const cwd = this.resolveActiveCwd(overrideThreadId);
    return cwd ? readGitDiffStatAsync(cwd, this.gitDiffCache, this.gitDiffInFlight) : { ok: false, cwd: '', files: [], totalAdd: 0, totalDel: 0, branch: '' };
  }

  async getActiveFileDiff(relPath, overrideThreadId = null) {
    const cwd = this.resolveActiveCwd(overrideThreadId);
    return cwd ? readGitFileDiffAsync(cwd, relPath) : { ok: false, path: String(relPath || ''), error: 'no-cwd' };
  }

  // Pure in-memory on-demand cross-session search (zero disk index, zero snapshot leakage)
  async searchSessions(rawQuery, opts = {}) {
    const t0 = Date.now();
    const query = String(rawQuery || '').trim().slice(0, 120);
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    if (!tokens.length) return { query: '', items: [], scannedCount: 0, elapsedMs: 0 };

    const limit = Math.min(24, Math.max(1, Number(opts.limit) || 16));
    const projFilter = String(opts.project || '').trim().toLowerCase();
    const budgetMs = Math.min(1500, Math.max(200, Number(opts.budgetMs) || 800));
    const maxScan = Math.min(512, Math.max(60, Number(opts.maxScan) || 512));
    // Exclude subagents and deduplicate paginated rollout files by canonical threadId
    const seenTid = new Set();
    const allParsers = [];
    for (const p of [...this.parsers.values()]
      .filter(p => !p.isSubagent && !p.parentThreadId)
      .sort((a, b) => (b.updatedAt || b.mtimeMs) - (a.updatedAt || a.mtimeMs))) {
      const key = p.threadId || p.filename;
      if (seenTid.has(key)) continue;
      seenTid.add(key);
      allParsers.push(p);
    }
    const parsers = allParsers.slice(0, maxScan);
    const cappedByFiles = allParsers.length > maxScan;
    let budgetHit = false;
    let limitHit = false;

    const resolveTitle = p => (p.threadId && this.titleIndex.get(p.threadId))
      || p.title
      || (p.folderName ? `${p.folderName} 会话` : 'Codex 会话');

    const items = [];
    let scannedCount = 0;

    for (const p of parsers) {
      if (items.length >= limit) { limitHit = true; break; }
      if (Date.now() - t0 >= budgetMs) { budgetHit = true; break; }
      const folder = p.folderName || (p.cwd ? path.basename(p.cwd) : '') || '';
      if (projFilter && !folder.toLowerCase().includes(projFilter)) continue;
      scannedCount += 1;
      const title = resolveTitle(p);
      let hitsInSession = 0;

      // 1. Check session title + folder quick match
      const metaText = `${title} ${folder}`.trim();
      const metaSnip = extractSearchSnippet(metaText, tokens);
      if (metaSnip) {
        items.push({
          threadId: p.threadId || null,
          title,
          folderName: folder,
          role: 'title',
          updatedAt: p.updatedAt || Math.round(p.mtimeMs || 0),
          snippet: metaSnip
        });
        hitsInSession += 1;
      }

      // 2. On-demand streaming scan of JSONL body (up to 4 MiB per file, skipping developer prompts)
      if (hitsInSession >= 2 || items.length >= limit) continue;
      let handle;
      try {
        handle = await fsp.open(p.filename, 'r');
        const st = await handle.stat();
        const readBytes = Math.min(st.size, 4 * 1024 * 1024);
        if (readBytes <= 0) continue;
        const buf = Buffer.alloc(readBytes);
        const { bytesRead } = await handle.read(buf, 0, readBytes, st.size - readBytes);
        const text = buf.subarray(0, bytesRead).toString('utf8');
        const lines = text.split('\n');
        // Scan from newest to oldest inside the session for fresher context hits
        for (let i = lines.length - 1; i >= 0; i--) {
          if (hitsInSession >= 2) break;
          if (items.length >= limit) { limitHit = true; break; }
          if (Date.now() - t0 >= budgetMs) { budgetHit = true; break; }
          const line = lines[i];
          if (!line || line.length < 12) continue;
          // Fast pre-check before JSON.parse
          const lowLine = line.toLowerCase();
          if (!lowLine.includes(tokens[0])) continue;
          let row;
          try { row = JSON.parse(line); } catch { continue; }
          const pl = row?.payload;
          if (!pl || typeof pl !== 'object') continue;
          let role = '';
          let body = '';
          if (row.type === 'response_item' && pl.type === 'message' && (pl.role === 'user' || pl.role === 'assistant')) {
            role = pl.role;
            if (Array.isArray(pl.content)) {
              body = pl.content
                .filter(c => c && (c.type === 'input_text' || c.type === 'output_text' || typeof c.text === 'string'))
                .map(c => String(c.text || ''))
                .join('\n');
            } else if (typeof pl.content === 'string') {
              body = pl.content;
            }
          } else if (row.type === 'event_msg' && pl.type === 'user_message' && typeof pl.message === 'string') {
            role = 'user';
            body = pl.message;
          } else if (row.type === 'response_item' && (pl.type === 'function_call_output' || pl.type === 'custom_tool_call_output') && typeof pl.output === 'string') {
            const head = pl.output.slice(0, 240);
            if (pl.is_error || pl.error || /error|failed|exception|exit code [1-9]/i.test(head)) {
              role = 'error';
              body = pl.output.slice(0, 3000);
            }
          }
          if (!body) continue;
          // Skip injected system boilerplate
          if (role === 'user' && /^\s*<(?:environment_context|permissions|collaboration_mode|INSTRUCTIONS)/i.test(body)) continue;
          const snip = extractSearchSnippet(body, tokens);
          if (!snip) continue;
          const ts = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : NaN;
          items.push({
            threadId: p.threadId || null,
            title,
            folderName: folder,
            role,
            updatedAt: Number.isFinite(ts) ? ts : (p.updatedAt || Math.round(p.mtimeMs || 0)),
            snippet: snip
          });
          hitsInSession += 1;
        }
      } catch {}
      finally { await handle?.close(); }
    }

    return {
      query,
      items: items.slice(0, limit),
      scannedCount,
      totalCandidates: allParsers.length,
      truncated: budgetHit || cappedByFiles || limitHit,
      budgetHit,
      cappedByFiles,
      elapsedMs: Date.now() - t0
    };
  }
}

module.exports = {
  CodexDataEngine,
  SessionFileParser,
  SESSION_CACHE_VERSION,
  classifyExecAbortOrError,
  sanitizeFailureReason,
  sanitizeTaskGoal,
  discoverJsonl,
  readOfficialQuota,
  canonicalRepoKey,
  parsePorcelainZ,
  parseNumstatZ,
  readGitStatusAsync,
  readGitStatusCached,
  readGitDiffStatAsync,
  readGitDiffStatCached,
  readGitFileDiffAsync,
  getDefaultExportDir,
  saveExportFileAtomic,
  resolveSafeExportPath,
  computeContextHealth,
  codexHome,
  localDay,
  parseUsage,
  estimateUsageCost,
  speedStatus,
  contextStatus,
  describeQuotaWindow,
  normalizeQuotaWindows,
  recomputeQuotaSnapshot,
  collectSessionQuotaBundle,
  mergeQuotaSnapshots,
  normalizeTiboReset,
  fetchTiboResetForecast
};
