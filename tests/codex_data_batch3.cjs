'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const {
  CodexDataEngine,
  SessionFileParser,
  SESSION_CACHE_VERSION,
  discoverJsonl,
  localDay
} = require('../host/codex-data.cjs');

// P0-06: 150,000 speed responses must NOT throw RangeError: Maximum call stack size exceeded
function testMassiveHistoryNoStackOverflow() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-mass-'));
  try {
    const eng = new CodexDataEngine(tmp);
    const p = new SessionFileParser(path.join(tmp, 'massive.jsonl'));
    p.threadId = '11111111-1111-4111-8111-111111111111';
    p.model = 'gpt-6.3-astra';
    p.updatedAt = Date.now();
    const today = localDay(Date.now());
    const iso = new Date().toISOString();
    const COUNT = 150000;
    for (let i = 0; i < COUNT; i++) {
      const spd = (i % 2 === 0) ? 40 : 80;
      p.responses.set(`t:r${i}`, {
        key: `t:r${i}`,
        threadId: p.threadId,
        responseId: `r${i}`,
        model: 'gpt-6.3-astra',
        usage: { input_tokens: 100, cached_input_tokens: 50, output_tokens: 20, reasoning_output_tokens: 0, total_tokens: 120 },
        day: today,
        timestamp: iso,
        tsMs: Date.now(),
        durationMs: 500,
        firstTokenMs: i % 100 === 0 ? 300 : null,
        speed: spd,
        cacheRate: 50,
        compacted: false
      });
    }
    eng.parsers.set(p.filename, p);
    eng.scope = 'all';
    const snap = eng.snapshot();
    assert.equal(snap.models.length, 1);
    assert.equal(snap.models[0].requests, COUNT);
    assert.equal(snap.models[0].avgSpeed, 60);
    assert.equal(snap.models[0].peakSpeed, 80);
    assert.equal(snap.career.peakSpeed, 80);
    eng.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P0-06 150k responses snapshot computes without stack overflow');
}

// P0-07: 3-way concurrent refresh on same file parses once (no double-read, no missed appended bytes)
async function testConcurrentRefreshNoDoubleOrMiss() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-conc-'));
  try {
    const f = path.join(tmp, 'rollout-conc.jsonl');
    const tid = '22222222-2222-4222-8222-222222222222';
    const ts = new Date().toISOString();
    const line1 = JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: '并发测试', cwd: 'D:\\work\\c1' } }) + '\n';
    const line2 = JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 } } } }) + '\n';
    fs.writeFileSync(f, line1 + line2, 'utf8');
    const expectedBytes = Buffer.byteLength(line1 + line2, 'utf8');

    const parser = new SessionFileParser(f);
    let processCount = 0;
    const origProcess = parser.processLine.bind(parser);
    parser.processLine = ln => { processCount += 1; return origProcess(ln); };

    await Promise.all([parser.refresh(), parser.refresh(), parser.refresh()]);
    assert.equal(parser.offset, expectedBytes, `offset must equal file size (${expectedBytes}), got ${parser.offset}`);
    assert.equal(processCount, 2, '3-way concurrent refresh must parse each line exactly once');
    assert.equal(parser.legacyRequestCount, 1);

    // Append while an initial refresh is in flight -> queued follow-up pass must pick up new line
    const line3 = JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 160, cached_input_tokens: 0, output_tokens: 40 } } } }) + '\n';
    const pA = parser.refresh();
    fs.appendFileSync(f, line3, 'utf8');
    const pB = parser.refresh();
    await Promise.all([pA, pB]);
    assert.equal(parser.offset, expectedBytes + Buffer.byteLength(line3, 'utf8'));
    assert.equal(parser.legacyRequestCount, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P0-07 3-way concurrent single-file refresh parses once & never misses appended bytes');
}

