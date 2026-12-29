'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const { CodexDataEngine, saveExportFileAtomic, resolveSafeExportPath } = require('./codex-data.cjs');
const { CdpInjector, prepareDesktopLaunch, inspectCodexProcessState, detectCodexAppVersion, spawnDetachedVerified } = require('./cdp-injector.cjs');

const { version: DAEMON_VERSION, displayVersion: DISPLAY_VERSION, releaseId: RELEASE_ID } = require('../package.json');
const ROOT = path.resolve(__dirname, '..');
const DELIVERABLES = path.join(ROOT, '成品');
const INJECT_BUNDLE = path.join(DELIVERABLES, 'codex-pulse-inject.js');
const STATE_DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'CodexPulse');
const LOCK_FILE = path.join(STATE_DIR, 'daemon.json');
const PREFS_FILE = path.join(STATE_DIR, 'prefs.json');
const PREFS_BAK_FILE = path.join(STATE_DIR, 'prefs.bak.json');
const WALL_LIMIT = 21;
const WALL_DIR = path.join(STATE_DIR, 'wallpapers');
const MAX_HOST_WALL_BYTES = 12 * 1024 * 1024;

function parseHostPrefsRaw(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || raw.length > 96 * 1024) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.prefs !== 'object' || Array.isArray(parsed.prefs)) return null;
    return {
      version: String(parsed.version || DAEMON_VERSION),
      updatedAt: Number(parsed.updatedAt) || 0,
      prefs: parsed.prefs,
      bookmarks: (parsed.bookmarks && typeof parsed.bookmarks === 'object' && !Array.isArray(parsed.bookmarks)) ? parsed.bookmarks : null
    };
  } catch {
    return null;
  }
}

function readHostPrefs(stateDir = STATE_DIR) {
  const prefsFile = path.join(stateDir, 'prefs.json');
  const bakFile = path.join(stateDir, 'prefs.bak.json');
  return parseHostPrefsRaw(prefsFile) || parseHostPrefsRaw(bakFile);
}

function writeHostPrefsAtomic(cmd, stateDir = STATE_DIR) {
  try {
    if (!cmd || typeof cmd.prefs !== 'object' || Array.isArray(cmd.prefs)) return false;
    const prefsFile = path.join(stateDir, 'prefs.json');
    const bakFile = path.join(stateDir, 'prefs.bak.json');
    const existing = readHostPrefs(stateDir);
    const nextTs = Number(cmd.updatedAt) || Date.now();
    if (existing) {
      if (cmd.hydrated === false && !cmd.force) return false;
      if (!cmd.force && existing.updatedAt > 0 && nextTs > 0 && nextTs < existing.updatedAt) return false;
    }
    const payload = {
      version: DAEMON_VERSION,
      updatedAt: nextTs,
      prefs: cmd.prefs,
      bookmarks: (cmd.bookmarks && typeof cmd.bookmarks === 'object' && !Array.isArray(cmd.bookmarks)) ? cmd.bookmarks : undefined
    };
    const serialized = JSON.stringify(payload, null, 2);
    if (serialized.length > 64 * 1024) return false;
    fs.mkdirSync(stateDir, { recursive: true });
    if (parseHostPrefsRaw(prefsFile)) {
      try { fs.copyFileSync(prefsFile, bakFile); } catch {}
    }
    const tmp = `${prefsFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, serialized, 'utf8');
    fs.renameSync(tmp, prefsFile);
    return true;
  } catch {
    return false;
  }
}

function readWallIndex(wallDir = WALL_DIR) {
  try {
    const idxFile = path.join(wallDir, 'index.json');
    if (!fs.existsSync(idxFile)) return {};
    const parsed = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch {
    return {};
  }
}

function writeWallIndex(idx, wallDir = WALL_DIR) {
  fs.mkdirSync(wallDir, { recursive: true });
  const idxFile = path.join(wallDir, 'index.json');
  const tmp = `${idxFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(idx, null, 2), 'utf8');
  fs.renameSync(tmp, idxFile);
}

function listHostWallpaperMeta(wallDir = WALL_DIR) {
  const idx = readWallIndex(wallDir);
  const out = [];
  for (let s = 1; s <= WALL_LIMIT; s++) {
    const local = idx['local_' + s];
    const backup = idx['backup_' + s];
    const hasBackup = backup && fs.existsSync(path.join(wallDir, `slot_${s}.previous.bin`));
    const rec = local || idx[String(s)];
    const binFile = path.join(wallDir, `slot_${s}.bin`);
    if (rec && typeof rec === 'object' && (local || fs.existsSync(binFile))) {
      out.push({
        slot: s, localOnly: !!local, version: rec.version || '',
        ...(hasBackup ? { backupName: backup.name, backupVersion: backup.version } : {}),
        name: String(rec.name || `壁纸 ${s}`).slice(0, 64),
        mime: String(rec.mime || 'image/png').slice(0, 64),
        thumb: String(rec.thumb || '').slice(0, 65536),
        updatedAt: Number(rec.updatedAt) || 0,
        size: Number(rec.size) || 0
      });
    } else if (hasBackup) {
      out.push({ slot: s, backupOnly: true, backupName: backup.name, backupVersion: backup.version });
    }
  }
  return out;
}

// Separate the current version from the last restorable mirror. The old
// binary never becomes the current version just because a profile is empty.
function markLocalWallpaperSlot(cmd, wallDir = WALL_DIR) {
  const slot = Number(cmd?.slot);
  try {
    if (!Number.isInteger(slot) || slot < 1 || slot > WALL_LIMIT || !cmd.version) return { ok: false };
    const idx = readWallIndex(wallDir);
    const old = idx[slot];
    const bin = path.join(wallDir, `slot_${slot}.bin`);
    if (old && fs.existsSync(bin)) {
      const archive = path.join(wallDir, `slot_${slot}.previous.bin`);
      const tmp = `${archive}.${process.pid}.tmp`;
      // Normal writes replace the binary atomically. A link retains the
      // previous bytes without duplicating them on NTFS.
      try { fs.linkSync(bin, tmp); } catch (err) {
        if (err.code === 'EEXIST') throw err;
        fs.copyFileSync(bin, tmp, fs.constants.COPYFILE_EXCL);
      }
      fs.renameSync(tmp, archive);
      idx['backup_' + slot] = { ...old, version: old.version || `legacy-${slot}-${old.updatedAt || 0}` };
    }
    idx['local_' + slot] = {
      slot, version: String(cmd.version).slice(0, 80), updatedAt: Date.now(),
      size: Number(cmd.size) || 0, name: String(cmd.name || '').slice(0, 64),
      mime: String(cmd.mime || '').slice(0, 64)
    };
    delete idx[slot];
    writeWallIndex(idx, wallDir);
    return { ok: true, slot };
  } catch { return { ok: false, slot, reason: 'write-failed' }; }
}

function saveHostWallpaperSlot(cmd, wallDir = WALL_DIR) {
  try {
    const slot = Number(cmd?.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > WALL_LIMIT) return { ok: false, reason: 'invalid-slot' };
    const raw = String(cmd?.dataUrl || '');
    const m = raw.match(/^data:([^;]+);base64,(.+)$/s);
    if (!slot || !m) return { ok: false, reason: 'invalid-payload' };
    const buf = Buffer.from(m[2], 'base64');
    if (!buf.length || buf.length > MAX_HOST_WALL_BYTES) return { ok: false, reason: 'too-large' };
    const idx = readWallIndex(wallDir);
    if (cmd.onlyIfEmpty && (idx[slot] || idx['local_' + slot])) return { ok: false, reason: 'occupied' };
    fs.mkdirSync(wallDir, { recursive: true });
    const binFile = path.join(wallDir, `slot_${slot}.bin`);
    const tmp = `${binFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, binFile);
    delete idx['local_' + slot];
    idx[String(slot)] = {
      slot, version: String(cmd.version || '').slice(0, 80),
      name: String(cmd?.name || `壁纸 ${slot}`).slice(0, 64),
      mime: String(cmd?.mime || m[1] || 'image/png').slice(0, 64),
      thumb: String(cmd?.thumb || '').slice(0, 65536),
      updatedAt: Number(cmd?.updatedAt) || Date.now(),
      size: buf.length
    };
    writeWallIndex(idx, wallDir);
    return { ok: true, slot, size: buf.length };
  } catch {
    return { ok: false, reason: 'write-failed' };
  }
}

function loadHostWallpaperSlot(slotNum, wallDir = WALL_DIR, backupVersion = '') {
  try {
    const slot = Number(slotNum);
    if (!Number.isInteger(slot) || slot < 1 || slot > WALL_LIMIT) return { ok: false, reason: 'invalid-slot' };
    const idx = readWallIndex(wallDir);
    const rec = backupVersion ? idx['backup_' + slot] : idx[slot];
    if (!rec || (backupVersion ? rec.version !== backupVersion : idx['local_' + slot])) return { ok: false, slot };
    const binFile = path.join(wallDir, `slot_${slot}${backupVersion ? '.previous' : ''}.bin`);
    if (!fs.existsSync(binFile)) return { ok: false, slot };
    const buf = fs.readFileSync(binFile);
    if (!buf.length || buf.length > MAX_HOST_WALL_BYTES) return { ok: false, slot };
    const mime = String(rec.mime || 'image/png');
    return {
      ok: true,
      slot, version: rec.version || '',
      name: String(rec.name || `壁纸 ${slot}`).slice(0, 64),
      mime,
      thumb: String(rec.thumb || ''),
      updatedAt: Number(rec.updatedAt) || 0,
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`
    };
  } catch {
    return { ok: false, slot: Number(slotNum) || 1 };
  }
}

