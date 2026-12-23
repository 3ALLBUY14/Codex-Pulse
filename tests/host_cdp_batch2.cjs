'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { execFileSync } = require('node:child_process');

const {
  CdpInjector,
  CdpSession,
  pickTargetPages,
  isOfficialCodexUrl,
  isOfficialCodexTargetPage,
  verifyCdpServiceVersion,
  isVerifiedMainDesktopChromeVersion,
  isStrictOfficialChromePageTarget,
  listVerifiedCodexProcessSnapshot,
  verifyCdpEndpoint,
  readActivePort,
  discoverPortByProcess,
  isVerifiedCodexDesktopProcess,
  selectCodexProcessCandidates,
  buildCodexProcessQueryScript,
  filterVerifiedCodexDesktopProcesses,
  queryVerifiedCodexDesktopProcesses,
  summarizeCodexProcessState,
  resolveCodexDesktopExeFromInstallLocation,
  spawnDetachedVerified
} = require('../host/cdp-injector.cjs');
const { CodexDataEngine } = require('../host/codex-data.cjs');

// P0-04: Verified official Codex Desktop process filtering & tray/cmd safety
function testProcessVerificationAndTraySafety() {
  const opts = {
    currentUserSid: 'S-1-5-21-1000-2000-3000-1001',
    currentSessionId: 1,
    installLocations: ['C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1212.4238.0_x64__abc']
  };
  const procs = [
    {
      pid: 101,
      name: 'ChatGPT.exe',
      executablePath: 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1212.4238.0_x64__abc\\app\\ChatGPT.exe',
      commandLine: '"ChatGPT.exe" --remote-debugging-port=0',
      sessionId: 1,
      ownerSid: 'S-1-5-21-1000-2000-3000-1001',
      mainWindowHandle: 123456
    },
    {
      pid: 102,
      name: 'Codex.exe',
      executablePath: 'C:\\Users\\alice\\AppData\\Roaming\\npm\\Codex.exe',
      commandLine: 'codex.exe --full-auto',
      sessionId: 1,
      ownerSid: 'S-1-5-21-1000-2000-3000-1001',
      mainWindowHandle: 0
    },
    {
      pid: 103,
      name: 'Codex.exe',
      executablePath: 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1212.4238.0_x64__abc\\app\\Codex.exe',
      commandLine: 'Codex.exe app-server',
      sessionId: 1,
      ownerSid: 'S-1-5-21-1000-2000-3000-1001',
      mainWindowHandle: 0
    },
    {
      pid: 104,
      name: 'ChatGPT.exe',
      executablePath: 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1212.4238.0_x64__abc\\app\\ChatGPT.exe',
      commandLine: '"ChatGPT.exe"',
      sessionId: 2,
      ownerSid: 'S-1-5-21-1000-2000-3000-1001',
      mainWindowHandle: 999
    },
    {
      pid: 105,
      name: 'ChatGPT.exe',
      executablePath: 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1212.4238.0_x64__abc\\app\\ChatGPT.exe',
      commandLine: '"ChatGPT.exe"',
      sessionId: 1,
      ownerSid: 'S-1-5-21-1000-2000-3000-9999',
      mainWindowHandle: 888
    }
  ];
  const verified = filterVerifiedCodexDesktopProcesses(procs, opts);
  assert.deepEqual(verified.map(p => p.pid), [101]);
  assert.equal(verified[0].hasDebugFlag, true);
  assert.equal(verified[0].isBrowserMain, true);
  assert.equal(isVerifiedCodexDesktopProcess(procs[0], { ...opts, requireMainWindow: true }), true);
  assert.equal(isVerifiedCodexDesktopProcess(procs[1], opts), false);
  assert.equal(isVerifiedCodexDesktopProcess(procs[2], opts), false);
  assert.equal(isVerifiedCodexDesktopProcess(procs[3], opts), false);
  assert.equal(isVerifiedCodexDesktopProcess(procs[4], opts), false);
  // Known installLocations must NOT allow WindowsApps suffix bypass from a fake directory
  assert.equal(isVerifiedCodexDesktopProcess({
    pid: 106,
    name: 'ChatGPT.exe',
    executablePath: 'D:\\fake\\WindowsApps\\OpenAI.Codex_99.0\\app\\ChatGPT.exe',
    commandLine: '"ChatGPT.exe"',
    sessionId: 1,
    ownerSid: 'S-1-5-21-1000-2000-3000-1001',
    mainWindowHandle: 100
  }, opts), false, 'known installLocations must reject suffix bypass');
  // Empty installLocation must never resolve to relative app\ChatGPT.exe
  assert.equal(resolveCodexDesktopExeFromInstallLocation('', () => true), null);
  assert.equal(resolveCodexDesktopExeFromInstallLocation('   ', () => true), null);
  // Only main browser processes count as running; orphan renderer must not block relaunch; query failure is conservative
  const orphanState = summarizeCodexProcessState({
    ok: true,
    processes: [{ pid: 201, isBrowserMain: false, hasDebugFlag: false, mainWindowHandle: 0 }]
  });
  assert.equal(orphanState.running, false, 'orphan renderer must not count as running');
  const failedState = summarizeCodexProcessState({ ok: false, processes: [] });
  assert.equal(failedState.queryFailed, true);

  const root = path.join(__dirname, '..');
  const traySrc = fs.readFileSync(path.join(root, 'host', 'pulse-tray.ps1'), 'utf8');
  assert.ok(!/taskkill\.exe/i.test(traySrc), 'tray must never use taskkill by image name or /T tree');
  assert.ok(!/\/IM\s+(?:ChatGPT|Codex)\.exe/i.test(traySrc), 'tray must never kill by image name');
  assert.ok(traySrc.includes('Get-VerifiedCodexDesktopProcesses'), 'tray must verify desktop processes');
  assert.ok(traySrc.includes('WaitForExit(3000)'), 'tray exit must wait for daemon teardown');
  const idxRelaunch = traySrc.indexOf('function Invoke-SmoothRelaunchCodex');
  const relaunchBody = traySrc.slice(idxRelaunch, idxRelaunch + 3800);
  assert.ok(relaunchBody.includes('Get-PulseCodexAppId') && relaunchBody.indexOf('Get-PulseCodexAppId') < relaunchBody.indexOf('CloseMainWindow'), 'tray must confirm registered app BEFORE closing windows');
  assert.ok(relaunchBody.includes('CreationDate') && relaunchBody.includes('IsBrowserMain'), 'tray force-stop must re-verify original main instance CreationDate & IsBrowserMain');

  const cmdPath = path.join(root, '启动 Codex 美化插件.cmd');
  const cmdBuf = fs.readFileSync(cmdPath);
  const cmdSrc = cmdBuf.toString('utf8');
  assert.ok(!/tasklist/i.test(cmdSrc), 'launcher cmd must not block desktop launch via tasklist image name');
  assert.ok(cmdSrc.includes('--launch-verified'), 'launcher cmd must delegate to verified launch');
  assert.ok(cmdBuf.includes('\r\n') && !(cmdBuf[0] === 0xef && cmdBuf[1] === 0xbb && cmdBuf[2] === 0xbf), 'cmd must preserve CRLF without UTF-8 BOM');
  console.log('PASS P0-04 verified desktop process filtering & safe tray/cmd launch');
}

