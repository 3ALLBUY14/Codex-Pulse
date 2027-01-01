// Codex Pulse v2.0 — Dual-Mode Telemetry (Inline Footer OR Draggable Floating Statusbar),
// Top Composer Git Bar, 2D Sloshing & Bubbling Water Vial, Interactive Crosshair Dual-Curve & Cost/Pace Forecast
(() => {
  'use strict';

  function quotaNotice(error, hasData, source) {
    if (!error) return '';
    if (error === 'denied' && hasData && source === 'session') return '系统拒绝启动额度查询。当前额度来自会话记录，点「刷新」可重试。';
    const message = error === 'denied' ? '系统拒绝启动额度查询，请检查 Codex 运行权限后重试。' : '暂时无法读取官方额度，请稍后刷新。';
    return message + (hasData ? '当前显示上次可用数据。' : '');
  }

  const isSafeTaskId = id => typeof id === 'string' && /^[a-zA-Z0-9_.:-]{1,96}$/.test(id.trim());
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));
  const ic = (name, size = 13) => window.__CodexPulseIcons?.ic(name, size) || '';

  // Same geometry in the composer and the compact dock, including terminal states.
  const stepBadges = {
    done:['ptp-done-svg','prds-ok','已完成','<path d="M6.7 12.3l3.5 3.4 7.3-7.5" stroke-width="3.05"/>'],
    active:['ptp-spin-dual','prds-spin','进行中','<circle cx="12" cy="12" r="10" stroke-width="1.9" opacity=".42"/><circle class="ptp-core" cx="12" cy="12" r="5.5" fill="currentColor" stroke="none"/>'],
    pending:['ptp-pend','prds-pend','待执行','<circle cx="12" cy="12" r="3.1" fill="currentColor" stroke="none"/>'],
    waiting:['ptp-wait-svg','prds-wait','等待确认','<path d="M9.55 8v8m4.9-8v8" stroke-width="2.8"/>'],
    error:['ptp-err-svg','prds-err','执行失败','<path d="M8.25 8.25l7.5 7.5m0-7.5-7.5 7.5" stroke-width="2.55"/>'],
    stopped:['ptp-stop','prds-stop','已停止','<rect x="7.6" y="7.6" width="8.8" height="8.8" rx="1.55" fill="currentColor" stroke="none"/>']
  };
  function stepBadge(st, dock = false) {
    const [main,small,label,shape] = Object.hasOwn(stepBadges,st) ? stepBadges[st] : stepBadges.pending;
    return `<svg role="img" aria-label="${label}" class="${dock ? small : main}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="11.3" fill="currentColor" stroke="none" opacity=".16"/>${shape}</svg>`;
  }

  const CURRENCIES = {
    usd: { sym: '$', rate: 1, name: 'USD ($)' },
    cny: { sym: '¥', rate: 7.24, name: 'CNY (¥)' },
    eur: { sym: '€', rate: 0.92, name: 'EUR (€)' },
    jpy: { sym: '¥', rate: 154, name: 'JPY (円)' }
  };

  function fmtTok(n, unit = 'm') {
    const v = Number(n);
    if (!Number.isFinite(v) || v < 0) return '—';
    if (unit === 'wan') {
      if (v >= 1e8) return (v / 1e8).toFixed(2) + '亿';
      if (v >= 1e4) return (v / 1e4).toFixed(1) + '万';
      return Math.round(v).toLocaleString('zh-CN');
    }
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return Math.round(v).toLocaleString('zh-CN');
  }

  function fmtCost(usd, currency = 'usd') {
    const c = CURRENCIES[currency] || CURRENCIES.usd;
    const val = (Number(usd) || 0) * c.rate;
    if (currency === 'jpy') return `${c.sym}${Math.round(val).toLocaleString('zh-CN')}`;
    if (val >= 100) return `${c.sym}${val.toFixed(1)}`;
    if (val >= 1) return `${c.sym}${val.toFixed(2)}`;
    if (val >= 0.01) return `${c.sym}${val.toFixed(3)}`;
    return `${c.sym}${val.toFixed(2)}`;
  }

  function fmtReset(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const diff = ms - Date.now();
    if (diff <= 0) return '即将刷新';
    const mins = Math.max(1, Math.round(diff / 60000));
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    if (h < 24) return `${h}h ${mins % 60}m`;
    return `${Math.floor(h / 24)}d ${h % 24}h`;
  }

  function speedBadge(tps) {
    const v = Number(tps);
    if (!Number.isFinite(v) || v <= 0) return { tone: 'idle', label: '待命' };
    if (v >= 60) return { tone: 'fast', label: '流畅' };
    if (v >= 25) return { tone: 'normal', label: '正常' };
    if (v >= 10) return { tone: 'slow', label: '偏慢' };
    return { tone: 'stalled', label: '极慢' };
  }

  function getCtxTier(pct) {
    const p = Number(pct) || 0;
    return p >= 95 ? 'max' : (p >= 85 ? 'boil' : (p >= 70 ? 'warm' : 'calm'));
  }

  function getCtxPalette(isLight) {
    return isLight
      ? ['#2563eb', '#0d9488', '#b45309', '#6d28d9']
      : ['#7aa2f7', '#64d2b4', '#e2b068', '#b794f4'];
  }

  function hexToRgbTuple(hex) {
    const s = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{3,6}$/.test(s)) return null;
    const f = s.length === 3 ? s.split('').map(c => c + c).join('') : s.slice(0, 6);
    const n = parseInt(f, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixRgb(a, b, t) {
    const k = clamp(t, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k)
    ];
  }

  // Scheme A · V1 Haute-Horlogerie: Machined Titanium Bezel + Thick Sapphire Crystal (Directional Gravity Roll + Inertial Slosh + 3-Tier Boiling)
  class PulseCoreMeter {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas?.getContext?.('2d') || null;
      this.fill = 0.32;
      this.targetFill = 0.32;
      this.ratios = [0.22, 0.54, 0.16, 0.08];
      this.critical = false;
      this.tier = 'calm';
      this.isLight = false;
      this.accent = null;
      this.phase = 0;
      this.rollAngle = 0;
      this.rollVel = 0;
      this.sloshAngle = 0;
      this.sloshVel = 0;
      this.hoverTilt = 0;
      this.hoverTarget = 0;
      this.waveAmp = 0;
      this._lastClickDir = 1;
      this._hasInit = false;
      this.bubbles = [];
      this.drops = [];
      this.ripples = [];
      this.raf = 0;
      this.lastAt = 0;
      this.windowVisible = true;
      this.destroyed = false;
      this._syncBubbles(4);
    }

    adoptState(prev) {
      if (!prev) return;
      this.fill = prev.fill;
      this.phase = prev.phase;
      this.rollAngle = prev.rollAngle;
      this.rollVel = prev.rollVel;
      this.sloshAngle = prev.sloshAngle;
      this.sloshVel = prev.sloshVel;
      this.hoverTilt = prev.hoverTilt;
      this.hoverTarget = prev.hoverTarget;
      this.waveAmp = prev.waveAmp;
      this._lastClickDir = prev._lastClickDir;
      this._hasInit = true;
      if (Array.isArray(prev.bubbles) && prev.bubbles.length && prev.bubbles[0]?.nx !== undefined) this.bubbles = prev.bubbles;
      if (Array.isArray(prev.drops) && prev.drops.length) this.drops = prev.drops;
    }

    _spawnBubble(randomY = false) {
      const boiling = this.tier === 'boil' || this.tier === 'max' || this.critical;
      const warm = this.tier === 'warm';
      const z = Math.random();
      const nx = ((Math.random() + Math.random()) - 1) * 0.84;
      return {
        nx,
        z,
        y: randomY ? (0.04 + Math.random() * 0.90) : (Math.random() * 0.08),
        r: boiling
          ? (0.78 + Math.pow(z, 1.35) * 2.55)
          : (warm ? (0.72 + Math.pow(z, 1.2) * 1.68) : (0.62 + z * 1.18)),
        spd: boiling
          ? (0.28 + z * 0.46)
          : (warm ? (0.16 + z * 0.22) : (0.08 + z * 0.11)),
        ph: Math.random() * Math.PI * 2,
        wob: boiling ? (1.1 + Math.random() * 1.6) : (warm ? (0.65 + Math.random() * 0.85) : (0.38 + Math.random() * 0.55))
      };
    }

    _syncBubbles(target) {
      while (this.bubbles.length < target) this.bubbles.push(this._spawnBubble(true));
      if (this.bubbles.length > target) this.bubbles.length = target;
      this.bubbles.sort((a, b) => (a.z || 0) - (b.z || 0));
    }

    setState({ fill, ratios, critical, isLight, tier, accent }) {
      const nextFill = clamp(fill, 0.03, 0.99);
      const nextTier = tier || (critical ? 'boil' : getCtxTier(nextFill * 100));
      if (this._hasInit && Math.abs(nextFill - this.targetFill) > 0.008) {
        this.waveAmp = Math.min(4.2, this.waveAmp + 1.4);
      }
      this.targetFill = nextFill;
      if (!this._hasInit) { this.fill = nextFill; this._hasInit = true; }
      if (Array.isArray(ratios) && ratios.length === 4) this.ratios = ratios;
      this.tier = nextTier;
      this.critical = Boolean(critical || nextTier === 'boil' || nextTier === 'max');
      this.isLight = Boolean(isLight);
      if (accent !== undefined) this.accent = accent || null;
      this._syncBubbles(this.critical ? 18 : (nextTier === 'warm' ? 10 : 5));
      this.draw();
      if (this.windowVisible && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) this.wake();
    }

    setPlayback(visible, cap) {
      this.fpsCap = cap;
      this.windowVisible = visible;
      if (!this.windowVisible) {
        if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
      } else if (!this.destroyed && !document.hidden && this.canvas?.isConnected && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        this.wake();
      }
    }

    setHoverTilt(nx = 0) {
      this.hoverTarget = clamp(Number(nx) || 0, -1, 1) * 0.22;
      if (this.windowVisible && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) this.wake();
    }

    impulse(strength = 0.55, dir = 0) {
      const s = clamp(Math.abs(Number(strength) || 0.55), 0.1, 1.5);
      if (dir !== 0) {
        const d = dir > 0 ? 1 : -1;
        this._lastClickDir = d;
        this.rollVel = clamp(this.rollVel + d * (3.1 * s), -5.4, 5.4);
        this.sloshVel = clamp(this.sloshVel - d * (4.4 * s), -7.0, 7.0);
        this.waveAmp = Math.min(5.2, this.waveAmp + 2.5 * s);
        const dropCount = this.critical ? 4 : 3;
        for (let i = 0; i < dropCount; i++) {
          this.drops.push({
            x: (Math.random() - 0.5) * 26 + d * 6,
            y: 0,
            vx: -d * (14 + Math.random() * 20) + (Math.random() - 0.5) * 14,
            vy: -(24 + Math.random() * 26) * Math.min(1.2, s),
            r: 1.0 + Math.random() * 1.1,
            life: 1
          });
        }
        if (this.drops.length > 8) this.drops.splice(0, this.drops.length - 8);
      } else {
        this.sloshVel = clamp(this.sloshVel + (Math.random() < 0.5 ? -1 : 1) * (1.1 * s), -4.5, 4.5);
        this.waveAmp = Math.min(3.5, this.waveAmp + 1.1 * s);
      }
      if (this.windowVisible && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) this.wake();
    }

    step(dt) {
      this.fill += (this.targetFill - this.fill) * Math.min(1, dt * 6.5);
      const boiling = this.critical;
      const warm = this.tier === 'warm';
      this.phase += dt * (boiling ? 4.4 : (warm ? 2.8 : 1.75));
      const rollAcc = -28 * this.rollAngle - 4.4 * this.rollVel;
      this.rollVel += rollAcc * dt;
      this.rollAngle = clamp(this.rollAngle + this.rollVel * dt, -0.27, 0.27);
      const sloshAcc = -22 * this.sloshAngle - 3.0 * this.sloshVel - rollAcc * 0.32;
      this.sloshVel += sloshAcc * dt;
      this.sloshAngle = clamp(this.sloshAngle + this.sloshVel * dt, -0.52, 0.52);
      this.hoverTilt += (this.hoverTarget - this.hoverTilt) * Math.min(1, dt * 8);
      this.waveAmp = Math.max(0, this.waveAmp * Math.exp(-dt * 1.85));

      const bBoost = 1 + Math.abs(this.sloshVel) * 0.22;
      let respawned = false;
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        b.y += b.spd * bBoost * dt;
        if (b.y >= 0.99) {
          if (boiling && b.r > 1.35 && this.ripples.length < 6) {
            const rx = (b.nx || 0) * 24 + Math.sin(this.phase * 1.6 + b.ph) * b.wob;
            this.ripples.push({ x: rx, r: 1.0, maxR: 4.4 + b.r * 1.5, life: 1 });
          }
          this.bubbles[i] = this._spawnBubble(false);
          respawned = true;
        }
      }
      if (respawned) this.bubbles.sort((a, b) => (a.z || 0) - (b.z || 0));
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i];
        d.vy += 98 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt * 1.5;
        if (d.life <= 0 || d.y > 10) this.drops.splice(i, 1);
      }
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += dt * 15;
        rp.life -= dt * 2.4;
        if (rp.life <= 0) this.ripples.splice(i, 1);
      }
    }

    draw() {
      if (!this.windowVisible || document.hidden) return;
      const c = this.canvas, ctx = this.ctx;
      if (!ctx) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = 112, H = 112;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
        c.style.width = W + 'px'; c.style.height = H + 'px';
      }
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cx = W / 2, cy = H / 2;
      const rBezel = 50.5, rGroove = 42.2, rLens = 33.2;
      const boiling = this.critical;
      const warm = this.tier === 'warm';
      const rollShift = Math.sin(this.rollAngle) * 3.4;
      const rgbStr = (arr, a) => `rgba(${arr[0]},${arr[1]},${arr[2]},${a})`;

      // Compute calm liquid palette (Sapphire Thermal base + optional soft ChromaSync harmony)
      const acRgb = (!boiling && !warm && this.accent) ? hexToRgbTuple(this.accent) : null;
      const cTop = acRgb ? mixRgb(this.isLight ? [96, 165, 250] : [138, 186, 255], mixRgb(acRgb, [255, 255, 255], 0.25), 0.62) : (this.isLight ? [96, 165, 250] : [138, 186, 255]);
      const cMid = acRgb ? mixRgb(this.isLight ? [37, 99, 235] : [68, 118, 218], acRgb, 0.72) : (this.isLight ? [37, 99, 235] : [68, 118, 218]);
      const cBot = acRgb ? mixRgb(this.isLight ? [23, 55, 148] : [24, 44, 104], mixRgb(acRgb, [10, 14, 28], 0.56), 0.70) : (this.isLight ? [23, 55, 148] : [24, 44, 104]);
      const cCst = acRgb ? mixRgb([255, 255, 255], acRgb, 0.35) : (this.isLight ? [191, 219, 254] : [165, 220, 255]);

      // 0. Soft ambient drop shadow / thermal glow under watch case
      const shG = ctx.createRadialGradient(cx + rollShift, cy + 3.5, 26, cx + rollShift, cy + 3.5, 55);
      shG.addColorStop(0, boiling ? 'rgba(225,29,72,0.34)' : (warm ? 'rgba(217,119,6,0.20)' : (this.isLight ? 'rgba(24,24,27,0.14)' : 'rgba(0,0,0,0.62)')));
      shG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shG;
      ctx.beginPath(); ctx.arc(cx + rollShift, cy + 3.5, 55, 0, Math.PI * 2); ctx.fill();

      // 1. Machined Brushed Titanium Watch Case (rolls smoothly on click!)
      ctx.save();
      ctx.translate(cx + rollShift, cy);
      ctx.rotate(this.rollAngle);

      // Conic lathe-brushed titanium bezel sheen
      let tiFill;
      if (typeof ctx.createConicGradient === 'function') {
        tiFill = ctx.createConicGradient(-Math.PI * 0.72, 0, 0);
        if (this.isLight) {
          tiFill.addColorStop(0.00, '#f8f8fa'); tiFill.addColorStop(0.18, '#d4d6de');
          tiFill.addColorStop(0.36, '#fbfbfc'); tiFill.addColorStop(0.54, '#bfc4d0');
          tiFill.addColorStop(0.74, '#eceef2'); tiFill.addColorStop(0.90, '#c8cdd8');
          tiFill.addColorStop(1.00, '#f8f8fa');
        } else {
          tiFill.addColorStop(0.00, '#3a3f4e'); tiFill.addColorStop(0.16, '#1a1c24');
          tiFill.addColorStop(0.34, '#323746'); tiFill.addColorStop(0.52, '#14161d');
          tiFill.addColorStop(0.72, '#2c313f'); tiFill.addColorStop(0.88, '#171921');
          tiFill.addColorStop(1.00, '#3a3f4e');
        }
      } else {
        tiFill = this.isLight ? '#e4e6ed' : '#252935';
      }
      ctx.beginPath(); ctx.arc(0, 0, rBezel, 0, Math.PI * 2);
      ctx.fillStyle = tiFill; ctx.fill();

      // Outer 45-deg diamond-cut chamfer catchlight & lower shadow
      const chG = ctx.createLinearGradient(-rBezel, -rBezel, rBezel, rBezel);
      chG.addColorStop(0, this.isLight ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.34)');
      chG.addColorStop(0.45, this.isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.04)');
      chG.addColorStop(1, this.isLight ? 'rgba(24,24,27,0.24)' : 'rgba(0,0,0,0.75)');
      ctx.beginPath(); ctx.arc(0, 0, rBezel - 0.6, 0, Math.PI * 2);
      ctx.strokeStyle = chG; ctx.lineWidth = 1.2; ctx.stroke();

      // Carved dark jewel channel + 4-segment composition luminous arc
      ctx.beginPath(); ctx.arc(0, 0, rGroove, 0, Math.PI * 2);
      ctx.strokeStyle = this.isLight ? 'rgba(24,24,27,0.12)' : 'rgba(0,0,0,0.58)';
      ctx.lineWidth = 5.2; ctx.stroke();
      const cols = boiling
        ? (this.isLight ? ['#be123c', '#e11d48', '#b45309', '#9f1239'] : ['#f43f5e', '#fb7185', '#f59e0b', '#fda4af'])
        : getCtxPalette(this.isLight);
      const totalSpan = Math.PI * 2 * clamp(this.fill, 0.03, 1);
      let cursor = -Math.PI / 2;
      const sumR = this.ratios.reduce((a, b) => a + Math.max(0, b), 0) || 1;
      for (let i = 0; i < 4; i++) {
        const seg = totalSpan * (Math.max(0, this.ratios[i] || 0) / sumR);
        if (seg < 0.02) continue;
        const end = cursor + Math.max(0.02, seg - 0.045);
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, rGroove, cursor, end);
        ctx.strokeStyle = cols[i]; ctx.lineWidth = 6.0; ctx.globalAlpha = this.isLight ? 0.16 : 0.24; ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
        ctx.beginPath(); ctx.arc(0, 0, rGroove, cursor, end);
        ctx.strokeStyle = cols[i]; ctx.lineWidth = 3.0; ctx.lineCap = 'round';
        ctx.stroke();
        cursor += seg;
      }

      // 12 precision diamond-cut horological baton indices
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const maj = i % 3 === 0;
        const r0 = rLens + 2.2, r1 = rLens + (maj ? 5.0 : 3.6);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.strokeStyle = this.isLight
          ? (maj ? 'rgba(24,24,27,0.48)' : 'rgba(24,24,27,0.22)')
          : (maj ? 'rgba(241,245,255,0.55)' : 'rgba(241,245,255,0.20)');
        ctx.lineWidth = maj ? 1.25 : 0.8; ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Stepped inner sapphire bezel chamfer
      ctx.beginPath(); ctx.arc(0, 0, rLens + 1.1, 0, Math.PI * 2);
      const inCh = ctx.createLinearGradient(-rLens, -rLens, rLens, rLens);
      inCh.addColorStop(0, this.isLight ? 'rgba(24,24,27,0.24)' : 'rgba(0,0,0,0.75)');
      inCh.addColorStop(1, this.isLight ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.24)');
      ctx.strokeStyle = inCh; ctx.lineWidth = 1.6; ctx.stroke();

      // 2. Thick-Wall Sapphire Crystal Cavity
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, rLens, 0, Math.PI * 2); ctx.clip();

      const bgG = ctx.createRadialGradient(-8, -10, 3, 0, 4, rLens + 4);
      if (this.isLight) { bgG.addColorStop(0, '#fcfcfd'); bgG.addColorStop(1, '#e1e4ec'); }
      else { bgG.addColorStop(0, '#161b28'); bgG.addColorStop(1, '#06080d'); }
      ctx.fillStyle = bgG;
      ctx.fillRect(-rLens, -rLens, rLens * 2, rLens * 2);

      // Etched 25% / 50% / 75% calibration hairlines
      ctx.strokeStyle = this.isLight ? 'rgba(24,24,27,0.08)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 0.7;
      for (const lv of [0.25, 0.5, 0.75]) {
        const ly = rLens - lv * rLens * 2;
        const hw = lv === 0.5 ? 9 : 5;
        ctx.beginPath(); ctx.moveTo(-hw, ly); ctx.lineTo(hw, ly); ctx.stroke();
      }

      // World-space liquid physics with glass-wall capillary lift
      const effTilt = -this.rollAngle + this.sloshAngle + this.hoverTilt;
      const baseY = rLens - (0.10 + clamp(this.fill, 0.03, 0.99) * 0.80) * (rLens * 2);
      const amp = (boiling ? 2.2 : (warm ? 1.4 : 1.0)) + this.waveAmp;
      const waveY = (x, phOff, ampMul) => {
        const capLift = -Math.pow(Math.min(1, Math.abs(x) / rLens), 3.2) * 2.0;
        return baseY + Math.tan(clamp(effTilt, -0.58, 0.58)) * x + capLift
          + Math.sin(x * 0.12 + this.phase + phOff) * amp * ampMul
          + Math.cos(x * 0.22 - this.phase * 1.35 + phOff) * amp * 0.36 * ampMul;
      };

      // Back translucent wave plane (3D elliptical meniscus top surface!)
      ctx.beginPath();
      for (let x = -rLens - 2; x <= rLens + 2; x += 2) {
        const y = waveY(x, 1.85, 0.72) - 2.4;
        if (x === -rLens - 2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(rLens + 2, rLens + 6); ctx.lineTo(-rLens - 2, rLens + 6); ctx.closePath();
      const topSurfG = ctx.createLinearGradient(0, baseY - 6, 0, baseY + 10);
      if (boiling) {
        topSurfG.addColorStop(0, this.isLight ? 'rgba(244,63,94,0.48)' : 'rgba(253,164,175,0.52)');
        topSurfG.addColorStop(1, 'rgba(225,29,72,0.18)');
      } else if (warm) {
        topSurfG.addColorStop(0, this.isLight ? 'rgba(217,119,6,0.42)' : 'rgba(253,224,155,0.48)');
        topSurfG.addColorStop(1, 'rgba(180,116,42,0.16)');
      } else {
        topSurfG.addColorStop(0, rgbStr(cTop, this.isLight ? 0.44 : 0.46));
        topSurfG.addColorStop(1, rgbStr(cMid, 0.16));
      }
      ctx.fillStyle = topSurfG;
      ctx.fill();

      // Main volumetric luminous liquid body
      ctx.beginPath();
      for (let x = -rLens - 2; x <= rLens + 2; x += 2) {
        const y = waveY(x, 0, 1.0);
        if (x === -rLens - 2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(rLens + 2, rLens + 6); ctx.lineTo(-rLens - 2, rLens + 6); ctx.closePath();
      const liqG = ctx.createRadialGradient(-rLens * 0.25, baseY + 4, 2, 0, rLens * 0.35, rLens * 1.15);
      if (boiling) {
        liqG.addColorStop(0, this.isLight ? 'rgba(244,63,94,0.88)' : 'rgba(251,113,133,0.92)');
        liqG.addColorStop(0.5, this.isLight ? 'rgba(190,18,60,0.92)' : 'rgba(215,32,76,0.90)');
        liqG.addColorStop(1, this.isLight ? 'rgba(110,14,44,0.96)' : 'rgba(92,10,34,0.96)');
      } else if (warm) {
        liqG.addColorStop(0, this.isLight ? 'rgba(217,119,6,0.84)' : 'rgba(242,198,116,0.90)');
        liqG.addColorStop(0.55, this.isLight ? 'rgba(180,83,9,0.88)' : 'rgba(198,132,48,0.90)');
        liqG.addColorStop(1, this.isLight ? 'rgba(114,48,10,0.95)' : 'rgba(116,66,18,0.95)');
      } else {
        liqG.addColorStop(0, rgbStr(cTop, this.isLight ? 0.84 : 0.88));
        liqG.addColorStop(0.52, rgbStr(cMid, this.isLight ? 0.88 : 0.90));
        liqG.addColorStop(1, rgbStr(cBot, 0.96));
      }
      ctx.fillStyle = liqG;
      ctx.fill();

      // Clip interior caustics & crystal optical bubbles strictly to liquid volume
      ctx.save();
      ctx.clip();
      const caust = ctx.createRadialGradient(rLens * 0.22, rLens * 0.72, 2, rLens * 0.14, rLens * 0.62, rLens * 0.78);
      if (boiling) {
        caust.addColorStop(0, 'rgba(255,232,190,0.68)');
        caust.addColorStop(0.45, 'rgba(251,113,133,0.34)');
        caust.addColorStop(1, 'rgba(225,29,72,0)');
      } else if (warm) {
        caust.addColorStop(0, 'rgba(254,243,199,0.58)');
        caust.addColorStop(0.48, 'rgba(245,188,92,0.24)');
        caust.addColorStop(1, 'rgba(180,83,9,0)');
      } else {
        caust.addColorStop(0, rgbStr(cCst, this.isLight ? 0.62 : 0.52));
        caust.addColorStop(0.48, rgbStr(cTop, 0.22));
        caust.addColorStop(1, rgbStr(cMid, 0));
      }
      ctx.fillStyle = caust;
      ctx.fillRect(-rLens, -rLens, rLens * 2, rLens * 2);

      // Refracted glass wall caustic rim along submerged lower arc
      ctx.beginPath();
      ctx.arc(0, 0, rLens - 1.6, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.strokeStyle = boiling ? 'rgba(255,214,220,0.46)' : (warm ? 'rgba(254,243,199,0.46)' : rgbStr(cCst, this.isLight ? 0.58 : 0.46));
      ctx.lineWidth = 2.0; ctx.stroke();

      // Haute-optics hollow refractive rising bubbles (clear center + inner Fresnel depth + opposite caustic crescent + pinpoint glint)
      const bDeepRgb = boiling ? [98, 10, 32] : (warm ? [112, 48, 8] : cBot);
      const bRimRgb = boiling ? [255, 224, 230] : (warm ? [254, 240, 200] : [224, 242, 255]);
      const bCstRgb = boiling ? [255, 212, 198] : (warm ? [255, 236, 178] : cCst);
      for (const b of this.bubbles) {
        const estX = (b.nx || 0) * (rLens * 0.78);
        const surfEst = waveY(estX, 0, 1.0);
        const span = Math.max(4, rLens - 2.5 - surfEst);
        const by = rLens - 2.5 - b.y * span;
        const chord = Math.sqrt(Math.max(0, (rLens - 3.2) * (rLens - 3.2) - by * by));
        const bx = clamp((b.nx || 0) * Math.max(4, chord - 2) + Math.sin(this.phase * 1.55 + b.ph) * b.wob, -chord + 1.5, chord - 1.5);
        const surfY = waveY(bx, 0, 1.0);
        if (by <= surfY + 1.1 || by > rLens - 1.5) continue;

        const fadeIn = Math.min(1, b.y / 0.14);
        const fadeOut = b.y > 0.93 ? Math.max(0, (1 - b.y) / 0.07) : 1;
        const alpha = (0.34 + (b.z || 0.5) * 0.64) * fadeIn * fadeOut;
        if (alpha < 0.04) continue;

        const r = b.r * (0.76 + b.y * 0.28);
        const kiss = b.y > 0.86 ? (b.y - 0.86) / 0.14 : 0;
        const sqX = (1 + Math.max(0, r - 1.5) * 0.048) * (1 + kiss * 0.22);
        const sqY = 1 / sqX;

        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(sqX, sqY);
        ctx.globalAlpha = alpha;

        if (r < 1.25) {
          // Fine champagne micro-effervescence: delicate hollow ring + pinpoint micro-glint
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.strokeStyle = rgbStr(bRimRgb, this.isLight ? 0.52 : 0.58);
          ctx.lineWidth = 0.48; ctx.stroke();
          ctx.beginPath(); ctx.arc(-r * 0.32, -r * 0.32, Math.max(0.24, r * 0.24), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.74)'; ctx.fill();
        } else {
          // 1. Hollow refractive cavity (transparent center, subtle inner Fresnel depth ring ONLY inside)
          const innerG = ctx.createRadialGradient(r * 0.14, r * 0.16, r * 0.12, 0, 0, r);
          innerG.addColorStop(0, 'rgba(0,0,0,0)');
          innerG.addColorStop(0.58, rgbStr(bDeepRgb, this.isLight ? 0.04 : 0.09));
          innerG.addColorStop(0.87, rgbStr(bDeepRgb, this.isLight ? 0.18 : 0.30));
          innerG.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = innerG; ctx.fill();

          // 2. Opposite-side bottom-right refracted caustic crescent (the hallmark of a real hollow liquid bubble)
          ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0.06 * Math.PI, 0.56 * Math.PI);
          ctx.strokeStyle = rgbStr(bCstRgb, this.isLight ? 0.64 : 0.78);
          ctx.lineWidth = Math.max(0.55, r * 0.24); ctx.lineCap = 'round'; ctx.stroke();

          // 3. Whisper-thin Fresnel outer glass rim + crisp upper-left grazing catchlight
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.strokeStyle = rgbStr(bRimRgb, this.isLight ? 0.42 : 0.48);
          ctx.lineWidth = 0.50; ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, r, -0.92 * Math.PI, -0.46 * Math.PI);
          ctx.strokeStyle = 'rgba(255,255,255,0.68)';
          ctx.lineWidth = 0.55; ctx.lineCap = 'round'; ctx.stroke();

          // 4. Razor pinpoint top-left specular catchlight (tiny jewel glint, never milky white fill)
          ctx.save();
          ctx.translate(-r * 0.36, -r * 0.36);
          ctx.rotate(-Math.PI / 4);
          ctx.beginPath();
          ctx.ellipse(0, 0, Math.max(0.32, r * 0.24), Math.max(0.22, r * 0.15), 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
      ctx.restore(); // end liquid clip

      // Razor luminous front meniscus ribbon
      ctx.beginPath();
      for (let x = -rLens - 1; x <= rLens + 1; x += 2) {
        const y = waveY(x, 0, 1.0);
        if (x === -rLens - 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const mG = ctx.createLinearGradient(-rLens, 0, rLens, 0);
      mG.addColorStop(0, 'rgba(255,255,255,0.18)');
      mG.addColorStop(0.28, boiling ? 'rgba(255,235,238,0.92)' : (warm ? 'rgba(254,243,199,0.90)' : 'rgba(236,246,255,0.92)'));
      mG.addColorStop(0.75, boiling ? 'rgba(255,205,214,0.72)' : (warm ? 'rgba(253,224,155,0.68)' : 'rgba(186,218,255,0.74)'));
      mG.addColorStop(1, 'rgba(255,255,255,0.22)');
      ctx.strokeStyle = mG; ctx.lineWidth = 1.45; ctx.stroke();

      // Surface pop ripples (boiling) & splash micro-droplets (click slosh)
      for (const rp of this.ripples) {
        const ry = waveY(rp.x, 0, 1.0);
        ctx.beginPath(); ctx.ellipse(rp.x, ry, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,224,230,${(rp.life * 0.42).toFixed(2)})`;
        ctx.lineWidth = 0.65; ctx.stroke();
      }
      for (const d of this.drops) {
        ctx.beginPath(); ctx.arc(d.x, baseY + d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = boiling ? `rgba(254,205,211,${d.life.toFixed(2)})` : rgbStr(cCst, d.life.toFixed(2));
        ctx.fill();
      }

      ctx.restore(); // end lens clip
      ctx.restore(); // end housing roll transform

      // 3. World-fixed Domed Sapphire Crystal Glare & Cavity Vignette (Zero cartoon dot!)
      ctx.save();
      ctx.translate(cx + rollShift, cy);
      ctx.beginPath(); ctx.arc(0, 0, rLens - 0.4, 0, Math.PI * 2); ctx.clip();

      ctx.save();
      ctx.translate(-rLens * 0.24, -rLens * 0.34);
      ctx.rotate(-0.42);
      ctx.scale(1.22, 0.72);
      const dome = ctx.createRadialGradient(0, 0, 1, 0, 0, rLens * 0.68);
      dome.addColorStop(0, this.isLight ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.26)');
      dome.addColorStop(0.55, this.isLight ? 'rgba(255,255,255,0.24)' : 'rgba(220,234,255,0.08)');
      dome.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = dome;
      ctx.beginPath(); ctx.arc(0, 0, rLens * 0.68, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const rimG = ctx.createLinearGradient(-rLens, -rLens, rLens * 0.4, -rLens * 0.2);
      rimG.addColorStop(0, 'rgba(255,255,255,0)');
      rimG.addColorStop(0.35, this.isLight ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.48)');
      rimG.addColorStop(0.75, this.isLight ? 'rgba(255,255,255,0.32)' : 'rgba(210,228,255,0.14)');
      rimG.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.beginPath(); ctx.arc(0, 0, rLens - 2.3, -Math.PI * 0.86, -Math.PI * 0.22);
      ctx.strokeStyle = rimG; ctx.lineWidth = 1.65; ctx.lineCap = 'round'; ctx.stroke();

      const vig = ctx.createRadialGradient(0, 0, rLens * 0.62, 0, 0, rLens);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(0.84, this.isLight ? 'rgba(24,24,27,0.06)' : 'rgba(0,0,0,0.22)');
      vig.addColorStop(1, this.isLight ? 'rgba(24,24,27,0.22)' : 'rgba(0,0,0,0.62)');
      ctx.fillStyle = vig;
      ctx.fillRect(-rLens, -rLens, rLens * 2, rLens * 2);
      ctx.restore();

      ctx.restore();
    }

    wake() {
      if (this.destroyed || this.raf || document.hidden || !this.windowVisible || !this.canvas?.isConnected) return;
      this.lastAt = performance.now();
      const tick = now => {
        this.raf = 0;
        if (this.destroyed || document.hidden || !this.windowVisible || !this.canvas?.isConnected) return;
        if (window.__CodexPulseSurface.isDrawDue(this, now, Math.min(60, this.fpsCap || 60))) {
          this._lastDrawAt = now;
          const dt = Math.min(0.05, Math.max(0.004, (now - this.lastAt) / 1000));
          this.lastAt = now;
          this.step(dt);
          this.draw();
        }
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }

    destroy() {
      this.destroyed = true;
      if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    }
  }

  function buildInteractiveDualCurve(history, isLight) {
    const pts = Array.isArray(history) ? history.filter(r => Number(r.speed) > 0 || Number(r.tokens) > 0).slice(-24) : [];
    const cSpd = isLight ? '#3b5998' : '#93b4e8';
    const cCache = isLight ? '#15803d' : '#6ee7b7';
    const gridCol = isLight ? 'rgba(24,24,27,0.065)' : 'rgba(255,255,255,0.055)';
    const gridMarkup = `
      <g stroke="${gridCol}" stroke-width="0.7" shape-rendering="crispEdges">
        <line x1="0" y1="16" x2="300" y2="16"/><line x1="0" y1="34" x2="300" y2="34"/><line x1="0" y1="52" x2="300" y2="52"/>
        <line x1="60" y1="0" x2="60" y2="66"/><line x1="120" y1="0" x2="120" y2="66"/><line x1="180" y1="0" x2="180" y2="66"/><line x1="240" y1="0" x2="240" y2="66"/>
      </g>`;
    if (pts.length < 2) {
      return {
        pts: [],
        svg: `<svg viewBox="0 0 300 66" preserveAspectRatio="none" aria-hidden="true">
          ${gridMarkup}
          <path d="M0 46 C44 42 78 31 118 35 S188 22 238 25 S276 16 300 14" fill="none" stroke="${cSpd}" stroke-width="1.8" stroke-dasharray="3 3" opacity=".65"/>
          <path d="M0 26 C52 24 102 28 156 22 S242 18 300 17" fill="none" stroke="${cCache}" stroke-width="1.5" stroke-dasharray="3 3" opacity=".55"/>
        </svg>`
      };
    }
    const maxS = Math.max(...pts.map(p => Number(p.speed) || 0), 60);
    const sx = i => 8 + (i / (pts.length - 1)) * 284;
    const sy = v => 58 - Math.min(1, (Number(v) || 0) / maxS) * 46;
    const cy = v => 58 - clamp(v, 0, 100) / 100 * 46;
    const curve = arr => arr.reduce((acc, [x, y], i) => {
      if (!i) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const [px, py] = arr[i - 1], mx = ((px + x) / 2).toFixed(1);
      return `${acc} C${mx} ${py.toFixed(1)} ${mx} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }, '');
    const sPts = pts.map((p, i) => [sx(i), sy(p.speed)]);
    const cPts = pts.map((p, i) => [sx(i), cy(p.cacheRate ?? 0)]);
    const sPath = curve(sPts), cPath = curve(cPts);
    const [lx, ly] = sPts.at(-1);
    return {
      pts: pts.map((p, i) => ({ ...p, x: sPts[i][0], sy: sPts[i][1], cy: cPts[i][1], idx: i + 1 })),
      svg: `<svg id="pv-dual-svg" viewBox="0 0 300 66" preserveAspectRatio="none">
        <defs><linearGradient id="pv-spd-g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${cSpd}" stop-opacity=".22"/><stop offset="1" stop-color="${cSpd}" stop-opacity="0"/></linearGradient></defs>
        ${gridMarkup}
        <path d="${sPath} L292 64 H8 Z" fill="url(#pv-spd-g)"/>
        <path d="${sPath}" fill="none" stroke="${cSpd}" stroke-width="1.9"/>
        <path d="${cPath}" fill="none" stroke="${cCache}" stroke-width="1.5" opacity=".88"/>
        <line id="pv-xhair" x1="${lx.toFixed(1)}" y1="4" x2="${lx.toFixed(1)}" y2="62" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="2 2"/>
        <circle id="pv-xdot-s" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="3.0" fill="${cSpd}"/>
        <circle id="pv-xdot-c" cx="${cPts.at(-1)[0].toFixed(1)}" cy="${cPts.at(-1)[1].toFixed(1)}" r="2.4" fill="${cCache}"/>
      </svg>`
    };
  }

  // 72-Particle High-Craft 3D Morphing Optical Lens Orb with Magnetic Hover Feedback
  // Platinum-silver luxury palette with depth bloom halos & precision rotating reticle
  class TaskOrbSpinner {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.phase = 'idle';
      this.speed = 0;
      this.isLight = false;
      this.thinkingRgb = null;
      this.phaseAt = performance.now();
      this.spin = 0;
      this.lastTick = 0;
      this.dock = canvas.closest('#pulse-right-dock');
      this.lens = canvas.closest('.prd-orb-lens');
      this.motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      this.onMotion = () => {
        this.impulses.length = 0;
        this.hover.energy = 0;
        this.draw();
        this.wake();
      };
      this.motion?.addEventListener('change', this.onMotion);
      this.impulses = [];
      this.hover = { active: false, x: 0, y: 0, energy: 0 };
      this.hoverWakeUntil = 0;
      this.raf = 0;
      this.fpsCap = 60;
      this.windowVisible = !document.hidden;
      this._lastDrawAt = 0;
      this.destroyed = false;
      this.N = 72;
      this.pts = Array.from({ length: this.N }, (_, i) => {
        const outer = i < 42;
        const idx = outer ? i : (i - 42);
        const cnt = outer ? 42 : 30;
        const a = (idx / cnt) * Math.PI * 2;
        const r = outer ? 19.5 : 14.0;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0 };
      });
      this.draw(performance.now());
    }

    setHover(active, relX = 0, relY = 0) {
      this.hover.active = Boolean(active);
      if (active) {
        this.hover.x = relX;
        this.hover.y = relY;
        this.hoverWakeUntil = performance.now() + 1500;
        this.wake();
      } else {
        this.hoverWakeUntil = performance.now() + 1200;
        this.wake();
      }
    }

    setState({ phase = 'idle', speed = 0, isLight = false, accent = null } = {}) {
      const prev = this.phase;
      this.phase = phase || 'idle';
      this.speed = Number(speed) || 0;
      this.isLight = Boolean(isLight);
      if (accent !== this.accent) {
        this.accent = accent;
        this.thinkingRgb = hexToRgbTuple(accent)?.join(',') || null;
      }
      if (prev !== this.phase) {
        this.phaseAt = performance.now();
        this.spin = 0;
      }
      if (!this.raf || this.lens?.hidden || prev !== this.phase) this.draw(performance.now());
      this.wake();
    }

    triggerImpulse(strength = 1) {
      const now = performance.now();
      this.impulses.push({ start: now, strength: Math.max(0.4, Math.min(1.6, Number(strength) || 1)) });
      if (this.impulses.length > 4) this.impulses.shift();
      this.hoverWakeUntil = Math.max(this.hoverWakeUntil, now + 960);
      this.draw(now);
      this.wake();
      return true;
    }

    isActiveMotion(now) {
      if (this.motion?.matches || this.dock?.hidden) return false;
      if (this.hover.active || now < this.hoverWakeUntil) return true;
      if (this.impulses.some(im => now - im.start < 880)) return true;
      if (['thinking', 'tool', 'generating', 'waiting', 'error'].includes(this.phase)) return true;
      if (this.phase === 'completed' && now - this.phaseAt < 2750) return true;
      if (this.phase === 'idle' && now - this.phaseAt < 5300) return true;
      return false;
    }

    targetPoint(i, t, settled) {
      const ph = this.phase;
      const tau = Math.PI * 2;
      const u = i / (this.N - 1);
      if (ph === 'thinking') {
        // Three interleaved point sets. Keeping each star's longitude as
        // the shell folds into orbits avoids a collapse through the origin.
        const lane = i % 3, k = (Math.floor(i / 3) * 7) % 24;
        const a = tau * k / 24 + lane * tau / 3 + t * 0.58;
        const beat = Math.sin(t * 0.64);
        const orbit = Math.max(0, beat) ** 2;
        const split = Math.min(0, beat) ** 2;
        const lat = 1 - 2 * ((k * 7 + lane * 5) % 24 + 0.5) / 24;
        const r = (18.4 - lane * (1.85 - orbit) + Math.sin(t * 1.7 + a * 2)) * (1 - 0.53 * split);
        const ring = Math.sqrt(1 - lat * lat) * (1 - orbit);
        const x = Math.cos(a) * (ring + orbit) * r + 10.5 * split;
        const y = (lat * (1 - orbit) + Math.sin(a) * 0.36 * orbit) * r;
        const z = Math.sin(a) * (ring + 0.933 * orbit) * r;
        const roll = lane * tau / 3 + 0.36 * t + 0.24 * Math.sin(t * 0.83);
        return {
          x: x * Math.cos(roll) - y * Math.sin(roll),
          y: x * Math.sin(roll) + y * Math.cos(roll), z,
          light: Math.max(0, Math.cos(a - t * 2.25 - lane)) ** 10 * 0.66
        };
      }
      if (ph === 'tool') {
        // Wind and unwind two strands around a travelling scan ring.
        const ring = i >= 60;
        const scan = 0.5 + 0.42 * Math.sin(t * 1.65 + 0.35 * Math.sin(t * 0.63));
        const v = ring ? scan : Math.floor(i / 2) / 29;
        const wave = Math.exp(-80 * (v - scan) ** 2);
        const y = (v - 0.5) * 38;
        const r = ring ? 11.5 + 1.5 * Math.cos(t * 2.4) :
          3.4 + Math.sin(v * Math.PI) * (4.5 + 2.6 * Math.sin(t * 1.03)) + wave * 2.2;
        const a = ring ? i * tau / 12 - t * 1.75 :
          (v - 0.5) * (13 + 5 * Math.cos(t * 0.98)) + t * 3.2 + (i % 2) * Math.PI;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const tilt = 0.31 * Math.sin(t * 0.8);
        return { x: x * Math.cos(tilt) - y * Math.sin(tilt),
          y: y * Math.cos(tilt) + x * Math.sin(tilt) + z * 0.25, z, light: wave * 0.44 };
      }
      if (ph === 'generating') {
        // A wave rolls along the sphere, gathering the dots into four
        // rotating latitudes. Token speed changes velocity, never position.
        const bands = (1 - Math.cos(t * 1.06)) * 0.5;
        const fy = (1 - 2 * u) * (1 - bands) + (0.75 - Math.floor(i / 18) / 2) * bands;
        const wave = Math.max(0, Math.cos(4.3 * fy - t * 3.1)) ** 3;
        const angle = i * 2.39996323 + this.spin + Math.sin(t * 1.3 + fy * 3) * bands * 0.58;
        const r = 17.6 + 2.4 * wave;
        const rad = Math.sqrt(1 - fy * fy) * r;
        const z = Math.sin(angle) * rad, y = fy * r;
        const tilt = 0.26 + 0.48 * Math.sin(t * 0.84);
        return { x: Math.cos(angle) * rad, y: y * Math.cos(tilt) - z * Math.sin(tilt),
          z: y * Math.sin(tilt) + z * Math.cos(tilt), light: wave * 0.55 };
      }
      if (ph === 'error') {
        const arm = i % 2 === 0 ? 1 : -1;
        const x = (Math.floor(i / 2) / 35 - 0.5) * 29;
        const wave = Math.max(0, Math.cos(t * 2.4 - x * 0.17)) ** 4;
        return { x, y: x * arm, z: Math.cos(t * 1.2 + x * 0.14) * 3, light: wave * 0.48 };
      }
      const outer = i < 42;
      const f = outer ? i / 42 : (i - 42) / 30;
      const a = f * tau - Math.PI / 2;
      const radius = outer ? 19.5 : 14;
      if (ph === 'completed' && !outer) {
        // The inner ring resolves into a check, then rests with the outer rim.
        const v = (i - 42) / 29;
        const q = settled ? 1 : Math.min(1, Math.max(0, (t - 0.23 - v * 0.46) * 1.6));
        const mix = q * q * (3 - 2 * q);
        const y = v < 0.35 ? 18 * v : 6.3 - (v - 0.35) * 21;
        return { x: Math.cos(a) * radius * (1 - mix) + (v * 20 - 10) * mix,
          y: Math.sin(a) * radius * (1 - mix) + y * mix, z: mix * 3, light: mix * 0.5 };
      }
      const waiting = ph === 'waiting';
      const energy = waiting ? 1 : ph === 'idle' ? 0.5 * Math.max(0, 1 - t / 5) : 0;
      const sign = outer ? 1 : -1;
      const turn = a + sign * t * 0.35 * energy;
      const r = radius + sign * Math.sin(2.1 * t + a * 2) * 1.7 * energy;
      const tilt = energy * sign * 0.68 * Math.sin(t * 0.93);
      return { x: Math.cos(turn) * r, y: Math.sin(turn) * r * Math.cos(tilt),
        z: Math.sin(turn) * r * Math.sin(tilt),
        light: energy * Math.max(0, Math.cos(a - sign * t * 1.68)) ** 8 * 0.75 };
    }

    draw(now = performance.now()) {
      if (!this.windowVisible || document.hidden || this.dock?.hidden) return;
      const ctx = this.ctx;
      if (!ctx || this.destroyed) return;
      // Reveal the lens together with its first frame, including after
      // installation while the entire window was covered.
      if (this.lens?.hidden) this.lens.hidden = false;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const size = 54;
      if (this.canvas.width !== Math.round(size * dpr)) {
        this.canvas.width = Math.round(size * dpr);
        this.canvas.height = Math.round(size * dpr);
        this.canvas.style.width = size + 'px';
        this.canvas.style.height = size + 'px';
      }
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2, cy = size / 2;
      const reduced = Boolean(this.motion?.matches);
      const dt = Math.max(0, Math.min(0.1, (now - this.lastTick) / 1000));
      this.lastTick = Math.max(this.lastTick, now);
      const age = Math.max(0, (now - this.phaseAt) / 1000);
      const t = reduced ? 0 : this.phase === 'completed' ? Math.min(age, 2.4) : age;
      if (this.phase === 'generating' && !reduced) {
        this.spin = (this.spin + dt * (1.05 + Math.min(1.2, Math.max(0, this.speed) / 70))) % (2 * Math.PI);
      }
      this.hover.energy += ((this.hover.active && !reduced ? 1 : 0) - this.hover.energy) * (1 - Math.exp(-10 * dt));

      // Only the default reasoning hue follows the palette. Retain the other phase cues.
      const baseRgb = this.isLight ? '24,24,27' : '236,238,244';
      const toneRgb = this.isLight
        ? (this.phase === 'tool' ? '161,98,7'
          : this.phase === 'waiting' ? '180,83,9'
          : this.phase === 'error' ? '190,18,60'
          : this.phase === 'completed' ? '21,128,61'
          : this.phase === 'generating' ? '51,65,85'
          : this.phase === 'thinking' ? this.thinkingRgb || '67,56,202'
          : baseRgb)
        : (this.phase === 'tool' ? '234,196,120'
          : this.phase === 'waiting' ? '240,188,92'
          : this.phase === 'error' ? '244,114,128'
          : this.phase === 'completed' ? '110,231,183'
          : this.phase === 'generating' ? '196,214,255'
          : this.phase === 'thinking' ? this.thinkingRgb || '180,192,255'
          : baseRgb);

      // Prune expired click shockwave impulses
      this.impulses = this.impulses.filter(im => !reduced && now - im.start < 880);
      let shockRadial = 0;
      let shockBoost = 0;
      for (const im of this.impulses) {
        const u = (now - im.start) / 760;
        if (u >= 0 && u < 1) {
          const wave = Math.sin(u * Math.PI * 2.5) * Math.exp(-3.1 * u) * im.strength;
          shockRadial += wave * 9.2;
          shockBoost = Math.max(shockBoost, (1 - u) * im.strength);
        }
      }
      const compAge = this.phase === 'completed' && !reduced ? age * 1000 : 9999;
      const compCrown = (this.phase === 'completed' && compAge >= 0 && compAge < 1650)
        ? Math.sin((compAge / 1650) * Math.PI)
        : 0;

      // Subtle atmospheric inner lens glow (amplified during cinema shockwave / completion crown)
      const glowA = (this.phase === 'idle' ? (0.04 + this.hover.energy * 0.08) : (this.isLight ? 0.08 : 0.14))
        + shockBoost * (this.isLight ? 0.14 : 0.24) + compCrown * (this.isLight ? 0.12 : 0.20);
      const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 25);
      rg.addColorStop(0, `rgba(${toneRgb}, ${Math.min(0.45, glowA).toFixed(3)})`);
      rg.addColorStop(1, `rgba(${toneRgb}, 0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, 25, 0, Math.PI * 2);
      ctx.fill();

      // Cinema Dual-Ring Click Shockwave & Completion Star-Crown Ripples
      if (!reduced) {
        for (const im of this.impulses) {
          const u1 = (now - im.start) / 680;
          if (u1 > 0 && u1 < 1) {
            const ease1 = 1 - Math.pow(1 - u1, 3);
            ctx.strokeStyle = `rgba(${toneRgb}, ${((1 - u1) * 0.72).toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.arc(cx, cy, 5 + ease1 * 21.5, 0, Math.PI * 2);
            ctx.stroke();
          }
          const u2 = (now - im.start - 110) / 720;
          if (u2 > 0 && u2 < 1) {
            const ease2 = 1 - Math.pow(1 - u2, 3);
            ctx.strokeStyle = `rgba(${baseRgb}, ${((1 - u2) * 0.45).toFixed(3)})`;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.arc(cx, cy, 4 + ease2 * 22.5, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        if (compCrown > 0.02) {
          const uC = compAge / 1650;
          const eC = 1 - Math.pow(1 - uC, 2.4);
          ctx.strokeStyle = `rgba(${toneRgb}, ${(compCrown * 0.56).toFixed(3)})`;
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.arc(cx, cy, 10 + eC * 15.5, 0, Math.PI * 2);
          ctx.stroke();
          if (uC > 0.14) {
            const eC2 = 1 - Math.pow(1 - Math.min(1, (uC - 0.14) / 0.86), 2.2);
            ctx.strokeStyle = `rgba(${baseRgb}, ${(compCrown * 0.34).toFixed(3)})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.arc(cx, cy, 8 + eC2 * 17, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // Delicate rotating watch-bezel reticle arc when active or hovered
      if (this.phase !== 'idle' || this.hover.energy > 0.12) {
        const arcA = this.phase === 'idle' ? 0.22 * this.hover.energy : (this.isLight ? 0.26 : 0.28);
        ctx.strokeStyle = `rgba(${toneRgb}, ${arcA.toFixed(3)})`;
        ctx.lineWidth = 0.85;
        const a0 = t * 0.9;
        ctx.beginPath();
        ctx.arc(cx, cy, 24.5, a0, a0 + Math.PI * 0.42);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, 24.5, a0 + Math.PI, a0 + Math.PI * 1.42);
        ctx.stroke();
      }

      // Time-based easing gives the same silhouettes at 24 and 60 fps.
      const settled = reduced || (this.phase === 'completed' && age >= 2.6) || (this.phase === 'idle' && age >= 5.2);
      const lerpK = settled ? 1 : 1 - Math.exp(-9 * dt);
      const proj = [];
      for (let i = 0; i < this.N; i++) {
        const pt = this.pts[i];
        const tg = this.targetPoint(i, t, settled);
        pt.x += (tg.x - pt.x) * lerpK;
        pt.y += (tg.y - pt.y) * lerpK;
        pt.z += (tg.z - pt.z) * lerpK;

        let dx = pt.x, dy = pt.y, dz = pt.z;
        let boost = (tg.light || 0) + shockBoost * 0.55 + compCrown * 0.35;
        const radialMod = shockRadial + compCrown * (i < 42 ? 3.8 : -1.4);
        if (Math.abs(radialMod) > 0.05) {
          const d0 = Math.hypot(dx, dy, dz) || 1;
          dx += (dx / d0) * radialMod;
          dy += (dy / d0) * radialMod;
          dz += (dz / d0) * radialMod * 0.65;
        }
        if (this.hover.energy > 0.02) {
          const rx = dx - this.hover.x;
          const ry = dy - this.hover.y;
          const dist = Math.hypot(rx, ry);
          if (dist < 22 && dist > 0.01) {
            const f = (1 - dist / 22) * this.hover.energy;
            const push = f * 7.2;
            const swirl = f * 4.0;
            dx += (rx / dist) * push - (ry / dist) * swirl;
            dy += (ry / dist) * push + (rx / dist) * swirl;
            dz += f * 5.8;
            boost = Math.max(boost, f);
          }
        }
        const persp = 64 / Math.max(26, 64 - dz);
        proj.push({ i, sx: cx + dx * persp, sy: cy + dy * persp, z: dz, scale: persp, boost });
      }

      // Constellation hairline edges (in thinking phase or hovered)
      if (this.phase === 'thinking' || this.hover.energy > 0.2) {
        const nodeLim = this.phase === 'thinking' ? 24 : 18;
        const maxD = this.phase === 'thinking' ? 13.5 : 13.0;
        ctx.lineWidth = 0.6;
        for (let a = 0; a < nodeLim; a++) {
          for (let b = a + 1; b < nodeLim; b++) {
            const pa = proj[a], pb = proj[b];
            const d = Math.hypot(pa.sx - pb.sx, pa.sy - pb.sy);
            if (d < maxD) {
              const op = (1 - d / maxD) * (this.phase === 'thinking' ? 0.3 + 0.34 * Math.max(pa.boost, pb.boost) : 0.28 * this.hover.energy);
              ctx.strokeStyle = `rgba(${toneRgb}, ${op.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(pa.sx, pa.sy);
              ctx.lineTo(pb.sx, pb.sy);
              ctx.stroke();
            }
          }
        }
      }

      proj.sort((a, b) => a.z - b.z);
      for (const p of proj) {
        const depthNorm = Math.max(0, Math.min(1, (p.z + 20) / 40));
        let alpha = this.phase === 'idle' ? (0.30 + p.boost * 0.64) : (0.18 + depthNorm * 0.78 + p.boost * 0.24);
        if (this.phase === 'completed') {
          alpha = (p.i >= 42 ? 0.9 : 0.48) + Math.sin(Math.min(1, compAge / 2400) * Math.PI) * 0.42;
        }
        alpha = Math.min(0.98, alpha);
        const focus = Math.max(0, Math.min(1, (depthNorm - 0.62) * 4.2));
        const r = (0.79 + focus * 0.43 + (this.phase === 'thinking' && p.i < 12 ? 0.25 : 0)) * p.scale + p.boost * 0.58;
        const useTone = this.phase !== 'idle' ? (depthNorm > 0.38 || p.boost > 0.18) : (p.boost > 0.2);

        // Soft specular bloom halo on bright foreground particles
        const halo = Math.min(1, focus + p.boost);
        if (!this.isLight && halo > 0.04) {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${toneRgb}, ${(alpha * 0.16 * halo).toFixed(3)})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(0.55, r), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${useTone ? toneRgb : baseRgb}, ${alpha.toFixed(3)})`;
        ctx.fill();
      }
      ctx.restore();
    }

    setPlayback(visible, cap) {
      this.fpsCap = cap;
      const was = this.windowVisible;
      this.windowVisible = visible;
      if (visible) {
        if (!was) this.draw();
        this.wake();
      } else if (this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    wake() {
      if (this.destroyed || this.raf || document.hidden || !this.windowVisible) return;
      const loop = now => {
        this.raf = 0;
        if (this.destroyed || document.hidden || !this.windowVisible || this.dock?.hidden || this.motion?.matches) return;
        if (window.__CodexPulseSurface.isDrawDue(this, now, this.fpsCap)) {
          this._lastDrawAt = now;
          this.draw(now);
        }
        if (this.isActiveMotion(now)) this.raf = requestAnimationFrame(loop);
      };
      if (this.isActiveMotion(performance.now())) this.raf = requestAnimationFrame(loop);
    }

    destroy() {
      this.destroyed = true;
      this.motion?.removeEventListener('change', this.onMotion);
      if (this.raf) cancelAnimationFrame(this.raf);
    }
  }

  function fmtResetClock(ts, nowMs = Date.now()) {
    if (!Number.isFinite(ts) || ts <= 0) return '';
    const dt = new Date(ts);
    const now = new Date(nowMs);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((dayStart(dt) - dayStart(now)) / 86400000);
    if (diffDays === 0) return `今日 ${hh}:${mm}`;
    if (diffDays === 1) return `明日 ${hh}:${mm}`;
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][dt.getDay()];
    return `${wd} ${hh}:${mm}`;
  }

  function fmtCountdown(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '即将重置';
    const totalMin = Math.max(1, Math.round(ms / 60000));
    if (totalMin < 60) return `${totalMin}m`;
    const hrs = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    if (hrs < 24) return mins > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    const remH = hrs % 24;
    return remH > 0 ? `${days}天 ${remH}h` : `${days}天`;
  }

  function fmtRemPrefix(txt) {
    const s = String(txt || '').trim();
    if (!s) return '';
    return s.startsWith('即将') ? s : `剩 ${s}`;
  }

  function describeWindowMeta(w) {
    if (w && w.shortTag && w.fullLabel) {
      return { kind: w.kind || 'weekly', shortTag: w.shortTag, label: w.label || w.fullLabel, fullLabel: w.fullLabel, isShort: w.kind === '5h' || (Number(w.minutes) > 0 && Number(w.minutes) <= 360) };
    }
    const eff = (Number.isSafeInteger(w?.minutes) && w.minutes > 0) ? w.minutes : 10080;
    if (eff <= 360) {
      const hrs = Math.max(1, Math.round(eff / 60));
      return { kind: '5h', shortTag: `${hrs}h`, label: `${hrs} 小时额度`, fullLabel: `${hrs} 小时滚动窗口`, isShort: true };
    }
    if (eff <= 1440) return { kind: 'daily', shortTag: '日', label: '日额度', fullLabel: '24 小时日限额池', isShort: false };
    if (eff <= 11520) return { kind: 'weekly', shortTag: '周', label: '周额度', fullLabel: '7 天周限额池', isShort: false };
    const days = Math.max(14, Math.round(eff / 1440));
    return { kind: 'monthly', shortTag: '月', label: `${days}天额度`, fullLabel: `${days} 天周期限额池`, isShort: false };
  }

  function buildResetPrediction(w, nowMs = Date.now()) {
    if (!w || !Number.isFinite(w.resetsAt)) return null;
    if (w.expired || w.resetsAt <= nowMs) return null;
    const effMin = (Number.isSafeInteger(w.minutes) && w.minutes > 0) ? w.minutes : 10080;
    const meta = describeWindowMeta(w);
    const isShort = meta.isShort;
    const windowMs = effMin * 60 * 1000;
    const remainingMs = Math.max(0, Math.min(windowMs, w.resetsAt - nowMs));
    const base = w.resetPrediction;
    if (base && Number.isFinite(base.safeRate)) {
      return {
        ...base,
        windowKind: base.windowKind || meta.kind,
        shortTag: base.shortTag || meta.shortTag,
        resetClock: fmtResetClock(w.resetsAt, nowMs),
        countdown: fmtCountdown(remainingMs)
      };
    }
    const used = clamp(Number(w.usedPercent ?? w.percent ?? w.used_percent ?? (100 - (w.remainingPercent ?? 100))), 0, 100);
    const remPct = Math.max(0, Math.round((100 - used) * 10) / 10);
    const elapsedMs = Math.max(60000, windowMs - remainingMs);
    const unitMs = isShort ? 3600000 : 86400000;
    const unitLabel = isShort ? '%/h' : '%/天';
    const elapsedUnits = Math.max(1, elapsedMs / unitMs);
    const realRemUnits = remainingMs / unitMs;
    const safeRemUnits = Math.max(0.1, realRemUnits);
    const samplingWindowMs = effMin <= 360 ? 30 * 60 * 1000 : (effMin <= 1440 ? 3 * 3600 * 1000 : (effMin <= 11520 ? 12 * 3600 * 1000 : 24 * 3600 * 1000));
    const samplingUsedLimit = effMin <= 360 ? 15 : (effMin <= 1440 ? 12 : 10);
    const isSampling = elapsedMs < samplingWindowMs && used < samplingUsedLimit;
    const safeRate = Math.round((remPct / safeRemUnits) * 10) / 10;
    const burnRate = used <= 0.5 ? 0 : Math.round((used / elapsedUnits) * 10) / 10;
    let status = 'abundant';
    let projectedRemainAtReset = remPct;
    let gapMinutes = 0;
    let depleteAt = null;
    let depleteClock = null;
    let headline = `重置时预计余 ${Math.round(remPct)}%`;
    let advice = `余量极充裕 · 建议用量 ${safeRate}${unitLabel}`;
    if (isSampling) {
      status = 'sampling';
      projectedRemainAtReset = remPct;
      headline = '新周期采样中 · 余量充裕';
      advice = `建议用量 ${safeRate}${unitLabel}`;
    } else if (burnRate > 0.1) {
      const projUse = burnRate * realRemUnits;
      const applyOk = () => {
        projectedRemainAtReset = Math.max(0, Math.round((remPct - projUse) * 10) / 10);
        status = projectedRemainAtReset >= 25 ? 'abundant' : (projectedRemainAtReset >= 8 ? 'steady' : 'tight');
        headline = `重置时预计余 ${Math.round(projectedRemainAtReset)}%`;
        advice = projectedRemainAtReset >= 25 ? `可放心提速 · 建议用量 ${safeRate}${unitLabel}` : `保持当前节奏 · 建议用量 ${safeRate}${unitLabel}`;
      };
      if (projUse <= remPct) {
        applyOk();
      } else {
        const depAt = nowMs + Math.round((remPct / burnRate) * unitMs);
        if (depAt < w.resetsAt && (w.resetsAt - depAt) >= 60000) {
          depleteAt = depAt;
          gapMinutes = Math.max(1, Math.round((w.resetsAt - depAt) / 60000));
          const gapH = Math.max(1, Math.round(gapMinutes / 60));
          depleteClock = fmtResetClock(depAt, nowMs);
          status = 'depleting';
          projectedRemainAtReset = 0;
          headline = `预计 ${depleteClock} 见底（早于重置 ${gapMinutes < 90 ? gapMinutes + 'm' : gapH + 'h'}）`;
          advice = `降速至 ≤${safeRate}${unitLabel} 可稳撑至重置`;
        } else {
          applyOk();
        }
      }
    }
    return {
      windowKind: meta.kind,
      shortTag: meta.shortTag,
      resetAt: w.resetsAt,
      resetClock: fmtResetClock(w.resetsAt, nowMs),
      countdown: fmtCountdown(remainingMs),
      unitLabel, burnRate, safeRate, sampling: isSampling, status, projectedRemainAtReset,
      depleteAt, depleteClock, gapMinutes, headline, advice
    };
  }

  function nextReset(windows) {
    const now = Date.now();
    const w = windows.filter(w => Number.isFinite(w.resetsAt) && w.resetsAt > now).sort((a,b) => a.resetsAt - b.resetsAt)[0];
    if (!w) return { text: '—', title: '等待同步官方重置时间', pct: 0 };
    const ms = w.resetsAt - now;
    return {
      text: fmtCountdown(ms),
      title: describeWindowMeta(w).label + ' · ' + fmtResetClock(w.resetsAt, now) + ' 重置',
      pct: w.minutes > 0 ? ms / (w.minutes * 60000) * 100 : 0
    };
  }

  // Reorder the actual controls, so Tab navigation follows the visible order.
  // Keep the drag handle and settings button in place on the floating bar.
  function arrangeMetrics(row, keys) {
    const sig = keys.join();
    if (!row || row._order === sig) return;
    row._order = sig;
    const nodes = [...row.querySelectorAll('[data-mkey]')];
    const end = row.querySelector('[data-pfb-open]');
    const gaps = [...row.querySelectorAll('.pio-sep,.pso-sep')];
    for (const el of nodes) el.hidden = !keys.includes(el.dataset.mkey);
    for (let i = 0; i < keys.length; i++) {
      const el = nodes.find(n => n.dataset.mkey === keys[i]);
      if (!el) continue;
      if (i && gaps.length) {
        const gap = gaps.pop();
        gap.hidden = false;
        row.insertBefore(gap, end);
      }
      row.insertBefore(el, end);
    }
    for (const gap of gaps) gap.hidden = true;
  }

  class InlineOpticsController {
    constructor({ shadowRoot, statusCard, onOpenDashboard, onOpenSubagent, onJumpSession, onCommand, onFloatMove, onPopoverOpen, onBuildHandover, onInsertText, onInsertCompact, onManualCompact, getManualCompactState, getCompactIdentity, onRequestGitDiff, onRequestFileDiff, onOpenHistorySearch, onPomodoroToggle, getPomodoroState, onRightDockCollapse, onDockFilesToggle, onOrbClick }) {
      this.shadow = shadowRoot;
      this.statusCard = statusCard || null;
      this.onOpenDashboard = onOpenDashboard;
      this.onOpenSubagent = onOpenSubagent || null;
      this.onJumpSession = onJumpSession || null;
      this.onCommand = onCommand;
      this.onFloatMove = onFloatMove;
      this.onPopoverOpen = onPopoverOpen;
      this.onBuildHandover = onBuildHandover;
      this.onInsertText = onInsertText || null;
      this.onInsertCompact = onInsertCompact;
      this.onManualCompact = onManualCompact || null;
      this.getManualCompactState = getManualCompactState || null;
      this.getCompactIdentity = getCompactIdentity || null;
      this._guardCompactCapture = null;
      this._popoverCompactCapture = null;
      this.onRequestGitDiff = onRequestGitDiff || null;
      this.onRequestFileDiff = onRequestFileDiff || null;
      this.onOpenHistorySearch = onOpenHistorySearch || null;
      this.onPomodoroToggle = onPomodoroToggle || null;
      this.getPomodoroState = getPomodoroState || (() => ({ active: false, remainSec: 0, kind: 'focus' }));
      this.onRightDockCollapse = onRightDockCollapse || null;
      this.onDockFilesToggle = onDockFilesToggle || null;
      this.onOrbClick = onOrbClick || null;
      this.gitDiffData = null;
      this.activeDiffPath = '';
      this.activeDiffLoading = false;
      this.fileDiffData = null;
      this._fileDiffReqId = '';
      this._gitDiffReqId = '';
      this._gitDiffThreadId = '';
      this._gitDiffCwd = '';
      this._fileDiffThreadId = '';
      this._fileDiffCwd = '';
      this._windowVisible = !document.hidden;
      this.fpsCap = 60;
      this._lastTelemetryPhase = 'idle';
      this._lastThreadId = '';
      this._autoCompactVisible = false;
      this._guardDismissedMap = new Map();
      this._lastPostTurnGitAt = 0;
      this._gitReqSeq = 0;
      this._lastGitFetchAt = 0;
      this._dockFilesOpen = false;
      this._dockSubsOpen = null;
      this._lastSubScopeSig = '';
      this._subDoneSeen = new Map();
      this._nextSubEvictAt = 0;
      this._dockBgOpen = null;
      this._lastBgLive = 0;
      this._lastBgUrgent = 0;
      this._dockResetOpen = false;
      this._dockAutoCollapsed = false;
      this._dockTempPeek = false;
      this._dockModalHidden = false;
      this.rightDock = true;
      this.rightDockCollapsed = false;
      this.showInlineBar = true;
      this.showTurnCard = true;
      this._turnCardCollapsed = false;
      this._turnCardUserCollapsed = null;
      this._turnDoneSummaryActive = false;
      this._turnCardDismissed = false;
      this._ptpStickBottom = true;
      this._ptpWasCollapsed = true;
      this._ptpLastSig = '';
      this._lastDockHeight = 0;
      this.turnCardEl = null;
      this._turnDoneTimer = 0;
      this._dockTickTimer = 0;
      this.telemetry = null;
      this.unit = 'm';
      this.currency = 'usd';
      this.barMode = 'inline'; // 'inline' | 'floating'
      this.showGitBar = true;
      this.ctxGuard = true;
      this.quotaWarnPct = 20;
      this.metrics = { speed: true, cache: true, reset: true, context: true, quota: true };
      this.floatPos = { x: -1, y: 12 };
      this.isLight = false;
      this.openKind = '';
      this.anchorBtn = null;
      this.vial = null;
      this.inlineHost = null;
      this.sideHost = null;
      this.sideCompEl = null;
      this.sideThreadId = '';
      this._sideSnap = null;
      this._inlineFitTier = 0;
      this._inlineAutoHidden = false;
      this._inlineFitTimer = 0;
      this._pioItemWidths = { speed: 84, cache: 64, reset: 82, context: 58, quota: 54 };
      this._cachedNativeCtxW = 24;
      this.gitBar = null;
      this.floatBar = null;
      this.ctxGuardEl = null;
      this.guardDismissedKey = '';
      this.guardDismissedPct = 0;
      this._guardNoticeTimer = 0;
      this.curvePts = [];
      this.hasSnapshot = false;
      this.mountedAt = Date.now();
      this._syncTimer = setTimeout(() => { if (!this.hasSnapshot) this.refreshInlineNumbers(); }, 3600);
      this.mountPopover();
      this.mountFloatingBar();
      this.mountContextGuard();
      this.mountRightDock();
      this.injectHostInlineCss();
    }

    injectHostInlineCss() {
      document.getElementById('codex-pulse-inline-optics-css')?.remove();
      const st = document.createElement('style');
      st.id = 'codex-pulse-inline-optics-css';
      st.textContent = `
        #pulse-inline-optics{
          display:inline-flex;align-items:center;gap:2px;margin-left:auto;margin-right:6px;
          font:500 11.5px/1 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;
          font-variant-numeric:tabular-nums;color:var(--color-token-text-secondary,#9ca3af);
          -webkit-app-region:no-drag!important;app-region:no-drag!important;user-select:none;flex-shrink:0;
        }
        #pulse-inline-optics[hidden],#pulse-inline-optics [hidden],#pulse-composer-gitbar[hidden]{display:none!important}
        #pulse-inline-optics button{
          display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 6px;border:0;outline:none;
          border-radius:6px;background:transparent;color:inherit;font:inherit;cursor:pointer;
          transition:background-color .14s ease,color .14s ease,transform .12s cubic-bezier(0.22,1,0.36,1);white-space:nowrap;
          -webkit-app-region:no-drag!important;app-region:no-drag!important;
        }
        #pulse-inline-optics button:active{transform:scale(0.96)}
        #pulse-inline-optics button:focus-visible{outline:1.5px solid var(--cp-accent,#9aa6cc);outline-offset:1px}
        #pulse-inline-optics button:hover,#pulse-inline-optics button[aria-expanded="true"]{
          background:rgba(255,255,255,0.068);color:var(--color-token-text-primary,#f4f4f5);
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.055);
        }
        html[data-pulse-light] #pulse-inline-optics button:hover,
        html[data-pulse-light] #pulse-inline-optics button[aria-expanded="true"]{
          background:rgba(24,24,27,0.055);color:#18181b;
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.75);
        }
        #pulse-inline-optics .pio-sep{display:inline-block;width:1px;height:10px;margin:0 3px;background:currentColor;opacity:.14;border-radius:1px;pointer-events:none;flex:none}
        #pulse-inline-optics .pio-dot{width:6px;height:6px;border-radius:50%;flex:none;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,0.72),#71717a 68%);box-shadow:0 0 0 1px rgba(255,255,255,0.14)}
        #pulse-inline-optics [data-tone="fast"] .pio-dot{background:radial-gradient(circle at 34% 30%,#ecfdf5,#6ee7b7 68%);box-shadow:0 0 6px rgba(110,231,183,0.48),0 0 0 1px rgba(110,231,183,0.28)}
        #pulse-inline-optics [data-tone="normal"] .pio-dot{background:radial-gradient(circle at 34% 30%,color-mix(in srgb,var(--cp-accent) 20%,white),var(--cp-accent) 70%);box-shadow:0 0 5px color-mix(in srgb,var(--cp-accent) 45%,transparent),0 0 0 1px color-mix(in srgb,var(--cp-accent) 25%,transparent)}
        #pulse-inline-optics [data-tone="slow"] .pio-dot,#pulse-inline-optics [data-tone="sync"] .pio-dot{background:radial-gradient(circle at 34% 30%,#fef3c7,#dfc196 68%);box-shadow:0 0 5px rgba(223,193,150,0.4),0 0 0 1px rgba(223,193,150,0.24)}
        #pulse-inline-optics [data-tone="stalled"] .pio-dot{background:radial-gradient(circle at 34% 30%,#ffe4e6,#e87d8a 68%);box-shadow:0 0 6px rgba(232,125,138,0.46)}
        html[data-pulse-light] #pulse-inline-optics [data-tone="fast"] .pio-dot{background:radial-gradient(circle at 34% 30%,#a7f3d0,#15803d 72%);box-shadow:0 0 0 1px rgba(21,128,61,0.22)}
        html[data-pulse-light] #pulse-inline-optics [data-tone="normal"] .pio-dot{box-shadow:0 0 0 1px color-mix(in srgb,var(--cp-accent) 22%,transparent)}
        #pulse-inline-optics .pio-ctx-tag{font-size:10px;font-style:normal;opacity:.72}
        #pulse-inline-optics button[data-quota-low="true"]{
          background:rgba(229,195,122,0.14)!important;border:1px solid rgba(229,195,122,0.38)!important;
          color:#e5c37a!important;font-weight:600!important;padding:0 6px!important;
        }
        html[data-pulse-light] #pulse-inline-optics button[data-quota-low="true"]{
          background:rgba(180,83,9,0.10)!important;border:1px solid rgba(180,83,9,0.34)!important;
          color:#92400e!important;
        }
        #pulse-inline-optics[data-pio-fit="flush"],
        #pulse-inline-optics[data-pio-fit="compact"],
        #pulse-inline-optics[data-pio-fit="minimal"]{margin-left:0!important;margin-right:4px!important}
        #pulse-inline-optics[data-pio-fit="flush"]{gap:1px}
        #pulse-inline-optics[data-pio-fit="flush"] .pio-sep{margin-inline:1px}

        #pulse-inline-optics[data-pio-fit="hidden"]{display:none!important}
        #pulse-inline-optics .pio-svg,#pulse-composer-gitbar .cp-ic,#pulse-inline-optics .cp-ic{display:block;flex:none}
        #pulse-inline-optics [data-slot="quota"]{display:inline-flex;align-items:center;gap:3px;line-height:1.15}
        /* Auto-hide redundant native Codex context ring & its 20px width spacer ONLY while Pulse inline context bead is visible (zero :has()) */
        html[data-pulse-hide-native-ctx="1"] [data-pulse-native-ctx-el="1"],
        html[data-pulse-hide-native-ctx="1"] [data-pulse-composer="true"] [data-composer-trailing-controls="true"] [role="img"]:is([aria-label*="上下文"], [aria-label*="context" i], [aria-label*="%"]) {
          display:none!important;
        }
        #pulse-composer-gitbar{
          display:inline-flex;align-items:center;align-self:flex-start!important;width:fit-content!important;max-width:var(--pg-room,calc(100% - 148px))!important;
          position:relative;z-index:2;box-sizing:border-box;min-width:0;flex:none;pointer-events:auto;
          gap:6px;margin-bottom:6px;padding:3.5px 10px;border-radius:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
          font:500 11px/1.3 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;
          color:var(--color-token-text-secondary,#a1a1aa);
          background:
            linear-gradient(180deg,rgba(255,255,255,0.03),transparent 65%),
            color-mix(in srgb,var(--color-token-bg-secondary,#151518) 92%,transparent);
          border:1px solid rgba(255,255,255,0.085);
          box-shadow:inset 0 1px 0 rgba(255,255,255,0.05),0 2px 8px rgba(0,0,0,0.18);
          backdrop-filter:blur(12px);
          -webkit-app-region:no-drag!important;app-region:no-drag!important;cursor:pointer;user-select:none;
          transition:border-color .14s ease,color .14s ease,background-color .14s ease,transform .12s cubic-bezier(0.22,1,0.36,1);
        }
        #pulse-composer-gitbar:focus-visible{outline:2px solid var(--cp-accent,#9aa6cc);outline-offset:2px}
        #pulse-composer-gitbar[data-compact]{padding-inline:5px;gap:4px}
        #pulse-composer-gitbar[data-mini]{min-width:34px;min-height:26px;padding:0;justify-content:center}
        #pulse-composer-gitbar[data-mini] .pg-dirty{padding:0 4px;border:0;background:none}
        #pulse-composer-gitbar .pg-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
        #pulse-composer-gitbar :is(.pg-br,.pg-folder){display:inline-flex;align-items:center;gap:4px;min-width:0}
        #pulse-composer-gitbar :is(.pg-dirty,.pg-lock){flex:none}
        html[data-pulse-light] #pulse-composer-gitbar{
          background:linear-gradient(180deg,#ffffff,#faf9f6);
          border-color:rgba(24,24,27,0.095);
          box-shadow:0 1px 3px rgba(24,24,27,0.05),inset 0 1px 0 rgba(255,255,255,0.9);
        }
        #pulse-composer-gitbar:hover{color:var(--color-token-text-primary,#f4f4f5);border-color:color-mix(in srgb,var(--cp-accent,#9aa6cc) 36%,transparent)}
        #pulse-composer-gitbar .pg-br{display:inline-flex;align-items:center;gap:3px;color:var(--color-token-text-primary,#f4f4f5);font-weight:500}
        #pulse-composer-gitbar .pg-dirty{padding:1px 6px;border-radius:5px;background:rgba(229,195,122,0.14);border:1px solid rgba(229,195,122,0.24);color:#e5c37a;font-size:10px;font-weight:600}
        html[data-pulse-light] #pulse-composer-gitbar .pg-dirty{background:rgba(180,83,9,0.09);border-color:rgba(180,83,9,0.22);color:#92400e}
        #pulse-composer-gitbar .pg-lock{display:inline-flex;align-items:center;gap:3px;padding:1px 5px;border-radius:5px;background:color-mix(in srgb,currentColor 10%,transparent);border:1px solid color-mix(in srgb,currentColor 24%,transparent);color:var(--cp-accent);font-size:10px;font-weight:600}

        /* Fig 1 Style Frosted Plan Checklist Card */
        #pulse-turn-progress{
          position:relative;overflow:hidden;align-self:center;display:flex;flex-direction:column;flex:none;
          width:min(calc(100% - 32px), var(--cp-turn-card-maxw, var(--thread-content-max-width, 760px)));
          max-width:840px;max-height:var(--cp-ptp-maxh, 280px);
          margin:14px auto var(--cp-ptp-mb, 14px);padding:0;border-radius:14px;box-sizing:border-box;
          background:var(--cp-popup-bg, color-mix(in srgb, var(--color-token-bg-secondary,#151518) 76%, transparent));
          backdrop-filter:var(--cp-popup-blur, blur(18px));-webkit-backdrop-filter:var(--cp-popup-blur, blur(18px));
          border:1px solid rgba(255,255,255,0.11);
          box-shadow:0 1px 0 rgba(255,255,255,0.1) inset, 0 9px 26px rgba(0,0,0,0.20);
          font:500 12.5px/1.45 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;
          font-variant-numeric:tabular-nums;
          color:var(--color-token-text-primary,#f4f4f5);
          -webkit-app-region:no-drag!important;app-region:no-drag!important;
        }
        #pulse-turn-progress::before{
          content:'';position:absolute;left:10%;right:10%;top:0;height:1px;pointer-events:none;
          background:linear-gradient(90deg, transparent, color-mix(in srgb,var(--cp-accent) 48%,transparent), transparent);
        }
        html[data-pulse-light] #pulse-turn-progress{
          border-color:rgba(24,24,27,0.10);
          box-shadow:0 1px 0 rgba(255,255,255,0.82) inset, 0 10px 28px rgba(24,24,27,0.08);
        }
        html[data-pulse-light] #pulse-turn-progress::before{opacity:.42}
        #pulse-turn-progress[hidden]{display:none!important}
        #pulse-turn-progress .ptp-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px 9px 14px;border-bottom:1px solid rgba(255,255,255,0.07)}
        #pulse-turn-progress[data-collapsed="1"] .ptp-head{border-bottom:0;padding:8px 12px}
        html[data-pulse-light] #pulse-turn-progress .ptp-head{border-bottom-color:rgba(24,24,27,0.07)}
        #pulse-turn-progress .ptp-title{display:inline-flex;align-items:center;gap:8px;min-width:0;font-size:11.5px;color:var(--color-token-text-secondary,#a1a1aa)}
        #pulse-turn-progress .ptp-cur-inline{max-width:300px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--color-token-text-primary,#e4e4e7);font-weight:500}
        html[data-pulse-light] #pulse-turn-progress .ptp-cur-inline{color:#27272a}
        #pulse-turn-progress .ptp-toggle svg{transition:transform .16s cubic-bezier(0.22,1,0.36,1)}
        #pulse-turn-progress[data-collapsed="1"] .ptp-toggle svg{transform:rotate(-90deg)}
        #pulse-turn-progress .ptp-toggle:active,#pulse-turn-progress .ptp-dismiss:active{transform:scale(0.92)}
        #pulse-turn-progress .ptp-title strong{color:var(--color-token-text-primary,#f4f4f5);font-weight:600;font-size:12px}
        #pulse-turn-progress .ptp-badge{padding:1px 7px;border-radius:99px;background:color-mix(in srgb,var(--cp-accent) 16%,transparent);color:var(--cp-accent);font:600 10.5px/1.35 Consolas,monospace}
        #pulse-turn-progress .ptp-head-r{display:inline-flex;align-items:center;gap:6px;flex:none}
        #pulse-turn-progress .ptp-hrail{width:54px;height:3px;border-radius:99px;background:rgba(255,255,255,0.09);overflow:hidden;display:block}
        html[data-pulse-light] #pulse-turn-progress .ptp-hrail{background:rgba(24,24,27,0.09)}
        #pulse-turn-progress .ptp-hrail i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg, color-mix(in srgb,var(--cp-accent) 60%,transparent), var(--cp-accent));transition:width .28s ease}
        #pulse-turn-progress .ptp-toggle,#pulse-turn-progress .ptp-dismiss{width:22px;height:22px;border:0;background:transparent;color:var(--color-token-text-tertiary,#8e8e98);display:grid;place-items:center;cursor:pointer;border-radius:6px}
        #pulse-turn-progress .ptp-toggle:hover,#pulse-turn-progress .ptp-dismiss:hover{color:var(--color-token-text-primary,#f4f4f5);background:rgba(148,163,184,0.14)}
        #pulse-turn-progress .ptp-list{position:relative;display:flex;flex-direction:column;gap:0;flex:1 1 auto;min-height:0;max-height:var(--cp-ptp-list-maxh, 210px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
        #pulse-turn-progress .ptp-item{position:relative;flex:none;display:flex;align-items:center;gap:11px;min-width:0;padding:7px 14px;border:0}
        #pulse-turn-progress[data-compact-v="1"] .ptp-item{padding:5px 12px}
        #pulse-turn-progress .ptp-item[data-st="active"]{background:linear-gradient(90deg,color-mix(in srgb,var(--cp-accent) 32%,transparent),color-mix(in srgb,var(--cp-accent) 11%,transparent) 74%,transparent)}
        html[data-pulse-light] #pulse-turn-progress .ptp-item[data-st="active"]{background:linear-gradient(90deg,color-mix(in srgb,var(--cp-accent) 18%,transparent),color-mix(in srgb,var(--cp-accent) 5%,transparent) 75%,transparent)}
        #pulse-turn-progress .ptp-item[data-st="waiting"]{background:linear-gradient(90deg,rgba(240,188,92,0.16),transparent 74%)}
        #pulse-turn-progress .ptp-ic{width:16px;height:16px;flex:none;display:grid;place-items:center;position:relative;z-index:1}
        #pulse-turn-progress .ptp-txt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px}
        #pulse-turn-progress .ptp-item[data-st="done"] .ptp-txt{color:var(--color-token-text-tertiary,#8e8e98);opacity:.82;font-weight:400}
        #pulse-turn-progress .ptp-item[data-st="stopped"] .ptp-txt{color:var(--color-token-text-tertiary,#8e8e98);opacity:.78;font-weight:400}
        #pulse-turn-progress .ptp-item[data-st="pending"] .ptp-txt{color:var(--color-token-text-secondary,#b7c0d2);font-weight:400}
        html[data-pulse-light] #pulse-turn-progress .ptp-item[data-st="pending"] .ptp-txt{color:#4a515d}
        #pulse-turn-progress .ptp-item[data-st="active"] .ptp-txt{color:var(--color-token-text-primary,#ffffff);font-weight:550}
        html[data-pulse-light] #pulse-turn-progress .ptp-item[data-st="active"] .ptp-txt{color:#111318}
        #pulse-turn-progress .ptp-item[data-st="waiting"] .ptp-txt{color:#eab308;font-weight:500}
        html[data-pulse-light] #pulse-turn-progress .ptp-item[data-st="waiting"] .ptp-txt{color:#a16207}
        #pulse-turn-progress .ptp-item[data-st="error"] .ptp-txt{color:#f47280;font-weight:500}
        #pulse-turn-progress .ptp-dur{font:400 10.5px/1 Consolas,'Segoe UI',monospace;color:var(--color-token-text-tertiary,#71717a);flex:none}
        #pulse-turn-progress .ptp-foot{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 14px;border-top:1px solid rgba(255,255,255,0.07);font:11.5px/1.35 Consolas,'Segoe UI',monospace;color:var(--color-token-text-secondary,#9ea8bc)}
        html[data-pulse-light] #pulse-turn-progress .ptp-foot{border-top-color:rgba(24,24,27,0.07);color:#525866}
        #pulse-turn-progress .ptp-foot span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        #pulse-turn-progress .ptp-item:not(:last-child)::after{
          content:'';position:absolute;top:calc(50% + 7.5px);bottom:calc(-50% + 7.5px);width:1px;left:21.5px;
          background:color-mix(in srgb,currentColor 18%,transparent);pointer-events:none
        }
        #pulse-turn-progress[data-compact-v="1"] .ptp-item:not(:last-child)::after{left:19.5px}
        #pulse-turn-progress .ptp-ic svg{width:16px;height:16px;display:block}
        #pulse-turn-progress .ptp-spin-dual{color:var(--cp-accent)}
        #pulse-turn-progress .ptp-done-svg{color:#60dcad}
        #pulse-turn-progress .ptp-pend{color:#9aa6be}
        #pulse-turn-progress .ptp-stop{color:#b3bbcb}
        #pulse-turn-progress .ptp-err-svg{color:#ff7f91}
        #pulse-turn-progress .ptp-wait-svg{color:#ffc065}
        html[data-pulse-light] #pulse-turn-progress .ptp-done-svg{color:#108258}
        html[data-pulse-light] #pulse-turn-progress .ptp-pend{color:#8490a4}
        html[data-pulse-light] #pulse-turn-progress .ptp-stop{color:#646e83}
        html[data-pulse-light] #pulse-turn-progress .ptp-err-svg{color:#d43c4f}
        html[data-pulse-light] #pulse-turn-progress .ptp-wait-svg{color:#bf7009}
        @keyframes cpStepBreath{0%,100%{transform:scale(.78);opacity:.72}50%{transform:scale(1);opacity:1}}
        @media(prefers-reduced-motion:no-preference){#pulse-turn-progress .ptp-core{transform-origin:center;animation:cpStepBreath 2.3s ease-in-out infinite}}
      `;
      (document.head || document.documentElement).appendChild(st);
      this.hostStyle = st;
    }

    barInnerMarkup(prefix = 'pio') {
      return `
        <button type="button" data-pio="speed" data-mkey="speed" title="每秒生成的 Token 数，点击查看速度和最近操作">
          <i class="pio-dot"></i><span data-slot="tps">— tok/s</span>
        </button>
        <span class="pio-sep" aria-hidden="true"></span>
        <button type="button" data-pio="context" data-mkey="cache" title="缓存命中率，即输入内容中被重复利用的比例">
          <span data-slot="cache">缓存 —</span>
        </button>
        <span class="pio-sep" aria-hidden="true"></span>
        <button type="button" data-pio="quota" data-mkey="reset" title="距下次额度重置">
          <span data-slot="reset">重置 —</span>
        </button>
        <span class="pio-sep" aria-hidden="true"></span>
        <button type="button" data-pio="context" data-mkey="context" data-ctx-tier="calm" title="上下文已用比例，点击查看用量构成">
          <svg class="pio-svg" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <defs><clipPath id="${prefix}-ctx-clip"><circle cx="8" cy="8" r="5.4"/></clipPath></defs>
            <circle cx="8" cy="8" r="6.2" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.24" stroke-width="1"/>
            <g clip-path="url(#${prefix}-ctx-clip)">
              <rect data-slot="ctx-fill" x="2" y="10.5" width="12" height="5" fill="#93b4e8" fill-opacity="0.72"/>
              <path data-slot="ctx-arc" d="M2.4 10.5Q5.2 9.7 8 10.5T13.6 10.5" fill="none" stroke="#93b4e8" stroke-width="1.25" stroke-linecap="round"/>
              <g data-slot="ctx-boil" opacity="0">
                <circle cx="6.2" cy="11.3" r="0.95" fill="none" stroke="#ffe4e6" stroke-width="0.55" stroke-opacity="0.78"/>
                <circle cx="9.8" cy="9.6" r="0.78" fill="none" stroke="#ffe4e6" stroke-width="0.5" stroke-opacity="0.72"/>
                <circle cx="8.1" cy="7.5" r="0.62" fill="none" stroke="#fff1f2" stroke-width="0.45" stroke-opacity="0.68"/>
              </g>
            </g>
            <path d="M5.1 4.9A4.4 4.4 0 0 1 8.8 3.7" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1" stroke-linecap="round"/>
          </svg>
          <span data-slot="ctx">0%</span><em class="pio-ctx-tag" data-slot="ctx-tag" hidden>压缩</em>
        </button>
        <span class="pio-sep" aria-hidden="true"></span>
        <button type="button" data-pio="quota" data-mkey="quota" title="查看官方额度与重置预测">
          <svg class="pio-svg" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6.6" fill="currentColor" fill-opacity="0.055" stroke="currentColor" stroke-opacity="0.16" stroke-width="0.85"/>
            <circle cx="8" cy="8" r="5.3" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="1.45"/>
            <circle data-slot="q5-arc" cx="8" cy="8" r="5.3" fill="none" stroke="#a5b4fc" stroke-width="1.45" stroke-linecap="round" stroke-dasharray="33.30" stroke-dashoffset="0" transform="rotate(-90 8 8)"/>
            <circle cx="8" cy="8" r="3.0" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="1.45"/>
            <circle data-slot="wk-arc" cx="8" cy="8" r="3.0" fill="none" stroke="#dfc196" stroke-width="1.45" stroke-linecap="round" stroke-dasharray="18.85" stroke-dashoffset="0" transform="rotate(-90 8 8)"/>
            <path d="M4.8 4.6A4.7 4.7 0 0 1 8.6 3.3" fill="none" stroke="#ffffff" stroke-opacity="0.34" stroke-width="0.9" stroke-linecap="round"/>
          </svg>
          <span data-slot="quota">—</span>
        </button>
      `;
    }

    mountFloatingBar() {
      const fb = document.createElement('div');
      fb.id = 'pulse-floating-statusbar';
      fb.hidden = true;
      fb.innerHTML = `<span class="pfb-grip" title="按住拖动状态条">⋮⋮</span>` + this.barInnerMarkup('pfb') + `<button type="button" class="pfb-gear" data-pfb-open title="打开控制面板 (Alt+P)">${ic('sliders', 13)}</button>`;
      this.shadow.appendChild(fb);
      this.floatBar = fb;

      fb.addEventListener('click', e => {
        if (fb._justDragged) { fb._justDragged = false; return; }
        if (e.target.closest('[data-pfb-open]')) { this.onOpenDashboard?.('overview'); return; }
        const b = e.target.closest('button[data-pio]');
        if (b) { e.preventDefault(); e.stopPropagation(); this.togglePopover(b.dataset.pio, b); }
      });

      let drag = null;
      fb.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        const r = fb.getBoundingClientRect();
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
        fb.setPointerCapture(e.pointerId);
      });
      fb.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        const nx = Math.max(8, Math.min(window.innerWidth - fb.offsetWidth - 8, Math.round(drag.ox + dx)));
        const ny = Math.max(6, Math.min(window.innerHeight - fb.offsetHeight - 6, Math.round(drag.oy + dy)));
        this.floatPos = { x: nx, y: ny };
        this.positionFloatingBar();
      });
      fb.addEventListener('pointerup', e => {
        if (!drag) return;
        if (drag.moved) {
          fb._justDragged = true;
          this.onFloatMove?.(this.floatPos);
        }
        drag = null;
      });
    }

    positionFloatingBar() {
      if (!this.floatBar || this.floatBar.hidden) return;
      const w = this.floatBar.offsetWidth || 320;
      const h = this.floatBar.offsetHeight || 30;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      let maxRight = vw - 8;
      for (const el of document.querySelectorAll('[data-app-shell-focus-area="right-panel"], [data-pulse-side-chat="1"], [data-pulse-right-panel="1"], [data-pulse-right-tabbar="1"]')) {
        if (el === document.body || el === document.documentElement || el.closest?.('[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= 80 && r.height >= 24 && r.left > 160 && r.left < maxRight) maxRight = Math.floor(r.left) - 10;
      }
      const defX = maxRight < vw - 8 ? Math.max(8, maxRight - w) : Math.max(8, vw - w - 148);
      const x = this.floatPos.x >= 0
        ? Math.max(8, Math.min(Math.max(8, maxRight - w), this.floatPos.x))
        : defX;
      const y = Math.max(6, Math.min(vh - h - 6, this.floatPos.y >= 0 ? this.floatPos.y : 10));
      this.floatBar.style.left = x + 'px';
      this.floatBar.style.top = y + 'px';
    }

    configure(cfg = {}) {
      if (cfg.unit) this.unit = cfg.unit;
      if (cfg.currency) this.currency = cfg.currency;
      if (cfg.barMode === 'inline' || cfg.barMode === 'floating') this.barMode = cfg.barMode;
      if (typeof cfg.showInlineBar === 'boolean') this.showInlineBar = cfg.showInlineBar;
      if (typeof cfg.rightDock === 'boolean') this.rightDock = cfg.rightDock;
      if (typeof cfg.showTaskOrb === 'boolean') this.showTaskOrb = cfg.showTaskOrb;
      const orbOn = this.rightDock && this.showTaskOrb !== false;
      if (!orbOn && this.orbSpinner) {
        this.orbSpinner.destroy();
        this.orbSpinner = null;
        this.orbLens.remove();
      } else if (orbOn && !this.orbSpinner) {
        this.orbLens.hidden = true;
        this.dockEl.querySelector('#prd-orb-zone').prepend(this.orbLens);
        this.orbSpinner = new TaskOrbSpinner(this.orbLens.querySelector('canvas'));
        this.orbSpinner.setPlayback(this._windowVisible, this.fpsCap);
      }
      if (typeof cfg.rightDockCollapsed === 'boolean') {
        this.rightDockCollapsed = cfg.rightDockCollapsed;
        if (cfg.rightDockCollapsed) this._dockTempPeek = false;
      }
      if (typeof cfg.dockFilesOpen === 'boolean') this._dockFilesOpen = cfg.dockFilesOpen;
      if (typeof cfg.showTurnCard === 'boolean') this.showTurnCard = cfg.showTurnCard;
      if (typeof cfg.showGitBar === 'boolean') this.showGitBar = cfg.showGitBar;
      if (typeof cfg.ctxGuard === 'boolean') this.ctxGuard = cfg.ctxGuard;
      if (Number.isFinite(Number(cfg.quotaWarnPct))) this.quotaWarnPct = Math.max(0, Math.min(50, Math.round(Number(cfg.quotaWarnPct))));
      if (cfg.metrics) this.metrics = cfg.metrics;
      if (cfg.dockMetrics && this.dockEl) {
        const grid = this.dockEl.querySelector('.prd-qgrid');
        grid.hidden = cfg.showDockMetrics === false;
        arrangeMetrics(grid, Object.keys(cfg.dockMetrics).filter(k => cfg.dockMetrics[k]));
      }
      if (cfg.floatPos && typeof cfg.floatPos === 'object') this.floatPos = { ...this.floatPos, ...cfg.floatPos };
      if (this.floatBar) {
        this.floatBar.hidden = !this.showInlineBar || this.barMode !== 'floating';
        arrangeMetrics(this.floatBar, this.barKeys());
        if (!this.floatBar.hidden) this.positionFloatingBar();
      }
      if (this.inlineHost) {
        this.inlineHost.hidden = !this.showInlineBar || this.barMode === 'floating' || this._inlineAutoHidden;
      }
      if (this.sideHost) {
        if (!this.showInlineBar) this.sideHost.hidden = true;
        else this.syncSideFit();
      }
      this.refreshInlineNumbers();
      this.syncInlineFit();
      this.refreshGitBar();
      this.refreshContextGuard();
      this.refreshRightDock();
      this.syncTurnProgressCard();
    }

    mountContextGuard() {
      const el = document.createElement('div');
      el.id = 'pulse-ctx-guard';
      el.setAttribute('role', 'status');
      el.hidden = true;
      el.innerHTML = `
        <span class="pcg-dot"></span>
        <span class="pcg-txt">上下文 <b data-cg-pct>0%</b><span class="pcg-sub"> · 建议交接新对话</span></span>
        <button type="button" class="pcg-primary" data-cg-act="handover">${ic('clipboard', 11)}<span>一键交接</span></button>
        <button type="button" class="pcg-btn" data-cg-act="compact">立即压缩</button>
        <button type="button" class="pcg-close" data-cg-act="dismiss" aria-label="本轮暂不提醒">${ic('x', 11)}</button>
      `;
      this.shadow.appendChild(el);
      this.ctxGuardEl = el;
      const clrPress = (defer = false) => {
        clearTimeout(this._guardPressT);
        this._guardPressT = 0;
        if (defer) { this._guardPressT = setTimeout(() => clrPress(false), 0); return; }
        this._guardPressCap = null;
        this._guardPressPtr = false;
        window.removeEventListener('pointerup', this._onGuardWinUp, true);
        window.removeEventListener('pointercancel', this._onGuardWinCancel, true);
      };
      this._clearGuardPress = clrPress;
      this._onGuardWinUp = () => clrPress(true);
      this._onGuardWinCancel = () => clrPress(false);
      const armPress = isPtr => {
        clrPress(false);
        this._guardPressPtr = isPtr;
        this._guardPressCap = this._guardCompactCapture || this.getCompactIdentity?.() || { threadId: '' };
      };
      el.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !e.target.closest('button[data-cg-act="compact"]')) return;
        armPress(true);
        window.addEventListener('pointerup', this._onGuardWinUp, true);
        window.addEventListener('pointercancel', this._onGuardWinCancel, true);
      });
      el.addEventListener('keydown', e => {
        if (!e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest('button[data-cg-act="compact"]')) armPress(false);
      });
      el.addEventListener('keyup', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('button[data-cg-act="compact"]')) clrPress(true);
      });
      el.addEventListener('focusout', e => {
        if (!this._guardPressPtr && e.target.closest?.('button[data-cg-act="compact"]')) clrPress(true);
      });
      el.addEventListener('click', e => {
        const b = e.target.closest('button[data-cg-act]');
        if (!b) return;
        const act = b.dataset.cgAct;
        if (act === 'handover') {
          const res = this.onBuildHandover?.('copy');
          clearTimeout(this._guardNoticeTimer);
          b.innerHTML = res?.ok ? `${ic('check', 12)}<span>已复制交接词</span>` : '<span>先切进多轮对话</span>';
          this._guardNoticeTimer = setTimeout(() => { if (b.isConnected) b.innerHTML = `${ic('clipboard', 12)}<span>一键交接</span>`; }, 2200);
        } else if (act === 'compact') {
          const cap = this._guardPressCap || this._guardCompactCapture;
          clrPress(false);
          this.triggerManualCompact('ctx-guard', cap);
        } else if (act === 'dismiss') {
          const s = this.telemetry?.session || {};
          const key = String(s.threadId || s.title || 'active');
          const pct = Math.round(clamp(s.contextPercent || 0, 0, 100));
          this.guardDismissedKey = key;
          this.guardDismissedPct = pct;
          this._guardDismissedMap.set(key, pct);
          while (this._guardDismissedMap.size > 32) {
            this._guardDismissedMap.delete(this._guardDismissedMap.keys().next().value);
          }
          this.ctxGuardEl.hidden = true;
          this._guardCompactCapture = null;
          this.refreshRightDock();
          clrPress(false);
        }
      });
    }

    positionContextGuard() {
      if (!this.ctxGuardEl || this.ctxGuardEl.hidden) return;
      const vw = window.innerWidth || 1280;
      const safeL = vw >= 980 ? 326 : 16;
      const safeR = vw - (vw >= 980 ? 150 : 144);
      this.ctxGuardEl.dataset.compact = vw < 1140 ? '1' : '0';
      const gw = this.ctxGuardEl.offsetWidth || (vw < 1140 ? 260 : 380);
      const idealLeft = Math.round(vw / 2 - gw / 2);
      const left = Math.max(safeL, Math.min(Math.max(safeL, safeR - gw), idealLeft));
      this.ctxGuardEl.style.left = left + 'px';
      this.ctxGuardEl.style.top = '4px';
    }

    setAutoCompactVisible(on) {
      this._autoCompactVisible = Boolean(on);
      this.refreshContextGuard();
    }

    refreshContextGuard() {
      if (!this.ctxGuardEl) return;
      const s = this.telemetry?.session || {};
      const ctxPct = clamp(s.contextPercent || 0, 0, 100);
      const curKey = String(s.threadId || s.title || 'active');
      if (!this.ctxGuard || ctxPct < 75 || this._autoCompactVisible) {
        this.ctxGuardEl.hidden = true;
        this._guardCompactCapture = null;
        this._clearGuardPress?.(false);
        return;
      }
      const dismissedPct = this._guardDismissedMap.get(curKey);
      if (Number.isFinite(dismissedPct) && ctxPct < dismissedPct + 10) {
        this.ctxGuardEl.hidden = true;
        this._guardCompactCapture = null;
        this._clearGuardPress?.(false);
        return;
      }
      const wasHidden = this.ctxGuardEl.hidden;
      const pctEl = this.ctxGuardEl.querySelector('[data-cg-pct]');
      if (pctEl) pctEl.textContent = `${Math.round(ctxPct)}%`;
      this.ctxGuardEl.dataset.level = ctxPct >= 85 ? 'critical' : 'warn';
      this.ctxGuardEl.hidden = false;
      const liveId = this.getCompactIdentity?.() || null;
      const telUiTid = String(this.telemetry?.uiContext?.threadId || (!this.telemetry?.lockedThreadId && !this.telemetry?.subagents?.lockedSubagentId && !this.telemetry?.session?.isSubagent ? this.telemetry?.session?.threadId : '') || '').trim().toLowerCase().replace(/^local:/, '');
      const liveTid = String(liveId?.threadId || '').trim().toLowerCase().replace(/^local:/, '');
      if (wasHidden || !this._guardCompactCapture?.threadId || !telUiTid || (liveTid && telUiTid === liveTid)) {
        this._guardCompactCapture = liveId;
      }
      this.syncManualCompactUi();
      this.positionContextGuard();
    }

    mountRightDock() {
      const dock = document.createElement('aside');
      dock.id = 'pulse-right-dock';
      dock.setAttribute('aria-label', 'Codex Pulse 右侧悬浮概览卡');
      dock.hidden = true;
      dock.innerHTML = `
        <div class="prd-head">
          <span class="prd-title"><i class="prd-dot" data-prd-dot></i>概览</span>
          <div class="prd-hacts">
            <button type="button" class="prd-ic-btn" data-prd-act="collapse" title="收起至右侧边缘">${ic('pin', 13)}</button>
            <button type="button" class="prd-ic-btn" data-prd-act="drawer" title="打开 Pulse 控制抽屉 (Alt+P)">${ic('more', 13)}</button>
          </div>
        </div>
        <div class="prd-sec prd-menu">
          <button type="button" class="prd-row" data-prd-act="git">
            <span class="prd-rl">${ic('fileCode', 13)}<span>改动</span></span>
            <span class="prd-diff" data-prd-diff></span>
          </button>
          <button type="button" class="prd-row" data-prd-act="history">
            <span class="prd-rl">${ic('search', 13)}<span>搜历史</span></span>
            <span class="prd-kbd">Alt+F</span>
          </button>
          <div class="prd-row-split">
            <button type="button" class="prd-row" data-prd-act="handover">
              <span class="prd-rl">${ic('clipboard', 13)}<span>交接摘要</span></span>
            </button>
            <button type="button" class="prd-mini-chip" data-prd-act="compact" title="填入 /compact">/compact</button>
          </div>
          <button type="button" class="prd-row" data-prd-act="pomodoro">
            <span class="prd-rl">${ic('clock', 13)}<span>番茄专注</span></span>
            <span class="prd-meta" data-prd-pomo>25m</span>
          </button>
        </div>
        <div class="prd-sec" data-prd-files-sec hidden>
          <button type="button" class="prd-subhead" data-prd-act="toggle-files">
            <span>改动文件</span>
            <span class="prd-sh-r"><b data-prd-fcount>0</b>${ic('chevronDown', 12)}</span>
          </button>
          <div class="prd-flist" data-prd-flist hidden></div>
        </div>
        <div class="prd-sec prd-prog-sec">
          <div class="prd-prog-head">
            <span class="prd-sublbl" title="优先展示执行计划，无显式计划时回退最近工具步骤"><span data-prd-prog-lbl>最近步骤</span> <em class="prd-scnt" data-prd-scnt hidden>0/0</em></span>
            <span class="prd-spct" data-prd-spct hidden>0%</span>
          </div>
          <div class="prd-orb-row" id="prd-orb-zone">
            <div class="prd-orb-lens" hidden title="移动鼠标或点击与粒子球互动"><canvas id="prd-orb-cv" width="108" height="108" aria-hidden="true"></canvas></div>
            <div class="prd-orb-txt">
              <div class="prd-orb-top">
                <strong data-prd-phase>待命就绪</strong>
                <span class="prd-orb-rate" data-prd-rate hidden></span>
              </div>
              <small data-prd-sub>等待下一轮指令</small>
            </div>
          </div>
          <div class="prd-led-bar" data-prd-dotbar hidden></div>
          <div class="prd-steps" data-prd-steps hidden></div>
          <div class="prd-prog-foot">
            <button type="button" class="prd-foot-link" data-prd-act="tools">
              <span data-prd-tools>工具调用 0</span>${ic('chevronRight', 11)}
            </button>
            <span class="prd-elapsed" data-prd-elapsed>用时 0:00</span>
          </div>
        </div>
        <div class="prd-sec prd-sub-sec" data-prd-sub-sec hidden>
          <button type="button" class="prd-subhead prd-sub-toggle" data-prd-act="toggle-subs" aria-expanded="false">
            <span class="prd-sub-hl">${ic('network', 12)}<span>子代理任务</span><em class="prd-sub-badge" data-prd-sub-badge>0</em></span>
            <span class="prd-sh-r"><b class="prd-bg-alert" data-prd-sub-alert hidden></b><b class="prd-sub-cost" data-prd-sub-cost></b>${ic('chevronDown', 12)}</span>
          </button>
          <div class="prd-sub-list" data-prd-sub-list hidden></div>
        </div>
        <div class="prd-sec prd-bg-sec" data-prd-bg-sec hidden>
          <button type="button" class="prd-subhead prd-bg-toggle" data-prd-act="toggle-bg" aria-expanded="false">
            <span class="prd-sub-hl">${ic('layers', 12)}<span>后台会话</span><em class="prd-bg-pill" data-prd-bg-badge>0</em></span>
            <span class="prd-sh-r"><b class="prd-bg-alert" data-prd-bg-alert hidden></b>${ic('chevronDown', 12)}</span>
          </button>
          <div class="prd-bg-list" data-prd-bg-list hidden></div>
        </div>
        <div class="prd-sec prd-quota-sec">
          <div class="prd-subhead-static">
            <span>当前额度 <em class="prd-qcnt" data-prd-plan>同步</em></span>
            <button type="button" class="prd-ic-btn" data-prd-act="refresh" title="刷新官方配额 (Alt+R)">${ic('refresh', 12)}</button>
          </div>
          <div class="prd-qgrid">
            ${[['reset','q5','重置','quota'],['quota','qw','周','quota'],['context','ctx','上下文','ctx'],['cache','cache','缓存','speed']].map(([key,id,label,act]) => `
              <button type="button" class="prd-qbox" data-mkey="${key}" data-prd-act="pop-${act}">
                <span class="prd-ql" data-prd-${id}lbl>${label}</span><b data-prd-${id}>—</b>
                <i class="prd-qbar"><em data-prd-${id}bar style="width:0%"></em></i>
              </button>`).join('')}
          </div>
          <div class="prd-reset-wrap" data-prd-reset-wrap hidden>
            <button type="button" class="prd-subhead prd-reset-toggle" data-prd-act="toggle-reset" aria-expanded="false" title="默认折叠防用量焦虑 · 点击展开查看重置与预测">
              <span class="prd-rt-l">${ic('clock', 11)}<span>重置与预测</span></span>
              <span class="prd-sh-r" data-prd-rt-chev>${ic('chevronDown', 12)}</span>
            </button>
            <div class="prd-reset-body" data-prd-reset-body hidden>
              <button type="button" class="prd-reset-strip" data-prd-act="reset-pred" data-prd-reset hidden title="点击查看 5h 与 7 天个人重置预测">
                <div class="prd-rs-top">
                  <span class="prd-rs-lbl">${ic('clock', 11)}<span data-prd-rs-title>重置预测</span></span>
                  <b class="prd-rs-cd" data-prd-rs-cd>—</b>
                </div>
                <div class="prd-rs-bot">
                  <small class="prd-rs-msg" data-prd-rs-msg>同步配额中…</small>
                  ${ic('chevronRight', 11)}
                </div>
              </button>
              <button type="button" class="prd-tibo-strip" data-prd-act="community-pred" data-prd-tibo title="打开独立「社区重置预测」界面">
                <span class="prd-tb-l">${ic('sparkles', 10)}<span>社区重置预测</span></span>
                <span class="prd-tb-r"><b class="prd-tb-pct" data-prd-tb-pct>查看</b>${ic('chevronRight', 11)}</span>
              </button>
            </div>
          </div>
        </div>
      `;
      this.shadow.appendChild(dock);
      this.dockEl = dock;
      const orbZone = this.orbLens = dock.querySelector('.prd-orb-lens');
      if (orbZone) {
        orbZone.remove();
        orbZone.addEventListener('pointermove', e => {
          if (!this.orbSpinner) return;
          const r = this.orbSpinner.canvas.getBoundingClientRect();
          if (r.width > 0) this.orbSpinner.setHover(true, e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
        });
        orbZone.addEventListener('pointerleave', () => this.orbSpinner?.setHover(false));
        orbZone.addEventListener('click', e => {
          if (!this.orbSpinner || e.target.closest('button')) return;
          this.orbSpinner.triggerImpulse(1.1);
          const s = this.telemetry?.session || {};
          this.onOrbClick?.({ phase: this.orbSpinner.phase, speed: Number(s.speed) || 0, ctxPct: Math.round(s.contextPercent || 0) });
        });
      }

      const tab = document.createElement('button');
      tab.type = 'button';
      tab.id = 'pulse-right-dock-tab';
      tab.hidden = true;
      tab.title = '点击展开右侧悬浮概览卡';
      tab.innerHTML = `<i class="prdt-dot" data-prdt-dot></i><span class="prdt-lbl">概览</span>`;
      tab.addEventListener('click', e => {
        e.stopPropagation();
        // Remember expansion even if a split or a very narrow window requires an overlay for now.
        this._dockTempPeek = this._dockAutoCollapsed;
        this.rightDockCollapsed = false;
        this.onRightDockCollapse?.(false);
        this.refreshRightDock();
      });
      this.shadow.appendChild(tab);
      this.dockTabEl = tab;

      dock.addEventListener('click', e => {
        const diffBtn = e.target.closest('button[data-prd-diff]');
        if (diffBtn) {
          e.stopPropagation();
          const fp = diffBtn.getAttribute('data-prd-diff') || '';
          if (fp) this.openFileDiff(fp, this.dockEl);
          return;
        }
        const subBtn = e.target.closest('button[data-prd-sub-id]');
        if (subBtn) {
          e.stopPropagation();
          const sid = (subBtn.getAttribute('data-prd-sub-id') || '').trim();
          const effSub = this.telemetry?.uiContext?.subagents || this.telemetry?.subagents;
          const okSub = isSafeTaskId(sid) && (effSub?.items || []).some(x => x && x.threadId === sid);
          if (!okSub) return;
          if (this.onOpenSubagent) this.onOpenSubagent(sid);
          else this.onOpenDashboard?.('pulse:live');
          return;
        }
        const bgBtn = e.target.closest('button[data-prd-bg-tid]');
        if (bgBtn) {
          e.stopPropagation();
          const tid = (bgBtn.getAttribute('data-prd-bg-tid') || '').trim();
          if (!isSafeTaskId(tid)) return;
          const effBg = this.telemetry?.uiContext?.backgroundTasks || this.telemetry?.backgroundTasks;
          const bgItem = (effBg?.items || []).find(x => x && x.threadId === tid)
            || (this.telemetry?.sessionsList || []).find(x => x && x.threadId === tid);
          if (!bgItem) return;
          this.onJumpSession?.({
            threadId: bgItem.threadId,
            title: bgItem.title || '',
            folderName: bgItem.folderName || ''
          });
          return;
        }
        const fBtn = e.target.closest('button[data-prd-file]');
        if (fBtn) {
          const fp = fBtn.getAttribute('data-prd-file') || '';
          if (fp) this.onInsertText?.(`请检查 \`${fp}\` 的改动：`);
          return;
        }
        const btn = e.target.closest('button[data-prd-act]');
        if (!btn) return;
        const act = btn.dataset.prdAct;
        if (act === 'collapse') {
          if (this._dockTempPeek) {
            this._dockTempPeek = false;
          } else {
            this.rightDockCollapsed = true;
            this.onRightDockCollapse?.(true);
          }
          this.refreshRightDock();
        } else if (act === 'drawer') {
          this.onOpenDashboard?.('pulse');
        } else if (act === 'git') {
          this.openGitPopover(btn);
        } else if (act === 'review-git') {
          const prompt = this.buildGitReviewPrompt('review');
          if (prompt) this.onInsertText?.(prompt);
        } else if (act === 'history') {
          this.onOpenHistorySearch?.();
        } else if (act === 'handover') {
          const res = this.onBuildHandover?.('copy');
          const lbl = btn.querySelector('span > span');
          if (lbl) {
            const orig = lbl.textContent;
            lbl.textContent = res?.ok ? '已复制交接' : '需多轮对话';
            setTimeout(() => { if (lbl.isConnected) lbl.textContent = orig; }, 1400);
          }
        } else if (act === 'compact') {
          this.insertCompactCommand();
        } else if (act === 'pomodoro') {
          this.onPomodoroToggle?.();
          this.refreshRightDock();
        } else if (act === 'toggle-files') {
          this._dockFilesOpen = !this._dockFilesOpen;
          this.onDockFilesToggle?.(this._dockFilesOpen);
          this.refreshRightDock();
        } else if (act === 'toggle-subs') {
          const curOpen = this._dockSubsOpen !== null ? this._dockSubsOpen : true;
          this._dockSubsOpen = !curOpen;
          this.refreshRightDock();
        } else if (act === 'open-subs') {
          if (this.onOpenSubagent) this.onOpenSubagent('');
          else this.onOpenDashboard?.('pulse:live');
        } else if (act === 'toggle-bg') {
          const curOpen = this._dockBgOpen !== null ? this._dockBgOpen : true;
          this._dockBgOpen = !curOpen;
          this.refreshRightDock();
        } else if (act === 'tools') {
          this.onOpenDashboard?.('tasks:ledger');
        } else if (act === 'refresh') {
          this.onCommand?.({ type: 'refreshQuota' });
        } else if (act === 'pop-quota') {
          this.togglePopover('quota', btn);
        } else if (act === 'pop-ctx') {
          this.togglePopover('context', btn);
        } else if (act === 'pop-speed') {
          this.togglePopover('speed', btn);
        } else if (act === 'toggle-reset') {
          this._dockResetOpen = !this._dockResetOpen;
          this.refreshRightDockResetPred();
        } else if (act === 'reset-pred') {
          this.onOpenDashboard?.('pulse:live');
        } else if (act === 'community-pred') {
          this.onOpenDashboard?.('pulse:community');
        }
      });

      const bgCardRow = t => (t && t.nodeType === 1 ? t : t?.parentElement)?.closest?.('.prd-bg-row[data-st="error"],.prd-bg-row[data-st="stopped"]');
      dock.addEventListener('pointerover', e => {
        const row = bgCardRow(e.target);
        if (!row) return;
        this.statusCard?.show({ anchor: row, threadId: row.dataset.prdBgTid, status: row.dataset.st, telemetry: this.telemetry, side: 'right', mode: 'hover' });
      });
      dock.addEventListener('pointerout', e => {
        if (this.statusCard?.side !== 'right' || this.statusCard.mode !== 'hover' || !this.statusCard.anchor) return;
        const rel = e.relatedTarget;
        if (!rel || !this.statusCard.anchor.contains(rel)) this.statusCard.hide(this.statusCard.anchor);
      });
      dock.addEventListener('focusin', e => {
        const row = bgCardRow(e.target);
        if (!row) return;
        this.statusCard?.show({ anchor: row, threadId: row.dataset.prdBgTid, status: row.dataset.st, telemetry: this.telemetry, side: 'right', mode: 'focus' });
      });
      dock.addEventListener('focusout', e => {
        if (this.statusCard?.side !== 'right' || !this.statusCard.anchor) return;
        const rel = e.relatedTarget;
        if (!rel || !this.statusCard.anchor.contains(rel)) this.statusCard.hide(this.statusCard.anchor);
      });
      dock.addEventListener('pointerdown', () => { if (this.statusCard?.side === 'right') this.statusCard.hide(); });
      dock.addEventListener('scroll', () => { if (this.statusCard?.side === 'right') this.statusCard.hide(); }, { passive: true, capture: true });

      this._dockTickTimer = setInterval(() => {
        if (!this.dockEl || this.dockEl.hidden) return;
        const nowT = Date.now();
        const s = this.telemetry?.session || {};
        const pomo = this.getPomodoroState();
        const hasLiveTimer = Boolean(this.dockEl.querySelector('[data-prd-sub-timer],[data-prd-bg-timer]'));
        if (s.activeTurn || pomo.active || hasLiveTimer) this.refreshRightDockLiveTimers();
        if (this._nextSubEvictAt > 0 && nowT >= this._nextSubEvictAt) {
          this._nextSubEvictAt = 0;
          this.refreshRightDock();
        }
        this._dockResetTick = (this._dockResetTick || 0) + 1;
        if (this._dockResetTick % 20 === 0) {
          this.refreshRightDockResetPred();
          const bgSec = this.dockEl.querySelector('[data-prd-bg-sec]');
          const effBgLive = Number((this.telemetry?.uiContext?.backgroundTasks || this.telemetry?.backgroundTasks)?.liveCount || 0);
          if (bgSec && !bgSec.hidden && !effBgLive) this.refreshRightDock();
        }
      }, 1000);
    }

    dismissDockPeek() {
      if (!this._dockTempPeek) return false;
      this._dockTempPeek = false;
      this.refreshRightDock();
      return true;
    }

    _ov(a, b, p = 0) {
      return Boolean(a && b && a.width > 0 && a.height > 0 && b.width > 0 && b.height > 0
        && a.left - p < b.right && a.right + p > b.left && a.top - p < b.bottom && a.bottom + p > b.top);
    }

    getThreadPaneElement() {
      let best = null, bestR = Infinity;
      for (const el of document.querySelectorAll('.thread-scroll-container,[class*="scrollContainer-"]')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width > 120 && r.height > 120 && r.right < bestR) { best = el; bestR = r.right; }
      }
      if (best) return best;
      const surf = document.querySelector('.rounded-s-xl-base.bg-surface');
      if (surf) {
        const r = surf.getBoundingClientRect();
        if (r.width > 120 && r.height > 120) return surf;
      }
      return null;
    }

    detectThreadPaneRect() {
      return this.getThreadPaneElement()?.getBoundingClientRect() || null;
    }

    detectRightHostOverlays(zone) {
      const ovSel = '[data-radix-popper-content-wrapper],[data-radix-menu-content],[data-radix-select-content],[data-radix-popover-content],[data-floating-ui-portal]>*,[role="dialog"],[role="menu"],[role="listbox"],[data-app-shell-focus-area="right-panel"],[role="tabpanel"][data-app-shell-tab-panel-controller="right"],[data-pulse-side-chat="1"],[data-pulse-right-panel="1"],[data-pulse-right-tabbar="1"],div[data-work-side-chat]:not([data-work-side-chat="false"]),[data-side-chat]:not([data-side-chat="false"]),[data-sidechat]:not([data-sidechat="false"]),[data-btw]:not([data-btw="false"]),[data-side-conversation]:not([data-side-conversation="false"]),[data-rail-side-chat]:not([data-rail-side-chat="false"]),[data-thread-summary-card-host],[data-app-action-review-scroll],[aria-label*="侧聊"],[aria-label*="侧边对话"],[aria-label*="Side chat" i]';
      const rOp = el => { let m = 1, p = el; for (let i = 0; i < 6 && p?.nodeType === 1; i++, p = p.parentElement) { const cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; m = Math.min(m, parseFloat(cs.opacity || '1')); } return m; };
      const allRects = [];
      let hit = false;
      try {
        if (document.querySelector('[data-thread-summary-panel-toggle="true"][aria-pressed="true"],[data-thread-summary-panel-toggle="true"][data-state="open"]')) hit = true;
        const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
        const z = zone || { left: vw - 270, right: vw, top: 24, bottom: vh - 4, width: 270, height: Math.max(0, vh - 28) };
        for (const el of document.querySelectorAll('[data-summary-panel-variant]')) {
          if (el.closest?.('[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) continue;
          const r = el.getBoundingClientRect();
          if (el.parentElement && getComputedStyle(el.parentElement).pointerEvents === 'none') continue;
          if (r.width > 120 && r.height > 40 && r.left < vw - 48 && rOp(el) > 0.08) { hit = true; allRects.push(r); }
        }
        for (const el of document.querySelectorAll(ovSel)) {
          if (el === document.body || el === document.documentElement || el.closest?.('#codex-pulse-root,[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 48 || r.height < 24 || r.bottom <= 20 || r.top >= vh - 4 || r.right <= 0 || r.left >= vw) continue;
          if (getComputedStyle(el).pointerEvents !== 'none' && rOp(el) > 0.08) {
            allRects.push(r);
            if (this._ov(r, z, 4)) hit = true;
          }
        }
      } catch {}
      return { hit, rects: allRects };
    }

    detectRightHostOverlay() { return this.detectRightHostOverlays().hit; }

    detectTranscriptContentRect(compRect) {
      const tr = Array.from(document.querySelectorAll('#chat-thread,[data-rail-chat-transcript="true"],[data-thread-find-target="conversation"],[data-thread-user-message-navigation-content="true"],[class*="transcriptContent-"]'))
        .find(el => { const r = el.getBoundingClientRect(); return r.width > 80 && r.height > 20; });
      if (!tr) return null;
      const trR = tr.getBoundingClientRect();
      if (trR.width <= (compRect?.width > 200 ? compRect.width + 140 : 960)) return trR;
      let l = Infinity, t = Infinity, ri = -Infinity, b = -Infinity;
      for (const k of tr.querySelectorAll('[data-virtualized-turn],[data-conversation-role],[data-message-author-role]')) {
        const r = k.getBoundingClientRect();
        if (r.width < 60 || r.height < 12) continue;
        if (r.left < l) l = r.left; if (r.top < t) t = r.top;
        if (r.right > ri) ri = r.right; if (r.bottom > b) b = r.bottom;
      }
      return (ri > l && b > t) ? { left: l, top: t, right: ri, bottom: b, width: ri - l, height: b - t } : trR;
    }

    positionRightDock(compRect, modalOpen = false, railInfo = null) {
      this._dockModalHidden = Boolean(modalOpen);
      if (this._dockModalHidden) this._dockTempPeek = false;
      const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
      const paneRect = this.detectThreadPaneRect();
      const hasRightSplit = Boolean(paneRect && (vw - paneRect.right) > 80);
      const cRect = this.detectTranscriptContentRect(compRect);
      const sBtn = document.querySelector('[data-pulse-composer="true"] button[type="submit"],[data-pulse-composer="true"] button[aria-label="发送"],[data-pulse-composer="true"] button[aria-label="Send"],[data-pulse-composer="true"] button.bg-composer-primary');
      const sR0 = sBtn?.getBoundingClientRect();
      const sRect = sR0 && sR0.width > 4 && sR0.height > 4 ? sR0 : null;
      const contentRight = Math.max(compRect?.right || 0, cRect?.right || 0, sRect?.right || 0);
      const gap = Math.floor((paneRect?.right ?? vw) - contentRight);
      // Mirror setRailRightOffset: 28px to the dock's left edge + rail + 4px text clearance.
      // Size from the host, never the last rendered width. The rail yields first if only the dock fits.
      const railOn = railInfo ? railInfo.active : cRect?.height > 60;
      const reserve = railOn ? 32 + Math.max(30, railInfo?.width || 0) : 22;
      const dW = clamp(gap - (gap >= 220 + reserve ? reserve : 22), 220, 244);
      if (this.dockEl && this.dockEl.style.width !== dW + 'px') this.dockEl.style.width = dW + 'px';
      if (this.dockEl && !this.dockEl.hidden && this.dockEl.offsetHeight > 80) this._lastDockHeight = this.dockEl.offsetHeight;
      const dH = Math.min(Math.max(160, vh - 100), Math.max(this._lastDockHeight || 420, 340));
      const dB = Math.min(vh - 16, 84 + dH);
      const dockRect = { left: vw - 14 - dW, right: vw - 14, top: 84, bottom: dB, width: dW, height: Math.max(0, dB - 84) };
      const ov = this.detectRightHostOverlays({ left: dockRect.left - 12, right: vw, top: 24, bottom: vh - 4, width: Math.max(0, vw - dockRect.left + 12), height: Math.max(0, vh - 28) });
      const hasRightOverlay = ov.hit;
      this._dockOverlayHidden = hasRightOverlay;
      const occupied = !compRect || hasRightSplit || hasRightOverlay || vh < 420 || gap < dW + 22;
      if (hasRightOverlay || !occupied) this._dockTempPeek = false;
      this._dockAutoCollapsed = occupied;
      const k = `${+this.rightDock}:${+this.rightDockCollapsed}:${+this._dockModalHidden}:${+this._dockOverlayHidden}:${+occupied}:${+this._dockTempPeek}`;
      if (this._lastDockLayoutKey !== k) { this._lastDockLayoutKey = k; this.refreshRightDock(); }
      return { paneRect, hasRightSplit, hasRightOverlay, occupied, contentRight, contentRect: cRect, overlayRects: ov.rects, dockRect };
    }

    getRightDockReserve() {
      if (!this.rightDock || this._dockModalHidden || this._dockOverlayHidden) return 0;
      if (this._dockTempPeek) return 26;
      if (this.dockEl && !this.dockEl.hidden) return (this.dockEl.offsetWidth > 100 ? this.dockEl.offsetWidth : 244) + 18;
      return (this.dockTabEl && !this.dockTabEl.hidden) ? 26 : 0;
    }

    refreshRightDockLiveTimers() {
      if (!this.dockEl) return;
      const s = this.telemetry?.session || {};
      const elEl = this.dockEl.querySelector('[data-prd-elapsed]');
      if (elEl) {
        let sec = 0;
        if (s.activeTurn && s.activeTurnStartedAt) sec = Math.max(0, Math.round((Date.now() - Number(s.activeTurnStartedAt)) / 1000));
        else if (s.durationMs) sec = Math.max(0, Math.round(Number(s.durationMs) / 1000));
        const mm = Math.floor(sec / 60);
        const ss = String(sec % 60).padStart(2, '0');
        elEl.textContent = `用时 ${mm}:${ss}`;
      }
      const pomoEl = this.dockEl.querySelector('[data-prd-pomo]');
      if (pomoEl) {
        const p = this.getPomodoroState();
        if (p.active) {
          const rem = Math.max(0, Math.ceil(p.remainSec || 0));
          pomoEl.textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
          pomoEl.dataset.active = 'true';
        } else {
          pomoEl.textContent = '25m';
          pomoEl.dataset.active = 'false';
        }
      }
      const nowTick = Date.now();
      this.dockEl.querySelectorAll('[data-prd-sub-timer],[data-prd-bg-timer]').forEach(el => {
        const stMs = Number(el.getAttribute('data-start-ms') || 0);
        if (!stMs) return;
        const sec = Math.max(0, Math.floor((nowTick - stMs) / 1000));
        el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      });
    }

    isRightDockShowingSteps() {
      if (!this.rightDock) return false;
      const collapsed = this._dockTempPeek ? false : (this.rightDockCollapsed || this._dockAutoCollapsed);
      return !collapsed;
    }

    // Preview the live card without reserving room or changing the user's collapsed state.
    setDockPreview(on) {
      if (!this.dockEl || (on && (!this.rightDock || this._dockOverlayHidden))) return false;
      if (this.dockEl.inert !== on) {
        this.dockEl.inert = on;
        this.refreshRightDock();
      }
      return true;
    }

    refreshRightDock() {
      if (!this.dockEl || !this.dockTabEl) return;
      const preview = this.dockEl.inert;
      if (!this.rightDock || (this._dockModalHidden && !preview) || this._dockOverlayHidden) {
        this.dockEl.hidden = true;
        this.dockTabEl.hidden = true;
        this.syncTurnProgressCard();
        return;
      }
      const collapsed = !preview && !this._dockTempPeek && (this.rightDockCollapsed || this._dockAutoCollapsed);
      this.dockEl.hidden = collapsed;
      this.dockEl.dataset.peek = String(Boolean(this._dockTempPeek));
      this.dockTabEl.hidden = !collapsed;

      const s = this.telemetry?.session || {};
      const q = this.telemetry?.quota || {};
      const gv = this._resolveGitView();
      const { g, gd, files, dirtyCount, totalAdd, totalDel, stale, failed, clean } = gv;
      const phase = s.activePhase || 'idle';
      const isBusy = ['thinking', 'tool', 'generating'].includes(phase);

      // Resolve visible-window context (subagents + parallel background sessions + visible main session) for both collapsed tab dot and expanded dock
      const nowDock = Date.now();
      const uiCtx = this.telemetry?.uiContext || null;
      const effIsNewChat = uiCtx ? Boolean(uiCtx.isNewChat) : Boolean(s.isNewChat);
      const curThreadId = effIsNewChat ? '' : String(uiCtx ? (uiCtx.threadId || '') : (s.threadId || ''));
      const lockedTid = uiCtx ? '' : String(this.telemetry?.lockedThreadId || '');
      const sa = uiCtx ? (uiCtx.subagents || null) : (this.telemetry?.subagents || null);
      const saParentId = String(sa?.parentThreadId || '');
      const subOwnerOk = !effIsNewChat && Boolean(sa) && (
        !saParentId || !curThreadId || saParentId === curThreadId || (lockedTid && sa.lockedSubagentId === lockedTid)
      );
      const allSubs = subOwnerOk && Array.isArray(sa?.items) ? sa.items.filter(it => it && isSafeTaskId(it.threadId)) : [];
      const subIdSet = new Set(allSubs.map(it => it.threadId));
      const subScopeSig = effIsNewChat ? '__new__' : `${saParentId || curThreadId}|${lockedTid}`;
      if (subScopeSig !== this._lastSubScopeSig) {
        this._lastSubScopeSig = subScopeSig;
        this._dockSubsOpen = null;
        this._subDoneSeen.clear();
        this._nextSubEvictAt = 0;
      }
      let nextEvictAt = 0;
      const visSubs = [];
      for (const it of allSubs) {
        const st = it.status || 'idle';
        const seenKey = `${subScopeSig}:${it.threadId}`;
        if (st === 'completed') {
          const realDoneAt = Number(it.completedAt || it.statusUpdatedAt || 0);
          let doneAt = realDoneAt > 0 ? realDoneAt : (this._subDoneSeen.get(seenKey) || 0);
          if (!doneAt) { doneAt = nowDock; this._subDoneSeen.set(seenKey, doneAt); }
          const evictAt = doneAt + 10000;
          if (nowDock >= evictAt) continue;
          if (!nextEvictAt || evictAt < nextEvictAt) nextEvictAt = evictAt;
          visSubs.push(it);
        } else if (st === 'running' || st === 'waiting' || (st === 'error' && !it.isStopped)) {
          this._subDoneSeen.delete(seenKey);
          visSubs.push(it);
        } else if (st === 'stopped') {
          this._subDoneSeen.delete(seenKey);
          const stopAt = Number(it.stoppedAt || it.statusUpdatedAt || 0);
          if (!stopAt || (nowDock - stopAt) <= 600000) visSubs.push(it);
        }
      }
      this._nextSubEvictAt = nextEvictAt;

      const bg = uiCtx ? (uiCtx.backgroundTasks || null) : (this.telemetry?.backgroundTasks || null);
      const curMainId = effIsNewChat ? '' : (uiCtx ? curThreadId : String((subOwnerOk ? saParentId : '') || s.threadId || ''));
      const hasBgItems = Array.isArray(bg?.items);
      const visBg = hasBgItems ? bg.items.filter(it => {
        if (!it || !isSafeTaskId(it.threadId)) return false;
        if (curMainId && it.threadId === curMainId) return false;
        if (subIdSet.has(it.threadId)) return false;
        const st = it.status || 'idle';
        if (st === 'waiting' || st === 'running' || (st === 'error' && !it.isStopped)) return true;
        if (st === 'stopped') {
          const stopAt = Number(it.stoppedAt || it.statusUpdatedAt || it.updatedAt || 0);
          return !stopAt || (nowDock - stopAt) <= 180000;
        }
        if (st === 'completed') {
          const doneAt = Number(it.completedAt || it.statusUpdatedAt || it.updatedAt || 0);
          return !doneAt || (nowDock - doneAt) <= 180000;
        }
        return false;
      }) : [];

      const isWaitItem = x => x.status === 'waiting' || (x.status === 'running' && Boolean(x.waitingForInput));
      const isErrItem = x => x.status === 'error' && !x.isStopped;
      const isRunItem = x => x.status === 'running' && !x.waitingForInput;
      const waitSubs = visSubs.filter(isWaitItem).length;
      const errSubs = visSubs.filter(isErrItem).length;
      const runSubs = visSubs.filter(isRunItem).length;
      const liveSubs = waitSubs + runSubs;
      const waitBg = hasBgItems ? visBg.filter(isWaitItem).length : Number(bg?.waitingCount || 0);
      const errBg = hasBgItems ? visBg.filter(isErrItem).length : Number(bg?.errorCount || 0);
      const runBg = hasBgItems ? visBg.filter(isRunItem).length : Number(bg?.runningCount || 0);
      const liveBg = waitBg + runBg;

      const tabDot = this.dockTabEl.querySelector('[data-prdt-dot]');
      if (tabDot) {
        const visMain = effIsNewChat
          ? null
          : (uiCtx
              ? ((curThreadId && Array.isArray(this.telemetry?.sessionsList)
                  ? this.telemetry.sessionsList.find(x => x && x.threadId === curThreadId)
                  : null) || (uiCtx.status || uiCtx.activePhase || uiCtx.waitingForInput ? uiCtx : null))
              : s);
        const mainPhaseRaw = String(visMain?.activePhase || 'idle');
        const mainStatusRaw = String((uiCtx && visMain?.ownStatus) ? visMain.ownStatus : (visMain?.status || ''));
        const mainIsStopped = Boolean(visMain?.isStopped || mainStatusRaw === 'stopped');
        const mainWaiting = Boolean(visMain && !mainIsStopped && (
          mainStatusRaw === 'waiting' || mainPhaseRaw === 'waiting'
          || (Boolean(visMain.waitingForInput) && !['completed', 'idle', 'error'].includes(mainStatusRaw))
        ));
        const mainBusyPhase = (!visMain || mainIsStopped) ? ''
          : (['thinking', 'tool', 'generating'].includes(mainPhaseRaw)
              ? mainPhaseRaw
              : (mainStatusRaw === 'running' ? 'tool' : ''));
        const mainErr = Boolean(visMain && !mainIsStopped && (mainStatusRaw === 'error' || mainPhaseRaw === 'error'));
        const mainRestPhase = (!visMain || mainIsStopped) ? 'idle' : (mainPhaseRaw === 'completed' ? 'completed' : 'idle');
        const tabPhase = mainWaiting
          ? 'waiting'
          : mainBusyPhase
            ? mainBusyPhase
            : (waitSubs > 0 || waitBg > 0)
              ? 'waiting'
              : (mainErr || errSubs > 0 || errBg > 0)
                ? 'error'
                : (runSubs > 0 || runBg > 0)
                  ? 'tool'
                  : mainRestPhase;
        tabDot.dataset.phase = tabPhase;
        this.dockTabEl.dataset.urgent = String(tabPhase === 'waiting' || tabPhase === 'error');
      }
      if (collapsed) {
        if (this.statusCard?.side === 'right') this.statusCard.hide();
        return;
      }

      if (g.dirtyCount > 0 && !gd && Date.now() - this._lastGitFetchAt > 12000) {
        this._lastGitFetchAt = Date.now();
        this._requestGitDiff('gd_dock');
      }

      const dot = this.dockEl.querySelector('[data-prd-dot]');
      if (dot) dot.dataset.phase = phase;

      const diffEl = this.dockEl.querySelector('.prd-diff');
      if (diffEl) {
        const unavailable = failed || (!gd && !g.ok && !stale && !gv.branchRaw && g.dirtyCount == null && !files.length);
        const gitButton = diffEl.parentElement;
        diffEl.hidden = unavailable;
        if (!unavailable) gitButton.removeAttribute('title');
        if (unavailable) {
          diffEl.textContent = '';
          // Keep the action available. Git errors may contain local paths or raw command output.
          const error = String(gd?.error || g.error || '');
          gitButton.title = !error && !gd && !g.cwd ? '当前会话暂无 Git 信息'
            : !error && !gd ? '正在读取 Git 改动'
            : /not[- ](?:a[- ])?git[- ]repo/i.test(error) ? '当前目录不是 Git 仓库'
            : /ETIMEDOUT|timeout/i.test(error) ? '读取 Git 改动超时，点击重试'
            : /EACCES|EPERM|permission denied/i.test(error) ? '没有权限读取 Git 改动'
            : '暂时无法读取 Git 改动，点击查看详情';
        } else if (stale) {
          diffEl.innerHTML = (totalAdd || totalDel)
            ? `<span class="prd-meta">缓存</span><b class="prd-add">+${totalAdd}</b><em class="prd-del">-${totalDel}</em>`
            : (dirtyCount > 0 ? `<span class="prd-dirty">缓存 ${dirtyCount} 变更</span>` : `<span class="prd-meta">缓存过期</span>`);
        } else if (!clean && (totalAdd || totalDel)) {
          diffEl.innerHTML = `<b class="prd-add">+${totalAdd}</b><em class="prd-del">-${totalDel}</em>`;
        } else if (!clean && dirtyCount > 0) {
          diffEl.innerHTML = `<span class="prd-dirty">${dirtyCount} 变更</span>`;
        } else if (gv.branchRaw) {
          diffEl.innerHTML = `<span class="prd-meta">${esc(gv.branchRaw.slice(0, 12))}</span>`;
        } else {
          diffEl.innerHTML = `<span class="prd-meta">无改动</span>`;
        }
      }

      const fSec = this.dockEl.querySelector('[data-prd-files-sec]');
      const fCnt = this.dockEl.querySelector('[data-prd-fcount]');
      const fList = this.dockEl.querySelector('[data-prd-flist]');
      if (fSec && fCnt && fList) {
        fSec.hidden = failed || files.length === 0;
        fCnt.textContent = stale ? `缓存 ${dirtyCount}` : String(dirtyCount);
        fSec.dataset.open = String(Boolean(this._dockFilesOpen));
        fList.hidden = !this._dockFilesOpen;
        if (failed || !files.length) {
          if (fList._lastHtml || fList.innerHTML) { fList._lastHtml = ''; fList.innerHTML = ''; }
        } else if (this._dockFilesOpen && files.length) {
          const nextFHtml = files.slice(0, 5).map(f => `
            <div class="prd-frow-wrap">
              <button type="button" class="prd-frow" data-prd-file="${esc(f.path)}" title="点击插入路径追问">
                <span class="prd-fst" data-st="${esc(f.status || 'M')}">${esc(gitStatus(f.status))}</span>
                <span class="prd-fpath">${esc(f.path.split('/').pop())}</span>
                ${(f.add || f.del) ? `<span class="prd-fnum">${f.add ? `<b>+${f.add}</b>` : ''}${f.del ? `<em>-${f.del}</em>` : ''}</span>` : ''}
              </button>
              <button type="button" class="prd-fdiff" data-prd-diff="${esc(f.path)}" aria-label="预览文件改动" title="预览文件改动">${ic('eye', 11)}</button>
            </div>`).join('') + `
            <div class="prd-fbar">
              ${stale ? '' : `<button type="button" class="prd-fbar-btn is-pri" data-prd-act="review-git">${ic('search', 11)}<span>审阅改动</span></button>`}
              <button type="button" class="prd-fbar-btn" data-prd-act="git">${ic('fileCode', 11)}<span>完整清单</span></button>
            </div>`;
          if (fList._lastHtml !== nextFHtml) { fList._lastHtml = nextFHtml; fList.innerHTML = nextFHtml; }
        }
      }

      const phaseEl = this.dockEl.querySelector('[data-prd-phase]');
      const rateEl = this.dockEl.querySelector('[data-prd-rate]');
      const subEl = this.dockEl.querySelector('[data-prd-sub]');
      const errCount = s.isNewChat ? 0 : Number(this.telemetry?.tools?.errorCalls || 0);
      this.dockEl.toggleAttribute('data-plan', s.turnSteps?.source === 'plan');
      this.dockEl.toggleAttribute('data-rest', !isBusy);
      const dispPhase = s.waitingForInput ? 'waiting'
        : phase === 'tool' ? 'tool'
        : phase === 'generating' ? 'generating'
        : phase === 'thinking' ? 'thinking'
        : phase === 'completed' ? 'completed'
        : 'idle';
      if (phaseEl) {
        phaseEl.dataset.phase = dispPhase;
        phaseEl.textContent = dispPhase === 'waiting'
          ? '等待操作确认'
          : dispPhase === 'tool'
            ? (s.turnSteps?.items?.findLast(x => x.status === 'active')?.label?.split(' · ')[0] || '正在执行')
            : dispPhase === 'generating'
              ? '正在生成回复'
              : dispPhase === 'thinking'
                ? '正在思考'
                : dispPhase === 'completed'
                  ? '本轮已完成'
                  : s.isNewChat ? '等待首条消息' : '待命就绪';
      }
      if (rateEl) {
        const showRate = dispPhase === 'generating' && Number(s.speed) > 0;
        rateEl.hidden = !showRate;
        if (showRate) rateEl.textContent = `${Number(s.speed).toFixed(1)} t/s`;
      }
      if (subEl) {
        const resting = dispPhase === 'idle' || dispPhase === 'completed';
        const detail = dispPhase === 'waiting'
          ? activeAction(s) === '向你提问' ? '请回答对话中的问题' : '请在对话中确认操作'
          : resting
            ? (s.isNewChat ? '新对话' : g.folderName || s.folderName || '本地工作区')
            : (s.contextHealth?.advice || `上下文 ${(s.contextPercent || 0).toFixed(0)}%`);
        subEl.toggleAttribute('data-project', resting);
        subEl.title = resting && !s.isNewChat && s.title ? String(s.title) : detail;
        subEl.textContent = detail;
      }
      this.orbSpinner?.setState({ phase: s.turnSteps?.source === 'plan' ? 'idle' : dispPhase, speed: s.speed || 0, isLight: this.isLight,
        accent: this.chromaSync === false ? null : this.themeAccent });

      const ts = s.turnSteps || { items: [], doneCount: 0, totalCount: 0, progressPercent: 0 };
      const scntEl = this.dockEl.querySelector('[data-prd-scnt]');
      const spctEl = this.dockEl.querySelector('[data-prd-spct]');
      const dotBar = this.dockEl.querySelector('[data-prd-dotbar]');
      const stepsBox = this.dockEl.querySelector('[data-prd-steps]');
      const showSteps = ts.totalCount > 0 && (isBusy || phase === 'completed' || ts.items.some(x => x.status === 'active' || x.status === 'waiting'));
      if (scntEl) {
        scntEl.hidden = !showSteps;
        if (showSteps) scntEl.textContent = `${ts.doneCount}/${ts.totalCount}`;
      }
      if (spctEl) {
        spctEl.hidden = !showSteps;
        if (showSteps) spctEl.textContent = `${ts.progressPercent}%`;
      }
      if (dotBar) {
        dotBar.hidden = !showSteps;
        if (showSteps) {
          const totalLeds = 14;
          const lit = Math.max(1, Math.min(totalLeds, Math.round((clamp(ts.progressPercent, 5, 100) / 100) * totalLeds)));
          const key = `${lit}_${dispPhase}`;
          if (dotBar._ledKey !== key) {
            dotBar._ledKey = key;
            dotBar.innerHTML = Array.from({ length: totalLeds }, (_, i) => {
              const cls = i < lit - 1 ? 'is-lit' : (i === lit - 1 ? (isBusy ? 'is-head' : 'is-lit') : '');
              return `<i class="${cls}"></i>`;
            }).join('');
          }
        }
      }
      if (stepsBox) {
        stepsBox.hidden = !showSteps;
        if (!showSteps && stepsBox._lastHtml) { stepsBox.replaceChildren(); stepsBox._lastHtml = ''; }
        const lblEl = this.dockEl.querySelector('[data-prd-prog-lbl]');
        if (lblEl) lblEl.textContent = ts.source === 'plan' ? '执行计划' : '最近步骤';
        if (showSteps) {
          let dockItems;
          if (ts.source === 'plan') {
            const ai = ts.items.findIndex(x => x.status === 'active' || x.status === 'waiting');
            const start = ai < 0 ? Math.max(0, ts.items.length - 6) : Math.max(0, Math.min(ts.items.length - 6, ai - 2));
            dockItems = ts.items.slice(start, start + 6);
          } else {
            dockItems = ts.items.slice(-4);
          }
          const nextSHtml = dockItems.map(st => {
            const sym = stepBadge(st.status,true);
            return `<div class="prd-srow" data-st="${esc(st.status)}">${sym}<span title="${esc(st.label)}">${esc(st.label)}</span></div>`;
          }).join('');
          if (stepsBox._lastHtml !== nextSHtml) { stepsBox._lastHtml = nextSHtml; stepsBox.innerHTML = nextSHtml; }
        }
      }

      const toolsEl = this.dockEl.querySelector('[data-prd-tools]');
      if (toolsEl) {
        const tc = s.isNewChat ? 0 : Number(this.telemetry?.tools?.totalCalls || 0);
        toolsEl.textContent = errCount > 0 ? `工具调用 ${tc} · 失败 ${errCount}` : `工具调用 ${tc}`;
      }
      this.refreshRightDockLiveTimers();

      const dockStIc = window.__CodexPulseIcons.statusBubbles;
      const fmtMmSs = ms => {
        const sec = Math.max(0, Math.floor(ms / 1000));
        return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      };
      const resolveElapsedHtml = (it, st, nowMs, liveAttr, isSub) => {
        const startMs = Number(it.turnStartedAt || it.activeTurnStartedAt || (isSub ? it.startedAt : 0) || 0);
        if (st === 'running' || st === 'waiting') {
          if (startMs > 0) return `<span ${liveAttr} data-start-ms="${startMs}">${fmtMmSs(Math.max(0, nowMs - startMs))}</span>`;
          if (isSub && Number.isFinite(it.durationMs) && it.durationMs > 0) return `<span>${fmtMmSs(it.durationMs)}</span>`;
          return '';
        }
        if (st === 'completed' || st === 'error' || st === 'stopped') {
          const endMs = st === 'completed'
            ? Number(it.completedAt || it.lastExecEventAt || it.statusUpdatedAt || 0)
            : st === 'error'
              ? Number(it.failedAt || it.failureDetail?.eventAt || it.lastExecEventAt || it.statusUpdatedAt || 0)
              : Number(it.stoppedAt || it.lastExecEventAt || it.statusUpdatedAt || 0);
          if (startMs > 0 && endMs >= startMs) return `<span data-frozen="1">${fmtMmSs(endMs - startMs)}</span>`;
          if (isSub && Number.isFinite(it.durationMs) && it.durationMs > 0) return `<span data-frozen="1">${fmtMmSs(it.durationMs)}</span>`;
        }
        return '';
      };

      // Right Dock Subagent Tasks (current visible conversation only, hierarchical 2-line cards, 10s completion eviction)
      const subSec = this.dockEl.querySelector('[data-prd-sub-sec]');
      const subList = this.dockEl.querySelector('[data-prd-sub-list]');
      if (subSec && subList) {
        const totalSubs = subOwnerOk ? Math.max(Number(sa?.totalCount || 0), allSubs.length) : 0;
        if (visSubs.length <= 0) this._dockSubsOpen = null;
        subSec.hidden = visSubs.length <= 0;
        if (visSubs.length > 0) {
          const isOpen = this._dockSubsOpen !== null ? this._dockSubsOpen : true;
          subSec.dataset.open = String(isOpen);
          subSec.dataset.live = String(liveSubs > 0);
          subSec.dataset.urgent = String(waitSubs > 0 || errSubs > 0);
          const togBtn = subSec.querySelector('[data-prd-act="toggle-subs"]');
          if (togBtn) togBtn.setAttribute('aria-expanded', String(isOpen));
          const bdg = subSec.querySelector('[data-prd-sub-badge]');
          if (bdg) {
            bdg.innerHTML = liveSubs > 0 ? `<i class="prd-live-dot"></i><span>${liveSubs}/${visSubs.length}</span>` : `<span>${visSubs.length}</span>`;
            bdg.title = liveSubs > 0 ? `${liveSubs} 个子代理运行中 / 当前展示 ${visSubs.length} 个` : `当前展示 ${visSubs.length} 个子代理任务`;
            bdg.dataset.live = String(liveSubs > 0);
          }
          const subAl = subSec.querySelector('[data-prd-sub-alert]');
          if (subAl) {
            const tone = waitSubs > 0 ? 'wait' : errSubs > 0 ? 'err' : liveSubs > 0 ? 'run' : (visSubs.some(x => x.status === 'completed') ? 'ok' : 'stop');
            const alHtml = waitSubs > 0 ? `${dockStIc.waiting}<span>${waitSubs}</span>`
              : errSubs > 0 ? `${dockStIc.error}<span>${errSubs}</span>`
              : liveSubs > 0 ? dockStIc.running
              : tone === 'ok' ? dockStIc.completed : dockStIc.stopped;
            const alTip = waitSubs > 0 ? `${waitSubs} 个子代理等待确认`
              : errSubs > 0 ? `${errSubs} 个子代理执行失败`
              : liveSubs > 0 ? `${liveSubs} 个子代理运行中`
              : tone === 'ok' ? '子代理刚完成' : '子代理已停止';
            subAl.hidden = false;
            subAl.dataset.tone = tone;
            subAl.title = alTip;
            subAl.setAttribute('aria-label', alTip);
            if (subAl._lastHtml !== alHtml) { subAl._lastHtml = alHtml; subAl.innerHTML = alHtml; }
          }
          const cEl = subSec.querySelector('[data-prd-sub-cost]');
          if (cEl) cEl.textContent = sa.totalCostUsd >= 0.005 ? fmtCost(sa.totalCostUsd, this.currency) : '';
          subList.hidden = !isOpen;
          if (isOpen) {
            const topItems = visSubs.slice(0, 6);
            const nextSubHtml = topItems.map(it => {
              const st = it.status || 'idle';
              const depth = Math.max(1, Math.min(4, Number(it.depth || 1)));
              const fallbackName = it.nickname || it.shortPath || '子代理';
              const goalLine = (typeof it.taskGoal === 'string' && it.taskGoal.trim()) ? it.taskGoal.trim() : fallbackName;
              const actTxt = st === 'running'
                ? (activeAction(it) || (it.activePhase === 'thinking' ? '正在思考' : it.activePhase === 'generating' ? '生成回复' : '正在执行'))
                : st === 'waiting'
                  ? (activeAction(it) || '等待确认')
                  : st === 'error'
                    ? ((it.failureDetail?.step && it.failureDetail.step.length <= 24) ? it.failureDetail.step : '执行失败')
                    : st === 'completed'
                      ? '已完成'
                      : '已停止';
              const durHtml = resolveElapsedHtml(it, st, nowDock, 'data-prd-sub-timer', true);
              const tip = `${goalLine} · ${fallbackName}${it.model ? ` · ${it.model}` : ''} · ${actTxt}`;
              return `
                <button type="button" class="prd-sub-row" data-prd-sub-id="${esc(it.threadId)}" data-st="${esc(st)}" data-depth="${depth}" title="${esc(tip)}">
                  <span class="prd-sub-l1">${dockStIc[st] || dockStIc.stopped}<span class="prd-sub-goal">${esc(goalLine)}</span></span>
                  <span class="prd-sub-l2"><span class="prd-sub-act">${esc(actTxt)}</span>${durHtml ? `<span class="prd-sub-sep">·</span>${durHtml}` : ''}</span>
                </button>`;
            }).join('') + `
              <button type="button" class="prd-sub-more" data-prd-act="open-subs">
                <span>查看全部 ${totalSubs} 个子代理</span>${ic('chevronRight', 11)}
              </button>`;
            if (subList._lastHtml !== nextSubHtml) { subList._lastHtml = nextSubHtml; subList.innerHTML = nextSubHtml; }
          }
        }
      }

      // Right Dock Parallel Background Sessions Strip (0px hidden when no other active/recent sessions; independent from subagents)
      const bgSec = this.dockEl.querySelector('[data-prd-bg-sec]');
      const bgList = this.dockEl.querySelector('[data-prd-bg-list]');
      if (bgSec && bgList) {
        if (visBg.length <= 0 || (liveBg > 0 && this._lastBgLive === 0) || (waitBg > this._lastBgUrgent)) {
          this._dockBgOpen = null;
        }
        this._lastBgLive = liveBg;
        this._lastBgUrgent = waitBg;
        bgSec.hidden = visBg.length <= 0;
        if (bgSec.hidden && this.statusCard?.side === 'right') this.statusCard.hide();
        if (visBg.length > 0) {
          const isOpen = this._dockBgOpen !== null ? this._dockBgOpen : true;
          bgSec.dataset.open = String(isOpen);
          bgSec.dataset.urgent = String(waitBg > 0 || errBg > 0);
          bgSec.dataset.live = String(liveBg > 0);
          const togBtn = bgSec.querySelector('[data-prd-act="toggle-bg"]');
          if (togBtn) togBtn.setAttribute('aria-expanded', String(isOpen));
          const bdg = bgSec.querySelector('[data-prd-bg-badge]');
          if (bdg) {
            bdg.textContent = String(liveBg > 0 ? liveBg : visBg.length);
            bdg.dataset.live = String(liveBg > 0);
          }
          const alEl = bgSec.querySelector('[data-prd-bg-alert]');
          if (alEl) {
            const tone = waitBg > 0 ? 'wait' : errBg > 0 ? 'err' : liveBg > 0 ? 'run' : (visBg.some(x => x.status === 'completed') ? 'ok' : 'stop');
            const alHtml = waitBg > 0 ? `${dockStIc.waiting}<span>${waitBg}</span>`
              : errBg > 0 ? `${dockStIc.error}<span>${errBg}</span>`
              : liveBg > 0 ? dockStIc.running
              : tone === 'ok' ? dockStIc.completed : dockStIc.stopped;
            const alTip = waitBg > 0 ? `${waitBg} 个后台会话等待确认`
              : errBg > 0 ? `${errBg} 个后台会话执行失败`
              : liveBg > 0 ? `${liveBg} 个后台会话运行中`
              : tone === 'ok' ? '后台会话刚完成' : '后台会话已停止';
            alEl.hidden = false;
            alEl.dataset.tone = tone;
            alEl.title = alTip;
            alEl.setAttribute('aria-label', alTip);
            if (alEl._lastHtml !== alHtml) { alEl._lastHtml = alHtml; alEl.innerHTML = alHtml; }
          }
          bgList.hidden = !isOpen;
          if (!isOpen && this.statusCard?.side === 'right') this.statusCard.hide();
          if (isOpen) {
            const stTipMap = { waiting: '等待确认', error: '执行失败', completed: '刚完成', stopped: '已停止', running: '运行中' };
            // Only mirror confirmed unread marks from a matching sidebar thread.
            const threadKey = id => String(id || '').toLowerCase().replace(/^local:/, '');
            const unread = new Set();
            for (const badge of document.querySelectorAll('[data-app-action-sidebar-thread-row] > .pulse-sb-badge[data-unread="true"]')) {
              const row = badge.parentElement.dataset;
              unread.add(threadKey(row.sidebarArchiveThreadId || row.appActionSidebarThreadId));
            }
            const nextBgHtml = visBg.slice(0, 4).map(it => {
              const st = it.status || 'running';
              const durHtml = resolveElapsedHtml(it, st, nowDock, 'data-prd-bg-timer', false);
              const metaHtml = `${durHtml}${dockStIc[st] || dockStIc.stopped}`;
              const tip = `${it.folderName ? `[${it.folderName}] ` : ''}${it.title || '后台会话'} · ${stTipMap[st] || '运行中'}${activeAction(it) ? ` · ${activeAction(it)}` : ''}（点击切换）`;
              const tipAttr = (st === 'error' || st === 'stopped') ? `aria-label="${esc(tip)}"` : `title="${esc(tip)}"`;
              return `
                <button type="button" class="prd-bg-row" data-prd-bg-tid="${esc(it.threadId)}" data-prd-bg-title="${esc(it.title || '')}" data-prd-bg-folder="${esc(it.folderName || '')}" data-st="${esc(st)}" ${tipAttr}>
                  <span class="prd-bg-name">${esc(it.title || '后台会话')}</span>
                  <span class="prd-bg-meta" data-unread="${unread.has(threadKey(it.threadId))}">${metaHtml}${ic('chevronRight', 10)}</span>
                </button>`;
            }).join('');
            if (bgList._lastHtml !== nextBgHtml) { bgList._lastHtml = nextBgHtml; bgList.innerHTML = nextBgHtml; }
          }
          if (this.statusCard?.side === 'right') this.statusCard.syncTelemetry(this.telemetry);
        }
      }

      const liveQWins = (q.windows || []).filter(w => !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > Date.now()));
      const w5 = liveQWins.find(w => w.minutes && w.minutes <= 360) || null;
      const ww = liveQWins.find(w => w.minutes && w.minutes > 360) || null;
      const ctxPct = clamp(s.contextPercent || 0, 0, 100);
      const cachePct = clamp(s.sessionCacheRate ?? s.cacheHitRate ?? 0, 0, 100);
      const planEl = this.dockEl.querySelector('[data-prd-plan]');
      const rcCount = Number(q.resetCredits?.availableCount || 0);
      if (planEl) {
        const planBase = q.plan ? String(q.plan).toUpperCase() : '本地';
        const issue = this.telemetry?.quotaError;
        const sessionOnly = issue === 'denied' && q.source === 'session';
        planEl.textContent = issue ? (q.windows?.length ? (sessionOnly ? '会话记录' : '上次数据') : '暂不可用') : rcCount > 0 ? `${planBase} · ${rcCount}卡` : planBase;
        planEl.title = quotaNotice(issue, q.windows?.length, q.source) || (rcCount > 0 ? `当前账号有 ${rcCount} 张官方可用免费重置卡` : '');
      }

      const box = (key, title, label, value, pct, tone = 'normal') => {
        const button = this.dockEl.querySelector(`.prd-qbox[data-mkey="${key}"]`);
        const bar = button.querySelector('em');
        button.title = title;
        button.querySelector('span').textContent = label;
        button.querySelector('b').textContent = value;
        bar.style.width = Math.round(clamp(pct)) + '%';
        bar.dataset.tone = tone;
        return button;
      };
      const quota = (key, w) => {
        if (!w) return box(key, '查看官方配额', '周剩余', '—', 0);
        const meta = describeWindowMeta(w);
        const rem = clamp(100 - w.usedPercent);
        const threshold = meta.isShort ? 20 : this.quotaWarnPct;
        box(key, meta.fullLabel + '剩余', meta.shortTag + '剩余', Math.round(rem) + '%', rem, threshold > 0 && rem <= threshold ? 'warn' : 'normal');
      };
      if (w5 && ww) quota('reset', w5);
      else {
        const next = nextReset(liveQWins);
        box('reset', next.title, '重置', next.text, next.pct);
      }
      quota('quota', ww || w5);
      const tier = getCtxTier(ctxPct);
      const tone = ctxPct >= 75 ? 'neutral' : 'cyan';
      this.dockEl.toggleAttribute('data-ctx-note', ctxPct >= 75 && Boolean(this.ctxGuardEl?.hidden) && this._guardDismissedMap.has(String(s.threadId || s.title || 'active')));
      box('context', '上下文已用比例，点击查看构成和压缩选项', '上下文', Math.round(ctxPct) + '%', ctxPct, tone).dataset.ctxTier = tier;
      box('cache', '缓存命中率，点击查看生成速度和最近操作', '缓存命中', s.isNewChat ? '—' : Math.round(cachePct) + '%', cachePct, 'ok');
      this.refreshRightDockResetPred(w5, ww);
      this.syncTurnProgressCard();
    }

    refreshRightDockResetPred(w5 = null, ww = null) {
      const wrap = this.dockEl?.querySelector('[data-prd-reset-wrap]');
      const body = this.dockEl?.querySelector('[data-prd-reset-body]');
      const toggleBtn = this.dockEl?.querySelector('[data-prd-act="toggle-reset"]');
      const strip = this.dockEl?.querySelector('[data-prd-reset]');
      if (!wrap || !body || !strip) return;
      const q = this.telemetry?.quota || {};
      const liveWins = (q.windows || []).filter(w => !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > Date.now()));
      const win5 = w5 || liveWins.find(w => w.minutes && w.minutes <= 360) || null;
      const winW = ww || liveWins.find(w => w.minutes && w.minutes > 360) || liveWins[0] || null;
      const p5 = win5 ? buildResetPrediction(win5) : null;
      const pW = winW && winW !== win5 ? buildResetPrediction(winW) : (winW && !p5 ? buildResetPrediction(winW) : null);
      const list = [p5, pW].filter(Boolean);
      const hasComm = Boolean(this.telemetry?.tiboReset?.ok);
      wrap.hidden = !list.length && !hasComm;
      if (wrap.hidden) return;
      const isOpen = Boolean(this._dockResetOpen);
      wrap.dataset.open = String(isOpen);
      if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(isOpen));
      body.hidden = !isOpen;

      if (!list.length) {
        strip.hidden = true;
      } else {
        const rank = s => (s === 'depleting' ? 3 : s === 'tight' ? 2 : s === 'steady' ? 1 : 0);
        list.sort((a, b) => (rank(b.status) - rank(a.status)) || (a.resetAt - b.resetAt));
        const pick = list[0];
        strip.hidden = false;
        strip.dataset.status = pick.status;
        const tEl = strip.querySelector('[data-prd-rs-title]');
        const cdEl = strip.querySelector('[data-prd-rs-cd]');
        const msgEl = strip.querySelector('[data-prd-rs-msg]');
        const tag = pick.shortTag ? `${pick.shortTag}重置` : (pick.windowKind === '5h' ? '5h 重置' : '周重置');
        if (tEl) tEl.textContent = `${tag} · ${pick.resetClock}`;
        if (cdEl) cdEl.textContent = fmtRemPrefix(pick.countdown);
        if (msgEl) msgEl.textContent = pick.headline;
      }
      this.refreshRightDockTibo();
    }

    refreshRightDockTibo() {
      const el = this.dockEl?.querySelector('[data-prd-tibo]');
      if (!el) return;
      const tb = this.telemetry?.tiboReset;
      const pctEl = el.querySelector('[data-prd-tb-pct]');
      if (!tb || !tb.ok) {
        el.dataset.level = 'low';
        if (pctEl) pctEl.textContent = '查看';
        return;
      }
      el.dataset.level = tb.level || 'watch';
      if (pctEl) pctEl.textContent = tb.prob24h != null ? `24h ${Math.round(tb.prob24h)}%` : (tb.levelLabel || '查看');
    }

    mountPopover() {
      const pop = document.createElement('section');
      pop.id = 'pulse-optics-popover';
      pop.hidden = true;
      pop.setAttribute('role', 'dialog');
      this.pop = pop;
      this.shadow.appendChild(pop);

      pop.addEventListener('click', e => {
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.hasAttribute('data-pv-close')) { this.closePopover(); return; }
        if (btn.hasAttribute('data-pv-dash')) {
          const tab = btn.getAttribute('data-pv-dash') || 'overview';
          this.closePopover();
          this.onOpenDashboard?.(tab);
          return;
        }
        if (btn.hasAttribute('data-pv-refresh')) {
          this.onCommand?.({ type: 'refreshQuota' });
          btn.textContent = '刷新中…';
          return;
        }
        if (btn.hasAttribute('data-pv-compact')) {
          this.triggerManualCompact('popover', this._popoverCompactCapture);
          return;
        }
        if (btn.hasAttribute('data-pv-gitfile')) {
          const fp = btn.getAttribute('data-pv-gitfile') || '';
          if (fp) this.openFileDiff(fp);
          return;
        }
        if (btn.hasAttribute('data-pv-diff-back')) {
          this.activeDiffPath = '';
          this.activeDiffLoading = false;
          this.fileDiffData = null;
          this.renderPopoverContent();
          this.positionPopover();
          return;
        }
        if (btn.hasAttribute('data-pv-diff-review')) {
          if (!this._isFileDiffMatch(this.fileDiffData)) { this._clearFileDiff(); this.closePopover(); return; }
          const fp = this.activeDiffPath;
          if (fp) {
            const fd = this.fileDiffData;
            const stat = (fd && fd.ok !== false && (fd.add || fd.del)) ? `（+${fd.add} / -${fd.del}）` : '';
            this.onInsertText?.(`请重点审阅 \`${fp}\`${stat} 的本次改动，检查边界条件、潜在回归与性能风险，并给出具体修改建议。`);
            this.closePopover();
          }
          return;
        }
        if (btn.hasAttribute('data-pv-diff-insert')) {
          if (!this._isFileDiffMatch(this.fileDiffData)) { this._clearFileDiff(); this.closePopover(); return; }
          const fp = this.activeDiffPath;
          if (fp) {
            this.onInsertText?.(`请检查 \`${fp}\` 的改动：`);
            this.closePopover();
          }
          return;
        }
        if (btn.hasAttribute('data-pv-diff-copy')) {
          if (!this._isFileDiffMatch(this.fileDiffData)) { this._clearFileDiff(); this.closePopover(); return; }
          const fp = this.activeDiffPath;
          if (fp) {
            try { navigator.clipboard?.writeText(fp); } catch {}
            btn.innerHTML = `${ic('check', 11)}<span>已复制</span>`;
            setTimeout(() => { if (btn.isConnected) btn.innerHTML = `${ic('copy', 11)}<span>复制路径</span>`; }, 1300);
          }
          return;
        }
        if (btn.hasAttribute('data-pv-gitreview')) {
          const prompt = this.buildGitReviewPrompt('review');
          if (prompt) {
            this.onInsertText?.(prompt);
            this.closePopover();
          }
          return;
        }
        if (btn.hasAttribute('data-pv-gitall')) {
          const prompt = this.buildGitReviewPrompt('list');
          if (prompt) {
            this.onInsertText?.(prompt);
            this.closePopover();
          }
          return;
        }
      });

      pop.addEventListener('pointermove', e => {
        const box = e.target.closest('#pv-wave-interactive');
        if (!box || !this.curvePts.length) return;
        const r = box.getBoundingClientRect();
        const u = clamp(((e.clientX - r.left) / Math.max(1, r.width)) * 300, 0, 300);
        let best = this.curvePts[0];
        for (const p of this.curvePts) if (Math.abs(p.x - u) < Math.abs(best.x - u)) best = p;
        const line = this.pop.querySelector('#pv-xhair');
        const ds = this.pop.querySelector('#pv-xdot-s');
        const dc = this.pop.querySelector('#pv-xdot-c');
        const tip = this.pop.querySelector('#pv-xreadout');
        if (line) { line.setAttribute('x1', best.x.toFixed(1)); line.setAttribute('x2', best.x.toFixed(1)); }
        if (ds) { ds.setAttribute('cx', best.x.toFixed(1)); ds.setAttribute('cy', best.sy.toFixed(1)); }
        if (dc) { dc.setAttribute('cx', best.x.toFixed(1)); dc.setAttribute('cy', best.cy.toFixed(1)); }
        if (tip) {
          tip.textContent = `#${best.idx} ${best.model || ''} · ${(best.speed || 0).toFixed(1)} tok/s · 缓存 ${(best.cacheRate || 0).toFixed(0)}% · 首字等待 ${toolDuration(best.firstTokenMs)} · ${fmtCost(best.costUsd || 0, this.currency)}`;
        }
      });

      pop.addEventListener('pointerover', e => {
        const slice = e.target.closest('[data-pv-slice]');
        if (slice && this.vial) this.vial.impulse(0.16);
      });

      this._onDocDown = e => {
        const path = e.composedPath();
        if (this.openKind) {
          if (!path.includes(this.pop) && (!this.inlineHost || !path.includes(this.inlineHost)) && (!this.floatBar || !path.includes(this.floatBar)) && (!this.gitBar || !path.includes(this.gitBar)) && (!this.dockEl || !path.includes(this.dockEl))) {
            this.closePopover();
          }
        }
        if (this._dockTempPeek) {
          const inDock = this.dockEl && path.includes(this.dockEl);
          const inTab = this.dockTabEl && path.includes(this.dockTabEl);
          const inPop = this.pop && !this.pop.hidden && path.includes(this.pop);
          if (!inDock && !inTab && !inPop) {
            this._dockTempPeek = false;
            this.refreshRightDock();
          }
        }
      };
      document.addEventListener('pointerdown', this._onDocDown);
    }

    insertCompactCommand(btn = null) {
      if (!this.onInsertCompact?.()) return false;
      if (btn) {
        const sp = btn.querySelector('span');
        if (sp) {
          const orig = sp.textContent;
          sp.textContent = '已填入 /compact';
          setTimeout(() => { if (sp.isConnected) sp.textContent = orig; }, 1400);
        } else {
          btn.textContent = '已填入 /compact';
          setTimeout(() => { if (btn.isConnected) btn.textContent = '填入 /compact'; }, 1400);
        }
      }
      return true;
    }

    triggerManualCompact(source = 'optics', captured = null) {
      return this.onManualCompact?.({ source, captured });
    }

    syncManualCompactUi() {
      const st = this.getManualCompactState?.() || { status: 'idle', label: '立即压缩', busy: false };
      const label = st.label || '立即压缩';
      const busy = Boolean(st.busy);
      const status = st.status || 'idle';
      const gBtn = this.ctxGuardEl?.querySelector('button[data-cg-act="compact"]');
      if (gBtn) {
        if (gBtn.textContent !== label) gBtn.textContent = label;
        gBtn.setAttribute('aria-busy', String(busy));
        gBtn.dataset.compactState = status;
      }
      if (this.openKind === 'context' && this.pop && !this.pop.hidden) {
        const pBtn = this.pop.querySelector('button[data-pv-compact]');
        if (pBtn) {
          const sp = pBtn.querySelector('span');
          if (sp && sp.textContent !== label) sp.textContent = label;
          pBtn.setAttribute('aria-busy', String(busy));
          pBtn.dataset.compactState = status;
        }
      }
    }

    attachToSideComposer(sideCompEl, sideTid = '') {
      this.sideCompEl = sideCompEl || null;
      this.sideThreadId = sideTid || '';
      const footerRow = sideCompEl?.isConnected
        ? (sideCompEl.querySelector('.row-start-2') || sideCompEl.querySelector('[class*="ComposerLayoutFooter-"] > div:last-child') || sideCompEl.querySelector('[class*="ComposerLayoutFooter-"]'))
        : null;
      if (!sideCompEl || !footerRow || !this.showInlineBar) {
        if (this.sideHost) this.sideHost.remove();
        this.sideHost = null;
        return false;
      }
      if (!this.sideHost || !this.sideHost.isConnected || this.sideHost.parentElement !== footerRow) {
        this.sideHost?.remove();
        document.querySelectorAll('#pulse-side-optics').forEach(n => n.remove());
        const el = document.createElement('div');
        el.id = 'pulse-side-optics';
        el.setAttribute('aria-label', '侧聊独立读数');
        const sr = el.attachShadow({ mode: 'open' });
        sr.innerHTML = `<style>:host{display:inline-flex;align-items:center;gap:6px;flex:0 1 auto;min-width:0;max-width:100%;height:22px;padding:0 6px;margin:0 4px;border-radius:99px;font:500 11px/1 'Segoe UI Variable','Segoe UI',system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--color-token-text-secondary,#a1a1aa);background:transparent;user-select:none;-webkit-user-select:none;pointer-events:none;white-space:nowrap;overflow:hidden}:host([hidden]){display:none!important}.pso-it{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}[hidden]{display:none!important}.pso-sep{width:1px;height:10px;background:rgba(255,255,255,0.12);flex:none}:host-context(html[data-pulse-light]) .pso-sep{background:rgba(24,24,27,0.12)}.pso-dot{width:5px;height:5px;border-radius:99px;background:#71717a;flex:none}:host([data-tone="normal"]) .pso-dot{background:var(--cp-accent)}:host([data-tone="fast"]) .pso-dot{background:#6ee7b7}:host([data-tone="stalled"]) .pso-dot{background:#f0bc5c}:host([data-fit="compact"]){gap:4px;padding:0 3px;margin:0 2px;font-size:10.5px}:host([data-fit="minimal"]){gap:3px;padding:0 2px;margin:0 1px;font-size:10.5px}:host([data-fit="hidden"]){display:none!important}</style><span class="pso-it pso-spd" data-mkey="speed" title="侧聊生成速度"><i class="pso-dot"></i><span data-s="tps">— tok/s</span></span><span class="pso-sep pso-sep-spd"></span><span class="pso-it pso-cache" data-mkey="cache" title="侧聊缓存命中率，即输入内容中被重复利用的比例"><span data-s="cache">缓存 —</span></span><span class="pso-sep pso-sep-cache"></span><span class="pso-it" data-mkey="context" title="侧聊上下文占比"><svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.24" stroke-width="1.1"/><circle data-s="ctx-arc" cx="8" cy="8" r="3.8" fill="none" stroke="var(--cp-accent)" stroke-width="2" stroke-dasharray="23.88" stroke-dashoffset="23.88" transform="rotate(-90 8 8)"/></svg><span data-s="ctx">—</span></span>`;
        if (footerRow.children.length >= 2) footerRow.insertBefore(el, footerRow.children[1]);
        else footerRow.appendChild(el);
        this.sideHost = el;
      }
      this.syncSideFit();
      this.updateSideTelemetry(this._sideSnap, this.sideThreadId, this._sideMainTid || '', false);
      return true;
    }

    syncSideFit() {
      const el = this.sideHost;
      const sr = el?.shadowRoot;
      const fr = el?.parentElement;
      if (!el || !sr || !fr || !this.showInlineBar) return;
      const fw = fr.clientWidth || 0;
      if (!fw) return;
      // Flatten display:contents wrappers and measure real control width inside leading flex-grow wrappers (e.g. .grow-2)
      let sibW = 0, visCount = 0;
      const collect = (parent, inLead = false) => {
        for (const ch of parent.children) {
          if (ch === el || ch.hidden) continue;
          const cs = getComputedStyle(ch);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const lead = inLead || ch.hasAttribute?.('data-composer-leading-controls');
          if (cs.display === 'contents') { collect(ch, lead); continue; }
          const rawW = ch.getBoundingClientRect().width || 0;
          if (lead && (parseFloat(cs.flexGrow) || 0) > 0 && ch.firstElementChild) {
            const inner = ch.querySelector('.w-max, button, [role="button"]');
            const iw = inner ? (inner.getBoundingClientRect().width || 0) : 0;
            if (iw > 0 && iw < rawW) { sibW += iw; visCount++; continue; }
          }
          if (rawW > 0) { sibW += rawW; visCount++; }
        }
      };
      collect(fr);
      const gap = parseFloat(getComputedStyle(fr).columnGap || getComputedStyle(fr).gap) || 6;
      const free = fw - sibW - Math.max(0, visCount) * gap - 6;
      const nextFit = free >= 190 ? 'full' : (free >= 88 ? 'compact' : (free >= 38 ? 'minimal' : 'hidden'));
      if (el.dataset.fit !== nextFit) el.dataset.fit = nextFit;
      const allowed = nextFit === 'full' ? ['speed','cache','context'] : nextFit === 'compact' ? ['cache','context'] : ['context'];
      const keys = this.barKeys().filter(k => allowed.includes(k));
      arrangeMetrics(sr, keys);
      const nextHide = !keys.length || nextFit === 'hidden';
      if (el.hidden !== nextHide) el.hidden = nextHide;
      const cNode = sr.querySelector('[data-s="cache"]');
      if (cNode) {
        const ss = this._sideSnap;
        const ok = Boolean(ss && this.sideThreadId && this.sideThreadId !== (this._sideMainTid || '') && ss.threadId === this.sideThreadId && Number.isFinite(ss.sessionCacheRate));
        const lbl = nextFit === 'compact' ? '缓 ' : '缓存 ';
        const nextTxt = ok ? `${lbl}${Math.round(ss.sessionCacheRate)}%` : `${lbl}—`;
        if (cNode.textContent !== nextTxt) cNode.textContent = nextTxt;
      }
    }

    updateSideTelemetry(sideSnap, activeSideTid = '', mainTid = '', offline = false) {
      this._sideSnap = sideSnap || null;
      this._sideMainTid = mainTid || '';
      const el = this.sideHost;
      const sr = el?.shadowRoot;
      if (!el || !sr || !el.isConnected) return;
      const valid = Boolean(!offline && sideSnap && activeSideTid && activeSideTid !== mainTid && sideSnap.threadId === activeSideTid);
      const hasCtx = valid && Boolean(sideSnap.hasContext !== false && (sideSnap.hasContext === true || sideSnap.contextUsed > 0 || sideSnap.contextPercent > 0));
      const setTxt = (sel, txt) => { const n = sr.querySelector(sel); if (n && n.textContent !== txt) n.textContent = txt; };
      setTxt('[data-s="ctx"]', hasCtx ? `${Math.min(100, Math.round(sideSnap.contextPercent || 0))}%` : '—');
      const arcEl = sr.querySelector('[data-s="ctx-arc"]');
      if (arcEl) {
        const pct = hasCtx ? Math.max(0, Math.min(100, Number(sideSnap.contextPercent || 0))) : 0;
        const off = (23.88 * (1 - pct / 100)).toFixed(2);
        const col = hasCtx && pct >= 85 ? '#f47280' : (hasCtx && pct >= 75 ? '#e5c37a' : 'var(--cp-accent)');
        if (arcEl.getAttribute('stroke-dashoffset') !== off) arcEl.setAttribute('stroke-dashoffset', off);
        if (arcEl.getAttribute('stroke') !== col) arcEl.setAttribute('stroke', col);
      }
      setTxt('[data-s="cache"]', (valid && Number.isFinite(sideSnap.sessionCacheRate)) ? `缓存 ${Math.round(sideSnap.sessionCacheRate)}%` : '缓存 —');
      setTxt('[data-s="tps"]', (valid && Number(sideSnap.speed) > 0) ? `${Number(sideSnap.speed).toFixed(1)} tok/s` : '— tok/s');
      const nextHas = valid ? '1' : '0';
      if (el.dataset.hasData !== nextHas) el.dataset.hasData = nextHas;
      const nextTone = valid && sideSnap.speedStatus ? sideSnap.speedStatus : 'idle';
      if (el.dataset.tone !== nextTone) el.dataset.tone = nextTone;
      this.syncSideFit();
    }

    composerFooter(el) {
      return el.querySelector('.row-start-2') || el.querySelector('[class*="ComposerLayoutFooter-"] > div:last-child');
    }

    gitBarMount(el) {
      const wrap = el.closest('[class*="ComposerLayoutRoot-"]') || el.parentElement;
      if (!wrap || wrap.querySelector('.context-tabs')) return null;
      return el.closest('[data-codex-composer-root]') || el;
    }

    attachToComposer(composerEl) {
      if (!composerEl) return false;
      this.composerEl = composerEl;
      const footerRow = this.composerFooter(composerEl);
      if (footerRow) {
        if (!this.inlineHost || !this.inlineHost.isConnected || this.inlineHost.parentElement !== footerRow) {
          this.inlineHost?.remove();
          document.querySelectorAll('#pulse-inline-optics').forEach(n => n.remove());
          const bar = document.createElement('div');
          bar.id = 'pulse-inline-optics';
          bar.innerHTML = this.barInnerMarkup('pio');
          bar.addEventListener('click', e => {
            const b = e.target.closest('button[data-pio]');
            if (!b) return;
            e.preventDefault();
            e.stopPropagation();
            this.togglePopover(b.dataset.pio, b);
          });
          if (footerRow.children.length >= 2) footerRow.insertBefore(bar, footerRow.children[1]);
          else footerRow.appendChild(bar);
          this.inlineHost = bar;
        }
        this.inlineHost.hidden = !this.showInlineBar || this.barMode === 'floating' || this._inlineAutoHidden;
      }
      this.syncNativeContextRingVisibility();
      this.syncInlineFit();

      // Optional Top Composer Workspace & Git Branch Bar (skip if Codex already shows native .context-tabs!)
      // Keep Git outside the native drop zone. It shares the left part of the
      // progress rail visually without becoming part of the editor or its portal.
      const mount = this.gitBarMount(composerEl);
      const insertParent = mount?.parentElement;
      if (insertParent) {
        if (!this.gitBar || !this.gitBar.isConnected || this.gitBar.parentElement !== insertParent) {
          this.gitBar?.remove();
          document.querySelectorAll('#pulse-composer-gitbar').forEach(n => n.remove());
          const gb = document.createElement('button');
          gb.type = 'button';
          gb.id = 'pulse-composer-gitbar';
          gb.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            if (this.telemetry?.git?.branch || this.telemetry?.git?.ok === false || (this.telemetry?.git?.changedFiles || []).length) {
              this.openGitPopover(gb);
            } else {
              this.onOpenDashboard?.('tasks');
            }
          });
          insertParent.insertBefore(gb, mount);
          this.gitBar = gb;
        }
      }
      this.refreshInlineNumbers();
      this.refreshGitBar();
      return true;
    }

    composerStatusChip() {
      return this.composerEl?.closest('[data-codex-composer-root]')
        ?.querySelector('[data-above-composer-portal] :is(.w-fit,[role="status"],[role="timer"])');
    }

    refreshGitBar() {
      if (!this.gitBar) return;
      const comp = document.querySelector('[data-pulse-composer="true"]');
      if (!comp) { this.gitBar.hidden = true; return; }
      const hostWrap = comp?.closest('.min-w-0.w-full') || comp?.closest('[class*="HomeComposer-"]')?.parentElement?.parentElement || comp?.parentElement?.parentElement;
      const nativeRail = hostWrap?.querySelector('[data-composer-utility-rail], [class*="rail-"][class*="attached-"]')
        || document.querySelector('[data-composer-utility-rail], [class*="rail-"][class*="attached-"]');
      const hasNativeTopRail = Boolean(
        comp?.closest('[class*="HomeComposer-"]')
        || (nativeRail && nativeRail.getBoundingClientRect().height > 14)
      );
      const gv = this._resolveGitView();
      const g = this.telemetry?.git;
      const locked = this.telemetry?.lockedThreadId;
      const folder = g?.folderName || this.telemetry?.session?.folderName || '';
      if (!this.showGitBar || hasNativeTopRail || (!folder && !gv.branchRaw && !locked)) {
        this.gitBar.hidden = true;
        return;
      }
      const bar = this.gitBar;
      bar.hidden = false;
      const mount = comp.closest('[data-codex-composer-root]');
      const chip = this.composerStatusChip();
      const c = comp.getBoundingClientRect();
      const status = chip?.getBoundingClientRect();
      const shared = status?.height && status.bottom > c.top - 36 && status.top < c.top;
      // Fit names first, then show just the count on narrow windows. Move up
      // only when even the compact badge would cover the native control.
      const space = shared ? status.left - c.left - 10 : c.width - 148;
      const above = shared && space < 34;
      const room = Math.floor(Math.max(34, above ? c.width - 148 : space));
      const compact = room < (locked ? 226 : 176);
      const badge = gv.failed ? '' : gv.stale
        ? (gv.dirtyCount > 0 ? `缓存 ${gv.dirtyCount} 变更` : '缓存过期')
        : (!gv.clean && gv.dirtyCount > 0 ? `${gv.dirtyCount} 变更` : '');
      const mini = room < 74;
      const short = mini || (badge && room < (gv.stale || locked ? 134 : 105));
      const statusText = mini
        ? (gv.stale ? '缓存' : gv.dirtyCount > 999 ? '999+' : String(gv.dirtyCount))
        : (gv.stale && room < 100 ? '缓存' : badge);
      const project = folder || '本地工作区';
      const html = `
        ${!short && (!compact || !gv.branchRaw || gv.failed) ? `<span class="pg-folder">${ic('folder', 12)}<span class="pg-name">${esc(project)}</span></span>` : ''}
        ${gv.branchRaw && !short && !(compact && gv.failed) ? `${compact ? '' : '<span style="opacity:.35">/</span>'}<span class="pg-br">${ic('branch', 11)}<span class="pg-name">${esc(gv.branchRaw)}</span></span>` : ''}
        ${short && (!badge || (room >= 88 && !gv.stale)) ? ic(gv.branchRaw ? 'branch' : 'folder', 11) : ''}
        ${badge ? `<span class="pg-dirty">${esc(statusText)}</span>` : ''}
        ${locked && !short ? `<span class="pg-lock">${ic('lock', 10)}${compact ? '' : '已锁定'}</span>` : ''}
      `;
      const title = [project, gv.branchRaw, badge, locked && '已锁定', '查看分支改动'].filter(Boolean).join(' · ');
      if (bar.title !== title) {
        bar.title = title;
        bar.setAttribute('aria-label', title);
      }
      if (bar._lastHtml !== html) {
        bar._lastHtml = html;
        bar.innerHTML = html;
      }
      bar.toggleAttribute('data-compact', compact);
      bar.toggleAttribute('data-mini', mini);
      if (bar.style.getPropertyValue('--pg-room') !== room + 'px') bar.style.setProperty('--pg-room', room + 'px');
      // Cancel the portal's reserved height in flow. Measure both edges after
      // layout to account for host gaps, display:contents wrappers and insets.
      const reserved = mount && !above ? Math.min(32, Math.max(0, c.top - mount.getBoundingClientRect().top)) : 0;
      const gap = (6 - reserved) + 'px';
      if (bar.style.marginBottom !== gap) bar.style.marginBottom = gap;
      const box = comp.getBoundingClientRect(), r = bar.getBoundingClientRect();
      const bottom = above ? chip.getBoundingClientRect().top : box.top;
      const shift = (key, delta) => {
        if (Math.abs(delta) > 0.1) bar.style[key] = ((parseFloat(bar.style[key]) || 0) + delta) + 'px';
      };
      shift('left', box.left - r.left);
      shift('top', bottom - 6 - r.bottom);
    }

    setThemeMode(isLight, accent = null, chromaSync = undefined, useThemeChroma = undefined) {
      this.isLight = Boolean(isLight);
      if (accent) this.themeAccent = accent;
      if (typeof chromaSync === 'boolean') this.chromaSync = chromaSync;
      if (typeof useThemeChroma === 'boolean') this.useThemeChroma = useThemeChroma;
      if (this.vial) {
        const syncAc = (this.chromaSync !== false && this.useThemeChroma && this.themeAccent) ? this.themeAccent : null;
        this.vial.setState({ fill: this.vial.targetFill, ratios: this.vial.ratios, critical: this.vial.critical, tier: this.vial.tier, isLight: this.isLight, accent: syncAc });
      }
      this.refreshInlineNumbers();
      this.refreshRightDock();
      if (this.openKind) this.renderPopoverContent();
    }

    _isGitDiffMatch(gd, tel = this.telemetry, checkThread = true) {
      if (!gd || typeof gd !== 'object') return false;
      const s = tel?.session || {};
      const curTid = s.isNewChat ? '' : String(s.threadId || '');
      // Project home has no thread. Only accept its own requested, host-resolved
      // repository stats. Never inherit a conversation's diff or a session cwd.
      if (s.isNewChat) {
        if (!tel.git?.cwd || gd.threadId || !gd.reqId || gd.reqId !== this._gitDiffReqId) return false;
      } else if (!curTid || (checkThread && gd.threadId && gd.threadId !== curTid)) return false;
      const g = tel?.git || {};
      const gCwd = this._normCwd(g.cwd || s.cwd);
      const gdCwd = this._normCwd(gd.cwd);
      if (!gCwd || !gdCwd || gCwd !== gdCwd) return false;
      if (g.branch && gd.branch && gd.branch !== g.branch) return false;
      if (g.folderName && gd.folderName && gd.folderName !== g.folderName) return false;
      return true;
    }

    _isFileDiffMatch(fd = this.fileDiffData) {
      const curTid = this._curThreadSig();
      const curCwd = this._curRepoCwd();
      if (!this._fileDiffReqId || !curTid || curTid === '__new__' || !curCwd) return false;
      if (this._fileDiffThreadId !== curTid || this._fileDiffCwd !== curCwd) return false;
      if (!fd) return true;
      if (fd.threadId && fd.threadId !== curTid) return false;
      const dCwd = this._normCwd(fd.cwd);
      if (fd.ok !== false ? dCwd !== curCwd : (dCwd && dCwd !== curCwd)) return false;
      if (this.telemetry?.git?.branch && fd.branch && fd.branch !== this.telemetry.git.branch) return false;
      return true;
    }

    _clearGitDiff() {
      this.gitDiffData = null;
      this._gitDiffReqId = '';
      this._gitDiffThreadId = '';
      this._gitDiffCwd = '';
    }

    _clearFileDiff() {
      this._fileDiffReqId = '';
      this._fileDiffThreadId = '';
      this._fileDiffCwd = '';
      this.activeDiffPath = '';
      this.activeDiffLoading = false;
      this.fileDiffData = null;
    }

    _resolveGitView() {
      const g = this.telemetry?.git || {};
      const gd = this._isGitDiffMatch(this.gitDiffData, this.telemetry, false) ? this.gitDiffData : null;
      const gdExplicitFail = Boolean(gd && gd.ok === false);
      const gExplicitFail = g.ok === false;
      const gdFreshOk = Boolean(gd && gd.ok !== false && !gd.stale);
      const stale = Boolean((gd && gd.stale) || (!gdFreshOk && g.stale));
      const failed = !stale && (gdExplicitFail || (!gdFreshOk && gExplicitFail));
      const gdClean = Boolean(gdFreshOk && (gd.clean === true || (Number(gd.dirtyCount || 0) === 0 && (!Array.isArray(gd.files) || gd.files.length === 0))));
      const files = failed || gdClean
        ? []
        : (gdFreshOk
            ? (Array.isArray(gd.files) ? gd.files : [])
            : (Array.isArray(gd?.files) && gd.files.length ? gd.files : (Array.isArray(g.changedFiles) ? g.changedFiles : [])));
      const rawDirty = failed || gdClean
        ? 0
        : (gdFreshOk
            ? Number(gd.dirtyCount ?? files.length)
            : Number(gd?.dirtyCount ?? g.dirtyCount ?? files.length));
      const dirtyCount = failed || gdClean ? 0 : Math.max(files.length, Number.isFinite(rawDirty) ? rawDirty : 0);
      const clean = !failed && !stale && (gdClean || (dirtyCount === 0 && files.length === 0));
      const totalAdd = (failed || clean) ? 0 : Number(gd?.totalAdd || 0);
      const totalDel = (failed || clean) ? 0 : Number(gd?.totalDel || 0);
      const branchRaw = String(gd?.branch || g.branch || '');
      return { g, gd, files, dirtyCount, totalAdd, totalDel, stale, failed, clean, branchRaw, branch: branchRaw || '当前工作区' };
    }

    buildGitReviewPrompt(mode = 'review') {
      const gv = this._resolveGitView();
      if (gv.failed || gv.stale || gv.clean) return '';
      const { gd, files, dirtyCount, totalAdd: add, totalDel: del, branchRaw: br } = gv;
      const summary = gitSummary(gd?.summaryText || '') || files.map(f => `- [${gitStatus(f.status)}] ${f.path}${f.add || f.del ? ` (+${f.add} / -${f.del})` : ''}`).join('\n');
      if (!summary) return '';
      const statStr = (add || del) ? `，+${add} / -${del}` : '';
      const countStr = dirtyCount > files.length ? `共 ${dirtyCount} 个文件，清单展示前 ${files.length} 项` : `共 ${dirtyCount} 个文件`;
      if (mode === 'review') {
        return `请重点审阅当前分支${br ? ` (${br})` : ''}本轮改动（${countStr}${statStr}），检查边界条件、潜在回归与性能风险：\n${summary}\n\n`;
      }
      return `当前分支${br ? ` (${br})` : ''}改动文件清单（${countStr}${statStr}）：\n${summary}\n\n`;
    }

    updateTelemetry(tel, unit = 'm', currency = 'usd') {
      const prevPhase = this._lastTelemetryPhase;
      const nextPhase = tel?.session?.activePhase || 'idle';
      this._lastTelemetryPhase = nextPhase;
      const nextTid = tel?.session?.isNewChat ? '__new__' : String(tel?.session?.threadId || '');
      const nextCwd = this._normCwd(tel?.git?.cwd || tel?.session?.cwd);
      const prevCwd = this._curRepoCwd();
      const prevBranch = String(this.telemetry?.git?.branch || '');
      const nextBranch = String(tel?.git?.branch || '');
      const threadSwitched = nextTid !== this._lastThreadId && Boolean(this._lastThreadId || nextTid);
      // Persist completed card as auto-collapsed summary until dismissed, new turn, idle or thread switch.
      const prevBusy = ['thinking', 'tool', 'generating'].includes(prevPhase);
      const nextBusy = ['thinking', 'tool', 'generating'].includes(nextPhase);
      clearTimeout(this._turnDoneTimer);
      this._turnDoneTimer = 0;
      if (threadSwitched || nextPhase === 'idle') {
        this._turnDoneSummaryActive = false;
        this._turnCardDismissed = false;
        this._turnCardUserCollapsed = null;
        this._ptpStickBottom = true;
      } else if (nextBusy && !prevBusy) {
        this._turnDoneSummaryActive = false;
        this._turnCardDismissed = false;
        this._turnCardUserCollapsed = null;
        this._ptpStickBottom = true;
      } else if (prevBusy && nextPhase === 'completed') {
        this._turnDoneSummaryActive = true;
        this._turnCardDismissed = false;
        this._turnCardUserCollapsed = null;
      }
      const repoChanged = prevCwd !== nextCwd || Boolean(prevBranch && nextBranch && prevBranch !== nextBranch);
      if (threadSwitched || repoChanged) {
        const sameRepo = this._isGitDiffMatch(this.gitDiffData, tel, false);
        if (!sameRepo) {
          this._clearGitDiff();
          // Don't throttle a project transition with the previous view's request.
          if (nextTid === '__new__' || this._lastThreadId === '__new__') this._lastGitFetchAt = 0;
        }
        this._clearFileDiff();
        if (this.openKind === 'git' && !sameRepo) this.closePopover();
        if (threadSwitched && this._dockAutoCollapsed && this._dockTempPeek) {
          this._dockTempPeek = false;
        }
      }
      this._lastThreadId = nextTid;
      this.hasSnapshot = Boolean(tel);
      this.telemetry = tel;
      this.unit = unit;
      if (currency) this.currency = currency;
      if (!threadSwitched && !repoChanged && nextTid && nextTid !== '__new__' && nextCwd && ['thinking', 'tool', 'generating'].includes(prevPhase) && nextPhase === 'completed') {
        const now = Date.now();
        if (now - this._lastPostTurnGitAt > 2500) {
          this._lastPostTurnGitAt = now;
          this._lastGitFetchAt = now;
          this._requestGitDiff('gd_done');
        }
      }
      this.refreshInlineNumbers();
      this.refreshGitBar();
      this.refreshContextGuard();
      this.refreshRightDock();
      this.syncTurnProgressCard();
      if (this.openKind) this.renderPopoverContent();
      this.syncManualCompactUi();
    }

    clearTurnCardAnchor() {
      if (this._turnCardTr?.isConnected) this._turnCardTr.removeAttribute('data-pulse-has-turn-card');
      this._turnCardTr = null;
    }

    syncTurnProgressCard() {
      const s = this.telemetry?.session || {};
      const ts = s.turnSteps || { items: [], doneCount: 0, totalCount: 0, progressPercent: 0 };
      const phase = s.activePhase || 'idle';
      const isBusy = ['thinking', 'tool', 'generating'].includes(phase);
      const trSel = '[data-rail-chat-transcript="true"], [data-thread-find-target="conversation"], [data-thread-user-message-navigation-content="true"], [class*="transcriptContent-"]';
      const tr = Array.from(document.querySelectorAll(trSel)).find(el => {
        const r = el.getBoundingClientRect();
        if (r.width <= 40) return false;
        if (el === this._turnCardTr && el.isConnected) {
          const cs = getComputedStyle(el);
          return cs.display !== 'none' && cs.visibility !== 'hidden' && (r.height > 12 || el.scrollHeight > 12 || el.children.length > 0);
        }
        return r.height > 60 || (el.scrollHeight > 60 && getComputedStyle(el).display !== 'none');
      });
      const isPlan = ts.source === 'plan';
      const doneSummary = !isBusy && Boolean(this._turnDoneSummaryActive);
      const shouldShow = Boolean(this.showTurnCard && !this._turnCardDismissed && tr && tr.parentElement && ts.items?.length && (isBusy || doneSummary));

      if (!shouldShow) {
        if (this.turnCardEl) this.turnCardEl.hidden = true;
        this.clearTurnCardAnchor();
        return;
      }
      const hostParent = tr.parentElement;
      // Find nearest scrollable container to preserve scroll anchor when eliminating duplicate bottom padding
      let scroller = hostParent;
      while (scroller && scroller !== document.body && scroller !== document.documentElement) {
        const oy = getComputedStyle(scroller).overflowY;
        if (oy === 'auto' || oy === 'scroll') break;
        scroller = scroller.parentElement;
      }
      const wasAtBottom = Boolean(scroller && scroller !== document.body && scroller !== document.documentElement && (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop) <= 28);
      if (this._turnCardTr && this._turnCardTr !== tr) this.clearTurnCardAnchor();
      if (tr.getAttribute('data-pulse-has-turn-card') !== '1') tr.setAttribute('data-pulse-has-turn-card', '1');
      this._turnCardTr = tr;
      if (!this.turnCardEl || !this.turnCardEl.isConnected || this.turnCardEl.parentElement !== hostParent) {
        this.turnCardEl?.remove();
        document.querySelectorAll('#pulse-turn-progress').forEach(n => n.remove());
        const card = document.createElement('section');
        card.id = 'pulse-turn-progress';
        card.setAttribute('aria-label', '本轮执行计划');
        card.addEventListener('click', e => {
          if (e.target.closest('[data-ptp-dismiss]')) {
            this._turnCardDismissed = true;
            this.syncTurnProgressCard();
            return;
          }
          if (e.target.closest('[data-ptp-toggle]')) {
            const curCollapsed = card.dataset.collapsed === '1';
            this._turnCardUserCollapsed = !curCollapsed;
            this._turnCardCollapsed = this._turnCardUserCollapsed;
            this.syncTurnProgressCard();
          }
        });
        hostParent.insertBefore(card, tr.nextSibling);
        this.turnCardEl = card;
      }
      const setCardVar = (k, v) => {
        if (this.turnCardEl.style.getPropertyValue(k) !== v) this.turnCardEl.style.setProperty(k, v);
      };
      const compR = document.querySelector('[data-pulse-composer="true"]')?.getBoundingClientRect() || null;
      const compW = compR ? Math.round(compR.width) : 0;
      if (compW >= 320 && compW <= 840) setCardVar('--cp-turn-card-maxw', `${compW}px`);
      else if (this.turnCardEl.style.getPropertyValue('--cp-turn-card-maxw')) this.turnCardEl.style.removeProperty('--cp-turn-card-maxw');
      const vh = window.innerHeight || 800, hR = hostParent.getBoundingClientRect();
      const availH = Math.max(0, (hR.height > 120 ? hR.height : vh) - (compR?.height || 120) - 120);
      const autoCol = doneSummary || vh <= 600 || availH < 140;
      const collapsed = this._turnCardUserCollapsed !== null ? this._turnCardUserCollapsed : autoCol;
      this._turnCardCollapsed = collapsed;
      const onMainPets = document.documentElement.hasAttribute('data-pulse-main-pets');
      const petClear = onMainPets ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cp-pet-clearance')) || 66) : 0;
      const gitBar = document.getElementById('pulse-composer-gitbar');
      const gitH = (gitBar && !gitBar.hidden && gitBar.getBoundingClientRect().height > 10) ? Math.round(gitBar.getBoundingClientRect().height) : 0;
      const cardMb = onMainPets
        ? Math.max(12, Math.round(petClear - gitH))
        : ((vh <= 700 || collapsed) ? 12 : 14);
      setCardVar('--cp-ptp-mb', `${cardMb}px`);
      const activeItem = ts.items.find(x => x.status === 'active' || x.status === 'waiting') || ts.items[ts.items.length - 1];
      const footText = (!collapsed && (isBusy || (isPlan && ts.liveAction))) ? (ts.liveAction || activeItem?.label || '') : '';
      const maxH = Math.max(108, Math.min(286, Math.floor(Math.max(120, availH * 0.50))));
      setCardVar('--cp-ptp-maxh', `${maxH}px`);
      setCardVar('--cp-ptp-list-maxh', `${Math.max(56, maxH - (footText ? 74 : 42))}px`);
      this.turnCardEl.hidden = false;
      this.turnCardEl.dataset.compactV = (vh <= 700 || availH < 260) ? '1' : '0';
      this.turnCardEl.dataset.autoCollapsed = (this._turnCardUserCollapsed === null && autoCol) ? '1' : '0';
      this.turnCardEl.dataset.collapsed = collapsed ? '1' : '0';
      this.turnCardEl.dataset.doneSummary = doneSummary ? '1' : '0';
      this.turnCardEl.dataset.planMode = isPlan ? '1' : '0';
      const fmtDur = ms => !Number.isFinite(ms) ? '' : (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);
      const collapsedIcon = stepBadge(doneSummary || !activeItem ? 'done' : activeItem.status);
      const inlineLabel = doneSummary ? `已完成 ${ts.doneCount}/${ts.totalCount} · 展开回看` : (activeItem?.label || '');
      const nextHtml = `
        <div class="ptp-head">
          <span class="ptp-title">
            ${collapsed ? `<span class="ptp-ic">${collapsedIcon}</span>` : ''}
            <strong>${isPlan ? '执行计划' : '执行步骤'}</strong>
            <span class="ptp-badge" title="优先展示执行计划，无显式计划时回退工具步骤">${ts.doneCount} / ${ts.totalCount}</span>
            ${collapsed && inlineLabel ? `<span class="ptp-cur-inline">${esc(inlineLabel)}</span>` : `<span>${isBusy ? '进行中' : '已完成'}</span>`}
          </span>
          <div class="ptp-head-r">
            <span class="ptp-hrail"><i style="width:${clamp(ts.progressPercent, 8, 100)}%"></i></span>
            <button type="button" class="ptp-toggle" data-ptp-toggle aria-label="${collapsed ? '展开' : '收起'}">${ic('chevronDown', 13)}</button>
            ${doneSummary ? `<button type="button" class="ptp-dismiss" data-ptp-dismiss aria-label="关闭计划摘要">${ic('x', 12)}</button>` : ''}
          </div>
        </div>
        ${collapsed ? '' : `
          <div class="ptp-list">
            ${ts.items.map(it => `
              <div class="ptp-item" data-st="${esc(it.status)}">
                <span class="ptp-ic">${stepBadge(it.status)}</span>
                <span class="ptp-txt" title="${esc(it.label)}">${esc(it.label)}</span>
                ${it.durationMs != null ? `<span class="ptp-dur">${fmtDur(it.durationMs)}</span>` : ''}
              </div>`).join('')}
          </div>
          ${footText ? `<div class="ptp-foot"><span title="${esc(footText)}">${esc(footText)}</span><span>›</span></div>` : ''}`}
      `;
      const prevList = this.turnCardEl.querySelector('.ptp-list');
      const prevScroll = prevList ? prevList.scrollTop : null;
      const itemSig = `${isPlan ? 'p' : 't'}:${ts.items.length}:${ts.doneCount}:${activeItem?.label || ''}:${activeItem?.status || ''}:${doneSummary ? 1 : 0}`;
      const htmlChanged = this.turnCardEl._lastHtml !== nextHtml;
      if (htmlChanged) {
        this.turnCardEl._lastHtml = nextHtml;
        this.turnCardEl.innerHTML = nextHtml;
      }
      if (!collapsed) {
        const listEl = this.turnCardEl.querySelector('.ptp-list');
        if (listEl) {
          if (!listEl._ptpScrollBound) {
            listEl._ptpScrollBound = true;
            listEl.addEventListener('scroll', () => {
              if (listEl._ptpProgTop != null && Math.abs(listEl.scrollTop - listEl._ptpProgTop) <= 2) {
                listEl._ptpProgTop = null;
                return;
              }
              listEl._ptpProgTop = null;
              if (this.turnCardEl?.dataset.planMode === '1') {
                const actEl = listEl.querySelector('.ptp-item[data-st="active"], .ptp-item[data-st="waiting"]');
                if (actEl) {
                  const top = actEl.offsetTop, bot = top + actEl.offsetHeight;
                  this._ptpStickBottom = top >= listEl.scrollTop - 4 && bot <= listEl.scrollTop + listEl.clientHeight + 4;
                } else {
                  this._ptpStickBottom = false;
                }
              } else {
                this._ptpStickBottom = (listEl.scrollHeight - listEl.clientHeight - listEl.scrollTop) <= 12;
              }
            }, { passive: true });
          }
          const setListTop = target => {
            if (Math.abs(target - listEl.scrollTop) > 0.5) {
              listEl._ptpProgTop = target;
              listEl.scrollTop = target;
            } else {
              listEl._ptpProgTop = null;
            }
          };
          const justExpanded = this._ptpWasCollapsed;
          if (isPlan && (this._ptpStickBottom || justExpanded)) {
            const actEl = listEl.querySelector('.ptp-item[data-st="active"], .ptp-item[data-st="waiting"]');
            if (actEl) {
              const top = actEl.offsetTop, bot = top + actEl.offsetHeight;
              if (top < listEl.scrollTop || bot > listEl.scrollTop + listEl.clientHeight) {
                setListTop(Math.max(0, Math.min(listEl.scrollHeight - listEl.clientHeight, top - Math.round((listEl.clientHeight - actEl.offsetHeight) / 2))));
              }
            }
          } else if (!isPlan && (!this._ptpLastSig || justExpanded || this._ptpStickBottom)) {
            setListTop(Math.max(0, listEl.scrollHeight - listEl.clientHeight));
          } else if (htmlChanged && prevScroll != null) {
            setListTop(prevScroll);
          }
        }
      }
      this._ptpWasCollapsed = collapsed;
      this._ptpLastSig = itemSig;
      if (wasAtBottom && scroller) scroller.scrollTop = scroller.scrollHeight;
    }

    barKeys(tier = 0) {
      const keys = Object.keys(this.metrics).filter(k => this.metrics[k]);
      if (tier < 2) return keys;
      // Keep high-priority indicators when space is tight, then fill any
      // unused slots in the user's order. Never show a disabled indicator.
      const priority = [...new Set(['context','quota','speed',...keys])].filter(k => this.metrics[k]).slice(0, tier === 2 ? 3 : 2);
      return keys.filter(k => priority.includes(k));
    }

    refreshBarNode(bar) {
      if (!bar) return;
      const offline = !this.hasSnapshot && (Date.now() - this.mountedAt >= 3500);
      const s = this.telemetry?.session || {};
      const q = this.telemetry?.quota || {};
      const spd = Number(s.speed) || 0;
      const sb = offline ? { tone: 'sync', label: '等待同步' } : speedBadge(spd);
      const ctxPct = clamp(s.contextPercent || 0, 0, 100);
      const cachePct = clamp(s.sessionCacheRate ?? s.cacheHitRate ?? 0, 0, 100);
      const liveQWins = (q.windows || []).filter(w => !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > Date.now()));
      const w5 = liveQWins.find(w => w.minutes && w.minutes <= 360) || null;
      const ww = liveQWins.find(w => w.minutes && w.minutes > 360) || null;
      const q5Rem = w5 ? clamp(100 - w5.usedPercent) : null;
      const wkRem = ww ? clamp(100 - ww.usedPercent) : null;
      const primaryQuota = q5Rem ?? wkRem;
      const next = nextReset(liveQWins);
      const reset = bar.querySelector('[data-mkey="reset"]');
      if (reset) reset.title = next.title;
      const spdBtn = bar.querySelector('[data-mkey="speed"]');
      if (spdBtn) {
        spdBtn.dataset.tone = sb.tone;
        spdBtn.title = offline ? '后台托盘尚未连接：双击「启动 Codex 美化插件.cmd」开启实时数据同步' : '每秒生成的 Token 数，点击查看速度和最近操作';
      }
      const setSlot = (k, txt) => { const el = bar.querySelector(`[data-slot="${k}"]`); if (el) el.textContent = txt; };
      setSlot('tps', offline ? '等待同步' : s.isNewChat ? '—' : (spd > 0 ? `${spd.toFixed(1)} tok/s` : '待命'));
      setSlot('cache', s.isNewChat ? '缓存 —' : `缓存 ${cachePct.toFixed(0)}%`);
      setSlot('reset', '重置 ' + next.text);
      setSlot('ctx', `${ctxPct.toFixed(0)}%`);
      const quotaLow = this.quotaWarnPct > 0 && wkRem != null && wkRem <= this.quotaWarnPct;
      const qSlot = bar.querySelector('[data-slot="quota"]');
      if (qSlot) {
        if (quotaLow) {
          const nextQ = `${ic('alert', 11)} ${Math.round(wkRem)}%`;
          if (qSlot._lastHtml !== nextQ) { qSlot._lastHtml = nextQ; qSlot.innerHTML = nextQ; }
        } else {
          qSlot._lastHtml = '';
          qSlot.textContent = primaryQuota != null ? `${Math.round(primaryQuota)}%` : '—';
        }
      }

      const syncAc = (this.chromaSync !== false && this.useThemeChroma && this.themeAccent) ? this.themeAccent : null;
      const ctxTier = getCtxTier(ctxPct);
      const isBoil = ctxTier === 'boil' || ctxTier === 'max';
      const isWarm = ctxTier === 'warm';
      const ringColor = ctxPct >= 75 ? (this.isLight ? '#535864' : '#c0c5d0') : (syncAc || (this.isLight ? '#3b5998' : '#93b4e8'));
      const ctxBtn = bar.querySelector('[data-mkey="context"]');
      if (ctxBtn) {
        ctxBtn.dataset.ctxTier = ctxTier;
        ctxBtn.title = ctxTier === 'max'
          ? `上下文已达 ${Math.round(ctxPct)}%，建议立即 /compact 压缩`
          : isBoil
            ? `上下文占用较高 (${Math.round(ctxPct)}%)，点击查看拆解与压缩`
            : '上下文已用比例，点击查看用量构成';
      }
      const ctxTag = bar.querySelector('[data-slot="ctx-tag"]');
      if (ctxTag) ctxTag.hidden = ctxTier !== 'max';
      const ctxFill = bar.querySelector('[data-slot="ctx-fill"]');
      const ctxArc = bar.querySelector('[data-slot="ctx-arc"]');
      const ctxBoil = bar.querySelector('[data-slot="ctx-boil"]');
      const liqY = 13.0 - (clamp(ctxPct, 4, 98) / 100) * 9.8;
      if (ctxFill) {
        ctxFill.setAttribute('y', liqY.toFixed(2));
        ctxFill.setAttribute('height', Math.max(1.2, 14.2 - liqY).toFixed(2));
        ctxFill.setAttribute('fill', ringColor);
      }
      if (ctxArc) {
        const yS = liqY.toFixed(2);
        const yC = (liqY - (isBoil ? 0.95 : 0.65)).toFixed(2);
        ctxArc.setAttribute('d', `M2.4 ${yS}Q5.2 ${yC} 8 ${yS}T13.6 ${yS}`);
        ctxArc.setAttribute('stroke', ringColor);
      }
      if (ctxBoil) ctxBoil.setAttribute('opacity', '0');
      const q5Arc = bar.querySelector('[data-slot="q5-arc"]');
      const wkArc = bar.querySelector('[data-slot="wk-arc"]');
      if (q5Arc) {
        q5Arc.setAttribute('stroke', syncAc || (this.isLight ? '#4f5d95' : '#a5b4fc'));
        q5Arc.setAttribute('stroke-dashoffset', (33.30 * (1 - (primaryQuota ?? 0) / 100)).toFixed(2));
      }
      if (wkArc) {
        wkArc.setAttribute('stroke', quotaLow ? (this.isLight ? '#be123c' : '#e87d8a') : (this.isLight ? '#9a6b2f' : '#dfc196'));
        wkArc.setAttribute('stroke-dashoffset', (18.85 * (1 - (wkRem ?? 0) / 100)).toFixed(2));
      }
      const qBtn = bar.querySelector('[data-mkey="quota"]');
      if (qBtn) {
        const wwLbl = ww ? describeWindowMeta(ww).fullLabel : '周期配额';
        qBtn.dataset.quotaLow = String(quotaLow);
        qBtn.title = quotaLow
          ? `${wwLbl}剩余 ${Math.round(wkRem)}%，已低于 ${this.quotaWarnPct}% 提醒阈值`
          : ([w5, ww].filter(Boolean).map(w => `${describeWindowMeta(w).label}剩余 ${Math.round(100 - w.usedPercent)}%`).join(' · ') || '额度尚未同步');
      }
    }

    syncNativeContextRingVisibility() {
      const comp = (this.composerEl && this.composerEl.isConnected) ? this.composerEl : null;
      const trail = comp?.querySelector('[data-composer-trailing-controls="true"]');
      if (trail) {
        for (const img of trail.querySelectorAll('[role="img"][aria-label*="上下文"], [role="img"][aria-label*="context" i], [role="img"][aria-label*="%"]')) {
          const p = img.parentElement;
          if (p && p.tagName === 'SPAN' && p.getAttribute('data-pulse-native-ctx-el') !== '1') {
            p.setAttribute('data-pulse-native-ctx-el', '1');
          }
        }
        for (const sp of trail.querySelectorAll('[aria-hidden="true"].invisible > span.w-5.shrink-0')) {
          if (sp.nextElementSibling?.matches?.('[class*="ModelPickerTriggerContent-"]') && sp.getAttribute('data-pulse-native-ctx-el') !== '1') {
            sp.setAttribute('data-pulse-native-ctx-el', '1');
          }
        }
      }
      const hideNative = Boolean(
        this.showInlineBar &&
        this.barMode !== 'floating' &&
        this.metrics?.context !== false &&
        !this._inlineAutoHidden &&
        this.inlineHost &&
        this.inlineHost.isConnected &&
        !this.inlineHost.hidden
      );
      if (hideNative) {
        if (document.documentElement.getAttribute('data-pulse-hide-native-ctx') !== '1') document.documentElement.setAttribute('data-pulse-hide-native-ctx', '1');
      } else if (document.documentElement.hasAttribute('data-pulse-hide-native-ctx')) {
        document.documentElement.removeAttribute('data-pulse-hide-native-ctx');
      }
    }

    scheduleInlineFit() {
      if (this._inlineFitTimer) return;
      this._inlineFitTimer = setTimeout(() => {
        this._inlineFitTimer = 0;
        this.syncInlineFit();
      }, 16);
    }

    syncInlineFit() {
      const bar = this.inlineHost;
      if (!bar || !bar.isConnected) return;
      if (!this.showInlineBar || this.barMode === 'floating') {
        this._inlineFitTier = 0;
        this._inlineAutoHidden = false;
        if (bar.hasAttribute('data-pio-fit')) bar.removeAttribute('data-pio-fit');
        bar.classList.remove('pio-narrow');
        bar.hidden = true;
        this.syncNativeContextRingVisibility();
        return;
      }
      const footerRow = bar.parentElement;
      if (!footerRow) return;
      const rowRect = footerRow.getBoundingClientRect();
      if (rowRect.width < 20 || rowRect.height < 8) return;

      // Refresh cached per-metric natural widths whenever currently rendered
      if (!bar.hidden && bar.dataset.pioFit !== 'hidden') {
        for (const k of Object.keys(this.metrics)) {
          const btn = bar.querySelector(`[data-mkey="${k}"]`);
          if (btn && !btn.hidden) {
            const bw = btn.getBoundingClientRect().width;
            if (bw > 12) this._pioItemWidths[k] = Math.ceil(bw);
          }
        }
      }

      // Compute visible horizontal clip bounds from overflow-clipping ancestors & viewport
      let visLeft = 0;
      let visRight = window.innerWidth || document.documentElement.clientWidth || 1280;
      for (let anc = footerRow.parentElement; anc && anc !== document.body && anc !== document.documentElement; anc = anc.parentElement) {
        const acs = getComputedStyle(anc);
        const ox = acs.overflowX || acs.overflow || 'visible';
        if (ox !== 'visible') {
          const ar = anc.getBoundingClientRect();
          if (ar.width > 0 && ar.height > 0) {
            if (ar.left > visLeft) visLeft = ar.left;
            if (ar.right < visRight) visRight = ar.right;
          }
        }
      }
      // Also respect visible fixed/overlay right-side split panels overlapping footerRow vertically
      for (const rp of document.querySelectorAll('[data-app-shell-focus-area="right-panel"], [data-pulse-side-chat="1"], [data-pulse-right-panel="1"]')) {
        if (rp === footerRow || rp.contains(footerRow) || rp.closest?.('[hidden],[inert],[aria-hidden="true"],[data-state="closed"]')) continue;
        const rcs = getComputedStyle(rp);
        if (rcs.display === 'none' || rcs.visibility === 'hidden' || parseFloat(rcs.opacity || '1') < 0.05) continue;
        const pr = rp.getBoundingClientRect();
        if (pr.width >= 80 && pr.height >= 24 && pr.top < rowRect.bottom && pr.bottom > rowRect.top && pr.left > visLeft + 120 && pr.left < visRight) {
          visRight = pr.left;
        }
      }

      // Measure native siblings (recursively flattening display:contents wrappers!) without mutating native DOM
      const rowCs = getComputedStyle(footerRow);
      const padLeft = parseFloat(rowCs.paddingLeft) || 0;
      const padRight = parseFloat(rowCs.paddingRight) || 0;
      const colGap = parseFloat(rowCs.columnGap) || parseFloat(rowCs.gap) || 0;
      const nativeSibs = [];
      const collectSibs = parent => {
        for (const ch of parent.children) {
          if (ch === bar || ch.hidden) continue;
          const ccs = getComputedStyle(ch);
          if (ccs.display === 'none' || ccs.position === 'absolute' || ccs.position === 'fixed') continue;
          if (ccs.display === 'contents') collectSibs(ch);
          else nativeSibs.push([ch, ccs]);
        }
      };
      collectSibs(footerRow);
      let nativeW = 0;
      let nativeCount = 0;
      const measureGrowW = el => {
        const er = el.getBoundingClientRect();
        // The model control overlays an invisible copy of its label. Count
        // the visible controls once, without charging for the flex spacer.
        const controls = el.querySelector('button[data-selected-reasoning-effort]')?.parentElement;
        if (controls && getComputedStyle(controls).position === 'absolute') {
          let left = er.right;
          for (const child of controls.children) {
            const r = child.getBoundingClientRect();
            if (r.width) left = Math.min(left, r.left);
          }
          if (left < er.right) return Math.ceil(er.right - left);
        }
        let sum = 0;
        const tw = document.createTreeWalker(el, 5 /* SHOW_ELEMENT|SHOW_TEXT */);
        let n;
        while ((n = tw.nextNode())) {
          if (n.nodeType === 3) {
            if (!n.nodeValue.trim()) continue;
            const rg = document.createRange();
            rg.selectNodeContents(n);
            sum += rg.getBoundingClientRect().width;
          } else if (n.tagName === 'SVG' || n.tagName === 'svg' || n.tagName === 'IMG') {
            sum += n.getBoundingClientRect().width;
          } else if (n.nodeType === 1) {
            const nc = getComputedStyle(n);
            if (nc.display !== 'none' && nc.display !== 'contents') {
              sum += (parseFloat(nc.paddingLeft) || 0) + (parseFloat(nc.paddingRight) || 0) + (n.children.length > 1 ? (parseFloat(nc.columnGap) || 4) * (n.children.length - 1) : 0);
            }
          }
        }
        return sum > 0 ? Math.min(er.width, Math.ceil(sum + 6)) : Math.min(er.width, 32);
      };
      for (const [sib, scs] of nativeSibs) {
        const sr = sib.getBoundingClientRect();
        if (sr.width <= 0 && sr.height <= 0) continue;
        let w = sr.width;
        if (parseFloat(scs.flexGrow) > 0) w = measureGrowW(sib);
        const ml = Math.min(16, Math.max(0, parseFloat(scs.marginLeft) || 0));
        const mr = Math.min(16, Math.max(0, parseFloat(scs.marginRight) || 0));
        nativeW += w + ml + mr;
        nativeCount += 1;
      }

      // Normalize native context ring width so toggling hide-native-ctx never oscillates
      const nativeCtxHiddenNow = document.documentElement.getAttribute('data-pulse-hide-native-ctx') === '1';
      if (!nativeCtxHiddenNow) {
        let ctxW = 0;
        for (const n of footerRow.querySelectorAll('[data-pulse-native-ctx-el="1"]')) {
          const nr = n.getBoundingClientRect();
          if (nr.width > 0) ctxW += nr.width + 4;
        }
        if (ctxW > 0) this._cachedNativeCtxW = Math.min(48, Math.ceil(ctxW));
      }
      const nativeWWithPulseCtx = (!nativeCtxHiddenNow && this.metrics?.context !== false)
        ? Math.max(0, nativeW - (this._cachedNativeCtxW || 0))
        : nativeW;

      const estimateTierWidth = t => {
        const keys = this.barKeys(t);
        if (!keys.length) return 0;
        let sum = 0;
        for (const k of keys) sum += (this._pioItemWidths[k] || 60);
        return sum + Math.max(0, keys.length - 1) * (t === 1 ? 5 : 11) + 6;
      };

      const CLIP_PAD = 6;
      const HYST = 24;
      const prevTier = Number.isInteger(this._inlineFitTier) ? this._inlineFitTier : 0;
      const rowContentLeft = rowRect.left + padLeft;
      const rowContentRight = rowRect.right - padRight;
      const usableRight = Math.min(rowContentRight, visRight - CLIP_PAD);
      const nativeGaps = Math.max(0, nativeCount - 1) * colGap;
      const extraGap = nativeCount > 0 ? colGap : 0;
      const availableBudget = usableRight - rowContentLeft - nativeWWithPulseCtx - nativeGaps - extraGap - 4;
      const rowRightClipped = prevTier === 0
        ? (rowContentRight > visRight - CLIP_PAD)
        : (rowContentRight > visRight - (CLIP_PAD + 6));

      const fitsTier = t => {
        const need = estimateTierWidth(t);
        if (need <= 0) return false;
        const margin = t < prevTier ? (t === 1 ? 12 : HYST) : 0;
        if (t === 0) return !rowRightClipped && availableBudget >= need + margin + 8;
        return availableBudget >= need + margin;
      };

      let tier = 4;
      for (let t = 0; t <= 3; t++) {
        if (fitsTier(t)) { tier = t; break; }
      }

      const names = ['full', 'flush', 'compact', 'minimal', 'hidden'];
      const applyTier = t => {
        const fitName = names[t] || 'hidden';
        const autoHide = t >= 4;
        if (!autoHide) arrangeMetrics(bar, this.barKeys(t));
        this._inlineFitTier = t;
        this._inlineAutoHidden = autoHide;
        if (bar.dataset.pioFit !== fitName) bar.dataset.pioFit = fitName;
        bar.classList.toggle('pio-narrow', t >= 2);
        const wantHidden = !this.showInlineBar || this.barMode === 'floating' || autoHide;
        if (bar.hidden !== wantHidden) bar.hidden = wantHidden;
        if (this.openKind && this.anchorBtn && bar.contains(this.anchorBtn) && (autoHide || this.anchorBtn.hidden)) {
          this.closePopover();
        }
        this.syncNativeContextRingVisibility();
      };

      applyTier(tier);

      // Monotonic downward-only overflow guard: guarantees flattened native trailing buttons & scrollWidth fit inside usableRight
      const rowRightCap = footerRow.clientWidth > 0 ? Math.min(usableRight, rowRect.left + footerRow.clientWidth) : usableRight;
      while (tier < 4) {
        let maxNativeRight = -Infinity;
        for (const [sib] of nativeSibs) {
          const sr = sib.getBoundingClientRect();
          if (sr.width > 0 && sr.right > maxNativeRight) maxNativeRight = sr.right;
        }
        if (maxNativeRight <= rowRightCap + 1 && footerRow.scrollWidth <= footerRow.clientWidth + 1) break;
        tier += 1;
        applyTier(tier);
      }
    }

    refreshInlineNumbers() {
      this.refreshBarNode(this.inlineHost);
      this.refreshBarNode(this.floatBar);
      this.syncNativeContextRingVisibility();
      this.syncInlineFit();
    }

    _normCwd(p) {
      return String(p || '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    }

    _curThreadSig() {
      const s = this.telemetry?.session;
      return s?.isNewChat ? '__new__' : String(s?.threadId || '');
    }

    _curRepoCwd() {
      return this._normCwd(this.telemetry?.git?.cwd || this.telemetry?.session?.cwd);
    }

    _requestGitDiff(prefix = 'gd') {
      const reqId = `${prefix}_${++this._gitReqSeq}_${Date.now()}`;
      this._gitDiffReqId = reqId;
      this._gitDiffThreadId = this._curThreadSig();
      this._gitDiffCwd = this._curRepoCwd();
      this.onRequestGitDiff?.(reqId);
      return reqId;
    }

    setPlayback(visible, cap) {
      this._windowVisible = visible;
      this.fpsCap = cap;
      this.orbSpinner?.setPlayback(visible, cap);
      this.vial?.setPlayback(visible, cap);
    }

    openGitPopover(anchorBtn = null) {
      const target = anchorBtn || this.gitBar || this.inlineHost || this.floatBar;
      if (!target) return false;
      this._clearFileDiff();
      this.togglePopover('git', target);
      if (this.openKind === 'git') this._requestGitDiff('gd');
      return this.openKind === 'git';
    }

    openFileDiff(filePath, anchorBtn = null) {
      const fp = String(filePath || '').trim();
      if (!fp) return false;
      const target = anchorBtn || this.anchorBtn || this.gitBar || this.inlineHost || this.floatBar || this.dockEl;
      if (!target) return false;
      this.openKind = 'git';
      this.anchorBtn = target;
      this.activeDiffPath = fp;
      this.activeDiffLoading = true;
      this.fileDiffData = null;
      this.onPopoverOpen?.();
      const reqId = `fd_${++this._gitReqSeq}_${Date.now()}`;
      this._fileDiffReqId = reqId;
      this._fileDiffThreadId = this._curThreadSig();
      this._fileDiffCwd = this._curRepoCwd();
      this.renderPopoverContent();
      this.pop.hidden = false;
      this.positionPopover();
      this.onRequestFileDiff?.(reqId, fp);
      return true;
    }

    receiveFileDiff(data) {
      if (!data || typeof data !== 'object' || !this._fileDiffReqId) return;
      if (data.reqId !== this._fileDiffReqId) return;
      const curTid = this._curThreadSig();
      const curCwd = this._curRepoCwd();
      if (!curTid || curTid === '__new__' || !curCwd) return;
      if (this._fileDiffThreadId !== curTid || this._fileDiffCwd !== curCwd) return;
      if (data.threadId && data.threadId !== curTid) return;
      const dCwd = this._normCwd(data.cwd);
      if (data.ok !== false ? dCwd !== curCwd : (dCwd && dCwd !== curCwd)) return;
      if (this.activeDiffPath && data.path && data.path !== this.activeDiffPath && !this.activeDiffPath.endsWith(data.path)) return;
      this.fileDiffData = data;
      this.activeDiffLoading = false;
      if (this.openKind === 'git' && this.activeDiffPath) {
        this.renderPopoverContent();
        this.positionPopover();
      }
    }

    receiveGitDiff(data) {
      if (!data || typeof data !== 'object') return;
      if (this._gitDiffReqId) {
        if (data.reqId !== this._gitDiffReqId) return;
        if (this._gitDiffThreadId !== this._curThreadSig() || this._gitDiffCwd !== this._curRepoCwd()) return;
      } else if (data.reqId) return;
      if (!this._isGitDiffMatch(data, this.telemetry, true)) return;
      this.gitDiffData = data;
      this.refreshRightDock();
      this.refreshGitBar();
      if (this.openKind === 'git' && !this.activeDiffPath) {
        this.renderPopoverContent();
        this.positionPopover();
      }
    }

    togglePopover(kind, btn) {
      if (this.openKind === kind && this.anchorBtn === btn) {
        this.closePopover();
        return;
      }
      this.openKind = kind;
      this.anchorBtn = btn;
      this._popoverCompactCapture = kind === 'context' ? (this.getCompactIdentity?.() || null) : null;
      this.onPopoverOpen?.();
      [this.inlineHost, this.floatBar].forEach(b => b?.querySelectorAll('button[data-pio]').forEach(el => el.setAttribute('aria-expanded', String(el === btn))));
      this.renderPopoverContent();
      this.pop.hidden = false;
      this.positionPopover();
      if (this.vial) this.vial.impulse(0.5);
    }

    closePopover() {
      this.openKind = '';
      this._popoverCompactCapture = null;
      this._clearFileDiff();
      this.pop.hidden = true;
      this.pop.classList.remove('is-diff-wide');
      this.vial?.destroy();
      this.vial = null;
      [this.inlineHost, this.floatBar].forEach(b => b?.querySelectorAll('button[data-pio]').forEach(el => el.setAttribute('aria-expanded', 'false')));
    }

    positionPopover() {
      if (!this.openKind || !this.anchorBtn || !this.pop || this.pop.hidden) return;
      const vw = window.innerWidth || 1280, vh = window.innerHeight || 800, m = 12;
      // The first frame of cpSpringPop moves the menu 6px toward the composer.
      const gap = this.openKind === 'git' && this.anchorBtn === this.gitBar ? 15 : 10;
      const br = this.anchorBtn.getBoundingClientRect();
      let aTop = br.top;
      if (this.openKind === 'git') {
        if (this.anchorBtn === this.gitBar) {
          const status = this.composerStatusChip()?.getBoundingClientRect();
          if (status?.height) aTop = Math.min(aTop, status.top);
        }
        const q = this.shadow?.getElementById('pulse-draft-queue');
        if (q && !q.hidden) { const qr = q.getBoundingClientRect(); if (qr.height > 0) aTop = Math.min(aTop, qr.top); }
      }
      const ab = Math.max(0, Math.floor(aTop - m - gap)), bl = Math.max(0, Math.floor(vh - br.bottom - m - gap));
      const maxVH = Math.max(120, vh - m * 2);
      this.pop.style.maxHeight = maxVH + 'px';
      const pw = this.pop.offsetWidth || 368;
      const natH = Math.min(maxVH, Math.max(this.pop.scrollHeight || 0, this.pop.offsetHeight || 256));
      const up = ab >= natH ? true : bl >= natH ? false : ab >= bl;
      const side = up ? ab : bl;
      const maxH = side >= Math.min(natH, 180) ? Math.min(maxVH, Math.max(120, side)) : maxVH;
      this.pop.style.maxHeight = maxH + 'px';
      const ph = Math.min(maxH, this.pop.offsetHeight || natH);
      const rx = this.openKind === 'git' ? br.left : (br.left + br.width / 2 - pw / 2);
      this.pop.style.left = Math.max(m, Math.min(vw - pw - m, Math.round(rx))) + 'px';
      this.pop.style.top = Math.max(m, Math.min(vh - ph - m, Math.round(up ? aTop - ph - gap : br.bottom + gap))) + 'px';
    }

    renderPopoverContent() {
      if (this.openKind !== 'context' && this.vial) {
        this.vial.destroy();
        this.vial = null;
      }
      const s = this.telemetry?.session || {};
      const q = this.telemetry?.quota || {};
      const t = this.telemetry?.today || {};
      const cap = s.contextWindow || 258400;
      const used = s.contextUsed || 0;
      const ctxPct = clamp(s.contextPercent || 0, 0, 100);
      const b = s.contextBreakdown || {};

      if (this.openKind === 'git') {
        const gv = this._resolveGitView();
        const { g, gd, files, dirtyCount, totalAdd, totalDel, stale, failed, branch } = gv;

        if (this.activeDiffPath && !this._isFileDiffMatch(this.fileDiffData)) this._clearFileDiff();
        if (this.activeDiffPath) {
          this.pop.classList.add('is-diff-wide');
          const fd = this.fileDiffData;
          const shortName = this.activeDiffPath.split('/').pop() || this.activeDiffPath;
          const addN = Number(fd?.add || 0);
          const delN = Number(fd?.del || 0);
          let bodyHtml = '';
          if (this.activeDiffLoading) {
            bodyHtml = `<div class="pv-diff-empty">正在读取 <code>${esc(shortName)}</code> 改动片段…</div>`;
          } else if (!fd || !fd.ok) {
            bodyHtml = `<div class="pv-diff-empty">${esc(readFailure(fd?.error, '暂时无法预览文件改动，请稍后重试'))}</div>`;
          } else if (fd.binary) {
            bodyHtml = `<div class="pv-diff-empty">此文件没有可预览的文本，可插入路径交给 Codex 分析。</div>`;
          } else if (fd.note) {
            bodyHtml = `<div class="pv-diff-empty">${esc(fd.note)}</div>`;
          } else if (!String(fd.diffText || '').trim()) {
            bodyHtml = `<div class="pv-diff-empty">该文件当前无文本行差异（可能仅权限/空白变化或已回退）。</div>`;
          } else {
            const diffLines = String(fd.diffText).split('\n').map(line => {
              let cls = 'is-ctx';
              if (line.startsWith('@@')) cls = 'is-hunk';
              else if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ') || line.startsWith('index ')) cls = 'is-meta';
              else if (line.startsWith('+')) cls = 'is-add';
              else if (line.startsWith('-')) cls = 'is-del';
              return `<div class="pv-dl ${cls}">${esc(line || ' ')}</div>`;
            }).join('');
            bodyHtml = `<div class="pv-diff-box">${diffLines}</div>${fd.truncated ? `<div class="pv-diff-trunc">已截断展示前 250 行（共 ${fd.totalLines || '250+'} 行）</div>` : ''}`;
          }
          this.pop.innerHTML = `
            <div class="pv-head">
              <div class="pv-diff-hl">
                <button type="button" class="pv-chip-btn" data-pv-diff-back>${ic('arrowLeft', 11)}<span>返回</span></button>
                <span class="pv-diff-file" title="${esc(this.activeDiffPath)}">${esc(this.activeDiffPath)}</span>
              </div>
              <div class="pv-head-acts">
                ${(addN || delN) ? `<span class="pv-git-num">${addN ? `<b>+${addN}</b>` : ''}${delN ? `<em>-${delN}</em>` : ''}</span>` : ''}
                <button type="button" class="pv-icon-btn" data-pv-close aria-label="关闭">${ic('x', 13)}</button>
              </div>
            </div>
            <div class="pv-git-body">${bodyHtml}</div>
            <div class="pv-foot pv-diff-foot">
              <button type="button" class="pv-chip-btn pv-chip-pri" data-pv-diff-review>${ic('search', 11)}<span>审阅此文件</span></button>
              <div class="pv-diff-fr">
                <button type="button" class="pv-chip-btn" data-pv-diff-insert>${ic('fileCode', 11)}<span>插入路径</span></button>
                <button type="button" class="pv-chip-btn" data-pv-diff-copy>${ic('copy', 11)}<span>复制路径</span></button>
              </div>
            </div>
          `;
          return;
        }

        this.pop.classList.remove('is-diff-wide');
        const shownFiles = files.slice(0, 16);
        const kickerSuffix = failed
          ? ' · 未能获取改动'
          : (stale
              ? (dirtyCount ? ` · 缓存 ${dirtyCount} 个改动（已过期）` : ' · 缓存状态（已过期）')
              : (dirtyCount ? ` · ${dirtyCount} 个改动` : ' · 工作区干净'));
        const truncNote = (stale || dirtyCount > shownFiles.length)
          ? `<div class="pv-diff-trunc">${stale ? '最新 Git 状态获取失败，当前展示上次缓存（已过期）' : ''}${dirtyCount > shownFiles.length ? `${stale ? ' · ' : ''}已截断展示前 ${shownFiles.length} 项（共 ${dirtyCount} 个改动）` : ''}</div>`
          : '';
        const emptyText = failed ? '未能获取当前分支改动状态，请稍后重试。'
          : stale ? '最新 Git 状态获取失败，当前缓存已过期。'
          : dirtyCount ? '已检测到改动，文件明细暂不可用。'
          : '当前分支工作区干净，暂无未提交改动。';
        const footStat = (totalAdd || totalDel) ? ` · ${stale ? '缓存 ' : ''}+${totalAdd} / -${totalDel}` : '';
        this.pop.innerHTML = `
          <div class="pv-head">
            <span class="pv-kicker">${ic('branch', 12)} ${esc(branch)}${kickerSuffix}</span>
            <div class="pv-head-acts">
              ${(!failed && !stale && files.length) ? `<button type="button" class="pv-chip-btn pv-chip-pri" data-pv-gitreview>${ic('search', 11)}<span>审阅改动</span></button><button type="button" class="pv-chip-btn" data-pv-gitall>${ic('fileCode', 11)}<span>插入清单</span></button>` : ''}
              <button type="button" class="pv-icon-btn" data-pv-close aria-label="关闭">${ic('x', 13)}</button>
            </div>
          </div>
          <div class="pv-git-body">
            ${shownFiles.length ? `
              <div class="pv-git-list">
                ${shownFiles.map(f => `
                  <button type="button" class="pv-git-row" data-pv-gitfile="${esc(f.path)}" title="点击查看文件改动">
                    <span class="pv-git-st" data-st="${esc(f.status || 'M')}">${esc(gitStatus(f.status))}</span>
                    <span class="pv-git-path">${esc(f.path)}</span>
                    ${(f.add || f.del) ? `<span class="pv-git-num">${f.add ? `<b>+${f.add}</b>` : ''}${f.del ? `<em>-${f.del}</em>` : ''}</span>` : ''}
                    <span class="pv-git-eye">${ic('chevronRight', 11)}</span>
                  </button>`).join('')}
              </div>${truncNote}` : `<p class="pv-empty">${emptyText}</p>`}
          </div>
          <div class="pv-foot">
            <span>${esc(g.folderName || gd?.folderName || '本地仓库')}${footStat}</span>
            <button type="button" class="pv-link-btn" data-pv-dash="tasks"><span>提示词与会话</span>${ic('arrowRight', 12)}</button>
          </div>
        `;
        return;
      }
      this.pop.classList.remove('is-diff-wide');

      if (this.openKind === 'context') {
        const pal = getCtxPalette(this.isLight);
        const ctxTier = getCtxTier(ctxPct);
        const urgent = ctxTier === 'boil' || ctxTier === 'max';
        const retained = b.retained > 0 && b.retained === used;
        const slices = retained ? [['retained', '压缩后保留', used, pal[0]]] : [
          ['uncached', '未缓存输入', b.uncached || 0, pal[0]],
          ['cached', '缓存复用', b.cached || 0, pal[1]],
          ['output', '常规输出', b.output || 0, pal[2]],
          ['reasoning', '推理思考', b.reasoning || 0, pal[3]]
        ];
        const prevVial = this.vial;
        const savedBySess = Number(s.cacheSavedUsd || 0) >= 0.004;
        const savedLbl = savedBySess ? '会话约省' : '今日约省';
        const savedAmt = savedBySess ? s.cacheSavedUsd : (t.cacheSavedUsd || 0);
        const subBadge = s.isSubagent ? ` · 子代理 ${s.agentNickname || ''}` : '';
        const mc = this.getManualCompactState?.() || { status: 'idle', label: '立即压缩', busy: false };
        this.pop.innerHTML = `
          <div class="pv-head">
            <span class="pv-kicker">上下文占用 · ${esc(s.model || 'Codex')}${esc(subBadge)}${s.compactions > 0 ? ` · 压缩 ${s.compactions}次` : ''}</span>
            <div class="pv-head-acts">
              <button type="button" class="pv-chip-btn" data-pv-compact${urgent ? ' data-ctx-cta="urgent"' : ''}${mc.busy ? ' aria-busy="true"' : ''} data-compact-state="${esc(mc.status || 'idle')}">${ic('compress', 11)}<span>${esc(mc.label || '立即压缩')}</span></button>
              <button type="button" class="pv-icon-btn" data-pv-close aria-label="关闭">${ic('x', 13)}</button>
            </div>
          </div>
          <div class="pv-vial-layout">
            <div class="pv-vial-well"><canvas id="pv-vial-cv" width="224" height="224" style="width:112px;height:112px;display:block"></canvas></div>
            <div class="pv-vial-main">
              <div class="pv-big-row">
                <strong>${ctxPct.toFixed(1)}%</strong>
                <span>${fmtTok(used, this.unit)} / ${fmtTok(cap, this.unit)}</span>
              </div>
              <div class="pv-sub-telemetry">
                <span>首字等待 ${toolDuration(s.firstTokenMs)}</span>
                <span>·</span>
                <span>缓存命中 ${s.isNewChat ? '—' : (s.cacheHitRate || 0).toFixed(1) + '%'}</span>
                <span>·</span>
                <span>${savedLbl} ${fmtCost(savedAmt, this.currency)}</span>
              </div>
              <div class="pv-seg-bar">
                ${slices.map(([k, , val, col]) => `<i data-pv-slice="${k}" style="width:${clamp((val / cap) * 100, 0, 100).toFixed(2)}%;background:${col}"></i>`).join('')}
              </div>
              <div class="pv-slice-grid">
                ${slices.map(([k, lbl, val, col]) => `
                  <div class="pv-slice-item" data-pv-slice="${k}">
                    <span><i style="background:${col}"></i>${lbl}</span>
                    <b>${fmtTok(val, this.unit)}</b>
                  </div>`).join('')}
              </div>
            </div>
          </div>
          ${s.contextHealth?.advice ? `<div class="pv-health-line" data-level="${esc(s.contextHealth.status || 'healthy')}">${ic('pulse', 11)}<span>${esc(s.contextHealth.advice)}</span></div>` : ''}
          <div class="pv-foot">
            <span>剩余可用 ${fmtTok(Math.max(0, cap - used), this.unit)}</span>
            <button type="button" class="pv-link-btn" data-pv-dash="pulse"><span>打开概览面板</span>${ic('arrowRight', 12)}</button>
          </div>
        `;
        prevVial?.destroy();
        const vialCv = this.pop.querySelector('#pv-vial-cv');
        this.vial = new PulseCoreMeter(vialCv);
        this.vial.setPlayback(this._windowVisible, this.fpsCap);
        if (prevVial) this.vial.adoptState(prevVial);
        if (vialCv) {
          vialCv.style.cursor = 'pointer';
          vialCv.title = '点击左右滚晃视窗 · 悬停轻倾液面';
          vialCv.addEventListener('click', e => {
            const r = vialCv.getBoundingClientRect();
            const nx = r.width > 0 ? (((e.clientX - r.left) / r.width) * 2 - 1) : 0;
            const dir = Math.abs(nx) < 0.12 ? -(this.vial?._lastClickDir || 1) : (nx >= 0 ? 1 : -1);
            this.vial?.impulse(0.95, dir);
          });
          vialCv.addEventListener('pointermove', e => {
            const r = vialCv.getBoundingClientRect();
            if (r.width > 0) this.vial?.setHoverTilt(((e.clientX - r.left) / r.width) * 2 - 1);
          });
          vialCv.addEventListener('pointerleave', () => this.vial?.setHoverTilt(0));
        }
        const sum = Math.max(1, used);
        const syncAc = (this.chromaSync !== false && this.useThemeChroma && this.themeAccent) ? this.themeAccent : null;
        this.vial.setState({
          fill: Math.max(0.05, ctxPct / 100),
          ratios: retained ? [1, 0, 0, 0] : slices.map(([, , v]) => v / sum),
          critical: urgent || s.contextStatus === 'critical',
          tier: ctxTier,
          isLight: this.isLight,
          accent: syncAc
        });
        return;
      }

      if (this.openKind === 'quota') {
        const wList = (Array.isArray(q.windows) ? q.windows : []).filter(w => !w.expired && (!Number.isFinite(w.resetsAt) || w.resetsAt > Date.now()));
        const rows = wList.map(w => {
          const meta = describeWindowMeta(w);
          return {
            lbl: meta.fullLabel,
            isShort: meta.isShort,
            rem: clamp(100 - w.usedPercent),
            rst: fmtReset(w.resetsAt),
            col: meta.isShort ? '#8b9cf8' : '#e5a93c',
            w
          };
        });
        const minRem = rows.length ? Math.min(...rows.map(r => r.rem)) : null;
        const notice = quotaNotice(this.telemetry?.quotaError, rows.length, q.source);
        const sessionOnly = this.telemetry?.quotaError === 'denied' && q.source === 'session';
        const health = notice ? (rows.length ? (sessionOnly ? '会话记录' : '上次数据') : '暂不可用') : minRem == null ? '未同步' : minRem <= 15 ? '额度偏紧' : minRem <= 35 ? '注意节奏' : '余量充裕';
        const healthTone = notice || minRem == null ? 'idle' : minRem <= 15 ? 'crit' : minRem <= 35 ? 'warn' : 'ok';
        const hasToday = Number(t.total || 0) > 0;
        const sumSpendHtml = hasToday
          ? `今日 <b>${fmtTok(t.total || 0, this.unit)}</b> · ${fmtCost(t.costUsd || 0, this.currency)}`
          : `本会话 <b>${fmtTok(s.totalTokens || 0, this.unit)}</b> · ${fmtCost(s.costUsd || 0, this.currency)}`;
        const rc = q.resetCredits;
        const rcFirst = rc?.credits?.[0] || null;
        const fmtMD = ts => {
          if (!Number.isFinite(ts)) return '';
          const d = new Date(ts);
          return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
        };
        const rcHtml = (rc && rc.availableCount > 0) ? `
          <div class="pv-qcredit" data-pv-reset-credit="1">
            <span class="pv-qc-l">${ic('ticket', 12)}<b>官方免费重置卡 ×${rc.availableCount}</b><em>${esc(rcFirst?.title || 'Full reset')}</em></span>
            <span class="pv-qc-r">${rcFirst?.expiresAt ? `有效至 ${fmtMD(rcFirst.expiresAt)}` : '随时可用'}</span>
          </div>` : '';
        const extraPools = Array.isArray(q.extraPools) ? q.extraPools.filter(ep => ep?.windows?.length) : [];
        const extraHtml = extraPools.length ? `
          <div class="pv-qextra">
            ${extraPools.flatMap(ep => ep.windows.map(ew => {
              const erem = clamp(100 - ew.usedPercent);
              const em = describeWindowMeta(ew);
              const erst = ew.resetsAt ? fmtRemPrefix(fmtReset(ew.resetsAt)) : '';
              return `<div class="pv-qextra-row"><span>${esc(ep.limitName || ep.limitId)} · ${esc(em.shortTag)}</span><b>余 ${erem.toFixed(0)}%${erst ? ` · ${esc(erst)}` : ''}</b></div>`;
            })).join('')}
          </div>` : '';
        this.pop.innerHTML = `
          <div class="pv-head">
            <div class="pv-kicker-wrap">
              <span class="pv-kicker">官方额度</span>
              <span class="pv-plan-tag">${esc((q.plan || 'ACCOUNT').toUpperCase())}</span>
            </div>
            <div class="pv-head-acts">
              <button type="button" class="pv-chip-btn" data-pv-refresh>${ic('refresh', 11)}<span>刷新</span></button>
              <button type="button" class="pv-icon-btn" data-pv-close aria-label="关闭">${ic('x', 13)}</button>
            </div>
          </div>
          <div class="pv-quota-body">
            <div class="pv-quota-summary">
              <span class="pv-qstatus" data-tone="${healthTone}"><i></i>${health}</span>
              <span class="pv-qtoday">${sumSpendHtml}</span>
            </div>
            ${notice ? `<p role="status" class="pv-empty">${esc(notice)}</p>` : ''}
            ${rcHtml}
            ${rows.length ? rows.map(({ lbl, isShort, rem, rst, col, w }) => {
              const pred = buildResetPrediction(w);
              const delta = w.paceDelta;
              const hasPace = Number.isFinite(w.pacePercent);
              const deltaTone = Number.isFinite(delta) ? (delta >= 0 ? 'ok' : 'warn') : '';
              const deltaTxt = Number.isFinite(delta)
                ? (delta >= 0 ? `结余 +${delta.toFixed(1)}%` : `多用 ${Math.abs(delta).toFixed(1)}%`)
                : (rst ? fmtRemPrefix(rst) : '等待样本');
              const allowLbl = isShort ? '每小时可用' : '日均可用';
              const allowVal = !isShort && w.dailyAllowance
                ? `${w.dailyAllowance}%/天`
                : (pred && Number.isFinite(pred.safeRate) ? `${pred.safeRate}${pred.unitLabel}` : '—');
              const allowSub = pred?.status === 'sampling'
                ? '新周期采样中'
                : (pred && pred.burnRate > 0 ? `当前 ${pred.burnRate}${pred.unitLabel}` : '低速消耗');
              let predLbl = '重置预测';
              let predVal = rst ? `${rst} 重置` : '节奏稳健';
              let predSub = pred?.resetClock ? `${pred.resetClock} 重置` : '余量安全';
              let predTone = 'ok';
              if (pred) {
                if (pred.status === 'sampling') {
                  predLbl = '周期状态';
                  predVal = '新周期采样中';
                  predSub = pred.resetClock ? `${pred.resetClock} 重置` : '余量充裕';
                  predTone = 'ok';
                } else if (pred.status === 'depleting') {
                  predLbl = '预计见底';
                  predVal = pred.depleteClock || '提前见底';
                  const gapTxt = pred.gapMinutes < 90 ? `${pred.gapMinutes}m` : `${Math.max(1, Math.round(pred.gapMinutes / 60))}h`;
                  predSub = `早于重置 ${gapTxt}`;
                  predTone = 'warn';
                } else {
                  predLbl = '重置时余量';
                  predVal = `预计余 ${Math.round(pred.projectedRemainAtReset)}%`;
                  predSub = pred.resetClock ? `${pred.resetClock} 重置` : (rst ? `${rst} 后重置` : '节奏健康');
                  predTone = pred.status === 'tight' ? 'warn' : 'ok';
                }
              }
              return `
              <div class="pv-qcard">
                <div class="pv-qrow-top">
                  <span>${esc(lbl)}</span>
                  <div class="pv-qcard-val">
                    <strong>${rem.toFixed(0)}<small>%</small></strong>
                    ${rst ? `<span class="pv-qrst">${esc(fmtRemPrefix(rst))}</span>` : ''}
                  </div>
                </div>
                <div class="pv-qtrack">
                  <i style="width:${rem}%;background:${col}"></i>
                  ${hasPace ? `<em style="left:${clamp(w.pacePercent)}%" title="匀速参考线 ${w.pacePercent.toFixed(0)}%"></em>` : ''}
                </div>
                <div class="pv-qmetrics">
                  <div class="pv-qm-cell">
                    <span class="pv-qm-lbl">按时间应剩</span>
                    <b class="pv-qm-val">${hasPace ? `${w.pacePercent.toFixed(0)}%` : '—'}</b>
                    <small class="pv-qm-sub"${deltaTone ? ` data-tone="${deltaTone}"` : ''}>${esc(deltaTxt)}</small>
                  </div>
                  <div class="pv-qm-cell">
                    <span class="pv-qm-lbl">${allowLbl}</span>
                    <b class="pv-qm-val">${esc(allowVal)}</b>
                    <small class="pv-qm-sub">${esc(allowSub)}</small>
                  </div>
                  <div class="pv-qm-cell">
                    <span class="pv-qm-lbl">${predLbl}</span>
                    <b class="pv-qm-val" data-tone="${predTone}">${esc(predVal)}</b>
                    <small class="pv-qm-sub" data-tone="${predTone}">${esc(predSub)}</small>
                  </div>
                </div>
              </div>`;
            }).join('') : notice ? '' : '<p class="pv-empty">点击右上角「↻ 刷新」从本机 Codex 读取官方实时配额。</p>'}
            ${extraHtml}
          </div>
          <div class="pv-foot">
            <span>来源：${notice ? (rows.length ? (sessionOnly ? '本地会话快照' : '上次可用数据') : '暂不可用') : q.source === 'official' ? '官方实时接口' : q.source === 'mixed' ? '官方与会话合并' : q.source === 'session' ? '本地会话快照' : '待同步'}</span>
            <button type="button" class="pv-link-btn" data-pv-dash="pulse"><span>查看时段与项目分布</span>${ic('arrowRight', 12)}</button>
          </div>
        `;
        return;
      }

      // Speed, Reference Cost, Interactive Dual-Curve & Live Tool Call Pulse Stream
      const spd = Number(s.speed) || 0;
      const sb = speedBadge(spd);
      const hist = s.turnHistory || [];
      const speeds = hist.map(h => Number(h.speed) || 0).filter(v => v > 0);
      const peakSpd = speeds.length ? Math.max(...speeds) : spd;
      const avgSpd = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : spd;
      const chart = buildInteractiveDualCurve(hist, this.isLight);
      this.curvePts = chart.pts;
      const lastPt = chart.pts.at(-1);
      const recentTools = (this.telemetry?.tools?.recent || []).slice(0, 6);
      const kindIcon = k => k === 'FileChange' ? ic('edit', 11) : k === 'ImageView' ? ic('eye', 11) : k === 'Extension' ? ic('zap', 11) : ic('terminal', 11);
      const fmtDur = ms => !Number.isFinite(ms) ? '' : (ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);
      this.pop.innerHTML = `
        <div class="pv-head">
          <span class="pv-kicker">生成速度与最近操作</span>
          <button type="button" class="pv-icon-btn" data-pv-close aria-label="关闭">${ic('x', 13)}</button>
        </div>
        <div class="pv-speed-top">
          <div><strong>${spd > 0 ? spd.toFixed(1) : '—'} <small>tok/s</small></strong><span class="pv-tone-pill" data-tone="${sb.tone}">${sb.label}</span></div>
          <div class="pv-speed-right">
            <span>均速 ${avgSpd > 0 ? avgSpd.toFixed(1) : '—'} · 峰值 ${peakSpd > 0 ? peakSpd.toFixed(1) : '—'}</span>
            <span>${(t.costUsd || 0) >= 0.004 ? `今日 ${fmtCost(t.costUsd || 0, this.currency)} (已省 <b>${fmtCost(t.cacheSavedUsd || 0, this.currency)}</b>)` : `会话 ${fmtCost(s.costUsd || 0, this.currency)} (已省 <b>${fmtCost(s.cacheSavedUsd || 0, this.currency)}</b>)`}</span>
          </div>
        </div>
        <div class="pv-wave-box" id="pv-wave-interactive" title="左右移动鼠标查看每轮生成速度和估算费用">${chart.svg}</div>
        <div class="pv-xreadout" id="pv-xreadout">${lastPt ? `#${lastPt.idx} ${esc(lastPt.model || '')} · ${(lastPt.speed || 0).toFixed(1)} tok/s · 缓存 ${(lastPt.cacheRate || 0).toFixed(0)}% · ${fmtCost(lastPt.costUsd || 0, this.currency)}` : '移动鼠标至曲线上方可查看逐轮快照'}</div>
        <div class="pv-wave-legend"><span><i style="background:#38bdf8"></i>生成速度（Token/秒）</span><span><i style="background:#38e8c6"></i>缓存命中率</span></div>
        ${recentTools.length ? `
          <div class="pv-tool-stream">
            <div class="pv-ts-head"><span>最近操作</span><b>近期 ${this.telemetry?.tools?.totalCalls || recentTools.length} 次</b></div>
            <div class="pv-ts-list">
              ${recentTools.map(tc => `
                <span class="pv-ts-pill" data-ok="${tc.ok !== false}" title="${esc(tc.label || shortToolName(tc.name))} · ${esc(tc.name)}">
                  <i></i><span>${kindIcon(tc.kind)} ${esc(tc.label?.split(' · ')[0] || shortToolName(tc.name))}</span>${tc.durationMs != null ? `<small>${fmtDur(tc.durationMs)}</small>` : ''}
                </span>`).join('')}
            </div>
          </div>` : ''}
        <div class="pv-foot">
          <span>会话 ${fmtCost(s.costUsd || 0, this.currency)}${s.subagentCount ? `（含 ${s.subagentCount} 子代理）` : ''} · 压缩 ${s.compactions || 0} 次</span>
          <button type="button" class="pv-link-btn" data-pv-dash="tasks"><span>提示词与会话记录</span>${ic('arrowRight', 12)}</button>
        </div>
      `;
    }

    destroy() {
      this._clearGuardPress?.(false);
      clearTimeout(this._syncTimer);
      clearTimeout(this._guardNoticeTimer);
      clearTimeout(this._inlineFitTimer);
      clearInterval(this._dockTickTimer);
      clearTimeout(this._turnDoneTimer);
      this._inlineFitTier = 0;
      this._inlineAutoHidden = false;
      this.orbSpinner?.destroy();
      this.closePopover();
      document.removeEventListener('pointerdown', this._onDocDown);
      this.inlineHost?.remove();
      this.sideHost?.remove();
      this.gitBar?.remove();
      this.floatBar?.remove();
      this.ctxGuardEl?.remove();
      this.dockEl?.remove();
      this.dockTabEl?.remove();
      this.clearTurnCardAnchor();
      this.turnCardEl?.remove();
      document.documentElement.removeAttribute('data-pulse-hide-native-ctx');
      document.querySelectorAll('[data-pulse-native-ctx-el]').forEach(n => n.removeAttribute('data-pulse-native-ctx-el'));
      this.hostStyle?.remove();
      this.pop?.remove();
    }
  }

  // Use one local calendar for exported filenames, reports and today's counters.
  function localDateStr(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Older hosts and cached snapshots may only have the underlying tool identifier.
  const toolNames = new Map(Object.entries({
    exec: '执行脚本', exec_command: '执行终端命令', run_shell: '执行终端命令', shell: '执行终端命令',
    wait: '等待执行结果', write_stdin: '等待执行结果', sleep: '定时等待', request_user_input_async: '向你提问',
    request_user_input: '向你提问', apply_patch: '修改文件', view_image: '查看图片', read_file: '读取文件',
    run_tests: '运行测试', pytest: '运行测试', lint: '检查代码', web_search: '搜索网页', update_plan: '更新计划',
    spawn_agent: '启动子任务', wait_agent: '等待子任务', send_message: '协调子任务', send_message_to_user_async: '发送进度提醒'
  }));
  const shortToolName = name => toolNames.get(name) || (/^mcp__/.test(name) ? '调用扩展' : '调用其他工具');
  const activeAction = item => item.activeToolLabel?.split(' · ')[0]
    || (item.activeToolLabel == null && item.activeToolName ? shortToolName(item.activeToolName) : '');
  const toolDuration = ms => !Number.isFinite(ms) ? '—'
    : ms < 1000 ? `${Math.round(ms)} 毫秒` : `${Math.round(ms / 10) / 100} 秒`;
  const gitStatus = code => ({ M: '修改', A: '新增', D: '删除', R: '重命名', C: '复制', U: '冲突', T: '类型变更', '?': '未跟踪' })[code] || '变更';
  const gitSummary = text => text.replace(/^(- )?\[([MADRCUT?])\] /gm, (_, dash, code) => `${dash || ''}[${gitStatus(code)}] `);
  function readFailure(code, fallback) {
    if (/timeout|timed?\s*out/i.test(code)) return '操作超时，请稍后重试';
    if (/EACCES|EPERM|permission denied/i.test(code)) return '权限不足，请检查文件夹权限';
    if (/ENOSPC/.test(code)) return '磁盘空间不足';
    if (/EBUSY/.test(code)) return '文件正在使用，请关闭后重试';
    if (/not[- ](?:a[- ])?git[- ]repo/i.test(code)) return '当前目录不是 Git 仓库';
    if (/path-escape|symlink-escape/.test(code)) return '文件在项目目录之外，无法预览';
    if (/invalid-cwd|invalid-path|path-check-failed|ENOENT/.test(code)) return '无法访问文件或目录，请检查路径';
    if (/git-status-failed|git-diff-failed|untracked-read-failed/.test(code)) return '读取改动失败，请检查文件是否可访问';
    if (code === 'size-out-of-range') return '导出内容为空或超过 4 MB';
    if (code === 'empty-content') return '没有可导出的内容';
    if (code === 'export-name-conflict') return '已有同名文件，请更改文件名';
    return fallback;
  }

  const normCardTid = v => String(v || '').trim().toLowerCase().replace(/^local:/, '');
  function fmtCardTime(ts) {
    const t = Number(ts);
    if (!Number.isFinite(t) || t <= 0) return '未记录';
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return '未记录';
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function safeCardText(raw, maxLen = 72) {
    if (typeof raw !== 'string') return '';
    const s = raw.replace(/[\r\n\t\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s || s.length > maxLen) return '';
    if (/[\\/]|[a-zA-Z]:|https?:\/\/|\S+@\S+\.\S+/i.test(s)) return '';
    if (/(?:secret|password|passwd|credential|token|private|api[_-]?key|bearer|cookie|authorization|sk-[a-z0-9]|gh[pousr]_|akia|aiza|eyj)/i.test(s)) return '';
    if (/\b[a-f0-9]{20,}\b/i.test(s) || /[A-Za-z0-9+/_-]{32,}=*/.test(s)) return '';
    return s;
  }
  function resolveStatusCardData(tel, threadId, fallbackStatus = '') {
    const tid = normCardTid(threadId);
    let item = null;
    if (tid) {
      for (const arr of [tel?.uiContext?.backgroundTasks?.items, tel?.backgroundTasks?.items, tel?.sessionsList]) {
        if (!Array.isArray(arr)) continue;
        for (const x of arr) {
          if (x && normCardTid(x.threadId || x.id) === tid) {
            if (!item || (!item.failureDetail && x.failureDetail)) item = x;
          }
        }
      }
      const cur = tel?.session;
      if (cur && !cur.isNewChat && normCardTid(cur.threadId) === tid) {
        if (!item || (!item.failureDetail && cur.failureDetail)) item = cur;
      }
    }
    const rawSt = item
      ? (item.isStopped || item.status === 'stopped' ? 'stopped' : (item.status === 'error' ? 'error' : (!item.status || item.status === 'idle' ? fallbackStatus : '')))
      : fallbackStatus;
    const st = (rawSt === 'stopped' || rawSt === 'error') ? rawSt : '';
    if (!st) return null;
    if (st === 'stopped') return { status: 'stopped', headline: '已中断', message: '本轮已中断，未记录具体原因' };
    const fd = (item?.failureDetail && typeof item.failureDetail === 'object' && !Array.isArray(item.failureDetail)) ? item.failureDetail : null;
    const time = fmtCardTime(fd?.eventAt || item?.failedAt || 0);
    const turnId = safeCardText(fd?.turnId, 36);
    const turn = (Number.isSafeInteger(fd?.turnSeq) && fd.turnSeq > 0) ? `第 ${fd.turnSeq} 轮` : (turnId ? turnId.slice(0, 16) : '未记录');
    const step = safeCardText(fd?.step, 56) || '未记录';
    const reason = safeCardText(fd?.reason, 72) || '未记录';
    return { status: 'error', headline: '执行失败', time, turn, step, reason };
  }
  function readStatusCardAnchor(anchor, side) {
    if (!anchor?.isConnected || anchor.closest('[hidden],[inert],[aria-hidden="true"]')) return null;
    const cs = getComputedStyle(anchor);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') < 0.05) return null;
    const r = anchor.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    if (side === 'right') {
      return {
        tid: normCardTid(anchor.getAttribute('data-prd-bg-tid')),
        st: anchor.dataset?.st || ''
      };
    }
    if (anchor.hasAttribute('data-pulse-sb-menu-open')
      || anchor.querySelector('.ms-2 :is([aria-expanded="true"],[data-state="open"],[data-open],[data-popup-open]),[aria-haspopup][aria-expanded="true"],[aria-haspopup][data-state="open"]')) {
      return null;
    }
    return {
      tid: normCardTid(anchor.getAttribute('data-sidebar-archive-thread-id') || anchor.getAttribute('data-app-action-sidebar-thread-id')),
      st: anchor.querySelector(':scope>.pulse-sb-badge')?.dataset?.st || ''
    };
  }
  class StatusDetailCard {
    constructor(shadowRoot) {
      this.shadow = shadowRoot;
      this.anchor = null;
      this.threadId = '';
      this.side = '';
      this.mode = '';
      const el = document.createElement('div');
      el.id = 'pulse-status-card';
      el.setAttribute('role', 'tooltip');
      el.hidden = true;
      shadowRoot.appendChild(el);
      this.el = el;
    }
    isOpen() { return Boolean(this.el && !this.el.hidden); }
    render(data) {
      this.el.dataset.st = data.status;
      this.el.dataset.tid = this.threadId;
      this.el.dataset.side = this.side;
      if (data.status === 'stopped') {
        this.el.innerHTML = `<div class="psc-head"><i class="psc-ic"></i><b>${esc(data.headline)}</b></div><p class="psc-msg">${esc(data.message)}</p>`;
      } else {
        this.el.innerHTML = `<div class="psc-head"><i class="psc-ic">!</i><b>${esc(data.headline)}</b></div><dl class="psc-grid"><dt>时间</dt><dd>${esc(data.time)}</dd><dt>轮次</dt><dd>${esc(data.turn)}</dd><dt>步骤</dt><dd>${esc(data.step)}</dd><dt>原因</dt><dd>${esc(data.reason)}</dd></dl>`;
      }
    }
    position() {
      if (!this.isOpen() || !this.anchor?.isConnected) return;
      const r = this.anchor.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) { this.hide(); return; }
      const vw = window.innerWidth || 1280, vh = window.innerHeight || 800;
      const w = this.el.offsetWidth || 240, h = this.el.offsetHeight || 88;
      let left = this.side === 'right' ? (r.left - w - 10) : (r.right + 10);
      if (this.side === 'right' && left < 8) left = Math.min(vw - w - 8, r.right + 10);
      if (this.side !== 'right' && left + w > vw - 8) left = Math.max(8, r.left - w - 10);
      const top = Math.max(8, Math.min(vh - h - 8, Math.round(r.top - 4)));
      this.el.style.left = `${Math.round(Math.max(8, Math.min(vw - w - 8, left)))}px`;
      this.el.style.top = `${top}px`;
    }
    show({ anchor, threadId = '', status = '', telemetry = null, side = 'left', mode = 'hover' } = {}) {
      const live = readStatusCardAnchor(anchor, side);
      if (!this.el || !live) { this.hide(); return false; }
      const tid = live.tid || normCardTid(threadId);
      const data = resolveStatusCardData(telemetry, tid, status || live.st);
      if (!data) { this.hide(); return false; }
      this.anchor = anchor;
      this.threadId = tid;
      this.side = side;
      this.mode = mode;
      this.render(data);
      this.el.hidden = false;
      this.position();
      return true;
    }
    syncTelemetry(tel) {
      if (!this.isOpen()) return;
      const live = readStatusCardAnchor(this.anchor, this.side);
      if (!live) { this.hide(); return; }
      if (this.threadId && live.tid !== this.threadId) { this.hide(); return; }
      if (!live.tid || (live.st !== 'error' && live.st !== 'stopped')) { this.hide(); return; }
      const data = resolveStatusCardData(tel, live.tid, live.st);
      if (!data || data.status !== live.st) { this.hide(); return; }
      this.render(data);
      this.position();
    }
    hide(ifAnchor = null) {
      if (ifAnchor && this.anchor !== ifAnchor) return;
      if (this.el) this.el.hidden = true;
      this.anchor = null;
      this.threadId = '';
      this.side = '';
      this.mode = '';
    }
    destroy() {
      this.hide();
      this.el?.remove();
      this.el = null;
    }
  }

  window.__CodexPulseOptics = {
    shortToolName, activeAction, toolDuration, gitStatus, gitSummary, readFailure,
    localDateStr,
    resolveStatusCardData,
    StatusDetailCard,
    InlineOpticsController,
    PulseCoreMeter,
    PhysicalWaterVial: PulseCoreMeter,
    CURRENCIES,
    fmtTok,
    fmtCost,
    fmtReset,
    fmtRemPrefix,
    describeWindowMeta,
    quotaNotice,
    buildResetPrediction,
    speedBadge
  };
})();
