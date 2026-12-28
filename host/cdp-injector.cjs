'use strict';

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { EventEmitter } = require('node:events');

function httpGetJson(url, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', c => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
  });
}

function collectWebSubdirPortFiles(webDir) {
  const out = [];
  try {
    if (!fs.existsSync(webDir)) return out;
    for (const entry of fs.readdirSync(webDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(webDir, entry.name, 'DevToolsActivePort');
      try {
        const st = fs.statSync(candidate);
        if (st.isFile()) out.push({ file: candidate, mtimeMs: st.mtimeMs });
      } catch {}
    }
  } catch {}
  return out;
}

function candidateDevToolsPortFiles() {
  const found = [];
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const roaming = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  try {
    const pkgs = path.join(local, 'Packages');
    if (fs.existsSync(pkgs)) {
      for (const d of fs.readdirSync(pkgs, { withFileTypes: true })) {
        if (d.isDirectory() && /^OpenAI\.Codex_/i.test(d.name)) {
          const base = path.join(pkgs, d.name, 'LocalCache', 'Roaming', 'Codex', 'web');
          found.push(...collectWebSubdirPortFiles(base));
        }
      }
    }
  } catch {}
  found.push(...collectWebSubdirPortFiles(path.join(roaming, 'Codex', 'web')));
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const seen = new Set();
  const files = [];
  for (const item of found) {
    const key = item.file.toLowerCase();
    if (!seen.has(key)) { seen.add(key); files.push(item.file); }
  }
  return files;
}

const OFFICIAL_DESKTOP_ANCHORED_RE = /^[a-z]:\\program files\\windowsapps\\openai\.codex_[^\\]+\\app\\(?:chatgpt|codex)\.exe$/i;
const CLI_SUBCMD_RE = /(?:^|\s)(?:app-server|mcp-server|exec|login|logout|--version|-V)(?:\s|$)/i;
const ELECTRON_CHILD_TYPE_RE = /(?:^|\s)--type=/i;

function normalizeWinPath(p) {
  return String(p || '').trim().replace(/^["']|["']$/g, '').replace(/\//g, '\\').toLowerCase();
}

function getOfficialAliasExePath(localAppData = null) {
  const local = normalizeWinPath(localAppData || process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')).replace(/\\+$/, '');
  return local && /^[a-z]:\\/.test(local) ? `${local}\\microsoft\\windowsapps\\chatgpt-desktop.exe` : '';
}

function isOfficialCodexDesktopExecutablePath(exePath, installLocations = [], { localAppData = null } = {}) {
  const norm = normalizeWinPath(exePath);
  if (!norm || !/^[a-z]:\\/.test(norm)) return false;
  const aliasNorm = getOfficialAliasExePath(localAppData);
  const validLocs = [];
  for (const rawLoc of installLocations || []) {
    const loc = normalizeWinPath(rawLoc).replace(/\\+$/, '');
    if (loc && /^[a-z]:\\/.test(loc)) validLocs.push(loc);
  }
  if (validLocs.length > 0) {
    // When official installLocations are known, ONLY allow their exact absolute executable paths (plus current user's official WindowsApps alias) — never allow suffix bypass
    if (aliasNorm && norm === aliasNorm) return true;
    for (const loc of validLocs) {
      if (norm === `${loc}\\app\\chatgpt.exe` || norm === `${loc}\\app\\codex.exe`) return true;
    }
    return false;
  }
  if (aliasNorm && norm === aliasNorm) return true;
  return OFFICIAL_DESKTOP_ANCHORED_RE.test(norm);
}

function isVerifiedCodexDesktopProcess(proc, opts = {}) {
  if (!proc || typeof proc !== 'object') return false;
  const pid = Number(proc.pid ?? proc.ProcessId);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  const name = String(proc.name ?? proc.Name ?? '').trim().toLowerCase();
  if (name && name !== 'chatgpt.exe' && name !== 'codex.exe' && name !== 'chatgpt-desktop.exe') return false;
  const exePath = String(proc.executablePath ?? proc.ExecutablePath ?? proc.path ?? '').trim();
  if (!isOfficialCodexDesktopExecutablePath(exePath, opts.installLocations, { localAppData: opts.localAppData })) return false;
  const cmd = String(proc.commandLine ?? proc.CommandLine ?? '');
  if (CLI_SUBCMD_RE.test(cmd)) return false;
  if (opts.currentSessionId != null && Number.isInteger(Number(opts.currentSessionId))) {
    const sess = Number(proc.sessionId ?? proc.SessionId);
    if (!Number.isInteger(sess) || sess !== Number(opts.currentSessionId)) return false;
  }
  if (opts.currentUserSid) {
    const sid = String(proc.ownerSid ?? proc.OwnerSid ?? '').trim().toLowerCase();
    if (!sid || sid !== String(opts.currentUserSid).trim().toLowerCase()) return false;
  } else if (opts.currentUser) {
    const owner = String(proc.owner ?? proc.Owner ?? '').trim().toLowerCase();
    if (!owner || owner !== String(opts.currentUser).trim().toLowerCase()) return false;
  }
  const hasMainWindow = Boolean(Number(proc.mainWindowHandle ?? proc.MainWindowHandle ?? 0) !== 0);
  const isBrowserMain = !ELECTRON_CHILD_TYPE_RE.test(cmd);
  if (opts.requireMainWindow && !hasMainWindow) return false;
  if (opts.requireBrowserMain && !isBrowserMain) return false;
  return true;
}

function filterVerifiedCodexDesktopProcesses(procs, opts = {}) {
  const out = [];
  for (const p of procs || []) {
    if (!isVerifiedCodexDesktopProcess(p, opts)) continue;
    const pid = Number(p.pid ?? p.ProcessId);
    const cmd = String(p.commandLine ?? p.CommandLine ?? '');
    out.push({
      pid,
      name: String(p.name ?? p.Name ?? ''),
      executablePath: String(p.executablePath ?? p.ExecutablePath ?? p.path ?? ''),
      commandLine: cmd,
      sessionId: Number(p.sessionId ?? p.SessionId ?? -1),
      ownerSid: String(p.ownerSid ?? p.OwnerSid ?? ''),
      owner: String(p.owner ?? p.Owner ?? ''),
      mainWindowHandle: Number(p.mainWindowHandle ?? p.MainWindowHandle ?? 0),
      isBrowserMain: !ELECTRON_CHILD_TYPE_RE.test(cmd),
      hasDebugFlag: /--remote-debugging-port(?:=\d+)?/i.test(cmd)
    });
  }
  return out;
}

function selectCodexProcessCandidates(procs, { currentSessionId = null, installLocations = [], localAppData = null, listeningPids = null } = {}) {
  const listenSet = listeningPids instanceof Set ? listeningPids : (Array.isArray(listeningPids) ? new Set(listeningPids) : null);
  const out = [];
  for (const p of procs || []) {
    if (!p || typeof p !== 'object') continue;
    const pid = Number(p.pid ?? p.ProcessId);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    if (currentSessionId != null && Number.isInteger(Number(currentSessionId))) {
      const sess = Number(p.sessionId ?? p.SessionId);
      if (!Number.isInteger(sess) || sess !== Number(currentSessionId)) continue;
    }
    const exePath = String(p.executablePath ?? p.ExecutablePath ?? p.path ?? '').trim();
    if (!isOfficialCodexDesktopExecutablePath(exePath, installLocations, { localAppData })) continue;
    const cmd = String(p.commandLine ?? p.CommandLine ?? '');
    if (CLI_SUBCMD_RE.test(cmd)) continue;
    const isChild = ELECTRON_CHILD_TYPE_RE.test(cmd);
    if (isChild && (!listenSet || !listenSet.has(pid))) continue;
    out.push(p);
  }
  return out;
}

function buildCodexProcessQueryScript(listeningPids = [], waitForWindow = false) {
  const safePids = [...new Set((listeningPids || []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
  const listenInit = safePids.length
    ? `$listenSet=New-Object 'System.Collections.Generic.HashSet[int]'; foreach($lp in @(${safePids.join(',')})){ [void]$listenSet.Add([int]$lp) }`
    : `$listenSet=New-Object 'System.Collections.Generic.HashSet[int]'`;
  return [
    "$ErrorActionPreference='SilentlyContinue'",
    "$curSid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
    "$curSess=(Get-Process -Id $PID).SessionId",
    "$locs=@(Get-AppxPackage -Name OpenAI.Codex | ForEach-Object { $_.InstallLocation } | Where-Object { $_ })",
    "$aliasExe=if($env:LOCALAPPDATA){ (Join-Path $env:LOCALAPPDATA 'Microsoft\\WindowsApps\\chatgpt-desktop.exe') } else { '' }",
    "$allowed=New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)",
    "if($aliasExe){ [void]$allowed.Add($aliasExe) }",
    "foreach($loc in $locs){ $l=$loc.TrimEnd('\\'); [void]$allowed.Add(\"$l\\app\\ChatGPT.exe\"); [void]$allowed.Add(\"$l\\app\\Codex.exe\") }",
    listenInit,
    "$winMap=@{}",
    "foreach($gp in @(Get-Process -Name ChatGPT,Codex)) { $winMap[[int]$gp.Id]=[int64]$gp.MainWindowHandle }",
    "$rows=@(); $waited=$false",
    "foreach($p in @(Get-CimInstance Win32_Process -Filter \"Name='ChatGPT.exe' OR Name='Codex.exe'\")) {",
    "  if([int]$p.SessionId -ne $curSess){ continue }",
    "  $exe=[string]$p.ExecutablePath",
    "  if(-not $exe){ continue }",
    "  if($locs.Count -gt 0){ if(-not $allowed.Contains($exe)){ continue } } else { if($exe -ne $aliasExe -and $exe -notmatch '^[a-zA-Z]:\\\\Program Files\\\\WindowsApps\\\\OpenAI\\.Codex_[^\\\\]+\\\\app\\\\(?:ChatGPT|Codex)\\.exe$'){ continue } }",
    "  $cmd=[string]$p.CommandLine",
    "  if($cmd -match '(?:^|\\s)(?:app-server|mcp-server|exec|login|logout|--version|-V)(?:\\s|$)'){ continue }",
    "  $pidInt=[int]$p.ProcessId",
    "  if(($cmd -match '(?:^|\\s)--type=') -and (-not $listenSet.Contains($pidInt))){ continue }",
    "  $sidRes=Invoke-CimMethod -InputObject $p -MethodName GetOwnerSid",
    "  $sid=if($sidRes -and $sidRes.ReturnValue -eq 0){ [string]$sidRes.Sid } else { '' }",
    // Connecting DevTools before Electron shows its startup surface can delay
    // the two initial paint frames. Let a new desktop show first, with a
    // single bounded fallback for clients that start minimized or hidden.
    ...(waitForWindow ? [
      "  if(!$waited -and $sid -eq $curSid -and $cmd -match '--remote-debugging-port' -and $cmd -notmatch '--type=' -and !$winMap[$pidInt]){",
      "    $gp=Get-Process -Id $pidInt -ErrorAction SilentlyContinue",
      "    if(!$gp -or [Math]::Abs(($gp.StartTime-$p.CreationDate).TotalMilliseconds) -gt 10){continue}",
      "    $watch=[Diagnostics.Stopwatch]::StartNew()",
      "    while(!$gp.HasExited -and $gp.MainWindowHandle -eq [IntPtr]::Zero -and $watch.ElapsedMilliseconds -lt 2400 -and ((Get-Date)-$gp.StartTime).TotalSeconds -lt 5){",
      "      $waited=$true; Start-Sleep -Milliseconds 30; $gp.Refresh()",
      "    }",
      "    if($gp.HasExited){continue}",
      "    $winMap[$pidInt]=[int64]$gp.MainWindowHandle",
      "  }"
    ] : []),
    "  $rows += [pscustomobject]@{ pid=$pidInt; name=[string]$p.Name; executablePath=$exe; commandLine=$cmd; sessionId=[int]$p.SessionId; ownerSid=$sid; mainWindowHandle=if($winMap.ContainsKey($pidInt)){ $winMap[$pidInt] } else { 0 } }",
    "}",
    "[pscustomobject]@{ currentUserSid=$curSid; currentSessionId=$curSess; installLocations=$locs; processes=$rows; waitedForWindow=$waited } | ConvertTo-Json -Depth 4 -Compress"
  ].join('; ');
}

function collectListeningPidsFromPortMap(portOwners) {
  const pids = new Set();
  if (portOwners instanceof Map) {
    for (const set of portOwners.values()) {
      for (const pid of set || []) {
        const n = Number(pid);
        if (Number.isInteger(n) && n > 0) pids.add(n);
      }
    }
  }
  return pids;
}

async function queryVerifiedCodexDesktopProcesses({ listeningPids = null, listPortsFn = listListeningLoopbackPortsByPid, execFileFn = null, waitForWindow = false } = {}) {
  if (process.platform !== 'win32' && !execFileFn) return { ok: true, processes: [] };
  try {
    let listenList = [];
    if (listeningPids instanceof Set) listenList = [...listeningPids];
    else if (Array.isArray(listeningPids)) listenList = listeningPids;
    else if (typeof listPortsFn === 'function') {
      const portMap = await listFreshListeningPortsCoalesced(listPortsFn).catch(() => new Map());
      listenList = [...collectListeningPidsFromPortMap(portMap)];
    }
    const psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const script = buildCodexProcessQueryScript(listenList, waitForWindow);
    const runExec = execFileFn || promisify(execFile);
    const { stdout } = await runExec(
      psExe,
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 4500 }
    );
    const raw = String(stdout || '').trim();
    if (!raw) return { ok: false, processes: [] };
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.processes) ? parsed.processes : (parsed?.processes ? [parsed.processes] : []);
    const locs = Array.isArray(parsed?.installLocations) ? parsed.installLocations : (parsed?.installLocations ? [parsed.installLocations] : []);
    return {
      ok: true,
      waitedForWindow: parsed?.waitedForWindow === true,
      processes: filterVerifiedCodexDesktopProcesses(list, {
        currentUserSid: parsed?.currentUserSid || '',
        currentSessionId: parsed?.currentSessionId,
        installLocations: locs
      })
    };
  } catch {
    return { ok: false, processes: [] };
  }
}

let _verifiedProcCache = null;
let _verifiedProcAt = 0;
let _verifiedProcInFlight = null;
let _portOwnersInFlight = null;
const VERIFIED_PROC_TTL_MS = 2000;
let launchingUntil = 0;
function prepareDesktopLaunch() {
  // A negative snapshot from before activation must not delay first attachment.
  launchingUntil = Date.now() + 12000;
  _verifiedProcAt = 0;
}

async function getCachedVerifiedCodexProcesses({ force = false, queryFn = queryVerifiedCodexDesktopProcesses, listeningPids = null } = {}) {
  const useCache = queryFn === queryVerifiedCodexDesktopProcesses;
  const now = Date.now();
  const ttl = now < launchingUntil && !_verifiedProcCache?.state?.hasDebugFlag ? 120 : VERIFIED_PROC_TTL_MS;
  if (useCache && !force && _verifiedProcCache && now - _verifiedProcAt < ttl) {
    return _verifiedProcCache;
  }
  if (useCache && !force && _verifiedProcInFlight) return _verifiedProcInFlight;
  const task = (async () => {
    const res = useCache ? await queryFn({ listeningPids, waitForWindow: true }) : await queryFn();
    const procs = Array.isArray(res?.processes) ? res.processes : [];
    const allPids = new Set(procs.map(p => p.pid));
    const mainPids = new Set(procs.filter(p => p.isBrowserMain).map(p => p.pid));
    const snap = { ok: Boolean(res?.ok), allPids, mainPids, state: summarizeCodexProcessState(res) };
    if (res?.waitedForWindow) snap.windowWaitEnded = performance.now();
    if (useCache) {
      _verifiedProcCache = snap;
      _verifiedProcAt = Date.now();
    }
    return snap;
  })();
  if (useCache) {
    _verifiedProcInFlight = task;
    task.finally(() => { if (_verifiedProcInFlight === task) _verifiedProcInFlight = null; });
  }
  return task;
}

async function listFreshListeningPortsCoalesced(listPortsFn = listListeningLoopbackPortsByPid) {
  if (listPortsFn !== listListeningLoopbackPortsByPid) return listPortsFn();
  if (_portOwnersInFlight) return _portOwnersInFlight;
  const task = listPortsFn();
  _portOwnersInFlight = task;
  task.finally(() => { if (_portOwnersInFlight === task) _portOwnersInFlight = null; });
  return task;
}

async function listVerifiedCodexProcessSnapshot({ force = false, queryFn = queryVerifiedCodexDesktopProcesses, listPortsFn = listListeningLoopbackPortsByPid } = {}) {
  // Fetch fresh listening loopback ports first so process verification pre-filters non-listening Electron children without extra netstat calls
  const scanStarted = performance.now();
  let freshPorts = await listFreshListeningPortsCoalesced(listPortsFn);
  const listeningPids = collectListeningPidsFromPortMap(freshPorts);
  const procSnap = await getCachedVerifiedCodexProcesses({ force, queryFn, listeningPids });
  // A port may have changed owners or started listening during the wait.
  if (procSnap.windowWaitEnded >= scanStarted) freshPorts = await listFreshListeningPortsCoalesced(listPortsFn);
  const portOwners = procSnap.allPids.size ? freshPorts : new Map();
  return { ok: procSnap.ok, allPids: procSnap.allPids, mainPids: procSnap.mainPids, portOwners };
}

async function listCodexProcessIds() {
  const res = await queryVerifiedCodexDesktopProcesses();
  return new Set((res.processes || []).map(p => p.pid));
}

function summarizeCodexProcessState(queryRes) {
  if (!queryRes || queryRes.ok === false) {
    return { running: false, hasDebugFlag: false, queryFailed: true, pids: [], mainPids: [], hasWindow: false };
  }
  const verified = Array.isArray(queryRes.processes) ? queryRes.processes : [];
  // Only main browser processes count as running; orphan renderers must NOT block relaunch
  const mainProcs = verified.filter(p => p.isBrowserMain);
  const pids = verified.map(p => p.pid);
  const mainPids = mainProcs.map(p => p.pid);
  const hasWindow = mainProcs.some(p => p.mainWindowHandle !== 0);
  const hasDebugFlag = mainProcs.some(p => p.hasDebugFlag);
  return { running: mainProcs.length > 0, hasDebugFlag, queryFailed: false, pids, mainPids, hasWindow };
}

async function inspectCodexProcessState({ reuseRecent = false } = {}) {
  if (reuseRecent && _verifiedProcCache && Date.now() - _verifiedProcAt < VERIFIED_PROC_TTL_MS) {
    return _verifiedProcCache.state;
  }
  if (process.platform !== 'win32') return { running: false, hasDebugFlag: false, queryFailed: false, pids: [], mainPids: [], hasWindow: false };
  return summarizeCodexProcessState(await queryVerifiedCodexDesktopProcesses());
}

async function listListeningLoopbackPortsByPid() {
  const portToPids = new Map();
  if (process.platform !== 'win32') return portToPids;
  try {
    const { stdout } = await promisify(execFile)(
      'netstat.exe',
      ['-ano', '-p', 'tcp'],
      { windowsHide: true, timeout: 3500 }
    );
    for (const line of String(stdout || '').split(/\r?\n/)) {
      const m = line.match(/^\s*TCP\s+(?:127\.0\.0\.1|\[::1\]):(\d+)\s+(?:0\.0\.0\.0:0|\[::\]:0)\s+\S+\s+(\d+)\s*$/i);
      if (!m) continue;
      const port = Number(m[1]);
      const pid = Number(m[2]);
      if (!Number.isInteger(port) || port <= 0 || port > 65535 || !Number.isInteger(pid) || pid <= 0) continue;
      let set = portToPids.get(port);
      if (!set) { set = new Set(); portToPids.set(port, set); }
      set.add(pid);
    }
  } catch {}
  return portToPids;
}

function verifyCdpServiceVersion(versionInfo, { expectedPort = null, allowAnyBrowser = false } = {}) {
  if (!versionInfo || typeof versionInfo !== 'object') return false;
  const hasProto = typeof versionInfo['Protocol-Version'] === 'string'
    || typeof versionInfo.Browser === 'string'
    || typeof versionInfo.webSocketDebuggerUrl === 'string';
  if (!hasProto) return false;
  if (typeof versionInfo.webSocketDebuggerUrl === 'string' && versionInfo.webSocketDebuggerUrl) {
    try {
      const wsU = new URL(versionInfo.webSocketDebuggerUrl);
      if (wsU.protocol !== 'ws:' && wsU.protocol !== 'wss:') return false;
      const host = wsU.hostname.toLowerCase();
      if (host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]' && host !== '::1') return false;
      if (expectedPort != null && Number(wsU.port) !== Number(expectedPort)) return false;
    } catch {
      return false;
    }
  }
  if (allowAnyBrowser) return true;
  const ua = String(versionInfo['User-Agent'] || '');
  const browser = String(versionInfo.Browser || '');
  if (!ua && !browser) return false;
  return /Electron|Codex|ChatGPT/i.test(`${ua} ${browser}`);
}

function isVerifiedMainDesktopChromeVersion(versionInfo, expectedPort = null) {
  if (!versionInfo || typeof versionInfo !== 'object') return false;
  const protoVer = String(versionInfo['Protocol-Version'] || '').trim();
  if (!/^\d+\.\d+$/.test(protoVer)) return false;
  const browser = String(versionInfo.Browser || '').trim();
  if (!/^Chrome\/\d+(?:\.\d+)*$/i.test(browser)) return false;
  const rawWs = typeof versionInfo.webSocketDebuggerUrl === 'string' ? versionInfo.webSocketDebuggerUrl.trim() : '';
  if (!rawWs) return false;
  try {
    const wsU = new URL(rawWs);
    if (wsU.protocol !== 'ws:' && wsU.protocol !== 'wss:') return false;
    const host = wsU.hostname.toLowerCase();
    if (host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]' && host !== '::1') return false;
    if (expectedPort == null || Number(wsU.port) !== Number(expectedPort)) return false;
    if (!/^\/devtools\/browser\/[^/?#]+$/i.test(wsU.pathname || '')) return false;
  } catch {
    return false;
  }
  return true;
}

function isStrictOfficialChromePageTarget(target, expectedPort = null) {
  if (!isOfficialCodexTargetPage(target, null, expectedPort)) return false;
  try {
    const wsU = new URL(target.webSocketDebuggerUrl);
    return /^\/devtools\/page\/[^/?#]+$/i.test(wsU.pathname || '');
  } catch {
    return false;
  }
}

async function verifyCdpEndpoint(port, opts = {}) {
  const {
    matcher = null,
    httpGet = httpGetJson,
    portOwnerVerifier = null,
    verifyProcessOwnership = true,
    pidsOverride = null,
    mainPidsOverride = null,
    portOwnersOverride = null,
    allowAnyBrowser = false
  } = opts;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  let ownedByVerifiedMain = false;
  if (typeof portOwnerVerifier === 'function') {
    let ownerRes = false;
    try { ownerRes = await portOwnerVerifier(port); } catch { ownerRes = false; }
    if (!ownerRes) return null;
    if (ownerRes && typeof ownerRes === 'object') {
      if (!ownerRes.owned) return null;
      ownedByVerifiedMain = Boolean(ownerRes.verifiedMainDesktop);
    }
  } else if (verifyProcessOwnership && (process.platform === 'win32' || pidsOverride instanceof Set || mainPidsOverride instanceof Set)) {
    let verifiedAllPids = pidsOverride instanceof Set ? pidsOverride : null;
    let verifiedMainPids = mainPidsOverride instanceof Set ? mainPidsOverride : null;
    let portOwners = portOwnersOverride instanceof Map ? portOwnersOverride : null;
    if (!verifiedAllPids && !verifiedMainPids) {
      const snap = await listVerifiedCodexProcessSnapshot();
      verifiedAllPids = snap.allPids;
      verifiedMainPids = snap.mainPids;
      if (!portOwners) portOwners = snap.portOwners;
    } else {
      if (!verifiedAllPids) verifiedAllPids = verifiedMainPids;
      if (!verifiedMainPids) verifiedMainPids = new Set();
      if (!portOwners) portOwners = await listListeningLoopbackPortsByPid();
    }
    if (!verifiedAllPids.size && !verifiedMainPids.size) return null;
    const owners = portOwners.get(port);
    if (!owners) return null;
    const isMainOwner = Boolean(verifiedMainPids.size && [...owners].some(pid => verifiedMainPids.has(pid)));
    const isAnyOwner = isMainOwner || Boolean(verifiedAllPids.size && [...owners].some(pid => verifiedAllPids.has(pid)));
    if (!isAnyOwner) return null;
    ownedByVerifiedMain = isMainOwner;
  }
  const ver = await httpGet(`http://127.0.0.1:${port}/json/version`, 1200).catch(() => null);
  const standardVerOk = verifyCdpServiceVersion(ver, { expectedPort: port, allowAnyBrowser });
  const chromeMainCompat = !standardVerOk && ownedByVerifiedMain && isVerifiedMainDesktopChromeVersion(ver, port);
  if (!standardVerOk && !chromeMainCompat) return null;
  const targets = await httpGet(`http://127.0.0.1:${port}/json/list`, 1200).catch(() => null);
  if (!Array.isArray(targets)) return null;
  if (chromeMainCompat) {
    // Strictly keep only authentic official app://-/ workbench pages with same-port /devtools/page/<id> WS
    const strictTargets = targets.filter(p => isStrictOfficialChromePageTarget(p, port));
    const matched = pickTargetPages(strictTargets, matcher, port);
    if (!matched.length) return null;
    return { port, targets: matched, version: ver };
  }
  const matched = pickTargetPages(targets, matcher, port);
  if (!matched.length) return null;
  return { port, targets, version: ver };
}

async function discoverPortByProcess(matcher = null, { httpGet = httpGetJson, pidsOverride = null, mainPidsOverride = null, portOwnersOverride = null, portOwnerVerifier = null, allowAnyBrowser = false } = {}) {
  if (process.platform !== 'win32' && !pidsOverride && !mainPidsOverride && typeof portOwnerVerifier !== 'function') return null;
  let allPids = pidsOverride instanceof Set ? pidsOverride : null;
  let mainPids = mainPidsOverride instanceof Set ? mainPidsOverride : null;
  let portToPids = portOwnersOverride instanceof Map ? portOwnersOverride : null;
  if (!allPids && !mainPids) {
    const snap = await listVerifiedCodexProcessSnapshot();
    allPids = snap.allPids;
    mainPids = snap.mainPids;
    if (!portToPids) portToPids = snap.portOwners;
  } else {
    if (!allPids) allPids = mainPids;
    if (!mainPids) mainPids = new Set();
    if (!portToPids) portToPids = await listListeningLoopbackPortsByPid();
  }
  if (!allPids.size && !mainPids.size) return null;
  try {
    const mainPorts = [];
    const otherPorts = [];
    for (const [port, owners] of portToPids.entries()) {
      let hasMain = false;
      let hasAny = false;
      for (const pid of owners) {
        if (mainPids.has(pid)) { hasMain = true; hasAny = true; break; }
        if (allPids.has(pid)) hasAny = true;
      }
      if (hasMain) mainPorts.push(port);
      else if (hasAny) otherPorts.push(port);
    }
    for (const port of [...mainPorts, ...otherPorts]) {
      const verified = await verifyCdpEndpoint(port, {
        matcher,
        httpGet,
        portOwnerVerifier,
        verifyProcessOwnership: true,
        pidsOverride: allPids,
        mainPidsOverride: mainPids,
        portOwnersOverride: portToPids,
        allowAnyBrowser
      });
      if (verified) return { port, targets: verified.targets, portFile: null, discoveredBy: 'process-tcp' };
    }
  } catch {}
  return null;
}

async function readActivePort(portFiles, opts = {}) {
  const {
    matcher = null,
    httpGet = httpGetJson,
    portOwnerVerifier = null,
    verifyProcessOwnership = true,
    pidsOverride = null,
    mainPidsOverride = null,
    portOwnersOverride = null,
    allowAnyBrowser = false
  } = opts;
  const list = Array.isArray(portFiles) && portFiles.length ? portFiles : candidateDevToolsPortFiles();
  let verifiedPids = pidsOverride instanceof Set ? pidsOverride : null;
  let verifiedMainPids = mainPidsOverride instanceof Set ? mainPidsOverride : null;
  let portOwners = portOwnersOverride instanceof Map ? portOwnersOverride : null;
  if (!portOwnerVerifier && verifyProcessOwnership && process.platform === 'win32' && !verifiedPids && !verifiedMainPids) {
    const snap = await listVerifiedCodexProcessSnapshot();
    verifiedPids = snap.allPids;
    verifiedMainPids = snap.mainPids;
    portOwners = snap.portOwners;
    if (!verifiedPids.size && !verifiedMainPids.size) return null;
  }
  for (const file of list) {
    try {
      const raw = (await fsp.readFile(file, 'utf8')).trim().split(/\r?\n/);
      const port = Number(raw[0]);
      if (!Number.isInteger(port) || port <= 0 || port > 65535) continue;
      const verified = await verifyCdpEndpoint(port, {
        matcher,
        httpGet,
        portOwnerVerifier,
        verifyProcessOwnership,
        pidsOverride: verifiedPids,
        mainPidsOverride: verifiedMainPids,
        portOwnersOverride: portOwners,
        allowAnyBrowser
      });
      if (verified) return { port, targets: verified.targets, portFile: file, discoveredBy: 'port-file' };
    } catch {}
  }
  return null;
}

async function isCodexDesktopRunning() {
  return (await inspectCodexProcessState()).running;
}

function resolveCodexDesktopExeFromInstallLocation(installLocation, existsSyncFn = fs.existsSync) {
  const loc = String(installLocation || '').trim();
  if (!loc || !path.win32.isAbsolute(loc)) return null;
  const exe = path.join(loc, 'app', 'ChatGPT.exe');
  return existsSyncFn(exe) ? exe : null;
}

// Use the same registered application as Windows notification activation.
async function activatePackagedCodex(run = promisify(execFile)) {
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  try {
    const { stdout } = await run(powershell, [
      '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass',
      '-File', path.join(__dirname, 'desktop-shortcut.ps1'), '-ActivateCodex'
    ], { windowsHide: true, timeout: 15000 });
    const pid = Number(stdout.trim());
    if (Number.isSafeInteger(pid) && pid > 0) return { launched: true, pid };
  } catch (err) {
    return { launched: false, reason: 'activation-failed', error: err.message };
  }
  return { launched: false, reason: 'activation-failed' };
}

let cachedCodexVersion = '';
let cachedCodexVersionAt = 0;

async function detectCodexAppVersion(force = false) {
  const now = Date.now();
  if (!force && cachedCodexVersion && now - cachedCodexVersionAt < 60000) return cachedCodexVersion;
  let ver = '';
  try {
    const { stdout } = await promisify(execFile)(
      path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', '(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).Version'],
      { windowsHide: true, timeout: 3500 }
    );
    const trimmed = String(stdout || '').trim();
    if (/^\d+\.\d+/.test(trimmed)) ver = trimmed;
  } catch {}
  if (ver) {
    cachedCodexVersion = ver;
    cachedCodexVersionAt = now;
  }
  return cachedCodexVersion || 'unknown';
}

const OFFICIAL_WORKBENCH_ROUTE_RE = /^\/(?:|index\.html|(?:local|threads?|settings|inbox|skills|automations|worktrees|projects|review|plugins|apps|new)(?:\/[^?#]*)?)$/i;

// The transparent desktop pet shares the workbench's index.html. Keep this
// predicate self-contained so the renderer can check again before any UI runs.
function isAvatarOverlay(url, doc) {
  const matches = route => /^\/?avatar-overlay(?:[/?#]|$)/i.test(route);
  if (matches(url.pathname) || matches(url.hash.slice(1)) || url.searchParams.getAll('initialRoute').some(matches)) return true;
  return !!doc?.querySelector('#root > main [data-avatar-overlay-content-frame]') &&
    !doc.querySelector('[data-app-shell-page-surface], [data-app-shell-focus-area], #app-shell-fallback-drag-region');
}
const AVATAR_OVERLAY_CHECK = `(${isAvatarOverlay.toString().replace(/\r\n/g, '\n')})(new URL(location.href), document)`;

function parseTargetUrl(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

function isOfficialCodexUrl(url) {
  const parsed = parseTargetUrl(url);
  if (!parsed || parsed.protocol.toLowerCase() !== 'app:') return false;
  if (parsed.hostname.toLowerCase() !== '-' || isAvatarOverlay(parsed)) return false;
  const pathname = (parsed.pathname || '/').replace(/\/{2,}/g, '/');
  if (!OFFICIAL_WORKBENCH_ROUTE_RE.test(pathname)) return false;
  if (/\.html?$/i.test(pathname) && pathname.toLowerCase() !== '/index.html') return false;
  return true;
}

function isValidTcpPort(port) {
  return Number.isInteger(port) && port > 0 && port <= 65535;
}

function isOfficialCodexTargetPage(target, matcher = null, expectedPort = null) {
  if (!target || target.type !== 'page' || typeof target.webSocketDebuggerUrl !== 'string') return false;
  let wsParsed;
  try {
    wsParsed = new URL(target.webSocketDebuggerUrl);
  } catch {
    return false;
  }
  if (wsParsed.protocol !== 'ws:' && wsParsed.protocol !== 'wss:') return false;
  const host = wsParsed.hostname.toLowerCase();
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]' && host !== '::1') return false;
  if (expectedPort != null && Number(wsParsed.port) !== Number(expectedPort)) return false;
  const u = String(target.url || '');
  if (/^(?:devtools|chrome|edge|chrome-extension):/i.test(u) || u === 'about:blank') return false;
  if (typeof matcher === 'function') {
    const url = parseTargetUrl(u);
    return !!url && !isAvatarOverlay(url) && Boolean(matcher(target));
  }
  return isOfficialCodexUrl(u);
}

function pickTargetPages(targets, matcher = null, expectedPort = null) {
  const out = [];
  for (const t of targets || []) {
    if (isOfficialCodexTargetPage(t, matcher, expectedPort)) out.push(t);
  }
  return out;
}

function pickTargetPage(targets, matcher = null, expectedPort = null) {
  return pickTargetPages(targets, matcher, expectedPort)[0] || null;
}

class CdpSession extends EventEmitter {
  constructor(wsUrl, { connectTimeoutMs = 4000, commandTimeoutMs = 5000, WebSocketImpl = null } = {}) {
    super();
    this.wsUrl = wsUrl;
    this.ws = null;
    this.seq = 1;
    this.pending = new Map();
    this.closed = false;
    this._closeEmitted = false;
    this.connectTimeoutMs = Math.max(50, Number(connectTimeoutMs) || 4000);
    this.commandTimeoutMs = Math.max(50, Number(commandTimeoutMs) || 5000);
    this.WebSocketImpl = WebSocketImpl || WebSocket;
  }

  _finalizeClose(reasonErr = null) {
    this.closed = true;
    const err = reasonErr || new Error('cdp-closed');
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.rej(err);
    }
    this.pending.clear();
    if (!this._closeEmitted) {
      this._closeEmitted = true;
      this.emit('close');
    }
  }

  connect(timeoutMs = this.connectTimeoutMs) {
    if (this.closed) return Promise.reject(new Error('cdp-closed'));
    const limit = Math.max(50, Number(timeoutMs) || this.connectTimeoutMs);
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = this.ws = new this.WebSocketImpl(this.wsUrl);
      } catch (err) {
        this._finalizeClose(err);
        reject(err);
        return;
      }
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        const err = new Error('cdp-connect-timeout');
        this.close(err);
        reject(err);
      }, limit);
      const cleanup = () => {
        clearTimeout(timer);
        ws.removeEventListener('open', onOpen);
        ws.removeEventListener('error', onError);
        ws.removeEventListener('close', onPreClose);
      };
      const onOpen = () => {
        if (settled) return;
        settled = true;
        cleanup();
        if (this.closed) {
          try { ws.close(); } catch {}
          reject(new Error('cdp-closed'));
          return;
        }
        resolve();
      };
      const onError = err => {
        if (settled) return;
        settled = true;
        cleanup();
        const e = err instanceof Error ? err : new Error(err?.message || 'cdp-connect-error');
        this.close(e);
        reject(e);
      };
      const onPreClose = () => {
        if (settled) return;
        settled = true;
        cleanup();
        const e = new Error('cdp-closed-before-open');
        this._finalizeClose(e);
        reject(e);
      };
      ws.addEventListener('open', onOpen);
      ws.addEventListener('error', onError);
      ws.addEventListener('close', onPreClose);
      ws.addEventListener('message', ev => {
        let msg;
        try { msg = JSON.parse(String(ev.data)); } catch { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const entry = this.pending.get(msg.id);
          clearTimeout(entry.timer);
          this.pending.delete(msg.id);
          if (msg.error) entry.rej(new Error(msg.error.message || 'cdp-error'));
          else entry.res(msg.result);
        } else if (msg.method) {
          this.emit(msg.method, msg.params || {});
        }
      });
      ws.addEventListener('close', () => {
        this._finalizeClose(new Error('cdp-closed'));
      });
    });
  }

  send(method, params = {}, timeoutMs = this.commandTimeoutMs) {
    if (this.closed || !this.ws) return Promise.reject(new Error('cdp-not-open'));
    const id = this.seq++;
    const limit = Math.max(50, Number(timeoutMs) || this.commandTimeoutMs);
    return new Promise((res, rej) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        const err = new Error(`cdp-command-timeout:${method}`);
        rej(err);
        this.close(err);
      }, limit);
      this.pending.set(id, { res, rej, timer, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        rej(err);
      }
    });
  }

  close(reasonErr = null) {
    const ws = this.ws;
    this._finalizeClose(reasonErr);
    if (ws) {
      try { ws.close(); } catch {}
      try { ws.terminate?.(); } catch {}
    }
  }
}

function spawnDetachedVerified(executable, args = [], opts = {}) {
  const {
    spawnFn = spawn,
    windowsHide = false,
    settleMs = 80,
    timeoutMs = 3000
  } = opts;
  return new Promise(resolve => {
    let child;
    try {
      child = spawnFn(executable, args, { detached: true, stdio: 'ignore', windowsHide });
    } catch (err) {
      resolve({ ok: false, reason: 'spawn-throw', error: String(err?.code || err?.message || err) });
      return;
    }
    let done = false;
    let spawned = false;
    let settleTimer = null;
    const finish = result => {
      if (done) return;
      done = true;
      clearTimeout(hardTimer);
      clearTimeout(settleTimer);
      resolve(result);
    };
    const hardTimer = setTimeout(() => {
      if (spawned) {
        try { child.unref?.(); } catch {}
        finish({ ok: true, pid: child.pid || null, executable });
      } else {
        finish({ ok: false, reason: 'spawn-timeout', error: 'spawn-timeout' });
      }
    }, Math.max(100, Number(timeoutMs) || 3000));
    child.on('error', err => {
      finish({ ok: false, reason: 'spawn-error', error: String(err?.code || err?.message || err) });
    });
    child.once('exit', (code, signal) => {
      if (!spawned) {
        finish({ ok: false, reason: 'exit-before-spawn', code, signal });
      } else if (code !== 0 && code !== null) {
        finish({ ok: false, reason: 'exited-nonzero', code, signal });
      } else {
        finish({ ok: true, pid: child.pid || null, executable, exitedCleanly: true });
      }
    });
    child.once('spawn', () => {
      spawned = true;
      settleTimer = setTimeout(() => {
        try { child.unref?.(); } catch {}
        finish({ ok: true, pid: child.pid || null, executable });
      }, Math.max(0, Number(settleMs) || 0));
    });
  });
}

class CdpInjector extends EventEmitter {
  constructor({
    injectScript,
    portFiles = null,
    targetPort = null,
    targetMatcher = null,
    connectTimeoutMs = 4000,
    commandTimeoutMs = 5000,
    loadingPauseTimeoutMs = 1200,
    SessionClass = CdpSession,
    httpGet = httpGetJson,
    portOwnerVerifier = null,
    processSnapshotFn = null,
    verifyProcessOwnership = true,
    allowAnyBrowser = false
  } = {}) {
    super();
    this.injectScript = injectScript || '';
    this.portFiles = portFiles;
    this.targetPort = targetPort;
    this.targetMatcher = targetMatcher;
    this.connectTimeoutMs = connectTimeoutMs;
    this.commandTimeoutMs = commandTimeoutMs;
    this.loadingPauseTimeoutMs = Math.max(20, Number(loadingPauseTimeoutMs) || 1200);
    this.SessionClass = SessionClass || CdpSession;
    this.httpGet = typeof httpGet === 'function' ? httpGet : httpGetJson;
    this.portOwnerVerifier = typeof portOwnerVerifier === 'function' ? portOwnerVerifier : null;
    this.processSnapshotFn = typeof processSnapshotFn === 'function' ? processSnapshotFn : null;
    this.verifyProcessOwnership = verifyProcessOwnership !== false;
    this.allowAnyBrowser = Boolean(allowAnyBrowser);
    this.sessions = new Map();
    this.pendingAttaches = new Map();
    this.targetFailCounts = new Map();
    this.targetBackoffUntil = new Map();
    this.activePort = null;
    this.latestSnapshot = null;
    this.pushTimer = null;
    this.generation = 0;
    this.stopped = false;
  }

  get primaryTargetId() {
    return this.primaryInfo?.targetId || null;
  }

  get session() {
    return this._getPrimaryEntry()?.session || null;
  }

  set session(val) {
    if (!val) {
      for (const entry of this.sessions.values()) {
        this._clearEntryTimers(entry);
        try { entry.session?.close(); } catch {}
      }
      this.sessions.clear();
    }
  }

  get attachedCount() {
    let n = 0;
    for (const entry of this.sessions.values()) {
      if (entry.session && !entry.session.closed) n += 1;
    }
    return n;
  }

  get primaryInfo() {
    const best = this._getPrimaryEntry();
    return best ? { targetId: best.id, port: best.port, title: best.title, url: best.url } : null;
  }

  setInjectScript(source) {
    if (typeof source === 'string' && source.length) {
      this.injectScript = source;
      this.targetFailCounts.clear();
      this.targetBackoffUntil.clear();
    }
  }

  _recordTargetFail(targetId) {
    const n = (this.targetFailCounts.get(targetId) || 0) + 1;
    this.targetFailCounts.set(targetId, n);
    // Exponential backoff capped at 8s — never permanently disable a target after 3 failures
    const delayMs = Math.min(8000, 1200 * (2 ** Math.min(n - 1, 3)));
    this.targetBackoffUntil.set(targetId, Date.now() + delayMs);
    return n;
  }

  _isTargetInBackoff(targetId) {
    const until = this.targetBackoffUntil.get(targetId) || 0;
    return until > Date.now();
  }

  _clearTargetBackoff(targetId) {
    this.targetFailCounts.delete(targetId);
    this.targetBackoffUntil.delete(targetId);
  }

  async _buildEndpointVerifyOpts() {
    const opts = {
      matcher: this.targetMatcher,
      httpGet: this.httpGet,
      portOwnerVerifier: this.portOwnerVerifier,
      verifyProcessOwnership: this.verifyProcessOwnership,
      allowAnyBrowser: this.allowAnyBrowser
    };
    if (!this.portOwnerVerifier && this.verifyProcessOwnership && (process.platform === 'win32' || this.processSnapshotFn)) {
      const snap = await (this.processSnapshotFn ? this.processSnapshotFn() : listVerifiedCodexProcessSnapshot());
      opts.pidsOverride = snap.allPids;
      opts.mainPidsOverride = snap.mainPids;
      opts.portOwnersOverride = snap.portOwners;
    }
    return opts;
  }

  async discoverPort() {
    const endpointOpts = await this._buildEndpointVerifyOpts();
    if (this.targetPort) {
      const verified = await verifyCdpEndpoint(this.targetPort, endpointOpts);
      if (verified) return { port: this.targetPort, targets: verified.targets, portFile: null, discoveredBy: 'explicit-port' };
      return null;
    }
    const files = this.portFiles || candidateDevToolsPortFiles();
    const byFile = await readActivePort(files, endpointOpts);
    if (byFile) return byFile;
    return discoverPortByProcess(this.targetMatcher, endpointOpts);
  }

  _clearEntryTimers(entry) {
    if (!entry) return;
    if (entry.loadingPauseTimer) {
      clearTimeout(entry.loadingPauseTimer);
      entry.loadingPauseTimer = null;
    }
  }

  _isEntryAlive(entry) {
    return Boolean(entry && entry.session && !entry.session.closed && entry.verified !== false && !entry.invalidated);
  }

  _isEntryPushable(entry) {
    return Boolean(this._isEntryAlive(entry) && !entry.navigating && !entry.loadingPaused);
  }

  _getPrimaryEntry() {
    let best = null;
    for (const entry of this.sessions.values()) {
      if (!entry.session || entry.session.closed) continue;
      if (!best || (entry.lastActiveAt || 0) >= (best.lastActiveAt || 0)) best = entry;
    }
    return best;
  }

  _normalizeUiThreadInfo(info) {
    const tid = (info && typeof info.threadId === 'string' && /^[0-9a-f-]{16,}$/i.test(info.threadId)) ? info.threadId : null;
    const isNewChat = Boolean(info?.isNewChat && !tid);
    const title = typeof info?.title === 'string' ? info.title.trim().slice(0, 80) : '';
    const project = isNewChat && typeof info?.project === 'string' ? info.project.trim().slice(0, 180) : '';
    return (tid || isNewChat) ? { threadId: tid, isNewChat, title, ...(project ? { project } : {}) } : null;
  }

  _uiThreadSig(info) {
    const norm = this._normalizeUiThreadInfo(info);
    return norm ? `${norm.threadId || ''}|${norm.isNewChat ? '1' : '0'}|${norm.project || ''}` : '';
  }

  _extractUiThreadFromUrl(rawUrl) {
    const parsed = parseTargetUrl(rawUrl);
    if (!parsed) return null;
    const candidates = [
      parsed.pathname || '',
      parsed.hash ? parsed.hash.slice(1) : '',
      ...parsed.searchParams.getAll('initialRoute')
    ];
    for (const raw of candidates) {
      const route = String(raw || '').trim();
      if (!route) continue;
      const m = route.match(/^\/?(?:local|threads?)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i);
      if (m && m[1]) return { threadId: m[1], isNewChat: false, title: '' };
      if (/^\/?new(?:[/?#]|$)/i.test(route)) return { threadId: null, isNewChat: true, title: '新对话' };
    }
    return null;
  }

  _evalParams(expression, entryOrCtxId = null, extra = {}) {
    const ctxId = (entryOrCtxId && typeof entryOrCtxId === 'object') ? entryOrCtxId.mainContextId : entryOrCtxId;
    return {
      expression,
      ...(ctxId != null ? { contextId: ctxId } : {}),
      ...extra
    };
  }

  async _teardownSessionSafe(session, mainContextId = null, timeoutMs = 800) {
    if (!session || session.closed) return;
    try {
      await session.send('Runtime.evaluate', this._evalParams(
        'typeof window.__CODEX_PULSE_TEARDOWN__ === "function" ? (window.__CODEX_PULSE_TEARDOWN__(), true) : false',
        mainContextId,
        { returnByValue: true, silent: true }
      ), Math.max(120, Number(timeoutMs) || 800));
    } catch {}
    try { session.close(); } catch {}
  }

  _buildDomUiThreadProbeExpr() {
    return `(() => {
      try {
        const home = document.querySelector('[class*="Greeting-"],[data-pulse-home-greeting]');
        if (home?.getClientRects().length && (home.querySelector('button.underline') || !document.querySelector('[data-conversation-role],[data-virtualized-turn]')) && !home.closest('[hidden],[aria-hidden="true"],[inert]')) {
          return { threadId:null, isNewChat:true, title:'新对话', project:home.querySelector('button.underline')?.textContent?.trim() || '' };
        }
        const hasSidebar = Boolean(document.querySelector('aside [data-sidebar-archive-thread-id], aside [data-app-action-sidebar-thread-id]'));
        if (!hasSidebar) return null;
        const rows = document.querySelectorAll('aside [data-app-action-sidebar-thread-active="true"], aside [data-app-action-sidebar-thread-selected="true"], aside [aria-current="page"][data-sidebar-archive-thread-id], aside [aria-current="page"][data-app-action-sidebar-thread-id]');
        if (rows.length > 1) return null;
        const row = rows[0] || document.querySelector('aside [aria-current="page"]')?.closest?.('[data-sidebar-archive-thread-id], [data-app-action-sidebar-thread-id]');
        if (row) {
          const rawId = row.getAttribute('data-sidebar-archive-thread-id') || row.getAttribute('data-app-action-sidebar-thread-id') || '';
          const m = rawId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
          if (m && m[0]) {
            const title = String(row.getAttribute('data-app-action-sidebar-thread-title') || row.getAttribute('aria-label') || row.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
            return { threadId: m[0], isNewChat: false, title };
          }
        }
        const navCur = document.querySelector('aside [aria-current="page"]');
        const navTxt = String(navCur?.textContent || '').replace(/\\s+/g, ' ').trim();
        const hasZeroTurns = Boolean(document.querySelector('[data-pulse-composer="true"]')) && !document.querySelector('[data-conversation-role], [data-message-author-role], [data-local-conversation-user-anchor], [data-response-update-item], [data-virtualized-turn]');
        if (/新聊天|new chat/i.test(navTxt) || hasZeroTurns) return { threadId: null, isNewChat: true, title: '新对话' };
      } catch {}
      return null;
    })()`;
  }

  async attachTarget(page, port, { expectedGen = null, guardActivePort = null } = {}) {
    const targetId = String(page?.id || page?.webSocketDebuggerUrl || '');
    const gen = expectedGen != null ? expectedGen : this.generation;
    if (this.stopped || gen !== this.generation) {
      return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
    }
    if (!isValidTcpPort(port)) {
      return { ok: false, reason: 'invalid-port', targetId };
    }
    if (guardActivePort != null && this.activePort != null && this.activePort !== guardActivePort) {
      return { ok: false, reason: 'port-switched', targetId };
    }
    if (!isOfficialCodexTargetPage(page, this.targetMatcher, port)) {
      return { ok: false, reason: 'target-mismatch', targetId, url: page?.url || '' };
    }
    const prev = this.sessions.get(targetId);
    if (prev && this._isEntryAlive(prev)) {
      return { ok: true, already: true, targetId, port: prev.port, title: prev.title, url: prev.url };
    }
    const inflight = this.pendingAttaches.get(targetId);
    if (inflight && inflight.gen === gen) {
      return inflight.promise;
    }

    const record = { gen, session: null, mainContextId: null, injected: false, cancelWait: null, promise: null };
    const runAttach = async () => {
      const session = new this.SessionClass(page.webSocketDebuggerUrl, {
        connectTimeoutMs: this.connectTimeoutMs,
        commandTimeoutMs: this.commandTimeoutMs
      });
      record.session = session;
      let mainFrameId = null;
      let mainLoaderId = null;
      let mainContextId = null;
      let docInvalidated = false;
      let registeredEntry = null;
      const bufferedInitCommands = [];
      let capturedUiThread = null;
      let capturedSideThread = null;
      let liveUrl = String(page.url || '');
      let liveTitle = String(page.title || '');
      const docToken = `${gen}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
      let trackDocToken = false;
      let attachLoadPaused = false;
      let attachLoadSeq = 0;
      const attachPendingLoadFrames = new Set();
      let attachLoadSettledSeq = 0;
      let attachSameDocUrl = '';
      let attachWaitWake = null;

      const wakeAttachWait = () => {
        const fn = attachWaitWake;
        attachWaitWake = null;
        if (fn) fn();
      };
      record.cancelWait = wakeAttachWait;

      const markAttachInvalidated = () => {
        docInvalidated = true;
        wakeAttachWait();
      };

      const isStale = () => this.stopped || gen !== this.generation || session.closed || docInvalidated;
      const rollback = async () => {
        docInvalidated = true;
        wakeAttachWait();
        if (registeredEntry) {
          this._clearEntryTimers(registeredEntry);
          registeredEntry.loadingPaused = false;
          registeredEntry.loadingPausedSince = 0;
          registeredEntry.pendingSnapshotResume = null;
        }
        if (this.sessions.get(targetId)?.session === session) this.sessions.delete(targetId);
        if (record.injected && !session.closed) {
          await this._teardownSessionSafe(session, mainContextId, 600);
        } else {
          try { session.close(); } catch {}
        }
      };

      const invalidateActiveEntry = () => {
        docInvalidated = true;
        wakeAttachWait();
        if (registeredEntry) {
          this._clearEntryTimers(registeredEntry);
          registeredEntry.loadingPaused = false;
          registeredEntry.loadingPausedSince = 0;
          registeredEntry.pendingSnapshotResume = null;
        }
        const cur = registeredEntry && this.sessions.get(targetId)?.session === session ? registeredEntry : null;
        if (!cur || cur.invalidated) return;
        cur.invalidated = true;
        cur.verified = false;
        cur.navigating = true;
        this.sessions.delete(targetId);
        this._clearTargetBackoff(targetId);
        // Best-effort teardown of old main document before closing so polling cleanly re-verifies & re-attaches
        void this._teardownSessionSafe(session, cur.mainContextId, 500);
      };

      const verifyLiveDocument = async (expectedFrameId, expectedLoaderId, expectedCtxId, expectedDocToken, checkDocToken, requiresMounted, candidateUrl = '') => {
        if (this.stopped || gen !== this.generation || session.closed || docInvalidated) return null;
        if (registeredEntry && (registeredEntry.invalidated || this.sessions.get(targetId)?.session !== session)) return null;
        const probeTimeout = Math.min(this.commandTimeoutMs, 1000);
        try {
          const ft = await session.send('Page.getFrameTree', {}, probeTimeout);
          if (this.stopped || gen !== this.generation || session.closed || docInvalidated) return null;
          if (registeredEntry && (registeredEntry.invalidated || this.sessions.get(targetId)?.session !== session)) return null;
          const frame = ft?.frameTree?.frame;
          if (!frame || frame.id !== expectedFrameId) return null;
          if (expectedLoaderId && frame.loaderId !== expectedLoaderId) return null;
          const rawFrameUrl = String(frame.url || '');
          const rawFrag = String(frame.urlFragment || '');
          const frameUrl = rawFrag && !rawFrameUrl.includes('#') ? `${rawFrameUrl}${rawFrag}` : rawFrameUrl;
          const curTitle = registeredEntry ? registeredEntry.title : liveTitle;
          if (frameUrl && !isOfficialCodexTargetPage({ ...page, url: frameUrl, title: curTitle }, this.targetMatcher, port)) {
            return null;
          }
          const probe = await session.send('Runtime.evaluate', this._evalParams(
            `({ url: String(location.href || ""), title: String(document.title || ""), ready: String(document.readyState || ""), mounted: Boolean(window.__CODEX_PULSE_MOUNTED__), avatar: ${AVATAR_OVERLAY_CHECK}, sameDoc: document.__codexPulseDocToken === ${JSON.stringify(expectedDocToken)} })`,
            expectedCtxId,
            { returnByValue: true, silent: true }
          ), probeTimeout);
          if (this.stopped || gen !== this.generation || session.closed || docInvalidated) return null;
          if (registeredEntry && (registeredEntry.invalidated || this.sessions.get(targetId)?.session !== session)) return null;
          if (probe?.exceptionDetails || !probe?.result?.value || typeof probe.result.value !== 'object') return null;
          const v = probe.result.value;
          if (v.avatar) return null;
          if (checkDocToken && v.sameDoc !== true) return null;
          if (requiresMounted && !v.mounted) return null;
          const checkedUrl = String(v.url || candidateUrl || '');
          const checkedTitle = String(v.title || curTitle || '');
          if (!isOfficialCodexTargetPage({ ...page, url: checkedUrl, title: checkedTitle }, this.targetMatcher, port)) {
            return null;
          }
          return {
            url: String((checkDocToken ? (v.url || candidateUrl) : (candidateUrl || v.url)) || ''),
            title: checkedTitle
          };
        } catch {
          return null;
        }
      };

      const probeLiveUiThread = async (expectedCtxId, verifiedUrl = '') => {
        if (this.stopped || gen !== this.generation || session.closed || docInvalidated) {
          return { ok: false, uiThread: null };
        }
        if (registeredEntry && (registeredEntry.invalidated || this.sessions.get(targetId)?.session !== session)) {
          return { ok: false, uiThread: null };
        }
        const probeTimeout = Math.min(this.commandTimeoutMs, 1000);
        try {
          const uiProbe = await session.send('Runtime.evaluate', this._evalParams(
            this._buildDomUiThreadProbeExpr(),
            expectedCtxId,
            { returnByValue: true, silent: true }
          ), probeTimeout);
          if (uiProbe?.exceptionDetails) return { ok: false, uiThread: null };
          if (uiProbe?.result?.value && typeof uiProbe.result.value === 'object') {
            const norm = this._normalizeUiThreadInfo(uiProbe.result.value);
            if (norm) return { ok: true, uiThread: norm };
          }
          return { ok: true, uiThread: this._extractUiThreadFromUrl(verifiedUrl) };
        } catch {
          return { ok: false, uiThread: null };
        }
      };

      const verifyAndResumeIfSameDoc = async (seq, candidateUrl = '') => {
        try {
          const cur = registeredEntry;
          if (!cur || cur.invalidated || session.closed || this.stopped || gen !== this.generation) return;
          if (this.sessions.get(targetId)?.session !== session) return;
          if (!cur.loadingPaused || seq !== cur.loadingEventSeq) return;
          cur.loadingVerifyInFlight = seq;
          const verified = await verifyLiveDocument(
            cur.mainFrameId,
            cur.mainLoaderId,
            cur.mainContextId,
            cur.docToken,
            cur.trackDocToken,
            cur.requiresMounted,
            candidateUrl
          );
          if (cur.invalidated || session.closed || this.stopped || gen !== this.generation) return;
          if (this.sessions.get(targetId)?.session !== session) return;
          if (!cur.loadingPaused || seq !== cur.loadingEventSeq) return;
          if (!verified) {
            invalidateActiveEntry();
            return;
          }
          const uiRes = await probeLiveUiThread(cur.mainContextId, verified.url || candidateUrl || cur.url);
          if (cur.invalidated || session.closed || this.stopped || gen !== this.generation) return;
          if (this.sessions.get(targetId)?.session !== session) return;
          if (!cur.loadingPaused || seq !== cur.loadingEventSeq) return;
          if (!uiRes.ok) {
            invalidateActiveEntry();
            return;
          }
          let uiChanged = false;
          if (uiRes.uiThread) {
            uiChanged = this.setTargetUiThread(targetId, uiRes.uiThread, { releaseLock: false });
          }
          this._clearEntryTimers(cur);
          cur.loadingPaused = false;
          cur.loadingPausedSince = 0;
          cur.navigating = false;
          cur.loadingVerifyInFlight = 0;
          if (verified.url) cur.url = verified.url;
          if (verified.title) cur.title = verified.title;
          const pendingSnap = cur.pendingSnapshotResume;
          cur.pendingSnapshotResume = null;
          if ((uiChanged || pendingSnap) && this._isEntryPushable(cur)) {
            try {
              let snap = null;
              if (pendingSnap?.isBuilder && typeof pendingSnap.builder === 'function') {
                snap = pendingSnap.builder(targetId, cur);
              } else if (typeof this.snapshotBuilder === 'function') {
                snap = this.snapshotBuilder(targetId, cur);
              } else if (pendingSnap) {
                snap = this.latestSnapshot;
              }
              if (snap) {
                if (targetId === this.primaryTargetId && (pendingSnap?.isBuilder || typeof this.snapshotBuilder === 'function')) {
                  this.latestSnapshot = snap;
                }
                this.pushSnapshotTo(targetId, snap, Boolean(pendingSnap?.force || (uiChanged && cur.drawerOpen)));
              }
            } catch {}
          }
        } catch {}
      };

      const pauseEntryForLoading = () => {
        const cur = registeredEntry;
        if (!cur || cur.invalidated || session.closed || this.stopped || gen !== this.generation) return;
        if (this.sessions.get(targetId)?.session !== session) return;
        if (!cur.loadingPaused) cur.loadingPausedSince = Date.now();
        cur.loadingPaused = true;
        cur.navigating = true;
        cur.loadingEventSeq += 1;
        cur.loadingVerifyInFlight = 0;
        if (!cur.loadingPauseTimer) {
          const elapsed = cur.loadingPausedSince ? Math.max(0, Date.now() - cur.loadingPausedSince) : 0;
          const remaining = Math.max(1, this.loadingPauseTimeoutMs - elapsed);
          cur.loadingPauseTimer = setTimeout(() => {
            cur.loadingPauseTimer = null;
            if (!cur.invalidated && cur.loadingPaused) {
              invalidateActiveEntry();
            }
          }, remaining);
        }
      };

      const settleAttachLoading = async (requiresMounted) => {
        const startedAt = Date.now();
        while (attachLoadPaused) {
          if (isStale()) return false;
          const seq = attachLoadSeq;
          if (attachLoadSettledSeq < seq) {
            const remaining = this.loadingPauseTimeoutMs - Math.max(0, Date.now() - startedAt);
            if (remaining <= 0) return false;
            const settled = await new Promise(resolve => {
              let done = false;
              const finish = ok => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                if (attachWaitWake === onWake) attachWaitWake = null;
                resolve(ok);
              };
              const onWake = () => finish(true);
              const timer = setTimeout(() => finish(false), remaining);
              attachWaitWake = onWake;
              if (isStale() || attachLoadSettledSeq >= seq) finish(true);
            });
            if (isStale()) return false;
            if (attachLoadSeq !== seq) continue;
            if (!settled) return false;
          }
          const verified = await verifyLiveDocument(
            mainFrameId,
            mainLoaderId,
            mainContextId,
            docToken,
            trackDocToken,
            requiresMounted,
            attachSameDocUrl
          );
          if (isStale()) return false;
          if (attachLoadSeq !== seq) continue;
          if (!verified) return false;
          if (verified.url) {
            liveUrl = verified.url;
            attachSameDocUrl = verified.url;
          }
          if (verified.title) liveTitle = verified.title;
          attachLoadPaused = false;
          return true;
        }
        return !isStale();
      };

      session.on('close', wakeAttachWait);

      // Register lifecycle, execution-context & binding listeners BEFORE Runtime.enable / injectScript
      // so initial setUiThread is never missed and any real main-document navigation immediately invalidates the entry.
      session.on('Runtime.executionContextCreated', ev => {
        const ctx = ev?.context;
        if (!ctx || !ctx.auxData?.isDefault) return;
        if (!mainFrameId || ctx.auxData?.frameId === mainFrameId) {
          if (registeredEntry) {
            if (registeredEntry.mainContextId != null && ctx.id !== registeredEntry.mainContextId) {
              invalidateActiveEntry();
            }
          } else if (mainContextId != null && ctx.id !== mainContextId) {
            markAttachInvalidated();
          } else {
            mainContextId = ctx.id;
            record.mainContextId = ctx.id;
          }
        }
      });
      session.on('Runtime.executionContextDestroyed', ev => {
        const curCtxId = registeredEntry ? registeredEntry.mainContextId : mainContextId;
        if (curCtxId != null && ev?.executionContextId === curCtxId) {
          if (registeredEntry) invalidateActiveEntry();
          else markAttachInvalidated();
        }
      });
      session.on('Runtime.executionContextsCleared', () => {
        if (registeredEntry) invalidateActiveEntry();
        else markAttachInvalidated();
      });
      session.on('Page.frameStartedLoading', ev => {
        const curFrameId = registeredEntry ? registeredEntry.mainFrameId : mainFrameId;
        if (curFrameId && ev?.frameId && ev.frameId !== curFrameId) return; // Ignore subframes
        if (registeredEntry) {
          pauseEntryForLoading();
        } else {
          attachLoadPaused = true;
          attachLoadSeq += 1;
          if (!mainFrameId) attachPendingLoadFrames.add(ev?.frameId ? String(ev.frameId) : '');
        }
      });
      session.on('Page.frameStoppedLoading', ev => {
        const curFrameId = registeredEntry ? registeredEntry.mainFrameId : mainFrameId;
        if (!curFrameId) return;
        if (ev?.frameId && ev.frameId !== curFrameId) return; // Ignore subframes
        if (registeredEntry) {
          if (registeredEntry.loadingPaused && registeredEntry.loadingVerifyInFlight !== registeredEntry.loadingEventSeq) {
            void verifyAndResumeIfSameDoc(registeredEntry.loadingEventSeq, '');
          }
        } else if (attachLoadPaused) {
          attachLoadSettledSeq = attachLoadSeq;
          wakeAttachWait();
        }
      });
      session.on('Page.frameNavigated', ev => {
        const frame = ev?.frame;
        if (!frame || frame.parentId) return; // Ignore subframes
        if (registeredEntry) {
          invalidateActiveEntry();
        } else {
          markAttachInvalidated();
        }
      });
      session.on('Page.navigatedWithinDocument', ev => {
        const curFrameId = registeredEntry ? registeredEntry.mainFrameId : mainFrameId;
        if (!curFrameId || ev?.frameId !== curFrameId) return; // Ignore subframes
        const nextUrl = typeof ev?.url === 'string' ? ev.url : '';
        if (nextUrl) {
          const curTitle = registeredEntry ? registeredEntry.title : liveTitle;
          if (!isOfficialCodexTargetPage({ ...page, url: nextUrl, title: curTitle }, this.targetMatcher, port)) {
            if (registeredEntry) invalidateActiveEntry();
            else markAttachInvalidated();
            return;
          }
        }
        if (registeredEntry) {
          if (registeredEntry.loadingPaused) {
            registeredEntry.loadingEventSeq += 1;
            void verifyAndResumeIfSameDoc(registeredEntry.loadingEventSeq, nextUrl);
          } else if (nextUrl) {
            registeredEntry.url = nextUrl;
          }
        } else {
          if (nextUrl) attachSameDocUrl = nextUrl;
          if (attachLoadPaused) {
            attachLoadSettledSeq = attachLoadSeq;
            wakeAttachWait();
          }
        }
      });
      session.on('Runtime.bindingCalled', ev => {
        if (ev?.name !== '__codexPulseSend') return;
        const expectedCtx = registeredEntry ? registeredEntry.mainContextId : mainContextId;
        if (expectedCtx == null || ev.executionContextId == null || ev.executionContextId !== expectedCtx) {
          return; // Strictly require matching main default executionContextId; drop missing/subframe/stale bindings
        }
        let parsed;
        try { parsed = JSON.parse(ev.payload); } catch { return; }
        if (registeredEntry) {
          const cur = this.sessions.get(targetId);
          if (!cur || cur.session !== session || !this._isEntryPushable(cur)) return;
          cur.lastActiveAt = Date.now();
          this.emit('command', parsed, targetId);
        } else if (!docInvalidated && !attachLoadPaused) {
          if (parsed?.type === 'setUiThread') {
            capturedUiThread = {
              threadId: parsed.threadId || null,
              isNewChat: Boolean(parsed.isNewChat),
              title: parsed.title || '', project: parsed.project
            };
          } else if (parsed?.type === 'setSideThread') {
            capturedSideThread = (typeof parsed.threadId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parsed.threadId))
              ? parsed.threadId
              : null;
          } else {
            bufferedInitCommands.push(parsed);
          }
        }
      });

      try {
        await session.connect(this.connectTimeoutMs);
        if (isStale()) {
          await rollback();
          return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
        }

        await session.send('Page.enable');
        if (isStale()) {
          await rollback();
          return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
        }

        const ft = await session.send('Page.getFrameTree');
        mainFrameId = ft?.frameTree?.frame?.id || null;
        mainLoaderId = ft?.frameTree?.frame?.loaderId || null;
        if (attachLoadPaused && mainFrameId && attachPendingLoadFrames.size > 0 && !attachPendingLoadFrames.has(mainFrameId) && !attachPendingLoadFrames.has('')) {
          attachLoadPaused = false;
        }
        attachPendingLoadFrames.clear();
        if (!mainFrameId || isStale()) {
          await rollback();
          if (!mainFrameId) this._recordTargetFail(targetId);
          return { ok: false, reason: !mainFrameId ? 'no-main-frame' : (this.stopped ? 'stopped' : 'stale-attach'), targetId };
        }

        await session.send('Runtime.enable');
        if (mainContextId == null) {
          await new Promise(r => setImmediate(r));
        }
        if (mainContextId == null || isStale()) {
          await rollback();
          if (mainContextId == null) this._recordTargetFail(targetId);
          return { ok: false, reason: mainContextId == null ? 'no-main-context' : (this.stopped ? 'stopped' : 'stale-attach'), targetId };
        }

        // Strict live URL verification on current main frame default execution context
        const pre = await session.send('Runtime.evaluate', this._evalParams(
          `(() => { try { Object.defineProperty(document, '__codexPulseDocToken', { value: ${JSON.stringify(docToken)}, configurable: true }); } catch {} return { url: String(location.href || ""), title: String(document.title || ""), ready: String(document.readyState || ""), avatar: ${AVATAR_OVERLAY_CHECK}, sameDoc: document.__codexPulseDocToken === ${JSON.stringify(docToken)} }; })()`,
          mainContextId,
          { returnByValue: true }
        ));
        if (pre?.exceptionDetails || !pre?.result?.value || typeof pre.result.value !== 'object') {
          await rollback();
          this._recordTargetFail(targetId);
          return { ok: false, reason: 'probe-failed', targetId };
        }
        trackDocToken = pre.result.value.sameDoc === true;
        liveUrl = String(pre.result.value.url || '');
        liveTitle = String(pre.result.value.title || page.title || '');
        if (pre.result.value.avatar || !isOfficialCodexTargetPage({ ...page, url: liveUrl, title: liveTitle }, this.targetMatcher, port)) {
          await rollback();
          return { ok: false, reason: 'target-mismatch', targetId, url: liveUrl };
        }

        // Bind strictly to current main execution context when available (no persistent new-doc binding)
        await session.send('Runtime.addBinding', {
          name: '__codexPulseSend',
          ...(mainContextId != null ? { executionContextId: mainContextId } : {})
        });
        if (isStale()) {
          await rollback();
          return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
        }

        // Single-document injection only (NO Page.addScriptToEvaluateOnNewDocument so navigated pages never auto-inject)
        if (this.injectScript) {
          record.injected = true;
          const evalRes = await session.send('Runtime.evaluate', this._evalParams(
            this.injectScript,
            mainContextId,
            { awaitPromise: false }
          ));
          if (evalRes?.exceptionDetails) {
            const detail = evalRes.exceptionDetails.exception?.description || evalRes.exceptionDetails.text || 'inject-exception';
            await rollback();
            this._recordTargetFail(targetId);
            return { ok: false, reason: 'inject-exception', targetId, detail: String(detail).slice(0, 180) };
          }
          let mounted = false;
          for (let attempt = 0; attempt < 2; attempt++) {
            if (isStale()) {
              await rollback();
              return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
            }
            const probe = await session.send('Runtime.evaluate', this._evalParams(
              `({ url: String(location.href || ""), ready: String(document.readyState || ""), mounted: Boolean(window.__CODEX_PULSE_MOUNTED__), avatar: ${AVATAR_OVERLAY_CHECK} })`,
              mainContextId,
              { returnByValue: true }
            ));
            if (probe?.exceptionDetails || !probe?.result?.value || typeof probe.result.value !== 'object') {
              mounted = false;
              break;
            }
            const v = probe.result.value;
            if (v.avatar || !isOfficialCodexTargetPage({ ...page, url: v.url || '', title: liveTitle }, this.targetMatcher, port)) {
              await rollback();
              return { ok: false, reason: 'target-mismatch', targetId, url: v.url || '' };
            }
            if (v.mounted) { mounted = true; break; }
            if (attempt === 0) await new Promise(r => setTimeout(r, 250));
          }
          if (!mounted) {
            await rollback();
            this._recordTargetFail(targetId);
            return { ok: false, reason: 'mount-failed', targetId, detail: '__CODEX_PULSE_MOUNTED__ remained false or probe failed' };
          }
        }

        // Sync real current UI thread AFTER settling any attach-time loading pause,
        // and re-settle if another same-doc loading pause arrives during the UI probe.
        let needUiProbe = !capturedUiThread || Boolean(attachSameDocUrl);
        let sawAttachLoadPause = false;
        while (!isStale()) {
          if (attachLoadPaused) {
            sawAttachLoadPause = true;
            if (!(await settleAttachLoading(Boolean(this.injectScript)))) {
              await rollback();
              return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
            }
            needUiProbe = true;
          }
          if (needUiProbe && !isStale()) {
            const seqBeforeProbe = attachLoadSeq;
            const uiRes = await probeLiveUiThread(mainContextId, attachSameDocUrl || liveUrl);
            if (isStale()) {
              await rollback();
              return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
            }
            if (attachLoadPaused || attachLoadSeq !== seqBeforeProbe) {
              continue;
            }
            if (!uiRes.ok && sawAttachLoadPause) {
              await rollback();
              return { ok: false, reason: 'stale-attach', targetId };
            }
            if (uiRes.uiThread) capturedUiThread = uiRes.uiThread;
            needUiProbe = false;
          }
          if (!attachLoadPaused) break;
        }
        if (isStale()) {
          await rollback();
          return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach', targetId };
        }
        if (attachSameDocUrl) liveUrl = attachSameDocUrl;
        if (guardActivePort != null && this.activePort != null && this.activePort !== guardActivePort) {
          await rollback();
          return { ok: false, reason: 'port-switched', targetId };
        }

        const entry = {
          id: targetId,
          session,
          port,
          wsUrl: page.webSocketDebuggerUrl,
          title: liveTitle,
          url: liveUrl,
          mainFrameId,
          mainLoaderId,
          mainContextId,
          docToken,
          trackDocToken,
          requiresMounted: Boolean(this.injectScript),
          verified: true,
          navigating: false,
          loadingPaused: false,
          loadingPausedSince: 0,
          loadingEventSeq: 0,
          loadingVerifyInFlight: 0,
          loadingPauseTimer: null,
          pendingSnapshotResume: null,
          invalidated: false,
          gen,
          lastActiveAt: Date.now(),
          drawerOpen: false,
          uiThread: null,
          sideThreadId: null,
          lockedThreadId: null,
          hydrated: false,
          lastPayload: '',
          lastPushBytes: 0,
          lastHeavy: { trend: '', requests: '', sessionsList: '', tools: '', subagents: '' },
          lastHeavyAt: { trend: 0, requests: 0, sessionsList: 0, tools: 0, subagents: 0 }
        };
        registeredEntry = entry;
        this.sessions.set(targetId, entry);
        this.activePort = port;
        this._clearTargetBackoff(targetId);

        session.on('close', () => {
          this._clearEntryTimers(entry);
          entry.loadingPaused = false;
          entry.loadingPausedSince = 0;
          entry.pendingSnapshotResume = null;
          const cur = this.sessions.get(targetId);
          if (cur && cur.session === session) this.sessions.delete(targetId);
          this.emit('target-closed', { targetId, attachedCount: this.attachedCount });
          if (this.attachedCount === 0) {
            this.activePort = null;
            this.emit('disconnected');
          }
        });

        if (capturedUiThread) {
          this.setTargetUiThread(targetId, capturedUiThread, { releaseLock: false });
        }
        if (capturedSideThread) this.setTargetSideThread(targetId, capturedSideThread);
        if (!this._isEntryPushable(entry) || this.sessions.get(targetId)?.session !== session) {
          await rollback();
          return { ok: false, reason: 'stale-attach', targetId };
        }

        for (const earlyCmd of bufferedInitCommands) {
          if (!this._isEntryPushable(entry)) break;
          this.emit('command', earlyCmd, targetId);
        }

        const initSnap = this.snapshotBuilder ? this.snapshotBuilder(targetId, entry) : this.latestSnapshot;
        if (initSnap) this.pushSnapshotTo(targetId, initSnap, true);
        const info = { targetId, port, title: liveTitle, url: liveUrl, attachedCount: this.attachedCount };
        this.emit('attached', info);
        return { ok: true, ...info };
      } catch (err) {
        await rollback();
        this._recordTargetFail(targetId);
        return { ok: false, reason: 'init-failed', targetId, detail: String(err?.message || err).slice(0, 140) };
      } finally {
        record.cancelWait = null;
        wakeAttachWait();
        if (this.pendingAttaches.get(targetId)?.promise === record.promise) {
          this.pendingAttaches.delete(targetId);
        }
      }
    };

    record.promise = runAttach();
    this.pendingAttaches.set(targetId, record);
    return record.promise;
  }

  async attachOnce({ expectedGen = null } = {}) {
    const gen = expectedGen != null ? expectedGen : this.generation;
    if (this.stopped || gen !== this.generation) return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach' };
    const found = await this.discoverPort();
    if (this.stopped || gen !== this.generation) return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach' };
    if (!found) return { ok: false, reason: 'no-port' };
    const pages = pickTargetPages(found.targets, this.targetMatcher, found.port);
    if (!pages.length) return { ok: false, reason: 'no-page' };
    let firstOk = null;
    let firstErr = null;
    for (const page of pages) {
      if (this.stopped || gen !== this.generation) return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach' };
      const targetId = String(page.id || page.webSocketDebuggerUrl);
      if (this._isTargetInBackoff(targetId)) continue;
      try {
        const r = await this.attachTarget(page, found.port, { expectedGen: gen });
        if (r.ok && !firstOk) firstOk = r;
        else if (!r.ok && !firstErr) firstErr = r;
      } catch (err) {
        if (!firstErr) firstErr = { ok: false, reason: 'connect-failed', detail: String(err?.message || err).slice(0, 140) };
      }
    }
    if (firstOk) return { ...firstOk, attachedCount: this.attachedCount };
    return firstErr || { ok: false, reason: 'no-page' };
  }

  async attachAllNewTargets({ expectedGen = null } = {}) {
    const gen = expectedGen != null ? expectedGen : this.generation;
    if (this.stopped || gen !== this.generation) return 0;
    let found = null;
    const probedPort = isValidTcpPort(this.activePort) ? this.activePort : null;
    if (probedPort !== null) {
      const endpointOpts = await this._buildEndpointVerifyOpts();
      if (this.stopped || gen !== this.generation) return 0;
      if (this.activePort !== null && this.activePort !== probedPort) return 0;
      const verified = await verifyCdpEndpoint(probedPort, endpointOpts);
      if (this.stopped || gen !== this.generation) return 0;
      if (this.activePort !== null && this.activePort !== probedPort) return 0;
      if (verified) found = { port: probedPort, targets: verified.targets };
    }
    if (this.stopped || gen !== this.generation) return 0;
    if (!found) {
      const discovered = await this.discoverPort();
      if (this.stopped || gen !== this.generation || !discovered) return 0;
      if (!isValidTcpPort(discovered.port)) return 0;
      if (this.activePort !== null && this.activePort !== discovered.port) return 0;
      found = { port: discovered.port, targets: discovered.targets };
    }
    const targetPort = isValidTcpPort(found.port) ? found.port : null;
    if (!targetPort) return 0;
    if (this.activePort !== null && this.activePort !== targetPort) return 0;
    const pages = pickTargetPages(found.targets, this.targetMatcher, targetPort);
    let added = 0;
    for (const page of pages) {
      if (this.stopped || gen !== this.generation) break;
      if (this.activePort !== null && this.activePort !== targetPort) break;
      const targetId = String(page.id || page.webSocketDebuggerUrl);
      const existing = this.sessions.get(targetId);
      if (existing && this._isEntryAlive(existing)) continue;
      if (this._isTargetInBackoff(targetId)) continue;
      try {
        const r = await this.attachTarget(page, targetPort, { expectedGen: gen, guardActivePort: targetPort });
        if (r.ok && !r.already) added += 1;
      } catch {}
    }
    return added;
  }

  setSnapshotBuilder(fn) {
    this.snapshotBuilder = typeof fn === 'function' ? fn : null;
  }

  getTargetUiThread(targetId) {
    return this.sessions.get(targetId)?.uiThread || null;
  }

  getTargetLockedThread(targetId) {
    return this.sessions.get(targetId)?.lockedThreadId || null;
  }

  getTargetVisibleContext(targetId) {
    const ctx = this.getTargetQueryContext(targetId);
    if (!ctx?.lockedThreadId) return ctx;
    return {
      isolated:true, lockedThreadId:null, threadId:ctx.uiThreadId, title:ctx.uiTitle,
      isNewChat:ctx.uiIsNewChat || !ctx.uiThreadId, project:ctx.project, sideThreadId:ctx.sideThreadId
    };
  }

  getTargetQueryContext(targetId) {
    const entry = targetId ? this.sessions.get(targetId) : null;
    if (!entry) return null;
    const sideThreadId = entry.sideThreadId || null;
    if (entry.lockedThreadId) {
      const ui = entry.uiThread || null;
      return {
        threadId: entry.lockedThreadId,
        lockedThreadId: entry.lockedThreadId,
        uiThreadId: ui?.threadId || null,
        uiIsNewChat: Boolean(ui?.isNewChat),
        uiTitle: ui?.title || '',
        ...(ui?.project ? { project:ui.project } : {}),
        sideThreadId,
        isNewChat: false,
        title: '',
        isolated: true
      };
    }
    if (entry.uiThread) {
      return {
        threadId: entry.uiThread.threadId || null,
        lockedThreadId: null,
        sideThreadId,
        isNewChat: Boolean(entry.uiThread.isNewChat),
        title: entry.uiThread.title || '',
        ...(entry.uiThread.project ? { project:entry.uiThread.project } : {}),
        isolated: true
      };
    }
    return { threadId: null, lockedThreadId: null, sideThreadId, isNewChat: false, title: '', isolated: false };
  }

  setTargetSideThread(targetId, threadId) {
    const entry = this.sessions.get(targetId);
    if (!entry) return false;
    const nextSide = (typeof threadId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(threadId))
      ? threadId
      : null;
    const changed = (entry.sideThreadId || null) !== nextSide;
    entry.sideThreadId = nextSide;
    if (changed) entry.lastPayload = '';
    return changed;
  }

  setTargetLockedThread(targetId, threadId) {
    const entry = this.sessions.get(targetId);
    if (!entry) return false;
    const nextLock = (typeof threadId === 'string' && /^[0-9a-f-]{16,}$/i.test(threadId)) ? threadId : null;
    const changed = (entry.lockedThreadId || null) !== nextLock;
    entry.lockedThreadId = nextLock;
    if (changed) {
      entry.lastPayload = '';
      if (entry.lastHeavy) {
        entry.lastHeavy.tools = '';
        entry.lastHeavy.subagents = '';
        entry.lastHeavy.uiContext = '';
        if (entry.drawerOpen) entry.lastHeavy.requests = '';
      }
    }
    return changed;
  }

  setTargetUiThread(targetId, info, { releaseLock = true } = {}) {
    const entry = this.sessions.get(targetId);
    if (!entry) return false;
    const next = this._normalizeUiThreadInfo(info);
    const hadLock = Boolean(entry.lockedThreadId);
    if (releaseLock) entry.lockedThreadId = null;
    const prevSig = this._uiThreadSig(entry.uiThread);
    const nextSig = this._uiThreadSig(next);
    entry.uiThread = next;
    const changed = prevSig !== nextSig || (releaseLock && hadLock);
    if (changed) {
      entry.lastPayload = '';
      if (entry.lastHeavy) {
        entry.lastHeavy.tools = '';
        entry.lastHeavy.subagents = '';
        entry.lastHeavy.uiContext = '';
        if (entry.drawerOpen) entry.lastHeavy.requests = '';
      }
    }
    return changed;
  }

  setTargetDrawerOpen(targetId, open) {
    const entry = this.sessions.get(targetId);
    if (!entry) return false;
    const next = Boolean(open);
    const wasOpen = Boolean(entry.drawerOpen);
    entry.drawerOpen = next;
    const snap = this.snapshotBuilder ? this.snapshotBuilder(targetId, entry) : this.latestSnapshot;
    if (next && !wasOpen && snap) {
      this.pushSnapshotTo(targetId, snap, true);
    }
    return true;
  }

  buildTargetSnapshot(entry, snapshot, forceFull = false) {
    const now = Date.now();
    const recordFull = () => {
      for (const k of ['trend', 'requests', 'sessionsList', 'tools', 'subagents', 'uiContext']) {
        entry.lastHeavy[k] = JSON.stringify(snapshot[k] ?? null);
        entry.lastHeavyAt[k] = now;
      }
      entry.lastLiteSessions = null;
      entry.lastUpdatedMap = (snapshot.sessionUpdatedAt && typeof snapshot.sessionUpdatedAt === 'object')
        ? { ...snapshot.sessionUpdatedAt }
        : {};
      entry.hydrated = true;
      return snapshot;
    };
    if (forceFull || !entry.hydrated) return recordFull();

    const out = { ...snapshot, _delta: true };
    for (const k of ['trend', 'requests']) {
      const raw = JSON.stringify(snapshot[k] ?? null);
      if (raw === entry.lastHeavy[k]) {
        delete out[k];
      } else if (!entry.drawerOpen && (now - (entry.lastHeavyAt[k] || 0) < 30000)) {
        delete out[k];
      } else {
        entry.lastHeavy[k] = raw;
        entry.lastHeavyAt[k] = now;
      }
    }

    const toolsRaw = JSON.stringify(snapshot.tools ?? null);
    if (toolsRaw === entry.lastHeavy.tools) {
      delete out.tools;
    } else if (!entry.drawerOpen && snapshot.tools && typeof snapshot.tools === 'object') {
      out.tools = {
        totalCalls: snapshot.tools.totalCalls || 0,
        errorCalls: snapshot.tools.errorCalls || 0,
        recent: Array.isArray(snapshot.tools.recent) ? snapshot.tools.recent.slice(0, 6) : [],
        _lite: true
      };
    } else {
      entry.lastHeavy.tools = toolsRaw;
      entry.lastHeavyAt.tools = now;
    }

    const sessRaw = JSON.stringify(snapshot.sessionsList ?? null);
    if (!entry.drawerOpen && Array.isArray(snapshot.sessionsList)) {
      const liteList = snapshot.sessionsList.map(it => ({
        threadId: it.threadId,
        title: it.title,
        grillTitle: it.grillTitle || null,
        folderName: it.folderName,
        status: it.status,
        ownStatus: it.ownStatus || it.status,
        activePhase: it.activePhase,
        activeToolName: it.activeToolName || '',
        activeToolLabel: it.activeToolLabel || '',
        waitingForInput: Boolean(it.waitingForInput),
        activeSubagentCount: it.activeSubagentCount || 0,
        turnStartedAt: it.turnStartedAt ?? null,
        activeTurnStartedAt: it.activeTurnStartedAt ?? null,
        completedAt: it.completedAt || 0,
        stoppedAt: it.stoppedAt || 0,
        failedAt: it.failedAt || 0,
        statusUpdatedAt: it.statusUpdatedAt || 0,
        lastExecEventAt: it.lastExecEventAt || 0,
        hasError: Boolean(it.hasError),
        isStopped: Boolean(it.isStopped),
        failureDetail: it.failureDetail ? { ...it.failureDetail } : null,
        updatedAt: it.updatedAt || 0
      }));
      const liteRaw = JSON.stringify(liteList);
      if (entry.lastLiteSessions == null ? (sessRaw === entry.lastHeavy.sessionsList) : (liteRaw === entry.lastLiteSessions)) {
        delete out.sessionsList;
      } else {
        out._sessionsLite = true;
        out.sessionsList = liteList;
        entry.lastLiteSessions = liteRaw;
      }
    } else if (sessRaw === entry.lastHeavy.sessionsList && entry.lastLiteSessions == null) {
      delete out.sessionsList;
    } else {
      entry.lastHeavy.sessionsList = sessRaw;
      entry.lastHeavyAt.sessionsList = now;
      entry.lastLiteSessions = null;
    }
    const subRaw = JSON.stringify(snapshot.subagents ?? null);
    if (subRaw === entry.lastHeavy.subagents) {
      delete out.subagents;
    } else {
      entry.lastHeavy.subagents = subRaw;
      entry.lastHeavyAt.subagents = now;
    }
    const uiCtxRaw = JSON.stringify(snapshot.uiContext ?? null);
    if (uiCtxRaw === entry.lastHeavy.uiContext) {
      delete out.uiContext;
    } else {
      entry.lastHeavy.uiContext = uiCtxRaw;
      entry.lastHeavyAt.uiContext = now;
      if (snapshot.uiContext === undefined) out.uiContext = null;
    }
    const curUpd = (snapshot.sessionUpdatedAt && typeof snapshot.sessionUpdatedAt === 'object') ? snapshot.sessionUpdatedAt : {};
    const prevUpd = entry.lastUpdatedMap || {};
    const updDiff = {};
    let updChanged = false;
    for (const [k, v] of Object.entries(curUpd)) {
      if (prevUpd[k] !== v) { updDiff[k] = v; updChanged = true; }
    }
    for (const k of Object.keys(prevUpd)) {
      if (!Object.hasOwn(curUpd, k)) { updDiff[k] = null; updChanged = true; }
    }
    if (updChanged) {
      out.sessionUpdatedAt = updDiff;
      out._updatedAtDelta = true;
      entry.lastUpdatedMap = { ...curUpd };
    } else {
      delete out.sessionUpdatedAt;
    }
    return out;
  }

  pushSnapshotTo(targetId, snapshot, forceFull = false) {
    const entry = this.sessions.get(targetId);
    if (!this._isEntryPushable(entry) || !snapshot) return false;
    const prepared = this.buildTargetSnapshot(entry, snapshot, forceFull);
    const payload = JSON.stringify(prepared);
    if (!forceFull && payload === entry.lastPayload) return true;
    entry.lastPayload = payload;
    entry.lastPushBytes = Buffer.byteLength(payload, 'utf8');
    void entry.session.send('Runtime.evaluate', this._evalParams(
      `window.__codexPulseUpdate&&window.__codexPulseUpdate(${payload});`,
      entry,
      { silent: true }
    )).catch(() => {});
    return true;
  }

  pushSnapshot(snapshotOrBuilder, immediate = false) {
    const isBuilder = typeof snapshotOrBuilder === 'function';
    if (!isBuilder) this.latestSnapshot = snapshotOrBuilder;
    if (this.attachedCount === 0) return;
    const dispatch = (force = false) => {
      this.pushTimer = null;
      if (this.attachedCount === 0) return;
      const cache = new Map();
      for (const [tid, entry] of this.sessions.entries()) {
        if (!this._isEntryPushable(entry)) {
          if (entry && entry.loadingPaused && !entry.invalidated) {
            entry.pendingSnapshotResume = {
              isBuilder,
              builder: isBuilder ? snapshotOrBuilder : null,
              force: Boolean(force || entry.pendingSnapshotResume?.force)
            };
          }
          continue;
        }
        let snap;
        if (isBuilder) {
          const baseKey = entry.lockedThreadId
            ? `lock:${entry.lockedThreadId}`
            : (entry.uiThread ? `ui:${entry.uiThread.threadId || ''}|${entry.uiThread.isNewChat ? '1' : '0'}` : '__default__');
          const uiKey = JSON.stringify([baseKey, this._uiThreadSig(entry.uiThread), entry.sideThreadId || '']);
          if (cache.has(uiKey)) {
            snap = cache.get(uiKey);
          } else {
            snap = snapshotOrBuilder(tid, entry);
            cache.set(uiKey, snap);
          }
          if (tid === this.primaryTargetId && snap) this.latestSnapshot = snap;
        } else {
          snap = this.latestSnapshot;
        }
        if (snap) this.pushSnapshotTo(tid, snap, force);
      }
    };
    if (immediate) { clearTimeout(this.pushTimer); dispatch(true); return; }
    if (!this.pushTimer) this.pushTimer = setTimeout(() => dispatch(false), 400);
  }

  pushEventTo(targetId, eventObj) {
    if (!eventObj) return false;
    const entry = targetId ? (this.sessions.get(targetId) || null) : this._getPrimaryEntry();
    if (!this._isEntryPushable(entry)) return false;
    const targetSession = entry.session;
    const payload = JSON.stringify(eventObj);
    void targetSession.send('Runtime.evaluate', this._evalParams(
      `window.__codexPulseEvent&&window.__codexPulseEvent(${payload});`,
      entry,
      { silent: true }
    )).catch(() => {});
    return true;
  }

  async dispatchShortcutTo(targetId, action, reqId = '') {
    // A vanished or paused primary target must never direct a shortcut into a different window.
    const entry = targetId ? this.sessions.get(targetId) : this._getPrimaryEntry();
    if (!this._isEntryPushable(entry)) return false;
    const targetSession = entry.session;
    if (!targetSession || targetSession.closed) return false;
    const isMac = process.platform === 'darwin';
    if (action === 'openSideChat') {
      const modifiers = isMac ? 5 : 3;
      try {
        await targetSession.send('Input.dispatchKeyEvent', {
          type: 'rawKeyDown', modifiers, key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, nativeVirtualKeyCode: 83
        });
        await targetSession.send('Input.dispatchKeyEvent', {
          type: 'keyUp', modifiers, key: 's', code: 'KeyS', windowsVirtualKeyCode: 83, nativeVirtualKeyCode: 83
        });
        return true;
      } catch {
        return false;
      }
    }
    if (action === 'paste') {
      const modifiers = isMac ? 4 : 2;
      const resolvedId = targetId || entry.id;
      const current = () => !targetSession.closed && this.sessions.get(resolvedId)?.session === targetSession && this._isEntryPushable(this.sessions.get(resolvedId));
      let status = 'not-dispatched';
      try {
        if (reqId) {
          // A delayed binding may arrive after blur, navigation or cancellation.
          const check = await targetSession.send('Runtime.evaluate', this._evalParams(
            `document.hasFocus() && window.__codexPulseApi?.canPaste?.(${JSON.stringify(reqId)})`,
            entry,
            { returnByValue: true, silent: true }
          ));
          if (check?.result?.value !== true || !current()) return false;
        }
        // Even a rejected keyDown may have reached the renderer. Never retry it.
        status = 'unknown';
        await targetSession.send('Input.dispatchKeyEvent', {
          type: 'rawKeyDown',
          modifiers,
          key: 'v',
          code: 'KeyV',
          windowsVirtualKeyCode: 86,
          nativeVirtualKeyCode: 86,
          ...(isMac ? { commands: ['paste'] } : {})
        });
        await targetSession.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          modifiers,
          key: 'v',
          code: 'KeyV',
          windowsVirtualKeyCode: 86,
          nativeVirtualKeyCode: 86
        });
        status = 'dispatched';
        return true;
      } catch {
        return false;
      } finally {
        if (reqId && current()) this.pushEventTo(resolvedId, { type: 'shortcutResult', action, reqId, status });
      }
    }
    return false;
  }

  broadcastEvent(eventObj, excludeTargetId = null) {
    if (!eventObj || this.attachedCount === 0) return false;
    const payload = JSON.stringify(eventObj);
    const expr = `window.__codexPulseEvent&&window.__codexPulseEvent(${payload});`;
    let sent = 0;
    for (const [tid, entry] of this.sessions.entries()) {
      if (excludeTargetId && tid === excludeTargetId) continue;
      if (!this._isEntryPushable(entry)) continue;
      sent += 1;
      void entry.session.send('Runtime.evaluate', this._evalParams(expr, entry, { silent: true })).catch(() => {});
    }
    return sent > 0;
  }

  pushEvent(eventObj, targetId = null) {
    if (targetId) return this.pushEventTo(targetId, eventObj);
    return this.broadcastEvent(eventObj, null);
  }

  async launchOfficialCodexWithDebugPort(opts = {}) {
    const inspectFn = typeof opts.inspectStateFn === 'function' ? opts.inspectStateFn : inspectCodexProcessState;
    const ps = await inspectFn();
    if (ps?.queryFailed) {
      return { launched: false, reason: 'process-probe-failed' };
    }
    if (ps.running) {
      return {
        launched: false,
        reason: ps.hasDebugFlag ? 'already-running-with-debug-port' : 'already-running-without-debug-port'
      };
    }
    return activatePackagedCodex(opts.activateExec);
  }

  evalSafe(expression, { targetId = null } = {}) {
    const entry = targetId ? this.sessions.get(targetId) : this._getPrimaryEntry();
    if (!this._isEntryPushable(entry)) return Promise.resolve(false);
    const targetSession = entry.session;
    return targetSession.send('Runtime.evaluate', this._evalParams(expression, entry, { silent: true })).then(() => true).catch(() => false);
  }

  async teardownTarget(targetId, { timeoutMs = 1200, expectedSession = null } = {}) {
    const entry = this.sessions.get(targetId);
    if (!entry) return false;
    if (expectedSession && entry.session !== expectedSession) return false;
    this._clearEntryTimers(entry);
    this.sessions.delete(targetId);
    entry.verified = false;
    entry.navigating = true;
    entry.loadingPaused = false;
    entry.loadingPausedSince = 0;
    entry.pendingSnapshotResume = null;
    entry.invalidated = true;
    if (entry.session && !entry.session.closed) {
      await this._teardownSessionSafe(entry.session, entry.mainContextId, timeoutMs);
    }
    if (this.attachedCount === 0) this.activePort = null;
    return true;
  }

  async teardownAndStop({ perTargetTimeoutMs = 1200 } = {}) {
    this.stopped = true;
    this.generation += 1;
    clearTimeout(this.pushTimer);
    this.pushTimer = null;
    const pendingList = [...this.pendingAttaches.values()];
    this.pendingAttaches.clear();
    const targets = [...this.sessions.keys()];
    const tasks = [
      ...targets.map(tid => this.teardownTarget(tid, { timeoutMs: perTargetTimeoutMs })),
      ...pendingList.map(async rec => {
        rec.cancelWait?.();
        if (!rec.session || rec.session.closed) return false;
        if (rec.injected) {
          await this._teardownSessionSafe(rec.session, rec.mainContextId, perTargetTimeoutMs);
        } else {
          try { rec.session.close(); } catch {}
        }
        return true;
      })
    ];
    const results = await Promise.allSettled(tasks);
    this.sessions.clear();
    this.activePort = null;
    return {
      total: targets.length,
      tornDown: results.slice(0, targets.length).filter(r => r.status === 'fulfilled' && r.value).length
    };
  }

  async reattach() {
    this.generation += 1;
    const gen = this.generation;
    clearTimeout(this.pushTimer);
    this.pushTimer = null;
    const pendingList = [...this.pendingAttaches.values()];
    this.pendingAttaches.clear();
    const prevEntries = [...this.sessions.values()];
    this.sessions.clear();
    this.activePort = null;
    await Promise.allSettled([
      ...prevEntries.map(entry => {
        this._clearEntryTimers(entry);
        entry.invalidated = true;
        entry.verified = false;
        entry.loadingPaused = false;
        entry.loadingPausedSince = 0;
        entry.pendingSnapshotResume = null;
        return this._teardownSessionSafe(entry.session, entry.mainContextId, 500);
      }),
      ...pendingList.map(rec => {
        rec.cancelWait?.();
        if (!rec.session || rec.session.closed) return Promise.resolve();
        if (rec.injected) return this._teardownSessionSafe(rec.session, rec.mainContextId, 500);
        try { rec.session.close(); } catch {}
        return Promise.resolve();
      })
    ]);
    this.targetFailCounts.clear();
    this.targetBackoffUntil.clear();
    if (this.stopped || gen !== this.generation) return { ok: false, reason: this.stopped ? 'stopped' : 'stale-attach' };
    return this.attachOnce({ expectedGen: gen });
  }

  stop({ perTargetTimeoutMs = 600 } = {}) {
    this.stopped = true;
    this.generation += 1;
    clearTimeout(this.pushTimer);
    this.pushTimer = null;
    const pendingList = [...this.pendingAttaches.values()];
    this.pendingAttaches.clear();
    const prevEntries = [...this.sessions.values()];
    this.sessions.clear();
    this.activePort = null;
    for (const entry of prevEntries) {
      this._clearEntryTimers(entry);
      entry.invalidated = true;
      entry.verified = false;
      entry.loadingPaused = false;
      entry.loadingPausedSince = 0;
      entry.pendingSnapshotResume = null;
      if (entry.session && !entry.session.closed) {
        void this._teardownSessionSafe(entry.session, entry.mainContextId, perTargetTimeoutMs);
      }
    }
    for (const rec of pendingList) {
      rec.cancelWait?.();
      if (!rec.session || rec.session.closed) continue;
      if (rec.injected) {
        void this._teardownSessionSafe(rec.session, rec.mainContextId, perTargetTimeoutMs);
      } else {
        try { rec.session.close(); } catch {}
      }
    }
  }
}

if (require.main === module && process.argv.includes('--launch-verified')) {
  const inj = new CdpInjector();
  void inj.launchOfficialCodexWithDebugPort().then(() => {
    process.exit(0);
  }).catch(() => {
    process.exit(0);
  });
}

module.exports = {
  AVATAR_OVERLAY_CHECK,
  CdpInjector,
  CdpSession,
  candidateDevToolsPortFiles,
  readActivePort,
  discoverPortByProcess,
  verifyCdpEndpoint,
  listCodexProcessIds,
  inspectCodexProcessState,
  prepareDesktopLaunch,
  isCodexDesktopRunning,
  activatePackagedCodex,
  detectCodexAppVersion,
  pickTargetPage,
  pickTargetPages,
  isOfficialCodexUrl,
  isOfficialCodexTargetPage,
  verifyCdpServiceVersion,
  isVerifiedMainDesktopChromeVersion,
  isStrictOfficialChromePageTarget,
  listVerifiedCodexProcessSnapshot,
  isVerifiedCodexDesktopProcess,
  selectCodexProcessCandidates,
  buildCodexProcessQueryScript,
  filterVerifiedCodexDesktopProcesses,
  queryVerifiedCodexDesktopProcesses,
  summarizeCodexProcessState,
  resolveCodexDesktopExeFromInstallLocation,
  spawnDetachedVerified
};
