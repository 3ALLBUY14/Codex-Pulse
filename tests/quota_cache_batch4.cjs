'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const {
  CodexDataEngine,
  normalizeQuotaWindows,
  mergeQuotaSnapshots
} = require('../host/codex-data.cjs');

// Load buildResetPrediction from src/optics-vial.js and resolveResetPred from src/workbench-modal.js in isolated VM sandboxes
function loadFrontendPredictors() {
  const root = path.join(__dirname, '..');
  const opticsSrc = fs.readFileSync(path.join(root, 'src', 'optics-vial.js'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(root, 'src', 'workbench-modal.js'), 'utf8');

  // Extract optics-vial helper block (clamp, fmtResetClock, fmtCountdown, describeWindowMeta, buildResetPrediction)
  const opticsSandbox = {
    window: {},
    document: { createElement: () => ({}), head: null, documentElement: {} },
    Date, Math, Number, String, Array, Object, Boolean, Set, Map, JSON
  };
  vm.runInNewContext(opticsSrc, opticsSandbox);
  const buildResetPrediction = opticsSandbox.window.__CodexPulseOptics?.buildResetPrediction;
  assert.equal(typeof buildResetPrediction, 'function', 'src/optics-vial.js must export buildResetPrediction');

  // Extract resolveResetPred cleanly from src/workbench-modal.js
  const startIdx = modalSrc.indexOf('function fmtResetClockLocal(');
  const endIdx = modalSrc.indexOf('class WorkbenchModalController');
  assert.ok(startIdx > 0 && endIdx > startIdx, 'must locate resolveResetPred in workbench-modal.js');
  const modalSnippet = `
    const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, Number(v) || 0));
    ${modalSrc.slice(startIdx, endIdx)}
    resolveResetPred;
  `;
  const resolveResetPred = vm.runInNewContext(modalSnippet, { Date, Math, Number, String, Array, Object, Boolean });
  assert.equal(typeof resolveResetPred, 'function');
  return { buildResetPrediction, resolveResetPred };
}

// P1-16: Per-window quota merge by plan/window/reset cycle preserving unexpired official windows & entitlements
async function testQuotaMergePerWindowAndEntitlements() {
  const nowMs = Date.UTC(2026, 11, 20, 12, 0, 0);
  const official = normalizeQuotaWindows([
    { percent: 99, minutes: 300, reset: nowMs - 2 * 60000 },          // expired 5h (2 min ago)
    { percent: 80, minutes: 10080, reset: nowMs + 4 * 86400000 }      // unexpired weekly (20% rem)
  ], 'prolite', nowMs - 5 * 60000, 'official', {
    resetCredits: { availableCount: 1, credits: [{ id: 'rc1', title: 'Full reset', expiresAt: nowMs + 5 * 86400000 }] },
    extraPools: [{ limitId: 'codex_spark', limitName: 'Spark', _rawSamples: [{ percent: 30, minutes: 300, reset: nowMs + 2 * 3600000 }], windows: [] }]
  }, nowMs);
  const session = normalizeQuotaWindows([
    { percent: 1, minutes: 300, reset: nowMs + 298 * 60000 }          // fresh new-cycle 5h (1% used -> 99% rem)
  ], 'prolite', nowMs - 10000, 'session', null, nowMs);

  const merged = mergeQuotaSnapshots(official, session, nowMs);
  assert.equal(merged.plan, 'prolite');
  assert.equal(merged.windows.length, 2);
  const w5 = merged.windows.find(w => w.minutes === 300);
  const ww = merged.windows.find(w => w.minutes === 10080);
  assert.equal(w5.usedPercent, 1, 'expired official 5h must NOT override fresh new-cycle session 5h');
  assert.equal(w5.remainingPercent, 99);
  assert.equal(ww.usedPercent, 80, 'unexpired official weekly window (20% rem) must be preserved');
  assert.equal(ww.remainingPercent, 20);
  assert.equal(merged.resetCredits?.availableCount, 1, 'official resetCredits must be preserved');
  assert.equal(merged.extraPools?.length, 1, 'live official extraPools must be preserved');

  // Expired windows with NO newer session sample -> dropped (awaiting sync, never fake active low quota)
  const allExpired = normalizeQuotaWindows([
    { percent: 99, minutes: 300, reset: nowMs - 3 * 60000 },
    { percent: 98, minutes: 10080, reset: nowMs - 5 * 60000 }
  ], 'prolite', nowMs - 10 * 60000, 'official', null, nowMs);
  const emptyMerged = mergeQuotaSnapshots(allExpired, null, nowMs);
  assert.equal(emptyMerged.windows.length, 0, 'all-expired quota with no fresh sample must yield empty windows (待同步)');
  assert.equal(emptyMerged.source, 'none');

  // 4b-4: Exact resetsAt <= now immediate expiration (-15s and 0s both expired, no 1m grace!)
  for (const deltaMs of [-15000, 0]) {
    const expQ = normalizeQuotaWindows([{ percent: 85, minutes: 300, reset: nowMs + deltaMs }], 'pro', nowMs - 1000, 'official', null, nowMs);
    assert.equal(expQ.windows[0].expired, true, `resetsAt delta ${deltaMs}ms must expire immediately`);
    assert.equal(expQ.windows[0].resetPrediction, null);
    const mergedExp = mergeQuotaSnapshots(expQ, null, nowMs);
    assert.equal(mergedExp.windows.length, 0, `delta ${deltaMs}ms must not emit live window`);
  }

  // 4b-1: Per-pool limit_id isolation (spark must NOT overwrite codex main pool) & partial/out-of-order window retention across files + cache
  const tmpPool = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b4-pools-'));
  try {
    const sDir = path.join(tmpPool, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const reset5h = nowMs + 3 * 3600000;
    const resetWk = nowMs + 4 * 86400000;
    const f1 = path.join(sDir, 'rollout-q1.jsonl');
    fs.writeFileSync(f1, [
      JSON.stringify({ timestamp: new Date(nowMs - 30000).toISOString(), type: 'session_meta', payload: { id: '11111111-0000-4000-8000-000000000011', title: 'Q1' } }),
      JSON.stringify({ timestamp: new Date(nowMs - 20000).toISOString(), type: 'event_msg', payload: { type: 'token_count', rate_limits: { limit_id: 'codex', plan_type: 'pro', primary: { used_percent: 10, window_minutes: 300, resets_at: Math.floor(reset5h / 1000) }, secondary: { used_percent: 20, window_minutes: 10080, resets_at: Math.floor(resetWk / 1000) } } } }),
      JSON.stringify({ timestamp: new Date(nowMs - 25000).toISOString(), type: 'event_msg', payload: { type: 'token_count', rate_limits: { limit_id: 'codex', plan_type: 'pro', primary: { used_percent: 5, window_minutes: 300, resets_at: Math.floor(reset5h / 1000) } } } })
    ].join('\n') + '\n', 'utf8');
    const f2 = path.join(sDir, 'rollout-q2.jsonl');
    fs.writeFileSync(f2, [
      JSON.stringify({ timestamp: new Date(nowMs - 15000).toISOString(), type: 'session_meta', payload: { id: '11111111-0000-4000-8000-000000000012', title: 'Q2' } }),
      JSON.stringify({ timestamp: new Date(nowMs - 10000).toISOString(), type: 'event_msg', payload: { type: 'token_count', rate_limits: { limit_id: 'codex', plan_type: 'pro', primary: { used_percent: 11, window_minutes: 300, resets_at: Math.floor(reset5h / 1000) } } } }),
      JSON.stringify({ timestamp: new Date(nowMs - 5000).toISOString(), type: 'event_msg', payload: { type: 'token_count', rate_limits: { limit_id: 'codex_spark', limit_name: 'Spark', plan_type: 'pro', primary: { used_percent: 77, window_minutes: 300, resets_at: Math.floor(reset5h / 1000) } } } })
    ].join('\n') + '\n', 'utf8');

    const cachePath = path.join(tmpPool, 'q-cache.json.gz');
    const engP = new CodexDataEngine(tmpPool, { cachePath });
    engP.officialQuota = normalizeQuotaWindows(
      [{ percent: 10, minutes: 300, reset: reset5h }],
      'pro', nowMs - 25000, 'official',
      { extraPools: [{ limitId: 'codex_spark', limitName: 'Spark', _rawSamples: [{ percent: 88, minutes: 300, reset: reset5h }], windows: [] }] },
      nowMs
    );
    const realDateNow = Date.now;
    Date.now = () => nowMs;
    try {
      await engP.start({ watch: false, fetchQuota: false });
      const snapP = engP.snapshot();
      const q5 = snapP.quota.windows.find(w => w.minutes === 300);
      const qw = snapP.quota.windows.find(w => w.minutes === 10080);
      const sp = snapP.quota.extraPools?.find(ep => ep.limitId === 'codex_spark');
      assert.equal(q5?.usedPercent, 11, 'main codex 5h must be 11% (not overwritten by spark 77% or rolled back to 5%)');
      assert.equal(qw?.usedPercent, 20, 'weekly 20% from file 1 must NOT disappear when file 2 reports only 5h');
      assert.equal(sp?.windows?.[0]?.usedPercent, 77, 'spark extraPool must update to 77% independently');
      await engP.saveDiskCacheAsync();
      engP.stop();

      const engP2 = new CodexDataEngine(tmpPool, { cachePath });
      engP2.officialQuota = engP.officialQuota;
      await engP2.start({ watch: false, fetchQuota: false });
      const snapP2 = engP2.snapshot();
      engP2.stop();
      assert.equal(snapP2.quota.windows.find(w => w.minutes === 300)?.usedPercent, 11);
      assert.equal(snapP2.quota.windows.find(w => w.minutes === 10080)?.usedPercent, 20);
      assert.equal(snapP2.quota.extraPools?.find(ep => ep.limitId === 'codex_spark')?.windows?.[0]?.usedPercent, 77);
    } finally {
      Date.now = realDateNow;
    }
  } finally {
    fs.rmSync(tmpPool, { recursive: true, force: true });
  }

  // 4b-2: Plan switch (old official pro w/ credits+cards+spark -> newer free session 5h=1%) must NOT leak pro entitlements or fall back to pro after expiry
  const oldProOff = normalizeQuotaWindows(
    [{ percent: 25, minutes: 10080, reset: nowMs + 5 * 86400000 }],
    'pro', nowMs - 60000, 'official',
    {
      resetCredits: { availableCount: 3, credits: [{ id: 'c1', title: 'Full', expiresAt: nowMs + 10 * 86400000 }] },
      credits: { hasCredits: true, unlimited: false, balance: '80' },
      extraPools: [{ limitId: 'codex_spark', limitName: 'Spark', _rawSamples: [{ percent: 40, minutes: 300, reset: nowMs + 2 * 3600000 }], windows: [] }]
    },
    nowMs
  );
  const freeResetAt = nowMs + 60 * 60000;
  const newFreeSess = normalizeQuotaWindows([{ percent: 1, minutes: 300, reset: freeResetAt }], 'free', nowMs - 5000, 'session', null, nowMs);
  const mFree = mergeQuotaSnapshots(oldProOff, newFreeSess, nowMs);
  assert.equal(mFree.plan, 'free');
  assert.equal(mFree.windows.length, 1);
  assert.equal(mFree.windows[0].usedPercent, 1);
  assert.equal(mFree.resetCredits, undefined, 'free plan must NOT inherit old pro resetCredits');
  assert.equal(mFree.credits, undefined, 'free plan must NOT inherit old pro balance');
  assert.equal(mFree.extraPools, undefined, 'free plan must NOT inherit old pro spark pool');
  const afterFreeExp = mergeQuotaSnapshots(oldProOff, newFreeSess, freeResetAt + 1000);
  assert.equal(afterFreeExp.plan, 'free', 'expired free plan must NOT fall back to old pro plan');
  assert.equal(afterFreeExp.windows.length, 0);
  assert.equal(afterFreeExp.source, 'none');

  console.log('PASS P1-16 per-pool/plan freshness merge, immediate expiry & entitlement isolation');
}

// P1-17: Near-reset 1-minute protection + 240-case exact cross-validation across normalizeQuotaWindows, buildResetPrediction & resolveResetPred
function testNearResetAnd240CaseCrossValidation() {
  const { buildResetPrediction, resolveResetPred } = loadFrontendPredictors();
  const nowMs = new Date(2026, 11, 20, 12, 0, 0).getTime();

  // Exact near-reset 1-minute boundary cases from acceptance spec
  for (const [minutes, used] of [[300, 99], [10080, 99], [43200, 99.9]]) {
    const resetsAt = nowMs + 60000; // 1 minute left
    const norm = normalizeQuotaWindows([{ percent: used, minutes, reset: resetsAt }], 'pro', nowMs, 'official', null, nowMs);
    const pHost = norm.windows[0].resetPrediction;
    const rawWin = { usedPercent: used, remainingPercent: Math.round((100 - used) * 10) / 10, minutes, resetsAt, expired: false };
    const pOptics = buildResetPrediction(rawWin, nowMs);
    const pModal = resolveResetPred(rawWin, nowMs);
    const normPlain = x => x == null ? null : JSON.parse(JSON.stringify(x));
    assert.ok(pHost && pOptics && pModal);
    assert.notEqual(pHost.status, 'depleting', `${minutes}m @ ${used}% with 1m left must NOT warn depleting`);
    assert.deepEqual(normPlain(pOptics), normPlain(pHost), `optics mismatch for ${minutes}m @ ${used}%`);
    assert.deepEqual(normPlain(pModal), normPlain(pHost), `modal mismatch for ${minutes}m @ ${used}%`);
  }

  // 240-case matrix: 4 durations x 10 usages x 6 remaining times (including expired)
  const normPlain = x => x == null ? null : JSON.parse(JSON.stringify(x));
  const durations = [300, 1440, 10080, 43200];
  const usages = [0, 0.4, 2, 9.9, 10, 15, 50, 85, 99, 99.9];
  const remSpecs = [
    { label: 'expired-0s', remMs: () => 0 },
    { label: 'expired-15s', remMs: () => -15000 },
    { label: '1m', remMs: () => 60000 },
    { label: '15m-elapsed', remMs: d => d * 60000 - 15 * 60000 },
    { label: '4h-elapsed', remMs: d => Math.max(60000, d * 60000 - 4 * 3600000) },
    { label: 'half', remMs: d => Math.round((d * 60000) / 2) }
  ];
  let checked = 0;
  for (const minutes of durations) {
    for (const used of usages) {
      for (const rs of remSpecs) {
        const resetsAt = nowMs + rs.remMs(minutes);
        const norm = normalizeQuotaWindows([{ percent: used, minutes, reset: resetsAt }], 'pro', nowMs, 'official', null, nowMs);
        const win = norm.windows[0];
        const pHost = win.resetPrediction;
        const rawWin = {
          usedPercent: used,
          remainingPercent: Math.max(0, Math.round((100 - used) * 10) / 10),
          minutes,
          resetsAt,
          expired: win.expired
        };
        const pOptics = buildResetPrediction(rawWin, nowMs);
        const pModal = resolveResetPred(rawWin, nowMs);
        assert.deepEqual(normPlain(pOptics), normPlain(pHost), `240-case optics parity failed: min=${minutes} used=${used} rem=${rs.label}`);
        assert.deepEqual(normPlain(pModal), normPlain(pHost), `240-case modal parity failed: min=${minutes} used=${used} rem=${rs.label}`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 240);

  // Verify 30-day sampling window (20h elapsed, 5% used -> sampling)
  const mSample = normalizeQuotaWindows([{ percent: 5, minutes: 43200, reset: nowMs + (30 * 86400 - 20 * 3600) * 1000 }], 'free', nowMs, 'official', null, nowMs);
  assert.equal(mSample.windows[0].resetPrediction.status, 'sampling', '30-day pool <24h & <10% used must enter sampling');
  console.log(`PASS P1-17 near-reset 1m protection & ${checked}-case exact 3-way cross-validation`);
}

// P2-04: Monthly (30-day) quota window must NOT shift 6-week cycle anchors
async function testMonthlyWindowDoesNotShiftWeeklyCycles() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b4-p204-'));
  try {
    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });
    const baseCycles = eng.snapshot().trend.weeklyCycles.map(c => c.rangeLabel);

    // Attach 30-day monthly window resetting 3 days from now -> weekly anchors MUST stay unchanged
    const nowMs = Date.now();
    eng.officialQuota = normalizeQuotaWindows([
      { percent: 20, minutes: 43200, reset: nowMs + 3 * 86400000 }
    ], 'free', nowMs, 'official', null, nowMs);
    const monthlyCycles = eng.snapshot().trend.weeklyCycles.map(c => c.rangeLabel);
    assert.deepEqual(monthlyCycles, baseCycles, '30-day monthly window must NOT shift 6-week cycle anchors');

    // 4b-3: Frozen 2027-02-01 11:45 & 2027-02-02 11:45 with fixed 7-day reset 2027-02-08 11:00 -> BOTH must stay 02/01–02/07 = 100 tokens!
    const realDateNow = Date.now;
    try {
      const feb1 = new Date(2027, 1, 1, 11, 45, 0).getTime();
      const feb2 = new Date(2027, 1, 2, 11, 45, 0).getTime();
      const feb8Reset = new Date(2027, 1, 8, 11, 0, 0).getTime();
      const sDirW = path.join(tmp, 'sessions');
      fs.mkdirSync(sDirW, { recursive: true });
      fs.writeFileSync(path.join(sDirW, 'rollout-wk.jsonl'), [
        JSON.stringify({ timestamp: new Date(feb1).toISOString(), type: 'session_meta', payload: { id: '33333333-0000-4000-8000-000000000021', title: 'WkAnchor' } }),
        JSON.stringify({ timestamp: new Date(feb1).toISOString(), type: 'token_usage_record', payload: { thread_id: '33333333-0000-4000-8000-000000000021', response_id: 'wk1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20, total_tokens: 100 } } })
      ].join('\n') + '\n', 'utf8');
      await eng.scan(false);
      eng.officialQuota = normalizeQuotaWindows([{ percent: 5, minutes: 10080, reset: feb8Reset }], 'prolite', feb1, 'official', null, feb1);

      Date.now = () => feb1;
      const cDay1 = eng.snapshot().trend.weeklyCycles;
      const curDay1 = cDay1[cDay1.length - 1];
      assert.equal(curDay1.rangeLabel, '02/01–02/07');
      assert.equal(curDay1.tokens, 100);

      Date.now = () => feb2;
      const cDay2 = eng.snapshot().trend.weeklyCycles;
      const curDay2 = cDay2[cDay2.length - 1];
      assert.equal(curDay2.rangeLabel, '02/01–02/07', 'next day with same 2/8 reset must NOT jump to 02/02–02/08');
      assert.equal(curDay2.tokens, 100);

      eng.officialQuota = null;
      const cNat = eng.snapshot().trend.weeklyCycles;
      assert.equal(cNat[cNat.length - 1].rangeLabel, '02/01–02/07');
    } finally {
      Date.now = realDateNow;
    }
    eng.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P2-04 & 4b-3 [resetDay-7, resetDay) weekly anchor & natural Mon–Sun fallback');
}

// P1-18: Cache hit rate split (latest 0%, main 90%, subagent 10%, session 50%) & input-weighted model/trend without subagent double-count
async function testCacheHitRateSplitAndInputWeighting() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b4-p118-'));
  try {
    const sDir = path.join(tmp, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const mainId = 'aaaaaaaa-1111-4111-8111-111111111101';
    const subId = 'bbbbbbbb-1111-4111-8111-111111111102';
    const ts1 = new Date(Date.now() - 5000).toISOString();
    const ts2 = new Date(Date.now() - 2000).toISOString();

    // Main: req 1 = 900/900 cached, req 2 (latest) = 0/100 cached -> main cumulative 90%, latest 0%
    fs.writeFileSync(path.join(sDir, 'rollout-main.jsonl'), [
      JSON.stringify({ timestamp: ts1, type: 'session_meta', payload: { id: mainId, title: '缓存口径测试', cwd: 'D:\\work\\cache' } }),
      JSON.stringify({ timestamp: ts1, type: 'token_usage_record', payload: { thread_id: mainId, response_id: 'm1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 900, cached_input_tokens: 900, output_tokens: 50, total_tokens: 950 } } }),
      JSON.stringify({ timestamp: ts2, type: 'token_usage_record', payload: { thread_id: mainId, response_id: 'm2', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 100, cached_input_tokens: 0, output_tokens: 50, total_tokens: 150 } } })
    ].join('\n') + '\n', 'utf8');

    // Subagent: 100/1000 cached -> subagent 10%; combined session = (900+100)/(1000+1000) = 50%
    fs.writeFileSync(path.join(sDir, 'rollout-sub.jsonl'), [
      JSON.stringify({ timestamp: ts1, type: 'session_meta', payload: { id: subId, parent_thread_id: mainId, cwd: 'D:\\work\\cache', source: { subagent: { thread_spawn: { parent_thread_id: mainId, agent_nickname: 'Worker', depth: 1 } } } } }),
      JSON.stringify({ timestamp: ts1, type: 'token_usage_record', payload: { thread_id: subId, response_id: 's1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 1000, cached_input_tokens: 100, output_tokens: 50, total_tokens: 1050 } } })
    ].join('\n') + '\n', 'utf8');

    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot({ threadId: mainId, isolated: true, lockedThreadId: null });
    eng.stop();

    assert.equal(snap.session.latestCacheRate, 0, 'latest cache hit rate must preserve valid 0%');
    assert.equal(snap.session.mainCacheRate, 90, 'main cumulative cache rate must be 90%');
    assert.equal(snap.session.subagentCacheRate, 10, 'subagent cumulative cache rate must be 10%');
    assert.equal(snap.subagents.cacheHitRate, 10);
    assert.equal(snap.subagents.items[0].cacheHitRate, 10);
    assert.equal(snap.session.sessionCacheRate, 50, 'combined session cache rate must be input-weighted 50%');
    assert.equal(snap.session.cacheHitRate, 50);
    assert.equal(snap.today.cacheHitRate, 50, 'today cache rate must be input-weighted 50% without double-counting subagent');
    assert.equal(snap.models[0].cacheRate, 50, 'model cache rate must be input-weighted 50%');
    assert.equal(snap.models[0].input_tokens, 2000, 'subagent input tokens must not be double-counted');
    assert.equal(snap.sessionsList[0].cacheHitRate, 50);
    assert.equal(snap.sessionsList[0].mainCacheRate, 90);
    assert.equal(snap.sessionsList[0].latestCacheRate, 0);
    const todayKey = new Date().toLocaleDateString('sv-SE');
    const trendRow = snap.trend.days7.find(d => d.date === todayKey) || snap.trend.days7[snap.trend.days7.length - 1];
    assert.equal(trendRow.cacheRate, 50, 'trend daily cacheRate must be input-weighted 50%');
    const curWk = snap.trend.weeklyCycles.find(c => c.isCurrent);
    assert.equal(curWk.cacheRate, 50, 'weekly cycle cacheRate must be input-weighted 50%');

    // Tail paginated rollout file containing ONLY session_meta -> latestCacheRate must stay 0% (NOT fall back to cumulative 90%)
    const ts3 = new Date(Date.now() + 2000).toISOString();
    fs.writeFileSync(path.join(sDir, 'rollout-main-page2.jsonl'), [
      JSON.stringify({ timestamp: ts3, type: 'session_meta', payload: { id: mainId, title: '缓存口径测试', cwd: 'D:\\work\\cache' } })
    ].join('\n') + '\n', 'utf8');
    const eng2 = new CodexDataEngine(tmp);
    await eng2.start({ watch: false, fetchQuota: false });
    const snap2 = eng2.snapshot({ threadId: mainId, isolated: true, lockedThreadId: null });
    eng2.stop();
    assert.equal(snap2.session.latestCacheRate, 0, 'session_meta-only tail page must keep latest sampled 0%, not fall back to 90%');
    assert.equal(snap2.session.mainCacheRate, 90);
    assert.equal(snap2.session.sessionCacheRate, 50);

    // 4b-4: Verify pulse-plugin.js low-quota alert filters expired windows & browser SNAPSHOT uses dynamic future timestamps
    const root = path.join(__dirname, '..');
    const pluginSrc = fs.readFileSync(path.join(root, 'src', 'pulse-plugin.js'), 'utf8');
    assert.ok(pluginSrc.includes('!w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > nowQ)'), 'low-quota alert must ignore expired windows');
    const pySrc = fs.readFileSync(path.join(root, 'tests', 'plugin_v1_browser.py'), 'utf8');
    assert.ok(!pySrc.includes('1797153500000') && !pySrc.includes('1797455000000'), 'plugin_v1_browser.py SNAPSHOT must use runtime future resetsAt');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-18 cache hit rates split, tail session_meta 0% preservation & expired alert guard');
}

async function main() {
  await testQuotaMergePerWindowAndEntitlements();
  testNearResetAnd240CaseCrossValidation();
  await testMonthlyWindowDoesNotShiftWeeklyCycles();
  await testCacheHitRateSplitAndInputWeighting();
  console.log('ALL BATCH 4 SYNTHETIC REGRESSION TESTS PASSED.');
}

main().catch(err => { console.error(err); process.exitCode = 1; });