function deleteHostWallpaperSlot(slotNum, wallDir = WALL_DIR) {
  try {
    const slot = Number(slotNum);
    if (!Number.isInteger(slot) || slot < 1 || slot > WALL_LIMIT) return { ok: false, reason: 'invalid-slot' };
    const binFile = path.join(wallDir, `slot_${slot}.bin`);
    try { if (fs.existsSync(binFile)) fs.unlinkSync(binFile); } catch {}
    const idx = readWallIndex(wallDir);
    delete idx[String(slot)];
    delete idx['local_' + slot];
    writeWallIndex(idx, wallDir);
    return { ok: true, slot };
  } catch {
    return { ok: false };
  }
}

function parseArgs(argv) {
  const opts = { dumpOnce: false, withQuota: false, attachOnly: false, silent: false, openModal: false, targetPort: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dump-once') opts.dumpOnce = true;
    else if (arg === '--with-quota') opts.withQuota = true;
    else if (arg === '--attach-only') opts.attachOnly = true;
    else if (arg === '--silent') opts.silent = true;
    else if (arg === '--open') opts.openModal = true;
    else if (arg === '--target-port' && argv[i + 1]) opts.targetPort = Number(argv[++i]);
  }
  return opts;
}

function httpRequestLocal(port, method, reqPath, timeoutMs = 1200) {
  return new Promise(resolve => {
    const req = http.request({ hostname: '127.0.0.1', port, path: reqPath, method, timeout: timeoutMs }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', c => { body += c; });
      res.on('end', () => {
        try { resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, data: JSON.parse(body) }); }
        catch { resolve({ ok: false, data: null }); }
      });
    });
    req.on('error', () => resolve({ ok: false, data: null }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, data: null }); });
    req.end();
  });
}

async function isVerifiedDaemonPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (!err || err.code !== 'EPERM') return false;
  }
  if (process.platform !== 'win32') return true;
  try {
    const { execFile } = require('node:child_process');
    const { promisify } = require('node:util');
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const cmd = `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" -ErrorAction SilentlyContinue; if ($p -and $p.Name -like 'node*' -and ([string]$p.CommandLine) -like '*pulse-daemon.cjs*') { 'ALIVE' }`;
    const { stdout } = await promisify(execFile)(psExe, ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true, timeout: 1500, maxBuffer: 4096 });
    return String(stdout || '').trim() === 'ALIVE';
  } catch {
    return true;
  }
}

