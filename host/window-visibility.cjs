'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const { listVerifiedCodexProcessSnapshot } = require('./cdp-injector.cjs');

// The installed tray serves the probe over the private parent/child pipes.
// A standalone Node launch has no tray and owns one equivalent worker instead.
function openProbe(allowTray) {
  if (allowTray && process.env.PULSE_TRAY_VISIBILITY === '1' && !process.stdin.isTTY) {
    return { source: process.stdin, sink: process.stdout };
  }
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const child = spawn(ps, ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command',
    "Add-Type -Path .\\window-visibility.cs -ReferencedAssemblies System.Drawing.dll,System.Windows.Forms.dll -ErrorAction Stop; [CodexPulse.WindowVisibility]::Serve([Console]::In,[Console]::Out)"
  ], { cwd: __dirname, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  child.on('error', () => child.stdout.destroy());
  return { source: child.stdout, sink: child.stdin, close: () => child.stdin.end() };
}

function trackVisibility(injector, open = openProbe, snapshot = listVerifiedCodexProcessSnapshot) {
  let pipe, lines, timer, owner = 0, sequence = 0, pendingAt = 0, last = '', lastSent = 0;
  let closed = false, allowTray = true, retry = null, delay = 1000;
  function push(windows) {
    const key = JSON.stringify(windows);
    if (key === last && (!windows.length || Date.now() - lastSent < 2500)) return;
    last = key;
    lastSent = Date.now();
    injector.broadcastEvent({ type: 'windowVisibility', windows });
  }
  function reset() {
    ++sequence;
    clearTimeout(retry);
    clearInterval(timer);
    timer = null;
    owner = pendingAt = 0;
    if (last) push([]);
    last = '';
  }
  function release() {
    const old = pipe;
    pipe = null;
    lines?.close();
    lines = null;
    old?.close?.();
  }
  function recover() {
    reset();
    release();
    if (closed || !injector.attachedCount) return;
    retry = setTimeout(() => attach({ port: injector.activePort }), delay);
    delay = Math.min(30000, delay * 2);
  }
  function sample() {
    if (!injector.attachedCount || !owner) return reset();
    if (pendingAt) {
      if (Date.now() - pendingAt > 4000) recover();
      return;
    }
    pendingAt = Date.now();
    try { pipe.sink.write('PULSE_VIEW ' + owner + '\n'); }
    catch { recover(); }
  }
  function receive(line) {
    const prefix = 'PULSE_VIEW ' + owner + ' ';
    if (!owner || !line.startsWith(prefix)) return;
    pendingAt = 0;
    try {
      const rows = JSON.parse(line.slice(prefix.length));
      if (!Array.isArray(rows) || rows.length > 64 || !rows.every(row =>
        Array.isArray(row) && row.length === 7 && row.every(Number.isSafeInteger))) return push([]);
      // The common case requires no rendering-process traffic after startup.
      delay = 1000;
      push(rows.some(row => row[5]) ? rows : []);
    } catch { push([]); }
  }
  async function attach({ port }) {
    clearTimeout(retry);
    const seq = ++sequence;
    last = '';
    try {
      const info = await snapshot();
      if (closed || seq !== sequence || !injector.attachedCount || port !== injector.activePort) return;
      const owners = info.portOwners.get(port);
      const pid = owners?.size === 1 ? [...owners][0] : null;
      if (!pid || !info.mainPids.has(pid)) return recover();
      if (!pipe) {
        const current = pipe = open(allowTray);
        allowTray = false;
        const failed = () => { if (pipe === current) recover(); };
        lines = createInterface({ input: current.source });
        lines.on('line', receive);
        lines.on('close', failed);
        lines.on('error', failed);
        current.sink.on('error', failed);
      }
      owner = pid;
      pendingAt = 0;
      if (!timer) timer = setInterval(sample, 320);
      sample();
    } catch { if (seq === sequence) recover(); }
  }
  injector.on('attached', attach);
  injector.on('disconnected', reset);
  return () => {
    closed = true;
    injector.off('attached', attach);
    injector.off('disconnected', reset);
    reset();
    release();
  };
}

module.exports = { trackVisibility };
