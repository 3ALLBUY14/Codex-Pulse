// Codex Pulse v4.3 — Unified 1.65px Monochrome Linear SVG Icon System
// Zero Windows color emojis across all tool UI chrome; visually native to official Codex Desktop.
(() => {
  'use strict';

  const PATHS = {
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    compass: '<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>',
    flask: '<path d="M9 3h6"/><path d="M10 3v5.2L5.2 17a2.2 2.2 0 0 0 1.9 3.3h9.8a2.2 2.2 0 0 0 1.9-3.3L14 8.2V3"/>',
    compress: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M9 11h6"/><path d="M9 15h4"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    branch: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M6 8.5v7"/><path d="M18 8.5c0 4-3.5 5-12 5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>',
    bell: '<path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 6 2 6H4c.5 0 2-2 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    volume: '<polygon points="5 9 9 9 14 5 14 19 9 15 5 15 5 9"/><path d="M17.5 9.2a4 4 0 0 1 0 5.6"/>',
    download: '<path d="M12 4.5v11"/><path d="m7.5 12 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
    upload: '<path d="M12 16V5"/><path d="m7.5 9.5 4.5-4.5 4.5 4.5"/><path d="M5 19h14"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
    star: '<polygon points="12 3.5 14.7 9 20.8 9.8 16.3 14 17.4 20 12 17.1 6.6 20 7.7 14 3.2 9.8 9.3 9 12 3.5"/>',
    starFill: '<polygon points="12 3.5 14.7 9 20.8 9.8 16.3 14 17.4 20 12 17.1 6.6 20 7.7 14 3.2 9.8 9.3 9 12 3.5" fill="currentColor"/>',
    alert: '<path d="M12 4.5 3 19.5h18L12 4.5z"/><path d="M12 10.5v4"/><circle cx="12" cy="17.3" r="0.6" fill="currentColor"/>',
    terminal: '<polyline points="5 8 10 12 5 16"/><line x1="12" y1="16" x2="19" y2="16"/>',
    edit: '<path d="M14.5 4.5 19.5 9.5 9 20H4v-5L14.5 4.5z"/>',
    eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/>',
    zap: '<polygon points="13 3 4.5 13.5 11.5 13.5 10.5 21 19.5 10.5 12.5 10.5 13 3"/>',
    quote: '<path d="M4 5h16v10H9l-5 4V5z"/>',
    copy: '<rect x="9" y="9.5" width="11" height="11" rx="2"/><path d="M6 15.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/>',
    scissors: '<circle cx="6" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><path d="M20 4 8.2 15.8"/><path d="M8.2 8.2 13 13"/><path d="M15.5 15.5 20 20"/>',
    check: '<polyline points="5 12 10 17 19 7"/>',
    x: '<path d="m6 6 12 12"/><path d="m18 6-12 12"/>',
    sunMoon: '<path d="M12 4v2"/><path d="M12 18v2"/><path d="m6.3 6.3 1.4 1.4"/><path d="m16.3 16.3 1.4 1.4"/><path d="M4 12h2"/><path d="M18 12h2"/><circle cx="12" cy="12" r="4"/>',
    layers: '<polygon points="12 4.5 3 9.5 12 14.5 21 9.5 12 4.5"/><polyline points="3 14.5 12 19.5 21 14.5"/>',
    sparkles: '<path d="M12 4l1.8 5.8L20 12l-6.2 2.2L12 20l-1.8-5.8L4 12l6.2-2.2L12 4z"/>',
    hand: '<path d="M7 12V6a1.5 1.5 0 0 1 3 0v4"/><path d="M10 10V5a1.5 1.5 0 0 1 3 0v5"/><path d="M13 10V6.5a1.5 1.5 0 0 1 3 0V12"/><path d="M7 12l-1.5-1.2a1.5 1.5 0 0 0-2 2.2l4 5.5A4 4 0 0 0 10.7 20H14a4 4 0 0 0 4-4v-4.5"/>',
    heart: '<path d="M12 19.5s-7-4.5-7-9.8A4.2 4.2 0 0 1 12 6.8a4.2 4.2 0 0 1 7 2.9c0 5.3-7 9.8-7 9.8z"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v5h5"/>',
    up: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
    down: '<path d="M12 5v14"/><path d="m6 13 6 6 6-6"/>',
    sliders: '<line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2" fill="var(--card,#17171a)"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="17" r="2" fill="var(--card,#17171a)"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    send: '<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4 18-7z"/>',
    queue: '<path d="M4 6h12"/><path d="M4 11h12"/><path d="M4 16h8"/><path d="m16 14 3 2-3 2"/>',
    focus: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    fileCode: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="m10 13-2 2 2 2"/><path d="m14 13 2 2-2 2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 16v5"/><path d="M9 9.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 14.24V15h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 9.76V6a1 1 0 0 1 1-1h.5V3h-9v2H8a1 1 0 0 1 1 1z"/>',
    more: '<circle cx="12" cy="5.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="18.5" r="1.3" fill="currentColor" stroke="none"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    panelBottom: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/>',
    panelRight: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    sort: '<path d="M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4"/>',
    filter: '<path d="M3 4h18v2l-7 7v5l-4 2v-7L3 6z"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m20.5 15.5-4.5-4.5-6.5 6.5"/>',
    network: '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="10" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M6 8.2v8.8a1 1 0 0 0 1 1h8.8"/><path d="M6 10h9.8"/>',
    ticket: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M9 6v12"/><path d="M13 10h4"/><path d="M13 14h2.5"/>',
    award: '<circle cx="12" cy="9" r="5.2"/><path d="M9 13.6 7.5 21l4.5-2.3 4.5 2.3-1.5-7.4"/>'
  };

  function ic(name, size = 14, cls = '') {
    const body = PATHS[name] || PATHS.sparkles;
    const c = cls ? ` class="cp-ic ${cls}"` : ' class="cp-ic"';
    return `<svg${c} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  // The sidebar and dock live in different style roots. Share the geometry,
  // ink and motion, and let each owner opt its badges into animation.
  const bubble = (kind, mark) => `<svg class="prd-st-ic is-${kind}" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="psb-shell" fill="currentColor" fill-opacity=".052" stroke-width="1.38" d="M4.92 1.9h6.16a3.62 3.62 0 0 1 3.62 3.62v3.37a3.62 3.62 0 0 1-3.62 3.62H7.03L3.5 14.6v-2.38a3.63 3.63 0 0 1-2.2-3.33V5.52A3.62 3.62 0 0 1 4.92 1.9Z"/><g class="psb-symbol" stroke-width="1.5">${mark}</g></svg>`;
  const statusBubbles = {
    running: bubble('run', '<path class="psb-write" d="M4.75 5.75h7" stroke-dasharray="7"/><path class="psb-write" d="M4.75 8.75h4.4" stroke-dasharray="4.4"/>'),
    waiting: bubble('wait', '<path class="psb-wait" d="M6.46 5.63a1.56 1.56 0 0 1 3.08.36c0 1.26-1.54 1.26-1.54 2.15M8 10v.15" stroke-width="1.36"/>'),
    error: bubble('err', '<path class="psb-err" d="M8 4.42v3.44M8 9.9v.15" stroke-width="1.59"/>'),
    completed: bubble('ok', '<path class="psb-ok" d="m4.65 7.35 2.25 2.3 4.7-5" stroke-width="1.78" stroke-dasharray="10"/>'),
    stopped: bubble('stop', '<rect class="psb-stop" x="5.7" y="4.95" width="4.6" height="4.6" rx="1" stroke="none" fill="currentColor"/>'),
    unread: bubble('new', '<path d="M5.4 7.25h5.2" stroke-width="1.4"/>')
  };
  const bubbleCss = `
    html[data-pulse-light],:host([data-light="true"]){
      --psb-live:#38535d;--psb-wait:#945e17;--psb-err:#b54739;--psb-ok:#26785e;--psb-stop:#677174;--psb-new:#24383d;--psb-inverse:#fff
    }
    .prd-st-ic{display:block;flex:none;color:var(--psb-live,#c4d1d6)}
    .prd-st-ic.is-wait{color:var(--psb-wait,#e2b778)}
    .prd-st-ic.is-err{color:var(--psb-err,#e98d80)}
    .prd-st-ic.is-ok{color:var(--psb-ok,#86c4ac)}
    .prd-st-ic.is-stop{color:var(--psb-stop,#9ba3a6)}
    .prd-st-ic.is-new{color:var(--psb-new,#e4e9e9)}
    [data-unread="true"]>.prd-st-ic .psb-shell{stroke-width:.7;fill-opacity:1}
    [data-unread="true"]>.prd-st-ic .psb-symbol{color:var(--psb-inverse,#151a1c);stroke:currentColor}
    .psb-err{transform-origin:8px 7.25px}
    @keyframes cpSbWrite{0%,100%{stroke-dashoffset:4.5}38%,78%{stroke-dashoffset:0}}
    @keyframes cpSbFinish{0%,29%,100%{stroke-dashoffset:3.2}65%,72%{stroke-dashoffset:0}}
    @keyframes cpSbBreath{0%,100%{opacity:calc(1 - .3 * var(--cp-m,var(--cp-ring,.6)))}50%{opacity:1}}
    @keyframes cpSbCheck{from{stroke-dashoffset:10}}
    @media (prefers-reduced-motion:no-preference){
      .psb-write{animation:var(--psb-write,none) var(--psb-speed,2s) ease-in-out infinite var(--cp-playback,running)}
      .psb-write+.psb-write{animation-name:var(--psb-finish,none)}
      .prd-st-ic.is-wait{animation:var(--psb-breathe,none) 3s ease-in-out infinite var(--cp-playback,running)}
      .psb-ok{animation:var(--psb-check,none) .35s ease-out var(--cp-playback,running)}
    }
  `;

  window.__CodexPulseIcons = { ic, PATHS, statusBubbles, bubbleCss };
})();