// Legacy packages can share this semantic version. Only trust a live status
// response for the release ID, never a previously written lock file alone.
function isCurrentDaemon(status) {
  return Boolean(RELEASE_ID) && status?.version === DAEMON_VERSION && status.releaseId === RELEASE_ID;
}

async function checkExistingDaemon({ lockPath = LOCK_FILE, httpProbe = httpRequestLocal, pidProbe = isVerifiedDaemonPidAlive } = {}) {
  try {
    if (!fs.existsSync(lockPath)) return null;
    const info = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (!info || !Number.isInteger(info.controlPort)) return null;
    const readStatus = async timeout => {
      const probe = await httpProbe(info.controlPort, 'GET', '/status', timeout);
      const status = probe?.data;
      if (!probe?.ok || !status?.ok || !Number.isInteger(info.pid) || status.pid !== info.pid) return null;
      return { ...info, version: status.version, releaseId: status.releaseId, responsive: true, alive: true };
    };
    const current = await readStatus(1200);
    if (current) return current;
    if (Number.isInteger(info.pid) && await pidProbe(info.pid)) {
      const retry = await readStatus(1500);
      if (retry) return retry;
      return { ...info, responsive: false, alive: true };
    }
  } catch {}
  return null;
}

function writeLock(controlPort) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(LOCK_FILE, JSON.stringify({
      pid: process.pid,
      controlPort,
      version: DAEMON_VERSION,
      releaseId: RELEASE_ID,
      startedAt: Date.now()
    }, null, 2), 'utf8');
  } catch {}
}

function removeLock() {
  try {
    if (!fs.existsSync(LOCK_FILE)) return;
    const cur = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8'));
    if (cur?.pid === process.pid) fs.unlinkSync(LOCK_FILE);
  } catch {}
}

async function runDumpOnce(withQuota) {
  const engine = new CodexDataEngine();
  await engine.start({ watch: false, fetchQuota: false });
  if (withQuota) await engine.refreshQuota();
  const snap = engine.snapshot();
  engine.stop();
  console.log(JSON.stringify(snap, null, 2));
}

