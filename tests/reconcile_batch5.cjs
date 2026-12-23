'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { CodexDataEngine, localDay } = require('../host/codex-data.cjs');

const u100 = { input_tokens: 80, cached_input_tokens: 40, output_tokens: 20, reasoning_output_tokens: 0, total_tokens: 100 };
const u200 = { input_tokens: 160, cached_input_tokens: 80, output_tokens: 40, reasoning_output_tokens: 0, total_tokens: 200 };

function todayIso(hour = 10, sec = 0) {
  const d = new Date();
  d.setHours(hour, 5, sec, 0);
  return d.toISOString();
}

async function runCase(name, fn) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'pulse-b5-'));
  try {
    await fn(dir);
    console.log(`PASS ${name}`);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function writeLines(file, rows) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8');
}

async function appendLines(file, rows) {
  await fsp.appendFile(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8');
}

function makeEngine(dir) {
  const eng = new CodexDataEngine(dir, {
    cachePath: path.join(dir, 'cache.json.gz')
  });
  eng.scope = 'all';
  return eng;
}

(async () => {
  const tid1 = '11111111-1111-4111-8111-111111111111';

  // 1. Same response_id arriving late AFTER task_complete -> must reconcile to 100 across global/today/weekly/hourly/session & 1 turn
  await runCase('1. same response_id late after task_complete reconciles to 100 across all buckets', async dir => {
    const f = path.join(dir, 'sessions', 's1.jsonl');
    await writeLines(f, [
      { timestamp: todayIso(10, 0), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo', model: 'gpt-5.4' } },
      { timestamp: todayIso(10, 1), type: 'event_msg', payload: { type: 'task_started', turn_id: 'turn-alpha' } },
      { timestamp: todayIso(10, 2), type: 'event_msg', payload: { type: 'token_count', response_id: 'r1', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(10, 3), type: 'event_msg', payload: { type: 'task_complete' } },
      { timestamp: todayIso(10, 4), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r1', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } }
    ]);
    const eng = makeEngine(dir);
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot();
    eng.stop();
    assert.equal(snap.today.total, 100, 'today total');
    assert.equal(snap.today.requests, 1, 'today requests');
    assert.equal(snap.session.totalTokens, 100, 'session totalTokens');
    assert.equal(snap.session.requests, 1, 'session requests');
    assert.equal(snap.models[0].total_tokens, 100, 'model total_tokens');
    assert.equal(snap.models[0].requests, 1, 'model requests');
    const dayEntry = snap.trend.days7.find(x => x.date === localDay(Date.now()));
    assert.equal(dayEntry?.tokens, 100, 'daily tokens');
    assert.equal(dayEntry?.requests, 1, 'daily requests');
    assert.equal(snap.trend.hourly24[10].tokens, 100, 'hourly24 tokens');
    assert.equal(snap.trend.hourly24[10].requests, 1, 'hourly24 requests');
    const curWeek = snap.trend.weeklyCycles.find(c => c.isCurrent) || snap.trend.weeklyCycles.at(-1);
    assert.equal(curWeek.tokens, 100, 'weeklyCycles tokens');
    assert.equal(curWeek.requests, 1, 'weeklyCycles requests');
    assert.equal(snap.session.completedTurns.length, 1);
    assert.equal(snap.session.completedTurns[0].tokens, 100);
    assert.equal(snap.session.completedTurns[0].turnId, 'turn-alpha');
    assert.equal(snap.session.completedTurns[0].turnIndex, 0);
    assert.equal(snap.session.completedTurns[0].responseId, 'r1');
    assert.equal(snap.session.turnHistory.length, 1);
  });

  // 2. Same response_id arriving late AFTER cache save/hydrate round-trip
  await runCase('2. same response_id late after cache round-trip still reconciles cleanly', async dir => {
    const f = path.join(dir, 'sessions', 's2.jsonl');
    await writeLines(f, [
      { timestamp: todayIso(11, 0), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo', model: 'gpt-5.4' } },
      { timestamp: todayIso(11, 1), type: 'event_msg', payload: { type: 'task_started', turn_id: 'turn-cache' } },
      { timestamp: todayIso(11, 2), type: 'event_msg', payload: { type: 'token_count', response_id: 'r1', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(11, 3), type: 'event_msg', payload: { type: 'task_complete' } }
    ]);
    const eng1 = makeEngine(dir);
    await eng1.start({ watch: false, fetchQuota: false });
    await eng1.saveDiskCacheAsync();
    eng1.stop();

    await appendLines(f, [
      { timestamp: todayIso(11, 4), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r1', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } }
    ]);
    const eng2 = makeEngine(dir);
    await eng2.start({ watch: false, fetchQuota: false });
    const snap = eng2.snapshot();
    eng2.stop();
    assert.equal(snap.today.total, 100);
    assert.equal(snap.today.requests, 1);
    assert.equal(snap.session.totalTokens, 100);
    assert.equal(snap.models[0].total_tokens, 100);
    assert.equal(snap.trend.hourly24[11].tokens, 100);
    assert.equal(snap.session.completedTurns.length, 1);
    assert.equal(snap.session.completedTurns[0].tokens, 100);
    assert.equal(snap.session.turnHistory.length, 1);
  });

  // 3. Same response_id arriving late even AFTER Turn 2 started (must not pollute Turn 2)
  await runCase('3. late r1 arriving during turn 2 reconciles without polluting turn 2', async dir => {
    const f = path.join(dir, 'sessions', 's3.jsonl');
    await writeLines(f, [
      { timestamp: todayIso(12, 0), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo', model: 'gpt-5.4' } },
      { timestamp: todayIso(12, 1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { timestamp: todayIso(12, 2), type: 'event_msg', payload: { type: 'token_count', response_id: 'r1', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(12, 3), type: 'event_msg', payload: { type: 'task_complete' } },
      { timestamp: todayIso(12, 4), type: 'event_msg', payload: { type: 'task_started', turn_id: 't2' } },
      { timestamp: todayIso(12, 5), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r2', model: 'gpt-5.4', usage: u200, duration_ms: 1500 } },
      { timestamp: todayIso(12, 6), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r1', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } },
      { timestamp: todayIso(12, 7), type: 'event_msg', payload: { type: 'task_complete' } }
    ]);
    const eng = makeEngine(dir);
    await eng.start({ watch: false, fetchQuota: false });
    const snap = eng.snapshot();
    eng.stop();
    assert.equal(snap.today.total, 300);
    assert.equal(snap.today.requests, 2);
    assert.equal(snap.session.totalTokens, 300);
    assert.equal(snap.models[0].total_tokens, 300);
    assert.equal(snap.session.completedTurns.length, 2);
    assert.equal(snap.session.completedTurns[0].turnId, 't1');
    assert.equal(snap.session.completedTurns[0].tokens, 100);
    assert.equal(snap.session.completedTurns[1].turnId, 't2');
    assert.equal(snap.session.completedTurns[1].tokens, 200);
    assert.equal(snap.session.completedTurns[1].turnIndex, 1);
    assert.equal(snap.session.totalCompletedTurns, 2);
  });

  // 4. Explicit DIFFERENT response_id with identical usage MUST NOT merge by usage
  await runCase('4. explicit different response_id r1 vs r2 with same usage counts 200 (never falsely merges)', async dir => {
    const f = path.join(dir, 'sessions', 's4.jsonl');
    await writeLines(f, [
      { timestamp: todayIso(13, 0), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo' } },
      { timestamp: todayIso(13, 0), type: 'turn_context', payload: { model: 'gpt-5.4' } },
      { timestamp: todayIso(13, 1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't-diff' } },
      { timestamp: todayIso(13, 2), type: 'event_msg', payload: { type: 'token_count', response_id: 'r1', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(13, 3), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r2', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } },
      { timestamp: todayIso(13, 4), type: 'event_msg', payload: { type: 'task_complete' } }
    ]);
    const eng = makeEngine(dir);
    await eng.start({ watch: false, fetchQuota: false });
    let snap = eng.snapshot();
    assert.equal(snap.today.total, 200, 'r1 + r2 must be 200');
    assert.equal(snap.today.requests, 2, 'r1 + r2 must be 2 requests');
    assert.equal(snap.session.totalTokens, 200);
    assert.equal(snap.models[0].total_tokens, 200);
    assert.equal(snap.trend.hourly24[13].tokens, 200);
    assert.equal((snap.trend.weeklyCycles.find(c => c.isCurrent) || snap.trend.weeklyCycles.at(-1)).tokens, 200);
    assert.equal(snap.session.completedTurns[0].tokens, 200);
    assert.equal(snap.session.completedTurns[0].steps, 2);

    // If r1 subsequently arrives late as modern record, total remains 200 (not 300)
    await appendLines(f, [
      { timestamp: todayIso(13, 5), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r1', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } }
    ]);
    await eng.scan();
    snap = eng.snapshot();
    eng.stop();
    assert.equal(snap.today.total, 200, 'late r1 after r2 must still total 200');
    assert.equal(snap.today.requests, 2);
    assert.equal(snap.models[0].total_tokens, 200);
  });

  // 5. No-ID token_count: same-turn fallback succeeds, cross-turn / post-complete MUST NOT merge
  await runCase('5. no-ID token_count matches same turn only and never crosses task_complete or new turn', async dir => {
    const fSame = path.join(dir, 'sessions', 's5a.jsonl');
    await writeLines(fSame, [
      { timestamp: todayIso(14, 0), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo', model: 'gpt-5.4' } },
      { timestamp: todayIso(14, 1), type: 'event_msg', payload: { type: 'task_started', turn_id: 't-same' } },
      { timestamp: todayIso(14, 2), type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(14, 3), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r1', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } },
      { timestamp: todayIso(14, 4), type: 'event_msg', payload: { type: 'task_complete' } }
    ]);
    const engA = makeEngine(dir);
    await engA.start({ watch: false, fetchQuota: false });
    const snapA = engA.snapshot();
    engA.stop();
    assert.equal(snapA.today.total, 100, 'no-ID same turn should reconcile to 100');
    assert.equal(snapA.today.requests, 1);
    assert.equal(snapA.models[0].total_tokens, 100);

    // Cross new turn (no ID in turn 1, modern in turn 2) -> must NOT merge (200 / 2)
    await fsp.rm(fSame);
    const fCross = path.join(dir, 'sessions', 's5b.jsonl');
    await writeLines(fCross, [
      { timestamp: todayIso(14, 10), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo' } },
      { timestamp: todayIso(14, 10), type: 'turn_context', payload: { model: 'gpt-5.4' } },
      { timestamp: todayIso(14, 11), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { timestamp: todayIso(14, 12), type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(14, 13), type: 'event_msg', payload: { type: 'task_complete' } },
      { timestamp: todayIso(14, 14), type: 'event_msg', payload: { type: 'task_started', turn_id: 't2' } },
      { timestamp: todayIso(14, 15), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r2', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } },
      { timestamp: todayIso(14, 16), type: 'event_msg', payload: { type: 'task_complete' } }
    ]);
    const engB = makeEngine(dir);
    await engB.start({ watch: false, fetchQuota: false });
    const snapB = engB.snapshot();
    engB.stop();
    assert.equal(snapB.today.total, 200, 'no-ID must never merge across new turn');
    assert.equal(snapB.today.requests, 2);
    assert.equal(snapB.models[0].total_tokens, 200);
    assert.equal(snapB.session.completedTurns.length, 2);

    // 5c: Post-complete same-turn (before next task_started) with SAME/close timestamp & NO intermediate request -> reconciles to 100 / 1
    await fsp.rm(fCross);
    const fPostSame = path.join(dir, 'sessions', 's5c.jsonl');
    const tsSame = todayIso(14, 20);
    await writeLines(fPostSame, [
      { timestamp: tsSame, type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo' } },
      { timestamp: tsSame, type: 'turn_context', payload: { model: 'gpt-5.4' } },
      { timestamp: tsSame, type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { timestamp: tsSame, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: tsSame, type: 'event_msg', payload: { type: 'task_complete' } },
      { timestamp: tsSame, type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r1', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } }
    ]);
    const engC = makeEngine(dir);
    await engC.start({ watch: false, fetchQuota: false });
    const snapC = engC.snapshot();
    engC.stop();
    assert.equal(snapC.today.total, 100, 'no-ID post-complete same-timestamp modern must reconcile to 100');
    assert.equal(snapC.today.requests, 1);
    assert.equal(snapC.models[0].total_tokens, 100);
    assert.equal(snapC.session.completedTurns.length, 1);
    assert.equal(snapC.session.completedTurns[0].tokens, 100);

    // 5d: Post-complete with distant timestamp (+15s) -> MUST NOT merge (200 / 2)
    await fsp.rm(fPostSame);
    const fPostFar = path.join(dir, 'sessions', 's5d.jsonl');
    await writeLines(fPostFar, [
      { timestamp: todayIso(14, 20), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo' } },
      { timestamp: todayIso(14, 20), type: 'turn_context', payload: { model: 'gpt-5.4' } },
      { timestamp: todayIso(14, 21), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { timestamp: todayIso(14, 22), type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(14, 23), type: 'event_msg', payload: { type: 'task_complete' } },
      { timestamp: todayIso(14, 38), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r2', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } }
    ]);
    const engD = makeEngine(dir);
    await engD.start({ watch: false, fetchQuota: false });
    const snapD = engD.snapshot();
    engD.stop();
    assert.equal(snapD.today.total, 200, 'no-ID post-complete distant timestamp must not merge');
    assert.equal(snapD.today.requests, 2);

    // 5e: Post-complete with intermediate different modern request -> MUST NOT merge later equal-usage request
    await fsp.rm(fPostFar);
    const fPostMid = path.join(dir, 'sessions', 's5e.jsonl');
    const u60 = { input_tokens: 50, cached_input_tokens: 20, output_tokens: 10, reasoning_output_tokens: 0, total_tokens: 60 };
    await writeLines(fPostMid, [
      { timestamp: todayIso(14, 40), type: 'session_meta', payload: { id: tid1, cwd: 'D:/work/demo' } },
      { timestamp: todayIso(14, 40), type: 'turn_context', payload: { model: 'gpt-5.4' } },
      { timestamp: todayIso(14, 40), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
      { timestamp: todayIso(14, 40), type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: u100, total_token_usage: u100 } } },
      { timestamp: todayIso(14, 40), type: 'event_msg', payload: { type: 'task_complete' } },
      { timestamp: todayIso(14, 41), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r-mid', model: 'gpt-5.4', usage: u60, duration_ms: 500 } },
      { timestamp: todayIso(14, 41), type: 'token_usage_record', payload: { thread_id: tid1, response_id: 'r-late', model: 'gpt-5.4', usage: u100, duration_ms: 1000 } }
    ]);
    const engE = makeEngine(dir);
    await engE.start({ watch: false, fetchQuota: false });
    const snapE = engE.snapshot();
    engE.stop();
    assert.equal(snapE.today.total, 260, 'intermediate modern request must invalidate finalized no-ID fallback');
    assert.equal(snapE.today.requests, 3);
  });

  console.log('ALL BATCH 5 RECONCILIATION TESTS PASSED.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
