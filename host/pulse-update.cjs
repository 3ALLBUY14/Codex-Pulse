'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const pkg = require('../package.json');
const releases = 'https://github.com/3ALLBUY14/Codex-Pulse/releases/';
const hosts = new Set(['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']);
const maxZip = 128 * 1024 * 1024;
const day = 86400000;
const trust = fs.readFileSync(path.join(__dirname,'update-public.pem'));
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows','System32/WindowsPowerShell/v1.0/powershell.exe');
const psArgs = ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass'];
function requireValid(ok) { if (!ok) throw Error('invalid-release'); }
function verify(raw, key = trust) {
  requireValid(raw.length <= 16384);
  const {data,signature} = JSON.parse(raw);
  const bytes = Buffer.from(data,'base64');
  requireValid(crypto.verify(null,bytes,key,Buffer.from(signature,'base64')));
  const r = JSON.parse(bytes.toString('utf8'));
  requireValid(r.product === 'codex-pulse' && typeof r.version === 'string' &&
    /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(r.version));
  requireValid(r.tag === 'v'+r.version || r.tag === 'v'+r.version.replace(/\.0$/,''));
  requireValid(r.asset === 'Codex-Pulse-'+r.tag+'-win-x64.zip' && Number.isSafeInteger(r.size) &&
    r.size > 0 && r.size <= maxZip && /^[0-9a-f]{64}$/.test(r.sha256) &&
    typeof r.notes === 'string' && r.notes.length > 0 && r.notes.length <= 1500);
  return r;
}
function newer(version, current = pkg.version) {
  const a = version.split('.').map(Number), b = current.split('.').map(Number);
  return (a[0]-b[0] || a[1]-b[1] || a[2]-b[2]) > 0;
}
function checkArchive(data, release) {
  requireValid(data.length === release.size && crypto.createHash('sha256').update(data).digest('hex') === release.sha256);
}
function transient(error) {
  return error?.retryable || error?.name === 'TimeoutError' ||
    ['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET'].includes(error?.cause?.code || error?.code);
}
async function windowsDownload(url, limit, timeout) {
  // A fresh process resolves the current user's proxy and bypass rules for every
  // hop. Keep proxy selection local to updates, away from the loopback daemon.
  try {
    const {stdout} = await run(powershell,[...psArgs,'-File',path.join(__dirname,'download-update.ps1'),
      String(url),String(limit),String(timeout),[...hosts].join(',')], {
      encoding:'buffer',windowsHide:true,timeout:timeout+2000,maxBuffer:limit
    });
    return stdout;
  } catch (e) {
    const error = Error('download');
    error.retryable = e.code === 75 || e.killed === true;
    throw error;
  }
}
async function fetchDownload(url, limit, timeout, request) {
  const signal = AbortSignal.timeout(timeout);
  for (let i=0; i<6; i++) {
    const u = new URL(url);
    requireValid(u.protocol === 'https:' && hosts.has(u.host) && !u.username && !u.password);
    const res = await request(u,{redirect:'manual', signal, credentials:'omit',cache:'no-store'});
    if ([301,302,303,307,308].includes(res.status) && res.headers.has('location')) {
      await res.body?.cancel();
      url = new URL(res.headers.get('location'),u);
      continue;
    }
    if (res.status !== 200 || Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel();
      throw Object.assign(Error('download'), {retryable:[408,502,503,504].includes(res.status) && !res.headers.has('retry-after')});
    }
    const parts = [];
    let n = 0;
    for await (const chunk of res.body) {
      n += chunk.length;
      requireValid(n <= limit);
      parts.push(chunk);
    }
    return Buffer.concat(parts);
  }
  throw Error('redirects');
}
async function download(url, limit, request) {
  requireValid(Number.isSafeInteger(limit) && limit > 0 && limit <= maxZip);
  const timeout = limit <= 16384 ? 15000 : 120000;
  for (let attempt = 0; ; attempt++) {
    try {
      if (!request && process.platform === 'win32') return await windowsDownload(url,limit,timeout);
      return await fetchDownload(url,limit,timeout,request || fetch);
    } catch (e) {
      if (attempt || !transient(e)) throw e;
      await new Promise(resolve => setTimeout(resolve, 650));
    }
  }
}
async function confirm(release) {
  const {stdout} = await run(powershell,[...psArgs,'-File',path.join(__dirname,'pulse-tray.ps1'),
    '-ConfirmUpdate',release.tag],{windowsHide:true});
  return stdout.trim() === 'Install';
}
async function stage(dir, release, bytes) {
  checkArchive(bytes,release);
  const parent = path.join(dir,'versions');
  fs.mkdirSync(parent,{recursive:true});
  const work = fs.mkdtempSync(path.join(parent,'install-'));
  const zip = path.join(work,release.asset);
  fs.writeFileSync(zip,bytes,{flag:'wx'});
  const folder = 'Codex-Pulse-'+release.tag;
  await run(powershell,[...psArgs,'-File',path.join(__dirname,'extract-update.ps1'),zip,folder,release.sha256],
    {windowsHide:true, timeout:60000});
  const root = path.join(work,folder);
  const meta = JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
  requireValid(meta.name === pkg.name && meta.version === release.version &&
    meta.releaseId === 'codex-pulse-'+release.tag+'-signed');
  requireValid(crypto.createPublicKey(fs.readFileSync(path.join(root,'host/update-public.pem')))
    .equals(crypto.createPublicKey(trust)));
  return root;
}
async function activate(root, result) {
  // The Windows detached console can exit without executing the script.
  // A separate installer must survive the old daemon. Paths stay out of
  // the PowerShell command source, including spaces and shell metacharacters.
  const previous = path.resolve(__dirname,'..');
  const launch = "$ErrorActionPreference='Stop'; " +
    "Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -WindowStyle Hidden " +
    "-ArgumentList ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File \"'+" +
    "(Join-Path $env:PULSE_SWITCH_ROOT 'install.ps1')+'\" -SwitchFrom \"'+$env:PULSE_SWITCH_FROM+'\"')";
  await run(powershell,[...psArgs,'-Command',launch],{cwd:root,windowsHide:true,timeout:12000,
    env:{...process.env,PULSE_SWITCH_ROOT:root,PULSE_SWITCH_FROM:previous}});
  for (let i=0; i<60; i++) {
    let record;
    try { record = JSON.parse(fs.readFileSync(result,'utf8')); } catch {}
    if (record?.current === root && record.previous === previous) {
      requireValid(record.status === 'pending' || record.status === 'ok');
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  throw Error('switch-not-confirmed');
}
function createUpdates(dir, notify, adapters = {}) {
  const file = path.join(dir,'updates.json');
  const result = path.join(dir,'switch.json');
  const read = f => { try { const obj = JSON.parse(fs.readFileSync(f,'utf8')); return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}; } catch { return {}; } };
  const state = read(file) || {};
  const get = adapters.download || download;
  const now = adapters.now || Date.now;
  const parse = data => verify(data,adapters.key);
  const save = () => {
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(file+'.tmp',JSON.stringify(state));
    fs.renameSync(file+'.tmp',file);
  };
  let busy = false, message = '', available, switchedAt = 0, lastResult = '';
  const remember = raw => {
    const r = parse(raw);
    available = newer(r.version) ? r : null;
    state.cached = raw;
  };
  try { remember(state.cached); } catch { delete state.cached; }
  function poll() {
    const r = read(result);
    if (r?.current && r.current !== path.resolve(__dirname,'..') && r.previous !== path.resolve(__dirname,'..')) return;
    if (!r?.time || r.time === lastResult || Math.abs(now()-r.time) > day) return;
    lastResult = r.time;
    if (r.status === 'pending') {
      if (now()-r.time < 120000) { busy = true; switchedAt = r.time; message = '正在切换版本…'; }
      return;
    }
    switchedAt = 0;
    busy = false;
    if (r.reason === 'shortcut' && (r.status === 'rollback' || r.status === 'failed')) {
      const result = r.status === 'rollback' ? '已保留原版。' : '升级未完成，请检查原安装目录。';
      message = result + '请确认桌面快捷方式可写，并检查杀毒软件的拦截记录后重试。';
    } else {
      message = ({ok:'更新完成', rollback:'升级失败，已恢复上一版', failed:'升级未完成，请检查原安装目录'})[r.status] || '';
    }
    notify();
  }
  function snapshot() {
    return {auto:state.auto !== false, busy, message, tag:available?.tag, notes:available?.notes};
  }
  async function command(action) {
    if (busy) return;
    if (action === 'auto') {
      state.auto = state.auto === false;
      try { save(); } catch { state.auto = !state.auto; message = '无法保存检查设置'; }
      notify();
      return;
    }
    if (action === 'daily' && (state.auto === false || now()-Number(state.checked || 0) < day ||
        Number(state.retryAt || 0) > now())) return;
    if (!['daily','check','install'].includes(action)) return;
    busy = true;
    try {
      if (action === 'install') {
        const release = parse(state.cached);
        requireValid(available && newer(release.version) && release.sha256 === available.sha256);
        message = '等待确认'; notify();
        if (!await (adapters.confirm || confirm)(release)) { message = '已取消'; return; }
        message = '正在下载并校验…'; notify();
        const bytes = await get(releases+'download/'+release.tag+'/'+release.asset,release.size);
        checkArchive(bytes, release);
        const root = await (adapters.stage || stage)(dir,release,bytes);
        message = '正在切换版本…'; notify();
        switchedAt = now();
        if (adapters.activate) await adapters.activate(root);
        else await activate(root,result);
      } else {
        message = action === 'daily' ? '' : '检查中…'; notify();
        const data = await get(releases+'latest/download/pulse-update.json',16384);
        remember(data.toString('utf8'));
        state.checked = now();
        delete state.retryAt;
        delete state.failures;
        save();
        message = available ? '' : '已是最新版';
      }
    } catch (error) {
      switchedAt = 0;
      if (action !== 'install') {
        state.failures = Math.min(3, (Number(state.failures) || 0) + 1);
        const delay = transient(error) && state.failures < 3 ? state.failures * 3600000 : day;
        state.retryAt = now() + delay;
        try { save(); } catch { /* Keep the in-memory backoff if storage is unavailable. */ }
      }
      message = action === 'daily' ? '' : action === 'install' ? '安装未完成，已保留当前版' : '检查失败，请检查网络或发布信息';
    } finally {
      busy = Boolean(switchedAt);
      notify();
    }
  }
  function start() {
    poll();
    const tick = () => {
      poll();
      if (switchedAt && now()-switchedAt > 120000) {
        switchedAt = 0; busy = false; message = '未确认升级结果，请检查安装目录'; notify();
      }
    };
    setInterval(()=>{ if (switchedAt) tick(); },3000).unref();
    setTimeout(()=>command('daily'),30000).unref();
    setInterval(()=>command('daily'),3600000).unref();
  }
  return { command, snapshot, start, poll };
}
module.exports = { createUpdates, verify, newer, checkArchive, download, stage };