// P1-19: token_count arriving BEFORE matching token_usage_record must NOT double-count to 200 tok / 2 steps
async function testTokenCountBeforeUsageRecordNoDoubleCount() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p119-'));
  try {
    const sDir = path.join(tmp, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const tid = '33333333-3333-4333-8333-333333333333';
    const ts = new Date().toISOString();
    const lines = [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: '先后对账', cwd: 'D:\\work\\p119' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 20, output_tokens: 20 }, total_token_usage: { input_tokens: 80, cached_input_tokens: 20, output_tokens: 20 } } } }),
      JSON.stringify({ timestamp: ts, type: 'token_usage_record', payload: { thread_id: tid, response_id: 'resp-1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 80, cached_input_tokens: 20, output_tokens: 20, total_tokens: 100 } } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_complete' } })
    ];
    fs.writeFileSync(path.join(sDir, 'rollout-order.jsonl'), lines.join('\n') + '\n', 'utf8');
    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot();
    eng.stop();
    assert.equal(snap.session.totalTokens, 100);
    assert.equal(snap.session.completedTurns.length, 1);
    assert.equal(snap.session.completedTurns[0].tokens, 100, 'must not double-count to 200');
    assert.equal(snap.session.completedTurns[0].steps, 1, 'must not double-count to 2 steps');
    assert.equal(snap.session.turnHistory.length, 1);

    // Batch 3 rework #1a: task_started -> token_count(80+20) -> JSON round-trip toCache/hydrateCache -> modern(80+20) -> task_complete
    const fCacheTurn = path.join(sDir, 'rollout-cache-turn.jsonl');
    const part1 = [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: '33333333-3333-4333-8333-333333333334', title: '跨缓存对账' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 } } } })
    ].join('\n') + '\n';
    fs.writeFileSync(fCacheTurn, part1, 'utf8');
    const p1 = new SessionFileParser(fCacheTurn);
    await p1.refresh();
    const recJson = JSON.parse(JSON.stringify(p1.toCache()));
    const p2 = new SessionFileParser(fCacheTurn);
    assert.equal(p2.hydrateCache(recJson), true);
    const part2 = [
      JSON.stringify({ timestamp: ts, type: 'token_usage_record', payload: { thread_id: '33333333-3333-4333-8333-333333333334', response_id: 'resp-cache-1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20, total_tokens: 100 } } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_complete' } })
    ].join('\n') + '\n';
    fs.appendFileSync(fCacheTurn, part2, 'utf8');
    await p2.refresh();
    assert.equal(p2.completedTurns.length, 1);
    assert.equal(p2.completedTurns[0].tokens, 100, 'cache round-trip reconciliation must stay 100 tokens');
    assert.equal(p2.completedTurns[0].steps, 1, 'cache round-trip reconciliation must stay 1 step');

    // Batch 3 rework #1b: previous turn & current turn both have identical legacy usage (80+20) -> modern must reconcile CURRENT turn
    const fMultiTurn = path.join(sDir, 'rollout-multi-turn.jsonl');
    const mtLines = [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: '33333333-3333-4333-8333-333333333335', title: '跨轮同用量对账' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 } } } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_complete' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 160, cached_input_tokens: 0, output_tokens: 40 } } } }),
      JSON.stringify({ timestamp: ts, type: 'token_usage_record', payload: { thread_id: '33333333-3333-4333-8333-333333333335', response_id: 'resp-t2', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20, total_tokens: 100 } } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_complete' } })
    ];
    fs.writeFileSync(fMultiTurn, mtLines.join('\n') + '\n', 'utf8');
    const pMt = new SessionFileParser(fMultiTurn);
    await pMt.refresh();
    assert.equal(pMt.completedTurns.length, 2);
    assert.equal(pMt.completedTurns[1].tokens, 100, 'turn 2 must reconcile against current turn, not turn 1');
    assert.equal(pMt.completedTurns[1].steps, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-19 token_count before token_usage_record reconciles to 100 tokens / 1 step');
}