// P0-08: Strict official app://- workbench routes, WS same-port & endpoint verification (auto, explicit, reused)
async function testStrictTargetAndServiceMatching() {
  // Official app://- workbench routes (with query & hash)
  assert.equal(isOfficialCodexUrl('app://-/'), true);
  assert.equal(isOfficialCodexUrl('app://-/index.html'), true);
  assert.equal(isOfficialCodexUrl('app://-/index.html?v=2#/threads/abc'), true);
  assert.equal(isOfficialCodexUrl('app://-/local/session-1?tab=diff#top'), true);
  assert.equal(isOfficialCodexUrl('app://-/threads/11111111-1111-4111-8111-111111111111'), true);
  assert.equal(isOfficialCodexUrl('app://-/settings'), true);
  assert.equal(isOfficialCodexUrl('app://-/index.html?initialRoute=%2Fsettings%2Favatar'), true);
  assert.equal(isOfficialCodexUrl('app://-/index.html?initialRoute=/threads/avatar-overlay&search=avatar-overlay'), true);
  assert.equal(isOfficialCodexUrl('app://-/index.html#/avatar-overlay-preview'), true);

  // Strictly reject arbitrary same-origin HTML/pages and HTTPS websites
  for (const bad of [
    'app://-/index.html?initialRoute=%2Favatar-overlay',
    'app://-/index.html?v=2&initialRoute=/avatar-overlay/mini',
    'app://-/?initialRoute=/local&initialRoute=%2Favatar-overlay%3Fmode%3Dpet',
    'app://-/index.html#/avatar-overlay?x=1',
    'app://-/avatar-overlay',
    'app://-/other.html',
    'app://-/auth.html',
    'app://-/popup',
    'app://other/index.html',
    'https://chatgpt.com/',
    'https://chatgpt.com/codex',
    'https://chat.openai.com/',
    'http://127.0.0.1:5173/index.html',
    'file:///C:/index.html',
    'about:blank',
    'devtools://devtools/bundled/inspector.html'
  ]) {
    assert.equal(isOfficialCodexUrl(bad), false, `must reject non-workbench URL: ${bad}`);
  }

  const picked = pickTargetPages([
    { id: 'avatar', type: 'page', title: 'Codex', url: 'app://-/index.html?initialRoute=%2Favatar-overlay', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/pet' },
    { id: 'bad1', type: 'page', title: 'Other', url: 'app://-/other.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/1' },
    { id: 'bad2', type: 'page', title: 'HTTPS', url: 'https://chatgpt.com/codex', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/2' },
    { id: 'bad3', type: 'page', title: 'WrongPort', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9999/3' },
    { id: 'ok1', type: 'page', title: 'Codex', url: 'app://-/index.html?x=1#h', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/4' }
  ], null, 9222);
  assert.deepEqual(picked.map(p => p.id), ['ok1'], 'must enforce exact workbench route & WS same-port');
  assert.equal(isOfficialCodexTargetPage({ ...picked[0], url: 'app://-/index.html?initialRoute=%2Favatar-overlay' }, () => true, 9222), false);
  assert.equal(isOfficialCodexTargetPage({ id: 'w', type: 'page', url: 'app://-/other.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/w' }, null, 9222), false);

  assert.equal(verifyCdpServiceVersion({ Browser: 'Chrome/134.0', 'User-Agent': 'Mozilla/5.0 Chrome/134.0' }, { expectedPort: 9222 }), false);
  assert.equal(verifyCdpServiceVersion({
    Browser: 'Chrome/134.0',
    'User-Agent': 'Mozilla/5.0 Codex/1.0 Electron/44.0',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9999/devtools/browser/1'
  }, { expectedPort: 9222 }), false, 'version WS port mismatch must fail');
  assert.equal(verifyCdpServiceVersion({
    Browser: 'Chrome/134.0',
    'User-Agent': 'Mozilla/5.0 Codex/1.0 Electron/44.0',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/browser/1'
  }, { expectedPort: 9222 }), true);

  // Explicit port, reused port, and port-file ALL verify process owner + service + WS port
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-port-'));
  try {
    const portFile = path.join(tmpDir, 'DevToolsActivePort');
    fs.writeFileSync(portFile, '43210\n/devtools/browser/abc\n', 'utf8');
    const mockHttp = async url => {
      if (url.endsWith('/json/version')) {
        return { Browser: 'Chrome/134.0', 'User-Agent': 'Mozilla/5.0 Codex/1.0 Electron/44.0', webSocketDebuggerUrl: 'ws://127.0.0.1:43210/devtools/browser/abc' };
      }
      return [{ id: 'w1', type: 'page', title: 'Codex', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:43210/devtools/page/w1' }];
    };
    const rejectedByPid = await readActivePort([portFile], {
      httpGet: mockHttp,
      verifyProcessOwnership: true,
      pidsOverride: new Set([9001]),
      portOwnersOverride: new Map([[43210, new Set([7777])]])
    });
    assert.equal(rejectedByPid, null);

    const acceptedByPid = await readActivePort([portFile], {
      httpGet: mockHttp,
      verifyProcessOwnership: true,
      pidsOverride: new Set([9001]),
      portOwnersOverride: new Map([[43210, new Set([9001])]])
    });
    assert.equal(acceptedByPid?.port, 43210);

    const explicitRejected = await verifyCdpEndpoint(43210, { httpGet: mockHttp, portOwnerVerifier: async () => false });
    assert.equal(explicitRejected, null, 'explicit port must fail when process owner check fails');
    const explicitAccepted = await verifyCdpEndpoint(43210, { httpGet: mockHttp, portOwnerVerifier: async () => true });
    assert.equal(explicitAccepted?.port, 43210);

    const procDisc = await discoverPortByProcess(null, {
      httpGet: mockHttp,
      pidsOverride: new Set([9001]),
      portOwnersOverride: new Map([[43210, new Set([9001])]])
    });
    assert.equal(procDisc?.port, 43210);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  console.log('PASS P0-08 strict app://- routes, WS same-port & endpoint verification');
}

// P1-01: CdpSession WS handshake timeout & CDP command timeout cleanup
async function testSessionTimeouts() {
  class HangingHandshakeWS {
    constructor() { this.listeners = new Map(); this.closedCount = 0; }
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
      this.listeners.get(ev).add(fn);
    }
    removeEventListener(ev, fn) { this.listeners.get(ev)?.delete(fn); }
    close() { this.closedCount += 1; }
  }
  const s1 = new CdpSession('ws://127.0.0.1:9999/1', { connectTimeoutMs: 70, WebSocketImpl: HangingHandshakeWS });
  await assert.rejects(() => s1.connect(), /cdp-connect-timeout/);
  assert.equal(s1.closed, true);
  assert.equal(s1.ws.closedCount, 1);

  class SilentCommandWS extends HangingHandshakeWS {
    constructor() {
      super();
      setTimeout(() => { for (const fn of this.listeners.get('open') || []) fn(); }, 10);
    }
    send() {}
  }
  const s2 = new CdpSession('ws://127.0.0.1:9999/2', { connectTimeoutMs: 300, commandTimeoutMs: 70, WebSocketImpl: SilentCommandWS });
  await s2.connect();
  await assert.rejects(() => s2.send('Page.enable'), /cdp-command-timeout:Page\.enable/);
  assert.equal(s2.closed, true);
  assert.equal(s2.pending.size, 0);
  console.log('PASS P1-01 WS handshake & CDP command timeouts clean up pending state');
}

// P1-02, P1-03, P0-08 (main-doc context, single-nav invalidation, no addScriptToEvaluateOnNewDocument, early setUiThread, backoff recovery), P1-06, Req 4
async function testLifecycleContextNavReattachAndStop() {
  const page = { id: 'win-1', type: 'page', title: 'Codex', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/win-1' };
  const earlyTid = 'cccccccc-1111-4222-8333-444444444403';

  let createdCount = 0;
  let mode = 'fail-enable'; // 'fail-enable' | 'fail-probe' | 'ok' | 'hang-eval'
  const sessionsCreated = [];

  class FakeSession extends EventEmitter {
    constructor(wsUrl) {
      super();
      createdCount += 1;
      this.wsUrl = wsUrl;
      this.closed = false;
      this.calls = [];
      this._pendingRej = [];
      sessionsCreated.push(this);
    }
    async connect() { await new Promise(r => setTimeout(r, 15)); }
    async send(method, params) {
      if (this.closed) throw new Error('cdp-not-open');
      this.calls.push({ method, params });
      if (method === 'Page.enable' && mode === 'fail-enable') throw new Error('page-enable-boom');
      if (method === 'Page.getFrameTree') {
        if (mode === 'fail-frametree') throw new Error('frame-tree-failed');
        return { frameTree: { frame: { id: 'main-f1', url: 'app://-/index.html' } } };
      }
      if (method === 'Runtime.enable') {
        if (mode !== 'no-main-ctx') {
          this.emit('Runtime.executionContextCreated', { context: { id: 10, auxData: { isDefault: true, frameId: 'main-f1' } } });
        }
        this.emit('Runtime.executionContextCreated', { context: { id: 99, auxData: { isDefault: true, frameId: 'sub-f2' } } });
        return {};
      }
      if (method === 'Runtime.evaluate') {
        const expr = String(params?.expression || '');
        if (expr.includes('__CODEX_PULSE_TEARDOWN__')) return { result: { value: true } };
        if (expr === 'window.__CODEX_PULSE_MOUNTED__=true;') {
          if (mode === 'hang-eval') {
            return new Promise((_res, rej) => { this._pendingRej.push(rej); });
          }
          // Emit synchronous setUiThread during injection (previously missed when listener attached too late!)
          this.emit('Runtime.bindingCalled', {
            name: '__codexPulseSend',
            executionContextId: 99, // subframe must be ignored
            payload: JSON.stringify({ type: 'setUiThread', threadId: 'dddddddd-1111-4222-8333-444444444404', isNewChat: false, title: 'Subframe' })
          });
          this.emit('Runtime.bindingCalled', {
            name: '__codexPulseSend',
            executionContextId: 10, // main default context must be captured
            payload: JSON.stringify({ type: 'setUiThread', threadId: earlyTid, isNewChat: false, title: 'EarlyMain' })
          });
          return { result: { value: true } };
        }
        if (expr.includes('__CODEX_PULSE_MOUNTED__')) {
          if (mode === 'fail-probe') throw new Error('probe-boom');
          return { result: { value: { url: 'app://-/index.html', ready: 'complete', mounted: true, avatar: mode === 'avatar-late' } } };
        }
        if (expr.includes('location.href')) {
          const url = mode === 'avatar-redirect' ? 'app://-/index.html?initialRoute=%2Favatar-overlay' : page.url;
          return { result: { value: { url, title: 'Codex', ready: 'complete', avatar: mode === 'avatar-markup' } } };
        }
        return { result: { value: null } };
      }
      return {};
    }
    close() {
      if (!this.closed) {
        this.closed = true;
        for (const rej of this._pendingRej.splice(0)) rej(new Error('cdp-closed'));
        this.emit('close');
      }
    }
  }

  // 1) P1-02: Page.enable failure & mount probe exception both roll back cleanly
  const firstSnaps = [];
  const inj = new CdpInjector({
    injectScript: 'window.__CODEX_PULSE_MOUNTED__=true;',
    SessionClass: FakeSession,
    portOwnerVerifier: async () => true
  });
  inj.setSnapshotBuilder((tid, entry) => {
    firstSnaps.push({ tid, uiThread: entry.uiThread });
    return { session: { threadId: entry.uiThread?.threadId || null } };
  });

  for (mode of ['avatar-redirect', 'avatar-markup', 'avatar-late']) {
    const result = await inj.attachTarget(page, 9222);
    assert.equal(result.reason, 'target-mismatch', mode);
    assert.equal(inj.sessions.size, 0);
    const session = sessionsCreated.at(-1);
    assert.ok(session.closed);
    if (mode === 'avatar-late') {
      assert.ok(session.calls.some(c => c.params?.expression?.includes('__CODEX_PULSE_TEARDOWN__')));
    } else {
      assert.ok(!session.calls.some(c => c.method === 'Runtime.addBinding'));
    }
  }
  mode = 'fail-enable';
  const rFail1 = await inj.attachTarget(page, 9222);
  assert.equal(rFail1.ok, false);
  assert.equal(inj.sessions.size, 0);

  mode = 'fail-frametree';
  const rFailFt = await inj.attachTarget(page, 9222);
  assert.equal(rFailFt.ok, false, 'Page.getFrameTree failure must roll back');
  assert.equal(inj.sessions.size, 0);

  mode = 'no-main-ctx';
  const rNoCtx = await inj.attachTarget(page, 9222);
  assert.equal(rNoCtx.ok, false);
  assert.equal(rNoCtx.reason, 'no-main-context', 'missing main executionContextId must roll back');
  assert.equal(inj.sessions.size, 0);

  mode = 'fail-probe';
  const rFailProbe = await inj.attachTarget(page, 9222);
  assert.equal(rFailProbe.ok, false, 'mount probe exception must never be treated as mounted');
  assert.equal(inj.sessions.size, 0);
  const probeSess = sessionsCreated[sessionsCreated.length - 1];
  assert.equal(probeSess.closed, true);
  assert.ok(probeSess.calls.some(c => c.method === 'Runtime.evaluate' && String(c.params?.expression || '').includes('__CODEX_PULSE_TEARDOWN__')), 'failed mount probe after inject must run teardown rollback');

  // 2) Backoff after 3+ failures must NEVER permanently disable recovery
  for (let i = 0; i < 4; i++) inj._recordTargetFail('win-1');
  assert.equal(inj._isTargetInBackoff('win-1'), true);
  inj.targetBackoffUntil.set('win-1', Date.now() - 1); // simulate cooldown elapsed
  assert.equal(inj._isTargetInBackoff('win-1'), false, '3+ failures must recover after backoff cooldown');

  // 3) P1-03 + early setUiThread + main-frame default context + NO Page.addScriptToEvaluateOnNewDocument
  mode = 'ok';
  const beforeCount = createdCount;
  const [r1, r2, r3] = await Promise.all([
    inj.attachTarget(page, 9222),
    inj.attachTarget(page, 9222),
    inj.attachTarget(page, 9222)
  ]);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(r3.ok, true);
  assert.equal(createdCount - beforeCount, 1, 'concurrent attachTarget must deduplicate');
  const liveEntry = inj.sessions.get('win-1');
  const liveSess = liveEntry.session;
  assert.ok(!liveSess.calls.some(c => c.method === 'Page.addScriptToEvaluateOnNewDocument'), 'must NOT use persistent Page.addScriptToEvaluateOnNewDocument');
  assert.ok(liveSess.calls.some(c => c.method === 'Runtime.addBinding' && c.params?.executionContextId === 10), 'binding must target main default context');
  assert.equal(liveEntry.uiThread?.threadId, earlyTid, 'early setUiThread emitted during injection must be captured');
  assert.equal(firstSnaps[0]?.uiThread?.threadId, earlyTid, 'first snapshot must already reflect real synced UI thread');

  // Subframe navigation & subframe binding must be ignored/dropped without invalidating main document
  const receivedCmds = [];
  inj.on('command', cmd => receivedCmds.push(cmd));
  liveSess.emit('Page.frameNavigated', { frame: { id: 'sub-f2', parentId: 'main-f1', url: 'https://external.example/' } });
  liveSess.emit('Runtime.bindingCalled', { name: '__codexPulseSend', executionContextId: 99, payload: JSON.stringify({ type: 'refreshQuota' }) });
  liveSess.emit('Runtime.bindingCalled', { name: '__codexPulseSend', payload: JSON.stringify({ type: 'refreshQuota' }) });
  assert.equal(inj.sessions.has('win-1'), true, 'subframe navigation must not invalidate main entry');
  assert.equal(receivedCmds.length, 0, 'subframe or missing executionContextId binding message must be dropped');

  // Main-document navigation (e.g. app://-/index.html -> app://-/other.html) immediately invalidates entry; zero pushes reach other.html
  liveSess.emit('Page.frameNavigated', { frame: { id: 'main-f1', url: 'app://-/other.html' } });
  assert.equal(inj.sessions.has('win-1'), false, 'main-document navigation must immediately invalidate and remove entry');
  assert.equal(inj.pushSnapshotTo('win-1', { session: { speed: 1 } }, true), false);
  assert.equal(inj.pushEventTo('win-1', { type: 'gitDiff', ok: true }), false);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(liveSess.closed, true);

  assert.equal((await inj.attachTarget(page, 9222)).ok, true);
  const sameDoc = inj.sessions.get(page.id).session;
  sameDoc.emit('Page.navigatedWithinDocument', { frameId: 'main-f1', url: page.url + '#/threads/123' });
  sameDoc.emit('Page.navigatedWithinDocument', { frameId: 'sub-f2', url: page.url + '#/avatar-overlay' });
  assert.ok(inj.sessions.has(page.id));
  sameDoc.emit('Page.navigatedWithinDocument', { frameId: 'main-f1', url: page.url + '#/avatar-overlay' });
  assert.equal(inj.sessions.has(page.id), false);
  assert.equal(inj.pushSnapshotTo(page.id, { session: { speed: 1 } }, true), false);

  // 4) Req 4a: reattach() bumps generation across discoverPort so stale discoverPort never re-attaches
  let resolveSlowDiscover = null;
  let discoverCalls = 0;
  const injRe = new CdpInjector({
    injectScript: 'window.__CODEX_PULSE_MOUNTED__=true;',
    SessionClass: FakeSession,
    portOwnerVerifier: async () => true
  });
  injRe.discoverPort = () => {
    discoverCalls += 1;
    if (discoverCalls === 1) {
      return new Promise(res => { resolveSlowDiscover = () => res({ port: 9222, targets: [page] }); });
    }
    return Promise.resolve(null);
  };
  const staleAttachOnce = injRe.attachOnce();
  const reattachRes = await injRe.reattach();
  assert.equal(reattachRes.ok, false);
  resolveSlowDiscover();
  const staleRes = await staleAttachOnce;
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.reason, 'stale-attach');
  assert.equal(injRe.sessions.size, 0, 'stale discoverPort from before reattach must never attach');

  // 5) Req 4b: stop() while Runtime.evaluate(injectScript) is in-flight performs bounded teardown BEFORE closing
  mode = 'hang-eval';
  const injStop = new CdpInjector({
    injectScript: 'window.__CODEX_PULSE_MOUNTED__=true;',
    SessionClass: FakeSession,
    portOwnerVerifier: async () => true
  });
  const pendingEvalAttach = injStop.attachTarget(page, 9222);
  await new Promise(r => setTimeout(r, 50)); // let attachTarget enter in-flight Runtime.evaluate(injectScript)
  const inflightSess = sessionsCreated[sessionsCreated.length - 1];
  injStop.stop({ perTargetTimeoutMs: 120 });
  assert.equal(injStop.sessions.size, 0);
  assert.equal(injStop.pendingAttaches.size, 0);
  await new Promise(r => setTimeout(r, 40));
  assert.ok(inflightSess.calls.some(c => c.method === 'Runtime.evaluate' && String(c.params?.expression || '').includes('__CODEX_PULSE_TEARDOWN__')), 'stop() with in-flight inject evaluate must send bounded teardown before close');
  assert.equal(inflightSess.closed, true);
  const stopAttachRes = await pendingEvalAttach;
  assert.equal(stopAttachRes.ok, false);

  // 6) P1-06: teardownAndStop executes per-window bounded teardown even when one window hangs
  mode = 'ok';
  const injTd = new CdpInjector({
    injectScript: 'window.__CODEX_PULSE_MOUNTED__=true;',
    SessionClass: FakeSession,
    portOwnerVerifier: async () => true
  });
  assert.equal((await injTd.attachTarget(page, 9222)).ok, true);
  const healthySess = injTd.sessions.get('win-1').session;
  let hungClosed = false;
  const hungSess = {
    closed: false,
    send: (_m, _p, timeoutMs) => new Promise((_res, rej) => setTimeout(() => rej(new Error('timeout')), Math.min(timeoutMs || 150, 80))),
    close() { hungClosed = true; this.closed = true; }
  };
  injTd.sessions.set('win-hung', { id: 'win-hung', session: hungSess, mainContextId: 20, verified: true, navigating: false, invalidated: false });
  const t0 = Date.now();
  const tdRes = await injTd.teardownAndStop({ perTargetTimeoutMs: 140 });
  assert.equal(tdRes.total, 2);
  assert.equal(injTd.sessions.size, 0);
  assert.equal(healthySess.closed, true);
  assert.equal(hungClosed, true);
  assert.ok(Date.now() - t0 < 1000);
  assert.ok(healthySess.calls.some(c => c.method === 'Runtime.evaluate' && String(c.params?.expression || '').includes('__CODEX_PULSE_TEARDOWN__')));

  console.log('PASS P1-02/03/06, P0-08 & Req 4 lifecycle, main-context isolation, nav invalidation, reattach gen & in-flight stop teardown');
}

// P1-04 & P1-05: Per-window lock/query/Git cwd isolation, vanished target drop & Batch 1 paste receipt preservation
async function testWindowIsolationAndAsyncEventDrop() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-iso-'));
  try {
    const sDir = path.join(tmp, 'sessions', '2026', '12');
    fs.mkdirSync(sDir, { recursive: true });
    const tidA = 'aaaaaaaa-1111-4222-8333-444444444401';
    const tidB = 'bbbbbbbb-1111-4222-8333-444444444402';
    const nowIso = new Date().toISOString();
    fs.writeFileSync(path.join(sDir, `rollout-a-${tidA}.jsonl`), [
      JSON.stringify({ timestamp: nowIso, type: 'session_meta', payload: { id: tidA, title: '窗口A会话', cwd: 'D:\\repo\\projectA' } }),
      JSON.stringify({ timestamp: nowIso, type: 'token_usage_record', payload: { thread_id: tidA, response_id: 'ra1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 1000, cached_input_tokens: 500, output_tokens: 100, total_tokens: 1100 } } })
    ].join('\n') + '\n', 'utf8');
    fs.writeFileSync(path.join(sDir, `rollout-b-${tidB}.jsonl`), [
      JSON.stringify({ timestamp: nowIso, type: 'session_meta', payload: { id: tidB, title: '窗口B会话', cwd: 'D:\\repo\\projectB' } }),
      JSON.stringify({ timestamp: nowIso, type: 'token_usage_record', payload: { thread_id: tidB, response_id: 'rb1', model: 'gpt-6.3-astra', duration_ms: 1000, usage: { input_tokens: 2000, cached_input_tokens: 1000, output_tokens: 200, total_tokens: 2200 } } })
    ].join('\n') + '\n', 'utf8');

    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });

    const inj = new CdpInjector();
    const eventsB = [];
    const sessA = { closed: false, send: async () => ({}) };
    const sessB = { closed: false, send: async (_m, p) => { eventsB.push(p?.expression || ''); return {}; } };
    inj.sessions.set('winA', { id: 'winA', session: sessA, verified: true, navigating: false, lastActiveAt: 100, uiThread: null, lockedThreadId: null, lastHeavy: {} });
    inj.sessions.set('winB', { id: 'winB', session: sessB, verified: true, navigating: false, lastActiveAt: 200, uiThread: null, lockedThreadId: null, lastHeavy: {} });

    inj.setTargetLockedThread('winA', tidA);
    inj.setTargetUiThread('winB', { threadId: tidB, isNewChat: false, title: '窗口B会话' }, { releaseLock: true });

    const ctxA = inj.getTargetQueryContext('winA');
    const ctxB = inj.getTargetQueryContext('winB');
    const snapA = eng.snapshot(ctxA);
    const snapB = eng.snapshot(ctxB);
    assert.equal(snapA.session.threadId, tidA);
    assert.equal(snapA.lockedThreadId, tidA);
    assert.equal(eng.resolveActiveCwd(ctxA), 'D:\\repo\\projectA');
    assert.equal(snapB.session.threadId, tidB);
    assert.equal(snapB.lockedThreadId, null);
    assert.equal(eng.resolveActiveCwd(ctxB), 'D:\\repo\\projectB');

    inj.sessions.delete('winA');
    assert.equal(inj.pushEventTo('winA', { type: 'fileDiff', reqId: 'f1', ok: true }), false);
    assert.equal(inj.pushEventTo('winA', { type: 'searchResult', reqId: 's1', items: [] }), false);
    assert.equal(await inj.evalSafe('1+1', { targetId: 'winA' }), false);
    assert.equal(eventsB.length, 0);

    // Batch 1 paste receipt contract preserved + blocked on invalidated/navigating window
    const pasteKeys = [];
    const pasteReceipts = [];
    const pasteSess = {
      closed: false,
      send: async (method, params) => {
        if (method === 'Runtime.evaluate') {
          if (params.returnByValue) return { result: { value: true } };
          pasteReceipts.push(JSON.parse(params.expression.match(/__codexPulseEvent\((.*)\);$/)[1]));
        } else if (method === 'Input.dispatchKeyEvent') {
          pasteKeys.push(params.type);
        }
        return {};
      }
    };
    inj.sessions.set('winPaste', { id: 'winPaste', session: pasteSess, mainContextId: 7, verified: true, navigating: false, lastActiveAt: 300 });
    assert.equal(await inj.dispatchShortcutTo('winPaste', 'paste', 'req-keep'), true);
    assert.deepEqual(pasteKeys, ['rawKeyDown', 'keyUp']);
    assert.deepEqual(pasteReceipts.pop(), { type: 'shortcutResult', action: 'paste', reqId: 'req-keep', status: 'dispatched' });
    inj.sessions.get('winPaste').invalidated = true;
    assert.equal(await inj.dispatchShortcutTo('winPaste', 'paste', 'req-inv'), false);
    assert.equal(pasteReceipts.length, 0);

    eng.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS P1-04 & P1-05 per-window lock/query/cwd isolation, vanished target drop & paste receipt');
}

// P1-07 & Req 2: Async spawn error handling + daemon shutdown initialization order
async function testAsyncSpawnAndDaemonOrder() {
  const errRes = await spawnDetachedVerified('nonexistent.exe', [], {
    spawnFn: () => {
      const child = new EventEmitter();
      child.pid = undefined;
      child.unref = () => {};
      setTimeout(() => child.emit('error', Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' })), 10);
      return child;
    },
    settleMs: 40,
    timeoutMs: 400
  });
  assert.equal(errRes.ok, false);
  assert.equal(errRes.reason, 'spawn-error');

  const nzRes = await spawnDetachedVerified('broken.exe', [], {
    spawnFn: () => {
      const child = new EventEmitter();
      child.pid = 4242;
      child.unref = () => {};
      setTimeout(() => child.emit('spawn'), 5);
      setTimeout(() => child.emit('exit', 1, null), 15);
      return child;
    },
    settleMs: 50,
    timeoutMs: 400
  });
  assert.equal(nzRes.ok, false);
  assert.equal(nzRes.reason, 'exited-nonzero');

  const inj = new CdpInjector();
  const idle = async () => ({ running: false, hasDebugFlag: false });
  let calls = 0;
  const activateExec = async (exe, args, options) => {
    calls++;
    assert.equal(path.basename(exe), 'powershell.exe');
    assert.deepEqual(args.slice(-3), ['-File', path.resolve(__dirname, '../host/desktop-shortcut.ps1'), '-ActivateCodex']);
    assert.equal(options.windowsHide, true);
    return { stdout: '3579\r\n' };
  };
  assert.deepEqual(await inj.launchOfficialCodexWithDebugPort({ inspectStateFn: idle, activateExec }), { launched: true, pid: 3579 });
  for (const state of [{ running: true }, { running: true, hasDebugFlag: true }, { queryFailed: true }]) {
    const blocked = await inj.launchOfficialCodexWithDebugPort({ inspectStateFn: async () => state, activateExec });
    assert.equal(blocked.launched, false);
    if (state.queryFailed) assert.equal(blocked.reason, 'process-probe-failed');
  }
  assert.equal(calls, 1, 'running or unverified clients must not be activated by daemon');
  for (const failed of [async () => { throw new Error('activation denied'); }, async () => ({stdout: '0'})]) {
    const result = await inj.launchOfficialCodexWithDebugPort({ inspectStateFn: idle, activateExec: failed });
    assert.equal(result.launched, false);
    assert.equal(result.reason, 'activation-failed');
  }

  // Verify pulse-daemon initializes shutdown & signals BEFORE controlServer.listen and guards launch/engine.start/poll
  const daemonSrc = fs.readFileSync(path.join(__dirname, '..', 'host', 'pulse-daemon.cjs'), 'utf8');
  const idxShutdownDef = daemonSrc.indexOf('const shutdown = ({ exitProcess = true } = {}) =>');
  const idxSigInt = daemonSrc.indexOf("process.on('SIGINT', onSignal)");
  const idxListen = daemonSrc.indexOf("controlServer.listen(0, '127.0.0.1'");
  const idxAttach = daemonSrc.indexOf('const attached = await injector.attachOnce()');
  const idxEngineStart = daemonSrc.indexOf('void engine.start({ watch: true');
  assert.ok(idxShutdownDef > 0 && idxSigInt > idxShutdownDef && idxListen > idxSigInt, 'shutdown & signals must initialize BEFORE controlServer.listen');
  assert.ok(daemonSrc.slice(idxAttach, idxEngineStart).includes('if (shuttingDown) return;'), 'must abort launch & engine.start if shuttingDown');
  console.log('PASS P1-07 & Req 2 async spawn errors & daemon early-exit shutdown order');
}

// P1-08 & Req 3: install.ps1 strict -File parsing, space-path quoting, tray-only readiness & BOM/encoding
function testInstallScriptStrictParsingAndEncoding() {
  const root = path.join(__dirname, '..');
  const installPath = path.join(root, 'install.ps1');
  const trayPath = path.join(root, 'host', 'pulse-tray.ps1');
  const installBuf = fs.readFileSync(installPath);
  const trayBuf = fs.readFileSync(trayPath);
  assert.ok(installBuf[0] === 0xef && installBuf[1] === 0xbb && installBuf[2] === 0xbf, 'install.ps1 must preserve UTF-8 BOM');
  assert.ok(trayBuf[0] === 0xef && trayBuf[1] === 0xbb && trayBuf[2] === 0xbf, 'pulse-tray.ps1 must preserve UTF-8 BOM');

  const installSrc = installBuf.toString('utf8');
  assert.ok(!/Start-Process\s+wscript\.exe\s+-ArgumentList\s+@\(/i.test(installSrc), 'must not pass unquoted array to Start-Process wscript.exe');
  assert.ok(!/\*-file\*pulse-tray\.ps1\*/i.test(installSrc), 'must remove loose *-file*pulse-tray.ps1* wildcard fallback');
  const verifyFnStart = installSrc.indexOf('function Start-PulseTrayVerified');
  const verifyFnEnd = installSrc.indexOf('function Stop-PulseHostOnly');
  const verifyBody = installSrc.slice(verifyFnStart, verifyFnEnd);
  assert.ok(!verifyBody.includes('Get-PulseDaemonStatus'), 'Start-PulseTrayVerified must confirm live tray process, not existing daemon');

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(String(pkg.scripts?.test || '').includes('tests/host_cdp_batch2.cjs'), 'npm test must include tests/host_cdp_batch2.cjs');

  if (process.platform === 'win32') {
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const checkScript = `
      $ErrorActionPreference = 'Stop'
      foreach ($f in @('${installPath.replace(/'/g, "''")}', '${trayPath.replace(/'/g, "''")}')) {
        $tokens = $null; $errs = $null
        $ast = [System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$tokens, [ref]$errs)
        if ($errs -and $errs.Count -gt 0) {
          throw ("Parse errors in " + $f + ": " + (($errs | ForEach-Object { $_.Message }) -join '; '))
        }
      }
      $tokens2 = $null; $errs2 = $null
      $astInstall = [System.Management.Automation.Language.Parser]::ParseFile('${installPath.replace(/'/g, "''")}', [ref]$tokens2, [ref]$errs2)
      foreach ($fnName in @('Format-WScriptTrayArguments', 'Split-WindowsCommandLine', 'Get-PowerShellFileArgument', 'Test-MatchesExactTrayCommandLine')) {
        $fnAst = $astInstall.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $fnName }, $true) | Select-Object -First 1
        if (-not $fnAst) { throw ("Missing function: " + $fnName) }
        . ([scriptblock]::Create($fnAst.Extent.Text))
      }
      $expected = 'C:\\Program Files\\Codex Pulse Test\\host\\pulse-tray.ps1'
      $res = [pscustomobject]@{
        quoted = Format-WScriptTrayArguments 'C:\\Program Files\\Codex Pulse Test\\host\\launch-tray.vbs'
        exactMatch = Test-MatchesExactTrayCommandLine ('powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "C:\\Program Files\\Codex Pulse Test\\host\\pulse-tray.ps1" -NoLaunchCodex') $expected
        otherDir = Test-MatchesExactTrayCommandLine ('powershell.exe -NoProfile -File "D:\\Other Copy\\host\\pulse-tray.ps1"') $expected
        cmdMention = Test-MatchesExactTrayCommandLine ('powershell.exe -NoProfile -Command "echo -File ''C:\\Program Files\\Codex Pulse Test\\host\\pulse-tray.ps1''"') $expected
        relPath = Test-MatchesExactTrayCommandLine ('powershell.exe -NoProfile -File .\\host\\pulse-tray.ps1') $expected
      }
      $res | ConvertTo-Json -Compress
    `;
    const parsed = JSON.parse(execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-Command', checkScript], { encoding: 'utf8', windowsHide: true }).trim());
    assert.equal(parsed.quoted, '//nologo "C:\\Program Files\\Codex Pulse Test\\host\\launch-tray.vbs"');
    assert.equal(parsed.exactMatch, true);
    assert.equal(parsed.otherDir, false);
    assert.equal(parsed.cmdMention, false);
    assert.equal(parsed.relPath, false);
    const upgrade = execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', path.join(root, 'tests', 'release_install.ps1')], { encoding: 'utf8', windowsHide: true });
    assert.match(upgrade, /^PASS release install:/);
    assert.match(upgrade, /PASS desktop shortcut starts the tray/);
    console.log(upgrade.trim());

    // Batch 15d: Stop-PulseHostOnly race & failure-path regression (pure synthetic stubs, zero real PIDs/network)
    const tmp15dLock = path.join(os.tmpdir(), `codex-pulse-15d-${Date.now()}.json`);
    try {
      fs.writeFileSync(tmp15dLock, '{"controlPort":1,"pid":22222}', 'utf8');
      const raceScript = `
        $ErrorActionPreference = 'Stop'
        $lockPath = '${tmp15dLock.replace(/'/g, "''")}'
        $trayScript = 'C:\\Fake\\host\\pulse-tray.ps1'
        $astTray = [System.Management.Automation.Language.Parser]::ParseFile('${trayPath.replace(/'/g, "''")}', [ref]$null, [ref]$null)
        $fnUpd = $astTray.Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Update-TrayStatus' }, $true)
        . ([scriptblock]::Create($fnUpd.Extent.Text))
        $astInst = [System.Management.Automation.Language.Parser]::ParseFile('${installPath.replace(/'/g, "''")}', [ref]$null, [ref]$null)
        $fnStop = $astInst.Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Stop-PulseHostOnly' }, $true)
        . ([scriptblock]::Create($fnStop.Extent.Text))

        $ui = @{ Header = (New-Object PSObject -Property @{ State='';StatusBadge='';TodayValue='';TodaySub='';QuotaSub='';QuotaValue='';QuotaPct=0 }); Auto = @{ Checked = $false } }
        $ui.Header | Add-Member -MemberType ScriptMethod -Name Invalidate -Value {}
        function Test-SystemUsesLightTheme { return $false }
        function Test-AutoStartEnabled { return $false }
        function Get-DaemonStatus { return $null }
        function Get-Process { return $null }
        function Test-DaemonLockProcessAlive { return @{ Alive = $script:hostAlive } }
        function Get-PulseDaemonStatus { if ($script:hostAlive) { return @{ ok = $true } } return $null }
        function Start-HiddenDaemon { $script:hostAlive = $true; $script:restarts++; return @{ HasExited = $false } }

        # Case 1: Polling tick during daemon exit must NOT respawn orphan daemon
        $script:trayAlive = $true; $script:hostAlive = $true; $script:hasTicked = $false; $script:restarts = 0
        $script:daemonProc = @{ HasExited = $false }; $script:lastThemeKey = '|False'; $script:daemonFailStreak = 0
        function Get-RunningPulseTrayProcessIds { if ($script:trayAlive) { return @(11111) } return @() }
        function Stop-Process { param($Id,[switch]$Force,$ErrorAction); if ($Id -ne 11111) { throw 'wrong PID' }; $script:trayAlive = $false }
        function Invoke-RestMethod { param($Method,$Uri,$TimeoutSec); if ($Uri -notmatch 'cmd=exit') { throw 'wrong URI' }; $script:hostAlive = $false; $script:daemonProc.HasExited = $true }
        function Start-Sleep { param($Milliseconds); if (!$script:hasTicked -and $script:trayAlive -and !$script:hostAlive) { $script:hasTicked = $true; Update-TrayStatus $false } }
        Stop-PulseHostOnly
        $case1 = @{ trayAlive = $script:trayAlive; daemonAlive = $script:hostAlive; restarts = $script:restarts; tick = $script:hasTicked; lockExists = (Test-Path -LiteralPath $lockPath) }

        # Case 2: Daemon fails to exit -> MUST throw & preserve lock
        $script:trayAlive = $true; $script:hostAlive = $true
        function Invoke-RestMethod { param($Method,$Uri,$TimeoutSec); throw 'timeout' }
        function Start-Sleep { param($Milliseconds) }
        $case2Threw = $false
        try { Stop-PulseHostOnly } catch { $case2Threw = $true }
        $case2 = @{ threw = $case2Threw; daemonAlive = $script:hostAlive; lockExists = (Test-Path -LiteralPath $lockPath) }

        # Case 3: Tray refuses to exit -> MUST throw before calling daemon exit
        $script:trayAlive = $true; $script:hostAlive = $true; $script:exitCalled = $false
        function Stop-Process { param($Id,[switch]$Force,$ErrorAction) }
        function Invoke-RestMethod { param($Method,$Uri,$TimeoutSec); $script:exitCalled = $true }
        $case3Threw = $false
        try { Stop-PulseHostOnly } catch { $case3Threw = $true }
        $case3 = @{ threw = $case3Threw; exitCalled = $script:exitCalled; lockExists = (Test-Path -LiteralPath $lockPath) }

        # Case 4: POST throws AND GET status returns null (timeout), while original PID is still alive -> MUST throw & keep lock
        $script:trayAlive = $true; $script:hostAlive = $false
        function Stop-Process { param($Id,[switch]$Force,$ErrorAction); $script:trayAlive = $false }
        function Get-PulseDaemonStatus { return $null }
        function Invoke-RestMethod { param($Method,$Uri,$TimeoutSec); throw 'post timeout' }
        function Get-Process { param($Id,$ErrorAction); if ($Id -eq 22222) { return @{ Id = 22222 } }; return $null }
        $case4Threw = $false
        try { Stop-PulseHostOnly } catch { $case4Threw = $true }
        $case4 = @{ threw = $case4Threw; lockExists = (Test-Path -LiteralPath $lockPath) }

        # Case 5: Lock file replaced by a new live PID while exiting -> MUST throw & keep new lock
        $script:trayAlive = $true; $script:hostAlive = $false
        function Invoke-RestMethod { param($Method,$Uri,$TimeoutSec); '{"controlPort":2,"pid":33333}' | Set-Content -LiteralPath $lockPath }
        function Get-Process { param($Id,$ErrorAction); if ($Id -eq 33333) { return @{ Id = 33333 } }; return $null }
        $case5Threw = $false
        try { Stop-PulseHostOnly } catch { $case5Threw = $true }
        $case5 = @{ threw = $case5Threw; lockExists = (Test-Path -LiteralPath $lockPath); newPidKept = ((Get-Content -LiteralPath $lockPath -Raw | ConvertFrom-Json).pid -eq 33333) }

        # Case 6: Lock has alive PID but missing/invalid controlPort (e.g. missing or 70000) -> MUST throw & keep lock
        $script:trayAlive = $false; $script:hostAlive = $false
        '{"pid":44444}' | Set-Content -LiteralPath $lockPath
        function Get-PulseDaemonStatus { return $null }
        function Get-Process { param($Id,$ErrorAction); if ($Id -eq 44444) { return @{ Id = 44444 } }; return $null }
        $case6aThrew = $false
        try { Stop-PulseHostOnly } catch { $case6aThrew = $true }
        '{"controlPort":70000,"pid":44444}' | Set-Content -LiteralPath $lockPath
        $case6bThrew = $false
        try { Stop-PulseHostOnly } catch { $case6bThrew = $true }
        '{corrupt-json' | Set-Content -LiteralPath $lockPath
        $case6cThrew = $false
        try { Stop-PulseHostOnly } catch { $case6cThrew = $true }
        $case6 = @{ missingPortThrew = $case6aThrew; badPortThrew = $case6bThrew; corruptThrew = $case6cThrew; lockExists = (Test-Path -LiteralPath $lockPath) }

        # Case 7: Late new lock written during final 250ms settle wait -> MUST throw & preserve new lock (race-lateBefore)
        $script:trayAlive = $true; $script:hostAlive = $true; $script:hasTicked = $false; $script:restarts = 0
        $script:daemonProc = @{ HasExited = $false }
        '{"controlPort":1,"pid":22222}' | Set-Content -LiteralPath $lockPath
        function Get-RunningPulseTrayProcessIds { if ($script:trayAlive) { return @(11111) } return @() }
        function Stop-Process { param($Id,[switch]$Force,$ErrorAction); if ($Id -ne 11111) { throw 'wrong PID' }; $script:trayAlive = $false }
        function Invoke-RestMethod { param($Method,$Uri,$TimeoutSec); $script:hostAlive = $false; $script:daemonProc.HasExited = $true }
        function Get-PulseDaemonStatus { if ($script:hostAlive) { return @{ ok = $true } } return $null }
        function Get-Process { param($Id,$ErrorAction); if ($Id -eq 33333) { return @{ Id = 33333 } }; return $null }
        function Start-Sleep { param($Milliseconds); if ($Milliseconds -eq 250) { $script:hostAlive = $true; '{"controlPort":2,"pid":33333}' | Set-Content -LiteralPath $lockPath } }
        $case7Threw = $false
        try { Stop-PulseHostOnly } catch { $case7Threw = $true }
        $case7 = @{ threw = $case7Threw; hostAlive = $script:hostAlive; lockPid = ((Get-Content -LiteralPath $lockPath -Raw | ConvertFrom-Json).pid) }

        # Case 7b: Same original dead PID lock still present after 250ms -> MUST NOT falsely block
        $script:trayAlive = $false; $script:hostAlive = $false
        '{"controlPort":1,"pid":22222}' | Set-Content -LiteralPath $lockPath
        function Start-Sleep { param($Milliseconds) }
        function Get-Process { param($Id,$ErrorAction); return $null }
        $case7bThrew = $false
        try { Stop-PulseHostOnly } catch { $case7bThrew = $true }

        @{ case1 = $case1; case2 = $case2; case3 = $case3; case4 = $case4; case5 = $case5; case6 = $case6; case7 = $case7; case7bThrew = $case7bThrew } | ConvertTo-Json -Compress -Depth 4
      `;
      const raceRes = JSON.parse(execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-Command', raceScript], { encoding: 'utf8', windowsHide: true }).trim());
      assert.equal(raceRes.case1.trayAlive, false, JSON.stringify(raceRes));
      assert.equal(raceRes.case1.daemonAlive, false, JSON.stringify(raceRes));
      assert.equal(raceRes.case1.restarts, 0, JSON.stringify(raceRes));
      assert.equal(raceRes.case1.tick, false, JSON.stringify(raceRes));
      assert.equal(raceRes.case2.threw, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case2.lockExists, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case3.threw, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case3.exitCalled, false, JSON.stringify(raceRes));
      assert.equal(raceRes.case3.lockExists, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case4.threw, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case4.lockExists, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case5.threw, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case5.lockExists, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case5.newPidKept, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case6.missingPortThrew, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case6.badPortThrew, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case6.corruptThrew, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case6.lockExists, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case7.threw, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case7.hostAlive, true, JSON.stringify(raceRes));
      assert.equal(raceRes.case7.lockPid, 33333, JSON.stringify(raceRes));
      assert.equal(raceRes.case7bThrew, false, JSON.stringify(raceRes));
      const uninstallCmd = fs.readFileSync(path.join(root, '卸载 Codex Pulse.cmd'), 'utf8');
      assert.ok(uninstallCmd.includes('chcp 65001') && /\bpause\b/i.test(uninstallCmd), 'uninstall cmd must preserve UTF-8 and pause');
      assert.ok(!/exit\s+\/b\s+0\b/i.test(uninstallCmd) && /exit\s+\/b\s+%RC%/i.test(uninstallCmd), 'uninstall cmd must propagate failure exit code');
      // Batch 16a: 一键安装并启动.cmd UTF-8 no-BOM CRLF, immediate wait notice + ASCII progress bar + exit code propagation + Show-InstallProgress
      const installCmdBuf = fs.readFileSync(path.join(root, '一键安装并启动.cmd'));
      assert.ok(!(installCmdBuf[0] === 0xef && installCmdBuf[1] === 0xbb && installCmdBuf[2] === 0xbf), 'install cmd must be UTF-8 without BOM');
      const installCmd = installCmdBuf.toString('utf8');
      assert.ok(installCmd.includes('\r\n') && !/(?<!\r)\n/.test(installCmd), 'install cmd must use CRLF line endings');
      const psCallIdx = installCmd.indexOf('powershell.exe');
      assert.ok(psCallIdx > 0, 'install cmd must invoke powershell.exe');
      const prePs = installCmd.slice(0, psCallIdx);
      assert.ok(prePs.includes('chcp 65001') && prePs.includes('耐心等待') && /\[[#.]{10,}\]/.test(prePs), 'install cmd must print wait notice and ASCII bar before PowerShell starts');
      assert.ok(/\bpause\b/i.test(installCmd) && /exit\s+\/b\s+%RC%/i.test(installCmd) && !/exit\s+\/b\s+0\b/i.test(installCmd), 'install cmd must preserve pause and propagate exit code');
      // Batch 16ar: real cmd.exe execution with fake install.ps1 returning 0 and 37 (no unescaped parens inside IF blocks!)
      const tmpCmdDir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-pulse-cmd-'));
      try {
        const fakeCmd = path.join(tmpCmdDir, 'check.cmd');
        fs.writeFileSync(fakeCmd, installCmdBuf);
        const fakePs = path.join(tmpCmdDir, 'install.ps1');
        // Use the real completion block with a fake shortcut and no registry or tray side effects.
        const finalBlock = installSrc.slice(installSrc.lastIndexOf('if ($showInstallProgress) {'));
        assert.ok(finalBlock.includes('Show-InstallProgress 100') && !finalBlock.includes('Start-Process'));
        fs.writeFileSync(fakePs, '\uFEFF' + [
          '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
          '$showInstallProgress = $CreateDesktopShortcut = $true',
          '$lnk = "Codex (Pulse 插件版).lnk"',
          'function Show-InstallProgress($percent, $text) { Write-Output "$percent% $text" }',
          finalBlock,
          'exit 0'
        ].join('\r\n'), 'utf8');
        const { spawnSync } = require('node:child_process');
        const c0 = spawnSync('cmd.exe', ['/d', '/c', fakeCmd], { input: '\r\n', encoding: 'utf8', windowsHide: true });
        assert.equal(c0.status, 0, `cmd exit 0 failed: ${c0.stdout}\n${c0.stderr}`);
        // cmd.exe can misread UTF-8 message fragments as commands yet return RC=0.
        assert.equal(c0.stderr.trim(), '', 'successful install must not execute part of a localized error message');
        assert.ok(c0.stdout.includes('耐心等待') && c0.stdout.includes('Codex (Pulse 插件版)'), c0.stdout);
        assert.equal(c0.stdout.split('安装完成！').length, 2, c0.stdout);
        assert.doesNotMatch(c0.stdout, /安装失败|安装未完成|退出码|Install failed|exit code/i);
        fs.writeFileSync(fakePs, 'Write-Output "FAKE_INSTALL_FAIL"\r\nexit 37\r\n', 'utf8');
        const c37 = spawnSync('cmd.exe', ['/d', '/c', fakeCmd], { input: '\r\n', encoding: 'utf8', windowsHide: true });
        assert.equal(c37.status, 37, `cmd must propagate exit 37: got ${c37.status} ${c37.stdout}\n${c37.stderr}`);
        assert.equal(c37.stderr.trim(), '', 'failed install must not run partial echo text as a command');
        assert.equal(c37.stdout.split('Install failed, exit code 37.').length, 2, c37.stdout);
        assert.doesNotMatch(c37.stdout, /安装完成|Codex \(Pulse 插件版\)|100%/);
      } finally {
        fs.rmSync(tmpCmdDir, { recursive: true, force: true });
      }
      assert.ok(installSrc.includes('Show-InstallProgress') && installSrc.includes('校验成品包'), 'install.ps1 must report real stage progress and release bundle verification');
      const progOut = execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-Command', `
        [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
        $ast = [System.Management.Automation.Language.Parser]::ParseFile('${installPath.replace(/'/g, "''")}', [ref]$null, [ref]$null)
        foreach ($fnName in @('Test-CanUseInPlaceProgress', 'Format-FriendlyBuildStage', 'Complete-InPlaceProgressLine', 'Show-InstallProgress')) {
          $fn = $ast.Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $fnName }, $true)
          if (-not $fn) { throw ("Missing function: " + $fnName) }
          . ([scriptblock]::Create($fn.Extent.Text))
        }
        $script:inPlaceBarActive = $false
        $script:lastBarWidth = 0
        $showInstallProgress = $false
        $UpgradeRunning = $false
        Show-InstallProgress 100 'silent'
        $showInstallProgress = $true
        Show-InstallProgress 0 'start'
        Show-InstallProgress 50 (Format-FriendlyBuildStage '压缩样式字典 120/516') -Live
        Show-InstallProgress 120 'cap'
      `], { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/);
      assert.equal(progOut[0], '[........................]   0% start');
      assert.equal(progOut[1], '[############............]  50% 正在优化界面样式...');
      assert.equal(progOut[2], '[########################] 100% cap');
      console.log('PASS Batch 15d Stop-PulseHostOnly tray-first exit order & failure-safe lock preservation');
    } finally {
      try { fs.unlinkSync(tmp15dLock); } catch {}
    }
  }
  console.log('PASS P1-08 & Req 3 strict install.ps1 -File parsing, tray readiness, BOM & npm test wiring');
}

// Batch 8b: Strict Chrome-only official main-process CDP discovery & reconnect verification
async function testOfficialMainChromeOnlyCompat() {
  const realPort = 54744;
  const expiredPort = 54001;
  const childPort = 54745;
  const plainChromePort = 54746;
  const chromeOnlyVer = p => ({
    Browser: 'Chrome/159.0.8154.113',
    'Protocol-Version': '1.3',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
    webSocketDebuggerUrl: `ws://127.0.0.1:${p}/devtools/browser/11111111-2222-4333-8444-555555555555`
  });
  const officialList = p => ([
    { id: 'pg1', type: 'page', title: 'ChatGPT', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${p}/devtools/page/pg1` }
  ]);

  // 1. Standalone verifyCdpServiceVersion MUST stay strict (still rejects Chrome-only!)
  assert.equal(verifyCdpServiceVersion(chromeOnlyVer(realPort), { expectedPort: realPort }), false);

  // 2. Real Win11 Codex 26.1215.5372.0 main process + expired port file -> process-tcp discovery succeeds!
  const mainPids = new Set([1001]);
  const allPids = new Set([1001, 1002]); // 1002 is renderer child process
  const portOwners = new Map([
    [realPort, new Set([1001])],
    [childPort, new Set([1002])],
    [plainChromePort, new Set([9999])]
  ]);
  const makeHttp = (verMap, listMap) => async url => {
    const m = url.match(/127\.0\.0\.1:(\d+)\/json\/(version|list)/);
    if (!m) return null;
    const p = Number(m[1]);
    return m[2] === 'version' ? (verMap.get(p) || null) : (listMap.get(p) || null);
  };
  const httpOk = makeHttp(
    new Map([
      [realPort, chromeOnlyVer(realPort)],
      [childPort, chromeOnlyVer(childPort)],
      [plainChromePort, chromeOnlyVer(plainChromePort)]
    ]),
    new Map([
      [realPort, officialList(realPort)],
      [childPort, officialList(childPort)],
      [plainChromePort, officialList(plainChromePort)]
    ])
  );

  // Verified main desktop process succeeds
  const vMain = await verifyCdpEndpoint(realPort, { httpGet: httpOk, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners });
  assert.ok(vMain && vMain.port === realPort, 'verified official desktop main process Chrome-only endpoint must pass');

  // Child/renderer process MUST be rejected for Chrome-only
  const vChild = await verifyCdpEndpoint(childPort, { httpGet: httpOk, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners });
  assert.equal(vChild, null, 'child/renderer process must NOT unlock Chrome-only compat');

  // Unverified / plain Chrome process MUST be rejected
  const vPlain = await verifyCdpEndpoint(plainChromePort, { httpGet: httpOk, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners });
  assert.equal(vPlain, null, 'plain Chrome process must be rejected');

  // Plain boolean portOwnerVerifier (unclassified ownership) MUST NOT unlock Chrome-only
  const vBoolOnly = await verifyCdpEndpoint(realPort, { httpGet: httpOk, portOwnerVerifier: async () => true });
  assert.equal(vBoolOnly, null, 'unclassified boolean portOwnerVerifier must not unlock Chrome-only');

  // Cross-port browser WS MUST be rejected even for verified main process
  const httpCrossWs = makeHttp(
    new Map([[realPort, { ...chromeOnlyVer(realPort), webSocketDebuggerUrl: `ws://127.0.0.1:${realPort + 1}/devtools/browser/uuid` }]]),
    new Map([[realPort, officialList(realPort)]])
  );
  assert.equal(await verifyCdpEndpoint(realPort, { httpGet: httpCrossWs, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners }), null);

  // Missing or malformed Protocol-Version / Browser MUST be rejected
  assert.equal(isVerifiedMainDesktopChromeVersion({ ...chromeOnlyVer(realPort), 'Protocol-Version': '1.3 extra' }, realPort), false);
  assert.equal(isVerifiedMainDesktopChromeVersion({ ...chromeOnlyVer(realPort), 'Protocol-Version': '1.3.0' }, realPort), false);
  assert.equal(isVerifiedMainDesktopChromeVersion({ ...chromeOnlyVer(realPort), Browser: 'Chrome/159 extra' }, realPort), false);
  const httpNoProto = makeHttp(
    new Map([[realPort, { Browser: 'Chrome/159.0.8154.113', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/devtools/browser/uuid` }]]),
    new Map([[realPort, officialList(realPort)]])
  );
  assert.equal(await verifyCdpEndpoint(realPort, { httpGet: httpNoProto, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners }), null);

  // Mixed /json/list in Chrome-only mode MUST filter out non-/devtools/page/<id> & non-workbench targets so they cannot be attached later
  const httpMixedTargets = makeHttp(
    new Map([[realPort, chromeOnlyVer(realPort)]]),
    new Map([[realPort, [
      { id: 'bad-path', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/custom/bad-path` },
      { id: 'other-route', type: 'page', url: 'app://-/other.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/devtools/page/other-route` },
      { id: 'pg-good', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/devtools/page/pg-good` }
    ]]])
  );
  const vMixed = await verifyCdpEndpoint(realPort, { httpGet: httpMixedTargets, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners });
  assert.ok(vMixed && vMixed.targets.length === 1 && vMixed.targets[0].id === 'pg-good', `mixed Chrome-only targets must filter to strict /devtools/page/<id>, got ${JSON.stringify(vMixed?.targets)}`);
  const httpOnlyBadWsPath = makeHttp(
    new Map([[realPort, chromeOnlyVer(realPort)]]),
    new Map([[realPort, [{ id: 'bad-path', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/custom/bad-path` }]]])
  );
  assert.equal(await verifyCdpEndpoint(realPort, { httpGet: httpOnlyBadWsPath, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners }), null);
  assert.equal(isStrictOfficialChromePageTarget({ id: 'x', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/devtools/page/x` }, realPort), true);
  assert.equal(isStrictOfficialChromePageTarget({ id: 'x', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/not-devtools/x` }, realPort), false);

  // Port ownership MUST stay fresh across sequential rounds (never reuse stale portOwners when port owner changes!)
  let portScanRound = 0;
  const freshSnap1 = await listVerifiedCodexProcessSnapshot({
    queryFn: async () => ({ ok: true, processes: [{ pid: 1001, isBrowserMain: true }] }),
    listPortsFn: async () => { portScanRound += 1; return new Map([[realPort, new Set([1001])]]); }
  });
  const freshSnap2 = await listVerifiedCodexProcessSnapshot({
    queryFn: async () => ({ ok: true, processes: [{ pid: 1001, isBrowserMain: true }] }),
    listPortsFn: async () => { portScanRound += 1; return new Map([[realPort, new Set([9999])]]); }
  });
  assert.equal(portScanRound, 2, 'port ownership must be queried fresh on each round');
  assert.ok(freshSnap1.portOwners.get(realPort).has(1001));
  assert.equal(freshSnap2.portOwners.get(realPort).has(1001), false, 'stale port owner must not bleed into next round');
  let afterWaitScans = 0;
  const delayed = await listVerifiedCodexProcessSnapshot({
    queryFn: async () => ({ ok: true, waitedForWindow: true, processes: [{ pid: 1001, isBrowserMain: true }] }),
    listPortsFn: async () => new Map([[realPort, new Set([++afterWaitScans === 1 ? 1001 : 9999])]])
  });
  assert.equal(afterWaitScans, 2);
  assert.equal(delayed.portOwners.get(realPort).has(1001), false, 'recheck ownership after waiting for the window');

  // Non-workbench page (app://-/other.html or https://) MUST be rejected
  const httpOtherPage = makeHttp(
    new Map([[realPort, chromeOnlyVer(realPort)]]),
    new Map([[realPort, [{ id: 'o1', type: 'page', url: 'app://-/other.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort}/devtools/page/o1` }]]])
  );
  assert.equal(await verifyCdpEndpoint(realPort, { httpGet: httpOtherPage, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners }), null);

  // Cross-port page WS MUST be rejected
  const httpCrossPageWs = makeHttp(
    new Map([[realPort, chromeOnlyVer(realPort)]]),
    new Map([[realPort, [{ id: 'p1', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: `ws://127.0.0.1:${realPort + 2}/devtools/page/p1` }]]])
  );
  assert.equal(await verifyCdpEndpoint(realPort, { httpGet: httpCrossPageWs, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners }), null);

  // Auto-discovery with expired port file falls back cleanly to process-tcp and finds realPort
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-8b-cdp-'));
  try {
    const stalePortFile = path.join(tmp, 'DevToolsActivePort');
    fs.writeFileSync(stalePortFile, `${expiredPort}\n/devtools/browser/stale\n`, 'utf8');
    const byFile = await readActivePort([stalePortFile], { httpGet: httpOk, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners });
    assert.equal(byFile, null, 'expired port file must not match');
    const byProc = await discoverPortByProcess(null, { httpGet: httpOk, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: portOwners });
    assert.ok(byProc && byProc.port === realPort && byProc.discoveredBy === 'process-tcp', `expected process-tcp port ${realPort}, got ${JSON.stringify(byProc)}`);

    // Full CdpInjector.discoverPort() (expired port file -> process-tcp) & reconnect activePort verification with single snapshot query
    let snapCalls = 0;
    const inj = new CdpInjector({
      httpGet: httpOk,
      portFiles: [stalePortFile],
      processSnapshotFn: async () => {
        snapCalls += 1;
        return { ok: true, allPids, mainPids, portOwners };
      }
    });
    const found = await inj.discoverPort();
    assert.ok(found && found.port === realPort && found.discoveredBy === 'process-tcp', `CdpInjector.discoverPort must discover verified main Chrome-only port, got ${JSON.stringify(found)}`);
    assert.equal(snapCalls, 1, 'discoverPort must reuse a single process/port snapshot across port-file and process-tcp');
    inj.activePort = realPort;
    const reVerified = await verifyCdpEndpoint(inj.activePort, await inj._buildEndpointVerifyOpts());
    assert.ok(reVerified && reVerified.port === realPort, 'reconnect activePort verification must pass for verified main Chrome-only port');
    // Also verify structured portOwnerVerifier supports verifiedMainDesktop on explicit port
    const injExplicit = new CdpInjector({
      targetPort: realPort,
      httpGet: httpOk,
      portOwnerVerifier: async p => ({ owned: p === realPort, verifiedMainDesktop: p === realPort })
    });
    const foundExplicit = await injExplicit.discoverPort();
    assert.ok(foundExplicit && foundExplicit.port === realPort && foundExplicit.discoveredBy === 'explicit-port');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS 8b strict Chrome-only official main-process CDP discovery, reconnect & rejection checks');
}

// Batch 9d: Pre-filtering 28+ Electron children & CLI before GetOwnerSid, cross-user/session rejection, fail-closed timeout, main/child PID port ownership
async function testBatch9dProcessQueryPrefilterAndFailClosed() {
  const curSid = 'S-1-5-21-1000-2000-3000-1001';
  const otherSid = 'S-1-5-21-1000-2000-3000-9999';
  const installLoc = 'D:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1215.5372.0_x64__abc';
  const officialExe = `${installLoc}\\app\\Codex.exe`;

  // 1. Simulate 32 same-name processes: 1 official browser main (pid 3001), 1 listening trusted child (pid 3002),
  //    24 non-listening Electron children (pids 3101..3124), 2 CLI subcmds, 1 fake path, 1 cross-session, 1 cross-user main, 1 cross-user listening child
  const rawProcs = [
    { pid: 3001, name: 'Codex.exe', executablePath: officialExe, commandLine: `"${officialExe}" --remote-debugging-port=0`, sessionId: 1, ownerSid: curSid, mainWindowHandle: 77701 },
    { pid: 3002, name: 'Codex.exe', executablePath: officialExe, commandLine: `"${officialExe}" --type=utility --utility-sub-type=network`, sessionId: 1, ownerSid: curSid, mainWindowHandle: 0 },
    { pid: 3003, name: 'Codex.exe', executablePath: officialExe, commandLine: `"${officialExe}" app-server`, sessionId: 1, ownerSid: curSid, mainWindowHandle: 0 },
    { pid: 3004, name: 'Codex.exe', executablePath: 'C:\\Users\\alice\\npm\\Codex.exe', commandLine: 'codex.exe --full-auto', sessionId: 1, ownerSid: curSid, mainWindowHandle: 0 },
    { pid: 3005, name: 'Codex.exe', executablePath: officialExe, commandLine: `"${officialExe}"`, sessionId: 2, ownerSid: curSid, mainWindowHandle: 77702 },
    { pid: 3006, name: 'Codex.exe', executablePath: officialExe, commandLine: `"${officialExe}"`, sessionId: 1, ownerSid: otherSid, mainWindowHandle: 77703 },
    { pid: 3007, name: 'Codex.exe', executablePath: officialExe, commandLine: `"${officialExe}" --type=utility`, sessionId: 1, ownerSid: otherSid, mainWindowHandle: 0 }
  ];
  for (let i = 1; i <= 24; i++) {
    rawProcs.push({
      pid: 3100 + i,
      name: 'Codex.exe',
      executablePath: officialExe,
      commandLine: `"${officialExe}" --type=${i % 3 === 0 ? 'gpu-process' : 'renderer'}`,
      sessionId: 1,
      ownerSid: curSid,
      mainWindowHandle: 0
    });
  }
  const listenPorts = new Map([
    [59101, new Set([3001])],
    [59102, new Set([3002])],
    [59107, new Set([3007])]
  ]);
  const listeningPids = new Set([3001, 3002, 3007]);

  // Pre-filter MUST drop all 24 non-listening children, CLI (3003), fake path (3004), and cross-session (3005) BEFORE GetOwnerSid!
  const candidates = selectCodexProcessCandidates(rawProcs, {
    currentSessionId: 1,
    installLocations: [installLoc],
    listeningPids
  });
  assert.deepEqual(
    candidates.map(p => p.pid).sort((a, b) => a - b),
    [3001, 3002, 3006, 3007],
    `expected only 4 candidates needing GetOwnerSid out of 31 procs, got ${candidates.map(p => p.pid)}`
  );

  // Full queryVerifiedCodexDesktopProcesses with injected execFileFn simulating pre-filtered PowerShell output
  let capturedScript = '';
  const qOk = await queryVerifiedCodexDesktopProcesses({
    listPortsFn: async () => listenPorts,
    execFileFn: async (_exe, args) => {
      capturedScript = args[args.length - 1] || '';
      // Verify generated PS script embeds listening PIDs and pre-filters before GetOwnerSid
      assert.ok(capturedScript.includes('3001') && capturedScript.includes('3002'), 'script must receive listening PIDs');
      assert.ok(capturedScript.indexOf('SessionId -ne $curSess') < capturedScript.indexOf('GetOwnerSid'));
      assert.ok(capturedScript.indexOf('--type=') < capturedScript.indexOf('GetOwnerSid'));
      return {
        stdout: JSON.stringify({
          currentUserSid: curSid,
          currentSessionId: 1,
          installLocations: [installLoc],
          processes: candidates
        })
      };
    }
  });
  assert.equal(qOk.ok, true);
  // Cross-user SID (3006, 3007) MUST be rejected after SID verification; main (3001) + listening trusted child (3002) preserved!
  assert.deepEqual(qOk.processes.map(p => p.pid).sort((a, b) => a - b), [3001, 3002]);
  const stOk = summarizeCodexProcessState(qOk);
  assert.equal(stOk.queryFailed, false);
  assert.equal(stOk.running, true);
  assert.deepEqual(stOk.mainPids, [3001]);
  assert.equal(stOk.hasDebugFlag, true);
  assert.equal(stOk.hasWindow, true);

  // Main vs listening child port ownership compatibility:
  // - Chrome-only official main (59101 -> pid 3001) passes; child (59102 -> pid 3002) rejected for Chrome-only, passes for classic Electron UA!
  const allPids = new Set(qOk.processes.map(p => p.pid));
  const mainPids = new Set(qOk.processes.filter(p => p.isBrowserMain).map(p => p.pid));
  const mkHttp = (verByPort, listByPort) => async url => {
    const u = new URL(url);
    const pt = Number(u.port);
    if (u.pathname === '/json/version') return verByPort.get(pt);
    if (u.pathname === '/json/list') return listByPort.get(pt) || [];
    throw new Error('404');
  };
  const httpPorts = mkHttp(
    new Map([
      [59101, { Browser: 'Chrome/159.0.0.0', 'Protocol-Version': '1.3', 'User-Agent': 'Mozilla/5.0 Chrome/159.0.0.0', webSocketDebuggerUrl: 'ws://127.0.0.1:59101/devtools/browser/m1' }],
      [59102, { Browser: 'Chrome/152.0.0.0', 'Protocol-Version': '1.3', 'User-Agent': 'Mozilla/5.0 Codex/26.12 Electron/44.5', webSocketDebuggerUrl: 'ws://127.0.0.1:59102/devtools/browser/c1' }],
      [59107, { Browser: 'Chrome/152.0.0.0', 'Protocol-Version': '1.3', 'User-Agent': 'Mozilla/5.0 Codex/26.12 Electron/44.5', webSocketDebuggerUrl: 'ws://127.0.0.1:59107/devtools/browser/u1' }]
    ]),
    new Map([
      [59101, [{ id: 'm1', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:59101/devtools/page/m1' }]],
      [59102, [{ id: 'c1', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:59102/devtools/page/c1' }]],
      [59107, [{ id: 'u1', type: 'page', url: 'app://-/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:59107/devtools/page/u1' }]]
    ])
  );
  assert.ok(await verifyCdpEndpoint(59101, { httpGet: httpPorts, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: listenPorts }), 'verified main Chrome-only port must pass');
  assert.ok(await verifyCdpEndpoint(59102, { httpGet: httpPorts, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: listenPorts }), 'verified listening child classic Electron port must remain compatible');
  assert.equal(await verifyCdpEndpoint(59107, { httpGet: httpPorts, pidsOverride: allPids, mainPidsOverride: mainPids, portOwnersOverride: listenPorts }), null, 'cross-user listening child port MUST be rejected');

  // Timeout / malformed JSON MUST fail closed (queryFailed: true, running: false — never treated as safe to launch!)
  const qTimeout = await queryVerifiedCodexDesktopProcesses({
    listeningPids: new Set([3001]),
    execFileFn: async () => { const e = new Error('timed out'); e.code = 'ETIMEDOUT'; e.killed = true; throw e; }
  });
  assert.equal(qTimeout.ok, false);
  assert.deepEqual(qTimeout.processes, []);
  const stTimeout = summarizeCodexProcessState(qTimeout);
  assert.equal(stTimeout.queryFailed, true, 'timeout must fail closed with queryFailed=true');
  assert.equal(stTimeout.running, false);

  const qEmpty = await queryVerifiedCodexDesktopProcesses({
    listeningPids: new Set([3001]),
    execFileFn: async () => ({ stdout: '' })
  });
  assert.equal(qEmpty.ok, false);
  assert.equal(summarizeCodexProcessState(qEmpty).queryFailed, true);

  // PowerShell 5.1 AST syntax verification on generated query script (zero execution against real processes!)
  if (process.platform === 'win32') {
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    assert.equal(buildCodexProcessQueryScript([3001]).includes('Start-Sleep'), false, 'status checks never wait for a window');
    const generated = buildCodexProcessQueryScript([3001, 3002], true);
    const b64 = Buffer.from(generated, 'utf8').toString('base64');
    const checkCode = `$s=[System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')); $e=$null; [void][System.Management.Automation.Language.Parser]::ParseInput($s, [ref]$null, [ref]$e); if ($e.Count -gt 0) { throw ($e[0].Message) }`;
    execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-Command', checkCode], { encoding: 'utf8', windowsHide: true });
    // Use an actual IntPtr: PowerShell considers even IntPtr.Zero truthy.
    const gate = generated.slice(generated.indexOf('if(!$waited'), generated.indexOf('$rows +='));
    assert.ok(gate.includes('ElapsedMilliseconds -lt 2400'));
    const simulate = `
      $ErrorActionPreference='Stop'
      $sid=$curSid='test'; $cmd='ChatGPT.exe --remote-debugging-port=0'; $winMap=@{}; $pidInt=3001
      $p=@{CreationDate=Get-Date}
      $fake=[pscustomobject]@{StartTime=$p.CreationDate; MainWindowHandle=[IntPtr]::Zero; HasExited=$false}
      Add-Member -InputObject $fake -MemberType ScriptMethod -Name Refresh -Value { $this.MainWindowHandle=[IntPtr]123 }
      function Get-Process { $fake }
      foreach($case in 'cold','visible','old','other-user'){
        $waited=$false
        if($case -eq 'old'){ $fake.MainWindowHandle=[IntPtr]::Zero; $winMap.Clear(); $fake.StartTime=$p.CreationDate=(Get-Date).AddMinutes(-1) }
        if($case -eq 'other-user'){ $sid='other'; $fake.StartTime=$p.CreationDate=Get-Date }
        ${gate}
        if($waited -ne ($case -eq 'cold')){throw $case}
        if($case -eq 'cold' -and $winMap[$pidInt] -ne 123){throw 'missing refreshed handle'}
        Write-Output $case
      }`;
    assert.equal(execFileSync(psExe, ['-NoProfile', '-NonInteractive', '-Command', simulate], { encoding:'utf8', windowsHide:true }).trim().split(/\s+/).length, 4);
  }
  console.log('PASS Batch 9d process pre-filtering (31->4 before GetOwnerSid), cross-user/session rejection, fail-closed timeout & PS5.1 AST');
}

// Batch 10f: Deterministic fake-session regressions for attachAllNewTargets activePort TOCTOU, port switch discard, invalid-port guards & clean reconnect
async function testBatch10fPortTransitionAndGuards() {
  const { EventEmitter } = require('node:events');
  const makeDeferred = () => {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
  class FakeSession10f extends EventEmitter {
    constructor(wsUrl) {
      super();
      this.wsUrl = wsUrl;
      this.closed = false;
    }
    async connect() {
      if (this.closed) throw new Error('cdp-closed');
    }
    async send(method, params) {
      if (this.closed) throw new Error('cdp-closed');
      if (method === 'Page.getFrameTree') {
        return { frameTree: { frame: { id: 'f-main', url: 'app://-/index.html' } } };
      }
      if (method === 'Runtime.enable') {
        queueMicrotask(() => {
          if (!this.closed) {
            this.emit('Runtime.executionContextCreated', {
              context: { id: 42, auxData: { isDefault: true, frameId: 'f-main' } }
            });
          }
        });
        return {};
      }
      if (method === 'Runtime.evaluate') {
        const expr = String(params?.expression || '');
        if (expr.includes('__CODEX_PULSE_MOUNTED__') && expr.includes('location.href')) {
          return { result: { value: { url: 'app://-/index.html', mounted: true } } };
        }
        if (expr.includes('document.title')) {
          return { result: { value: { url: 'app://-/index.html', title: 'ChatGPT' } } };
        }
        return { result: { value: null } };
      }
      return {};
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.emit('close');
    }
  }
  const mkPage = (id, port) => ({
    id,
    type: 'page',
    title: 'ChatGPT',
    url: 'app://-/index.html',
    webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/${id}`
  });
  const mkVer = port => ({
    'Protocol-Version': '1.3',
    Browser: 'Chrome/159.0.8154.113',
    webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/b-${port}`
  });

  // 1. Invalid port values rejected at attachTarget entry while preserving target & generation checks
  {
    const inj = new CdpInjector({
      injectScript: 'window.__CODEX_PULSE_MOUNTED__ = true;',
      SessionClass: FakeSession10f
    });
    const pg = mkPage('inv-1', 51111);
    for (const badPort of [null, undefined, 0, -1, 65536, 1.5, NaN, '51111', Infinity]) {
      const r = await inj.attachTarget(pg, badPort);
      assert.equal(r.ok, false, `badPort ${String(badPort)} must fail`);
      assert.equal(r.reason, 'invalid-port', `badPort ${String(badPort)} expected invalid-port, got ${r.reason}`);
    }
    assert.equal(inj.attachedCount, 0);
    assert.equal(inj.activePort, null);
    assert.equal(inj.primaryInfo, null);
    // Original generation check still returns stale-attach
    const stale = await inj.attachTarget(pg, 51111, { expectedGen: inj.generation + 99 });
    assert.equal(stale.ok, false);
    assert.equal(stale.reason, 'stale-attach');
    // Original target port mismatch check still returns target-mismatch
    const mismatch = await inj.attachTarget(pg, 52222);
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.reason, 'target-mismatch');
    inj.stop();
  }

  // 2. Old session disconnects mid-await in attachAllNewTargets (activePort -> null), verified snapshot on same port still re-attaches with concrete port (NEVER null!)
  {
    const PORT1 = 51111;
    const p1 = mkPage('disc-old', PORT1);
    const p2 = mkPage('disc-new', PORT1);
    const gate = makeDeferred();
    let listCalls = 0;
    const inj = new CdpInjector({
      injectScript: 'window.__CODEX_PULSE_MOUNTED__ = true;',
      SessionClass: FakeSession10f,
      portFiles: [],
      processSnapshotFn: async () => ({
        ok: true,
        allPids: new Set([2001]),
        mainPids: new Set([2001]),
        portOwners: new Map([[PORT1, new Set([2001])]])
      }),
      httpGet: async url => {
        if (url === `http://127.0.0.1:${PORT1}/json/version`) return mkVer(PORT1);
        if (url === `http://127.0.0.1:${PORT1}/json/list`) {
          listCalls += 1;
          if (listCalls === 1) await gate.promise;
          return [p2];
        }
        throw new Error(`unexpected ${url}`);
      }
    });
    const r1 = await inj.attachTarget(p1, PORT1);
    assert.equal(r1.ok, true);
    const scanP = inj.attachAllNewTargets();
    while (listCalls < 1) await new Promise(r => setTimeout(r, 5));
    // Close old session mid-await -> activePort becomes null
    inj.sessions.get(p1.id).session.close();
    assert.equal(inj.attachedCount, 0);
    assert.equal(inj.activePort, null);
    gate.resolve();
    const added = await scanP;
    assert.equal(added, 1, 'valid page on still-verified probedPort must attach');
    assert.equal(inj.attachedCount, 1);
    assert.equal(inj.activePort, PORT1, 'activePort must be concrete probedPort, never null');
    assert.equal(inj.primaryInfo?.port, PORT1, 'primaryInfo.port must equal concrete probedPort');
    inj.stop();
  }

  // 3. Port already switched to another non-null port mid-await -> discard old verified result, do NOT attach old-port page, do NOT overwrite switched activePort!
  {
    const PORT1 = 51111;
    const PORT2 = 52222;
    const p1Old = mkPage('sw-p1-a', PORT1);
    const p1New = mkPage('sw-p1-b', PORT1);
    const p2Cur = mkPage('sw-p2-c', PORT2);
    const gate = makeDeferred();
    let paused = false;
    const inj = new CdpInjector({
      injectScript: 'window.__CODEX_PULSE_MOUNTED__ = true;',
      SessionClass: FakeSession10f,
      portFiles: [],
      processSnapshotFn: async () => ({
        ok: true,
        allPids: new Set([2001, 2002]),
        mainPids: new Set([2001, 2002]),
        portOwners: new Map([
          [PORT1, new Set([2001])],
          [PORT2, new Set([2002])]
        ])
      }),
      httpGet: async url => {
        if (url === `http://127.0.0.1:${PORT1}/json/version`) return mkVer(PORT1);
        if (url === `http://127.0.0.1:${PORT2}/json/version`) return mkVer(PORT2);
        if (url === `http://127.0.0.1:${PORT1}/json/list`) {
          paused = true;
          await gate.promise;
          return [p1Old, p1New];
        }
        if (url === `http://127.0.0.1:${PORT2}/json/list`) return [p2Cur];
        throw new Error(`unexpected ${url}`);
      }
    });
    assert.equal((await inj.attachTarget(p1Old, PORT1)).ok, true);
    const scanP = inj.attachAllNewTargets();
    while (!paused) await new Promise(r => setTimeout(r, 5));
    // Active port switches to PORT2 while PORT1 verification is in flight
    assert.equal((await inj.attachTarget(p2Cur, PORT2)).ok, true);
    assert.equal(inj.activePort, PORT2);
    gate.resolve();
    const added = await scanP;
    assert.equal(added, 0, 'stale probedPort result must be discarded once activePort switched to PORT2');
    assert.equal(inj.sessions.has(p1New.id), false, 'stale PORT1 page must not be attached after switch');
    assert.equal(inj.activePort, PORT2, 'already-switched activePort must not be overwritten back to PORT1');
    assert.equal(inj.primaryInfo?.port, PORT2, 'primaryInfo.port must stay on switched PORT2');
    inj.stop();
  }

  // 4. Disconnect + old port dead -> safe rediscovery & clean reconnect on new port with primaryInfo.port === newPort
  {
    const OLD_PORT = 51111;
    const NEW_PORT = 53333;
    const oldPage = mkPage('rc-old', OLD_PORT);
    const newPage = mkPage('rc-new', NEW_PORT);
    let activeLivePort = OLD_PORT;
    const inj = new CdpInjector({
      injectScript: 'window.__CODEX_PULSE_MOUNTED__ = true;',
      SessionClass: FakeSession10f,
      portFiles: [],
      processSnapshotFn: async () => ({
        ok: true,
        allPids: new Set([3001]),
        mainPids: new Set([3001]),
        portOwners: new Map([[activeLivePort, new Set([3001])]])
      }),
      httpGet: async url => {
        if (url === `http://127.0.0.1:${activeLivePort}/json/version`) return mkVer(activeLivePort);
        if (url === `http://127.0.0.1:${activeLivePort}/json/list`) return [activeLivePort === OLD_PORT ? oldPage : newPage];
        throw new Error('ECONNREFUSED');
      }
    });
    const first = await inj.attachOnce();
    assert.equal(first.ok, true);
    assert.equal(inj.activePort, OLD_PORT);
    assert.equal(inj.primaryInfo?.port, OLD_PORT);
    // Simulate client restart: old session closes and old port dies, new port comes up
    activeLivePort = NEW_PORT;
    inj.sessions.get(oldPage.id).session.close();
    assert.equal(inj.attachedCount, 0);
    assert.equal(inj.activePort, null);
    // Reconnect via attachAllNewTargets (falls back to safe discoverPort)
    const added = await inj.attachAllNewTargets();
    assert.equal(added, 1);
    assert.equal(inj.attachedCount, 1);
    assert.equal(inj.activePort, NEW_PORT);
    assert.equal(inj.primaryInfo?.port, NEW_PORT);
    inj.stop();
  }
  console.log('PASS Batch 10f attachAllNewTargets port-transition TOCTOU, switched-port discard, invalid-port rejection & clean reconnect');
}

// Batch 14b: Independent per-window sideThreadId & sideSession isolation (zero fallback to main/title/parent/other side chat)
async function testBatch14bSideThreadIsolation() {
  const { CodexDataEngine } = require('../host/codex-data.cjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pulse-b14b-'));
  try {
    const sDir = path.join(tmp, 'sessions', '2026', '12', '21');
    fs.mkdirSync(sDir, { recursive: true });
    const mainId = '11111111-1111-4111-8111-111111111111';
    const sideA = '22222222-2222-4222-8222-222222222222';
    const sideB = '33333333-3333-4333-8333-333333333333';
    const sideZero = '44444444-4444-4444-8444-444444444444';
    const missingId = '55555555-5555-4555-8555-555555555555';
    const nowIso = new Date().toISOString();
    const writeJsonl = (name, rows) => fs.writeFileSync(path.join(sDir, name), rows.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8');
    writeJsonl('rollout-main.jsonl', [
      { timestamp: nowIso, type: 'session_meta', payload: { id: mainId, title: 'Main Secret', cwd: 'D:\\secret\\main' } },
      { timestamp: nowIso, type: 'token_usage_record', payload: { thread_id: mainId, response_id: 'm1', model: 'gpt-5.4', duration_ms: 1000, usage: { input_tokens: 10000, cached_input_tokens: 9000, output_tokens: 200, total_tokens: 10200 } } }
    ]);
    writeJsonl('rollout-sideA.jsonl', [
      { timestamp: nowIso, type: 'session_meta', payload: { id: sideA, title: 'SideA Secret', cwd: 'D:\\secret\\sideA', source: { subagent: { thread_spawn: { parent_thread_id: mainId, agent_nickname: 'side-a' } } } } },
      { timestamp: nowIso, type: 'token_usage_record', payload: { thread_id: sideA, response_id: 'a1', model: 'gpt-5.4', duration_ms: 2000, usage: { input_tokens: 2000, cached_input_tokens: 500, output_tokens: 100, total_tokens: 2100 } } }
    ]);
    writeJsonl('rollout-sideB.jsonl', [
      { timestamp: nowIso, type: 'session_meta', payload: { id: sideB, title: 'SideB Secret', cwd: 'D:\\secret\\sideB' } },
      { timestamp: nowIso, type: 'token_usage_record', payload: { thread_id: sideB, response_id: 'b1', model: 'gpt-5.4', duration_ms: 1000, usage: { input_tokens: 4000, cached_input_tokens: 3000, output_tokens: 50, total_tokens: 4050 } } }
    ]);
    writeJsonl('rollout-sideZero.jsonl', [
      { timestamp: nowIso, type: 'session_meta', payload: { id: sideZero, title: 'SideZero' } }
    ]);

    const eng = new CodexDataEngine(tmp);
    await eng.start({ watch: false, fetchQuota: false });

    // Exact hit (parent-child linked) with NO title/cwd/path leakage and own-only cache rate (500/2000 = 25%)
    const sA = eng.snapshot({ threadId: mainId, sideThreadId: sideA, isolated: true });
    assert.equal(sA.session.threadId, mainId);
    assert.equal(sA.sideSession?.threadId, sideA);
    assert.equal(sA.sideSession?.contextUsed, 2100);
    assert.equal(sA.sideSession?.sessionCacheRate, 25);
    assert.equal(sA.sideSession?.cacheHitRate, 25);
    assert.equal('title' in sA.sideSession, false);
    assert.equal('folderName' in sA.sideSession, false);
    assert.equal('cwd' in sA.sideSession, false);
    assert.equal('costUsd' in sA.sideSession, false);

    // Same-as-main, missing, invalid UUID -> strictly null (zero fallback!)
    assert.equal(eng.snapshot({ threadId: mainId, sideThreadId: mainId, isolated: true }).sideSession, null);
    assert.equal(eng.snapshot({ threadId: mainId, sideThreadId: missingId, isolated: true }).sideSession, null);
    assert.equal(eng.snapshot({ threadId: mainId, sideThreadId: 'not-a-uuid', isolated: true }).sideSession, null);

    // Zero denominator -> cache rate strictly null (unknown, NOT 0)
    const sZ = eng.snapshot({ threadId: mainId, sideThreadId: sideZero, isolated: true });
    assert.equal(sZ.sideSession?.threadId, sideZero);
    assert.equal(sZ.sideSession?.sessionCacheRate, null);
    assert.equal(sZ.sideSession?.cacheHitRate, null);

    // Two windows sharing SAME main lock with DIFFERENT side threads -> zero cache collision in pushSnapshot!
    const inj = new CdpInjector();
    const sentA = [], sentB = [];
    const mkSess = arr => ({
      closed: false,
      send: async (m, p) => {
        if (m === 'Runtime.evaluate') {
          const match = p.expression.match(/__codexPulseUpdate\((.*)\);$/);
          if (match) arr.push(JSON.parse(match[1]));
        }
        return {};
      }
    });
    const mkEntry = (id, s) => ({
      id, session: s, mainContextId: 1, verified: true, navigating: false, invalidated: false,
      drawerOpen: false, uiThread: { threadId: mainId, isNewChat: false, title: '' },
      lockedThreadId: mainId, sideThreadId: null, hydrated: false,
      lastPayload: '', lastHeavy: { trend: '', requests: '', sessionsList: '', tools: '', subagents: '' },
      lastHeavyAt: { trend: 0, requests: 0, sessionsList: 0, tools: 0, subagents: 0 }
    });
    inj.sessions.set('win1', mkEntry('win1', mkSess(sentA)));
    inj.sessions.set('win2', mkEntry('win2', mkSess(sentB)));
    assert.equal(inj.setTargetSideThread('win1', sideA), true);
    assert.equal(inj.setTargetSideThread('win2', sideB), true);
    assert.equal(inj.setTargetSideThread('win1', 'bad-id'), true);
    assert.equal(inj.getTargetQueryContext('win1').sideThreadId, null);
    assert.equal(inj.setTargetSideThread('win1', sideA), true);
    // Main lock untouched by side-thread switches!
    assert.equal(inj.getTargetLockedThread('win1'), mainId);
    assert.equal(inj.getTargetLockedThread('win2'), mainId);

    const builder = tid => eng.snapshot(inj.getTargetQueryContext(tid));
    inj.pushSnapshot(builder, true);
    await new Promise(r => setTimeout(r, 20));
    assert.equal(sentA.at(-1)?.sideSession?.threadId, sideA);
    assert.equal(sentB.at(-1)?.sideSession?.threadId, sideB);
    assert.equal(sentB.at(-1)?.sideSession?.sessionCacheRate, 75);

    // Lightweight delta push preserves sideSession!
    const delta = inj.buildTargetSnapshot(inj.sessions.get('win1'), builder('win1'), false);
    assert.equal(delta._delta, true);
    assert.equal(delta.sideSession?.threadId, sideA);

    inj.stop();
    eng.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS Batch 14b per-window sideThreadId, sideSession isolation, zero fallback & delta retention');
}

async function main() {
  testProcessVerificationAndTraySafety();
  await testStrictTargetAndServiceMatching();
  await testOfficialMainChromeOnlyCompat();
  await testBatch9dProcessQueryPrefilterAndFailClosed();
  await testBatch10fPortTransitionAndGuards();
  await testBatch14bSideThreadIsolation();
  await testSessionTimeouts();
  await testLifecycleContextNavReattachAndStop();
  await testWindowIsolationAndAsyncEventDrop();
  await testAsyncSpawnAndDaemonOrder();
  testInstallScriptStrictParsingAndEncoding();
  console.log('ALL BATCH 2 SYNTHETIC REGRESSION TESTS PASSED.');
}

main().catch(err => { console.error(err); process.exitCode = 1; });
