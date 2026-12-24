'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { CodexDataEngine, localDay, speedStatus, contextStatus, normalizeQuotaWindows, normalizeTiboReset, readGitStatusCached, readGitDiffStatCached, readGitFileDiffAsync, saveExportFileAtomic, resolveSafeExportPath } = require('../host/codex-data.cjs');
const { pickTargetPages, CdpInjector } = require('../host/cdp-injector.cjs');

async function testPasteDispatch() {
  const injector = new CdpInjector();
  const keys = [], receipts = [];
  let allowed = true, failAt = '', otherCalls = 0;
  const other = { send: async () => { otherCalls++; } };
  const sender = { send: async (method, params) => {
    if (method === 'Runtime.evaluate') {
      if (params.returnByValue) {
        assert.match(params.expression, /canPaste.*"paste-test"/);
        if (failAt === 'replace') injector.sessions.set('sender', { session: other });
        return { result: { value: allowed } };
      }
      receipts.push(JSON.parse(params.expression.match(/__codexPulseEvent\((.*)\);$/)[1]));
    } else {
      assert.equal(method, 'Input.dispatchKeyEvent');
      assert.equal(params.code, 'KeyV');
      keys.push(params.type);
      if (params.type === failAt) throw new Error('transport interrupted');
    }
  } };
  injector.sessions.set('other', { session: other, lastActiveAt: 2 });
  injector.sessions.set('sender', { session: sender, lastActiveAt: 1 });
  const paste = (target = 'sender') => injector.dispatchShortcutTo(target, 'paste', 'paste-test');
  assert.equal(await paste('gone'), false);
  assert.equal(await paste(), true);
  assert.deepEqual(keys.splice(0), ['rawKeyDown', 'keyUp']);
  assert.deepEqual(receipts.pop(), { type: 'shortcutResult', action: 'paste', reqId: 'paste-test', status: 'dispatched' });
  allowed = false;
  assert.equal(await paste(), false);
  assert.equal(receipts.pop().status, 'not-dispatched');
  assert.deepEqual(keys, []);
  allowed = true;
  for (failAt of ['rawKeyDown', 'keyUp']) {
    assert.equal(await paste(), false);
    assert.equal(receipts.pop().status, 'unknown');
    assert.deepEqual(keys.splice(0), failAt === 'keyUp' ? ['rawKeyDown', 'keyUp'] : ['rawKeyDown']);
  }
  failAt = 'replace';
  assert.equal(await paste(), false);
  assert.deepEqual(keys, []);
  assert.deepEqual(receipts, []);
  assert.equal(otherCalls, 0, 'a stale paste or receipt must never follow the active target');
  console.log('PASS CDP paste dispatch, receipt and target isolation');
}

function testExecutionSteps() {
  const { SessionFileParser } = require('../host/codex-data.cjs');
  const id = '11111111-2222-4333-8444-555555555555';
  const parser = new SessionFileParser('rollout-' + id + '.jsonl');
  const engine = new CodexDataEngine(process.cwd(), { fetchQuota: false, cachePath: false });
  engine.parsers.set(parser.filename, parser);
  const send = (type, payload) => parser.processLine(JSON.stringify({ type, payload, timestamp: new Date().toISOString() }));
  send('session_meta', { id });
  send('event_msg', { type: 'task_started', turn_id: id });
  const cases = [
    ['exec', 'await tools.exec_command({cmd:"rg -n title src/optics-vial.js"})', '搜索代码 · optics-vial.js'],
    ['exec', 'rg -n password.py', '搜索代码'],
    ['exec', 'Get-Content -Encoding utf8 src/pulse-plugin.js', '读取文件 · pulse-plugin.js'],
    ['exec', 'Get-Content D:\\private\\credentials.json', '读取文件'],
    ['exec', 'await tools.apply_patch(`*** Begin Patch\n*** Update File: src/main.js\n@@\n+secret`)', '修改文件 · main.js'],
    ['exec', 'node build.cjs', '构建项目'],
    ['exec', 'python -B tests/layout_batch5_browser.py', '运行测试 · layout_batch5_browser.py'],
    ['exec', 'fetch("https://example.com/?token=secret")', '执行脚本'],
    ['wait', '', '等待执行结果'],
    ['request_user_input_async', '', '向你提问'],
    ['sleep', '', '定时等待']
  ];
  for (const [name, input, label] of cases) {
    send('response_item', { type: 'custom_tool_call', name, input, call_id: 'test' });
    assert.equal(parser.turnTools.at(-1).label, label);
    send('response_item', { type: 'custom_tool_call_output', call_id: 'test' });
    assert.equal(parser.toolHistory.at(-1).label, label);
  }
  const ledger = engine.snapshot({ uiThreadId: id }).tools;
  assert.equal(ledger.byAction.reduce((n, row) => n + row.count, 0), cases.length);
  assert.equal(ledger.byAction.find(t => t.name === '读取文件').count, 2);
  assert.equal(ledger.byName.find(t => t.name === 'exec').count, 8);
  assert.doesNotMatch(JSON.stringify(ledger), /password|secret|credentials|private|example\.com/);
  assert.ok(ledger.recent.some(t => t.label === '修改文件 · main.js'));
  parser.offset = 123;
  const cache = parser.toCache();
  const warm = new SessionFileParser(parser.filename);
  assert.ok(warm.hydrateCache(cache));
  assert.deepEqual(warm.toolHistory, parser.toolHistory);
  const old = { ...cache, toolHistory: cache.toolHistory.map(({ label, ...rest }) => rest) };
  assert.ok(warm.hydrateCache(old));
  assert.equal(warm.toolHistory[0].label, '执行脚本');
  assert.equal(warm.toolHistory.at(-2).label, '向你提问');
  const recentEngine = new CodexDataEngine(process.cwd(), { fetchQuota: false, cachePath: false });
  recentEngine._cacheMap.set(parser.filename, { ...old, updatedAt: Date.now() });
  assert.equal(recentEngine.getOrCreateParser(parser.filename).offset, 0);
  send('response_item', { type: 'function_call', name: 'exec_command', arguments: '{"cmd":"git diff --check"}' });
  assert.equal(parser.turnTools.at(-1).label, '检查代码差异');
  send('event_msg', { type: 'exec_command_begin', command: ['pwsh', '-Command', 'git status --short'] });
  assert.equal(parser.turnTools.at(-1).label, '查看工作区状态');
  send('event_msg', { type: 'task_complete' });
  const session = () => engine.snapshot({ uiThreadId: id }).session;
  assert.equal(session().activePhase, 'completed');
  assert.doesNotMatch(JSON.stringify(parser.turnTools), /password|secret|credentials|private|example\.com/);
  parser.completedAt -= 7000;
  assert.equal(session().activePhase, 'idle');
  assert.equal(session().turnSteps.doneCount, 6);
  const row = () => engine.snapshot({ threadId: id }).sessionsList.find(it => it.threadId === id);
  assert.equal(row().completedAt, parser.completedAt);
  send('event_msg', { type: 'task_started' });
  send('event_msg', { type: 'exec_command_begin', call_id: 'retry' });
  send('event_msg', { type: 'exec_command_end', call_id: 'retry', exit_code: 1 });
  assert.equal(engine.snapshot({ uiThreadId: id }).tools.byAction.find(t => t.name === '执行终端命令').errors, 1);
  assert.equal(row().status, 'running');
  send('event_msg', { type: 'task_complete' });
  assert.equal(row().status, 'completed');
  send('event_msg', { type: 'task_started' });
  send('event_msg', { type: 'turn_aborted', reason: 'user_cancelled' });
  assert.equal(row().status, 'idle');
  send('event_msg', { type: 'task_started' });
  send('event_msg', { type: 'turn_aborted', reason: 'timeout' });
  assert.equal(row().status, 'error');
  send('event_msg', { type: 'task_started' });
  assert.equal(row().status, 'running');
  send('event_msg', { type: 'turn_failed' });
  assert.equal(row().status, 'error');
  send('event_msg', { type: 'task_complete' });
  assert.equal(row().status, 'completed');
}