// P1-20: 60 pure legacy token_count records (100 tokens each = 6000) must NOT be capped by 32-item turnHistory
async function testPureLegacy60RecordsFullAggregates() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p120-'));
  try {
    const sDir = path.join(tmp, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const tid = '44444444-4444-4444-8444-444444444444';
    const d = new Date();
    d.setHours(10, 15, 0, 0);
    const ts = d.toISOString();
    const lines = [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: '旧格式60条', cwd: 'D:\\work\\legacy60' } }),
      JSON.stringify({ timestamp: ts, type: 'turn_context', payload: { model: 'gpt-5-codex' } })
    ];
    for (let i = 1; i <= 60; i++) {
      lines.push(JSON.stringify({
        timestamp: ts,
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 },
            total_token_usage: { input_tokens: 80 * i, cached_input_tokens: 0, output_tokens: 20 * i }
          }
        }
      }));
    }
    fs.writeFileSync(path.join(sDir, 'rollout-legacy60.jsonl'), lines.join('\n') + '\n', 'utf8');
    const eng = new CodexDataEngine(tmp);
    eng.scope = 'all';
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot();
    eng.stop();

    assert.equal(snap.session.turnHistory.length, 32, 'UI turnHistory stays capped at 32');
    assert.equal(snap.session.requests, 60, 'session requests must be 60, not 32');
    assert.equal(snap.today.total, 6000);
    assert.equal(snap.today.requests, 60);
    const todayKey = localDay(d.getTime());
    const trendToday = snap.trend.days7.find(x => x.date === todayKey);
    assert.equal(trendToday?.tokens, 6000);
    assert.equal(trendToday?.requests, 60, 'trend daily requests must be 60, not 0');
    const hour10 = snap.trend.hourly24[10];
    assert.equal(hour10.tokens, 6000, 'hourly tokens must be 6000, not 3200');
    assert.equal(hour10.requests, 60, 'hourly requests must be 60, not 32');
    assert.equal(snap.models[0].requests, 60, 'model requests must be 60, not 32');
    const curWeek = snap.trend.weeklyCycles.find(c => c.isCurrent);
    assert.equal(curWeek.requests, 60, 'weekly cycle requests must be 60');

    // Cross-format #1a: 60 turns with ONLY last_token_usage (no total_token_usage) -> 6000 tokens / 60 reqs everywhere
    const tmpLastOnly = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-lastonly-'));
    try {
      const sDirL = path.join(tmpLastOnly, 'sessions');
      fs.mkdirSync(sDirL, { recursive: true });
      const tidL = '44444444-4444-4444-8444-444444444445';
      const linesL = [
        JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tidL, title: '仅last旧格式', cwd: 'D:\\work\\lastonly' } }),
        JSON.stringify({ timestamp: ts, type: 'turn_context', payload: { model: 'gpt-5-codex' } })
      ];
      for (let i = 1; i <= 60; i++) {
        linesL.push(JSON.stringify({
          timestamp: ts,
          type: 'event_msg',
          payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 } } }
        }));
      }
      fs.writeFileSync(path.join(sDirL, 'rollout-lastonly.jsonl'), linesL.join('\n') + '\n', 'utf8');
      const engL = new CodexDataEngine(tmpLastOnly);
      engL.scope = 'all';
      await engL.start({ watch: false, fetchQuota: false });
      const snapL = engL.snapshot();
      engL.stop();
      assert.equal(snapL.session.totalTokens, 6000);
      assert.equal(snapL.session.requests, 60);
      assert.equal(snapL.today.total, 6000);
      assert.equal(snapL.today.requests, 60);
      assert.equal(snapL.trend.hourly24[10].tokens, 6000);
      assert.equal(snapL.models[0].requests, 60);
      assert.equal(snapL.trend.weeklyCycles.find(c => c.isCurrent).tokens, 6000);
      assert.equal(snapL.trend.weeklyCycles.find(c => c.isCurrent).requests, 60);
    } finally {
      fs.rmSync(tmpLastOnly, { recursive: true, force: true });
    }

    // Cross-format #1b: 60 standard legacy turns (6000 tok) + turn 61 dual-format (100 tok) -> 6100 / 61 (never drops to 100!)
    const tmpMix = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-mix61-'));
    try {
      const sDirM = path.join(tmpMix, 'sessions');
      fs.mkdirSync(sDirM, { recursive: true });
      const tidM = '44444444-4444-4444-8444-444444444446';
      const linesM = [
        JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tidM, title: '混合61轮', cwd: 'D:\\work\\mix61' } }),
        JSON.stringify({ timestamp: ts, type: 'turn_context', payload: { model: 'gpt-5-codex' } })
      ];
      for (let i = 1; i <= 60; i++) {
        linesM.push(JSON.stringify({
          timestamp: ts,
          type: 'event_msg',
          payload: {
            type: 'token_count',
            info: {
              last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 },
              total_token_usage: { input_tokens: 80 * i, cached_input_tokens: 0, output_tokens: 20 * i }
            }
          }
        }));
      }
      linesM.push(JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_started' } }));
      linesM.push(JSON.stringify({
        timestamp: ts,
        type: 'event_msg',
        payload: {
          type: 'token_count',
          info: {
            last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 },
            total_token_usage: { input_tokens: 80 * 61, cached_input_tokens: 0, output_tokens: 20 * 61 }
          }
        }
      }));
      linesM.push(JSON.stringify({
        timestamp: ts,
        type: 'token_usage_record',
        payload: {
          thread_id: tidM, response_id: 'r61', model: 'gpt-5-codex', duration_ms: 1000,
          usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20, total_tokens: 100 }
        }
      }));
      linesM.push(JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'task_complete' } }));
      fs.writeFileSync(path.join(sDirM, 'rollout-mix61.jsonl'), linesM.join('\n') + '\n', 'utf8');
      const engM = new CodexDataEngine(tmpMix);
      engM.scope = 'all';
      await engM.start({ watch: false, fetchQuota: false });
      const snapM = engM.snapshot();
      engM.stop();
      assert.equal(snapM.session.totalTokens, 6100, 'mixed 60 legacy + 1 dual must total 6100, not 100');
      assert.equal(snapM.session.requests, 61);
      assert.equal(snapM.today.total, 6100);
      assert.equal(snapM.today.requests, 61);
      assert.equal(snapM.models[0].requests, 61);
      assert.equal(snapM.trend.hourly24[10].tokens, 6100);
      assert.equal(snapM.trend.hourly24[10].requests, 61);
    } finally {
      fs.rmSync(tmpMix, { recursive: true, force: true });
    }

    // Cross-format #2: task_started(t-1s) -> token_count(t, 80+20) -> modern(t, no duration_ms) -> task_complete => speed 20 (counted once!)
    const tmpSpd = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-recspd-'));
    try {
      const sDirS = path.join(tmpSpd, 'sessions');
      fs.mkdirSync(sDirS, { recursive: true });
      const tidS = '44444444-4444-4444-8444-444444444447';
      const tEnd = Date.now();
      const tStartIso = new Date(tEnd - 1000).toISOString();
      const tEndIso = new Date(tEnd).toISOString();
      const linesS = [
        JSON.stringify({ timestamp: tStartIso, type: 'session_meta', payload: { id: tidS, title: '对账速度复用' } }),
        JSON.stringify({ timestamp: tStartIso, type: 'event_msg', payload: { type: 'task_started' } }),
        JSON.stringify({ timestamp: tEndIso, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 } } } }),
        JSON.stringify({ timestamp: tEndIso, type: 'token_usage_record', payload: { thread_id: tidS, response_id: 'r-nodur', model: 'gpt-6.3-astra', usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20, total_tokens: 100 } } }),
        JSON.stringify({ timestamp: tEndIso, type: 'event_msg', payload: { type: 'task_complete' } })
      ];
      fs.writeFileSync(path.join(sDirS, 'rollout-recspd.jsonl'), linesS.join('\n') + '\n', 'utf8');
      const engS = new CodexDataEngine(tmpSpd);
      engS.scope = 'all';
      await engS.start({ watch: false, fetchQuota: false });
      const snapS = engS.snapshot();
      engS.stop();
      assert.equal(snapS.models[0].requests, 1);
      assert.equal(snapS.models[0].avgSpeed, 20, `expected reconciled avgSpeed 20, got ${snapS.models[0].avgSpeed}`);
      assert.equal(snapS.models[0].peakSpeed, 20);
      assert.equal(snapS.career.peakSpeed, 20, `expected career.peakSpeed 20, got ${snapS.career.peakSpeed}`);
      assert.equal(snapS.session.completedTurns[0].tokens, 100);
      assert.equal(snapS.session.completedTurns[0].steps, 1);
      assert.equal(snapS.session.completedTurns[0].speed, 20);
    } finally {
      fs.rmSync(tmpSpd, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-20 60 pure legacy records preserve full trend/hourly/model/weekly counts');
}

// P1-21: 64 modern responses (first 32 @ 25 tok/s, last 32 @ 100 tok/s) -> avgSpeed MUST be 62.5 (not 75)
async function testModernSpeedNoDoubleWeighting() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p121-'));
  try {
    const sDir = path.join(tmp, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const tid = '55555555-5555-4555-8555-555555555555';
    const ts = new Date().toISOString();
    const lines = [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: '速度均权', cwd: 'D:\\work\\spd64' } })
    ];
    for (let i = 0; i < 64; i++) {
      // output_tokens / duration_s = 25 (first 32) or 100 (last 32)
      const outTok = i < 32 ? 25 : 100;
      lines.push(JSON.stringify({
        timestamp: ts,
        type: 'token_usage_record',
        payload: {
          thread_id: tid,
          response_id: `spd-${i}`,
          model: 'gpt-6.3-astra',
          duration_ms: 1000,
          usage: { input_tokens: 100, cached_input_tokens: 0, output_tokens: outTok, total_tokens: 100 + outTok }
        }
      }));
    }
    fs.writeFileSync(path.join(sDir, 'rollout-spd64.jsonl'), lines.join('\n') + '\n', 'utf8');
    const eng = new CodexDataEngine(tmp);
    eng.scope = 'all';
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot();
    eng.stop();
    assert.equal(snap.models[0].requests, 64);
    assert.equal(snap.models[0].avgSpeed, 62.5, `expected exact 62.5 tok/s, got ${snap.models[0].avgSpeed}`);
    assert.equal(snap.models[0].peakSpeed, 100);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-21 64 modern responses (32@25 + 32@100) yield exact 62.5 tok/s');
}

