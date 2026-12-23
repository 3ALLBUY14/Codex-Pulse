'use strict';

/**
 * Standalone isolated Windows Electron 44/45 smoke harness for Codex Pulse.
 *
 * Dual-mode entrypoint (zero third-party npm dependencies):
 *  1) Node launcher mode:
 *       node tests/electron_smoke.cjs --electron "<path/to/electron.exe>" [--work-dir "<draft-subdir>"] [--inject "<bundle>"]
 *     Exports MOCK_CODEX_DOM & SNAPSHOT via tests/export_electron_fixture.py into <work-dir>/fixture,
 *     isolates userData/sessionData/logs/crashDumps/TEMP under <work-dir>, and launches <electron.exe> in hidden mode.
 *  2) Direct Electron main-process mode:
 *       "<path/to/electron.exe>" tests/electron_smoke.cjs --work-dir "<draft-subdir>" [--fixture-dir "<dir>"] [--inject "<bundle>"]
 *     Also supports env vars: PULSE_ELECTRON_EXE, PULSE_ELECTRON_WORK, PULSE_ELECTRON_FIXTURE_DIR, PULSE_INJECT.
 *
 * Safety guarantees:
 *  - Loads ONLY local mock HTML + synthetic snapshot over app://-/ via protocol.handle.
 *  - Blocks ALL external network requests and denies all permissions.
 *  - Stubs navigator.clipboard & execCommand(copy/cut/paste) so real OS clipboard is never touched.
 *  - Never launches/kills real Codex, never reads real ~/.codex, never modifies autostart/registry.
 */

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_INJECT = path.join(ROOT, '成品', 'codex-pulse-inject.js');
const DEFAULT_HOST = path.join(ROOT, 'host', 'cdp-injector.cjs');
const FIXTURE_EXPORTER = path.join(ROOT, 'tests', 'export_electron_fixture.py');

function parseCliArgs(argv) {
  const out = {
    electron: process.env.PULSE_ELECTRON_EXE || '',
    workDir: process.env.PULSE_ELECTRON_WORK || process.env.PULSE_EHOME || '',
    fixtureDir: process.env.PULSE_ELECTRON_FIXTURE_DIR || '',
    inject: process.env.PULSE_INJECT || DEFAULT_INJECT,
    host: process.env.PULSE_HOST || DEFAULT_HOST,
    python: process.env.PULSE_PYTHON || 'python',
    timeoutMs: Number(process.env.PULSE_ELECTRON_TIMEOUT_MS) || 45000,
    electronApp: false,
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--electron-app') out.electronApp = true;
    else if (a === '--electron' && argv[i + 1]) out.electron = argv[++i];
    else if (a.startsWith('--electron=')) out.electron = a.slice(11);
    else if (a === '--work-dir' && argv[i + 1]) out.workDir = argv[++i];
    else if (a.startsWith('--work-dir=')) out.workDir = a.slice(11);
    else if (a === '--fixture-dir' && argv[i + 1]) out.fixtureDir = argv[++i];
    else if (a.startsWith('--fixture-dir=')) out.fixtureDir = a.slice(14);
    else if (a === '--inject' && argv[i + 1]) out.inject = argv[++i];
    else if (a.startsWith('--inject=')) out.inject = a.slice(9);
    else if (a === '--python' && argv[i + 1]) out.python = argv[++i];
    else if (a.startsWith('--python=')) out.python = a.slice(9);
    else if (a === '--timeout-ms' && argv[i + 1]) out.timeoutMs = Number(argv[++i]) || out.timeoutMs;
  }
  return out;
}

function ensureFixture(fixtureDir, pythonBin) {
  const htmlPath = path.join(fixtureDir, 'mock.html');
  const jsonPath = path.join(fixtureDir, 'mock.json');
  if (fs.existsSync(htmlPath) && fs.existsSync(jsonPath)) {
    return { htmlPath, jsonPath };
  }
  fs.mkdirSync(fixtureDir, { recursive: true });
  const r = spawnSync(pythonBin, ['-B', FIXTURE_EXPORTER, '--out-dir', fixtureDir], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' }
  });
  if (r.status !== 0) {
    throw new Error(`Fixture export failed (exit ${r.status}): ${r.stderr || r.stdout}`);
  }
  if (!fs.existsSync(htmlPath) || !fs.existsSync(jsonPath)) {
    throw new Error('Fixture export did not produce mock.html and mock.json');
  }
  return { htmlPath, jsonPath };
}