function bundleNeedsBuild() {
  const srcDir = path.join(ROOT, 'src');
  if (!fs.existsSync(path.join(ROOT, 'build.cjs')) || !fs.existsSync(srcDir)) return false;
  if (!fs.existsSync(INJECT_BUNDLE)) return true;
  try {
    const outMtime = fs.statSync(INJECT_BUNDLE).mtimeMs;
    if (['build.cjs', 'package.json'].some(name => fs.statSync(path.join(ROOT, name)).mtimeMs > outMtime)) return true;
    for (const name of fs.readdirSync(srcDir)) {
      if (!name.endsWith('.js')) continue;
      if (fs.statSync(path.join(srcDir, name)).mtimeMs > outMtime) return true;
    }
  } catch {}
  return false;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.dumpOnce) {
    await runDumpOnce(opts.withQuota);
    return;
  }

  const log = (...args) => { if (!opts.silent) console.log(...args); };

  // Single-instance guard with graceful cross-version takeover & live-process protection
  const existing = await checkExistingDaemon();
  if (existing) {
    if (!existing.responsive && existing.alive) {
      log(`[Codex Pulse ${DISPLAY_VERSION}] 后台守护进程仍在运行但响应较慢 (PID ${existing.pid})，跳过重复拉起以避免双实例并行。`);
      return;
    }
    if (isCurrentDaemon(existing)) {
      log(`[Codex Pulse ${DISPLAY_VERSION}] 后台守护进程已在运行 (PID ${existing.pid} · 控制端口 ${existing.controlPort})，自动唤醒挂载。`);
      await httpRequestLocal(existing.controlPort, 'POST', opts.openModal ? '/action?cmd=open' : '/action?cmd=reattach', 1500);
      return;
    }
    log(`[Codex Pulse ${DISPLAY_VERSION}] 检测到旧版守护进程 (PID ${existing.pid})，正在平滑接管...`);
    await httpRequestLocal(existing.controlPort, 'POST', '/action?cmd=exit', 1200);
    for (let i = 0; i < 12; i++) {
      await new Promise(r => setTimeout(r, 150));
      const still = await httpRequestLocal(existing.controlPort, 'GET', '/status', 400);
      if (!still.ok && !(await isVerifiedDaemonPidAlive(existing.pid))) break;
    }
    if (await isVerifiedDaemonPidAlive(existing.pid)) {
      log(`[Codex Pulse ${DISPLAY_VERSION}] 旧守护进程 (PID ${existing.pid}) 仍未退出，暂不重复启动。`);
      return;
    }
  }

  log(`[Codex Pulse ${DISPLAY_VERSION}] 插件后台守护已就绪（先秒开官方 Codex，后台渐进挂载零卡顿）...`);
  if (bundleNeedsBuild()) {
    // Importing build.cjs only exposes its API. Run its CLI so the size check and write actually happen.
    execFileSync(process.execPath, [path.join(ROOT, 'build.cjs')], {
      cwd: ROOT, windowsHide: true, env: { ...process.env, PULSE_BUNDLE_OUT: INJECT_BUNDLE }
    });
  } else if (!fs.existsSync(INJECT_BUNDLE)) {
    throw new Error('缺少 成品/codex-pulse-inject.js，请先运行 node build.cjs');
  }
  let bundleMtimeMs = 0;
  try { bundleMtimeMs = fs.statSync(INJECT_BUNDLE).mtimeMs; } catch {}
  const injectScript = fs.readFileSync(INJECT_BUNDLE, 'utf8');
  let bundleBytes = Buffer.byteLength(injectScript, 'utf8');
  let codexAppVersion = 'unknown';
  void detectCodexAppVersion().then(v => { if (v) codexAppVersion = v; });

  const engine = new CodexDataEngine();
  const bootPrefs = readHostPrefs()?.prefs || null;
  if (bootPrefs?.scope === 'all' || bootPrefs?.scope === 'current') engine.scope = bootPrefs.scope;
  if (typeof bootPrefs?.passiveQuotaOnly === 'boolean') engine.setPassiveQuotaOnly(bootPrefs.passiveQuotaOnly);
  if (typeof bootPrefs?.communityForecast === 'boolean') engine.setCommunityForecastEnabled(bootPrefs.communityForecast);
  const injector = new CdpInjector({
    injectScript,
    targetPort: opts.targetPort
  });
  const stopVisibility = process.platform === 'win32'
    ? require('./window-visibility.cjs').trackVisibility(injector) : null;

  function reloadBundleIfChanged() {
    try {
      if (!fs.existsSync(INJECT_BUNDLE)) return false;
      const mtime = fs.statSync(INJECT_BUNDLE).mtimeMs;
      if (mtime <= bundleMtimeMs) return false;
      const fresh = fs.readFileSync(INJECT_BUNDLE, 'utf8');
      if (fresh && fresh.length > 1024) {
        bundleMtimeMs = mtime;
        bundleBytes = Buffer.byteLength(fresh, 'utf8');
        injector.setInjectScript(fresh);
        if (typeof resetCircuitBreaker === 'function') resetCircuitBreaker();
        log(`[Codex Pulse ${DISPLAY_VERSION}] 检测到注入包已更新，自动热重载最新构建。`);
        return true;
      }
    } catch {}
    return false;
  }

  const pendingAlerts = [];
  function pushAlert(raw) {
    if (!raw || typeof raw !== 'object') return;
    const title = String(raw.title || 'Codex Pulse').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
    const body = String(raw.body || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 220);
    if (!body) return;
    const level = raw.level === 'warning' ? 'warning' : 'info';
    const now = Date.now();
    while (pendingAlerts.length >= 6) pendingAlerts.shift();
    pendingAlerts.push({ id: `${now}_${Math.random().toString(36).slice(2, 6)}`, level, title, body, at: now });
  }
  function peekAlerts() {
    const cutoff = Date.now() - 60000;
    const fresh = pendingAlerts.filter(a => a.at >= cutoff);
    pendingAlerts.length = 0;
    for (const a of fresh) pendingAlerts.push(a);
    return fresh.map(a => ({ ...a }));
  }
  function ackAlerts(ids) {
    if (!Array.isArray(ids) || !ids.length) return 0;
    const set = new Set(ids.map(x => String(x || '').trim()).filter(Boolean));
    if (!set.size) return 0;
    let removed = 0;
    for (let i = pendingAlerts.length - 1; i >= 0; i--) {
      if (set.has(pendingAlerts[i].id)) {
        pendingAlerts.splice(i, 1);
        removed += 1;
      }
    }
    return removed;
  }

  let attachedInfo = null;
  let codexRunning = false;
  let codexHasDebugFlag = false;
  let noPortSinceMs = 0;
  let lastProcessProbeMs = 0;
  let fastPollUntil = Date.now() + 20000;
  let consecutiveInjectFails = 0;
  let circuitOpen = false;
  let circuitReason = '';
  let circuitUntilMs = 0;
  const CIRCUIT_MAX_FAILS = 3;

  function resetCircuitBreaker() {
    consecutiveInjectFails = 0;
    circuitOpen = false;
    circuitReason = '';
    circuitUntilMs = 0;
  }

  function isCircuitActive() {
    if (!circuitOpen) return false;
    if (circuitUntilMs > 0 && Date.now() >= circuitUntilMs) {
      resetCircuitBreaker();
      return false;
    }
    return true;
  }

  function recordInjectResult(r) {
    if (r?.ok) {
      resetCircuitBreaker();
      return;
    }
    // Only trip breaker on real script exception (not transient navigation/mount-probe failure), and cool down instead of permanent disable
    if (r?.reason === 'inject-exception') {
      consecutiveInjectFails += 1;
      circuitReason = r.detail || r.reason;
      if (consecutiveInjectFails >= CIRCUIT_MAX_FAILS && !circuitOpen) {
        circuitOpen = true;
        circuitUntilMs = Date.now() + 15000;
        log(`[Codex Pulse ${DISPLAY_VERSION}] 连续 ${consecutiveInjectFails} 次宿主注入异常 (${circuitReason})，暂停重试 15s 后自动恢复。`);
        pushAlert({
          level: 'warning',
          title: 'Codex Pulse 暂停注入重试',
          body: '检测到宿主页面连续 3 次注入异常，已暂停后台重试并在冷却后自动恢复，也可在托盘点击「重新挂载」。'
        });
      }
    }
  }

  async function refreshHostState(force = false) {
    if (injector.session && !injector.session.closed) {
      codexRunning = true;
      codexHasDebugFlag = true;
      noPortSinceMs = 0;
      return;
    }
    const now = Date.now();
    const minInterval = now < fastPollUntil ? 900 : 2500;
    if (!force && now - lastProcessProbeMs < minInterval) return;
    lastProcessProbeMs = now;
    const ps = await inspectCodexProcessState({ reuseRecent: true });
    codexRunning = ps.running;
    codexHasDebugFlag = ps.hasDebugFlag;
    if (codexRunning && codexHasDebugFlag) {
      noPortSinceMs = 0;
      fastPollUntil = Math.max(fastPollUntil, now + 15000);
    } else if (codexRunning) {
      if (!noPortSinceMs) noPortSinceMs = now;
    } else {
      noPortSinceMs = 0;
    }
  }

  function getHostStatusFields() {
    const attachedCount = injector.attachedCount;
    const attached = attachedCount > 0;
    const cbActive = isCircuitActive();
    const needsRelaunch = !attached && !cbActive && codexRunning && !codexHasDebugFlag && noPortSinceMs > 0 && (Date.now() - noPortSinceMs >= 5000);
    const state = attached ? 'attached' : (cbActive ? 'compat-halted' : (needsRelaunch ? 'no-debug-port' : 'waiting'));
    return { attached, attachedCount, codexRunning, codexHasDebugFlag, needsRelaunch, circuitOpen: cbActive, circuitReason, state };
  }

  const updates = require('./pulse-update.cjs').createUpdates(STATE_DIR, () => injector.pushSnapshot(buildTargetSnap, true));
  function enrichSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return snap;
    const pri = injector.primaryInfo || attachedInfo;
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    return {
      ...snap,
      host: {
        codexVersion: codexAppVersion || 'unknown',
        daemonVersion: DAEMON_VERSION,
        updates: updates.snapshot(),
        port: pri?.port || null,
        attachedCount: injector.attachedCount,
        bundleBytes,
        sys: {
          memTotalGb: Number((totalMem / 1073741824).toFixed(1)),
          memUsedGb: Number((usedMem / 1073741824).toFixed(1)),
          memUsedPct: totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0,
          cpuCores: os.cpus()?.length || 0
        }
      }
    };
  }

  // A pin is a second statistics readout, never the source of foreground actions.
  const buildTargetSnap = tid => {
    const ctx = injector.getTargetQueryContext(tid);
    const view = injector.getTargetVisibleContext(tid);
    const snap = enrichSnapshot(engine.snapshot(view));
    snap.uiSelection = view?.isNewChat ? 'new:' + (view.project || '') : view?.threadId || '';
    if (ctx?.lockedThreadId) {
      const pinned = engine.snapshot(ctx).session;
      const { title, totalTokens, costUsd, contextPercent, sessionCacheRate, speed } = pinned;
      snap.fixedStats = { threadId:ctx.lockedThreadId, title, totalTokens, costUsd, contextPercent, sessionCacheRate, speed };
    } else snap.fixedStats = null;
    return snap;
  };
  injector.setSnapshotBuilder(buildTargetSnap);
  engine.on('update', () => injector.pushSnapshot(buildTargetSnap));
  injector.on('command', (cmd, targetId) => {
    const originSession = targetId ? injector.sessions.get(targetId)?.session : null;
    const isSameWindowSession = () => Boolean(!targetId || (originSession && injector.sessions.get(targetId)?.session === originSession && !originSession.closed));
    if (cmd?.type === 'pulseUpdate' && originSession && isSameWindowSession()) {
      void updates.command(cmd.action);
    } else if (cmd?.type === 'refreshQuota') {
      void engine.refreshQuota();
      if (engine.communityForecastEnabled) void engine.refreshTiboReset();
    } else if (cmd?.type === 'refreshTibo') {
      if (engine.communityForecastEnabled) void engine.refreshTiboReset();
    } else if (cmd?.type === 'setCommunityForecast') {
      engine.setCommunityForecastEnabled(Boolean(cmd.enabled));
    } else if (cmd?.type === 'setPassiveQuota') engine.setPassiveQuotaOnly(Boolean(cmd.enabled));
    else if (cmd?.type === 'setScope' && cmd.scope) {
      engine.setScope(cmd.scope);
      injector.pushSnapshot(buildTargetSnap, true);
    } else if (cmd?.type === 'setUiThread') {
      injector.setTargetUiThread(targetId, { threadId: cmd.threadId || null, isNewChat: Boolean(cmd.isNewChat), title: cmd.title || '', project: cmd.project }, { releaseLock: false });
      const entry = injector.sessions.get(targetId);
      const snap = buildTargetSnap(targetId);
      injector.pushSnapshotTo(targetId, snap, Boolean(entry?.drawerOpen));
    } else if (cmd?.type === 'setSideThread') {
      if (injector.setTargetSideThread(targetId, cmd.threadId || null)) {
        const snap = buildTargetSnap(targetId);
        injector.pushSnapshotTo(targetId, snap, false);
      }
      if (cmd.threadId && !engine.hasParserForThread(cmd.threadId)) void engine.scan(false);
    } else if (cmd?.type === 'lockSession') {
      injector.setTargetLockedThread(targetId, cmd.threadId || null);
      const snap = buildTargetSnap(targetId);
      injector.pushSnapshotTo(targetId, snap, true);
    } else if (cmd?.type === 'setDrawerOpen') injector.setTargetDrawerOpen(targetId, Boolean(cmd.open));
    else if (cmd?.type === 'notify') pushAlert(cmd);
    else if (cmd?.type === 'savePrefs') {
      if (writeHostPrefsAtomic(cmd) && injector.attachedCount > 1) {
        const saved = readHostPrefs();
        if (saved) injector.broadcastEvent({ type: 'hostPrefs', data: saved }, targetId);
      }
    } else if (cmd?.type === 'getGitDiff') {
      const ctx = injector.getTargetVisibleContext(targetId);
      const reqTid = ctx?.lockedThreadId || ctx?.threadId || '';
      void Promise.resolve(engine.getActiveGitDiff(ctx)).then(res => {
        if (!isSameWindowSession()) return;
        injector.pushEventTo(targetId, { type: 'gitDiff', reqId: cmd.reqId || '', threadId: reqTid, ...res });
      }).catch(() => {
        if (!isSameWindowSession()) return;
        injector.pushEventTo(targetId, { type: 'gitDiff', reqId: cmd.reqId || '', threadId: reqTid, ok: false, cwd: '', files: [], totalAdd: 0, totalDel: 0, branch: '' });
      });
    } else if (cmd?.type === 'getFileDiff') {
      const ctx = injector.getTargetVisibleContext(targetId);
      const reqTid = ctx?.lockedThreadId || ctx?.threadId || '';
      const fn = typeof engine.getActiveFileDiff === 'function'
        ? engine.getActiveFileDiff(cmd.path || '', ctx)
        : Promise.resolve({ ok: false, cwd: '', path: String(cmd.path || ''), error: 'not-supported' });
      void fn.then(res => {
        if (!isSameWindowSession()) return;
        injector.pushEventTo(targetId, { type: 'fileDiff', reqId: cmd.reqId || '', threadId: reqTid, ...res });
      }).catch(() => {
        if (!isSameWindowSession()) return;
        injector.pushEventTo(targetId, { type: 'fileDiff', reqId: cmd.reqId || '', threadId: reqTid, ok: false, cwd: '', path: String(cmd.path || ''), error: 'read-failed' });
      });
    } else if (cmd?.type === 'saveExportFile') {
      const res = saveExportFileAtomic(cmd);
      injector.pushEventTo(targetId, { type: 'exportSaved', reqId: cmd.reqId || '', ...res });
    } else if (cmd?.type === 'revealExportFile') {
      const safePath = resolveSafeExportPath(cmd.path || '');
      if (safePath) {
        void spawnDetachedVerified('explorer.exe', [`/select,${safePath}`], { windowsHide: false, settleMs: 60, timeoutMs: 2500 });
      }
    } else if (cmd?.type === 'searchSessions') {
      void engine.searchSessions(cmd.query || '', cmd.opts || {}).then(res => {
        if (!isSameWindowSession()) return;
        injector.pushEventTo(targetId, { type: 'searchResult', reqId: cmd.reqId || '', ...res });
      }).catch(() => {
        if (!isSameWindowSession()) return;
        injector.pushEventTo(targetId, { type: 'searchResult', reqId: cmd.reqId || '', query: cmd.query || '', items: [], scannedCount: 0, elapsedMs: 0 });
      });
    } else if (cmd?.type === 'triggerShortcut' && cmd.action) {
      void injector.dispatchShortcutTo(targetId, String(cmd.action), typeof cmd.reqId === 'string' ? cmd.reqId : '');
    } else if (['saveWallpaperSlot', 'markLocalWallpaperSlot', 'deleteWallpaperSlot'].includes(cmd?.type)) {
      const r = cmd.type === 'markLocalWallpaperSlot' ? markLocalWallpaperSlot(cmd)
        : cmd.type === 'deleteWallpaperSlot' ? deleteHostWallpaperSlot(cmd.slot) : saveHostWallpaperSlot(cmd);
      if (r.ok) {
        const meta = { type: 'hostWallpapersMeta', slots: listHostWallpaperMeta() };
        injector.pushEventTo(targetId, meta);
        if (injector.attachedCount > 1) injector.broadcastEvent(meta, targetId);
      } else {
        injector.pushEventTo(targetId, { type: 'wallSyncFailed', slot: cmd.slot });
      }
    } else if (cmd?.type === 'loadWallpaperSlot') {
      const backupVersion = String(cmd.backupVersion || '');
      const res = loadHostWallpaperSlot(cmd.slot, WALL_DIR, backupVersion);
      injector.pushEventTo(targetId, { type: 'hostWallpaperSlot', ...res, backupVersion, reqId: cmd.reqId });
    }
  });
  const hydrateTargetPrefs = targetId => {
    const saved = readHostPrefs();
    injector.pushEventTo(targetId, { type: 'hostPrefs', data: saved || { empty: true, updatedAt: 0 } });
    const wMeta = listHostWallpaperMeta();
    injector.pushEventTo(targetId, { type: 'hostWallpapersMeta', slots: wMeta });
  };
  injector.on('page-reloaded', info => {
    if (info?.targetId) hydrateTargetPrefs(info.targetId);
  });
  injector.on('attached', info => {
    resetCircuitBreaker();
    attachedInfo = info;
    codexRunning = true;
    noPortSinceMs = 0;
    log(`[Codex Pulse ${DISPLAY_VERSION}] 已挂载官方 Codex 页面 (${info.title || info.url}) · 端口 127.0.0.1:${info.port} · 共 ${info.attachedCount || 1} 窗`);
    void detectCodexAppVersion(true).then(v => {
      if (v && v !== codexAppVersion) {
        codexAppVersion = v;
        injector.pushSnapshot(buildTargetSnap, true);
      }
    });
    hydrateTargetPrefs(info.targetId);
    const entry = info.targetId ? injector.sessions.get(info.targetId) : null;
    const snap = buildTargetSnap(info.targetId);
    if (info.targetId) injector.pushSnapshotTo(info.targetId, snap, Boolean(entry?.drawerOpen));
    else injector.pushSnapshot(buildTargetSnap, true);
  });
  injector.on('disconnected', () => {
    attachedInfo = null;
    noPortSinceMs = 0;
    fastPollUntil = Date.now() + 12000;
  });

  // Loopback-only HTTP control server for System Tray & single-instance focus
  // Initialize shutdown & signal handlers BEFORE opening controlServer so early /action?cmd=exit never hits undefined shutdown.
  let attaching = false;
  let pollTimer = null;
  let shuttingDown = false;
  let shutdownPromise = null;
  let controlServer = null;
  const shutdown = ({ exitProcess = true } = {}) => {
    if (shutdownPromise) return shutdownPromise;
    shuttingDown = true;
    stopVisibility?.();
    clearTimeout(pollTimer);
    pollTimer = null;
    try { engine.stop(); } catch {}
    shutdownPromise = (async () => {
      try {
        await Promise.race([
          injector.teardownAndStop({ perTargetTimeoutMs: 1200 }),
          new Promise(r => setTimeout(r, 2500))
        ]);
      } catch {
        try { injector.stop(); } catch {}
      }
      try { controlServer?.close(); } catch {}
      removeLock();
      if (exitProcess) process.exit(0);
    })();
    return shutdownPromise;
  };
  const onSignal = () => { void shutdown({ exitProcess: true }); };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  process.on('exit', () => {
    if (!shuttingDown) {
      try { injector.stop(); } catch {}
      try { engine.stop(); } catch {}
    }
    removeLock();
  });

  controlServer = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (url.pathname === '/ready') {
      res.end(JSON.stringify({ ok: !shuttingDown, version: DAEMON_VERSION, releaseId: RELEASE_ID }));
      return;
    }
    if (url.pathname === '/status') {
      await refreshHostState(false);
      const priId = injector.primaryInfo?.targetId || null;
      const snap = engine.snapshot(priId ? injector.getTargetVisibleContext(priId) : null);
      const wins = Array.isArray(snap.quota?.windows) ? snap.quota.windows : [];
      const q0 = wins[0] || null;
      const w5 = wins.find(w => w.minutes && w.minutes <= 360) || null;
      const ww = wins.find(w => w.minutes && w.minutes > 360) || null;
      const resetWin = q0 || w5 || ww;
      const resetCd = resetWin?.resetPrediction?.countdown || '';
      const resetTag = resetWin?.shortTag || (resetWin === w5 ? '5h' : '周');
      const quotaResetLabel = resetCd ? (resetCd.startsWith('即将') ? `${resetTag} · ${resetCd}` : `${resetTag} · ${resetCd} 后重置`) : '';
      const host = getHostStatusFields();
      const savedPrefs = readHostPrefs()?.prefs || null;
      const validCur = ['usd', 'cny', 'eur', 'jpy'].includes(savedPrefs?.currency) ? savedPrefs.currency : 'usd';
      const pri = injector.primaryInfo || attachedInfo;
      res.end(JSON.stringify({
        ok: true,
        version: DAEMON_VERSION,
        displayVersion: DISPLAY_VERSION,
        releaseId: RELEASE_ID,
        pid: process.pid,
        attached: host.attached,
        attachedCount: host.attachedCount,
        codexRunning: host.codexRunning,
        codexHasDebugFlag: host.codexHasDebugFlag,
        needsRelaunch: host.needsRelaunch,
        circuitOpen: host.circuitOpen,
        circuitReason: host.circuitReason,
        state: host.state,
        codexPort: pri?.port || null,
        codexVersion: codexAppVersion || 'unknown',
        bundleBytes,
        title: pri?.title || '',
        todayTokens: snap.today?.total || 0,
        todayCostUsd: snap.today?.costUsd || 0,
        todayRequests: snap.today?.requests || 0,
        sessionTokens: snap.session?.totalTokens || 0,
        sessionCostUsd: snap.session?.costUsd || 0,
        subagentCount: snap.subagents?.totalCount || 0,
        subagentRunning: (snap.subagents?.runningCount || 0) + (snap.subagents?.waitingCount || 0),
        currency: validCur,
        speed: snap.session?.speed || 0,
        quotaLabel: snap.quotaError
          ? (snap.quotaError === 'denied' ? '额度查询被系统拒绝' : '额度刷新失败') + (q0 ? (snap.quotaError === 'denied' && snap.quota?.source === 'session' ? '，显示会话记录' : '，显示上次数据') : '')
          : q0 ? `${q0.label} 剩余 ${q0.remainingPercent}%` : '配额同步中',
        quotaResetLabel,
        quotaPercent: q0 && Number.isFinite(Number(q0.remainingPercent)) ? Number(q0.remainingPercent) : null,
        quotaWindowLabel: q0 ? String(q0.label || '配额') : '配额',
        quotaWindows: wins.slice(0, 2).map(w => ({
          label: String(w.label || ''),
          remainingPercent: Number.isFinite(Number(w.remainingPercent)) ? Number(w.remainingPercent) : null,
          countdown: w.resetPrediction?.countdown ? String(w.resetPrediction.countdown) : ''
        })),
        theme: savedPrefs?.theme ? String(savedPrefs.theme) : 'midnight',
        accent: savedPrefs?.accent ? String(savedPrefs.accent) : 'auto',
        focusMode: Boolean(savedPrefs?.focusMode),
        alerts: peekAlerts()
      }));
      return;
    }
    if (url.pathname === '/action' && req.method === 'POST') {
      const cmd = url.searchParams.get('cmd') || '';
      if (cmd === 'ackAlerts') {
        const ids = String(url.searchParams.get('ids') || '').split(',').filter(Boolean);
        const removed = ackAlerts(ids);
        res.end(JSON.stringify({ ok: true, cmd, removed, remaining: pendingAlerts.length }));
        return;
      }
      if (cmd === 'open') {
        const opened = await injector.evalSafe('window.__codexPulseApi?.openModal?.("overview")');
        await refreshHostState(true);
        const host = getHostStatusFields();
        res.end(JSON.stringify({ ok: opened, cmd, ...host }));
        return;
      } else if (cmd === 'togglePets') {
        const ok = await injector.evalSafe('window.__codexPulseApi?.toggleCompanions?.()');
        res.end(JSON.stringify({ ok, cmd }));
        return;
      } else if (cmd === 'toggleBar') {
        const ok = await injector.evalSafe('window.__codexPulseApi?.toggleBarMode?.()');
        res.end(JSON.stringify({ ok, cmd }));
        return;
      } else if (cmd === 'toggleFocus') {
        const ok = await injector.evalSafe('window.__codexPulseApi?.toggleFocusMode?.()');
        res.end(JSON.stringify({ ok, cmd }));
        return;
      } else if (cmd === 'refreshQuota') {
        void engine.refreshQuota();
      } else if (cmd === 'prepareLaunch') {
        prepareDesktopLaunch();
        fastPollUntil = Date.now() + 25000;
        noPortSinceMs = 0;
        if (!shuttingDown && !attaching && !injector.attachedCount) schedulePoll();
        res.end(JSON.stringify({ ok: !shuttingDown, cmd }));
        return;
      } else if (cmd === 'fastPoll') {
        if (shuttingDown) { res.end(JSON.stringify({ ok: false, exiting: true })); return; }
        fastPollUntil = Date.now() + 25000;
        noPortSinceMs = 0;
        if (!(injector.session && !injector.session.closed)) {
          try { await injector.attachOnce(); } catch {}
        }
        if (shuttingDown) { res.end(JSON.stringify({ ok: false, exiting: true })); return; }
        await refreshHostState(true);
        res.end(JSON.stringify({ ok: true, cmd, ...getHostStatusFields() }));
        return;
      } else if (cmd === 'reattach' || cmd === 'launch') {
        if (shuttingDown) { res.end(JSON.stringify({ ok: false, exiting: true })); return; }
        resetCircuitBreaker();
        fastPollUntil = Date.now() + 25000;
        const reloaded = reloadBundleIfChanged();
        const r = await injector.reattach();
        if (shuttingDown) { res.end(JSON.stringify({ ok: false, exiting: true })); return; }
        recordInjectResult(r);
        if (r.ok) {
          res.end(JSON.stringify({ ok: true, cmd, action: 'attached', reloaded, ...getHostStatusFields() }));
          return;
        }
        if (!opts.targetPort && !shuttingDown) {
          const launch = await injector.launchOfficialCodexWithDebugPort();
          if (shuttingDown) { res.end(JSON.stringify({ ok: false, exiting: true })); return; }
          if (launch.launched) {
            codexRunning = true;
            noPortSinceMs = Date.now();
            res.end(JSON.stringify({ ok: true, cmd, action: 'launched', ...getHostStatusFields() }));
            return;
          }
          if (launch.reason === 'already-running-with-debug-port') {
            codexRunning = true;
            codexHasDebugFlag = true;
            noPortSinceMs = 0;
            fastPollUntil = Date.now() + 25000;
            res.end(JSON.stringify({ ok: true, cmd, action: 'waiting-debug-port', ...getHostStatusFields() }));
            return;
          }
          if (launch.reason === 'already-running-without-debug-port') {
            codexRunning = true;
            codexHasDebugFlag = false;
            if (!noPortSinceMs) noPortSinceMs = Date.now();
            res.end(JSON.stringify({ ok: false, cmd, reason: launch.reason, ...getHostStatusFields() }));
            return;
          }
          res.end(JSON.stringify({ ok: false, cmd, reason: launch.reason || 'launch-failed', ...getHostStatusFields() }));
          return;
        }
      } else if (cmd === 'exit') {
        await shutdown({ exitProcess: false });
        res.end(JSON.stringify({ ok: true, exiting: true }));
        setTimeout(() => process.exit(0), 40);
        return;
      }
      res.end(JSON.stringify({ ok: true, cmd, ...getHostStatusFields() }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ ok: false }));
  });

  await new Promise(resolve => controlServer.listen(0, '127.0.0.1', resolve));
  const controlPort = controlServer.address().port;
  writeLock(controlPort);

  // 1. Attach or launch official Codex IMMEDIATELY (do NOT block on 78-session disk scan!)
  const attached = await injector.attachOnce();
  if (shuttingDown) return;
  recordInjectResult(attached);
  if (!attached.ok) {
    if (!opts.attachOnly && !opts.targetPort) {
      if (shuttingDown) return;
      const launch = await injector.launchOfficialCodexWithDebugPort();
      if (shuttingDown) return;
      if (launch.launched) {
        codexRunning = true;
        noPortSinceMs = Date.now();
        log(`[Codex Pulse ${DISPLAY_VERSION}] 已第一时间拉起官方 Codex 桌面端，等待窗口出现后自动注入插件...`);
      } else if (launch.reason === 'already-running-with-debug-port') {
        codexRunning = true;
        codexHasDebugFlag = true;
        noPortSinceMs = 0;
        fastPollUntil = Date.now() + 25000;
        log(`[Codex Pulse ${DISPLAY_VERSION}] 检测到官方 Codex 已带调试端口启动，正在加速挂载插件...`);
      } else if (launch.reason === 'already-running-without-debug-port') {
        codexRunning = true;
        codexHasDebugFlag = false;
        noPortSinceMs = Date.now();
        log(`[Codex Pulse ${DISPLAY_VERSION}] 检测到官方 Codex 已在无调试端口状态下运行。可通过托盘「平滑重启并挂载」一键生效。`);
      } else {
        log(`[Codex Pulse ${DISPLAY_VERSION}] 未找到官方 Codex 安装入口，正在后台静默等待挂载...`);
      }
    } else {
      await refreshHostState(true);
      if (shuttingDown) return;
    }
  }

  if (shuttingDown) return;
  // 2. Start fast two-phase progressive telemetry scan asynchronously (never blocks Codex launch or UI attach!)
  void engine.start({ watch: true, fetchQuota: true, progressive: true });

  // 3. Fast initial attach polling (220ms while booting/relaunching), then calm background watch (including multi-window discovery)
  function schedulePoll() {
    if (shuttingDown) return;
    clearTimeout(pollTimer);
    const fast = injector.attachedCount === 0 && !isCircuitActive() && (Date.now() < fastPollUntil);
    pollTimer = setTimeout(async () => {
      if (shuttingDown) return;
      if (!attaching) {
        attaching = true;
        try {
          if (injector.attachedCount === 0) {
            const reloaded = reloadBundleIfChanged();
            if (!shuttingDown && (!isCircuitActive() || reloaded)) {
              const r = await injector.attachOnce();
              if (!shuttingDown) {
                recordInjectResult(r);
                if (!r.ok) await refreshHostState(false);
              }
            }
          } else if (!shuttingDown) {
            await injector.attachAllNewTargets();
          }
        } catch {}
        attaching = false;
      }
      if (!shuttingDown) schedulePoll();
    }, fast ? 220 : (injector.attachedCount === 0 ? 1500 : 2500));
  };
  schedulePoll();
  updates.start();
}

if (require.main === module) {
  main().catch(err => {
    removeLock();
    console.error('[Codex Pulse]', err);
    process.exitCode = 1;
  });
}

module.exports = {
  checkExistingDaemon,
  isCurrentDaemon,
  isVerifiedDaemonPidAlive,
  readHostPrefs,
  writeHostPrefsAtomic,
  listHostWallpaperMeta,
  markLocalWallpaperSlot,
  saveHostWallpaperSlot,
  loadHostWallpaperSlot,
  deleteHostWallpaperSlot
};