async function main() {
  testExecutionSteps();
  await testPasteDispatch();
  // 1. Unit tests on synthetic isolated .codex fixture (dedup, models, heatmap, tools, quota pace)
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-data-'));
  try {
    const sessions = path.join(tmp, 'sessions', '2026', '12');
    fs.mkdirSync(sessions, { recursive: true });
    const now = new Date();
    const todayIso = now.toISOString();
    const yesterdayIso = new Date(now.getTime() - 86400000).toISOString();
    const tid = '11111111-2222-4333-8444-555555555555';
    const lines = [
      JSON.stringify({ timestamp: yesterdayIso, type: 'session_meta', payload: { id: tid, title: '测试会话', cwd: 'D:\\work\\demo-app' } }),
      JSON.stringify({ timestamp: yesterdayIso, type: 'turn_context', payload: { model: 'gpt-5.3-codex', model_context_window: 258400 } }),
      JSON.stringify({ timestamp: yesterdayIso, type: 'token_usage_record', payload: {
        thread_id: tid, response_id: 'resp-1', model: 'gpt-5.3-codex',
        usage: { input_tokens: 10000, cached_input_tokens: 7000, output_tokens: 2000, reasoning_output_tokens: 500 },
        duration_ms: 4000, time_to_first_token_ms: 800
      }}),
      // Duplicate response_id must deduplicate rather than double-count
      JSON.stringify({ timestamp: yesterdayIso, type: 'token_usage_record', payload: {
        thread_id: tid, response_id: 'resp-1', model: 'gpt-5.3-codex',
        usage: { input_tokens: 10000, cached_input_tokens: 7000, output_tokens: 2000, reasoning_output_tokens: 500 },
        duration_ms: 4000, time_to_first_token_ms: 800
      }}),
      JSON.stringify({ timestamp: todayIso, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: todayIso, type: 'response_item', payload: { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'SECRET_DEV_PROMPT_TOKEN never searchable' }] } }),
      JSON.stringify({ timestamp: todayIso, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '请帮我排查 异常排查 端口占用与内存泄漏问题' }] } }),
      JSON.stringify({ timestamp: todayIso, type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '已定位 异常排查 原因：旧监听句柄未在 teardown 时释放。' }] } }),
      JSON.stringify({ timestamp: todayIso, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'c1', tool_name: 'run_shell' } }),
      JSON.stringify({ timestamp: todayIso, type: 'event_msg', payload: { type: 'exec_command_end', call_id: 'c1', exit_code: 1 } }),
      JSON.stringify({ timestamp: todayIso, type: 'response_item', payload: { type: 'function_call_output', call_id: 'c1', is_error: true, output: 'Error: EADDRINUSE 异常排查 端口 61849 已被占用' } }),
      JSON.stringify({ timestamp: todayIso, type: 'token_usage_record', payload: {
        thread_id: tid, response_id: 'resp-2', model: 'gpt-5.5',
        usage: { input_tokens: 180000, cached_input_tokens: 150000, output_tokens: 45000, reasoning_output_tokens: 12000 },
        duration_ms: 10000, time_to_first_token_ms: 1000,
        thread_token_usage: { input_tokens: 190000, cached_input_tokens: 157000, output_tokens: 47000, reasoning_output_tokens: 12500 }
      }}),
      JSON.stringify({ timestamp: todayIso, type: 'event_msg', payload: {
        type: 'token_count',
        rate_limits: {
          plan_type: 'plus',
          primary: { used_percent: 28, window_minutes: 300, resets_at: Math.floor((Date.now() + 3600000) / 1000) },
          secondary: { used_percent: 55, window_minutes: 10080, resets_at: Math.floor((Date.now() + 3 * 86400000) / 1000) }
        }
      }})
    ];
    fs.writeFileSync(path.join(sessions, 'rollout-test.jsonl'), lines.join('\n') + '\n', 'utf8');

    const engine = new CodexDataEngine(tmp);
    await engine.start({ watch: false, fetchQuota: false });
    const snap = engine.snapshot();
    // A restored session can have aggregate usage but no per-category breakdown.
    const parser = [...engine.parsers.values()].find(p => p.threadId === tid);
    const breakdown = parser.contextBreakdown;
    try {
      parser.contextBreakdown = null;
      assert.equal(engine.snapshot().session.contextBreakdown.remaining, 258400 - 225000);
    } finally {
      parser.contextBreakdown = breakdown;
    }
    const searchHits = await engine.searchSessions('异常排查');
    const devSecretHits = await engine.searchSessions('SECRET_DEV_PROMPT_TOKEN');
    engine.stop();

    assert.equal(snap.mode, 'live');
    assert.equal(snap.today.total, 225000);
    assert.ok(snap.today.billable > 0 && snap.today.billable < snap.today.total, snap.today);
    assert.ok(Array.isArray(snap.trend.weeklyCycles) && snap.trend.weeklyCycles.length === 6, snap.trend.weeklyCycles);
    assert.ok(snap.trend.weeklyCycles[5].isCurrent && snap.trend.weeklyCycles[5].tokens >= 225000, snap.trend.weeklyCycles[5]);
    assert.equal(snap.session.threadId, tid);
    assert.equal(snap.session.contextUsed, 225000);
    assert.equal(snap.session.contextWindow, 258400);
    assert.equal(snap.session.contextStatus, 'critical'); // 225000 / 258400 = 87.1% >= 85%
    const b = snap.session.contextBreakdown;
    assert.equal(b.uncached + b.cached + b.output + b.reasoning + b.remaining, 258400);
    assert.equal(snap.models.length, 2);
    assert.equal(snap.models[0].model, 'gpt-5.5');
    assert.equal(snap.models[1].model, 'gpt-5.3-codex');
    assert.equal(snap.models[1].total_tokens, 12000); // dedup verified
    assert.equal(snap.requests.length, 2);
    assert.ok(snap.today.costUsd > 0.5 && snap.today.cacheSavedUsd > 0.3);
    assert.equal(snap.tools.totalCalls, 1);
    assert.equal(snap.tools.byName[0].name, 'run_shell');
    assert.ok(Array.isArray(snap.tools.recent) && snap.tools.recent.length === 1);
    assert.ok(Array.isArray(snap.projects) && snap.projects.length >= 1 && snap.projects[0].name === 'demo-app');
    assert.equal(snap.trend.hourly24.length, 24);
    assert.ok(snap.trend.peakHour >= 0 && snap.trend.peakHour < 24);
    assert.ok(Array.isArray(snap.sessionsList) && snap.sessionsList.length >= 1);
    assert.ok(snap.models[0].costUsd > 0.5 && snap.models[0].peakSpeed > 0);
    assert.equal(snap.trend.days7.length, 7);
    assert.equal(snap.trend.days30.length, 30);
    assert.equal(snap.trend.heatmap365.length, 365);
    assert.equal(snap.quota.windows.length, 2);
    assert.ok(snap.quota.windows[1].pacePercent > 30 && snap.quota.windows[1].pacePercent < 55);
    assert.ok(typeof snap.quota.windows[1].etaText === 'string');
    assert.ok(typeof snap.quota.windows[1].depleteLabel === 'string');
    assert.ok(Number.isFinite(snap.quota.windows[1].burnPerDay));
    assert.ok(snap.session.contextHealth && typeof snap.session.contextHealth.advice === 'string');
    assert.ok(snap.session.contextHealth.peakJump && snap.session.contextHealth.peakJump.deltaTokens === 213000, snap.session.contextHealth);
    assert.ok(snap.tools.hotspots && snap.tools.hotspots.errors.length === 1 && snap.tools.hotspots.errors[0].errorRate === 100, snap.tools.hotspots);
    assert.ok(searchHits.items.length >= 2 && searchHits.items.every(it => it.snippet.length <= 220), searchHits);
    assert.equal(devSecretHits.items.length, 0, 'developer system prompts must never appear in search results');
    assert.equal(fs.readdirSync(tmp).length, 1, 'pure in-memory search must not write any index file to disk');
    const repoRoot = path.resolve(__dirname, '..');
    const gitSt = readGitStatusCached(repoRoot, new Map());
    const gitDiff = readGitDiffStatCached(repoRoot, new Map());
    assert.ok(gitSt && Array.isArray(gitSt.changedFiles), gitSt);
    assert.ok(gitDiff && typeof gitDiff.clean === 'boolean' && Array.isArray(gitDiff.files), gitDiff);
    assert.equal(speedStatus(72), 'fast');
    assert.equal(speedStatus(30), 'normal');
    assert.equal(speedStatus(15), 'slow');
    assert.equal(speedStatus(4), 'stalled');
    assert.equal(contextStatus(50, 1000000), 'warning');
    assert.equal(contextStatus(65, 1000000), 'critical');
    const qNorm = normalizeQuotaWindows([
      { percent: 40, minutes: 300, reset: Math.floor(Date.now() / 1000) + 7200 },
      { percent: 82, minutes: 10080, reset: Math.floor(Date.now() / 1000) + 4 * 86400 }
    ], 'plus', Date.now());
    assert.equal(qNorm.windows[0].remainingPercent, 60);
    assert.ok(qNorm.windows[0].resetPrediction && qNorm.windows[0].resetPrediction.windowKind === '5h' && qNorm.windows[0].resetPrediction.unitLabel === '%/h', qNorm.windows[0]);
    assert.ok(qNorm.windows[0].resetPrediction.resetClock && qNorm.windows[0].resetPrediction.countdown, qNorm.windows[0].resetPrediction);
    assert.ok(qNorm.windows[1].resetPrediction && qNorm.windows[1].resetPrediction.status === 'depleting' && qNorm.windows[1].resetPrediction.gapMinutes > 0, qNorm.windows[1].resetPrediction);
    // Just-reset 7-day weekly pool (1h elapsed, 2% used) must enter sampling rather than falsely warning depleting at 48%/day
    const nowSec = Math.floor(Date.now() / 1000);
    const qEarlyWeek = normalizeQuotaWindows([
      { percent: 2, minutes: 10080, reset: nowSec + 7 * 86400 - 3600 },
      { percent: 5, minutes: 300, reset: nowSec + 5 * 3600 - 900 }
    ], 'prolite', Date.now());
    assert.equal(qEarlyWeek.windows[0].resetPrediction.status, 'sampling', qEarlyWeek.windows[0].resetPrediction);
    assert.equal(qEarlyWeek.windows[0].resetPrediction.sampling, true);
    assert.ok(qEarlyWeek.windows[0].burnPerDay <= 2, qEarlyWeek.windows[0]);
    assert.ok((qEarlyWeek.windows[0].etaText || '').includes('采样中'), qEarlyWeek.windows[0]);
    assert.equal(qEarlyWeek.windows[1].resetPrediction.status, 'sampling', qEarlyWeek.windows[1].resetPrediction);
    // Heavy burst on day 1 (3h elapsed, 22% used) exits sampling and clamps denominator to 1 day (22%/day, not 176%/day)
    const qBurstWeek = normalizeQuotaWindows([
      { percent: 22, minutes: 10080, reset: nowSec + 7 * 86400 - 3 * 3600 }
    ], 'prolite', Date.now());
    assert.equal(qBurstWeek.windows[0].resetPrediction.status, 'depleting', qBurstWeek.windows[0].resetPrediction);
    assert.equal(qBurstWeek.windows[0].resetPrediction.burnRate, 22, qBurstWeek.windows[0].resetPrediction);
    const tbNorm = normalizeTiboReset(
      { lastResetAt: '2026-12-12T04:01:44.000Z', next24Hours: { probability: 0.382, low: 0.18, high: 0.56 }, nearTerm: { hours: 6, probability: 0.084 }, accuracy: { bandHits: 38, bandCounted: 64 }, liveAccuracy: { currentModel: { version: 'v1', twentyFourHours: { observedRate: 0.24, meanForecast: 0.29 } } } },
      { totalResets: 75, hoursSinceLastReset: 75.9, resetsLast30Days: 4, gaps: { meanDays: 6.1, recentMeanDays: 3.6, recentMedianDays: 2.6 }, banked: { count: 14, lastAt: '2026-11-26T05:49:19.000Z' } },
      [{ at: '2026-12-12T04:01:44.000Z', gapDays: 8.8, announcement: { text: 'Happy GPT-6.3 Astra day. Reset landed.', url: 'https://x.com/thsottiaux/status/2131602423676641488' } }]
    );
    assert.ok(tbNorm && tbNorm.ok && tbNorm.prob24h === 38.2 && tbNorm.level === 'warm' && tbNorm.recent.length === 1 && tbNorm.modelAccuracy?.bandHits === 38, tbNorm);

    // Verify historical task_complete (>6s ago) stays 'idle' rather than falsely celebrating
    const oldLines = [
      JSON.stringify({ timestamp: yesterdayIso, type: 'session_meta', payload: { id: '22222222-2222-4333-8444-555555555555', title: '旧会话' } }),
      JSON.stringify({ timestamp: yesterdayIso, type: 'event_msg', payload: { type: 'task_complete' } })
    ];
    fs.writeFileSync(path.join(sessions, 'rollout-old.jsonl'), oldLines.join('\n') + '\n', 'utf8');
    const oldEngine = new CodexDataEngine(tmp);
    oldEngine.setPassiveQuotaOnly(true);
    assert.equal(oldEngine.passiveQuotaOnly, true);
    await oldEngine.start({ watch: false, fetchQuota: false });
    const oldParser = [...oldEngine.parsers.values()].find(p => p.threadId === '22222222-2222-4333-8444-555555555555');
    assert.equal(oldParser.activePhase, 'idle');
    // Verify multi-step completedTurns aggregation on task_started -> multiple token_usage_record -> task_complete
    const aggTid = '33333333-3333-4333-8333-333333333333';
    const nowIso2 = new Date().toISOString();
    const aggLines = [
      JSON.stringify({ timestamp: nowIso2, type: 'session_meta', payload: { id: aggTid, title: '多步聚合测试', cwd: 'D:\\demo\\agg' } }),
      JSON.stringify({ timestamp: nowIso2, type: 'event_msg', payload: { type: 'task_started' } }),
      JSON.stringify({ timestamp: nowIso2, type: 'token_usage_record', payload: { thread_id: aggTid, response_id: 'r1', model: 'gpt-6.3-astra', duration_ms: 1200, usage: { input_tokens: 10000, cached_input_tokens: 9000, output_tokens: 200, total_tokens: 10200 } } }),
      // Mirror real Codex Desktop emitting token_count heartbeats alongside token_usage_record — must NOT double-count!
      JSON.stringify({ timestamp: nowIso2, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 10000, cached_input_tokens: 9000, output_tokens: 200 }, total_token_usage: { input_tokens: 10000, cached_input_tokens: 9000, output_tokens: 200 } } } }),
      JSON.stringify({ timestamp: nowIso2, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 10000, cached_input_tokens: 9000, output_tokens: 200 }, total_token_usage: { input_tokens: 10000, cached_input_tokens: 9000, output_tokens: 200 } } } }),
      JSON.stringify({ timestamp: nowIso2, type: 'token_usage_record', payload: { thread_id: aggTid, response_id: 'r2', model: 'gpt-6.3-astra', duration_ms: 1400, usage: { input_tokens: 12000, cached_input_tokens: 10000, output_tokens: 300, total_tokens: 12300 } } }),
      JSON.stringify({ timestamp: nowIso2, type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 12000, cached_input_tokens: 10000, output_tokens: 300 }, total_token_usage: { input_tokens: 22000, cached_input_tokens: 19000, output_tokens: 500 } } } }),
      JSON.stringify({ timestamp: nowIso2, type: 'event_msg', payload: { type: 'task_complete' } })
    ];
    fs.writeFileSync(path.join(sessions, 'rollout-agg.jsonl'), aggLines.join('\n') + '\n', 'utf8');
    await oldEngine.scan(false);
    const aggParser = [...oldEngine.parsers.values()].find(p => p.threadId === aggTid);
    assert.equal(aggParser.completedTurns.length, 1, aggParser.completedTurns);
    assert.equal(aggParser.completedTurns[0].steps, 2, aggParser.completedTurns[0]);
    assert.equal(aggParser.completedTurns[0].tokens, 22500, aggParser.completedTurns[0]);
    assert.equal(aggParser.completedTurns[0].billableTokens, 3500, aggParser.completedTurns[0]);
    oldEngine.stop();

    // 1b. Multi-window pickTargetPages filtering
    const pickedPages = pickTargetPages([
      { id: 'w1', type: 'page', title: 'ChatGPT', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1/1' },
      { id: 'w2', type: 'page', title: 'ChatGPT · Workspace 2', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1/2' },
      { id: 'wv', type: 'webview', title: 'auth', url: 'https://chatgpt.com/api/auth/session', webSocketDebuggerUrl: 'ws://127.0.0.1/3' },
      { id: 'dt', type: 'page', title: 'DevTools', url: 'devtools://devtools/bundled/inspector.html', webSocketDebuggerUrl: 'ws://127.0.0.1/4' },
      { id: 'bl', type: 'page', title: '', url: 'about:blank', webSocketDebuggerUrl: 'ws://127.0.0.1/5' },
      { id: 'wk', type: 'worker', title: '', url: '', webSocketDebuggerUrl: 'ws://127.0.0.1/6' }
    ]);
    assert.deepEqual(pickedPages.map(p => p.id), ['w1', 'w2'], pickedPages);

    // 1c. Async safe readGitFileDiffAsync (modified, staged, untracked, binary, traversal rejection, truncation)
    const gitTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-git-'));
    try {
      const gExec = args => execFileSync('git', args, { cwd: gitTmp, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      gExec(['init']);
      gExec(['config', 'user.email', 'test@local']);
      gExec(['config', 'user.name', 'Tester']);
      fs.writeFileSync(path.join(gitTmp, 'app.js'), 'const a = 1;\nconst b = 2;\n', 'utf8');
      fs.writeFileSync(path.join(gitTmp, 'staged.txt'), 'line1\n', 'utf8');
      gExec(['add', 'app.js', 'staged.txt']);
      gExec(['commit', '-m', 'init']);
      // Working tree modification
      fs.writeFileSync(path.join(gitTmp, 'app.js'), 'const a = 1;\nconst b = 42;\nconst c = 3;\n', 'utf8');
      // Staged modification
      fs.writeFileSync(path.join(gitTmp, 'staged.txt'), 'line1\nstaged-line2\n', 'utf8');
      gExec(['add', 'staged.txt']);
      // Untracked text & binary & long file (>250 lines)
      fs.writeFileSync(path.join(gitTmp, 'new_note.md'), '# hello\nworld\n', 'utf8');
      fs.writeFileSync(path.join(gitTmp, 'blob.bin'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]));
      fs.writeFileSync(path.join(gitTmp, 'huge.txt'), Array.from({ length: 320 }, (_, i) => `row_${i + 1}`).join('\n') + '\n', 'utf8');

      const dMod = await readGitFileDiffAsync(gitTmp, 'app.js');
      assert.ok(dMod.ok && dMod.add === 2 && dMod.del === 1 && dMod.diffText.includes('+const b = 42;'), dMod);
      const dStaged = await readGitFileDiffAsync(gitTmp, 'staged.txt');
      assert.ok(dStaged.ok && dStaged.add === 1 && dStaged.diffText.includes('+staged-line2'), dStaged);
      const dUntracked = await readGitFileDiffAsync(gitTmp, 'new_note.md');
      assert.ok(dUntracked.ok && dUntracked.status === '?' && dUntracked.diffText.includes('+# hello'), dUntracked);
      const dBin = await readGitFileDiffAsync(gitTmp, 'blob.bin');
      assert.ok(dBin.ok && dBin.binary === true && dBin.diffText === '', dBin);
      const dTrunc = await readGitFileDiffAsync(gitTmp, 'huge.txt');
      assert.ok(dTrunc.ok && dTrunc.truncated === true && dTrunc.diffText.split('\n').length <= 250, dTrunc);
      const dEsc1 = await readGitFileDiffAsync(gitTmp, '../outside.txt');
      assert.equal(dEsc1.ok, false, dEsc1);
      const dEsc2 = await readGitFileDiffAsync(gitTmp, 'C:\\Windows\\win.ini');
      assert.equal(dEsc2.ok, false, dEsc2);
    } finally {
      fs.rmSync(gitTmp, { recursive: true, force: true });
    }

    // 1d. Host atomic export writer + safe reveal path guard
    const expTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-exp-'));
    try {
      const e1 = saveExportFileAtomic({ fileName: 'my:bad/name?.md', content: '# Test\nhello\n', kind: 'conversation' }, expTmp);
      assert.ok(e1.ok && e1.fileName.endsWith('.md') && fs.existsSync(e1.path), e1);
      const e2 = saveExportFileAtomic({ fileName: e1.fileName, content: '# Test 2\n', kind: 'conversation' }, expTmp);
      assert.ok(e2.ok && e2.fileName !== e1.fileName && e2.fileName.endsWith('-2.md'), e2);
      const eJson = saveExportFileAtomic({ fileName: 'cfg.json', content: '{"a":1}', kind: 'config' }, expTmp);
      assert.ok(eJson.ok && eJson.fileName === 'cfg.json', eJson);
      assert.ok(resolveSafeExportPath(e1.path, expTmp) === fs.realpathSync(e1.path));
      assert.equal(resolveSafeExportPath(path.resolve(expTmp, '..'), expTmp), null);
    } finally {
      fs.rmSync(expTmp, { recursive: true, force: true });
    }

    // 1e. Subagent identity protection (replayed parent session_meta), paginated rollout dedup, exact project/model reconciliation, and multi-plan quota + resetCredits
    const subTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-sub-'));
    try {
      const sDir = path.join(subTmp, 'sessions', '2026', '12');
      fs.mkdirSync(sDir, { recursive: true });
      const mainId = 'aaaaaaaa-1111-4222-8333-444444444444';
      const sub1Id = 'bbbbbbbb-1111-4222-8333-444444444444';
      const sub2Id = 'cccccccc-1111-4222-8333-444444444444';
      const ts1 = new Date(Date.now() - 120000).toISOString();
      const ts2 = new Date(Date.now() - 30000).toISOString();
      // Paginated part 1 of main thread
      fs.writeFileSync(path.join(sDir, `rollout-part1-${mainId}.jsonl`), [
        JSON.stringify({ timestamp: ts1, type: 'session_meta', payload: { id: mainId, title: '主会话分页测试', cwd: 'D:\\work\\fleet' } }),
        JSON.stringify({ timestamp: ts1, type: 'turn_context', payload: { model: 'gpt-6.3-astra' } }),
        JSON.stringify({ timestamp: ts1, type: 'token_usage_record', payload: { thread_id: mainId, response_id: 'r-main-1', model: 'gpt-6.3-astra', usage: { input_tokens: 100000, cached_input_tokens: 90000, output_tokens: 2000, reasoning_output_tokens: 0 }, thread_token_usage: { input_tokens: 100000, cached_input_tokens: 90000, output_tokens: 2000, reasoning_output_tokens: 0 } } })
      ].join('\n') + '\n', 'utf8');
      // Paginated part 2 of same main thread (cumulative thread_token_usage includes part 1)
      fs.writeFileSync(path.join(sDir, `rollout-part2-${mainId}_extra.jsonl`), [
        JSON.stringify({ timestamp: ts2, type: 'session_meta', payload: { id: mainId, cwd: 'D:\\work\\fleet', history_mode: 'paginated' } }),
        JSON.stringify({ timestamp: ts2, type: 'turn_context', payload: { model: 'gpt-6.3-astra' } }),
        JSON.stringify({ timestamp: ts2, type: 'token_usage_record', payload: { thread_id: mainId, response_id: 'r-main-2', model: 'gpt-6.3-astra', usage: { input_tokens: 200000, cached_input_tokens: 180000, output_tokens: 4000, reasoning_output_tokens: 0 }, thread_token_usage: { input_tokens: 300000, cached_input_tokens: 270000, output_tokens: 6000, reasoning_output_tokens: 0 } } })
      ].join('\n') + '\n', 'utf8');
      // Subagent 1 with replayed parent session_meta + replayed parent token_usage_record + duplicate own response_id
      fs.writeFileSync(path.join(sDir, `rollout-sub1-${sub1Id}.jsonl`), [
        JSON.stringify({ timestamp: ts1, type: 'session_meta', payload: { id: sub1Id, parent_thread_id: mainId, agent_nickname: 'Newton', cwd: 'D:\\work\\fleet', source: { subagent: { thread_spawn: { parent_thread_id: mainId, depth: 1, agent_path: '/root/p4_update', agent_nickname: 'Newton' } } } } }),
        JSON.stringify({ timestamp: ts1, type: 'session_meta', payload: { id: mainId, title: '父会话标题不得污染子代理', source: 'vscode' } }),
        JSON.stringify({ timestamp: ts1, type: 'token_usage_record', payload: { thread_id: mainId, response_id: 'r-main-1', model: 'gpt-6.3-astra', usage: { input_tokens: 100000, cached_input_tokens: 90000, output_tokens: 2000, reasoning_output_tokens: 0 } } }),
        JSON.stringify({ timestamp: ts2, type: 'turn_context', payload: { model: 'gpt-6.1-terra' } }),
        JSON.stringify({ timestamp: ts2, type: 'event_msg', payload: { type: 'task_started' } }),
        JSON.stringify({ timestamp: ts2, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'sc1', tool_name: 'run_tests' } }),
        JSON.stringify({ timestamp: ts2, type: 'token_usage_record', payload: { thread_id: sub1Id, response_id: 'r-sub-1', model: 'gpt-6.1-terra', usage: { input_tokens: 150000, cached_input_tokens: 140000, output_tokens: 3000, reasoning_output_tokens: 0 } } }),
        JSON.stringify({ timestamp: ts2, type: 'token_usage_record', payload: { thread_id: sub1Id, response_id: 'r-sub-1', model: 'gpt-6.1-terra', usage: { input_tokens: 150000, cached_input_tokens: 140000, output_tokens: 3000, reasoning_output_tokens: 0 } } })
      ].join('\n') + '\n', 'utf8');
      // Subagent 2 (completed with error)
      fs.writeFileSync(path.join(sDir, `rollout-sub2-${sub2Id}.jsonl`), [
        JSON.stringify({ timestamp: ts1, type: 'session_meta', payload: { id: sub2Id, parent_thread_id: mainId, agent_nickname: 'Dalton', cwd: 'D:\\work\\fleet', source: { subagent: { thread_spawn: { parent_thread_id: mainId, depth: 1, agent_path: '/root/qa_audit', agent_nickname: 'Dalton' } } } } }),
        JSON.stringify({ timestamp: ts1, type: 'turn_context', payload: { model: 'gpt-6.1-terra' } }),
        JSON.stringify({ timestamp: ts2, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'sc2', tool_name: 'lint' } }),
        JSON.stringify({ timestamp: ts2, type: 'event_msg', payload: { type: 'exec_command_end', call_id: 'sc2', exit_code: 1 } }),
        JSON.stringify({ timestamp: ts2, type: 'event_msg', payload: { type: 'task_complete' } }),
        JSON.stringify({ timestamp: ts2, type: 'token_usage_record', payload: { thread_id: sub2Id, response_id: 'r-sub-2', model: 'gpt-6.1-terra', usage: { input_tokens: 50000, cached_input_tokens: 40000, output_tokens: 1000, reasoning_output_tokens: 0 } } })
      ].join('\n') + '\n', 'utf8');

      const sEng = new CodexDataEngine(subTmp);
      await sEng.start({ watch: false, fetchQuota: false });
      const snCur = sEng.snapshot();
      assert.equal(snCur.sessionCount, 1, 'only 1 main session should be counted');
      assert.equal(snCur.subagentTotalCount, 2, '2 subagents should be counted separately');
      assert.equal(snCur.sessionsList.length, 1, 'sessionsList should group subagents under parent');
      assert.equal(snCur.sessionsList[0].subagentCount, 2, snCur.sessionsList[0]);
      assert.equal(snCur.session.threadId, mainId, 'active session must stay on main thread');
      assert.equal(snCur.session.mainTokens, 306000, 'paginated files must not double-count main tokens');
      assert.equal(snCur.session.subagentTokens, 204000, snCur.session);
      assert.equal(snCur.session.totalTokens, 510000, 'current scope must include main + subagents');
      assert.equal(snCur.projects[0].sessions, 1);
      assert.equal(snCur.projects[0].subagents, 2);
      assert.equal(snCur.projects[0].tokens, 510000, 'projects must reconcile identically with models');
      assert.equal(snCur.subagents.totalCount, 2);
      assert.equal(snCur.subagents.runningCount, 1);
      assert.equal(snCur.subagents.errorCount, 1);
      assert.equal(snCur.subagents.items[0].threadId, sub1Id, 'subagent threadId must not be overwritten by replayed parent meta');
      assert.equal(snCur.subagents.items[0].shortPath, 'p4_update');
      // Selecting a subagent passively (without explicit lock) must promote to parent main session, never 2x-count subagent
      sEng.selectedThreadId = sub1Id;
      const snPromoted = sEng.snapshot();
      assert.equal(snPromoted.session.threadId, mainId, 'unlocked selectedThreadId on subagent must promote to parent main');
      assert.equal(snPromoted.session.totalTokens, 510000, 'promoted session must not double-count subagent');
      // Locking onto a subagent focuses session telemetry solely on that subagent (and parent title must not leak)
      sEng.setLockedThread(sub1Id);
      const snLocked = sEng.snapshot();
      assert.equal(snLocked.session.threadId, sub1Id);
      assert.equal(snLocked.session.isSubagent, true);
      assert.ok(!snLocked.session.title.includes('父会话标题'), snLocked.session.title);
      assert.equal(snLocked.session.totalTokens, 153000);
      assert.equal(snLocked.session.turnHistory.length, 1, 'duplicate response_id must not double-record turnHistory');
      assert.equal(snLocked.subagents.lockedSubagentId, sub1Id);
      sEng.stop();

      // Dynamic 30-day window & resetCredits & ISO expiry & expired session window filtering
      const qFree = normalizeQuotaWindows([
        { percent: 15, minutes: 43200, reset: new Date(Date.now() + 20 * 86400000).toISOString() }
      ], 'free', Date.now(), 'official', {
        resetCredits: { availableCount: 1, credits: [{ id: 'rc1', title: 'Full reset', expiresAt: Date.now() + 10 * 86400000 }] }
      });
      assert.equal(qFree.windows[0].shortTag, '月', qFree.windows[0]);
      assert.equal(qFree.windows[0].kind, 'monthly');
      assert.ok(Number.isFinite(qFree.windows[0].resetsAt), qFree.windows[0]);
      assert.equal(qFree.resetCredits.availableCount, 1);
      const qExpired = normalizeQuotaWindows([
        { percent: 46, minutes: 10080, reset: Math.floor(Date.now() / 1000) - 3600 }
      ], 'prolite', Date.now() - 7200000, 'session');
      assert.equal(qExpired.windows.length, 0, 'expired session-file quota windows must be dropped');

      // 1f. Cross-session parallel background tasks: urgency sort (waiting > running), subagent status rollup, stale ghost suppression
      const bgTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-bg-'));
      try {
        const bDir = path.join(bgTmp, 'sessions', '2026', '12');
        fs.mkdirSync(bDir, { recursive: true });
        const fgId = '11111111-1111-4222-8333-444444444441';
        const bgWaitId = '22222222-1111-4222-8333-444444444442';
        const bgRunId = '33333333-1111-4222-8333-444444444443';
        const bgRunSubId = '44444444-1111-4222-8333-444444444444';
        const bgStaleId = '55555555-1111-4222-8333-444444444445';
        const nowTs = new Date(Date.now() - 5000).toISOString();
        const staleTs = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        fs.writeFileSync(path.join(bDir, `rollout-fg-${fgId}.jsonl`), [
          JSON.stringify({ timestamp: nowTs, type: 'session_meta', payload: { id: fgId, title: '前台会话', cwd: 'D:\\work\\appA' } }),
          JSON.stringify({ timestamp: nowTs, type: 'event_msg', payload: { type: 'task_complete' } })
        ].join('\n') + '\n', 'utf8');
        fs.writeFileSync(path.join(bDir, `rollout-bgwait-${bgWaitId}.jsonl`), [
          JSON.stringify({ timestamp: nowTs, type: 'session_meta', payload: { id: bgWaitId, title: '部署审批对话', cwd: 'D:\\work\\ops' } }),
          JSON.stringify({ timestamp: nowTs, type: 'event_msg', payload: { type: 'task_started' } }),
          JSON.stringify({ timestamp: nowTs, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'w1', tool_name: 'request_user_input' } })
        ].join('\n') + '\n', 'utf8');
        fs.writeFileSync(path.join(bDir, `rollout-bgrun-${bgRunId}.jsonl`), [
          JSON.stringify({ timestamp: nowTs, type: 'session_meta', payload: { id: bgRunId, title: '后台测试对话', cwd: 'D:\\work\\qa' } })
        ].join('\n') + '\n', 'utf8');
        fs.writeFileSync(path.join(bDir, `rollout-bgrunsub-${bgRunSubId}.jsonl`), [
          JSON.stringify({ timestamp: nowTs, type: 'session_meta', payload: { id: bgRunSubId, parent_thread_id: bgRunId, agent_nickname: 'Runner', cwd: 'D:\\work\\qa', source: { subagent: { thread_spawn: { parent_thread_id: bgRunId, depth: 1, agent_path: '/root/test' } } } } }),
          JSON.stringify({ timestamp: nowTs, type: 'event_msg', payload: { type: 'task_started' } }),
          JSON.stringify({ timestamp: nowTs, type: 'event_msg', payload: { type: 'exec_command_begin', call_id: 'r1', tool_name: 'pytest' } })
        ].join('\n') + '\n', 'utf8');
        const staleFile = path.join(bDir, `rollout-bgstale-${bgStaleId}.jsonl`);
        fs.writeFileSync(staleFile, [
          JSON.stringify({ timestamp: staleTs, type: 'session_meta', payload: { id: bgStaleId, title: '半小时前断掉的幽灵会话', cwd: 'D:\\work\\old' } }),
          JSON.stringify({ timestamp: staleTs, type: 'event_msg', payload: { type: 'task_started' } })
        ].join('\n') + '\n', 'utf8');
        const oldDate = new Date(Date.now() - 30 * 60 * 1000);
        fs.utimesSync(staleFile, oldDate, oldDate);

        const bEng = new CodexDataEngine(bgTmp);
        await bEng.start({ watch: false, fetchQuota: false });
        bEng.selectedThreadId = fgId;
        const bSnap = bEng.snapshot();
        assert.equal(bSnap.session.threadId, fgId);
        assert.equal(bSnap.backgroundTasks.waitingCount, 1, bSnap.backgroundTasks);
        assert.equal(bSnap.backgroundTasks.runningCount, 1, 'subagent running status must roll up to parent background session');
        assert.equal(bSnap.backgroundTasks.liveCount, 2, 'stale >20m session must be excluded from live background tasks');
        assert.equal(bSnap.backgroundTasks.items[0].threadId, bgWaitId, 'waiting session must sort ahead of running');
        assert.equal(bSnap.backgroundTasks.items[1].threadId, bgRunId);
        assert.equal(bSnap.backgroundTasks.items[1].activeToolName, 'pytest');
        assert.equal(bSnap.backgroundTasks.items[1].activeToolLabel, '运行测试');
        assert.ok(!bSnap.backgroundTasks.items.some(x => x.threadId === fgId), 'foreground session must not appear in backgroundTasks');
        assert.ok(!bSnap.backgroundTasks.items.some(x => x.threadId === bgStaleId), 'stale ghost session must not appear in backgroundTasks');
        // Per-window thread override & New Chat zero-state must keep global telemetry intact
        const snOther = bEng.snapshot({ threadId: bgRunId });
        assert.equal(snOther.session.threadId, bgRunId);
        assert.equal(snOther.subagents.totalCount, 1);
        const snNewChat = bEng.snapshot({ isNewChat: true });
        assert.equal(snNewChat.session.isNewChat, true);
        assert.equal(snNewChat.session.totalTokens, 0);
        assert.equal(snNewChat.session.costUsd, 0);
        assert.equal(snNewChat.subagents.totalCount, 0);
        assert.equal(snNewChat.git, null);
        assert.ok(snNewChat.backgroundTasks.liveCount >= 2, 'new-chat zero-state must keep parallel backgroundTasks intact');
        // Manual lock must auto-unlock on UI thread switch, and IPC must not hijack active UI thread
        bEng.setLockedThread(fgId);
        assert.equal(bEng.lockedThreadId, fgId);
        bEng.setUiThread(bgRunId, false, { releaseLock: true });
        assert.equal(bEng.lockedThreadId, null, 'setUiThread must release prior manual lock');
        assert.equal(bEng.snapshot().session.threadId, bgRunId);
        bEng.ipc.emit('thread', fgId);
        assert.equal(bEng.uiThreadId, bgRunId, 'background IPC thread event must not override active UI thread');
        assert.equal(bEng.snapshot().session.threadId, bgRunId);
        // Career telemetry must stay strictly invariant across scope 'current' vs 'all'
        assert.ok(bSnap.career && bSnap.career.totalSessions === 4 && bSnap.career.totalSubagents === 1 && bSnap.career.totalToolCalls >= 0, JSON.stringify(bSnap.career));
        bEng.setScope('current');
        bEng.setUiThread(null, false);
        bEng.setScope('all');
        const bSnapAll = bEng.snapshot();
        bEng.stop();
        assert.deepEqual(bSnap.career, bSnapAll.career, 'career stats must be invariant across scope switches');
      } finally {
        fs.rmSync(bgTmp, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(subTmp, { recursive: true, force: true });
    }

    // 1b. Cold-start gzip disk cache round-trip parity & zero-chat-text safety + CDP delta snapshot slimming
    const cacheFile = path.join(os.tmpdir(), `codex-pulse-cache-test-${Date.now()}.json.gz`);
    try {
      const coldEng = new CodexDataEngine(tmp, { cachePath: cacheFile });
      await coldEng.start({ watch: false, fetchQuota: false });
      const coldSnap = coldEng.snapshot();
      await coldEng.saveDiskCacheAsync();
      coldEng.stop();
      assert.ok(fs.existsSync(cacheFile), 'session gzip cache file must be written');
      const gzBuf = fs.readFileSync(cacheFile);
      assert.ok(gzBuf.length > 20 && gzBuf[0] === 0x1f && gzBuf[1] === 0x8b, 'session cache must be valid gzip');
      const cacheTxt = zlib.gunzipSync(gzBuf).toString('utf8');
      assert.ok(!cacheTxt.includes('SECRET_DEV_PROMPT_TOKEN') && !cacheTxt.includes('端口占用与内存泄漏'), 'disk cache must NEVER persist prompt or chat message text');

      const warmEng = new CodexDataEngine(tmp, { cachePath: cacheFile });
      await warmEng.start({ watch: false, fetchQuota: false });
      const warmSnap = warmEng.snapshot();
      assert.ok(warmEng.cacheHits >= 1, `expected cache hits >= 1, got ${warmEng.cacheHits}`);
      warmEng.stop();
      assert.equal(warmSnap.today.total, coldSnap.today.total);
      assert.equal(warmSnap.today.costUsd, coldSnap.today.costUsd);
      assert.equal(warmSnap.session.totalTokens, coldSnap.session.totalTokens);
      assert.equal(warmSnap.tools.totalCalls, coldSnap.tools.totalCalls);
      assert.equal(warmSnap.models.length, coldSnap.models.length);

      // Verify CDP delta snapshot omits unchanged heavy fields when drawer closed and re-hydrates when opened
      const fakeInj = new CdpInjector();
      const fakeEntry = { drawerOpen: false, uiThread: null, hydrated: false, lastPayload: '', lastHeavy: { trend: '', requests: '', sessionsList: '', tools: '', subagents: '' }, lastHeavyAt: { trend: 0, requests: 0, sessionsList: 0, tools: 0, subagents: 0 } };
      fakeInj.sessions.set('t1', fakeEntry);
      const p1 = fakeInj.buildTargetSnapshot(fakeEntry, coldSnap, false);
      assert.ok(p1.trend && p1.requests && p1.sessionsList && !p1._delta, 'initial push must be full');
      const mutated = JSON.parse(JSON.stringify(coldSnap));
      mutated.session.speed = 99.9;
      mutated.trend.days7[0].tokens += 123;
      const p2 = fakeInj.buildTargetSnapshot(fakeEntry, mutated, false);
      assert.ok(p2._delta === true && p2.trend === undefined && p2.requests === undefined, 'delta push while drawer closed must defer heavy trend/requests');
      fakeInj.setTargetUiThread('t1', { threadId: 'aaaaaaaa-1111-4222-8333-444444444441', isNewChat: false, title: 'T1' });
      assert.equal(fakeEntry.lastHeavy.tools, '', 'switching target UI thread must invalidate cached heavy tools');
      assert.equal(fakeEntry.lastHeavy.subagents, '', 'switching target UI thread must invalidate cached heavy subagents');
      fakeEntry.drawerOpen = true;
      const p3 = fakeInj.buildTargetSnapshot(fakeEntry, mutated, true);
      assert.ok(p3.trend && p3.requests && p3.sessionsList && !p3._delta, 'drawer open must force full hydrate');
      fakeInj.sessions.clear();
    } finally {
      try { fs.unlinkSync(cacheFile); } catch {}
    }

    // 1c. Batch 15c: boot passiveQuotaOnly skips initial fetch + searchSessions reaches #80/#85 beyond 60 with bounded scope meta
    const tmp15c = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-15c-'));
    try {
      const s15Dir = path.join(tmp15c, 'sessions', '2026', '12');
      fs.mkdirSync(s15Dir, { recursive: true });
      const baseMs = Date.now() - 10000;
      for (let i = 1; i <= 95; i++) {
        const ts = new Date(baseMs - i * 60000).toISOString();
        const id = `15c00000-0000-4000-8000-${String(i).padStart(12, '0')}`;
        const title = i === 80 ? 'TITLE_HIT_80_UNIQUE' : `Session ${i}`;
        const body = i === 85 ? 'BODY_HIT_85_UNIQUE content line' : `Normal message ${i}`;
        const rows = [
          JSON.stringify({ timestamp: ts, type: 'session_meta', payload: { id, title, cwd: 'D:/work/s15c' } }),
          JSON.stringify({ timestamp: ts, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: body }] } })
        ];
        const fp = path.join(s15Dir, `rollout-${String(i).padStart(3, '0')}.jsonl`);
        fs.writeFileSync(fp, rows.join('\n') + '\n', 'utf8');
        const mt = new Date(baseMs - i * 60000);
        fs.utimesSync(fp, mt, mt);
      }
      const pEng = new CodexDataEngine(tmp15c);
      let pCalls = 0;
      pEng.refreshQuota = async () => { pCalls += 1; return null; };
      pEng.setPassiveQuotaOnly(true);
      await pEng.start({ watch: false, fetchQuota: true });
      assert.equal(pCalls, 0, 'passiveQuotaOnly=true must NOT fetch quota unconditionally on boot');
      await pEng.refreshQuota();
      assert.equal(pCalls, 1, 'manual refreshQuota must still work in passive mode');
      const snap15c = pEng.snapshot();
      assert.equal(snap15c.sessionsList.length, 60, 'snapshot sessionsList cap must stay 60');
      const hit80 = await pEng.searchSessions('TITLE_HIT_80_UNIQUE');
      const hit85 = await pEng.searchSessions('BODY_HIT_85_UNIQUE');
      const capped = await pEng.searchSessions('NONEXISTENT_ZZZ_15C', { maxScan: 60 });
      const limHit = await pEng.searchSessions('Session', { limit: 3 });
      pEng.stop();
      assert.ok(hit80.items.some(x => x.title.includes('TITLE_HIT_80_UNIQUE')) && hit80.totalCandidates === 95, JSON.stringify(hit80));
      assert.ok(hit85.items.some(x => x.snippet.includes('BODY_HIT_85_UNIQUE')) && hit85.scannedCount >= 85, JSON.stringify(hit85));
      assert.equal(capped.cappedByFiles, true);
      assert.equal(capped.truncated, true);
      assert.equal(capped.scannedCount, 60);
      assert.equal(limHit.items.length, 3);
      assert.equal(limHit.truncated, true, 'early stop at limit with remaining candidates must mark truncated=true');

      const nEng = new CodexDataEngine(tmp15c);
      let nCalls = 0;
      nEng.refreshQuota = async () => { nCalls += 1; return null; };
      await nEng.start({ watch: false, fetchQuota: true });
      nEng.stop();
      assert.equal(nCalls, 1, 'normal mode must still fetch quota once on boot');
      console.log('PASS Batch 15c boot passiveQuotaOnly & bounded searchSessions (#80/#85)');
    } finally {
      fs.rmSync(tmp15c, { recursive: true, force: true });
    }

    // 2. Process command-line inspection & host prefs/wallpaper persistence tests
    const { inspectCodexProcessState } = require(path.join(__dirname, '..', 'host', 'cdp-injector.cjs'));
    const {
      readHostPrefs, writeHostPrefsAtomic,
      listHostWallpaperMeta, saveHostWallpaperSlot, loadHostWallpaperSlot, deleteHostWallpaperSlot, markLocalWallpaperSlot
    } = require(path.join(__dirname, '..', 'host', 'pulse-daemon.cjs'));
    const procSt = await inspectCodexProcessState();
    assert.equal(typeof procSt.running, 'boolean');
    assert.equal(typeof procSt.hasDebugFlag, 'boolean');

    const pDir = path.join(tmp, 'prefs_store');
    assert.equal(writeHostPrefsAtomic({ updatedAt: 2000, hydrated: true, force: true, prefs: { theme: 'celadon', panelOpacity: 74 } }, pDir), true);
    assert.equal(writeHostPrefsAtomic({ updatedAt: 2500, hydrated: false, prefs: { theme: 'midnight' } }, pDir), false, 'unhydrated client must never clobber prefs');
    assert.equal(writeHostPrefsAtomic({ updatedAt: 1500, hydrated: true, prefs: { theme: 'midnight' } }, pDir), false, 'stale timestamp must not clobber newer prefs');
    assert.equal(writeHostPrefsAtomic({ updatedAt: 3000, hydrated: true, prefs: { theme: 'linen', panelOpacity: 88 } }, pDir), true);
    assert.equal(readHostPrefs(pDir).prefs.theme, 'linen');
    fs.writeFileSync(path.join(pDir, 'prefs.json'), '{broken', 'utf8');
    assert.equal(readHostPrefs(pDir).prefs.theme, 'celadon', 'corrupt prefs.json must fall back to prefs.bak.json');

    const wDir = path.join(tmp, 'wallpapers');
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    assert.equal(saveHostWallpaperSlot({ slot: 2, name: 'silk.png', mime: 'image/png', dataUrl: tinyPng }, wDir).ok, true);
    assert.equal(listHostWallpaperMeta(wDir).length, 1);
    const loadedW = loadHostWallpaperSlot(2, wDir);
    assert.equal(loadedW.ok, true);
    assert.equal(loadedW.name, 'silk.png');
    assert.equal(loadedW.dataUrl, tinyPng);
    assert.equal(deleteHostWallpaperSlot(2, wDir).ok, true);
    assert.equal(listHostWallpaperMeta(wDir).length, 0);

    // A local-only replacement retires the previous mirror. Every read reopens the disk index.
    assert.equal(markLocalWallpaperSlot({ slot: 1, version: 'only-local' }, wDir).ok, true);
    assert.equal(loadHostWallpaperSlot(1, wDir).ok, false);
    assert.equal(listHostWallpaperMeta(wDir)[0].backupVersion, undefined);
    assert.equal(deleteHostWallpaperSlot(1, wDir).ok, true);
    const oldWall = { slot: 2, name: 'old.png', mime: 'image/png', dataUrl: tinyPng };
    assert.equal(saveHostWallpaperSlot(oldWall, wDir).ok, true);
    const localWall = { slot: 2, version: 'v2', name: 'large.mp4', size: 13 * 1024 * 1024, mime: 'video/mp4' };
    assert.equal(markLocalWallpaperSlot(localWall, wDir).ok, true);
    for (const slot of [7, 21]) {
      assert.ok(saveHostWallpaperSlot({ ...oldWall, slot }, wDir).ok);
      assert.ok(listHostWallpaperMeta(wDir).some(s => s.slot === slot));
      assert.equal(loadHostWallpaperSlot(slot, wDir).dataUrl, tinyPng);
      assert.ok(deleteHostWallpaperSlot(slot, wDir).ok);
    }
    for (const bad of [0, 22, 2.5, undefined]) {
      assert.equal(saveHostWallpaperSlot({ ...oldWall, slot: bad }, wDir).ok, false);
      assert.equal(markLocalWallpaperSlot({ ...localWall, slot: bad }, wDir).ok, false);
      assert.equal(loadHostWallpaperSlot(bad, wDir).ok, false);
      assert.equal(deleteHostWallpaperSlot(bad, wDir).ok, false);
    }
    const marker = listHostWallpaperMeta(wDir)[0];
    assert.equal(marker.localOnly, true);
    assert.equal(marker.version, 'v2');
    assert.equal(marker.backupName, 'old.png');
    assert.ok(marker.backupVersion);
    assert.equal(loadHostWallpaperSlot(2, wDir).ok, false);
    assert.equal(loadHostWallpaperSlot(2, wDir, 'wrong').ok, false);
    assert.equal(loadHostWallpaperSlot(2, wDir, marker.backupVersion).dataUrl, tinyPng);
    assert.equal(markLocalWallpaperSlot({ ...localWall, version: 'v3' }, wDir).ok, true);
    assert.equal(listHostWallpaperMeta(wDir)[0].backupVersion, marker.backupVersion);
    assert.equal(saveHostWallpaperSlot({ ...oldWall, onlyIfEmpty: true }, wDir).reason, 'occupied');
    const fresh = { ...oldWall, version: 'v4', name: 'small.png', dataUrl: tinyPng.slice(0, -4) + 'AAE=' };
    assert.equal(saveHostWallpaperSlot(fresh, wDir).ok, true);
    assert.equal(loadHostWallpaperSlot(2, wDir).dataUrl, fresh.dataUrl);
    assert.equal(loadHostWallpaperSlot(2, wDir, marker.backupVersion).dataUrl, tinyPng);
    assert.equal(deleteHostWallpaperSlot(2, wDir).ok, true);
    assert.equal(listHostWallpaperMeta(wDir)[0].backupOnly, true);
    assert.equal(loadHostWallpaperSlot(2, wDir).ok, false);
    assert.equal(loadHostWallpaperSlot(2, wDir, marker.backupVersion).dataUrl, tinyPng);

    // 3. Optional read-only smoke against real local ~/.codex directory (skipped by default; opt-in via PULSE_REAL_CODEX_SMOKE=1)
    if (process.env.PULSE_REAL_CODEX_SMOKE === '1') {
      const realHome = path.join(os.homedir(), '.codex');
      if (fs.existsSync(realHome)) {
        const realEngine = new CodexDataEngine(realHome, { cachePath: false });
        await realEngine.start({ watch: false, fetchQuota: false });
        const realSnap = realEngine.snapshot();
        realEngine.stop();
        assert.equal(realSnap.mode, 'live');
        assert.equal(realSnap.trend.days7.length, 7);
        assert.equal(realSnap.trend.heatmap365.length, 365);
        assert.equal(realSnap.trend.hourly24.length, 24);
        assert.ok(Array.isArray(realSnap.projects));
        if (realSnap.models.length > 0 && realSnap.session.speed > 0) {
          assert.ok(realSnap.models[0].avgSpeed > 0, `expected non-zero model avgSpeed, got ${JSON.stringify(realSnap.models[0])}`);
        }
        console.log('PASS real ~/.codex opt-in read-only smoke:', {
          sessions: realSnap.sessionCount,
          todayTotal: realSnap.today.total,
          tools: realSnap.tools.totalCalls,
          models: realSnap.models.length
        });
      }
    }
    console.log('PASS host/codex-data.cjs unit & live snapshot tests.');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