// P1-22: Unified foreground & background waitingForInput timeout (>60min stale wait)
async function testUnifiedWaitingTimeout() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p122-'));
  try {
    const sDir = path.join(tmp, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const fgId = '66666666-6666-4666-8666-666666666601';
    const bgId = '66666666-6666-4666-8666-666666666602';
    const subId = '66666666-6666-4666-8666-666666666603';
    const staleIso = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    fs.writeFileSync(path.join(sDir, 'rollout-fg.jsonl'), [
      JSON.stringify({ timestamp: staleIso, type: 'session_meta', payload: { id: fgId, title: '超期前台等待' } }),
      JSON.stringify({ timestamp: staleIso, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: staleIso, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'c1', tool_name: 'request_user_input' } })
    ].join('\n') + '\n', 'utf8');
    fs.writeFileSync(path.join(sDir, 'rollout-bg.jsonl'), [
      JSON.stringify({ timestamp: staleIso, type: 'session_meta', payload: { id: bgId, title: '超期后台等待' } }),
      JSON.stringify({ timestamp: staleIso, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: staleIso, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'c2', tool_name: 'request_user_input' } })
    ].join('\n') + '\n', 'utf8');
    fs.writeFileSync(path.join(sDir, 'rollout-sub.jsonl'), [
      JSON.stringify({ timestamp: staleIso, type: 'session_meta', payload: { id: subId, parent_thread_id: fgId, source: { subagent: { thread_spawn: { parent_thread_id: fgId, agent_nickname: 'SubWait', depth: 1 } } } } }),
      JSON.stringify({ timestamp: staleIso, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: staleIso, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'c3', tool_name: 'request_user_input' } })
    ].join('\n') + '\n', 'utf8');

    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot({ threadId: fgId, isolated: true, lockedThreadId: null });
    eng.stop();

    assert.equal(snap.session.waitingForInput, false, 'foreground stale waitingForInput must expire');
    assert.equal(snap.session.turnSteps.waitingForInput, false);
    assert.equal(snap.backgroundTasks.waitingCount, 0);
    for (const s of snap.sessionsList) {
      assert.equal(s.waitingForInput, false, `session ${s.title} stale waiting must be false`);
      assert.notEqual(s.status, 'waiting');
    }
    for (const sg of snap.subagents.items) {
      assert.equal(sg.waitingForInput, false, 'subagent stale waiting must be false');
      assert.notEqual(sg.status, 'waiting');
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-22 foreground, background & subagent waitingForInput timeouts unified');
}