function runNodeLauncher(opts) {
  if (opts.help) {
    console.log([
      'Codex Pulse Standalone Electron Smoke Harness (Windows Electron 44/45)',
      '',
      'Usage:',
      '  node tests/electron_smoke.cjs --electron "<path/to/electron.exe>" [--work-dir "<dir>"] [--inject "<bundle>"]',
      '  <electron.exe> tests/electron_smoke.cjs --work-dir "<dir>" [--fixture-dir "<dir>"]',
      '',
      'Environment variables:',
      '  PULSE_ELECTRON_EXE          Path to electron.exe (required in Node launcher mode)',
      '  PULSE_ELECTRON_WORK         Isolated work/userData/TEMP dir (default: 草稿/electron-smoke/run-<ts>)',
      '  PULSE_ELECTRON_FIXTURE_DIR  Optional pre-exported directory containing mock.html and mock.json',
      '  PULSE_INJECT                Inject bundle path (default: 成品/codex-pulse-inject.js)'
    ].join('\n'));
    return;
  }
  if (!opts.electron || !fs.existsSync(opts.electron)) {
    console.error('ERROR: Missing valid --electron "<path/to/electron.exe>" (or PULSE_ELECTRON_EXE).');
    process.exit(2);
  }
  const injectPath = path.resolve(opts.inject);
  if (!fs.existsSync(injectPath)) {
    console.error(`ERROR: Inject bundle not found: ${injectPath}. Run "node build.cjs" first.`);
    process.exit(2);
  }
  const bundleBytes = fs.statSync(injectPath).size;
  if (bundleBytes >= 900 * 1024) {
    console.error(`ERROR: Inject bundle ${bundleBytes} B exceeds hard limit (< 900 KiB).`);
    process.exit(2);
  }
  const workDir = path.resolve(opts.workDir || path.join(ROOT, '草稿', 'electron-smoke', `run-${Date.now()}`));
  const fixtureDir = path.resolve(opts.fixtureDir || path.join(workDir, 'fixture'));
  const tmpDir = path.join(workDir, 'tmp');
  const userDataDir = path.join(workDir, 'userData');
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.mkdirSync(userDataDir, { recursive: true });
  ensureFixture(fixtureDir, opts.python);

  const childEnv = {
    ...process.env,
    PULSE_ELECTRON_WORK: workDir,
    PULSE_ELECTRON_FIXTURE_DIR: fixtureDir,
    PULSE_INJECT: injectPath,
    PULSE_HOST: path.resolve(opts.host),
    PULSE_ELECTRON_TIMEOUT_MS: String(opts.timeoutMs),
    TEMP: tmpDir,
    TMP: tmpDir,
    TMPDIR: tmpDir,
    ELECTRON_NO_ATTACH_CONSOLE: '1'
  };
  const r = spawnSync(opts.electron, [__filename, `--user-data-dir=${userDataDir}`, '--electron-app', `--work-dir=${workDir}`, `--fixture-dir=${fixtureDir}`, `--inject=${injectPath}`], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
    timeout: opts.timeoutMs + 10000,
    env: childEnv
  });
  const resPath = path.join(workDir, 'result.json');
  if (fs.existsSync(resPath)) {
    const report = JSON.parse(fs.readFileSync(resPath, 'utf8'));
    console.log(JSON.stringify({
      ok: report.ok,
      electron: report.electron,
      chrome: report.chrome,
      checksCount: Array.isArray(report.checks) ? report.checks.length : 0,
      errors: report.errors,
      resultFile: resPath
    }, null, 2));
  } else {
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
  }
  process.exit(typeof r.status === 'number' ? r.status : 1);
}

function runElectronApp(opts) {
  const { app, BrowserWindow, session, protocol } = require('electron');
  const workDir = path.resolve(opts.workDir || path.join(ROOT, '草稿', 'electron-smoke', `run-${Date.now()}`));
  const fixtureDir = path.resolve(opts.fixtureDir || workDir);
  const p = rel => path.join(workDir, rel);

  for (const k of ['userData', 'sessionData', 'logs', 'crashDumps', 'temp']) {
    const d = p(k);
    fs.mkdirSync(d, { recursive: true });
    try { app.setPath(k, d); } catch {}
  }
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-sync');
  app.commandLine.appendSwitch('no-first-run');
  app.commandLine.appendSwitch('disable-component-update');

  const errors = [];
  const checks = [];
  const writeResult = ok => {
    try {
      fs.writeFileSync(p('result.json'), JSON.stringify({
        ok: Boolean(ok && errors.length === 0),
        electron: process.versions.electron || '',
        chrome: process.versions.chrome || '',
        node: process.versions.node || '',
        platform: process.platform,
        workDir,
        checks,
        errors
      }, null, 2), 'utf8');
    } catch {}
  };
  let exited = false;
  const finish = rc => {
    if (exited) return;
    exited = true;
    writeResult(rc === 0);
    app.exit(rc);
  };
  process.on('uncaughtException', err => {
    errors.push(`uncaughtException: ${err?.message || err}`);
    finish(1);
  });
  process.on('unhandledRejection', err => {
    errors.push(`unhandledRejection: ${err?.message || err}`);
    finish(1);
  });
  setTimeout(() => {
    errors.push(`timeout after ${opts.timeoutMs}ms`);
    finish(1);
  }, opts.timeoutMs).unref();

  protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ]);

  const { htmlPath, jsonPath } = ensureFixture(fixtureDir, opts.python);
  const source = fs.readFileSync(path.resolve(opts.inject), 'utf8');
  assert.ok(Buffer.byteLength(source, 'utf8') < 900 * 1024, 'inject bundle must be < 900 KiB');
  const snap = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const rawMockHtml = fs.readFileSync(htmlPath, 'utf8');
  const clipboardStub = '<script>(()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{readText:async()=>"",writeText:async()=>{},read:async()=>[]}});const origExec=document.execCommand.bind(document);document.execCommand=(c,...a)=>/^(paste|cut|copy)$/i.test(c)?false:origExec(c,...a);})();</script>';
  const mockHtml = clipboardStub + rawMockHtml;

  const targets = new Map();
  const transmitted = [];
  class DebuggerWsTransport extends EventTarget {
    static OPEN = 1;
    constructor(url) {
      super();
      this.url = url;
      this.wc = targets.get(url);
      if (!this.wc) throw new Error(`Mock Electron target not found: ${url}`);
      this.api = this.wc.debugger;
      if (!this.api.isAttached()) this.api.attach('1.3');
      this.readyState = 1;
      this.listener = (_e, method, params) => this.emitMessage({ method, params });
      this.api.on('message', this.listener);
      queueMicrotask(() => this.dispatchEvent(new Event('open')));
    }
    emitMessage(payload) {
      if (this.readyState === 1) {
        this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(payload) }));
      }
    }
    send(packet) {
      const { id, method, params } = JSON.parse(packet);
      transmitted.push({
        method,
        url: this.wc.getURL(),
        isUpdate: String(params?.expression || '').includes('__codexPulseUpdate(')
      });
      this.api.sendCommand(method, params).then(
        result => this.emitMessage({ id, result }),
        err => this.emitMessage({ id, error: { message: err?.message || String(err) } })
      );
    }
    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.api.off('message', this.listener);
      if (this.api.isAttached()) {
        try { this.api.detach(); } catch {}
      }
      this.dispatchEvent(new Event('close'));
    }
  }
  global.WebSocket = DebuggerWsTransport;

  const { CdpInjector } = require(path.resolve(opts.host));
  const injector = new CdpInjector({ injectScript: source });
  const WORKBENCH_URL = 'app://-/index.html';
  const OTHER_URL = 'app://-/other.html';
  const AVATAR_URL = WORKBENCH_URL + '?initialRoute=%2Favatar-overlay';
  const delay = ms => new Promise(r => setTimeout(r, ms));
  const evalJs = (w, code) => w.webContents.executeJavaScript(code, true);
  const rootCount = w => evalJs(w, "document.querySelectorAll('#codex-pulse-root').length");

  async function main() {
    await app.whenReady();
    const s = session.defaultSession;
    s.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    s.setPermissionCheckHandler(() => false);
    s.webRequest.onBeforeRequest((details, cb) => {
      const blocked = !/^(app|data|blob|about):/i.test(details.url);
      if (blocked) errors.push(`blocked external request: ${details.url}`);
      cb({ cancel: blocked });
    });
    s.protocol.handle('app', req => new Response(
      req.url === WORKBENCH_URL ? mockHtml : '<!doctype html><html><head><title>Other</title></head><body>other page</body></html>',
      { headers: { 'content-type': 'text/html; charset=UTF-8' } }
    ));

    const wins = [];
    const pages = [];
    const threadIds = [
      '01a1c830-807f-7652-bf37-ae5b2ee6c568',
      '02b2d941-918e-4312-9abc-bc6c3ff7d679'
    ];
    injector.on('command', (cmd, id) => {
      if (cmd?.type === 'setUiThread') injector.setTargetUiThread(id, cmd);
    });

    const ensureAttached = async (w, idx) => {
      const page = pages[idx];
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        if (injector.sessions.has(page.id) && await rootCount(w) === 1) return;
        if (!injector.sessions.has(page.id) && w.webContents.getURL() === WORKBENCH_URL) {
          await injector.attachTarget(page, 12345);
        }
        await delay(120);
      }
      throw new Error(`attach timeout for window ${idx}`);
    };

    // 1. Mount dual hidden windows with distinct dimensions & verify per-window isolation
    for (let i = 0; i < 2; i++) {
      const w = new BrowserWindow({
        width: i === 0 ? 1860 : 1366,
        height: i === 0 ? 940 : 580,
        show: false,
        frame: false,
        useContentSize: true,
        enableLargerThanScreen: true,
        webPreferences: {
          backgroundThrottling: false,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true
        }
      });
      w.webContents.on('render-process-gone', (_e, d) => errors.push(`win${i} render-process-gone: ${d.reason}`));
      w.webContents.on('console-message', (_e, level, msg) => {
        if (level >= 3 && !/ResizeObserver/i.test(msg)) errors.push(`win${i} console error: ${msg}`);
      });
      wins.push(w);
      await w.loadURL(WORKBENCH_URL);
      await evalJs(w, `document.querySelector("aside").insertAdjacentHTML("beforeend", '<button class="nav-row" data-sidebar-archive-thread-id="${threadIds[i]}" data-app-action-sidebar-thread-title="Win${i}" aria-current="page" data-app-action-sidebar-thread-active="true">Win${i}</button>'); true`);
      const id = String(i + 1).repeat(32);
      const wsUrl = `ws://127.0.0.1:12345/devtools/page/${id}`;
      const page = { id, type: 'page', title: 'ChatGPT', url: WORKBENCH_URL, webSocketDebuggerUrl: wsUrl };
      targets.set(wsUrl, w.webContents);
      pages.push(page);
      const att = await injector.attachTarget(page, 12345);
      assert.equal(att?.ok, true, `win${i} attach failed: ${JSON.stringify(att)}`);
      const mockSnap = { ...snap, session: { ...snap.session, threadId: snap.sessionsList[i].threadId } };
      injector.pushSnapshotTo(id, mockSnap, true);
      await delay(300);
      assert.equal(await rootCount(w), 1, `win${i} must mount exactly 1 root`);
      const ctx = injector.getTargetQueryContext(id);
      assert.equal(ctx?.threadId, threadIds[i], `win${i} uiThread mismatch`);
    }
    checks.push('dual-window mount & per-window uiThread isolation');

    await evalJs(wins[0], 'window.__codexPulseApi.enqueueDraft("electron-win0-draft"); true');
    assert.equal(await evalJs(wins[0], 'window.__codexPulseApi.getQueueState().count'), 1);
    assert.equal(await evalJs(wins[1], 'window.__codexPulseApi.getQueueState().count'), 0);
    checks.push('dual-window pure-memory queue isolation');

    // 2. Reload re-injection & non-workbench app://-/other.html isolation
    await new Promise(resolve => {
      wins[0].webContents.once('did-finish-load', resolve);
      wins[0].webContents.reload();
    });
    await delay(500);
    await ensureAttached(wins[0], 0);
    injector.pushSnapshotTo(pages[0].id, snap, true);
    await delay(200);
    assert.equal(await rootCount(wins[0]), 1, 'reloaded win0 must mount 1 root');
    assert.equal(await evalJs(wins[0], 'window.__codexPulseApi.getQueueState().count'), 0, 'reload clears memory queue');
    checks.push('reload clean re-injection');

    await wins[1].loadURL(OTHER_URL);
    await delay(500);
    const beforeOtherTx = transmitted.length;
    injector.pushSnapshotTo(pages[1].id, snap, true);
    await delay(180);
    const leakedUpdates = transmitted.slice(beforeOtherTx).filter(x => x.isUpdate && x.url.endsWith('other.html')).length;
    assert.equal(await rootCount(wins[1]), 0, 'other.html must have 0 plugin roots');
    assert.equal(leakedUpdates, 0, 'other.html must receive 0 snapshot updates');

    // A native pet is a separate transparent window, even when discovery
    // still reports index.html from the previous workbench document.
    await wins[1].loadURL(AVATAR_URL);
    const beforePet = transmitted.length;
    for (const url of [AVATAR_URL, WORKBENCH_URL]) {
      const result = await injector.attachTarget({ ...pages[1], url }, 12345);
      assert.equal(result.reason, 'target-mismatch');
    }
    await evalJs(wins[1], `
      document.body.innerHTML = '<div id="root"><main><section data-avatar-overlay-content-frame></section></main></div>';
      history.replaceState(null, '', '/index.html');
    `);
    assert.equal(await evalJs(wins[1], 'location.href'), WORKBENCH_URL);
    assert.equal((await injector.attachTarget(pages[1], 12345)).reason, 'target-mismatch');
    assert.equal(injector.pushSnapshotTo(pages[1].id, snap, true), false);
    assert.equal(transmitted.slice(beforePet).some(x => x.method === 'Runtime.addBinding' || x.isUpdate), false);
    assert.equal(await rootCount(wins[1]), 0);
    assert.equal(await rootCount(wins[0]), 1);
    checks.push('native avatar overlay isolation including stale target metadata');

    await wins[1].loadURL(WORKBENCH_URL);
    await delay(400);
    await ensureAttached(wins[1], 1);
    assert.equal(await rootCount(wins[1]), 1, 'returning to index.html must remount 1 root');
    checks.push('non-workbench route isolation & return remount');

    // 3. Native lower-half listbox avoidance & CDP focus simulation via webContents.debugger
    await evalJs(wins[0], `
      document.getElementById('home-greet')?.remove();
      document.getElementById('chat-thread').style.display = 'flex';
      window.__codexPulseApi.setRightDock(true, false);
      window.__codexPulseRefresh();
      true;
    `);
    await delay(200);
    const menuAvoid = await evalJs(wins[0], `(async () => {
      const sh = document.getElementById('codex-pulse-root').shadowRoot;
      const dock = sh.getElementById('pulse-right-dock');
      const tab = sh.getElementById('pulse-right-dock-tab');
      const rail = sh.getElementById('pulse-turn-rail');
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const until = async (fn, ms = 3000) => { const e = performance.now() + ms; while (!fn() && performance.now() < e) await wait(20); return fn(); };
      const openBefore = dock.hidden === false;
      const lb = document.createElement('div');
      lb.setAttribute('role', 'listbox');
      lb.style.cssText = 'position:fixed;right:10px;top:455px;width:255px;height:340px;background:#222;z-index:60;';
      document.body.appendChild(lb);
      const dockYielded = await until(() => dock.hidden === true && tab.hidden === true);
      lb.remove();
      const dockRestored = await until(() => dock.hidden === false);
      const railRectBefore = rail.getBoundingClientRect();
      const railLb = document.createElement('div');
      railLb.setAttribute('role', 'listbox');
      railLb.style.cssText = 'position:fixed;top:386px;width:160px;height:184px;background:#222;z-index:60;';
      railLb.style.left = Math.round(railRectBefore.left - 143) + 'px';
      document.body.appendChild(railLb);
      const railYielded = await until(() => rail.getBoundingClientRect().width === 0);
      const dockStillOpenForRailLb = dock.hidden === false;
      railLb.remove();
      const railRestored = await until(() => rail.getBoundingClientRect().width > 0);
      return { openBefore, dockYielded, dockRestored, railYielded, dockStillOpenForRailLb, railRestored };
    })()`);
    assert.ok(menuAvoid.openBefore && menuAvoid.dockYielded && menuAvoid.dockRestored && menuAvoid.railYielded && menuAvoid.dockStillOpenForRailLb && menuAvoid.railRestored, JSON.stringify(menuAvoid));
    checks.push('lower-half listbox & rail-colliding listbox avoidance');

    // CDP focus emulation check via webContents.debugger (do not swallow errors)
    const dbg = wins[0].webContents.debugger;
    assert.equal(dbg.isAttached(), true, 'win0 debugger must be attached for CDP focus emulation');
    await dbg.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: false });
    await delay(80);
    await dbg.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    checks.push('CDP focus emulation command cycle');

    // Test the actual Electron context-menu event in addition to DOM cancellation.
    const wc = wins[0].webContents;
    let systemMenus = 0;
    const onMenu = event => { event.preventDefault(); ++systemMenus; };
    wc.on('context-menu', onMenu);
    await evalJs(wins[0], 'window.__codexPulseApi.setRightDock(true, false)');
    await delay(400);
    for (const where of ['dock', 'modal', 'outside', 'field']) {
      if (where === 'modal') await evalJs(wins[0], "window.__codexPulseApi.openModal('pulse:live')");
      if (where === 'outside') await evalJs(wins[0], "window.__codexPulseApi.closeModal()");
      await delay(400);
      const point = await evalJs(wins[0], `(() => {
        const sh = document.getElementById('codex-pulse-root').shadowRoot;
        const k = '${where}';
        if (k === 'field') {
          const f = document.createElement('input');
          f.id = 'native-edit-field';
          f.style.cssText = 'position:fixed;top:172px;left:20px;width:140px;height:48px;z-index:2000';
          document.body.append(f);
        }
        const el = k === 'field' ? document.getElementById('native-edit-field') : k === 'outside' ? document.querySelector('aside') :
          sh.querySelector(k === 'dock' ? '#pulse-right-dock .prd-quota-sec' : '#pulse-modal .pm-card');
        const r = el.getBoundingClientRect();
        const x = Math.round(r.left + r.width * .35), y = Math.round(r.top + (k === 'outside' ? 150 : 24));
        const hit = (k === 'outside' || k === 'field' ? document : sh).elementFromPoint(x, y);
        if (!el.contains(hit)) throw Error('missed '+k+' '+JSON.stringify(r));
        window.pulsePanelProbe = null;
        el.addEventListener('contextmenu', e => setTimeout(() => {
          window.pulsePanelProbe = [e.isTrusted,e.defaultPrevented];
        }), {capture:true,once:true});
        return {x, y};
      })()`);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await dbg.sendCommand('Input.dispatchMouseEvent', {type, ...point, button:'right', buttons:type==='mousePressed'?2:0, clickCount:1});
      }
      await delay(180);
      const probe = await evalJs(wins[0], 'window.pulsePanelProbe');
      assert.deepEqual(probe, [true, where !== 'field'], 'trusted right-click at '+where);
      assert.equal(systemMenus, where === 'field' ? 1 : 0, 'unexpected native menu count at '+where);
    }
    wc.off('context-menu', onMenu);
    await evalJs(wins[0], 'document.getElementById("native-edit-field").remove(); delete window.pulsePanelProbe');
    checks.push('Pulse panels and blank sidebar suppress Select All, native input keeps its menu');

    // 4. Multi-zoom / DPI scale checks (100%, 125%, 150%) on win0
    const zoomResults = [];
    for (const z of [1.0, 1.25, 1.5]) {
      wins[0].webContents.setZoomFactor(z);
      await delay(200);
      const zr = await evalJs(wins[0], `(() => {
        window.__codexPulseRefresh();
        const sh = document.getElementById('codex-pulse-root').shadowRoot;
        const dock = sh.getElementById('pulse-right-dock');
        const tab = sh.getElementById('pulse-right-dock-tab');
        const rail = sh.getElementById('pulse-turn-rail');
        const chat = document.getElementById('chat-thread');
        const comp = document.querySelector('[data-pulse-composer="true"]');
        const send = comp.querySelector('button[type="submit"]');
        const ov = (a, b) => Boolean(a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
        const cR = chat.getBoundingClientRect();
        const pR = comp.getBoundingClientRect();
        const sR = send.getBoundingClientRect();
        const dR = !dock.hidden ? dock.getBoundingClientRect() : null;
        const tR = !tab.hidden ? tab.getBoundingClientRect() : null;
        const rR = (!rail.hidden && rail.getBoundingClientRect().width > 0) ? rail.getBoundingClientRect() : null;
        const hit = document.elementFromPoint(Math.round(sR.left + sR.width / 2), Math.round(sR.top + sR.height / 2));
        return {
          zoom: ${z},
          innerWidth: window.innerWidth,
          dockOpen: !dock.hidden,
          sendClickable: Boolean(hit && (hit === send || send.contains(hit))),
          overlap: ov(dR, cR) || ov(dR, pR) || ov(dR, sR) || ov(tR, sR) || ov(rR, cR) || ov(rR, dR)
        };
      })()`);
      assert.equal(zr.sendClickable, true, `send button blocked at zoom ${z}: ${JSON.stringify(zr)}`);
      assert.equal(zr.overlap, false, `layout overlap at zoom ${z}: ${JSON.stringify(zr)}`);
      if (z >= 1.5) assert.equal(zr.dockOpen, false, `dock should auto-collapse at zoom ${z}: ${JSON.stringify(zr)}`);
      zoomResults.push(zr);
    }
    wins[0].webContents.setZoomFactor(1.0);
    checks.push(`multi-zoom layout & send hit-test (${zoomResults.map(x => `${Math.round(x.zoom * 100)}%`).join('/')})`);

    // 5. Bounded teardown removes all roots & resets mount flag in both windows
    await injector.teardownAndStop({ perTargetTimeoutMs: 1500 });
    await delay(150);
    const rem0 = await rootCount(wins[0]);
    const rem1 = await rootCount(wins[1]);
    const m0 = await evalJs(wins[0], 'Boolean(window.__CODEX_PULSE_MOUNTED__)');
    const m1 = await evalJs(wins[1], 'Boolean(window.__CODEX_PULSE_MOUNTED__)');
    assert.equal(rem0, 0, 'win0 root must be removed on teardown');
    assert.equal(rem1, 0, 'win1 root must be removed on teardown');
    assert.equal(m0, false, 'win0 mount flag must reset on teardown');
    assert.equal(m1, false, 'win1 mount flag must reset on teardown');
    checks.push('bounded teardown clean unmount (0 roots)');

    for (const w of wins) {
      if (!w.isDestroyed()) w.destroy();
    }
    finish(errors.length ? 1 : 0);
  }

  main().catch(err => {
    errors.push(String(err?.stack || err).slice(0, 1000));
    finish(1);
  });
}

const cli = parseCliArgs(process.argv.slice(2));
if (process.versions.electron) {
  runElectronApp(cli);
} else {
  runNodeLauncher(cli);
}