// P1-23: discoverJsonl sorts newest-first BEFORE applying maxFiles cap
async function testDiscoverJsonlSortsBeforeCap() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p123-'));
  try {
    const oldDir = path.join(tmp, '2025', '01');
    const newDir = path.join(tmp, '2026', '12');
    fs.mkdirSync(oldDir, { recursive: true });
    fs.mkdirSync(newDir, { recursive: true });
    const oldTime = new Date('2025-01-01T00:00:00Z');
    const newTime = new Date('2026-12-20T00:00:00Z');
    // Create 2055 old files in alphabetically-first directory + 5 newest files in last directory
    for (let i = 0; i < 2055; i++) {
      const f = path.join(oldDir, `old-${String(i).padStart(4, '0')}.jsonl`);
      fs.writeFileSync(f, '\n');
      fs.utimesSync(f, oldTime, oldTime);
    }
    const newest = [];
    for (let i = 0; i < 5; i++) {
      const f = path.join(newDir, `new-${i}.jsonl`);
      fs.writeFileSync(f, '\n');
      fs.utimesSync(f, newTime, newTime);
      newest.push(f);
    }
    const found = await discoverJsonl([tmp], 2048);
    assert.equal(found.length, 2048);
    for (const nf of newest) {
      assert.ok(found.includes(nf), `newest file ${path.basename(nf)} must not be dropped by 2048 cap`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-23 discoverJsonl sorts newest-first before applying 2048 cap');
}

// P1-24 & P2-05: Same folder basename with different full paths stay separate; nocturnal timestamp counts modern night requests
async function testProjectSeparationAndNocturnalTimestamp() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p124-'));
  try {
    const sDir = path.join(tmp, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const tid1 = '77777777-7777-4777-8777-777777777701';
    const tid2 = '77777777-7777-4777-8777-777777777702';
    const night = new Date();
    night.setHours(2, 30, 0, 0);
    const nightIso = night.toISOString();
    fs.writeFileSync(path.join(sDir, 'rollout-c1.jsonl'), [
      JSON.stringify({ timestamp: nightIso, type: 'session_meta', payload: { id: tid1, title: 'ClientA', cwd: 'D:\\work\\alpha\\client' } }),
      JSON.stringify({ timestamp: nightIso, type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'n1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 1000, cached_input_tokens: 0, output_tokens: 100, total_tokens: 1100 } } })
    ].join('\n') + '\n', 'utf8');
    fs.writeFileSync(path.join(sDir, 'rollout-c2.jsonl'), [
      JSON.stringify({ timestamp: nightIso, type: 'session_meta', payload: { id: tid2, title: 'ClientB', cwd: 'D:\\work\\beta\\client' } }),
      JSON.stringify({ timestamp: nightIso, type: 'token_usage_record', payload: { thread_id: tid2, response_id: 'n2', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 2000, cached_input_tokens: 0, output_tokens: 200, total_tokens: 2200 } } })
    ].join('\n') + '\n', 'utf8');

    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot();
    eng.stop();

    const clients = snap.projects.filter(p => p.name === 'client');
    assert.equal(clients.length, 2, 'two distinct full paths named client must NOT merge');
    assert.deepEqual(clients.map(p => p.cwd).sort(), ['D:\\work\\alpha\\client', 'D:\\work\\beta\\client']);
    assert.equal(snap.career.nightRequests, 2, 'modern 02:30 responses must count in career.nightRequests');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-24 & P2-05 full-path project separation & modern nocturnal timestamp');
}

// P2-06, P2-07 & P2-08: UTF-8 cross-chunk & cross-refresh, equal-length rewrite/replace, corrupt cache fault tolerance
async function testUtf8RewriteAndCorruptCache() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-b3-p2-'));
  try {
    // P2-06a: UTF-8 multi-byte character split right across the 256 KiB chunk boundary
    const fChunk = path.join(tmp, 'utf8-chunk.jsonl');
    const tid = '88888888-8888-4888-8888-888888888801';
    const ts = new Date().toISOString();
    const padLine = JSON.stringify({ timestamp: ts, type: 'note', payload: { pad: 'a'.repeat(256 * 1024 - 90) } }) + '\n';
    const zhLine = JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: '中文跨块标题', cwd: 'D:\\工作区\\中文目录' } }) + '\n';
    // Adjust pad length so the first Chinese character straddles byte 262144
    const bufAll = Buffer.concat([Buffer.from(padLine, 'utf8'), Buffer.from(zhLine, 'utf8')]);
    fs.writeFileSync(fChunk, bufAll);
    const pChunk = new SessionFileParser(fChunk);
    await pChunk.refresh();
    assert.equal(pChunk.title, '中文跨块标题');
    assert.equal(pChunk.cwd, 'D:\\工作区\\中文目录');
    assert.ok(!pChunk.cwd.includes('\ufffd'));

    // P2-06b: UTF-8 multi-byte character split across two separate incremental refresh() calls
    const fInc = path.join(tmp, 'utf8-inc.jsonl');
    const incLineBuf = Buffer.from(zhLine, 'utf8');
    const zhPos = incLineBuf.indexOf(Buffer.from('中', 'utf8'));
    assert.ok(zhPos > 0);
    fs.writeFileSync(fInc, incLineBuf.subarray(0, zhPos + 1)); // only first byte of 3-byte UTF-8 char
    const pInc = new SessionFileParser(fInc);
    await pInc.refresh();
    assert.equal(pInc.toCache(), null, 'must not cache mid-line/mid-UTF8 state');
    fs.appendFileSync(fInc, incLineBuf.subarray(zhPos + 1));
    await pInc.refresh();
    assert.equal(pInc.title, '中文跨块标题');
    assert.ok(!pInc.title.includes('\ufffd'));

    // P2-07: Equal-length in-place rewrite & atomic file replacement
    const fEq = path.join(tmp, 'equal-len.jsonl');
    const row1 = JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: 'first' } }) + '\n';
    const row2 = JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: 'other' } }) + '\n';
    assert.equal(Buffer.byteLength(row1, 'utf8'), Buffer.byteLength(row2, 'utf8'));
    fs.writeFileSync(fEq, row1, 'utf8');
    const pEq = new SessionFileParser(fEq);
    await pEq.refresh();
    assert.equal(pEq.title, 'first');
    const nextTime = new Date(Date.now() + 5000);
    fs.writeFileSync(fEq, row2, 'utf8');
    fs.utimesSync(fEq, nextTime, nextTime);
    await pEq.refresh();
    assert.equal(pEq.title, 'other', 'equal-length rewrite with new mtime must re-parse');

    // Atomic file replacement (rename)
    const row3 = JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: tid, title: 'rep99' } }) + '\n';
    const fTmp = path.join(tmp, 'equal-len.tmp');
    fs.writeFileSync(fTmp, row3, 'utf8');
    fs.renameSync(fTmp, fEq);
    await pEq.refresh();
    assert.equal(pEq.title, 'rep99', 'replaced file must re-parse');

    // P2-08: Corrupt cache entries tolerate malformed Map entries & incompatible legacy cache recomputes from JSONL
    const cacheHome = path.join(tmp, 'cache-home');
    const sDir = path.join(cacheHome, 'sessions');
    fs.mkdirSync(sDir, { recursive: true });
    const goodFile = path.join(sDir, 'good.jsonl');
    const badFile = path.join(sDir, 'bad-cache.jsonl');
    const oldLegFile = path.join(sDir, 'old-legacy-cache.jsonl');
    fs.writeFileSync(goodFile, JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: '99999999-1111-4111-8111-111111111101', title: 'GoodCached' } }) + '\n', 'utf8');
    fs.writeFileSync(badFile, JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: '99999999-1111-4111-8111-111111111102', title: 'RecoveredFromJsonl' } }) + '\n', 'utf8');
    const legLines = [
      JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: '99999999-1111-4111-8111-111111111103', title: 'LegacyRecomputed' } }),
      JSON.stringify({ timestamp: ts, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 }, total_token_usage: { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20 } } } })
    ];
    fs.writeFileSync(oldLegFile, legLines.join('\n') + '\n', 'utf8');

    const pGood = new SessionFileParser(goodFile);
    await pGood.refresh();
    const cacheFile = path.join(tmp, 'corrupt-cache.json.gz');
    const payload = {
      version: SESSION_CACHE_VERSION,
      savedAt: Date.now(),
      files: {
        [goodFile]: pGood.toCache(),
        [badFile]: { schema: SESSION_CACHE_VERSION, offset: 50, responses: ['NOT_A_PAIR_BOOM'] },
        [oldLegFile]: { schema: 1, offset: 50, mtimeMs: fs.statSync(oldLegFile).mtimeMs, responses: [], dailyLegacy: [[localDay(Date.now()), { input_tokens: 80, cached_input_tokens: 0, output_tokens: 20, reasoning_output_tokens: 0, total_tokens: 100 }]], turnHistory: [{ tokens: 100 }] }
      }
    };
    fs.writeFileSync(cacheFile, zlib.gzipSync(Buffer.from(JSON.stringify(payload), 'utf8')));

    const eng = new CodexDataEngine(cacheHome, { cachePath: cacheFile });
    await eng.start({ watch: false, fetchQuota: false });
    assert.equal(eng.cacheHits, 1, 'only valid cache entry should hit; corrupt & incompatible legacy entries must fall back cleanly');
    assert.equal(eng.parsers.get(goodFile).title, 'GoodCached');
    assert.equal(eng.parsers.get(badFile).title, 'RecoveredFromJsonl');
    assert.equal(eng.parsers.get(oldLegFile).legacyRequestCount, 1, 'incompatible legacy cache must recompute from JSONL');
    eng.stop();

    // Batch 3 rework #2: corrupt nested members (toolHistory:[null], turnTools:[null], dailyLegacyModels:[[2,{}]]) must be rejected by hydrateCache & never crash snapshot()
    const badNest1 = new SessionFileParser(goodFile);
    assert.equal(badNest1.hydrateCache({ schema: SESSION_CACHE_VERSION, offset: 50, toolHistory: [null] }), false);
    const badNest2 = new SessionFileParser(goodFile);
    assert.equal(badNest2.hydrateCache({ schema: SESSION_CACHE_VERSION, offset: 50, turnTools: [null] }), false);
    const badNest3 = new SessionFileParser(goodFile);
    assert.equal(badNest3.hydrateCache({ schema: SESSION_CACHE_VERSION, offset: 50, dailyLegacyModels: [[2, {}]] }), false);

    // Batch 3 rework #3: progressive scan Phase 2 must check generation & never re-add removed files 4/5 from cache; removal must emit update
    const progHome = path.join(tmp, 'prog-home');
    const progSess = path.join(progHome, 'sessions');
    fs.mkdirSync(progSess, { recursive: true });
    const progFiles = [];
    for (let i = 1; i <= 5; i++) {
      const pf = path.join(progSess, `s${i}.jsonl`);
      fs.writeFileSync(pf, JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id: `aaaaaaaa-0000-4000-8000-00000000000${i}`, title: `S${i}` } }) + '\n', 'utf8');
      const mt = new Date(Date.now() - (6 - i) * 10000);
      fs.utimesSync(pf, mt, mt);
      progFiles.push(pf);
    }
    const progCache = path.join(tmp, 'prog-cache.json.gz');
    const preEng = new CodexDataEngine(progHome, { cachePath: progCache });
    await preEng.start({ watch: false, fetchQuota: false });
    await preEng.saveDiskCacheAsync();
    preEng.stop();

    const pEng = new CodexDataEngine(progHome, { cachePath: progCache });
    let updateCount = 0;
    pEng.on('update', () => { updateCount += 1; });
    await pEng.scan(true, true); // Phase 1 parses top 3 newest (progFiles[2..4]); Phase 2 schedules progFiles[0..1]
    // Remove Phase-2 files (progFiles[0..1]) AND one already-loaded hot file (progFiles[2])
    fs.unlinkSync(progFiles[0]);
    fs.unlinkSync(progFiles[1]);
    fs.unlinkSync(progFiles[2]);
    const beforeDelUpdates = updateCount;
    await pEng.scan(false, false);
    await new Promise(r => setTimeout(r, 40));
    assert.equal(pEng.parsers.size, 2, 'removed files must not be re-added by stale Phase 2 progressive task');
    assert.ok(!pEng.parsers.has(progFiles[0]) && !pEng.parsers.has(progFiles[1]) && !pEng.parsers.has(progFiles[2]));
    assert.ok(updateCount > beforeDelUpdates, 'removing active files must emit update');
    pEng.stop();

    // Batch 3 rework #4: 229B initial + 229B append + 229B append -> processLine called exactly 3 times (NOT 5!)
    const fHead = path.join(tmp, 'head-sig-229.jsonl');
    const pad229 = JSON.stringify({ timestamp: ts, type: 'note', payload: { x: 'a'.repeat(150) } }) + '\n';
    const bLen = Buffer.byteLength(pad229, 'utf8');
    assert.ok(bLen > 180 && bLen < 256, `expected single line < 256B, got ${bLen}`);
    fs.writeFileSync(fHead, pad229, 'utf8');
    const pHead = new SessionFileParser(fHead);
    let procCalls = 0;
    const origProc = pHead.processLine.bind(pHead);
    pHead.processLine = ln => { procCalls += 1; return origProc(ln); };
    await pHead.refresh();
    assert.equal(procCalls, 1);
    fs.appendFileSync(fHead, pad229, 'utf8');
    await pHead.refresh();
    assert.equal(procCalls, 2);
    fs.appendFileSync(fHead, pad229, 'utf8');
    await pHead.refresh();
    assert.equal(procCalls, 3, `expected 3 processLine calls across 3 incremental writes, got ${procCalls}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P2-06/07/08 UTF-8 cross-chunk/refresh, equal-length rewrite/replace & corrupt cache recovery');
}

async function main() {
  testMassiveHistoryNoStackOverflow();
  await testConcurrentRefreshNoDoubleOrMiss();
  await testTokenCountBeforeUsageRecordNoDoubleCount();
  await testPureLegacy60RecordsFullAggregates();
  await testModernSpeedNoDoubleWeighting();
  await testUnifiedWaitingTimeout();
  await testDiscoverJsonlSortsBeforeCap();
  await testProjectSeparationAndNocturnalTimestamp();
  await testUtf8RewriteAndCorruptCache();
  console.log('ALL BATCH 3 SYNTHETIC REGRESSION TESTS PASSED.');
}

main().catch(err => { console.error(err); process.exitCode = 1; });
